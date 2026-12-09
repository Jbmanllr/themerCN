// Proves the untouched rule (isUntouchedPreset), the should-adopt rule
// (shouldAdoptPreset), and the on-Preset rule (isOnPreset / selectIsOnPreset)
// on plain inputs: no store needed for the pure rules.
import { describe, expect, it, vi } from "vitest"

import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultHSLAdjustments,
  defaultThemeState,
} from "../config/defaults"
import type {
  PresetBaseline,
  ThemeColorDomain,
  ThemeComparable,
  ThemeState,
} from "../types"
import { FRAMING_RECIPES } from "../types/design-axes"
import {
  isOnPreset,
  isUntouchedPreset,
  selectIsOnPreset,
  shouldAdoptPreset,
} from "./editor-selectors"
import * as deepEqualModule from "../utils/deep-equal"

const brandColor: ThemeColorDomain = {
  ...defaultThemeState.color,
  paletteId: "brand",
  light: {
    ...defaultThemeState.color.light,
    primary: "#111111",
    "sidebar-primary": "#999999",
  },
  dark: { ...defaultThemeState.color.dark },
}
// The Host's new source for "brand".
const brandV2Color: ThemeColorDomain = {
  ...brandColor,
  light: { ...brandColor.light, primary: "#222222" },
}
const editedColor: ThemeColorDomain = {
  ...brandColor,
  light: { ...brandColor.light, primary: "#000000" },
}
// A Host Preset registered as "default", unlike the built-in one.
const hostDefaultColor: ThemeColorDomain = {
  ...defaultThemeState.color,
  light: { ...defaultThemeState.color.light, primary: "#3457FF" },
}

function theme(
  color: ThemeColorDomain,
  overrides: Partial<ThemeState> = {}
): ThemeState {
  return {
    ...defaultThemeState,
    presetId: "brand",
    color,
    ...overrides,
  }
}

function comparable(
  color: ThemeColorDomain,
  extra: Partial<Omit<ThemeComparable, "color">> = {}
): ThemeComparable {
  return {
    color,
    typography: extra.typography ?? defaultThemeState.typography,
    framing: extra.framing ?? defaultThemeState.framing,
    finish: extra.finish ?? defaultThemeState.finish,
    interaction: extra.interaction ?? defaultThemeState.interaction,
    familyOverrides: extra.familyOverrides ?? defaultThemeState.familyOverrides,
    componentOverrides:
      extra.componentOverrides ?? defaultThemeState.componentOverrides,
  }
}

const ownBaseline = (state: ThemeState): PresetBaseline => ({
  presetId: state.presetId ?? "default",
  color: state.color,
  typography: state.typography,
  framing: state.framing,
  finish: state.finish,
  interaction: state.interaction,
  familyOverrides: state.familyOverrides,
  componentOverrides: state.componentOverrides,
})

const baselineOfColor = (
  presetId: string,
  color: ThemeColorDomain
): PresetBaseline => ({
  presetId,
  ...comparable(color),
})

const onOwnColor = theme(brandColor)
const hueShifted = { ...defaultHSLAdjustments, hueShift: 30 }

const cases: [
  name: string,
  themeState: ThemeState,
  baseline: PresetBaseline | null,
  preset: ThemeComparable,
  untouched: boolean,
][] = [
  [
    "a baseline on the Theme's own domain objects",
    onOwnColor,
    ownBaseline(onOwnColor),
    comparable(brandV2Color),
    true,
  ],
  [
    "a restored copy equal to its baseline",
    theme(structuredClone(brandColor)),
    baselineOfColor("brand", brandColor),
    comparable(brandV2Color),
    true,
  ],
  [
    "a non-neutral HSL adjustment",
    theme({ ...brandColor, hslAdjustments: hueShifted }),
    baselineOfColor("brand", brandColor),
    comparable(brandV2Color),
    false,
  ],
  [
    "an edit off the baseline",
    theme(editedColor),
    baselineOfColor("brand", brandColor),
    comparable(brandColor),
    false,
  ],
  [
    "a finish edit off the baseline",
    theme(brandColor, {
      finish: { ...defaultThemeState.finish, profile: "glazed" },
    }),
    baselineOfColor("brand", brandColor),
    comparable(brandColor),
    false,
  ],
  [
    "a baseline at another Preset",
    theme(brandColor),
    baselineOfColor("plain", brandColor),
    comparable(brandColor),
    false,
  ],
  [
    "no baseline, already its Preset",
    theme(structuredClone(brandColor)),
    null,
    comparable(brandColor),
    true,
  ],
  [
    "no baseline, the fresh default then edited",
    theme(editedColor, { presetId: "default" }),
    null,
    comparable(defaultThemeState.color),
    false,
  ],
  [
    "no baseline, a non-neutral HSL adjustment",
    theme({ ...brandColor, hslAdjustments: hueShifted }),
    null,
    comparable(brandColor),
    false,
  ],
  [
    "a Host Preset replacing default, on the built-in default baseline",
    theme(defaultThemeState.color, { presetId: "default" }),
    baselineOfColor("default", defaultThemeState.color),
    comparable(hostDefaultColor),
    true,
  ],
  [
    "a Host Preset replacing default, no baseline on the built-in styles",
    theme(structuredClone(defaultThemeState.color), { presetId: "default" }),
    null,
    comparable(hostDefaultColor),
    false,
  ],
  [
    "a detached Theme with presetId === null is never untouched",
    theme(brandColor, { presetId: null }),
    null,
    comparable(brandColor),
    false,
  ],
]

describe("isUntouchedPreset", () => {
  it.each(cases)("%s", (_name, themeState, baseline, preset, untouched) => {
    expect(isUntouchedPreset(themeState, baseline, preset)).toBe(untouched)
  })
})

const adoptCases: [
  name: string,
  themeState: ThemeState,
  presetId: string,
  preset: ThemeComparable,
  adopt: boolean,
][] = [
  [
    "a fresh default Theme and another Preset id",
    defaultThemeState,
    "brand",
    comparable(brandColor),
    true,
  ],
  [
    "a Theme on another Preset than the built-in default",
    theme(brandColor),
    "plain",
    comparable(defaultThemeState.color),
    false,
  ],
  [
    "the same id whose resolved state equals the Theme's",
    defaultThemeState,
    "default",
    comparable(structuredClone(defaultThemeState.color)),
    false,
  ],
  [
    "a Host Preset replacing default: the same id, other colors",
    defaultThemeState,
    "default",
    comparable(hostDefaultColor),
    true,
  ],
  [
    "a Host Preset replacing default: the same id, other framing",
    defaultThemeState,
    "default",
    comparable(defaultThemeState.color, {
      framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.nested },
    }),
    true,
  ],
]

describe("shouldAdoptPreset", () => {
  it.each(adoptCases)("%s", (_name, themeState, presetId, preset, adopt) => {
    expect(shouldAdoptPreset(themeState, presetId, preset)).toBe(adopt)
  })
})

describe("isOnPreset", () => {
  it("compares all 5 domains, familyOverrides, and componentOverrides against the resolved preset and returns false when presetId is null", () => {
    expect(isOnPreset(defaultThemeState)).toBe(true)
    expect(isOnPreset({ ...defaultThemeState, presetId: null })).toBe(false)
    expect(
      isOnPreset({
        ...defaultThemeState,
        finish: {
          ...defaultThemeState.finish,
          shadows: {
            ...DEFAULT_CUSTOM_SHADOW_SCALE,
            dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark, opacity: "0.5" },
          },
        },
      })
    ).toBe(false)
    expect(
      isOnPreset({
        ...defaultThemeState,
        finish: { ...defaultThemeState.finish, profile: "soft" },
      })
    ).toBe(false)
    expect(
      isOnPreset({
        ...defaultThemeState,
        finish: { ...defaultThemeState.finish, borderWidth: "2px" },
      })
    ).toBe(false)
    expect(
      isOnPreset({
        ...defaultThemeState,
        familyOverrides: { cards: { radius: "20px" } },
      })
    ).toBe(false)
    expect(
      isOnPreset({
        ...defaultThemeState,
        color: { ...defaultThemeState.color, hslAdjustments: hueShifted },
      })
    ).toBe(false)
    expect(
      isOnPreset({
        ...defaultThemeState,
        appliedMix: { color: "vega" },
      })
    ).toBe(false)
  })

  it("selectIsOnPreset returns false immediately for appliedMix states with zero deep compares even when domain values match the preset", () => {
    const identicalMixState: ThemeState = {
      ...defaultThemeState,
      appliedMix: { interaction: "classic" },
    }
    const spy = vi.spyOn(deepEqualModule, "isDeepEqual")
    try {
      expect(isOnPreset(identicalMixState)).toBe(false)
      expect(selectIsOnPreset({ themeState: identicalMixState } as never)).toBe(
        false
      )
      expect(spy).not.toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })
})
