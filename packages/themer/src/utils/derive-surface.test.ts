// Proves the pure, WeakMap-memoized 3-layer derivation engine
// (utils/derive-surface.ts): zero culori imports, zero JSON.stringify calls,
// all 7 Finish profiles, pure CSS color-mix/concentric radius/chamfer/pill-cap/
// segmented-gap/shadow-sentinel formulas, 11 continuous numeric overrides,
// Region Polarity, zero-emission untouched Component Families, 16+4 data-ui-*
// attributes, and buildResolvedRestore partitioning.
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it, vi } from "vitest"

import { defaultThemeState } from "../config/defaults"
import type {
  ContainerFraming,
  ThemeColorDomain,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeState,
  ThemeTypographyDomain,
} from "../types"
import {
  ALWAYS_DATA_UI_ATTRIBUTES,
  FINISHES,
  FRAMING_RECIPES,
} from "../types/design-axes"
import {
  KNOWN_DERIVED_GLOBAL_PROPERTIES,
  buildResolvedRestore,
  computeInnerRadiusPx,
  computeThemeAttributes,
  deriveSurfaceProperties,
  isYellowInkOklch,
  isYellowInkPrimary,
  resolveEffectivePhysics,
  resolveFinishDefaults,
} from "./derive-surface"

const here = dirname(fileURLToPath(import.meta.url))

function makeTheme(
  overrides: {
    color?: Partial<ThemeColorDomain>
    typography?: Partial<ThemeTypographyDomain>
    framing?: Partial<ThemeFramingDomain> & { recipe?: ContainerFraming }
    finish?: Partial<ThemeFinishDomain>
    interaction?: Partial<ThemeInteractionDomain>
    familyOverrides?: ThemeState["familyOverrides"]
    light?: Partial<ThemeState["color"]["light"]>
    dark?: Partial<ThemeState["color"]["dark"]>
    currentMode?: ThemeState["currentMode"]
  } = {}
): ThemeState {
  const { recipe, ...framingRest } = overrides.framing ?? {}
  return {
    ...defaultThemeState,
    currentMode: overrides.currentMode ?? "light",
    color: {
      ...defaultThemeState.color,
      ...overrides.color,
      light: { ...defaultThemeState.color.light, ...overrides.light },
      dark: { ...defaultThemeState.color.dark, ...overrides.dark },
    },
    typography: {
      ...defaultThemeState.typography,
      ...overrides.typography,
    },
    framing: {
      ...defaultThemeState.framing,
      ...(recipe ? FRAMING_RECIPES[recipe] : {}),
      ...framingRest,
    },
    finish: {
      ...defaultThemeState.finish,
      ...overrides.finish,
    },
    interaction: {
      ...defaultThemeState.interaction,
      ...overrides.interaction,
    },
    familyOverrides: overrides.familyOverrides ?? {},
  }
}

describe("derive-surface architectural invariants", () => {
  it("imports neither culori nor color-converter and never calls JSON.stringify", () => {
    const source = readFileSync(join(here, "derive-surface.ts"), "utf8")
    expect(source).not.toMatch(/from\s+["']culori["']/)
    expect(source).not.toMatch(/from\s+["'][^"']*color-converter["']/)

    const stringifySpy = vi.spyOn(JSON, "stringify")
    try {
      const theme = makeTheme({
        finish: { profile: "glazed" },
        framing: { recipe: "segmented", controlShape: "pill" },
        familyOverrides: { cards: { radius: "20px", framing: "nested" } },
      })
      deriveSurfaceProperties(theme, "light")
      deriveSurfaceProperties(theme, "dark")
      computeThemeAttributes(theme)
      buildResolvedRestore(theme)
      expect(stringifySpy).not.toHaveBeenCalled()
    } finally {
      stringifySpy.mockRestore()
    }
  })

  it("memoizes deriveSurfaceProperties, computeThemeAttributes, and buildResolvedRestore by ThemeState identity", () => {
    const first = makeTheme({ finish: { profile: "machined" } })
    const second = makeTheme({ finish: { profile: "machined" } })

    expect(deriveSurfaceProperties(first, "light")).toBe(
      deriveSurfaceProperties(first, "light")
    )
    expect(deriveSurfaceProperties(first, "light")).not.toBe(
      deriveSurfaceProperties(second, "light")
    )
    expect(computeThemeAttributes(first)).toBe(computeThemeAttributes(first))
    expect(buildResolvedRestore(first)).toBe(buildResolvedRestore(first))
    expect(buildResolvedRestore(first)).not.toBe(buildResolvedRestore(second))
  })
})

describe("resolveFinishDefaults & resolveEffectivePhysics", () => {
  it("resolves coordinated Layer 3 defaults across all 7 Finish profiles", () => {
    const resolved = Object.fromEntries(
      FINISHES.map((profile) => [
        profile,
        resolveFinishDefaults(makeTheme({ finish: { profile } })),
      ])
    )

    expect(resolved.flat).toMatchObject({
      material: "opaque",
      elevation: "none",
      darkElevation: "luminance-step",
      surfaceContour: "flat",
      controlBevel: "none",
      specularRim: "off",
      borderWidth: "1px",
      borderStyle: "solid",
      cornerShape: "round",
      lightAngle: "overhead",
      shadowTint: "neutral",
      stateResponse: "surface-tint",
      iconStroke: "1.75",
      framePad: "6px",
    })
    expect(resolved.hairline).toMatchObject({
      elevation: "hairline",
      darkElevation: "border-rim",
      borderWidth: "0px",
      borderStyle: "hairline-ring",
      iconStroke: "1.5",
      framePad: "4px",
    })
    expect(resolved.soft).toMatchObject({
      elevation: "soft",
      controlBevel: "machined",
      specularRim: "subtle",
      stateResponse: "press-depress",
      framePad: "4px",
    })
    expect(resolved.machined).toMatchObject({
      elevation: "none",
      darkElevation: "border-rim",
      controlBevel: "subtle",
      specularRim: "subtle",
      shadowTint: "surface-tinted",
      stateResponse: "border-brighten",
      framePad: "4px",
    })
    expect(resolved.glazed).toMatchObject({
      material: "frosted",
      elevation: "diffused",
      darkElevation: "border-rim",
      specularRim: "crisp",
      cornerShape: "squircle",
      stateResponse: "lift",
      framePad: "7px",
    })
    expect(resolved.molded).toMatchObject({
      elevation: "stepped",
      surfaceContour: "pillow",
      controlBevel: "press",
      specularRim: "subtle",
      borderWidth: "2px",
      cornerShape: "squircle",
      iconStroke: "2",
      framePad: "6px",
    })
    expect(resolved.graphic).toMatchObject({
      elevation: "hard",
      darkElevation: "shadow",
      borderWidth: "2px",
      lightAngle: "top-left",
      stateResponse: "invert",
      iconStroke: "2",
      framePad: "6px",
    })
  })

  it("applies neutralTint shadowTint rule, density framePad/typeScale, high-contrast focusRing, and instant-motion downgrade", () => {
    const tintedFlat = resolveFinishDefaults(
      makeTheme({ finish: { profile: "flat" }, color: { neutralTint: "warm" } })
    )
    expect(tintedFlat.shadowTint).toBe("surface-tinted")

    const compactGlazed = resolveFinishDefaults(
      makeTheme({
        finish: { profile: "glazed" },
        framing: { density: "compact" },
        color: { contrastLevel: "high" },
        interaction: { motion: "instant" },
      })
    )
    expect(compactGlazed.framePad).toBe("5px")
    expect(compactGlazed.typeScale).toBe("compact")
    expect(compactGlazed.focusRing).toBe("high-contrast")
    expect(compactGlazed.stateResponse).toBe("surface-tint")

    const comfortableFlat = resolveFinishDefaults(
      makeTheme({ framing: { density: "comfortable" } })
    )
    expect(comfortableFlat.framePad).toBe("8px")
    expect(comfortableFlat.typeScale).toBe("expressive")

    // Explicit discrete pins take precedence over derived defaults.
    const overridden = resolveEffectivePhysics(
      makeTheme({
        color: { contrastLevel: "high" },
        finish: {
          profile: "flat",
          material: "liquid-glass",
          borderWidth: "2px",
        },
        interaction: { focusRing: "soft-glow" },
      })
    )
    expect(overridden.focusRing).toBe("soft-glow")
    expect(overridden.material).toBe("liquid-glass")
    expect(overridden.borderWidth).toBe("2px")
  })
})

describe("deriveSurfaceProperties formulas", () => {
  it("emits all global derived CSS variables with color-mix, concentric radii, shadow sentinel, motion, and focus tokens", () => {
    const light = deriveSurfaceProperties(defaultThemeState, "light")
    const dark = deriveSurfaceProperties(defaultThemeState, "dark")

    expect(light.properties["--surface-tray"]).toBe(
      "color-mix(in oklab, var(--background) 93%, var(--foreground))"
    )
    expect(dark.properties["--surface-tray"]).toBe(
      "color-mix(in oklab, var(--background) 82%, black)"
    )
    expect(light.properties["--surface-well"]).toBe(
      "color-mix(in oklab, var(--background) 94%, var(--foreground))"
    )
    expect(dark.properties["--surface-well"]).toBe(
      "color-mix(in oklab, var(--background) 78%, black)"
    )
    expect(light.properties["--surface-floating"]).toBe("var(--popover)")
    expect(light.properties["--surface-hairline"]).toBe("var(--border)")
    expect(light.properties["--ui-surface-current"]).toBe("var(--background)")
    expect(light.properties["--ui-stroke-transparent"]).toBe("transparent")

    // Concentric radii with DaisyUI zero-guard referencing var(--radius).
    expect(light.properties["--radius-outer"]).toBe("var(--radius)")
    expect(light.properties["--radius-inner"]).toContain(
      "min(var(--frame-pad) + var(--border-width), 3 * var(--radius-outer))"
    )
    expect(light.properties["--radius-control"]).toContain(
      "var(--radius-inner)"
    )
    expect(light.properties["--radius-textarea"]).toBe(
      "min(16px, var(--radius-inner))"
    )
    expect(light.properties["--radius-segment"]).toContain("0.35")

    // Shadow sentinel (0 0 #0000, never "none").
    expect(light.properties["--shadow-surface"]).toBe("0 0 #0000")
    expect(dark.properties["--shadow-surface"]).toBe("0 0 #0000")
    expect(light.properties["--inset-shadow-specular"]).toBe("0 0 #0000")
    expect(dark.properties["--inset-shadow-specular"]).toBe("0 0 #0000")
    expect(light.properties["--shadow-floating"]).not.toBe("none")
    expect(dark.properties["--shadow-floating"]).not.toBe(
      light.properties["--shadow-floating"]
    )
    // Default dark background is oklch(0.145 0 0) < 0.16 -> black-floor compensation.
    expect(dark.properties["--inset-shadow-well"]).toContain("0.68")

    // Geometry, material, motion, focus, state layers, typography & icon tokens.
    expect(light.properties["--frame-pad"]).toBe("6px")
    expect(light.properties["--ui-inset-factor"]).toBe("1")
    expect(light.properties["--segment-gap"]).toBe(
      "max(3px, calc(2 * var(--border-width, 1px) + 1px))"
    )
    expect(light.properties["--border-width"]).toBe("1px")
    expect(light.properties["--ui-border-width-base"]).toBe("1px")
    expect(KNOWN_DERIVED_GLOBAL_PROPERTIES).toContain("--ui-border-width-base")
    expect(light.properties["--ui-control-border-width"]).toBe("1px")
    expect(light.properties["--hairline-width"]).toBe("1px")
    expect(light.properties["--material-blur"]).toBe("0px")
    expect(light.properties["--material-saturate"]).toBe("100%")
    expect(light.properties["--default-transition-duration"]).toBe("120ms")
    expect(light.properties["--default-transition-timing-function"]).toBe(
      "cubic-bezier(0.2, 0, 0, 1)"
    )
    expect(light.properties["--duration-fast"]).toBe("80ms")
    expect(light.properties["--duration-base"]).toBe("120ms")
    expect(light.properties["--duration-slow"]).toBe("200ms")
    expect(light.properties["--focus-ring-width"]).toBe("2px")
    expect(light.properties["--focus-ring-offset"]).toBe("2px")
    expect(light.properties["--ui-state-hover"]).toBe(
      "color-mix(in oklab, var(--foreground) 8%, transparent)"
    )
    expect(light.properties["--ui-state-active"]).toBe(
      "color-mix(in oklab, var(--foreground) 10%, transparent)"
    )
    expect(light.properties["--font-weight-heading"]).toBe("600")
    expect(light.properties["--icon-stroke-width"]).toBe("1.75")
  })

  it("handles unitless 0 radius, chamfer 0.586 factor, pill textarea 16px cap, and segmented gap max(3px, 2B + 1px)", () => {
    const sharp = makeTheme({ framing: { radius: "0" } })
    const sharpProps = deriveSurfaceProperties(sharp, "light").properties
    expect(sharpProps["--radius-outer"]).toBe("0px")

    const chamferPill = makeTheme({
      framing: { controlShape: "pill", cornerShape: "chamfer" },
      finish: { profile: "molded" },
    })
    const props = deriveSurfaceProperties(chamferPill, "light").properties
    expect(props["--radius-inner"]).toContain("0.586")
    expect(props["--radius-control"]).toBe("9999px")
    expect(props["--radius-textarea"]).toBe("min(16px, var(--radius-inner))")
    // molded borderWidth is 2px; root --segment-gap stays CSS calc() while --border-width drives 2B + 1px = 5px
    expect(props["--ui-inset-factor"]).toBe("0.586")
    expect(props["--border-width"]).toBe("2px")
    expect(props["--ui-control-border-width"]).toBe("2px")
    expect(props["--segment-gap"]).toBe(
      "max(3px, calc(2 * var(--border-width, 1px) + 1px))"
    )
  })

  it("honours all 11 continuous Layer 3 numeric overrides", () => {
    const theme = makeTheme({
      framing: {
        radiusOuterPx: 20,
        radiusInnerPx: 12,
        segmentedGapPx: 6,
      },
      finish: {
        profile: "glazed",
        borderOpacityPct: 60,
        elevationStrengthPct: 150,
        elevationDepthPx: 14,
        contourStrengthPct: 45,
        bevelDepthPct: 35,
        specularIntensityPct: 80,
        glassBlurPx: 18,
        lightAngleDeg: 315,
      },
    })
    const { properties } = deriveSurfaceProperties(theme, "light")
    expect(properties["--surface-hairline"]).toBe(
      "color-mix(in oklab, var(--border) 60%, transparent)"
    )
    expect(properties["--ui-border-opacity"]).toBe("60%")
    expect(properties["--shadow-surface"]).toContain("14px")
    expect(properties["--ui-contour-strength"]).toBe("45%")
    expect(properties["--ui-bevel-depth"]).toBe("35%")
    expect(properties["--inset-shadow-specular"]).toBe(
      "inset 1px 1px 0 oklch(1 0 0 / 0.8)"
    )
    expect(properties["--material-blur"]).toBe("18px")
    expect(properties["--radius-outer"]).toBe("20px")
    expect(properties["--radius-inner"]).toBe("12px")
    expect(properties["--segment-gap"]).toBe("6px")
  })

  it("scales elevation and floating rim shadows with borderOpacityPct and omits --ui-border-opacity when unset", () => {
    const cleanDefault = makeTheme({
      finish: {
        profile: "hairline",
        borderStyle: "hairline-ring",
        borderWidth: "0px",
      },
    })
    expect(
      deriveSurfaceProperties(cleanDefault, "dark").properties[
        "--ui-border-opacity"
      ]
    ).toBeUndefined()
    expect(
      deriveSurfaceProperties(cleanDefault, "dark").properties[
        "--shadow-surface"
      ]
    ).toContain("0 0 0 0.5px oklch(1 0 0 / 0.12)")

    const cleanZero = makeTheme({
      finish: {
        profile: "hairline",
        borderStyle: "hairline-ring",
        borderWidth: "0px",
        borderOpacityPct: 0,
      },
    })
    const darkZero = deriveSurfaceProperties(cleanZero, "dark").properties
    const lightZero = deriveSurfaceProperties(cleanZero, "light").properties
    expect(darkZero["--ui-border-opacity"]).toBe("0%")
    expect(darkZero["--shadow-surface"]).not.toContain("0 0 0 0.5px")
    expect(darkZero["--shadow-floating"]).not.toContain("0 0 0 1px")
    expect(lightZero["--shadow-surface"]).not.toContain("0 0 0 0.5px")

    const cleanHalf = makeTheme({
      finish: {
        profile: "hairline",
        borderStyle: "hairline-ring",
        borderWidth: "0px",
        borderOpacityPct: 50,
      },
    })
    expect(
      deriveSurfaceProperties(cleanHalf, "dark").properties["--shadow-surface"]
    ).toContain("0 0 0 0.5px oklch(1 0 0 / 0.06)")
    expect(
      deriveSurfaceProperties(cleanHalf, "dark").properties["--shadow-floating"]
    ).toContain("0 0 0 1px oklch(1 0 0 / 0.06)")

    const softTheme = makeTheme({
      finish: { profile: "soft", elevation: "soft", borderOpacityPct: 25 },
    })
    expect(
      deriveSurfaceProperties(softTheme, "light").properties["--shadow-surface"]
    ).toContain("0 0 0 1px var(--surface-hairline)")

    const noneRimZero = makeTheme({
      finish: {
        profile: "flat",
        elevation: "none",
        darkElevation: "border-rim",
        borderOpacityPct: 0,
      },
    })
    expect(
      deriveSurfaceProperties(noneRimZero, "dark").properties[
        "--shadow-surface"
      ]
    ).toBe("0 0 #0000")
  })

  it("emits --ui-link-color in light mode for high-lightness yellow-band primaries only", () => {
    const yellowInk = makeTheme({
      finish: { profile: "graphic" },
      light: { primary: "oklch(0.9045 0.1526 95.2)" },
      dark: { primary: "oklch(0.815 0.120 88)" },
    })
    expect(
      deriveSurfaceProperties(yellowInk, "light").properties["--ui-link-color"]
    ).toBe("var(--foreground)")
    expect(
      deriveSurfaceProperties(yellowInk, "dark").properties["--ui-link-color"]
    ).toBeUndefined()
    expect(
      deriveSurfaceProperties(defaultThemeState, "light").properties[
        "--ui-link-color"
      ]
    ).toBeUndefined()

    // Pure zero-culori yellow-ink detection across hex, rgb(), and hsl() formats (S2-F02).
    for (const yellow of [
      "#ffff00",
      "#ff0",
      "#facc15",
      "#ffff00cc",
      "rgb(255 255 0)",
      "rgb(255, 255, 0)",
      "rgb(100% 100% 0%)",
      "hsl(60 100% 50%)",
      "hsl(60, 100%, 50%)",
      "hsl(0.1667turn 100% 50%)",
    ]) {
      expect(isYellowInkPrimary(yellow), yellow).toBe(true)
      const theme = makeTheme({ light: { primary: yellow } })
      expect(
        deriveSurfaceProperties(theme, "light").properties["--ui-link-color"],
        `--ui-link-color for ${yellow}`
      ).toBe("var(--foreground)")
    }
    for (const nonYellow of [
      "#111111",
      "#ffffff",
      "rgb(0 255 0)",
      "hsl(220 90% 56%)",
      "var(--brand)",
      "",
    ]) {
      expect(isYellowInkPrimary(nonYellow), nonYellow).toBe(false)
    }

    // Boundary parity with color-transforms/contrast-checker: c = 0.055 is excluded, c = 0.06 is included.
    expect(isYellowInkOklch(0.8, 0.055, 95)).toBe(false)
    expect(isYellowInkPrimary("oklch(0.8 0.055 95)")).toBe(false)
    expect(
      deriveSurfaceProperties(
        makeTheme({ light: { primary: "oklch(0.8 0.055 95)" } }),
        "light"
      ).properties["--ui-link-color"]
    ).toBeUndefined()

    expect(isYellowInkOklch(0.8, 0.06, 95)).toBe(true)
    expect(isYellowInkPrimary("oklch(0.8 0.06 95)")).toBe(true)
    expect(
      deriveSurfaceProperties(
        makeTheme({ light: { primary: "oklch(0.8 0.06 95)" } }),
        "light"
      ).properties["--ui-link-color"]
    ).toBe("var(--foreground)")
  })

  it("preserves exact shadow alpha without 2a-a^2 inflation on dark surface-tinted and primary-tinted shadows (Neon P2#8)", () => {
    const surfaceTinted = makeTheme({
      finish: {
        profile: "glazed",
        shadowTint: "surface-tinted",
        elevation: "diffused",
      },
    })
    const darkSurfaceShadow = deriveSurfaceProperties(surfaceTinted, "dark")
      .properties["--shadow-surface"]
    expect(darkSurfaceShadow).toContain(
      "color-mix(in oklab, color-mix(in oklab, var(--card) 25%, black) 42%, transparent)"
    )
    expect(darkSurfaceShadow).not.toContain("black 42%, oklch(")

    const primaryTinted = makeTheme({
      finish: {
        profile: "soft",
        shadowTint: "accent-tinted",
        elevation: "soft",
      },
    })
    const lightPrimaryShadow = deriveSurfaceProperties(primaryTinted, "light")
      .properties["--shadow-surface"]
    expect(lightPrimaryShadow).toContain(
      "color-mix(in oklab, color-mix(in oklab, var(--primary) 35%, black) 4%, transparent)"
    )
    expect(lightPrimaryShadow).not.toContain("var(--primary) 4%, oklch(")
  })

  it("derives Region Polarity inverted-sidebar and inverted-overlays in light mode only", () => {
    const invertedSidebar = makeTheme({
      color: { regionPolarity: "inverted-sidebar" },
      dark: { sidebar: "#101012", "sidebar-foreground": "#f4f4f5" },
    })
    const lightSb = deriveSurfaceProperties(invertedSidebar, "light")
    const darkSb = deriveSurfaceProperties(invertedSidebar, "dark")
    expect(lightSb.properties["--sidebar"]).toBe("#101012")
    expect(lightSb.properties["--sidebar-foreground"]).toBe("#f4f4f5")
    expect(darkSb.properties["--sidebar"]).toBeUndefined()
    expect(lightSb.attributes["data-ui-region-polarity"]).toBe(
      "inverted-sidebar"
    )

    const invertedOverlays = makeTheme({
      color: { regionPolarity: "inverted-overlays" },
      dark: { popover: "#18181b", "popover-foreground": "#fafafa" },
    })
    const lightOv = deriveSurfaceProperties(invertedOverlays, "light")
    expect(lightOv.properties["--surface-floating"]).toBe("#18181b")
    expect(lightOv.properties["--popover"]).toBe("#18181b")
    expect(lightOv.properties["--popover-foreground"]).toBe("#fafafa")
    // Untouched overlays family emits zero scoped variables (no redundant --overlay-fg).
    expect(lightOv.properties["--overlay-fg"]).toBeUndefined()
    expect(
      Object.keys(lightOv.properties).filter((key) =>
        /^--(card|button|field|overlay|nav|shell|data|badge|feedback|conversation)-/.test(
          key
        )
      )
    ).toEqual([])
    expect(lightOv.attributes["data-ui-region-polarity"]).toBe(
      "inverted-overlays"
    )
  })
})

describe("zero-emission Component Families and data-ui-* attributes", () => {
  it("emits zero scoped family CSS variables and exactly 16 always data-ui-* attributes when untouched", () => {
    const light = deriveSurfaceProperties(defaultThemeState, "light")
    const scopedKeys = Object.keys(light.properties).filter((key) =>
      /^--(card|button|field|overlay|nav|shell|data|badge|feedback|conversation)-/.test(
        key
      )
    )
    expect(scopedKeys).toEqual([])
    expect(Object.keys(light.attributes).sort()).toEqual(
      [...ALWAYS_DATA_UI_ATTRIBUTES].sort()
    )
  })

  it("emits scoped variables and conditional attributes ONLY for overridden families", () => {
    const theme = makeTheme({
      color: { regionPolarity: "inverted-sidebar" },
      familyOverrides: {
        cards: {
          radius: "20px",
          bg: { light: "#ffffff", dark: "#161618" },
          framing: "nested",
        },
        buttons: {
          height: "2.5rem",
          bevel: "machined",
        },
        overlays: {
          blur: "24px",
          material: "liquid-glass",
        },
      },
    })

    const light = deriveSurfaceProperties(theme, "light")
    const dark = deriveSurfaceProperties(theme, "dark")

    expect(light.properties["--cards-radius"]).toBe("20px")
    expect(light.properties["--cards-bg"]).toBe("#ffffff")
    expect(dark.properties["--cards-bg"]).toBe("#161618")
    expect(light.properties["--buttons-height"]).toBe("2.5rem")
    expect(light.properties["--overlays-blur"]).toBe("24px")
    // Untouched families still emit zero variables.
    expect(light.properties["--fields-radius"]).toBeUndefined()
    expect(light.properties["--nav-radius"]).toBeUndefined()
    expect(light.properties["--shell-bg"]).toBeUndefined()
    expect(light.properties["--data-radius"]).toBeUndefined()
    expect(light.properties["--badges-radius"]).toBeUndefined()
    expect(light.properties["--feedback-radius"]).toBeUndefined()
    expect(light.properties["--conversation-bubble-radius"]).toBeUndefined()

    // All 16 always + 2 conditional (region-polarity + consolidated families) = 18 data-ui-* attributes.
    expect(Object.keys(light.attributes)).toHaveLength(18)
    expect(light.attributes["data-ui-region-polarity"]).toBe("inverted-sidebar")
    expect(light.attributes["data-ui-families"]).toBe(
      "buttons-bevel buttons-bevel-machined cards-e-nested cards-f-nested cards-framing cards-h-nested overlays-material overlays-material-liquid-glass"
    )
    expect(light.attributes["data-ui-shell"]).toBeUndefined()
    expect(light.attributes["data-ui-mode"]).toBeUndefined()
  })
})

describe("buildResolvedRestore", () => {
  it("partitions derived variables into common, light, dark (without --) and attrs", () => {
    const theme = makeTheme({
      finish: { profile: "glazed" },
      framing: { recipe: "nested" },
      familyOverrides: {
        cards: {
          radius: "18px",
          bg: { light: "#fdfdfd", dark: "#17171a" },
          framing: "segmented",
        },
      },
    })
    const restore = buildResolvedRestore(theme)

    expect(restore.attrs["data-ui-finish"]).toBe("glazed")
    expect(restore.attrs["data-ui-framing"]).toBe("e-nested h-nested f-nested")
    expect(restore.attrs["data-ui-families"]).toBe(
      "cards-e-split cards-f-segmented cards-framing cards-h-segmented"
    )

    // Mode-shared vars live in common only (not duplicated in light/dark).
    expect(restore.common["cards-radius"]).toBe("18px")
    expect(restore.common["material-blur"]).toBe("12px")
    expect(restore.light["cards-radius"]).toBeUndefined()
    expect(restore.dark["cards-radius"]).toBeUndefined()

    // Mode-split vars live in light and dark respectively.
    expect(restore.light["cards-bg"]).toBe("#fdfdfd")
    expect(restore.dark["cards-bg"]).toBe("#17171a")
    expect(restore.light["surface-tray"]).not.toBe(restore.dark["surface-tray"])
    expect(restore.common["surface-tray"]).toBeUndefined()

    // Equal mode-bound tokens (var()-bearing derived surfaces and equal raw colors)
    // emit in BOTH light and dark so static Host mode blocks cannot shadow LiveThemeIsland (S2-F03).
    expect(restore.common["surface-hairline"]).toBeUndefined()
    expect(restore.light["surface-hairline"]).toBeTruthy()
    expect(restore.dark["surface-hairline"]).toBeTruthy()
    expect(restore.common["ui-state-hover"]).toBeUndefined()
    expect(restore.light["ui-state-hover"]).toBeTruthy()
    expect(restore.dark["ui-state-hover"]).toBeTruthy()
  })

  it("emits computed --shadow-2xs..2xl via pure color-mix() in resolvedRestore without raw shadow inputs or culori (S2-F13)", () => {
    const shadowed = makeTheme({
      light: { primary: "#ff0000" },
      dark: { primary: "#ff0000" },
      finish: {
        shadows: {
          blur: "12px",
          spread: "2px",
          offsetX: "1px",
          offsetY: "3px",
          light: { color: "hsl(240 10% 20%)", opacity: "0.2" },
          dark: { color: "hsl(240 10% 2%)", opacity: "0.4" },
        },
      },
    })
    const restore = buildResolvedRestore(shadowed)

    // Equal light === dark color token emits in both light and dark, not common.
    expect(restore.common.primary).toBeUndefined()
    expect(restore.light.primary).toBe("#ff0000")
    expect(restore.dark.primary).toBe("#ff0000")

    // Computed shadow scale emitted via pure color-mix() and raw inputs dropped.
    expect(restore.light["shadow-color"]).toBeUndefined()
    expect(restore.light["shadow-blur"]).toBeUndefined()
    expect(restore.common["shadow-blur"]).toBeUndefined()
    expect(restore.light["shadow-2xs"]).toBe(
      "1px 3px 12px 2px color-mix(in oklab, hsl(240 10% 20%) 10%, transparent)"
    )
    expect(restore.light["shadow-md"]).toBe(
      "1px 3px 12px 2px color-mix(in oklab, hsl(240 10% 20%) 20%, transparent), 1px 2px 4px 1px color-mix(in oklab, hsl(240 10% 20%) 20%, transparent)"
    )
    expect(restore.dark["shadow-2xl"]).toBe(
      "1px 3px 12px 2px color-mix(in oklab, hsl(240 10% 2%) 100%, transparent)"
    )
  })

  it("drops unsafe CSS values from resolvedRestore before computing mode diffs (Neon P1#3)", () => {
    const hostile = makeTheme({
      light: { primary: "url(https://evil.example/x.png)" },
      dark: { primary: "#abcdef" },
      familyOverrides: {
        cards: {
          radius: "12px; } body { display: none",
        },
      },
    })
    const restore = buildResolvedRestore(hostile)
    expect(restore.light.primary).toBe("initial")
    expect(restore.dark.primary).toBe("#abcdef")
    expect(restore.common["cards-radius"]).toBeUndefined()
    expect(restore.light["cards-radius"]).toBeUndefined()
    expect(restore.dark["cards-radius"]).toBeUndefined()
  })

  it("computes canonical inner radius via computeInnerRadiusPx (uniform, outer override, chamfer 0.586, 3x clamp, min(2, outer) floor)", () => {
    const basePhysics = resolveFinishDefaults(defaultThemeState)

    // Standard concentric: outer 12px - (6px pad + 1px border) = 5px
    expect(computeInnerRadiusPx({ radius: "12px", physics: basePhysics })).toBe(
      5
    )

    // Uniform mode preserves outer radius (including framing.radiusOuterPx)
    expect(
      computeInnerRadiusPx({
        radius: "12px",
        physics: { ...basePhysics, radiusMode: "uniform" },
        framing: { radiusOuterPx: 20 },
      })
    ).toBe(20)

    // Explicit radiusInnerPx wins unless ignoreInnerOverride is true
    expect(
      computeInnerRadiusPx({
        radius: "12px",
        physics: basePhysics,
        framing: { radiusInnerPx: 9 },
      })
    ).toBe(9)
    expect(
      computeInnerRadiusPx({
        radius: "12px",
        physics: basePhysics,
        framing: { radiusOuterPx: 20, radiusInnerPx: 9 },
        ignoreInnerOverride: true,
      })
    ).toBe(13)

    // Chamfer 0.586 factor: 12 - 0.586 * (6 + 1) = 7.898
    expect(
      computeInnerRadiusPx({
        radius: "12px",
        physics: { ...basePhysics, cornerShape: "chamfer" },
      })
    ).toBeCloseTo(12 - 0.586 * 7, 5)

    // Floor min(2, outerPx) and DaisyUI zero-guard (outer 0 -> 0; outer 1 -> 1; outer 6 with 12+1 inset -> 2)
    expect(computeInnerRadiusPx({ radius: "0px", physics: basePhysics })).toBe(
      0
    )
    expect(computeInnerRadiusPx({ radius: "1px", physics: basePhysics })).toBe(
      1
    )
    expect(
      computeInnerRadiusPx({
        radius: "6px",
        physics: { ...basePhysics, framePad: "12px", borderWidth: "1px" },
      })
    ).toBe(2)

    // 3 * outerPx clamp on chamfer: outer 4px, inset 20px -> clamped to 12px -> 4 - 0.586*12 < 2 -> floor 2px
    expect(
      computeInnerRadiusPx({
        radius: "4px",
        physics: {
          ...basePhysics,
          cornerShape: "chamfer",
          framePad: "20px",
          borderWidth: "0px",
        },
      })
    ).toBe(2)
  })

  it("scopes single-mode Host-owned optional tokens into resolvedRestore.lightOnly / darkOnly without writing initial onto .dark or :root", () => {
    const lightExtraOnly = makeTheme({
      light: { brand: "#2563eb" } as Partial<ThemeState["color"]["light"]>,
    })
    const restoreLight = buildResolvedRestore(lightExtraOnly)
    expect(restoreLight.lightOnly?.brand).toBe("#2563eb")
    expect(restoreLight.light.brand).toBeUndefined()
    expect(restoreLight.dark.brand).toBeUndefined()

    const darkExtraOnly = makeTheme({
      dark: { accent2: "#f59e0b" } as Partial<ThemeState["color"]["dark"]>,
    })
    const restoreDark = buildResolvedRestore(darkExtraOnly)
    expect(restoreDark.darkOnly?.accent2).toBe("#f59e0b")
    expect(restoreDark.dark.accent2).toBeUndefined()
    expect(restoreDark.light.accent2).toBeUndefined()
  })

  it("omits data-ui-page on default open and emits it conditionally for non-open page section styles", () => {
    expect(
      computeThemeAttributes(defaultThemeState)["data-ui-page"]
    ).toBeUndefined()
    for (const page of ["rails", "crosshairs", "ruled", "boxed"] as const) {
      const attrs = computeThemeAttributes(makeTheme({ framing: { page } }))
      expect(attrs["data-ui-page"]).toBe(page)
    }
  })
})
