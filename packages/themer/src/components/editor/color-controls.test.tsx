// @vitest-environment happy-dom

// ColorControls: search filtering (forcing matching sections open without
// mutating stored sectionStates, empty state, Clear search), independent
// sidebar pickers (no Sidebar Sync toggle), and unset Host extraColors falling
// back to computed values on <html>.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { COLOR_INPUT_DEBOUNCE_MS } from "../../config/constants"
import { defaultThemeState } from "../../config/defaults"
import { configureExtraColors } from "../../config/extra-colors"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { ColorControls } from "./color-controls"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement

async function mount() {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(<ColorControls />))
}

async function typeSearch(value: string) {
  const input = container.querySelector<HTMLInputElement>(
    'input[aria-label="Search colors"]'
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set?.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

beforeEach(() => {
  configureExtraColors()
  document.documentElement.removeAttribute("style")
  useEditorStore.setState({
    ...useEditorStore.getInitialState(),
    themeState: defaultThemeState,
  })
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  document.documentElement.removeAttribute("style")
  configureExtraColors()
})

describe("ColorControls", () => {
  it("filters color groups by search, shows empty state on miss, and resets on Clear search", async () => {
    await mount()

    // Searching narrows to matching groups without mutating stored sectionStates.
    await typeSearch("destructive")
    expect(
      container.querySelector('[data-color-picker="destructive"]')
    ).not.toBeNull()
    expect(container.querySelector('[data-color-picker="chart-1"]')).toBeNull()
    expect(usePreferencesStore.getState().sectionStates).toEqual({})

    // Empty search result renders "No colors found".
    await typeSearch("zzzz-no-match")
    expect(container.textContent).toContain("No colors found")

    // Clear search restores all groups and clears UI store colorSearch.
    const clearButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Clear search"]'
    )!
    await act(async () => clearButton.click())
    expect(useThemerUIStore.getState().colorSearch).toBe("")
    expect(
      container.querySelector('[data-color-picker="primary"]')
    ).not.toBeNull()
    expect(
      container.querySelector('[data-color-picker="chart-1"]')
    ).not.toBeNull()
  })

  it("keeps sidebar and base colour pickers enabled with no Sidebar Sync toggle", async () => {
    await mount()

    const sidebarPrimary = container.querySelector<HTMLInputElement>(
      '[data-color-picker="sidebar-primary"] input[type="text"]'
    )!
    const basePrimary = container.querySelector<HTMLInputElement>(
      '[data-color-picker="primary"] input[type="text"]'
    )!
    expect(
      container.querySelector('[aria-label="Sync sidebar colors"]')
    ).toBeNull()
    expect(sidebarPrimary.disabled).toBe(false)
    expect(basePrimary.disabled).toBe(false)
  })

  it("shows computed <html> values for unset Host extra colours", async () => {
    document.documentElement.style.setProperty("--signal", "#3457ff")
    configureExtraColors([
      { title: "Brand", colors: [{ key: "signal", label: "Signal" }] },
    ])
    await mount()

    const signalInput = container.querySelector<HTMLInputElement>(
      '[data-color-picker="signal"] input[type="text"]'
    )!
    expect(signalInput.value).toBe("#3457ff")
  })

  it("displays and edits dark popover tokens in light mode under inverted-overlays", async () => {
    vi.useFakeTimers()
    try {
      useEditorStore.getState().updateColor("popover", "#f8fafc", "light")
      useEditorStore.getState().updateColor("popover", "#111827", "dark")
      useEditorStore.getState().setRegionPolarity("inverted-overlays")
      await mount()

      const popoverInput = container.querySelector<HTMLInputElement>(
        '[data-color-picker="popover"] input[type="text"]'
      )!
      expect(popoverInput.value).toBe("#111827")
      expect(
        container.querySelector(
          '[data-testid="themer-overlays-inverted-indicator"]'
        )?.textContent
      ).toContain("Showing Dark popover")

      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value"
        )?.set?.call(popoverInput, "#223344")
        popoverInput.dispatchEvent(new Event("input", { bubbles: true }))
      })
      await act(async () => vi.advanceTimersByTime(COLOR_INPUT_DEBOUNCE_MS))

      const { light, dark } = useEditorStore.getState().themeState.color
      expect(dark.popover).toBe("#223344")
      expect(light.popover).toBe("#f8fafc")
    } finally {
      vi.useRealTimers()
    }
  })

  it("cancels a pending debounced edit when switching Color mode so it never writes into the new mode", async () => {
    vi.useFakeTimers()
    try {
      useEditorStore.getState().updateColor("primary", "#112233", "light")
      useEditorStore.getState().updateColor("primary", "#112233", "dark")
      await mount()

      const primaryInput = container.querySelector<HTMLInputElement>(
        '[data-color-picker="primary"] input[type="text"]'
      )!
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value"
        )?.set?.call(primaryInput, "#ff0000")
        primaryInput.dispatchEvent(new Event("input", { bubbles: true }))
      })

      await act(async () => {
        useEditorStore.getState().setCurrentMode("dark")
      })
      await act(async () => vi.advanceTimersByTime(COLOR_INPUT_DEBOUNCE_MS * 2))

      expect(useEditorStore.getState().themeState.color.dark.primary).toBe(
        "#112233"
      )
      expect(useEditorStore.getState().themeState.color.light.primary).toBe(
        "#112233"
      )
    } finally {
      vi.useRealTimers()
    }
  })
})
