// Preset resolution follows tweakcn's mergePresetWithDefaults: dark inherits
// the preset's light values before its own dark ones, and a preset with no
// heading font uses its serif for headings. The built-in catalog is
// "default" plus tweakcn's 42 presets, Host Presets win on an id clash (and
// a replaced built-in comes back when the host drops it), and the picker
// lists "default" first.
import { afterEach, describe, expect, it } from "vitest"

import type { ThemePreset } from "../types"
import {
  DEFAULT_COLOR_DARK,
  DEFAULT_COLOR_LIGHT,
  DEFAULT_FINISH_DOMAIN,
  DEFAULT_FRAMING_DOMAIN,
  DEFAULT_INTERACTION_DOMAIN,
} from "./defaults"
import {
  configurePresets,
  getDefaultPresetId,
  getPresetGroups,
  getPresetIds,
  getPresetMeta,
  hasPreset,
  isFlagshipPreset,
  isTweakcnPreset,
  resolveBuiltInPreset,
  resolvePreset,
} from "./presets"
import { FLAGSHIP_PRESET_IDS } from "./flagship-presets"
import { tweakcnThemePresets } from "./tweakcn-presets"
import { resolveEffectiveColor } from "../utils/effective-color"

afterEach(() => {
  configurePresets({})
})

describe("resolvePreset color, font & shadow resolution", () => {
  it("lets dark inherit a light value the preset does not override", () => {
    const preset: ThemePreset = {
      id: "test-light-only",
      label: "Light only",
      color: {
        light: { primary: "#123456" },
        dark: { background: "#000000" },
      },
      typography: {
        fonts: { serif: "Lora, serif" },
      },
    }
    configurePresets({ presets: [preset] })

    const resolved = resolvePreset("test-light-only")
    expect(resolved.color.light.primary).toBe("#123456")
    expect(resolved.color.dark.primary).toBe("#123456")
    expect(resolved.color.dark.background).toBe("#000000")
    expect(resolved.color.light.background).toBe(DEFAULT_COLOR_LIGHT.background)
    expect(resolved.color.dark.card).toBe(DEFAULT_COLOR_DARK.card)
  })

  it("falls back to the preset's serif for the heading font", () => {
    const resolved = resolvePreset("modern-minimal")
    const serif = tweakcnThemePresets["modern-minimal"].typography?.fonts?.serif
    expect(serif).toBeTruthy()
    expect(resolved.typography.fonts.heading).toBe(serif)
  })

  it("keeps a heading font the preset declares", () => {
    configurePresets({
      presets: [
        {
          id: "test-heading",
          label: "Heading",
          typography: {
            fonts: { heading: "Fraunces, serif" },
          },
        },
      ],
    })
    expect(resolvePreset("test-heading").typography.fonts.heading).toBe(
      "Fraunces, serif"
    )
  })

  it("resolves unknown ids to the default preset", () => {
    expect(resolvePreset("no-such-preset")).toEqual(resolvePreset("default"))
  })

  it("derives dark shadow-opacity via Law 4 without letting light clobber dark defaults", () => {
    configurePresets({
      presets: [
        {
          id: "unset-shadow",
          label: "Unset Shadow",
          color: { light: { primary: "#111111" } },
        },
        {
          id: "zero-shadow",
          label: "Zero Shadow",
          finish: { shadows: { light: { opacity: "0" } } },
        },
        {
          id: "soft-shadow",
          label: "Soft Shadow",
          finish: { shadows: { light: { opacity: "0.15" } } },
        },
        {
          id: "capped-shadow",
          label: "Capped Shadow",
          finish: { shadows: { light: { opacity: "0.5" } } },
        },
        {
          id: "high-shadow",
          label: "High Shadow",
          finish: { shadows: { light: { opacity: "0.8" } } },
        },
        {
          id: "explicit-dark",
          label: "Explicit Dark",
          finish: {
            shadows: {
              light: { opacity: "0.15" },
              dark: { opacity: "0.6" },
            },
          },
        },
      ],
    })

    // Unset in both modes omits finish.shadows (inherits Tailwind defaults).
    expect(resolvePreset("unset-shadow").finish.shadows).toBeUndefined()
    // 0 stays 0.
    expect(resolvePreset("zero-shadow").finish.shadows?.dark.opacity).toBe("0")
    // Below 0.8 doubles up to the 0.85 cap.
    expect(resolvePreset("soft-shadow").finish.shadows?.dark.opacity).toBe(
      "0.3"
    )
    expect(resolvePreset("capped-shadow").finish.shadows?.dark.opacity).toBe(
      "0.85"
    )
    // >= 0.8 stays verbatim.
    expect(resolvePreset("high-shadow").finish.shadows?.dark.opacity).toBe(
      "0.8"
    )
    // Explicit dark wins verbatim.
    expect(resolvePreset("explicit-dark").finish.shadows?.dark.opacity).toBe(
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
        color: { light: { primary: "#111111" } },
      },
      {
        id: "alpha-brand",
        label: "Alpha Brand",
        color: { light: { primary: "#222222" } },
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
    color: { light: { primary: "#ff0000" } },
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
    const originalPrimary = resolvePreset("neo-brutalism").color.light.primary
    const originalCleanMeta = getPresetMeta("clean")
    const replacement: ThemePreset = {
      id: "neo-brutalism",
      label: "Host neo",
      color: { light: { primary: "#00ff00" } },
    }
    const cleanReplacement: ThemePreset = {
      id: "clean",
      label: "Host Clean",
      color: { light: { primary: "#0000ff" } },
    }
    configurePresets({ presets: [replacement, cleanReplacement] })
    // Shadowing built-ins does NOT create an App Presets group.
    expect(getPresetGroups().map((g) => g.id)).toEqual(["flagship", "catalog"])
    expect(getPresetGroups()[0]!.presetIds[0]).toBe("clean")
    expect(getPresetMeta("neo-brutalism")?.label).toBe("Host neo")
    expect(resolvePreset("neo-brutalism").color.light.primary).toBe("#00ff00")
    expect(getPresetMeta("clean")?.label).toBe("Host Clean")
    expect(resolvePreset("clean").color.light.primary).toBe("#0000ff")

    configurePresets({ presets: [host] })
    expect(getPresetMeta("neo-brutalism")).toEqual(originalMeta)
    expect(resolvePreset("neo-brutalism").color.light.primary).toBe(
      originalPrimary
    )
    expect(getPresetMeta("clean")).toEqual(originalCleanMeta)
  })

  it("drops host presets that are no longer passed", () => {
    configurePresets({ presets: [host] })
    configurePresets({ presets: [] })
    expect(hasPreset("host-brand")).toBe(false)
  })

  it("exposes immutable resolveBuiltInPreset unaffected by Host overrides", () => {
    const stockDefault = resolveBuiltInPreset("default")
    const stockClean = resolveBuiltInPreset("clean")

    configurePresets({
      presets: [
        {
          id: "default",
          label: "Host Default",
          color: { light: { primary: "#ff0000" } },
          familyOverrides: { cards: { radius: "24px" } },
        },
        {
          id: "clean",
          label: "Host Clean",
          color: { light: { primary: "#00ff00" } },
        },
      ],
    })

    expect(resolvePreset("default").color.light.primary).toBe("#ff0000")
    expect(resolvePreset("default").familyOverrides).toEqual({
      cards: { radius: "24px" },
    })
    expect(resolveBuiltInPreset("default")).toBe(stockDefault)
    expect(resolveBuiltInPreset("default").familyOverrides).toEqual({})
    expect(resolveBuiltInPreset("clean")).toBe(stockClean)
    expect(resolveBuiltInPreset("unknown-id")).toBe(stockDefault)
  })
})

describe("resolvePreset (5-domain resolution)", () => {
  it("resolves legacy tweakcn presets with neutral domains and Law 4 dark shadow-opacity (preserving neo-brutalism verbatim)", () => {
    const minimal = resolvePreset("modern-minimal")
    expect(minimal.finish).toEqual(DEFAULT_FINISH_DOMAIN)
    expect(minimal.interaction).toEqual(DEFAULT_INTERACTION_DOMAIN)
    expect(minimal.familyOverrides).toEqual({})
    // Shadowless preset omits finish.shadows.
    expect(minimal.finish.shadows).toBeUndefined()
    // Cached identity across reads.
    expect(resolvePreset("modern-minimal")).toBe(minimal)

    // neo-brutalism keeps its hard opaque shadow verbatim (>= 0.8 -> verbatim).
    const brutal = resolvePreset("neo-brutalism")
    expect(brutal.finish.profile).toBe("flat")
    expect(brutal.finish.shadows?.light.opacity).toBe("1")
    expect(brutal.finish.shadows?.dark.opacity).toBe("1")

    // twitter keeps zero-opacity shadow verbatim (0 -> 0).
    expect(resolvePreset("twitter").finish.shadows?.dark.opacity).toBe("0")

    // Flagship presets resolve with their calibrated 5 domains and explicit per-mode shadow-opacity.
    const clean = resolvePreset("clean")
    expect(clean.finish.profile).toBe("hairline")
    expect(clean.framing.envelope).toBe("unified")
    expect(clean.framing.density).toBe("compact")
    expect(clean.finish.shadows?.light.opacity).toBe("0.08")
    expect(clean.finish.shadows?.dark.opacity).toBe("0.40")
    expect(clean.familyOverrides).toEqual({})
  })

  it("merges partial domains, prunes sparse overrides and familyOverrides, and keeps synced-sidebar non-destructive", () => {
    configurePresets({
      presets: [
        {
          id: "flagship-sample",
          label: "Flagship Sample",
          color: {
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
            regionPolarity: "synced-sidebar",
          },
          framing: {
            envelope: "nested",
            header: "nested",
            footer: "nested",
          },
          finish: {
            profile: "glazed",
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
    expect(resolved.framing).toEqual({
      ...DEFAULT_FRAMING_DOMAIN,
      envelope: "nested",
      header: "nested",
      footer: "nested",
    })
    expect(resolved.finish).toEqual({
      ...DEFAULT_FINISH_DOMAIN,
      profile: "glazed",
      glassBlurPx: 16,
    })
    expect(resolved.color.regionPolarity).toBe("synced-sidebar")
    expect(resolved.familyOverrides).toEqual({
      cards: { radius: "18px" },
    })
    // Non-destructive synced-sidebar preserves authored sidebar colors in state...
    expect(resolved.color.light.sidebar).toBe("#000000")
    expect(resolved.color.dark.sidebar).toBe("#ffffff")
    // ...while deriving displayed sidebar tokens read-only from base tokens.
    expect(resolveEffectiveColor(resolved, "light", "sidebar").value).toBe(
      "#fafaf9"
    )
    expect(
      resolveEffectiveColor(resolved, "light", "sidebar-primary").value
    ).toBe("#222222")
    expect(resolveEffectiveColor(resolved, "dark", "sidebar").value).toBe(
      "#111111"
    )
    expect(
      resolveEffectiveColor(resolved, "dark", "sidebar-primary").value
    ).toBe("#eeeeee")
  })
})
