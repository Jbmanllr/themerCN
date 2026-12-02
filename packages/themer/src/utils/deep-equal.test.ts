// Proves isDeepEqual separates objects whose own key sets differ even when
// both hold `undefined` values.
import { describe, expect, it } from "vitest"

import { isDeepEqual } from "./deep-equal"

describe("isDeepEqual", () => {
  it("tells apart key sets of the same size when one side holds undefined", () => {
    expect(isDeepEqual({ a: undefined, z: 1 }, { b: "red", z: 1 })).toBe(false)
    expect(isDeepEqual({ b: "red", z: 1 }, { a: undefined, z: 1 })).toBe(false)
  })

  it("treats an explicit undefined on both sides as equal", () => {
    expect(
      isDeepEqual(
        { currentMode: undefined, s: [1] },
        { currentMode: undefined, s: [1] }
      )
    ).toBe(true)
  })

  it("handles null, arrays vs objects, nested structures, and NaN", () => {
    expect(isDeepEqual(null, {})).toBe(false)
    expect(isDeepEqual({}, null)).toBe(false)
    expect(isDeepEqual([1, 2], { 0: 1, 1: 2 })).toBe(false)
    expect(isDeepEqual([1, 2], [1, 2, 3])).toBe(false)
    expect(isDeepEqual([1, { a: 2 }], [1, { a: 2 }])).toBe(true)
    expect(isDeepEqual([1, { a: 2 }], [1, { a: 3 }])).toBe(false)
    expect(isDeepEqual(Number.NaN, Number.NaN)).toBe(false)
  })
})
