/**
 * The single source of truth for everything that crosses a wire in Kestrel:
 * Durable Object state broadcast to the browser, WebSocket events, approval
 * cards, browser takeover state, the workspace file tree, Mission Board cards,
 * and the local CLI bridge protocol.
 *
 * Imported by the Worker, the browser and `packages/bridge`. Keep it free of
 * runtime imports (no `cloudflare:workers`, no React, no Node).
 */

// ── Identity ────────────────────────────────────────────────────────────

/** The Durable Object instance name of a bot: `<userId>:<botId>`. */
export function botInstanceName(userId: string, botId: string) {
  return `${userId}:${botId}`
}

/** Splits a bot instance name back into its parts. */
export function parseBotInstance(name: string) {
  const at = name.indexOf(":")
  if (at <= 0) return null
  return { userId: name.slice(0, at), botId: name.slice(at + 1) }
}

/** Kebab-case Durable Object names, as `routeAgentRequest` routes them. */
export const AGENT_NAMES = { hub: "user-hub", bot: "bot-agent" } as const

export const DEMO_USER = "demo"

// ── Bot status ──────────────────────────────────────────────────────────

/**
 * What a bot is doing right now. Drives the rail's status dot and the
 * Mission Board column.
 */
export type BotStatus =
  | "idle"
  | "working"
  | "needs_approval"
  | "needs_login"
  | "scheduled"
  | "error"

/** Status dot colour token for each status (see the design system). */
export const STATUS_TONE: Record<BotStatus, "gray" | "emerald" | "amber" | "slate" | "red"> = {
  idle: "gray",
  working: "emerald",
  needs_approval: "amber",
  needs_login: "amber",
  scheduled: "slate",
  error: "red",
}

export const STATUS_LABEL: Record<BotStatus, string> = {
  idle: "Idle",
  working: "Working",
  needs_approval: "Needs approval",
  needs_login: "Needs sign-in",
  scheduled: "Scheduled",
  error: "Error",
}

// ── Permissions ─────────────────────────────────────────────────────────

/** What a bot may do on its own for one kind of action. */
export type PermissionLevel = "allow" | "ask_first" | "block"

/**
 * Kinds of action a rule can cover. Every tool belongs to exactly one, so a
 * user sets a handful of rules, not one per tool.
 */
export type ActionClass =
  | "read_files"
  | "write_files"
  | "run_code"
  | "web_read"
  | "browser_drive"
  | "local_cli"
  | "memory"

export const ACTION_CLASSES: readonly ActionClass[] = [
  "read_files",
  "write_files",
  "run_code",
  "web_read",
  "browser_drive",
  "local_cli",
  "memory",
]

export const ACTION_LABEL: Record<ActionClass, { title: string; detail: string }> = {
  read_files: { title: "Read files", detail: "List, read and search /workspace" },
  write_files: { title: "Change files", detail: "Write, edit and delete in /workspace" },
  run_code: { title: "Run code", detail: "Shell and JavaScript in a sandbox" },
  web_read: { title: "Read the web", detail: "Fetch pages as text, links or data" },
  browser_drive: { title: "Drive the browser", detail: "Click, type and navigate in Chromium" },
  local_cli: { title: "Use your local CLI", detail: "Send work to claude, codex or gemini on your machine" },
  memory: { title: "Remember", detail: "Save facts and notes about how you work" },
}

export type PermissionRules = Record<ActionClass, PermissionLevel>

export const DEFAULT_RULES: PermissionRules = {
  read_files: "allow",
  write_files: "allow",
  run_code: "ask_first",
  web_read: "allow",
  browser_drive: "ask_first",
  local_cli: "ask_first",
  memory: "allow",
}

// ── Browser takeover ────────────────────────────────────────────────────

/**
 * The browser's takeover state machine:
 *
 *   idle → reading (Kitesurf quick read)
 *   idle → driving (Chromium session)
 *   driving → needs_login (bot asks the user to sign in)
 *   needs_login → user_in_control (user opened Live View)
 *   user_in_control → takeover_complete (user pressed "I'm done")
 *   takeover_complete → driving (bot resumes) | idle
 *   any → idle (session closed)
 */
export type BrowserPhase =
  | "idle"
  | "reading"
  | "driving"
  | "needs_login"
  | "user_in_control"
  | "takeover_complete"

export interface BrowserTakeoverState {
  phase: BrowserPhase
  /** Interactive Live View URL. Valid for ~5 minutes; refetch when stale. */
  liveViewUrl?: string
  liveViewFetchedAt?: number
  /** The page the bot is on. */
  pageUrl?: string
  title?: string
  /** One sentence for the user, set with needs_login. */
  instructions?: string
  /** The paused tool call the takeover answers. */
  toolCallId?: string
  /** Engine of the last quick read. */
  engine?: "kitesurf" | "chromium"
  updatedAt: number
}

export const IDLE_BROWSER: BrowserTakeoverState = { phase: "idle", updatedAt: 0 }

// ── Routines and local bridge preferences ───────────────────────────────

export interface Routine {
  id: string
  /** What the bot should do, in plain words. */
  task: string
  /** Five-field cron, in UTC, or an interval in seconds. */
  schedule: { kind: "cron"; cron: string } | { kind: "every"; seconds: number }
  enabled: boolean
  /** Ask the background gatekeeper before waking the bot. */
  gatekeeper: boolean
  lastRunAt?: number
  lastDecision?: GatekeeperDecision
  /** Schedule id from the Agents SDK scheduler. */
  scheduleId?: string
}

export type CliName = "claude" | "codex" | "gemini"
export const CLI_NAMES: readonly CliName[] = ["claude", "codex", "gemini"]

export interface BridgePreference {
  /** Route heavy coding and research turns to the local CLI when online. */
  preferLocal: boolean
  cli: CliName
}

// ── Bot look (pixel avatar) ─────────────────────────────────────────────

/** How a bot looks: one of the pixel bodies, and a hue anywhere on the colour wheel. */
export interface BotLook {
  shape: number
  hue: number
}

export const BOT_SHAPE_COUNT = 12

/** A valid look, or undefined. Shapes wrap, hues are whole degrees 0–359. */
export function normalizeLook(v: unknown): BotLook | undefined {
  if (!v || typeof v !== "object") return undefined
  const { shape, hue } = v as Record<string, unknown>
  if (typeof shape !== "number" || typeof hue !== "number" || !Number.isFinite(shape) || !Number.isFinite(hue)) return undefined
  return {
    shape: ((Math.round(shape) % BOT_SHAPE_COUNT) + BOT_SHAPE_COUNT) % BOT_SHAPE_COUNT,
    hue: ((Math.round(hue) % 360) + 360) % 360,
  }
}

// ── Bot state (broadcast from BotAgent to the browser) ──────────────────

/** Never put secrets here: agent state is broadcast to every connection. */
export interface BotState {
  id: string
  name: string
  role: string
  /** Chosen avatar. Without one, the avatar comes from the bot id. */
  look?: BotLook
  status: BotStatus
  /** One line on the current task, shown on the rail and the board. */
  activeTask?: string
  rules: PermissionRules
  routines: Routine[]
  /** Max model steps per turn (loop guard ceiling). */
  maxSteps: number
  browser: BrowserTakeoverState
  bridge: BridgePreference
  /** Files the current run created or changed, newest first. */
  artifacts: ArtifactRef[]
  /** Webhook status. The token itself is never in state. */
  webhook: { enabled: boolean; lastEventAt?: number; lastDecision?: GatekeeperDecision }
}

export const DEFAULT_MAX_STEPS = 24

// ── Hub state (broadcast from UserHub to the browser) ───────────────────

export interface BotSummary {
  id: string
  name: string
  role: string
  look?: BotLook
  status: BotStatus
  activeTask?: string
  updatedAt: number
}

export type BoardColumn = "queued" | "working" | "needs_attention" | "completed"

export const BOARD_COLUMNS: readonly { id: BoardColumn; title: string }[] = [
  { id: "queued", title: "Queued" },
  { id: "working", title: "Working" },
  { id: "needs_attention", title: "Needs Attention" },
  { id: "completed", title: "Completed" },
]

/** One unit of work on the cross-bot Mission Board. */
export interface MissionCard {
  id: string
  botId: string
  botName: string
  title: string
  column: BoardColumn
  /** Why it needs attention, or how it ended. */
  detail?: string
  source: "chat" | "routine" | "webhook" | "bridge"
  createdAt: number
  updatedAt: number
}

/** Column a card belongs in for a bot status. */
export function columnForStatus(status: BotStatus): BoardColumn {
  switch (status) {
    case "working":
      return "working"
    case "needs_approval":
    case "needs_login":
    case "error":
      return "needs_attention"
    case "scheduled":
      return "queued"
    case "idle":
      return "completed"
  }
}

export interface BridgeStatus {
  online: boolean
  clis: CliName[]
  host?: string
  platform?: string
  version?: string
  connectedAt?: number
  lastSeenAt?: number
}

export const OFFLINE_BRIDGE: BridgeStatus = { online: false, clis: [] }

export interface HubState {
  bots: BotSummary[]
  board: MissionCard[]
  skills: InstalledSkill[]
  bridge: BridgeStatus
}

// ── Skills (read-only, commit-pinned) ───────────────────────────────────

export interface SkillFileEntry {
  path: string
  size: number
}

export interface InstalledSkill {
  id: string
  name: string
  description: string
  /** Where it came from, e.g. "owner/repo" or a site URL. */
  source: string
  /** Full commit SHA it is pinned to. Empty for sites (no versions). */
  commit: string
  /** Folder inside the repo. */
  path?: string
  files: SkillFileEntry[]
  /** The rendered SKILL.md body (frontmatter stripped). */
  skillMd: string
  /** "all" bots, or specific bot ids. */
  scope: "all" | string[]
  digest: string
  installedAt: number
}

/** A skill found by the inspector but not yet pinned. */
export interface SkillPreview {
  name: string
  description: string
  source: string
  commit: string
  path?: string
  files: SkillFileEntry[]
  skillMd: string
  digest: string
  /** Files left out: binary, too large, or scripts we never run. */
  skipped: string[]
}

// ── Workspace (LiveCanvas file tree) ────────────────────────────────────

export interface FileNode {
  path: string
  name: string
  kind: "file" | "dir"
  size?: number
  children?: FileNode[]
}

export interface FileContent {
  path: string
  content: string
  /** True when the file was cut to the preview limit. */
  truncated: boolean
  binary: boolean
}

export interface ArtifactRef {
  path: string
  change: "created" | "modified" | "deleted"
  at: number
  toolCallId?: string
}

// ── Webhooks and routine gatekeeper ─────────────────────────────────────

export interface GatekeeperDecision {
  verdict: "IGNORE" | "WAKE"
  /** One line the user can read. */
  reason: string
  at: number
}

// ── Approval cards ──────────────────────────────────────────────────────

/** What an inline Approval Card shows for a paused tool call. */
export interface ApprovalCardModel {
  toolCallId: string
  approvalId: string
  toolName: string
  actionClass: ActionClass | "takeover"
  /** "Run a shell command", "Hand the browser to you", ... */
  title: string
  /** Short facts to show, e.g. [["Command", "npm test"]]. Never raw JSON. */
  fields: [label: string, value: string][]
}

// ── Custom WebSocket events (Agent.broadcast, beyond state sync) ────────

export type HubEvent =
  | { type: "kestrel:bridge_chunk"; jobId: string; botId: string; stream: "stdout" | "stderr"; data: string }
  | { type: "kestrel:bridge_done"; jobId: string; botId: string; exitCode: number | null }

export function isHubEvent(value: unknown): value is HubEvent {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { type?: unknown }).type === "string" &&
    (value as { type: string }).type.startsWith("kestrel:")
  )
}

// ── Local CLI bridge protocol (/api/bridge) ─────────────────────────────

export const BRIDGE_PROTOCOL_VERSION = 1

/** Bridge → Worker. */
export type BridgeUpMessage =
  | { type: "hello"; protocol: number; version: string; host: string; platform: string; clis: CliName[] }
  | { type: "chunk"; jobId: string; stream: "stdout" | "stderr"; data: string }
  | { type: "done"; jobId: string; exitCode: number | null; output: string }
  | { type: "error"; jobId: string; message: string }
  | { type: "pong"; at: number }

/** Worker → Bridge. */
export type BridgeDownMessage =
  | { type: "run"; jobId: string; cli: CliName; prompt: string; timeoutMs: number }
  | { type: "cancel"; jobId: string }
  | { type: "ping"; at: number }
  | { type: "welcome"; userId: string }

export const BRIDGE_UP_TYPES = ["hello", "chunk", "done", "error", "pong"] as const

export function parseBridgeUp(raw: string): BridgeUpMessage | null {
  try {
    const value = JSON.parse(raw) as { type?: unknown }
    if (typeof value?.type !== "string") return null
    if (!(BRIDGE_UP_TYPES as readonly string[]).includes(value.type)) return null
    return value as BridgeUpMessage
  } catch {
    return null
  }
}

/** Header the Worker sets (and strips from outside traffic) on bridge sockets. */
export const BRIDGE_HEADER = "x-kestrel-bridge"
