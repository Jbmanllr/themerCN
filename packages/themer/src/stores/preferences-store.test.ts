import { beforeEach, describe, expect, it } from "vitest"

import { usePreferencesStore } from "./preferences-store"

describe("usePreferencesStore Tailwind version and color format rules", () => {
  beforeEach(() => {
    usePreferencesStore.getState().resetPreferences()
  })

  it("atomically switches v4 oklch to hsl when changing to Tailwind v3", () => {
    let notifications = 0
    const unsubscribe = usePreferencesStore.subscribe(() => {
      notifications += 1
    })

    usePreferencesStore.getState().setTailwindVersion("3")
    unsubscribe()

    expect(notifications).toBe(1)
    expect(usePreferencesStore.getState().tailwindVersion).toBe("3")
    expect(usePreferencesStore.getState().colorFormat).toBe("hsl")
  })

  it("atomically upgrades v3 hsl back to oklch when changing to Tailwind v4", () => {
    usePreferencesStore.getState().setTailwindVersion("3")
    let notifications = 0
    const unsubscribe = usePreferencesStore.subscribe(() => {
      notifications += 1
    })

    usePreferencesStore.getState().setTailwindVersion("4")
    unsubscribe()

    expect(notifications).toBe(1)
    expect(usePreferencesStore.getState().tailwindVersion).toBe("4")
    expect(usePreferencesStore.getState().colorFormat).toBe("oklch")
  })

  it("preserves explicit hsl on v4 when re-selecting v4, and preserves hex across v3 -> v4", () => {
    usePreferencesStore.getState().setColorFormat("hsl")
    usePreferencesStore.getState().setTailwindVersion("4")
    expect(usePreferencesStore.getState().colorFormat).toBe("hsl")

    usePreferencesStore.getState().setTailwindVersion("3")
    usePreferencesStore.getState().setColorFormat("hex")
    usePreferencesStore.getState().setTailwindVersion("4")
    expect(usePreferencesStore.getState().tailwindVersion).toBe("4")
    expect(usePreferencesStore.getState().colorFormat).toBe("hex")
  })

  it("ignores unsupported oklch selection while on Tailwind v3", () => {
    usePreferencesStore.getState().setTailwindVersion("3")
    usePreferencesStore.getState().setColorFormat("oklch")
    expect(usePreferencesStore.getState().colorFormat).toBe("hsl")
  })
})
