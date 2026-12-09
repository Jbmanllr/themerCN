import { describe, expect, it } from "vitest"

import { defaultThemeState } from "../config/defaults"
import type { ThemeState } from "../types"
import {
  resolveEffectiveColor,
  resolveEffectiveModeColors,
} from "./effective-color"

function stateWithColors(
  regionPolarity: ThemeState["color"]["regionPolarity"]
): ThemeState {
  return {
    ...defaultThemeState,
    color: {
      ...defaultThemeState.color,
      regionPolarity,
      light: {
        ...defaultThemeState.color.light,
        background: "#ffffff",
        foreground: "#111111",
        sidebar: "#f4f4f5",
        "sidebar-foreground": "#27272a",
        popover: "#fefefe",
        "popover-foreground": "#18181b",
      },
      dark: {
        ...defaultThemeState.color.dark,
        background: "#09090b",
        foreground: "#fafafa",
        sidebar: "#18181b",
        "sidebar-foreground": "#e4e4e7",
        popover: "#27272a",
        "popover-foreground": "#f4f4f5",
      },
    },
  }
}

describe("resolveEffectiveColor", () => {
  it("resolves standard tokens directly to the requested mode when matched", () => {
    const state = stateWithColors("matched")
    expect(resolveEffectiveColor(state, "light", "sidebar")).toEqual({
      value: "#f4f4f5",
      ownerMode: "light",
      ownerToken: "sidebar",
      isAliased: false,
    })
    expect(resolveEffectiveColor(state, "light", "popover")).toEqual({
      value: "#fefefe",
      ownerMode: "light",
      ownerToken: "popover",
      isAliased: false,
    })
    expect(resolveEffectiveModeColors(state, "light")).toBe(state.color.light)
  })

  it("aliases sidebar tokens to canvas twins under synced-sidebar in both modes", () => {
    const state = stateWithColors("synced-sidebar")
    expect(resolveEffectiveColor(state, "light", "sidebar")).toEqual({
      value: "#ffffff",
      ownerMode: "light",
      ownerToken: "background",
      isAliased: true,
    })
    expect(resolveEffectiveColor(state, "dark", "sidebar-foreground")).toEqual({
      value: "#fafafa",
      ownerMode: "dark",
      ownerToken: "foreground",
      isAliased: true,
    })
    expect(resolveEffectiveColor(state, "light", "popover")).toEqual({
      value: "#fefefe",
      ownerMode: "light",
      ownerToken: "popover",
      isAliased: false,
    })

    const lightMap = resolveEffectiveModeColors(state, "light")
    expect(lightMap.sidebar).toBe("#ffffff")
    expect(lightMap["sidebar-foreground"]).toBe("#111111")
    expect(lightMap.popover).toBe("#fefefe")
  })

  it("routes light-mode sidebar tokens to dark mode under inverted-sidebar", () => {
    const state = stateWithColors("inverted-sidebar")
    expect(resolveEffectiveColor(state, "light", "sidebar")).toEqual({
      value: "#18181b",
      ownerMode: "dark",
      ownerToken: "sidebar",
      isAliased: true,
    })
    expect(resolveEffectiveColor(state, "light", "sidebar-foreground")).toEqual(
      {
        value: "#e4e4e7",
        ownerMode: "dark",
        ownerToken: "sidebar-foreground",
        isAliased: true,
      }
    )
    expect(resolveEffectiveColor(state, "dark", "sidebar")).toEqual({
      value: "#18181b",
      ownerMode: "dark",
      ownerToken: "sidebar",
      isAliased: false,
    })

    const lightMap = resolveEffectiveModeColors(state, "light")
    expect(lightMap.sidebar).toBe("#18181b")
    expect(lightMap["sidebar-foreground"]).toBe("#e4e4e7")
    expect(lightMap.background).toBe("#ffffff")
    expect(resolveEffectiveModeColors(state, "dark")).toBe(state.color.dark)
  })

  it("routes light-mode popover tokens to dark mode under inverted-overlays", () => {
    const state = stateWithColors("inverted-overlays")
    expect(resolveEffectiveColor(state, "light", "popover")).toEqual({
      value: "#27272a",
      ownerMode: "dark",
      ownerToken: "popover",
      isAliased: true,
    })
    expect(resolveEffectiveColor(state, "light", "popover-foreground")).toEqual(
      {
        value: "#f4f4f5",
        ownerMode: "dark",
        ownerToken: "popover-foreground",
        isAliased: true,
      }
    )
    expect(resolveEffectiveColor(state, "dark", "popover")).toEqual({
      value: "#27272a",
      ownerMode: "dark",
      ownerToken: "popover",
      isAliased: false,
    })

    const lightMap = resolveEffectiveModeColors(state, "light")
    expect(lightMap.popover).toBe("#27272a")
    expect(lightMap["popover-foreground"]).toBe("#f4f4f5")
    expect(lightMap.sidebar).toBe("#f4f4f5")
    expect(resolveEffectiveModeColors(state, "dark")).toBe(state.color.dark)
  })

  it("ignores whitespace-only dark tokens under inverted-overlays and inverted-sidebar matching deriveSurfaceProperties", () => {
    const invertedOverlays = stateWithColors("inverted-overlays")
    invertedOverlays.color.dark.popover = "   "
    expect(
      resolveEffectiveColor(invertedOverlays, "light", "popover").value
    ).toBe("#fefefe")
    expect(resolveEffectiveModeColors(invertedOverlays, "light").popover).toBe(
      "#fefefe"
    )

    const invertedSidebar = stateWithColors("inverted-sidebar")
    invertedSidebar.color.dark.sidebar = "  "
    expect(
      resolveEffectiveColor(invertedSidebar, "light", "sidebar").value
    ).toBe("#f4f4f5")
    expect(resolveEffectiveModeColors(invertedSidebar, "light").sidebar).toBe(
      "#f4f4f5"
    )
  })
})
