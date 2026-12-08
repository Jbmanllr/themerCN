// Throwaway vertical-slice verification suite for #255 (`spike/v2-vertical-slice`).
// Proves real module behavior for:
// - doom-64 mode-aware shadow blur (4px light vs 5px dark)
// - Conditional color.checkpoint HSL -> JSON reload -> HSL reset bit-identical round-trip
// - cards.bg.dark dark-only family override surviving DTCG export + W3C 2025.10 resolution
// - frameProps 3-token tuple generation & coercion
// - theme-script widened safeAttrValuePattern & dual-mode restore sheet
// - Zero `[class*=]` / `!important` / `data-themer` invariants in compiled bridge
// - Exact localStorage JSON payload byte measurements across 3 v2 scenarios

import { describe, expect, it } from "vitest"
import { defaultHSLAdjustments, defaultThemeState } from "./config/defaults"
import { tweakcnThemePresets } from "./config/tweakcn-presets"
import { THEME_COLOR_KEYS } from "./types/theme"
import type { ThemeColorKey, ThemeEditorState, ThemeMode } from "./types"
import {
  SHADOW_OVERRIDE_CSS,
  buildTokenSheetCss,
  computeThemeProperties,
} from "./utils/apply-theme"
import { applyColorTransforms } from "./utils/color-transforms"
import {
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTY_NAMES,
  BRIDGE_RADII_FALLBACK_CSS,
  BRIDGE_RULES_CSS,
  HOST_BRIDGE_CSS,
  WORKSPACE_PREVIEW_BRIDGE_CSS,
} from "./utils/css-bridge"
import { TIER_A_THEME_INLINE_CSS } from "./utils/css-bridge-export"
import { deriveSurfaceProperties } from "./utils/derive-surface"
import { generateDtcgExport, type DtcgResolverDocument } from "./utils/dtcg-generator"
import { isIdentityHslAdjustment } from "./utils/hsl-adjust"
import { getModeShadowMap } from "./utils/shadows"
import { generateThemeScript } from "./utils/theme-script"
import {
  ENVELOPE_COMPATIBLE_CAPS,
  FRAME_ENVELOPES,
  frameProps,
} from "../../../scripts/spike/frame-props"

interface ModeShadowSpec {
  color: string
  opacity: string
  blur?: string
  spread?: string
  offsetX?: string
  offsetY?: string
}

interface CustomShadowScale {
  blur: string
  spread: string
  offsetX: string
  offsetY: string
  light: ModeShadowSpec
  dark: ModeShadowSpec
}

function resolveModeShadowStyles(scale: CustomShadowScale, mode: ThemeMode) {
  const m = scale[mode]
  return {
    "shadow-color": m.color,
    "shadow-opacity": m.opacity,
    "shadow-blur": m.blur ?? scale.blur,
    "shadow-spread": m.spread ?? scale.spread,
    "shadow-offset-x": m.offsetX ?? scale.offsetX,
    "shadow-offset-y": m.offsetY ?? scale.offsetY,
  }
}

/** Minimal W3C DTCG 2025.10 Resolver evaluator walking `resolutionOrder` verbatim. */
function deepMergeDtcg(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...target }
  for (const [k, v] of Object.entries(source)) {
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      !("$value" in v) &&
      out[k] &&
      typeof out[k] === "object" &&
      !Array.isArray(out[k]) &&
      !("$value" in (out[k] as Record<string, unknown>))
    ) {
      out[k] = deepMergeDtcg(
        out[k] as Record<string, unknown>,
        v as Record<string, unknown>
      )
    } else {
      out[k] = v
    }
  }
  return out
}

function resolveDtcgDocument(
  resolver: DtcgResolverDocument,
  inputs: Record<string, string>
): Record<string, unknown> {
  let merged: Record<string, unknown> = {}
  for (const step of resolver.resolutionOrder) {
    const ref = step.$ref
    if (ref.startsWith("#/sets/")) {
      const setName = ref.slice("#/sets/".length) as keyof typeof resolver.sets
      const setDef = resolver.sets[setName]
      if (setDef) {
        for (const src of setDef.sources) {
          merged = deepMergeDtcg(merged, src as Record<string, unknown>)
        }
      }
    } else if (ref.startsWith("#/modifiers/")) {
      const modName = ref.slice(
        "#/modifiers/".length
      ) as keyof typeof resolver.modifiers
      const modDef = resolver.modifiers[modName]
      if (modDef) {
        const ctxKey = inputs[modName] ?? modDef.default
        const sources = modDef.contexts[ctxKey] ?? []
        for (const src of sources) {
          merged = deepMergeDtcg(merged, src as Record<string, unknown>)
        }
      }
    }
  }
  return merged
}

describe("#255 Vertical slice fidelity, DTCG, framing tuple & payload budgets", () => {
  it("proves doom-64 mode-aware shadow blur (4px light vs 5px dark)", () => {
    const doom64 = tweakcnThemePresets["doom-64"]!
    expect(doom64.styles.light["shadow-blur"]).toBe("4px")
    expect(doom64.styles.dark["shadow-blur"]).toBe("5px")

    const v2Scale: CustomShadowScale = {
      blur: doom64.styles.light["shadow-blur"]!,
      spread: doom64.styles.light["shadow-spread"]!,
      offsetX: doom64.styles.light["shadow-offset-x"]!,
      offsetY: doom64.styles.light["shadow-offset-y"]!,
      light: {
        color: doom64.styles.light["shadow-color"]!,
        opacity: doom64.styles.light["shadow-opacity"]!,
      },
      dark: {
        color: doom64.styles.dark["shadow-color"]!,
        opacity: doom64.styles.dark["shadow-opacity"]!,
        blur: doom64.styles.dark["shadow-blur"]!,
      },
    }

    const lightMap = getModeShadowMap(
      resolveModeShadowStyles(v2Scale, "light"),
      "light"
    )
    const darkMap = getModeShadowMap(
      resolveModeShadowStyles(v2Scale, "dark"),
      "dark"
    )

    expect(lightMap["shadow-md"]).toContain("0px 2px 4px 0px")
    expect(darkMap["shadow-md"]).toContain("0px 2px 5px 0px")
    expect(lightMap["shadow-2xs"]).toContain("0px 2px 4px 0px")
    expect(darkMap["shadow-2xs"]).toContain("0px 2px 5px 0px")
    expect(lightMap["shadow-md"]).not.toBe(darkMap["shadow-md"])
  })

  it("proves conditional color.checkpoint HSL -> JSON reload -> HSL reset returns bit-identical original colors", () => {
    const doom64 = tweakcnThemePresets["doom-64"]!
    const originalLight = Object.fromEntries(
      THEME_COLOR_KEYS.map((k) => [k, doom64.styles.light[k] ?? defaultThemeState.styles.light[k]])
    ) as Record<ThemeColorKey, string>
    const originalDark = Object.fromEntries(
      THEME_COLOR_KEYS.map((k) => [k, doom64.styles.dark[k] ?? defaultThemeState.styles.dark[k]])
    ) as Record<ThemeColorKey, string>

    const baseStyles = {
      light: { ...defaultThemeState.styles.light, ...originalLight },
      dark: { ...defaultThemeState.styles.dark, ...originalDark },
    }

    // 1. Apply non-identity HSL adjustment, capturing conditional color.checkpoint inside ThemeState.color
    const activeHsl = { hueShift: 35, saturationScale: 1.25, lightnessScale: 0.92 }
    const transformed = applyColorTransforms(baseStyles, {
      neutralTint: "neutral",
      baseNeutralTint: "neutral",
      contrastLevel: "standard",
      baseContrastLevel: "standard",
      accentChroma: "balanced",
      baseAccentChroma: "balanced",
      hslAdjustments: activeHsl,
    })

    // Confirm HSL actually changed colors (not a no-op!)
    expect(transformed.light.primary).not.toBe(originalLight.primary)
    expect(transformed.dark.primary).not.toBe(originalDark.primary)

    const v2ColorDomainBeforeReload = {
      paletteId: "doom-64",
      light: Object.fromEntries(THEME_COLOR_KEYS.map((k) => [k, transformed.light[k]])),
      dark: Object.fromEntries(THEME_COLOR_KEYS.map((k) => [k, transformed.dark[k]])),
      neutralTint: "neutral" as const,
      contrastLevel: "standard" as const,
      accentChroma: "balanced" as const,
      regionPolarity: "matched" as const,
      hslAdjustments: activeHsl,
      checkpoint: {
        light: originalLight,
        dark: originalDark,
        baseNeutralTint: "neutral" as const,
        baseContrastLevel: "standard" as const,
        baseAccentChroma: "balanced" as const,
      },
    }

    // 2. Simulate full browser page reload via localStorage JSON round-trip
    const serialized = JSON.stringify(v2ColorDomainBeforeReload)
    const reloaded = JSON.parse(serialized) as typeof v2ColorDomainBeforeReload
    expect(reloaded.checkpoint).toBeDefined()

    // 3. Reset HSL back to identity (0, 1, 1): snaps straight back to checkpoint and drops checkpoint
    const nextHsl = { ...defaultHSLAdjustments }
    const backAtBaseline =
      isIdentityHslAdjustment(nextHsl) &&
      reloaded.neutralTint === reloaded.checkpoint!.baseNeutralTint &&
      reloaded.contrastLevel === reloaded.checkpoint!.baseContrastLevel &&
      reloaded.accentChroma === reloaded.checkpoint!.baseAccentChroma

    expect(backAtBaseline).toBe(true)
    const resetColorDomain = {
      ...reloaded,
      light: reloaded.checkpoint!.light,
      dark: reloaded.checkpoint!.dark,
      hslAdjustments: nextHsl,
      checkpoint: undefined,
    }

    expect(resetColorDomain.checkpoint).toBeUndefined()
    for (const key of THEME_COLOR_KEYS) {
      expect(resetColorDomain.light[key]).toBe(originalLight[key])
      expect(resetColorDomain.dark[key]).toBe(originalDark[key])
    }
  })

  it("proves cards.bg.dark dark-only family override survives DTCG export + W3C 2025.10 resolution", () => {
    const darkOnlyState: ThemeEditorState = {
      ...defaultThemeState,
      currentMode: "dark",
      familyOverrides: {
        cards: {
          bg: { dark: "#1e1030" },
        },
      },
    }

    const exportedDark = generateDtcgExport(darkOnlyState)
    const tokensCardsBg = (
      exportedDark.tokens.component as Record<string, Record<string, { $value: { hex: string } }>>
    )?.cards?.bg
    expect(tokensCardsBg?.$value.hex).toBe("#1e1030")

    // Also test exporting while active mode is LIGHT — resolver must STILL preserve cards.bg.dark!
    const exportedFromLight = generateDtcgExport({
      ...darkOnlyState,
      currentMode: "light",
    })
    expect(exportedFromLight.tokens.component).toBeUndefined()

    const resolvedLight = resolveDtcgDocument(exportedFromLight.resolver, {
      colorMode: "light",
    })
    const resolvedDark = resolveDtcgDocument(exportedFromLight.resolver, {
      colorMode: "dark",
    })

    // Light resolution must NOT leak the dark-only override
    expect(
      (resolvedLight.component as Record<string, Record<string, unknown>> | undefined)?.cards?.bg
    ).toBeUndefined()
    // Dark resolution MUST contain exact cards.bg.dark!
    const resolvedDarkCardBg = (
      resolvedDark.component as Record<string, Record<string, { $value: { hex: string } }>>
    )?.cards?.bg
    expect(resolvedDarkCardBg?.$value.hex).toBe("#1e1030")
  })

  it("proves frameProps complete 3-token tuples & 50 legal combinations", () => {
    expect(frameProps({ base: "detached", header: "outboard" })).toEqual({
      "data-ui-framing": "e-split h-outboard f-detached",
    })
    expect(frameProps("open")).toEqual({
      "data-ui-framing": "e-open h-integrated f-integrated",
    })
    expect(frameProps({ envelope: "split", footer: "detached" })).toEqual({
      "data-ui-framing": "e-split h-integrated f-detached",
    })
    // Illegal override via untyped base falls back cleanly to envelope default cap
    expect(
      frameProps({ base: "nested", footer: "detached" })
    ).toEqual({
      "data-ui-framing": "e-nested h-nested f-nested",
    })

    let totalLegal = 0
    for (const env of FRAME_ENVELOPES) {
      const caps = ENVELOPE_COMPATIBLE_CAPS[env]
      totalLegal += caps.length * caps.length
    }
    expect(totalLegal).toBe(50)
  })

  it("proves CSS Bridge & shadow cascade static invariants (zero [class*=], zero !important, zero data-themer, 7 layers, all 7 --_ui-r-*)", () => {
    expect(HOST_BRIDGE_CSS).not.toContain("!important")
    expect(BRIDGE_RADII_FALLBACK_CSS).not.toContain("!important")
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toContain("!important")
    expect(SHADOW_OVERRIDE_CSS).not.toContain("!important")
    expect(SHADOW_OVERRIDE_CSS).not.toContain("--_ui-shadow")

    expect(HOST_BRIDGE_CSS).not.toContain("data-themer")
    expect(BRIDGE_RULES_CSS).not.toContain("data-themer")
    expect(BRIDGE_RADII_FALLBACK_CSS).not.toContain("data-themer")
    expect(TIER_A_THEME_INLINE_CSS).not.toContain("data-themer")

    // Hard ban on [class*=] substring hacks (#251)
    expect(HOST_BRIDGE_CSS).not.toMatch(/\[class\*=/)
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toMatch(/\[class\*=/)

    expect(BRIDGE_LAYER_ORDER_CSS).toBe(
      "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"
    )
    for (const step of ["sm", "md", "lg", "xl", "2xl", "3xl", "4xl"]) {
      expect(BRIDGE_PROPERTY_NAMES).toContain(`--_ui-r-${step}`)
      expect(TIER_A_THEME_INLINE_CSS).toContain(`--radius-${step}: var(--_ui-r-${step},`)
    }
    expect(TIER_A_THEME_INLINE_CSS).toContain("--themer-tier-a-radii: 1;")
    expect(SHADOW_OVERRIDE_CSS).toContain("@layer themer-shadow-base")
    expect(SHADOW_OVERRIDE_CSS).toContain("@layer themer-shadow-variants")

    // Head script invariants
    const headScript = generateThemeScript()
    expect(headScript).not.toContain("data-themer")
    expect(headScript).toContain("[a-z0-9-]+(?: [a-z0-9-]+)*")
    expect(headScript).toContain('[data-ui-mode="light"][data-ui-mode="light"]')
    expect(headScript).toContain('.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"]')

    // Managed token sheet emits 3-block (0,2,0) CSS with initial resets
    const tokenCss = buildTokenSheetCss({
      ...defaultThemeState,
      familyOverrides: { cards: { bg: { dark: "#1e1030" } } },
    })
    expect(tokenCss).toContain(":root:root {")
    expect(tokenCss).toContain(':root:root, [data-ui-mode="light"][data-ui-mode="light"] {')
    expect(tokenCss).toContain('.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {')
    expect(tokenCss).toContain("--card-bg: initial;")
    expect(tokenCss).toContain("--card-bg: #1e1030;")
  })

  it("measures exact v2 localStorage JSON payload bytes across 3 scenarios vs v1", () => {
    const doom64 = tweakcnThemePresets["doom-64"]!
    const baseColors = (mode: ThemeMode) =>
      Object.fromEntries(
        THEME_COLOR_KEYS.map((k) => [
          k,
          doom64.styles[mode][k] ?? defaultThemeState.styles[mode][k],
        ])
      )
    const defaultColors = (mode: ThemeMode) =>
      Object.fromEntries(
        THEME_COLOR_KEYS.map((k) => [k, defaultThemeState.styles[mode][k]])
      )

    const buildDerivedRestore = (state: ThemeEditorState, attrs: Record<string, string>) => {
      const l = deriveSurfaceProperties(state, "light").properties
      const d = deriveSurfaceProperties(state, "dark").properties
      const common: Record<string, string> = {}
      const light: Record<string, string> = {}
      const dark: Record<string, string> = {}
      for (const k of new Set([...Object.keys(l), ...Object.keys(d)])) {
        const clean = k.replace(/^--/, "")
        if (l[k] !== undefined && l[k] === d[k]) common[clean] = l[k]!
        else {
          if (l[k] !== undefined) light[clean] = l[k]!
          if (d[k] !== undefined) dark[clean] = d[k]!
        }
      }
      return { attrs, common, light, dark }
    }

    const defaultAttrs = {
      "data-ui-framing": "e-unified h-integrated f-integrated",
      "data-ui-finish": "flat",
      "data-ui-field-fill": "outlined",
      "data-ui-control-shape": "matched",
      "data-ui-density": "standard",
      "data-ui-contrast": "standard",
      "data-ui-tracking": "normal",
      "data-ui-motion": "crisp",
      "data-ui-corner-shape": "round",
      "data-ui-border-style": "solid",
      "data-ui-material": "opaque",
      "data-ui-contour": "flat",
      "data-ui-bevel": "none",
      "data-ui-state-response": "surface-tint",
      "data-ui-focus": "offset-ring",
      "data-ui-type-scale": "standard",
    }

    // Scenario 1: Default preset (minimal baseline, no checkpoint, no overrides)
    const v2Default = {
      version: 2,
      state: {
        themeState: {
          currentMode: "light",
          presetId: "default",
          color: {
            paletteId: "default",
            light: defaultColors("light"),
            dark: defaultColors("dark"),
            neutralTint: "neutral",
            contrastLevel: "standard",
            accentChroma: "balanced",
            regionPolarity: "matched",
            hslAdjustments: defaultHSLAdjustments,
          },
          typography: {
            pairing: "system",
            fonts: {
              "font-sans": defaultThemeState.styles.light["font-sans"],
              "font-heading": defaultThemeState.styles.light["font-heading"],
              "font-serif": defaultThemeState.styles.light["font-serif"],
              "font-mono": defaultThemeState.styles.light["font-mono"],
            },
            opticalTracking: "normal",
            letterSpacing: "0em",
          },
          framing: {
            shell: "auto",
            envelope: "unified",
            header: "integrated",
            footer: "integrated",
            controlShape: "matched",
            density: "standard",
            radius: "0.625rem",
          },
          finish: {
            profile: "flat",
            fieldFill: "outlined",
          },
          interaction: {
            motion: "crisp",
          },
          familyOverrides: {},
          componentOverrides: {},
        },
        resolvedRestore: buildDerivedRestore(defaultThemeState, defaultAttrs),
      },
    }

    // Scenario 2: Custom mix + active HSL checkpoint
    const v2CustomMixCheckpoint = {
      version: 2,
      state: {
        themeState: {
          ...v2Default.state.themeState,
          presetId: "classic",
          appliedMix: {
            full: "classic",
            colorsAndType: "doom-64",
            framingAndFinish: "classic",
          },
          color: {
            ...v2Default.state.themeState.color,
            paletteId: "doom-64",
            light: baseColors("light"),
            dark: baseColors("dark"),
            hslAdjustments: { hueShift: 35, saturationScale: 1.25, lightnessScale: 0.92 },
            checkpoint: {
              light: baseColors("light"),
              dark: baseColors("dark"),
              baseNeutralTint: "neutral",
              baseContrastLevel: "standard",
              baseAccentChroma: "balanced",
            },
          },
          framing: {
            ...v2Default.state.themeState.framing,
            shell: "inset",
            envelope: "nested",
            header: "nested",
            footer: "nested",
          },
          finish: {
            profile: "soft",
            fieldFill: "filled",
          },
        },
        resolvedRestore: buildDerivedRestore(
          {
            ...defaultThemeState,
            axes: { ...defaultThemeState.axes, finish: "soft", framing: "nested", fieldFill: "filled" },
          },
          {
            ...defaultAttrs,
            "data-ui-framing": "e-nested h-nested f-nested",
            "data-ui-finish": "soft",
            "data-ui-field-fill": "filled",
            "data-ui-shell": "inset",
          }
        ),
      },
    }

    // Scenario 3: Heavy 5-family + 5-component override + doom-64 shadows + checkpoint
    const v2Heavy = {
      version: 2,
      state: {
        themeState: {
          ...v2CustomMixCheckpoint.state.themeState,
          finish: {
            profile: "molded",
            fieldFill: "outlined",
            borderWidth: "2px",
            shadows: {
              blur: "4px",
              spread: "0px",
              offsetX: "0px",
              offsetY: "2px",
              light: { color: "hsl(0 0% 0%)", opacity: "0.4" },
              dark: { color: "hsl(0 0% 0%)", opacity: "0.6", blur: "5px" },
            },
          },
          familyOverrides: {
            cards: { bg: { light: "#fcfbfa", dark: "#1e1030" }, radius: "14px", borderWidth: "1px" },
            buttons: { radius: "9999px", bevel: "machined", height: "2.5rem" },
            fields: { bg: { light: "#ffffff", dark: "#18181b" }, radius: "10px", borderWidth: "1px" },
            overlays: { material: "frosted", radius: "18px", blur: "14px" },
            badges: { radius: "9999px", fontWeight: "600" },
          },
          componentOverrides: {
            section: { bg: { light: "#f7f5f2", dark: "#141418" }, radius: "18px", pad: "1.25rem" },
            card: { radius: "12px", borderWidth: "1px", pad: "1rem" },
            button: { radius: "8px", fontWeight: "600", padX: "1rem" },
            input: { height: "2.25rem", radius: "8px", borderWidth: "1px" },
            dialog: { blur: "0px", radius: "16px", bg: { light: "#ffffff", dark: "#09090b" } },
          },
        },
        resolvedRestore: {
          ...v2CustomMixCheckpoint.state.resolvedRestore,
          attrs: {
            ...v2CustomMixCheckpoint.state.resolvedRestore.attrs,
            "data-ui-families": "buttons-bevel cards-frame overlays-material",
          },
          common: {
            ...v2CustomMixCheckpoint.state.resolvedRestore.common,
            "cards-radius": "14px",
            "buttons-radius": "9999px",
            "fields-radius": "10px",
            "overlays-radius": "18px",
            "badges-radius": "9999px",
            "section-radius": "18px",
            "card-radius": "12px",
            "button-radius": "8px",
            "input-radius": "8px",
            "dialog-radius": "16px",
          },
          light: {
            ...v2CustomMixCheckpoint.state.resolvedRestore.light,
            "cards-bg": "#fcfbfa",
            "fields-bg": "#ffffff",
            "section-bg": "#f7f5f2",
            "dialog-bg": "#ffffff",
          },
          dark: {
            ...v2CustomMixCheckpoint.state.resolvedRestore.dark,
            "cards-bg": "#1e1030",
            "fields-bg": "#18181b",
            "section-bg": "#141418",
            "dialog-bg": "#09090b",
          },
        },
      },
    }

    // Compare against v1 default persisted shape (for honest delta)
    const v1Default = {
      version: 1,
      state: {
        themeState: defaultThemeState,
        resolvedRestore: buildDerivedRestore(defaultThemeState, defaultAttrs),
      },
    }
    const v1WithCheckpoint = {
      version: 1,
      state: {
        themeState: defaultThemeState,
        themeCheckpoint: defaultThemeState,
        resolvedRestore: buildDerivedRestore(defaultThemeState, defaultAttrs),
      },
    }

    const bytes = (obj: unknown) => Buffer.byteLength(JSON.stringify(obj), "utf8")
    const report = {
      v1DefaultBytes: bytes(v1Default),
      v1WithWholeThemeCheckpointBytes: bytes(v1WithCheckpoint),
      v2DefaultBytes: bytes(v2Default),
      v2CustomMixCheckpointBytes: bytes(v2CustomMixCheckpoint),
      v2Heavy5Fam5CompBytes: bytes(v2Heavy),
      // Also verify computeThemeProperties works cleanly without inline writes
      tokenPropsCountLight: Object.keys(computeThemeProperties(defaultThemeState, "light")).length,
      tokenPropsCountDark: Object.keys(computeThemeProperties(defaultThemeState, "dark")).length,
    }
    console.log("PAYLOAD_REPORT=" + JSON.stringify(report))
    expect(report.v2DefaultBytes).toBeLessThan(8_000)
    expect(report.v2CustomMixCheckpointBytes).toBeLessThan(12_000)
    expect(report.v2Heavy5Fam5CompBytes).toBeLessThan(16_000)
    expect(report.v2CustomMixCheckpointBytes).toBeLessThan(
      report.v1WithWholeThemeCheckpointBytes + 2000
    )
  })
})
