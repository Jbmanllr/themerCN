// @vitest-environment happy-dom
// Guardrails engine tests: verifies all 4 Physical Laws, Norman
// Anti-False-Signifier rule, Visual Weight Budget (`W`), Flagship Preset
// calibration (1.0 <= W <= 4.0, 0 contradictions), WeakMap memoization with 0
// JSON.stringify calls, worst-case W=11.0 -> W<=4.0 1-pass Harmonize
// convergence, strict idempotency, and single-Undo applyHarmonizePatch.
import { describe, expect, it, vi } from "vitest"

import { DEFAULT_CUSTOM_SHADOW_SCALE } from "../config/defaults"
import { FLAGSHIP_PRESET_IDS } from "../config/flagship-presets"
import { resolvePreset } from "../config/presets"
import { useEditorStore } from "../stores/editor-store"
import type { ThemeMode, ThemeState } from "../types"
import { FRAMING_RECIPES } from "../types/design-axes"
import {
  computeContrastFixAllPatch,
  computeHarmonizePatch,
  computeHarmonizePreview,
  computeSingleContrastFixPatch,
  computeVisualWeight,
  evaluateGuardrails,
  harmonizeTheme,
} from "./guardrails"
import { CONTRAST_PAIR_CATALOG } from "./contrast-checker"

function presetToState(
  presetId: string,
  mode: ThemeMode = "light"
): ThemeState {
  return {
    currentMode: mode,
    presetId,
    ...resolvePreset(presetId),
  }
}

function makeCleanState(mode: ThemeMode = "light"): ThemeState {
  return presetToState("clean", mode)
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
      for (const mode of ["light", "dark"] as const satisfies ThemeMode[]) {
        const state = presetToState(id, mode)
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
    const flatMerged: ThemeState = {
      ...base,
      framing: { ...base.framing, ...FRAMING_RECIPES.unified },
      finish: {
        ...base.finish,
        profile: "flat",
        borderWidth: "0px",
        borderStyle: "solid",
        elevation: "none",
      },
      color: {
        ...base.color,
        light: {
          ...base.color.light,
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
    expect(report.summary.blockingCount).toBe(0)
    expect(report.summary.status).toBe("warn")

    // Open framing exempts card separation cleanly.
    const openReport = evaluateGuardrails(
      {
        ...flatMerged,
        framing: { ...flatMerged.framing, ...FRAMING_RECIPES.open },
      },
      "light"
    )
    expect(
      openReport.physicsFindings.some((f) => f.id === "law-1-separation")
    ).toBe(false)
  })

  it("emits non-blocking law-1-well-separation advisory when muted disappears inside --surface-well", () => {
    const base = makeCleanState("light")
    // Light well is 94% background + 6% foreground; match muted to well with invisible border.
    const wellBlend: ThemeState = {
      ...base,
      finish: {
        ...base.finish,
        borderWidth: "0px",
        borderStyle: "solid",
      },
      color: {
        ...base.color,
        light: {
          ...base.color.light,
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
    const hardGlass: ThemeState = {
      ...base,
      finish: { ...base.finish, material: "frosted", elevation: "hard" },
    }
    expect(
      evaluateGuardrails(hardGlass, "light").physicsFindings.some(
        (f) => f.id === "law-2-hard-glass"
      )
    ).toBe(true)

    const obliqueGlass: ThemeState = {
      ...base,
      finish: {
        ...base.finish,
        material: "liquid-glass",
        lightAngle: "top-left",
      },
    }
    expect(
      evaluateGuardrails(obliqueGlass, "light").physicsFindings.some(
        (f) => f.id === "law-2-hard-glass"
      )
    ).toBe(true)
  })

  it("flags law-2-sunken-portal when overlays family override attempts an inset shadow or sunken depth", () => {
    const base = makeCleanState("light")
    const sunkenOverlay: ThemeState = {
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
    const pillowFlat: ThemeState = {
      ...base,
      finish: { ...base.finish, profile: "flat", surfaceContour: "pillow" },
    }
    expect(
      evaluateGuardrails(pillowFlat, "light").physicsFindings.some(
        (f) => f.id === "law-2-pillow-conflict"
      )
    ).toBe(true)
  })

  it("flags law-2-angle-desync on bottom-lit shadows or shadow vectors misaligned with bevel/specular light angle", () => {
    const base = makeCleanState("light")
    const bottomLit: ThemeState = {
      ...base,
      finish: {
        ...base.finish,
        shadows: {
          ...(base.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE),
          offsetY: "-4px",
        },
      },
    }
    expect(
      evaluateGuardrails(bottomLit, "light").physicsFindings.some(
        (f) => f.id === "law-2-angle-desync"
      )
    ).toBe(true)

    const desyncedAngle: ThemeState = {
      ...base,
      finish: {
        ...base.finish,
        specularRim: "subtle",
        lightAngle: "overhead",
        shadows: {
          ...(base.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE),
          offsetX: "6px",
          offsetY: "1px",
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
    const luminous = presetToState("luminous", "light")
    // Default Luminous nested keeps inner card opaque -> 0 errors.
    expect(
      evaluateGuardrails(luminous, "light").physicsFindings.some(
        (f) => f.id === "law-2-glass-on-glass"
      )
    ).toBe(false)

    // Translucent inner card override triggers glass-on-glass!
    const doubleGlass: ThemeState = {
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
    const ink = presetToState("ink", "light")
    const sunkenGraphic: ThemeState = {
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
    const falseSignifier: ThemeState = {
      ...base,
      familyOverrides: {
        cards: {
          controlBevel: "press",
        } as unknown as ThemeState["familyOverrides"]["cards"],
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

    const inverted: ThemeState = {
      ...base,
      framing: { ...base.framing, radiusOuterPx: 8, radiusInnerPx: 14 },
    }
    const invFinding = evaluateGuardrails(
      inverted,
      "light"
    ).physicsFindings.find((f) => f.id === "law-3-radius-inversion")
    expect(invFinding?.severity).toBe("error")

    const zeroGuard: ThemeState = {
      ...base,
      framing: { ...base.framing, radiusOuterPx: 0, radiusInnerPx: 6 },
    }
    expect(
      evaluateGuardrails(zeroGuard, "light").physicsFindings.some(
        (f) => f.id === "law-3-zero-guard"
      )
    ).toBe(true)

    const drift: ThemeState = {
      ...base,
      framing: {
        ...base.framing,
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

    const textareaPill: ThemeState = {
      ...base,
      framing: { ...base.framing, controlShape: "pill" },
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
    const darkShadowOnly: ThemeState = {
      ...base,
      finish: {
        ...base.finish,
        profile: "flat",
        darkElevation: "shadow",
        specularRim: "off",
        borderWidth: "0px",
        borderStyle: "solid",
        elevation: "soft",
      },
      color: {
        ...base.color,
        dark: {
          ...base.color.dark,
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
    const harshDark: ThemeState = {
      ...base,
      color: {
        ...base.color,
        dark: {
          ...base.color.dark,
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

    const yellowLight: ThemeState = {
      ...makeCleanState("light"),
      color: {
        ...makeCleanState("light").color,
        light: {
          ...makeCleanState("light").color.light,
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
    const ochreDarkInk: ThemeState = {
      ...makeCleanState("light"),
      color: {
        ...makeCleanState("light").color,
        light: {
          ...makeCleanState("light").color.light,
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
    const heavy: ThemeState = {
      ...base,
      finish: {
        ...base.finish,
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
    const worstCase: ThemeState = {
      ...base,
      color: {
        ...base.color,
        contrastLevel: "high",
      },
      framing: {
        ...base.framing,
        ...FRAMING_RECIPES.unified,
        radiusOuterPx: 8,
        radiusInnerPx: 18,
      },
      finish: {
        ...base.finish,
        profile: "graphic",
        borderWidth: "2px",
        borderStyle: "solid",
        elevation: "hard",
        surfaceContour: "pillow",
        controlBevel: "press",
        specularRim: "crisp",
        material: "liquid-glass",
        lightAngle: "top-left",
        shadows: {
          ...(base.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE),
          offsetX: "0px",
          offsetY: "-4px",
        },
      },
      familyOverrides: {
        overlays: { shadow: "inset 0 2px 4px oklch(0 0 0 / 0.5)" },
        cards: {
          bg: "oklch(1 0 0 / 0.5)",
          shadow: "inset 0 2px 4px oklch(0 0 0 / 0.5)",
          controlBevel: "press",
        } as unknown as ThemeState["familyOverrides"]["cards"],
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
    store.updateFinish({
      material: "liquid-glass",
      elevation: "hard",
      surfaceContour: "pillow",
      controlBevel: "press",
      specularRim: "crisp",
    })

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
    store.updateColor("primary", "#ffffff")
    store.updateColor("primary-foreground", "#ffffff")
    store.updateColor("muted-foreground", "oklch(0.75 0 0)")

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

  it("computeHarmonizePreview builds previewState, explicit before -> after diffs, and weightBefore -> weightAfter without mutating state", () => {
    const base = makeCleanState("light")
    expect(computeHarmonizePreview(base, "light")).toBeNull()

    const broken: ThemeState = {
      ...base,
      finish: {
        ...base.finish,
        material: "liquid-glass",
        elevation: "hard",
        controlBevel: "press",
        specularRim: "crisp",
        shadows: {
          ...(base.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE),
          offsetX: "0px",
          offsetY: "-4px",
        },
      },
    }

    const preview = computeHarmonizePreview(broken, "light")
    expect(preview).not.toBeNull()
    expect(preview!.weightBefore).toBeGreaterThan(4.5)
    expect(preview!.weightAfter).toBeLessThanOrEqual(4.0)
    expect(preview!.diffs.length).toBeGreaterThanOrEqual(2)
    expect(
      preview!.diffs.every(
        (item) =>
          item.label.length > 0 &&
          item.before.length > 0 &&
          item.after.length > 0 &&
          item.before !== item.after
      )
    ).toBe(true)
    expect(
      evaluateGuardrails(preview!.previewState, "light").summary
        .physicsErrorCount
    ).toBe(0)
  })

  it("harmonizes Law 1 light separation, Law 4 yellow-ink, Law 2 family/angle conflicts, and Law 3 cards.innerRadius with complete preview diffs", () => {
    const base = makeCleanState("light")
    const broken: ThemeState = {
      ...base,
      framing: {
        ...base.framing,
        ...FRAMING_RECIPES.unified,
        radiusOuterPx: 8,
        radiusInnerPx: 16,
      },
      color: {
        ...base.color,
        light: {
          ...base.color.light,
          background: "#ffffff",
          card: "#ffffff",
          border: "#ffffff",
          primary: "#ffde59",
          "primary-foreground": "#ffffff",
        },
      },
      finish: {
        ...base.finish,
        profile: "flat",
        material: "frosted",
        elevation: "hard",
        elevationStrengthPct: 160,
        elevationDepthPx: 12,
        lightAngle: "top-left",
        lightAngleDeg: 15,
        borderWidth: "0px",
        borderStyle: "solid",
        shadows: {
          ...(base.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE),
          offsetX: "4px",
          offsetY: "-4px",
        },
      },
      familyOverrides: {
        overlays: {
          depth: "sunken",
          shadow: {
            light: "inset 0 2px 4px #000",
            dark: "inset 0 2px 4px #000",
          },
        } as unknown as ThemeState["familyOverrides"]["overlays"],
        cards: {
          radius: "12px",
          innerRadius: "24px",
          material: "frosted",
          depth: "sunken",
          bg: { light: "oklch(1 0 0 / 0.5)", dark: "oklch(0 0 0 / 0.5)" },
        } as unknown as ThemeState["familyOverrides"]["cards"],
      },
    }

    const preview = computeHarmonizePreview(broken, "light")
    expect(preview).not.toBeNull()
    const next = preview!.previewState

    // Law 4 yellow-ink fixed light primary-foreground color.
    expect(next.color.light["primary-foreground"]).not.toBe("#ffffff")
    // Law 2 + Law 3 cleared invalid family keys while preserving valid cards.radius.
    expect(next.familyOverrides.overlays).toBeUndefined()
    expect(next.familyOverrides.cards?.radius).toBe("12px")
    expect(next.familyOverrides.cards?.innerRadius).toBeUndefined()
    expect(next.framing.radiusInnerPx).toBeUndefined()
    expect(next.finish.lightAngleDeg).toBeUndefined()
    expect(next.finish.shadows?.offsetX).toBe("0px")

    // Diffs report color, framing, finish, full family removal, and partial family removal.
    const labels = preview!.diffs.map((d) => d.label)
    expect(labels.some((l) => l.startsWith("Light --"))).toBe(true)
    expect(labels).toContain("Inner radius (px)")
    expect(labels.some((l) => l.startsWith("overlays."))).toBe(true)
    expect(labels).toContain("cards.innerRadius")

    const afterReport = evaluateGuardrails(next, "light")
    expect(afterReport.summary.physicsErrorCount).toBe(0)
    expect(harmonizeTheme(next, "light")).toBe(next)

    // Law 1 opaque flat merged card: enables hairline-ring and nudges invisible light --border.
    const flatMerged: ThemeState = {
      ...base,
      framing: { ...base.framing, ...FRAMING_RECIPES.unified },
      color: {
        ...base.color,
        light: {
          ...base.color.light,
          background: "#ffffff",
          card: "#ffffff",
          border: "#ffffff",
        },
      },
      finish: {
        ...base.finish,
        profile: "flat",
        borderWidth: "0px",
        borderStyle: "solid",
        elevation: "none",
      },
    }
    const sepHarmonized = harmonizeTheme(flatMerged, "light")
    expect(sepHarmonized.finish.borderStyle).toBe("hairline-ring")
    expect(sepHarmonized.color.light.border).not.toBe("#ffffff")
    expect(
      evaluateGuardrails(sepHarmonized, "light").summary.physicsErrorCount
    ).toBe(0)
  })

  it("harmonizes Law 4 dark elevation and trims Phase 2 bevel and heavy border when W remains above 4.0", () => {
    const base = makeCleanState("dark")
    const darkBroken: ThemeState = {
      ...base,
      framing: { ...base.framing, ...FRAMING_RECIPES.unified },
      color: {
        ...base.color,
        dark: {
          ...base.color.dark,
          background: "oklch(0.11 0 0)",
          card: "oklch(0.12 0 0)",
          border: "oklch(0.11 0 0)",
          primary: "#ffde59",
          "primary-foreground": "#ffffff",
        },
      },
      finish: {
        ...base.finish,
        profile: "flat",
        darkElevation: "shadow",
        specularRim: "off",
        borderWidth: "0px",
        borderStyle: "solid",
        elevation: "soft",
      },
    }

    const darkPreview = computeHarmonizePreview(darkBroken, "dark")
    expect(darkPreview).not.toBeNull()
    expect(darkPreview!.previewState.finish.darkElevation).toBe("border-rim")
    expect(darkPreview!.previewState.finish.specularRim).toBe("subtle")
    expect(darkPreview!.previewState.color.dark.border).not.toBe(
      "oklch(0.11 0 0)"
    )
    expect(darkPreview!.diffs.some((d) => d.label.startsWith("Dark --"))).toBe(
      true
    )
    expect(
      evaluateGuardrails(darkPreview!.previewState, "dark").summary
        .physicsErrorCount
    ).toBe(0)

    // Phase 2 heavy border + bevel + glass + specular kept for separation -> trims bevel to "none" and borderWidth to "1px".
    const heavyBorderLight: ThemeState = {
      ...makeCleanState("light"),
      color: {
        ...makeCleanState("light").color,
        contrastLevel: "high",
        light: {
          ...makeCleanState("light").color.light,
          background: "#ffffff",
          card: "#ffffff",
          border: "#ffffff",
        },
      },
      finish: {
        ...makeCleanState("light").finish,
        borderWidth: "4px",
        borderStyle: "solid",
        borderOpacityPct: 90,
        elevation: "hard",
        elevationStrengthPct: 180,
        elevationDepthPx: 14,
        surfaceContour: "pillow",
        contourStrengthPct: 80,
        controlBevel: "press",
        bevelDepthPct: 90,
        specularRim: "crisp",
        specularIntensityPct: 90,
        material: "liquid-glass",
        glassBlurPx: 24,
      },
    }
    const trimmed = harmonizeTheme(heavyBorderLight, "light")
    expect(computeVisualWeight(trimmed).total).toBeLessThanOrEqual(4.0)
    expect(evaluateGuardrails(trimmed, "light").summary.physicsErrorCount).toBe(
      0
    )
  })

  it("grades rendered colors under inverted-overlays & inverted-sidebar and routes Auto-Fix/Fix All & synced-sidebar fixes to the owning token/mode (S3-06)", () => {
    const base = makeCleanState("light")

    // 1. Light inverted-overlays renders dark popover/popover-foreground: 1:1 dark pair must fail in light mode!
    const invertedOverlays: ThemeState = {
      ...base,
      color: {
        ...base.color,
        regionPolarity: "inverted-overlays",
        light: {
          ...base.color.light,
          popover: "#ffffff",
          "popover-foreground": "#000000",
        },
        dark: {
          ...base.color.dark,
          popover: "#111111",
          "popover-foreground": "#111111",
        },
      },
    }
    const invReport = evaluateGuardrails(invertedOverlays, "light")
    const popResult = invReport.contrastResults.find(
      (r) => r.id === "popover-fg/popover"
    )!
    expect(popResult.passes).toBe(false)

    const popSpec = CONTRAST_PAIR_CATALOG.find(
      (p) => p.id === "popover-fg/popover"
    )!
    const popPatch = computeSingleContrastFixPatch(
      popSpec,
      invertedOverlays,
      "light"
    )
    expect(popPatch?.color?.dark?.["popover-foreground"]).toBeDefined()
    expect(popPatch?.color?.light?.["popover-foreground"]).toBeUndefined()

    useEditorStore.setState(useEditorStore.getInitialState(), true)
    useEditorStore.getState().applyThemeSnapshot(invertedOverlays)
    useEditorStore.getState().applyHarmonizePatch(popPatch!)
    const afterPop = evaluateGuardrails(
      useEditorStore.getState().themeState,
      "light"
    )
    expect(
      afterPop.contrastResults.find((r) => r.id === "popover-fg/popover")
        ?.passes
    ).toBe(true)

    // 2. synced-sidebar Auto-Fix & Law 4 yellow-ink Harmonize must unbind synced-sidebar and converge to 0 errors.
    const syncedBroken: ThemeState = {
      ...base,
      color: {
        ...base.color,
        regionPolarity: "synced-sidebar",
        light: {
          ...base.color.light,
          primary: "#ffde59",
          "primary-foreground": "#ffffff",
          "sidebar-primary": "#111111",
          "sidebar-primary-foreground": "#ffffff",
        },
      },
    }
    const syncedReport = evaluateGuardrails(syncedBroken, "light")
    expect(
      syncedReport.physicsFindings.some(
        (f) =>
          f.id === "law-4-yellow-ink" &&
          f.targetToken === "sidebar-primary-foreground"
      )
    ).toBe(true)

    const sidebarPrimaryPair = CONTRAST_PAIR_CATALOG.find(
      (p) => p.id === "sidebar-primary-fg/sidebar-primary"
    )!
    const syncedSingle = computeSingleContrastFixPatch(
      sidebarPrimaryPair,
      syncedBroken,
      "light"
    )
    expect(syncedSingle?.color?.regionPolarity).toBe("matched")
    useEditorStore.setState(useEditorStore.getInitialState(), true)
    useEditorStore.getState().applyThemeSnapshot(syncedBroken)
    useEditorStore.getState().applyHarmonizePatch(syncedSingle!)
    const afterSyncedSingle = useEditorStore.getState().themeState
    expect(afterSyncedSingle.color.regionPolarity).toBe("matched")
    expect(
      evaluateGuardrails(afterSyncedSingle, "light").contrastResults.find(
        (r) => r.id === "sidebar-primary-fg/sidebar-primary"
      )?.passes
    ).toBe(true)

    // Law 4 yellow-ink Harmonize under synced-sidebar must also clear sidebar-primary-foreground cleanly.
    const syncedHarmonized = harmonizeTheme(syncedBroken, "light")
    expect(
      evaluateGuardrails(syncedHarmonized, "light").summary.physicsErrorCount
    ).toBe(0)
  })

  it("preserves valid opposing-mode overrides and shadow offsets, omits spurious shadow diffs, converges nested framing, and aligns autoFixable flags (S3-10 / Neon #5)", () => {
    const base = makeCleanState("light")

    // 1. Opposing-mode preservation for overlays.shadow, cards.bg, cards.shadow, and mode-divergent finish.shadows.
    const modeDivergent: ThemeState = {
      ...base,
      finish: {
        ...base.finish,
        profile: "graphic",
        material: "frosted",
        elevation: "hard",
        shadows: {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          offsetX: "0px",
          offsetY: "4px",
          light: {
            ...DEFAULT_CUSTOM_SHADOW_SCALE.light,
            offsetX: "4px",
            offsetY: "-4px",
          },
          dark: {
            ...DEFAULT_CUSTOM_SHADOW_SCALE.dark,
            offsetX: "0px",
            offsetY: "6px",
          },
        },
      },
      familyOverrides: {
        overlays: {
          shadow: {
            light: "inset 0 2px 4px #000",
            dark: "0 4px 12px #000",
          },
        },
        cards: {
          bg: { light: "oklch(1 0 0 / 0.5)", dark: "#111111" },
          shadow: {
            light: "inset 0 2px 4px #000",
            dark: "0 2px 8px #000",
          },
        },
      },
    }
    const harmonizedDiv = harmonizeTheme(modeDivergent, "light")
    expect(harmonizedDiv.familyOverrides.overlays?.shadow).toEqual({
      dark: "0 4px 12px #000",
    })
    expect(harmonizedDiv.familyOverrides.cards?.bg).toEqual({
      dark: "#111111",
    })
    expect(harmonizedDiv.familyOverrides.cards?.shadow).toEqual({
      dark: "0 2px 8px #000",
    })
    expect(harmonizedDiv.finish.shadows?.dark.offsetY).toBe("6px")
    expect(
      evaluateGuardrails(harmonizedDiv, "light").summary.physicsErrorCount
    ).toBe(0)

    // 2. Unrelated Harmonize on shadow-bearing preset produces ZERO spurious Shadow offset diff.
    const shadowPreset: ThemeState = {
      ...base,
      framing: { ...base.framing, radiusOuterPx: 8, radiusInnerPx: 16 },
      finish: {
        ...base.finish,
        shadows: {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          offsetX: "0px",
          offsetY: "4px",
        },
      },
    }
    const shadowPreview = computeHarmonizePreview(shadowPreset, "light")
    expect(shadowPreview).not.toBeNull()
    expect(shadowPreview!.patch.finish?.shadows).toBeUndefined()
    expect(shadowPreview!.diffs.some((d) => d.label === "Shadow offset")).toBe(
      false
    )

    // 3. Nested framing where card === border === tray converges to 0 errors in 1 pass.
    const nestedBroken: ThemeState = {
      ...base,
      framing: { ...base.framing, ...FRAMING_RECIPES.nested },
      color: {
        ...base.color,
        light: {
          ...base.color.light,
          background: "#ffffff",
          foreground: "#111111",
          card: "oklch(0.935 0 0)",
          border: "oklch(0.935 0 0)",
        },
      },
      finish: {
        ...base.finish,
        profile: "flat",
        elevation: "none",
        borderWidth: "1px",
        borderStyle: "solid",
      },
    }
    expect(
      evaluateGuardrails(nestedBroken, "light").physicsFindings.some(
        (f) => f.id === "law-1-separation"
      )
    ).toBe(true)
    const nestedFixed = harmonizeTheme(nestedBroken, "light")
    expect(
      evaluateGuardrails(nestedFixed, "light").summary.physicsErrorCount
    ).toBe(0)
    expect(harmonizeTheme(nestedFixed, "light")).toBe(nestedFixed)

    // 4. law-4-chroma-clamp and visual-weight-underload report autoFixable: false (matching canHarmonize).
    const chromaBloom: ThemeState = {
      ...makeCleanState("dark"),
      color: {
        ...makeCleanState("dark").color,
        dark: {
          ...makeCleanState("dark").color.dark,
          background: "oklch(0.14 0 0)",
          primary: "#00ff00",
        },
      },
    }
    const chromaReport = evaluateGuardrails(chromaBloom, "dark")
    const chromaFinding = chromaReport.physicsFindings.find(
      (f) => f.id === "law-4-chroma-clamp"
    )
    expect(chromaFinding).toBeDefined()
    expect(chromaFinding!.autoFixable).toBe(false)

    const underload: ThemeState = {
      ...base,
      framing: { ...base.framing, ...FRAMING_RECIPES.unified },
      color: {
        ...base.color,
        light: {
          ...base.color.light,
          background: "#ffffff",
          card: "#ffffff",
          border: "#cccccc",
        },
      },
      finish: {
        ...base.finish,
        profile: "flat",
        elevation: "none",
        borderWidth: "0px",
        borderStyle: "solid",
      },
    }
    const underloadReport = evaluateGuardrails(underload, "light")
    const underloadFinding = underloadReport.physicsFindings.find(
      (f) => f.id === "visual-weight-underload"
    )
    expect(underloadFinding).toBeDefined()
    expect(underloadFinding!.autoFixable).toBe(false)
  })
})
