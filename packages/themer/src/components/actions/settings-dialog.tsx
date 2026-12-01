"use client"

// Themer Settings dialog: four categorized tabs (Layout & Display, Floating
// Button, Editor & Export, Shortcuts & Reset) with sidebar navigation on
// desktop and compact horizontal tabs on mobile. Every change applies
// immediately with no Save step. Mounted only while open via ThemerDialogs.

import * as React from "react"
import {
  AlertTriangle,
  Code2,
  Info,
  Keyboard,
  LayoutPanelLeft,
  MousePointerClick,
  RotateCcw,
  Trash2,
  type LucideIcon,
} from "lucide-react"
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
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Input } from "@workspace/ui/components/input"
import { Kbd } from "@workspace/ui/components/kbd"
import { Label } from "@workspace/ui/components/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Separator } from "@workspace/ui/components/separator"
import { Switch } from "@workspace/ui/components/switch"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import { cn } from "@workspace/ui/lib/utils"
import { useShallow } from "zustand/react/shallow"
import {
  COLOR_MODE_RECORD,
  SHORTCUTS,
  colorModeRecordHost,
  getStorageKeys,
} from "../../config/constants"
import {
  HISTORY_DEBOUNCE_LABELS,
  HISTORY_LIMIT_LABELS,
  MOBILE_BREAKPOINT_LABELS,
  MOBILE_BREAKPOINT_OPTIONS,
  SETTINGS_TABS,
  THEMER_BREAKPOINT_META,
  TRIGGER_BREAKPOINT_PRESETS,
  TRIGGER_CORNER_META,
  isHistoryDebounceMs,
  isHistoryLimit,
  isSettingsTabId,
  isSidebarBreakpointClamped,
  isThemerMobileBreakpoint,
  type SettingsTabId,
} from "../../config/settings"
import { THEMER_LAYOUTS } from "../../config/themer-layouts"
import { useColorMode } from "../../hooks/use-color-mode"
import {
  useCurrentBreakpoint,
  useMobileBreakpoint,
  useTriggerBreakpoints,
  useTriggerCorner,
} from "../../hooks/use-mobile-drawer"
import { useThemerContext } from "../../hooks/use-themer-context"
import {
  useSetThemerLayout,
  useSidebarSide,
  useThemerLayout,
  useToolbarPosition,
} from "../../hooks/use-themer-layout"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemerBreakpoint, ThemerLayout } from "../../types"
import {
  HISTORY_DEBOUNCE_OPTIONS,
  HISTORY_LIMITS,
  PACKAGE_MANAGERS,
} from "../../types/editor"
import { TAILWIND_VERSIONS } from "../../types/theme"
import {
  eventToShortcutString,
  formatShortcut,
  isModifierOnlyKey,
  isValidToggleShortcut,
} from "../../utils/shortcuts"

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const TAB_ICONS: Record<SettingsTabId, LucideIcon> = {
  layout: LayoutPanelLeft,
  trigger: MousePointerClick,
  editor: Code2,
  shortcuts: Keyboard,
}

const THEMER_LAYOUT_IDS = Object.keys(THEMER_LAYOUTS) as ThemerLayout[]

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const [activeTab, setActiveTab] = React.useState<SettingsTabId>("layout")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[min(85dvh,42rem)] max-h-[85dvh] w-[min(calc(100vw-2rem),48rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-2xl bg-background p-0 text-foreground sm:max-w-3xl"
        data-testid="themer-settings-dialog"
      >
        <DialogHeader className="shrink-0 border-b px-6 py-4">
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Customize Themer layout, floating button, editor defaults, and
            shortcuts. Changes apply immediately.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            if (isSettingsTabId(value)) setActiveTab(value)
          }}
          className="flex min-h-0 flex-1 flex-col gap-0 md:flex-row"
        >
          <div className="shrink-0 overflow-x-auto border-b px-4 py-2 md:w-52 md:overflow-visible md:border-e md:border-b-0 md:p-3">
            <TabsList
              aria-label="Settings categories"
              className="flex h-auto w-max gap-1 bg-transparent p-0 md:w-full md:flex-col md:items-stretch"
            >
              {SETTINGS_TABS.map((tab) => {
                const Icon = TAB_ICONS[tab.id]
                return (
                  <TabsTrigger
                    key={tab.id}
                    value={tab.id}
                    data-testid={`themer-settings-tab-${tab.id}`}
                    className="flex-none justify-start rounded-lg px-3 py-2 text-sm md:w-full data-active:bg-accent data-active:text-accent-foreground"
                  >
                    <Icon className="size-4 shrink-0" />
                    <span>{tab.label}</span>
                  </TabsTrigger>
                )
              })}
            </TabsList>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 md:p-6">
            <TabsContent value="layout" className="mt-0 space-y-6">
              <LayoutDisplayTab />
            </TabsContent>
            <TabsContent value="trigger" className="mt-0 space-y-6">
              <FloatingButtonTab />
            </TabsContent>
            <TabsContent value="editor" className="mt-0 space-y-6">
              <EditorExportTab />
            </TabsContent>
            <TabsContent value="shortcuts" className="mt-0 space-y-6">
              <ShortcutsResetTab />
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

function SettingsRow({
  title,
  description,
  htmlFor,
  children,
}: {
  title: string
  description: string
  htmlFor?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className="text-sm font-medium">
            {title}
          </Label>
        ) : (
          <div className="text-sm font-medium">{title}</div>
        )}
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function LayoutDisplayTab() {
  const layout = useThemerLayout()
  const setLayout = useSetThemerLayout()
  const mobileBreakpoint = useMobileBreakpoint()
  const sidebarSide = useSidebarSide()
  const toolbarPosition = useToolbarPosition()
  const setMobileBreakpoint = usePreferencesStore(
    (state) => state.setMobileBreakpoint
  )
  const setSidebarSide = usePreferencesStore((state) => state.setSidebarSide)
  const setToolbarPosition = usePreferencesStore(
    (state) => state.setToolbarPosition
  )
  const mobileDrawerModal = usePreferencesStore(
    (state) => state.mobileDrawerModal
  )
  const setMobileDrawerModal = usePreferencesStore(
    (state) => state.setMobileDrawerModal
  )
  const reopenOnLoad = usePreferencesStore((state) => state.reopenOnLoad)
  const setReopenOnLoad = usePreferencesStore((state) => state.setReopenOnLoad)
  const themeOverrideEnabled = usePreferencesStore(
    (state) => state.themeOverrideEnabled
  )
  const setThemeOverrideEnabled = usePreferencesStore(
    (state) => state.setThemeOverrideEnabled
  )
  const clamped = isSidebarBreakpointClamped(mobileBreakpoint, layout)

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <div className="space-y-0.5">
          <div className="text-sm font-medium">Themer layout</div>
          <p className="text-xs text-muted-foreground">
            Choose how the Themer UI sits alongside the Host page.
          </p>
        </div>
        <div
          role="radiogroup"
          aria-label="Themer layout"
          className="grid grid-cols-2 gap-2"
        >
          {THEMER_LAYOUT_IDS.map((id) => {
            const { label, icon: Icon } = THEMER_LAYOUTS[id]
            const selected = layout === id
            return (
              <Button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                variant={selected ? "secondary" : "outline"}
                size="sm"
                data-testid={`themer-settings-layout-option-${id}`}
                className={cn(
                  "h-10 justify-start gap-2 rounded-lg px-3",
                  selected && "border-primary/40 ring-1 ring-primary/30"
                )}
                onClick={() => setLayout(id)}
              >
                <Icon className="size-4 shrink-0" />
                <span>{label}</span>
              </Button>
            )
          })}
        </div>
      </div>

      <div className="space-y-2.5">
        <SettingsRow
          title="Mobile drawer breakpoint"
          description="Viewport width below which the Themer switches to the mobile bottom drawer."
          htmlFor="themer-settings-mobile-breakpoint"
        >
          <Select
            items={MOBILE_BREAKPOINT_LABELS}
            value={mobileBreakpoint}
            onValueChange={(value) => {
              if (isThemerMobileBreakpoint(value)) setMobileBreakpoint(value)
            }}
          >
            <SelectTrigger
              id="themer-settings-mobile-breakpoint"
              size="sm"
              className="min-w-40"
              data-testid="themer-settings-mobile-breakpoint-select"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MOBILE_BREAKPOINT_OPTIONS.map((option) => (
                <SelectItem
                  key={option.value}
                  value={option.value}
                  data-testid={`themer-settings-mobile-breakpoint-${option.value}`}
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingsRow>

        {clamped ? (
          <Alert data-testid="themer-settings-sidebar-floor-notice">
            <Info />
            <AlertDescription>
              Sidebar layouts ({THEMER_LAYOUTS[layout].label}) require at least
              768 px and automatically switch to the mobile drawer below 768 px.
              Switch to Toolbar to use narrower breakpoints.
            </AlertDescription>
          </Alert>
        ) : null}
      </div>

      <SettingsRow
        title="Sidebar side"
        description="Edge where Workspace, Overlay, and Push dock their sidebar."
      >
        <div
          role="radiogroup"
          aria-label="Sidebar side"
          className="inline-flex gap-1"
        >
          {(
            [
              ["left", "Left"],
              ["right", "Right"],
            ] as const
          ).map(([value, label]) => {
            const selected = sidebarSide === value
            return (
              <Button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                variant={selected ? "secondary" : "outline"}
                size="sm"
                data-testid={`themer-settings-sidebar-side-${value}`}
                onClick={() => setSidebarSide(value)}
              >
                {label}
              </Button>
            )
          })}
        </div>
      </SettingsRow>

      <SettingsRow
        title="Toolbar position"
        description="Edge where the floating Toolbar anchors on screen."
      >
        <div
          role="radiogroup"
          aria-label="Toolbar position"
          className="inline-flex gap-1"
        >
          {(
            [
              ["top", "Top"],
              ["bottom", "Bottom"],
            ] as const
          ).map(([value, label]) => {
            const selected = toolbarPosition === value
            return (
              <Button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                variant={selected ? "secondary" : "outline"}
                size="sm"
                data-testid={`themer-settings-toolbar-position-${value}`}
                onClick={() => setToolbarPosition(value)}
              >
                {label}
              </Button>
            )
          })}
        </div>
      </SettingsRow>

      <SettingsRow
        title="Mobile drawer interaction"
        description="Non-modal leaves the Host page scrollable and interactive; Modal adds a backdrop and locks page scroll."
      >
        <div
          role="radiogroup"
          aria-label="Mobile drawer interaction"
          className="inline-flex gap-1"
        >
          {(
            [
              [false, "non-modal", "Non-modal"],
              [true, "modal", "Modal"],
            ] as const
          ).map(([value, slug, label]) => {
            const selected = mobileDrawerModal === value
            return (
              <Button
                key={slug}
                type="button"
                role="radio"
                aria-checked={selected}
                variant={selected ? "secondary" : "outline"}
                size="sm"
                data-testid={`themer-settings-drawer-mode-${slug}`}
                onClick={() => setMobileDrawerModal(value)}
              >
                {label}
              </Button>
            )
          })}
        </div>
      </SettingsRow>

      <SettingsRow
        title="Reopen on page reload"
        description="Restore the Themer open state automatically when reloading the page."
        htmlFor="themer-settings-reopen-on-load"
      >
        <Switch
          id="themer-settings-reopen-on-load"
          checked={reopenOnLoad}
          onCheckedChange={(checked) =>
            setReopenOnLoad(checked, useThemerUIStore.getState().isOpen)
          }
          data-testid="themer-settings-reopen-on-load-switch"
        />
      </SettingsRow>

      <SettingsRow
        title="Theme override"
        description="Apply the edited Theme live to the Host page."
        htmlFor="themer-settings-override"
      >
        <Switch
          id="themer-settings-override"
          checked={themeOverrideEnabled}
          onCheckedChange={setThemeOverrideEnabled}
          data-testid="themer-settings-override-switch"
        />
      </SettingsRow>
    </div>
  )
}

function FloatingButtonTab() {
  const { config } = useThemerContext()
  const triggerBreakpoints = useTriggerBreakpoints()
  const triggerCorner = useTriggerCorner()
  const currentBreakpoint = useCurrentBreakpoint()
  const setTriggerBreakpoints = usePreferencesStore(
    (state) => state.setTriggerBreakpoints
  )
  const setTriggerCorner = usePreferencesStore(
    (state) => state.setTriggerCorner
  )

  if (!config.showTrigger) {
    return (
      <Alert data-testid="themer-settings-trigger-host-disabled">
        <Info />
        <AlertDescription>
          Disabled by host (<code>showTrigger=&#123;false&#125;</code>). The
          floating button is locked off by this Host app.
        </AlertDescription>
      </Alert>
    )
  }

  const activeSet = new Set<ThemerBreakpoint>(triggerBreakpoints)
  const toggleSlice = (slice: ThemerBreakpoint) => {
    const next = activeSet.has(slice)
      ? triggerBreakpoints.filter((bp) => bp !== slice)
      : [...triggerBreakpoints, slice]
    setTriggerBreakpoints(next)
  }

  const matchesPreset = (preset: readonly ThemerBreakpoint[]) =>
    preset.length === triggerBreakpoints.length &&
    preset.every((bp, index) => triggerBreakpoints[index] === bp)

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="space-y-0.5">
          <div className="text-sm font-medium">Visible breakpoints</div>
          <p className="text-xs text-muted-foreground">
            Choose which viewport widths show the floating button while the
            Themer UI is closed. Your current viewport is highlighted.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TRIGGER_BREAKPOINT_PRESETS.map((preset) => {
            const active = matchesPreset(preset.breakpoints)
            return (
              <Button
                key={preset.id}
                type="button"
                size="xs"
                variant={active ? "secondary" : "outline"}
                data-testid={`themer-settings-trigger-preset-${preset.id}`}
                onClick={() => setTriggerBreakpoints([...preset.breakpoints])}
              >
                {preset.label}
              </Button>
            )
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {THEMER_BREAKPOINT_META.map((slice) => {
            const enabled = activeSet.has(slice.id)
            const isCurrent = currentBreakpoint === slice.id
            return (
              <Button
                key={slice.id}
                type="button"
                variant={enabled ? "secondary" : "outline"}
                aria-pressed={enabled}
                data-current-viewport={isCurrent ? "true" : undefined}
                data-testid={`themer-settings-trigger-bp-${slice.id}`}
                className={cn(
                  "h-auto flex-col items-start gap-1 rounded-lg px-3 py-2 text-left",
                  enabled && "border-primary/40",
                  isCurrent && "ring-2 ring-primary/50"
                )}
                onClick={() => toggleSlice(slice.id)}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="font-mono text-xs font-semibold">
                    {slice.label}
                  </span>
                  {isCurrent ? (
                    <Badge
                      variant="default"
                      className="h-4 px-1.5 text-[10px] leading-none"
                    >
                      Current
                    </Badge>
                  ) : null}
                </div>
                <span className="text-[11px] font-normal text-muted-foreground">
                  {slice.range}
                </span>
              </Button>
            )
          })}
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-0.5">
          <div className="text-sm font-medium">Screen corner</div>
          <p className="text-xs text-muted-foreground">
            Pick which physical corner the floating button sits in (16 px
            inset).
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Floating button corner"
          className="grid max-w-xs grid-cols-2 gap-2 rounded-xl border bg-muted/30 p-3"
        >
          {TRIGGER_CORNER_META.map((corner) => {
            const selected = triggerCorner === corner.id
            const dotAlignment =
              corner.id === "top-left"
                ? "items-start justify-start"
                : corner.id === "top-right"
                  ? "items-start justify-end"
                  : corner.id === "bottom-left"
                    ? "items-end justify-start"
                    : "items-end justify-end"
            return (
              <Button
                key={corner.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={corner.label}
                variant={selected ? "secondary" : "outline"}
                data-testid={`themer-settings-trigger-corner-${corner.id}`}
                className={cn(
                  "flex h-16 flex-col gap-1 rounded-lg p-2.5",
                  dotAlignment,
                  selected && "border-primary/40 ring-1 ring-primary/40"
                )}
                onClick={() => setTriggerCorner(corner.id)}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-3 rounded-full border",
                    selected
                      ? "border-primary bg-primary"
                      : "border-muted-foreground/40 bg-background"
                  )}
                />
                <span className="text-[11px] font-medium text-muted-foreground">
                  {corner.label}
                </span>
              </Button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function EditorExportTab() {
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
    setHistoryLimit,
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
      setHistoryLimit: state.setHistoryLimit,
      setHistoryDebounceMs: state.setHistoryDebounceMs,
      getAvailableColorFormats: state.getAvailableColorFormats,
    }))
  )
  const setSidebarColorSync = useEditorStore(
    (state) => state.setSidebarColorSync
  )
  const availableFormats = getAvailableColorFormats()

  return (
    <div className="space-y-6">
      <SettingsRow
        title="Tailwind version"
        description="Target syntax used in the Code export dialog."
      >
        <div
          role="radiogroup"
          aria-label="Tailwind version"
          className="inline-flex gap-1"
        >
          {TAILWIND_VERSIONS.map((version) => {
            const selected = tailwindVersion === version
            return (
              <Button
                key={version}
                type="button"
                role="radio"
                aria-checked={selected}
                variant={selected ? "secondary" : "outline"}
                size="sm"
                data-testid={`themer-settings-tailwind-${version}`}
                onClick={() => setTailwindVersion(version)}
              >
                v{version}
              </Button>
            )
          })}
        </div>
      </SettingsRow>

      <SettingsRow
        title="Color format"
        description="Preferred color syntax for display and Code export."
      >
        <div
          role="radiogroup"
          aria-label="Color format"
          className="inline-flex flex-wrap gap-1"
        >
          {availableFormats.map((format) => {
            const selected = colorFormat === format
            return (
              <Button
                key={format}
                type="button"
                role="radio"
                aria-checked={selected}
                variant={selected ? "secondary" : "outline"}
                size="sm"
                data-testid={`themer-settings-color-format-${format}`}
                onClick={() => setColorFormat(format)}
              >
                {format}
              </Button>
            )
          })}
        </div>
      </SettingsRow>

      <SettingsRow
        title="Package manager"
        description="CLI tool used for registry install commands."
      >
        <div
          role="radiogroup"
          aria-label="Package manager"
          className="inline-flex flex-wrap gap-1"
        >
          {PACKAGE_MANAGERS.map((manager) => {
            const selected = packageManager === manager
            return (
              <Button
                key={manager}
                type="button"
                role="radio"
                aria-checked={selected}
                variant={selected ? "secondary" : "outline"}
                size="sm"
                data-testid={`themer-settings-package-manager-${manager}`}
                onClick={() => setPackageManager(manager)}
              >
                {manager}
              </Button>
            )
          })}
        </div>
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
            {HISTORY_LIMITS.map((limit) => (
              <SelectItem
                key={limit}
                value={String(limit)}
                data-testid={`themer-settings-history-limit-${limit}`}
              >
                {HISTORY_LIMIT_LABELS[String(limit)]}
              </SelectItem>
            ))}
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
            {HISTORY_DEBOUNCE_OPTIONS.map((ms) => (
              <SelectItem
                key={ms}
                value={String(ms)}
                data-testid={`themer-settings-history-debounce-${ms}`}
              >
                {HISTORY_DEBOUNCE_LABELS[String(ms)]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingsRow>
    </div>
  )
}

function ShortcutsResetTab() {
  const { config, storageNamespace } = useThemerContext()
  const { controlled: isColorModeControlled } = useColorMode()
  const currentBreakpoint = useCurrentBreakpoint()
  const triggerBreakpoints = useTriggerBreakpoints()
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
  const resetAllData = useEditorStore((state) => state.resetAllData)

  const [recording, setRecording] = React.useState(false)
  const [recordError, setRecordError] = React.useState<string | null>(null)
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false)
  const recorderRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (recording) recorderRef.current?.focus()
  }, [recording])

  const hostDefaultShortcut = config.shortcut ?? SHORTCUTS.toggle
  const activeToggleShortcut =
    toggleShortcut && isValidToggleShortcut(toggleShortcut)
      ? toggleShortcut
      : hostDefaultShortcut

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

    setToggleShortcut(recorded)
    setRecording(false)
    setRecordError(null)
  }

  const handleConfirmResetAll = () => {
    // Reset both stores first, then clear persisted storage so zustand's
    // synchronous writes on reset are removed and guardedLocalStorage resets
    // its last-write cache cleanly.
    resetPreferences()
    resetAllData()
    usePreferencesStore.persist.clearStorage()
    useEditorStore.persist.clearStorage()

    if (!isColorModeControlled) {
      const colorModeKey = getStorageKeys(storageNamespace).colorMode
      try {
        localStorage.removeItem(colorModeKey)
      } catch {
        // Storage unavailable.
      }
      const record = colorModeRecordHost()[COLOR_MODE_RECORD]
      if (record) record[colorModeKey] = null
    }

    setConfirmResetOpen(false)
  }

  return (
    <div className="space-y-6">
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

      <div className="space-y-2.5">
        <SettingsRow
          title="Open / close shortcut"
          description={`Press a key combination with at least one modifier. Host default: ${formatShortcut(hostDefaultShortcut)}.`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {recording ? (
              <Input
                ref={recorderRef}
                readOnly
                value=""
                placeholder="Press keys… (Esc to cancel)"
                aria-label="Press new toggle shortcut"
                data-testid="themer-settings-shortcut-input"
                className="h-8 w-52 font-mono text-xs"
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
          <p
            role="alert"
            data-testid="themer-settings-shortcut-error"
            className="text-xs text-destructive"
          >
            {recordError}
          </p>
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

      <div className="space-y-4">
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
