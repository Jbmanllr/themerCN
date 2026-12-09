// @vitest-environment happy-dom
// Behavioral contract tests for Ticket #263 (v2 5-domain ThemeState,
// 53-entry immutable Color Palette catalog, 50 legal 3-scale Framing tuples,
// conditional in-domain color.checkpoint, non-destructive synced-sidebar,
// OKLCH Brand Accent, pin preservation, composable ApplyScope, and transient
// previewThemeState).
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { EDITOR_STATE_VERSION, getStorageKeys } from "./constants"
import { defaultHSLAdjustments } from "./defaults"
import {
  BUILT_IN_PALETTE_IDS,
  getPaletteIds,
  getPaletteMeta,
  hasPalette,
  resolveBuiltInColorPalette,
  resolveColorPalette,
} from "./palettes"
import { configurePresets, getPresetIds, resolvePreset } from "./presets"
import { isOnPreset } from "../selectors/editor-selectors"
import { useEditorStore } from "../stores/editor-store"
import { hydrateThemerStores } from "../stores/hydrate"
import { useThemerUIStore } from "../stores/themer-ui-store"
import type { ThemePreset } from "../types"
import {
  APPLY_SCOPE_FULL,
  APPLY_SCOPE_SURFACE_ARCHITECTURE,
  APPLY_SCOPE_VISUAL_IDENTITY,
  FRAMING_RECIPES,
  LEGAL_FRAME_COMPOSITIONS,
  coerceFrameComposition,
  coerceFrameEnvelopeSwitch,
  formatFramingAttr,
  isValidFrameComposition,
  matchFramingRecipe,
  parseFramingAttr,
} from "../types/design-axes"
import { parseColorCached, wcagContrastRatio } from "../utils/contrast-checker"
import { deriveSurfaceProperties } from "../utils/derive-surface"
import { resolveEffectiveColor } from "../utils/effective-color"

beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
  configurePresets({})
  localStorage.clear()
})

afterEach(() => {
  configurePresets({})
  localStorage.clear()
})

describe("53-entry immutable Color Palette catalog", () => {
  it("pins 53 built-in palettes in immutable index order with deduplicated shadcn palettes", () => {
    expect(BUILT_IN_PALETTE_IDS).toHaveLength(53)
    expect(BUILT_IN_PALETTE_IDS[0]).toBe("default")
    expect(BUILT_IN_PALETTE_IDS.slice(1, 8)).toEqual([
      "clean",
      "classic",
      "editorial",
      "cockpit",
      "luminous",
      "tactile",
      "ink",
    ])
    expect(BUILT_IN_PALETTE_IDS[50]).toBe("shadcn-neutral")
    expect(BUILT_IN_PALETTE_IDS[51]).toBe("shadcn-elevated")
    expect(BUILT_IN_PALETTE_IDS[52]).toBe("sera")
    expect(new Set(BUILT_IN_PALETTE_IDS).size).toBe(53)

    for (const id of ["nova", "vega", "lyra", "mira"] as const) {
      expect(resolvePreset(id).color.paletteId).toBe("shadcn-neutral")
    }
    for (const id of ["maia", "luma", "rhea"] as const) {
      expect(resolvePreset(id).color.paletteId).toBe("shadcn-elevated")
    }
    expect(resolvePreset("sera").color.paletteId).toBe("sera")
  })

  it("registers Host palettes at runtime without shifting built-in indices", () => {
    const hostPreset: ThemePreset = {
      id: "acme-brand",
      label: "Acme Brand",
      color: {
        light: { primary: "oklch(0.52 0.18 250)" },
        dark: { primary: "oklch(0.72 0.15 250)" },
      },
    }
    configurePresets({ presets: [hostPreset] })
    expect(hasPalette("acme-brand")).toBe(true)
    expect(getPaletteMeta("acme-brand")?.category).toBe("host")
    expect(resolveColorPalette("acme-brand").light.primary).toBe(
      "oklch(0.52 0.18 250)"
    )
    expect(getPaletteIds()).toContain("acme-brand")
    expect(BUILT_IN_PALETTE_IDS).toHaveLength(53)
    expect(BUILT_IN_PALETTE_IDS[52]).toBe("sera")
  })

  it("isolates Host presets declaring custom tokens alongside a built-in paletteId without overwriting the built-in palette", () => {
    const cleanBefore = resolveColorPalette("clean")
    const cleanMetaBefore = getPaletteMeta("clean")

    const hostPreset: ThemePreset = {
      id: "acme",
      label: "Acme",
      color: {
        paletteId: "clean",
        light: { primary: "#e11d48" },
      },
    }
    configurePresets({ presets: [hostPreset] })

    // Built-in "clean" palette metadata and tokens stay completely untouched.
    expect(getPaletteMeta("clean")).toEqual(cleanMetaBefore)
    expect(resolveColorPalette("clean")).toEqual(cleanBefore)

    // Custom Host palette registers under preset.id ("acme") inheriting Clean's other 31 tokens.
    expect(hasPalette("acme")).toBe(true)
    expect(getPaletteMeta("acme")).toEqual({
      id: "acme",
      label: "Acme",
      category: "host",
    })
    const acmePalette = resolveColorPalette("acme")
    expect(acmePalette.paletteId).toBe("acme")
    expect(acmePalette.light.primary).toBe("#e11d48")
    expect(acmePalette.dark.primary).toBe("#e11d48")
    expect(acmePalette.light.background).toBe(cleanBefore.light.background)
    expect(acmePalette.dark.background).toBe(cleanBefore.dark.background)

    const acmePreset = resolvePreset("acme")
    expect(acmePreset.color.paletteId).toBe("acme")
    expect(acmePreset.color.light.primary).toBe("#e11d48")
    expect(acmePreset.color.light.background).toBe(cleanBefore.light.background)
    expect(acmePreset.color.dark.background).toBe(cleanBefore.dark.background)
  })

  it("exposes immutable resolveBuiltInColorPalette unaffected by Host overrides", () => {
    const stockDefault = resolveBuiltInColorPalette("default")
    const stockClean = resolveBuiltInColorPalette("clean")

    configurePresets({
      presets: [
        {
          id: "default",
          label: "Host Default",
          color: { light: { primary: "#ff0000" } },
        },
        {
          id: "clean",
          label: "Host Clean",
          color: { light: { primary: "#00ff00" } },
        },
      ],
    })

    // Live palette reflects Host overrides; built-in resolver stays stock.
    expect(resolveColorPalette("default").light.primary).toBe("#ff0000")
    expect(resolveColorPalette("clean").light.primary).toBe("#00ff00")
    expect(resolveBuiltInColorPalette("default")).toBe(stockDefault)
    expect(resolveBuiltInColorPalette("clean")).toBe(stockClean)
    expect(resolveBuiltInColorPalette("unknown-id")).toBe(stockDefault)
  })
})

describe("3-scale Framing 50 legal tuples & coercion", () => {
  it("defines exactly 50 unique legal compositions with the 8 recipes at indices 0..7", () => {
    expect(LEGAL_FRAME_COMPOSITIONS).toHaveLength(50)
    const keys = LEGAL_FRAME_COMPOSITIONS.map(formatFramingAttr)
    expect(new Set(keys).size).toBe(50)

    expect(keys.slice(0, 8)).toEqual([
      formatFramingAttr(FRAMING_RECIPES.unified),
      formatFramingAttr(FRAMING_RECIPES.nested),
      formatFramingAttr(FRAMING_RECIPES.segmented),
      formatFramingAttr(FRAMING_RECIPES.outboard),
      formatFramingAttr(FRAMING_RECIPES.detached),
      formatFramingAttr(FRAMING_RECIPES.open),
      formatFramingAttr(FRAMING_RECIPES.sleeve),
      formatFramingAttr(FRAMING_RECIPES.immersive),
    ])

    expect(FRAMING_RECIPES.detached).toEqual({
      envelope: "split",
      header: "integrated",
      footer: "detached",
    })
    expect(FRAMING_RECIPES.sleeve).toEqual({
      envelope: "split",
      header: "integrated",
      footer: "sleeve",
    })
    expect(FRAMING_RECIPES.nested).toEqual({
      envelope: "nested",
      header: "nested",
      footer: "nested",
    })

    for (const tuple of LEGAL_FRAME_COMPOSITIONS) {
      expect(
        isValidFrameComposition(tuple.envelope, tuple.header, tuple.footer)
      ).toBe(true)
      expect(parseFramingAttr(formatFramingAttr(tuple))).toEqual(tuple)
    }

    expect(isValidFrameComposition("unified", "nested", "integrated")).toBe(
      false
    )
    expect(isValidFrameComposition("open", "sleeve", "integrated")).toBe(false)
    expect(parseFramingAttr("e-open h-sleeve f-integrated")).toBeNull()
  })

  it("coerces invalid tuples and envelope switches predictably", () => {
    expect(coerceFrameComposition("open", "sleeve", "outboard")).toEqual({
      envelope: "open",
      header: "integrated",
      footer: "outboard",
    })
    expect(coerceFrameEnvelopeSwitch(FRAMING_RECIPES.unified, "split")).toEqual(
      {
        envelope: "split",
        header: "segmented",
        footer: "segmented",
      }
    )
    expect(
      coerceFrameEnvelopeSwitch(
        { envelope: "split", header: "outboard", footer: "sleeve" },
        "open"
      )
    ).toEqual({
      envelope: "open",
      header: "outboard",
      footer: "integrated",
    })
    expect(
      coerceFrameEnvelopeSwitch(FRAMING_RECIPES.segmented, "unified")
    ).toEqual(FRAMING_RECIPES.unified)
    expect(matchFramingRecipe(FRAMING_RECIPES.detached)).toBe("detached")
    expect(
      matchFramingRecipe({
        envelope: "split",
        header: "outboard",
        footer: "detached",
      })
    ).toBeNull()
  })
})

describe("lossless built-in preset fidelity (shadow blur + darkFonts)", () => {
  it("round-trips every built-in preset with isOnPreset === true including doom-64 and 4 dark-font presets", () => {
    for (const id of getPresetIds()) {
      useEditorStore.getState().applyThemePreset(id)
      const state = useEditorStore.getState().themeState
      expect(state.presetId).toBe(id)
      expect(isOnPreset(state)).toBe(true)
    }

    const doom = resolvePreset("doom-64")
    expect(doom.finish.shadows?.blur).toBe("4px")
    expect(doom.finish.shadows?.dark.blur).toBe("5px")

    expect(resolvePreset("graphite").typography.darkFonts?.sans).toBe(
      "Inter, sans-serif"
    )
    expect(resolvePreset("notebook").typography.darkFonts?.serif).toBe(
      "Georgia, serif"
    )
    expect(resolvePreset("notebook").typography.darkFonts?.heading).toBe(
      "Georgia, serif"
    )
    expect(resolvePreset("perpetuity").typography.darkFonts?.sans).toBe(
      "Source Code Pro, monospace"
    )
    expect(resolvePreset("quantum-rose").typography.darkFonts?.sans).toBe(
      "Quicksand, sans-serif"
    )
    expect(resolvePreset("default").finish.shadows).toBeUndefined()
    expect(resolvePreset("classic").framing.envelope).toBe("nested")
    expect(resolvePreset("classic").framing.header).toBe("nested")
    expect(resolvePreset("classic").framing.footer).toBe("nested")
  })
})

describe("v2 5-domain store contracts", () => {
  it("persists conditional color.checkpoint in-domain across undo, redo, reload, and neutral reset", () => {
    expect(EDITOR_STATE_VERSION).toBe(2)
    const ns = "v2-checkpoint-test"
    hydrateThemerStores(ns, "light")
    useEditorStore.getState().applyThemePreset("clean")

    const baseLight = { ...useEditorStore.getState().themeState.color.light }
    const baseDark = { ...useEditorStore.getState().themeState.color.dark }
    expect(
      useEditorStore.getState().themeState.color.checkpoint
    ).toBeUndefined()

    useEditorStore.getState().setHslAdjustments({
      hueShift: 40,
      saturationScale: 1.15,
      lightnessScale: 1,
    })
    expect(useEditorStore.getState().themeState.color.checkpoint).toBeDefined()
    expect(useEditorStore.getState().themeState.color.light.primary).not.toBe(
      baseLight.primary
    )

    // Simulate full page reload from persisted storage: checkpoint survives reload.
    hydrateThemerStores(`${ns}-other`, "light")
    hydrateThemerStores(ns, "light")
    expect(useEditorStore.getState().restoredFromStorage).toBe(true)
    expect(useEditorStore.getState().themeState.color.checkpoint).toBeDefined()

    // Resetting back to neutral restores bit-identical authored colors & omits checkpoint.
    useEditorStore.getState().setHslAdjustments(defaultHSLAdjustments)
    expect(useEditorStore.getState().themeState.color.light).toEqual(baseLight)
    expect(useEditorStore.getState().themeState.color.dark).toEqual(baseDark)
    expect("checkpoint" in useEditorStore.getState().themeState.color).toBe(
      false
    )
    expect(isOnPreset(useEditorStore.getState().themeState)).toBe(true)

    // Undo restores transformed state WITH its checkpoint; redo restores neutral.
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().themeState.color.checkpoint).toBeDefined()
    useEditorStore.getState().redo()
    expect("checkpoint" in useEditorStore.getState().themeState.color).toBe(
      false
    )
    expect(useEditorStore.getState().themeState.color.light).toEqual(baseLight)

    // v1 stored entries drop cleanly.
    const v1Ns = "v1-drop-test"
    localStorage.setItem(
      getStorageKeys(v1Ns).editor,
      JSON.stringify({ version: 1, state: { themeState: { styles: {} } } })
    )
    hydrateThemerStores(v1Ns, "light")
    expect(useEditorStore.getState().restoredFromStorage).toBe(false)
  })

  it("handles manual swatch edits during active transforms (untouched preserves checkpoint; affected bakes)", () => {
    useEditorStore.getState().applyThemePreset("clean")
    const baseBg = useEditorStore.getState().themeState.color.light.background

    // Activate neutralTint: warm (affects neutrals, NOT destructive).
    useEditorStore.getState().setColorTransform("neutralTint", "warm")
    expect(useEditorStore.getState().themeState.color.checkpoint).toBeDefined()

    // Editing untouched role (destructive) preserves checkpoint and updates both.
    useEditorStore.getState().updateColor("destructive", "#cc1122")
    const afterUntouched = useEditorStore.getState().themeState.color
    expect(afterUntouched.checkpoint).toBeDefined()
    expect(afterUntouched.light.destructive).toBe("#cc1122")
    expect(afterUntouched.checkpoint?.light.destructive).toBe("#cc1122")

    // Returning neutralTint to neutral restores baseBg while keeping #cc1122!
    useEditorStore.getState().setColorTransform("neutralTint", "neutral")
    expect(useEditorStore.getState().themeState.color.light.background).toBe(
      baseBg
    )
    expect(useEditorStore.getState().themeState.color.light.destructive).toBe(
      "#cc1122"
    )

    // Now re-enable warm tint and edit an affected role (background): must bake!
    useEditorStore.getState().setColorTransform("neutralTint", "warm")
    useEditorStore.getState().updateColor("background", "#fafafa")
    expect("checkpoint" in useEditorStore.getState().themeState.color).toBe(
      false
    )
    expect(useEditorStore.getState().themeState.color.light.background).toBe(
      "#fafafa"
    )
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().themeState.color.checkpoint).toBeDefined()
  })

  it("derives synced-sidebar read-only without mutating authored colors and unbinds in 1 undo step", () => {
    useEditorStore.getState().applyThemePreset("editorial")
    const authoredSidebarLight =
      useEditorStore.getState().themeState.color.light.sidebar
    const canvasBgLight =
      useEditorStore.getState().themeState.color.light.background
    expect(authoredSidebarLight).not.toBe(canvasBgLight)

    useEditorStore.getState().setRegionPolarity("synced-sidebar")
    const syncedState = useEditorStore.getState().themeState
    // Authored sidebar token is NOT overwritten!
    expect(syncedState.color.light.sidebar).toBe(authoredSidebarLight)
    // Derived display color and CSS property resolve to canvas background.
    expect(resolveEffectiveColor(syncedState, "light", "sidebar").value).toBe(
      canvasBgLight
    )
    expect(
      deriveSurfaceProperties(syncedState, "light").properties["--sidebar"]
    ).toBe(canvasBgLight)

    // Switching back to matched restores original sidebar without loss.
    useEditorStore.getState().setRegionPolarity("matched")
    expect(
      resolveEffectiveColor(
        useEditorStore.getState().themeState,
        "light",
        "sidebar"
      ).value
    ).toBe(authoredSidebarLight)

    // Direct edit on a synced sidebar swatch unbinds atomically in 1 undo step.
    useEditorStore.getState().setRegionPolarity("synced-sidebar")
    const historyBefore = useEditorStore.getState().history.length
    useEditorStore.getState().updateColor("sidebar", "#112233")
    const afterDirect = useEditorStore.getState()
    expect(afterDirect.history.length).toBe(historyBefore + 1)
    expect(afterDirect.themeState.color.regionPolarity).toBe("matched")
    expect(afterDirect.themeState.color.light.sidebar).toBe("#112233")
    expect(afterDirect.themeState.color.light["sidebar-foreground"]).toBe(
      syncedState.color.light.foreground
    )

    useEditorStore.getState().undo()
    expect(useEditorStore.getState().themeState.color.regionPolarity).toBe(
      "synced-sidebar"
    )
    expect(useEditorStore.getState().themeState.color.light.sidebar).toBe(
      authoredSidebarLight
    )
  })

  it("derives WCAG AA Brand Accent across both modes without mutating destructive/charts/neutrals", () => {
    useEditorStore.getState().applyThemePreset("clean")
    const before = useEditorStore.getState().themeState.color

    const seeds = [
      "#1d4ed8",
      "#facc15",
      "#808080",
      "#ec4899",
      "#ffffff",
      "#050505",
    ]
    for (const seed of seeds) {
      useEditorStore.getState().applyThemePreset("clean")
      const historyBefore = useEditorStore.getState().history.length
      useEditorStore.getState().applyBrandAccent(seed)
      const after = useEditorStore.getState()
      expect(after.history.length).toBe(historyBefore + 1)

      for (const mode of ["light", "dark"] as const) {
        const fg = parseColorCached(
          after.themeState.color[mode]["primary-foreground"]
        )
        const bg = parseColorCached(after.themeState.color[mode].primary)
        const ratio = wcagContrastRatio(fg.rgb, bg.rgb)
        expect(ratio).toBeGreaterThanOrEqual(4.5)
        expect(after.themeState.color[mode].destructive).toBe(
          before[mode].destructive
        )
        expect(after.themeState.color[mode]["chart-1"]).toBe(
          before[mode]["chart-1"]
        )
        expect(after.themeState.color[mode].background).toBe(
          before[mode].background
        )
        expect(after.themeState.color[mode]["sidebar-primary"]).toBe(
          after.themeState.color[mode].primary
        )
      }

      useEditorStore.getState().undo()
      expect(useEditorStore.getState().themeState.color.light.primary).toBe(
        before.light.primary
      )
    }

    // With neutralTint: "auto", applyBrandAccent re-tints neutrals from the new primary.
    useEditorStore.getState().applyThemePreset("clean")
    useEditorStore.getState().setColorTransform("neutralTint", "auto")
    const neutralBefore = useEditorStore.getState().themeState.color.light.muted
    useEditorStore.getState().applyBrandAccent("#dc2626")
    expect(useEditorStore.getState().themeState.color.light.muted).not.toBe(
      neutralBefore
    )
  })

  it("preserves Explicit Pins across axis switches, clamps motion=instant non-destructively, and resets pins in 1 undo step", () => {
    useEditorStore.getState().applyThemePreset("clean")
    useEditorStore.getState().updateFraming({ cornerShape: "chamfer" })
    useEditorStore.getState().updateInteraction({ stateResponse: "lift" })
    useEditorStore.getState().updateFinish({ profile: "glazed" })
    useEditorStore.getState().updateFraming({ density: "compact" })

    expect(useEditorStore.getState().themeState.framing.cornerShape).toBe(
      "chamfer"
    )
    expect(useEditorStore.getState().themeState.interaction.stateResponse).toBe(
      "lift"
    )

    // motion: "instant" clamps derived stateResponse without deleting pin.
    useEditorStore.getState().updateInteraction({ motion: "instant" })
    const instantState = useEditorStore.getState().themeState
    expect(instantState.interaction.stateResponse).toBe("lift")
    expect(
      deriveSurfaceProperties(instantState, "light").physics.stateResponse
    ).toBe("surface-tint")

    const historyBefore = useEditorStore.getState().history.length
    useEditorStore.getState().resetRecipeDefaults()
    expect(useEditorStore.getState().history.length).toBe(historyBefore + 1)
    expect(
      useEditorStore.getState().themeState.framing.cornerShape
    ).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.interaction.stateResponse
    ).toBeUndefined()

    useEditorStore.getState().undo()
    expect(useEditorStore.getState().themeState.framing.cornerShape).toBe(
      "chamfer"
    )
  })

  it("supports composable ApplyScope, appliedMix provenance + convergence, 1-undo resetToCurrentPreset, and transient previewThemeState", () => {
    // UI store applyScope shortcuts + non-empty lock invariant + reset on close.
    expect(useThemerUIStore.getState().applyScope).toEqual(APPLY_SCOPE_FULL)
    useThemerUIStore.getState().setApplyScope(["color"])
    useThemerUIStore.getState().toggleApplyDomain("color")
    expect(useThemerUIStore.getState().applyScope).toEqual(["color"])
    useThemerUIStore.getState().toggleApplyDomain("typography")
    expect(useThemerUIStore.getState().applyScope).toEqual(
      APPLY_SCOPE_VISUAL_IDENTITY
    )

    // Start on clean, apply editorial Visual Identity -> appliedMix tracks color + typography.
    useEditorStore.getState().applyThemePreset("clean")
    const cleanFraming = useEditorStore.getState().themeState.framing
    useEditorStore
      .getState()
      .applyThemePreset("editorial", APPLY_SCOPE_VISUAL_IDENTITY)
    const mixed = useEditorStore.getState().themeState
    expect(mixed.presetId).toBe("clean")
    expect(mixed.framing).toEqual(cleanFraming)
    expect(mixed.appliedMix).toEqual({
      color: "editorial",
      typography: "editorial",
    })

    // Converging back to clean collapses appliedMix cleanly to undefined.
    useEditorStore
      .getState()
      .applyThemePreset("clean", APPLY_SCOPE_VISUAL_IDENTITY)
    expect(useEditorStore.getState().themeState.appliedMix).toBeUndefined()

    // Apply Surface Architecture and resetToCurrentPreset in 1 undo step.
    useEditorStore
      .getState()
      .applyThemePreset("cockpit", APPLY_SCOPE_SURFACE_ARCHITECTURE)
    expect(useEditorStore.getState().themeState.appliedMix).toEqual({
      framing: "cockpit",
      finish: "cockpit",
    })
    const historyBeforeReset = useEditorStore.getState().history.length
    useEditorStore.getState().resetToCurrentPreset()
    expect(useEditorStore.getState().history.length).toBe(
      historyBeforeReset + 1
    )
    expect(useEditorStore.getState().themeState.appliedMix).toBeUndefined()
    expect(isOnPreset(useEditorStore.getState().themeState)).toBe(true)

    useEditorStore.getState().undo()
    expect(useEditorStore.getState().themeState.appliedMix).toEqual({
      framing: "cockpit",
      finish: "cockpit",
    })

    // Transient previewThemeState: zero history, zero persistence, auto-cleared on commit & close.
    const ns = "v2-preview-seam"
    hydrateThemerStores(ns, "light")
    const savedBefore = localStorage.getItem(getStorageKeys(ns).editor)
    const historyBeforePreview = useEditorStore.getState().history.length
    const previewCandidate = {
      ...useEditorStore.getState().themeState,
      presetId: "luminous",
    }
    useEditorStore.getState().setPreviewThemeState(previewCandidate)
    expect(useEditorStore.getState().previewThemeState).toBe(previewCandidate)
    expect(useEditorStore.getState().history.length).toBe(historyBeforePreview)
    expect(localStorage.getItem(getStorageKeys(ns).editor)).toBe(savedBefore)

    // Real commit auto-clears previewThemeState.
    useEditorStore.getState().applyColorPalette("catppuccin")
    expect(useEditorStore.getState().previewThemeState).toBeNull()

    // Closing Themer UI clears previewThemeState and resets applyScope to full.
    useEditorStore.getState().setPreviewThemeState(previewCandidate)
    useThemerUIStore.getState().setApplyScope(APPLY_SCOPE_SURFACE_ARCHITECTURE)
    useThemerUIStore.getState().close()
    expect(useEditorStore.getState().previewThemeState).toBeNull()
    expect(useThemerUIStore.getState().applyScope).toEqual(APPLY_SCOPE_FULL)
  })
})
