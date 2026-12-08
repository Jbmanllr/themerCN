// @vitest-environment happy-dom

// 3-tab GuardrailsDialog (Contrast, Physics & W, OS Simulators):
// - Controlled open/close with lazy body mount.
// - Tab 1 (Contrast): WCAG 2.2 AA/AAA + SC 1.4.11 + signed APCA Advisory Beta,
//   filters, opposite-mode rating without flipping page `.dark`, 1-click
//   per-pair Auto-Fix and Fix All committing as a single undo entry.
// - Tab 2 (Physics & W): Visual Weight Budget W meter, 6-dimension breakdown,
//   4 Physical Laws, and deterministic 1-Click Harmonize (1 undo step).
// - Tab 3 (OS Simulators): 4 non-destructive simulator switches + Reset all.
import { act, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { defaultThemeState } from "../../config/defaults"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { GuardrailsDialog } from "./guardrails-dialog"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement
const onOpenChange = vi.fn<(open: boolean) => void>()

const dialog = () => document.querySelector('[role="dialog"]')

async function mount(node: React.ReactNode) {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(node))
}

function buttonNamed(name: string): HTMLButtonElement | undefined {
  return [
    ...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
  ].find((button) => button.textContent?.trim() === name)
}

function tabNamed(name: string): HTMLButtonElement | undefined {
  return [
    ...document.querySelectorAll<HTMLButtonElement>(
      '[role="dialog"] [role="tab"]'
    ),
  ].find((tab) => tab.textContent?.includes(name))
}

beforeEach(() => {
  onOpenChange.mockReset()
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  document.body.innerHTML = ""
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
})

describe("GuardrailsDialog", () => {
  it("opens without a trigger of its own, stays lazy when closed, and reports Escape close", async () => {
    await mount(<GuardrailsDialog open={false} onOpenChange={onOpenChange} />)
    expect(dialog()).toBeNull()
    expect(container.querySelector("button")).toBeNull()
    await act(async () => root?.unmount())
    root = null
    container.remove()

    function Host() {
      const [open, setOpen] = useState(true)
      return (
        <GuardrailsDialog
          open={open}
          onOpenChange={(next) => {
            onOpenChange(next)
            setOpen(next)
          }}
        />
      )
    }
    await mount(<Host />)

    expect(container.querySelector("button")).toBeNull()
    await vi.waitFor(() => expect(dialog()).not.toBeNull())
    expect(dialog()?.textContent).toContain("Guardrails")
    expect(dialog()?.textContent).not.toContain("WCAG 3 Compliant")

    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
    })
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it("Contrast tab: rates pairs with WCAG 2.2 + advisory APCA, filters, switches mode without flipping page, and fixes via single-undo Auto-Fix / Fix All", async () => {
    useEditorStore.setState({
      ...useEditorStore.getInitialState(),
      themeState: {
        ...defaultThemeState,
        currentMode: "light",
        styles: {
          light: {
            ...defaultThemeState.styles.light,
            primary: "#ffffff",
            "primary-foreground": "#ffffff",
            secondary: "#ffffff",
            "secondary-foreground": "#ffffff",
          },
          dark: {
            ...defaultThemeState.styles.dark,
            primary: "#000000",
            "primary-foreground": "#ffffff",
          },
        },
      },
    })
    await mount(<GuardrailsDialog open={true} onOpenChange={onOpenChange} />)
    await vi.waitFor(() => expect(dialog()).not.toBeNull())

    const items = () => [...document.querySelectorAll('[role="listitem"]')]
    const allCount = items().length
    expect(allCount).toBeGreaterThanOrEqual(25)
    expect(dialog()?.textContent).toContain("APCA")
    expect(dialog()?.textContent).toContain("Lc ")

    // Filter Failing vs Passing.
    await act(async () => buttonNamed("Failing")?.click())
    const failingCount = items().length
    expect(failingCount).toBeGreaterThanOrEqual(2)
    expect(items().some((item) => item.textContent?.includes("primary"))).toBe(
      true
    )

    await act(async () => buttonNamed("Passing")?.click())
    expect(items().length).toBeLessThan(allCount)

    // Switch to Dark mode -> page stays light, dark primary is AAA, token jumps disabled.
    await act(async () => buttonNamed("All")?.click())
    await act(async () => buttonNamed("Dark")?.click())
    expect(document.documentElement.classList.contains("dark")).toBe(false)
    const primaryDarkRow = items().find((item) =>
      item.textContent?.includes("Primary Button Text")
    )
    expect(primaryDarkRow?.textContent).toContain("AAA")
    const jumpButton = [
      ...document.querySelectorAll<HTMLButtonElement>(
        '[role="listitem"] button'
      ),
    ].find((button) => button.textContent?.trim() === "primary")
    expect(jumpButton?.disabled).toBe(true)

    // Switch back to Light and run per-pair Auto-Fix on Primary Button Text (single undo entry).
    await act(async () => buttonNamed("Light")?.click())
    const historyBeforeAutoFix = useEditorStore.getState().history.length
    const autoFixPrimary = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-guardrails-autofix-primary-fg/primary"]'
    )
    expect(autoFixPrimary).not.toBeNull()
    await act(async () => autoFixPrimary?.click())
    expect(
      useEditorStore.getState().themeState.styles.light["primary-foreground"]
    ).not.toBe("#ffffff")
    expect(useEditorStore.getState().history.length).toBe(
      historyBeforeAutoFix + 1
    )

    // Undo restores the broken primary-foreground in 1 step, then Fix All resolves every failing pair in 1 undo step.
    await act(async () => useEditorStore.getState().undo())
    expect(
      useEditorStore.getState().themeState.styles.light["primary-foreground"]
    ).toBe("#ffffff")

    const historyBeforeFixAll = useEditorStore.getState().history.length
    const fixAllBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-guardrails-fix-all"]'
    )
    expect(fixAllBtn?.disabled).toBe(false)
    await act(async () => fixAllBtn?.click())
    expect(useEditorStore.getState().history.length).toBe(
      historyBeforeFixAll + 1
    )
    // Fix All resolves every required failing pair in 1 undoable step (0 failing text pairs left).
    expect(dialog()?.textContent).toContain("0 failing")
    expect(
      useEditorStore.getState().themeState.styles.light["secondary-foreground"]
    ).not.toBe("#ffffff")
  })

  it("Failing filter shows only required failing pairs and excludes advisory/informational rows when 0 failing", async () => {
    useEditorStore.setState({
      ...useEditorStore.getInitialState(),
      themeState: {
        ...defaultThemeState,
        currentMode: "light",
        styles: {
          ...defaultThemeState.styles,
          light: {
            ...defaultThemeState.styles.light,
            // Make advisory/informational border & input non-text pairs fail while all required pairs pass.
            border: "#ffffff",
            input: "#ffffff",
          },
        },
      },
    })
    await mount(<GuardrailsDialog open={true} onOpenChange={onOpenChange} />)
    await vi.waitFor(() => expect(dialog()).not.toBeNull())

    const fixAllBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-guardrails-fix-all"]'
    )
    await act(async () => fixAllBtn?.click())

    expect(dialog()?.textContent).toContain("0 failing")
    await act(async () => buttonNamed("Failing")?.click())
    const failingItems = [...document.querySelectorAll('[role="listitem"]')]
    expect(failingItems).toHaveLength(0)

    await act(async () => buttonNamed("Advisory")?.click())
    const advisoryItems = [...document.querySelectorAll('[role="listitem"]')]
    expect(advisoryItems.length).toBeGreaterThan(0)
  })

  it("Physics & W tab: displays Visual Weight Budget W, 4 Physical Laws, and resolves contradictions via single-undo 1-Click Harmonize", async () => {
    // Seed Law 2 hard contradiction: frosted material + hard elevation.
    useEditorStore.getState().setExpertOverride("material", "frosted")
    useEditorStore.getState().setExpertOverride("elevation", "hard")

    await mount(<GuardrailsDialog open={true} onOpenChange={onOpenChange} />)
    await vi.waitFor(() => expect(dialog()).not.toBeNull())

    await act(async () => tabNamed("Physics")?.click())
    expect(dialog()?.textContent).toContain("Visual Weight Budget")
    expect(dialog()?.textContent).toContain("Law 2")

    const historyBefore = useEditorStore.getState().history.length
    const harmonizeBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-guardrails-harmonize"]'
    )
    expect(harmonizeBtn?.disabled).toBe(false)
    await act(async () => harmonizeBtn?.click())

    expect(useEditorStore.getState().history.length).toBe(historyBefore + 1)
    expect(useEditorStore.getState().themeState.overrides.elevation).not.toBe(
      "hard"
    )

    // Single undo restores the prior state.
    await act(async () => useEditorStore.getState().undo())
    expect(useEditorStore.getState().themeState.overrides.elevation).toBe(
      "hard"
    )
  })

  it("OS Simulators tab: toggles all 4 non-destructive simulators without mutating EditorStore and resets all", async () => {
    const beforeStyles = useEditorStore.getState().themeState.styles
    await mount(<GuardrailsDialog open={true} onOpenChange={onOpenChange} />)
    await vi.waitFor(() => expect(dialog()).not.toBeNull())

    await act(async () => tabNamed("OS Simulators")?.click())
    for (const key of [
      "reducedMotion",
      "reducedTransparency",
      "moreContrast",
      "forcedColors",
    ] as const) {
      const toggle = document.querySelector<HTMLElement>(
        `[data-testid="themer-sim-switch-${key}"]`
      )
      expect(toggle).not.toBeNull()
      await act(async () => toggle?.click())
      expect(useThemerUIStore.getState().a11ySimulators[key]).toBe(true)
    }

    // EditorStore stays completely untouched!
    expect(useEditorStore.getState().themeState.styles).toBe(beforeStyles)

    const resetBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-sim-reset-all"]'
    )
    expect(resetBtn?.disabled).toBe(false)
    await act(async () => resetBtn?.click())
    expect(useThemerUIStore.getState().a11ySimulators).toEqual({
      reducedMotion: false,
      reducedTransparency: false,
      moreContrast: false,
      forcedColors: false,
    })
  })
})
