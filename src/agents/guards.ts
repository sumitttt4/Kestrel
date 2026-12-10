/**
 * Guards that keep a turn on the rails. Pure, so they test without a
 * Durable Object.
 *
 * - LoopGuard: blocks a model that keeps making the same tool call, or that
 *   bounces between the same two calls (A, B, A, B, ...).
 * - Step cap: a configurable ceiling on model steps per turn, clamped to a
 *   safe range.
 * - clipToolText: keeps one huge tool result from flooding the context.
 */

/** Identical consecutive calls allowed before the next one is blocked. */
export const DEFAULT_MAX_REPEATS = 4

/** A↔B cycles allowed before the next call in the cycle is blocked. */
export const DEFAULT_MAX_CYCLES = 3

/** Bounds for the per-bot step cap. */
export const MIN_STEPS = 4
export const MAX_STEPS = 64

/** JSON with sorted keys, so `{a, b}` and `{b, a}` are the same call. */
export function stableKey(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null"
  }
  if (Array.isArray(value)) return `[${value.map(stableKey).join(",")}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableKey(v)}`).join(",")}}`
}

export interface LoopGuardOptions {
  maxRepeats?: number
  maxCycles?: number
  /** Tools that poll by design and may repeat freely. */
  exempt?: readonly string[]
}

/**
 * Remembers the recent calls of one turn. Any change to a call's arguments
 * breaks the pattern, so polling with a cursor or retrying with a fix is
 * never blocked.
 */
export class LoopGuard {
  readonly maxRepeats: number
  readonly maxCycles: number
  readonly #exempt: Set<string>
  #history: string[] = []

  constructor(options: LoopGuardOptions = {}) {
    this.maxRepeats = Math.max(1, options.maxRepeats ?? DEFAULT_MAX_REPEATS)
    this.maxCycles = Math.max(1, options.maxCycles ?? DEFAULT_MAX_CYCLES)
    this.#exempt = new Set(options.exempt ?? [])
  }

  reset() {
    this.#history = []
  }

  /**
   * Record a call. Returns null to let it run, or a reason the model reads
   * instead of the result.
   */
  check(toolName: string, input: unknown): string | null {
    if (this.#exempt.has(toolName)) return null
    const key = `${toolName}:${stableKey(input)}`
    this.#history.push(key)
    // Only the tail matters; keep memory bounded on long turns.
    const keep = Math.max(this.maxRepeats, this.maxCycles * 2) + 2
    if (this.#history.length > keep) this.#history.splice(0, this.#history.length - keep)

    const h = this.#history
    let repeats = 0
    for (let i = h.length - 1; i >= 0 && h[i] === key; i--) repeats++
    if (repeats > this.maxRepeats) {
      return `You have made this exact ${toolName} call ${repeats - 1} times in a row and the result will not change. Stop retrying. Tell the user what you tried, what came back, and what you need from them.`
    }

    // A, B, A, B, ...: count how many full pairs end at this call.
    if (h.length >= 4) {
      const a = h[h.length - 1]
      const b = h[h.length - 2]
      if (a !== b) {
        let pairs = 0
        for (let i = h.length - 1; i >= 1; i -= 2) {
          if (h[i] === a && h[i - 1] === b) pairs++
          else break
        }
        if (pairs > this.maxCycles) {
          return `You are alternating between the same two calls (${toolName} and another) without progress. Stop and explain to the user what is blocking you.`
        }
      }
    }
    return null
  }
}

/** Clamp a requested step cap to the safe range. */
export function clampSteps(requested: number | undefined, fallback: number) {
  const n = Number.isFinite(requested) ? Math.round(requested as number) : fallback
  return Math.min(MAX_STEPS, Math.max(MIN_STEPS, n))
}

/** Tool output longer than this is cut, with a note telling the model so. */
export const MAX_TOOL_TEXT = 12_000

export function clipToolText(text: string, max = MAX_TOOL_TEXT) {
  if (text.length <= max) return text
  const head = Math.floor(max * 0.7)
  const tail = max - head
  return `${text.slice(0, head)}\n\n[... ${text.length - max} characters cut. Read the file or narrow the query for the rest ...]\n\n${text.slice(-tail)}`
}
