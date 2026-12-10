/** Small pure helpers for BotAgent, kept here so tests need no Workers runtime. */

export const WORKSPACE_ROOT = "/workspace"

/** One short line from free text, for the rail and the board. */
export function taskLine(text: string, max = 90) {
  const line = text.replace(/^\s*\[(routine|webhook)\]\s*/i, "").split("\n").map((l) => l.trim()).find(Boolean) ?? ""
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

export function fileStamp(at = Date.now()) {
  return new Date(at).toISOString().replace(/[:.]/g, "-")
}

/** Keep paths inside /workspace; returns null for anything else. */
export function workspacePath(input: string) {
  const raw = input.trim()
  if (!raw) return null
  const joined = raw.startsWith("/") ? raw : `${WORKSPACE_ROOT}/${raw}`
  const parts: string[] = []
  for (const seg of joined.split("/")) {
    if (!seg || seg === ".") continue
    if (seg === "..") {
      parts.pop()
      continue
    }
    parts.push(seg)
  }
  const path = `/${parts.join("/")}`
  return path === WORKSPACE_ROOT || path.startsWith(`${WORKSPACE_ROOT}/`) ? path : null
}
