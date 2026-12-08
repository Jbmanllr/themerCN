import { beforeEach, describe, expect, it } from "vitest"

import { COLOR_FORMATS } from "../types/theme"
import { usePreferencesStore } from "./preferences-store"

describe("usePreferencesStore actions and defaults", () => {
  beforeEach(() => {
    usePreferencesStore.getState().resetPreferences()
  })

  it("accepts every colour format and omits retired tailwindVersion and sidebarColorSync keys", () => {
    const state = usePreferencesStore.getState()
    expect(state.colorFormat).toBe("oklch")
    expect("tailwindVersion" in state).toBe(false)
    expect("sidebarColorSync" in state).toBe(false)

    for (const format of COLOR_FORMATS) {
      usePreferencesStore.getState().setColorFormat(format)
      expect(usePreferencesStore.getState().colorFormat).toBe(format)
    }
  })

  it("deduplicates and canonically orders triggerBreakpoints", () => {
    usePreferencesStore
      .getState()
      .setTriggerBreakpoints(["2xl", "sm", "2xl", "md"])
    expect(usePreferencesStore.getState().triggerBreakpoints).toEqual([
      "sm",
      "md",
      "2xl",
    ])
  })

  it("leaves state unchanged when setSectionOpen receives the current value", () => {
    usePreferencesStore.getState().setSectionOpen("colors-base", true)
    let notifications = 0
    const unsubscribe = usePreferencesStore.subscribe(() => {
      notifications += 1
    })

    usePreferencesStore.getState().setSectionOpen("colors-base", true)
    unsubscribe()

    expect(notifications).toBe(0)
    expect(usePreferencesStore.getState().sectionStates["colors-base"]).toBe(
      true
    )
  })

  it("resets every preference back to initial defaults", () => {
    usePreferencesStore.getState().setColorFormat("hex")
    usePreferencesStore.getState().setCssExportMode("minimal")
    usePreferencesStore.getState().setPackageManager("bun")
    usePreferencesStore.getState().setThemeOverrideEnabled(false)

    expect(usePreferencesStore.getState().cssExportMode).toBe("minimal")

    usePreferencesStore.getState().resetPreferences()

    expect(usePreferencesStore.getState().colorFormat).toBe("oklch")
    expect(usePreferencesStore.getState().cssExportMode).toBe("full")
    expect(usePreferencesStore.getState().packageManager).toBe("pnpm")
    expect(usePreferencesStore.getState().themeOverrideEnabled).toBe(true)
  })
})
