"use client"

// Contextual Drawer for Component Family Overrides (Direction 2 winner).
//
// Contract:
// - Covers all 10 Component Families (`COMPONENT_FAMILY_IDS`) and every key in
//   `FAMILY_OVERRIDE_SCHEMA` inside one single-list view (no 2-axis Scope ×
//   Panel navigation trap).
// - Preserves `SIDEBAR_WIDTHS.expanded = "20rem"` (320 px) in Workspace,
//   Overlay, and Push by sliding over PanelTabs; swaps `PopoverContent` in
//   place (`← Back`, zero nested popovers) in Toolbar and Collapsed Rail; and
//   pushes an in-sheet view inside MobileDrawer preserving snap points.
// - Every property row shows an `Inherits` or `Override` badge and 1-click
//   per-token Reset; the drawer header offers 1-click per-family Reset.
// - Slide-in transition respects `prefers-reduced-motion: reduce`.

import * as React from "react"
import { ArrowLeft, ChevronRight, Layers, RotateCcw } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import {
  selectCurrentMode,
  selectFamilyOverrides,
} from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type {
  ComponentFamilyId,
  ControlBevel,
  FamilyOverrideKey,
  FamilyOverrideMap,
  Material,
  ModeScopedValue,
  ThemeFamilyOverrides,
  ThemeMode,
} from "../../types"
import {
  CONTAINER_FRAMINGS,
  CONTROL_BEVELS,
  HEADING_WEIGHTS,
  MATERIALS,
} from "../../types/design-axes"
import {
  COMPONENT_FAMILIES,
  COMPONENT_FAMILY_IDS,
  FAMILY_OVERRIDE_SCHEMA,
} from "../../types/families"
import { singleToggleProps } from "../../utils/single-toggle"
import { ColorPicker } from "../editor/color-picker"

type FamilyFieldEditor =
  | {
      readonly kind: "color"
      readonly label: string
      readonly inheritsFrom: string
      readonly fallbackToken?: string
    }
  | {
      readonly kind: "length"
      readonly label: string
      readonly inheritsFrom: string
      readonly presets: readonly string[]
      readonly placeholder: string
    }
  | {
      readonly kind: "weight"
      readonly label: string
      readonly inheritsFrom: string
    }
  | {
      readonly kind: "shadow"
      readonly label: string
      readonly inheritsFrom: string
    }
  | {
      readonly kind: "enum"
      readonly label: string
      readonly inheritsFrom: string
      readonly options: readonly {
        readonly value: string
        readonly label: string
      }[]
    }

const RADIUS_CHIPS = [
  "0px",
  "0.25rem",
  "0.5rem",
  "0.75rem",
  "1rem",
  "9999px",
] as const
const BORDER_CHIPS = ["0px", "1px", "1.5px", "2px", "3px"] as const
const PAD_CHIPS = ["0px", "4px", "6px", "8px", "12px", "16px"] as const
const HEIGHT_CHIPS = ["28px", "32px", "36px", "40px", "44px"] as const
const BLUR_CHIPS = ["0px", "8px", "12px", "20px", "28px"] as const

const SHADOW_PRESETS: readonly {
  readonly label: string
  readonly value: string
}[] = [
  { label: "None", value: "0 0 #0000" },
  { label: "Subtle", value: "0 1px 2px 0 oklch(0 0 0 / 0.06)" },
  { label: "Soft", value: "0 4px 12px -2px oklch(0 0 0 / 0.12)" },
  { label: "Elevated", value: "0 12px 28px -6px oklch(0 0 0 / 0.18)" },
  { label: "Hard", value: "3px 3px 0 0 var(--border)" },
]

const FRAMING_ENUM_OPTIONS = CONTAINER_FRAMINGS.map((value) => ({
  value,
  label: value.charAt(0).toUpperCase() + value.slice(1),
}))

const BEVEL_ENUM_OPTIONS: readonly {
  readonly value: ControlBevel
  readonly label: string
}[] = CONTROL_BEVELS.map((value) => ({
  value,
  label: value.charAt(0).toUpperCase() + value.slice(1),
}))

const MATERIAL_ENUM_OPTIONS: readonly {
  readonly value: Material
  readonly label: string
}[] = MATERIALS.map((value) => ({
  value,
  label:
    value === "liquid-glass"
      ? "Liquid-Glass"
      : value.charAt(0).toUpperCase() + value.slice(1),
}))

const FAMILY_FIELD_EDITORS: {
  readonly [F in ComponentFamilyId]: Readonly<
    Record<FamilyOverrideKey<F>, FamilyFieldEditor>
  >
} = {
  cards: {
    framing: {
      kind: "enum",
      label: "Container Framing",
      inheritsFrom: "Global Framing",
      options: FRAMING_ENUM_OPTIONS,
    },
    radius: {
      kind: "length",
      label: "Radius",
      inheritsFrom: "--radius-outer",
      presets: RADIUS_CHIPS,
      placeholder: "0.75rem",
    },
    innerRadius: {
      kind: "length",
      label: "Inner Radius",
      inheritsFrom: "--radius-inner",
      presets: RADIUS_CHIPS,
      placeholder: "0.5rem",
    },
    pad: {
      kind: "length",
      label: "Frame Pad",
      inheritsFrom: "--frame-pad",
      presets: PAD_CHIPS,
      placeholder: "6px",
    },
    borderWidth: {
      kind: "length",
      label: "Border Width",
      inheritsFrom: "--border-width",
      presets: BORDER_CHIPS,
      placeholder: "1px",
    },
    bg: {
      kind: "color",
      label: "Background",
      inheritsFrom: "--card",
      fallbackToken: "card",
    },
    fg: {
      kind: "color",
      label: "Foreground",
      inheritsFrom: "--card-foreground",
      fallbackToken: "card-foreground",
    },
    borderColor: {
      kind: "color",
      label: "Border Color",
      inheritsFrom: "--border",
      fallbackToken: "border",
    },
    shadow: {
      kind: "shadow",
      label: "Shadow",
      inheritsFrom: "--shadow-surface",
    },
  },
  buttons: {
    bevel: {
      kind: "enum",
      label: "Control Bevel",
      inheritsFrom: "Global Bevel",
      options: BEVEL_ENUM_OPTIONS,
    },
    radius: {
      kind: "length",
      label: "Radius",
      inheritsFrom: "--radius-control",
      presets: RADIUS_CHIPS,
      placeholder: "0.5rem",
    },
    height: {
      kind: "length",
      label: "Height",
      inheritsFrom: "Density height",
      presets: HEIGHT_CHIPS,
      placeholder: "36px",
    },
    padX: {
      kind: "length",
      label: "Horizontal Padding",
      inheritsFrom: "Density padding",
      presets: PAD_CHIPS,
      placeholder: "12px",
    },
    borderWidth: {
      kind: "length",
      label: "Border Width",
      inheritsFrom: "--border-width",
      presets: BORDER_CHIPS,
      placeholder: "1px",
    },
    fontWeight: {
      kind: "weight",
      label: "Font Weight",
      inheritsFrom: "500",
    },
    shadow: {
      kind: "shadow",
      label: "Shadow",
      inheritsFrom: "--shadow-surface",
    },
  },
  fields: {
    radius: {
      kind: "length",
      label: "Radius",
      inheritsFrom: "--radius-control",
      presets: RADIUS_CHIPS,
      placeholder: "0.5rem",
    },
    height: {
      kind: "length",
      label: "Height",
      inheritsFrom: "Density height",
      presets: HEIGHT_CHIPS,
      placeholder: "36px",
    },
    borderWidth: {
      kind: "length",
      label: "Border Width",
      inheritsFrom: "--border-width",
      presets: BORDER_CHIPS,
      placeholder: "1px",
    },
    bg: {
      kind: "color",
      label: "Field Fill",
      inheritsFrom: "--input",
      fallbackToken: "input",
    },
    borderColor: {
      kind: "color",
      label: "Border Color",
      inheritsFrom: "--input",
      fallbackToken: "input",
    },
    ringColor: {
      kind: "color",
      label: "Focus Ring",
      inheritsFrom: "--ring",
      fallbackToken: "ring",
    },
    shadow: {
      kind: "shadow",
      label: "Shadow",
      inheritsFrom: "None",
    },
  },
  overlays: {
    material: {
      kind: "enum",
      label: "Material",
      inheritsFrom: "Global Material",
      options: MATERIAL_ENUM_OPTIONS,
    },
    radius: {
      kind: "length",
      label: "Radius",
      inheritsFrom: "--radius-outer",
      presets: RADIUS_CHIPS,
      placeholder: "0.75rem",
    },
    blur: {
      kind: "length",
      label: "Backdrop Blur",
      inheritsFrom: "--material-blur",
      presets: BLUR_CHIPS,
      placeholder: "12px",
    },
    borderWidth: {
      kind: "length",
      label: "Border Width",
      inheritsFrom: "--border-width",
      presets: BORDER_CHIPS,
      placeholder: "1px",
    },
    bg: {
      kind: "color",
      label: "Background",
      inheritsFrom: "--popover",
      fallbackToken: "popover",
    },
    fg: {
      kind: "color",
      label: "Foreground",
      inheritsFrom: "--popover-foreground",
      fallbackToken: "popover-foreground",
    },
    borderColor: {
      kind: "color",
      label: "Border Color",
      inheritsFrom: "--border",
      fallbackToken: "border",
    },
    shadow: {
      kind: "shadow",
      label: "Shadow",
      inheritsFrom: "--shadow-floating",
    },
  },
  navigation: {
    radius: {
      kind: "length",
      label: "Radius",
      inheritsFrom: "--radius-control",
      presets: RADIUS_CHIPS,
      placeholder: "0.5rem",
    },
    trackBg: {
      kind: "color",
      label: "Track Background",
      inheritsFrom: "--muted",
      fallbackToken: "muted",
    },
    indicatorBg: {
      kind: "color",
      label: "Active Indicator Fill",
      inheritsFrom: "--background",
      fallbackToken: "background",
    },
    indicatorFg: {
      kind: "color",
      label: "Active Indicator Text",
      inheritsFrom: "--foreground",
      fallbackToken: "foreground",
    },
    shadow: {
      kind: "shadow",
      label: "Indicator Shadow",
      inheritsFrom: "--shadow-surface",
    },
  },
  shell: {
    radius: {
      kind: "length",
      label: "Inset Radius",
      inheritsFrom: "--radius-outer",
      presets: RADIUS_CHIPS,
      placeholder: "0.75rem",
    },
    dividerWidth: {
      kind: "length",
      label: "Divider Width",
      inheritsFrom: "--border-width",
      presets: BORDER_CHIPS,
      placeholder: "1px",
    },
    bg: {
      kind: "color",
      label: "Sidebar Background",
      inheritsFrom: "--sidebar",
      fallbackToken: "sidebar",
    },
    fg: {
      kind: "color",
      label: "Sidebar Foreground",
      inheritsFrom: "--sidebar-foreground",
      fallbackToken: "sidebar-foreground",
    },
    borderColor: {
      kind: "color",
      label: "Border Color",
      inheritsFrom: "--sidebar-border",
      fallbackToken: "sidebar-border",
    },
  },
  data: {
    radius: {
      kind: "length",
      label: "Radius",
      inheritsFrom: "--radius-outer",
      presets: RADIUS_CHIPS,
      placeholder: "0.5rem",
    },
    cellPadY: {
      kind: "length",
      label: "Cell Vertical Pad",
      inheritsFrom: "Density padding",
      presets: PAD_CHIPS,
      placeholder: "8px",
    },
    borderColor: {
      kind: "color",
      label: "Border Color",
      inheritsFrom: "--border",
      fallbackToken: "border",
    },
    headerBg: {
      kind: "color",
      label: "Header Background",
      inheritsFrom: "--muted",
      fallbackToken: "muted",
    },
    rowHoverBg: {
      kind: "color",
      label: "Row Hover Fill",
      inheritsFrom: "--muted",
      fallbackToken: "muted",
    },
    codeBg: {
      kind: "color",
      label: "Code Background",
      inheritsFrom: "--muted",
      fallbackToken: "muted",
    },
  },
  badges: {
    radius: {
      kind: "length",
      label: "Radius",
      inheritsFrom: "--radius-control",
      presets: RADIUS_CHIPS,
      placeholder: "9999px",
    },
    borderWidth: {
      kind: "length",
      label: "Border Width",
      inheritsFrom: "--border-width",
      presets: BORDER_CHIPS,
      placeholder: "1px",
    },
    fontWeight: {
      kind: "weight",
      label: "Font Weight",
      inheritsFrom: "500",
    },
    shadow: {
      kind: "shadow",
      label: "Shadow",
      inheritsFrom: "None",
    },
  },
  feedback: {
    radius: {
      kind: "length",
      label: "Container Radius",
      inheritsFrom: "--radius-outer",
      presets: RADIUS_CHIPS,
      placeholder: "0.75rem",
    },
    borderWidth: {
      kind: "length",
      label: "Border Width",
      inheritsFrom: "--border-width",
      presets: BORDER_CHIPS,
      placeholder: "1px",
    },
    bg: {
      kind: "color",
      label: "Background",
      inheritsFrom: "--card",
      fallbackToken: "card",
    },
    trackBg: {
      kind: "color",
      label: "Track Background",
      inheritsFrom: "--muted",
      fallbackToken: "muted",
    },
    trackRadius: {
      kind: "length",
      label: "Track Radius",
      inheritsFrom: "9999px",
      presets: RADIUS_CHIPS,
      placeholder: "9999px",
    },
  },
  conversation: {
    bubbleRadius: {
      kind: "length",
      label: "Bubble Radius",
      inheritsFrom: "--radius-outer",
      presets: RADIUS_CHIPS,
      placeholder: "1rem",
    },
    attachmentRadius: {
      kind: "length",
      label: "Attachment Radius",
      inheritsFrom: "--radius-inner",
      presets: RADIUS_CHIPS,
      placeholder: "0.5rem",
    },
    traceBg: {
      kind: "color",
      label: "Trace Surface",
      inheritsFrom: "--muted",
      fallbackToken: "muted",
    },
    borderColor: {
      kind: "color",
      label: "Border Color",
      inheritsFrom: "--border",
      fallbackToken: "border",
    },
    shadow: {
      kind: "shadow",
      label: "Bubble Shadow",
      inheritsFrom: "--shadow-surface",
    },
  },
}

function countFamilyOverrides(
  overrides: ThemeFamilyOverrides,
  familyId: ComponentFamilyId
): number {
  const entry = overrides[familyId]
  return entry ? Object.keys(entry).length : 0
}

function countTotalFamilyOverrides(overrides: ThemeFamilyOverrides): number {
  let total = 0
  for (const familyId of COMPONENT_FAMILY_IDS) {
    total += countFamilyOverrides(overrides, familyId)
  }
  return total
}

function readModeScoped(
  value: ModeScopedValue | undefined,
  mode: ThemeMode
): string | undefined {
  if (value === undefined) return undefined
  if (typeof value === "string") return value
  return value[mode]
}

function writeModeScoped(
  previous: ModeScopedValue | undefined,
  mode: ThemeMode,
  nextValue: string
): ModeScopedValue {
  if (typeof previous === "string") {
    return { light: previous, dark: previous, [mode]: nextValue }
  }
  return { ...previous, [mode]: nextValue }
}

interface FamilyFieldRowProps<F extends ComponentFamilyId> {
  family: F
  fieldKey: FamilyOverrideKey<F>
  editor: FamilyFieldEditor
  rawValue: unknown
  currentMode: ThemeMode
}

function FamilyFieldRow<F extends ComponentFamilyId>({
  family,
  fieldKey,
  editor,
  rawValue,
  currentMode,
}: FamilyFieldRowProps<F>) {
  const setFamilyOverride = useEditorStore((state) => state.setFamilyOverride)
  const resetFamilyOverride = useEditorStore(
    (state) => state.resetFamilyOverride
  )
  const fallbackColor = useEditorStore((state) =>
    editor.kind === "color" && editor.fallbackToken
      ? (state.themeState.styles[state.themeState.currentMode][
          editor.fallbackToken
        ] ?? "")
      : ""
  )

  const descriptor = FAMILY_OVERRIDE_SCHEMA[family][fieldKey]
  const tokenHint =
    descriptor.kind === "var" ? descriptor.cssVar : descriptor.attr

  const isModeScoped = editor.kind === "color" || editor.kind === "shadow"
  const activeValue = isModeScoped
    ? readModeScoped(rawValue as ModeScopedValue | undefined, currentMode)
    : typeof rawValue === "string"
      ? rawValue
      : undefined
  const isOverridden = activeValue !== undefined

  const handleSetValue = React.useCallback(
    (next: string) => {
      const committed = isModeScoped
        ? writeModeScoped(
            rawValue as ModeScopedValue | undefined,
            currentMode,
            next
          )
        : next
      setFamilyOverride(
        family,
        fieldKey,
        committed as FamilyOverrideMap[F][typeof fieldKey]
      )
    },
    [currentMode, family, fieldKey, isModeScoped, rawValue, setFamilyOverride]
  )

  const handleReset = React.useCallback(() => {
    resetFamilyOverride(family, fieldKey)
  }, [family, fieldKey, resetFamilyOverride])

  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xs font-medium text-foreground">
            {editor.label}
          </span>
          <span className="text-2xs truncate font-mono text-muted-foreground">
            {tokenHint}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isOverridden ? (
            <>
              <Badge variant="default">Override</Badge>
              <Button
                variant="link"
                size="xs"
                aria-label={`Reset ${editor.label}`}
                onClick={handleReset}
              >
                Reset
              </Button>
            </>
          ) : (
            <Badge variant="secondary">Inherits: {editor.inheritsFrom}</Badge>
          )}
        </div>
      </div>

      {editor.kind === "enum" ? (
        <ToggleGroup
          aria-label={editor.label}
          variant="outline"
          size="sm"
          spacing={1}
          className="flex w-full flex-wrap"
          {...singleToggleProps({
            value: activeValue,
            guard: (candidate: unknown): candidate is string =>
              typeof candidate === "string" &&
              editor.options.some((opt) => opt.value === candidate),
            onValueChange: handleSetValue,
          })}
        >
          {editor.options.map((opt) => (
            <ToggleGroupItem key={opt.value} value={opt.value} className="px-2">
              <span className="text-xs">{opt.label}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}

      {editor.kind === "length" ? (
        <div className="flex flex-col gap-2">
          <ToggleGroup
            aria-label={`${editor.label} presets`}
            variant="outline"
            size="sm"
            spacing={1}
            className="flex w-full flex-wrap"
            {...singleToggleProps({
              value: editor.presets.includes(activeValue ?? "")
                ? activeValue
                : undefined,
              guard: (candidate: unknown): candidate is string =>
                typeof candidate === "string" &&
                editor.presets.includes(candidate),
              onValueChange: handleSetValue,
            })}
          >
            {editor.presets.map((preset) => (
              <ToggleGroupItem key={preset} value={preset} className="px-2">
                <span className="text-xs tabular-nums">{preset}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Input
            type="text"
            aria-label={`${editor.label} value`}
            value={activeValue ?? ""}
            placeholder={`Inherits (${editor.placeholder})`}
            onChange={(event) => {
              const next = event.target.value.trim()
              if (next) handleSetValue(next)
              else handleReset()
            }}
            className="font-mono text-xs md:text-xs"
          />
        </div>
      ) : null}

      {editor.kind === "weight" ? (
        <ToggleGroup
          aria-label={editor.label}
          variant="outline"
          size="sm"
          spacing={1}
          className="grid w-full grid-cols-4"
          {...singleToggleProps({
            value: activeValue,
            guard: (candidate: unknown): candidate is string =>
              typeof candidate === "string" &&
              (HEADING_WEIGHTS as readonly string[]).includes(candidate),
            onValueChange: handleSetValue,
          })}
        >
          {HEADING_WEIGHTS.map((weight) => (
            <ToggleGroupItem key={weight} value={weight} className="px-2">
              <span className="text-xs tabular-nums">{weight}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}

      {editor.kind === "color" ? (
        <ColorPicker
          name={`family-${family}-${fieldKey}`}
          label={`${editor.label} (${currentMode === "dark" ? "Dark" : "Light"})`}
          color={activeValue ?? fallbackColor}
          onChange={(next) => handleSetValue(next)}
        />
      ) : null}

      {editor.kind === "shadow" ? (
        <div className="flex flex-col gap-2">
          <ToggleGroup
            aria-label={`${editor.label} presets`}
            variant="outline"
            size="sm"
            spacing={1}
            className="flex w-full flex-wrap"
            {...singleToggleProps({
              value: SHADOW_PRESETS.find((p) => p.value === activeValue)?.value,
              guard: (candidate: unknown): candidate is string =>
                typeof candidate === "string" &&
                SHADOW_PRESETS.some((p) => p.value === candidate),
              onValueChange: handleSetValue,
            })}
          >
            {SHADOW_PRESETS.map((preset) => (
              <ToggleGroupItem
                key={preset.label}
                value={preset.value}
                className="px-2"
              >
                <span className="text-xs">{preset.label}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Input
            type="text"
            aria-label={`${editor.label} value`}
            value={activeValue ?? ""}
            placeholder="Inherits global shadow"
            onChange={(event) => {
              const next = event.target.value.trim()
              if (next) handleSetValue(next)
              else handleReset()
            }}
            className="font-mono text-xs md:text-xs"
          />
        </div>
      ) : null}
    </div>
  )
}

interface FamilyOverrideViewProps {
  family: ComponentFamilyId
  backLabel: "Global" | "Back"
  onBack: () => void
  onBrowseAll?: () => void
}

/** Single-list Family Override editor for one Component Family. */
export function FamilyOverrideView({
  family,
  backLabel,
  onBack,
  onBrowseAll,
}: FamilyOverrideViewProps) {
  const familyOverrides = useEditorStore(selectFamilyOverrides)
  const currentMode = useEditorStore(selectCurrentMode)
  const resetFamilyOverrides = useEditorStore(
    (state) => state.resetFamilyOverrides
  )

  const definition = COMPONENT_FAMILIES[family]
  const currentValues = (familyOverrides[family] ?? {}) as Record<
    string,
    unknown
  >
  const activeCount = Object.keys(currentValues).length
  const editors = FAMILY_FIELD_EDITORS[family] as Record<
    string,
    FamilyFieldEditor
  >
  const keys = Object.keys(editors) as FamilyOverrideKey<typeof family>[]

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      data-testid={`themer-family-drawer-${family}`}
    >
      <div className="flex shrink-0 flex-col gap-2 border-b bg-muted/40 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="xs"
            data-testid="themer-family-drawer-back"
            onClick={onBack}
          >
            <ArrowLeft data-icon="inline-start" aria-hidden />
            {backLabel}
          </Button>
          <div className="flex items-center gap-1">
            {onBrowseAll ? (
              <Button variant="ghost" size="xs" onClick={onBrowseAll}>
                All 10
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="xs"
              data-testid="themer-family-reset"
              disabled={activeCount === 0}
              onClick={() => resetFamilyOverrides(family)}
            >
              <RotateCcw data-icon="inline-start" aria-hidden />
              Reset family
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {definition.label}
            </h3>
            <p className="text-2xs truncate text-muted-foreground">
              {definition.components.length} components ·{" "}
              {definition.components.slice(0, 4).join(", ")}
              {definition.components.length > 4 ? "…" : ""}
            </p>
          </div>
          {activeCount > 0 ? (
            <Badge variant="default">
              <span className="tabular-nums">{activeCount}</span>
            </Badge>
          ) : (
            <Badge variant="secondary">Inherits</Badge>
          )}
        </div>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain p-3"
        data-lenis-prevent
      >
        {keys.map((fieldKey) => (
          <FamilyFieldRow
            key={fieldKey}
            family={family}
            fieldKey={fieldKey}
            editor={editors[fieldKey]!}
            rawValue={currentValues[fieldKey]}
            currentMode={currentMode}
          />
        ))}
      </div>
    </div>
  )
}

interface FamilyBrowserViewProps {
  backLabel: "Global" | "Back"
  onBack: () => void
}

/** 10-family Contextual Drawer directory ("Browse 10") with per-family counts & Reset All. */
export function FamilyBrowserView({
  backLabel,
  onBack,
}: FamilyBrowserViewProps) {
  const familyOverrides = useEditorStore(selectFamilyOverrides)
  const resetAllFamilyOverrides = useEditorStore(
    (state) => state.resetAllFamilyOverrides
  )
  const openFamilyDrawer = useThemerUIStore((state) => state.openFamilyDrawer)
  const totalOverrides = countTotalFamilyOverrides(familyOverrides)

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      data-testid="themer-family-browser"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2.5">
        <Button
          variant="ghost"
          size="xs"
          data-testid="themer-family-browser-back"
          onClick={onBack}
        >
          <ArrowLeft data-icon="inline-start" aria-hidden />
          {backLabel}
        </Button>
        <Button
          variant="outline"
          size="xs"
          data-testid="themer-family-reset-all"
          disabled={totalOverrides === 0}
          onClick={resetAllFamilyOverrides}
        >
          <RotateCcw data-icon="inline-start" aria-hidden />
          Reset all
        </Button>
      </div>

      <div className="shrink-0 px-3 pt-2.5 pb-1.5">
        <h3 className="text-sm font-semibold text-foreground">
          Component Families
        </h3>
        <p className="text-2xs text-muted-foreground">
          All 10 families inherit Global tokens until overridden.
        </p>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain p-3 pt-1"
        data-lenis-prevent
      >
        {COMPONENT_FAMILY_IDS.map((familyId) => {
          const def = COMPONENT_FAMILIES[familyId]
          const count = countFamilyOverrides(familyOverrides, familyId)
          return (
            <Button
              key={familyId}
              variant="outline"
              size="lg"
              data-testid={`themer-family-browse-${familyId}`}
              onClick={() => openFamilyDrawer(familyId)}
              className="w-full justify-between"
            >
              <span className="flex min-w-0 flex-col items-start text-start leading-tight">
                <span className="truncate text-xs font-medium">
                  {def.label}
                </span>
                <span className="text-2xs truncate font-normal text-muted-foreground">
                  {def.components.slice(0, 4).join(", ")}
                  {def.components.length > 4 ? "…" : ""}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {count > 0 ? (
                  <Badge variant="default">
                    <span className="tabular-nums">{count}</span>
                  </Badge>
                ) : (
                  <Badge variant="secondary">Inherits</Badge>
                )}
                <ChevronRight data-icon="inline-end" aria-hidden />
              </span>
            </Button>
          )
        })}
      </div>
    </div>
  )
}

/** Compact 32px summary strip at the bottom of ExpandedContent and MobileDrawer. */
export function FamilyOverrideFooter() {
  const familyOverrides = useEditorStore(selectFamilyOverrides)
  const openFamilyBrowser = useThemerUIStore((state) => state.openFamilyBrowser)
  const totalOverrides = countTotalFamilyOverrides(familyOverrides)

  return (
    <div
      className="flex h-8 shrink-0 items-center justify-between gap-2 border-t bg-muted/40 px-2.5"
      data-testid="themer-family-footer"
    >
      <span className="text-2xs flex min-w-0 items-center gap-1.5 truncate text-muted-foreground">
        <Layers aria-hidden className="size-3 shrink-0" />
        <span className="truncate tabular-nums">
          {totalOverrides > 0
            ? `${totalOverrides} ${totalOverrides === 1 ? "override" : "overrides"} active`
            : "All 10 families inherit Global"}
        </span>
      </span>
      <Button
        variant="ghost"
        size="xs"
        data-testid="themer-family-browse-trigger"
        onClick={openFamilyBrowser}
      >
        Browse 10
        <ChevronRight data-icon="inline-end" aria-hidden />
      </Button>
    </div>
  )
}

/**
 * Slide-over Contextual Drawer container mounted inside ExpandedContent
 * (Workspace / Overlay / Push) and MobileDrawer. Renders nothing while closed.
 */
export function ContextualFamilyDrawer() {
  const activeFamily = useThemerUIStore((state) => state.activeFamilyDrawer)
  const browserOpen = useThemerUIStore((state) => state.familyBrowserOpen)
  const closeFamilyDrawer = useThemerUIStore((state) => state.closeFamilyDrawer)
  const openFamilyBrowser = useThemerUIStore((state) => state.openFamilyBrowser)
  const closeFamilyBrowser = useThemerUIStore(
    (state) => state.closeFamilyBrowser
  )

  if (!activeFamily && !browserOpen) return null

  return (
    <div
      className="absolute inset-0 z-10 flex animate-in flex-col bg-background duration-200 fade-in-0 slide-in-from-right-4 motion-reduce:animate-none"
      data-testid="themer-contextual-drawer"
    >
      {activeFamily ? (
        <FamilyOverrideView
          family={activeFamily}
          backLabel="Global"
          onBack={closeFamilyDrawer}
          onBrowseAll={openFamilyBrowser}
        />
      ) : (
        <FamilyBrowserView backLabel="Global" onBack={closeFamilyBrowser} />
      )}
    </div>
  )
}
