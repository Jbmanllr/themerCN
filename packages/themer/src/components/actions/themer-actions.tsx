"use client"

// The Themer's actions, defined once for every surface that offers them:
// the ActionBar (Workspace's bar, the in-place sidebar's footer), the
// Toolbar's bar and its "More actions" menu, the mobile drawer header, and
// the collapsed rail's menu.
//
// Each action component subscribes ONLY to the store slice it needs:
// - undo / redo subscribe to selectCanUndo / selectCanRedo + shortcutsEnabled
// - reset subscribes to useIsOnPreset()
// - dialog actions (code, importCss, contrast, settings) subscribe to zero
//   reactive state (contrast mounts its own isolated ContrastWarningBadge)
// - Theme override subscribes only to themeOverrideEnabled
//
// An action with a dialog only asks the ThemerUIStore to open it: ThemerUI
// renders the dialogs once (themer-dialogs.tsx), so a dialog behaves the same
// whichever surface opened it, and survives that surface unmounting.
//
// Adding an action: define it in THEMER_ACTIONS, handle its state in
// ThemerActionControl, and list it in MENU_ITEMS / ActionBar as needed.

import * as React from "react"
import {
  Code2,
  Ellipsis,
  Eye,
  Redo2,
  RotateCcw,
  Settings,
  Undo2,
  Upload,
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
import { SHORTCUTS } from "../../config/constants"
import { useContrastWarningCount } from "../../hooks/use-contrast-warning-count"
import { useIsOnPreset } from "../../hooks/use-editor-selectors"
import { selectCanRedo, selectCanUndo } from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemerDialog } from "../../types/editor"
import { ActionButton } from "../ui/action-button"
import { useModeSwitch } from "../ui/mode-toggle"

type ThemerActionId =
  "undo" | "redo" | "reset" | "code" | "importCss" | "contrast" | "settings"

type DialogActionId = "code" | "importCss" | "contrast" | "settings"

interface ThemerActionMeta {
  /** Accessible name, tooltip and menu text. */
  readonly label: string
  readonly icon: LucideIcon
  /** Shortcut string ("ctrl+z") shown in the tooltip when shortcuts are on. */
  readonly shortcut?: string
  readonly testId?: string
  /** Mounts the isolated WCAG contrast warning count badge on this action. */
  readonly contrastBadge?: boolean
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
  contrast: {
    label: "Contrast checker",
    icon: Eye,
    contrastBadge: true,
  },
  settings: {
    label: "Settings",
    icon: Settings,
    testId: "themer-settings-trigger",
  },
}

const DIALOG_FOR_ACTION: Record<DialogActionId, ThemerDialog> = {
  code: "code",
  importCss: "importCss",
  contrast: "contrast",
  settings: "settings",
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
 * Self-contained WCAG contrast warning count badge mounted only on the
 * Contrast checker button or menu item, so no other action runs contrast timers.
 */
function ContrastWarningBadge({ placement }: { placement: ActionVariant }) {
  const count = useContrastWarningCount()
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
        {meta.contrastBadge ? <ContrastWarningBadge placement="menu" /> : null}
      </DropdownMenuItem>
    )
  }

  return (
    <ActionButton
      label={meta.label}
      shortcut={shortcut}
      data-testid={meta.testId}
      onClick={onSelect}
      disabled={disabled}
      className={meta.contrastBadge ? "relative" : undefined}
    >
      <Icon />
      {meta.contrastBadge ? <ContrastWarningBadge placement="button" /> : null}
    </ActionButton>
  )
}

function UndoAction({ variant }: { variant: ActionVariant }) {
  const canUndo = useEditorStore(selectCanUndo)
  const undo = useEditorStore((state) => state.undo)
  const shortcutsEnabled = usePreferencesStore(
    (state) => state.shortcutsEnabled
  )
  const meta = THEMER_ACTIONS.undo
  return (
    <ActionRenderer
      meta={meta}
      onSelect={undo}
      disabled={!canUndo}
      shortcut={shortcutsEnabled ? meta.shortcut : undefined}
      variant={variant}
    />
  )
}

function RedoAction({ variant }: { variant: ActionVariant }) {
  const canRedo = useEditorStore(selectCanRedo)
  const redo = useEditorStore((state) => state.redo)
  const shortcutsEnabled = usePreferencesStore(
    (state) => state.shortcutsEnabled
  )
  const meta = THEMER_ACTIONS.redo
  return (
    <ActionRenderer
      meta={meta}
      onSelect={redo}
      disabled={!canRedo}
      shortcut={shortcutsEnabled ? meta.shortcut : undefined}
      variant={variant}
    />
  )
}

function ResetAction({ variant }: { variant: ActionVariant }) {
  // Reset is enabled exactly when the unsaved mark shows.
  const canReset = !useIsOnPreset()
  const reset = useEditorStore((state) => state.resetToCurrentPreset)
  return (
    <ActionRenderer
      meta={THEMER_ACTIONS.reset}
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
  id: DialogActionId
  variant: ActionVariant
}) {
  const dialog = DIALOG_FOR_ACTION[id]
  return (
    <ActionRenderer
      meta={THEMER_ACTIONS[id]}
      onSelect={() => useThemerUIStore.getState().openDialog(dialog)}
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
      return <UndoAction variant={variant} />
    case "redo":
      return <RedoAction variant={variant} />
    case "reset":
      return <ResetAction variant={variant} />
    case "code":
    case "importCss":
    case "contrast":
    case "settings":
      return <DialogAction id={id} variant={variant} />
  }
}

/** An action as a narrowly subscribed icon button (ActionButton). */
export function ThemerActionButton({ id }: { id: ThemerActionId }) {
  return <ThemerActionControl id={id} variant="button" />
}

/** The labeled "Code" outline button used in ActionBar (zero reactive state). */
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

/** Narrowly subscribed Theme override toggle switch for ActionBar. */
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

/** The actions every menu lists, in order; the override follows them. */
const MENU_ITEMS: readonly ThemerActionId[] = [
  "code",
  "importCss",
  "contrast",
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

/** The actions every menu lists (MENU_ITEMS), then the Theme override. */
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

/** ModeToggle's menu form, named by the mode it switches to. */
function ThemerModeMenuItem() {
  const { label, Icon, onClick } = useModeSwitch()

  return (
    <DropdownMenuItem onClick={onClick}>
      <Icon />
      {label}
    </DropdownMenuItem>
  )
}
