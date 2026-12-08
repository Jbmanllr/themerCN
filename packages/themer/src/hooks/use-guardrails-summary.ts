"use client"

// Shared off-path 200 ms debounced Guardrails subscription hub (ADR 0002).
//
// Contract:
// - One reference-counted imperative `useEditorStore.subscribe` per active
//   Color mode shared by all mounted callers of `useGuardrailsSummary` and
//   `useGuardrailsReport`, backed by `evaluateGuardrails`'s `WeakMap` cache.
// - Never subscribes to `themeState` inside a Zustand selector during render,
//   keeping `Store action: selector colour parses = 0` and `0` synchronous
//   colour parses / `JSON.stringify` calls per slider step.
// - Evaluates synchronously when a channel opens (mount, activation, mode
//   switch, or Toolbar overflow menu open) so consumers never flash stale
//   counts or a 200 ms blank state.
// - Tears down subscriptions and pending timers immediately when the Themer UI
//   closes, `showContrastWarnings` turns off, or the last subscriber unmounts.

import * as React from "react"
import { GUARDRAILS_DEBOUNCE_MS } from "../config/constants"
import { useEditorStore } from "../stores/editor-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import type {
  A11ySimulatorsState,
  GuardrailsReport,
  GuardrailsSummary,
  ThemeEditorState,
  ThemeMode,
} from "../types"
import { evaluateGuardrails } from "../utils/guardrails"
import { useColorMode } from "./use-color-mode"

interface ModeChannel {
  report: GuardrailsReport
  lastThemeState: ThemeEditorState
  readonly listeners: Set<() => void>
  unsubscribe: () => void
  timer: ReturnType<typeof setTimeout> | undefined
}

const channels: Partial<Record<ThemeMode, ModeChannel>> = {}

function notifyChannel(channel: ModeChannel): void {
  for (const listener of channel.listeners) listener()
}

function getOrCreateChannel(mode: ThemeMode): ModeChannel {
  const existing = channels[mode]
  if (existing) return existing

  const initialThemeState = useEditorStore.getState().themeState
  const channel: ModeChannel = {
    report: evaluateGuardrails(initialThemeState, mode),
    lastThemeState: initialThemeState,
    listeners: new Set(),
    timer: undefined,
    unsubscribe: () => {},
  }

  channel.unsubscribe = useEditorStore.subscribe((state) => {
    if (state.themeState === channel.lastThemeState) return
    channel.lastThemeState = state.themeState
    if (channel.timer !== undefined) clearTimeout(channel.timer)
    channel.timer = setTimeout(() => {
      channel.timer = undefined
      const next = evaluateGuardrails(channel.lastThemeState, mode)
      if (next !== channel.report) {
        channel.report = next
        notifyChannel(channel)
      }
    }, GUARDRAILS_DEBOUNCE_MS)
  })

  channels[mode] = channel
  return channel
}

function subscribeModeChannel(
  mode: ThemeMode,
  listener: () => void
): () => void {
  const channel = getOrCreateChannel(mode)
  channel.listeners.add(listener)

  return () => {
    channel.listeners.delete(listener)
    if (channel.listeners.size === 0) {
      channel.unsubscribe()
      if (channel.timer !== undefined) {
        clearTimeout(channel.timer)
        channel.timer = undefined
      }
      if (channels[mode] === channel) {
        delete channels[mode]
      }
    }
  }
}

function getModeChannelSnapshot(mode: ThemeMode): GuardrailsReport {
  const existing = channels[mode]
  if (existing) return existing.report
  return evaluateGuardrails(useEditorStore.getState().themeState, mode)
}

/**
 * Flush any pending debounced Guardrails evaluation immediately (for 1-click
 * Auto-Fix and Harmonize actions inside the Guardrails dialog).
 */
export function flushGuardrails(mode?: ThemeMode): void {
  const targets: readonly ThemeMode[] = mode ? [mode] : ["light", "dark"]
  const currentThemeState = useEditorStore.getState().themeState

  for (const target of targets) {
    const channel = channels[target]
    if (!channel) continue
    if (channel.timer !== undefined) {
      clearTimeout(channel.timer)
      channel.timer = undefined
    }
    channel.lastThemeState = currentThemeState
    const next = evaluateGuardrails(currentThemeState, target)
    if (next !== channel.report) {
      channel.report = next
      notifyChannel(channel)
    }
  }
}

const EMPTY_SUMMARY: Readonly<GuardrailsSummary> = Object.freeze({
  blockingCount: 0,
  textFailCount: 0,
  nonTextFailCount: 0,
  physicsErrorCount: 0,
  advisoryCount: 0,
  visualWeight: 0,
  status: "ok",
  activeSimulatorCount: 0,
})

function countActiveSimulators(simulators: A11ySimulatorsState): number {
  let count = 0
  if (simulators.reducedMotion) count++
  if (simulators.reducedTransparency) count++
  if (simulators.moreContrast) count++
  if (simulators.forcedColors) count++
  return count
}

const noopSubscribe = () => () => {}
const nullSnapshot = (): GuardrailsReport | null => null

/**
 * Subscribe to the shared off-path 200 ms debounced Guardrails report for one
 * Color mode (defaults to the active Color mode).
 */
export function useGuardrailsReport(
  modeOverride?: ThemeMode
): GuardrailsReport {
  const pageMode = useColorMode().mode
  const mode = modeOverride ?? pageMode

  const subscribe = React.useCallback(
    (onStoreChange: () => void) => subscribeModeChannel(mode, onStoreChange),
    [mode]
  )
  const getSnapshot = React.useCallback(
    () => getModeChannelSnapshot(mode),
    [mode]
  )

  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/**
 * Live Guardrails summary for the ActionBar badge and Guardrails status pill.
 * Active only while the Themer UI is open and `showContrastWarnings` is true;
 * returns `EMPTY_SUMMARY` (plus any active simulator count) and unsubscribes
 * cleanly when disabled or closed.
 */
export function useGuardrailsSummary(): GuardrailsSummary {
  const showContrastWarnings = usePreferencesStore(
    (state) => state.showContrastWarnings
  )
  const isOpen = useThemerUIStore((state) => state.isOpen)
  const activeSimulatorCount = useThemerUIStore((state) =>
    countActiveSimulators(state.a11ySimulators)
  )
  const { mode } = useColorMode()
  const active = showContrastWarnings && isOpen

  const subscribe = React.useCallback(
    (onStoreChange: () => void) =>
      active ? subscribeModeChannel(mode, onStoreChange) : noopSubscribe(),
    [active, mode]
  )

  const getSnapshot = React.useCallback(
    (): GuardrailsReport | null =>
      active ? getModeChannelSnapshot(mode) : null,
    [active, mode]
  )

  const report = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    nullSnapshot
  )

  return React.useMemo<GuardrailsSummary>(() => {
    if (!report) {
      return activeSimulatorCount === 0
        ? EMPTY_SUMMARY
        : { ...EMPTY_SUMMARY, activeSimulatorCount }
    }
    return {
      ...report.summary,
      activeSimulatorCount,
    }
  }, [report, activeSimulatorCount])
}
