import { describe, expect, it } from "vitest"
import { IDLE_BROWSER } from "./protocol"
import type { BrowserTakeoverState } from "./protocol"
import { LIVE_VIEW_TTL_MS, liveViewFresh, needsHuman, transition } from "./takeover"
import type { TakeoverEvent } from "./takeover"

const run = (events: TakeoverEvent[], start: BrowserTakeoverState = IDLE_BROWSER) =>
  events.reduce((s, e) => transition(s, e, 1), start)

describe("takeover state machine", () => {
  it("goes through a full sign-in hand-off", () => {
    let s = run([{ type: "drive", pageUrl: "https://github.com/login" }])
    expect(s.phase).toBe("driving")
    s = transition(s, { type: "login_needed", instructions: "Sign in to GitHub", toolCallId: "t1" })
    expect(s).toMatchObject({ phase: "needs_login", instructions: "Sign in to GitHub", toolCallId: "t1" })
    expect(needsHuman(s.phase)).toBe(true)
    s = transition(s, { type: "user_took_control" })
    expect(s.phase).toBe("user_in_control")
    s = transition(s, { type: "user_done" })
    expect(s.phase).toBe("takeover_complete")
    expect(s.instructions).toBeUndefined()
    s = transition(s, { type: "drive" })
    expect(s.phase).toBe("driving")
  })

  it("lets the user finish without opening Live View first", () => {
    const s = run([{ type: "drive" }, { type: "login_needed", instructions: "x", toolCallId: "t" }, { type: "user_done" }])
    expect(s.phase).toBe("takeover_complete")
  })

  it("returns to driving when the user cancels", () => {
    const s = run([{ type: "drive" }, { type: "login_needed", instructions: "x", toolCallId: "t" }, { type: "user_cancelled" }])
    expect(s.phase).toBe("driving")
    expect(s.toolCallId).toBeUndefined()
  })

  it("never lets the bot drive while the user holds the browser", () => {
    const holding = run([{ type: "drive" }, { type: "login_needed", instructions: "x", toolCallId: "t" }, { type: "user_took_control" }])
    expect(transition(holding, { type: "drive" })).toBe(holding)
    expect(transition(holding, { type: "quick_read", engine: "kitesurf" })).toBe(holding)
  })

  it("ignores late or duplicate events", () => {
    const done = run([{ type: "drive" }, { type: "login_needed", instructions: "x", toolCallId: "t" }, { type: "user_done" }])
    expect(transition(done, { type: "user_done" })).toBe(done)
    expect(transition(done, { type: "user_took_control" })).toBe(done)
    expect(transition(IDLE_BROWSER, { type: "user_cancelled" })).toBe(IDLE_BROWSER)
  })

  it("tracks quick reads without interrupting a session", () => {
    const reading = transition(IDLE_BROWSER, { type: "quick_read", engine: "kitesurf", pageUrl: "https://a" })
    expect(reading).toMatchObject({ phase: "reading", engine: "kitesurf" })
    expect(transition(reading, { type: "read_done", engine: "chromium" })).toMatchObject({ phase: "idle", engine: "chromium" })
    const driving = run([{ type: "drive" }])
    expect(transition(driving, { type: "quick_read", engine: "kitesurf" }).phase).toBe("driving")
  })

  it("resets everything when the session closes", () => {
    const s = run([{ type: "drive", pageUrl: "https://a" }, { type: "live_view", url: "https://lv", at: 1 }, { type: "session_closed" }])
    expect(s).toEqual({ phase: "idle", updatedAt: 1 })
  })

  it("knows when a Live View URL is stale", () => {
    const s = transition(IDLE_BROWSER, { type: "live_view", url: "https://lv", at: 1_000 })
    expect(liveViewFresh(s, 1_000 + LIVE_VIEW_TTL_MS - 1)).toBe(true)
    expect(liveViewFresh(s, 1_000 + LIVE_VIEW_TTL_MS + 1)).toBe(false)
    expect(liveViewFresh(IDLE_BROWSER)).toBe(false)
  })
})
