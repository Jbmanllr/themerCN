// @vitest-environment happy-dom
// Guardrails engine tests: verifies all 4 Physical Laws, Norman
// Anti-False-Signifier rule, Visual Weight Budget (`W`), Flagship Preset
// calibration (1.0 <= W <= 4.0, 0 contradictions), WeakMap memoization with 0
// JSON.stringify calls, worst-case W=11.0 -> W<=4.0 1-pass Harmonize
// convergence, strict idempotency, and single-Undo applyHarmonizePatch.
import { describe, expect, it, vi } from "vitest"

import {
  defaultDarkStyles,
  defaultLightStyles,
  defaultThemeState,
} from "../config/defaults"
import {
  FLAGSHIP_PRESET_IDS,
  flagshipThemePresets,
} from "../config/flagship-presets"
import { useEditorStore } from "../stores/editor-store"
import type {
  ThemeDesignAxes,
  ThemeEditorState,
  ThemeMode,
  ThemePreset,
} from "../types"
import { DEFAULT_DESIGN_AXES } from "../types/design-axes"
import {
  computeContrastFixAllPatch,
  computeHarmonizePatch,
  computeSingleContrastFixPatch,
  computeVisualWeight,
  evaluateGuardrails,
  harmonizeTheme,
} from "./guardrails"
import { CONTRAST_PAIR_CATALOG } from "./contrast-checker"

function presetToState(
  preset: ThemePreset,
  mode: ThemeMode = "light"
): ThemeEditorState {
  const axes: ThemeDesignAxes = { ...DEFAULT_DESIGN_AXES, ...preset.axes }
  return {
    ...defaultThemeState,
    currentMode: mode,
    preset: preset.id,
    axes,
    overrides: { ...(preset.overrides ?? {}) },
    familyOverrides: { ...(preset.familyOverrides ?? {}) },
    styles: {
      light: { ...defaultLightStyles, ...preset.styles.light },
      dark: {
        ...defaultDarkStyles,
        ...preset.styles.light,
        ...preset.styles.dark,
      },
    },
  }
}

function makeCleanState(mode: ThemeMode = "light"): ThemeEditorState {
  return presetToState(flagshipThemePresets.clean, mode)
}

describe("Flagship Presets Guardrails calibration & WeakMap caching", () => {
  const EXPECTED_WEIGHTS: Record<(typeof FLAGSHIP_PRESET_IDS)[number], number> =
    {
      editorial: 1.0,
      clean: 1.5,
      cockpit: 1.5,
      classic: 3.5,
      luminous: 4.0,
      tactile: 4.0,
      ink: 4.0,
      nova: 1.0,
      vega: 2.0,
      maia: 2.0,
      lyra: 1.0,
      mira: 1.0,
      luma: 2.0,
      sera: 1.0,
      rhea: 2.0,
    }

  it("grades all 15 Flagship Presets in 1.0 <= W <= 4.0 with 0 blocking issues and 0 contradictions", () => {
    for (const id of FLAGSHIP_PRESET_IDS) {
      const preset = flagshipThemePresets[id]
      for (const mode of ["light", "dark"] as const satisfies ThemeMode[]) {
        const state = presetToState(preset, mode)
        const report = evaluateGuardrails(state, mode)

        expect(report.visualWeight.total, `${id} ${mode} W`).toBe(
          EXPECTED_WEIGHTS[id]
        )
        expect(report.visualWeight.zone, `${id} ${mode} zone`).toBe(
          "sweet-spot"
        )
        expect(report.visualWeight.localSunkenTotal).toBe(
          Number((EXPECTED_WEIGHTS[id] + 1).toFixed(2))
        )
        expect(
          report.summary.physicsErrorCount,
          `${id} ${mode} physics errors: ${report.physicsFindings.map((f) => f.id).join(", ")}`
        ).toBe(0)
        expect(
          report.summary.blockingCount,
          `${id} ${mode} blockingCount`
        ).toBe(0)
        expect(report.canHarmonize, `${id} ${mode} canHarmonize`).toBe(false)
        expect(harmonizeTheme(state, mode)).toBe(state)
      }
    }
  })

  it("memoizes GuardrailsReport per (themeState, mode) via WeakMap with zero JSON.stringify calls", () => {
    const state = makeCleanState("light")
    const stringifySpy = vi.spyOn(JSON, "stringify")
    try {
      const first = evaluateGuardrails(state, "light")
      const second = evaluateGuardrails(state, "light")
      const dark = evaluateGuardrails(state, "dark")

      expect(second).toBe(first)
      expect(dark).not.toBe(first)
      expect(stringifySpy).not.toHaveBeenCalled()
    } finally {
      stringifySpy.mockRestore()
    }
  })
})

describe("Law 1 — Figure-Ground separation", () => {
  it("flags law-1-separation when card merges invisibly into background with no border, shadow, or glass", () => {
    const base = makeCleanState("light")
    const flatMerged: ThemeEditorState = {
      ...base,
      axes: { ...base.axes, finish: "flat", framing: "unified" },
      overrides: {
        borderWidth: "0px",
        borderStyle: "solid",
        elevation: "none",
      },
      styles: {
        ...base.styles,
        light: {
          ...base.styles.light,
          background: "#ffffff",
          card: "#ffffff",
          border: "#ffffff",
        },
      },
    }

    const report = evaluateGuardrails(flatMerged, "light")
    expect(
      report.physicsFindings.some((f) => f.id === "law-1-separation")
    ).toBe(true)
    expect(report.summary.physicsErrorCount).toBeGreaterThanOrEqual(1)
    expect(report.summary.blockingCount).toBeGreaterThanOrEqual(1)

    // Open framing exempts card separation cleanly.
    const openReport = evaluateGuardrails(
      { ...flatMerged, axes: { ...flatMerged.axes, framing: "open" } },
      "light"
    )
    expect(
      openReport.physicsFindings.some((f) => f.id === "law-1-separation")
    ).toBe(false)
  })

  it("emits non-blocking law-1-well-separation advisory when muted disappears inside --surface-well", () => {
    const base = makeCleanState("light")
    // Light well is 94% background + 6% foreground; match muted to well with invisible border.
    const wellBlend: ThemeEditorState = {
      ...base,
      overrides: {
        ...base.overrides,
        borderWidth: "0px",
        borderStyle: "solid",
      },
      styles: {
        ...base.styles,
        light: {
          ...base.styles.light,
          background: "oklch(0.985 0 0)",
          foreground: "oklch(0.2 0 0)",
          muted: "oklch(0.938 0 0)",
          border: "oklch(0.938 0 0)",
        },
      },
    }
    const report = evaluateGuardrails(wellBlend, "light")
    const wellFinding = report.physicsFindings.find(
      (f) => f.id === "law-1-well-separation"
    )
    expect(wellFinding?.severity).toBe("warn")
  })
})

describe("Law 2 — Lighting unity, 6 hard contradictions, and Norman Anti-False-Signifier", () => {
  it("flags law-2-hard-glass on frosted/liquid-glass combined with hard elevation or oblique light", () => {
    const base = makeCleanState("light")
    const hardGlass: ThemeEditorState = {
      ...base,
      overrides: { material: "frosted", elevation: "hard" },
    }
    expect(
      evaluateGuardrails(hardGlass, "light").physicsFindings.some(
        (f) => f.id === "law-2-hard-glass"
      )
    ).toBe(true)

    const obliqueGlass: ThemeEditorState = {
      ...base,
      overrides: { material: "liquid-glass", lightAngle: "top-left" },
    }
    expect(
      evaluateGuardrails(obliqueGlass, "light").physicsFindings.some(
        (f) => f.id === "law-2-hard-glass"
      )
    ).toBe(true)
  })

  it("flags law-2-sunken-portal when overlays family override attempts an inset shadow or sunken depth", () => {
    const base = makeCleanState("light")
    const sunkenOverlay: ThemeEditorState = {
      ...base,
      familyOverrides: {
        overlays: { shadow: "inset 0 2px 4px oklch(0 0 0 / 0.4)" },
      },
    }
    expect(
      evaluateGuardrails(sunkenOverlay, "light").physicsFindings.some(
        (f) => f.id === "law-2-sunken-portal"
      )
    ).toBe(true)
  })

  it("flags law-2-pillow-conflict when pillow contour is combined with flat finish", () => {
    const base = makeCleanState("light")
    const pillowFlat: ThemeEditorState = {
      ...base,
      axes: { ...base.axes, finish: "flat" },
      overrides: { surfaceContour: "pillow" },
    }
    expect(
      evaluateGuardrails(pillowFlat, "light").physicsFindings.some(
        (f) => f.id === "law-2-pillow-conflict"
      )
    ).toBe(true)
  })

  it("flags law-2-angle-desync on bottom-lit shadows or shadow vectors misaligned with bevel/specular light angle", () => {
    const base = makeCleanState("light")
    const bottomLit: ThemeEditorState = {
      ...base,
      styles: {
        ...base.styles,
        light: { ...base.styles.light, "shadow-offset-y": "-4px" },
      },
    }
    expect(
      evaluateGuardrails(bottomLit, "light").physicsFindings.some(
        (f) => f.id === "law-2-angle-desync"
      )
    ).toBe(true)

    const desyncedAngle: ThemeEditorState = {
      ...base,
      overrides: { specularRim: "subtle", lightAngle: "overhead" },
      styles: {
        ...base.styles,
        light: {
          ...base.styles.light,
          "shadow-offset-x": "6px",
          "shadow-offset-y": "1px",
        },
      },
    }
    expect(
      evaluateGuardrails(desyncedAngle, "light").physicsFindings.some(
        (f) => f.id === "law-2-angle-desync"
      )
    ).toBe(true)
  })

  it("flags law-2-glass-on-glass when translucent cards.bg sits inside translucent global material", () => {
    const luminous = presetToState(flagshipThemePresets.luminous, "light")
    // Default Luminous nested keeps inner card opaque -> 0 errors.
    expect(
      evaluateGuardrails(luminous, "light").physicsFindings.some(
        (f) => f.id === "law-2-glass-on-glass"
      )
    ).toBe(false)

    // Translucent inner card override triggers glass-on-glass!
    const doubleGlass: ThemeEditorState = {
      ...luminous,
      familyOverrides: {
        cards: { bg: "oklch(1 0 0 / 0.55)" },
      },
    }
    expect(
      evaluateGuardrails(doubleGlass, "light").physicsFindings.some(
        (f) => f.id === "law-2-glass-on-glass"
      )
    ).toBe(true)
  })

  it("flags law-2-sunken-graphic when graphic finish or hard elevation combines with sunken cavity overrides", () => {
    const ink = presetToState(flagshipThemePresets.ink, "light")
    const sunkenGraphic: ThemeEditorState = {
      ...ink,
      familyOverrides: {
        cards: { shadow: "inset 0 2px 4px oklch(0 0 0 / 0.4)" },
      },
    }
    expect(
      evaluateGuardrails(sunkenGraphic, "light").physicsFindings.some(
        (f) => f.id === "law-2-sunken-graphic"
      )
    ).toBe(true)
  })

  it("flags law-2-false-signifier when a passive container family carries bevel or press-depress overrides", () => {
    const base = makeCleanState("light")
    const falseSignifier: ThemeEditorState = {
      ...base,
      familyOverrides: {
        cards: {
          controlBevel: "press",
        } as unknown as ThemeEditorState["familyOverrides"]["cards"],
      },
    }
    expect(
      evaluateGuardrails(falseSignifier, "light").physicsFindings.some(
        (f) => f.id === "law-2-false-signifier"
      )
    ).toBe(true)
  })
})

describe("Law 3 — Concentric geometry", () => {
  it("flags law-3-radius-inversion (error), law-3-zero-guard (warn), law-3-concentric-drift (warn), and law-3-textarea-pill (warn)", () => {
    const base = makeCleanState("light")

    const inverted: ThemeEditorState = {
      ...base,
      overrides: { radiusOuterPx: 8, radiusInnerPx: 14 },
    }
    const invFinding = evaluateGuardrails(
      inverted,
      "light"
    ).physicsFindings.find((f) => f.id === "law-3-radius-inversion")
    expect(invFinding?.severity).toBe("error")

    const zeroGuard: ThemeEditorState = {
      ...base,
      overrides: { radiusOuterPx: 0, radiusInnerPx: 6 },
    }
    expect(
      evaluateGuardrails(zeroGuard, "light").physicsFindings.some(
        (f) => f.id === "law-3-zero-guard"
      )
    ).toBe(true)

    const drift: ThemeEditorState = {
      ...base,
      overrides: {
        radiusOuterPx: 24,
        radiusInnerPx: 10,
        radiusMode: "concentric",
      },
    }
    expect(
      evaluateGuardrails(drift, "light").physicsFindings.some(
        (f) => f.id === "law-3-concentric-drift"
      )
    ).toBe(true)

    const textareaPill: ThemeEditorState = {
      ...base,
      axes: { ...base.axes, controlShape: "pill" },
      familyOverrides: { fields: { radius: "24px" } },
    }
    expect(
      evaluateGuardrails(textareaPill, "light").physicsFindings.some(
        (f) => f.id === "law-3-textarea-pill"
      )
    ).toBe(true)
  })
})

describe("Law 4 — Dark elevation, chroma clamp, anti-halation, yellow ink, black floor", () => {
  it("flags law-4-dark-elevation on dark shadow-only separation below L=0.16", () => {
    const base = makeCleanState("dark")
    const darkShadowOnly: ThemeEditorState = {
      ...base,
      axes: { ...base.axes, finish: "flat" },
      overrides: {
        darkElevation: "shadow",
        specularRim: "off",
        borderWidth: "0px",
        borderStyle: "solid",
        elevation: "soft",
      },
      styles: {
        ...base.styles,
        dark: {
          ...base.styles.dark,
          background: "oklch(0.11 0 0)",
          card: "oklch(0.12 0 0)",
          border: "oklch(0.11 0 0)",
        },
      },
    }
    const findings = evaluateGuardrails(darkShadowOnly, "dark").physicsFindings
    expect(findings.some((f) => f.id === "law-4-dark-elevation")).toBe(true)
  })

  it("flags law-4-anti-halation, law-4-chroma-clamp (advisory), and law-4-yellow-ink (error)", () => {
    const base = makeCleanState("dark")
    const harshDark: ThemeEditorState = {
      ...base,
      styles: {
        ...base.styles,
        dark: {
          ...base.styles.dark,
          background: "#000000",
          foreground: "#ffffff",
          primary: "#ff0000",
        },
      },
    }
    const darkFindings = evaluateGuardrails(harshDark, "dark").physicsFindings
    expect(
      darkFindings.find((f) => f.id === "law-4-anti-halation")?.severity
    ).toBe("warn")
    expect(
      darkFindings.find((f) => f.id === "law-4-chroma-clamp")?.severity
    ).toBe("warn")

    const yellowLight: ThemeEditorState = {
      ...makeCleanState("light"),
      styles: {
        ...makeCleanState("light").styles,
        light: {
          ...makeCleanState("light").styles.light,
          primary: "#ffde59",
          "primary-foreground": "#ffffff",
        },
      },
    }
    expect(
      evaluateGuardrails(yellowLight, "light").physicsFindings.find(
        (f) => f.id === "law-4-yellow-ink"
      )?.severity
    ).toBe("error")

    // High-contrast dark ink (e.g. roast brown L=0.28, ~9:1 AAA) on warm ochre
    // yellow must NOT raise a false yellow-ink error.
    const ochreDarkInk: ThemeEditorState = {
      ...makeCleanState("light"),
      styles: {
        ...makeCleanState("light").styles,
        light: {
          ...makeCleanState("light").styles.light,
          accent: "oklch(0.86 0.1 85)",
          "accent-foreground": "oklch(0.28 0.05 55)",
        },
      },
    }
    expect(
      evaluateGuardrails(ochreDarkInk, "light").physicsFindings.some(
        (f) => f.id === "law-4-yellow-ink"
      )
    ).toBe(false)
  })
})

describe("Visual Weight Budget (W) & deterministic 2-phase idempotent harmonizeTheme", () => {
  it("reports W > 4.5 as a non-blocking advisory nudge (never increments blockingCount)", () => {
    const base = makeCleanState("light")
    const heavy: ThemeEditorState = {
      ...base,
      overrides: {
        borderWidth: "1px",
        borderStyle: "solid",
        elevation: "diffused",
        controlBevel: "press",
        specularRim: "crisp",
        material: "frosted",
      },
    }
    // W = 1.0 + 1.5 + 0 + 1.5 + 1.5 + 1.0 = 6.5
    const report = evaluateGuardrails(heavy, "light")
    expect(report.visualWeight.total).toBe(6.5)
    expect(report.visualWeight.zone).toBe("overload")
    expect(
      report.physicsFindings.some((f) => f.id === "visual-weight-overload")
    ).toBe(true)
    expect(report.summary.blockingCount).toBe(0)
    expect(report.summary.status).toBe("warn")
    expect(report.canHarmonize).toBe(true)
  })

  it("converts worst-case contradictory theme (W = 11.0) to W <= 4.0 with 0 contradictions in 1 pass and is strictly idempotent", () => {
    const base = makeCleanState("light")
    const worstCase: ThemeEditorState = {
      ...base,
      axes: {
        ...base.axes,
        finish: "graphic",
        contrastLevel: "high",
        framing: "unified",
      },
      overrides: {
        borderWidth: "2px",
        borderStyle: "solid",
        elevation: "hard",
        surfaceContour: "pillow",
        controlBevel: "press",
        specularRim: "crisp",
        material: "liquid-glass",
        lightAngle: "top-left",
        radiusOuterPx: 8,
        radiusInnerPx: 18,
      },
      familyOverrides: {
        overlays: { shadow: "inset 0 2px 4px oklch(0 0 0 / 0.5)" },
        cards: {
          bg: "oklch(1 0 0 / 0.5)",
          shadow: "inset 0 2px 4px oklch(0 0 0 / 0.5)",
          controlBevel: "press",
        } as unknown as ThemeEditorState["familyOverrides"]["cards"],
      },
      styles: {
        ...base.styles,
        light: {
          ...base.styles.light,
          "shadow-offset-x": "0px",
          "shadow-offset-y": "-4px",
        },
        dark: {
          ...base.styles.dark,
          "shadow-offset-x": "0px",
          "shadow-offset-y": "-4px",
        },
      },
    }

    const beforeWeight = computeVisualWeight(worstCase)
    expect(beforeWeight.total).toBe(11.0)
    const beforeReport = evaluateGuardrails(worstCase, "light")
    expect(beforeReport.summary.physicsErrorCount).toBeGreaterThanOrEqual(5)

    // Pass 1: converges in 1 pass to W <= 4.0 and 0 contradictions.
    const harmonized = harmonizeTheme(worstCase, "light")
    const afterReport = evaluateGuardrails(harmonized, "light")
    expect(afterReport.visualWeight.total).toBeLessThanOrEqual(4.0)
    expect(
      afterReport.physicsFindings
        .filter((f) => f.severity === "error")
        .map((f) => f.id)
    ).toEqual([])
    expect(afterReport.summary.physicsErrorCount).toBe(0)

    // Pass 2: strictly idempotent (identical reference!).
    expect(harmonizeTheme(harmonized, "light")).toBe(harmonized)
  })

  it("commits Harmonize via applyHarmonizePatch in 1 undo entry and reverts cleanly with one undo", () => {
    useEditorStore.setState(useEditorStore.getInitialState(), true)
    const store = useEditorStore.getState()
    store.applyThemePreset("clean")
    store.setExpertOverride("material", "liquid-glass")
    store.setExpertOverride("elevation", "hard")
    store.setExpertOverride("surfaceContour", "pillow")
    store.setExpertOverride("controlBevel", "press")
    store.setExpertOverride("specularRim", "crisp")

    const beforeState = useEditorStore.getState().themeState
    const historyLenBefore = useEditorStore.getState().history.length
    const patch = computeHarmonizePatch(beforeState, "light")
    expect(patch).not.toBeNull()

    useEditorStore.getState().applyHarmonizePatch(patch!)
    const afterStore = useEditorStore.getState()
    expect(afterStore.history.length).toBe(historyLenBefore + 1)

    const report = evaluateGuardrails(afterStore.themeState, "light")
    expect(report.summary.physicsErrorCount).toBe(0)
    expect(report.visualWeight.total).toBeLessThanOrEqual(4.0)

    // One undo restores the exact pre-Harmonize state.
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().themeState).toEqual(beforeState)
  })

  it("commits Auto-Fix and Fix All patches via applyHarmonizePatch in 1 undo entry", () => {
    useEditorStore.setState(useEditorStore.getInitialState(), true)
    const store = useEditorStore.getState()
    store.applyThemePreset("clean")
    store.updateModeStyle("primary", "#ffffff")
    store.updateModeStyle("primary-foreground", "#ffffff")
    store.updateModeStyle("muted-foreground", "oklch(0.75 0 0)")

    const brokenState = useEditorStore.getState().themeState
    const primaryPair = CONTRAST_PAIR_CATALOG.find(
      (p) => p.id === "primary-fg/primary"
    )!
    const singlePatch = computeSingleContrastFixPatch(
      primaryPair,
      brokenState,
      "light"
    )
    expect(singlePatch).not.toBeNull()

    const fixAllPatch = computeContrastFixAllPatch(brokenState, "light")
    expect(fixAllPatch).not.toBeNull()

    const historyBefore = useEditorStore.getState().history.length
    useEditorStore.getState().applyHarmonizePatch(fixAllPatch!)
    expect(useEditorStore.getState().history).toHaveLength(historyBefore + 1)

    const fixedReport = evaluateGuardrails(
      useEditorStore.getState().themeState,
      "light"
    )
    expect(fixedReport.summary.textFailCount).toBe(0)
    expect(fixedReport.summary.nonTextFailCount).toBe(0)

    useEditorStore.getState().undo()
    expect(useEditorStore.getState().themeState).toEqual(brokenState)
  })
})
