/** Small display helpers. */

export function relativeTime(at: number | undefined, now = Date.now()) {
  if (!at) return ""
  const s = Math.round((now - at) / 1000)
  if (s < 45) return "just now"
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return `${d}d ago`
}

export function bytes(n: number | undefined) {
  if (n === undefined) return ""
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export function shortSha(sha: string) {
  return sha ? sha.slice(0, 7) : "unversioned"
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?"
}

/** Human summary of a tool result, never raw JSON. */
export function summarizeOutput(output: unknown): { text?: string; pre?: string; error?: string } {
  if (output === undefined || output === null) return {}
  if (typeof output === "string") return { pre: clip(output, 4000) }
  if (typeof output !== "object") return { text: String(output) }
  const o = output as Record<string, unknown>
  if (typeof o.error === "string") return { error: o.error }
  if (typeof o.savedTo === "string") {
    return { text: `Saved ${Number(o.chars ?? 0).toLocaleString()} characters to ${o.savedTo}${o.engine ? ` · ${o.engine}` : ""}` }
  }
  if (typeof o.markdown === "string") {
    return { text: `Read ${o.markdown.length.toLocaleString()} characters${o.engine ? ` with ${o.engine}` : ""}`, pre: clip(o.markdown, 1200) }
  }
  if (Array.isArray(o.links)) return { text: `${o.count ?? o.links.length} links found` }
  if ("data" in o && o.engine) return { text: `Extracted data with ${o.engine}` }
  const stdout = typeof o.stdout === "string" ? o.stdout : typeof o.output === "string" ? o.output : undefined
  const stderr = typeof o.stderr === "string" ? o.stderr : undefined
  if (stdout !== undefined || stderr !== undefined) {
    const code = typeof o.exitCode === "number" ? o.exitCode : typeof o.exit_code === "number" ? o.exit_code : undefined
    return {
      text: code === undefined ? undefined : code === 0 ? "Exited cleanly" : `Exited with code ${code}`,
      pre: clip([stdout, stderr].filter(Boolean).join("\n").trim(), 4000) || undefined,
    }
  }
  if (typeof o.content === "string") return { pre: clip(o.content, 2000) }
  if (o.status === "user_finished") return { text: "You handed the browser back" }
  if (o.saved === true) return { text: "Saved to memory" }
  if (o.saved === false && typeof o.reason === "string") return { text: o.reason }
  if (o.ok === true) return { text: "Done" }
  const scalars = Object.entries(o)
    .filter(([, v]) => v !== null && ["string", "number", "boolean"].includes(typeof v))
    .slice(0, 4)
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${clip(String(v), 120)}`)
  return scalars.length ? { text: scalars.join(" · ") } : { text: "Finished" }
}

function clip(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max)}\n…` : text
}
