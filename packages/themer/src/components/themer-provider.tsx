"use client"

// The editor's context root, mounted by <Themer> (components/themer.tsx)
// beside the Host app's tree: registers Host Presets and extra colours, applies
// the edited theme to the Host app's document, and binds the keyboard shortcuts.
//
// Contract:
// - Registration (configurePresets, configureExtraColors) happens during
//   render, before any child reads the registries; hosts pass `presets` and
//   `extraColors` as module-level constants.
// - The light/dark mode comes from useColorMode (hooks/use-color-mode.ts,
//   provided by components/color-mode.tsx: the Host's controlled
//   `colorMode`, or the `.dark` class on <html>). The store's mode mirrors
//   it (hydration, then this provider's mode sync), and the Theme is applied
//   in the store's mode. It writes CSS variables (and the shadow override
//   sheet), never the class.
// - The Host page is themed by startThemedDocument (utils/apply-theme.ts)
//   while the Theme override is on: CSS variables, the shadow override sheet
//   and the Theme's font links, all removed when the override goes off or the
//   provider unmounts.
// - The head script's restore sheet (RESTORE_STYLE_ID) is removed by the
//   first apply, or at once when the override is off, so the page never
//   shows a stale copy of the Theme.
//
// See: packages/themer/ARCHITECTURE.md ("Core Entry Points").

import * as React from "react"
import type { ThemerConfig, ThemerContextValue } from "../types"
import {
  useKeyboardShortcut,
  parseShortcut,
  themerShortcuts,
} from "../hooks/use-keyboard-shortcut"
import { useThemerUIStore } from "../stores/themer-ui-store"
import { useEditorStore } from "../stores/editor-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { startThemedDocument } from "../utils/apply-theme"
import { useColorMode } from "../hooks/use-color-mode"
import { ThemerContext } from "../hooks/use-themer-context"
import {
  DEFAULT_STORAGE_NAMESPACE,
  RESTORE_STYLE_ID,
  SHORTCUTS,
} from "../config/constants"
import { configurePresets, getDefaultPresetId } from "../config/presets"
import { configureExtraColors } from "../config/extra-colors"
import { isProduction } from "../utils/is-production"
import { isValidToggleShortcut } from "../utils/shortcuts"

interface ThemerProviderProps {
  children: React.ReactNode
  config?: ThemerConfig
  storageNamespace?: string
}

/**
 * Provider for the themer package
 * Sets up keyboard shortcuts and theme application
 */
/**
 * Invalid shortcuts already warned about, so StrictMode's second mount (or a
 * remount) does not repeat the warning.
 */
const warnedShortcuts = new Set<string>()

export function ThemerProvider({
  children,
  config: userConfig,
  storageNamespace = DEFAULT_STORAGE_NAMESPACE,
}: ThemerProviderProps) {
  // Merge user config with defaults
  // Unset (undefined) props keep the defaults. No zIndex default: the
  // Themer UI and the trigger fall back to their own Z_INDEX layers
  // (config/constants.ts); a Host value applies to both. No font endpoint
  // default: without one the picker searches the bundled list.
  // An unrecognisable shortcut falls back to the default toggle (warned
  // below), so config.shortcut always parses.
  const requestedShortcut = userConfig?.shortcut
  const requestedToggle =
    requestedShortcut === undefined ? null : parseShortcut(requestedShortcut)
  const shortcutInvalid =
    requestedShortcut !== undefined && requestedToggle === null
  const config = React.useMemo<ThemerConfig>(
    () => ({
      ...userConfig,
      showTrigger: userConfig?.showTrigger ?? true,
      shortcut:
        requestedShortcut === undefined || shortcutInvalid
          ? SHORTCUTS.toggle
          : requestedShortcut,
    }),
    [userConfig, requestedShortcut, shortcutInvalid]
  )

  React.useEffect(() => {
    if (!shortcutInvalid || isProduction()) return
    if (warnedShortcuts.has(requestedShortcut)) return
    warnedShortcuts.add(requestedShortcut)
    console.warn(
      `[themercn] shortcut "${requestedShortcut}" is not a valid shortcut ` +
        `(modifiers: ctrl/control, alt/option, shift, meta/cmd/command). ` +
        `Using the default "${SHORTCUTS.toggle}".`
    )
  }, [requestedShortcut, shortcutInvalid])

  // Host presets must be in the registry before any child (preset picker,
  // store actions) reads it, so register during render. Idempotent for the
  // same `presets` array, which hosts pass as a module-level constant.
  configurePresets({
    presets: config.presets,
    defaultPreset: config.defaultPreset,
  })
  // Host extra colours likewise (colour list, search, inspector, apply).
  configureExtraColors(config.extraColors)

  // A fresh store (nothing persisted) starts on the Host app's default preset.
  const adoptDefaultPreset = useEditorStore((state) => state.adoptDefaultPreset)
  const refreshUntouchedPreset = useEditorStore(
    (state) => state.refreshUntouchedPreset
  )
  // A layout effect, so a first visit never paints the library default
  // before the Host Preset replaces it. Then a restored, unedited preset is
  // brought up to its current source (host tokens may have changed since it
  // was stored); this must run after configurePresets above, never at
  // module-load hydration, when Host Presets are not registered yet.
  React.useLayoutEffect(() => {
    adoptDefaultPreset(getDefaultPresetId())
    refreshUntouchedPreset()
  }, [
    adoptDefaultPreset,
    refreshUntouchedPreset,
    config.defaultPreset,
    config.presets,
  ])

  const { mode } = useColorMode()

  // Store actions: stable references, and each is a no-op with nothing to
  // restore, so the shortcuts below need no availability check.
  const undo = useEditorStore((state) => state.undo)
  const redo = useEditorStore((state) => state.redo)
  const themeOverrideEnabled = usePreferencesStore(
    (state) => state.themeOverrideEnabled
  )

  // The mode sync, the one writer of the store's mode after hydration: the
  // store's mode mirrors the colour mode. Hydration put the colour mode on
  // the Theme, so at mount it has nothing to set. A layout effect after the
  // Preset adopt and refresh, so a mode change lands in the same commit as
  // the controls that read the colour mode (inside the toggle's reveal, for
  // an uncontrolled switch). A switch a controlling Host declines never
  // changes the colour mode, so nothing is set. It never applies: the
  // subscription below does, once.
  React.useLayoutEffect(() => {
    const { themeState, setCurrentMode } = useEditorStore.getState()
    if (themeState.currentMode !== mode) setCurrentMode(mode)
  }, [mode])

  // The Theme-apply path: while the override is on, the Host page is a
  // themed document. startThemedDocument applies the Theme, in the store's
  // mode, with its fonts once after the layout effects above, then on every
  // later Theme state change (a mode change included) through a store
  // subscription, so an edit never re-renders this provider. Its stop, when
  // the override goes off or the editor unmounts, removes everything it
  // wrote, the shadow override sheet and the font links included.
  // A layout effect, so the subscription ends in the commit that unmounts
  // this tree, before <Themer> rehydrates the stores for another
  // `storageNamespace`: the outgoing tree never applies the incoming state.
  React.useLayoutEffect(() => {
    if (!themeOverrideEnabled) {
      document.getElementById(RESTORE_STYLE_ID)?.remove()
      return undefined
    }
    return startThemedDocument(document, useEditorStore)
  }, [themeOverrideEnabled])

  // Keyboard shortcuts. useKeyboardShortcut keys its listener on the
  // shortcut string, so the fresh arrays and inline callbacks below do not
  // re-add listeners on every theme edit.
  const toggle = useThemerUIStore((state) => state.toggle)
  const isOpen = useThemerUIStore((state) => state.isOpen)
  const shortcutsEnabled = usePreferencesStore(
    (state) => state.shortcutsEnabled
  )
  const userToggleShortcut = usePreferencesStore(
    (state) => state.toggleShortcut
  )
  const userToggle =
    userToggleShortcut && isValidToggleShortcut(userToggleShortcut)
      ? parseShortcut(userToggleShortcut)
      : null
  const { key, modifiers } =
    userToggle ?? requestedToggle ?? themerShortcuts.toggle

  useKeyboardShortcut({
    key,
    modifiers,
    callback: toggle,
    enabled: shortcutsEnabled,
  })

  useKeyboardShortcut({
    key: themerShortcuts.undo.key,
    modifiers: themerShortcuts.undo.modifiers,
    callback: undo,
    enabled: isOpen && shortcutsEnabled,
  })

  useKeyboardShortcut({
    key: themerShortcuts.redo.key,
    modifiers: themerShortcuts.redo.modifiers,
    callback: redo,
    enabled: isOpen && shortcutsEnabled,
  })

  const contextValue = React.useMemo<ThemerContextValue>(
    () => ({ config, storageNamespace }),
    [config, storageNamespace]
  )

  return <ThemerContext value={contextValue}>{children}</ThemerContext>
}
