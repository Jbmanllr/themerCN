// Proves OKLCH colour transforms (utils/color-transforms.ts): Neutral Tint,
// Accent Chroma, Contrast Level, Law 4 dark chroma clamp, yellow-ink
// inversion, anti-halation bounds, and C8-locked Typography Pairings.
import * as culori from "culori"
import { describe, expect, it } from "vitest"

import { defaultHSLAdjustments, defaultThemeState } from "../config/defaults"
import { resolvePreset } from "../config/presets"
import { TYPOGRAPHY_PAIRING_FONTS } from "../config/typography-pairings"
import type { ThemeColorTokens } from "../types"
import {
  applyColorTransforms,
  deriveDarkChroma,
  shouldInvertPrimaryInk,
} from "./color-transforms"

const toOklch = culori.converter("oklch")

describe("TYPOGRAPHY_PAIRING_FONTS", () => {
  it("locks geometric pairing to Inter / Source Serif 4 / Geist Mono (C8)", () => {
    expect(TYPOGRAPHY_PAIRING_FONTS.geometric.sans).toContain("Inter")
    expect(TYPOGRAPHY_PAIRING_FONTS.geometric.heading).toContain("Inter")
    expect(TYPOGRAPHY_PAIRING_FONTS.geometric.serif).toContain("Source Serif 4")
    expect(TYPOGRAPHY_PAIRING_FONTS.geometric.mono).toContain("Geist Mono")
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
      expect(fonts.sans.length).toBeGreaterThan(0)
      expect(fonts.heading.length).toBeGreaterThan(0)
      expect(fonts.serif.length).toBeGreaterThan(0)
      expect(fonts.mono.length).toBeGreaterThan(0)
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
    // Near-achromatic warm whites/grays must NOT trigger yellow-ink inversion (Neon #8).
    expect(shouldInvertPrimaryInk({ l: 0.95, c: 0.005, h: 85 })).toBe(false)
    expect(shouldInvertPrimaryInk({ l: 0.8, c: 0.055, h: 95 })).toBe(false)
  })
})

describe("applyColorTransforms", () => {
  it("returns base colors untouched when no transform is active", () => {
    const base = {
      light: defaultThemeState.color.light,
      dark: defaultThemeState.color.dark,
    }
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
    const chromaticBase: { light: ThemeColorTokens; dark: ThemeColorTokens } = {
      light: {
        ...defaultThemeState.color.light,
        primary: "oklch(0.55 0.22 260)",
      },
      dark: {
        ...defaultThemeState.color.dark,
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
    const base: { light: ThemeColorTokens; dark: ThemeColorTokens } = {
      light: {
        ...defaultThemeState.color.light,
        primary: "oklch(0.82 0.16 95)",
        "primary-foreground": "oklch(0.985 0 0)",
      },
      dark: {
        ...defaultThemeState.color.dark,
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

  it("computes Accent Chroma relative to baseAccentChroma so Cockpit vivid -> balanced -> muted visibly steps down", () => {
    const cockpit = resolvePreset("cockpit")
    expect(cockpit.color.accentChroma).toBe("vivid")

    const balanced = applyColorTransforms(cockpit.color, {
      neutralTint: cockpit.color.neutralTint,
      baseNeutralTint: cockpit.color.neutralTint,
      contrastLevel: cockpit.color.contrastLevel,
      baseContrastLevel: cockpit.color.contrastLevel,
      accentChroma: "balanced",
      baseAccentChroma: "vivid",
    })
    const muted = applyColorTransforms(cockpit.color, {
      neutralTint: cockpit.color.neutralTint,
      baseNeutralTint: cockpit.color.neutralTint,
      contrastLevel: cockpit.color.contrastLevel,
      baseContrastLevel: cockpit.color.contrastLevel,
      accentChroma: "muted",
      baseAccentChroma: "vivid",
    })

    const vividLightC = toOklch(cockpit.color.light.ring)!.c
    const balancedLightC = toOklch(balanced.light.ring)!.c
    const mutedLightC = toOklch(muted.light.ring)!.c
    expect(balancedLightC).toBeLessThan(vividLightC - 0.02)
    expect(mutedLightC).toBeLessThan(balancedLightC - 0.02)

    const vividDarkC = toOklch(cockpit.color.dark.ring)!.c
    const balancedDarkC = toOklch(balanced.dark.ring)!.c
    const mutedDarkC = toOklch(muted.dark.ring)!.c
    expect(balancedDarkC).toBeLessThan(vividDarkC - 0.02)
    expect(mutedDarkC).toBeLessThan(balancedDarkC - 0.02)
  })

  it("computes Contrast Level relative to baseContrastLevel so Ink high -> standard -> soft visibly softens contrast", () => {
    const ink = resolvePreset("ink")
    expect(ink.color.contrastLevel).toBe("high")

    const standard = applyColorTransforms(ink.color, {
      neutralTint: ink.color.neutralTint,
      baseNeutralTint: ink.color.neutralTint,
      contrastLevel: "standard",
      baseContrastLevel: "high",
      accentChroma: "vivid",
      baseAccentChroma: "vivid",
    })
    const soft = applyColorTransforms(ink.color, {
      neutralTint: ink.color.neutralTint,
      baseNeutralTint: ink.color.neutralTint,
      contrastLevel: "soft",
      baseContrastLevel: "high",
      accentChroma: "vivid",
      baseAccentChroma: "vivid",
    })

    // Light mode: stepping down from high raises foreground/muted/border lightness.
    expect(toOklch(standard.light.foreground)!.l).toBeGreaterThan(
      toOklch(ink.color.light.foreground)!.l + 0.03
    )
    expect(toOklch(soft.light.foreground)!.l).toBeGreaterThan(
      toOklch(standard.light.foreground)!.l + 0.02
    )
    expect(toOklch(standard.light["muted-foreground"])!.l).toBeGreaterThan(
      toOklch(ink.color.light["muted-foreground"])!.l + 0.04
    )
    expect(toOklch(standard.light.border)!.l).toBeGreaterThan(
      toOklch(ink.color.light.border)!.l + 0.1
    )

    // Dark mode: stepping down from high lowers foreground/muted/border lightness.
    expect(toOklch(standard.dark.foreground)!.l).toBeLessThan(
      toOklch(ink.color.dark.foreground)!.l - 0.02
    )
    expect(toOklch(soft.dark.foreground)!.l).toBeLessThan(
      toOklch(standard.dark.foreground)!.l - 0.02
    )
    expect(toOklch(standard.dark["muted-foreground"])!.l).toBeLessThan(
      toOklch(ink.color.dark["muted-foreground"])!.l - 0.03
    )
    expect(toOklch(standard.dark.border)!.l).toBeLessThan(
      toOklch(ink.color.dark.border)!.l - 0.08
    )
  })
})
