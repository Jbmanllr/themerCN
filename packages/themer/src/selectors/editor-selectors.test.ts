// Proves the untouched rule (isUntouchedPreset), the should-adopt rule
// (shouldAdoptPreset), and the on-Preset rule (isOnPreset / selectIsOnPreset)
// on plain inputs: no store needed for the pure rules.
import { describe, expect, it } from "vitest"

import { defaultHSLAdjustments, defaultThemeState } from "../config/defaults"
import type {
  PresetBaseline,
  ThemeComparable,
  ThemeEditorState,
  ThemeStyles,
} from "../types"
import { DEFAULT_DESIGN_AXES } from "../types/design-axes"
import {
  isOnPreset,
  isUntouchedPreset,
  shouldAdoptPreset,
} from "./editor-selectors"

const brandStyles: ThemeStyles = {
  light: {
    ...defaultThemeState.styles.light,
    primary: "#111111",
    "sidebar-primary": "#999999",
  },
  dark: { ...defaultThemeState.styles.dark },
}
// The Host's new source for "brand".
const brandV2: ThemeStyles = {
  ...brandStyles,
  light: { ...brandStyles.light, primary: "#222222" },
}
const edited: ThemeStyles = {
  ...brandStyles,
  light: { ...brandStyles.light, primary: "#000000" },
}
// A Host Preset registered as "default", unlike the built-in one.
const hostDefault: ThemeStyles = {
  ...defaultThemeState.styles,
  light: { ...defaultThemeState.styles.light, primary: "#3457FF" },
}

function theme(
  styles: ThemeStyles,
  overrides: Partial<ThemeEditorState> = {}
): ThemeEditorState {
  return {
    ...defaultThemeState,
    preset: "brand",
    styles,
    hslAdjustments: defaultHSLAdjustments,
    ...overrides,
  }
}

function comparable(
  styles: ThemeStyles,
  extra: Partial<Omit<ThemeComparable, "styles">> = {}
): ThemeComparable {
  return {
    styles,
    axes: extra.axes ?? defaultThemeState.axes,
    overrides: extra.overrides ?? defaultThemeState.overrides,
    familyOverrides: extra.familyOverrides ?? defaultThemeState.familyOverrides,
  }
}

const ownBaseline = (state: ThemeEditorState): PresetBaseline => ({
  preset: state.preset ?? "default",
  styles: state.styles,
  axes: state.axes,
  overrides: state.overrides,
  familyOverrides: state.familyOverrides,
})

const baselineOfStyles = (
  preset: string,
  styles: ThemeStyles
): PresetBaseline => ({
  preset,
  ...comparable(styles),
})

const onOwnStyles = theme(brandStyles)
const hueShifted = { ...defaultHSLAdjustments, hueShift: 30 }

const cases: [
  name: string,
  themeState: ThemeEditorState,
  baseline: PresetBaseline | null,
  preset: ThemeComparable,
  untouched: boolean,
][] = [
  [
    "a baseline on the Theme's own styles object",
    onOwnStyles,
    ownBaseline(onOwnStyles),
    comparable(brandV2),
    true,
  ],
  [
    "a restored copy equal to its baseline",
    theme(structuredClone(brandStyles)),
    baselineOfStyles("brand", brandStyles),
    comparable(brandV2),
    true,
  ],
  [
    "a missing HSL adjustment, counted as neutral",
    theme(brandStyles, { hslAdjustments: undefined }),
    baselineOfStyles("brand", brandStyles),
    comparable(brandV2),
    true,
  ],
  [
    "a non-neutral HSL adjustment",
    theme(brandStyles, { hslAdjustments: hueShifted }),
    baselineOfStyles("brand", brandStyles),
    comparable(brandV2),
    false,
  ],
  [
    "an edit off the baseline",
    theme(edited),
    baselineOfStyles("brand", brandStyles),
    comparable(brandStyles),
    false,
  ],
  [
    "an axis edit off the baseline",
    theme(brandStyles, {
      axes: { ...DEFAULT_DESIGN_AXES, finish: "glazed" },
    }),
    baselineOfStyles("brand", brandStyles),
    comparable(brandStyles),
    false,
  ],
  [
    "a baseline at another Preset",
    theme(brandStyles),
    baselineOfStyles("plain", brandStyles),
    comparable(brandStyles),
    false,
  ],
  [
    "no baseline, already its Preset",
    theme(structuredClone(brandStyles)),
    null,
    comparable(brandStyles),
    true,
  ],
  [
    "no baseline, the fresh default then edited",
    theme(edited, { preset: "default" }),
    null,
    comparable(defaultThemeState.styles),
    false,
  ],
  [
    "no baseline, a non-neutral HSL adjustment",
    theme(brandStyles, { hslAdjustments: hueShifted }),
    null,
    comparable(brandStyles),
    false,
  ],
  [
    "a Host Preset replacing default, on the built-in default baseline",
    theme(defaultThemeState.styles, { preset: "default" }),
    baselineOfStyles("default", defaultThemeState.styles),
    comparable(hostDefault),
    true,
  ],
  [
    "a Host Preset replacing default, no baseline on the built-in styles",
    theme(structuredClone(defaultThemeState.styles), { preset: "default" }),
    null,
    comparable(hostDefault),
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
  themeState: ThemeEditorState,
  presetId: string,
  preset: ThemeComparable,
  adopt: boolean,
][] = [
  [
    "a fresh default Theme and another Preset id",
    defaultThemeState,
    "brand",
    comparable(brandStyles),
    true,
  ],
  [
    "a Theme on another Preset than the built-in default",
    theme(brandStyles),
    "plain",
    comparable(defaultThemeState.styles),
    false,
  ],
  [
    "the same id whose resolved state equals the Theme's",
    defaultThemeState,
    "default",
    comparable(structuredClone(defaultThemeState.styles)),
    false,
  ],
  [
    "a Host Preset replacing default: the same id, other styles",
    defaultThemeState,
    "default",
    comparable(hostDefault),
    true,
  ],
  [
    "a Host Preset replacing default: the same id, other axes",
    defaultThemeState,
    "default",
    comparable(defaultThemeState.styles, {
      axes: { ...DEFAULT_DESIGN_AXES, framing: "nested" },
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
  it("compares styles, axes, overrides, and familyOverrides against the resolved preset with neutral HSL", () => {
    expect(isOnPreset(defaultThemeState)).toBe(true)
    expect(
      isOnPreset({
        ...defaultThemeState,
        styles: {
          ...defaultThemeState.styles,
          dark: { ...defaultThemeState.styles.dark, "shadow-opacity": "0.5" },
        },
      })
    ).toBe(false)
    expect(
      isOnPreset({
        ...defaultThemeState,
        axes: { ...DEFAULT_DESIGN_AXES, finish: "soft" },
      })
    ).toBe(false)
    expect(
      isOnPreset({
        ...defaultThemeState,
        overrides: { borderWidth: "2px" },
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
        hslAdjustments: hueShifted,
      })
    ).toBe(false)
  })
})
