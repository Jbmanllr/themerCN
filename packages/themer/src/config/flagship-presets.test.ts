// Mathematical, structural, typography, and physical-law verification across
// all 15 Flagship Presets (7 curated + 8 shadcn/ui styles, 30 palettes: light
// + dark). Every invariant comes directly from Spec #225 / Ticket #231 (WCAG
// 2.2 AA/AAA, SC 1.4.11 focus rings, sRGB gamut containment, Laws 1–4, zero
// hard contradictions, Visual Weight Budget 1.0 <= W <= 4.0, C8 typography
// lock, and R11 sRGB separation).
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import * as culori from "culori"
import { describe, expect, it } from "vitest"

import type {
  ResolvedSurfacePhysics,
  ThemeMode,
  ThemePreset,
  ThemeState,
} from "../types"
import { FONT_SLOT_KEYS, THEME_COLOR_KEYS } from "../types/theme"
import { TYPOGRAPHY_PAIRING_FONTS } from "./typography-pairings"
import {
  deriveSurfaceProperties,
  resolveEffectivePhysics,
} from "../utils/derive-surface"
import { FALLBACK_FONTS } from "../utils/font-catalog-data"
import { getThemeFonts } from "../utils/font-names"
import { parseLength } from "../utils/length"
import {
  BUILT_IN_DEFAULT_PRESET_ID,
  DEFAULT_COLOR_DARK,
  DEFAULT_COLOR_LIGHT,
} from "./defaults"
import { FLAGSHIP_PRESET_IDS, flagshipThemePresets } from "./flagship-presets"
import { resolvePreset } from "./presets"
import { tweakcnThemePresets } from "./tweakcn-presets"

const here = dirname(fileURLToPath(import.meta.url))
const toOklch = culori.converter("oklch")
const toOklab = culori.converter("oklab")
const toRgb = culori.converter("rgb")
const inRgb = culori.inGamut("rgb")

interface RgbColor {
  mode: "rgb"
  r: number
  g: number
  b: number
  alpha?: number
}

function compositeOver(fg: string | RgbColor, bg: string | RgbColor): RgbColor {
  const f = typeof fg === "string" ? toRgb(fg) : fg
  const b = typeof bg === "string" ? toRgb(bg) : bg
  if (!f || !b) {
    throw new Error(
      `Unparseable colour in compositeOver: ${String(fg)} / ${String(bg)}`
    )
  }
  const a = f.alpha ?? 1
  if (a >= 1) return { mode: "rgb", r: f.r, g: f.g, b: f.b }
  return {
    mode: "rgb",
    r: f.r * a + b.r * (1 - a),
    g: f.g * a + b.g * (1 - a),
    b: f.b * a + b.b * (1 - a),
  }
}

function withAlpha(color: string, alpha: number): RgbColor {
  const rgb = toRgb(color)
  if (!rgb) throw new Error(`Unparseable colour: ${color}`)
  return { mode: "rgb", r: rgb.r, g: rgb.g, b: rgb.b, alpha }
}

function mixOklab(c1: string, pct1: number, c2: string): RgbColor {
  const a = toOklab(c1)
  const b = toOklab(c2)
  if (!a || !b) throw new Error(`Unparseable colour in mixOklab: ${c1} / ${c2}`)
  const t = pct1 / 100
  const rgb = toRgb({
    mode: "oklab",
    l: a.l * t + b.l * (1 - t),
    a: (a.a ?? 0) * t + (b.a ?? 0) * (1 - t),
    b: (a.b ?? 0) * t + (b.b ?? 0) * (1 - t),
  })
  return { mode: "rgb", r: rgb.r, g: rgb.g, b: rgb.b }
}

function contrastRatio(fg: string | RgbColor, bg: string | RgbColor): number {
  const resolvedBg = typeof bg === "string" ? toRgb(bg)! : bg
  const resolvedFg = compositeOver(fg, resolvedBg)
  return culori.wcagContrast(resolvedFg, resolvedBg)
}

function cMaxInSrgb(l: number, h: number): number {
  let lo = 0
  let hi = 0.45
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2
    if (inRgb({ mode: "oklch", l, c: mid, h })) lo = mid
    else hi = mid
  }
  return lo
}

function toRgb8(color: string): readonly [number, number, number] {
  const rgb = toRgb(color)
  if (!rgb) throw new Error(`Unparseable colour: ${color}`)
  return [
    Math.round(rgb.r * 255),
    Math.round(rgb.g * 255),
    Math.round(rgb.b * 255),
  ]
}

function rgb8ChannelDistance(a: string, b: string): number {
  const [ar, ag, ab] = toRgb8(a)
  const [br, bg, bb] = toRgb8(b)
  return Math.max(Math.abs(ar - br), Math.abs(ag - bg), Math.abs(ab - bb))
}

const W_ELEVATION: Readonly<
  Record<ResolvedSurfacePhysics["elevation"], number>
> = {
  none: 0,
  hairline: 1.0,
  soft: 1.0,
  diffused: 1.5,
  stepped: 1.5,
  hard: 2.0,
}

const W_CONTOUR: Readonly<
  Record<ResolvedSurfacePhysics["surfaceContour"], number>
> = {
  flat: 0,
  pillow: 2.0,
}

const W_BEVEL: Readonly<
  Record<ResolvedSurfacePhysics["controlBevel"], number>
> = {
  none: 0,
  subtle: 0.75,
  machined: 1.0,
  press: 1.5,
}

const W_SPECULAR: Readonly<
  Record<ResolvedSurfacePhysics["specularRim"], number>
> = {
  off: 0,
  subtle: 0.5,
  crisp: 1.5,
}

const W_MATERIAL: Readonly<Record<ResolvedSurfacePhysics["material"], number>> =
  {
    opaque: 0,
    frosted: 1.0,
    "liquid-glass": 2.0,
  }

function computeVisualWeight(
  theme: ThemeState,
  physics: ResolvedSurfacePhysics
): number {
  const borderWidthPx = parseLength(physics.borderWidth, "px", 0)
  const wBorder =
    physics.borderStyle === "hairline-ring" && borderWidthPx === 0
      ? physics.elevation === "hairline"
        ? 0.5
        : 1.0
      : borderWidthPx === 0
        ? 0
        : borderWidthPx >= 2 && theme.color.contrastLevel === "high"
          ? 2.0
          : 1.0

  return Number(
    (
      wBorder +
      W_ELEVATION[physics.elevation] +
      W_CONTOUR[physics.surfaceContour] +
      W_BEVEL[physics.controlBevel] +
      W_SPECULAR[physics.specularRim] +
      W_MATERIAL[physics.material]
    ).toFixed(2)
  )
}

function checkHardContradictions(
  theme: ThemeState,
  physics: ResolvedSurfacePhysics,
  preset: ThemePreset
): string[] {
  const errors: string[] = []
  const hasGlass =
    physics.material === "frosted" || physics.material === "liquid-glass"
  const isHard = physics.elevation === "hard"
  const isTopLeft = physics.lightAngle === "top-left"

  if ((isHard || isTopLeft) && hasGlass) {
    errors.push("law-2-hard-glass")
  }
  if (physics.surfaceContour === "pillow" && theme.finish.profile === "flat") {
    errors.push("law-2-pillow-conflict")
  }

  // Raw shadow vector must never be bottom-lit (dy < -0.5) or conflict with
  // directional light angle when bevel/specular is active.
  const dx = parseLength(preset.finish?.shadows?.offsetX, "px", 0)
  const dy = parseLength(preset.finish?.shadows?.offsetY, "px", 0)
  if (Math.hypot(dx, dy) >= 1) {
    if (dy < -0.5) errors.push("law-2-angle-desync: bottom-lit")
    if (physics.controlBevel !== "none" || physics.specularRim !== "off") {
      const shadowAngle =
        (180 - (Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
      const targetAngle = physics.lightAngle === "top-left" ? 135 : 180
      const angDist = Math.abs(((shadowAngle - targetAngle + 540) % 360) - 180)
      if (angDist > 25) errors.push("law-2-angle-desync")
    }
  }

  return errors
}

function toFullThemeState(preset: ThemePreset): ThemeState {
  return {
    currentMode: "light",
    presetId: preset.id,
    ...resolvePreset(preset.id),
  }
}

const TEXT_PAIRS: readonly (readonly [string, string])[] = [
  ["foreground", "background"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  ["primary-foreground", "primary"],
  ["secondary-foreground", "secondary"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "popover"],
  ["muted-foreground", "muted"],
  ["muted-foreground", "sidebar"],
  ["accent-foreground", "accent"],
  ["destructive-foreground", "destructive"],
  ["destructive", "background"],
  ["destructive", "card"],
  ["destructive", "popover"],
  ["sidebar-foreground", "sidebar"],
  ["sidebar-primary-foreground", "sidebar-primary"],
  ["sidebar-accent-foreground", "sidebar-accent"],
]

const FOCUS_RING_PAIRS: readonly (readonly [string, string])[] = [
  ["ring", "background"],
  ["ring", "card"],
  ["sidebar-ring", "sidebar"],
]

const CHROMATIC_CLAMP_KEYS = [
  "primary",
  "destructive",
  "ring",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "sidebar-primary",
  "sidebar-ring",
] as const

const REQUIRED_FONT_WEIGHTS = ["400", "500", "600", "700"] as const

describe("Flagship Presets catalog structure", () => {
  it("defines the 15 Flagship Presets (7 curated + 8 shadcn/ui styles) in curated order with zero collisions against default or tweakcn", () => {
    expect(FLAGSHIP_PRESET_IDS).toEqual([
      "clean",
      "classic",
      "editorial",
      "cockpit",
      "luminous",
      "tactile",
      "ink",
      "nova",
      "vega",
      "maia",
      "lyra",
      "mira",
      "luma",
      "sera",
      "rhea",
    ])
    expect(Object.keys(flagshipThemePresets)).toEqual([...FLAGSHIP_PRESET_IDS])

    for (const id of FLAGSHIP_PRESET_IDS) {
      expect(id).not.toBe(BUILT_IN_DEFAULT_PRESET_ID)
      expect(Object.hasOwn(tweakcnThemePresets, id)).toBe(false)
      expect(flagshipThemePresets[id].id).toBe(id)
      expect(flagshipThemePresets[id].label.length).toBeGreaterThan(0)
    }
  })

  it("stays a pure config module with zero culori or DOM imports", () => {
    const source = readFileSync(join(here, "flagship-presets.ts"), "utf8")
    expect(source).not.toMatch(/from\s+["']culori["']/)
    expect(source).not.toMatch(/from\s+["']\.\.\/utils\//)
    expect(source).not.toMatch(/\bdocument\b|\bwindow\b/)
  })

  it("declares complete 5-domain definitions and zero active Family Overrides on every Flagship Preset", () => {
    for (const id of FLAGSHIP_PRESET_IDS) {
      const preset = flagshipThemePresets[id]
      const resolved = resolvePreset(id)

      for (const key of THEME_COLOR_KEYS) {
        expect(resolved.color.light[key], `${id} light.${key}`).toBeTruthy()
        expect(resolved.color.dark[key], `${id} dark.${key}`).toBeTruthy()
      }
      expect(
        preset.finish?.shadows?.light?.color,
        `${id} light shadow color`
      ).toBeTruthy()
      expect(
        preset.finish?.shadows?.light?.opacity,
        `${id} light shadow opacity`
      ).toBeTruthy()
      expect(
        preset.finish?.shadows?.dark?.color,
        `${id} dark shadow color`
      ).toBeTruthy()
      expect(
        preset.finish?.shadows?.dark?.opacity,
        `${id} dark shadow opacity`
      ).toBeTruthy()
      expect(preset.finish?.shadows?.blur, `${id} shadow blur`).toBeTruthy()
      expect(preset.finish?.shadows?.spread, `${id} shadow spread`).toBeTruthy()
      expect(
        preset.finish?.shadows?.offsetX,
        `${id} shadow offsetX`
      ).toBeTruthy()
      expect(
        preset.finish?.shadows?.offsetY,
        `${id} shadow offsetY`
      ).toBeTruthy()

      for (const slot of FONT_SLOT_KEYS) {
        expect(
          preset.typography?.fonts?.[slot],
          `${id} fonts.${slot}`
        ).toBeTruthy()
      }
      expect(preset.framing?.radius, `${id} radius`).toBeTruthy()
      expect(preset.framing?.spacing, `${id} spacing`).toBeTruthy()
      expect(
        preset.typography?.letterSpacing,
        `${id} letterSpacing`
      ).toBeTruthy()

      expect(preset.color, `${id} color`).toBeDefined()
      expect(preset.typography, `${id} typography`).toBeDefined()
      expect(preset.framing, `${id} framing`).toBeDefined()
      expect(preset.finish, `${id} finish`).toBeDefined()
      expect(preset.interaction, `${id} interaction`).toBeDefined()

      expect(preset.familyOverrides ?? {}, `${id} familyOverrides`).toEqual({})
    }
  })

  it("uses verified Google font families (<= 4 per Preset, weights 400–700) and locks Clean to geometric pairing (C8) with safe sRGB separation from default (R11)", () => {
    const catalogByFamily = new Map(
      FALLBACK_FONTS.map((font) => [font.family, font])
    )

    for (const id of FLAGSHIP_PRESET_IDS) {
      const resolved = resolvePreset(id)
      const { families } = getThemeFonts(resolved.typography)
      expect(families.length, `${id} Google font count`).toBeGreaterThan(0)
      expect(families.length, `${id} Google font cap <= 4`).toBeLessThanOrEqual(
        4
      )

      for (const family of families) {
        const entry = catalogByFamily.get(family)
        expect(entry, `${id} font "${family}" in FALLBACK_FONTS`).toBeDefined()
        for (const weight of REQUIRED_FONT_WEIGHTS) {
          expect(
            entry?.variants.includes(weight),
            `${id} font "${family}" supports weight ${weight}`
          ).toBe(true)
        }
      }
    }

    // C8 & P8: Every Flagship Preset with a concrete typography pairing matches
    // TYPOGRAPHY_PAIRING_FONTS verbatim so re-selecting it never flips fonts.
    const clean = resolvePreset("clean")
    expect(clean.typography.pairing).toBe("geometric")
    for (const id of FLAGSHIP_PRESET_IDS) {
      const resolved = resolvePreset(id)
      const pairing = resolved.typography.pairing
      expect(pairing, `${id} typography.pairing`).toBeDefined()
      if (pairing !== "custom") {
        for (const slot of FONT_SLOT_KEYS) {
          expect(
            resolved.typography.fonts[slot],
            `${id} (${pairing}) ${slot}`
          ).toBe(TYPOGRAPHY_PAIRING_FONTS[pairing][slot])
        }
      }
    }

    // R11: Clean maintains safe 8-bit sRGB separation from built-in default in both modes.
    expect(
      rgb8ChannelDistance(
        clean.color.light.background,
        DEFAULT_COLOR_LIGHT.background
      )
    ).toBeGreaterThanOrEqual(4)
    expect(
      rgb8ChannelDistance(
        clean.color.light.primary,
        DEFAULT_COLOR_LIGHT.primary
      )
    ).toBeGreaterThanOrEqual(4)
    expect(
      rgb8ChannelDistance(
        clean.color.dark.background,
        DEFAULT_COLOR_DARK.background
      )
    ).toBeGreaterThanOrEqual(4)
    expect(
      rgb8ChannelDistance(clean.color.dark.primary, DEFAULT_COLOR_DARK.primary)
    ).toBeGreaterThanOrEqual(4)
  })
})

describe("Flagship Presets mathematical verification (WCAG 2.2, sRGB gamut, Laws 1–4, W)", () => {
  for (const id of FLAGSHIP_PRESET_IDS) {
    it(`${id}: passes WCAG 2.2 AA/AAA, SC 1.4.11 rings, sRGB gamut, Laws 1–4, zero hard contradictions, and 1.0 <= W <= 4.0`, () => {
      const preset = flagshipThemePresets[id]
      const fullState = toFullThemeState(preset)
      const physics = resolveEffectivePhysics(fullState)

      // Visual Weight Budget: 1.0 <= W <= 4.0
      const weight = computeVisualWeight(fullState, physics)
      expect(weight, `${id} Visual Weight W`).toBeGreaterThanOrEqual(1.0)
      expect(weight, `${id} Visual Weight W`).toBeLessThanOrEqual(4.0)

      // Law 2: zero hard contradictions
      expect(
        checkHardContradictions(fullState, physics, preset),
        `${id} hard contradictions`
      ).toEqual([])

      // Law 3: concentric geometry (including zero-radius DaisyUI guard for boxy styles like Lyra/Sera) and Textarea pill cap
      const rOuterPx = parseLength(fullState.framing.radius, "px", 0)
      const framePadPx = parseLength(physics.framePad, "px", 4)
      const borderWidthPx = parseLength(physics.borderWidth, "px", 1)
      const rInnerPx =
        rOuterPx === 0
          ? 0
          : Math.max(
              Math.min(2, rOuterPx),
              rOuterPx - Math.min(framePadPx + borderWidthPx, 3 * rOuterPx)
            )
      if (id === "lyra" || id === "sera") {
        expect(rOuterPx, `${id} sharp boxy R_outer === 0`).toBe(0)
        expect(rInnerPx, `${id} Law 3 zero-guard R_inner === 0`).toBe(0)
      } else {
        expect(rOuterPx, `${id} R_outer > 0`).toBeGreaterThan(0)
        expect(rInnerPx, `${id} 0 < R_inner <= R_outer`).toBeGreaterThan(0)
      }
      expect(rInnerPx, `${id} R_inner <= R_outer`).toBeLessThanOrEqual(rOuterPx)

      const lightDerived = deriveSurfaceProperties(fullState, "light")
      const darkDerived = deriveSurfaceProperties(fullState, "dark")
      expect(lightDerived.properties["--radius-textarea"]).toBe(
        "min(16px, var(--radius-inner))"
      )

      const textFloor = fullState.color.contrastLevel === "high" ? 7.0 : 4.5

      for (const mode of [
        "light",
        "dark",
      ] as const satisfies readonly ThemeMode[]) {
        const s = fullState.color[mode]
        const shadowColor = fullState.finish.shadows?.[mode].color

        // 1. sRGB gamut containment across all 32 colours + shadow-color
        for (const key of THEME_COLOR_KEYS) {
          const raw = s[key]
          const parsed = culori.parse(raw)
          expect(parsed, `${id} ${mode} parse(${key})`).toBeDefined()
          const rgb = toRgb(parsed!)
          expect(rgb.r, `${id} ${mode} ${key}.r`).toBeGreaterThanOrEqual(-0.002)
          expect(rgb.r, `${id} ${mode} ${key}.r`).toBeLessThanOrEqual(1.002)
          expect(rgb.g, `${id} ${mode} ${key}.g`).toBeGreaterThanOrEqual(-0.002)
          expect(rgb.g, `${id} ${mode} ${key}.g`).toBeLessThanOrEqual(1.002)
          expect(rgb.b, `${id} ${mode} ${key}.b`).toBeGreaterThanOrEqual(-0.002)
          expect(rgb.b, `${id} ${mode} ${key}.b`).toBeLessThanOrEqual(1.002)
        }
        if (shadowColor) {
          const parsed = culori.parse(shadowColor)
          expect(parsed, `${id} ${mode} parse(shadowColor)`).toBeDefined()
          const rgb = toRgb(parsed!)
          expect(rgb.r, `${id} ${mode} shadowColor.r`).toBeGreaterThanOrEqual(
            -0.002
          )
          expect(rgb.r, `${id} ${mode} shadowColor.r`).toBeLessThanOrEqual(
            1.002
          )
          expect(rgb.g, `${id} ${mode} shadowColor.g`).toBeGreaterThanOrEqual(
            -0.002
          )
          expect(rgb.g, `${id} ${mode} shadowColor.g`).toBeLessThanOrEqual(
            1.002
          )
          expect(rgb.b, `${id} ${mode} shadowColor.b`).toBeGreaterThanOrEqual(
            -0.002
          )
          expect(rgb.b, `${id} ${mode} shadowColor.b`).toBeLessThanOrEqual(
            1.002
          )
        }

        // 2. WCAG 2.2 AA (AAA for Ink) across all 18 token text pairs
        for (const [fgKey, bgKey] of TEXT_PAIRS) {
          const bgResolved = compositeOver(s[bgKey]!, s.background)
          const cr = contrastRatio(s[fgKey]!, bgResolved)
          expect(
            cr,
            `${id} ${mode} ${fgKey}/${bgKey} (${cr.toFixed(2)}:1 >= ${textFloor})`
          ).toBeGreaterThanOrEqual(textFloor)
        }

        // 3. WCAG 2.2 AA/AAA on derive-surface.ts color-mix(in oklab, ...) tray & well
        const trayRgb =
          mode === "light"
            ? physics.material === "opaque"
              ? mixOklab(s.background, 93, s.foreground)
              : compositeOver(withAlpha(s.card, 0.72), s.background)
            : physics.material === "opaque"
              ? mixOklab(s.background, 82, "rgb(0,0,0)")
              : compositeOver(withAlpha(s.card, 0.74), s.background)
        const wellRgb =
          mode === "light"
            ? mixOklab(s.background, 94, s.foreground)
            : mixOklab(s.background, 78, "rgb(0,0,0)")

        for (const [label, bg] of [
          ["--surface-tray", trayRgb],
          ["--surface-well", wellRgb],
        ] as const) {
          for (const fgKey of ["foreground", "muted-foreground"] as const) {
            const cr = contrastRatio(s[fgKey], bg)
            expect(
              cr,
              `${id} ${mode} ${fgKey}/${label} (${cr.toFixed(2)}:1 >= ${textFloor})`
            ).toBeGreaterThanOrEqual(textFloor)
          }
        }

        // 4. Destructive text on tinted destructive surfaces (10% light / 20% dark)
        const tintAlpha = mode === "light" ? 0.1 : 0.2
        for (const surfaceKey of ["background", "card"] as const) {
          const tinted = compositeOver(
            withAlpha(s.destructive, tintAlpha),
            s[surfaceKey]
          )
          const cr = contrastRatio(s.destructive, tinted)
          expect(
            cr,
            `${id} ${mode} destructive/destructive-tint@${surfaceKey} (${cr.toFixed(2)}:1 >= ${textFloor})`
          ).toBeGreaterThanOrEqual(textFloor)
        }

        // 5. WCAG 2.2 SC 1.4.11 non-text focus rings (>= 3.0:1)
        for (const [ringKey, bgKey] of FOCUS_RING_PAIRS) {
          const cr = contrastRatio(s[ringKey]!, s[bgKey]!)
          expect(
            cr,
            `${id} ${mode} SC 1.4.11 ${ringKey}/${bgKey} (${cr.toFixed(2)}:1 >= 3.0)`
          ).toBeGreaterThanOrEqual(3.0)
        }
        if (fullState.color.contrastLevel === "high") {
          const inputCr = contrastRatio(s.input, s.card)
          expect(
            inputCr,
            `${id} ${mode} high-contrast input/card (${inputCr.toFixed(2)}:1 >= 3.0)`
          ).toBeGreaterThanOrEqual(3.0)
        }

        // 6. Law 1 Figure-Ground separation
        const lBg = toOklch(s.background)!.l
        const lCard = toOklch(s.card)!.l
        const dLCardBg = Math.abs(lCard - lBg)
        const deltaMin =
          fullState.color.contrastLevel === "high"
            ? 0.055
            : mode === "dark"
              ? 0.04
              : 0.035
        const borderVis =
          (borderWidthPx > 0 || physics.borderStyle === "hairline-ring") &&
          Math.max(
            contrastRatio(s.border, s.card),
            contrastRatio(s.border, s.background)
          ) >= 1.1
        const shadowVis =
          physics.elevation !== "none" &&
          !(
            mode === "dark" &&
            lBg < 0.16 &&
            physics.darkElevation === "shadow" &&
            physics.specularRim === "off"
          )
        const glassRim =
          physics.material !== "opaque" &&
          (physics.specularRim !== "off" || borderVis)
        expect(
          dLCardBg >= deltaMin || borderVis || shadowVis || glassRim,
          `${id} ${mode} Law 1 separation`
        ).toBe(true)

        // 7. Law 4: dark anti-halation, dark elevation, black-floor well, yellow-ink inversion
        if (mode === "dark") {
          const lFg = toOklch(s.foreground)!.l
          expect(
            lBg,
            `${id} dark anti-halation L(bg) >= 0.13`
          ).toBeGreaterThanOrEqual(0.13)
          expect(
            lFg,
            `${id} dark anti-halation L(fg) <= 0.96`
          ).toBeLessThanOrEqual(0.96)
          expect(lCard, `${id} dark elevation L(card) > L(bg)`).toBeGreaterThan(
            lBg
          )
          if (lBg < 0.16) {
            expect(
              dLCardBg >= 0.04 || borderVis,
              `${id} dark black-floor separation`
            ).toBe(true)
            expect(darkDerived.properties["--inset-shadow-well"]).toContain(
              "0.68"
            )
          }
        }

        for (const [bgKey, fgKey] of [
          ["primary", "primary-foreground"],
          ["accent", "accent-foreground"],
          ["sidebar-primary", "sidebar-primary-foreground"],
        ] as const) {
          const oBg = toOklch(s[bgKey])!
          const oFg = toOklch(s[fgKey])!
          if (
            oBg.c > 0.05 &&
            oBg.h !== undefined &&
            oBg.h >= 65 &&
            oBg.h <= 125 &&
            oBg.l >= 0.68
          ) {
            expect(
              oFg.l,
              `${id} ${mode} Law 4 yellow-ink ${fgKey} L <= 0.18`
            ).toBeLessThanOrEqual(0.18)
          }
        }
      }

      // 8. Law 4 dark OKLCH chroma clamp: C_dark <= min(0.80 * C_light, 0.92 * C_max(L_dark, H))
      for (const key of CHROMATIC_CLAMP_KEYS) {
        const oLight = toOklch(fullState.color.light[key])!
        const oDark = toOklch(fullState.color.dark[key])!
        if (oLight.c >= 0.04) {
          const cMax = cMaxInSrgb(oDark.l, oDark.h ?? 0)
          const cap = Math.min(0.8 * oLight.c, 0.92 * cMax)
          expect(
            oDark.c,
            `${id} Law 4 dark chroma clamp on ${key} (${oDark.c.toFixed(4)} <= ${cap.toFixed(4)})`
          ).toBeLessThanOrEqual(cap + 0.001)
        }
      }
    })
  }
})
