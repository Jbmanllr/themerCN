// @vitest-environment happy-dom

// The preset control is a combobox with arrows either side of it. Each of the
// three has to be named for assistive technology (the trigger carried only
// swatches and a label that changes), and the arrows step through the list.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { getPresetIds } from "../../config/presets"
import { useEditorStore } from "../../stores/editor-store"
import { PresetSelect } from "./preset-select"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement
const appliedPreset = () => useEditorStore.getState().themeState.preset

const byTestId = (id: string) =>
  container.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!

beforeEach(async () => {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  useEditorStore.getState().applyThemePreset(getPresetIds()[0]!)
  await act(async () => root?.render(<PresetSelect />))
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
})

describe("PresetSelect", () => {
  it("names the trigger and both arrows", () => {
    expect(byTestId("themer-preset-trigger").getAttribute("aria-label")).toBe(
      "Theme preset"
    )
    expect(byTestId("themer-preset-trigger").getAttribute("role")).toBe(
      "combobox"
    )
    expect(byTestId("themer-preset-previous").getAttribute("aria-label")).toBe(
      "Previous theme"
    )
    expect(byTestId("themer-preset-next").getAttribute("aria-label")).toBe(
      "Next theme"
    )
  })

  it("steps to the next preset, and from the first back around to the last", async () => {
    const ids = getPresetIds()
    expect(ids.length).toBeGreaterThan(2)

    await act(async () => byTestId("themer-preset-next").click())
    expect(appliedPreset()).toBe(ids[1])

    await act(async () => byTestId("themer-preset-previous").click())
    expect(appliedPreset()).toBe(ids[0])
    await act(async () => byTestId("themer-preset-previous").click())
    expect(appliedPreset()).toBe(ids.at(-1))
  })

  it("opens the popover, searches presets, selects one, clears search, and marks unsaved edits with *", async () => {
    await act(async () => byTestId("themer-preset-trigger").click())
    await vi.waitFor(() =>
      expect(
        document.querySelector('input[placeholder="Search themes..."]')
      ).not.toBeNull()
    )

    const search = document.querySelector<HTMLInputElement>(
      'input[placeholder="Search themes..."]'
    )!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(search, "brutalism")
      search.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(
      document.querySelector('[data-testid="themer-preset-count"]')?.textContent
    ).toBe("1 theme")

    const option = document.querySelector<HTMLElement>('[role="option"]')!
    await act(async () => option.click())
    expect(appliedPreset()).toBe("neo-brutalism")
    await vi.waitFor(() =>
      expect(
        document.querySelector('input[placeholder="Search themes..."]')
      ).toBeNull()
    )

    // Editing a colour marks the preset trigger with *.
    await act(async () => {
      useEditorStore.getState().updateModeStyle("primary", "#ff0000")
    })
    expect(byTestId("themer-preset-trigger").textContent).toContain("*")

    // Searching with no match renders empty state.
    await act(async () => byTestId("themer-preset-trigger").click())
    await vi.waitFor(() =>
      expect(
        document.querySelector('input[placeholder="Search themes..."]')
      ).not.toBeNull()
    )
    const search2 = document.querySelector<HTMLInputElement>(
      'input[placeholder="Search themes..."]'
    )!
    expect(search2.value).toBe("")
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(search2, "zzz-no-preset")
      search2.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(document.body.textContent).toContain("No theme found.")
  })
})
