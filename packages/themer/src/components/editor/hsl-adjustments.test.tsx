// @vitest-environment happy-dom

// The HSL presets are a single-select group that is clipped to its first row
// while collapsed. Presets past that row used to stay in the tab order while
// clipped, and "Show more" did not say whether it was open. Pressing the
// selected preset again empties the group; that must keep the adjustment
// rather than write nothing. An adjustment is computed from the checkpoint
// (the theme before the first adjustment), not from the current styles.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { defaultThemeState } from "../../config/defaults"
import { hslPresets } from "../../utils/hsl-adjust"
import { useEditorStore } from "../../stores/editor-store"
import { HSLAdjustments } from "./hsl-adjustments"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement

const preset = (label: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
const presetButtons = () => hslPresets.map((item) => preset(item.label))
const showMore = () =>
  [...container.querySelectorAll("button")].find((button) =>
    button.textContent?.includes("presets")
  )!

function numericInput(label: string): HTMLInputElement {
  const labelEl = [...container.querySelectorAll("label")].find(
    (el) => el.textContent?.trim() === label
  )
  const input = labelEl ? document.getElementById(labelEl.htmlFor) : null
  if (!(input instanceof HTMLInputElement)) {
    throw new Error(`missing numeric input for "${label}"`)
  }
  return input
}

async function setNumeric(label: string, value: string) {
  const input = numericInput(label)
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set?.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  useEditorStore.setState({
    themeState: defaultThemeState,
    history: [],
    future: [],
  })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(<HSLAdjustments />))
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  vi.useRealTimers()
})

describe("HSLAdjustments presets", () => {
  it("hides the presets past the first row while collapsed, so focus cannot land on them", async () => {
    const hiddenWhileCollapsed = presetButtons().map((button) =>
      button.className.split(/\s+/u).includes("hidden")
    )
    // The first row (five presets) is always shown; the last ones are hidden at
    // every width.
    expect(hiddenWhileCollapsed.slice(0, 5)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ])
    expect(hiddenWhileCollapsed.slice(13).every(Boolean)).toBe(true)

    await act(async () => showMore().click())
    expect(
      presetButtons().some((button) =>
        button.className.split(/\s+/u).includes("hidden")
      )
    ).toBe(false)
  })

  it("says whether the grid is open and which grid the button controls", async () => {
    const group = container.querySelector('[aria-label="HSL presets"]')
    expect(group?.id).toBeTruthy()
    expect(showMore().getAttribute("aria-controls")).toBe(group?.id)
    expect(showMore().getAttribute("aria-expanded")).toBe("false")
    expect(showMore().textContent).toContain("Show more presets")

    await act(async () => showMore().click())
    expect(showMore().getAttribute("aria-expanded")).toBe("true")
    expect(showMore().textContent).toContain("Hide presets")
  })

  it("applies a preset from the checkpoint, and keeps it when the pressed preset is clicked again", async () => {
    const beforeLight = useEditorStore.getState().themeState.color.light
    const beforeDark = useEditorStore.getState().themeState.color.dark
    await act(async () => preset("Hue Invert").click())
    await act(async () => vi.advanceTimersByTime(10))

    let state = useEditorStore.getState()
    expect(state.themeState.color.hslAdjustments).toEqual({
      hueShift: 180,
      saturationScale: 1,
      lightnessScale: 1,
    })
    expect(state.themeState.color.light.primary).not.toBe(beforeLight.primary)
    // The theme colors before the first adjustment are kept inside color.checkpoint.
    expect(state.themeState.color.checkpoint?.light).toEqual(beforeLight)
    expect(state.themeState.color.checkpoint?.dark).toEqual(beforeDark)

    await act(async () => preset("Hue Invert").click())
    await act(async () => vi.advanceTimersByTime(10))
    state = useEditorStore.getState()
    expect(state.themeState.color.hslAdjustments).toEqual({
      hueShift: 180,
      saturationScale: 1,
      lightnessScale: 1,
    })
  })

  it("updates hue, saturation, and lightness through their numeric inputs and cancels pending debounces on unmount", async () => {
    await setNumeric("Hue Shift", "45")
    await act(async () => vi.advanceTimersByTime(10))
    expect(
      useEditorStore.getState().themeState.color.hslAdjustments.hueShift
    ).toBe(45)

    await setNumeric("Saturation Multiplier", "1.5")
    await act(async () => vi.advanceTimersByTime(10))
    expect(
      useEditorStore.getState().themeState.color.hslAdjustments.saturationScale
    ).toBe(1.5)

    await setNumeric("Lightness Multiplier", "0.8")
    await act(async () => vi.advanceTimersByTime(10))
    expect(
      useEditorStore.getState().themeState.color.hslAdjustments.lightnessScale
    ).toBe(0.8)

    // Unmounting before the 10ms debounce fires cancels the pending commit.
    await setNumeric("Hue Shift", "-90")
    await act(async () => root?.unmount())
    root = null
    await act(async () => vi.advanceTimersByTime(20))
    expect(
      useEditorStore.getState().themeState.color.hslAdjustments.hueShift
    ).toBe(45)
  })

  it("merges rapid edits across different sliders and blur within the debounce window, and cancels on external Theme changes", async () => {
    // Start from Grayscale (saturationScale: 0), then rapidly edit saturation, blur, and edit hue within 10ms.
    await act(async () => preset("Grayscale").click())
    await act(async () => vi.advanceTimersByTime(10))
    expect(
      useEditorStore.getState().themeState.color.hslAdjustments.saturationScale
    ).toBe(0)

    await setNumeric("Saturation Multiplier", "1")
    await act(async () => {
      numericInput("Saturation Multiplier").dispatchEvent(
        new FocusEvent("focusout", { bubbles: true })
      )
    })
    await setNumeric("Hue Shift", "120")
    await act(async () => vi.advanceTimersByTime(10))

    expect(useEditorStore.getState().themeState.color.hslAdjustments).toEqual({
      hueShift: 120,
      saturationScale: 1,
      lightnessScale: 1,
    })

    // An external Theme change (Reset to preset) within the 10ms debounce cancels the pending commit and resets displayed inputs.
    await setNumeric("Hue Shift", "-60")
    expect(numericInput("Hue Shift").value).toBe("-60")
    await act(async () => {
      useEditorStore.getState().resetToCurrentPreset()
    })
    await act(async () => vi.advanceTimersByTime(20))
    expect(useEditorStore.getState().themeState.color.hslAdjustments).toEqual({
      hueShift: 0,
      saturationScale: 1,
      lightnessScale: 1,
    })
    expect(numericInput("Hue Shift").value).toBe("0")
  })
})
