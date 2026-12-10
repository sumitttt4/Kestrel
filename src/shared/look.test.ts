import { describe, expect, it } from "vitest"
import { BOT_SHAPE_COUNT, normalizeLook } from "./protocol"

describe("normalizeLook", () => {
  it("keeps a valid look", () => {
    expect(normalizeLook({ shape: 3, hue: 210 })).toEqual({ shape: 3, hue: 210 })
  })
  it("wraps shape and hue into range", () => {
    expect(normalizeLook({ shape: BOT_SHAPE_COUNT + 1, hue: -30 })).toEqual({ shape: 1, hue: 330 })
    expect(normalizeLook({ shape: 2.6, hue: 719.6 })).toEqual({ shape: 3, hue: 0 })
  })
  it("rejects anything else", () => {
    for (const v of [undefined, null, "blue", { shape: "1", hue: 2 }, { shape: 1 }, { shape: Number.NaN, hue: 1 }, { shape: 1, hue: Infinity }]) {
      expect(normalizeLook(v)).toBeUndefined()
    }
  })
})
