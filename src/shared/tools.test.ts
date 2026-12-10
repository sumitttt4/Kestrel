import { describe, expect, it } from "vitest"
import { DEFAULT_RULES } from "./protocol"
import type { PermissionRules } from "./protocol"
import { TAKEOVER_TOOL, TOOL_CLASS, approvalCard, blockReason, decide, toolFields, toolSummary } from "./tools"

const rules = (patch: Partial<PermissionRules>): PermissionRules => ({ ...DEFAULT_RULES, ...patch })

describe("decide", () => {
  it("maps each level to a decision", () => {
    expect(decide(rules({ run_code: "allow" }), "exec")).toBe("allow")
    expect(decide(rules({ run_code: "ask_first" }), "exec")).toBe("ask")
    expect(decide(rules({ run_code: "block" }), "exec")).toBe("block")
  })

  it("covers every tool in a class with one rule", () => {
    const r = rules({ write_files: "block" })
    for (const name of ["write", "edit", "delete"]) expect(decide(r, name)).toBe("block")
    expect(decide(r, "read")).toBe("allow")
  })

  it("turns ask_first into block for background turns", () => {
    expect(decide(rules({ browser_drive: "ask_first" }), "browser_execute", { background: true })).toBe("block")
    expect(decide(rules({ browser_drive: "allow" }), "browser_execute", { background: true })).toBe("allow")
  })

  it("asks about unknown tools, and blocks them in the background", () => {
    expect(decide(DEFAULT_RULES, "mystery_tool")).toBe("ask")
    expect(decide(DEFAULT_RULES, "mystery_tool", { background: true })).toBe("block")
  })

  it("always asks for the takeover, and never allows it in the background", () => {
    const allowAll = Object.fromEntries(Object.keys(DEFAULT_RULES).map((k) => [k, "allow"])) as PermissionRules
    expect(decide(allowAll, TAKEOVER_TOOL)).toBe("ask")
    expect(decide(allowAll, TAKEOVER_TOOL, { background: true })).toBe("block")
  })

  it("never gates bookkeeping tools", () => {
    const blockAll = Object.fromEntries(Object.keys(DEFAULT_RULES).map((k) => [k, "block"])) as PermissionRules
    expect(decide(blockAll, "set_task")).toBe("allow")
  })

  it("has a rule class for every mapped tool", () => {
    for (const cls of Object.values(TOOL_CLASS)) expect(DEFAULT_RULES[cls]).toBeDefined()
  })
})

describe("blockReason", () => {
  it("says the user blocked it", () => {
    expect(blockReason(rules({ run_code: "block" }), "exec")).toMatch(/blocked this kind of action/)
  })
  it("explains background turns", () => {
    expect(blockReason(DEFAULT_RULES, "exec", { background: true })).toMatch(/background work/)
  })
})

describe("display", () => {
  it("labels known fields and never dumps JSON", () => {
    expect(toolFields("exec", { command: "npm test", backend: "shell", extra: { a: 1 } })).toEqual([
      ["Command", "npm test"],
      ["Runs on", "shell"],
    ])
  })
  it("summarizes a call in one line", () => {
    expect(toolSummary("read", { path: "/workspace/notes.md" })).toBe("Read a file · /workspace/notes.md")
    expect(toolSummary("ls", {})).toBe("List a folder")
  })
  it("shows only scalar fields of unknown tools", () => {
    expect(toolFields("custom_tool", { query: "cats", options: { deep: true } })).toEqual([["query", "cats"]])
  })
  it("builds an approval card", () => {
    const card = approvalCard("request_login", "t1", "a1", { instructions: "Sign in to GitHub", url: "https://github.com/login" })
    expect(card.actionClass).toBe("takeover")
    expect(card.title).toBe("Hand the browser to you")
    expect(card.fields[0]).toEqual(["What to do", "Sign in to GitHub"])
  })
})
