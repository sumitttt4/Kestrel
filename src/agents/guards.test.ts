import { describe, expect, it } from "vitest"
import { LoopGuard, MAX_STEPS, MIN_STEPS, clampSteps, clipToolText, stableKey } from "./guards"

describe("stableKey", () => {
  it("ignores key order and undefined values", () => {
    expect(stableKey({ a: 1, b: [2, { c: 3, d: undefined }] })).toBe(stableKey({ b: [2, { c: 3 }], a: 1 }))
  })
  it("tells different values apart", () => {
    expect(stableKey({ a: 1 })).not.toBe(stableKey({ a: "1" }))
  })
})

describe("LoopGuard", () => {
  it("allows up to maxRepeats identical calls, then blocks", () => {
    const g = new LoopGuard({ maxRepeats: 3 })
    for (let i = 0; i < 3; i++) expect(g.check("read", { path: "/a" })).toBeNull()
    expect(g.check("read", { path: "/a" })).toMatch(/exact read call/)
  })

  it("resets the count when an argument changes", () => {
    const g = new LoopGuard({ maxRepeats: 2 })
    expect(g.check("ls", { path: "/a" })).toBeNull()
    expect(g.check("ls", { path: "/a" })).toBeNull()
    expect(g.check("ls", { path: "/b" })).toBeNull()
    expect(g.check("ls", { path: "/a" })).toBeNull()
  })

  it("treats reordered keys as the same call", () => {
    const g = new LoopGuard({ maxRepeats: 1 })
    expect(g.check("grep", { pattern: "x", path: "/" })).toBeNull()
    expect(g.check("grep", { path: "/", pattern: "x" })).not.toBeNull()
  })

  it("blocks A/B ping-pong past maxCycles", () => {
    const g = new LoopGuard({ maxRepeats: 10, maxCycles: 2 })
    const a = () => g.check("web_read", { url: "https://a" })
    const b = () => g.check("web_read", { url: "https://b" })
    expect(a()).toBeNull()
    expect(b()).toBeNull()
    expect(a()).toBeNull()
    expect(b()).toBeNull()
    expect(a()).toBeNull()
    expect(b()).toMatch(/alternating/)
  })

  it("never blocks exempt tools", () => {
    const g = new LoopGuard({ maxRepeats: 1, exempt: ["poll"] })
    for (let i = 0; i < 10; i++) expect(g.check("poll", {})).toBeNull()
  })

  it("starts fresh after reset", () => {
    const g = new LoopGuard({ maxRepeats: 1 })
    g.check("exec", { command: "ls" })
    expect(g.check("exec", { command: "ls" })).not.toBeNull()
    g.reset()
    expect(g.check("exec", { command: "ls" })).toBeNull()
  })
})

describe("clampSteps", () => {
  it("clamps into the safe range", () => {
    expect(clampSteps(1, 20)).toBe(MIN_STEPS)
    expect(clampSteps(10_000, 20)).toBe(MAX_STEPS)
    expect(clampSteps(12.6, 20)).toBe(13)
  })
  it("uses the fallback for junk", () => {
    expect(clampSteps(undefined, 20)).toBe(20)
    expect(clampSteps(Number.NaN, 20)).toBe(20)
  })
})

describe("clipToolText", () => {
  it("leaves short text alone", () => {
    expect(clipToolText("hello", 10)).toBe("hello")
  })
  it("keeps head and tail and says how much was cut", () => {
    const text = "a".repeat(500) + "b".repeat(500)
    const out = clipToolText(text, 100)
    expect(out.startsWith("a".repeat(70))).toBe(true)
    expect(out.endsWith("b".repeat(30))).toBe(true)
    expect(out).toMatch(/900 characters cut/)
  })
})
