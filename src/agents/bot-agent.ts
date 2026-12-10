import { Workspace } from "@cloudflare/computer"
import type { DurableObjectStorageLike } from "@cloudflare/computer"
import { WorkerJavaScriptBackend } from "@cloudflare/computer/backends/worker-javascript"
import { WorkerShellBackend } from "@cloudflare/computer/backends/worker-shell"
import curl from "@cloudflare/computer/shell/curl"
import jq from "@cloudflare/computer/shell/jq"
import { createAITools } from "@cloudflare/computer/tools/ai-sdk"
import { Think } from "@cloudflare/think"
import type {
  ToolCallContext,
  ToolCallDecision,
  ToolCallResultContext,
  TurnConfig,
  TurnContext,
} from "@cloudflare/think"
import { callable, getAgentByName } from "agents"
import { tool } from "ai"
import type { ToolSet, UIMessage } from "ai"
import { z } from "zod"
import { safeEqual } from "@/auth"
import {
  ACTION_CLASSES,
  CLI_NAMES,
  DEFAULT_MAX_STEPS,
  DEFAULT_RULES,
  IDLE_BROWSER,
  normalizeLook,
  parseBotInstance,
} from "@/shared/protocol"
import type {
  InstalledSkill,
  ArtifactRef,
  BoardColumn,
  BotLook,
  BotState,
  BotStatus,
  BotSummary,
  BridgePreference,
  CliName,
  FileContent,
  FileNode,
  GatekeeperDecision,
  MissionCard,
  PermissionLevel,
  PermissionRules,
  Routine,
} from "@/shared/protocol"
import { ALWAYS_ALLOWED, TAKEOVER_TOOL, TOOL_CLASS, blockReason, decide } from "@/shared/tools"
import { liveViewFresh, transition } from "@/shared/takeover"
import type { TakeoverEvent } from "@/shared/takeover"
import { createChromium, createDriveTools, createQuickReadTools } from "./browser-tools"
import type { BrowserHost, QuickEngine } from "./browser-tools"
import type { BrowserRuntime } from "@cloudflare/think/tools/browser"
import { LoopGuard, clampSteps, clipToolText } from "./guards"
import { WORKSPACE_ROOT, fileStamp, taskLine, workspacePath } from "./text"
import { encodeHookToken, hookPath, newSecret } from "./hooks"
import { languageModel, pickModelId, routeTurn, runGatekeeper } from "./models"
import { skillsContext } from "./skills"
import type { UserHub } from "./user-hub"


const INBOX = `${WORKSPACE_ROOT}/inbox`
const MAX_ARTIFACTS = 40
const MAX_MEMORY_FACTS = 60
const MAX_TREE_ENTRIES = 600
const MAX_TREE_DEPTH = 8
const PREVIEW_BYTES = 200_000

/** Why a turn is running. Background turns cannot ask the user anything. */
export type TurnOrigin = "chat" | "routine" | "webhook"

interface TurnMeta {
  origin?: TurnOrigin
  at?: number
}

const SOUL = `You are a capable AI teammate working inside Kestrel, a shared workbench. You have your own computer: a durable /workspace folder, a sandboxed shell and JavaScript runtime, and a web browser.

How you work:
- Do the work, then report it plainly. Lead with the result. Keep replies short; use lists and tables when they help.
- Call set_task once at the start of real work with a short line on what you are doing.
- Save anything worth keeping (notes, data, drafts, code) under /workspace and mention the path.
- Prefer web_read for reading pages; it is fast and cheap. Use the browser only to click, type, or reach pages behind a sign-in.
- If a site needs the user to sign in, pass MFA, or solve a CAPTCHA, open it in the browser and call request_login. Never ask for passwords in chat.
- Some actions need the user's approval; if a call is blocked, tell them what you wanted to do instead of retrying.
- Never paste raw JSON at the user. Summarize it.`

/** First non-empty text of the latest user message. */
function lastUserText(messages: UIMessage[]) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role !== "user") continue
    const text = m.parts
      .map((p) => (p.type === "text" ? p.text : ""))
      .join("\n")
      .trim()
    if (text) return { text, meta: (m.metadata ?? {}) as TurnMeta }
  }
  return { text: "", meta: {} as TurnMeta }
}

/**
 * One per bot (instance name `<userId>:<botId>`). A Think agent with its own
 * chat history, durable /workspace, sandboxed shell, permission rules,
 * approvals, routines, webhook gatekeeper and browser.
 */
export class BotAgent extends Think<Env, BotState> {
  initialState: BotState = {
    id: "",
    name: "New bot",
    role: "",
    status: "idle",
    rules: DEFAULT_RULES,
    routines: [],
    maxSteps: DEFAULT_MAX_STEPS,
    browser: IDLE_BROWSER,
    bridge: { preferLocal: false, cli: "claude" },
    artifacts: [],
    webhook: { enabled: false },
  }

  override maxSteps = DEFAULT_MAX_STEPS

  /**
   * The bot's computer: a durable filesystem in this Durable Object's SQLite,
   * plus a shell and a JavaScript runtime, each in a Dynamic Worker.
   */
  override workspace = new Workspace({
    storage: this.ctx.storage as unknown as DurableObjectStorageLike,
    backends: [
      new WorkerShellBackend({
        id: "shell",
        loader: this.env.LOADER,
        workspace: { binding: "BotAgent", id: this.ctx.id.toString() },
        ctx: this.ctx,
        commands: [curl, jq],
        // Without egress the shell has no network and curl fails.
        egress: { mode: "direct" },
      }),
      new WorkerJavaScriptBackend({
        id: "js",
        loader: this.env.LOADER,
        egress: { mode: "direct" },
        defaultTimeoutMs: 60_000,
        maxTimeoutMs: 120_000,
      }),
    ],
  })

  #guard = new LoopGuard()
  /** In memory: the current turn's origin. A restart ends any turn. */
  #origin: TurnOrigin = "chat"
  #turnActive = false

  // ── Identity ──────────────────────────────────────────────────────────

  get userId() {
    return parseBotInstance(this.name)?.userId ?? ""
  }

  get botId() {
    return parseBotInstance(this.name)?.botId ?? this.state.id
  }

  protected hub() {
    return getAgentByName(this.env.UserHub as unknown as DurableObjectNamespace<UserHub>, this.userId)
  }

  protected get background() {
    return this.#origin !== "chat"
  }

  summary(): BotSummary {
    return {
      id: this.botId,
      name: this.state.name,
      role: this.state.role,
      look: this.state.look,
      status: this.state.status,
      activeTask: this.state.activeTask,
      updatedAt: Date.now(),
    }
  }

  async onStart() {
    // A restart ends any turn: do not show a bot as working forever.
    if (this.state.status === "working") {
      this.setState({ ...this.state, status: this.idleStatus(), activeTask: undefined })
    }
    await this.workspace.fs.mkdir(INBOX, { recursive: true }).catch(() => undefined)
  }

  // ── DO RPC from the hub ───────────────────────────────────────────────

  /** Called once by the hub when it creates the bot. */
  async init(input: { id: string; name: string; role: string; look?: BotLook }) {
    this.setState({ ...this.state, id: input.id, name: input.name, role: input.role, look: normalizeLook(input.look) })
    await this.workspace.fs.mkdir(INBOX, { recursive: true }).catch(() => undefined)
    await this.workspace.fs
      .writeFile(
        `${WORKSPACE_ROOT}/README.md`,
        `# ${input.name}\n\n${input.role || "A Kestrel teammate."}\n\nThis is ${input.name}'s workspace. Files saved here last between runs.\n`
      )
      .catch(() => undefined)
    return this.summary()
  }

  /** Called by the hub when the user deletes the bot. */
  async wipe() {
    for (const r of this.state.routines) {
      if (r.scheduleId) await this.cancelSchedule(r.scheduleId).catch(() => false)
    }
    await this.destroy()
  }

  // ── Status, Mission Board ─────────────────────────────────────────────

  protected idleStatus(): BotStatus {
    return this.state.routines.some((r) => r.enabled) ? "scheduled" : "idle"
  }

  /** Update status and mirror it to the hub's roster and Mission Board. */
  protected async setStatus(
    status: BotStatus,
    options: { task?: string | null; column?: BoardColumn; detail?: string; title?: string } = {}
  ) {
    const activeTask = options.task === null ? undefined : options.task ?? this.state.activeTask
    if (status !== this.state.status || activeTask !== this.state.activeTask) {
      this.setState({ ...this.state, status, activeTask })
    }
    const card = this.currentCard(options)
    try {
      const hub = await this.hub()
      await hub.reportBot(this.summary(), card)
    } catch (err) {
      console.warn("reportBot failed", String(err))
    }
  }

  protected currentCard(options: { column?: BoardColumn; detail?: string; title?: string }): MissionCard | undefined {
    if (!options.column) return undefined
    const id = this.ctx.storage.kv.get<string>("card_id")
    if (!id) return undefined
    const now = Date.now()
    return {
      id,
      botId: this.botId,
      botName: this.state.name,
      title: options.title ?? this.ctx.storage.kv.get<string>("card_title") ?? (this.state.activeTask || "Untitled task"),
      column: options.column,
      detail: options.detail,
      source: this.ctx.storage.kv.get<MissionCard["source"]>("card_source") ?? "chat",
      createdAt: this.ctx.storage.kv.get<number>("card_created") ?? now,
      updatedAt: now,
    }
  }

  protected startCard(title: string, source: MissionCard["source"]) {
    this.ctx.storage.kv.put("card_id", crypto.randomUUID())
    this.ctx.storage.kv.put("card_title", title)
    this.ctx.storage.kv.put("card_source", source)
    this.ctx.storage.kv.put("card_created", Date.now())
  }

  // ── Model, prompt, turn ───────────────────────────────────────────────

  override getModel() {
    return languageModel(this.env, pickModelId(this.env, false), this.modelTags("chat"))
  }

  protected modelTags(turn: string) {
    return { bot: this.state.name, botId: this.botId, turn }
  }

  override getSystemPrompt() {
    return SOUL
  }

  /** Per-turn context: role, rules, memory. Skills are appended by `turnContext`. */
  protected async turnContext() {
    const rules = ACTION_CLASSES.map((c) => `- ${c}: ${this.state.rules[c]}`).join("\n")
    const facts = this.memory()
    const parts = [
      `Your name is ${this.state.name}.`,
      this.state.role ? `Your job: ${this.state.role}` : "",
      `Current time (UTC): ${new Date().toISOString()}`,
      `Permission rules the user set (allow = go ahead, ask_first = the call pauses for approval, block = not allowed):\n${rules}`,
      facts.length ? `What you remember about the user and the work:\n${facts.map((f) => `- ${f}`).join("\n")}` : "",
      this.background
        ? `This is a background ${this.#origin} turn. Nobody is watching, so actions that need approval are blocked. Do what you can, save results to /workspace, and end with a short note of what you did or "NO_UPDATE" when nothing needed doing.`
        : "",
    ]
    const extra = await this.extraContext()
    return [...parts, ...extra].filter(Boolean).join("\n\n")
  }

  /** Skills pinned to this bot, as fenced reference text. */
  protected async extraContext(): Promise<string[]> {
    try {
      const hub = await this.hub()
      const skills = (await hub.skillsFor(this.botId)) as InstalledSkill[]
      return skillsContext(skills, this.botId)
    } catch (err) {
      console.warn("skills unavailable", String(err))
      return []
    }
  }

  override async beforeTurn(ctx: TurnContext): Promise<TurnConfig> {
    const { text, meta } = lastUserText(this.messages)
    this.#origin = meta.origin ?? "chat"
    this.#guard.reset()
    this.#turnActive = true
    // A continuation (after an approval) keeps the turn's card.
    if (!ctx.continuation || !this.ctx.storage.kv.get<string>("card_id")) {
      this.startCard(taskLine(text) || "New task", this.#origin === "chat" ? "chat" : this.#origin)
    }
    await this.setStatus("working", { task: taskLine(text) || this.state.activeTask, column: "working" })
    const config: TurnConfig = {
      instructions: `${ctx.system}\n\n${await this.turnContext()}`,
      maxSteps: clampSteps(this.state.maxSteps, DEFAULT_MAX_STEPS),
    }
    if (this.background) {
      config.model = languageModel(this.env, pickModelId(this.env, true), this.modelTags(this.#origin))
    }
    return { ...config, ...(await this.routeOverride(ctx, text, config)) }
  }

  /**
   * Local bridge routing. When the user prefers their local CLI and this
   * turn is heavy work, the model is told to hand the task to `local_cli`
   * first. If the bridge is offline or the CLI fails, the tool says so and
   * the cloud model does the work itself: that is the fallback.
   */
  protected async routeOverride(ctx: TurnContext, text: string, config: TurnConfig): Promise<Partial<TurnConfig>> {
    const pref = this.state.bridge
    if (ctx.continuation || !pref.preferLocal || this.background) return {}
    const status = await (await this.hub()).bridgeStatus().catch(() => null)
    const route = routeTurn({
      preferLocal: pref.preferLocal,
      bridgeOnline: Boolean(status?.online),
      cliAvailable: Boolean(status?.clis.includes(pref.cli)),
      background: this.background,
      text,
    })
    if (route.kind !== "local") return {}
    return {
      instructions:
        `${config.instructions ?? ""}\n\nRouting: ${route.reason}. The user prefers their local ${pref.cli} CLI for work like this. ` +
        `Call local_cli first with the complete task, including any context it needs (it cannot see this chat or /workspace). ` +
        `Then check and summarize its result. If local_cli reports that it is offline or failed, do the work yourself.`,
    }
  }

  override async onChatResponse() {
    this.#turnActive = false
    const pending = this.pendingApproval()
    if (pending) {
      const login = pending.toolName === TAKEOVER_TOOL
      if (login) {
        const input = (pending.input ?? {}) as { instructions?: string; url?: string }
        this.emit({
          type: "login_needed",
          instructions: input.instructions ?? "Sign in so I can continue.",
          toolCallId: pending.toolCallId,
          pageUrl: input.url,
        })
        void this.refreshLiveView()
      }
      await this.setStatus(login ? "needs_login" : "needs_approval", {
        column: "needs_attention",
        detail: login ? "Waiting for you to sign in" : `Waiting for approval: ${pending.toolName.replace(/_/g, " ")}`,
      })
      return
    }
    const reply = this.lastAssistantText()
    const quiet = this.background && /\bNO_UPDATE\b/.test(reply)
    await this.setStatus(this.idleStatus(), {
      task: null,
      column: "completed",
      detail: quiet ? "Nothing needed doing" : taskLine(reply, 140) || "Done",
    })
    this.#origin = "chat"
  }

  override onChatError(error: unknown) {
    this.#turnActive = false
    void this.setStatus("error", {
      column: "needs_attention",
      detail: `Error: ${String(error instanceof Error ? error.message : error).slice(0, 160)}`,
    })
    return error
  }

  /** The newest tool part still waiting for a person, if any. */
  protected pendingApproval(): { toolName: string; toolCallId: string; input: unknown } | null {
    const last = [...this.messages].reverse().find((m) => m.role === "assistant")
    if (!last) return null
    for (const part of [...last.parts].reverse()) {
      const p = part as { type: string; state?: string; toolCallId?: string; toolName?: string; input?: unknown }
      if (p.state !== "approval-requested") continue
      const toolName = p.type === "dynamic-tool" ? p.toolName ?? "" : p.type.replace(/^tool-/, "")
      return { toolName, toolCallId: p.toolCallId ?? "", input: p.input }
    }
    return null
  }

  protected lastAssistantText() {
    const last = [...this.messages].reverse().find((m) => m.role === "assistant")
    if (!last) return ""
    return last.parts
      .map((p) => (p.type === "text" ? p.text : ""))
      .join("\n")
      .trim()
  }

  // ── Tools ─────────────────────────────────────────────────────────────

  override getTools(): ToolSet {
    const tools: ToolSet = {
      ...createAITools({
        workspace: this.workspace,
        root: WORKSPACE_ROOT,
        assets: false,
        exec: {
          shell: {
            description:
              "just-bash in a Dynamic Worker: starts instantly, has internet. cat, ls, grep, sed, awk, jq, sort, head, tail, find, curl. Cannot run npm, node or python. Try this first.",
          },
          js: {
            description:
              "Run JavaScript (ES2023) in a fresh sandboxed Worker with fetch. Use for data wrangling and calculations the shell cannot do.",
          },
        },
      }),
      ...this.extraTools(),
      ...this.botTools(),
    }
    // Apply the user's rules: "ask_first" pauses the call for an Approval
    // Card; "block" is enforced in beforeToolCall.
    for (const [name, def] of Object.entries(tools)) {
      if (def.needsApproval !== undefined) continue
      if (ALWAYS_ALLOWED.has(name)) continue
      tools[name] = {
        ...def,
        needsApproval: async () => decide(this.state.rules, name, { background: this.background }) === "ask",
      }
    }
    return tools
  }

  /** Browser tools, plus the bridge tool (M6). */
  protected extraTools(): ToolSet {
    return {
      ...createQuickReadTools(this.browserHost),
      ...createDriveTools(this.browserHost, () => this.chromium),
      ...this.bridgeTools(),
    }
  }

  /** Hand a task to the user's local claude / codex / gemini CLI. */
  protected bridgeTools(): ToolSet {
    return {
      local_cli: tool({
        description:
          "Run a self-contained task on the user's own machine with their local AI CLI (claude, codex or gemini), in an isolated temp folder. " +
          "It cannot see this chat or /workspace, so include everything it needs. Output is saved to /workspace/local/. " +
          "If it reports offline or failed, do the work yourself.",
        inputSchema: z.object({
          task: z.string().min(1).max(20_000).describe("The full, self-contained instructions."),
          cli: z.enum(CLI_NAMES).optional().describe("Which CLI. Defaults to the bot's preferred CLI."),
        }),
        execute: async ({ task, cli }) => this.runLocal(task, cli ?? this.state.bridge.cli),
      }),
    }
  }

  protected async runLocal(task: string, cli: CliName) {
    const hub = await this.hub()
    let stream: ReadableStream<string>
    try {
      stream = (await hub.runOnBridge({ botId: this.botId, cli, prompt: task })) as ReadableStream<string>
    } catch (err) {
      const message = String(err instanceof Error ? err.message : err)
      return { status: "offline" as const, message: `${message} Do the work yourself with the cloud tools.` }
    }
    let output = ""
    try {
      const reader = stream.getReader()
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        output += value
        if (output.length > 400_000) output = output.slice(-400_000)
      }
    } catch (err) {
      const message = String(err instanceof Error ? err.message : err)
      if (!output) return { status: "failed" as const, message: `${message} Do the work yourself with the cloud tools.` }
      output += `\n[stopped: ${message}]`
    }
    const file = `local/${fileStamp()}-${cli}.md`
    await this.saveFile(file, `# ${cli} run\n\n## Task\n\n${task}\n\n## Output\n\n${output}`)
    return { status: "done" as const, cli, savedTo: `${WORKSPACE_ROOT}/${file}`, output: clipToolText(output) }
  }

  protected botTools(): ToolSet {
    return {
      set_task: tool({
        description: "Set the one-line description of what you are working on. Shown to the user on the rail and the Mission Board.",
        inputSchema: z.object({ task: z.string().min(1).max(120) }),
        execute: async ({ task }) => {
          this.ctx.storage.kv.put("card_title", task)
          await this.setStatus("working", { task, column: "working", title: task })
          return { ok: true }
        },
      }),
      remember: tool({
        description:
          "Save one durable fact about the user or the work (a preference, a person, a correction). One short plain sentence.",
        inputSchema: z.object({ fact: z.string().min(3).max(300) }),
        execute: async ({ fact }) => {
          const facts = this.memory()
          if (facts.some((f) => f.toLowerCase() === fact.toLowerCase())) return { saved: false, reason: "Already remembered." }
          const next = [...facts, fact].slice(-MAX_MEMORY_FACTS)
          this.ctx.storage.kv.put("memory", next)
          return { saved: true }
        },
      }),
    }
  }

  protected memory(): string[] {
    return this.ctx.storage.kv.get<string[]>("memory") ?? []
  }

  override beforeToolCall(ctx: ToolCallContext): ToolCallDecision | void {
    const looping = this.#guard.check(ctx.toolName, ctx.input)
    if (looping) return { action: "block", reason: looping }
    const decision = decide(this.state.rules, ctx.toolName, { background: this.background })
    if (decision === "block") {
      return { action: "block", reason: blockReason(this.state.rules, ctx.toolName, { background: this.background }) }
    }
    if (this.state.status !== "working" && this.#turnActive) {
      void this.setStatus("working", { column: "working" })
    }
  }

  override afterToolCall(ctx: ToolCallResultContext) {
    if (!ctx.success) return
    const input = (ctx.input ?? {}) as { path?: string }
    const change: ArtifactRef["change"] | null =
      ctx.toolName === "write" ? "created" : ctx.toolName === "edit" ? "modified" : ctx.toolName === "delete" ? "deleted" : null
    if (change && input.path) {
      const path = workspacePath(input.path) ?? input.path
      this.recordArtifact({ path, change, at: Date.now(), toolCallId: ctx.toolCallId })
    }
  }

  protected recordArtifact(ref: ArtifactRef) {
    const rest = this.state.artifacts.filter((a) => a.path !== ref.path)
    // A file written then edited in one run stays "created".
    const prior = this.state.artifacts.find((a) => a.path === ref.path)
    const change = prior?.change === "created" && ref.change === "modified" ? "created" : ref.change
    this.setState({ ...this.state, artifacts: [{ ...ref, change }, ...rest].slice(0, MAX_ARTIFACTS) })
  }

  // ── Workspace for the LiveCanvas (browser callables) ──────────────────

  @callable()
  async getFileTree(): Promise<FileNode> {
    let count = 0
    const walk = async (path: string, depth: number): Promise<FileNode> => {
      const name = path.split("/").pop() || path
      const node: FileNode = { path, name, kind: "dir", children: [] }
      if (depth > MAX_TREE_DEPTH || count > MAX_TREE_ENTRIES) return node
      const entries = await this.workspace.fs.readdir(path).catch(() => [])
      entries.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name))
      for (const e of entries) {
        if (++count > MAX_TREE_ENTRIES) break
        const child = `${path === "/" ? "" : path}/${e.name}`
        if (e.isDirectory) node.children!.push(await walk(child, depth + 1))
        else node.children!.push({ path: child, name: e.name, kind: "file", size: e.size })
      }
      return node
    }
    return walk(WORKSPACE_ROOT, 0)
  }

  @callable()
  async readWorkspaceFile(input: string): Promise<FileContent | { error: string }> {
    const path = workspacePath(input)
    if (!path) return { error: "Only files under /workspace can be opened." }
    const stat = await this.workspace.fs.stat(path).catch(() => null)
    if (!stat || !stat.isFile) return { error: `${path} is not a file.` }
    const stream = await this.workspace.fs.readFile(path)
    const reader = stream.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    while (size < PREVIEW_BYTES) {
      const { value, done } = await reader.read()
      if (done || !value) break
      chunks.push(value)
      size += value.byteLength
    }
    await reader.cancel().catch(() => undefined)
    const bytes = new Uint8Array(size)
    let at = 0
    for (const c of chunks) {
      bytes.set(c, at)
      at += c.byteLength
    }
    const head = bytes.subarray(0, Math.min(bytes.length, PREVIEW_BYTES))
    const binary = head.subarray(0, 8000).includes(0)
    return {
      path,
      content: binary ? "" : new TextDecoder().decode(head),
      truncated: stat.size > PREVIEW_BYTES,
      binary,
    }
  }

  @callable()
  async clearArtifacts() {
    this.setState({ ...this.state, artifacts: [] })
  }

  // ── Settings (browser callables) ──────────────────────────────────────

  @callable()
  async setRule(action: string, level: PermissionLevel) {
    if (!(ACTION_CLASSES as readonly string[]).includes(action)) throw new Error("Unknown action")
    if (!["allow", "ask_first", "block"].includes(level)) throw new Error("Unknown level")
    const rules: PermissionRules = { ...this.state.rules, [action]: level }
    this.setState({ ...this.state, rules })
    return rules
  }

  @callable()
  async updateSettings(patch: { name?: string; role?: string; look?: BotLook; maxSteps?: number; bridge?: Partial<BridgePreference> }) {
    const next = { ...this.state }
    if (patch.look !== undefined) next.look = normalizeLook(patch.look) ?? next.look
    if (typeof patch.name === "string" && patch.name.trim()) next.name = patch.name.trim().slice(0, 40)
    if (typeof patch.role === "string") next.role = patch.role.trim().slice(0, 600)
    if (typeof patch.maxSteps === "number") next.maxSteps = clampSteps(patch.maxSteps, DEFAULT_MAX_STEPS)
    if (patch.bridge) {
      next.bridge = {
        preferLocal: patch.bridge.preferLocal ?? next.bridge.preferLocal,
        cli: patch.bridge.cli && CLI_NAMES.includes(patch.bridge.cli) ? patch.bridge.cli : next.bridge.cli,
      }
    }
    this.setState(next)
    await this.setStatus(this.state.status)
    return this.summary()
  }

  // ── Webhooks ──────────────────────────────────────────────────────────

  /** Turn the webhook on (or get it) and return its path. */
  @callable()
  async getWebhook(): Promise<{ path: string }> {
    let secret = this.ctx.storage.kv.get<string>("hook_secret")
    if (!secret) {
      secret = newSecret()
      this.ctx.storage.kv.put("hook_secret", secret)
    }
    if (!this.state.webhook.enabled) this.setState({ ...this.state, webhook: { ...this.state.webhook, enabled: true } })
    return { path: hookPath(this.botId, encodeHookToken(this.userId, secret)) }
  }

  @callable()
  async rotateWebhook() {
    this.ctx.storage.kv.delete("hook_secret")
    return this.getWebhook()
  }

  @callable()
  async disableWebhook() {
    this.ctx.storage.kv.delete("hook_secret")
    this.setState({ ...this.state, webhook: { ...this.state.webhook, enabled: false } })
  }

  /**
   * DO RPC from the Worker's `/api/hooks/:botId/:token`. Saves the event to
   * /workspace/inbox/webhooks, asks the BACKGROUND_MODEL gatekeeper, and wakes
   * the bot only on WAKE.
   */
  async receiveWebhook(event: {
    secret: string
    body: string
    contentType: string
    source: string
  }): Promise<{ accepted: boolean; decision?: GatekeeperDecision }> {
    const secret = this.ctx.storage.kv.get<string>("hook_secret")
    if (!secret || !this.state.webhook.enabled || !safeEqual(event.secret, secret)) return { accepted: false }
    let pretty = event.body
    if (event.contentType.includes("json")) {
      try {
        pretty = JSON.stringify(JSON.parse(event.body), null, 2)
      } catch {
        // keep the raw body
      }
    }
    const path = `${INBOX}/webhooks/${fileStamp()}.txt`
    await this.workspace.fs.mkdir(`${INBOX}/webhooks`, { recursive: true }).catch(() => undefined)
    await this.workspace.fs.writeFile(path, `source: ${event.source}\ncontent-type: ${event.contentType}\n\n${pretty}`)
    const decision = await runGatekeeper(
      this.env,
      { botName: this.state.name, role: this.state.role, kind: "webhook", subject: event.source, payload: pretty },
      this.modelTags("gatekeeper")
    )
    this.setState({ ...this.state, webhook: { enabled: true, lastEventAt: Date.now(), lastDecision: decision } })
    if (decision.verdict === "WAKE") {
      await this.schedule(1, "wake", {
        origin: "webhook" as TurnOrigin,
        text: `[webhook] ${decision.reason}\nA webhook event arrived from ${event.source}. It is saved at ${path}. Read it and act on it.`,
      })
    }
    return { accepted: true, decision }
  }

  // ── Routines ──────────────────────────────────────────────────────────

  @callable()
  async addRoutine(input: { task: string; schedule: Routine["schedule"]; gatekeeper?: boolean }) {
    const task = input.task?.trim()
    if (!task) throw new Error("A routine needs a task.")
    const routine: Routine = {
      id: crypto.randomUUID().slice(0, 8),
      task: task.slice(0, 500),
      schedule: input.schedule,
      enabled: true,
      gatekeeper: input.gatekeeper ?? true,
    }
    routine.scheduleId = await this.scheduleRoutine(routine)
    this.setState({ ...this.state, routines: [...this.state.routines, routine] })
    if (this.state.status === "idle") await this.setStatus("scheduled")
    return routine
  }

  @callable()
  async setRoutineEnabled(id: string, enabled: boolean) {
    const routines = await Promise.all(
      this.state.routines.map(async (r) => {
        if (r.id !== id || r.enabled === enabled) return r
        if (r.scheduleId) await this.cancelSchedule(r.scheduleId).catch(() => false)
        const next: Routine = { ...r, enabled, scheduleId: undefined }
        if (enabled) next.scheduleId = await this.scheduleRoutine(next)
        return next
      })
    )
    this.setState({ ...this.state, routines })
    if (!this.#turnActive) await this.setStatus(this.idleStatus())
  }

  @callable()
  async removeRoutine(id: string) {
    const routine = this.state.routines.find((r) => r.id === id)
    if (routine?.scheduleId) await this.cancelSchedule(routine.scheduleId).catch(() => false)
    this.setState({ ...this.state, routines: this.state.routines.filter((r) => r.id !== id) })
    if (!this.#turnActive) await this.setStatus(this.idleStatus())
  }

  @callable()
  async runRoutineNow(id: string) {
    await this.runRoutine({ id, force: true })
  }

  protected async scheduleRoutine(routine: Routine) {
    const payload = { id: routine.id }
    const s =
      routine.schedule.kind === "cron"
        ? await this.schedule(routine.schedule.cron, "runRoutine", payload)
        : await this.scheduleEvery(Math.max(60, Math.round(routine.schedule.seconds)), "runRoutine", payload)
    return s.id
  }

  /** Scheduler callback. Asks the gatekeeper first when the routine wants it. */
  async runRoutine(payload: { id: string; force?: boolean }) {
    const routine = this.state.routines.find((r) => r.id === payload.id)
    if (!routine || (!routine.enabled && !payload.force)) return
    let decision: GatekeeperDecision | undefined
    if (routine.gatekeeper && !payload.force) {
      const since = routine.lastRunAt ?? 0
      const fresh = (await this.workspace.fs.find(INBOX, "**/*", { limit: 50 }).catch(() => []))
        .filter((e) => e.type === "file")
        .map((e) => e.path)
      const payloadText = [
        `Time (UTC): ${new Date().toISOString()}`,
        `Last run: ${since ? new Date(since).toISOString() : "never"}`,
        fresh.length ? `Inbox files:\n${fresh.slice(-20).join("\n")}` : "Inbox is empty.",
      ].join("\n")
      decision = await runGatekeeper(
        this.env,
        { botName: this.state.name, role: this.state.role, kind: "routine", subject: routine.task, payload: payloadText },
        this.modelTags("gatekeeper")
      )
    }
    this.setState({
      ...this.state,
      routines: this.state.routines.map((r) =>
        r.id === routine.id ? { ...r, lastRunAt: Date.now(), lastDecision: decision ?? r.lastDecision } : r
      ),
    })
    if (decision?.verdict === "IGNORE") return
    await this.wake({ origin: "routine", text: `[routine] ${routine.task}` })
  }

  /** Start a background turn with a synthetic user message. */
  async wake(payload: { origin: TurnOrigin; text: string }) {
    const message: UIMessage = {
      id: crypto.randomUUID(),
      role: "user",
      parts: [{ type: "text", text: payload.text }],
      metadata: { origin: payload.origin, at: Date.now() } satisfies TurnMeta,
    }
    await this.saveMessages([message])
  }

  // ── Browser and human takeover ────────────────────────────────────────

  #chromium?: BrowserRuntime

  /** One persistent Chromium session per bot, created on first use. */
  protected get chromium(): BrowserRuntime {
    this.#chromium ??= createChromium({ ctx: this.ctx, browser: this.env.BROWSER, loader: this.env.LOADER })
    return this.#chromium
  }

  protected get browserHost(): BrowserHost {
    const engine: QuickEngine = (this.env.QUICK_ACTION_ENGINE as string) === "chromium" ? "chromium" : "kitesurf"
    return {
      ctx: this.ctx,
      browser: this.env.BROWSER,
      loader: this.env.LOADER,
      engine,
      save: (relative, content) => this.saveFile(relative, content),
      emit: (event) => this.emit(event),
    }
  }

  /** Feed the takeover state machine and broadcast the new phase. */
  protected emit(event: TakeoverEvent) {
    const next = transition(this.state.browser, event)
    if (next !== this.state.browser) this.setState({ ...this.state, browser: next })
  }

  /** Write a file under /workspace and list it as an artifact. */
  protected async saveFile(relative: string, content: string) {
    const path = workspacePath(relative)
    if (!path) throw new Error(`${relative} is outside /workspace`)
    await this.workspace.fs.mkdir(path.slice(0, path.lastIndexOf("/")), { recursive: true })
    await this.workspace.fs.writeFile(path, content)
    this.recordArtifact({ path, change: "created", at: Date.now() })
    return path
  }

  /** Fetch fresh Live View URLs for the bot's session (valid ~5 minutes). */
  protected async refreshLiveView() {
    try {
      const view = await this.chromium.connector.liveView({ mode: "tab" })
      const pages = (view?.targets ?? []).filter((t) => t.type === undefined || t.type === "page")
      const real = pages.filter((t) => t.pageUrl && t.pageUrl !== "about:blank")
      const target = real[real.length - 1] ?? pages[0]
      if (!target) return null
      this.emit({ type: "live_view", url: target.url, pageUrl: target.pageUrl, title: target.title, at: Date.now() })
      return target.url
    } catch (err) {
      console.warn("Live View unavailable", String(err))
      return null
    }
  }

  /** The LiveCanvas asks for a Live View URL (fresh one when stale). */
  @callable()
  async getLiveView() {
    if (liveViewFresh(this.state.browser)) return this.state.browser.liveViewUrl ?? null
    return this.refreshLiveView()
  }

  /** The user opened Live View to sign in. */
  @callable()
  async beginTakeover() {
    const url = await this.getLiveView()
    this.emit({ type: "user_took_control" })
    return url
  }

  /**
   * The user pressed "I'm done". The client also approves the paused
   * request_login call, which resumes the turn.
   */
  @callable()
  async finishTakeover() {
    this.emit({ type: "user_done" })
  }

  /** The user cancelled the hand-off. The client rejects the paused call. */
  @callable()
  async cancelTakeover() {
    this.emit({ type: "user_cancelled" })
  }

  /** Close the Chromium session (sign-ins in it are lost). */
  @callable()
  async closeBrowser() {
    await this.chromium.connector.closeSession().catch(() => undefined)
    this.emit({ type: "session_closed" })
  }

  // ── Debug helpers used by tests and the UI ────────────────────────────

  /** Which tools exist, with the decision each would get now. */
  @callable()
  async toolPolicy() {
    const names = Object.keys(this.getTools())
    return names.map((name) => ({
      name,
      actionClass: TOOL_CLASS[name] ?? null,
      decision: decide(this.state.rules, name),
    }))
  }
}
