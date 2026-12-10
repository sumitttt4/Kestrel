/**
 * The in-memory backend for `/demo`. It answers the same calls the live app
 * makes over WebSockets (`agent.stub.*`, the chat hook) with scripted,
 * timed updates, so the real screens run unchanged. Nothing here touches
 * the network: no fetch, no WebSocket, no Durable Object.
 */
import type { UIMessage } from "ai"
import type {
  BotLook,
  ActionClass,
  BoardColumn,
  BotState,
  BotSummary,
  FileContent,
  FileNode,
  HubState,
  InstalledSkill,
  MissionCard,
  PermissionLevel,
  Routine,
} from "@/shared/protocol"
import { normalizeLook } from "@/shared/protocol"
import { TAKEOVER_TOOL } from "@/shared/tools"
import type { BotStub } from "../lib/bot-context"
import type { HubStub } from "../lib/hub-context"
import { DIFF_MD, LIVE_VIEW_URL, SKILL_PREVIEW, createSeed, newBotSeed, treeOf } from "./fixtures"
import type { DemoSeed } from "./fixtures"

export type ChatStatus = "ready" | "submitted" | "streaming" | "error"

export interface DemoBot {
  state: BotState
  messages: UIMessage[]
  status: ChatStatus
  files: Record<string, string>
  tree: FileNode
}

type Part = Record<string, unknown> & { type: string }

const BINARY = /\.(pdf|png|jpe?g|gif|zip)$/i

/** Delays, in ms, between scripted beats. Tests run them on fake timers. */
const BEAT = { think: 550, step: 750, chunk: 32, done: 250 }

let seq = 0
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}`

export class DemoStore {
  hub: HubState
  bots: Record<string, DemoBot>
  private listeners = new Set<() => void>()
  private timers = new Map<string, Set<ReturnType<typeof setTimeout>>>()

  constructor(seed: DemoSeed = createSeed()) {
    this.hub = seed.hub
    this.bots = Object.fromEntries(Object.entries(seed.bots).map(([id, b]) => [id, { ...b, status: "ready" as ChatStatus }]))
  }

  // ── Subscription (for useSyncExternalStore) ───────────────────────────

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  getHub = () => this.hub
  getBot = (id: string): DemoBot | undefined => this.bots[id]

  private emit() {
    for (const fn of this.listeners) fn()
  }

  /** Cancel every pending scripted beat. */
  dispose() {
    for (const set of this.timers.values()) for (const t of set) clearTimeout(t)
    this.timers.clear()
  }

  private later(botId: string, ms: number, fn: () => void) {
    const set = this.timers.get(botId) ?? new Set()
    this.timers.set(botId, set)
    const t = setTimeout(() => {
      set.delete(t)
      if (this.bots[botId]) fn()
    }, ms)
    set.add(t)
  }

  /** Run beats one after another; each returns how long to wait before the next. */
  private script(botId: string, beats: Array<() => number | void>) {
    const run = (i: number) => {
      if (i >= beats.length) return
      const wait = beats[i]() ?? 0
      this.later(botId, wait, () => run(i + 1))
    }
    run(0)
  }

  // ── State helpers (always replace, never mutate: React compares refs) ──

  private setHub(patch: Partial<HubState>) {
    this.hub = { ...this.hub, ...patch }
    this.emit()
  }

  private setBot(id: string, patch: Partial<DemoBot>) {
    const bot = this.bots[id]
    if (!bot) return
    this.bots = { ...this.bots, [id]: { ...bot, ...patch } }
    this.emit()
  }

  private patchState(id: string, patch: Partial<BotState>) {
    const bot = this.bots[id]
    if (!bot) return
    const state = { ...bot.state, ...patch }
    this.setBot(id, { state })
    const summary: BotSummary = { id, name: state.name, role: state.role, look: state.look, status: state.status, activeTask: state.activeTask, updatedAt: Date.now() }
    this.setHub({ bots: this.hub.bots.map((b) => (b.id === id ? summary : b)) })
  }

  private patchBrowser(id: string, patch: Partial<BotState["browser"]>) {
    const bot = this.bots[id]
    if (bot) this.patchState(id, { browser: { ...bot.state.browser, ...patch, updatedAt: Date.now() } })
  }

  /** Move the bot's open card (or a new one) to a column. */
  private setCard(botId: string, column: BoardColumn, detail?: string, title?: string, source: MissionCard["source"] = "chat") {
    const now = Date.now()
    const open = this.hub.board.filter((c) => c.botId === botId && c.column !== "completed").sort((a, b) => b.updatedAt - a.updatedAt)[0]
    if (open && !title) {
      this.setHub({ board: this.hub.board.map((c) => (c.id === open.id ? { ...c, column, detail, updatedAt: now } : c)) })
      return
    }
    const bot = this.bots[botId]
    const card: MissionCard = { id: uid("card"), botId, botName: bot?.state.name ?? botId, title: title ?? bot?.state.activeTask ?? "Task", column, detail, source, createdAt: now, updatedAt: now }
    this.setHub({ board: [card, ...this.hub.board] })
  }

  private messages(botId: string) {
    return this.bots[botId]?.messages ?? []
  }

  private updatePart(botId: string, match: (p: Part) => boolean, fn: (p: Part) => Part) {
    const messages = this.messages(botId).map((m) => {
      if (!m.parts.some((p) => match(p as unknown as Part))) return m
      return { ...m, parts: m.parts.map((p) => (match(p as unknown as Part) ? (fn(p as unknown as Part) as unknown as UIMessage["parts"][number]) : p)) }
    })
    this.setBot(botId, { messages })
  }

  /** Add parts to the last assistant message, or start one. */
  private appendParts(botId: string, ...parts: Part[]) {
    const messages = [...this.messages(botId)]
    const last = messages[messages.length - 1]
    const add = parts as unknown as UIMessage["parts"]
    if (last?.role === "assistant") messages[messages.length - 1] = { ...last, parts: [...last.parts, ...add] }
    else messages.push({ id: uid("a"), role: "assistant", parts: add })
    this.setBot(botId, { messages })
  }

  /** A tool step that runs, then finishes. */
  private step(botId: string, tool: string, input: unknown, output: unknown): Array<() => number> {
    const toolCallId = uid("call")
    return [
      () => {
        this.appendParts(botId, { type: `tool-${tool}`, toolCallId, state: "input-available", input })
        return BEAT.step
      },
      () => {
        this.updatePart(botId, (p) => p.toolCallId === toolCallId, (p) => ({ ...p, state: "output-available", output }))
        return BEAT.done
      },
    ]
  }

  /** Stream text into a new text part, a few words at a time. */
  private stream(botId: string, text: string): Array<() => number> {
    const marker = uid("text")
    const words = text.split(/(?<=\s)/)
    const beats: Array<() => number> = [
      () => {
        this.setBot(botId, { status: "streaming" })
        this.appendParts(botId, { type: "text", text: "", state: "streaming", [MARK]: marker })
        return BEAT.chunk
      },
    ]
    for (let i = 0; i < words.length; i += 3) {
      const upto = words.slice(0, i + 3).join("")
      beats.push(() => {
        this.updatePart(botId, (p) => p[MARK] === marker, (p) => ({ ...p, text: upto }))
        return BEAT.chunk
      })
    }
    beats.push(() => {
      this.updatePart(botId, (p) => p[MARK] === marker, (p) => ({ ...p, text, state: "done" }))
      return 0
    })
    return beats
  }

  private addFile(botId: string, path: string, content: string, change: "created" | "modified" = "created") {
    const bot = this.bots[botId]
    if (!bot) return
    const files = { ...bot.files, [path]: content }
    const artifacts = [{ path, change, at: Date.now() }, ...bot.state.artifacts.filter((a) => a.path !== path)]
    this.setBot(botId, { files, tree: treeOf(files, emptyDirs(bot.tree)) })
    this.patchState(botId, { artifacts })
  }

  private finish(botId: string, detail: string, status: BotState["status"] = "idle") {
    this.setBot(botId, { status: "ready" })
    this.patchState(botId, { status, activeTask: status === "idle" ? undefined : this.bots[botId]?.state.activeTask })
    this.setCard(botId, "completed", detail)
  }

  // ── Chat (stands in for useAgentChat) ─────────────────────────────────

  sendMessage(botId: string, text: string, origin: "chat" | "routine" = "chat") {
    const bot = this.bots[botId]
    const clean = text.trim()
    if (!bot || !clean) return
    const task = clean.replace(/^\[routine\]\s*/, "")
    const short = task.length > 80 ? `${task.slice(0, 77)}…` : task
    const user: UIMessage = { id: uid("u"), role: "user", metadata: { origin, at: Date.now() }, parts: [{ type: "text", text: clean }] }
    this.setBot(botId, { messages: [...bot.messages, user], status: "submitted" })
    this.patchState(botId, { status: "working", activeTask: short })
    this.setCard(botId, "working", "Working on it", short, origin)

    const { tool, input, output, reply } = replyFor(bot.state, task)
    this.script(botId, [
      () => BEAT.think,
      ...this.step(botId, "set_task", { task: short }, { ok: true }),
      ...this.step(botId, tool, input, output),
      ...this.stream(botId, reply),
      () => {
        this.finish(botId, "Replied in chat")
        return 0
      },
    ])
  }

  /** Approve or deny a paused tool call (stands in for addToolApprovalResponse). */
  respond(botId: string, approvalId: string, approved: boolean, reason?: string) {
    const part = this.messages(botId)
      .flatMap((m) => m.parts as unknown as Part[])
      .find((p) => (p.approval as { id?: string } | undefined)?.id === approvalId && p.state === "approval-requested")
    if (!part) return
    const toolCallId = part.toolCallId as string
    const tool = part.type.slice(5)
    const isPart = (p: Part) => p.toolCallId === toolCallId

    if (!approved) {
      this.updatePart(botId, isPart, (p) => ({ ...p, state: "output-denied", approval: { id: approvalId, approved: false, reason } }))
      if (tool === TAKEOVER_TOOL) this.patchBrowser(botId, { phase: "idle", liveViewUrl: undefined, toolCallId: undefined, instructions: undefined })
      this.patchState(botId, { status: "working" })
      const text =
        tool === TAKEOVER_TOOL
          ? "Okay, I stopped here. I'll try the portal again on the next scheduled run, or you can ask me to retry now."
          : "Okay, I won't run it. Everything I found by reading the pages is already in `reports/pricing-dec-10.md`."
      this.script(botId, [
        () => BEAT.think,
        ...this.stream(botId, text),
        () => {
          this.finish(botId, tool === TAKEOVER_TOOL ? "Sign-in cancelled" : "You declined the script")
          return 0
        },
      ])
      return
    }

    this.updatePart(botId, isPart, (p) => ({ ...p, state: "approval-responded", approval: { id: approvalId, approved: true } }))
    this.setBot(botId, { status: "streaming" })
    this.patchState(botId, { status: "working" })

    if (tool === TAKEOVER_TOOL) {
      this.setCard(botId, "working", "Downloading invoices")
      this.patchBrowser(botId, { phase: "driving", toolCallId: undefined, instructions: undefined, pageUrl: "https://billing.northwind.io/invoices/2026-11", title: "Invoices · November 2026" })
      this.script(botId, [
        () => BEAT.step,
        () => {
          this.updatePart(botId, isPart, (p) => ({ ...p, state: "output-available", output: { status: "user_finished" } }))
          return BEAT.done
        },
        ...this.step(
          botId,
          "browser_execute",
          { description: "Download the three November invoices", code: "for (const link of await page.$$('a.invoice-pdf')) await link.click()" },
          { downloaded: 3, folder: "/workspace/invoices/2026-11" }
        ),
        () => {
          for (const n of ["001", "002", "003"]) this.addFile(botId, `/workspace/invoices/2026-11/INV-11-${n}.pdf`, "%PDF-1.7")
          return 0
        },
        ...this.step(
          botId,
          "write",
          { path: "/workspace/reconcile/2026-11.csv", content: "invoice,vendor,amount,status" },
          { path: "/workspace/reconcile/2026-11.csv", bytes: 164 }
        ),
        () => {
          this.addFile(
            botId,
            "/workspace/reconcile/2026-11.csv",
            "invoice,vendor,amount,status\nINV-11-001,Northwind,1240.00,matched\nINV-11-002,Northwind,92.00,matched\nINV-11-003,Acme,3020.00,flagged: $120 over the PO\n"
          )
          this.patchBrowser(botId, { phase: "idle", liveViewUrl: undefined })
          return 0
        },
        ...this.stream(
          botId,
          "Thanks, I'm back in. I downloaded the three November invoices to `invoices/2026-11/` and filled in `reconcile/2026-11.csv`.\n\n- **2 match** their purchase orders.\n- **INV-11-003** from Acme is **$120 over** the PO, so I flagged it for you.\n\nThe browser session stays signed in for next month's run."
        ),
        () => {
          this.finish(botId, "3 invoices downloaded, 1 flagged")
          return 0
        },
      ])
      return
    }

    // Any other approval: run the command, then report.
    this.setCard(botId, "working", "Running the approved command")
    this.script(botId, [
      () => BEAT.step + 300,
      () => {
        this.updatePart(botId, isPart, (p) => ({
          ...p,
          state: "output-available",
          output: { exitCode: 0, stdout: "Read 2 tables, 6 plans\n1 change: acme/Team 25 -> 29 (+16%)\nWrote reports/diff.md" },
        }))
        this.addFile(botId, "/workspace/reports/diff.md", DIFF_MD)
        return BEAT.done
      },
      ...this.stream(
        botId,
        "The script ran cleanly and saved the table to `reports/diff.md`.\n\nAcme's **Team** plan is the only change: **$25 → $29** per seat (+16%). Northwind is flat. I'll retry Contoso on the next hourly run and add it to the report if the page is back."
      ),
      () => {
        this.finish(botId, "Saved reports/diff.md")
        return 0
      },
    ])
  }

  /** Stop the current scripted turn. */
  stop(botId: string) {
    for (const t of this.timers.get(botId) ?? []) clearTimeout(t)
    this.timers.delete(botId)
    this.updatePart(botId, (p) => p.state === "input-available" || p.state === "streaming", (p) =>
      p.type === "text" ? { ...p, state: "done" } : { ...p, state: "output-error", errorText: "Stopped by you." }
    )
    this.finish(botId, "Stopped by you")
  }

  // ── Hub RPC (stands in for UserHub's agent.stub) ──────────────────────

  readonly hubStub = withFallback<HubStub>({
    createBot: async ({ name, role, look }: { name: string; role?: string; look?: BotLook }) => {
      const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "bot"
      let id = base
      for (let n = 2; this.bots[id]; n++) id = `${base}-${n}`
      const seed = newBotSeed(id, name.trim(), role?.trim() ?? "")
      seed.state.look = normalizeLook(look)
      this.bots = { ...this.bots, [id]: { ...seed, status: "ready" } }
      const summary: BotSummary = { id, name: seed.state.name, role: seed.state.role, look: seed.state.look, status: "idle", updatedAt: Date.now() }
      this.setHub({ bots: [...this.hub.bots, summary] })
      return summary
    },
    deleteBot: async (botId: string) => {
      for (const t of this.timers.get(botId) ?? []) clearTimeout(t)
      const { [botId]: _gone, ...rest } = this.bots
      this.bots = rest
      this.setHub({ bots: this.hub.bots.filter((b) => b.id !== botId), board: this.hub.board.filter((c) => c.botId !== botId) })
    },
    clearCompleted: async () => this.setHub({ board: this.hub.board.filter((c) => c.column !== "completed") }),
    dismissCard: async (cardId: string) => this.setHub({ board: this.hub.board.filter((c) => c.id !== cardId) }),
    inspectSkill: async ({ source }: { source: string }) => {
      await sleep(600)
      if (!source.trim()) return { error: "Paste a GitHub URL, an `npx skills add` command, or a site.", candidates: [] }
      return { preview: SKILL_PREVIEW }
    },
    installSkill: async (input: { source: string; commit: string; path?: string; digest: string; scope: "all" | string[] }) => {
      const p = SKILL_PREVIEW
      const skill: InstalledSkill = {
        id: `${p.source}-${p.path ?? p.name}`.replace(/[^a-z0-9]+/gi, "-").toLowerCase(),
        name: p.name,
        description: p.description,
        source: p.source,
        commit: input.commit,
        path: input.path,
        files: p.files.filter((f) => !p.skipped.includes(f.path)),
        skillMd: p.skillMd,
        scope: input.scope,
        digest: input.digest,
        installedAt: Date.now(),
      }
      this.setHub({ skills: [...this.hub.skills.filter((s) => s.id !== skill.id), skill] })
      return skill
    },
    setSkillScope: async (id: string, scope: "all" | string[]) =>
      this.setHub({ skills: this.hub.skills.map((s) => (s.id === id ? { ...s, scope } : s)) }),
    removeSkill: async (id: string) => this.setHub({ skills: this.hub.skills.filter((s) => s.id !== id) }),
    hasBot: async (botId: string) => Boolean(this.bots[botId]),
  })

  // ── Bot RPC (stands in for BotAgent's agent.stub) ─────────────────────

  private botStubs = new Map<string, BotStub>()

  botStub(botId: string): BotStub {
    const cached = this.botStubs.get(botId)
    if (cached) return cached
    const state = () => this.bots[botId]?.state
    const stub = withFallback<BotStub>({
      getFileTree: async () => this.bots[botId]?.tree ?? treeOf({}),
      readWorkspaceFile: async (path: string): Promise<FileContent | { error: string }> => {
        await sleep(80)
        const content = this.bots[botId]?.files[path]
        if (content === undefined) return { error: `${path} does not exist.` }
        return BINARY.test(path) ? { path, content: "", truncated: false, binary: true } : { path, content, truncated: false, binary: false }
      },
      clearArtifacts: async () => this.patchState(botId, { artifacts: [] }),
      setRule: async (action: string, level: PermissionLevel) => {
        const s = state()
        if (s) this.patchState(botId, { rules: { ...s.rules, [action as ActionClass]: level } })
      },
      updateSettings: async (patch: { name?: string; role?: string; look?: BotLook; maxSteps?: number; bridge?: Partial<BotState["bridge"]> }) => {
        const s = state()
        if (!s) return
        this.patchState(botId, {
          ...(patch.name !== undefined && { name: patch.name.trim() || s.name }),
          ...(patch.role !== undefined && { role: patch.role.trim() }),
          ...(normalizeLook(patch.look) && { look: normalizeLook(patch.look) }),
          ...(patch.maxSteps !== undefined && { maxSteps: patch.maxSteps }),
          ...(patch.bridge && { bridge: { ...s.bridge, ...patch.bridge } }),
        })
      },
      getWebhook: async () => {
        const s = state()
        if (s && !s.webhook.enabled) this.patchState(botId, { webhook: { ...s.webhook, enabled: true } })
        return { path: `/api/hooks/${botId}/demo-only-not-a-real-token` }
      },
      rotateWebhook: async () => ({ path: `/api/hooks/${botId}/demo-only-rotated-${Date.now().toString(36)}` }),
      disableWebhook: async () => {
        const s = state()
        if (s) this.patchState(botId, { webhook: { enabled: false } })
      },
      addRoutine: async (input: { task: string; schedule: Routine["schedule"]; gatekeeper?: boolean }) => {
        const s = state()
        if (!s) return
        const routine: Routine = { id: uid("r"), task: input.task, schedule: input.schedule, enabled: true, gatekeeper: input.gatekeeper ?? true }
        this.patchState(botId, { routines: [...s.routines, routine], status: s.status === "idle" ? "scheduled" : s.status })
        return routine
      },
      setRoutineEnabled: async (id: string, enabled: boolean) => {
        const s = state()
        if (s) this.patchState(botId, { routines: s.routines.map((r) => (r.id === id ? { ...r, enabled } : r)) })
      },
      removeRoutine: async (id: string) => {
        const s = state()
        if (s) this.patchState(botId, { routines: s.routines.filter((r) => r.id !== id) })
      },
      runRoutineNow: async (id: string) => {
        const r = state()?.routines.find((x) => x.id === id)
        if (r) this.sendMessage(botId, `[routine] ${r.task}`, "routine")
      },
      getLiveView: async () => {
        const s = state()
        return s && s.browser.phase !== "idle" && s.browser.phase !== "reading" ? LIVE_VIEW_URL : null
      },
      beginTakeover: async () => {
        this.patchBrowser(botId, { phase: "user_in_control", liveViewUrl: LIVE_VIEW_URL, liveViewFetchedAt: Date.now() })
        return LIVE_VIEW_URL
      },
      finishTakeover: async () => this.patchBrowser(botId, { phase: "takeover_complete" }),
      cancelTakeover: async () => this.patchBrowser(botId, { phase: "idle", liveViewUrl: undefined }),
      closeBrowser: async () => this.patchBrowser(botId, { phase: "idle", liveViewUrl: undefined }),
    })
    this.botStubs.set(botId, stub)
    return stub
  }
}

/** Marks the text part being streamed, so later chunks can find it. */
const MARK = "__demoStream"

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

function emptyDirs(tree: FileNode): string[] {
  const out: string[] = []
  const walk = (n: FileNode) => {
    if (n.kind !== "dir") return
    if (!n.children?.length && n.path !== "/workspace") out.push(n.path)
    n.children?.forEach(walk)
  }
  walk(tree)
  return out
}

/**
 * Methods the demo does not script resolve to `undefined`, so an unexpected
 * call never throws and never reaches the network.
 */
function withFallback<T extends object>(impl: Record<string, (...args: never[]) => unknown>): T {
  return new Proxy(impl, {
    get: (target, key) => (typeof key === "string" && key in target ? target[key] : async () => undefined),
  }) as unknown as T
}

/** The scripted turn for a typed prompt: one tool step, then a reply. */
function replyFor(bot: BotState, task: string) {
  const footer = "\n\n_This is the interactive demo, so the reply is scripted in your browser. Deploy Kestrel to run it with a real model, workspace and browser._"
  switch (bot.id) {
    case "scout":
      return {
        tool: "web_read",
        input: { url: "https://acme.dev/pricing" },
        output: { engine: "kitesurf", markdown: "Starter $9 · Team $29 · Scale $99 per seat per month. Annual billing saves 20%." },
        reply: `I re-read Acme's pricing page with a quick read (no browser needed). Nothing moved since this morning: Starter **$9**, Team **$29**, Scale **$99**.\n\nFor "${task}", I'd start from the saved tables in \`data/\` and add the result to this week's brief.${footer}`,
      }
    case "ledger":
      return {
        tool: "read",
        input: { path: "/workspace/reconcile/2026-10.csv" },
        output: { content: "invoice,vendor,amount,status\nINV-10-001,Northwind,1240.00,matched\nINV-10-002,Northwind,86.50,matched\nINV-10-003,Acme,2900.00,flagged" },
        reply: `I checked last month's reconcile sheet first: 2 of 3 invoices matched and one Acme invoice was flagged.\n\nFor "${task}", I'll follow the same steps: download from each portal, match against the POs, and flag anything that differs by more than $50.${footer}`,
      }
    case "triage":
      return {
        tool: "web_read",
        input: { url: "https://status.example.com" },
        output: { engine: "kitesurf", markdown: "api-gateway: Degraded performance · all other systems operational" },
        reply: `The status page shows **api-gateway: degraded performance**, which matches the PagerDuty webhook. Under \`rules.md\` that's a partial outage, so it's worth a ticket.\n\nFor "${task}", I'd open one ticket and link the two alerts instead of filing duplicates.${footer}`,
      }
    default:
      return {
        tool: "read",
        input: { path: "/workspace/README.md" },
        output: { content: `# ${bot.name}\n\n${bot.role}` },
        reply: `I read my job description first so I stay on task.\n\nFor "${task}", I'd break it into small steps, keep notes in \`/workspace\`, and stop to ask you before anything my rules mark as *ask first*.${footer}`,
      }
  }
}
