// Static editor metadata, counting helpers, and value utilities for the
// 320px Contextual Scope Drawer (`family-override-drawer.tsx`).

import type {
  ComponentFamilyId,
  ComponentOverrideId,
  ControlBevel,
  FamilyOverrideKey,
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
  MATERIALS,
} from "../../types/design-axes"
import {
  COMPONENT_FAMILY_IDS,
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
} from "../../types/slot-registry"
import {
  computeControlRadiusPx,
  computeInnerRadiusPx,
  computeOuterRadiusPx,
  resolveFramingPhysics,
} from "../../utils/derive-surface"

export type FamilyFieldEditor =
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

export const SHADOW_PRESETS: readonly {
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

export const FAMILY_SHORT_LABELS: Readonly<Record<ComponentFamilyId, string>> =
  {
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

function componentsForFamily(
  familyId: ComponentFamilyId
): readonly ComponentOverrideId[] {
  return COMPONENT_OVERRIDE_IDS.filter(
    (compId) => COMPONENT_OVERRIDE_REGISTRY[compId].family === familyId
  )
}

export const FAMILY_CURATED_COMPONENTS: Readonly<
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

export const FAMILY_FIELD_EDITORS: {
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

export function countFamilyOverrides(
  overrides: ThemeFamilyOverrides,
  familyId: ComponentFamilyId
): number {
  const entry = overrides[familyId]
  return entry ? Object.keys(entry).length : 0
}

export function countComponentOverrides(
  overrides: ThemeComponentOverrides,
  compId: ComponentOverrideId
): number {
  const entry = overrides[compId]
  return entry ? Object.keys(entry).length : 0
}

export function countFamilyChildOverrides(
  overrides: ThemeComponentOverrides,
  familyId: ComponentFamilyId
): number {
  let total = 0
  for (const compId of FAMILY_CURATED_COMPONENTS[familyId]) {
    total += countComponentOverrides(overrides, compId)
  }
  return total
}

export function countTotalScopeOverrides(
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

export function readModeScoped(
  value: ModeScopedValue | undefined,
  mode: ThemeMode
): string | undefined {
  if (value === undefined) return undefined
  if (typeof value === "string") return value
  return value[mode]
}

export function writeModeScoped(
  previous: ModeScopedValue | undefined,
  mode: ThemeMode,
  nextValue: string
): ModeScopedValue {
  if (typeof previous === "string") {
    return { light: previous, dark: previous, [mode]: nextValue }
  }
  return { ...previous, [mode]: nextValue }
}

/**
 * Remove only the active Color mode's value from a mode-scoped override,
 * preserving any opposing-mode value (and returning `undefined` once neither
 * mode remains so the caller prunes the property key).
 */
export function clearModeScoped(
  previous: ModeScopedValue | undefined,
  mode: ThemeMode
): ModeScopedValue | undefined {
  if (previous === undefined) return undefined
  const otherMode: ThemeMode = mode === "light" ? "dark" : "light"
  if (typeof previous === "string") {
    return { [otherMode]: previous }
  }
  const otherValue = previous[otherMode]
  return otherValue !== undefined ? { [otherMode]: otherValue } : undefined
}

function formatRadiusPx(px: number): string {
  return `${Number(Math.max(0, px).toFixed(2))}px`
}

/**
 * Canonical global radius readout matching `deriveSurfaceProperties` for
 * `--radius-outer`, `--radius-inner`, and `--radius-control` (including
 * `radiusOuterPx` / `radiusInnerPx` pins, `controlShape: "pill"` -> `9999px`,
 * and concentric/uniform derivation).
 */
export type EffectiveRadiusFramingSlice = Pick<
  ThemeFramingDomain,
  | "radius"
  | "radiusMode"
  | "radiusOuterPx"
  | "radiusInnerPx"
  | "cornerShape"
  | "framePad"
  | "density"
  | "controlShape"
>

export function resolveEffectiveGlobalRadius(
  inheritsFrom: string,
  framing: EffectiveRadiusFramingSlice,
  finish: Pick<ThemeFinishDomain, "profile" | "borderWidth" | "borderStyle">
): { readonly token: string; readonly value: string } {
  const rawRadius = framing.radius.trim()
  const outerDisplay =
    framing.radiusOuterPx !== undefined
      ? formatRadiusPx(framing.radiusOuterPx)
      : rawRadius === "0"
        ? "0px"
        : rawRadius

  if (inheritsFrom === "--radius-outer") {
    return { token: "--radius-outer", value: outerDisplay }
  }

  const physics = resolveFramingPhysics(
    framing,
    finish.profile,
    finish.borderWidth,
    finish.borderStyle
  )

  if (inheritsFrom === "--radius-inner") {
    if (framing.radiusInnerPx !== undefined) {
      return {
        token: "--radius-inner",
        value: formatRadiusPx(framing.radiusInnerPx),
      }
    }
    if (physics.radiusMode === "uniform") {
      return { token: "--radius-inner", value: outerDisplay }
    }
    const innerPx = computeInnerRadiusPx({
      radius: framing.radius,
      physics,
      framing,
    })
    return { token: "--radius-inner", value: formatRadiusPx(innerPx) }
  }

  if (inheritsFrom === "--radius-control") {
    if (framing.controlShape === "pill") {
      return { token: "--radius-control", value: "9999px" }
    }
    if (physics.radiusMode === "uniform") {
      return { token: "--radius-control", value: outerDisplay }
    }
    const outerPx = computeOuterRadiusPx(framing.radius, framing)
    const innerPx = computeInnerRadiusPx({
      radius: framing.radius,
      physics,
      framing,
    })
    const controlPx = computeControlRadiusPx({
      controlShape: framing.controlShape,
      radiusMode: physics.radiusMode,
      outerPx,
      innerPx,
    })
    return { token: "--radius-control", value: formatRadiusPx(controlPx) }
  }

  return { token: inheritsFrom, value: outerDisplay }
}

/** Return the global radius CSS token that `family`'s primary radius inherits from. */
export function getFamilyRadiusInheritsFrom(family: ComponentFamilyId): string {
  const editors = FAMILY_FIELD_EDITORS[family]
  if ("radius" in editors) return editors.radius.inheritsFrom
  if ("bubbleRadius" in editors) return editors.bubbleRadius.inheritsFrom
  return "--radius-outer"
}

export function resolveGlobalReadout(
  editor: FamilyFieldEditor,
  fieldKey: string,
  framing: ThemeFramingDomain,
  finish: ThemeFinishDomain
): string {
  if (
    editor.inheritsFrom === "--radius-outer" ||
    editor.inheritsFrom === "--radius-inner" ||
    editor.inheritsFrom === "--radius-control"
  ) {
    return resolveEffectiveGlobalRadius(editor.inheritsFrom, framing, finish)
      .value
  }
  if (fieldKey === "borderWidth" || fieldKey === "dividerWidth") {
    return finish.borderWidth ?? editor.inheritsFrom
  }
  return editor.inheritsFrom
}

export function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function getDiscreteFamilyPointer(
  family: ComponentFamilyId,
  familyOverrides: ThemeFamilyOverrides
): { readonly label: string; readonly value: string | undefined } | null {
  switch (family) {
    case "cards":
      return {
        label: FAMILY_FIELD_EDITORS.cards.framing.label,
        value: familyOverrides.cards?.framing,
      }
    case "buttons":
      return {
        label: FAMILY_FIELD_EDITORS.buttons.bevel.label,
        value: familyOverrides.buttons?.bevel,
      }
    case "overlays":
      return {
        label: FAMILY_FIELD_EDITORS.overlays.material.label,
        value: familyOverrides.overlays?.material,
      }
    default:
      return null
  }
}

export function getFamilyPrefix(family: ComponentFamilyId): string {
  const schemaEntries = Object.values(FAMILY_OVERRIDE_SCHEMA[family])
  for (const entry of schemaEntries) {
    if (entry.kind === "var") {
      return `${entry.cssVar.split("-").slice(0, 3).join("-")}-*`
    }
  }
  return `--${family}-*`
}
