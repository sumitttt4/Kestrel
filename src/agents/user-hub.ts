import { Agent, callable, getAgentByName } from "agents"
import type { Connection, ConnectionContext, WSMessage } from "agents"
import {
  BRIDGE_HEADER,
  BRIDGE_PROTOCOL_VERSION,
  CLI_NAMES,
  OFFLINE_BRIDGE,
  botInstanceName,
  normalizeLook,
  parseBridgeUp,
} from "@/shared/protocol"
import type {
  BotLook,
  BotSummary,
  BridgeDownMessage,
  BridgeUpMessage,
  CliName,
  HubEvent,
  HubState,
  InstalledSkill,
  MissionCard,
  SkillPreview,
} from "@/shared/protocol"
import type { BotAgent } from "./bot-agent"
import { upsertCard } from "@/shared/board"
import { MAX_SKILLS, SkillError, fetchPinned, inspectSkill, skillsForBot, toInstalled } from "./skills"

const MAX_BOTS = 24
const BRIDGE_JOB_TIMEOUT_MS = 10 * 60_000
const BRIDGE_STALE_MS = 90_000

interface ConnectionMeta {
  bridge?: boolean
}

/** A job running on the local bridge, fed by its chunk messages. */
interface BridgeJob {
  botId: string
  controller: ReadableStreamDefaultController<string>
  timer: ReturnType<typeof setTimeout>
  output: string
}

export class BridgeOffline extends Error {
  constructor() {
    super("The local bridge is offline.")
  }
}

/**
 * One per user (instance name = userId): the bot roster, the cross-bot
 * Mission Board, installed skills, and the local CLI bridge connection.
 */
export class UserHub extends Agent<Env, HubState> {
  initialState: HubState = { bots: [], board: [], skills: [], bridge: OFFLINE_BRIDGE }

  /** In memory: jobs streaming from the bridge. Lost on restart (the RPC dies too). */
  #jobs = new Map<string, BridgeJob>()

  protected bot(botId: string) {
    return getAgentByName(
      this.env.BotAgent as unknown as DurableObjectNamespace<BotAgent>,
      botInstanceName(this.name, botId)
    )
  }

  async onStart() {
    // If no bridge socket survived the restart, it is offline.
    if (this.state.bridge.online && !this.bridgeConnection()) {
      this.setState({ ...this.state, bridge: { ...this.state.bridge, online: false } })
    }
  }

  // ── Roster ────────────────────────────────────────────────────────────

  /** DO RPC: whether this user has a bot with this id. */
  async hasBot(botId: string) {
    return this.state.bots.some((b) => b.id === botId)
  }

  @callable()
  async createBot(input: { name: string; role?: string; look?: BotLook }): Promise<BotSummary> {
    const name = input.name?.trim().slice(0, 40)
    if (!name) throw new Error("A bot needs a name.")
    if (this.state.bots.length >= MAX_BOTS) throw new Error(`You can have up to ${MAX_BOTS} bots.`)
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "bot"
    let id = base
    for (let n = 2; this.state.bots.some((b) => b.id === id); n++) id = `${base}-${n}`
    const bot = await this.bot(id)
    const summary = (await bot.init({ id, name, role: input.role?.trim() ?? "", look: normalizeLook(input.look) })) as BotSummary
    this.setState({ ...this.state, bots: [...this.state.bots, summary] })
    return summary
  }

  @callable()
  async deleteBot(botId: string) {
    if (!(await this.hasBot(botId))) return
    this.setState({
      ...this.state,
      bots: this.state.bots.filter((b) => b.id !== botId),
      board: this.state.board.filter((c) => c.botId !== botId),
      skills: this.state.skills.map((s) =>
        Array.isArray(s.scope) ? { ...s, scope: s.scope.filter((id) => id !== botId) } : s
      ),
    })
    const bot = await this.bot(botId)
    await bot.wipe().catch((err: unknown) => console.warn("wipe failed", String(err)))
  }

  /**
   * DO RPC from a bot: its latest summary, and optionally the card for its
   * current unit of work.
   */
  async reportBot(summary: BotSummary, card?: MissionCard) {
    if (!this.state.bots.some((b) => b.id === summary.id)) return
    const bots = this.state.bots.map((b) => (b.id === summary.id ? summary : b))
    let board = this.state.board
    if (card) board = upsertCard(board, card)
    // A renamed bot renames its cards.
    board = board.map((c) => (c.botId === summary.id && c.botName !== summary.name ? { ...c, botName: summary.name } : c))
    this.setState({ ...this.state, bots, board })
  }

  @callable()
  async clearCompleted() {
    this.setState({ ...this.state, board: this.state.board.filter((c) => c.column !== "completed") })
  }

  @callable()
  async dismissCard(cardId: string) {
    this.setState({ ...this.state, board: this.state.board.filter((c) => c.id !== cardId) })
  }

  // ── Skills (read-only, commit-pinned) ─────────────────────────────────

  /** Look at a skill source without installing it. Reads SKILL.md only. */
  @callable()
  async inspectSkill(input: { source: string; pick?: string }): Promise<{ preview: SkillPreview } | { error: string; candidates: string[] }> {
    try {
      return { preview: await inspectSkill(input.source, input.pick, this.skillFetchOptions()) }
    } catch (err) {
      if (err instanceof SkillError) return { error: err.message, candidates: err.candidates }
      return { error: `Couldn't inspect that source: ${String(err instanceof Error ? err.message : err)}`, candidates: [] }
    }
  }

  /**
   * Pin a previewed skill. The hub re-fetches it at the exact commit and
   * checks the digest, so the browser can't hand it altered content.
   */
  @callable()
  async installSkill(input: { source: string; commit: string; path?: string; digest: string; scope: "all" | string[] }) {
    const scope = this.cleanScope(input.scope)
    const preview = await fetchPinned(input, this.skillFetchOptions())
    const skill = toInstalled(preview, scope)
    const existing = this.state.skills.find((s) => s.id === skill.id)
    if (!existing && this.state.skills.length >= MAX_SKILLS) throw new Error(`You can pin up to ${MAX_SKILLS} skills.`)
    // Re-pinning merges scopes rather than dropping bots.
    if (existing) skill.scope = mergeScope(existing.scope, scope)
    const skills = existing ? this.state.skills.map((s) => (s.id === skill.id ? skill : s)) : [...this.state.skills, skill]
    this.setState({ ...this.state, skills })
    return { id: skill.id }
  }

  @callable()
  async setSkillScope(id: string, scope: "all" | string[]) {
    const clean = this.cleanScope(scope)
    this.setState({ ...this.state, skills: this.state.skills.map((s) => (s.id === id ? { ...s, scope: clean } : s)) })
  }

  @callable()
  async removeSkill(id: string) {
    this.setState({ ...this.state, skills: this.state.skills.filter((s) => s.id !== id) })
  }

  /** GITHUB_TOKEN is optional: set it as a secret to lift GitHub's rate limit. */
  protected skillFetchOptions() {
    const token = (this.env as unknown as { GITHUB_TOKEN?: unknown }).GITHUB_TOKEN
    return { githubToken: typeof token === "string" ? token : undefined }
  }

  /** DO RPC from a bot: the skills pinned to it. */
  async skillsFor(botId: string): Promise<InstalledSkill[]> {
    return skillsForBot(this.state.skills, botId)
  }

  protected cleanScope(scope: "all" | string[]): "all" | string[] {
    if (scope === "all") return "all"
    if (!Array.isArray(scope)) throw new Error("Scope must be 'all' or a list of bot ids.")
    const known = new Set(this.state.bots.map((b) => b.id))
    return [...new Set(scope.filter((id) => typeof id === "string" && known.has(id)))]
  }

  // ── Local CLI bridge ──────────────────────────────────────────────────

  /** The bridge's socket gets no state sync or RPC protocol frames. */
  override shouldSendProtocolMessages(_connection: Connection, ctx: ConnectionContext) {
    return ctx.request.headers.get(BRIDGE_HEADER) !== "1"
  }

  override onConnect(connection: Connection<ConnectionMeta>, ctx: ConnectionContext) {
    if (ctx.request.headers.get(BRIDGE_HEADER) !== "1") return
    // One bridge per user: a new one replaces the old.
    for (const other of this.getConnections<ConnectionMeta>()) {
      if (other.id !== connection.id && other.state?.bridge) other.close(4000, "Replaced by a newer bridge")
    }
    connection.setState({ bridge: true })
    this.sendBridge(connection, { type: "welcome", userId: this.name })
  }

  override onMessage(connection: Connection<ConnectionMeta>, message: WSMessage) {
    if (!connection.state?.bridge || typeof message !== "string") return
    const msg = parseBridgeUp(message)
    if (msg) this.handleBridgeMessage(msg)
  }

  override onClose(connection: Connection<ConnectionMeta>) {
    if (!connection.state?.bridge) return
    if (this.bridgeConnection(connection.id)) return
    this.setState({ ...this.state, bridge: { ...this.state.bridge, online: false } })
    for (const [jobId, job] of this.#jobs) this.finishJob(jobId, job, new BridgeOffline())
  }

  protected bridgeConnection(excludeId?: string) {
    for (const c of this.getConnections<ConnectionMeta>()) {
      if (c.state?.bridge && c.id !== excludeId) return c
    }
    return undefined
  }

  protected sendBridge(connection: Connection, msg: BridgeDownMessage) {
    connection.send(JSON.stringify(msg))
  }

  protected handleBridgeMessage(msg: BridgeUpMessage) {
    const now = Date.now()
    switch (msg.type) {
      case "hello": {
        const clis = (msg.clis ?? []).filter((c): c is CliName => (CLI_NAMES as readonly string[]).includes(c))
        this.setState({
          ...this.state,
          bridge: {
            online: msg.protocol === BRIDGE_PROTOCOL_VERSION,
            clis,
            host: String(msg.host ?? "").slice(0, 80),
            platform: String(msg.platform ?? "").slice(0, 20),
            version: String(msg.version ?? "").slice(0, 20),
            connectedAt: now,
            lastSeenAt: now,
          },
        })
        return
      }
      case "pong":
        if (now - (this.state.bridge.lastSeenAt ?? 0) > 30_000) {
          this.setState({ ...this.state, bridge: { ...this.state.bridge, lastSeenAt: now, online: true } })
        }
        return
      case "chunk": {
        const job = this.#jobs.get(msg.jobId)
        if (!job) return
        job.output += msg.data
        if (msg.stream === "stdout") job.controller.enqueue(msg.data)
        this.broadcastEvent({ type: "kestrel:bridge_chunk", jobId: msg.jobId, botId: job.botId, stream: msg.stream, data: msg.data })
        return
      }
      case "done": {
        const job = this.#jobs.get(msg.jobId)
        if (!job) return
        // Some CLIs print only at the end: make sure the output reached the reader.
        if (!job.output && msg.output) job.controller.enqueue(msg.output)
        this.broadcastEvent({ type: "kestrel:bridge_done", jobId: msg.jobId, botId: job.botId, exitCode: msg.exitCode })
        this.finishJob(msg.jobId, job, msg.exitCode === 0 ? undefined : new Error(`The CLI exited with code ${msg.exitCode}.`))
        return
      }
      case "error": {
        const job = this.#jobs.get(msg.jobId)
        if (job) this.finishJob(msg.jobId, job, new Error(msg.message))
        return
      }
    }
  }

  protected finishJob(jobId: string, job: BridgeJob, error?: Error) {
    clearTimeout(job.timer)
    this.#jobs.delete(jobId)
    try {
      if (error && !job.output) job.controller.error(error)
      else job.controller.close()
    } catch {
      // already closed by the reader
    }
  }

  protected broadcastEvent(event: HubEvent) {
    const payload = JSON.stringify(event)
    for (const c of this.getConnections<ConnectionMeta>()) {
      if (!c.state?.bridge) c.send(payload)
    }
  }

  /** DO RPC: the bridge status, with staleness applied. */
  async bridgeStatus() {
    const b = this.state.bridge
    const online = b.online && Boolean(this.bridgeConnection()) && Date.now() - (b.lastSeenAt ?? 0) < BRIDGE_STALE_MS * 2
    return { ...b, online }
  }

  /**
   * DO RPC from a bot: run `prompt` on the local `cli` and stream its stdout
   * back. Throws BridgeOffline when there is no bridge, so the caller can
   * fall back to the cloud model.
   */
  async runOnBridge(input: { botId: string; cli: CliName; prompt: string; timeoutMs?: number }): Promise<ReadableStream<string>> {
    const connection = this.bridgeConnection()
    if (!connection || !this.state.bridge.online) throw new BridgeOffline()
    if (!this.state.bridge.clis.includes(input.cli)) throw new Error(`${input.cli} is not installed on the bridge machine.`)
    const jobId = crypto.randomUUID()
    const timeoutMs = Math.min(input.timeoutMs ?? BRIDGE_JOB_TIMEOUT_MS, BRIDGE_JOB_TIMEOUT_MS)
    return new ReadableStream<string>({
      start: (controller) => {
        const timer = setTimeout(() => {
          const job = this.#jobs.get(jobId)
          if (!job) return
          this.sendBridge(connection, { type: "cancel", jobId })
          this.finishJob(jobId, job, new Error("The local CLI took too long."))
        }, timeoutMs + 5_000)
        this.#jobs.set(jobId, { botId: input.botId, controller, timer, output: "" })
        this.sendBridge(connection, { type: "run", jobId, cli: input.cli, prompt: input.prompt, timeoutMs })
      },
      cancel: () => {
        const job = this.#jobs.get(jobId)
        if (!job) return
        clearTimeout(job.timer)
        this.#jobs.delete(jobId)
        this.sendBridge(connection, { type: "cancel", jobId })
      },
    })
  }
}

function mergeScope(a: "all" | string[], b: "all" | string[]): "all" | string[] {
  if (a === "all" || b === "all") return "all"
  return [...new Set([...a, ...b])]
}
