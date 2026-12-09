"use client"

import * as React from "react"
import { AlertTriangle, RotateCcw, Trash2 } from "lucide-react"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog"
import { Button } from "@workspace/ui/components/button"
import { FieldError } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { Kbd } from "@workspace/ui/components/kbd"
import { Separator } from "@workspace/ui/components/separator"
import { Switch } from "@workspace/ui/components/switch"
import { useShallow } from "zustand/react/shallow"
import { SHORTCUTS } from "../../../config/constants"
import { useColorMode } from "../../../hooks/use-color-mode"
import { useCurrentBreakpoint } from "../../../hooks/use-mobile-drawer"
import { useThemerContext } from "../../../hooks/use-themer-context"
import { useThemerSetting } from "../../../hooks/use-themer-settings"
import { resetAllThemerData } from "../../../stores/hydrate"
import { usePreferencesStore } from "../../../stores/preferences-store"
import {
  type BuiltInActionShortcutRole,
  eventToShortcutString,
  formatShortcut,
  getShortcutConflictRole,
  isModifierOnlyKey,
  resolveToggleShortcut,
} from "../../../utils/shortcuts"
import { SettingsRow } from "./settings-controls"

const BUILT_IN_SHORTCUT_ROLE_LABELS: Readonly<
  Record<BuiltInActionShortcutRole, string>
> = {
  undo: "Undo",
  redo: "Redo",
  inspector: "Toggle inspector",
}

const focusOnMount = (node: HTMLInputElement | null) => {
  node?.focus()
}

export function ShortcutsResetTab() {
  const { config, storageNamespace } = useThemerContext()
  const { controlled: isColorModeControlled } = useColorMode()
  const currentBreakpoint = useCurrentBreakpoint()
  const triggerBreakpoints = useThemerSetting("triggerBreakpoints")
  const activeToggleShortcut = useThemerSetting("toggleShortcut")
  const {
    shortcutsEnabled,
    toggleShortcut,
    setShortcutsEnabled,
    setToggleShortcut,
    resetPreferences,
  } = usePreferencesStore(
    useShallow((state) => ({
      shortcutsEnabled: state.shortcutsEnabled,
      toggleShortcut: state.toggleShortcut,
      setShortcutsEnabled: state.setShortcutsEnabled,
      setToggleShortcut: state.setToggleShortcut,
      resetPreferences: state.resetPreferences,
    }))
  )

  const [recording, setRecording] = React.useState(false)
  const [recordError, setRecordError] = React.useState<string | null>(null)
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false)

  const hostDefaultShortcut = resolveToggleShortcut(null, config.shortcut)
  const triggerHiddenHere =
    !config.showTrigger || !triggerBreakpoints.includes(currentBreakpoint)
  const showLockoutWarning = !shortcutsEnabled && triggerHiddenHere

  const handleRecordKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    event.preventDefault()
    event.stopPropagation()
    event.nativeEvent.stopImmediatePropagation()

    if (event.key === "Escape") {
      setRecording(false)
      setRecordError(null)
      return
    }

    if (isModifierOnlyKey(event.key)) return

    const recorded = eventToShortcutString(event.nativeEvent)
    if (!recorded) {
      setRecordError(
        "Include at least one modifier key (Ctrl, Alt, Shift, or Cmd)."
      )
      return
    }

    const conflictRole = getShortcutConflictRole(recorded)
    if (conflictRole) {
      setRecordError(
        `${formatShortcut(recorded)} conflicts with built-in ${BUILT_IN_SHORTCUT_ROLE_LABELS[conflictRole]}. Choose another shortcut.`
      )
      return
    }

    setToggleShortcut(recorded)
    setRecording(false)
    setRecordError(null)
  }

  const handleConfirmResetAll = () => {
    resetAllThemerData(storageNamespace, {
      clearColorMode: !isColorModeControlled,
    })
    setConfirmResetOpen(false)
  }

  return (
    <div className="flex flex-col gap-6">
      <SettingsRow
        title="Enable keyboard shortcuts"
        description="Toggle global Themer shortcuts (open/close, undo, redo, inspector)."
        htmlFor="themer-settings-shortcuts-enabled"
      >
        <Switch
          id="themer-settings-shortcuts-enabled"
          checked={shortcutsEnabled}
          onCheckedChange={setShortcutsEnabled}
          data-testid="themer-settings-shortcuts-enabled-switch"
        />
      </SettingsRow>

      {showLockoutWarning ? (
        <Alert
          variant="destructive"
          data-testid="themer-settings-lockout-warning"
        >
          <AlertTriangle />
          <AlertTitle>No way to reopen on this screen</AlertTitle>
          <AlertDescription>
            Both keyboard shortcuts and the floating button at your current
            viewport ({currentBreakpoint}) are off. Re-enable shortcuts or turn
            on the floating button before closing the Themer.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-2.5">
        <SettingsRow
          title="Open / close shortcut"
          description={`Press a key combination with at least one modifier. Host default: ${formatShortcut(hostDefaultShortcut)}.`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {recording ? (
              <Input
                ref={focusOnMount}
                readOnly
                value=""
                placeholder="Press keys… (Esc to cancel)"
                aria-label="Press new toggle shortcut"
                aria-invalid={Boolean(recordError)}
                data-testid="themer-settings-shortcut-input"
                className="w-52 font-mono text-xs md:text-xs"
                onKeyDown={handleRecordKeyDown}
                onBlur={() => {
                  setRecording(false)
                  setRecordError(null)
                }}
              />
            ) : (
              <>
                <Kbd data-testid="themer-settings-shortcut-value">
                  {formatShortcut(activeToggleShortcut)}
                </Kbd>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!shortcutsEnabled}
                  data-testid="themer-settings-shortcut-record"
                  onClick={() => {
                    setRecordError(null)
                    setRecording(true)
                  }}
                >
                  Record
                </Button>
                {toggleShortcut !== null ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid="themer-settings-shortcut-reset"
                    onClick={() => setToggleShortcut(null)}
                  >
                    Reset to default
                  </Button>
                ) : null}
              </>
            )}
          </div>
        </SettingsRow>

        {recordError ? (
          <FieldError
            data-testid="themer-settings-shortcut-error"
            className="text-xs"
          >
            {recordError}
          </FieldError>
        ) : null}
      </div>

      <div className="rounded-lg border bg-muted/30 p-3">
        <div className="mb-2 text-xs font-medium text-muted-foreground">
          Built-in shortcuts
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          <dt className="text-muted-foreground">Undo</dt>
          <dd className="text-end">
            <Kbd>{formatShortcut(SHORTCUTS.undo)}</Kbd>
          </dd>
          <dt className="text-muted-foreground">Redo</dt>
          <dd className="text-end">
            <Kbd>{formatShortcut(SHORTCUTS.redo)}</Kbd>
          </dd>
          <dt className="text-muted-foreground">Toggle inspector</dt>
          <dd className="text-end">
            <Kbd>{formatShortcut(SHORTCUTS.inspector)}</Kbd>
          </dd>
        </dl>
      </div>

      <Separator />

      <div className="flex flex-col gap-4">
        <SettingsRow
          title="Reset settings to defaults"
          description="Restore all UI preferences back to Host app defaults without altering your edited Theme or undo history."
        >
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="themer-settings-reset-preferences"
            onClick={resetPreferences}
          >
            <RotateCcw data-icon="inline-start" />
            Reset settings
          </Button>
        </SettingsRow>

        <SettingsRow
          title="Reset all Themer data"
          description="Reset your Theme to the Host default Preset, clear undo history, reset all preferences, and remove stored browser data for this namespace."
        >
          <Button
            type="button"
            size="sm"
            variant="destructive"
            data-testid="themer-settings-reset-all"
            onClick={() => setConfirmResetOpen(true)}
          >
            <Trash2 data-icon="inline-start" />
            Reset all data
          </Button>
        </SettingsRow>
      </div>

      <AlertDialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
        <AlertDialogContent data-testid="themer-settings-reset-all-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Reset all Themer data?</AlertDialogTitle>
            <AlertDialogDescription>
              This resets your Theme back to the default Preset, clears undo
              history, restores all settings to defaults, and removes saved data
              for namespace <code>{storageNamespace}</code> from this browser.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="themer-settings-reset-all-cancel">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              data-testid="themer-settings-reset-all-confirm"
              onClick={handleConfirmResetAll}
            >
              Reset all data
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
