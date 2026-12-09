import type { LiveDocumentTheme } from "@/lib/live-theme-attrs"

export type ThemeDomainId =
  "color" | "typography" | "framing" | "finish" | "interaction"

export interface ThemeDomainSpec {
  readonly id: ThemeDomainId
  readonly label: string
  readonly shortLabel: string
  readonly applyScopeLabel: string
  readonly summary: string
  readonly coordinates: readonly string[]
  readonly keyTokens: readonly string[]
  readonly keyAttributes: readonly string[]
}

/** The 5 orthogonal atomic Theme domains composing Plane 1 storage and Plane 2 apply scopes. */
export const THEME_DOMAINS: readonly ThemeDomainSpec[] = [
  {
    id: "color",
    label: "Color",
    shortLabel: "Color",
    applyScopeLabel: "Colors & Type",
    summary:
      "Owns light and dark semantic color tokens, Neutral Tint, Accent Chroma, Contrast Level, and Region Polarity — applied independently via 53 built-in palettes or a one-click Brand Accent seed.",
    coordinates: [
      "Light & dark semantic surface and foreground roles",
      "OKLCH Neutral Tint and Accent Chroma tuning",
      "Contrast Level and Region Polarity (matched, synced, inverted)",
    ],
    keyTokens: [
      "--background",
      "--foreground",
      "--card",
      "--primary",
      "--secondary",
      "--accent",
      "--destructive",
      "--ring",
    ],
    keyAttributes: ["data-ui-contrast", "data-ui-region-polarity"],
  },
  {
    id: "typography",
    label: "Typography",
    shortLabel: "Type",
    applyScopeLabel: "Colors & Type",
    summary:
      "Controls sans, heading, serif, and monospace font pairings, optical letter-spacing, heading scale, font weights, and vector icon stroke width across light and dark modes.",
    coordinates: [
      "Four font slots bound to @theme inline tokens",
      "Optical tracking and heading type scale tiers",
      "Per-mode dark font overrides and icon stroke weight",
    ],
    keyTokens: [
      "--font-sans",
      "--font-heading",
      "--font-serif",
      "--font-mono",
      "--letter-spacing",
      "--font-weight-heading",
      "--icon-stroke-width",
    ],
    keyAttributes: ["data-ui-tracking", "data-ui-type-scale"],
  },
  {
    id: "framing",
    label: "Framing & Geometry",
    shortLabel: "Framing",
    applyScopeLabel: "Framing & Finish",
    summary:
      "Governs three-scale spatial structure: Macro App Shell chrome and editorial Page Sections, Meso Container Framing tuples for Cards and Panels, and Micro concentric radii, corner geometry, control silhouette, and density.",
    coordinates: [
      "Macro App Shell (auto, docked, floating, inset) and Page Sections (open, rails, crosshairs, ruled, boxed)",
      "Meso Container Framing across 5 envelopes and 7 caps for Cards, Panels, and Items",
      "Micro concentric radii, Control Shape, Corner Shape, and Density",
    ],
    keyTokens: [
      "--radius",
      "--radius-outer",
      "--radius-inner",
      "--radius-control",
      "--frame-pad",
      "--spacing",
    ],
    keyAttributes: [
      "data-ui-framing",
      "data-ui-shell",
      "data-ui-page",
      "data-ui-control-shape",
      "data-ui-corner-shape",
      "data-ui-density",
    ],
  },
  {
    id: "finish",
    label: "Finish & Depth",
    shortLabel: "Finish",
    applyScopeLabel: "Framing & Finish",
    summary:
      "Coordinates surface physics through Finish profiles — uniting Material transmission, Elevation shadows, Surface Contour, Control Bevel, Specular Rim, border strokes, and Field Fill.",
    coordinates: [
      "Seven coupled Finish profiles from flat to glazed and graphic",
      "Material transmission (opaque, frosted, liquid-glass) and shadows",
      "Border style, Surface Contour, Control Bevel, and Field Fill",
    ],
    keyTokens: [
      "--shadow-surface",
      "--shadow-floating",
      "--border-width",
      "--surface-tray",
      "--surface-well",
      "--material-blur",
    ],
    keyAttributes: [
      "data-ui-finish",
      "data-ui-material",
      "data-ui-contour",
      "data-ui-bevel",
      "data-ui-border-style",
      "data-ui-field-fill",
    ],
  },
  {
    id: "interaction",
    label: "Motion & Interaction",
    shortLabel: "Motion",
    applyScopeLabel: "Full theme",
    summary:
      "Tunes transition cadence, interactive hover and press response, and keyboard focus-visible indicators cleanly without altering surface geometry or palette contrast.",
    coordinates: [
      "Motion tempo from instant to crisp, fluid, and bouncy",
      "Pointer State Response (tint, brighten, depress, lift, invert)",
      "Accessible keyboard focus-ring style and offset width",
    ],
    keyTokens: [
      "--default-transition-duration",
      "--default-transition-timing-function",
      "--duration-fast",
      "--duration-base",
      "--focus-ring-width",
      "--focus-ring-offset",
    ],
    keyAttributes: [
      "data-ui-motion",
      "data-ui-state-response",
      "data-ui-focus",
    ],
  },
] as const

export interface ApplyScopeShortcutSpec {
  readonly id: "full" | "visual-identity" | "surface-architecture"
  readonly label: string
  readonly domains: readonly ThemeDomainId[]
  readonly summary: string
}

/** Plane 2 commit-time apply scopes allowing partial Preset remixing without fusing storage domains. */
export const APPLY_SCOPE_SHORTCUTS: readonly ApplyScopeShortcutSpec[] = [
  {
    id: "full",
    label: "Full",
    domains: ["color", "typography", "framing", "finish", "interaction"],
    summary:
      "Replaces all five domains cleanly and resets active overrides to the chosen Preset baseline.",
  },
  {
    id: "visual-identity",
    label: "Colors & Type",
    domains: ["color", "typography"],
    summary:
      "Remixes Color and Typography while locking your current Framing, Finish, and Motion intact.",
  },
  {
    id: "surface-architecture",
    label: "Framing & Finish",
    domains: ["framing", "finish"],
    summary:
      "Swaps Container Framing, Geometry, and Finish physics without touching brand colors or fonts.",
  },
] as const

export type AxisThemeField = Exclude<
  keyof LiveDocumentTheme,
  "colorMode" | "framingTuple" | "families"
>

export interface DesignAxisSpec {
  readonly attribute: string
  readonly field: AxisThemeField
  readonly label: string
  readonly domain: ThemeDomainId
  readonly coordinates: string
  readonly conditional?: boolean
}

/** Live catalog of every `data-ui-*` Design Axis reflected on `<html>`. */
export const DESIGN_AXIS_CATALOG: readonly DesignAxisSpec[] = [
  {
    attribute: "data-ui-finish",
    field: "finish",
    label: "Finish",
    domain: "finish",
    coordinates:
      "Coupled surface physics profile setting unpinned Material, Elevation, Contour, Bevel, and Specular Rim defaults.",
  },
  {
    attribute: "data-ui-framing",
    field: "framing",
    label: "Container Framing",
    domain: "framing",
    coordinates:
      "Complete 3-token Envelope, Header Cap, and Footer Cap tuple for cards, panels, and items.",
  },
  {
    attribute: "data-ui-shell",
    field: "shell",
    label: "App Shell",
    domain: "framing",
    coordinates:
      "Macro viewport sidebar chrome layout (auto, docked, floating, or inset).",
    conditional: true,
  },
  {
    attribute: "data-ui-page",
    field: "pageStyle",
    label: "Page Sections",
    domain: "framing",
    coordinates:
      "Macro editorial page band rhythm and guide rails across SectionRail and Section (open, rails, crosshairs, ruled, or boxed).",
    conditional: true,
  },
  {
    attribute: "data-ui-control-shape",
    field: "controlShape",
    label: "Control Shape",
    domain: "framing",
    coordinates:
      "Interactive control silhouette proportion (matched to container radius or pill capsule).",
  },
  {
    attribute: "data-ui-corner-shape",
    field: "cornerShape",
    label: "Corner Shape",
    domain: "framing",
    coordinates:
      "Geometric corner curvature across surfaces and controls (round, squircle, or chamfer).",
  },
  {
    attribute: "data-ui-density",
    field: "density",
    label: "Density",
    domain: "framing",
    coordinates:
      "Spacing and control height rhythm (compact, standard, or comfortable).",
  },
  {
    attribute: "data-ui-material",
    field: "material",
    label: "Material",
    domain: "finish",
    coordinates:
      "Optical surface transmission medium (opaque, frosted translucency, or liquid-glass).",
  },
  {
    attribute: "data-ui-contour",
    field: "contour",
    label: "Surface Contour",
    domain: "finish",
    coordinates:
      "Subtle surface face lighting curvature (flat or convex pillow).",
  },
  {
    attribute: "data-ui-bevel",
    field: "bevel",
    label: "Control Bevel",
    domain: "finish",
    coordinates:
      "Directional edge lighting and tactile press travel on interactive controls.",
  },
  {
    attribute: "data-ui-border-style",
    field: "borderStyle",
    label: "Border Style",
    domain: "finish",
    coordinates:
      "Structural stroke rendering strategy (solid, hairline-ring, or dashed).",
  },
  {
    attribute: "data-ui-field-fill",
    field: "fieldFill",
    label: "Field Fill",
    domain: "finish",
    coordinates:
      "Visual treatment scoped strictly to form data-entry fields (outlined, filled, underlined, or ghost).",
  },
  {
    attribute: "data-ui-contrast",
    field: "contrast",
    label: "Contrast Level",
    domain: "color",
    coordinates:
      "Foreground-to-surface contrast tier and non-text UI separation (soft, standard, or high).",
  },
  {
    attribute: "data-ui-region-polarity",
    field: "regionPolarity",
    label: "Region Polarity",
    domain: "color",
    coordinates:
      "Controls whether sidebars and floating overlays match, sync with, or invert against canvas mode.",
    conditional: true,
  },
  {
    attribute: "data-ui-tracking",
    field: "tracking",
    label: "Optical Tracking",
    domain: "typography",
    coordinates:
      "Size-coupled letter-spacing adjustment across display headings and body text.",
  },
  {
    attribute: "data-ui-type-scale",
    field: "typeScale",
    label: "Type Scale",
    domain: "typography",
    coordinates:
      "Heading and display typographic proportion tier (compact, standard, or expressive).",
  },
  {
    attribute: "data-ui-motion",
    field: "motion",
    label: "Motion",
    domain: "interaction",
    coordinates:
      "Transition duration and easing curve cadence (instant, crisp, fluid, or bouncy).",
  },
  {
    attribute: "data-ui-state-response",
    field: "stateResponse",
    label: "State Response",
    domain: "interaction",
    coordinates:
      "Hover and active feedback treatment (surface-tint, border-brighten, press-depress, lift, or invert).",
  },
  {
    attribute: "data-ui-focus",
    field: "focus",
    label: "Focus Ring",
    domain: "interaction",
    coordinates:
      "Keyboard focus-visible indicator treatment (offset-ring, soft-glow, solid-outline, or high-contrast).",
  },
  {
    attribute: "data-ui-families",
    field: "familiesRaw",
    label: "Scoped Family Flags",
    domain: "finish",
    coordinates:
      "Active discrete family overrides (such as cards framing, buttons bevel, or overlays material).",
    conditional: true,
  },
] as const

export type CssCascadeBandId =
  | "theme"
  | "base"
  | "components"
  | "utilities"
  | "themer-shadow-base"
  | "themer-bridge"
  | "themer-shadow-variants"
  | "unlayered"

export interface CssCascadeBandSpec {
  readonly id: CssCascadeBandId
  readonly priority: number
  readonly declaration: string
  readonly label: string
  readonly owner: string
  readonly summary: string
  readonly whyItLivesHere: string
  readonly exampleRule: string
}

/**
 * The 7 declared CSS `@layer` bands plus Unlayered Author CSS, ordered from
 * lowest to highest cascade priority.
 */
export const CSS_CASCADE_LAYERS: readonly CssCascadeBandSpec[] = [
  {
    id: "theme",
    priority: 1,
    declaration: "@layer theme",
    label: "Theme Tokens",
    owner: "Tailwind CSS v4",
    summary:
      "Defines @theme inline custom properties for colors, fonts, shadows, and the seven concentric radius pipes (--radius-sm through --radius-4xl).",
    whyItLivesHere:
      "Lowest priority so every base rule, utility class, and bridge token resolves cleanly against live CSS custom properties.",
    exampleRule: "--radius-3xl: var(--_ui-r-3xl, calc(var(--radius) * 2.2));",
  },
  {
    id: "base",
    priority: 2,
    declaration: "@layer base",
    label: "Base Defaults",
    owner: "Host & Tailwind Preflight",
    summary:
      "Holds browser resets, default body typography, text selection tinting, and tabular numerals on data tables.",
    whyItLivesHere:
      "Sets sensible element defaults that any component or utility class can override without specificity battles.",
    exampleRule:
      "table, [data-slot='table'] { font-variant-numeric: tabular-nums; }",
  },
  {
    id: "components",
    priority: 3,
    declaration: "@layer components",
    label: "Component Classes",
    owner: "Host App",
    summary:
      "Optional reusable component classes authored below Tailwind utilities so utility modifiers always win at the call site.",
    whyItLivesHere:
      "Preserves standard Tailwind CSS v4 ergonomics for consumer apps that include custom component classes.",
    exampleRule:
      "@layer components { .prose-panel { padding: --spacing(6); } }",
  },
  {
    id: "utilities",
    priority: 4,
    declaration: "@layer utilities",
    label: "Tailwind Utilities",
    owner: "Tailwind CSS v4",
    summary:
      "Every generated Tailwind utility class, including layout, spacing, directional border overrides (border-b-2), and corner cutouts (rounded-t-none).",
    whyItLivesHere:
      "Sits below the bridge for baseline theme defaults while non-inheriting @property pipes let explicit consumer corner and border utilities win cleanly.",
    exampleRule:
      ".rounded-t-none { border-top-left-radius: 0; border-top-right-radius: 0; }",
  },
  {
    id: "themer-shadow-base",
    priority: 5,
    declaration: "@layer themer-shadow-base",
    label: "Shadow Base Scale",
    owner: "CSS Bridge",
    summary:
      "Maps base .shadow-2xs through .shadow-2xl utilities onto the active Theme's mode-aware elevation scale.",
    whyItLivesHere:
      "Overrides Tailwind's static shadow defaults while staying beneath bridge surface rules and responsive shadow variants.",
    exampleRule: ".shadow-md { --tw-shadow: var(--shadow-md); }",
  },
  {
    id: "themer-bridge",
    priority: 6,
    declaration: "@layer themer-bridge",
    label: "CSS Bridge",
    owner: "themerCN Bridge",
    summary:
      "Applies Container Framing, Finish optics, Control Shape, Field Fill, and Tier 2/3 scoped overrides onto untouched vendored shadcn/ui slots.",
    whyItLivesHere:
      "Restyles stock components from the consuming side without modifying packages/ui or using !important, while stopping cleanly at [data-ui-isolate].",
    exampleRule:
      "[data-slot='card'] { border-radius: var(--_ui-override-radius, var(--radius-outer)); }",
  },
  {
    id: "themer-shadow-variants",
    priority: 7,
    declaration: "@layer themer-shadow-variants",
    label: "Shadow Variants",
    owner: "CSS Bridge",
    summary:
      "Lifts responsive and interactive shadow utilities (such as md:shadow-xl and hover:shadow-lg) above base bridge surface shadows.",
    whyItLivesHere:
      "Ensures call-site responsive or hover shadow overrides beat the card's default surface elevation with zero !important.",
    exampleRule:
      "@media (width >= 48rem) { .md\\:shadow-xl { box-shadow: var(--shadow-xl); } }",
  },
  {
    id: "unlayered",
    priority: 8,
    declaration: "Unlayered CSS",
    label: "Author Stylesheet",
    owner: "Host App Developer",
    summary:
      "Any standard CSS selector written outside an @layer block (plus inline style custom properties), holding top cascade precedence by CSS spec.",
    whyItLivesHere:
      "Gives product teams a clean, zero-!important escape hatch for bespoke product rules that always outrank layered bridge styles.",
    exampleRule:
      "[data-escape-hatch='unlayered-css'] [data-slot='card'] { border-radius: 4px; }",
  },
] as const

export interface Tier2FamilyPrefixSpec {
  readonly id: string
  readonly label: string
  readonly prefix: string
}

/** All 10 Tier 2 Component Family plural token prefixes. */
export const TIER2_FAMILY_PREFIXES: readonly Tier2FamilyPrefixSpec[] = [
  { id: "cards", label: "Cards & Containers", prefix: "--cards-*" },
  { id: "buttons", label: "Buttons & Toggles", prefix: "--buttons-*" },
  { id: "fields", label: "Form Fields & Inputs", prefix: "--fields-*" },
  {
    id: "overlays",
    label: "Dialogs, Popovers & Menus",
    prefix: "--overlays-*",
  },
  { id: "navigation", label: "Navigation & Tabs", prefix: "--nav-*" },
  { id: "shell", label: "App Shell & Chrome", prefix: "--shell-*" },
  { id: "data", label: "Data & Code", prefix: "--data-*" },
  { id: "badges", label: "Badges & Indicators", prefix: "--badges-*" },
  { id: "feedback", label: "Alerts & Loading", prefix: "--feedback-*" },
  { id: "conversation", label: "AI & Messaging", prefix: "--conversation-*" },
] as const

export interface Tier3ComponentPrefixSpec {
  readonly id: string
  readonly label: string
  readonly family: string
  readonly prefix: string
  readonly source: "vendored" | "local-primitive"
}

/** All 17 curated Tier 3 singular Component Override prefixes. */
export const TIER3_COMPONENT_PREFIXES: readonly Tier3ComponentPrefixSpec[] = [
  {
    id: "panel",
    label: "Panel",
    family: "cards",
    prefix: "--panel-*",
    source: "local-primitive",
  },
  {
    id: "card",
    label: "Card",
    family: "cards",
    prefix: "--card-*",
    source: "vendored",
  },
  {
    id: "button",
    label: "Button",
    family: "buttons",
    prefix: "--button-*",
    source: "vendored",
  },
  {
    id: "toggle",
    label: "Toggle",
    family: "buttons",
    prefix: "--toggle-*",
    source: "vendored",
  },
  {
    id: "input",
    label: "Input",
    family: "fields",
    prefix: "--input-*",
    source: "vendored",
  },
  {
    id: "textarea",
    label: "Textarea",
    family: "fields",
    prefix: "--textarea-*",
    source: "vendored",
  },
  {
    id: "select",
    label: "Select",
    family: "fields",
    prefix: "--select-*",
    source: "vendored",
  },
  {
    id: "dialog",
    label: "Dialog",
    family: "overlays",
    prefix: "--dialog-*",
    source: "vendored",
  },
  {
    id: "sheet",
    label: "Sheet",
    family: "overlays",
    prefix: "--sheet-*",
    source: "vendored",
  },
  {
    id: "drawer",
    label: "Drawer",
    family: "overlays",
    prefix: "--drawer-*",
    source: "vendored",
  },
  {
    id: "popover",
    label: "Popover",
    family: "overlays",
    prefix: "--popover-*",
    source: "vendored",
  },
  {
    id: "tabs",
    label: "Tabs",
    family: "navigation",
    prefix: "--tabs-*",
    source: "vendored",
  },
  {
    id: "sidebar",
    label: "Sidebar",
    family: "shell",
    prefix: "--sidebar-*",
    source: "vendored",
  },
  {
    id: "table",
    label: "Table",
    family: "data",
    prefix: "--table-*",
    source: "vendored",
  },
  {
    id: "code-block",
    label: "Code Block",
    family: "data",
    prefix: "--code-block-*",
    source: "vendored",
  },
  {
    id: "badge",
    label: "Badge",
    family: "badges",
    prefix: "--badge-*",
    source: "vendored",
  },
  {
    id: "alert",
    label: "Alert",
    family: "feedback",
    prefix: "--alert-*",
    source: "vendored",
  },
] as const

export type ScopeCascadeComponentId =
  "card" | "panel" | "button" | "badge" | "input" | "alert" | "dialog"

export interface ScopeCascadeComponentSpec {
  readonly id: ScopeCascadeComponentId
  readonly label: string
  readonly familyLabel: string
  readonly familyPrefix: string
  readonly componentPrefix: string
  readonly slotHook: string
  readonly probeTestId: string
  readonly globalTokens: readonly string[]
  readonly familyTokens: readonly string[]
  readonly componentTokens: readonly string[]
  readonly instanceExample: string
  readonly summary: string
}

/** Interactive 4-tier cascade ladder specs paired with the live probes in `SectionScopes`. */
export const SCOPE_CASCADE_COMPONENTS: readonly ScopeCascadeComponentSpec[] = [
  {
    id: "card",
    label: "Card",
    familyLabel: "Cards & Containers",
    familyPrefix: "--cards-*",
    componentPrefix: "--card-*",
    slotHook: 'data-slot="card"',
    probeTestId: "tier3-probe-card",
    globalTokens: ["--card", "--radius", "--border-width", "--shadow-surface"],
    familyTokens: [
      "--cards-bg",
      "--cards-radius",
      "--cards-border-width",
      "--cards-shadow",
      "--cards-pad",
    ],
    componentTokens: [
      "--card-bg",
      "--card-radius",
      "--card-inner-radius",
      "--card-border-width",
      "--card-shadow",
      "--card-pad",
    ],
    instanceExample: 'className="rounded-t-none border-b-2 md:shadow-xl"',
    summary:
      "Scoped strictly to Card slots without leaking onto surrounding Panel containers or nested child cards.",
  },
  {
    id: "panel",
    label: "Panel",
    familyLabel: "Cards & Containers",
    familyPrefix: "--cards-*",
    componentPrefix: "--panel-*",
    slotHook: 'data-frame="panel"',
    probeTestId: "playground-panel-global",
    globalTokens: ["--card", "--radius", "--border-width", "--shadow-surface"],
    familyTokens: [
      "--cards-bg",
      "--cards-radius",
      "--cards-border-width",
      "--cards-shadow",
      "--cards-pad",
    ],
    componentTokens: [
      "--panel-bg",
      "--panel-radius",
      "--panel-inner-radius",
      "--panel-border-width",
      "--panel-shadow",
      "--panel-pad",
    ],
    instanceExample: '{...frameProps("open")}',
    summary:
      "Opt-in Meso Panel Local Primitive inheriting from Cards defaults while isolating its own framing from nested cards and editorial page Sections.",
  },
  {
    id: "button",
    label: "Button",
    familyLabel: "Buttons & Toggles",
    familyPrefix: "--buttons-*",
    componentPrefix: "--button-*",
    slotHook: 'data-slot="button"',
    probeTestId: "tier3-probe-button",
    globalTokens: ["--primary", "--radius-control", "--shadow-xs"],
    familyTokens: [
      "--buttons-radius",
      "--buttons-border-width",
      "--buttons-font-weight",
      "--buttons-height",
      "--buttons-pad-x",
    ],
    componentTokens: [
      "--button-radius",
      "--button-border-width",
      "--button-font-weight",
      "--button-height",
      "--button-pad-x",
      "--button-shadow",
    ],
    instanceExample: 'style={{ "--button-bg": "var(--accent)" }}',
    summary:
      "Overrides button radius, weight, height, and shadow independently of Toggle and ToggleGroup peers in the same family.",
  },
  {
    id: "badge",
    label: "Badge",
    familyLabel: "Badges & Indicators",
    familyPrefix: "--badges-*",
    componentPrefix: "--badge-*",
    slotHook: 'data-slot="badge"',
    probeTestId: "tier3-probe-badge",
    globalTokens: ["--secondary", "--radius-control", "--border-width"],
    familyTokens: [
      "--badges-radius",
      "--badges-border-width",
      "--badges-font-weight",
      "--badges-shadow",
    ],
    componentTokens: [
      "--badge-radius",
      "--badge-border-width",
      "--badge-font-weight",
      "--badge-shadow",
    ],
    instanceExample: '<Badge variant="secondary">Scoped</Badge>',
    summary:
      "Targets compact status chips without altering Kbd or Avatar indicators inside the Badges family.",
  },
  {
    id: "input",
    label: "Input",
    familyLabel: "Form Fields & Inputs",
    familyPrefix: "--fields-*",
    componentPrefix: "--input-*",
    slotHook: 'data-slot="input"',
    probeTestId: "tier3-probe-input",
    globalTokens: ["--input", "--radius-control", "--ring"],
    familyTokens: [
      "--fields-bg",
      "--fields-border-color",
      "--fields-radius",
      "--fields-height",
      "--fields-ring-color",
    ],
    componentTokens: [
      "--input-bg",
      "--input-border-color",
      "--input-border-width",
      "--input-radius",
      "--input-height",
      "--input-ring-color",
    ],
    instanceExample: '<Input className="max-w-xs" />',
    summary:
      "Refines single-line text fields and InputGroups beneath Form Fields defaults without changing Textarea or Select triggers.",
  },
  {
    id: "alert",
    label: "Alert",
    familyLabel: "Alerts & Loading",
    familyPrefix: "--feedback-*",
    componentPrefix: "--alert-*",
    slotHook: 'data-slot="alert"',
    probeTestId: "tier3-probe-alert",
    globalTokens: ["--card", "--radius", "--border-width"],
    familyTokens: [
      "--feedback-radius",
      "--feedback-bg",
      "--feedback-border-width",
      "--feedback-track-bg",
    ],
    componentTokens: ["--alert-radius", "--alert-bg", "--alert-border-width"],
    instanceExample: '<Alert variant="destructive">...</Alert>',
    summary:
      "Customizes callout banners cleanly while leaving Progress tracks and Skeleton loaders on shared Feedback tokens.",
  },
  {
    id: "dialog",
    label: "Dialog",
    familyLabel: "Dialogs, Popovers & Menus",
    familyPrefix: "--overlays-*",
    componentPrefix: "--dialog-*",
    slotHook: 'data-slot="dialog-content"',
    probeTestId: "tier3-probe-dialog-trigger",
    globalTokens: [
      "--surface-floating",
      "--shadow-floating",
      "--material-blur",
    ],
    familyTokens: [
      "--overlays-bg",
      "--overlays-fg",
      "--overlays-radius",
      "--overlays-shadow",
      "--overlays-blur",
    ],
    componentTokens: [
      "--dialog-bg",
      "--dialog-fg",
      "--dialog-radius",
      "--dialog-border-color",
      "--dialog-shadow",
      "--dialog-blur",
    ],
    instanceExample: "<DialogContent>...</DialogContent>",
    summary:
      "Scopes modal Dialog and AlertDialog surfaces independently from Sheets, Drawers, and anchored Popovers.",
  },
] as const
