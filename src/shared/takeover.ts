/**
 * The browser takeover state machine, pure and shared. The BotAgent feeds it
 * events; the LiveCanvas renders its phases.
 *
 *   idle ─quick_read→ reading ─read_done→ idle
 *   idle|reading ─drive→ driving
 *   driving ─login_needed→ needs_login
 *   needs_login ─user_took_control→ user_in_control
 *   needs_login|user_in_control ─user_done→ takeover_complete
 *   needs_login|user_in_control ─user_cancelled→ driving
 *   takeover_complete ─drive→ driving
 *   any ─session_closed→ idle
 *
 * Events that do not apply to the current phase leave it unchanged, so a late
 * or duplicate event can never knock the machine into a wrong state.
 */
import type { BrowserPhase, BrowserTakeoverState } from "./protocol"

export type TakeoverEvent =
  | { type: "quick_read"; engine: "kitesurf" | "chromium"; pageUrl?: string }
  | { type: "read_done"; engine: "kitesurf" | "chromium" }
  | { type: "drive"; pageUrl?: string; title?: string }
  | { type: "login_needed"; instructions: string; toolCallId: string; pageUrl?: string }
  | { type: "user_took_control" }
  | { type: "user_done" }
  | { type: "user_cancelled" }
  | { type: "live_view"; url: string; pageUrl?: string; title?: string; at: number }
  | { type: "session_closed" }

const HANDOFF: readonly BrowserPhase[] = ["needs_login", "user_in_control"]

export function transition(state: BrowserTakeoverState, event: TakeoverEvent, now = Date.now()): BrowserTakeoverState {
  const at = (patch: Partial<BrowserTakeoverState>): BrowserTakeoverState => ({ ...state, ...patch, updatedAt: now })
  switch (event.type) {
    case "quick_read":
      // A quick read never interrupts a hand-off or a live session.
      if (state.phase !== "idle" && state.phase !== "reading") return state
      return at({ phase: "reading", engine: event.engine, pageUrl: event.pageUrl ?? state.pageUrl })
    case "read_done":
      if (state.phase !== "reading") return { ...state, engine: event.engine }
      return at({ phase: "idle", engine: event.engine })
    case "drive":
      // While the user holds the browser, the bot must not drive it.
      if (HANDOFF.includes(state.phase)) return state
      return at({
        phase: "driving",
        pageUrl: event.pageUrl ?? state.pageUrl,
        title: event.title ?? state.title,
        instructions: undefined,
        toolCallId: undefined,
      })
    case "login_needed":
      if (state.phase === "user_in_control") return state
      return at({
        phase: "needs_login",
        instructions: event.instructions,
        toolCallId: event.toolCallId,
        pageUrl: event.pageUrl ?? state.pageUrl,
      })
    case "user_took_control":
      if (state.phase !== "needs_login") return state
      return at({ phase: "user_in_control" })
    case "user_done":
      if (!HANDOFF.includes(state.phase)) return state
      return at({ phase: "takeover_complete", instructions: undefined })
    case "user_cancelled":
      if (!HANDOFF.includes(state.phase)) return state
      return at({ phase: "driving", instructions: undefined, toolCallId: undefined })
    case "live_view":
      return at({
        liveViewUrl: event.url,
        liveViewFetchedAt: event.at,
        pageUrl: event.pageUrl ?? state.pageUrl,
        title: event.title ?? state.title,
      })
    case "session_closed":
      return { phase: "idle", updatedAt: now }
  }
}

/** Live View URLs last about five minutes; refresh a little before that. */
export const LIVE_VIEW_TTL_MS = 4 * 60_000

export function liveViewFresh(state: BrowserTakeoverState, now = Date.now()) {
  return Boolean(state.liveViewUrl && state.liveViewFetchedAt && now - state.liveViewFetchedAt < LIVE_VIEW_TTL_MS)
}

export const PHASE_LABEL: Record<BrowserPhase, string> = {
  idle: "Browser idle",
  reading: "Reading a page",
  driving: "Driving the browser",
  needs_login: "Needs you to sign in",
  user_in_control: "You have the browser",
  takeover_complete: "Back to the bot",
}

/** Phases where the user must act; the UI shifts focus to the canvas. */
export function needsHuman(phase: BrowserPhase) {
  return HANDOFF.includes(phase)
}
