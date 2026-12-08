// @vitest-environment happy-dom

// Typography and Other panels mount their controls lazily when a section is
// opened and commit shared length/shadow edits across both colour modes
// (while shadow colour and shadow opacity stay per-mode).
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { OtherPanel } from "./other-panel"
import { TypographyPanel } from "./typography-panel"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement

async function mount(element: React.ReactElement) {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(element))
}

async function openSection(title: string) {
  const button = [
    ...container.querySelectorAll<HTMLButtonElement>(
      "h3 button[aria-expanded]"
    ),
  ].find((el) => el.textContent?.includes(title))
  if (!button) throw new Error(`no section titled ${title}`)
  if (button.getAttribute("aria-expanded") === "false") {
    await act(async () => button.click())
  }
}

async function setNumberInput(labelText: string, value: string) {
  const label = [...container.querySelectorAll<HTMLLabelElement>("label")].find(
    (el) => el.textContent?.trim() === labelText
  )
  const id = label?.getAttribute("for")
  const input = id ? document.getElementById(id) : null
  if (!(input instanceof HTMLInputElement)) {
    throw new Error(`no input labelled ${labelText}`)
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set?.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
})

afterEach(async () => {
  vi.useRealTimers()
  await act(async () => root?.unmount())
  root = null
  container.remove()
})

describe("TypographyPanel and OtherPanel controls", () => {
  it("applies letter-spacing presets and numeric edits to both modes", async () => {
    await mount(<TypographyPanel />)
    await openSection("Letter Spacing")

    const wide = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Letter spacing presets"] button'
      ),
    ].find((button) => button.textContent?.trim() === "wide")
    await act(async () => wide?.click())

    expect(
      useEditorStore.getState().themeState.styles.light["letter-spacing"]
    ).toBe("0.025em")
    expect(
      useEditorStore.getState().themeState.styles.dark["letter-spacing"]
    ).toBe("0.025em")

    await setNumberInput("Custom Letter Spacing", "0.08")
    expect(
      useEditorStore.getState().themeState.styles.light["letter-spacing"]
    ).toBe("0.08em")
  })

  it("applies radius presets and shared shadow lengths across modes while keeping shadow colour and opacity per-mode", async () => {
    await mount(<OtherPanel />)
    await openSection("Radius")

    const xl = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Radius presets"] button'
      ),
    ].find((button) => button.textContent?.trim() === "xl")
    await act(async () => xl?.click())
    expect(useEditorStore.getState().themeState.styles.light.radius).toBe(
      "1rem"
    )
    expect(useEditorStore.getState().themeState.styles.dark.radius).toBe("1rem")

    await openSection("Shadow")
    await setNumberInput("Opacity", "0.4")
    await setNumberInput("Blur", "16")

    const afterLight = useEditorStore.getState().themeState.styles
    expect(afterLight.light["shadow-opacity"]).toBe("0.4")
    expect(afterLight.dark["shadow-opacity"]).toBe("0.25")
    expect(afterLight.light["shadow-blur"]).toBe("16px")
    expect(afterLight.dark["shadow-blur"]).toBe("16px")

    await act(async () => useEditorStore.getState().setCurrentMode("dark"))
    await setNumberInput("Opacity", "0.6")
    const afterDark = useEditorStore.getState().themeState.styles
    expect(afterDark.dark["shadow-opacity"]).toBe("0.6")
    expect(afterDark.light["shadow-opacity"]).toBe("0.4")

    await act(async () => useEditorStore.getState().setCurrentMode("light"))

    vi.useFakeTimers()
    const colorInput = container.querySelector<HTMLInputElement>(
      '[data-color-picker="shadow-color"] input:not([type="color"])'
    )
    if (!colorInput) throw new Error("no shadow-color text input")
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(colorInput, "#112233")
      colorInput.dispatchEvent(new Event("input", { bubbles: true }))
      vi.runAllTimers()
    })
    expect(
      useEditorStore.getState().themeState.styles.light["shadow-color"]
    ).toBe("#112233")
    expect(
      useEditorStore.getState().themeState.styles.dark["shadow-color"]
    ).not.toBe("#112233")
  })
})
