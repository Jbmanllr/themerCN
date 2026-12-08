"use client"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Switch } from "@workspace/ui/components/switch"
import { useShallow } from "zustand/react/shallow"
import {
  HISTORY_DEBOUNCE_LABELS,
  HISTORY_LIMIT_LABELS,
  isColorFormat,
  isHistoryDebounceMs,
  isHistoryLimit,
  isPackageManager,
} from "../../../config/settings"
import { useEditorStore } from "../../../stores/editor-store"
import { usePreferencesStore } from "../../../stores/preferences-store"
import {
  HISTORY_DEBOUNCE_OPTIONS,
  HISTORY_LIMITS,
  PACKAGE_MANAGERS,
} from "../../../types/editor"
import { COLOR_FORMATS } from "../../../types/theme"
import { SegmentedControl, SettingsRow } from "./settings-controls"

const COLOR_FORMAT_OPTIONS = COLOR_FORMATS.map((format) => ({
  value: format,
  label: format,
  testId: `themer-settings-color-format-${format}`,
}))

const PACKAGE_MANAGER_OPTIONS = PACKAGE_MANAGERS.map((manager) => ({
  value: manager,
  label: manager,
  testId: `themer-settings-package-manager-${manager}`,
}))

export function EditorExportTab() {
  const {
    colorFormat,
    packageManager,
    showContrastWarnings,
    themeTransitions,
    historyLimit,
    historyDebounceMs,
    setColorFormat,
    setPackageManager,
    setShowContrastWarnings,
    setThemeTransitions,
    setHistoryDebounceMs,
  } = usePreferencesStore(
    useShallow((state) => ({
      colorFormat: state.colorFormat,
      packageManager: state.packageManager,
      showContrastWarnings: state.showContrastWarnings,
      themeTransitions: state.themeTransitions,
      historyLimit: state.historyLimit,
      historyDebounceMs: state.historyDebounceMs,
      setColorFormat: state.setColorFormat,
      setPackageManager: state.setPackageManager,
      setShowContrastWarnings: state.setShowContrastWarnings,
      setThemeTransitions: state.setThemeTransitions,
      setHistoryDebounceMs: state.setHistoryDebounceMs,
    }))
  )
  const setHistoryLimit = useEditorStore((state) => state.setHistoryLimit)

  return (
    <div className="flex flex-col gap-6">
      <SettingsRow
        title="Color format"
        description="Preferred color syntax for display and Code export."
      >
        <SegmentedControl
          ariaLabel="Color format"
          value={colorFormat}
          options={COLOR_FORMAT_OPTIONS}
          guard={isColorFormat}
          onChange={setColorFormat}
        />
      </SettingsRow>

      <SettingsRow
        title="Package manager"
        description="CLI tool used for registry install commands."
      >
        <SegmentedControl
          ariaLabel="Package manager"
          value={packageManager}
          options={PACKAGE_MANAGER_OPTIONS}
          guard={isPackageManager}
          onChange={setPackageManager}
        />
      </SettingsRow>

      <SettingsRow
        title="Show contrast warnings"
        description="Display live WCAG 2.2 contrast and physical-law warnings on the Guardrails pill."
        htmlFor="themer-settings-contrast-warnings"
      >
        <Switch
          id="themer-settings-contrast-warnings"
          checked={showContrastWarnings}
          onCheckedChange={setShowContrastWarnings}
          data-testid="themer-settings-contrast-warnings-switch"
        />
      </SettingsRow>

      <SettingsRow
        title="Light/dark reveal transition"
        description="Animate light/dark mode switches with a circular View Transition reveal."
        htmlFor="themer-settings-theme-transitions"
      >
        <Switch
          id="themer-settings-theme-transitions"
          checked={themeTransitions}
          onCheckedChange={setThemeTransitions}
          data-testid="themer-settings-theme-transitions-switch"
        />
      </SettingsRow>

      <SettingsRow
        title="Undo history limit"
        description="Maximum number of undo entries kept in memory."
        htmlFor="themer-settings-history-limit"
      >
        <Select
          items={HISTORY_LIMIT_LABELS}
          value={String(historyLimit)}
          onValueChange={(value) => {
            const num = Number(value)
            if (isHistoryLimit(num)) setHistoryLimit(num)
          }}
        >
          <SelectTrigger
            id="themer-settings-history-limit"
            size="sm"
            className="min-w-36"
            data-testid="themer-settings-history-limit-select"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {HISTORY_LIMITS.map((limit) => (
                <SelectItem
                  key={limit}
                  value={String(limit)}
                  data-testid={`themer-settings-history-limit-${limit}`}
                >
                  {HISTORY_LIMIT_LABELS[String(limit)]}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </SettingsRow>

      <SettingsRow
        title="Undo batching window"
        description="Merge rapid edits within this window into one undo entry (0 ms records every edit)."
        htmlFor="themer-settings-history-debounce"
      >
        <Select
          items={HISTORY_DEBOUNCE_LABELS}
          value={String(historyDebounceMs)}
          onValueChange={(value) => {
            const num = Number(value)
            if (isHistoryDebounceMs(num)) setHistoryDebounceMs(num)
          }}
        >
          <SelectTrigger
            id="themer-settings-history-debounce"
            size="sm"
            className="min-w-40"
            data-testid="themer-settings-history-debounce-select"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {HISTORY_DEBOUNCE_OPTIONS.map((ms) => (
                <SelectItem
                  key={ms}
                  value={String(ms)}
                  data-testid={`themer-settings-history-debounce-${ms}`}
                >
                  {HISTORY_DEBOUNCE_LABELS[String(ms)]}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </SettingsRow>
    </div>
  )
}
