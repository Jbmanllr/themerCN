// Proves the 29-pair WCAG 2.2 AA/AAA + SC 1.4.11 contrast engine, gamut-safe
// clampChroma + 3-layer Porter-Duff alpha compositing, numerical OKLab
// resolution of --surface-well and destructive-tint, severity tiers with zero
// false alarms on Flagship Presets, advisory beta APCA Lc, and 1-click OKLCH
// Auto-Fix / multi-surface Fix All.
import * as culori from "culori"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DEFAULT_COLOR_DARK, DEFAULT_COLOR_LIGHT } from "../config/defaults"
import { FLAGSHIP_PRESET_IDS } from "../config/flagship-presets"
import { resolvePreset } from "../config/presets"
import type { ThemeMode } from "../types"
import {
  CONTRAST_PAIR_CATALOG,
  checkThemeContrast,
  computeAllContrastFixes,
  computeContrastAutoFix,
  formatContrastRatio,
  resolveToCompositedSrgb,
} from "./contrast-checker"

const defaultLightStyles = DEFAULT_COLOR_LIGHT
const defaultDarkStyles = DEFAULT_COLOR_DARK

const toOklch = culori.converter("oklch")

function rate(foreground: string, background: string) {
  return checkThemeContrast({ foreground, background })[0]!
}

describe("checkThemeContrast", () => {
  const styles = {
    foreground: "#000000",
    background: "#ffffff",
    sidebar: "#ffffff",
    "sidebar-foreground": "#777777",
    "sidebar-accent": "#ffffff",
    "sidebar-accent-foreground": "#ffffff",
  }

  it("rates the sidebar accent pair with the sidebar group", () => {
    const results = checkThemeContrast(styles)
    const accent = results.find((result) => result.bg === "sidebar-accent")
    expect(accent).toMatchObject({
      fg: "sidebar-accent-foreground",
      group: "Sidebar",
      level: "Fail",
      passes: false,
    })
    expect(accent?.ratio).toBeCloseTo(1)
  })

  it("skips pairs with a missing token and keeps the token names", () => {
    const results = checkThemeContrast(styles)
    expect(results.map((result) => `${result.fg}/${result.bg}`)).toEqual([
      "foreground/background",
      "sidebar-foreground/sidebar",
      "sidebar-accent-foreground/sidebar-accent",
    ])
    expect(results[0]).toMatchObject({ level: "AAA", passes: true })
    expect(results[0]?.group).toBeUndefined()
  })

  it("keeps AAA 7, AA 4.5 and AA Large 3, with AA Large failing normal text", () => {
    expect(rate("#000", "#fff")).toMatchObject({ level: "AAA", passes: true })
    // #767676 on white is ~4.54:1.
    expect(rate("#767676", "#fff")).toMatchObject({ level: "AA", passes: true })
    // #949494 on white is ~3.03:1.
    expect(rate("#949494", "#fff")).toMatchObject({
      level: "AA Large",
      passes: false,
    })
    expect(rate("#eeeeee", "#fff")).toMatchObject({
      level: "Fail",
      passes: false,
    })
  })

  it("formats contrast ratios to two decimal places", () => {
    expect(formatContrastRatio(4.5)).toBe("4.50:1")
    expect(formatContrastRatio(21)).toBe("21.00:1")
  })
})

describe("29-pair catalog, alpha compositing, gamut mapping, and severity tiers", () => {
  it("defines all 29 pairs (21 text + 8 SC 1.4.11 non-text) and evaluates all 29 on complete styles", () => {
    expect(CONTRAST_PAIR_CATALOG).toHaveLength(29)
    expect(
      CONTRAST_PAIR_CATALOG.filter((p) => p.category === "text")
    ).toHaveLength(21)
    expect(
      CONTRAST_PAIR_CATALOG.filter((p) => p.category === "non-text")
    ).toHaveLength(8)

    const results = checkThemeContrast(defaultLightStyles, { mode: "light" })
    expect(results).toHaveLength(29)
    expect(results.some((r) => r.id === "muted-fg/well")).toBe(true)
    expect(results.some((r) => r.id === "destructive/tint")).toBe(true)
    expect(results.some((r) => r.id === "ring/bg")).toBe(true)
    expect(results.some((r) => r.id === "input/card")).toBe(true)
    expect(results.some((r) => r.id === "border/bg")).toBe(true)
  })

  it("composites translucent borders and surfaces via 3-layer Porter-Duff sRGB instead of alpha blindness", () => {
    const darkBorderResults = checkThemeContrast(
      {
        ...defaultDarkStyles,
        background: "oklch(0.145 0 0)",
        border: "oklch(1 0 0 / 10%)",
        input: "oklch(1 0 0 / 15%)",
      },
      { mode: "dark", fieldFill: "outlined" }
    )
    const borderOnBg = darkBorderResults.find((r) => r.id === "border/bg")!
    const inputOnBg = darkBorderResults.find((r) => r.id === "input/bg")!

    // True composited oklch(1 0 0 / 10%) over dark bg is ~1.18-1.35:1, NEVER 18.96:1!
    expect(borderOnBg.ratio).toBeGreaterThan(1.05)
    expect(borderOnBg.ratio).toBeLessThan(1.6)
    expect(inputOnBg.ratio).toBeGreaterThan(1.1)
    expect(inputOnBg.ratio).toBeLessThan(2.0)
  })

  it("gamut-maps out-of-gamut OKLCH tokens via clampChroma and catches stock light destructive/tint < 4.5", () => {
    const results = checkThemeContrast(defaultLightStyles, { mode: "light" })
    const destTint = results.find((r) => r.id === "destructive/tint")!
    expect(destTint.tier).toBe("required")
    expect(destTint.passes).toBe(false)
    expect(destTint.ratio).toBeGreaterThan(3.8)
    expect(destTint.ratio).toBeLessThan(4.5)

    // Gamut-clamping keeps channels strictly inside [0, 1].
    const clamped = resolveToCompositedSrgb("oklch(0.577 0.245 27.325)", {
      r: 1,
      g: 1,
      b: 1,
    })
    expect(clamped.valid).toBe(true)
    expect(clamped.rgb.r).toBeGreaterThanOrEqual(0)
    expect(clamped.rgb.r).toBeLessThanOrEqual(1)
    expect(clamped.rgb.g).toBeGreaterThanOrEqual(0)
    expect(clamped.rgb.g).toBeLessThanOrEqual(1)
    expect(clamped.rgb.b).toBeGreaterThanOrEqual(0)
    expect(clamped.rgb.b).toBeLessThanOrEqual(1)
  })

  it("applies anti-false-alarm tiers for SC 1.4.11 inputs and decorative borders", () => {
    const standard = checkThemeContrast(defaultLightStyles, {
      mode: "light",
      contrastLevel: "standard",
      fieldFill: "outlined",
    })
    expect(standard.find((r) => r.id === "ring/bg")?.tier).toBe("required")
    expect(standard.find((r) => r.id === "sidebar-ring/sidebar")?.tier).toBe(
      "required"
    )
    expect(standard.find((r) => r.id === "input/bg")?.tier).toBe("advisory")
    expect(standard.find((r) => r.id === "input/card")?.tier).toBe("advisory")
    expect(standard.find((r) => r.id === "border/bg")?.tier).toBe(
      "informational"
    )
    expect(standard.find((r) => r.id === "border/card")?.tier).toBe(
      "informational"
    )
    expect(standard.find((r) => r.id === "sidebar-border/sidebar")?.tier).toBe(
      "informational"
    )

    const ghost = checkThemeContrast(defaultLightStyles, {
      mode: "light",
      contrastLevel: "standard",
      fieldFill: "ghost",
    })
    expect(ghost.find((r) => r.id === "input/bg")?.tier).toBe("informational")
    expect(ghost.find((r) => r.id === "input/card")?.tier).toBe("informational")

    const filled = checkThemeContrast(defaultLightStyles, {
      mode: "light",
      contrastLevel: "standard",
      fieldFill: "filled",
    })
    expect(filled.find((r) => r.id === "input/bg")?.effectiveInputFill50).toBe(
      true
    )

    const high = checkThemeContrast(defaultLightStyles, {
      mode: "light",
      contrastLevel: "high",
      fieldFill: "outlined",
    })
    expect(high.find((r) => r.id === "fg/bg")?.threshold).toBe(7)
    expect(high.find((r) => r.id === "input/bg")?.tier).toBe("required")
    expect(high.find((r) => r.id === "input/card")?.tier).toBe("required")
    expect(high.find((r) => r.id === "border/bg")?.tier).toBe("advisory")
    expect(high.find((r) => r.id === "sidebar-border/sidebar")?.tier).toBe(
      "advisory"
    )
  })

  it("attaches signed advisory beta APCA Lc values with proper polarity", () => {
    const light = rate("#000000", "#ffffff")
    expect(light.apcaLc).toBeCloseTo(106.04, 2)
    expect(light.apcaFormatted).toBe("Lc +106")
    expect(light.apcaBand).toBe("preferred-body")

    const dark = rate("#ffffff", "#000000")
    expect(dark.apcaLc).toBeCloseTo(-107.88, 2)
    expect(dark.apcaFormatted).toBe("Lc -108")
    expect(dark.apcaBand).toBe("preferred-body")
  })

  it("produces ZERO required failures across all 30 palettes of the 15 Flagship Presets", () => {
    for (const id of FLAGSHIP_PRESET_IDS) {
      const resolved = resolvePreset(id)
      for (const mode of ["light", "dark"] as const satisfies ThemeMode[]) {
        const results = checkThemeContrast(resolved.color[mode], {
          mode,
          contrastLevel: resolved.color.contrastLevel,
          fieldFill: resolved.finish.fieldFill,
        })
        const requiredFailures = results.filter(
          (r) => r.tier === "required" && !r.passes
        )
        expect(
          requiredFailures.map((r) => `${r.id}=${r.ratio.toFixed(2)}`),
          `${id} ${mode} required contrast failures`
        ).toEqual([])
      }
    }
  })
})

describe("1-click OKLCH Auto-Fix & multi-surface Fix All", () => {
  it("converges failing muted text to >= 4.5:1 while preserving hue and sRGB gamut", () => {
    const styles = {
      ...defaultLightStyles,
      background: "#ffffff",
      "muted-foreground": "oklch(0.68 0.08 245)",
    }
    const pair = CONTRAST_PAIR_CATALOG.find((p) => p.id === "muted-fg/bg")!
    const fix = computeContrastAutoFix(pair, styles, {
      mode: "light",
      contrastLevel: "standard",
    })
    expect(fix).not.toBeNull()
    expect(fix!.reachedTarget).toBe(true)
    expect(fix!.nextRatio).toBeGreaterThanOrEqual(4.5)

    // Verify serialized OKLCH parses cleanly and preserves hue (~245).
    const fixedOklch = toOklch(fix!.nextValue)!
    expect(fixedOklch.h).toBeCloseTo(245, 0)

    const rechecked = checkThemeContrast(
      { ...styles, "muted-foreground": fix!.nextValue },
      { mode: "light" }
    ).find((r) => r.id === "muted-fg/bg")!
    expect(rechecked.passes).toBe(true)
    expect(rechecked.ratio).toBeGreaterThanOrEqual(4.5)
  })

  it("converges coupled destructive/tint pair dynamically so destructive on tint passes >= 4.5:1", () => {
    const pair = CONTRAST_PAIR_CATALOG.find((p) => p.id === "destructive/tint")!
    const fix = computeContrastAutoFix(pair, defaultLightStyles, {
      mode: "light",
      contrastLevel: "standard",
    })
    expect(fix).not.toBeNull()
    expect(fix!.reachedTarget).toBe(true)
    expect(fix!.nextRatio).toBeGreaterThanOrEqual(4.5)

    const rechecked = checkThemeContrast(
      { ...defaultLightStyles, destructive: fix!.nextValue },
      { mode: "light" }
    ).find((r) => r.id === "destructive/tint")!
    expect(rechecked.passes).toBe(true)
    expect(rechecked.ratio).toBeGreaterThanOrEqual(4.5)
  })

  it("enforces dark anti-halation ceiling (L <= 0.96) when lightening text on dark backgrounds", () => {
    const darkStyles = {
      ...defaultDarkStyles,
      background: "oklch(0.14 0 0)",
      foreground: "oklch(0.35 0 0)",
    }
    const pair = CONTRAST_PAIR_CATALOG.find((p) => p.id === "fg/bg")!
    const fix = computeContrastAutoFix(pair, darkStyles, {
      mode: "dark",
      contrastLevel: "high",
    })
    expect(fix).not.toBeNull()
    expect(fix!.reachedTarget).toBe(true)
    expect(fix!.nextRatio).toBeGreaterThanOrEqual(7.0)
    expect(toOklch(fix!.nextValue)!.l).toBeLessThanOrEqual(0.96)
  })

  it("applies Law 4 yellow-ink / polarity-flip ink snap (white on bright yellow -> crisp dark ink L <= 0.18)", () => {
    const styles = {
      ...defaultLightStyles,
      primary: "#ffde59",
      "primary-foreground": "#ffffff",
    }
    const pair = CONTRAST_PAIR_CATALOG.find(
      (p) => p.id === "primary-fg/primary"
    )!
    const fix = computeContrastAutoFix(pair, styles, {
      mode: "light",
      contrastLevel: "standard",
    })
    expect(fix).not.toBeNull()
    expect(fix!.reachedTarget).toBe(true)
    expect(fix!.polarityInverted).toBe(true)
    expect(fix!.nextRatio).toBeGreaterThanOrEqual(7.0)
    expect(toOklch(fix!.nextValue)!.l).toBeLessThanOrEqual(0.18)
  })

  it("falls back to bumping alpha when a translucent foreground cannot reach target at original alpha", () => {
    const styles = {
      ...defaultLightStyles,
      background: "#ffffff",
      "muted-foreground": "rgba(0, 0, 0, 0.3)",
    }
    const pair = CONTRAST_PAIR_CATALOG.find((p) => p.id === "muted-fg/bg")!
    const fix = computeContrastAutoFix(pair, styles, {
      mode: "light",
      contrastLevel: "standard",
    })
    expect(fix).not.toBeNull()
    expect(fix!.reachedTarget).toBe(true)
    expect(fix!.nextRatio).toBeGreaterThanOrEqual(4.5)
    expect(culori.parse(fix!.nextValue)?.alpha ?? 1).toBeGreaterThan(0.3)
  })

  it("reports reachedTarget: false cleanly when AAA 7:1 is mathematically unreachable on mid-grey", () => {
    const styles = {
      ...defaultLightStyles,
      primary: "#808080",
      "primary-foreground": "#777777",
    }
    const pair = CONTRAST_PAIR_CATALOG.find(
      (p) => p.id === "primary-fg/primary"
    )!
    const fix = computeContrastAutoFix(pair, styles, {
      mode: "light",
      contrastLevel: "high",
    })
    expect(fix).not.toBeNull()
    expect(fix!.reachedTarget).toBe(false)
    expect(fix!.nextRatio).toBeGreaterThan(5.0)
  })

  it("Fix All resolves every failing required pair simultaneously across shared surfaces", () => {
    const broken = {
      ...defaultLightStyles,
      "muted-foreground": "oklch(0.70 0 0)",
      primary: "#ffffff",
      "primary-foreground": "#ffffff",
    }
    const before = checkThemeContrast(broken, { mode: "light" })
    expect(
      before.filter((r) => r.tier === "required" && !r.passes).length
    ).toBeGreaterThan(0)

    const { modeStyles, fixes } = computeAllContrastFixes(before, broken, {
      mode: "light",
    })
    expect(fixes.length).toBeGreaterThan(0)

    const after = checkThemeContrast(
      { ...broken, ...modeStyles },
      { mode: "light" }
    )
    const remaining = after.filter((r) => r.tier === "required" && !r.passes)
    expect(remaining).toEqual([])
  })
})

describe("a colour culori cannot parse", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it("marks unresolved var(...) colors as indeterminate/failing instead of awarding a 21:1 pass, with a dev-only warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})

    const fgUnresolved = rate("var(--brand)", "#fff")
    expect(fgUnresolved.unresolved).toBe(true)
    expect(fgUnresolved.passes).toBe(false)
    expect(fgUnresolved.level).toBe("Fail")
    expect(fgUnresolved.ratio).toBe(0)
    expect(warn).toHaveBeenCalledTimes(1)

    const bgUnresolved = rate("#000000", "var(--surface)")
    expect(bgUnresolved.unresolved).toBe(true)
    expect(bgUnresolved.passes).toBe(false)
    expect(bgUnresolved.level).toBe("Fail")
    expect(bgUnresolved.ratio).toBe(0)
    expect(
      computeContrastAutoFix(
        CONTRAST_PAIR_CATALOG.find((p) => p.id === "fg/bg")!,
        { foreground: "#000000", background: "var(--surface)" },
        { mode: "light" }
      )
    ).toBeNull()

    vi.stubEnv("NODE_ENV", "production")
    const prodResult = rate("var(--brand)", "#fff")
    expect(prodResult.unresolved).toBe(true)
    expect(prodResult.passes).toBe(false)
    expect(warn).toHaveBeenCalledTimes(3)
  })

  it("targets foreground (not primary) when Auto-Fixing a yellowLinkRemapped primary/bg pair and matches yellow-ink chroma band", () => {
    const yellowStyles = {
      background: "#ffffff",
      foreground: "#cccccc",
      card: "#ffffff",
      primary: "#fde047",
      "primary-foreground": "#111111",
    }
    const evaluated = checkThemeContrast(yellowStyles, { mode: "light" })
    const primaryBg = evaluated.find((r) => r.id === "primary/bg")!
    expect(primaryBg.yellowLinkRemapped).toBe(true)
    expect(primaryBg.autoFixTarget).toBe("foreground")
    expect(primaryBg.passes).toBe(false)

    const spec = CONTRAST_PAIR_CATALOG.find((p) => p.id === "primary/bg")!
    const fix = computeContrastAutoFix(spec, yellowStyles, { mode: "light" })
    expect(fix).not.toBeNull()
    expect(fix!.token).toBe("foreground")

    // Low-chroma warm grey (c = 0.055 < 0.06) must NOT trigger yellowLinkRemapped; c = 0.06 MUST.
    const lowChroma = checkThemeContrast(
      {
        background: "#ffffff",
        foreground: "#111111",
        primary: "oklch(0.8 0.055 95)",
      },
      { mode: "light" }
    )
    expect(
      lowChroma.find((r) => r.id === "primary/bg")?.yellowLinkRemapped
    ).toBeUndefined()

    const boundaryYellow = checkThemeContrast(
      {
        background: "#ffffff",
        foreground: "#111111",
        primary: "oklch(0.8 0.06 95)",
      },
      { mode: "light" }
    )
    expect(
      boundaryYellow.find((r) => r.id === "primary/bg")?.yellowLinkRemapped
    ).toBe(true)
  })
})
