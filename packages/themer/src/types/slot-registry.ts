// Single types-layer Slot-Capability Registry unifying all 10 Component
// Families, all 17 curated Class A Tier 3 Component Overrides, all 387 mapped
// vendored `data-slot` hooks plus Local Primitive `card-surface` and
// `data-frame="section"` / `data-frame-part`, static O(1) Inspector lookup
// maps, and all 42 auto-derived reserved token prefixes.
//
// Contract:
// - Imports ONLY types from `./design-axes` (ADR 0003 `types` layer; acyclic).
// - Tier 2 colliding prefixes use plural naming (`--cards-*`, `--buttons-*`,
//   `--fields-*`, `--overlays-*`, `--badges-*`), freeing singular prefixes
//   exclusively for the 17 curated Tier 3 primitives with zero collision
//   against stock shadcn or Base UI internal variables.
// - Untouched Component Families and untouched Component Overrides emit zero
//   scoped CSS custom properties.
// - Cross-family vendored components (`select`, `combobox`, `menubar`,
//   `navigation-menu`) route inline triggers to `fields`/`navigation` and
//   portalled popups to `overlays`.
// - Every exported type, interface, and member carries TSDoc so public API
//   documentation checks (`public-api-docs.test.ts`) stay green.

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
 * A scoped Family or Component Override value for colour or shadow tokens:
 * either a single mode-shared CSS string or an object specifying light and/or
 * dark values.
 */
export type ModeScopedValue =
  | string
  | {
      /** Override value applied in light Color mode. */
      light?: string
      /** Override value applied in dark Color mode. */
      dark?: string
    }

// --- Tier 2 Component Family Overrides (pluralized colliding prefixes) -------

/** Sparse Tier 2 overrides scoped to the `cards` Component Family. */
export interface CardsFamilyOverrides {
  /** Cards family surface background (`--cards-bg`). */
  bg?: ModeScopedValue
  /** Cards family foreground colour (`--cards-fg`). */
  fg?: ModeScopedValue
  /** Cards family outer corner radius (`--cards-radius`). */
  radius?: string
  /** Cards family inner slot radius (`--cards-inner-radius`). */
  innerRadius?: string
  /** Cards family border colour (`--cards-border-color`). */
  borderColor?: ModeScopedValue
  /** Cards family border stroke width (`--cards-border-width`). */
  borderWidth?: string
  /** Cards family elevation shadow (`--cards-shadow`). */
  shadow?: ModeScopedValue
  /** Cards family framing padding (`--cards-pad`). */
  pad?: string
  /** Scoped Container Framing override (`data-ui-families` `cards-framing*` tokens). */
  framing?: ContainerFraming
}

/** Sparse Tier 2 overrides scoped to the `buttons` Component Family. */
export interface ButtonsFamilyOverrides {
  /** Buttons family corner radius (`--buttons-radius`). */
  radius?: string
  /** Buttons family border stroke width (`--buttons-border-width`). */
  borderWidth?: string
  /** Buttons family elevation shadow (`--buttons-shadow`). */
  shadow?: ModeScopedValue
  /** Buttons family label font weight (`--buttons-font-weight`). */
  fontWeight?: string
  /** Buttons family control height (`--buttons-height`). */
  height?: string
  /** Buttons family horizontal padding (`--buttons-pad-x`). */
  padX?: string
  /** Scoped Control Bevel override (`data-ui-families` `buttons-bevel*` tokens). */
  bevel?: ControlBevel
}

/** Sparse Tier 2 overrides scoped to the `fields` Component Family. */
export interface FieldsFamilyOverrides {
  /** Fields family background fill (`--fields-bg`). */
  bg?: ModeScopedValue
  /** Fields family border colour (`--fields-border-color`). */
  borderColor?: ModeScopedValue
  /** Fields family border stroke width (`--fields-border-width`). */
  borderWidth?: string
  /** Fields family corner radius (`--fields-radius`). */
  radius?: string
  /** Fields family shadow (`--fields-shadow`). */
  shadow?: ModeScopedValue
  /** Fields family control height (`--fields-height`). */
  height?: string
  /** Fields family focus ring colour (`--fields-ring-color`). */
  ringColor?: ModeScopedValue
}

/** Sparse Tier 2 overrides scoped to the `overlays` Component Family. */
export interface OverlaysFamilyOverrides {
  /** Overlays family background (`--overlays-bg`). */
  bg?: ModeScopedValue
  /** Overlays family foreground colour (`--overlays-fg`). */
  fg?: ModeScopedValue
  /** Overlays family corner radius (`--overlays-radius`). */
  radius?: string
  /** Overlays family border colour (`--overlays-border-color`). */
  borderColor?: ModeScopedValue
  /** Overlays family border stroke width (`--overlays-border-width`). */
  borderWidth?: string
  /** Overlays family shadow (`--overlays-shadow`). */
  shadow?: ModeScopedValue
  /** Overlays family backdrop blur (`--overlays-blur`). */
  blur?: string
  /** Scoped Material override (`data-ui-families` `overlays-material*` tokens). */
  material?: Material
}

/** Sparse Tier 2 overrides scoped to the `navigation` Component Family. */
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

/** Sparse Tier 2 overrides scoped to the `shell` Component Family. */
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

/** Sparse Tier 2 overrides scoped to the `data` Component Family. */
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

/** Sparse Tier 2 overrides scoped to the `badges` Component Family. */
export interface BadgesFamilyOverrides {
  /** Badges family corner radius (`--badges-radius`). */
  radius?: string
  /** Badges family border stroke width (`--badges-border-width`). */
  borderWidth?: string
  /** Badges family font weight (`--badges-font-weight`). */
  fontWeight?: string
  /** Badges family elevation shadow (`--badges-shadow`). */
  shadow?: ModeScopedValue
}

/** Sparse Tier 2 overrides scoped to the `feedback` Component Family. */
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

/** Sparse Tier 2 overrides scoped to the `conversation` Component Family. */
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
 * Sparse Tier 2 Family Overrides map on a Theme: only families with active
 * overrides appear here, and untouched families emit zero scoped CSS variables.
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

/** Semantic value type for a CSS-variable Family or Component Override descriptor. */
export type FamilyOverrideValueType =
  "color" | "dimension" | "shadow" | "fontWeight"

/** Schema descriptor mapping one Family Override key to a CSS variable or attribute. */
export type FamilyOverrideDescriptor =
  | {
      /** Descriptor variant targeting a scoped CSS custom property. */
      readonly kind: "var"
      /** Scoped CSS custom property name (e.g. `"--cards-radius"`). */
      readonly cssVar: string
      /** Whether the value can vary between light and dark Color modes. */
      readonly modeScoped: boolean
      /** Canonical value type shared by CSS/Registry/DTCG generators and CSS import. */
      readonly valueType: FamilyOverrideValueType
    }
  | {
      /** Descriptor variant targeting an axis-scoped token inside `data-ui-families`. */
      readonly kind: "attr"
      /** Consolidated root `data-ui-families` attribute written onto `<html>`. */
      readonly attr: "data-ui-families"
      /** Axis-scoped sentinel and token prefix inside `data-ui-families`. */
      readonly familyTokenPrefix:
        "cards-framing" | "buttons-bevel" | "overlays-material"
    }

/**
 * Canonical schema mapping every Component Family override key to its scoped
 * plural Tier 2 CSS custom property (with mode-scoping and value-type metadata)
 * or `data-ui-*` attribute.
 */
export const FAMILY_OVERRIDE_SCHEMA: {
  readonly [F in ComponentFamilyId]: Readonly<
    Record<FamilyOverrideKey<F>, FamilyOverrideDescriptor>
  >
} = {
  cards: {
    bg: {
      kind: "var",
      cssVar: "--cards-bg",
      modeScoped: true,
      valueType: "color",
    },
    fg: {
      kind: "var",
      cssVar: "--cards-fg",
      modeScoped: true,
      valueType: "color",
    },
    radius: {
      kind: "var",
      cssVar: "--cards-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    innerRadius: {
      kind: "var",
      cssVar: "--cards-inner-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    borderColor: {
      kind: "var",
      cssVar: "--cards-border-color",
      modeScoped: true,
      valueType: "color",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--cards-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    shadow: {
      kind: "var",
      cssVar: "--cards-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
    pad: {
      kind: "var",
      cssVar: "--cards-pad",
      modeScoped: false,
      valueType: "dimension",
    },
    framing: {
      kind: "attr",
      attr: "data-ui-families",
      familyTokenPrefix: "cards-framing",
    },
  },
  buttons: {
    radius: {
      kind: "var",
      cssVar: "--buttons-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--buttons-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    shadow: {
      kind: "var",
      cssVar: "--buttons-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
    fontWeight: {
      kind: "var",
      cssVar: "--buttons-font-weight",
      modeScoped: false,
      valueType: "fontWeight",
    },
    height: {
      kind: "var",
      cssVar: "--buttons-height",
      modeScoped: false,
      valueType: "dimension",
    },
    padX: {
      kind: "var",
      cssVar: "--buttons-pad-x",
      modeScoped: false,
      valueType: "dimension",
    },
    bevel: {
      kind: "attr",
      attr: "data-ui-families",
      familyTokenPrefix: "buttons-bevel",
    },
  },
  fields: {
    bg: {
      kind: "var",
      cssVar: "--fields-bg",
      modeScoped: true,
      valueType: "color",
    },
    borderColor: {
      kind: "var",
      cssVar: "--fields-border-color",
      modeScoped: true,
      valueType: "color",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--fields-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    radius: {
      kind: "var",
      cssVar: "--fields-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    shadow: {
      kind: "var",
      cssVar: "--fields-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
    height: {
      kind: "var",
      cssVar: "--fields-height",
      modeScoped: false,
      valueType: "dimension",
    },
    ringColor: {
      kind: "var",
      cssVar: "--fields-ring-color",
      modeScoped: true,
      valueType: "color",
    },
  },
  overlays: {
    bg: {
      kind: "var",
      cssVar: "--overlays-bg",
      modeScoped: true,
      valueType: "color",
    },
    fg: {
      kind: "var",
      cssVar: "--overlays-fg",
      modeScoped: true,
      valueType: "color",
    },
    radius: {
      kind: "var",
      cssVar: "--overlays-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    borderColor: {
      kind: "var",
      cssVar: "--overlays-border-color",
      modeScoped: true,
      valueType: "color",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--overlays-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    shadow: {
      kind: "var",
      cssVar: "--overlays-shadow",
      modeScoped: true,
      valueType: "shadow",
    },
    blur: {
      kind: "var",
      cssVar: "--overlays-blur",
      modeScoped: false,
      valueType: "dimension",
    },
    material: {
      kind: "attr",
      attr: "data-ui-families",
      familyTokenPrefix: "overlays-material",
    },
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
      cssVar: "--badges-radius",
      modeScoped: false,
      valueType: "dimension",
    },
    borderWidth: {
      kind: "var",
      cssVar: "--badges-border-width",
      modeScoped: false,
      valueType: "dimension",
    },
    fontWeight: {
      kind: "var",
      cssVar: "--badges-font-weight",
      modeScoped: false,
      valueType: "fontWeight",
    },
    shadow: {
      kind: "var",
      cssVar: "--badges-shadow",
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

// --- Curated 17-Primitive Class A Tier 3 Component Overrides -----------------

/** Ordered list of all 17 curated Class A Tier 3 Component Override identifiers. */
export const COMPONENT_OVERRIDE_IDS = [
  "section",
  "card",
  "button",
  "toggle",
  "input",
  "textarea",
  "select",
  "dialog",
  "sheet",
  "drawer",
  "popover",
  "tabs",
  "sidebar",
  "table",
  "code-block",
  "badge",
  "alert",
] as const

/** Identifier of one of the 17 curated Class A Tier 3 primitives. */
export type ComponentOverrideId = (typeof COMPONENT_OVERRIDE_IDS)[number]

/** Sparse Tier 3 overrides scoped to the `<Section>` Local Primitive (`--section-*`). */
export interface SectionComponentOverrides {
  /** Section background (`--section-bg`). */
  bg?: ModeScopedValue
  /** Section foreground colour (`--section-fg`). */
  fg?: ModeScopedValue
  /** Section outer corner radius (`--section-radius`). */
  radius?: string
  /** Section inner pane corner radius (`--section-inner-radius`). */
  innerRadius?: string
  /** Section border colour (`--section-border-color`). */
  borderColor?: ModeScopedValue
  /** Section border stroke width (`--section-border-width`). */
  borderWidth?: string
  /** Section elevation shadow (`--section-shadow`). */
  shadow?: ModeScopedValue
  /** Section framing padding (`--section-pad`). */
  pad?: string
}

/** Sparse Tier 3 overrides scoped to `<Card>` (`--card-*`, never stock `--card-spacing`). */
export interface CardComponentOverrides {
  /** Card surface background (`--card-bg`). */
  bg?: ModeScopedValue
  /** Card foreground colour (`--card-fg`). */
  fg?: ModeScopedValue
  /** Card outer corner radius (`--card-radius`). */
  radius?: string
  /** Card inner slot corner radius (`--card-inner-radius`). */
  innerRadius?: string
  /** Card border colour (`--card-border-color`). */
  borderColor?: ModeScopedValue
  /** Card border stroke width (`--card-border-width`). */
  borderWidth?: string
  /** Card elevation shadow (`--card-shadow`). */
  shadow?: ModeScopedValue
  /** Card framing padding (`--card-pad`). */
  pad?: string
}

/** Sparse Tier 3 overrides scoped to `<Button>` (`--button-*`). */
export interface ButtonComponentOverrides {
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
}

/** Sparse Tier 3 overrides scoped to `<Toggle>` and `<ToggleGroupItem>` (`--toggle-*`). */
export interface ToggleComponentOverrides {
  /** Toggle corner radius (`--toggle-radius`). */
  radius?: string
  /** Toggle border stroke width (`--toggle-border-width`). */
  borderWidth?: string
  /** Toggle elevation shadow (`--toggle-shadow`). */
  shadow?: ModeScopedValue
  /** Toggle label font weight (`--toggle-font-weight`). */
  fontWeight?: string
  /** Toggle control height (`--toggle-height`). */
  height?: string
  /** Toggle horizontal padding (`--toggle-pad-x`). */
  padX?: string
}

/** Sparse Tier 3 overrides scoped to `<Input>` and `<InputGroup>` (`--input-*`). */
export interface InputComponentOverrides {
  /** Input background fill (`--input-bg`). */
  bg?: ModeScopedValue
  /** Input border colour (`--input-border-color`). */
  borderColor?: ModeScopedValue
  /** Input border stroke width (`--input-border-width`). */
  borderWidth?: string
  /** Input corner radius (`--input-radius`). */
  radius?: string
  /** Input shadow (`--input-shadow`). */
  shadow?: ModeScopedValue
  /** Input control height (`--input-height`). */
  height?: string
  /** Input focus ring colour (`--input-ring-color`). */
  ringColor?: ModeScopedValue
}

/** Sparse Tier 3 overrides scoped to `<Textarea>` (`--textarea-*`). */
export interface TextareaComponentOverrides {
  /** Textarea background fill (`--textarea-bg`). */
  bg?: ModeScopedValue
  /** Textarea border colour (`--textarea-border-color`). */
  borderColor?: ModeScopedValue
  /** Textarea border stroke width (`--textarea-border-width`). */
  borderWidth?: string
  /** Textarea corner radius (`--textarea-radius`). */
  radius?: string
  /** Textarea shadow (`--textarea-shadow`). */
  shadow?: ModeScopedValue
  /** Textarea focus ring colour (`--textarea-ring-color`). */
  ringColor?: ModeScopedValue
}

/** Sparse Tier 3 overrides scoped to inline `<SelectTrigger>` (`--select-*`, popup stays in `overlays`). */
export interface SelectComponentOverrides {
  /** Select trigger background fill (`--select-bg`). */
  bg?: ModeScopedValue
  /** Select trigger border colour (`--select-border-color`). */
  borderColor?: ModeScopedValue
  /** Select trigger border stroke width (`--select-border-width`). */
  borderWidth?: string
  /** Select trigger corner radius (`--select-radius`). */
  radius?: string
  /** Select trigger shadow (`--select-shadow`). */
  shadow?: ModeScopedValue
  /** Select trigger control height (`--select-height`). */
  height?: string
  /** Select trigger focus ring colour (`--select-ring-color`). */
  ringColor?: ModeScopedValue
}

/** Sparse Tier 3 overrides scoped to `<Dialog>` and `<AlertDialog>` (`--dialog-*`). */
export interface DialogComponentOverrides {
  /** Dialog surface background (`--dialog-bg`). */
  bg?: ModeScopedValue
  /** Dialog foreground colour (`--dialog-fg`). */
  fg?: ModeScopedValue
  /** Dialog corner radius (`--dialog-radius`). */
  radius?: string
  /** Dialog border colour (`--dialog-border-color`). */
  borderColor?: ModeScopedValue
  /** Dialog border stroke width (`--dialog-border-width`). */
  borderWidth?: string
  /** Dialog elevation shadow (`--dialog-shadow`). */
  shadow?: ModeScopedValue
  /** Dialog backdrop blur (`--dialog-blur`). */
  blur?: string
}

/** Sparse Tier 3 overrides scoped to `<Sheet>` (`--sheet-*`). */
export interface SheetComponentOverrides {
  /** Sheet surface background (`--sheet-bg`). */
  bg?: ModeScopedValue
  /** Sheet foreground colour (`--sheet-fg`). */
  fg?: ModeScopedValue
  /** Sheet corner radius (`--sheet-radius`). */
  radius?: string
  /** Sheet border colour (`--sheet-border-color`). */
  borderColor?: ModeScopedValue
  /** Sheet border stroke width (`--sheet-border-width`). */
  borderWidth?: string
  /** Sheet elevation shadow (`--sheet-shadow`). */
  shadow?: ModeScopedValue
  /** Sheet backdrop blur (`--sheet-blur`). */
  blur?: string
}

/** Sparse Tier 3 overrides scoped to outer `<Drawer>` popup (`--drawer-*` on `drawer-popup`). */
export interface DrawerComponentOverrides {
  /** Drawer popup surface background (`--drawer-bg`). */
  bg?: ModeScopedValue
  /** Drawer popup foreground colour (`--drawer-fg`). */
  fg?: ModeScopedValue
  /** Drawer popup corner radius (`--drawer-radius`). */
  radius?: string
  /** Drawer popup border colour (`--drawer-border-color`). */
  borderColor?: ModeScopedValue
  /** Drawer popup border stroke width (`--drawer-border-width`). */
  borderWidth?: string
  /** Drawer popup elevation shadow (`--drawer-shadow`). */
  shadow?: ModeScopedValue
  /** Drawer popup backdrop blur (`--drawer-blur`). */
  blur?: string
}

/** Sparse Tier 3 overrides scoped to `<Popover>` (`--popover-*`). */
export interface PopoverComponentOverrides {
  /** Popover surface background (`--popover-bg`). */
  bg?: ModeScopedValue
  /** Popover foreground colour (`--popover-fg`). */
  fg?: ModeScopedValue
  /** Popover corner radius (`--popover-radius`). */
  radius?: string
  /** Popover border colour (`--popover-border-color`). */
  borderColor?: ModeScopedValue
  /** Popover border stroke width (`--popover-border-width`). */
  borderWidth?: string
  /** Popover elevation shadow (`--popover-shadow`). */
  shadow?: ModeScopedValue
  /** Popover backdrop blur (`--popover-blur`). */
  blur?: string
}

/** Sparse Tier 3 overrides scoped to `<Tabs>` (`--tabs-*`). */
export interface TabsComponentOverrides {
  /** Tabs list and trigger corner radius (`--tabs-radius`). */
  radius?: string
  /** Active tab indicator background (`--tabs-indicator-bg`). */
  indicatorBg?: ModeScopedValue
  /** Active tab indicator foreground colour (`--tabs-indicator-fg`). */
  indicatorFg?: ModeScopedValue
  /** Tabs list track background (`--tabs-track-bg`). */
  trackBg?: ModeScopedValue
  /** Active tab indicator shadow (`--tabs-shadow`). */
  shadow?: ModeScopedValue
}

/** Sparse Tier 3 overrides scoped to `<Sidebar>` (`--sidebar-*`, never colliding with built-in `--sidebar`). */
export interface SidebarComponentOverrides {
  /** Sidebar inner surface background (`--sidebar-bg`). */
  bg?: ModeScopedValue
  /** Sidebar inner foreground colour (`--sidebar-fg`). */
  fg?: ModeScopedValue
  /** Sidebar border colour (`--sidebar-border-color`). */
  borderColor?: ModeScopedValue
  /** Sidebar floating/inset corner radius (`--sidebar-radius`). */
  radius?: string
}

/** Sparse Tier 3 overrides scoped to `<Table>` (`--table-*`). */
export interface TableComponentOverrides {
  /** Table container corner radius (`--table-radius`). */
  radius?: string
  /** Table border colour (`--table-border-color`). */
  borderColor?: ModeScopedValue
  /** Table header surface background (`--table-header-bg`). */
  headerBg?: ModeScopedValue
  /** Table row hover background (`--table-row-hover-bg`). */
  rowHoverBg?: ModeScopedValue
  /** Table cell vertical padding (`--table-cell-pad-y`). */
  cellPadY?: string
}

/** Sparse Tier 3 overrides scoped to `<CodeBlock>` (`--code-block-*`). */
export interface CodeBlockComponentOverrides {
  /** Code block corner radius (`--code-block-radius`). */
  radius?: string
  /** Code block border colour (`--code-block-border-color`). */
  borderColor?: ModeScopedValue
  /** Code block surface background (`--code-block-bg`). */
  bg?: ModeScopedValue
}

/** Sparse Tier 3 overrides scoped to `<Badge>` (`--badge-*`). */
export interface BadgeComponentOverrides {
  /** Badge corner radius (`--badge-radius`). */
  radius?: string
  /** Badge border stroke width (`--badge-border-width`). */
  borderWidth?: string
  /** Badge label font weight (`--badge-font-weight`). */
  fontWeight?: string
  /** Badge elevation shadow (`--badge-shadow`). */
  shadow?: ModeScopedValue
}

/** Sparse Tier 3 overrides scoped to `<Alert>` (`--alert-*`). */
export interface AlertComponentOverrides {
  /** Alert container corner radius (`--alert-radius`). */
  radius?: string
  /** Alert surface background (`--alert-bg`). */
  bg?: ModeScopedValue
  /** Alert border stroke width (`--alert-border-width`). */
  borderWidth?: string
}

/** Concrete per-component Tier 3 override record keyed by `ComponentOverrideId`. */
export interface ComponentOverrideMap {
  /** Section Local Primitive overrides. */
  section: SectionComponentOverrides
  /** Card component overrides. */
  card: CardComponentOverrides
  /** Button component overrides. */
  button: ButtonComponentOverrides
  /** Toggle component overrides. */
  toggle: ToggleComponentOverrides
  /** Input component overrides. */
  input: InputComponentOverrides
  /** Textarea component overrides. */
  textarea: TextareaComponentOverrides
  /** Select trigger component overrides. */
  select: SelectComponentOverrides
  /** Dialog component overrides. */
  dialog: DialogComponentOverrides
  /** Sheet component overrides. */
  sheet: SheetComponentOverrides
  /** Drawer outer popup overrides. */
  drawer: DrawerComponentOverrides
  /** Popover component overrides. */
  popover: PopoverComponentOverrides
  /** Tabs component overrides. */
  tabs: TabsComponentOverrides
  /** Sidebar component overrides. */
  sidebar: SidebarComponentOverrides
  /** Table component overrides. */
  table: TableComponentOverrides
  /** Code Block component overrides. */
  "code-block": CodeBlockComponentOverrides
  /** Badge component overrides. */
  badge: BadgeComponentOverrides
  /** Alert component overrides. */
  alert: AlertComponentOverrides
}

/**
 * Sparse Tier 3 Component Overrides map on a Theme: only curated primitives
 * with active overrides appear here, and untouched components emit zero scoped
 * CSS variables.
 */
export type ThemeComponentOverrides = {
  [C in ComponentOverrideId]?: ComponentOverrideMap[C]
}

/** Override property keys allowed for curated Tier 3 primitive `C`. */
export type ComponentOverrideKey<C extends ComponentOverrideId> =
  keyof ComponentOverrideMap[C] & string

/** Override value type for property `K` on curated Tier 3 primitive `C`. */
export type ComponentOverrideValue<
  C extends ComponentOverrideId,
  K extends ComponentOverrideKey<C>,
> = ComponentOverrideMap[C][K]

/** Schema descriptor for one curated Tier 3 continuous CSS custom property. */
export interface ComponentOverrideTokenDescriptor {
  /** Always `"var"` — Tier 3 overrides are strictly Class A continuous tokens. */
  readonly kind: "var"
  /** Scoped singular CSS custom property name (e.g. `"--card-pad"`). */
  readonly cssVar: string
  /** Whether the value can vary between light and dark Color modes. */
  readonly modeScoped: boolean
  /** Canonical value type shared by CSS/Registry/DTCG generators and CSS import. */
  readonly valueType: FamilyOverrideValueType
  /** Tier 2 Component Family CSS variable that this Tier 3 token falls back to. */
  readonly familyFallbackVar: string
}

/** Metadata and token schema for one curated Class A Tier 3 primitive. */
export interface ComponentOverrideSpec<
  C extends ComponentOverrideId = ComponentOverrideId,
> {
  /** Canonical Tier 3 primitive identifier. */
  readonly id: C
  /** Human-readable primitive label. */
  readonly label: string
  /** Owning Component Family identifier. */
  readonly family: ComponentFamilyId
  /** Singular CSS custom-property prefix without `--` (e.g. `"drawer-"`). */
  readonly prefix: string
  /** Whether this primitive comes from vendored `packages/ui` or a Local Primitive. */
  readonly source: "vendored" | "local-primitive"
  /** Exact `data-slot` (or `data-frame`) bridge hooks bound to this primitive. */
  readonly bridgeSlots: readonly string[]
  /** Bridge-wired continuous token descriptors for this primitive. */
  readonly tokens: Readonly<
    Record<ComponentOverrideKey<C>, ComponentOverrideTokenDescriptor>
  >
}

function makeOverlayTokens(
  prefix: string
): Readonly<
  Record<keyof DialogComponentOverrides, ComponentOverrideTokenDescriptor>
> {
  return {
    bg: {
      kind: "var",
      cssVar: `--${prefix}bg`,
      modeScoped: true,
      valueType: "color",
      familyFallbackVar: "--overlays-bg",
    },
    fg: {
      kind: "var",
      cssVar: `--${prefix}fg`,
      modeScoped: true,
      valueType: "color",
      familyFallbackVar: "--overlays-fg",
    },
    radius: {
      kind: "var",
      cssVar: `--${prefix}radius`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--overlays-radius",
    },
    borderColor: {
      kind: "var",
      cssVar: `--${prefix}border-color`,
      modeScoped: true,
      valueType: "color",
      familyFallbackVar: "--overlays-border-color",
    },
    borderWidth: {
      kind: "var",
      cssVar: `--${prefix}border-width`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--overlays-border-width",
    },
    shadow: {
      kind: "var",
      cssVar: `--${prefix}shadow`,
      modeScoped: true,
      valueType: "shadow",
      familyFallbackVar: "--overlays-shadow",
    },
    blur: {
      kind: "var",
      cssVar: `--${prefix}blur`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--overlays-blur",
    },
  }
}

function makeCardTokens(
  prefix: string
): Readonly<
  Record<keyof CardComponentOverrides, ComponentOverrideTokenDescriptor>
> {
  return {
    bg: {
      kind: "var",
      cssVar: `--${prefix}bg`,
      modeScoped: true,
      valueType: "color",
      familyFallbackVar: "--cards-bg",
    },
    fg: {
      kind: "var",
      cssVar: `--${prefix}fg`,
      modeScoped: true,
      valueType: "color",
      familyFallbackVar: "--cards-fg",
    },
    radius: {
      kind: "var",
      cssVar: `--${prefix}radius`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--cards-radius",
    },
    innerRadius: {
      kind: "var",
      cssVar: `--${prefix}inner-radius`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--cards-inner-radius",
    },
    borderColor: {
      kind: "var",
      cssVar: `--${prefix}border-color`,
      modeScoped: true,
      valueType: "color",
      familyFallbackVar: "--cards-border-color",
    },
    borderWidth: {
      kind: "var",
      cssVar: `--${prefix}border-width`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--cards-border-width",
    },
    shadow: {
      kind: "var",
      cssVar: `--${prefix}shadow`,
      modeScoped: true,
      valueType: "shadow",
      familyFallbackVar: "--cards-shadow",
    },
    pad: {
      kind: "var",
      cssVar: `--${prefix}pad`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--cards-pad",
    },
  }
}

function makeButtonTokens(
  prefix: string
): Readonly<
  Record<keyof ButtonComponentOverrides, ComponentOverrideTokenDescriptor>
> {
  return {
    radius: {
      kind: "var",
      cssVar: `--${prefix}radius`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--buttons-radius",
    },
    borderWidth: {
      kind: "var",
      cssVar: `--${prefix}border-width`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--buttons-border-width",
    },
    shadow: {
      kind: "var",
      cssVar: `--${prefix}shadow`,
      modeScoped: true,
      valueType: "shadow",
      familyFallbackVar: "--buttons-shadow",
    },
    fontWeight: {
      kind: "var",
      cssVar: `--${prefix}font-weight`,
      modeScoped: false,
      valueType: "fontWeight",
      familyFallbackVar: "--buttons-font-weight",
    },
    height: {
      kind: "var",
      cssVar: `--${prefix}height`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--buttons-height",
    },
    padX: {
      kind: "var",
      cssVar: `--${prefix}pad-x`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--buttons-pad-x",
    },
  }
}

function makeFieldTokens(
  prefix: string
): Readonly<
  Record<keyof InputComponentOverrides, ComponentOverrideTokenDescriptor>
> {
  return {
    bg: {
      kind: "var",
      cssVar: `--${prefix}bg`,
      modeScoped: true,
      valueType: "color",
      familyFallbackVar: "--fields-bg",
    },
    borderColor: {
      kind: "var",
      cssVar: `--${prefix}border-color`,
      modeScoped: true,
      valueType: "color",
      familyFallbackVar: "--fields-border-color",
    },
    borderWidth: {
      kind: "var",
      cssVar: `--${prefix}border-width`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--fields-border-width",
    },
    radius: {
      kind: "var",
      cssVar: `--${prefix}radius`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--fields-radius",
    },
    shadow: {
      kind: "var",
      cssVar: `--${prefix}shadow`,
      modeScoped: true,
      valueType: "shadow",
      familyFallbackVar: "--fields-shadow",
    },
    height: {
      kind: "var",
      cssVar: `--${prefix}height`,
      modeScoped: false,
      valueType: "dimension",
      familyFallbackVar: "--fields-height",
    },
    ringColor: {
      kind: "var",
      cssVar: `--${prefix}ring-color`,
      modeScoped: true,
      valueType: "color",
      familyFallbackVar: "--fields-ring-color",
    },
  }
}

/**
 * Curated registry of all 17 Class A Tier 3 Component Override primitives,
 * each backed by live CSS Bridge hooks (`0` dead controls).
 */
export const COMPONENT_OVERRIDE_REGISTRY: {
  readonly [C in ComponentOverrideId]: ComponentOverrideSpec<C>
} = {
  section: {
    id: "section",
    label: "Section",
    family: "cards",
    prefix: "section-",
    source: "local-primitive",
    bridgeSlots: ["section"],
    tokens: /* @__PURE__ */ makeCardTokens("section-"),
  },
  card: {
    id: "card",
    label: "Card",
    family: "cards",
    prefix: "card-",
    source: "vendored",
    bridgeSlots: ["card", "card-surface"],
    tokens: /* @__PURE__ */ makeCardTokens("card-"),
  },
  button: {
    id: "button",
    label: "Button",
    family: "buttons",
    prefix: "button-",
    source: "vendored",
    bridgeSlots: ["button"],
    tokens: /* @__PURE__ */ makeButtonTokens("button-"),
  },
  toggle: {
    id: "toggle",
    label: "Toggle",
    family: "buttons",
    prefix: "toggle-",
    source: "vendored",
    bridgeSlots: ["toggle", "toggle-group-item"],
    tokens: /* @__PURE__ */ makeButtonTokens("toggle-"),
  },
  input: {
    id: "input",
    label: "Input",
    family: "fields",
    prefix: "input-",
    source: "vendored",
    bridgeSlots: ["input", "input-group"],
    tokens: /* @__PURE__ */ makeFieldTokens("input-"),
  },
  textarea: {
    id: "textarea",
    label: "Textarea",
    family: "fields",
    prefix: "textarea-",
    source: "vendored",
    bridgeSlots: ["textarea"],
    tokens: {
      bg: {
        kind: "var",
        cssVar: "--textarea-bg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--fields-bg",
      },
      borderColor: {
        kind: "var",
        cssVar: "--textarea-border-color",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--fields-border-color",
      },
      borderWidth: {
        kind: "var",
        cssVar: "--textarea-border-width",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--fields-border-width",
      },
      radius: {
        kind: "var",
        cssVar: "--textarea-radius",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--fields-radius",
      },
      shadow: {
        kind: "var",
        cssVar: "--textarea-shadow",
        modeScoped: true,
        valueType: "shadow",
        familyFallbackVar: "--fields-shadow",
      },
      ringColor: {
        kind: "var",
        cssVar: "--textarea-ring-color",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--fields-ring-color",
      },
    },
  },
  select: {
    id: "select",
    label: "Select",
    family: "fields",
    prefix: "select-",
    source: "vendored",
    bridgeSlots: ["select-trigger"],
    tokens: /* @__PURE__ */ makeFieldTokens("select-"),
  },
  dialog: {
    id: "dialog",
    label: "Dialog",
    family: "overlays",
    prefix: "dialog-",
    source: "vendored",
    bridgeSlots: ["dialog-content", "alert-dialog-content"],
    tokens: /* @__PURE__ */ makeOverlayTokens("dialog-"),
  },
  sheet: {
    id: "sheet",
    label: "Sheet",
    family: "overlays",
    prefix: "sheet-",
    source: "vendored",
    bridgeSlots: ["sheet-content"],
    tokens: /* @__PURE__ */ makeOverlayTokens("sheet-"),
  },
  drawer: {
    id: "drawer",
    label: "Drawer",
    family: "overlays",
    prefix: "drawer-",
    source: "vendored",
    // Strictly hooks outer drawer-popup, never inner drawer-content.
    bridgeSlots: ["drawer-popup"],
    tokens: /* @__PURE__ */ makeOverlayTokens("drawer-"),
  },
  popover: {
    id: "popover",
    label: "Popover",
    family: "overlays",
    prefix: "popover-",
    source: "vendored",
    bridgeSlots: ["popover-content"],
    tokens: /* @__PURE__ */ makeOverlayTokens("popover-"),
  },
  tabs: {
    id: "tabs",
    label: "Tabs",
    family: "navigation",
    prefix: "tabs-",
    source: "vendored",
    bridgeSlots: ["tabs-list", "tabs-trigger"],
    tokens: {
      radius: {
        kind: "var",
        cssVar: "--tabs-radius",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--nav-radius",
      },
      indicatorBg: {
        kind: "var",
        cssVar: "--tabs-indicator-bg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--nav-indicator-bg",
      },
      indicatorFg: {
        kind: "var",
        cssVar: "--tabs-indicator-fg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--nav-indicator-fg",
      },
      trackBg: {
        kind: "var",
        cssVar: "--tabs-track-bg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--nav-track-bg",
      },
      shadow: {
        kind: "var",
        cssVar: "--tabs-shadow",
        modeScoped: true,
        valueType: "shadow",
        familyFallbackVar: "--nav-shadow",
      },
    },
  },
  sidebar: {
    id: "sidebar",
    label: "Sidebar",
    family: "shell",
    prefix: "sidebar-",
    source: "vendored",
    bridgeSlots: ["sidebar-inner", "sidebar-inset"],
    tokens: {
      bg: {
        kind: "var",
        cssVar: "--sidebar-bg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--shell-bg",
      },
      fg: {
        kind: "var",
        cssVar: "--sidebar-fg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--shell-fg",
      },
      borderColor: {
        kind: "var",
        cssVar: "--sidebar-border-color",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--shell-border-color",
      },
      radius: {
        kind: "var",
        cssVar: "--sidebar-radius",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--shell-radius",
      },
    },
  },
  table: {
    id: "table",
    label: "Table",
    family: "data",
    prefix: "table-",
    source: "vendored",
    bridgeSlots: ["table-container", "table-header", "table-row", "table-cell"],
    tokens: {
      radius: {
        kind: "var",
        cssVar: "--table-radius",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--data-radius",
      },
      borderColor: {
        kind: "var",
        cssVar: "--table-border-color",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--data-border-color",
      },
      headerBg: {
        kind: "var",
        cssVar: "--table-header-bg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--data-header-bg",
      },
      rowHoverBg: {
        kind: "var",
        cssVar: "--table-row-hover-bg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--data-row-hover-bg",
      },
      cellPadY: {
        kind: "var",
        cssVar: "--table-cell-pad-y",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--data-cell-pad-y",
      },
    },
  },
  "code-block": {
    id: "code-block",
    label: "Code Block",
    family: "data",
    prefix: "code-block-",
    source: "vendored",
    bridgeSlots: ["code-block"],
    tokens: {
      radius: {
        kind: "var",
        cssVar: "--code-block-radius",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--data-radius",
      },
      borderColor: {
        kind: "var",
        cssVar: "--code-block-border-color",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--data-border-color",
      },
      bg: {
        kind: "var",
        cssVar: "--code-block-bg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--data-code-bg",
      },
    },
  },
  badge: {
    id: "badge",
    label: "Badge",
    family: "badges",
    prefix: "badge-",
    source: "vendored",
    bridgeSlots: ["badge"],
    tokens: {
      radius: {
        kind: "var",
        cssVar: "--badge-radius",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--badges-radius",
      },
      borderWidth: {
        kind: "var",
        cssVar: "--badge-border-width",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--badges-border-width",
      },
      fontWeight: {
        kind: "var",
        cssVar: "--badge-font-weight",
        modeScoped: false,
        valueType: "fontWeight",
        familyFallbackVar: "--badges-font-weight",
      },
      shadow: {
        kind: "var",
        cssVar: "--badge-shadow",
        modeScoped: true,
        valueType: "shadow",
        familyFallbackVar: "--badges-shadow",
      },
    },
  },
  alert: {
    id: "alert",
    label: "Alert",
    family: "feedback",
    prefix: "alert-",
    source: "vendored",
    bridgeSlots: ["alert"],
    tokens: {
      radius: {
        kind: "var",
        cssVar: "--alert-radius",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--feedback-radius",
      },
      bg: {
        kind: "var",
        cssVar: "--alert-bg",
        modeScoped: true,
        valueType: "color",
        familyFallbackVar: "--feedback-bg",
      },
      borderWidth: {
        kind: "var",
        cssVar: "--alert-border-width",
        modeScoped: false,
        valueType: "dimension",
        familyFallbackVar: "--feedback-border-width",
      },
    },
  },
}

// --- Component Families & Slot-Capability Registry ---------------------------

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
      // Cross-family floating popup slots (select, combobox, menubar, navigation-menu).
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

/** Capability mapping for a single vendored or Local Primitive `data-slot`. */
export interface SlotCapability {
  /** Vendored or Local Primitive `data-slot` value. */
  readonly slot: string
  /** Owning Component Family identifier. */
  readonly family: ComponentFamilyId
  /** Curated Tier 3 Component Override target, or `null` when family-only. */
  readonly component: ComponentOverrideId | null
}

/** Capability mapping for a Local Primitive `data-frame` attribute value. */
export interface FrameAttrCapability {
  /** Namespace 4 `data-frame` attribute value (e.g. `"section"`). */
  readonly frame: string
  /** Owning Component Family identifier. */
  readonly family: ComponentFamilyId
  /** Curated Tier 3 Component Override target, or `null` when family-only. */
  readonly component: ComponentOverrideId | null
  /** Human-readable primitive label. */
  readonly label: string
}

const SLOT_PREFIX_TO_TIER3: readonly (readonly [
  string,
  ComponentFamilyId,
  ComponentOverrideId,
])[] = [
  ["card", "cards", "card"],
  ["button", "buttons", "button"],
  ["toggle", "buttons", "toggle"],
  ["input-group", "fields", "input"],
  ["input", "fields", "input"],
  ["textarea", "fields", "textarea"],
  ["select", "fields", "select"],
  ["dialog", "overlays", "dialog"],
  ["alert-dialog", "overlays", "dialog"],
  ["sheet", "overlays", "sheet"],
  ["drawer", "overlays", "drawer"],
  ["popover", "overlays", "popover"],
  ["tabs", "navigation", "tabs"],
  ["sidebar", "shell", "sidebar"],
  ["table", "data", "table"],
  ["code-block", "data", "code-block"],
  ["badge", "badges", "badge"],
  ["alert", "feedback", "alert"],
]

function resolveTier3ForSlot(
  slot: string,
  family: ComponentFamilyId
): ComponentOverrideId | null {
  // Exact exclusions for non-Tier-3 sibling prefixes (`button-group-*`, `input-otp-*`).
  if (
    slot.startsWith("button-group") ||
    slot.startsWith("input-otp") ||
    slot === "sidebar-input"
  ) {
    return null
  }
  for (const [prefix, ownerFamily, componentId] of SLOT_PREFIX_TO_TIER3) {
    if (family !== ownerFamily) continue
    if (slot === prefix || slot.startsWith(`${prefix}-`)) {
      return componentId
    }
  }
  return null
}

/**
 * Complete list of all 387 mapped vendored (plus `card-surface`) `data-slot`
 * capabilities pairing each slot with its owning Component Family and optional
 * Tier 3 Component Override target.
 */
export const SLOT_CAPABILITY_REGISTRY: readonly SlotCapability[] =
  /* @__PURE__ */ COMPONENT_FAMILY_IDS.flatMap((family) =>
    COMPONENT_FAMILIES[family].slots.map((slot) => ({
      slot,
      family,
      component: resolveTier3ForSlot(slot, family),
    }))
  )

/**
 * Built-once O(1) lookup map from a `data-slot` value to its full
 * `SlotCapability` (`family` + optional Tier 3 `component`).
 */
export const DATA_SLOT_TO_CAPABILITY: ReadonlyMap<string, SlotCapability> =
  /* @__PURE__ */ new Map(
    SLOT_CAPABILITY_REGISTRY.map((entry) => [entry.slot, entry] as const)
  )

/**
 * Built-once O(1) lookup map from a `data-slot` value to its owning
 * `ComponentFamilyId` (including cross-family floating popup slots).
 */
export const DATA_SLOT_TO_FAMILY: ReadonlyMap<string, ComponentFamilyId> =
  /* @__PURE__ */ new Map(
    SLOT_CAPABILITY_REGISTRY.map((entry) => [entry.slot, entry.family] as const)
  )

/**
 * Built-once O(1) lookup map from Namespace 4 `data-frame` attribute values
 * (`section`, `item-body`) to their owning Component Family and Tier 3 target.
 */
export const FRAME_ATTR_TO_CAPABILITY: ReadonlyMap<
  string,
  FrameAttrCapability
> = /* @__PURE__ */ new Map([
  [
    "section",
    {
      frame: "section",
      family: "cards",
      component: "section",
      label: "Section",
    },
  ],
  [
    "item-body",
    {
      frame: "item-body",
      family: "cards",
      component: null,
      label: "Item Body",
    },
  ],
])

// --- Auto-derived 42 Reserved Derived-Token Prefixes -------------------------

const GLOBAL_DERIVED_TOKEN_PREFIXES = [
  "surface-",
  "ui-",
  "radius-",
  "frame-",
  "segment-",
  "border-width",
  "hairline-",
  "shadow-",
  "inset-shadow-",
  "material-",
  "default-transition-",
  "duration-",
  "focus-ring-",
  "icon-stroke-",
  "font-weight-",
] as const

const TIER2_FAMILY_TOKEN_PREFIXES = [
  "cards-",
  "buttons-",
  "fields-",
  "overlays-",
  "nav-",
  "shell-",
  "data-",
  "badges-",
  "feedback-",
  "conversation-",
] as const

const TIER3_COMPONENT_TOKEN_PREFIXES: readonly string[] =
  /* @__PURE__ */ COMPONENT_OVERRIDE_IDS.map(
    (id) => COMPONENT_OVERRIDE_REGISTRY[id].prefix
  )

/**
 * All 42 custom-property prefixes reserved for derived global (`15`), Tier 2
 * Component Family (`10`), and curated Tier 3 Component Override (`17`) tokens
 * so Host `extraColors` registrations cannot collide with themer tokens.
 */
export const RESERVED_DERIVED_TOKEN_PREFIXES: readonly string[] = [
  ...GLOBAL_DERIVED_TOKEN_PREFIXES,
  ...TIER2_FAMILY_TOKEN_PREFIXES,
  ...TIER3_COMPONENT_TOKEN_PREFIXES,
]
