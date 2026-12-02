// @vitest-environment happy-dom

// ColorSelectorPopover: Tailwind v4 list search & empty state, normalized
// color matching across hex/oklch syntaxes, List/Palette tab persistence,
// and immediate selection + close.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { usePreferencesStore } from "../../stores/preferences-store"
import { ColorSelectorPopover } from "./color-selector-popover"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement
const onChange = vi.fn<(color: string) => void>()

async function mount(currentColor: string) {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root?.render(
      <ColorSelectorPopover currentColor={currentColor} onChange={onChange} />
    )
  )
}

async function openPopover() {
  const trigger = container.querySelector<HTMLButtonElement>("button")!
  await act(async () => trigger.click())
  await vi.waitFor(() =>
    expect(
      document.querySelector('[data-slot="popover-content"]')
    ).not.toBeNull()
  )
}

beforeEach(() => {
  onChange.mockReset()
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  document.body.innerHTML = ""
})

describe("ColorSelectorPopover", () => {
  it("highlights the matching Tailwind v4 entry regardless of input color syntax and filters list view", async () => {
    // Hex equivalent of Tailwind v4 red-500 (`oklch(63.7% 0.237 25.331)`).
    await mount("#fb2c36")
    await openPopover()

    const checked = document.querySelector<HTMLElement>(
      '[role="option"][data-checked="true"]'
    )
    expect(checked?.textContent).toContain("red-500")

    // Search filters to a single match, and a miss renders the empty state.
    const input = document.querySelector<HTMLInputElement>(
      'input[placeholder="Search Tailwind colors..."]'
    )!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(input, "sky 400")
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
    const options = [...document.querySelectorAll('[role="option"]')]
    expect(options).toHaveLength(1)
    expect(options[0]?.textContent).toContain("sky-400")

    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(input, "no-such-color")
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(document.body.textContent).toContain("No Tailwind color found.")
  })

  it("persists switching to Palette view, selects a swatch, and closes the popover", async () => {
    await mount("#fb2c36")
    await openPopover()

    const paletteTab = [
      ...document.querySelectorAll<HTMLElement>('[role="tab"]'),
    ].find((tab) => tab.textContent?.includes("Palette view"))!
    await act(async () => paletteTab.click())
    expect(usePreferencesStore.getState().colorSelectorTab).toBe("palette")

    const red500 = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Select color red-500"]'
    )!
    expect(red500.getAttribute("aria-pressed")).toBe("true")

    const blue500 = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Select color blue-500"]'
    )!
    await act(async () => blue500.click())
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      "oklch(62.3% 0.214 259.815)"
    )
    await vi.waitFor(() =>
      expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    )
  })
})
