// Proves OKLCH colour transforms (utils/color-transforms.ts): Neutral Tint,
// Accent Chroma, Contrast Level, Law 4 dark chroma clamp, yellow-ink
// inversion, anti-halation bounds, and C8-locked Typography Pairings.
import * as culori from "culori"
import { describe, expect, it } from "vitest"

import { defaultHSLAdjustments, defaultThemeState } from "../config/defaults"
import type { ThemeStyles } from "../types"
import {
  TYPOGRAPHY_PAIRING_FONTS,
  applyColorTransforms,
  deriveDarkChroma,
  shouldInvertPrimaryInk,
} from "./color-transforms"

const toOklch = culori.converter("oklch")

describe("TYPOGRAPHY_PAIRING_FONTS", () => {
  it("locks geometric pairing to Inter / Source Serif 4 / Geist Mono (C8)", () => {
    expect(TYPOGRAPHY_PAIRING_FONTS.geometric["font-sans"]).toContain("Inter")
    expect(TYPOGRAPHY_PAIRING_FONTS.geometric["font-heading"]).toContain(
      "Inter"
    )
    expect(TYPOGRAPHY_PAIRING_FONTS.geometric["font-serif"]).toContain(
      "Source Serif 4"
    )
    expect(TYPOGRAPHY_PAIRING_FONTS.geometric["font-mono"]).toContain(
      "Geist Mono"
    )
  })

  it("provides all four font slots for all five concrete pairings", () => {
    for (const pairing of [
      "system",
      "geometric",
      "editorial",
      "technical",
      "rounded",
    ] as const) {
      const fonts = TYPOGRAPHY_PAIRING_FONTS[pairing]
      expect(fonts["font-sans"].length).toBeGreaterThan(0)
      expect(fonts["font-heading"].length).toBeGreaterThan(0)
      expect(fonts["font-serif"].length).toBeGreaterThan(0)
      expect(fonts["font-mono"].length).toBeGreaterThan(0)
    }
  })
})

describe("Law 4 OKLCH helpers", () => {
  it("clamps dark chroma via min(0.80 * C_light, 0.92 * C_max)", () => {
    const blue = toOklch("#2563eb")!
    const darkBlue = deriveDarkChroma({ l: blue.l, c: blue.c, h: blue.h }, 0.7)
    expect(darkBlue.l).toBe(0.7)
    expect(darkBlue.c).toBeCloseTo(0.1441, 3)

    const yellow = toOklch("#ffde59")!
    const darkYellow = deriveDarkChroma(
      { l: yellow.l, c: yellow.c, h: yellow.h },
      0.79
    )
    expect(darkYellow.c).toBeCloseTo(0.1221, 3)
  })

  it("identifies high-lightness yellow-band hues needing dark ink inversion", () => {
    expect(shouldInvertPrimaryInk({ l: 0.78, c: 0.16, h: 95 })).toBe(true)
    expect(shouldInvertPrimaryInk({ l: 0.68, c: 0.14, h: 65 })).toBe(true)
    expect(shouldInvertPrimaryInk({ l: 0.67, c: 0.14, h: 95 })).toBe(false)
    expect(shouldInvertPrimaryInk({ l: 0.78, c: 0.16, h: 250 })).toBe(false)
  })
})

describe("applyColorTransforms", () => {
  it("returns base styles untouched when no transform is active", () => {
    const base = defaultThemeState.styles
    const result = applyColorTransforms(base, {
      neutralTint: "neutral",
      baseNeutralTint: "neutral",
      contrastLevel: "standard",
      baseContrastLevel: "standard",
      accentChroma: "balanced",
      baseAccentChroma: "balanced",
      hslAdjustments: defaultHSLAdjustments,
    })
    expect(result).toBe(base)
  })

  it("tints neutral surfaces along warm/cool/auto hues while tapering pure white", () => {
    const chromaticBase: ThemeStyles = {
      light: {
        ...defaultThemeState.styles.light,
        primary: "oklch(0.55 0.22 260)",
      },
      dark: {
        ...defaultThemeState.styles.dark,
        primary: "oklch(0.70 0.15 260)",
      },
    }

    const warm = applyColorTransforms(chromaticBase, {
      neutralTint: "warm",
      baseNeutralTint: "neutral",
      contrastLevel: "standard",
      baseContrastLevel: "standard",
      accentChroma: "balanced",
      baseAccentChroma: "balanced",
    })
    const warmBorder = toOklch(warm.light.border)!
    expect(warmBorder.c).toBeGreaterThan(0.004)
    expect(warmBorder.h).toBeCloseTo(78, 0)
    // Pure white (L = 1) tapers chroma to 0.
    expect(toOklch(warm.light.background)!.c).toBeCloseTo(0, 4)

    const auto = applyColorTransforms(chromaticBase, {
      neutralTint: "auto",
      baseNeutralTint: "neutral",
      contrastLevel: "standard",
      baseContrastLevel: "standard",
      accentChroma: "balanced",
      baseAccentChroma: "balanced",
    })
    const autoBorder = toOklch(auto.light.border)!
    expect(autoBorder.c).toBeGreaterThan(0.004)
    expect(autoBorder.h).toBeCloseTo(260, 0)
  })

  it("scales accent chroma and enforces yellow-ink inversion and dark anti-halation", () => {
    const base: ThemeStyles = {
      light: {
        ...defaultThemeState.styles.light,
        primary: "oklch(0.82 0.16 95)",
        "primary-foreground": "oklch(0.985 0 0)",
      },
      dark: {
        ...defaultThemeState.styles.dark,
        background: "oklch(0.04 0 0)",
        foreground: "oklch(0.99 0 0)",
        primary: "oklch(0.72 0.14 250)",
      },
    }

    const mono = applyColorTransforms(base, {
      neutralTint: "neutral",
      baseNeutralTint: "neutral",
      contrastLevel: "standard",
      baseContrastLevel: "standard",
      accentChroma: "monochrome",
      baseAccentChroma: "balanced",
    })
    expect(toOklch(mono.light.primary)!.c).toBeCloseTo(0, 4)
    expect(toOklch(mono.dark.primary)!.c).toBeCloseTo(0, 4)

    const highVivid = applyColorTransforms(base, {
      neutralTint: "neutral",
      baseNeutralTint: "neutral",
      contrastLevel: "high",
      baseContrastLevel: "standard",
      accentChroma: "vivid",
      baseAccentChroma: "balanced",
    })
    // Yellow high-lightness primary gets dark ink (L <= 0.18).
    expect(
      toOklch(highVivid.light["primary-foreground"])!.l
    ).toBeLessThanOrEqual(0.18)
    // Anti-halation guard: dark foreground L <= 0.94, dark background L >= 0.08.
    expect(toOklch(highVivid.dark.foreground)!.l).toBeLessThanOrEqual(0.9401)
    expect(toOklch(highVivid.dark.background)!.l).toBeGreaterThanOrEqual(0.0799)
  })
})
