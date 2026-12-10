/**
 * Tool names, the permission class each belongs to, the permission decision,
 * and the human-readable summary the UI shows for a call. Pure and shared:
 * the BotAgent enforces with it, the Workbench renders with it.
 */
import type {
  ActionClass,
  ApprovalCardModel,
  PermissionLevel,
  PermissionRules,
} from "./protocol"

/** Every tool a bot can have, mapped to the rule that governs it. */
export const TOOL_CLASS: Record<string, ActionClass> = {
  // @cloudflare/computer workspace tools
  read: "read_files",
  ls: "read_files",
  find: "read_files",
  grep: "read_files",
  write: "write_files",
  edit: "write_files",
  delete: "write_files",
  exec: "run_code",
  // Browser Run quick reads (Kitesurf first)
  web_read: "web_read",
  web_extract: "web_read",
  web_links: "web_read",
  // Chromium session
  browser_execute: "browser_drive",
  browser_open: "browser_drive",
  // Local CLI bridge
  local_cli: "local_cli",
  // Memory
  remember: "memory",
}

/** Bookkeeping tools that never need a rule. */
export const ALWAYS_ALLOWED = new Set(["set_task"])

/** The human takeover tool: its approval *is* the hand-back. */
export const TAKEOVER_TOOL = "request_login"

export type Decision = "allow" | "ask" | "block"

/**
 * What happens when a bot wants to call `toolName`.
 *
 * - A background turn (routine, webhook) has nobody to ask, so "ask_first"
 *   becomes "block" there.
 * - Unknown tools are asked about (or blocked in the background): a new tool
 *   is never silently allowed.
 * - The takeover tool always asks; it is how the user hands control back.
 */
export function decide(
  rules: PermissionRules,
  toolName: string,
  options: { background?: boolean } = {}
): Decision {
  if (ALWAYS_ALLOWED.has(toolName)) return "allow"
  if (toolName === TAKEOVER_TOOL) return options.background ? "block" : "ask"
  const cls = TOOL_CLASS[toolName]
  const level: PermissionLevel = cls ? rules[cls] ?? "ask_first" : "ask_first"
  if (level === "allow") return "allow"
  if (level === "block") return "block"
  return options.background ? "block" : "ask"
}

/** The reason a blocked call returns to the model. */
export function blockReason(
  rules: PermissionRules,
  toolName: string,
  options: { background?: boolean } = {}
) {
  const cls = TOOL_CLASS[toolName]
  if (cls && rules[cls] === "block") {
    return "The user has blocked this kind of action for you. Tell them what you wanted to do instead of retrying."
  }
  if (options.background) {
    return "This is background work and the action needs the user's approval, which they cannot give right now. Do not retry. Describe what you would do so they can approve it later."
  }
  return "This action is not allowed."
}

// ── Display ─────────────────────────────────────────────────────────────

const TITLES: Record<string, string> = {
  read: "Read a file",
  ls: "List a folder",
  find: "Find files",
  grep: "Search files",
  write: "Write a file",
  edit: "Edit a file",
  delete: "Delete a file",
  exec: "Run a command",
  web_read: "Read a web page",
  web_extract: "Extract data from a page",
  web_links: "List links on a page",
  browser_execute: "Drive the browser",
  browser_open: "Open a page in the browser",
  local_cli: "Send work to your local CLI",
  remember: "Remember a fact",
  set_task: "Update current task",
  request_login: "Hand the browser to you",
}

export function toolTitle(toolName: string) {
  return TITLES[toolName] ?? toolName.replace(/_/g, " ")
}

/** Which input fields to show, in order, with their labels. */
const FIELDS: Record<string, [key: string, label: string][]> = {
  read: [["path", "Path"]],
  ls: [["path", "Path"]],
  find: [["pattern", "Pattern"], ["path", "In"]],
  grep: [["pattern", "Pattern"], ["path", "In"]],
  write: [["path", "Path"]],
  edit: [["path", "Path"]],
  delete: [["path", "Path"]],
  exec: [["command", "Command"], ["code", "Code"], ["backend", "Runs on"]],
  web_read: [["url", "Page"]],
  web_extract: [["url", "Page"], ["prompt", "Looking for"]],
  web_links: [["url", "Page"]],
  browser_open: [["url", "Page"]],
  browser_execute: [["description", "Step"], ["code", "Script"]],
  local_cli: [["cli", "CLI"], ["task", "Task"]],
  remember: [["fact", "Fact"]],
  set_task: [["task", "Task"]],
  request_login: [["instructions", "What to do"], ["url", "Page"]],
}

/** Paths, commands and code are shown in the mono face. */
export const MONO_FIELDS = new Set(["Path", "In", "Pattern", "Command", "Code", "Script", "Page", "Runs on", "CLI"])

function asText(value: unknown, max = 400): string | null {
  if (value === undefined || value === null || value === "") return null
  const text = typeof value === "string" ? value : Array.isArray(value) ? value.join(", ") : String(value)
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/** Labelled facts about a call. Never raw JSON. */
export function toolFields(toolName: string, input: unknown): [string, string][] {
  const record = (input && typeof input === "object" ? input : {}) as Record<string, unknown>
  const spec = FIELDS[toolName]
  const out: [string, string][] = []
  if (spec) {
    for (const [key, label] of spec) {
      const text = asText(record[key])
      if (text) out.push([label, text])
    }
    return out
  }
  // Unknown tool: show scalar fields only, titled from their keys.
  for (const [key, value] of Object.entries(record).slice(0, 4)) {
    if (typeof value === "object") continue
    const text = asText(value)
    if (text) out.push([key.replace(/_/g, " "), text])
  }
  return out
}

/** One line for a collapsed step: "Read a file · src/app.ts". */
export function toolSummary(toolName: string, input: unknown) {
  const [first] = toolFields(toolName, input)
  const title = toolTitle(toolName)
  if (!first) return title
  const value = first[1].split("\n")[0]
  return `${title} · ${value.length > 80 ? `${value.slice(0, 80)}…` : value}`
}

export function approvalCard(
  toolName: string,
  toolCallId: string,
  approvalId: string,
  input: unknown
): ApprovalCardModel {
  return {
    toolCallId,
    approvalId,
    toolName,
    actionClass: toolName === TAKEOVER_TOOL ? "takeover" : TOOL_CLASS[toolName] ?? "run_code",
    title: toolTitle(toolName),
    fields: toolFields(toolName, input),
  }
}
