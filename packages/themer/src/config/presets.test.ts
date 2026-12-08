// Preset resolution follows tweakcn's mergePresetWithDefaults: dark inherits
// the preset's light values before its own dark ones, and a preset with no
// heading font uses its serif for headings. The built-in catalog is
// "default" plus tweakcn's 42 presets, Host Presets win on an id clash (and
// a replaced built-in comes back when the host drops it), and the picker
// lists "default" first.
import { afterEach, describe, expect, it } from "vitest"

import type { ThemePreset } from "../types"
import { defaultDarkStyles, defaultLightStyles } from "./defaults"
import {
  configurePresets,
  getDefaultPresetId,
  getPresetGroups,
  getPresetIds,
  getPresetMeta,
  hasPreset,
  isFlagshipPreset,
  isTweakcnPreset,
  resolvePreset,
  resolvePresetStyles,
} from "./presets"
import { applySidebarSync } from "./theme-normalization"
import { FLAGSHIP_PRESET_IDS } from "./flagship-presets"
import { DEFAULT_DESIGN_AXES } from "../types/design-axes"
import { tweakcnThemePresets } from "./tweakcn-presets"

afterEach(() => {
  configurePresets({})
})

describe("resolvePresetStyles", () => {
  it("lets dark inherit a light value the preset does not override", () => {
    const preset: ThemePreset = {
      id: "test-light-only",
      label: "Light only",
      styles: {
        light: { primary: "#123456", "font-serif": "Lora, serif" },
        dark: { background: "#000000" },
      },
    }
    configurePresets({ presets: [preset] })

    const resolved = resolvePresetStyles("test-light-only")
    expect(resolved.light.primary).toBe("#123456")
    expect(resolved.dark.primary).toBe("#123456")
    expect(resolved.dark.background).toBe("#000000")
    expect(resolved.light.background).toBe(defaultLightStyles.background)
    expect(resolved.dark.card).toBe(defaultDarkStyles.card)
  })

  it("falls back to the preset's serif for the heading font", () => {
    const resolved = resolvePresetStyles("modern-minimal")
    const serif =
      tweakcnThemePresets["modern-minimal"].styles.light["font-serif"]
    expect(serif).toBeTruthy()
    expect(resolved.light["font-heading"]).toBe(serif)
    expect(resolved.dark["font-heading"]).toBe(serif)
  })

  it("keeps a heading font the preset declares", () => {
    configurePresets({
      presets: [
        {
          id: "test-heading",
          label: "Heading",
          styles: {
            light: { "font-heading": "Fraunces, serif" },
            dark: {},
          },
        },
      ],
    })
    expect(resolvePresetStyles("test-heading").dark["font-heading"]).toBe(
      "Fraunces, serif"
    )
  })

  it("resolves unknown ids to the default preset", () => {
    expect(resolvePresetStyles("no-such-preset")).toEqual(
      resolvePresetStyles("default")
    )
  })

  it("derives dark shadow-opacity via Law 4 without letting light clobber dark defaults", () => {
    configurePresets({
      presets: [
        {
          id: "unset-shadow",
          label: "Unset Shadow",
          styles: { light: { primary: "#111111" }, dark: {} },
        },
        {
          id: "zero-shadow",
          label: "Zero Shadow",
          styles: { light: { "shadow-opacity": "0" }, dark: {} },
        },
        {
          id: "soft-shadow",
          label: "Soft Shadow",
          styles: { light: { "shadow-opacity": "0.15" }, dark: {} },
        },
        {
          id: "capped-shadow",
          label: "Capped Shadow",
          styles: { light: { "shadow-opacity": "0.5" }, dark: {} },
        },
        {
          id: "high-shadow",
          label: "High Shadow",
          styles: { light: { "shadow-opacity": "0.8" }, dark: {} },
        },
        {
          id: "explicit-dark",
          label: "Explicit Dark",
          styles: {
            light: { "shadow-opacity": "0.15" },
            dark: { "shadow-opacity": "0.6" },
          },
        },
      ],
    })

    // Unset in both modes keeps each mode's own default (0.1 light, 0.25 dark).
    expect(resolvePresetStyles("unset-shadow").light["shadow-opacity"]).toBe(
      "0.1"
    )
    expect(resolvePresetStyles("unset-shadow").dark["shadow-opacity"]).toBe(
      "0.25"
    )
    // 0 stays 0.
    expect(resolvePresetStyles("zero-shadow").dark["shadow-opacity"]).toBe("0")
    // Below 0.8 doubles up to the 0.85 cap.
    expect(resolvePresetStyles("soft-shadow").dark["shadow-opacity"]).toBe(
      "0.3"
    )
    expect(resolvePresetStyles("capped-shadow").dark["shadow-opacity"]).toBe(
      "0.85"
    )
    // >= 0.8 stays verbatim.
    expect(resolvePresetStyles("high-shadow").dark["shadow-opacity"]).toBe(
      "0.8"
    )
    // Explicit dark wins verbatim.
    expect(resolvePresetStyles("explicit-dark").dark["shadow-opacity"]).toBe(
      "0.6"
    )
  })
})

describe("preset catalog", () => {
  it("exposes 58 built-in presets (15 Flagship + default + 42 tweakcn) with strict predicates", () => {
    const ids = getPresetIds()
    expect(ids).toHaveLength(58)
    expect(ids.filter((id) => isFlagshipPreset(id))).toEqual([
      ...FLAGSHIP_PRESET_IDS,
    ])
    expect(ids.filter((id) => isTweakcnPreset(id))).toHaveLength(42)
    expect(
      ids.filter((id) => !isFlagshipPreset(id) && !isTweakcnPreset(id))
    ).toEqual(["default"])

    // isTweakcnPreset stays strictly scoped to the 42 upstream tweakcn IDs.
    for (const flagshipId of FLAGSHIP_PRESET_IDS) {
      expect(isTweakcnPreset(flagshipId)).toBe(false)
      expect(getPresetMeta(flagshipId)?.category).toBe("flagship")
    }
    expect(isFlagshipPreset("default")).toBe(false)
    expect(isTweakcnPreset("default")).toBe(false)
    expect(getPresetMeta("default")?.category).toBe("default")
    expect(getPresetMeta("neo-brutalism")?.category).toBe("community")
    expect(getDefaultPresetId()).toBe("default")
  })

  it("groups into Flagship then Classic Catalog when no Host presets exist and caches both lists", () => {
    const groups = getPresetGroups()
    const ids = getPresetIds()

    expect(groups.map((g) => [g.id, g.label])).toEqual([
      ["flagship", "Flagship"],
      ["catalog", "Classic Catalog"],
    ])
    expect(groups[0]!.presetIds).toEqual([...FLAGSHIP_PRESET_IDS])
    expect(groups[1]!.presetIds[0]).toBe("default")
    expect(groups[1]!.presetIds).toHaveLength(43)
    const tweakcnLabels = groups[1]!.presetIds
      .slice(1)
      .map((id) => getPresetMeta(id)!.label)
    expect(tweakcnLabels).toEqual(
      [...tweakcnLabels].sort((a, b) => a.localeCompare(b))
    )
    expect(ids).toEqual(groups.flatMap((g) => g.presetIds))

    // Built-once reference identity across calls with unchanged config.
    expect(getPresetGroups()).toBe(groups)
    expect(getPresetIds()).toBe(ids)
    configurePresets({})
    expect(getPresetGroups()).toBe(groups)
    expect(getPresetIds()).toBe(ids)
  })

  it("prepends App Presets for Host-only presets, promotes defaultPreset to index 0, and invalidates caches when only defaultPreset changes (R10)", () => {
    const hostPresets: readonly ThemePreset[] = [
      {
        id: "zeta-brand",
        label: "Zeta Brand",
        styles: { light: { primary: "#111111" }, dark: {} },
      },
      {
        id: "alpha-brand",
        label: "Alpha Brand",
        styles: { light: { primary: "#222222" }, dark: {} },
      },
    ]

    // Preserves Host array order when no defaultPreset is set.
    configurePresets({ presets: hostPresets })
    const initialGroups = getPresetGroups()
    const initialIds = getPresetIds()
    expect(initialGroups.map((g) => [g.id, g.label])).toEqual([
      ["host", "App Presets"],
      ["flagship", "Flagship"],
      ["catalog", "Classic Catalog"],
    ])
    expect(initialGroups[0]!.presetIds).toEqual(["zeta-brand", "alpha-brand"])
    expect(initialIds.slice(0, 2)).toEqual(["zeta-brand", "alpha-brand"])
    expect(initialIds).toEqual(initialGroups.flatMap((g) => g.presetIds))
    expect(getPresetMeta("zeta-brand")?.category).toBe("host")
    expect(isFlagshipPreset("zeta-brand")).toBe(false)
    expect(isTweakcnPreset("zeta-brand")).toBe(false)

    // Changing ONLY defaultPreset with the exact same `presets` reference must
    // invalidate both cachedPresetIds and cachedPresetGroups and promote alpha-brand.
    configurePresets({ presets: hostPresets, defaultPreset: "alpha-brand" })
    const promotedGroups = getPresetGroups()
    const promotedIds = getPresetIds()
    expect(promotedGroups).not.toBe(initialGroups)
    expect(promotedIds).not.toBe(initialIds)
    expect(promotedGroups[0]!.presetIds).toEqual(["alpha-brand", "zeta-brand"])
    expect(promotedIds.slice(0, 2)).toEqual(["alpha-brand", "zeta-brand"])

    // Repeating the same (presets, defaultPreset) keeps cached identity.
    configurePresets({ presets: hostPresets, defaultPreset: "alpha-brand" })
    expect(getPresetGroups()).toBe(promotedGroups)
    expect(getPresetIds()).toBe(promotedIds)
  })
})

describe("host presets", () => {
  const host: ThemePreset = {
    id: "host-brand",
    label: "Host brand",
    styles: { light: { primary: "#ff0000" }, dark: {} },
  }

  it("registers host presets and the default preset id", () => {
    configurePresets({ presets: [host], defaultPreset: "host-brand" })
    expect(hasPreset("host-brand")).toBe(true)
    expect(getDefaultPresetId()).toBe("host-brand")
    expect(isTweakcnPreset("host-brand")).toBe(false)
  })

  it("falls back to default for an unknown default preset", () => {
    configurePresets({ defaultPreset: "missing" })
    expect(getDefaultPresetId()).toBe("default")
  })

  it("lets a host preset replace a built-in in its existing group slot, and restores it after", () => {
    const originalMeta = getPresetMeta("neo-brutalism")
    const originalPrimary = resolvePresetStyles("neo-brutalism").light.primary
    const originalCleanMeta = getPresetMeta("clean")
    const replacement: ThemePreset = {
      id: "neo-brutalism",
      label: "Host neo",
      styles: { light: { primary: "#00ff00" }, dark: {} },
    }
    const cleanReplacement: ThemePreset = {
      id: "clean",
      label: "Host Clean",
      styles: { light: { primary: "#0000ff" }, dark: {} },
    }
    configurePresets({ presets: [replacement, cleanReplacement] })
    // Shadowing built-ins does NOT create an App Presets group.
    expect(getPresetGroups().map((g) => g.id)).toEqual(["flagship", "catalog"])
    expect(getPresetGroups()[0]!.presetIds[0]).toBe("clean")
    expect(getPresetMeta("neo-brutalism")?.label).toBe("Host neo")
    expect(resolvePresetStyles("neo-brutalism").light.primary).toBe("#00ff00")
    expect(getPresetMeta("clean")?.label).toBe("Host Clean")
    expect(resolvePresetStyles("clean").light.primary).toBe("#0000ff")

    configurePresets({ presets: [host] })
    expect(getPresetMeta("neo-brutalism")).toEqual(originalMeta)
    expect(resolvePresetStyles("neo-brutalism").light.primary).toBe(
      originalPrimary
    )
    expect(getPresetMeta("clean")).toEqual(originalCleanMeta)
  })

  it("drops host presets that are no longer passed", () => {
    configurePresets({ presets: [host] })
    configurePresets({ presets: [] })
    expect(hasPreset("host-brand")).toBe(false)
  })
})

describe("resolvePreset (3-layer resolution)", () => {
  it("resolves legacy tweakcn presets with neutral axes and Law 4 dark shadow-opacity (preserving neo-brutalism verbatim)", () => {
    const minimal = resolvePreset("modern-minimal")
    expect(minimal.styles).toEqual(resolvePresetStyles("modern-minimal"))
    expect(minimal.axes).toEqual(DEFAULT_DESIGN_AXES)
    expect(minimal.overrides).toEqual({})
    expect(minimal.familyOverrides).toEqual({})
    // Unset in both modes keeps dark default 0.25.
    expect(minimal.styles.light["shadow-opacity"]).toBe("0.1")
    expect(minimal.styles.dark["shadow-opacity"]).toBe("0.25")
    // Cached identity across reads.
    expect(resolvePreset("modern-minimal")).toBe(minimal)

    // neo-brutalism keeps its hard opaque shadow verbatim (>= 0.8 -> verbatim).
    const brutal = resolvePreset("neo-brutalism")
    expect(brutal.axes).toEqual(DEFAULT_DESIGN_AXES)
    expect(brutal.styles.light["shadow-opacity"]).toBe("1")
    expect(brutal.styles.dark["shadow-opacity"]).toBe("1")

    // twitter keeps zero-opacity shadow verbatim (0 -> 0).
    expect(resolvePreset("twitter").styles.dark["shadow-opacity"]).toBe("0")

    // Flagship presets resolve with their calibrated axes, overrides, and explicit per-mode shadow-opacity.
    const clean = resolvePreset("clean")
    expect(clean.axes.finish).toBe("hairline")
    expect(clean.axes.framing).toBe("unified")
    expect(clean.axes.density).toBe("compact")
    expect(clean.styles.light["shadow-opacity"]).toBe("0.08")
    expect(clean.styles.dark["shadow-opacity"]).toBe("0.40")
    expect(clean.familyOverrides).toEqual({})
  })

  it("merges partial axes, prunes sparse overrides and familyOverrides, and syncs sidebar when regionPolarity is synced-sidebar", () => {
    configurePresets({
      presets: [
        {
          id: "flagship-sample",
          label: "Flagship Sample",
          styles: {
            light: {
              background: "#fafaf9",
              primary: "#222222",
              sidebar: "#000000",
            },
            dark: {
              background: "#111111",
              primary: "#eeeeee",
              sidebar: "#ffffff",
            },
          },
          axes: { finish: "glazed", framing: "nested" },
          overrides: {
            regionPolarity: "synced-sidebar",
            glassBlurPx: 16,
            borderWidth: undefined,
          },
          familyOverrides: {
            cards: { radius: "18px", pad: undefined },
            buttons: {},
          },
        },
      ],
    })

    const resolved = resolvePreset("flagship-sample")
    expect(resolved.axes).toEqual({
      ...DEFAULT_DESIGN_AXES,
      finish: "glazed",
      framing: "nested",
    })
    expect(resolved.overrides).toEqual({
      regionPolarity: "synced-sidebar",
      glassBlurPx: 16,
    })
    expect(resolved.familyOverrides).toEqual({
      cards: { radius: "18px" },
    })
    // regionPolarity: "synced-sidebar" mirrors base tokens onto sidebar tokens.
    expect(resolved.styles.light.sidebar).toBe("#fafaf9")
    expect(resolved.styles.light["sidebar-primary"]).toBe("#222222")
    expect(resolved.styles.dark.sidebar).toBe("#111111")
    expect(resolved.styles.dark["sidebar-primary"]).toBe("#eeeeee")
  })

  it("applySidebarSync returns the exact same reference when sidebar already matches base", () => {
    const styles = resolvePresetStyles("default")
    const synced = applySidebarSync(styles)
    expect(applySidebarSync(synced)).toBe(synced)
  })
})
