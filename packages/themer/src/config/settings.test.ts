// Table-driven contract tests for PREFERENCE_SCHEMA, resolveSetting, and
// createInitialPreferences: user > Host > library default precedence,
// invalid-value rejection, normalization, and initial store defaults.
import { describe, expect, it } from "vitest"

import type { PreferencesState } from "../types"
import { THEMER_BREAKPOINTS } from "../types/editor"
import {
  PREFERENCE_SCHEMA,
  createInitialPreferences,
  getTriggerVisibilityTransitions,
  resolveSetting,
  type HostSettingKey,
  type HostSettingValue,
} from "./settings"

interface HostSettingCase<K extends HostSettingKey = HostSettingKey> {
  key: K
  hostKey: string
  validUser: unknown
  expectedUser: HostSettingValue<K>
  validHost: unknown
  expectedHost: HostSettingValue<K>
  invalidUser: unknown
  invalidHost: unknown
  expectedDefault: HostSettingValue<K>
}

const HOST_SETTING_CASES: readonly HostSettingCase[] = [
  {
    key: "layout",
    hostKey: "layout",
    validUser: "push",
    expectedUser: "push",
    validHost: "overlay",
    expectedHost: "overlay",
    invalidUser: "floating",
    invalidHost: 42,
    expectedDefault: "toolbar",
  },
  {
    key: "mobileBreakpoint",
    hostKey: "mobileBreakpoint",
    validUser: "lg",
    expectedUser: "lg",
    validHost: "sm",
    expectedHost: "sm",
    invalidUser: "giant",
    invalidHost: null,
    expectedDefault: "md",
  },
  {
    key: "triggerBreakpoints",
    hostKey: "triggerBreakpoints",
    validUser: ["lg", "xs", "lg"],
    expectedUser: ["xs", "lg"],
    validHost: ["2xl", "md"],
    expectedHost: ["md", "2xl"],
    invalidUser: ["xs", "nope"],
    invalidHost: "md",
    expectedDefault: [...THEMER_BREAKPOINTS],
  },
  {
    key: "triggerCorner",
    hostKey: "triggerCorner",
    validUser: "top-left",
    expectedUser: "top-left",
    validHost: "bottom-left",
    expectedHost: "bottom-left",
    invalidUser: "center",
    invalidHost: true,
    expectedDefault: "bottom-right",
  },
  {
    key: "sidebarSide",
    hostKey: "sidebarSide",
    validUser: "right",
    expectedUser: "right",
    validHost: "left",
    expectedHost: "left",
    invalidUser: "up",
    invalidHost: 0,
    expectedDefault: "left",
  },
  {
    key: "toolbarPosition",
    hostKey: "toolbarPosition",
    validUser: "bottom",
    expectedUser: "bottom",
    validHost: "top",
    expectedHost: "top",
    invalidUser: "middle",
    invalidHost: {},
    expectedDefault: "top",
  },
  {
    key: "themerTheme",
    hostKey: "themerTheme",
    validUser: "active",
    expectedUser: "active",
    validHost: "default",
    expectedHost: "default",
    invalidUser: "custom",
    invalidHost: 123,
    expectedDefault: "default",
  },
]

describe("PREFERENCE_SCHEMA and resolveSetting", () => {
  it("covers every host-overridable descriptor in PREFERENCE_SCHEMA", () => {
    const schemaHostKeys = Object.entries(PREFERENCE_SCHEMA)
      .filter(([, descriptor]) => descriptor.kind === "host")
      .map(([key]) => key)
      .sort()
    const testedKeys = HOST_SETTING_CASES.map((entry) => entry.key).sort()

    expect(testedKeys).toEqual(schemaHostKeys)
  })

  it.each(HOST_SETTING_CASES)(
    "$key resolves user > Host > default and rejects invalid values",
    ({
      key,
      hostKey,
      validUser,
      expectedUser,
      validHost,
      expectedHost,
      invalidUser,
      invalidHost,
      expectedDefault,
    }) => {
      expect(PREFERENCE_SCHEMA[key].hostKey).toBe(hostKey)
      // Valid user wins over valid Host.
      expect(resolveSetting(key, validUser, validHost)).toEqual(expectedUser)
      // Null or invalid user falls back to valid Host.
      expect(resolveSetting(key, null, validHost)).toEqual(expectedHost)
      expect(resolveSetting(key, invalidUser, validHost)).toEqual(expectedHost)
      // Absent or invalid Host falls back to library default.
      expect(resolveSetting(key, null, undefined)).toEqual(expectedDefault)
      expect(resolveSetting(key, invalidUser, invalidHost)).toEqual(
        expectedDefault
      )
    }
  )

  it("preserves empty triggerBreakpoints overrides and returns a fresh default array", () => {
    expect(resolveSetting("triggerBreakpoints", [], ["md"])).toEqual([])
    expect(resolveSetting("triggerBreakpoints", null, [])).toEqual([])

    const first = resolveSetting("triggerBreakpoints", null, undefined)
    const second = resolveSetting("triggerBreakpoints", null, undefined)
    expect(first).toEqual([...THEMER_BREAKPOINTS])
    expect(first).not.toBe(second)
  })
})

describe("createInitialPreferences", () => {
  it("derives the complete initial PreferencesState from PREFERENCE_SCHEMA", () => {
    const expected: PreferencesState = {
      colorFormat: "oklch",
      tailwindVersion: "4",
      packageManager: "pnpm",
      showContrastWarnings: true,
      previewTab: "cards",
      sidebarCollapsed: false,
      layout: null,
      mobileBreakpoint: null,
      triggerBreakpoints: null,
      triggerCorner: null,
      sidebarSide: null,
      toolbarPosition: null,
      themerTheme: null,
      mobileDrawerModal: false,
      reopenOnLoad: false,
      lastOpen: false,
      themeTransitions: true,
      historyLimit: 30,
      historyDebounceMs: 500,
      shortcutsEnabled: true,
      toggleShortcut: null,
      themeOverrideEnabled: true,
      sidebarColorSync: false,
      colorSelectorTab: "list",
      sectionStates: {},
    }

    const first = createInitialPreferences()
    const second = createInitialPreferences()

    expect(first).toEqual(expected)
    expect(Object.keys(first)).toEqual(Object.keys(expected))
    expect(first.sectionStates).not.toBe(second.sectionStates)
  })
})

describe("getTriggerVisibilityTransitions", () => {
  it("computes minimal show/hide transitions across breakpoint slices", () => {
    expect(getTriggerVisibilityTransitions([])).toEqual({ xs: "hide" })
    expect(getTriggerVisibilityTransitions([...THEMER_BREAKPOINTS])).toEqual({
      xs: "show",
    })
    expect(getTriggerVisibilityTransitions(["lg", "xl", "2xl"])).toEqual({
      xs: "hide",
      lg: "show",
    })
    expect(getTriggerVisibilityTransitions(["xs", "md", "2xl"])).toEqual({
      xs: "show",
      sm: "hide",
      md: "show",
      lg: "hide",
      "2xl": "show",
    })
  })
})
