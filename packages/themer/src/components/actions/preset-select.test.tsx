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
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemePreset } from "../../types"
import {
  APPLY_SCOPE_FULL,
  APPLY_SCOPE_VISUAL_IDENTITY,
} from "../../types/design-axes"
import { ColorPaletteGrid } from "../panels/color-palette-grid"
import { ThemerActionButton } from "./themer-actions"
import { PresetSelect } from "./preset-select"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement
const appliedPreset = () => useEditorStore.getState().themeState.presetId

const byTestId = (id: string) =>
  container.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!

beforeEach(async () => {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  useThemerUIStore.setState({
    ...useThemerUIStore.getInitialState(),
    applyScope: APPLY_SCOPE_FULL,
  })
  useEditorStore.setState({
    ...useEditorStore.getInitialState(),
  })
  useEditorStore.getState().applyThemePreset(getPresetIds()[0]!)
  await act(async () => root?.render(<PresetSelect />))
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  configurePresets({})
  vi.useRealTimers()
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
      useEditorStore.getState().updateColor("primary", "#ff0000")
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
        color: { light: { primary: "#111111" } },
      },
      {
        id: "host-alpha",
        label: "Alpha Studio",
        color: { light: { primary: "#222222" } },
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

  it("exposes composable ApplyScope shortcuts, folded Custom scope domain locks, Keep Framing & Finish toggle, conditional scope strip, Custom mix provenance, and dynamic Reset to <Preset>", async () => {
    // Full scope pays zero vertical tax: conditional scope strip is NOT rendered.
    expect(
      container.querySelector('[data-testid="themer-preset-scope-strip"]')
    ).toBeNull()

    // Anchor on `classic` (full theme).
    await act(async () => {
      useEditorStore.getState().applyThemePreset("classic")
    })
    const classicFraming = useEditorStore.getState().themeState.framing

    // Open popover and switch scope via Classic Catalog's Keep Framing & Finish toggle.
    await act(async () => byTestId("themer-preset-trigger").click())
    await vi.waitFor(() =>
      expect(
        document.querySelector('[data-testid="themer-keep-framing-toggle"]')
      ).not.toBeNull()
    )
    await act(async () => {
      document
        .querySelector<HTMLButtonElement>(
          '[data-testid="themer-keep-framing-toggle"]'
        )
        ?.click()
    })
    expect(useThemerUIStore.getState().applyScope).toEqual(
      APPLY_SCOPE_VISUAL_IDENTITY
    )

    // Conditional 26px scope strip appears while partial scope is active.
    const strip = container.querySelector(
      '[data-testid="themer-preset-scope-strip"]'
    )
    expect(strip).not.toBeNull()
    expect(strip?.textContent).toContain("Colors & Type")

    // Expand folded Custom scope… and verify per-domain locks prevent an empty mask.
    await act(async () => {
      document
        .querySelector<HTMLButtonElement>(
          '[data-testid="themer-scope-custom-toggle"]'
        )
        ?.click()
    })
    const typeLock = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-scope-domain-typography"]'
    )!
    const colorLock = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-scope-domain-color"]'
    )!
    await act(async () => typeLock.click())
    expect(useThemerUIStore.getState().applyScope).toEqual(["color"])
    // Last remaining unlocked domain cannot be toggled off.
    expect(colorLock.disabled).toBe(true)

    // Switch back to Colors & Type shortcut and pick `amethyst-haze`:
    // keeps `classic` framing, updates colors, commits in 1 undo step, shows "Custom mix".
    await act(async () => {
      document
        .querySelector<HTMLButtonElement>(
          '[data-testid="themer-scope-colors-type"]'
        )
        ?.click()
    })
    const historyBefore = useEditorStore.getState().history.length
    const amethystOption = [
      ...document.querySelectorAll<HTMLElement>('[role="option"]'),
    ].find((el) => el.textContent?.trim() === "Amethyst Haze")!
    await act(async () => amethystOption.click())

    const mixedState = useEditorStore.getState().themeState
    expect(mixedState.presetId).toBe("classic")
    expect(mixedState.framing).toEqual(classicFraming)
    expect(mixedState.color.paletteId).toBe("amethyst-haze")
    expect(mixedState.appliedMix).toEqual({
      color: "amethyst-haze",
      typography: "amethyst-haze",
    })
    expect(useEditorStore.getState().history.length).toBe(historyBefore + 1)
    expect(byTestId("themer-preset-trigger").textContent).toContain(
      "Custom mix"
    )
    expect(byTestId("themer-preset-trigger").getAttribute("title")).toContain(
      "Amethyst Haze"
    )

    // Closed-popover Next arrow obeys partial applyScope (preserves framing).
    await act(async () => byTestId("themer-preset-next").click())
    expect(useEditorStore.getState().themeState.framing).toEqual(classicFraming)
    expect(useEditorStore.getState().themeState.presetId).toBe("classic")

    // Dynamic Reset button reads "Reset to Classic (full theme)" when mixed.
    const resetHost = document.createElement("div")
    document.body.append(resetHost)
    const resetRoot = createRoot(resetHost)
    await act(async () => resetRoot.render(<ThemerActionButton id="reset" />))
    const resetBtn = resetHost.querySelector<HTMLButtonElement>("button")!
    expect(resetBtn.getAttribute("aria-label")).toBe(
      "Reset to Classic (full theme)"
    )
    await act(async () => resetRoot.unmount())
    resetHost.remove()

    // Clicking "Full theme" inside the conditional strip resets scope back to all 5.
    const resetScopeBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-preset-scope-reset"]'
    )!
    await act(async () => resetScopeBtn.click())
    expect(useThemerUIStore.getState().applyScope).toEqual(APPLY_SCOPE_FULL)
    expect(
      container.querySelector('[data-testid="themer-preset-scope-strip"]')
    ).toBeNull()
  })

  it("auditions presets live via unified previewThemeState (60ms hover, 0ms focus) with zero history writes and clean clear on mouseleave/Escape", async () => {
    vi.useFakeTimers()
    await act(async () => {
      useEditorStore.getState().applyThemePreset("classic")
    })
    const historyBefore = useEditorStore.getState().history.length

    await act(async () => byTestId("themer-preset-trigger").click())
    const luminousOption = [
      ...document.querySelectorAll<HTMLElement>('[role="option"]'),
    ].find((el) => el.textContent?.trim() === "Luminous")!
    expect(luminousOption).toBeDefined()

    // Pointer hover is debounced ~60ms (React maps onMouseEnter/onMouseLeave to mouseover/mouseout).
    await act(async () => {
      luminousOption.dispatchEvent(
        new MouseEvent("mouseover", { bubbles: true })
      )
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()

    await act(async () => {
      vi.advanceTimersByTime(65)
    })
    expect(useEditorStore.getState().previewThemeState?.presetId).toBe(
      "luminous"
    )
    expect(useEditorStore.getState().history.length).toBe(historyBefore)

    // Mouseleave clears preview immediately.
    const list = document.querySelector<HTMLElement>(
      '[data-slot="command-list"]'
    )!
    await act(async () => {
      list.dispatchEvent(
        new MouseEvent("mouseout", {
          bubbles: true,
          relatedTarget: document.body,
        })
      )
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()

    // Keyboard focus previews immediately (0ms; React maps onFocus to focusin).
    await act(async () => {
      luminousOption.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
    })
    expect(useEditorStore.getState().previewThemeState?.presetId).toBe(
      "luminous"
    )
    expect(useEditorStore.getState().history.length).toBe(historyBefore)

    // Escape / popover close clears preview cleanly.
    await act(async () => {
      luminousOption.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()
  })

  it("previews uppercase and space-containing Host preset IDs on keyboard nav and clears preview when CommandInput blurs", async () => {
    const hostPresets: readonly ThemePreset[] = [
      {
        id: "Acme Brand",
        label: "Acme Brand",
        color: { light: { primary: "#123456" } },
      },
      {
        id: "StudioPro",
        label: "Studio Pro",
        color: { light: { primary: "#654321" } },
      },
    ]

    configurePresets({ presets: hostPresets, defaultPreset: "Acme Brand" })
    await act(async () => {
      useEditorStore.getState().applyThemePreset("Acme Brand")
      root?.render(<PresetSelect />)
    })

    await act(async () => byTestId("themer-preset-trigger").click())
    await vi.waitFor(() =>
      expect(
        document.querySelector('input[placeholder="Search themes..."]')
      ).not.toBeNull()
    )

    const search = document.querySelector<HTMLInputElement>(
      'input[placeholder="Search themes..."]'
    )!

    // ArrowDown moves active item to StudioPro (mixed-case ID) and triggers exact focus preview.
    await act(async () => {
      search.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })
      )
    })
    expect(useEditorStore.getState().previewThemeState?.presetId).toBe(
      "StudioPro"
    )

    // ArrowUp moves back to "Acme Brand" (uppercase + space ID) and resolves exact presetId.
    await act(async () => {
      search.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true })
      )
    })
    expect(useEditorStore.getState().previewThemeState?.presetId).toBe(
      "Acme Brand"
    )

    // Blurring the search input clears previewThemeState so no stale preview leaks.
    await act(async () => {
      search.dispatchEvent(
        new FocusEvent("focusout", { bubbles: true, relatedTarget: null })
      )
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()
  })

  it("suppresses synthetic mouseenter on ColorPaletteGrid at the same pointer coordinate when the Preset popover dismisses", async () => {
    vi.useFakeTimers()
    await act(async () =>
      root?.render(
        <>
          <PresetSelect />
          <ColorPaletteGrid />
        </>
      )
    )

    await act(async () => byTestId("themer-preset-trigger").click())
    const cyberpunkOption = [
      ...document.querySelectorAll<HTMLElement>('[role="option"]'),
    ].find((el) => el.textContent?.trim() === "Cyberpunk")!
    expect(cyberpunkOption).toBeDefined()

    // Hover Cyberpunk inside the popover at (120, 410).
    await act(async () => {
      cyberpunkOption.dispatchEvent(
        new MouseEvent("mouseover", {
          bubbles: true,
          clientX: 120,
          clientY: 410,
        })
      )
      vi.advanceTimersByTime(65)
    })
    expect(useEditorStore.getState().previewThemeState?.presetId).toBe(
      "cyberpunk"
    )

    // Dismiss the popover via Escape while the cursor remains stationary at (120, 410).
    await act(async () => {
      cyberpunkOption.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()

    // Browser fires synthetic mouseover on the revealed palette swatch at the exact same coordinate.
    const classicSwatch = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-palette-swatch-classic"]'
    )!
    expect(classicSwatch).not.toBeNull()
    await act(async () => {
      classicSwatch.dispatchEvent(
        new MouseEvent("mouseover", {
          bubbles: true,
          clientX: 120,
          clientY: 410,
        })
      )
    })
    await act(async () => {
      vi.advanceTimersByTime(65)
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()

    // Moving the pointer to a new coordinate (after leaving/entering a sibling swatch) resumes hover previews.
    const cleanSwatch = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-palette-swatch-clean"]'
    )!
    expect(cleanSwatch).not.toBeNull()
    await act(async () => {
      cleanSwatch.dispatchEvent(
        new MouseEvent("mouseover", {
          bubbles: true,
          clientX: 190,
          clientY: 410,
        })
      )
      vi.advanceTimersByTime(65)
    })
    expect(useEditorStore.getState().previewThemeState?.color.paletteId).toBe(
      "clean"
    )
  })

  it("keeps Enter on Apply Scope buttons from selecting the highlighted preset (A-F06)", async () => {
    const initialPreset = appliedPreset()
    await act(async () => byTestId("themer-preset-trigger").click())
    await vi.waitFor(() =>
      expect(
        document.querySelector('[data-testid="themer-scope-colors-type"]')
      ).not.toBeNull()
    )

    const colorsTypeBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-scope-colors-type"]'
    )!
    await act(async () => {
      colorsTypeBtn.focus()
      const enter = new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
      })
      colorsTypeBtn.dispatchEvent(enter)
      if (!enter.defaultPrevented) {
        colorsTypeBtn.click()
      }
    })

    expect(useThemerUIStore.getState().applyScope).toEqual(
      APPLY_SCOPE_VISUAL_IDENTITY
    )
    expect(appliedPreset()).toBe(initialPreset)
    // Popover stayed open because no preset was applied.
    expect(
      document.querySelector('[data-testid="themer-scope-colors-type"]')
    ).not.toBeNull()
  })

  it("clears active transient preview when search query filters presets (A-F07)", async () => {
    await act(async () => byTestId("themer-preset-trigger").click())
    const search = await vi.waitFor(() => {
      const el = document.querySelector<HTMLInputElement>(
        'input[placeholder="Search themes..."]'
      )
      if (!el) throw new Error("no search")
      return el
    })

    await act(async () => {
      search.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })
      )
    })
    expect(useEditorStore.getState().previewThemeState).not.toBeNull()

    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(search, "zzz-no-match")
      search.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()
  })

  it("resets searchValue when popover dismisses via Escape so closed Prev/Next cycling works (N-14)", async () => {
    const ids = getPresetIds()
    await act(async () => byTestId("themer-preset-trigger").click())
    const search = await vi.waitFor(() => {
      const el = document.querySelector<HTMLInputElement>(
        'input[placeholder="Search themes..."]'
      )
      if (!el) throw new Error("no search")
      return el
    })

    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(search, "zzz-no-preset")
      search.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(document.body.textContent).toContain("No theme found.")

    await act(async () => {
      search.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
    })
    await vi.waitFor(() =>
      expect(
        document.querySelector('input[placeholder="Search themes..."]')
      ).toBeNull()
    )

    // Next theme arrow must step cleanly across the full preset list!
    await act(async () => byTestId("themer-preset-next").click())
    expect(appliedPreset()).toBe(ids[1])
  })
})
