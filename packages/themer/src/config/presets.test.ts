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
  applySidebarSync,
  configurePresets,
  getDefaultPresetId,
  getPresetIds,
  getPresetMeta,
  hasPreset,
  isTweakcnPreset,
  resolvePreset,
  resolvePresetStyles,
} from "./presets"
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
  it("is default plus tweakcn's 42 presets", () => {
    const ids = getPresetIds()
    expect(ids).toHaveLength(43)
    expect(ids.filter((id) => !isTweakcnPreset(id))).toEqual(["default"])
  })

  it("lists default first and caches the sorted list until presets change", () => {
    const first = getPresetIds()
    expect(first[0]).toBe("default")
    expect(getPresetIds()).toBe(first)

    configurePresets({
      presets: [
        {
          id: "aaa-custom",
          label: "AAA Custom",
          styles: { light: {}, dark: {} },
        },
      ],
    })
    const updated = getPresetIds()
    expect(updated).not.toBe(first)
    expect(updated[0]).toBe("default")
    expect(updated[1]).toBe("aaa-custom")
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

  it("lets a host preset replace a built-in, and restores it after", () => {
    const originalMeta = getPresetMeta("neo-brutalism")
    const originalPrimary = resolvePresetStyles("neo-brutalism").light.primary
    const replacement: ThemePreset = {
      id: "neo-brutalism",
      label: "Host neo",
      styles: { light: { primary: "#00ff00" }, dark: {} },
    }
    configurePresets({ presets: [replacement] })
    expect(getPresetMeta("neo-brutalism")?.label).toBe("Host neo")
    expect(resolvePresetStyles("neo-brutalism").light.primary).toBe("#00ff00")

    configurePresets({ presets: [host] })
    expect(getPresetMeta("neo-brutalism")).toEqual(originalMeta)
    expect(resolvePresetStyles("neo-brutalism").light.primary).toBe(
      originalPrimary
    )
  })

  it("drops host presets that are no longer passed", () => {
    configurePresets({ presets: [host] })
    configurePresets({ presets: [] })
    expect(hasPreset("host-brand")).toBe(false)
  })
})

describe("resolvePreset (3-layer resolution)", () => {
  it("resolves legacy presets without axes, overrides, or familyOverrides to neutral defaults", () => {
    const resolved = resolvePreset("modern-minimal")
    expect(resolved.styles).toEqual(resolvePresetStyles("modern-minimal"))
    expect(resolved.axes).toEqual(DEFAULT_DESIGN_AXES)
    expect(resolved.overrides).toEqual({})
    expect(resolved.familyOverrides).toEqual({})
    // Cached identity across reads.
    expect(resolvePreset("modern-minimal")).toBe(resolved)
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
