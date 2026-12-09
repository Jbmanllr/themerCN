import { describe, expect, it } from "vitest"

import {
  isSafeCssValue,
  serializeJsStringForHtml,
  UNSAFE_CSS_VALUE_RE,
} from "./css-value-safety"

describe("isSafeCssValue", () => {
  it("accepts ordinary CSS values, quoted font stacks, and nested functions", () => {
    expect(isSafeCssValue("#123456")).toBe(true)
    expect(isSafeCssValue("oklch(0.62 0.19 259.81)")).toBe(true)
    expect(
      isSafeCssValue("color-mix(in oklab, var(--card) 72%, transparent)")
    ).toBe(true)
    expect(isSafeCssValue('"DM Sans", "Plus Jakarta Sans", sans-serif')).toBe(
      true
    )
    expect(isSafeCssValue("0 2px 4px rgb(0 0 0 / 0.12)")).toBe(true)
    expect(isSafeCssValue("calc(var(--radius) + 4px)")).toBe(true)
    expect(isSafeCssValue("'Font (Quoted) [1]', sans-serif")).toBe(true)
    expect(isSafeCssValue("\"[unmatched] (inside) 'quote'\"")).toBe(true)
  })

  it("rejects syntax-breaking characters, comments, and backslashes", () => {
    expect(UNSAFE_CSS_VALUE_RE.test("red} body{display:none")).toBe(true)
    expect(isSafeCssValue("red} body{display:none")).toBe(false)
    expect(isSafeCssValue("blue; color: red")).toBe(false)
    expect(isSafeCssValue("red /* comment */")).toBe(false)
    expect(isSafeCssValue("red */")).toBe(false)
    expect(isSafeCssValue("</style><script>alert(1)</script>")).toBe(false)
    expect(isSafeCssValue("10px\\003b")).toBe(false)
    expect(isSafeCssValue("10px\n20px")).toBe(false)
    expect(isSafeCssValue("10px\r20px")).toBe(false)
    expect(isSafeCssValue("10px\f20px")).toBe(false)
  })

  it("rejects url() and @import case-insensitively", () => {
    expect(isSafeCssValue("url(https://evil.example/x.css)")).toBe(false)
    expect(isSafeCssValue("URL( 'https://evil.example/x.png' )")).toBe(false)
    expect(isSafeCssValue("linear-gradient(red, url(x))")).toBe(false)
    expect(isSafeCssValue("@import 'https://evil.example/x.css'")).toBe(false)
    expect(isSafeCssValue("@IMPORT 'evil.css'")).toBe(false)
  })

  it("rejects unbalanced or mis-nested parentheses, brackets, and quotes", () => {
    expect(isSafeCssValue("color-mix(in oklab, red")).toBe(false)
    expect(isSafeCssValue("rgb(1, 2, 3))")).toBe(false)
    expect(isSafeCssValue("attr([data-x")).toBe(false)
    expect(isSafeCssValue("foo]")).toBe(false)
    expect(isSafeCssValue("([)]")).toBe(false)
    expect(isSafeCssValue('"unclosed font')).toBe(false)
    expect(isSafeCssValue("'unclosed font")).toBe(false)
    expect(isSafeCssValue("\"mismatched'")).toBe(false)
  })
})

describe("serializeJsStringForHtml", () => {
  it("escapes <, >, &, U+2028, and U+2029 while preserving JS runtime value", () => {
    const hostile = "tenant</script><!--&a\u2028b\u2029"
    const serialized = serializeJsStringForHtml(hostile)

    expect(serialized).not.toContain("<")
    expect(serialized).not.toContain(">")
    expect(serialized).not.toContain("&")
    expect(serialized).not.toContain("\u2028")
    expect(serialized).not.toContain("\u2029")
    expect(serialized).toContain("\\u003c")
    expect(serialized).toContain("\\u003e")
    expect(serialized).toContain("\\u0026")
    expect(serialized).toContain("\\u2028")
    expect(serialized).toContain("\\u2029")
    expect(new Function(`return ${serialized}`)()).toBe(hostile)
  })

  it("serializes safe ASCII strings identically to JSON.stringify", () => {
    expect(serializeJsStringForHtml("themercn:editor")).toBe(
      JSON.stringify("themercn:editor")
    )
  })
})
