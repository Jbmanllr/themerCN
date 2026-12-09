// Proves the bundled font list is real Google data.
import { describe, expect, it } from "vitest"
import {
  FALLBACK_CATALOG,
  FALLBACK_FONTS,
  filterAndPaginateFonts,
  getPopularFonts,
  prepareFontCatalog,
} from "./font-catalog-data"

describe("bundled font list", () => {
  const categories = [
    "sans-serif",
    "serif",
    "display",
    "handwriting",
    "monospace",
  ] as const

  it("offers about 130 distinct families, at least ten per category", () => {
    const families = new Set(FALLBACK_FONTS.map((font) => font.family))
    expect(families.size).toBe(FALLBACK_FONTS.length)
    expect(families.size).toBeGreaterThanOrEqual(125)
    for (const category of categories) {
      expect(
        FALLBACK_FONTS.filter((font) => font.category === category).length
      ).toBeGreaterThanOrEqual(10)
    }
  })

  it("gives every family a known category and ascending upright weights", () => {
    for (const font of FALLBACK_FONTS) {
      expect(categories).toContain(font.category)
      expect(font.variants.length).toBeGreaterThan(0)
      const weights = font.variants.map(Number)
      expect(weights.every((weight) => weight >= 1 && weight <= 1000)).toBe(
        true
      )
      expect(weights).toEqual([...weights].sort((a, b) => a - b))
    }
  })

  it("carries the weights Google serves, not guessed ones", () => {
    // From fonts.google.com/metadata/fonts: Roboto became a variable family
    // (wght 100-900, wdth 75-100).
    expect(FALLBACK_FONTS.find((font) => font.family === "Roboto")).toEqual({
      family: "Roboto",
      category: "sans-serif",
      variants: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
      variable: true,
    })
  })
})

describe("filterAndPaginateFonts and getPopularFonts", () => {
  it("clamps limit to 1..100, floors floats, and clamps offset to >= 0", () => {
    const clampedHigh = filterAndPaginateFonts(FALLBACK_CATALOG, {
      limit: 500,
      offset: -10,
    })
    expect(clampedHigh.limit).toBe(100)
    expect(clampedHigh.offset).toBe(0)
    expect(clampedHigh.fonts).toHaveLength(100)
    expect(clampedHigh.hasMore).toBe(true)

    const clampedLow = filterAndPaginateFonts(FALLBACK_CATALOG, {
      limit: 0,
      offset: 2.9,
    })
    expect(clampedLow.limit).toBe(1)
    expect(clampedLow.offset).toBe(2)
    expect(clampedLow.fonts).toHaveLength(1)

    const invalidNumbers = filterAndPaginateFonts(FALLBACK_CATALOG, {
      limit: Number.NaN,
      offset: Number.POSITIVE_INFINITY,
    })
    expect(invalidNumbers.limit).toBe(50)
    expect(invalidNumbers.offset).toBe(0)
  })

  it("returns popular fonts by category and mixed defaults for all", () => {
    expect(getPopularFonts("all")).toHaveLength(4)
    expect(getPopularFonts("sans-serif").length).toBeGreaterThan(0)
    expect(getPopularFonts("serif").length).toBeGreaterThan(0)
    expect(getPopularFonts("monospace").length).toBeGreaterThan(0)
  })

  it("promotes exact case-insensitive family matches ahead of substring matches on page 0 (F26)", () => {
    const raw = [
      ...Array.from({ length: 60 }, (_, index) => ({
        family: `Noto Sans Variant ${index}`,
        category: "sans-serif" as const,
        variants: ["400"],
        variable: false,
      })),
      {
        family: "Noto Sans",
        category: "sans-serif" as const,
        variants: ["400", "700"],
        variable: true,
      },
    ]
    const prepared = prepareFontCatalog(raw, (font) => font)
    const page = filterAndPaginateFonts(prepared, {
      query: "noto sans",
      limit: 50,
      offset: 0,
    })
    expect(page.total).toBe(61)
    expect(page.fonts[0]?.family).toBe("Noto Sans")
  })
})
