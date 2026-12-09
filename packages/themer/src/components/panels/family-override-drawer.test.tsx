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
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
} from "../../types/slot-registry"
import {
  FamilyBrowserView,
  FamilyOverrideFooter,
  FamilyOverrideView,
} from "./family-override-drawer"
import {
  buildComponentScopeRows,
  buildFamilyScopeRows,
  type ScopeOverrideActions,
} from "./family-override-rows"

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

  it("supports curated Tier 3 component scoping with 3-node Cascade Trace, Family-level pointers, Inspector-sampled separation, Copy CSS, and separated 1-undo resets", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })

    // Open cards drawer directly on curated Tier 3 `card` scope with Inspector telemetry.
    useThemerUIStore.getState().openFamilyDrawer("cards", {
      scope: "card",
      sampled: {
        slot: "card",
        property: "border-radius",
        renderedValue: "12px",
      },
    })
    useEditorStore.getState().updateFraming({
      envelope: "nested",
      header: "nested",
      footer: "nested",
    })
    useEditorStore.getState().setFamilyOverride("cards", "radius", "0.75rem")
    useEditorStore.getState().setComponentOverride("section", "pad", "10px")
    useEditorStore.getState().setComponentOverride("button", "height", "44px")

    await mount(
      <FamilyOverrideView family="cards" backLabel="Global" onBack={() => {}} />
    )

    // Scope selector renders in header; provenance separates Configured vs Inspector-sampled.
    expect(
      container.querySelector('[data-testid="themer-drawer-scope-select"]')
    ).not.toBeNull()
    expect(
      container.querySelector('[data-testid="themer-drawer-inspector-sampled"]')
        ?.textContent
    ).toContain("12px")
    expect(
      container.querySelector('[data-testid="themer-drawer-configured-radius"]')
        ?.textContent
    ).toContain("Configured: Cards & Containers (0.75rem)")

    // 3-node Cascade Trace marks Family active before Card override is set.
    const trace = container.querySelector(
      '[data-testid="themer-drawer-cascade-radius"]'
    )
    expect(trace?.textContent).toContain("Global")
    expect(trace?.textContent).toContain("Card")
    expect(
      trace?.querySelector('[data-tier="family"]')?.getAttribute("data-active")
    ).toBe("true")

    // Discrete family-only rule shows compact Family-level pointer when a component is selected.
    const pointer = container.querySelector(
      '[data-testid="themer-drawer-family-level-pointer"]'
    )
    expect(pointer?.textContent).toContain("Container Framing")
    expect(pointer?.textContent).toContain("Family-level")

    // Edit Card radius -> updates ONLY card, leaves sibling section & parent cards untouched!
    const radiusBtn = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Radius presets"] button'
      ),
    ].find((btn) => btn.textContent?.trim() === "1rem")
    expect(radiusBtn).toBeTruthy()
    await act(async () => radiusBtn?.click())
    expect(
      useEditorStore.getState().themeState.componentOverrides.card?.radius
    ).toBe("1rem")
    expect(
      useEditorStore.getState().themeState.componentOverrides.section?.radius
    ).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.radius
    ).toBe("0.75rem")
    expect(
      container.querySelector('[data-testid="themer-drawer-configured-radius"]')
        ?.textContent
    ).toContain("Configured: Card (1rem)")
    expect(
      container
        .querySelector(
          '[data-testid="themer-drawer-cascade-radius"] [data-tier="component"]'
        )
        ?.getAttribute("data-active")
    ).toBe("true")

    // 1-click Copy CSS copies strictly --card-* plus frameProps("nested") and shows Copied feedback.
    const copyBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-drawer-copy-css"]'
    )
    expect(copyBtn?.disabled).toBe(false)
    await act(async () => copyBtn?.click())
    expect(writeText).toHaveBeenCalledTimes(1)
    const copied = writeText.mock.calls[0]?.[0] as string
    expect(copied).toContain("--card-radius: 1rem;")
    expect(copied).toContain('frameProps("nested")')
    expect(copied).not.toContain("--cards-radius")
    expect(copied).not.toContain("--section-pad")
    expect(copyBtn?.textContent).toContain("Copied")

    // Separated single-undo Reset Card clears ONLY card, preserving cards family and sibling section.
    const histBeforeComp = useEditorStore.getState().history.length
    const resetComp = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-drawer-reset-component"]'
    )
    expect(resetComp?.disabled).toBe(false)
    await act(async () => resetComp?.click())
    expect(useEditorStore.getState().history.length).toBe(histBeforeComp + 1)
    expect(
      useEditorStore.getState().themeState.componentOverrides.card
    ).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.componentOverrides.section?.pad
    ).toBe("10px")
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.radius
    ).toBe("0.75rem")

    // Separated single-undo Reset family defaults clears ONLY cards family, keeping section child.
    const histBeforeFam = useEditorStore.getState().history.length
    const resetFam = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-reset"]'
    )
    await act(async () => resetFam?.click())
    expect(useEditorStore.getState().history.length).toBe(histBeforeFam + 1)
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards
    ).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.componentOverrides.section?.pad
    ).toBe("10px")

    // Separated single-undo Reset child overrides clears cards children (section), keeping button untouched.
    const histBeforeChildren = useEditorStore.getState().history.length
    const resetChildren = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-drawer-reset-children"]'
    )
    expect(resetChildren?.disabled).toBe(false)
    await act(async () => resetChildren?.click())
    expect(useEditorStore.getState().history.length).toBe(
      histBeforeChildren + 1
    )
    expect(
      useEditorStore.getState().themeState.componentOverrides.section
    ).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.componentOverrides.button?.height
    ).toBe("44px")

    // Clicking Family-level pointer jumps cleanly to All Cards & Containers and clears Inspector telemetry.
    const jumpFamilyBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-drawer-jump-family-level"]'
    )
    await act(async () => jumpFamilyBtn?.click())
    expect(useThemerUIStore.getState().activeComponentScope).toBe("all")
    expect(useThemerUIStore.getState().inspectorSampled).toBeNull()
  })

  it("omits child reset controls on families with zero curated Tier 3 components and maps code-block.bg to parent data.codeBg", async () => {
    await mount(
      <FamilyOverrideView
        family="conversation"
        backLabel="Global"
        onBack={() => {}}
      />
    )
    expect(
      container.querySelector('[data-testid="themer-drawer-reset-children"]')
    ).toBeNull()
    expect(container.textContent).toContain("Family only")

    await act(async () => root?.unmount())
    root = null
    container.remove()

    useThemerUIStore
      .getState()
      .openFamilyDrawer("data", { scope: "code-block" })
    useEditorStore.getState().setFamilyOverride("data", "codeBg", "#1e293b")
    await mount(
      <FamilyOverrideView family="data" backLabel="Global" onBack={() => {}} />
    )
    expect(
      container.querySelector('[data-testid="themer-drawer-configured-bg"]')
        ?.textContent
    ).toContain("Configured: Data & Code (#1e293b)")
  })

  it("enables FamilyBrowserView Reset all for Tier 3 component overrides and clears both tiers in 1 atomic undo step", async () => {
    await mount(<FamilyBrowserView backLabel="Global" onBack={() => {}} />)

    await act(async () => {
      useEditorStore.getState().setComponentOverride("card", "radius", "16px")
    })

    const resetAll = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-reset-all"]'
    )
    expect(resetAll?.disabled).toBe(false)

    // Add a Tier 2 override as well and verify Reset all clears both atomically.
    await act(async () => {
      useEditorStore.getState().setFamilyOverride("buttons", "bevel", "press")
    })
    const historyBefore = useEditorStore.getState().history.length
    await act(async () => resetAll?.click())
    expect(useEditorStore.getState().themeState.familyOverrides).toEqual({})
    expect(useEditorStore.getState().themeState.componentOverrides).toEqual({})
    expect(useEditorStore.getState().history.length).toBe(historyBefore + 1)
  })

  it("disables Copy CSS for section scope when global framing is neutral unified even if cards.framing is set", async () => {
    useThemerUIStore.getState().openFamilyDrawer("cards", { scope: "section" })
    useEditorStore.getState().setFamilyOverride("cards", "framing", "nested")

    await mount(
      <FamilyOverrideView family="cards" backLabel="Global" onBack={() => {}} />
    )

    const copyBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-drawer-copy-css"]'
    )
    expect(copyBtn?.disabled).toBe(true)
  })

  it("displays polarity-resolved fallback colors for overlays and shell in light mode", async () => {
    useEditorStore.setState({
      ...useEditorStore.getState(),
      themeState: {
        ...useEditorStore.getState().themeState,
        currentMode: "light",
        color: {
          ...useEditorStore.getState().themeState.color,
          regionPolarity: "inverted-overlays",
          light: {
            ...useEditorStore.getState().themeState.color.light,
            popover: "#ffffff",
          },
          dark: {
            ...useEditorStore.getState().themeState.color.dark,
            popover: "#112233",
          },
        },
      },
    })

    await mount(
      <FamilyOverrideView
        family="overlays"
        backLabel="Global"
        onBack={() => {}}
      />
    )

    const bgInput = container.querySelector<HTMLInputElement>(
      '[data-color-picker="family-overlays-bg"] input:not([type="color"])'
    )
    expect(bgInput?.value.toLowerCase()).toBe("#112233")
  })

  it("buffers spaces while typing length and shadow values and commits trimmed values on blur or Enter (N-02)", async () => {
    await mount(
      <FamilyOverrideView family="cards" backLabel="Global" onBack={() => {}} />
    )

    const shadowInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Shadow value"]'
    )!
    const radiusInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Radius value"]'
    )!

    // Type a multi-token CSS shadow incrementally with trailing spaces.
    for (const partial of ["0 ", "0 2px ", "0 2px 4px #000"]) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value"
        )?.set?.call(shadowInput, partial)
        shadowInput.dispatchEvent(new Event("input", { bubbles: true }))
      })
      expect(shadowInput.value).toBe(partial)
    }
    // Not committed yet while typing.
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.shadow
    ).toBeUndefined()

    // Commits trimmed value on Enter.
    await act(async () => {
      shadowInput.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      )
    })
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.shadow
    ).toEqual({ light: "0 2px 4px #000" })

    // Type a calc(...) length with spaces and commit on blur.
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(radiusInput, "  calc(1rem + 2px)  ")
      radiusInput.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(radiusInput.value).toBe("  calc(1rem + 2px)  ")
    await act(async () => {
      radiusInput.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.radius
    ).toBe("calc(1rem + 2px)")

    // Clearing to empty and blurring resets the field.
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(radiusInput, "   ")
      radiusInput.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(async () => {
      radiusInput.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.radius
    ).toBeUndefined()
  })

  it("resets only the active Color mode half on mode-scoped overrides and prunes once both halves clear (N-07)", async () => {
    useEditorStore.getState().setFamilyOverride("cards", "bg", {
      light: "#fef3c7",
      dark: "#1e293b",
    })
    useEditorStore.getState().setCurrentMode("dark")

    await mount(
      <FamilyOverrideView family="cards" backLabel="Global" onBack={() => {}} />
    )

    const resetBgDark = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Reset Background"]'
    )!
    await act(async () => resetBgDark.click())

    // Dark half cleared; Light half preserved!
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.bg
    ).toEqual({ light: "#fef3c7" })

    // Switch to Light and reset -> entire entry pruned cleanly.
    await act(async () => {
      useEditorStore.getState().setCurrentMode("light")
    })
    const resetBgLight = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Reset Background"]'
    )!
    await act(async () => resetBgLight.click())
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards
    ).toBeUndefined()
  })

  it("keeps ColorPicker debounce intact when FamilyOverrideView re-renders mid-edit (N-03)", async () => {
    vi.useFakeTimers()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })
    useEditorStore.getState().setFamilyOverride("cards", "radius", "1rem")

    await mount(
      <FamilyOverrideView family="cards" backLabel="Global" onBack={() => {}} />
    )

    const bgInput = container.querySelector<HTMLInputElement>(
      '[data-color-picker="family-cards-bg"] input:not([type="color"])'
    )!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(bgInput, "#aabbcc")
      bgInput.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.bg
    ).toBeUndefined()

    // Trigger parent re-render via Copy CSS button while debounce is still pending.
    const copyBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-drawer-copy-css"]'
    )!
    await act(async () => copyBtn.click())

    // Must NOT flush early on parent re-render.
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.bg
    ).toBeUndefined()

    // Commits once debounce elapses.
    await act(async () => vi.advanceTimersByTime(200))
    expect(
      useEditorStore.getState().themeState.familyOverrides.cards?.bg
    ).toEqual({ light: "#aabbcc" })
  })

  it("reports true derived global radius values for pinned radiusOuterPx and pill controls (N-10)", async () => {
    useEditorStore.getState().updateFraming({
      radius: "0.5rem",
      radiusOuterPx: 24,
      controlShape: "pill",
    })

    await mount(
      <FamilyOverrideView family="cards" backLabel="Global" onBack={() => {}} />
    )
    expect(
      container.querySelector('[data-testid="themer-drawer-configured-radius"]')
        ?.textContent
    ).toContain("Configured: Global (24px)")

    await act(async () => root?.unmount())
    root = null
    container.remove()

    await mount(
      <FamilyOverrideView
        family="buttons"
        backLabel="Global"
        onBack={() => {}}
      />
    )
    expect(
      container.querySelector('[data-testid="themer-drawer-configured-radius"]')
        ?.textContent
    ).toContain("Configured: Global (9999px)")
  })
})

describe("Family and component scope row store wiring", () => {
  function storeActions(): ScopeOverrideActions {
    const s = useEditorStore.getState()
    return {
      setFamilyOverride: s.setFamilyOverride,
      resetFamilyOverride: s.resetFamilyOverride,
      setComponentOverride: s.setComponentOverride,
      resetComponentOverride: s.resetComponentOverride,
    }
  }

  function sampleValueForRow(kind: string, fieldKey: string): string {
    if (kind === "enum") {
      if (fieldKey === "framing") return "nested"
      if (fieldKey === "bevel") return "press"
      if (fieldKey === "material") return "frosted"
    }
    if (kind === "color") return "#334155"
    if (kind === "shadow") return "0 4px 12px rgba(0, 0, 0, 0.25)"
    if (kind === "weight") return "700"
    return "12px"
  }

  it("wires every field of all 10 Component Families to the matching EditorStore override and reset without cross-field bleed", () => {
    const actions = storeActions()

    for (const familyId of COMPONENT_FAMILY_IDS) {
      useEditorStore.setState(useEditorStore.getInitialState(), true)
      const schema = FAMILY_OVERRIDE_SCHEMA[familyId] as Record<
        string,
        | { kind: "var"; cssVar: string; modeScoped?: boolean }
        | { kind: "attr"; attr: string }
      >
      const rows = buildFamilyScopeRows(
        familyId,
        useEditorStore.getState().themeState.familyOverrides,
        "light",
        actions
      )
      expect(rows.map((r) => r.fieldKey).sort(), familyId).toEqual(
        Object.keys(schema).sort()
      )

      for (const row of rows) {
        const desc = schema[row.fieldKey]!
        const expectedLabel = desc.kind === "var" ? desc.cssVar : desc.attr
        expect(row.cssVarOrAttr, `${familyId}.${row.fieldKey}`).toBe(
          expectedLabel
        )

        // Enum guards must ignore invalid candidates cleanly.
        if (row.editor.kind === "enum") {
          row.onSet("not-a-valid-enum-value")
          expect(
            useEditorStore.getState().themeState.familyOverrides[familyId],
            `${familyId}.${row.fieldKey} invalid enum`
          ).toBeUndefined()
        }

        const sample = sampleValueForRow(row.editor.kind, row.fieldKey)
        row.onSet(sample)

        const storedFamily = useEditorStore.getState().themeState
          .familyOverrides[familyId] as Record<string, unknown> | undefined
        expect(storedFamily, `${familyId}.${row.fieldKey} set`).toBeDefined()
        if (desc.kind === "var" && desc.modeScoped) {
          expect(storedFamily?.[row.fieldKey]).toEqual({ light: sample })
        } else {
          expect(storedFamily?.[row.fieldKey]).toBe(sample)
        }

        // Rebuilding rows reflects the stored active value in light mode.
        const rebuilt = buildFamilyScopeRows(
          familyId,
          useEditorStore.getState().themeState.familyOverrides,
          "light",
          actions
        ).find((r) => r.fieldKey === row.fieldKey)
        expect(rebuilt?.activeValue).toBe(sample)

        // Reset clears strictly this field back to undefined.
        rebuilt!.onReset()
        const afterReset = useEditorStore.getState().themeState.familyOverrides[
          familyId
        ] as Record<string, unknown> | undefined
        expect(
          afterReset?.[row.fieldKey],
          `${familyId}.${row.fieldKey} reset`
        ).toBeUndefined()
      }
    }
  })

  it("wires every token of all 17 curated Tier 3 components to the matching EditorStore override and preserves parent family inheritance", () => {
    const actions = storeActions()

    for (const compId of COMPONENT_OVERRIDE_IDS) {
      useEditorStore.setState(useEditorStore.getInitialState(), true)
      const entry = COMPONENT_OVERRIDE_REGISTRY[compId]
      const tokens = entry.tokens as Record<
        string,
        { cssVar: string; modeScoped?: boolean }
      >
      const rows = buildComponentScopeRows(
        compId,
        useEditorStore.getState().themeState.componentOverrides,
        useEditorStore.getState().themeState.familyOverrides,
        "dark",
        actions
      )
      expect(rows.map((r) => r.fieldKey).sort(), compId).toEqual(
        Object.keys(tokens).sort()
      )

      for (const row of rows) {
        const desc = tokens[row.fieldKey]!
        expect(row.cssVarOrAttr, `${compId}.${row.fieldKey}`).toBe(desc.cssVar)

        const sample = sampleValueForRow(row.editor.kind, row.fieldKey)
        row.onSet(sample)

        const storedComp = useEditorStore.getState().themeState
          .componentOverrides[compId] as Record<string, unknown> | undefined
        expect(storedComp, `${compId}.${row.fieldKey} set`).toBeDefined()
        if (desc.modeScoped) {
          expect(storedComp?.[row.fieldKey]).toEqual({ dark: sample })
        } else {
          expect(storedComp?.[row.fieldKey]).toBe(sample)
        }

        // Rebuilding rows reflects the stored component value in dark mode.
        const rebuilt = buildComponentScopeRows(
          compId,
          useEditorStore.getState().themeState.componentOverrides,
          useEditorStore.getState().themeState.familyOverrides,
          "dark",
          actions
        ).find((r) => r.fieldKey === row.fieldKey)
        expect(rebuilt?.activeValue).toBe(sample)

        // Reset clears strictly this component token.
        rebuilt!.onReset()
        const afterReset = useEditorStore.getState().themeState
          .componentOverrides[compId] as Record<string, unknown> | undefined
        expect(
          afterReset?.[row.fieldKey],
          `${compId}.${row.fieldKey} reset`
        ).toBeUndefined()
      }
    }
  })
})
