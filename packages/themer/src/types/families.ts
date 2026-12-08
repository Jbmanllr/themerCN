// The 10 Component Families covering all 62 visual vendored UI components in
// `packages/ui/src/components/` (plus 1 non-visual context provider
// `direction`), their sparse Family Override schemas, and the built-once
// `data-slot` to family lookup map.
//
// Contract:
// - Imports only types from `./design-axes` (ADR 0003 `types` layer; acyclic).
// - Untouched Component Families emit zero scoped CSS variables.
// - Cross-family floating popup slots (`select-content`, `combobox-content`,
//   `menubar-content`, `navigation-menu-content`) map to `"overlays"` while
//   their inline triggers stay in `"fields"` / `"navigation"`.
// - Every exported type, interface, and member carries TSDoc.

import type { ContainerFraming, ControlBevel, Material } from "./design-axes"

/** Ordered list of all 10 Component Family identifiers. */
export const COMPONENT_FAMILY_IDS = [
  "cards",
  "buttons",
  "fields",
  "overlays",
  "navigation",
  "shell",
  "data",
  "badges",
  "feedback",
  "conversation",
] as const

/** Identifier of one of the 10 Component Families. */
export type ComponentFamilyId = (typeof COMPONENT_FAMILY_IDS)[number]

/** Non-visual vendored context providers under `packages/ui/src/components/`. */
export const NON_VISUAL_UI_COMPONENTS = ["direction"] as const

/**
 * A scoped Family Override value for colour or shadow tokens: either a single
 * mode-shared CSS string or an object specifying light and/or dark values.
 */
export type ModeScopedValue =
  | string
  | {
      /** Override value applied in light Color mode. */
      light?: string
      /** Override value applied in dark Color mode. */
      dark?: string
    }

/** Sparse Layer 3 overrides scoped to the `cards` Component Family. */
export interface CardsFamilyOverrides {
  /** Card surface background (`--card-bg`). */
  bg?: ModeScopedValue
  /** Card foreground colour (`--card-fg`). */
  fg?: ModeScopedValue
  /** Outer card corner radius (`--card-radius`). */
  radius?: string
  /** Inner card slot radius (`--card-inner-radius`). */
  innerRadius?: string
  /** Card border colour (`--card-border-color`). */
  borderColor?: ModeScopedValue
  /** Card border stroke width (`--card-border-width`). */
  borderWidth?: string
  /** Card elevation shadow (`--card-shadow`). */
  shadow?: ModeScopedValue
  /** Card framing padding (`--card-pad`). */
  pad?: string
  /** Scoped Container Framing override (`data-ui-card-framing`). */
  framing?: ContainerFraming
}

/** Sparse Layer 3 overrides scoped to the `buttons` Component Family. */
export interface ButtonsFamilyOverrides {
  /** Button corner radius (`--button-radius`). */
  radius?: string
  /** Button border stroke width (`--button-border-width`). */
  borderWidth?: string
  /** Button elevation shadow (`--button-shadow`). */
  shadow?: ModeScopedValue
  /** Button label font weight (`--button-font-weight`). */
  fontWeight?: string
  /** Button control height (`--button-height`). */
  height?: string
  /** Button horizontal padding (`--button-pad-x`). */
  padX?: string
  /** Scoped Control Bevel override (`data-ui-button-bevel`). */
  bevel?: ControlBevel
}

/** Sparse Layer 3 overrides scoped to the `fields` Component Family. */
export interface FieldsFamilyOverrides {
  /** Field background fill (`--field-bg`). */
  bg?: ModeScopedValue
  /** Field border colour (`--field-border-color`). */
  borderColor?: ModeScopedValue
  /** Field border stroke width (`--field-border-width`). */
  borderWidth?: string
  /** Field corner radius (`--field-radius`). */
  radius?: string
  /** Field shadow (`--field-shadow`). */
  shadow?: ModeScopedValue
  /** Field control height (`--field-height`). */
  height?: string
  /** Field focus ring colour (`--field-ring-color`). */
  ringColor?: ModeScopedValue
}

/** Sparse Layer 3 overrides scoped to the `overlays` Component Family. */
export interface OverlaysFamilyOverrides {
  /** Floating overlay background (`--overlay-bg`). */
  bg?: ModeScopedValue
  /** Floating overlay foreground colour (`--overlay-fg`). */
  fg?: ModeScopedValue
  /** Floating overlay corner radius (`--overlay-radius`). */
  radius?: string
  /** Floating overlay border colour (`--overlay-border-color`). */
  borderColor?: ModeScopedValue
  /** Floating overlay border stroke width (`--overlay-border-width`). */
  borderWidth?: string
  /** Floating overlay shadow (`--overlay-shadow`). */
  shadow?: ModeScopedValue
  /** Floating overlay backdrop blur (`--overlay-blur`). */
  blur?: string
  /** Scoped Material override (`data-ui-overlay-material`). */
  material?: Material
}

/** Sparse Layer 3 overrides scoped to the `navigation` Component Family. */
export interface NavigationFamilyOverrides {
  /** Navigation item/tab radius (`--nav-radius`). */
  radius?: string
  /** Active tab/navigation indicator background (`--nav-indicator-bg`). */
  indicatorBg?: ModeScopedValue
  /** Active tab/navigation indicator foreground (`--nav-indicator-fg`). */
  indicatorFg?: ModeScopedValue
  /** Navigation track/list background (`--nav-track-bg`). */
  trackBg?: ModeScopedValue
  /** Active navigation indicator shadow (`--nav-shadow`). */
  shadow?: ModeScopedValue
}

/** Sparse Layer 3 overrides scoped to the `shell` Component Family. */
export interface ShellFamilyOverrides {
  /** App Shell sidebar surface background (`--shell-bg`). */
  bg?: ModeScopedValue
  /** App Shell sidebar foreground colour (`--shell-fg`). */
  fg?: ModeScopedValue
  /** App Shell border colour (`--shell-border-color`). */
  borderColor?: ModeScopedValue
  /** App Shell divider stroke width (`--shell-divider-width`). */
  dividerWidth?: string
  /** App Shell inset container radius (`--shell-radius`). */
  radius?: string
}

/** Sparse Layer 3 overrides scoped to the `data` Component Family. */
export interface DataFamilyOverrides {
  /** Data container and table corner radius (`--data-radius`). */
  radius?: string
  /** Data table/grid border colour (`--data-border-color`). */
  borderColor?: ModeScopedValue
  /** Data table header background (`--data-header-bg`). */
  headerBg?: ModeScopedValue
  /** Data table row hover background (`--data-row-hover-bg`). */
  rowHoverBg?: ModeScopedValue
  /** Data table cell vertical padding (`--data-cell-pad-y`). */
  cellPadY?: string
  /** Code block surface background (`--data-code-bg`). */
  codeBg?: ModeScopedValue
}

/** Sparse Layer 3 overrides scoped to the `badges` Component Family. */
export interface BadgesFamilyOverrides {
  /** Badge corner radius (`--badge-radius`). */
  radius?: string
  /** Badge border stroke width (`--badge-border-width`). */
  borderWidth?: string
  /** Badge font weight (`--badge-font-weight`). */
  fontWeight?: string
  /** Badge elevation shadow (`--badge-shadow`). */
  shadow?: ModeScopedValue
}

/** Sparse Layer 3 overrides scoped to the `feedback` Component Family. */
export interface FeedbackFamilyOverrides {
  /** Alert/feedback container radius (`--feedback-radius`). */
  radius?: string
  /** Alert/feedback surface background (`--feedback-bg`). */
  bg?: ModeScopedValue
  /** Alert/feedback border stroke width (`--feedback-border-width`). */
  borderWidth?: string
  /** Progress/loader track background (`--feedback-track-bg`). */
  trackBg?: ModeScopedValue
  /** Progress/loader track corner radius (`--feedback-track-radius`). */
  trackRadius?: string
}

/** Sparse Layer 3 overrides scoped to the `conversation` Component Family. */
export interface ConversationFamilyOverrides {
  /** Message bubble corner radius (`--conversation-bubble-radius`). */
  bubbleRadius?: string
  /** Message attachment corner radius (`--conversation-attachment-radius`). */
  attachmentRadius?: string
  /** Reasoning trace surface background (`--conversation-trace-bg`). */
  traceBg?: ModeScopedValue
  /** Conversation surface border colour (`--conversation-border-color`). */
  borderColor?: ModeScopedValue
  /** Conversation bubble/card shadow (`--conversation-shadow`). */
  shadow?: ModeScopedValue
}

/** Concrete per-family override record keyed by `ComponentFamilyId`. */
export interface FamilyOverrideMap {
  /** Cards & Containers overrides. */
  cards: CardsFamilyOverrides
  /** Buttons & Toggles overrides. */
  buttons: ButtonsFamilyOverrides
  /** Form Fields & Inputs overrides. */
  fields: FieldsFamilyOverrides
  /** Dialogs, Popovers & Menus overrides. */
  overlays: OverlaysFamilyOverrides
  /** Navigation & Tabs overrides. */
  navigation: NavigationFamilyOverrides
  /** App Shell & Chrome overrides. */
  shell: ShellFamilyOverrides
  /** Data & Code overrides. */
  data: DataFamilyOverrides
  /** Badges & Indicators overrides. */
  badges: BadgesFamilyOverrides
  /** Alerts & Loading overrides. */
  feedback: FeedbackFamilyOverrides
  /** AI & Messaging overrides. */
  conversation: ConversationFamilyOverrides
}

/**
 * Sparse Family Overrides map on a Theme: only families with active overrides
 * appear here, and untouched families emit zero scoped CSS variables.
 */
export type ThemeFamilyOverrides = {
  [F in ComponentFamilyId]?: FamilyOverrideMap[F]
}

/** Override property keys allowed for Component Family `F`. */
export type FamilyOverrideKey<F extends ComponentFamilyId> =
  keyof FamilyOverrideMap[F] & string

/** Override value type for property `K` on Component Family `F`. */
export type FamilyOverrideValue<
  F extends ComponentFamilyId,
  K extends FamilyOverrideKey<F>,
> = FamilyOverrideMap[F][K]

/** Semantic value type for a CSS-variable Family Override descriptor. */
export type FamilyOverrideValueType =
  "color" | "dimension" | "shadow" | "fontWeight"

/** Schema descriptor mapping one Family Override key to a CSS variable or attribute. */
export type FamilyOverrideDescriptor =
  | {
      /** Descriptor variant targeting a scoped CSS custom property. */
      readonly kind: "var"
      /** Scoped CSS custom property name (e.g. `"--card-radius"`). */
      readonly cssVar: string
      /** Whether the value can vary between light and dark Color modes. */
      readonly modeScoped: boolean
      /** Canonical value type shared by CSS/Registry/DTCG generators and CSS import. */
      readonly valueType: FamilyOverrideValueType
    }
  | {
      /** Descriptor variant targeting a scoped `data-ui-*` attribute. */
      readonly kind: "attr"
      /** Scoped `data-ui-*` attribute name written onto `<html>`. */
      readonly attr:
        | "data-ui-card-framing"
        | "data-ui-button-bevel"
        | "data-ui-overlay-material"
    }

/**
 * Canonical schema mapping every Component Family override key to its scoped
 * CSS custom property (with mode-scoping and value-type metadata) or `data-ui-*`
 * attribute.
 */
export const FAMILY_OVERRIDE_SCHEMA: {
  readonly [F in ComponentFamilyId]: Readonly<
    Record<FamilyOverrideKey<F>, FamilyOverrideDescriptor>
  >
} = {
  cards: {
    bg: {
      kind: "var",
      cssVar: "--card-bg",
      modeScoped: true,
      valueType: "color",
    },
    fg: {
      kind: "var",
      cssVar: "--card-fg",
      modeScoped: true,
      valueType: "color",
    },
    radius: {
      kind: "var",
      cssVar: "--card-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    innerRadius: {
      kind: "var",
      cssVar: "--card-inner-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    borderColor: {
      kind: "var",
      cssVar: "--card-border-color",
      modeScoped: true,
      valueType: "color",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--card-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    shadow: {
      kind: "var",
      cssVar: "--card-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
    pad: {
      kind: "var",
      cssVar: "--card-pad",
      modeScoped: false,
      valueType: "dimension",
    },
    framing: { kind: "attr", attr: "data-ui-card-framing" },
  },
  buttons: {
    radius: {
      kind: "var",
      cssVar: "--button-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--button-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    shadow: {
      kind: "var",
      cssVar: "--button-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
    fontWeight: {
      kind: "var",
      cssVar: "--button-font-weight",
      modeScoped: false,
      valueType: "fontWeight",
    },
    height: {
      kind: "var",
      cssVar: "--button-height",
      modeScoped: false,
      valueType: "dimension",
    },
    padX: {
      kind: "var",
      cssVar: "--button-pad-x",
      modeScoped: false,
      valueType: "dimension",
    },
    bevel: { kind: "attr", attr: "data-ui-button-bevel" },
  },
  fields: {
    bg: {
      kind: "var",
      cssVar: "--field-bg",
      modeScoped: true,
      valueType: "color",
    },
    borderColor: {
      kind: "var",
      cssVar: "--field-border-color",
      modeScoped: true,
      valueType: "color",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--field-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    radius: {
      kind: "var",
      cssVar: "--field-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    shadow: {
      kind: "var",
      cssVar: "--field-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
    height: {
      kind: "var",
      cssVar: "--field-height",
      modeScoped: false,
      valueType: "dimension",
    },
    ringColor: {
      kind: "var",
      cssVar: "--field-ring-color",
      modeScoped: true,
      valueType: "color",
    },
  },
  overlays: {
    bg: {
      kind: "var",
      cssVar: "--overlay-bg",
      modeScoped: true,
      valueType: "color",
    },
    fg: {
      kind: "var",
      cssVar: "--overlay-fg",
      modeScoped: true,
      valueType: "color",
    },
    radius: {
      kind: "var",
      cssVar: "--overlay-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    borderColor: {
      kind: "var",
      cssVar: "--overlay-border-color",
      modeScoped: true,
      valueType: "color",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--overlay-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    shadow: {
      kind: "var",
      cssVar: "--overlay-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
    blur: {
      kind: "var",
      cssVar: "--overlay-blur",
      modeScoped: false,
      valueType: "dimension",
    },
    material: { kind: "attr", attr: "data-ui-overlay-material" },
  },
  navigation: {
    radius: {
      kind: "var",
      cssVar: "--nav-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    indicatorBg: {
      kind: "var",
      cssVar: "--nav-indicator-bg",
      modeScoped: true,
      valueType: "color",
    },
    indicatorFg: {
      kind: "var",
      cssVar: "--nav-indicator-fg",
      modeScoped: true,
      valueType: "color",
    },
    trackBg: {
      kind: "var",
      cssVar: "--nav-track-bg",
      modeScoped: true,
      valueType: "color",
    },
    shadow: {
      kind: "var",
      cssVar: "--nav-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
  },
  shell: {
    bg: {
      kind: "var",
      cssVar: "--shell-bg",
      modeScoped: true,
      valueType: "color",
    },
    fg: {
      kind: "var",
      cssVar: "--shell-fg",
      modeScoped: true,
      valueType: "color",
    },
    borderColor: {
      kind: "var",
      cssVar: "--shell-border-color",
      modeScoped: true,
      valueType: "color",
    },
    dividerWidth: {
      kind: "var",
      cssVar: "--shell-divider-width",
      modeScoped: false,
      valueType: "dimension",
    },
    radius: {
      kind: "var",
      cssVar: "--shell-radius",
      modeScoped: false,
      valueType: "dimension",
    },
  },
  data: {
    radius: {
      kind: "var",
      cssVar: "--data-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    borderColor: {
      kind: "var",
      cssVar: "--data-border-color",
      modeScoped: true,
      valueType: "color",
    },
    headerBg: {
      kind: "var",
      cssVar: "--data-header-bg",
      modeScoped: true,
      valueType: "color",
    },
    rowHoverBg: {
      kind: "var",
      cssVar: "--data-row-hover-bg",
      modeScoped: true,
      valueType: "color",
    },
    cellPadY: {
      kind: "var",
      cssVar: "--data-cell-pad-y",
      modeScoped: false,
      valueType: "dimension",
    },
    codeBg: {
      kind: "var",
      cssVar: "--data-code-bg",
      modeScoped: true,
      valueType: "color",
    },
  },
  badges: {
    radius: {
      kind: "var",
      cssVar: "--badge-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--badge-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    fontWeight: {
      kind: "var",
      cssVar: "--badge-font-weight",
      modeScoped: false,
      valueType: "fontWeight",
    },
    shadow: {
      kind: "var",
      cssVar: "--badge-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
  },
  feedback: {
    radius: {
      kind: "var",
      cssVar: "--feedback-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    bg: {
      kind: "var",
      cssVar: "--feedback-bg",
      modeScoped: true,
      valueType: "color",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--feedback-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    trackBg: {
      kind: "var",
      cssVar: "--feedback-track-bg",
      modeScoped: true,
      valueType: "color",
    },
    trackRadius: {
      kind: "var",
      cssVar: "--feedback-track-radius",
      modeScoped: false,
      valueType: "dimension",
    },
  },
  conversation: {
    bubbleRadius: {
      kind: "var",
      cssVar: "--conversation-bubble-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    attachmentRadius: {
      kind: "var",
      cssVar: "--conversation-attachment-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    traceBg: {
      kind: "var",
      cssVar: "--conversation-trace-bg",
      modeScoped: true,
      valueType: "color",
    },
    borderColor: {
      kind: "var",
      cssVar: "--conversation-border-color",
      modeScoped: true,
      valueType: "color",
    },
    shadow: {
      kind: "var",
      cssVar: "--conversation-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
  },
} as const

/** Metadata describing one Component Family and its vendored UI components. */
export interface ComponentFamilyDefinition {
  /** Canonical family identifier. */
  readonly id: ComponentFamilyId
  /** Human-readable family label. */
  readonly label: string
  /** Vendored component filenames (without `.tsx`) belonging to this family. */
  readonly components: readonly string[]
  /** Primary `data-slot` attributes belonging to this family. */
  readonly slots: readonly string[]
}

/**
 * Complete registry of all 10 Component Families mapping all 62 visual
 * vendored UI components in `packages/ui/src/components/`.
 */
export const COMPONENT_FAMILIES: Readonly<
  Record<ComponentFamilyId, ComponentFamilyDefinition>
> = {
  cards: {
    id: "cards",
    label: "Cards & Containers",
    components: [
      "card",
      "accordion",
      "collapsible",
      "carousel",
      "empty",
      "item",
      "aspect-ratio",
    ],
    slots: [
      "card",
      "card-surface",
      "card-header",
      "card-title",
      "card-description",
      "card-action",
      "card-content",
      "card-footer",
      "accordion",
      "accordion-item",
      "accordion-trigger",
      "accordion-trigger-icon",
      "accordion-content",
      "collapsible",
      "collapsible-trigger",
      "collapsible-content",
      "carousel",
      "carousel-content",
      "carousel-item",
      "carousel-previous",
      "carousel-next",
      "empty",
      "empty-header",
      "empty-icon",
      "empty-title",
      "empty-description",
      "empty-content",
      "item",
      "item-group",
      "item-separator",
      "item-media",
      "item-content",
      "item-title",
      "item-description",
      "item-actions",
      "item-header",
      "item-footer",
      "aspect-ratio",
    ],
  },
  buttons: {
    id: "buttons",
    label: "Buttons & Toggles",
    components: ["button", "button-group", "toggle", "toggle-group"],
    slots: [
      "button",
      "button-group",
      "button-group-text",
      "button-group-separator",
      "toggle",
      "toggle-group",
      "toggle-group-item",
    ],
  },
  fields: {
    id: "fields",
    label: "Form Fields & Inputs",
    components: [
      "input",
      "textarea",
      "select",
      "native-select",
      "combobox",
      "input-group",
      "input-otp",
      "checkbox",
      "radio-group",
      "switch",
      "slider",
      "label",
      "field",
    ],
    slots: [
      "input",
      "textarea",
      "select-group",
      "select-value",
      "select-trigger",
      "native-select-wrapper",
      "native-select",
      "native-select-icon",
      "native-select-option",
      "native-select-optgroup",
      "combobox-value",
      "combobox-trigger",
      "combobox-clear",
      "combobox-chips",
      "combobox-chip",
      "combobox-chip-remove",
      "combobox-chip-input",
      "input-group",
      "input-group-addon",
      "input-group-control",
      "input-group-button",
      "input-otp",
      "input-otp-group",
      "input-otp-slot",
      "input-otp-separator",
      "checkbox",
      "checkbox-indicator",
      "radio-group",
      "radio-group-item",
      "radio-group-indicator",
      "switch",
      "switch-thumb",
      "slider",
      "slider-track",
      "slider-range",
      "slider-thumb",
      "label",
      "field-set",
      "field-legend",
      "field-group",
      "field",
      "field-content",
      "field-label",
      "field-description",
      "field-separator",
      "field-separator-content",
      "field-error",
    ],
  },
  overlays: {
    id: "overlays",
    label: "Dialogs, Popovers & Menus",
    components: [
      "dialog",
      "alert-dialog",
      "sheet",
      "drawer",
      "popover",
      "hover-card",
      "tooltip",
      "dropdown-menu",
      "context-menu",
      "command",
      "toast",
    ],
    slots: [
      "dialog",
      "dialog-trigger",
      "dialog-portal",
      "dialog-close",
      "dialog-overlay",
      "dialog-content",
      "dialog-header",
      "dialog-footer",
      "dialog-title",
      "dialog-description",
      "alert-dialog",
      "alert-dialog-trigger",
      "alert-dialog-portal",
      "alert-dialog-overlay",
      "alert-dialog-content",
      "alert-dialog-header",
      "alert-dialog-footer",
      "alert-dialog-media",
      "alert-dialog-title",
      "alert-dialog-description",
      "alert-dialog-action",
      "alert-dialog-cancel",
      "sheet",
      "sheet-trigger",
      "sheet-close",
      "sheet-portal",
      "sheet-overlay",
      "sheet-content",
      "sheet-header",
      "sheet-footer",
      "sheet-title",
      "sheet-description",
      "drawer",
      "drawer-trigger",
      "drawer-portal",
      "drawer-close",
      "drawer-overlay",
      "drawer-swipe-handle",
      "drawer-viewport",
      "drawer-popup",
      "drawer-content",
      "drawer-header",
      "drawer-footer",
      "drawer-title",
      "drawer-description",
      "popover",
      "popover-trigger",
      "popover-content",
      "popover-header",
      "popover-title",
      "popover-description",
      "hover-card",
      "hover-card-trigger",
      "hover-card-portal",
      "hover-card-content",
      "tooltip-provider",
      "tooltip",
      "tooltip-trigger",
      "tooltip-content",
      "dropdown-menu",
      "dropdown-menu-portal",
      "dropdown-menu-trigger",
      "dropdown-menu-content",
      "dropdown-menu-group",
      "dropdown-menu-label",
      "dropdown-menu-item",
      "dropdown-menu-sub",
      "dropdown-menu-sub-trigger",
      "dropdown-menu-sub-content",
      "dropdown-menu-checkbox-item",
      "dropdown-menu-checkbox-item-indicator",
      "dropdown-menu-radio-group",
      "dropdown-menu-radio-item",
      "dropdown-menu-radio-item-indicator",
      "dropdown-menu-separator",
      "dropdown-menu-shortcut",
      "context-menu",
      "context-menu-portal",
      "context-menu-trigger",
      "context-menu-content",
      "context-menu-group",
      "context-menu-label",
      "context-menu-item",
      "context-menu-sub",
      "context-menu-sub-trigger",
      "context-menu-sub-content",
      "context-menu-checkbox-item",
      "context-menu-radio-group",
      "context-menu-radio-item",
      "context-menu-separator",
      "context-menu-shortcut",
      "command",
      "command-input-wrapper",
      "command-input",
      "command-list",
      "command-empty",
      "command-group",
      "command-separator",
      "command-item",
      "command-shortcut",
      "toast-portal",
      "toast-viewport",
      "toast",
      "toast-content",
      "toast-title",
      "toast-description",
      "toast-action",
      "toast-close",
      "toast-icon",
      // Cross-family floating popup slots (Law 2 / CSS Bridge contract).
      "select-content",
      "select-label",
      "select-item",
      "select-separator",
      "select-scroll-up-button",
      "select-scroll-down-button",
      "combobox-content",
      "combobox-list",
      "combobox-item",
      "combobox-group",
      "combobox-label",
      "combobox-collection",
      "combobox-empty",
      "combobox-separator",
      "menubar-portal",
      "menubar-content",
      "menubar-item",
      "menubar-checkbox-item",
      "menubar-radio-group",
      "menubar-radio-item",
      "menubar-label",
      "menubar-separator",
      "menubar-shortcut",
      "menubar-sub",
      "menubar-sub-trigger",
      "menubar-sub-content",
      "navigation-menu-content",
    ],
  },
  navigation: {
    id: "navigation",
    label: "Navigation & Tabs",
    components: [
      "tabs",
      "breadcrumb",
      "navigation-menu",
      "menubar",
      "pagination",
    ],
    slots: [
      "tabs",
      "tabs-list",
      "tabs-trigger",
      "tabs-content",
      "breadcrumb",
      "breadcrumb-list",
      "breadcrumb-item",
      "breadcrumb-link",
      "breadcrumb-page",
      "breadcrumb-separator",
      "breadcrumb-ellipsis",
      "navigation-menu",
      "navigation-menu-list",
      "navigation-menu-item",
      "navigation-menu-trigger",
      "navigation-menu-link",
      "navigation-menu-indicator",
      "menubar",
      "menubar-menu",
      "menubar-group",
      "menubar-trigger",
      "pagination",
      "pagination-content",
      "pagination-item",
      "pagination-link",
      "pagination-ellipsis",
    ],
  },
  shell: {
    id: "shell",
    label: "App Shell & Chrome",
    components: ["sidebar", "resizable", "scroll-area", "separator"],
    slots: [
      "sidebar-wrapper",
      "sidebar",
      "sidebar-gap",
      "sidebar-container",
      "sidebar-inner",
      "sidebar-trigger",
      "sidebar-rail",
      "sidebar-inset",
      "sidebar-input",
      "sidebar-header",
      "sidebar-footer",
      "sidebar-separator",
      "sidebar-content",
      "sidebar-group",
      "sidebar-group-label",
      "sidebar-group-action",
      "sidebar-group-content",
      "sidebar-menu",
      "sidebar-menu-item",
      "sidebar-menu-button",
      "sidebar-menu-action",
      "sidebar-menu-badge",
      "sidebar-menu-skeleton",
      "sidebar-menu-sub",
      "sidebar-menu-sub-item",
      "sidebar-menu-sub-button",
      "resizable-panel-group",
      "resizable-panel",
      "resizable-handle",
      "scroll-area",
      "scroll-area-viewport",
      "scroll-area-scrollbar",
      "scroll-area-thumb",
      "separator",
    ],
  },
  data: {
    id: "data",
    label: "Data & Code",
    components: ["table", "chart", "calendar", "code-block"],
    slots: [
      "table-container",
      "table",
      "table-header",
      "table-body",
      "table-footer",
      "table-row",
      "table-head",
      "table-cell",
      "table-caption",
      "chart",
      "calendar",
      "code-block",
      "code-block-header",
      "code-block-title",
      "code-block-actions",
      "code-block-copy-button",
      "code-block-content",
      "code-block-code",
      "code-block-line",
      "code-block-line-content",
      "code-block-footer",
    ],
  },
  badges: {
    id: "badges",
    label: "Badges & Indicators",
    components: ["badge", "avatar", "kbd", "marker"],
    slots: [
      "badge",
      "avatar",
      "avatar-image",
      "avatar-fallback",
      "avatar-badge",
      "avatar-group",
      "avatar-group-count",
      "kbd",
      "kbd-group",
      "marker",
      "marker-icon",
      "marker-content",
    ],
  },
  feedback: {
    id: "feedback",
    label: "Alerts & Loading",
    components: ["alert", "progress", "skeleton", "spinner"],
    slots: [
      "alert",
      "alert-title",
      "alert-description",
      "alert-action",
      "progress",
      "progress-track",
      "progress-indicator",
      "progress-label",
      "progress-value",
      "skeleton",
      "spinner",
    ],
  },
  conversation: {
    id: "conversation",
    label: "AI & Messaging",
    components: [
      "message",
      "message-scroller",
      "bubble",
      "attachment",
      "trace",
      "questionnaire",
    ],
    slots: [
      "message-group",
      "message",
      "message-avatar",
      "message-content",
      "message-header",
      "message-footer",
      "message-scroller",
      "message-scroller-viewport",
      "message-scroller-content",
      "message-scroller-item",
      "message-scroller-button",
      "bubble-group",
      "bubble",
      "bubble-content",
      "bubble-reactions",
      "attachment",
      "attachment-trigger",
      "attachment-media",
      "attachment-content",
      "attachment-title",
      "attachment-description",
      "attachment-actions",
      "attachment-action",
      "attachment-group",
      "trace",
      "trace-line",
      "trace-icon",
      "trace-title",
      "trace-description",
      "trace-collapsible",
      "trace-collapsible-trigger",
      "trace-collapsible-content",
      "trace-collapsible-content-inner",
      "questionnaire",
      "questionnaire-progress",
      "questionnaire-item",
      "questionnaire-title",
      "questionnaire-description",
      "questionnaire-choices",
      "questionnaire-choice",
      "questionnaire-choice-input",
      "questionnaire-choice-indicator",
      "questionnaire-choice-indicator-dot",
      "questionnaire-choice-indicator-check",
      "questionnaire-choice-label",
      "questionnaire-choice-shortcut",
      "questionnaire-choice-description",
      "questionnaire-input-wrapper",
      "questionnaire-input",
      "questionnaire-error",
      "questionnaire-actions",
      "questionnaire-previous",
      "questionnaire-skip",
      "questionnaire-next",
      "questionnaire-submit",
    ],
  },
}

/**
 * Built-once O(1) lookup map from a vendored `data-slot` value to its
 * owning `ComponentFamilyId` (including cross-family floating popup slots).
 */
export const DATA_SLOT_TO_FAMILY: ReadonlyMap<string, ComponentFamilyId> =
  /* @__PURE__ */ new Map(
    COMPONENT_FAMILY_IDS.flatMap((id) =>
      COMPONENT_FAMILIES[id].slots.map((slot) => [slot, id] as const)
    )
  )

/**
 * Custom property prefixes reserved for derived surface, geometry, motion,
 * focus, and Component Family tokens (Host extra colours may not reuse them).
 */
export const RESERVED_DERIVED_TOKEN_PREFIXES = [
  "surface-",
  "ui-",
  "frame-",
  "segment-",
  "border-width",
  "hairline-",
  "inset-shadow-",
  "material-",
  "default-transition-",
  "duration-",
  "focus-ring-",
  "icon-stroke-",
  "font-weight-",
  "card-",
  "button-",
  "field-",
  "overlay-",
  "nav-",
  "shell-",
  "data-",
  "badge-",
  "feedback-",
  "conversation-",
] as const
