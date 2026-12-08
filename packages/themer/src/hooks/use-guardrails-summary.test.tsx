// @vitest-environment happy-dom
// Proves the shared 200 ms debounced useGuardrailsSummary / useGuardrailsReport
// subscription hub: synchronous initial evaluation, single shared store
// subscription across multiple callers, 200 ms debounce on live edits (0
// synchronous work on slider steps), teardown when closed or disabled, and
// active simulator count tracking.
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ColorModeProvider } from "../components/color-mode"
import { useEditorStore } from "../stores/editor-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import type { GuardrailsReport, GuardrailsSummary } from "../types"
import {
  flushGuardrails,
  useGuardrailsReport,
  useGuardrailsSummary,
} from "./use-guardrails-summary"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement

async function mount(node: React.ReactNode) {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root?.render(
      <ColorModeProvider colorMode="light" onColorModeChange={() => {}}>
        {node}
      </ColorModeProvider>
    )
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container?.remove()
  document.body.innerHTML = ""
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("useGuardrailsSummary & useGuardrailsReport shared debounced hub", () => {
  it("evaluates synchronously on activation, debounces edits by 200 ms, and shares one store subscription across callers", async () => {
    useEditorStore.getState().applyThemePreset("clean")
    useThemerUIStore.getState().open()

    const subscribeSpy = vi.spyOn(useEditorStore, "subscribe")
    let latestSummary: GuardrailsSummary | null = null
    let latestReport: GuardrailsReport | null = null

    function SummaryReader() {
      latestSummary = useGuardrailsSummary()
      return null
    }
    function ReportReader() {
      latestReport = useGuardrailsReport()
      return null
    }

    await mount(
      <>
        <SummaryReader />
        <ReportReader />
      </>
    )

    // Both hooks mounted for "light" share ONE imperative editor store subscription.
    expect(subscribeSpy).toHaveBeenCalledTimes(1)
    expect(latestSummary!.blockingCount).toBe(0)
    expect(latestSummary!.visualWeight).toBe(1.5)
    expect(latestReport!.summary.blockingCount).toBe(0)

    // Introduce a blocking contrast failure: stays debounced before 200 ms.
    await act(async () => {
      useEditorStore.getState().updateModeStyle("primary", "#ffffff")
      useEditorStore.getState().updateModeStyle("primary-foreground", "#ffffff")
    })
    expect(latestSummary!.blockingCount).toBe(0)

    await act(async () => {
      vi.advanceTimersByTime(199)
    })
    expect(latestSummary!.blockingCount).toBe(0)

    await act(async () => {
      vi.advanceTimersByTime(1)
    })
    expect(latestSummary!.blockingCount).toBeGreaterThanOrEqual(1)
    expect(latestSummary!.status).toBe("error")
    expect(latestReport!.summary.blockingCount).toBe(
      latestSummary!.blockingCount
    )
  })

  it("tears down cleanly when closed or showContrastWarnings is off and tracks activeSimulatorCount", async () => {
    useEditorStore.getState().applyThemePreset("clean")
    useThemerUIStore.getState().open()
    let latestSummary: GuardrailsSummary | null = null

    function SummaryReader() {
      latestSummary = useGuardrailsSummary()
      return null
    }
    await mount(<SummaryReader />)

    await act(async () => {
      useThemerUIStore.getState().setA11ySimulator("forcedColors", true)
    })
    expect(latestSummary!.activeSimulatorCount).toBe(1)

    await act(async () => {
      usePreferencesStore.getState().setShowContrastWarnings(false)
    })
    expect(latestSummary!.blockingCount).toBe(0)
    expect(latestSummary!.status).toBe("ok")
    expect(latestSummary!.activeSimulatorCount).toBe(1)

    await act(async () => {
      useThemerUIStore.getState().close()
    })
    expect(latestSummary!.activeSimulatorCount).toBe(0)
  })

  it("flushes pending updates immediately when flushGuardrails is called", async () => {
    useEditorStore.getState().applyThemePreset("clean")
    useThemerUIStore.getState().open()
    let latestSummary: GuardrailsSummary | null = null

    function SummaryReader() {
      latestSummary = useGuardrailsSummary()
      return null
    }
    await mount(<SummaryReader />)

    await act(async () => {
      useEditorStore.getState().updateModeStyle("primary", "#ffffff")
      useEditorStore.getState().updateModeStyle("primary-foreground", "#ffffff")
      flushGuardrails("light")
    })
    expect(latestSummary!.blockingCount).toBeGreaterThanOrEqual(1)
  })
})
