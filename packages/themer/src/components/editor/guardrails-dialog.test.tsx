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

import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultThemeState,
} from "../../config/defaults"
import { flushGuardrails } from "../../hooks/use-guardrails-summary"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { GuardrailsStatusPill } from "../actions/themer-actions"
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
        color: {
          ...defaultThemeState.color,
          light: {
            ...defaultThemeState.color.light,
            primary: "#ffffff",
            "primary-foreground": "#ffffff",
            secondary: "#ffffff",
            "secondary-foreground": "#ffffff",
          },
          dark: {
            ...defaultThemeState.color.dark,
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
      useEditorStore.getState().themeState.color.light["primary-foreground"]
    ).not.toBe("#ffffff")
    expect(useEditorStore.getState().history.length).toBe(
      historyBeforeAutoFix + 1
    )

    // Undo restores the broken primary-foreground in 1 step, then Fix All resolves every failing pair in 1 undo step.
    await act(async () => useEditorStore.getState().undo())
    expect(
      useEditorStore.getState().themeState.color.light["primary-foreground"]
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
      useEditorStore.getState().themeState.color.light["secondary-foreground"]
    ).not.toBe("#ffffff")
  })

  it("Failing filter shows only required failing pairs and excludes advisory/informational rows when 0 failing", async () => {
    useEditorStore.setState({
      ...useEditorStore.getInitialState(),
      themeState: {
        ...defaultThemeState,
        currentMode: "light",
        color: {
          ...defaultThemeState.color,
          light: {
            ...defaultThemeState.color.light,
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

  it("Physics & W tab: separates Advisory zone from Normative WCAG, previews Harmonize via previewThemeState with 0 history/storage writes, cancels cleanly, and commits in 1 undo", async () => {
    // Seed Law 2 hard contradiction (frosted + hard elevation + bottom-lit shadow angle desync).
    useEditorStore.getState().updateFinish({
      material: "frosted",
      elevation: "hard",
      shadows: {
        ...DEFAULT_CUSTOM_SHADOW_SCALE,
        offsetX: "0px",
        offsetY: "-4px",
      },
    })

    const setItemSpy = vi.spyOn(Storage.prototype, "setItem")
    try {
      await mount(<GuardrailsDialog open={true} onOpenChange={onOpenChange} />)
      await vi.waitFor(() => expect(dialog()).not.toBeNull())

      // Contrast tab exposes Normative WCAG zone cleanly.
      expect(
        document.querySelector(
          '[data-testid="themer-guardrails-normative-zone"]'
        )
      ).not.toBeNull()

      await act(async () => tabNamed("Physics")?.click())
      const advisoryZone = document.querySelector(
        '[data-testid="themer-guardrails-advisory-zone"]'
      )
      expect(advisoryZone).not.toBeNull()
      expect(advisoryZone?.textContent).toContain("Advisory · Non-blocking")
      expect(advisoryZone?.textContent).toContain("Visual Weight Budget")
      expect(advisoryZone?.textContent).toContain("Law 2")
      expect(advisoryZone?.textContent).toContain("Shadow vector disagrees")

      // Preview Harmonize updates unified previewThemeState with ZERO history & ZERO storage writes!
      const historyBefore = useEditorStore.getState().history.length
      setItemSpy.mockClear()

      const previewBtn = document.querySelector<HTMLButtonElement>(
        '[data-testid="themer-guardrails-preview-harmonize"]'
      )
      expect(previewBtn?.disabled).toBe(false)
      await act(async () => previewBtn?.click())

      expect(useEditorStore.getState().previewThemeState).not.toBeNull()
      expect(
        useEditorStore.getState().previewThemeState?.finish.elevation
      ).not.toBe("hard")
      expect(useEditorStore.getState().themeState.finish.elevation).toBe("hard")
      expect(useEditorStore.getState().history.length).toBe(historyBefore)
      expect(setItemSpy).not.toHaveBeenCalled()

      const previewBox = document.querySelector(
        '[data-testid="themer-guardrails-harmonize-preview"]'
      )
      expect(previewBox).not.toBeNull()
      expect(previewBox?.textContent).toContain("Not committed yet")
      expect(previewBox?.textContent).toContain("→")

      // Cancel clears previewThemeState cleanly with 0 history & 0 storage writes.
      const cancelBtn = document.querySelector<HTMLButtonElement>(
        '[data-testid="themer-guardrails-cancel-harmonize"]'
      )
      await act(async () => cancelBtn?.click())
      expect(useEditorStore.getState().previewThemeState).toBeNull()
      expect(useEditorStore.getState().themeState.finish.elevation).toBe("hard")
      expect(useEditorStore.getState().history.length).toBe(historyBefore)
      expect(setItemSpy).not.toHaveBeenCalled()

      // Preview again, then Commit Harmonize (1 undo) -> clears preview, commits in 1 undo step.
      await act(async () => previewBtn?.click())
      expect(useEditorStore.getState().previewThemeState).not.toBeNull()
      const commitBtn = document.querySelector<HTMLButtonElement>(
        '[data-testid="themer-guardrails-commit-harmonize"]'
      )
      expect(commitBtn).not.toBeNull()
      await act(async () => commitBtn?.click())

      expect(useEditorStore.getState().previewThemeState).toBeNull()
      expect(useEditorStore.getState().history.length).toBe(historyBefore + 1)
      expect(useEditorStore.getState().themeState.finish.elevation).not.toBe(
        "hard"
      )

      // Single undo restores the prior state.
      await act(async () => {
        useEditorStore.getState().undo()
        flushGuardrails("light")
      })
      expect(useEditorStore.getState().themeState.finish.elevation).toBe("hard")

      // Verify closing/unmounting while preview is active clears previewThemeState automatically!
      expect(previewBtn?.disabled).toBe(false)
      await act(async () => previewBtn?.click())
      expect(useEditorStore.getState().previewThemeState).not.toBeNull()
      await act(async () => root?.unmount())
      root = null
      expect(useEditorStore.getState().previewThemeState).toBeNull()
    } finally {
      setItemSpy.mockRestore()
    }
  })

  it("OS Simulators tab: toggles all 4 non-destructive simulators without mutating EditorStore and resets all", async () => {
    const beforeColor = useEditorStore.getState().themeState.color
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
    expect(useEditorStore.getState().themeState.color).toBe(beforeColor)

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

  it("GuardrailsStatusPill splits Normative WCAG status from Advisory Weight W telemetry", async () => {
    useThemerUIStore.getState().open()
    useEditorStore.getState().applyThemePreset("clean")

    await mount(<GuardrailsStatusPill variant="full" />)
    const pill = container.querySelector(
      '[data-testid="themer-guardrails-pill"]'
    )
    expect(pill?.getAttribute("aria-label")).toBeNull()
    expect(
      pill?.querySelector('[data-testid="themer-guardrails-pill-normative"]')
        ?.textContent
    ).toContain("AA ✓")
    expect(
      pill?.querySelector('[data-testid="themer-guardrails-pill-advisory"]')
        ?.textContent
    ).toContain("W 1.5")

    // Advisory physics contradiction keeps Normative side AA ✓ while showing Adv count on Advisory side.
    await act(async () => {
      useEditorStore
        .getState()
        .updateFinish({ material: "frosted", elevation: "hard" })
      flushGuardrails("light")
    })
    expect(
      pill?.querySelector('[data-testid="themer-guardrails-pill-advisory"]')
        ?.textContent
    ).toContain("Adv")
    expect(
      pill?.querySelector('[data-testid="themer-guardrails-pill-normative"]')
        ?.textContent
    ).toContain("AA ✓")
    expect(pill?.getAttribute("data-status")).toBe("warn")

    // Icon variant MUST NOT stamp a destructive badge when WCAG failures === 0 (S5/P21).
    await mount(<GuardrailsStatusPill variant="icon" />)
    expect(
      container.querySelector('[data-testid="themer-contrast-warning-badge"]')
    ).toBeNull()
  })

  it("styles Advisory Physics & W tab badge strictly from physicsFindings / W overload, not Tab 1 contrast advisories (S5/P21)", async () => {
    useThemerUIStore.getState().open()
    useEditorStore.getState().applyThemePreset("clean")
    await mount(<GuardrailsDialog open={true} onOpenChange={onOpenChange} />)
    await vi.waitFor(() => expect(dialog()).not.toBeNull())

    // Clean has 0 physicsFindings and W=1.5 (<= 4.5), even though Tab 1 has APCA/contrast advisories.
    const physicsTab = document.querySelector(
      '[data-testid="themer-guardrails-tab-physics"]'
    )
    const badge = physicsTab?.querySelector('[data-slot="badge"]')
    expect(badge?.getAttribute("data-variant")).toBe("secondary")
  })

  it("renders law: 'weight' findings on Tab 2 so visible finding rows match physicsNoticeCount (N-05)", async () => {
    // Configure an overloaded visual weight theme (W > 4.5) so `visual-weight-overload` emits.
    useEditorStore.getState().updateFinish({
      material: "frosted",
      elevation: "diffused",
      surfaceContour: "pillow",
      controlBevel: "press",
      specularRim: "crisp",
      borderWidth: "3px",
    })
    await mount(<GuardrailsDialog open={true} onOpenChange={onOpenChange} />)
    await vi.waitFor(() => expect(dialog()).not.toBeNull())

    // Grab physics notice count from Tab 1's advisory jump link.
    const noticeLink = [
      ...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ].find((btn) => btn.textContent?.includes("physical-style"))
    expect(noticeLink).toBeTruthy()
    const match = noticeLink?.textContent?.match(/(\d+)\s+physical-style/)
    const noticeCount = Number(match?.[1] ?? 0)
    expect(noticeCount).toBeGreaterThan(0)

    await act(async () => tabNamed("Physics")?.click())
    expect(
      document.querySelector(
        '[data-testid="themer-guardrails-weight-findings"]'
      )
    ).not.toBeNull()
    const renderedFindings = document.querySelectorAll(
      '[data-testid="themer-guardrails-physics-finding"]'
    )
    expect(renderedFindings.length).toBe(noticeCount)
  })

  it("reconciles harmonizePreview when Undo or Contrast Fix All mutates EditorStore (N-06 / A-F05)", async () => {
    // Seed both a contrast failure and a physics conflict.
    useEditorStore.getState().updateColor("primary", "#ffffff")
    useEditorStore.getState().updateColor("primary-foreground", "#ffffff")
    useEditorStore.getState().updateFinish({
      material: "frosted",
      elevation: "hard",
    })

    await mount(<GuardrailsDialog open={true} onOpenChange={onOpenChange} />)
    await vi.waitFor(() => expect(dialog()).not.toBeNull())

    await act(async () => tabNamed("Physics")?.click())
    const previewBtn = () =>
      document.querySelector<HTMLButtonElement>(
        '[data-testid="themer-guardrails-preview-harmonize"]'
      )
    await act(async () => previewBtn()?.click())
    expect(
      document.querySelector(
        '[data-testid="themer-guardrails-harmonize-preview"]'
      )
    ).not.toBeNull()

    // Trigger Undo while harmonize preview is active -> preview UI must vanish immediately!
    await act(async () => {
      useEditorStore.getState().undo()
      flushGuardrails("light")
    })
    expect(
      document.querySelector(
        '[data-testid="themer-guardrails-harmonize-preview"]'
      )
    ).toBeNull()

    // Re-seed physics conflict, activate Preview Harmonize, then switch to Contrast and click Fix All.
    await act(async () => {
      useEditorStore.getState().updateFinish({
        material: "frosted",
        elevation: "hard",
      })
      flushGuardrails("light")
    })
    await act(async () => previewBtn()?.click())
    expect(
      document.querySelector(
        '[data-testid="themer-guardrails-harmonize-preview"]'
      )
    ).not.toBeNull()

    await act(async () => tabNamed("Contrast")?.click())
    const fixAllBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-guardrails-fix-all"]'
    )!
    await act(async () => fixAllBtn.click())

    await act(async () => tabNamed("Physics")?.click())
    expect(
      document.querySelector(
        '[data-testid="themer-guardrails-harmonize-preview"]'
      )
    ).toBeNull()
  })

  it("treats unresolved CSS var() tokens on required pairs as advisory (not failing), hides Auto-Fix, and renders Unresolved badge", async () => {
    useEditorStore.setState({
      ...useEditorStore.getInitialState(),
      themeState: {
        ...defaultThemeState,
        currentMode: "light",
        color: {
          ...defaultThemeState.color,
          light: {
            ...defaultThemeState.color.light,
            "primary-foreground": "var(--brand-ink)",
          },
        },
      },
    })

    await mount(
      <>
        <GuardrailsStatusPill />
        <GuardrailsDialog open={true} onOpenChange={onOpenChange} />
      </>
    )
    await vi.waitFor(() => expect(dialog()).not.toBeNull())

    // Resolve all unrelated baseline contrast failures first so only the unresolved pair remains.
    const fixAllBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-guardrails-fix-all"]'
    )
    await act(async () => fixAllBtn?.click())

    const pill = document.querySelector(
      '[data-testid="themer-guardrails-pill"]'
    )
    expect(pill?.getAttribute("data-status")).not.toBe("error")
    expect(dialog()?.textContent).toContain("0 failing")
    expect(dialog()?.textContent).toContain("advisory")
    expect(fixAllBtn?.disabled).toBe(true)

    // Unresolved row must NOT show an Auto-Fix button, 0.00:1, or Fail badge.
    expect(
      document.querySelector(
        '[data-testid="themer-guardrails-autofix-primary-fg/primary"]'
      )
    ).toBeNull()
    const allItems = [...document.querySelectorAll('[role="listitem"]')]
    const primaryRow = allItems.find((item) =>
      item.textContent?.includes("Primary Button Text")
    )
    expect(primaryRow?.textContent).toContain("Unresolved")
    expect(primaryRow?.textContent).toContain("—")
    expect(primaryRow?.textContent).not.toContain("0.00:1")
    expect(primaryRow?.textContent).not.toContain("Fail")

    // Failing filter excludes unresolved rows; Advisory filter includes them.
    await act(async () => buttonNamed("Failing")?.click())
    expect(document.querySelectorAll('[role="listitem"]')).toHaveLength(0)

    await act(async () => buttonNamed("Advisory")?.click())
    const advisoryItems = [...document.querySelectorAll('[role="listitem"]')]
    expect(
      advisoryItems.some((item) =>
        item.textContent?.includes("Primary Button Text")
      )
    ).toBe(true)
  })
})
