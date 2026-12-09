// Zero-cast typed Tier 2 Component Family and Tier 3 Component Override row
// builders for `FamilyOverrideView`.

import { isOneOf } from "../../config/settings"
import type {
  ComponentFamilyId,
  ComponentOverrideId,
  EditorStore,
  ModeScopedValue,
  ThemeComponentOverrides,
  ThemeFamilyOverrides,
  ThemeMode,
} from "../../types"
import {
  CONTAINER_FRAMINGS,
  CONTROL_BEVELS,
  MATERIALS,
} from "../../types/design-axes"
import {
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
} from "../../types/slot-registry"
import {
  FAMILY_FIELD_EDITORS,
  clearModeScoped,
  readModeScoped,
  writeModeScoped,
  type FamilyFieldEditor,
} from "./family-override-schema"

export interface ScopeOverrideActions {
  readonly setFamilyOverride: EditorStore["setFamilyOverride"]
  readonly resetFamilyOverride: EditorStore["resetFamilyOverride"]
  readonly setComponentOverride: EditorStore["setComponentOverride"]
  readonly resetComponentOverride: EditorStore["resetComponentOverride"]
}

export interface ScopeRowModel {
  readonly fieldKey: string
  readonly cssVarOrAttr: string
  readonly editor: FamilyFieldEditor
  readonly activeValue: string | undefined
  readonly familyValue: string | undefined
  readonly onSet: (next: string) => void
  readonly onReset: () => void
}

const isContainerFraming = isOneOf(CONTAINER_FRAMINGS)
const isControlBevel = isOneOf(CONTROL_BEVELS)
const isMaterial = isOneOf(MATERIALS)

function descriptorLabel(
  entry:
    | { readonly kind: "var"; readonly cssVar: string }
    | { readonly kind: "attr"; readonly attr: string }
): string {
  return entry.kind === "var" ? entry.cssVar : entry.attr
}

function strRow(
  fieldKey: string,
  cssVarOrAttr: string,
  editor: FamilyFieldEditor,
  ownValue: string | undefined,
  familyValue: string | undefined,
  commit: (next: string) => void,
  reset: () => void
): ScopeRowModel {
  return {
    fieldKey,
    cssVarOrAttr,
    editor,
    activeValue: ownValue,
    familyValue,
    onSet: commit,
    onReset: reset,
  }
}

function modeRow(
  fieldKey: string,
  cssVarOrAttr: string,
  editor: FamilyFieldEditor,
  ownRaw: ModeScopedValue | undefined,
  familyRaw: ModeScopedValue | undefined,
  mode: ThemeMode,
  commit: (next: ModeScopedValue) => void,
  reset: () => void
): ScopeRowModel {
  return {
    fieldKey,
    cssVarOrAttr,
    editor,
    activeValue: readModeScoped(ownRaw, mode),
    familyValue: readModeScoped(familyRaw, mode),
    onSet: (next) => commit(writeModeScoped(ownRaw, mode, next)),
    onReset: () => {
      const remaining = clearModeScoped(ownRaw, mode)
      if (remaining !== undefined) commit(remaining)
      else reset()
    },
  }
}

function enumRow<V extends string>(
  fieldKey: string,
  cssVarOrAttr: string,
  editor: FamilyFieldEditor,
  ownValue: V | undefined,
  guard: (candidate: unknown) => candidate is V,
  commit: (next: V) => void,
  reset: () => void
): ScopeRowModel {
  return {
    fieldKey,
    cssVarOrAttr,
    editor,
    activeValue: ownValue,
    familyValue: ownValue,
    onSet: (next) => {
      if (guard(next)) commit(next)
    },
    onReset: reset,
  }
}

export function buildFamilyScopeRows(
  family: ComponentFamilyId,
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode,
  a: ScopeOverrideActions
): ScopeRowModel[] {
  const sf = <K extends string>(
    cssVar: string,
    ed: FamilyFieldEditor,
    key: K,
    val: string | undefined,
    set: (next: string) => void,
    reset: () => void
  ) => strRow(key, cssVar, ed, val, val, set, reset)

  const mf = <K extends string>(
    cssVar: string,
    ed: FamilyFieldEditor,
    key: K,
    val: ModeScopedValue | undefined,
    set: (next: ModeScopedValue) => void,
    reset: () => void
  ) => modeRow(key, cssVar, ed, val, val, mode, set, reset)

  switch (family) {
    case "cards": {
      const v = familyOverrides.cards
      const s = FAMILY_OVERRIDE_SCHEMA.cards
      const e = FAMILY_FIELD_EDITORS.cards
      return [
        enumRow(
          "framing",
          descriptorLabel(s.framing),
          e.framing,
          v?.framing,
          isContainerFraming,
          (x) => a.setFamilyOverride("cards", "framing", x),
          () => a.resetFamilyOverride("cards", "framing")
        ),
        sf(
          descriptorLabel(s.radius),
          e.radius,
          "radius",
          v?.radius,
          (x) => a.setFamilyOverride("cards", "radius", x),
          () => a.resetFamilyOverride("cards", "radius")
        ),
        sf(
          descriptorLabel(s.innerRadius),
          e.innerRadius,
          "innerRadius",
          v?.innerRadius,
          (x) => a.setFamilyOverride("cards", "innerRadius", x),
          () => a.resetFamilyOverride("cards", "innerRadius")
        ),
        sf(
          descriptorLabel(s.pad),
          e.pad,
          "pad",
          v?.pad,
          (x) => a.setFamilyOverride("cards", "pad", x),
          () => a.resetFamilyOverride("cards", "pad")
        ),
        sf(
          descriptorLabel(s.borderWidth),
          e.borderWidth,
          "borderWidth",
          v?.borderWidth,
          (x) => a.setFamilyOverride("cards", "borderWidth", x),
          () => a.resetFamilyOverride("cards", "borderWidth")
        ),
        mf(
          descriptorLabel(s.bg),
          e.bg,
          "bg",
          v?.bg,
          (x) => a.setFamilyOverride("cards", "bg", x),
          () => a.resetFamilyOverride("cards", "bg")
        ),
        mf(
          descriptorLabel(s.fg),
          e.fg,
          "fg",
          v?.fg,
          (x) => a.setFamilyOverride("cards", "fg", x),
          () => a.resetFamilyOverride("cards", "fg")
        ),
        mf(
          descriptorLabel(s.borderColor),
          e.borderColor,
          "borderColor",
          v?.borderColor,
          (x) => a.setFamilyOverride("cards", "borderColor", x),
          () => a.resetFamilyOverride("cards", "borderColor")
        ),
        mf(
          descriptorLabel(s.shadow),
          e.shadow,
          "shadow",
          v?.shadow,
          (x) => a.setFamilyOverride("cards", "shadow", x),
          () => a.resetFamilyOverride("cards", "shadow")
        ),
      ]
    }
    case "buttons": {
      const v = familyOverrides.buttons
      const s = FAMILY_OVERRIDE_SCHEMA.buttons
      const e = FAMILY_FIELD_EDITORS.buttons
      return [
        enumRow(
          "bevel",
          descriptorLabel(s.bevel),
          e.bevel,
          v?.bevel,
          isControlBevel,
          (x) => a.setFamilyOverride("buttons", "bevel", x),
          () => a.resetFamilyOverride("buttons", "bevel")
        ),
        sf(
          descriptorLabel(s.radius),
          e.radius,
          "radius",
          v?.radius,
          (x) => a.setFamilyOverride("buttons", "radius", x),
          () => a.resetFamilyOverride("buttons", "radius")
        ),
        sf(
          descriptorLabel(s.height),
          e.height,
          "height",
          v?.height,
          (x) => a.setFamilyOverride("buttons", "height", x),
          () => a.resetFamilyOverride("buttons", "height")
        ),
        sf(
          descriptorLabel(s.padX),
          e.padX,
          "padX",
          v?.padX,
          (x) => a.setFamilyOverride("buttons", "padX", x),
          () => a.resetFamilyOverride("buttons", "padX")
        ),
        sf(
          descriptorLabel(s.borderWidth),
          e.borderWidth,
          "borderWidth",
          v?.borderWidth,
          (x) => a.setFamilyOverride("buttons", "borderWidth", x),
          () => a.resetFamilyOverride("buttons", "borderWidth")
        ),
        sf(
          descriptorLabel(s.fontWeight),
          e.fontWeight,
          "fontWeight",
          v?.fontWeight,
          (x) => a.setFamilyOverride("buttons", "fontWeight", x),
          () => a.resetFamilyOverride("buttons", "fontWeight")
        ),
        mf(
          descriptorLabel(s.shadow),
          e.shadow,
          "shadow",
          v?.shadow,
          (x) => a.setFamilyOverride("buttons", "shadow", x),
          () => a.resetFamilyOverride("buttons", "shadow")
        ),
      ]
    }
    case "fields": {
      const v = familyOverrides.fields
      const s = FAMILY_OVERRIDE_SCHEMA.fields
      const e = FAMILY_FIELD_EDITORS.fields
      return [
        sf(
          descriptorLabel(s.radius),
          e.radius,
          "radius",
          v?.radius,
          (x) => a.setFamilyOverride("fields", "radius", x),
          () => a.resetFamilyOverride("fields", "radius")
        ),
        sf(
          descriptorLabel(s.height),
          e.height,
          "height",
          v?.height,
          (x) => a.setFamilyOverride("fields", "height", x),
          () => a.resetFamilyOverride("fields", "height")
        ),
        sf(
          descriptorLabel(s.borderWidth),
          e.borderWidth,
          "borderWidth",
          v?.borderWidth,
          (x) => a.setFamilyOverride("fields", "borderWidth", x),
          () => a.resetFamilyOverride("fields", "borderWidth")
        ),
        mf(
          descriptorLabel(s.bg),
          e.bg,
          "bg",
          v?.bg,
          (x) => a.setFamilyOverride("fields", "bg", x),
          () => a.resetFamilyOverride("fields", "bg")
        ),
        mf(
          descriptorLabel(s.borderColor),
          e.borderColor,
          "borderColor",
          v?.borderColor,
          (x) => a.setFamilyOverride("fields", "borderColor", x),
          () => a.resetFamilyOverride("fields", "borderColor")
        ),
        mf(
          descriptorLabel(s.ringColor),
          e.ringColor,
          "ringColor",
          v?.ringColor,
          (x) => a.setFamilyOverride("fields", "ringColor", x),
          () => a.resetFamilyOverride("fields", "ringColor")
        ),
        mf(
          descriptorLabel(s.shadow),
          e.shadow,
          "shadow",
          v?.shadow,
          (x) => a.setFamilyOverride("fields", "shadow", x),
          () => a.resetFamilyOverride("fields", "shadow")
        ),
      ]
    }
    case "overlays": {
      const v = familyOverrides.overlays
      const s = FAMILY_OVERRIDE_SCHEMA.overlays
      const e = FAMILY_FIELD_EDITORS.overlays
      return [
        enumRow(
          "material",
          descriptorLabel(s.material),
          e.material,
          v?.material,
          isMaterial,
          (x) => a.setFamilyOverride("overlays", "material", x),
          () => a.resetFamilyOverride("overlays", "material")
        ),
        sf(
          descriptorLabel(s.radius),
          e.radius,
          "radius",
          v?.radius,
          (x) => a.setFamilyOverride("overlays", "radius", x),
          () => a.resetFamilyOverride("overlays", "radius")
        ),
        sf(
          descriptorLabel(s.blur),
          e.blur,
          "blur",
          v?.blur,
          (x) => a.setFamilyOverride("overlays", "blur", x),
          () => a.resetFamilyOverride("overlays", "blur")
        ),
        sf(
          descriptorLabel(s.borderWidth),
          e.borderWidth,
          "borderWidth",
          v?.borderWidth,
          (x) => a.setFamilyOverride("overlays", "borderWidth", x),
          () => a.resetFamilyOverride("overlays", "borderWidth")
        ),
        mf(
          descriptorLabel(s.bg),
          e.bg,
          "bg",
          v?.bg,
          (x) => a.setFamilyOverride("overlays", "bg", x),
          () => a.resetFamilyOverride("overlays", "bg")
        ),
        mf(
          descriptorLabel(s.fg),
          e.fg,
          "fg",
          v?.fg,
          (x) => a.setFamilyOverride("overlays", "fg", x),
          () => a.resetFamilyOverride("overlays", "fg")
        ),
        mf(
          descriptorLabel(s.borderColor),
          e.borderColor,
          "borderColor",
          v?.borderColor,
          (x) => a.setFamilyOverride("overlays", "borderColor", x),
          () => a.resetFamilyOverride("overlays", "borderColor")
        ),
        mf(
          descriptorLabel(s.shadow),
          e.shadow,
          "shadow",
          v?.shadow,
          (x) => a.setFamilyOverride("overlays", "shadow", x),
          () => a.resetFamilyOverride("overlays", "shadow")
        ),
      ]
    }
    case "navigation": {
      const v = familyOverrides.navigation
      const s = FAMILY_OVERRIDE_SCHEMA.navigation
      const e = FAMILY_FIELD_EDITORS.navigation
      return [
        sf(
          descriptorLabel(s.radius),
          e.radius,
          "radius",
          v?.radius,
          (x) => a.setFamilyOverride("navigation", "radius", x),
          () => a.resetFamilyOverride("navigation", "radius")
        ),
        mf(
          descriptorLabel(s.trackBg),
          e.trackBg,
          "trackBg",
          v?.trackBg,
          (x) => a.setFamilyOverride("navigation", "trackBg", x),
          () => a.resetFamilyOverride("navigation", "trackBg")
        ),
        mf(
          descriptorLabel(s.indicatorBg),
          e.indicatorBg,
          "indicatorBg",
          v?.indicatorBg,
          (x) => a.setFamilyOverride("navigation", "indicatorBg", x),
          () => a.resetFamilyOverride("navigation", "indicatorBg")
        ),
        mf(
          descriptorLabel(s.indicatorFg),
          e.indicatorFg,
          "indicatorFg",
          v?.indicatorFg,
          (x) => a.setFamilyOverride("navigation", "indicatorFg", x),
          () => a.resetFamilyOverride("navigation", "indicatorFg")
        ),
        mf(
          descriptorLabel(s.shadow),
          e.shadow,
          "shadow",
          v?.shadow,
          (x) => a.setFamilyOverride("navigation", "shadow", x),
          () => a.resetFamilyOverride("navigation", "shadow")
        ),
      ]
    }
    case "shell": {
      const v = familyOverrides.shell
      const s = FAMILY_OVERRIDE_SCHEMA.shell
      const e = FAMILY_FIELD_EDITORS.shell
      return [
        sf(
          descriptorLabel(s.radius),
          e.radius,
          "radius",
          v?.radius,
          (x) => a.setFamilyOverride("shell", "radius", x),
          () => a.resetFamilyOverride("shell", "radius")
        ),
        sf(
          descriptorLabel(s.dividerWidth),
          e.dividerWidth,
          "dividerWidth",
          v?.dividerWidth,
          (x) => a.setFamilyOverride("shell", "dividerWidth", x),
          () => a.resetFamilyOverride("shell", "dividerWidth")
        ),
        mf(
          descriptorLabel(s.bg),
          e.bg,
          "bg",
          v?.bg,
          (x) => a.setFamilyOverride("shell", "bg", x),
          () => a.resetFamilyOverride("shell", "bg")
        ),
        mf(
          descriptorLabel(s.fg),
          e.fg,
          "fg",
          v?.fg,
          (x) => a.setFamilyOverride("shell", "fg", x),
          () => a.resetFamilyOverride("shell", "fg")
        ),
        mf(
          descriptorLabel(s.borderColor),
          e.borderColor,
          "borderColor",
          v?.borderColor,
          (x) => a.setFamilyOverride("shell", "borderColor", x),
          () => a.resetFamilyOverride("shell", "borderColor")
        ),
      ]
    }
    case "data": {
      const v = familyOverrides.data
      const s = FAMILY_OVERRIDE_SCHEMA.data
      const e = FAMILY_FIELD_EDITORS.data
      return [
        sf(
          descriptorLabel(s.radius),
          e.radius,
          "radius",
          v?.radius,
          (x) => a.setFamilyOverride("data", "radius", x),
          () => a.resetFamilyOverride("data", "radius")
        ),
        sf(
          descriptorLabel(s.cellPadY),
          e.cellPadY,
          "cellPadY",
          v?.cellPadY,
          (x) => a.setFamilyOverride("data", "cellPadY", x),
          () => a.resetFamilyOverride("data", "cellPadY")
        ),
        mf(
          descriptorLabel(s.borderColor),
          e.borderColor,
          "borderColor",
          v?.borderColor,
          (x) => a.setFamilyOverride("data", "borderColor", x),
          () => a.resetFamilyOverride("data", "borderColor")
        ),
        mf(
          descriptorLabel(s.headerBg),
          e.headerBg,
          "headerBg",
          v?.headerBg,
          (x) => a.setFamilyOverride("data", "headerBg", x),
          () => a.resetFamilyOverride("data", "headerBg")
        ),
        mf(
          descriptorLabel(s.rowHoverBg),
          e.rowHoverBg,
          "rowHoverBg",
          v?.rowHoverBg,
          (x) => a.setFamilyOverride("data", "rowHoverBg", x),
          () => a.resetFamilyOverride("data", "rowHoverBg")
        ),
        mf(
          descriptorLabel(s.codeBg),
          e.codeBg,
          "codeBg",
          v?.codeBg,
          (x) => a.setFamilyOverride("data", "codeBg", x),
          () => a.resetFamilyOverride("data", "codeBg")
        ),
      ]
    }
    case "badges": {
      const v = familyOverrides.badges
      const s = FAMILY_OVERRIDE_SCHEMA.badges
      const e = FAMILY_FIELD_EDITORS.badges
      return [
        sf(
          descriptorLabel(s.radius),
          e.radius,
          "radius",
          v?.radius,
          (x) => a.setFamilyOverride("badges", "radius", x),
          () => a.resetFamilyOverride("badges", "radius")
        ),
        sf(
          descriptorLabel(s.borderWidth),
          e.borderWidth,
          "borderWidth",
          v?.borderWidth,
          (x) => a.setFamilyOverride("badges", "borderWidth", x),
          () => a.resetFamilyOverride("badges", "borderWidth")
        ),
        sf(
          descriptorLabel(s.fontWeight),
          e.fontWeight,
          "fontWeight",
          v?.fontWeight,
          (x) => a.setFamilyOverride("badges", "fontWeight", x),
          () => a.resetFamilyOverride("badges", "fontWeight")
        ),
        mf(
          descriptorLabel(s.shadow),
          e.shadow,
          "shadow",
          v?.shadow,
          (x) => a.setFamilyOverride("badges", "shadow", x),
          () => a.resetFamilyOverride("badges", "shadow")
        ),
      ]
    }
    case "feedback": {
      const v = familyOverrides.feedback
      const s = FAMILY_OVERRIDE_SCHEMA.feedback
      const e = FAMILY_FIELD_EDITORS.feedback
      return [
        sf(
          descriptorLabel(s.radius),
          e.radius,
          "radius",
          v?.radius,
          (x) => a.setFamilyOverride("feedback", "radius", x),
          () => a.resetFamilyOverride("feedback", "radius")
        ),
        sf(
          descriptorLabel(s.borderWidth),
          e.borderWidth,
          "borderWidth",
          v?.borderWidth,
          (x) => a.setFamilyOverride("feedback", "borderWidth", x),
          () => a.resetFamilyOverride("feedback", "borderWidth")
        ),
        mf(
          descriptorLabel(s.bg),
          e.bg,
          "bg",
          v?.bg,
          (x) => a.setFamilyOverride("feedback", "bg", x),
          () => a.resetFamilyOverride("feedback", "bg")
        ),
        mf(
          descriptorLabel(s.trackBg),
          e.trackBg,
          "trackBg",
          v?.trackBg,
          (x) => a.setFamilyOverride("feedback", "trackBg", x),
          () => a.resetFamilyOverride("feedback", "trackBg")
        ),
        sf(
          descriptorLabel(s.trackRadius),
          e.trackRadius,
          "trackRadius",
          v?.trackRadius,
          (x) => a.setFamilyOverride("feedback", "trackRadius", x),
          () => a.resetFamilyOverride("feedback", "trackRadius")
        ),
      ]
    }
    case "conversation": {
      const v = familyOverrides.conversation
      const s = FAMILY_OVERRIDE_SCHEMA.conversation
      const e = FAMILY_FIELD_EDITORS.conversation
      return [
        sf(
          descriptorLabel(s.bubbleRadius),
          e.bubbleRadius,
          "bubbleRadius",
          v?.bubbleRadius,
          (x) => a.setFamilyOverride("conversation", "bubbleRadius", x),
          () => a.resetFamilyOverride("conversation", "bubbleRadius")
        ),
        sf(
          descriptorLabel(s.attachmentRadius),
          e.attachmentRadius,
          "attachmentRadius",
          v?.attachmentRadius,
          (x) => a.setFamilyOverride("conversation", "attachmentRadius", x),
          () => a.resetFamilyOverride("conversation", "attachmentRadius")
        ),
        mf(
          descriptorLabel(s.traceBg),
          e.traceBg,
          "traceBg",
          v?.traceBg,
          (x) => a.setFamilyOverride("conversation", "traceBg", x),
          () => a.resetFamilyOverride("conversation", "traceBg")
        ),
        mf(
          descriptorLabel(s.borderColor),
          e.borderColor,
          "borderColor",
          v?.borderColor,
          (x) => a.setFamilyOverride("conversation", "borderColor", x),
          () => a.resetFamilyOverride("conversation", "borderColor")
        ),
        mf(
          descriptorLabel(s.shadow),
          e.shadow,
          "shadow",
          v?.shadow,
          (x) => a.setFamilyOverride("conversation", "shadow", x),
          () => a.resetFamilyOverride("conversation", "shadow")
        ),
      ]
    }
  }
}

function buildCardLikeRows(
  compId: "section" | "card",
  componentOverrides: ThemeComponentOverrides,
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode,
  a: ScopeOverrideActions
): ScopeRowModel[] {
  const c = componentOverrides[compId]
  const f = familyOverrides.cards
  const t = COMPONENT_OVERRIDE_REGISTRY[compId].tokens
  const e = FAMILY_FIELD_EDITORS.cards
  return [
    modeRow(
      "bg",
      t.bg.cssVar,
      e.bg,
      c?.bg,
      f?.bg,
      mode,
      (x) => a.setComponentOverride(compId, "bg", x),
      () => a.resetComponentOverride(compId, "bg")
    ),
    modeRow(
      "fg",
      t.fg.cssVar,
      e.fg,
      c?.fg,
      f?.fg,
      mode,
      (x) => a.setComponentOverride(compId, "fg", x),
      () => a.resetComponentOverride(compId, "fg")
    ),
    strRow(
      "radius",
      t.radius.cssVar,
      e.radius,
      c?.radius,
      f?.radius,
      (x) => a.setComponentOverride(compId, "radius", x),
      () => a.resetComponentOverride(compId, "radius")
    ),
    strRow(
      "innerRadius",
      t.innerRadius.cssVar,
      e.innerRadius,
      c?.innerRadius,
      f?.innerRadius,
      (x) => a.setComponentOverride(compId, "innerRadius", x),
      () => a.resetComponentOverride(compId, "innerRadius")
    ),
    modeRow(
      "borderColor",
      t.borderColor.cssVar,
      e.borderColor,
      c?.borderColor,
      f?.borderColor,
      mode,
      (x) => a.setComponentOverride(compId, "borderColor", x),
      () => a.resetComponentOverride(compId, "borderColor")
    ),
    strRow(
      "borderWidth",
      t.borderWidth.cssVar,
      e.borderWidth,
      c?.borderWidth,
      f?.borderWidth,
      (x) => a.setComponentOverride(compId, "borderWidth", x),
      () => a.resetComponentOverride(compId, "borderWidth")
    ),
    modeRow(
      "shadow",
      t.shadow.cssVar,
      e.shadow,
      c?.shadow,
      f?.shadow,
      mode,
      (x) => a.setComponentOverride(compId, "shadow", x),
      () => a.resetComponentOverride(compId, "shadow")
    ),
    strRow(
      "pad",
      t.pad.cssVar,
      e.pad,
      c?.pad,
      f?.pad,
      (x) => a.setComponentOverride(compId, "pad", x),
      () => a.resetComponentOverride(compId, "pad")
    ),
  ]
}

function buildButtonLikeRows(
  compId: "button" | "toggle",
  componentOverrides: ThemeComponentOverrides,
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode,
  a: ScopeOverrideActions
): ScopeRowModel[] {
  const c = componentOverrides[compId]
  const f = familyOverrides.buttons
  const t = COMPONENT_OVERRIDE_REGISTRY[compId].tokens
  const e = FAMILY_FIELD_EDITORS.buttons
  return [
    strRow(
      "radius",
      t.radius.cssVar,
      e.radius,
      c?.radius,
      f?.radius,
      (x) => a.setComponentOverride(compId, "radius", x),
      () => a.resetComponentOverride(compId, "radius")
    ),
    strRow(
      "borderWidth",
      t.borderWidth.cssVar,
      e.borderWidth,
      c?.borderWidth,
      f?.borderWidth,
      (x) => a.setComponentOverride(compId, "borderWidth", x),
      () => a.resetComponentOverride(compId, "borderWidth")
    ),
    modeRow(
      "shadow",
      t.shadow.cssVar,
      e.shadow,
      c?.shadow,
      f?.shadow,
      mode,
      (x) => a.setComponentOverride(compId, "shadow", x),
      () => a.resetComponentOverride(compId, "shadow")
    ),
    strRow(
      "fontWeight",
      t.fontWeight.cssVar,
      e.fontWeight,
      c?.fontWeight,
      f?.fontWeight,
      (x) => a.setComponentOverride(compId, "fontWeight", x),
      () => a.resetComponentOverride(compId, "fontWeight")
    ),
    strRow(
      "height",
      t.height.cssVar,
      e.height,
      c?.height,
      f?.height,
      (x) => a.setComponentOverride(compId, "height", x),
      () => a.resetComponentOverride(compId, "height")
    ),
    strRow(
      "padX",
      t.padX.cssVar,
      e.padX,
      c?.padX,
      f?.padX,
      (x) => a.setComponentOverride(compId, "padX", x),
      () => a.resetComponentOverride(compId, "padX")
    ),
  ]
}

function buildFieldLikeRows(
  compId: "input" | "select",
  componentOverrides: ThemeComponentOverrides,
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode,
  a: ScopeOverrideActions
): ScopeRowModel[] {
  const c = componentOverrides[compId]
  const f = familyOverrides.fields
  const t = COMPONENT_OVERRIDE_REGISTRY[compId].tokens
  const e = FAMILY_FIELD_EDITORS.fields
  return [
    modeRow(
      "bg",
      t.bg.cssVar,
      e.bg,
      c?.bg,
      f?.bg,
      mode,
      (x) => a.setComponentOverride(compId, "bg", x),
      () => a.resetComponentOverride(compId, "bg")
    ),
    modeRow(
      "borderColor",
      t.borderColor.cssVar,
      e.borderColor,
      c?.borderColor,
      f?.borderColor,
      mode,
      (x) => a.setComponentOverride(compId, "borderColor", x),
      () => a.resetComponentOverride(compId, "borderColor")
    ),
    strRow(
      "borderWidth",
      t.borderWidth.cssVar,
      e.borderWidth,
      c?.borderWidth,
      f?.borderWidth,
      (x) => a.setComponentOverride(compId, "borderWidth", x),
      () => a.resetComponentOverride(compId, "borderWidth")
    ),
    strRow(
      "radius",
      t.radius.cssVar,
      e.radius,
      c?.radius,
      f?.radius,
      (x) => a.setComponentOverride(compId, "radius", x),
      () => a.resetComponentOverride(compId, "radius")
    ),
    modeRow(
      "shadow",
      t.shadow.cssVar,
      e.shadow,
      c?.shadow,
      f?.shadow,
      mode,
      (x) => a.setComponentOverride(compId, "shadow", x),
      () => a.resetComponentOverride(compId, "shadow")
    ),
    strRow(
      "height",
      t.height.cssVar,
      e.height,
      c?.height,
      f?.height,
      (x) => a.setComponentOverride(compId, "height", x),
      () => a.resetComponentOverride(compId, "height")
    ),
    modeRow(
      "ringColor",
      t.ringColor.cssVar,
      e.ringColor,
      c?.ringColor,
      f?.ringColor,
      mode,
      (x) => a.setComponentOverride(compId, "ringColor", x),
      () => a.resetComponentOverride(compId, "ringColor")
    ),
  ]
}

function buildOverlayLikeRows(
  compId: "dialog" | "sheet" | "drawer" | "popover",
  componentOverrides: ThemeComponentOverrides,
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode,
  a: ScopeOverrideActions
): ScopeRowModel[] {
  const c = componentOverrides[compId]
  const f = familyOverrides.overlays
  const t = COMPONENT_OVERRIDE_REGISTRY[compId].tokens
  const e = FAMILY_FIELD_EDITORS.overlays
  return [
    modeRow(
      "bg",
      t.bg.cssVar,
      e.bg,
      c?.bg,
      f?.bg,
      mode,
      (x) => a.setComponentOverride(compId, "bg", x),
      () => a.resetComponentOverride(compId, "bg")
    ),
    modeRow(
      "fg",
      t.fg.cssVar,
      e.fg,
      c?.fg,
      f?.fg,
      mode,
      (x) => a.setComponentOverride(compId, "fg", x),
      () => a.resetComponentOverride(compId, "fg")
    ),
    strRow(
      "radius",
      t.radius.cssVar,
      e.radius,
      c?.radius,
      f?.radius,
      (x) => a.setComponentOverride(compId, "radius", x),
      () => a.resetComponentOverride(compId, "radius")
    ),
    modeRow(
      "borderColor",
      t.borderColor.cssVar,
      e.borderColor,
      c?.borderColor,
      f?.borderColor,
      mode,
      (x) => a.setComponentOverride(compId, "borderColor", x),
      () => a.resetComponentOverride(compId, "borderColor")
    ),
    strRow(
      "borderWidth",
      t.borderWidth.cssVar,
      e.borderWidth,
      c?.borderWidth,
      f?.borderWidth,
      (x) => a.setComponentOverride(compId, "borderWidth", x),
      () => a.resetComponentOverride(compId, "borderWidth")
    ),
    modeRow(
      "shadow",
      t.shadow.cssVar,
      e.shadow,
      c?.shadow,
      f?.shadow,
      mode,
      (x) => a.setComponentOverride(compId, "shadow", x),
      () => a.resetComponentOverride(compId, "shadow")
    ),
    strRow(
      "blur",
      t.blur.cssVar,
      e.blur,
      c?.blur,
      f?.blur,
      (x) => a.setComponentOverride(compId, "blur", x),
      () => a.resetComponentOverride(compId, "blur")
    ),
  ]
}

export function buildComponentScopeRows(
  compId: ComponentOverrideId,
  componentOverrides: ThemeComponentOverrides,
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode,
  a: ScopeOverrideActions
): ScopeRowModel[] {
  switch (compId) {
    case "section":
    case "card":
      return buildCardLikeRows(
        compId,
        componentOverrides,
        familyOverrides,
        mode,
        a
      )
    case "button":
    case "toggle":
      return buildButtonLikeRows(
        compId,
        componentOverrides,
        familyOverrides,
        mode,
        a
      )
    case "input":
    case "select":
      return buildFieldLikeRows(
        compId,
        componentOverrides,
        familyOverrides,
        mode,
        a
      )
    case "textarea": {
      const c = componentOverrides.textarea
      const f = familyOverrides.fields
      const t = COMPONENT_OVERRIDE_REGISTRY.textarea.tokens
      const e = FAMILY_FIELD_EDITORS.fields
      return [
        modeRow(
          "bg",
          t.bg.cssVar,
          e.bg,
          c?.bg,
          f?.bg,
          mode,
          (x) => a.setComponentOverride("textarea", "bg", x),
          () => a.resetComponentOverride("textarea", "bg")
        ),
        modeRow(
          "borderColor",
          t.borderColor.cssVar,
          e.borderColor,
          c?.borderColor,
          f?.borderColor,
          mode,
          (x) => a.setComponentOverride("textarea", "borderColor", x),
          () => a.resetComponentOverride("textarea", "borderColor")
        ),
        strRow(
          "borderWidth",
          t.borderWidth.cssVar,
          e.borderWidth,
          c?.borderWidth,
          f?.borderWidth,
          (x) => a.setComponentOverride("textarea", "borderWidth", x),
          () => a.resetComponentOverride("textarea", "borderWidth")
        ),
        strRow(
          "radius",
          t.radius.cssVar,
          e.radius,
          c?.radius,
          f?.radius,
          (x) => a.setComponentOverride("textarea", "radius", x),
          () => a.resetComponentOverride("textarea", "radius")
        ),
        modeRow(
          "shadow",
          t.shadow.cssVar,
          e.shadow,
          c?.shadow,
          f?.shadow,
          mode,
          (x) => a.setComponentOverride("textarea", "shadow", x),
          () => a.resetComponentOverride("textarea", "shadow")
        ),
        modeRow(
          "ringColor",
          t.ringColor.cssVar,
          e.ringColor,
          c?.ringColor,
          f?.ringColor,
          mode,
          (x) => a.setComponentOverride("textarea", "ringColor", x),
          () => a.resetComponentOverride("textarea", "ringColor")
        ),
      ]
    }
    case "dialog":
    case "sheet":
    case "drawer":
    case "popover":
      return buildOverlayLikeRows(
        compId,
        componentOverrides,
        familyOverrides,
        mode,
        a
      )
    case "tabs": {
      const c = componentOverrides.tabs
      const f = familyOverrides.navigation
      const t = COMPONENT_OVERRIDE_REGISTRY.tabs.tokens
      const e = FAMILY_FIELD_EDITORS.navigation
      return [
        strRow(
          "radius",
          t.radius.cssVar,
          e.radius,
          c?.radius,
          f?.radius,
          (x) => a.setComponentOverride("tabs", "radius", x),
          () => a.resetComponentOverride("tabs", "radius")
        ),
        modeRow(
          "indicatorBg",
          t.indicatorBg.cssVar,
          e.indicatorBg,
          c?.indicatorBg,
          f?.indicatorBg,
          mode,
          (x) => a.setComponentOverride("tabs", "indicatorBg", x),
          () => a.resetComponentOverride("tabs", "indicatorBg")
        ),
        modeRow(
          "indicatorFg",
          t.indicatorFg.cssVar,
          e.indicatorFg,
          c?.indicatorFg,
          f?.indicatorFg,
          mode,
          (x) => a.setComponentOverride("tabs", "indicatorFg", x),
          () => a.resetComponentOverride("tabs", "indicatorFg")
        ),
        modeRow(
          "trackBg",
          t.trackBg.cssVar,
          e.trackBg,
          c?.trackBg,
          f?.trackBg,
          mode,
          (x) => a.setComponentOverride("tabs", "trackBg", x),
          () => a.resetComponentOverride("tabs", "trackBg")
        ),
        modeRow(
          "shadow",
          t.shadow.cssVar,
          e.shadow,
          c?.shadow,
          f?.shadow,
          mode,
          (x) => a.setComponentOverride("tabs", "shadow", x),
          () => a.resetComponentOverride("tabs", "shadow")
        ),
      ]
    }
    case "sidebar": {
      const c = componentOverrides.sidebar
      const f = familyOverrides.shell
      const t = COMPONENT_OVERRIDE_REGISTRY.sidebar.tokens
      const e = FAMILY_FIELD_EDITORS.shell
      return [
        modeRow(
          "bg",
          t.bg.cssVar,
          e.bg,
          c?.bg,
          f?.bg,
          mode,
          (x) => a.setComponentOverride("sidebar", "bg", x),
          () => a.resetComponentOverride("sidebar", "bg")
        ),
        modeRow(
          "fg",
          t.fg.cssVar,
          e.fg,
          c?.fg,
          f?.fg,
          mode,
          (x) => a.setComponentOverride("sidebar", "fg", x),
          () => a.resetComponentOverride("sidebar", "fg")
        ),
        modeRow(
          "borderColor",
          t.borderColor.cssVar,
          e.borderColor,
          c?.borderColor,
          f?.borderColor,
          mode,
          (x) => a.setComponentOverride("sidebar", "borderColor", x),
          () => a.resetComponentOverride("sidebar", "borderColor")
        ),
        strRow(
          "radius",
          t.radius.cssVar,
          e.radius,
          c?.radius,
          f?.radius,
          (x) => a.setComponentOverride("sidebar", "radius", x),
          () => a.resetComponentOverride("sidebar", "radius")
        ),
      ]
    }
    case "table": {
      const c = componentOverrides.table
      const f = familyOverrides.data
      const t = COMPONENT_OVERRIDE_REGISTRY.table.tokens
      const e = FAMILY_FIELD_EDITORS.data
      return [
        strRow(
          "radius",
          t.radius.cssVar,
          e.radius,
          c?.radius,
          f?.radius,
          (x) => a.setComponentOverride("table", "radius", x),
          () => a.resetComponentOverride("table", "radius")
        ),
        modeRow(
          "borderColor",
          t.borderColor.cssVar,
          e.borderColor,
          c?.borderColor,
          f?.borderColor,
          mode,
          (x) => a.setComponentOverride("table", "borderColor", x),
          () => a.resetComponentOverride("table", "borderColor")
        ),
        modeRow(
          "headerBg",
          t.headerBg.cssVar,
          e.headerBg,
          c?.headerBg,
          f?.headerBg,
          mode,
          (x) => a.setComponentOverride("table", "headerBg", x),
          () => a.resetComponentOverride("table", "headerBg")
        ),
        modeRow(
          "rowHoverBg",
          t.rowHoverBg.cssVar,
          e.rowHoverBg,
          c?.rowHoverBg,
          f?.rowHoverBg,
          mode,
          (x) => a.setComponentOverride("table", "rowHoverBg", x),
          () => a.resetComponentOverride("table", "rowHoverBg")
        ),
        strRow(
          "cellPadY",
          t.cellPadY.cssVar,
          e.cellPadY,
          c?.cellPadY,
          f?.cellPadY,
          (x) => a.setComponentOverride("table", "cellPadY", x),
          () => a.resetComponentOverride("table", "cellPadY")
        ),
      ]
    }
    case "code-block": {
      const c = componentOverrides["code-block"]
      const f = familyOverrides.data
      const t = COMPONENT_OVERRIDE_REGISTRY["code-block"].tokens
      const e = FAMILY_FIELD_EDITORS.data
      return [
        strRow(
          "radius",
          t.radius.cssVar,
          e.radius,
          c?.radius,
          f?.radius,
          (x) => a.setComponentOverride("code-block", "radius", x),
          () => a.resetComponentOverride("code-block", "radius")
        ),
        modeRow(
          "borderColor",
          t.borderColor.cssVar,
          e.borderColor,
          c?.borderColor,
          f?.borderColor,
          mode,
          (x) => a.setComponentOverride("code-block", "borderColor", x),
          () => a.resetComponentOverride("code-block", "borderColor")
        ),
        modeRow(
          "bg",
          t.bg.cssVar,
          e.codeBg,
          c?.bg,
          f?.codeBg,
          mode,
          (x) => a.setComponentOverride("code-block", "bg", x),
          () => a.resetComponentOverride("code-block", "bg")
        ),
      ]
    }
    case "badge": {
      const c = componentOverrides.badge
      const f = familyOverrides.badges
      const t = COMPONENT_OVERRIDE_REGISTRY.badge.tokens
      const e = FAMILY_FIELD_EDITORS.badges
      return [
        strRow(
          "radius",
          t.radius.cssVar,
          e.radius,
          c?.radius,
          f?.radius,
          (x) => a.setComponentOverride("badge", "radius", x),
          () => a.resetComponentOverride("badge", "radius")
        ),
        strRow(
          "borderWidth",
          t.borderWidth.cssVar,
          e.borderWidth,
          c?.borderWidth,
          f?.borderWidth,
          (x) => a.setComponentOverride("badge", "borderWidth", x),
          () => a.resetComponentOverride("badge", "borderWidth")
        ),
        strRow(
          "fontWeight",
          t.fontWeight.cssVar,
          e.fontWeight,
          c?.fontWeight,
          f?.fontWeight,
          (x) => a.setComponentOverride("badge", "fontWeight", x),
          () => a.resetComponentOverride("badge", "fontWeight")
        ),
        modeRow(
          "shadow",
          t.shadow.cssVar,
          e.shadow,
          c?.shadow,
          f?.shadow,
          mode,
          (x) => a.setComponentOverride("badge", "shadow", x),
          () => a.resetComponentOverride("badge", "shadow")
        ),
      ]
    }
    case "alert": {
      const c = componentOverrides.alert
      const f = familyOverrides.feedback
      const t = COMPONENT_OVERRIDE_REGISTRY.alert.tokens
      const e = FAMILY_FIELD_EDITORS.feedback
      return [
        strRow(
          "radius",
          t.radius.cssVar,
          e.radius,
          c?.radius,
          f?.radius,
          (x) => a.setComponentOverride("alert", "radius", x),
          () => a.resetComponentOverride("alert", "radius")
        ),
        modeRow(
          "bg",
          t.bg.cssVar,
          e.bg,
          c?.bg,
          f?.bg,
          mode,
          (x) => a.setComponentOverride("alert", "bg", x),
          () => a.resetComponentOverride("alert", "bg")
        ),
        strRow(
          "borderWidth",
          t.borderWidth.cssVar,
          e.borderWidth,
          c?.borderWidth,
          f?.borderWidth,
          (x) => a.setComponentOverride("alert", "borderWidth", x),
          () => a.resetComponentOverride("alert", "borderWidth")
        ),
      ]
    }
  }
}
