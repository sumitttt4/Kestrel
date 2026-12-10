import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DemoStore } from "./store"

type AnyPart = { type: string; state?: string; text?: string; toolCallId?: string; output?: unknown }

function parts(store: DemoStore, botId: string) {
  return store.bots[botId].messages.flatMap((m) => m.parts as unknown as AnyPart[])
}

function lastText(store: DemoStore, botId: string) {
  return parts(store, botId)
    .filter((p) => p.type === "text")
    .at(-1)?.text
}

describe("DemoStore", () => {
  // The demo must never reach the network: fail loudly if anything tries.
  const fetchSpy = vi.fn(() => Promise.reject(new Error("network in demo")))
  const wsSpy = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal("fetch", fetchSpy)
    vi.stubGlobal("WebSocket", wsSpy)
  })
  afterEach(() => {
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(wsSpy).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it("starts with 3 bots, an approval, a sign-in takeover and board cards", () => {
    const store = new DemoStore()
    expect(store.hub.bots.map((b) => b.id)).toEqual(["scout", "ledger", "triage"])
    expect(parts(store, "scout").some((p) => p.state === "approval-requested")).toBe(true)
    expect(store.bots.ledger.state.browser.phase).toBe("needs_login")
    expect(store.hub.board.filter((c) => c.column === "needs_attention")).toHaveLength(2)
    expect(store.hub.skills[0].commit).toMatch(/^[0-9a-f]{40}$/)
  })

  it("Approve runs the command and appends a follow-up", async () => {
    const store = new DemoStore()
    const listener = vi.fn()
    store.subscribe(listener)
    store.respond("scout", "ap1", true)

    const exec = () => parts(store, "scout").find((p) => p.type === "tool-exec")!
    expect(exec().state).toBe("approval-responded")
    expect(store.bots.scout.state.status).toBe("working")

    await vi.runAllTimersAsync()
    expect(exec().state).toBe("output-available")
    expect(lastText(store, "scout")).toContain("reports/diff.md")
    expect(store.bots.scout.files["/workspace/reports/diff.md"]).toBeDefined()
    expect(store.bots.scout.state.status).toBe("idle")
    expect(store.bots.scout.status).toBe("ready")
    expect(store.hub.board.find((c) => c.id === "c1")?.column).toBe("completed")
    expect(listener).toHaveBeenCalled()
  })

  it("Deny marks the step denied and the bot says so", async () => {
    const store = new DemoStore()
    store.respond("scout", "ap1", false, "The user declined.")
    await vi.runAllTimersAsync()
    expect(parts(store, "scout").find((p) => p.type === "tool-exec")?.state).toBe("output-denied")
    expect(lastText(store, "scout")).toContain("won't run it")
    expect(store.hub.board.find((c) => c.id === "c1")?.detail).toBe("You declined the script")
  })

  it("I'm done clears the takeover and resumes the bot", async () => {
    const store = new DemoStore()
    const stub = store.botStub("ledger")
    await stub.beginTakeover()
    expect(store.bots.ledger.state.browser.phase).toBe("user_in_control")

    await stub.finishTakeover()
    store.respond("ledger", "ap2", true)
    expect(store.bots.ledger.state.browser.phase).toBe("driving")
    expect(store.bots.ledger.state.browser.toolCallId).toBeUndefined()

    await vi.runAllTimersAsync()
    const login = parts(store, "ledger").find((p) => p.type === "tool-request_login")!
    expect(login.state).toBe("output-available")
    expect(store.bots.ledger.state.browser.phase).toBe("idle")
    expect(store.bots.ledger.state.status).toBe("idle")
    expect(Object.keys(store.bots.ledger.files)).toContain("/workspace/reconcile/2026-11.csv")
    expect(lastText(store, "ledger")).toContain("INV-11-003")
    expect(store.hub.bots.find((b) => b.id === "ledger")?.status).toBe("idle")
  })

  it("a typed prompt streams a scripted reply", async () => {
    const store = new DemoStore()
    store.sendMessage("triage", "Is the API down?")
    expect(store.bots.triage.status).toBe("submitted")
    expect(store.bots.triage.state.status).toBe("working")
    expect(store.hub.board.some((c) => c.botId === "triage" && c.title === "Is the API down?" && c.column === "working")).toBe(true)

    // Part-way through, the reply is visibly streaming.
    let sawPartial = false
    for (let i = 0; i < 200 && store.bots.triage.status !== "ready"; i++) {
      await vi.advanceTimersByTimeAsync(40)
      const text = lastText(store, "triage")
      if (store.bots.triage.status === "streaming" && text && !text.includes("scripted in your browser")) sawPartial = true
    }
    expect(sawPartial).toBe(true)
    expect(store.bots.triage.status).toBe("ready")
    expect(lastText(store, "triage")).toContain("Is the API down?")
    expect(parts(store, "triage").some((p) => p.type === "tool-web_read" && p.state === "output-available")).toBe(true)
  })

  it("Stop ends a turn cleanly", async () => {
    const store = new DemoStore()
    store.sendMessage("scout", "Check Contoso again")
    await vi.advanceTimersByTimeAsync(900)
    store.stop("scout")
    expect(store.bots.scout.status).toBe("ready")
    expect(parts(store, "scout").some((p) => p.state === "input-available")).toBe(false)
    await vi.runAllTimersAsync()
    expect(store.bots.scout.state.status).toBe("idle")
  })

  it("serves workspace files, including binary placeholders", async () => {
    const store = new DemoStore()
    const stub = store.botStub("scout")
    const tree = await stub.getFileTree()
    expect(tree.children?.map((c) => c.name)).toContain("reports")
    const read = stub.readWorkspaceFile("/workspace/reports/pricing-dec-10.md")
    await vi.runAllTimersAsync()
    const file = await read
    expect("content" in file && file.content).toContain("# Pricing changes")
  })

  it("creates bots and installs skills in memory", async () => {
    const store = new DemoStore()
    const bot = await store.hubStub.createBot({ name: "Docs Writer", role: "Keep the docs current" })
    expect(bot.id).toBe("docs-writer")
    expect(store.hub.bots.map((b) => b.id)).toContain("docs-writer")

    const inspected = store.hubStub.inspectSkill({ source: "anthropics/skills" })
    await vi.runAllTimersAsync()
    const res = await inspected
    if (!("preview" in res)) throw new Error("expected a preview")
    const { preview } = res
    await store.hubStub.installSkill({ source: preview.source, commit: preview.commit, path: preview.path, digest: preview.digest, scope: "all" })
    expect(store.hub.skills.map((s) => s.name)).toContain("webapp-testing")
    expect(store.hub.skills.find((s) => s.name === "webapp-testing")?.files.some((f) => f.path.endsWith(".py"))).toBe(false)
  })

  it("unscripted methods resolve quietly instead of throwing", async () => {
    const store = new DemoStore()
    const stub = store.botStub("scout") as unknown as Record<string, () => Promise<unknown>>
    await expect(stub.somethingNew()).resolves.toBeUndefined()
  })
})
