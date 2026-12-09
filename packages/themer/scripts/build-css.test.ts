import postcss from "postcss"
import { describe, expect, it } from "vitest"

import { astToRegistryCss, deepMergeRegistryCss } from "./build-css.mjs"

describe("build-css astToRegistryCss & deepMergeRegistryCss (S10)", () => {
  it("merges adjacent duplicate blocks when nested keys do not cross intervening siblings", () => {
    const ast = postcss.parse(`
      @layer themer-bridge {
        .a { color: red; }
      }
      @layer themer-bridge {
        .b { color: blue; }
      }
    `)
    const result = astToRegistryCss(ast)
    expect(Object.getPrototypeOf(result)).toBeNull()
    expect(result["@layer themer-bridge"]).toEqual({
      ".a": { color: "red" },
      ".b": { color: "blue" },
    })
  })

  it("throws when adjacent duplicate blocks contain a nested duplicate crossing an intervening sibling", () => {
    const ast = postcss.parse(`
      @layer components {
        .a { color: red; }
        .b { color: blue; }
      }
      @layer components {
        .a { color: green; }
      }
    `)
    expect(() => astToRegistryCss(ast)).toThrow(/non-adjacent nested duplicate/)
  })

  it("uses null-prototype objects and ignores Object.prototype keys like constructor/toString", () => {
    const merged = deepMergeRegistryCss(
      { constructor: { color: "red" } },
      { toString: { color: "blue" } }
    )
    expect(Object.getPrototypeOf(merged)).toBeNull()
    expect(merged.constructor).toEqual({ color: "red" })
    expect(merged.toString).toEqual({ color: "blue" })
  })
})
