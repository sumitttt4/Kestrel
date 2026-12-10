import { describe, expect, it, vi } from "vitest"

vi.mock("@cloudflare/think/tools/browser", () => ({ createBrowserRuntime: () => ({ tools: {} }) }))

const { MIN_USABLE_CHARS, outline, pageSlug, usablePage, withFallback } = await import("./browser-tools")

describe("usablePage", () => {
  it("rejects short or blocked pages", () => {
    expect(usablePage("tiny")).toBe(false)
    expect(usablePage(`Please enable JavaScript to continue. ${"x".repeat(400)}`)).toBe(false)
    expect(usablePage(null)).toBe(false)
  })
  it("accepts real content", () => {
    expect(usablePage("# Docs\n" + "word ".repeat(MIN_USABLE_CHARS))).toBe(true)
  })
})

describe("withFallback (Kitesurf first)", () => {
  it("uses Kitesurf when its result is usable", async () => {
    const run = vi.fn(async (engine: string) => `${engine} ${"x".repeat(300)}`)
    const out = await withFallback("kitesurf", run, usablePage)
    expect(out.engine).toBe("kitesurf")
    expect(run).toHaveBeenCalledTimes(1)
  })
  it("retries on Chromium when Kitesurf throws", async () => {
    const run = vi.fn(async (engine: string) => {
      if (engine === "kitesurf") throw new Error("render failed")
      return "x".repeat(300)
    })
    const out = await withFallback("kitesurf", run, usablePage)
    expect(out.engine).toBe("chromium")
    expect(run.mock.calls.map((c) => c[0])).toEqual(["kitesurf", "chromium"])
  })
  it("retries on Chromium when Kitesurf output is unusable", async () => {
    const run = vi.fn(async (engine: string) => (engine === "kitesurf" ? "empty" : "y".repeat(300)))
    expect((await withFallback("kitesurf", run, usablePage)).engine).toBe("chromium")
  })
  it("goes straight to Chromium when configured", async () => {
    const run = vi.fn(async () => "z")
    expect((await withFallback("chromium", run, () => false)).engine).toBe("chromium")
    expect(run).toHaveBeenCalledTimes(1)
  })
})

describe("helpers", () => {
  it("slugs page URLs", () => {
    expect(pageSlug("https://www.example.com/docs/Intro?x=1")).toBe("example-com-docs-intro")
    expect(pageSlug("not a url")).toBe("page")
  })
  it("outlines headings with line numbers", () => {
    expect(outline("# A\ntext\n## B\n#nope")).toEqual(["1: # A", "3: ## B"])
  })
})
