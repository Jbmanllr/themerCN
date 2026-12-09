"use client"

// 320px Contextual Scope Drawer for Tier 2 Component Families and curated
// Tier 3 Component Overrides (`Linear Studio` + inline 3-node Cascade Trace).
//
// Contract:
// - Covers all 10 Component Families (`COMPONENT_FAMILY_IDS`) and all 17
//   curated Class A Tier 3 primitives (`COMPONENT_OVERRIDE_REGISTRY`, zero dead
//   rows) inside a single 320px view via a single-line Scope `<Select>`.
// - Preserves `SIDEBAR_WIDTHS.expanded = "20rem"` (320 px) in Workspace,
//   Overlay, and Push by sliding over PanelTabs; swaps `PopoverContent` in
//   place (`← Back`, zero nested popovers) in Toolbar and Collapsed Rail; and
//   pushes an in-sheet view inside MobileDrawer preserving snap points.
// - Every continuous property card displays `Configured: <Tier> (<token>)` and
//   an inline 3-node `Global -> Family -> Component` Cascade Trace, strictly
//   separated from `Inspector-sampled (at pick)` rendered telemetry.
// - Discrete family-only controls (`cards.framing`, `buttons.bevel`,
//   `overlays.material`) display a compact 1-line `"Family-level"` pointer when
//   a curated Tier 3 component is selected.
// - Sticky footer pairs 1-click `Copy CSS` (active component/family overrides
//   plus `frameProps(...)` when Section/Card framing is active) with strictly
//   separated 1-undo resets (`Reset <Component>`, `Reset family defaults`,
//   `Reset child overrides`).
// - Zero selector colour parses (`Store action: selector colour parses = 0`).

import * as React from "react"
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  Layers,
  RotateCcw,
} from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { useCopyFeedback } from "../../hooks/use-copy-feedback"
import {
  selectComponentOverrides,
  selectCurrentMode,
  selectFamilyOverrides,
  selectFinishDomain,
  selectFramingDomain,
} from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type {
  ComponentFamilyId,
  ComponentOverrideId,
  ComponentOverrideKey,
  ComponentOverrideMap,
  ComponentOverrideTokenDescriptor,
  ControlBevel,
  DrawerScopeTarget,
  FamilyOverrideKey,
  FamilyOverrideMap,
  InspectorSampledTelemetry,
  Material,
  ModeScopedValue,
  ThemeComponentOverrides,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeFramingDomain,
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
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
} from "../../types/slot-registry"
import { formatScopedOverrideCss } from "../../utils/scoped-css-copy"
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

const FAMILY_SHORT_LABELS: Readonly<Record<ComponentFamilyId, string>> = {
  cards: "Cards",
  buttons: "Buttons",
  fields: "Fields",
  overlays: "Overlays",
  navigation: "Nav",
  shell: "Shell",
  data: "Data",
  badges: "Badges",
  feedback: "Feedback",
  conversation: "Chat",
}

const FAMILY_DISCRETE_KEY: Partial<Record<ComponentFamilyId, string>> = {
  cards: "framing",
  buttons: "bevel",
  overlays: "material",
}

function componentsForFamily(
  familyId: ComponentFamilyId
): readonly ComponentOverrideId[] {
  return COMPONENT_OVERRIDE_IDS.filter(
    (compId) => COMPONENT_OVERRIDE_REGISTRY[compId].family === familyId
  )
}

const FAMILY_CURATED_COMPONENTS: Readonly<
  Record<ComponentFamilyId, readonly ComponentOverrideId[]>
> = {
  cards: componentsForFamily("cards"),
  buttons: componentsForFamily("buttons"),
  fields: componentsForFamily("fields"),
  overlays: componentsForFamily("overlays"),
  navigation: componentsForFamily("navigation"),
  shell: componentsForFamily("shell"),
  data: componentsForFamily("data"),
  badges: componentsForFamily("badges"),
  feedback: componentsForFamily("feedback"),
  conversation: componentsForFamily("conversation"),
}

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

function countComponentOverrides(
  overrides: ThemeComponentOverrides,
  compId: ComponentOverrideId
): number {
  const entry = overrides[compId]
  return entry ? Object.keys(entry).length : 0
}

function countFamilyChildOverrides(
  overrides: ThemeComponentOverrides,
  familyId: ComponentFamilyId
): number {
  let total = 0
  for (const compId of FAMILY_CURATED_COMPONENTS[familyId]) {
    total += countComponentOverrides(overrides, compId)
  }
  return total
}

function countTotalScopeOverrides(
  familyOverrides: ThemeFamilyOverrides,
  componentOverrides: ThemeComponentOverrides
): number {
  let total = 0
  for (const familyId of COMPONENT_FAMILY_IDS) {
    total += countFamilyOverrides(familyOverrides, familyId)
    total += countFamilyChildOverrides(componentOverrides, familyId)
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

function findFamilyKeyForComponentToken(
  family: ComponentFamilyId,
  compKey: string,
  descriptor: ComponentOverrideTokenDescriptor
): string {
  const schema = FAMILY_OVERRIDE_SCHEMA[family] as Record<
    string,
    { kind: "var"; cssVar: string } | { kind: "attr"; attr: string }
  >
  const direct = schema[compKey]
  if (
    direct &&
    direct.kind === "var" &&
    direct.cssVar === descriptor.familyFallbackVar
  ) {
    return compKey
  }
  for (const [key, entry] of Object.entries(schema)) {
    if (entry.kind === "var" && entry.cssVar === descriptor.familyFallbackVar) {
      return key
    }
  }
  return compKey
}

function resolveGlobalReadout(
  editor: FamilyFieldEditor,
  fieldKey: string,
  framing: ThemeFramingDomain,
  finish: ThemeFinishDomain
): string {
  if (fieldKey === "radius") return framing.radius
  if (fieldKey === "borderWidth" || fieldKey === "dividerWidth") {
    return finish.borderWidth ?? editor.inheritsFrom
  }
  return editor.inheritsFrom
}

function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

interface ScopeFieldRowProps {
  family: ComponentFamilyId
  scope: DrawerScopeTarget
  fieldKey: string
  familyKey: string
  cssVarOrAttr: string
  editor: FamilyFieldEditor
  ownRawValue: unknown
  familyRawValue: unknown
  currentMode: ThemeMode
  framing: ThemeFramingDomain
  finish: ThemeFinishDomain
  sampled: InspectorSampledTelemetry | null
}

function ScopeFieldRow({
  family,
  scope,
  fieldKey,
  familyKey,
  cssVarOrAttr,
  editor,
  ownRawValue,
  familyRawValue,
  currentMode,
  framing,
  finish,
  sampled,
}: ScopeFieldRowProps) {
  const setFamilyOverride = useEditorStore((state) => state.setFamilyOverride)
  const resetFamilyOverride = useEditorStore(
    (state) => state.resetFamilyOverride
  )
  const setComponentOverride = useEditorStore(
    (state) => state.setComponentOverride
  )
  const resetComponentOverride = useEditorStore(
    (state) => state.resetComponentOverride
  )
  const fallbackColor = useEditorStore((state) =>
    editor.kind === "color" && editor.fallbackToken
      ? (state.themeState.color[state.themeState.currentMode][
          editor.fallbackToken
        ] ?? "")
      : ""
  )

  const isComponentScope = scope !== "all"
  const compSpec = isComponentScope ? COMPONENT_OVERRIDE_REGISTRY[scope] : null
  const familyDef = COMPONENT_FAMILIES[family]
  const familyShort = FAMILY_SHORT_LABELS[family]

  const isModeScoped = editor.kind === "color" || editor.kind === "shadow"
  const activeValue = isModeScoped
    ? readModeScoped(ownRawValue as ModeScopedValue | undefined, currentMode)
    : typeof ownRawValue === "string"
      ? ownRawValue
      : undefined
  const familyValue = isModeScoped
    ? readModeScoped(familyRawValue as ModeScopedValue | undefined, currentMode)
    : typeof familyRawValue === "string"
      ? familyRawValue
      : undefined

  const isOverridden = activeValue !== undefined
  const globalReadout = resolveGlobalReadout(editor, fieldKey, framing, finish)

  const winner: "global" | "family" | "component" =
    isComponentScope && activeValue !== undefined
      ? "component"
      : familyValue !== undefined || (!isComponentScope && isOverridden)
        ? "family"
        : "global"

  const configuredText =
    winner === "component" && compSpec
      ? `Configured: ${compSpec.label} (${activeValue})`
      : winner === "family"
        ? `Configured: ${familyDef.label} (${familyValue ?? activeValue})`
        : `Configured: Global (${globalReadout})`

  const showSampledNote =
    sampled !== null &&
    sampled.property === "border-radius" &&
    fieldKey === "radius"

  const handleSetValue = React.useCallback(
    (next: string) => {
      const committed = isModeScoped
        ? writeModeScoped(
            ownRawValue as ModeScopedValue | undefined,
            currentMode,
            next
          )
        : next
      if (scope === "all") {
        setFamilyOverride(
          family,
          familyKey as FamilyOverrideKey<typeof family>,
          committed as FamilyOverrideMap[typeof family][FamilyOverrideKey<
            typeof family
          >]
        )
      } else {
        setComponentOverride(
          scope,
          fieldKey as ComponentOverrideKey<typeof scope>,
          committed as ComponentOverrideMap[typeof scope][ComponentOverrideKey<
            typeof scope
          >]
        )
      }
    },
    [
      currentMode,
      family,
      familyKey,
      fieldKey,
      isModeScoped,
      ownRawValue,
      scope,
      setComponentOverride,
      setFamilyOverride,
    ]
  )

  const handleReset = React.useCallback(() => {
    if (scope === "all") {
      resetFamilyOverride(family, familyKey as FamilyOverrideKey<typeof family>)
    } else {
      resetComponentOverride(
        scope,
        fieldKey as ComponentOverrideKey<typeof scope>
      )
    }
  }, [
    family,
    familyKey,
    fieldKey,
    resetComponentOverride,
    resetFamilyOverride,
    scope,
  ])

  const pickerScopeName =
    scope === "all"
      ? `family-${family}-${fieldKey}`
      : `component-${scope}-${fieldKey}`

  return (
    <div
      data-testid={`themer-drawer-field-${fieldKey}`}
      className="flex flex-col gap-2 rounded-lg border bg-card p-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-xs font-medium text-foreground">
            {editor.label}
          </span>
          <span className="text-2xs truncate font-mono text-muted-foreground">
            {cssVarOrAttr}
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
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Badge
          variant={
            winner === "component"
              ? "default"
              : winner === "family"
                ? "secondary"
                : "outline"
          }
          data-testid={`themer-drawer-configured-${fieldKey}`}
          className="max-w-full"
        >
          <span className="truncate">{configuredText}</span>
        </Badge>
      </div>

      {editor.kind !== "enum" ? (
        <div
          data-testid={`themer-drawer-cascade-${fieldKey}`}
          className="text-2xs flex flex-wrap items-center gap-1 font-mono text-muted-foreground"
        >
          <span
            data-tier="global"
            data-active={winner === "global" ? "true" : "false"}
            className={
              winner === "global"
                ? "rounded-xs bg-muted px-1 font-medium text-foreground"
                : "px-0.5"
            }
          >
            Global
          </span>
          <span aria-hidden>→</span>
          <span
            data-tier="family"
            data-active={winner === "family" ? "true" : "false"}
            className={
              winner === "family"
                ? "rounded-xs bg-muted px-1 font-medium text-foreground"
                : "px-0.5"
            }
          >
            {familyShort}
          </span>
          <span aria-hidden>→</span>
          <span
            data-tier="component"
            data-active={winner === "component" ? "true" : "false"}
            className={
              winner === "component"
                ? "rounded-xs bg-muted px-1 font-medium text-foreground"
                : "px-0.5"
            }
          >
            {compSpec ? compSpec.label : "Component"}
          </span>
        </div>
      ) : null}

      {showSampledNote ? (
        <div
          data-testid={`themer-drawer-field-sampled-${fieldKey}`}
          className="text-2xs flex items-center justify-between gap-2 rounded-sm border bg-muted/40 px-2 py-1 text-muted-foreground"
        >
          <span className="truncate">Inspector-sampled (at pick)</span>
          <span className="shrink-0 font-mono font-medium text-foreground tabular-nums">
            {sampled.renderedValue}
          </span>
        </div>
      ) : null}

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
            <ToggleGroupItem key={opt.value} value={opt.value}>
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
              <ToggleGroupItem key={preset} value={preset}>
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
            <ToggleGroupItem key={weight} value={weight}>
              <span className="text-xs tabular-nums">{weight}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}

      {editor.kind === "color" ? (
        <ColorPicker
          name={pickerScopeName}
          label={`${editor.label} (${currentMode === "dark" ? "Dark" : "Light"})`}
          color={activeValue ?? familyValue ?? fallbackColor}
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
              <ToggleGroupItem key={preset.label} value={preset.value}>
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

/** 320px Contextual Scope Drawer editor for one Component Family & its curated Tier 3 primitives. */
export function FamilyOverrideView({
  family,
  backLabel,
  onBack,
  onBrowseAll,
}: FamilyOverrideViewProps) {
  const familyOverrides = useEditorStore(selectFamilyOverrides)
  const componentOverrides = useEditorStore(selectComponentOverrides)
  const currentMode = useEditorStore(selectCurrentMode)
  const framing = useEditorStore(selectFramingDomain)
  const finish = useEditorStore(selectFinishDomain)
  const resetFamilyOverrides = useEditorStore(
    (state) => state.resetFamilyOverrides
  )
  const resetComponentOverrides = useEditorStore(
    (state) => state.resetComponentOverrides
  )
  const resetFamilyChildOverrides = useEditorStore(
    (state) => state.resetFamilyChildOverrides
  )

  const rawScope = useThemerUIStore((state) => state.activeComponentScope)
  const setActiveComponentScope = useThemerUIStore(
    (state) => state.setActiveComponentScope
  )
  const sampled = useThemerUIStore((state) => state.inspectorSampled)
  const [copied, copy] = useCopyFeedback()

  const definition = COMPONENT_FAMILIES[family]
  const curatedComponents = FAMILY_CURATED_COMPONENTS[family]
  const effectiveScope: DrawerScopeTarget =
    rawScope !== "all" && curatedComponents.includes(rawScope)
      ? rawScope
      : "all"
  const activeCompSpec =
    effectiveScope !== "all"
      ? COMPONENT_OVERRIDE_REGISTRY[effectiveScope]
      : null

  const familyValues = (familyOverrides[family] ?? {}) as Record<
    string,
    unknown
  >
  const componentValues = activeCompSpec
    ? ((componentOverrides[activeCompSpec.id] ?? {}) as Record<string, unknown>)
    : {}

  const familyCount = Object.keys(familyValues).length
  const compCount = activeCompSpec ? Object.keys(componentValues).length : 0
  const childCount = countFamilyChildOverrides(componentOverrides, family)
  const totalInFamily = familyCount + childCount

  const familyEditors = FAMILY_FIELD_EDITORS[family] as Record<
    string,
    FamilyFieldEditor
  >
  const familySchema = FAMILY_OVERRIDE_SCHEMA[family] as Record<
    string,
    { kind: "var"; cssVar: string } | { kind: "attr"; attr: string }
  >

  const discreteKey = FAMILY_DISCRETE_KEY[family]
  const discreteEditor = discreteKey ? familyEditors[discreteKey] : undefined
  const discreteValue =
    discreteKey && typeof familyValues[discreteKey] === "string"
      ? (familyValues[discreteKey] as string)
      : undefined

  const rows: {
    readonly fieldKey: string
    readonly familyKey: string
    readonly cssVarOrAttr: string
    readonly editor: FamilyFieldEditor
    readonly ownRawValue: unknown
    readonly familyRawValue: unknown
  }[] = []

  if (activeCompSpec === null) {
    for (const fieldKey of Object.keys(familyEditors)) {
      const descriptor = familySchema[fieldKey]!
      rows.push({
        fieldKey,
        familyKey: fieldKey,
        cssVarOrAttr:
          descriptor.kind === "var" ? descriptor.cssVar : descriptor.attr,
        editor: familyEditors[fieldKey]!,
        ownRawValue: familyValues[fieldKey],
        familyRawValue: familyValues[fieldKey],
      })
    }
  } else {
    for (const [compKey, descriptor] of Object.entries(activeCompSpec.tokens)) {
      const parentFamilyKey = findFamilyKeyForComponentToken(
        family,
        compKey,
        descriptor
      )
      const editor = familyEditors[parentFamilyKey]
      if (!editor) continue
      rows.push({
        fieldKey: compKey,
        familyKey: parentFamilyKey,
        cssVarOrAttr: descriptor.cssVar,
        editor,
        ownRawValue: componentValues[compKey],
        familyRawValue: familyValues[parentFamilyKey],
      })
    }
  }

  const scopeValueLabel = activeCompSpec
    ? `${activeCompSpec.label}${compCount > 0 ? ` (${compCount})` : ""}`
    : `All ${definition.label}${familyCount > 0 ? ` (${familyCount})` : ""}`

  const handleScopeChange = React.useCallback(
    (next: string | null) => {
      if (!next) return
      if (next === "all") {
        setActiveComponentScope("all")
        return
      }
      if (curatedComponents.includes(next as ComponentOverrideId)) {
        setActiveComponentScope(next as ComponentOverrideId)
      }
    },
    [curatedComponents, setActiveComponentScope]
  )

  const handleCopyCss = React.useCallback(() => {
    const result = formatScopedOverrideCss(
      useEditorStore.getState().themeState,
      family,
      effectiveScope
    )
    if (result.hasContent) void copy(result.css)
  }, [copy, effectiveScope, family])

  const canCopyCss =
    (activeCompSpec ? compCount > 0 : familyCount > 0) ||
    (family === "cards" &&
      (Boolean(familyOverrides.cards?.framing) ||
        framing.envelope !== "unified" ||
        framing.header !== "integrated" ||
        framing.footer !== "integrated"))

  const firstFamilyVar = Object.values(familySchema).find(
    (entry): entry is { kind: "var"; cssVar: string } => entry.kind === "var"
  )?.cssVar
  const familyPrefix = firstFamilyVar
    ? `${firstFamilyVar.split("-").slice(0, 3).join("-")}-*`
    : `--${family}-*`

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
            {totalInFamily > 0 ? (
              <Badge variant="default">
                <span className="tabular-nums">{totalInFamily}</span>
              </Badge>
            ) : (
              <Badge variant="secondary">Inherits</Badge>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {definition.label}
            </h3>
            <span className="text-2xs shrink-0 text-muted-foreground tabular-nums">
              {curatedComponents.length > 0
                ? `${curatedComponents.length} scoped`
                : "Family only"}
            </span>
          </div>

          <Select value={effectiveScope} onValueChange={handleScopeChange}>
            <SelectTrigger
              size="sm"
              className="w-full"
              aria-label="Target scope"
              data-testid="themer-drawer-scope-select"
            >
              <SelectValue>{scopeValueLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">
                  All {definition.label}
                  {familyCount > 0 ? ` (${familyCount})` : ""}
                </SelectItem>
                {curatedComponents.map((compId) => {
                  const spec = COMPONENT_OVERRIDE_REGISTRY[compId]
                  const count = countComponentOverrides(
                    componentOverrides,
                    compId
                  )
                  return (
                    <SelectItem key={compId} value={compId}>
                      {spec.label}
                      {count > 0 ? ` (${count})` : ""}
                    </SelectItem>
                  )
                })}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div
          data-testid="themer-drawer-provenance"
          className="text-2xs flex flex-col gap-1 rounded-md border bg-background/70 px-2 py-1.5 text-muted-foreground"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono">
              {activeCompSpec
                ? `Tier 3 · --${activeCompSpec.prefix}*`
                : `Tier 2 · ${familyPrefix}`}
            </span>
            <Badge variant={activeCompSpec ? "default" : "secondary"}>
              <span>
                {activeCompSpec
                  ? `${activeCompSpec.label} only`
                  : "Family defaults"}
              </span>
            </Badge>
          </div>
          {sampled ? (
            <div
              data-testid="themer-drawer-inspector-sampled"
              className="flex items-center justify-between gap-2 border-t pt-1"
            >
              <span className="truncate">
                Inspector-sampled [{sampled.slot}]
              </span>
              <span className="shrink-0 font-mono font-medium text-foreground tabular-nums">
                {sampled.property}: {sampled.renderedValue}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain p-3"
        data-lenis-prevent
      >
        {activeCompSpec !== null && discreteEditor ? (
          <div
            data-testid="themer-drawer-family-level-pointer"
            className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-2.5 py-2"
          >
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-xs font-medium text-foreground">
                {discreteEditor.label}
              </span>
              <span className="text-2xs truncate text-muted-foreground">
                Family-level ·{" "}
                {discreteValue ? capitalize(discreteValue) : "Global"}
              </span>
            </div>
            <Button
              variant="outline"
              size="xs"
              data-testid="themer-drawer-jump-family-level"
              onClick={() => setActiveComponentScope("all")}
            >
              <span className="truncate">
                All {FAMILY_SHORT_LABELS[family]}
              </span>
              <ArrowRight data-icon="inline-end" aria-hidden />
            </Button>
          </div>
        ) : null}

        {rows.map((row) => (
          <ScopeFieldRow
            key={`${effectiveScope}-${row.fieldKey}`}
            family={family}
            scope={effectiveScope}
            fieldKey={row.fieldKey}
            familyKey={row.familyKey}
            cssVarOrAttr={row.cssVarOrAttr}
            editor={row.editor}
            ownRawValue={row.ownRawValue}
            familyRawValue={row.familyRawValue}
            currentMode={currentMode}
            framing={framing}
            finish={finish}
            sampled={sampled}
          />
        ))}
      </div>

      <div
        data-testid="themer-drawer-footer"
        className="flex shrink-0 flex-col gap-2 border-t bg-muted/40 px-3 py-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xs font-medium text-muted-foreground">
            Scoped Actions (1 undo each)
          </span>
          <Button
            variant="outline"
            size="xs"
            data-testid="themer-drawer-copy-css"
            disabled={!canCopyCss}
            onClick={handleCopyCss}
          >
            {copied ? (
              <Check data-icon="inline-start" aria-hidden />
            ) : (
              <Copy data-icon="inline-start" aria-hidden />
            )}
            <span>{copied ? "Copied" : "Copy CSS"}</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {activeCompSpec ? (
            <Button
              variant="outline"
              size="xs"
              data-testid="themer-drawer-reset-component"
              disabled={compCount === 0}
              onClick={() => resetComponentOverrides(activeCompSpec.id)}
            >
              <RotateCcw data-icon="inline-start" aria-hidden />
              <span className="tabular-nums">
                Reset {activeCompSpec.label}
                {compCount > 0 ? ` (${compCount})` : ""}
              </span>
            </Button>
          ) : null}

          <Button
            variant="outline"
            size="xs"
            data-testid="themer-family-reset"
            disabled={familyCount === 0}
            onClick={() => resetFamilyOverrides(family)}
          >
            <RotateCcw data-icon="inline-start" aria-hidden />
            <span className="tabular-nums">
              Reset family defaults
              {familyCount > 0 ? ` (${familyCount})` : ""}
            </span>
          </Button>

          {curatedComponents.length > 0 ? (
            <Button
              variant="outline"
              size="xs"
              data-testid="themer-drawer-reset-children"
              disabled={childCount === 0}
              onClick={() => resetFamilyChildOverrides(family)}
            >
              <RotateCcw data-icon="inline-start" aria-hidden />
              <span className="tabular-nums">
                Reset child overrides
                {childCount > 0 ? ` (${childCount})` : ""}
              </span>
            </Button>
          ) : null}
        </div>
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
  const componentOverrides = useEditorStore(selectComponentOverrides)
  const resetAllFamilyOverrides = useEditorStore(
    (state) => state.resetAllFamilyOverrides
  )
  const openFamilyDrawer = useThemerUIStore((state) => state.openFamilyDrawer)
  const totalFamilyOverrides = COMPONENT_FAMILY_IDS.reduce(
    (sum, familyId) => sum + countFamilyOverrides(familyOverrides, familyId),
    0
  )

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
          disabled={totalFamilyOverrides === 0}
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
          const count =
            countFamilyOverrides(familyOverrides, familyId) +
            countFamilyChildOverrides(componentOverrides, familyId)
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
  const componentOverrides = useEditorStore(selectComponentOverrides)
  const openFamilyBrowser = useThemerUIStore((state) => state.openFamilyBrowser)
  const totalOverrides = countTotalScopeOverrides(
    familyOverrides,
    componentOverrides
  )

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
