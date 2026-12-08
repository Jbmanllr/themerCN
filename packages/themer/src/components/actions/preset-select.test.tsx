// @vitest-environment happy-dom

// The preset control is a combobox with arrows either side of it. Each of the
// three has to be named for assistive technology (the trigger carried only
// swatches and a label that changes), and the arrows step through the list.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  configurePresets,
  getPresetIds,
  getPresetLabel,
} from "../../config/presets"
import { FLAGSHIP_PRESET_IDS } from "../../config/flagship-presets"
import { useEditorStore } from "../../stores/editor-store"
import type { ThemePreset } from "../../types"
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
  configurePresets({})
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

  it("renders Flagship then Classic Catalog (omitting App Presets when no Host presets exist) in exact group order", async () => {
    await act(async () => byTestId("themer-preset-trigger").click())
    await vi.waitFor(() =>
      expect(
        document.querySelector('[data-testid="themer-preset-count"]')
      ).not.toBeNull()
    )

    expect(
      document.querySelector('[data-testid="themer-preset-count"]')?.textContent
    ).toBe("58 themes")

    const headings = Array.from(
      document.querySelectorAll<HTMLElement>("[cmdk-group-heading]"),
      (el) => el.textContent?.trim()
    )
    expect(headings).toEqual(["Flagship", "Classic Catalog"])

    const groups = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="command-group"]')
    )
    const flagshipLabels = Array.from(
      groups[0]!.querySelectorAll<HTMLElement>('[role="option"]'),
      (el) => el.textContent?.trim()
    )
    expect(flagshipLabels).toEqual(
      FLAGSHIP_PRESET_IDS.map((id) => getPresetLabel(id))
    )

    const catalogOptions = Array.from(
      groups[1]!.querySelectorAll<HTMLElement>('[role="option"]'),
      (el) => el.textContent?.trim()
    )
    expect(catalogOptions[0]).toBe("Default")
    expect(catalogOptions).toHaveLength(43)
  })

  it("renders App Presets first with defaultPreset promoted, updates when only defaultPreset changes, and hides empty groups on search", async () => {
    const hostPresets: readonly ThemePreset[] = [
      {
        id: "host-zeta",
        label: "Zeta Studio",
        styles: { light: { primary: "#111111" }, dark: {} },
      },
      {
        id: "host-alpha",
        label: "Alpha Studio",
        styles: { light: { primary: "#222222" }, dark: {} },
      },
    ]

    configurePresets({ presets: hostPresets, defaultPreset: "host-alpha" })
    await act(async () => {
      useEditorStore.getState().applyThemePreset("host-alpha")
      root?.render(<PresetSelect />)
    })

    // Prev/Next cycling follows exact group order: host-alpha -> host-zeta -> clean (first Flagship).
    await act(async () => byTestId("themer-preset-next").click())
    expect(appliedPreset()).toBe("host-zeta")
    await act(async () => byTestId("themer-preset-next").click())
    expect(appliedPreset()).toBe("clean")

    // Open popover and verify all 3 groups in exact order.
    await act(async () => byTestId("themer-preset-trigger").click())
    await vi.waitFor(() =>
      expect(document.querySelectorAll("[cmdk-group-heading]").length).toBe(3)
    )
    const headings = Array.from(
      document.querySelectorAll<HTMLElement>("[cmdk-group-heading]"),
      (el) => el.textContent?.trim()
    )
    expect(headings).toEqual(["App Presets", "Flagship", "Classic Catalog"])

    const appGroupOptions = Array.from(
      document
        .querySelectorAll<HTMLElement>('[data-slot="command-group"]')[0]!
        .querySelectorAll<HTMLElement>('[role="option"]'),
      (el) => el.textContent?.trim()
    )
    expect(appGroupOptions).toEqual(["Alpha Studio", "Zeta Studio"])

    // Search filters in exact group order and hides groups with zero matches.
    const search = document.querySelector<HTMLInputElement>(
      'input[placeholder="Search themes..."]'
    )!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(search, "studio")
      search.dispatchEvent(new Event("input", { bubbles: true }))
    })
    const filteredHeadings = Array.from(
      document.querySelectorAll<HTMLElement>("[cmdk-group-heading]"),
      (el) => el.textContent?.trim()
    )
    expect(filteredHeadings).toEqual(["App Presets"])
    expect(
      document.querySelector('[data-testid="themer-preset-count"]')?.textContent
    ).toBe("2 themes")

    // Keyboard navigation (ArrowDown + Enter) selects the next item in group order.
    await act(async () => {
      search.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })
      )
    })
    await act(async () => {
      search.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      )
    })
    expect(appliedPreset()).toBe("host-zeta")

    // Changing ONLY defaultPreset with the exact same presets array invalidates
    // cached order and promotes Zeta Studio to index 0 on next open.
    configurePresets({ presets: hostPresets, defaultPreset: "host-zeta" })
    await act(async () => root?.render(<PresetSelect />))
    await act(async () => byTestId("themer-preset-trigger").click())
    await vi.waitFor(() =>
      expect(
        document.querySelectorAll('[data-slot="command-group"]').length
      ).toBe(3)
    )
    const reorderedAppOptions = Array.from(
      document
        .querySelectorAll<HTMLElement>('[data-slot="command-group"]')[0]!
        .querySelectorAll<HTMLElement>('[role="option"]'),
      (el) => el.textContent?.trim()
    )
    expect(reorderedAppOptions).toEqual(["Zeta Studio", "Alpha Studio"])
  })
})
