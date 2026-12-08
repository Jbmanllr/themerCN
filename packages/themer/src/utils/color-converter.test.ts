// Proves the export formatters keep a colour's transparency: a translucent
// colour exported as hsl, rgb, hex or oklch parses back with the same alpha,
// and an opaque one gets no alpha part.
import * as culori from "culori"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  colorFormatter,
  colorToHslChannels,
  isValidColor,
  normalizeColorForCompare,
  toColorInputValue,
} from "./color-converter"

const FORMATS = ["hsl", "rgb", "hex", "oklch"] as const

function alphaOf(color: string): number {
  return culori.parse(color)?.alpha ?? 1
}

describe("colorFormatter", () => {
  it.each(FORMATS)("keeps alpha in every export format (%s)", (format) => {
    const exported = colorFormatter("rgb(255 0 0 / 0.5)", format)
    expect(alphaOf(exported)).toBeCloseTo(0.5, 2)
  })

  it.each(FORMATS)("adds no alpha to an opaque colour (%s)", (format) => {
    const exported = colorFormatter("#ff0000", format)
    expect(culori.parse(exported)?.alpha).toBeUndefined()
  })

  it("formats concrete values across all four Tailwind v4 export formats", () => {
    expect(colorFormatter("#ff0000", "hex")).toBe("#ff0000")
    expect(colorFormatter("#ff0000", "rgb")).toBe("rgb(255, 0, 0)")
    expect(colorFormatter("#ff0000", "hsl")).toBe("hsl(0 100% 50%)")
    expect(colorFormatter("#ff0000", "oklch")).toMatch(/^oklch\(/)
  })
})

describe("colorToHslChannels", () => {
  it("formats CSS colours as space-separated H S% L% channels without alpha", () => {
    expect(colorToHslChannels("oklch(0 0 0)")).toBe("0 0% 0%")
    expect(colorToHslChannels("#ff0000")).toBe("0 100% 50%")
    expect(colorToHslChannels("rgb(255 0 0 / 0.5)")).toBe("0 100% 50%")
    expect(colorToHslChannels("oklch(0.3 0.1 250)")).toMatch(
      /^[\d.]+ [\d.]+% [\d.]+%$/
    )
  })

  it("returns an unparseable colour unchanged and warns only in development", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      expect(colorToHslChannels("var(--shadow-tint)")).toBe(
        "var(--shadow-tint)"
      )
      expect(warn).toHaveBeenCalledTimes(1)

      vi.stubEnv("NODE_ENV", "production")
      expect(colorToHslChannels("var(--shadow-tint)")).toBe(
        "var(--shadow-tint)"
      )
      expect(warn).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllEnvs()
      warn.mockRestore()
    }
  })
})

describe("isValidColor, normalizeColorForCompare, toColorInputValue", () => {
  it("validates CSS colours and rejects blank or garbage strings", () => {
    expect(isValidColor("#ff0000")).toBe(true)
    expect(isValidColor("oklch(0.6 0.2 25)")).toBe(true)
    expect(isValidColor("transparent")).toBe(true)
    expect(isValidColor("")).toBe(false)
    expect(isValidColor("   ")).toBe(false)
    expect(isValidColor("not-a-color")).toBe(false)
  })

  it("normalises equivalent colours across syntaxes and keeps transparent distinct", () => {
    expect(normalizeColorForCompare("#FFF")).toBe(
      normalizeColorForCompare("rgb(255 255 255)")
    )
    expect(normalizeColorForCompare("#fb2c36")).toBe(
      normalizeColorForCompare("oklch(63.7% 0.237 25.331)")
    )
    expect(normalizeColorForCompare("transparent")).toBe("transparent")
    expect(normalizeColorForCompare("transparent")).not.toBe(
      normalizeColorForCompare("#000000")
    )
    expect(normalizeColorForCompare("oklch(1 0 0 / 10%)")).not.toBe(
      normalizeColorForCompare("oklch(1 0 0)")
    )
    expect(normalizeColorForCompare("oklch(1 0 0 / 10%)")).toBe(
      normalizeColorForCompare("rgb(255 255 255 / 0.1)")
    )
    expect(normalizeColorForCompare("var(--Brand)")).toBe("var(--brand)")
  })

  it("converts valid colours to #rrggbb for <input type=color> and falls back to #000000", () => {
    expect(toColorInputValue("rgb(255 0 0)")).toBe("#ff0000")
    expect(toColorInputValue("oklch(63.7% 0.237 25.331)")).toBe("#fb2c36")
    expect(toColorInputValue("not-a-color")).toBe("#000000")
  })
})

describe("a colour culori cannot parse", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  // A Theme may hold any CSS colour (`var(--brand)`, `color-mix(…)`): the
  // value is exported as written, and the warning is for the developer.
  it("is returned as written, with a warning in development only", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})

    expect(colorFormatter("var(--brand)", "hex")).toBe("var(--brand)")
    expect(warn).toHaveBeenCalledTimes(1)

    vi.stubEnv("NODE_ENV", "production")
    expect(colorFormatter("var(--brand)", "hex")).toBe("var(--brand)")
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
