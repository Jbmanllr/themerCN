"use client"

// The Themer's actions, defined once for every surface that offers them:
// the ActionBar (Workspace's bar, the in-place sidebar's footer), the
// Toolbar's bar and its "More actions" menu, the mobile drawer header, and
// the collapsed rail's menu.
//
// Each action component subscribes ONLY to the store slice it needs:
// - undo / redo subscribe to selectCanUndo / selectCanRedo + shortcutsEnabled
// - reset subscribes to useIsOnPreset()
// - GuardrailsStatusPill subscribes strictly to `useGuardrailsSummary()`
//   (shared 200 ms debounced off-path hub -> 0 selector colour parses)
// - ActiveSimulatorsChip subscribes only to transient `a11ySimulators`
// - dialog actions (code, importCss, guardrails, settings) subscribe to zero
//   reactive state (guardrails menu item mounts its isolated badge)
// - Theme override subscribes only to themeOverrideEnabled

import * as React from "react"
import {
  Code2,
  Ellipsis,
  Redo2,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { Switch } from "@workspace/ui/components/switch"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { SHORTCUTS, VISUAL_WEIGHT_BUDGET } from "../../config/constants"
import { getPresetLabel } from "../../config/presets"
import { useGuardrailsSummary } from "../../hooks/use-guardrails-summary"
import { useIsOnPreset } from "../../hooks/use-editor-selectors"
import {
  selectAppliedMix,
  selectCanRedo,
  selectCanUndo,
  selectPresetId,
} from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemerDialog } from "../../types/editor"
import { ActionButton } from "../ui/action-button"
import { useModeSwitch } from "../ui/mode-toggle"

type ThemerActionId = "undo" | "redo" | "reset" | ThemerDialog

interface ThemerActionMeta {
  /** Accessible name, tooltip and menu text. */
  readonly label: string
  readonly icon: LucideIcon
  /** Shortcut string ("ctrl+z") shown in the tooltip when shortcuts are on. */
  readonly shortcut?: string
  readonly testId?: string
  /** Mounts the isolated Guardrails blocking issue count badge on this action. */
  readonly guardrailsBadge?: boolean
}

const THEMER_ACTIONS: Record<ThemerActionId, ThemerActionMeta> = {
  undo: { label: "Undo", icon: Undo2, shortcut: SHORTCUTS.undo },
  redo: { label: "Redo", icon: Redo2, shortcut: SHORTCUTS.redo },
  reset: { label: "Reset to preset", icon: RotateCcw },
  code: { label: "Code", icon: Code2 },
  importCss: {
    label: "Import CSS",
    icon: Upload,
    testId: "themer-import-trigger",
  },
  guardrails: {
    label: "Guardrails",
    icon: ShieldCheck,
    guardrailsBadge: true,
  },
  settings: {
    label: "Settings",
    icon: Settings,
    testId: "themer-settings-trigger",
  },
}

const THEME_OVERRIDE_LABEL = "Theme override"
const THEME_OVERRIDE_TEST_ID = "themer-theme-override-switch"

type ActionVariant = "button" | "menu"

interface ResolvedActionProps {
  meta: ThemerActionMeta
  onSelect: () => void
  disabled?: boolean
  shortcut?: string
  variant: ActionVariant
}

/**
 * Self-contained Guardrails blocking issue count badge mounted only on the
 * Guardrails icon button or menu item, so no other action runs Guardrails timers.
 */
function GuardrailsWarningBadge({ placement }: { placement: ActionVariant }) {
  const { textFailCount, nonTextFailCount } = useGuardrailsSummary()
  const count = textFailCount + nonTextFailCount
  if (count <= 0) return null

  if (placement === "button") {
    return (
      <Badge
        variant="destructive"
        aria-hidden="true"
        data-testid="themer-contrast-warning-badge"
        className="pointer-events-none absolute -top-1 -right-1"
      >
        <span className="tabular-nums">{count}</span>
      </Badge>
    )
  }

  return (
    <Badge
      variant="destructive"
      data-testid="themer-contrast-warning-badge"
      className="ms-auto"
    >
      <span className="tabular-nums">{count}</span>
    </Badge>
  )
}

/**
 * Persistent split live Guardrails status pill (`[AA ✓] | [W 1.5]` /
 * `[N WCAG] | [W X.X · N Adv]`) backed strictly by `useGuardrailsSummary()`.
 * Separates normative WCAG 2.2 failures from advisory physical-style & Weight W
 * telemetry and respects `showContrastWarnings`.
 *
 * Accessible name always starts with `"Guardrails"` and includes the visible
 * status text so WCAG 2.5.3 `label-content-name-mismatch` never fires.
 */
export function GuardrailsStatusPill({
  variant = "full",
  tooltipSide,
}: {
  variant?: "full" | "compact" | "icon"
  tooltipSide?: "top" | "right" | "bottom" | "left"
}) {
  const showWarnings = usePreferencesStore(
    (state) => state.showContrastWarnings
  )
  const summary = useGuardrailsSummary()
  const contrastLevel = useEditorStore(
    (state) => state.themeState.color.contrastLevel
  )
  const openGuardrails = () =>
    useThemerUIStore.getState().openDialog("guardrails")

  const wcagFailCount = summary.textFailCount + summary.nonTextFailCount
  const advisoryTotal = summary.physicsErrorCount + summary.advisoryCount
  const tierLabel = contrastLevel === "high" ? "AAA" : "AA"
  const wLabel = `W ${summary.visualWeight.toFixed(1)}`

  if (variant === "icon") {
    const Icon = wcagFailCount > 0 ? ShieldAlert : ShieldCheck
    return (
      <span className="relative inline-flex">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant={wcagFailCount > 0 ? "destructive" : "ghost"}
                size="icon"
                aria-label="Guardrails"
                data-testid="themer-guardrails-pill"
                onClick={openGuardrails}
              >
                <Icon />
              </Button>
            }
          />
          <TooltipContent side={tooltipSide}>
            {showWarnings
              ? wcagFailCount > 0
                ? `Guardrails: ${wcagFailCount} WCAG | ${wLabel}`
                : `Guardrails: ${tierLabel} ✓ | ${wLabel}${advisoryTotal > 0 ? ` · ${advisoryTotal} Adv` : ""}`
              : "Guardrails"}
          </TooltipContent>
        </Tooltip>
        <GuardrailsWarningBadge placement="button" />
      </span>
    )
  }

  if (!showWarnings) {
    return (
      <Button
        variant="ghost"
        size="sm"
        data-testid="themer-guardrails-pill"
        data-status="off"
        onClick={openGuardrails}
      >
        <ShieldCheck data-icon="inline-start" aria-hidden />
        <span>Guardrails</span>
      </Button>
    )
  }

  const hasWcagFail = wcagFailCount > 0
  const hasAdvisory =
    advisoryTotal > 0 ||
    summary.visualWeight > VISUAL_WEIGHT_BUDGET.OVERLOAD_NUDGE
  const buttonVariant = hasWcagFail
    ? "destructive"
    : hasAdvisory
      ? "outline"
      : "secondary"
  const Icon = hasWcagFail ? ShieldAlert : ShieldCheck

  return (
    <Button
      variant={buttonVariant}
      size="sm"
      data-testid="themer-guardrails-pill"
      data-status={summary.status}
      onClick={openGuardrails}
    >
      <Icon data-icon="inline-start" aria-hidden />
      <span className="sr-only">Guardrails: </span>
      <span
        data-testid="themer-guardrails-pill-normative"
        className="inline-flex items-center gap-1 tabular-nums"
      >
        {hasWcagFail ? (
          <>
            <span data-testid="themer-contrast-warning-badge">
              {wcagFailCount}
            </span>
            {variant === "full" ? <span>WCAG</span> : null}
          </>
        ) : (
          <span>{tierLabel} ✓</span>
        )}
      </span>
      <span aria-hidden className="opacity-45">
        |
      </span>
      <span
        data-testid="themer-guardrails-pill-advisory"
        className="inline-flex items-center gap-1 tabular-nums"
      >
        <span>{wLabel}</span>
        {variant === "full" && advisoryTotal > 0 ? (
          <span>· {advisoryTotal} Adv</span>
        ) : null}
      </span>
    </Button>
  )
}

/**
 * Dismissible chip rendered beside the Guardrails pill whenever >= 1
 * non-destructive OS A11y simulator is active (`Sim: N ×`). Clicking resets
 * all active simulators immediately.
 */
export function ActiveSimulatorsChip() {
  const simulators = useThemerUIStore((state) => state.a11ySimulators)
  const resetA11ySimulators = useThemerUIStore(
    (state) => state.resetA11ySimulators
  )

  let count = 0
  if (simulators.reducedMotion) count += 1
  if (simulators.reducedTransparency) count += 1
  if (simulators.moreContrast) count += 1
  if (simulators.forcedColors) count += 1
  if (count === 0) return null

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="default"
            size="xs"
            data-testid="themer-sim-active-chip"
            onClick={resetA11ySimulators}
          />
        }
      >
        <span className="tabular-nums">Sim: {count}</span>
        <span className="sr-only"> active, reset OS simulators</span>
        <X data-icon="inline-end" aria-hidden />
      </TooltipTrigger>
      <TooltipContent>
        {count} OS {count === 1 ? "simulator" : "simulators"} active — click to
        reset all
      </TooltipContent>
    </Tooltip>
  )
}

function ActionRenderer({
  meta,
  onSelect,
  disabled,
  shortcut,
  variant,
}: ResolvedActionProps) {
  const Icon = meta.icon

  if (variant === "menu") {
    return (
      <DropdownMenuItem
        data-testid={meta.testId}
        onClick={onSelect}
        disabled={disabled}
      >
        <Icon />
        {meta.label}
        {meta.guardrailsBadge ? (
          <GuardrailsWarningBadge placement="menu" />
        ) : null}
      </DropdownMenuItem>
    )
  }

  if (meta.guardrailsBadge) {
    return (
      <span className="relative inline-flex">
        <ActionButton
          label={meta.label}
          shortcut={shortcut}
          data-testid={meta.testId}
          onClick={onSelect}
          disabled={disabled}
        >
          <Icon />
        </ActionButton>
        <GuardrailsWarningBadge placement="button" />
      </span>
    )
  }

  return (
    <ActionButton
      label={meta.label}
      shortcut={shortcut}
      data-testid={meta.testId}
      onClick={onSelect}
      disabled={disabled}
    >
      <Icon />
    </ActionButton>
  )
}

function HistoryActionButton({
  meta,
  onSelect,
  disabled,
}: {
  meta: ThemerActionMeta
  onSelect: () => void
  disabled: boolean
}) {
  const shortcutsEnabled = usePreferencesStore(
    (state) => state.shortcutsEnabled
  )
  return (
    <ActionRenderer
      meta={meta}
      onSelect={onSelect}
      disabled={disabled}
      shortcut={shortcutsEnabled ? meta.shortcut : undefined}
      variant="button"
    />
  )
}

function HistoryAction({
  kind,
  variant,
}: {
  kind: "undo" | "redo"
  variant: ActionVariant
}) {
  const canRun = useEditorStore(kind === "undo" ? selectCanUndo : selectCanRedo)
  const run = useEditorStore((state) => state[kind])
  const meta = THEMER_ACTIONS[kind]
  if (variant === "button") {
    return <HistoryActionButton meta={meta} onSelect={run} disabled={!canRun} />
  }
  return (
    <ActionRenderer
      meta={meta}
      onSelect={run}
      disabled={!canRun}
      variant="menu"
    />
  )
}

function ResetAction({ variant }: { variant: ActionVariant }) {
  const canReset = !useIsOnPreset()
  const presetId = useEditorStore(selectPresetId)
  const appliedMix = useEditorStore(selectAppliedMix)
  const reset = useEditorStore((state) => state.resetToCurrentPreset)
  const presetLabel = presetId ? getPresetLabel(presetId) : "Default"
  const isMix = appliedMix !== undefined && Object.keys(appliedMix).length > 0
  const label = isMix
    ? `Reset to ${presetLabel} (full theme)`
    : `Reset to ${presetLabel}`
  return (
    <ActionRenderer
      meta={{ ...THEMER_ACTIONS.reset, label }}
      onSelect={reset}
      disabled={!canReset}
      variant={variant}
    />
  )
}

function DialogAction({
  id,
  variant,
}: {
  id: ThemerDialog
  variant: ActionVariant
}) {
  return (
    <ActionRenderer
      meta={THEMER_ACTIONS[id]}
      onSelect={() => useThemerUIStore.getState().openDialog(id)}
      variant={variant}
    />
  )
}

function ThemerActionControl({
  id,
  variant,
}: {
  id: ThemerActionId
  variant: ActionVariant
}) {
  switch (id) {
    case "undo":
    case "redo":
      return <HistoryAction kind={id} variant={variant} />
    case "reset":
      return <ResetAction variant={variant} />
    case "code":
    case "importCss":
    case "guardrails":
    case "settings":
      return <DialogAction id={id} variant={variant} />
  }
}

export function ThemerActionButton({ id }: { id: ThemerActionId }) {
  return <ThemerActionControl id={id} variant="button" />
}

export function ThemerCodeButton() {
  const { icon: Icon, label } = THEMER_ACTIONS.code
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => useThemerUIStore.getState().openDialog("code")}
    >
      <Icon data-icon="inline-start" />
      {label}
    </Button>
  )
}

export function ThemeOverrideSwitch() {
  const checked = usePreferencesStore((state) => state.themeOverrideEnabled)
  const onCheckedChange = usePreferencesStore(
    (state) => state.setThemeOverrideEnabled
  )
  const description = checked
    ? "Show the production theme"
    : "Apply the edited theme"

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div className="ms-1 flex h-8 items-center rounded-md border px-2" />
        }
      >
        <Switch
          aria-label={THEME_OVERRIDE_LABEL}
          checked={checked}
          data-testid={THEME_OVERRIDE_TEST_ID}
          onCheckedChange={onCheckedChange}
          size="sm"
        />
      </TooltipTrigger>
      <TooltipContent>{description}</TooltipContent>
    </Tooltip>
  )
}

function ThemeOverrideMenuItem() {
  const checked = usePreferencesStore((state) => state.themeOverrideEnabled)
  const onCheckedChange = usePreferencesStore(
    (state) => state.setThemeOverrideEnabled
  )
  return (
    <DropdownMenuCheckboxItem
      data-testid={THEME_OVERRIDE_TEST_ID}
      checked={checked}
      onCheckedChange={onCheckedChange}
    >
      {THEME_OVERRIDE_LABEL}
    </DropdownMenuCheckboxItem>
  )
}

const MENU_ITEMS: readonly ThemerActionId[] = [
  "code",
  "importCss",
  "guardrails",
  "reset",
  "settings",
]

/**
 * A "More actions" menu: its trigger and popup, holding `children` (the
 * pieces below, and the surface's own items).
 */
export function ThemerActionsMenu({
  side,
  align = "end",
  children,
}: {
  side?: "top" | "right" | "bottom" | "left"
  align?: "start" | "end"
  children: React.ReactNode
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" aria-label="More actions">
            <Ellipsis />
          </Button>
        }
      />
      <DropdownMenuContent side={side} align={align} className="w-56">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Undo, redo and the colour mode, for a menu on a surface that has no
 * buttons for them (the collapsed rail).
 */
export function ThemerHistoryMenuGroup() {
  return (
    <DropdownMenuGroup>
      <ThemerActionControl id="undo" variant="menu" />
      <ThemerActionControl id="redo" variant="menu" />
      <ThemerModeMenuItem />
    </DropdownMenuGroup>
  )
}

export function ThemerMenuActions() {
  return (
    <>
      <DropdownMenuGroup>
        {MENU_ITEMS.map((id) => (
          <ThemerActionControl key={id} id={id} variant="menu" />
        ))}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <ThemeOverrideMenuItem />
    </>
  )
}

function ThemerModeMenuItem() {
  const { label, Icon, onClick } = useModeSwitch()

  return (
    <DropdownMenuItem onClick={onClick}>
      <Icon />
      {label}
    </DropdownMenuItem>
  )
}
