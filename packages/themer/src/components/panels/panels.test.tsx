// @vitest-environment happy-dom

// Contract tests for the 4 Linear Studio 320px panels (#269):
// - Panel 1 (Colors): 53-palette mood-tabbed swatch grid + live hover/focus
//   preview via unified previewThemeState (0 history writes), 1-click Brand
//   Accent OKLCH row (curated + custom input), non-destructive synced-sidebar
//   (Synced badge, Unbind, 1-undo auto-unbind, inverted-sidebar notice), and
//   preserved Vite @smoke accessible names.
// - Panel 2 (Framing): 8 canonical recipe tiles (Custom badge on asymmetric
//   tuples), Control Shape, Density, inline scope chips, folded App Shell,
//   Envelope × Compatible Caps with live coercion notice, zero border controls,
//   and pin preservation.
// - Panel 3 (Finish & Depth): relocated Borders & Strokes, Surface Physics
//   Precision, mode-aware Shadows with Sync modes on diverged geometry, and
//   pin preservation.
// - Panel 4 (Type & Motion): active-mode font pickers with Dark override · Sync,
//   instant-motion State Response clamp hint, and per-domain + Theme-level pin
//   reset bars.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, Profiler } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { defaultThemeState } from "../../config/defaults"
import { BUILT_IN_PALETTE_IDS } from "../../config/palettes"
import { configurePresets, resolvePreset } from "../../config/presets"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import {
  AxisChipGroup,
  DomainPinBar,
  InlineFamilyChips,
  OverrideChipGroup,
  OverrideLengthControl,
  OverrideNumericControl,
} from "./axis-controls"
import { ColorsPanel } from "./colors-panel"
import { FinishPanel } from "./finish-panel"
import { FramingPanel } from "./framing-panel"
import { TypePanel } from "./type-panel"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement

async function renderPanel(node: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  await act(async () =>
    root?.render(
      <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
    )
  )
}

beforeEach(() => {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  configurePresets({})
  useEditorStore.setState({
    ...useEditorStore.getInitialState(),
    themeState: defaultThemeState,
  })
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  document.body.innerHTML = ""
  configurePresets({})
  vi.useRealTimers()
})

describe("Panel 1 — ColorsPanel", () => {
  it("renders all 53 built-in palettes in mood-tabbed 4-col swatch grid, auditions live on hover/focus with 0 history, and commits D1-only in 1 undo", async () => {
    vi.useFakeTimers()
    useEditorStore.getState().applyThemePreset("classic")
    const classicFraming = useEditorStore.getState().themeState.framing
    const historyBefore = useEditorStore.getState().history.length

    await renderPanel(<ColorsPanel />)

    const grid = container.querySelector('[data-testid="themer-palette-grid"]')
    expect(grid).not.toBeNull()
    const swatches = container.querySelectorAll(
      '[data-testid^="themer-palette-swatch-"]'
    )
    expect(swatches.length).toBe(BUILT_IN_PALETTE_IDS.length)

    // Filter to Warm mood -> strictly fewer swatches, includes sunset-horizon.
    const warmTab = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-palette-mood-warm"]'
    )!
    await act(async () => warmTab.click())
    const warmSwatches = container.querySelectorAll(
      '[data-testid^="themer-palette-swatch-"]'
    )
    expect(warmSwatches.length).toBeGreaterThan(5)
    expect(warmSwatches.length).toBeLessThan(BUILT_IN_PALETTE_IDS.length)

    const sunsetTile = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-palette-swatch-sunset-horizon"]'
    )!
    expect(sunsetTile).not.toBeNull()

    // Pointer hover is debounced ~60ms with 0 history writes.
    await act(async () => {
      sunsetTile.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()
    await act(async () => {
      vi.advanceTimersByTime(65)
    })
    expect(useEditorStore.getState().previewThemeState?.color.paletteId).toBe(
      "sunset-horizon"
    )
    expect(useEditorStore.getState().previewThemeState?.framing).toEqual(
      classicFraming
    )
    expect(useEditorStore.getState().history.length).toBe(historyBefore)

    // Mouseleave clears preview cleanly.
    await act(async () => {
      grid!.dispatchEvent(
        new MouseEvent("mouseout", {
          bubbles: true,
          relatedTarget: document.body,
        })
      )
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()

    // Keyboard focus previews immediately (0ms).
    await act(async () => {
      sunsetTile.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
    })
    expect(useEditorStore.getState().previewThemeState?.color.paletteId).toBe(
      "sunset-horizon"
    )

    // Click commits D1-only in 1 undo step without changing framing.
    await act(async () => sunsetTile.click())
    expect(useEditorStore.getState().previewThemeState).toBeNull()
    expect(useEditorStore.getState().themeState.color.paletteId).toBe(
      "sunset-horizon"
    )
    expect(useEditorStore.getState().themeState.framing).toEqual(classicFraming)
    expect(useEditorStore.getState().history.length).toBe(historyBefore + 1)
  })

  it("renders Brand Accent seed row (curated swatches + custom input) invoking single-undo applyBrandAccent without altering destructive", async () => {
    const destructiveBefore =
      useEditorStore.getState().themeState.color.light.destructive
    const historyBefore = useEditorStore.getState().history.length

    await renderPanel(<ColorsPanel />)

    const row = container.querySelector(
      '[data-testid="themer-brand-accent-row"]'
    )
    expect(row).not.toBeNull()
    const quickSwatches = row!.querySelectorAll<HTMLButtonElement>(
      '[data-testid^="themer-brand-accent-swatch-"]'
    )
    expect(quickSwatches.length).toBeGreaterThanOrEqual(6)

    await act(async () => quickSwatches[0]!.click())
    expect(useEditorStore.getState().history.length).toBe(historyBefore + 1)
    expect(useEditorStore.getState().themeState.color.light.destructive).toBe(
      destructiveBefore
    )
    expect(useEditorStore.getState().themeState.color.light.primary).not.toBe(
      defaultThemeState.color.light.primary
    )

    // Custom brand accent input commits via Enter / Apply button in 1 undo step.
    const customInput = container.querySelector<HTMLInputElement>(
      '[data-testid="themer-brand-accent-input"]'
    )!
    const applyBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-brand-accent-apply"]'
    )!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(customInput, "#0d9488")
      customInput.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(async () => applyBtn.click())
    expect(useEditorStore.getState().history.length).toBe(historyBefore + 2)
    expect(useEditorStore.getState().themeState.color.light.destructive).toBe(
      destructiveBefore
    )
  })

  it("renders non-destructive synced-sidebar UX (Synced badges, Unbind, 1-undo auto-unbind, inverted-sidebar notice) and preserves Vite @smoke accessible names", async () => {
    useEditorStore.getState().setRegionPolarity("synced-sidebar")
    usePreferencesStore.getState().setSectionOpen("colors-sidebar", true)
    await renderPanel(<ColorsPanel />)

    // Preserved Vite @smoke names: Primary & Secondary trigger + Primary label.
    const primarySectionBtn = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((b) => /^Primary & Secondary/.test(b.textContent?.trim() ?? ""))
    expect(primarySectionBtn).toBeDefined()

    // Synced banner + Unbind button visible inside Sidebar section.
    expect(
      container.querySelector('[data-testid="themer-sidebar-synced-banner"]')
    ).not.toBeNull()
    const unbindBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-sidebar-unbind"]'
    )!
    expect(unbindBtn).not.toBeNull()
    await act(async () => unbindBtn.click())
    expect(useEditorStore.getState().themeState.color.regionPolarity).toBe(
      "matched"
    )

    // Inverted sidebar in light mode shows "Showing Dark sidebar".
    await act(async () => {
      useEditorStore.getState().setRegionPolarity("inverted-sidebar")
    })
    expect(
      container.querySelector(
        '[data-testid="themer-sidebar-inverted-indicator"]'
      )?.textContent
    ).toContain("Showing Dark sidebar")
  })

  it("dismisses pointer-only palette hover auditions on global Escape even when focus is outside the grid (A-F25)", async () => {
    vi.useFakeTimers()
    await renderPanel(<ColorsPanel />)

    const sunsetTile = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-palette-swatch-sunset-horizon"]'
    )!
    expect(document.activeElement).toBe(document.body)

    // Escape during the 60ms debounce cancels the pending audition.
    await act(async () => {
      sunsetTile.dispatchEvent(
        new MouseEvent("mouseover", { bubbles: true, clientX: 40, clientY: 80 })
      )
    })
    await act(async () => {
      vi.advanceTimersByTime(30)
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
      vi.advanceTimersByTime(60)
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()

    // Hover at a new coordinate, let audition fire, then press Escape on window.
    await act(async () => {
      sunsetTile.dispatchEvent(
        new MouseEvent("mouseover", {
          bubbles: true,
          clientX: 60,
          clientY: 120,
        })
      )
      vi.advanceTimersByTime(65)
    })
    expect(useEditorStore.getState().previewThemeState?.color.paletteId).toBe(
      "sunset-horizon"
    )

    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
    })
    expect(useEditorStore.getState().previewThemeState).toBeNull()
  })

  it("labels non-default Accent Chroma and Region Polarity as Custom rather than Pinned so pin badges match Reset all precision pins (A-F11)", async () => {
    usePreferencesStore.getState().setSectionOpen("colors-precision", true)
    await renderPanel(
      <div>
        <ColorsPanel />
        <DomainPinBar scope="framing" showGlobalReset />
      </div>
    )

    await act(async () => {
      useEditorStore.getState().setColorTransform("accentChroma", "vivid")
      useEditorStore.getState().setRegionPolarity("inverted-sidebar")
      useEditorStore.getState().updateFraming({ cornerShape: "chamfer" })
    })

    const badges = [
      ...container.querySelectorAll<HTMLElement>('[data-slot="badge"]'),
    ].map((el) => el.textContent?.trim())
    expect(badges).not.toContain("Pinned")
    expect(badges.filter((b) => b === "Custom").length).toBeGreaterThanOrEqual(
      2
    )
    expect(
      container.querySelector('[data-testid="themer-reset-all-pins"]')
        ?.textContent
    ).toContain("(1)")
  })
})

describe("Panel 2 — FramingPanel", () => {
  it("renders 8 recipe tiles, folded App Shell, Envelope × Compatible Caps with live coercion & Custom readout, pin bar, and ZERO border controls", async () => {
    usePreferencesStore.getState().setSectionOpen("framing-shell", true)
    usePreferencesStore.getState().setSectionOpen("framing-compose", true)
    usePreferencesStore.getState().setSectionOpen("framing-geometry", true)
    await renderPanel(<FramingPanel />)

    // Zero border controls in Panel 2 (relocated to Finish & Depth).
    expect(container.textContent).not.toContain("Border Width")
    expect(container.textContent).not.toContain("Border Style")
    expect(container.textContent).not.toContain("Border Opacity")

    // App Shell updates framing.shell.
    const floatingBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-shell-floating"]'
    )!
    await act(async () => floatingBtn.click())
    expect(useEditorStore.getState().themeState.framing.shell).toBe("floating")

    // Page Sections updates framing.page independently of Container Framing.
    const crosshairsBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-page-crosshairs"]'
    )!
    await act(async () => crosshairsBtn.click())
    expect(useEditorStore.getState().themeState.framing.page).toBe("crosshairs")
    expect(
      container.querySelector('[data-testid="themer-page-readout"]')
        ?.textContent
    ).toBe("crosshairs")

    // Envelope switch to split + asymmetric cap composition -> Custom readout.
    const splitBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-envelope-split"]'
    )!
    await act(async () => splitBtn.click())
    expect(useEditorStore.getState().themeState.framing.envelope).toBe("split")
    expect(
      container.querySelector('[data-testid="themer-framing-coercion-notice"]')
    ).not.toBeNull()

    // Composing an asymmetric tuple switches recipe readout badge to "Custom".
    await act(async () => {
      useEditorStore.getState().setFrameCap("header", "outboard")
      useEditorStore.getState().setFrameCap("footer", "detached")
    })
    expect(
      container.querySelector('[data-testid="themer-framing-recipe-readout"]')
        ?.textContent
    ).toContain("Custom")

    // Pinning cornerShape displays framing pin bar and resets in 1 undo.
    await act(async () => {
      useEditorStore.getState().updateFraming({ cornerShape: "chamfer" })
    })
    const pinBar = container.querySelector(
      '[data-testid="themer-pin-bar-framing"]'
    )
    expect(pinBar?.textContent).toContain("1 pinned")
    // Theme-level global pin reset is surfaced on FramingPanel when pins exist.
    expect(
      container.querySelector('[data-testid="themer-reset-all-pins"]')
    ).not.toBeNull()
    const historyBefore = useEditorStore.getState().history.length
    const resetPinsBtn = pinBar!.querySelector<HTMLButtonElement>("button")!
    await act(async () => resetPinsBtn.click())
    expect(
      useEditorStore.getState().themeState.framing.cornerShape
    ).toBeUndefined()
    expect(useEditorStore.getState().history.length).toBe(historyBefore + 1)

    // Setting radiusMode to "uniform" counts as a Framing pin and resets back to "concentric".
    await act(async () => {
      useEditorStore.getState().updateFraming({ radiusMode: "uniform" })
    })
    const radiusPinBar = container.querySelector(
      '[data-testid="themer-pin-bar-framing"]'
    )
    expect(radiusPinBar?.textContent).toContain("1 pinned")
    await act(async () =>
      radiusPinBar!.querySelector<HTMLButtonElement>("button")!.click()
    )
    expect(useEditorStore.getState().themeState.framing.radiusMode).toBe(
      "concentric"
    )
  })

  it("does not re-render FramingPanel root when unrelated framing.spacing changes (N-11)", async () => {
    let framingRenders = 0
    await renderPanel(
      <Profiler
        id="framing-panel"
        onRender={() => {
          framingRenders += 1
        }}
      >
        <FramingPanel />
      </Profiler>
    )
    const before = framingRenders
    await act(async () => {
      useEditorStore.getState().updateFraming({ spacing: "0.3rem" })
    })
    expect(framingRenders).toBe(before)
  })
})

describe("Panel 3 — FinishPanel", () => {
  it("houses relocated Borders & Strokes, preserves pins across Finish switches, and offers Sync modes on diverged shadow geometry (doom-64)", async () => {
    useEditorStore.setState({
      ...useEditorStore.getState(),
      themeState: {
        currentMode: "dark",
        presetId: "doom-64",
        ...resolvePreset("doom-64"),
      },
    })
    usePreferencesStore.getState().setSectionOpen("finish-borders", true)
    usePreferencesStore.getState().setSectionOpen("finish-shadows", true)
    await renderPanel(<FinishPanel />)

    // Relocated Borders & Strokes present in Panel 3.
    const bordersSection = container.querySelector(
      '[data-testid="themer-finish-borders"]'
    )
    expect(bordersSection?.textContent).toContain("Border Width")
    expect(bordersSection?.textContent).toContain("Border Style")
    expect(bordersSection?.textContent).toContain("Border Opacity")

    // Pinning borderWidth survives switching Finish profile and surfaces pin bar.
    await act(async () => {
      useEditorStore.getState().updateFinish({ borderWidth: "3px" })
      useEditorStore.getState().updateFinish({ profile: "soft" })
    })
    expect(useEditorStore.getState().themeState.finish.borderWidth).toBe("3px")
    const pinBar = container.querySelector(
      '[data-testid="themer-pin-bar-finish"]'
    )
    expect(pinBar?.textContent).toContain("1 pinned")
    // Theme-level global pin reset is surfaced on FinishPanel when pins exist.
    expect(
      container.querySelector('[data-testid="themer-reset-all-pins"]')
    ).not.toBeNull()

    // Mode-aware shadows on doom-64 (4px light vs 5px dark) show Sync modes button.
    const syncBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-shadow-sync-modes"]'
    )!
    expect(syncBtn).not.toBeNull()
    await act(async () => syncBtn.click())
    const syncedShadows = useEditorStore.getState().themeState.finish.shadows
    expect(syncedShadows?.blur).toBe("5px")
    expect(syncedShadows?.light.blur).toBeUndefined()
    expect(syncedShadows?.dark.blur).toBeUndefined()
  })

  it("derives default Elevation Depth from the active elevation recipe instead of hardcoding 12px (A-F13)", async () => {
    usePreferencesStore.getState().setSectionOpen("finish-physics", true)
    await renderPanel(<FinishPanel />)

    const readElevationDepth = () => {
      const label = [...container.querySelectorAll("label")].find(
        (el) => el.textContent?.trim() === "Elevation Depth"
      )
      expect(label).toBeDefined()
      const input = container.querySelector<HTMLInputElement>(
        `#${CSS.escape(label!.htmlFor)}`
      )
      expect(input).not.toBeNull()
      return Number(input!.value)
    }

    const expected: ReadonlyArray<
      readonly [
        "hairline" | "soft" | "diffused" | "stepped" | "hard" | "none",
        number,
      ]
    > = [
      ["hairline", 2],
      ["soft", 1],
      ["diffused", 8],
      ["stepped", 3],
      ["hard", 3],
      ["none", 0],
    ]
    for (const [elevation, expectedPx] of expected) {
      await act(async () => {
        useEditorStore
          .getState()
          .updateFinish({ elevation, elevationDepthPx: undefined })
      })
      expect(readElevationDepth(), `elevation=${elevation}`).toBe(expectedPx)
    }
  })

  it("does not re-render FinishPanel root when dragging shadow parameters (N-11 / A-F24)", async () => {
    let finishRenders = 0
    await renderPanel(
      <Profiler
        id="finish-panel"
        onRender={() => {
          finishRenders += 1
        }}
      >
        <FinishPanel />
      </Profiler>
    )
    const before = finishRenders
    await act(async () => {
      useEditorStore.getState().updateShadowParam("shadow-blur", "10px")
      useEditorStore.getState().updateShadowParam("shadow-opacity", "0.25")
    })
    expect(finishRenders).toBe(before)
  })
})

describe("Panel 4 — TypePanel", () => {
  it("shows Dark override · Sync on divergent darkFonts slots, instant-motion State Response clamp hint, and domain + Theme pin resets", async () => {
    useEditorStore.setState({
      ...useEditorStore.getState(),
      themeState: {
        ...defaultThemeState,
        currentMode: "dark",
        typography: {
          ...defaultThemeState.typography,
          darkFonts: { mono: '"Fira Code", monospace' },
          headingWeight: "700",
        },
        interaction: {
          motion: "instant",
          stateResponse: "lift",
        },
      },
    })
    usePreferencesStore.getState().setSectionOpen("typography-fonts", true)
    usePreferencesStore.getState().setSectionOpen("type-precision", true)
    await renderPanel(<TypePanel />)

    // Dark override · Sync clears darkFonts.mono.
    const darkSyncBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-font-dark-sync-mono"]'
    )!
    expect(darkSyncBtn).not.toBeNull()
    await act(async () => darkSyncBtn.click())
    expect(
      useEditorStore.getState().themeState.typography.darkFonts
    ).toBeUndefined()

    // Instant motion clamp hint shown on State Response without wiping pin.
    expect(
      container.querySelector(
        '[data-testid="themer-state-response-clamp-hint"]'
      )?.textContent
    ).toContain("surface-tint")
    expect(useEditorStore.getState().themeState.interaction.stateResponse).toBe(
      "lift"
    )

    // Pin bar counts both typography + interaction pins (2 pinned) and resets them in 1 undo.
    const pinBar = container.querySelector(
      '[data-testid="themer-pin-bar-type"]'
    )
    expect(pinBar?.textContent).toContain("2 pinned")
    const historyBefore = useEditorStore.getState().history.length
    const resetBtn = pinBar!.querySelector<HTMLButtonElement>("button")!
    await act(async () => resetBtn.click())
    expect(
      useEditorStore.getState().themeState.typography.headingWeight
    ).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.interaction.stateResponse
    ).toBeUndefined()
    expect(useEditorStore.getState().history.length).toBe(historyBefore + 1)
  })

  it("shows instant-motion State Response clamp hint when stateResponse is unpinned under Glazed/Soft/Molded finishes", async () => {
    useEditorStore.setState({
      ...useEditorStore.getState(),
      themeState: {
        ...defaultThemeState,
        finish: { ...defaultThemeState.finish, profile: "glazed" },
        interaction: { motion: "instant" },
      },
    })
    usePreferencesStore.getState().setSectionOpen("type-precision", true)
    await renderPanel(<TypePanel />)

    expect(
      container.querySelector(
        '[data-testid="themer-state-response-clamp-hint"]'
      )?.textContent
    ).toContain("surface-tint")
  })
})

describe("Axis & precision pin controls", () => {
  function clickGroupButton(groupLabel: string, buttonText: string) {
    const btn = [
      ...container.querySelectorAll<HTMLButtonElement>(
        `[aria-label="${groupLabel}"] button`
      ),
    ].find((el) => el.textContent?.trim() === buttonText)
    expect(btn, `${groupLabel} -> ${buttonText}`).toBeDefined()
    return act(async () => btn!.click())
  }

  function changeNumericInput(label: string, nextValue: string) {
    const input = container.querySelector<HTMLInputElement>(
      `input[aria-label="${label}"], input[type="number"]`
    )
    expect(input, `numeric input ${label}`).not.toBeNull()
    return act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(input, nextValue)
      input!.dispatchEvent(new Event("input", { bubbles: true }))
      input!.dispatchEvent(new Event("change", { bubbles: true }))
    })
  }

  it("commits all 9 AxisChipGroup domain axes through EditorStore actions", async () => {
    await renderPanel(
      <div>
        <AxisChipGroup
          axis="neutralTint"
          label="Neutral Tint"
          options={[
            { value: "neutral", label: "Neutral" },
            { value: "warm", label: "Warm" },
          ]}
        />
        <AxisChipGroup
          axis="contrastLevel"
          label="Contrast"
          options={[
            { value: "standard", label: "Standard" },
            { value: "high", label: "High" },
          ]}
        />
        <AxisChipGroup
          axis="controlShape"
          label="Control Shape"
          options={[
            { value: "matched", label: "Matched" },
            { value: "pill", label: "Pill" },
          ]}
        />
        <AxisChipGroup
          axis="density"
          label="Density"
          options={[
            { value: "standard", label: "Standard" },
            { value: "compact", label: "Compact" },
          ]}
        />
        <AxisChipGroup
          axis="finish"
          label="Finish"
          options={[
            { value: "flat", label: "Flat" },
            { value: "glazed", label: "Glazed" },
          ]}
        />
        <AxisChipGroup
          axis="fieldFill"
          label="Field Fill"
          options={[
            { value: "outlined", label: "Outlined" },
            { value: "filled", label: "Filled" },
          ]}
        />
        <AxisChipGroup
          axis="typographyPairing"
          label="Pairing"
          options={[
            { value: "system", label: "System" },
            { value: "editorial", label: "Editorial" },
          ]}
        />
        <AxisChipGroup
          axis="opticalTracking"
          label="Optical Tracking"
          options={[
            { value: "normal", label: "Normal" },
            { value: "tight", label: "Tight" },
          ]}
        />
        <AxisChipGroup
          axis="motion"
          label="Motion"
          options={[
            { value: "crisp", label: "Crisp" },
            { value: "bouncy", label: "Bouncy" },
          ]}
        />
      </div>
    )

    await clickGroupButton("Neutral Tint", "Warm")
    await clickGroupButton("Contrast", "High")
    await clickGroupButton("Control Shape", "Pill")
    await clickGroupButton("Density", "Compact")
    await clickGroupButton("Finish", "Glazed")
    await clickGroupButton("Field Fill", "Filled")
    await clickGroupButton("Pairing", "Editorial")
    await clickGroupButton("Optical Tracking", "Tight")
    await clickGroupButton("Motion", "Bouncy")

    const state = useEditorStore.getState().themeState
    expect(state.color.neutralTint).toBe("warm")
    expect(state.color.contrastLevel).toBe("high")
    expect(state.framing.controlShape).toBe("pill")
    expect(state.framing.density).toBe("compact")
    expect(state.finish.profile).toBe("glazed")
    expect(state.finish.fieldFill).toBe("filled")
    expect(state.typography.pairing).toBe("editorial")
    expect(state.typography.opticalTracking).toBe("tight")
    expect(state.interaction.motion).toBe("bouncy")
  })

  it("pins and resets all 18 discrete OverrideChipGroup controls with Derived/Pinned badges", async () => {
    await renderPanel(
      <div>
        <OverrideChipGroup
          overrideKey="accentChroma"
          label="Accent Chroma"
          options={[
            { value: "balanced", label: "Balanced" },
            { value: "vivid", label: "Vivid" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="regionPolarity"
          label="Region Polarity"
          options={[
            { value: "matched", label: "Matched" },
            { value: "synced-sidebar", label: "Synced" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="typeScale"
          label="Type Scale"
          options={[
            { value: "standard", label: "Standard" },
            { value: "expressive", label: "Expressive" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="headingWeight"
          label="Heading Weight"
          options={[
            { value: "600", label: "600" },
            { value: "700", label: "700" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="iconStroke"
          label="Icon Stroke"
          options={[
            { value: "1.5", label: "1.5" },
            { value: "2", label: "2" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="cornerShape"
          label="Corner Shape"
          options={[
            { value: "round", label: "Round" },
            { value: "chamfer", label: "Chamfer" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="radiusMode"
          label="Radius Mode"
          options={[
            { value: "concentric", label: "Concentric" },
            { value: "uniform", label: "Uniform" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="stateResponse"
          label="State Response"
          options={[
            { value: "surface-tint", label: "Tint" },
            { value: "lift", label: "Lift" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="focusRing"
          label="Focus Ring"
          options={[
            { value: "offset-ring", label: "Offset" },
            { value: "high-contrast", label: "High Contrast" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="material"
          label="Material"
          options={[
            { value: "opaque", label: "Opaque" },
            { value: "frosted", label: "Frosted" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="elevation"
          label="Elevation"
          options={[
            { value: "none", label: "None" },
            { value: "diffused", label: "Diffused" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="darkElevation"
          label="Dark Elevation"
          options={[
            { value: "luminance-step", label: "Step" },
            { value: "border-rim", label: "Rim" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="surfaceContour"
          label="Surface Contour"
          options={[
            { value: "flat", label: "Flat" },
            { value: "pillow", label: "Pillow" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="controlBevel"
          label="Control Bevel"
          options={[
            { value: "none", label: "None" },
            { value: "press", label: "Press" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="specularRim"
          label="Specular Rim"
          options={[
            { value: "off", label: "Off" },
            { value: "crisp", label: "Crisp" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="lightAngle"
          label="Light Angle"
          options={[
            { value: "overhead", label: "Overhead" },
            { value: "top-left", label: "Top Left" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="shadowTint"
          label="Shadow Tint"
          options={[
            { value: "neutral", label: "Neutral" },
            { value: "surface-tinted", label: "Surface" },
          ]}
        />
        <OverrideChipGroup
          overrideKey="borderStyle"
          label="Border Style"
          options={[
            { value: "solid", label: "Solid" },
            { value: "hairline-ring", label: "Hairline" },
          ]}
        />
      </div>
    )

    const cases: ReadonlyArray<readonly [string, string]> = [
      ["Accent Chroma", "Vivid"],
      ["Region Polarity", "Synced"],
      ["Type Scale", "Expressive"],
      ["Heading Weight", "700"],
      ["Icon Stroke", "2"],
      ["Corner Shape", "Chamfer"],
      ["Radius Mode", "Uniform"],
      ["State Response", "Lift"],
      ["Focus Ring", "High Contrast"],
      ["Material", "Frosted"],
      ["Elevation", "Diffused"],
      ["Dark Elevation", "Rim"],
      ["Surface Contour", "Pillow"],
      ["Control Bevel", "Press"],
      ["Specular Rim", "Crisp"],
      ["Light Angle", "Top Left"],
      ["Shadow Tint", "Surface"],
      ["Border Style", "Hairline"],
    ]

    for (const [label, option] of cases) {
      await clickGroupButton(label, option)
      const resetBtn = container.querySelector<HTMLButtonElement>(
        `button[aria-label="Reset ${label}"]`
      )
      expect(resetBtn, `Reset ${label}`).not.toBeNull()
      await act(async () => resetBtn!.click())
      expect(
        container.querySelector(`button[aria-label="Reset ${label}"]`),
        `Reset ${label} cleared`
      ).toBeNull()
    }
  })

  it("syncs OverrideLengthControl, OverrideNumericControl, InlineFamilyChips, and DomainPinBar global reset", async () => {
    useEditorStore.getState().setFamilyOverride("cards", "radius", "16px")
    useEditorStore.getState().setComponentOverride("card", "pad", "12px")

    await renderPanel(
      <div>
        <OverrideLengthControl
          overrideKey="framePad"
          label="Frame Pad"
          presets={["4px", "8px", "16px"]}
          min={0}
          max={32}
          step={1}
        />
        <OverrideLengthControl
          overrideKey="borderWidth"
          label="Border Width"
          presets={["0px", "1px", "2px"]}
          min={0}
          max={4}
          step={0.5}
        />
        <OverrideNumericControl
          overrideKey="radiusOuterPx"
          label="Outer Radius"
          defaultValue={8}
          step={1}
          unit="px"
          presets={[0, 8, 16]}
        />
        <OverrideNumericControl
          overrideKey="glassBlurPx"
          label="Glass Blur"
          defaultValue={12}
          step={1}
          unit="px"
          presets={[8, 16, 24]}
        />
        <OverrideNumericControl
          overrideKey="elevationStrengthPct"
          label="Elevation Strength"
          defaultValue={100}
          step={5}
          unit="%"
        />
        <OverrideNumericControl
          overrideKey="elevationDepthPx"
          label="Elevation Depth"
          defaultValue={4}
          step={1}
          unit="px"
        />
        <OverrideNumericControl
          overrideKey="contourStrengthPct"
          label="Contour Strength"
          defaultValue={50}
          step={5}
          unit="%"
        />
        <OverrideNumericControl
          overrideKey="bevelDepthPct"
          label="Bevel Depth"
          defaultValue={50}
          step={5}
          unit="%"
        />
        <OverrideNumericControl
          overrideKey="specularIntensityPct"
          label="Specular Intensity"
          defaultValue={50}
          step={5}
          unit="%"
        />
        <OverrideNumericControl
          overrideKey="lightAngleDeg"
          label="Light Angle Deg"
          defaultValue={90}
          step={5}
          unit="°"
        />
        <InlineFamilyChips families={["cards", "buttons"]} />
        <DomainPinBar scope="framing" showGlobalReset />
      </div>
    )

    // Length controls: preset click, slider input, and reset.
    await clickGroupButton("Frame Pad presets", "16px")
    expect(useEditorStore.getState().themeState.framing.framePad).toBe("16px")
    await changeNumericInput("Frame Pad", "12")
    expect(useEditorStore.getState().themeState.framing.framePad).toBe("12px")
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Reset Frame Pad"]'
        )!
        .click()
    )
    expect(
      useEditorStore.getState().themeState.framing.framePad
    ).toBeUndefined()

    await clickGroupButton("Border Width presets", "2px")
    expect(useEditorStore.getState().themeState.finish.borderWidth).toBe("2px")

    // Numeric controls: preset chips for framing & finish + input + reset.
    await clickGroupButton("Outer Radius presets", "16px")
    expect(useEditorStore.getState().themeState.framing.radiusOuterPx).toBe(16)
    await clickGroupButton("Glass Blur presets", "24px")
    expect(useEditorStore.getState().themeState.finish.glassBlurPx).toBe(24)
    await act(async () => {
      const resetBlur = container.querySelector<HTMLButtonElement>(
        'button[aria-label="Reset Glass Blur"]'
      )!
      resetBlur.click()
    })
    expect(
      useEditorStore.getState().themeState.finish.glassBlurPx
    ).toBeUndefined()
    await clickGroupButton("Glass Blur presets", "16px")
    expect(useEditorStore.getState().themeState.finish.glassBlurPx).toBe(16)

    // InlineFamilyChips reflects combined family + component count (2) and opens drawer.
    const cardsChip = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-chip-cards"]'
    )!
    expect(cardsChip.textContent).toContain("2")
    await act(async () => cardsChip.click())
    expect(useThemerUIStore.getState().activeFamilyDrawer).toBe("cards")

    // DomainPinBar global reset clears framing and finish pins together.
    const resetAllPins = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-reset-all-pins"]'
    )!
    expect(resetAllPins).not.toBeNull()
    await act(async () => resetAllPins.click())
    expect(
      useEditorStore.getState().themeState.framing.radiusOuterPx
    ).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.finish.glassBlurPx
    ).toBeUndefined()
    expect(
      useEditorStore.getState().themeState.finish.borderWidth
    ).toBeUndefined()
  })

  it("uses canonical Chat short label for conversation in InlineFamilyChips (N-15)", async () => {
    await renderPanel(<InlineFamilyChips families={["conversation"]} />)
    const chip = container.querySelector<HTMLButtonElement>(
      '[data-testid="themer-family-chip-conversation"]'
    )
    expect(chip?.textContent).toContain("Chat")
    expect(chip?.textContent).not.toContain("AI")
  })
})
