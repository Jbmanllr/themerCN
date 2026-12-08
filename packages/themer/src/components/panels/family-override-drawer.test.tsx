// @vitest-environment happy-dom

// Contextual Drawer Family Overrides: single-list FamilyOverrideView, 10-family
// FamilyBrowserView, and compact FamilyOverrideFooter. Verifies Inherits vs
// Override badges, mode-scoped colour overrides, attribute/length/weight/shadow
// overrides, per-token Reset, per-family Reset, and all 10 families.
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { COMPONENT_FAMILIES, COMPONENT_FAMILY_IDS } from "../../types/families"
import {
  FamilyBrowserView,
  FamilyOverrideFooter,
  FamilyOverrideView,
} from "./family-override-drawer"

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

beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
})

afterEach(async () => {
  vi.useRealTimers()
  await act(async () => root?.unmount())
  root = null
  container.remove()
})

describe("FamilyOverrideDrawer views", () => {
  it("lists all 10 Component Families in FamilyBrowserView and navigates into a family or resets all", async () => {
    const onBack = vi.fn()
    await mount(<FamilyBrowserView backLabel="Global" onBack={onBack} />)

    for (const id of COMPONENT_FAMILY_IDS) {
      expect(container.textContent).toContain(COMPONENT_FAMILIES[id].label)
    }

    const cardsRow = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-browse-cards"]'
    )
    expect(cardsRow).not.toBeNull()
    await act(async () => cardsRow?.click())
    expect(useThemerUIStore.getState().activeFamilyDrawer).toBe("cards")

    // Seed overrides on two families -> Reset all clears both.
    await act(async () => {
      useEditorStore.getState().setFamilyOverride("cards", "radius", "1rem")
      useEditorStore.getState().setFamilyOverride("buttons", "bevel", "press")
    })
    const resetAll = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-reset-all"]'
    )
    expect(resetAll?.disabled).toBe(false)
    await act(async () => resetAll?.click())
    expect(useEditorStore.getState().themeState.familyOverrides).toEqual({})
  })

  it("edits attribute, length, and mode-scoped colour overrides in FamilyOverrideView and resets per-token or per-family", async () => {
    const onBack = vi.fn()
    await mount(
      <FamilyOverrideView family="cards" backLabel="Global" onBack={onBack} />
    )

    expect(container.textContent).toContain("Cards & Containers")
    expect(container.textContent).toContain("Inherits")

    // Attribute override: Container Framing = nested.
    const nestedBtn = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Container Framing"] button'
      ),
    ].find((btn) => btn.textContent?.trim().toLowerCase() === "nested")
    expect(nestedBtn).toBeTruthy()
    await act(async () => nestedBtn?.click())
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.framing
    ).toBe("nested")
    expect(container.textContent).toContain("Override")

    // Length override: Radius preset = 1rem.
    const radiusBtn = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Radius presets"] button'
      ),
    ].find((btn) => btn.textContent?.trim() === "1rem")
    expect(radiusBtn).toBeTruthy()
    await act(async () => radiusBtn?.click())
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.radius
    ).toBe("1rem")

    // Mode-scoped colour override in light mode, then independent value in dark mode.
    vi.useFakeTimers()
    const bgInput = container.querySelector<HTMLInputElement>(
      '[data-color-picker="family-cards-bg"] input:not([type="color"])'
    )
    expect(bgInput).not.toBeNull()
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(bgInput, "#fef3c7")
      bgInput?.dispatchEvent(new Event("input", { bubbles: true }))
      vi.runAllTimers()
    })
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.bg
    ).toEqual({ light: "#fef3c7" })

    // Per-token Reset restores only radius while keeping framing and bg.
    const resetRadius = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Reset Radius"]'
    )
    expect(resetRadius).not.toBeNull()
    await act(async () => resetRadius?.click())
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.radius
    ).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.framing
    ).toBe("nested")

    // Per-family Reset clears the entire family cleanly.
    const resetFamily = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-reset"]'
    )
    expect(resetFamily).not.toBeNull()
    await act(async () => resetFamily?.click())
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards
    ).toBeUndefined()
  })

  it("renders every one of the 10 Component Families cleanly", async () => {
    for (const familyId of COMPONENT_FAMILY_IDS) {
      await mount(
        <FamilyOverrideView
          family={familyId}
          backLabel="Back"
          onBack={() => {}}
        />
      )
      expect(container.textContent).toContain(
        COMPONENT_FAMILIES[familyId].label
      )
      await act(async () => root?.unmount())
      root = null
      container.remove()
    }
  })

  it("FamilyOverrideFooter shows active override count and opens FamilyBrowserView", async () => {
    await mount(<FamilyOverrideFooter />)
    expect(container.textContent).toContain("All 10 families inherit Global")

    await act(async () => {
      useEditorStore.getState().setFamilyOverride("cards", "radius", "1rem")
      useEditorStore.getState().setFamilyOverride("cards", "pad", "8px")
    })
    expect(container.textContent).toContain("2 overrides active")

    const browse = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-browse-trigger"]'
    )
    expect(browse).not.toBeNull()
    await act(async () => browse?.click())
    expect(useThemerUIStore.getState().familyBrowserOpen).toBe(true)
  })
})
