import { describe, expect, it } from "vitest"
import { matchRoute } from "./router"

describe("matchRoute", () => {
  it("keeps /app and /demo apart with the same screens", () => {
    expect(matchRoute("/")).toEqual({ name: "landing" })
    expect(matchRoute("/app")).toEqual({ name: "workbench", base: "/app" })
    expect(matchRoute("/demo")).toEqual({ name: "workbench", base: "/demo" })
    expect(matchRoute("/demo/board")).toEqual({ name: "board", base: "/demo" })
    expect(matchRoute("/app/bots/scout")).toEqual({ name: "workbench", base: "/app", botId: "scout" })
    expect(matchRoute("/demo/bots/a%20b/")).toEqual({ name: "workbench", base: "/demo", botId: "a b" })
  })

  it("serves the docs page at /docs", () => {
    expect(matchRoute("/docs")).toEqual({ name: "docs" })
    expect(matchRoute("/docs/")).toEqual({ name: "docs" })
    expect(matchRoute("/docsx")).toEqual({ name: "landing" })
  })

  it("does not treat look-alike paths as the app", () => {
    expect(matchRoute("/demos")).toEqual({ name: "landing" })
    expect(matchRoute("/application")).toEqual({ name: "landing" })
  })
})
