"use client"

// Editor & Export tab of SettingsDialog: Tailwind version, color format,
// package manager, sidebar color sync, contrast warning badge, mode reveal
// transitions, and undo history tuning.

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
  isTailwindVersion,
} from "../../../config/settings"
import { useEditorStore } from "../../../stores/editor-store"
import { usePreferencesStore } from "../../../stores/preferences-store"
import {
  HISTORY_DEBOUNCE_OPTIONS,
  HISTORY_LIMITS,
  PACKAGE_MANAGERS,
} from "../../../types/editor"
import { TAILWIND_VERSIONS } from "../../../types/theme"
import { SegmentedControl, SettingsRow } from "./settings-controls"

const TAILWIND_OPTIONS = TAILWIND_VERSIONS.map((version) => ({
  value: version,
  label: `v${version}`,
  testId: `themer-settings-tailwind-${version}`,
}))

const PACKAGE_MANAGER_OPTIONS = PACKAGE_MANAGERS.map((manager) => ({
  value: manager,
  label: manager,
  testId: `themer-settings-package-manager-${manager}`,
}))

export function EditorExportTab() {
  const {
    tailwindVersion,
    colorFormat,
    packageManager,
    sidebarColorSync,
    showContrastWarnings,
    themeTransitions,
    historyLimit,
    historyDebounceMs,
    setTailwindVersion,
    setColorFormat,
    setPackageManager,
    setShowContrastWarnings,
    setThemeTransitions,
    setHistoryDebounceMs,
    getAvailableColorFormats,
  } = usePreferencesStore(
    useShallow((state) => ({
      tailwindVersion: state.tailwindVersion,
      colorFormat: state.colorFormat,
      packageManager: state.packageManager,
      sidebarColorSync: state.sidebarColorSync,
      showContrastWarnings: state.showContrastWarnings,
      themeTransitions: state.themeTransitions,
      historyLimit: state.historyLimit,
      historyDebounceMs: state.historyDebounceMs,
      setTailwindVersion: state.setTailwindVersion,
      setColorFormat: state.setColorFormat,
      setPackageManager: state.setPackageManager,
      setShowContrastWarnings: state.setShowContrastWarnings,
      setThemeTransitions: state.setThemeTransitions,
      setHistoryDebounceMs: state.setHistoryDebounceMs,
      getAvailableColorFormats: state.getAvailableColorFormats,
    }))
  )
  const setSidebarColorSync = useEditorStore(
    (state) => state.setSidebarColorSync
  )
  const setHistoryLimit = useEditorStore((state) => state.setHistoryLimit)
  const colorFormatOptions = getAvailableColorFormats().map((format) => ({
    value: format,
    label: format,
    testId: `themer-settings-color-format-${format}`,
  }))

  return (
    <div className="flex flex-col gap-6">
      <SettingsRow
        title="Tailwind version"
        description="Target syntax used in the Code export dialog."
      >
        <SegmentedControl
          ariaLabel="Tailwind version"
          value={tailwindVersion}
          options={TAILWIND_OPTIONS}
          guard={isTailwindVersion}
          onChange={setTailwindVersion}
        />
      </SettingsRow>

      <SettingsRow
        title="Color format"
        description="Preferred color syntax for display and Code export."
      >
        <SegmentedControl
          ariaLabel="Color format"
          value={colorFormat}
          options={colorFormatOptions}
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
        title="Sidebar color sync"
        description="Keep sidebar tokens synchronized with base surface and accent colors."
        htmlFor="themer-settings-sidebar-sync"
      >
        <Switch
          id="themer-settings-sidebar-sync"
          checked={sidebarColorSync}
          onCheckedChange={setSidebarColorSync}
          data-testid="themer-settings-sidebar-sync-switch"
        />
      </SettingsRow>

      <SettingsRow
        title="Show contrast warnings"
        description="Display a badge on Contrast checker with the count of failing WCAG pairs."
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
