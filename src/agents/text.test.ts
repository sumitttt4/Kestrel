import { describe, expect, it } from "vitest"
import { decodeHookToken, encodeHookToken, hookPath } from "./hooks"
import { taskLine, workspacePath } from "./text"
import { upsertCard } from "@/shared/board"
import { columnForStatus } from "@/shared/protocol"
import type { MissionCard } from "@/shared/protocol"

describe("workspacePath", () => {
  it("resolves relative paths under /workspace", () => {
    expect(workspacePath("notes/today.md")).toBe("/workspace/notes/today.md")
    expect(workspacePath("/workspace/./a/../b.txt")).toBe("/workspace/b.txt")
  })
  it("refuses escapes", () => {
    expect(workspacePath("../../etc/passwd")).toBeNull()
    expect(workspacePath("/etc/passwd")).toBeNull()
    expect(workspacePath("/workspace-evil/x")).toBeNull()
    expect(workspacePath("   ")).toBeNull()
  })
})

describe("taskLine", () => {
  it("takes the first line and strips routine tags", () => {
    expect(taskLine("[routine] Check the inbox")).toBe("Check the inbox")
    expect(taskLine("\n\n  Draft the launch post\nwith a hook")).toBe("Draft the launch post")
  })
  it("truncates long lines", () => {
    expect(taskLine("x".repeat(200), 10)).toBe(`${"x".repeat(9)}…`)
  })
})

describe("webhook tokens", () => {
  it("round-trips the user id and secret", () => {
    const token = encodeHookToken("a1b2c3", "s3cret")
    expect(decodeHookToken(token)).toEqual({ userId: "a1b2c3", secret: "s3cret" })
    expect(hookPath("ops", token)).toBe(`/api/hooks/ops/${token}`)
  })
  it("rejects malformed tokens", () => {
    expect(decodeHookToken("nodot")).toBeNull()
    expect(decodeHookToken(".secret")).toBeNull()
    expect(decodeHookToken("abc.")).toBeNull()
    expect(decodeHookToken(`${btoa("bad user!")}.x`)).toBeNull()
  })
})

describe("Mission Board", () => {
  const card = (id: string, column: MissionCard["column"], t = 1): MissionCard => ({
    id, botId: "b", botName: "Bot", title: id, column, source: "chat", createdAt: t, updatedAt: t,
  })

  it("upserts a card to the front and keeps its createdAt", () => {
    const board = [card("a", "working", 1), card("b", "queued", 2)]
    const next = upsertCard(board, { ...card("a", "completed", 9) })
    expect(next.map((c) => c.id)).toEqual(["a", "b"])
    expect(next[0].column).toBe("completed")
    expect(next[0].createdAt).toBe(1)
  })

  it("drops old completed cards first when full", () => {
    const board = [card("w", "working"), card("c1", "completed"), card("n", "needs_attention")]
    const next = upsertCard(board, card("new", "queued"), 3)
    expect(next.map((c) => c.id)).toEqual(["new", "w", "n"])
  })

  it("maps statuses to columns", () => {
    expect(columnForStatus("working")).toBe("working")
    expect(columnForStatus("needs_login")).toBe("needs_attention")
    expect(columnForStatus("needs_approval")).toBe("needs_attention")
    expect(columnForStatus("scheduled")).toBe("queued")
    expect(columnForStatus("idle")).toBe("completed")
  })
})
