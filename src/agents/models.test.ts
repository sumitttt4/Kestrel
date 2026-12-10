import { describe, expect, it, vi } from "vitest"

// models.ts imports the Agents SDK model factory, which needs the Workers
// runtime. The pure functions under test never call it.
vi.mock("agents/models/ai-sdk", () => ({ createAI: () => () => ({}) }))

const { fallbackFor, gatekeeperPrompt, parseGatekeeper, pickModelId, routeTurn } = await import("./models")

const env = {
  MODEL: "anthropic/claude-sonnet-5-5",
  BACKGROUND_MODEL: "@cf/meta/llama-4-scout-17b-16e-instruct",
  FALLBACK_MODEL: "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
  AI_GATEWAY_ID: "",
  AI: {} as Ai,
} as Parameters<typeof pickModelId>[0]

describe("parseGatekeeper", () => {
  it("reads WAKE and IGNORE with a reason", () => {
    expect(parseGatekeeper("WAKE: new failing build on main", 1)).toEqual({ verdict: "WAKE", reason: "new failing build on main", at: 1 })
    expect(parseGatekeeper("IGNORE - just a ping", 1).verdict).toBe("IGNORE")
  })
  it("tolerates markdown and leading chatter", () => {
    expect(parseGatekeeper("Sure.\n**WAKE**: customer asked for a refund").verdict).toBe("WAKE")
    expect(parseGatekeeper("- ignore: duplicate event").verdict).toBe("IGNORE")
  })
  it("fails closed on anything unclear", () => {
    expect(parseGatekeeper("maybe?").verdict).toBe("IGNORE")
    expect(parseGatekeeper("").verdict).toBe("IGNORE")
    expect(parseGatekeeper("WAKEFUL thoughts").verdict).toBe("IGNORE")
  })
  it("caps the reason length", () => {
    expect(parseGatekeeper(`WAKE: ${"x".repeat(500)}`).reason.length).toBe(200)
  })
})

describe("model selection", () => {
  it("uses the background model for background turns", () => {
    expect(pickModelId(env, false)).toBe("anthropic/claude-sonnet-5-5")
    expect(pickModelId(env, true)).toBe("@cf/meta/llama-4-scout-17b-16e-instruct")
  })
  it("falls back to the chat model when no background model is set", () => {
    expect(pickModelId({ ...env, BACKGROUND_MODEL: "" } as typeof env, true)).toBe("anthropic/claude-sonnet-5-5")
  })
  it("gives third-party models a Workers AI fallback, and Workers AI none", () => {
    expect(fallbackFor(env, "anthropic/claude-sonnet-5-5")).toEqual(["@cf/deepseek-ai/deepseek-v4.1-flash-1017"])
    expect(fallbackFor(env, "@cf/meta/llama-4-scout-17b-16e-instruct")).toEqual([])
  })
})

describe("gatekeeperPrompt", () => {
  it("includes the job and trims huge payloads", () => {
    const prompt = gatekeeperPrompt({ botName: "Ops", role: "Watch CI", kind: "webhook", subject: "GitHub", payload: "x".repeat(10_000) })
    expect(prompt).toMatch(/Job: Watch CI/)
    expect(prompt).toMatch(/\[\.\.\.cut\]/)
    expect(prompt.length).toBeLessThan(6_300)
  })
})

describe("routeTurn (prefer_local_bridge)", () => {
  const base = { preferLocal: true, bridgeOnline: true, cliAvailable: true, background: false }
  it("sends coding and research work to the local CLI", () => {
    expect(routeTurn({ ...base, text: "Refactor the auth module and add unit tests" }).kind).toBe("local")
    expect(routeTurn({ ...base, text: "Do a deep dive on vector databases" }).kind).toBe("local")
  })
  it("keeps small talk on the cloud", () => {
    expect(routeTurn({ ...base, text: "What's on my calendar?" }).kind).toBe("cloud")
  })
  it("falls back to the cloud when offline, not preferred, or background", () => {
    const text = "Implement the parser"
    expect(routeTurn({ ...base, bridgeOnline: false, text }).kind).toBe("cloud")
    expect(routeTurn({ ...base, preferLocal: false, text }).kind).toBe("cloud")
    expect(routeTurn({ ...base, cliAvailable: false, text }).kind).toBe("cloud")
    expect(routeTurn({ ...base, background: true, text }).kind).toBe("cloud")
  })
})
