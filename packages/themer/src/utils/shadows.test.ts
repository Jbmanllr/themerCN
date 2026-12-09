// The shadow scale must match tweakcn's getShadowMap (utils/shadows.ts @
// a3b47b37) so its presets look the same here. Expected strings are what
// tweakcn exports for neo-brutalism (hard 4px offset, no blur, opacity 1).
import { describe, expect, it, vi } from "vitest"

import { resolvePreset } from "../config/presets"
import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultThemeState,
} from "../config/defaults"
import type { ThemeState } from "../types"
import { getModeShadowMap, getShadowMap, getShadowParams } from "./shadows"

function stateFor(presetId: string): ThemeState {
  return {
    ...defaultThemeState,
    presetId,
    ...resolvePreset(presetId),
  }
}

const NEO_BRUTALISM = {
  "shadow-2xs": "4px 4px 0px 0px hsl(0 0% 0% / 0.50)",
  "shadow-xs": "4px 4px 0px 0px hsl(0 0% 0% / 0.50)",
  "shadow-sm":
    "4px 4px 0px 0px hsl(0 0% 0% / 1.00), 4px 1px 2px -1px hsl(0 0% 0% / 1.00)",
  shadow:
    "4px 4px 0px 0px hsl(0 0% 0% / 1.00), 4px 1px 2px -1px hsl(0 0% 0% / 1.00)",
  "shadow-md":
    "4px 4px 0px 0px hsl(0 0% 0% / 1.00), 4px 2px 4px -1px hsl(0 0% 0% / 1.00)",
  "shadow-lg":
    "4px 4px 0px 0px hsl(0 0% 0% / 1.00), 4px 4px 6px -1px hsl(0 0% 0% / 1.00)",
  "shadow-xl":
    "4px 4px 0px 0px hsl(0 0% 0% / 1.00), 4px 8px 10px -1px hsl(0 0% 0% / 1.00)",
  "shadow-2xl": "4px 4px 0px 0px hsl(0 0% 0% / 2.50)",
}

describe("getShadowMap", () => {
  it("matches tweakcn for neo-brutalism in light", () => {
    expect(getShadowMap(stateFor("neo-brutalism"), "light")).toEqual(
      NEO_BRUTALISM
    )
  })

  it("gives dark the preset's light shadow when dark sets none", () => {
    expect(getShadowMap(stateFor("neo-brutalism"), "dark")).toEqual(
      NEO_BRUTALISM
    )
  })

  it("uses the requested mode, not the current one", () => {
    const state = stateFor("default")
    const dark: ThemeState = {
      ...state,
      finish: {
        ...state.finish,
        shadows: {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark, offsetX: "7px" },
        },
      },
    }
    expect(getShadowMap(dark, "dark").shadow.startsWith("7px ")).toBe(true)
    expect(getShadowMap(dark, "light").shadow.startsWith("0 ")).toBe(true)
  })

  it("converts non-px shadow-spread units via parseLength for the second layer", () => {
    const base = stateFor("default")
    const remSpread: ThemeState = {
      ...base,
      finish: {
        ...base.finish,
        shadows: {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          spread: "0.125rem",
        },
      },
    }
    // 0.125rem = 2px -> second layer spread is 2 - 1 = 1px
    expect(getShadowMap(remSpread, "light").shadow).toContain(" 1px 2px 1px ")
  })

  it("uses dark default shadow-opacity (0.25) when shadows omit it, with space-separated HSL", () => {
    expect(getModeShadowMap(undefined, "light").shadow).toBe(
      "0 1px 3px 0px hsl(0 0% 0% / 0.10), 0 1px 2px -1px hsl(0 0% 0% / 0.10)"
    )
    expect(getModeShadowMap(undefined, "dark").shadow).toBe(
      "0 1px 3px 0px hsl(0 0% 0% / 0.25), 0 1px 2px -1px hsl(0 0% 0% / 0.25)"
    )
    expect(getShadowMap(stateFor("default"), "dark").shadow).toBe(
      "0 1px 3px 0px hsl(0 0% 0% / 0.25), 0 1px 2px -1px hsl(0 0% 0% / 0.25)"
    )
  })

  it("guards invalid opacity with mode defaults and uses color-mix() for var()/color-mix() shadow colors (Neon P2#7)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const customVar = getModeShadowMap(
        {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          light: { color: "var(--brand)", opacity: "not-a-number" },
          dark: {
            color: "color-mix(in oklab, var(--primary) 50%, black)",
            opacity: "0.4",
          },
        },
        "light"
      )
      expect(customVar["shadow-2xs"]).toBe(
        "0 1px 3px 0px color-mix(in oklab, var(--brand) 5%, transparent)"
      )
      expect(customVar["shadow-md"]).not.toContain("NaN")
      expect(customVar["shadow-md"]).not.toContain("hsl(var(")

      const customMixDark = getModeShadowMap(
        {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          dark: {
            color: "color-mix(in oklab, var(--primary) 50%, black)",
            opacity: "0.4",
          },
        },
        "dark"
      )
      expect(customMixDark["shadow-2xl"]).toBe(
        "0 1px 3px 0px color-mix(in oklab, color-mix(in oklab, var(--primary) 50%, black) 100%, transparent)"
      )
    } finally {
      warn.mockRestore()
    }
  })
})

describe("getShadowParams", () => {
  it("falls back to the soft default shadow when the theme sets nothing", () => {
    expect(getShadowParams(undefined)).toEqual({
      color: "oklch(0 0 0)",
      opacity: 0.1,
      blur: 3,
      spread: 0,
      offsetX: 0,
      offsetY: 1,
    })
    expect(getShadowParams(undefined, "dark")).toEqual({
      color: "oklch(0 0 0)",
      opacity: 0.25,
      blur: 3,
      spread: 0,
      offsetX: 0,
      offsetY: 1,
    })
  })

  it("reads each stored value in px, whichever unit it was stored in", () => {
    expect(
      getShadowParams({
        blur: "0.5rem",
        spread: "-2px",
        offsetX: "4px",
        offsetY: "0",
        light: { color: "#112233", opacity: "0.4" },
        dark: { color: "#112233", opacity: "0.4" },
      })
    ).toEqual({
      color: "#112233",
      opacity: 0.4,
      blur: 8,
      spread: -2,
      offsetX: 4,
      offsetY: 0,
    })
  })

  it("falls back per value for one that cannot be read, not for the whole shadow", () => {
    expect(
      getShadowParams({
        ...DEFAULT_CUSTOM_SHADOW_SCALE,
        blur: "calc(1px + 2px)",
        offsetX: "5px",
        light: { ...DEFAULT_CUSTOM_SHADOW_SCALE.light, opacity: "lots" },
      })
    ).toMatchObject({ opacity: 0.1, blur: 3, offsetX: 5, offsetY: 1 })
    expect(
      getShadowParams(
        {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark, opacity: "lots" },
        },
        "dark"
      )
    ).toMatchObject({ opacity: 0.25 })
  })
})
