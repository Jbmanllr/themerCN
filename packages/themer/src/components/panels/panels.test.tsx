// @vitest-environment happy-dom

// The 4 redesigned panels (Colors, Framing, Finish & Depth, Type & Motion):
// Layer 2 Design Axes, collapsible Layer 3 precision disclosures with Derived /
// Override badges and 1-click Reset, bidirectionally synced chips & sliders,
// inline Component Family override chips, and preserved HSL / Color / Font /
// Radius / Spacing / Shadow controls.
import * as React from "react"
import { act } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { COMPONENT_FAMILY_IDS } from "../../types/families"
import { ColorsPanel } from "./colors-panel"
import { FinishPanel } from "./finish-panel"
import { FramingPanel } from "./framing-panel"
import { TypePanel } from "./type-panel"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement

async function mount(element: React.ReactElement) {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  await act(async () =>
    root?.render(
      <QueryClientProvider client={queryClient}>{element}</QueryClientProvider>
    )
  )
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

async function clickToggle(groupLabel: string, itemText: string) {
  const button = [
    ...container.querySelectorAll<HTMLButtonElement>(
      `[aria-label="${groupLabel}"] button`
    ),
  ].find(
    (el) => el.textContent?.trim().toLowerCase() === itemText.toLowerCase()
  )
  if (!button) {
    throw new Error(`no toggle "${itemText}" inside group "${groupLabel}"`)
  }
  await act(async () => button.click())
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
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
})

afterEach(async () => {
  vi.useRealTimers()
  await act(async () => root?.unmount())
  root = null
  container.remove()
})

describe("4-panel Themer UI controls", () => {
  it("ColorsPanel edits Neutral Tint, Contrast Level, Layer 3 Color & Region Precision with Reset, inline family chips, and preserves Primary & Secondary color controls", async () => {
    await mount(<ColorsPanel />)

    await clickToggle("Neutral Tint", "warm")
    expect(useEditorStore.getState().themeState.color.neutralTint).toBe("warm")

    await clickToggle("Contrast Level", "high")
    expect(useEditorStore.getState().themeState.color.contrastLevel).toBe(
      "high"
    )

    // Primary & Secondary is directly reachable on Colors without extra nesting (apps/vite @smoke).
    await openSection("Primary & Secondary")
    const primaryLabel = [
      ...container.querySelectorAll<HTMLLabelElement>("label"),
    ].find((el) => el.textContent?.trim() === "Primary")
    expect(primaryLabel).toBeTruthy()

    // Layer 3 Color & Region Precision: Accent Chroma + Region Polarity override & Reset.
    await openSection("Color & Region Precision")
    await clickToggle("Accent Chroma", "vivid")
    expect(useEditorStore.getState().themeState.color.accentChroma).toBe(
      "vivid"
    )
    const resetChroma = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Reset Accent Chroma"]'
    )
    expect(resetChroma).not.toBeNull()
    await act(async () => resetChroma?.click())
    expect(useEditorStore.getState().themeState.color.accentChroma).toBe(
      "balanced"
    )

    await clickToggle("Region Polarity", "Synced Sidebar")
    expect(useEditorStore.getState().themeState.color.regionPolarity).toBe(
      "synced-sidebar"
    )

    // Inline family override chip opens Contextual Drawer for that family.
    const cardsChip = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-chip-cards"]'
    )
    expect(cardsChip).not.toBeNull()
    await act(async () => cardsChip?.click())
    expect(useThemerUIStore.getState().activeFamilyDrawer).toBe("cards")
  })

  it("FramingPanel edits Container Framing, Control Shape, Density, Radius presets, Geometry Precision chips/sliders with Reset, and Base Spacing", async () => {
    await mount(<FramingPanel />)

    const framingButtons = container.querySelectorAll(
      '[aria-label="Container Framing"] button'
    )
    expect(framingButtons).toHaveLength(8)

    await clickToggle("Container Framing", "nested")
    expect(useEditorStore.getState().themeState.framing.envelope).toBe("nested")

    await clickToggle("Control Shape", "pill")
    expect(useEditorStore.getState().themeState.framing.controlShape).toBe(
      "pill"
    )

    await clickToggle("Density", "compact")
    expect(useEditorStore.getState().themeState.framing.density).toBe("compact")

    // Border Radius presets & live concentric R_inner readout.
    await openSection("Border Radius")
    await clickToggle("Radius presets", "xl")
    expect(useEditorStore.getState().themeState.framing.radius).toBe("1rem")
    expect(container.textContent).toContain("Inner radius")

    // Layer 3 Geometry Precision: bidirectional Border Width chips <-> slider + Reset.
    await openSection("Geometry Precision")
    await clickToggle("Corner Shape", "squircle")
    expect(useEditorStore.getState().themeState.framing.cornerShape).toBe(
      "squircle"
    )
    await clickToggle("Border Width presets", "2px")
    expect(useEditorStore.getState().themeState.finish.borderWidth).toBe("2px")
    await setNumberInput("Border Width", "3")
    expect(useEditorStore.getState().themeState.finish.borderWidth).toBe("3px")
    const resetBorder = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Reset Border Width"]'
    )
    await act(async () => resetBorder?.click())
    expect(
      useEditorStore.getState().themeState.finish.borderWidth
    ).toBeUndefined()

    // Base Spacing section.
    await openSection("Base Spacing")
    await clickToggle("Spacing presets", "relaxed")
    expect(useEditorStore.getState().themeState.framing.spacing).toBe("0.35rem")
  })

  it("FinishPanel edits Finish, Field Fill, preserves Explicit Pins on profile switch, supports recipe reset, and edits per-mode Shadow opacity", async () => {
    await mount(<FinishPanel />)

    await clickToggle("Finish", "glazed")
    expect(useEditorStore.getState().themeState.finish.profile).toBe("glazed")

    await clickToggle("Field Fill", "filled")
    expect(useEditorStore.getState().themeState.finish.fieldFill).toBe("filled")

    await openSection("Surface Physics Precision")
    await clickToggle("Material", "liquid-glass")
    expect(useEditorStore.getState().themeState.finish.material).toBe(
      "liquid-glass"
    )
    await setNumberInput("Glass Blur", "24")
    expect(useEditorStore.getState().themeState.finish.glassBlurPx).toBe(24)

    // v2 pin preservation: switching Finish profile preserves Explicit Pins.
    await clickToggle("Finish", "soft")
    expect(useEditorStore.getState().themeState.finish.profile).toBe("soft")
    expect(useEditorStore.getState().themeState.finish.material).toBe(
      "liquid-glass"
    )
    expect(useEditorStore.getState().themeState.finish.glassBlurPx).toBe(24)

    // Explicit reset clears finish pins in one undo step.
    await act(async () =>
      useEditorStore.getState().resetRecipeDefaults("finish")
    )
    expect(useEditorStore.getState().themeState.finish.material).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.finish.glassBlurPx
    ).toBeUndefined()

    // Shadows section keeps shadow-opacity and shadow-color per-mode while blur is shared.
    await openSection("Shadows")
    await setNumberInput("Opacity", "0.4")
    await setNumberInput("Blur", "16")

    const afterLight = useEditorStore.getState().themeState.finish.shadows
    expect(afterLight?.light.opacity).toBe("0.4")
    expect(afterLight?.dark.opacity).toBe("0.25")
    expect(afterLight?.blur).toBe("16px")

    await act(async () => useEditorStore.getState().setCurrentMode("dark"))
    await setNumberInput("Opacity", "0.6")
    const afterDark = useEditorStore.getState().themeState.finish.shadows
    expect(afterDark?.dark.opacity).toBe("0.6")
    expect(afterDark?.light.opacity).toBe("0.4")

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
      useEditorStore.getState().themeState.finish.shadows?.light.color
    ).toBe("#112233")
    expect(
      useEditorStore.getState().themeState.finish.shadows?.dark.color
    ).not.toBe("#112233")
  })

  it("TypePanel edits Typography Pairing, Optical Tracking, Motion, Type/State/Focus Precision, Font Families, and Letter Spacing", async () => {
    await mount(<TypePanel />)

    await clickToggle("Typography Pairing", "editorial")
    expect(useEditorStore.getState().themeState.typography.pairing).toBe(
      "editorial"
    )
    expect(
      useEditorStore.getState().themeState.typography.fonts.heading
    ).toContain("Newsreader")

    await clickToggle("Optical Tracking", "tight")
    expect(
      useEditorStore.getState().themeState.typography.opticalTracking
    ).toBe("tight")

    await clickToggle("Motion", "fluid")
    expect(useEditorStore.getState().themeState.interaction.motion).toBe(
      "fluid"
    )

    await openSection("Type, State & Focus Precision")
    await clickToggle("Focus Ring", "high-contrast")
    expect(useEditorStore.getState().themeState.interaction.focusRing).toBe(
      "high-contrast"
    )
    const resetFocus = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Reset Focus Ring"]'
    )
    await act(async () => resetFocus?.click())
    expect(
      useEditorStore.getState().themeState.interaction.focusRing
    ).toBeUndefined()

    await openSection("Letter Spacing")
    await clickToggle("Letter spacing presets", "wide")
    expect(useEditorStore.getState().themeState.typography.letterSpacing).toBe(
      "0.025em"
    )

    await setNumberInput("Custom Letter Spacing", "0.08")
    expect(useEditorStore.getState().themeState.typography.letterSpacing).toBe(
      "0.08em"
    )
  })

  it("exposes inline family override chips for all 10 Component Families across the 4 panels", async () => {
    await mount(
      <>
        <ColorsPanel />
        <FramingPanel />
        <FinishPanel />
        <TypePanel />
      </>
    )

    for (const familyId of COMPONENT_FAMILY_IDS) {
      const chip = container.querySelector<HTMLButtonElement>(
        `[data-testid="themer-family-chip-${familyId}"]`
      )
      expect(
        chip,
        `missing inline family chip for "${familyId}"`
      ).not.toBeNull()
    }

    const feedbackChip = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-chip-feedback"]'
    )
    await act(async () => feedbackChip?.click())
    expect(useThemerUIStore.getState().activeFamilyDrawer).toBe("feedback")
  })
})
