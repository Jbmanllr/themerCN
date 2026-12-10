// Authoritative 9-section Curated Canvas Playground catalog covering all 63
// files in `packages/ui/src/components/` (62 visual components + `direction`).
// `lib/design-system.test.ts` fails CI if a vendored component is added without
// being placed into a Playground section.

export type ShellSidebarVariant = "sidebar" | "floating" | "inset"
export type ShellSidebarCollapsible = "icon" | "offcanvas"

export function isShellSidebarVariant(
  value: unknown
): value is ShellSidebarVariant {
  return value === "sidebar" || value === "floating" || value === "inset"
}

export function isShellSidebarCollapsible(
  value: unknown
): value is ShellSidebarCollapsible {
  return value === "icon" || value === "offcanvas"
}

export type ArchitectureSectionId =
  "overview" | "sec-layout-atlas" | "sec-layers" | "sec-scopes"

export interface ArchitectureSectionMeta {
  readonly id: ArchitectureSectionId
  readonly title: string
  readonly shortLabel: string
  readonly description: string
}

/** Clean Architecture navigation group for the Playground sidebar. */
export const ARCHITECTURE_SECTIONS: readonly ArchitectureSectionMeta[] = [
  {
    id: "overview",
    title: "Overview",
    shortLabel: "Overview",
    description:
      "Live snapshot of the active Theme across all five orthogonal domains.",
  },
  {
    id: "sec-layout-atlas",
    title: "Sections & Grids",
    shortLabel: "Sections & Grids",
    description:
      "Complete atlas of Page rails and breaks, Section bands, local Grid rules and edges, Marks finishes, and transversal partition attributes driven by token cascade and CSS @scope.",
  },
  {
    id: "sec-layers",
    title: "Layers & Cascade",
    shortLabel: "Layers & Cascade",
    description:
      "How tokens, Design Axes, and CSS layers compose without touching stock components.",
  },
  {
    id: "sec-scopes",
    title: "Scopes & Mode Islands",
    shortLabel: "Scopes & Mode Islands",
    description:
      "Family and Component Overrides, self-only framing isolation, live light/dark islands, and native CSS escape hatches.",
  },
] as const

export type PlaygroundSectionId =
  | "sec-framing"
  | "sec-ai"
  | "sec-actions"
  | "sec-forms"
  | "sec-nav"
  | "sec-data"
  | "sec-overlays"
  | "sec-media"
  | "sec-feedback"

export type PlaygroundFamilyId =
  | "cards"
  | "buttons"
  | "fields"
  | "overlays"
  | "navigation"
  | "shell"
  | "data"
  | "badges"
  | "feedback"
  | "conversation"

export type ContainerFramingId =
  | "unified"
  | "nested"
  | "segmented"
  | "outboard"
  | "detached"
  | "open"
  | "sleeve"
  | "immersive"

export interface ContainerFramingSpec {
  readonly id: ContainerFramingId
  readonly label: string
  readonly summary: string
  readonly usesCardSurface: boolean
}

/** All 8 Container Framings showcased in Section 01. */
export const CONTAINER_FRAMINGS: readonly ContainerFramingSpec[] = [
  {
    id: "unified",
    label: "Unified",
    summary: "Single plane housing header, body, and footer.",
    usesCardSurface: false,
  },
  {
    id: "nested",
    label: "Nested",
    summary: "Recessed tray cradling an elevated inner CardSurface.",
    usesCardSurface: true,
  },
  {
    id: "segmented",
    label: "Segmented",
    summary: "Header, body, and footer split into reveal tiles.",
    usesCardSurface: false,
  },
  {
    id: "outboard",
    label: "Outboard",
    summary: "Frameless header and footer flanking one elevated body.",
    usesCardSurface: false,
  },
  {
    id: "detached",
    label: "Detached",
    summary: "Elevated CardSurface above a floating action dock.",
    usesCardSurface: true,
  },
  {
    id: "open",
    label: "Open",
    summary: "Frameless editorial block anchored by a margin rule.",
    usesCardSurface: false,
  },
  {
    id: "sleeve",
    label: "Sleeve",
    summary: "Front CardSurface overlapping a tucked recessed lip.",
    usesCardSurface: true,
  },
  {
    id: "immersive",
    label: "Immersive",
    summary: "Full-bleed canvas with translucent floating bars.",
    usesCardSurface: false,
  },
] as const

export interface PlaygroundComponentMeta {
  readonly slug: string
  readonly name: string
  readonly sectionId: PlaygroundSectionId | "shell"
  readonly family: PlaygroundFamilyId | "context"
  readonly description: string
}

export interface PlaygroundSectionMeta {
  readonly id: PlaygroundSectionId
  readonly number: string
  readonly title: string
  readonly shortLabel: string
  readonly eyebrow: string
  readonly description: string
  readonly components: readonly PlaygroundComponentMeta[]
  readonly count: number
}

interface RawSection {
  readonly id: PlaygroundSectionId
  readonly number: string
  readonly title: string
  readonly shortLabel: string
  readonly eyebrow: string
  readonly description: string
  readonly entries: readonly (readonly [
    slug: string,
    family: PlaygroundFamilyId,
    description: string,
    name?: string,
  ])[]
}

const titleCase = (slug: string): string =>
  slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")

const RAW_SECTIONS: readonly RawSection[] = [
  {
    id: "sec-framing",
    number: "01",
    title: "Framing & Surface Primitives",
    shortLabel: "Framing & Surfaces",
    eyebrow: "Cards & Local Primitives",
    description:
      "Interactive Container Framing composer, all eight canonical recipes, local surface optics, and structural layout primitives.",
    entries: [
      [
        "card",
        "cards",
        "Titled surface container across all 8 Container Framings.",
      ],
      ["aspect-ratio", "cards", "Fixed-proportion media and surface frame."],
      ["accordion", "cards", "Disclosure list opening one or many panels."],
      ["collapsible", "cards", "Single expandable audit summary block."],
      ["empty", "cards", "Structured zero-state prompt with action."],
      ["separator", "shell", "Horizontal and vertical subtle border divider."],
    ],
  },
  {
    id: "sec-ai",
    number: "02",
    title: "AI & Agent Workspace",
    shortLabel: "AI & Agent Workspace",
    eyebrow: "Conversational & Agentic Primitives",
    description:
      "Live Design System Assistant thread showcasing messages, traces, attachments, code diffs, bubbles, markers, and multi-step questionnaires.",
    entries: [
      [
        "message",
        "conversation",
        "Aligned user and assistant conversation turns.",
      ],
      [
        "message-scroller",
        "conversation",
        "Stick-to-bottom conversation viewport with jump button.",
      ],
      [
        "bubble",
        "conversation",
        "All 7 stock CVA bubble variants and reactions.",
      ],
      [
        "trace",
        "conversation",
        "Collapsible assistant execution steps with running and error states.",
      ],
      [
        "attachment",
        "conversation",
        "Done, uploading, retryable error, and idle file attachments.",
      ],
      [
        "questionnaire",
        "conversation",
        "Multi-step agent clarification form with shortcuts and validation.",
      ],
      [
        "code-block",
        "data",
        "Syntax-ready diff block with line numbers, copy action, and destructive variant.",
      ],
      ["marker", "badges", "Timeline separator and bordered status markers."],
    ],
  },
  {
    id: "sec-actions",
    number: "03",
    title: "Actions & Toggles",
    shortLabel: "Actions & Toggles",
    eyebrow: "Buttons, Toggles & Shortcuts",
    description:
      "Button variants, sizes, interactive states, joined button groups, segmented toggles, and keyboard shortcut badges.",
    entries: [
      [
        "button",
        "buttons",
        "Six variants, four sizes, icon and loading states.",
      ],
      [
        "button-group",
        "buttons",
        "Joined horizontal and vertical button groups.",
      ],
      ["toggle", "buttons", "Stateful pressed/unpressed action toggle."],
      [
        "toggle-group",
        "buttons",
        "Single and multi-select segmented toggle bars.",
      ],
      ["kbd", "badges", "Keyboard shortcut keys and multi-key chords."],
    ],
  },
  {
    id: "sec-forms",
    number: "04",
    title: "Forms & Inputs",
    shortLabel: "Forms & Inputs",
    eyebrow: "Form Fields & Selection Controls",
    description:
      "Four field fill treatments, live validation, pickers, autocomplete, OTP inputs, and selection controls.",
    entries: [
      [
        "field",
        "fields",
        "Structured FieldGroup, FieldSet, label, description, and error.",
      ],
      ["label", "fields", "Accessible form control label binding."],
      [
        "input",
        "fields",
        "Single-line text, email, invalid, and disabled inputs.",
      ],
      [
        "input-group",
        "fields",
        "Inputs composed with inline addons and buttons.",
      ],
      [
        "input-otp",
        "fields",
        "Six-slot one-time verification code input.",
        "Input OTP",
      ],
      [
        "textarea",
        "fields",
        "Multi-line text input that caps corner radius under pill control shapes.",
      ],
      ["select", "fields", "Base UI popup select with groups and validation."],
      ["native-select", "fields", "Styled native browser select control."],
      ["combobox", "fields", "Filterable autocomplete selection control."],
      [
        "checkbox",
        "fields",
        "Unchecked, checked, indeterminate, and invalid checkboxes.",
      ],
      ["radio-group", "fields", "Mutually exclusive radio option group."],
      ["switch", "fields", "Immediate on/off boolean preference toggle."],
      ["slider", "fields", "Continuous numeric value and range track slider."],
    ],
  },
  {
    id: "sec-nav",
    number: "05",
    title: "Navigation & App Shell Chrome",
    shortLabel: "Navigation & Chrome",
    eyebrow: "Navigation & App Shell",
    description:
      "Live App Shell sidebar controls paired with tabs, breadcrumbs, menus, pagination, resizable panes, and scroll areas.",
    entries: [
      [
        "tabs",
        "navigation",
        "Default pill/matched and line-variant view tabs.",
      ],
      [
        "breadcrumb",
        "navigation",
        "Hierarchical trail with ellipsis truncation.",
      ],
      [
        "navigation-menu",
        "navigation",
        "Top-level navigation bar with flyout panel.",
      ],
      ["menubar", "navigation", "Application command menubar with checkboxes."],
      ["pagination", "navigation", "Interactive page navigation strip."],
      [
        "sidebar",
        "shell",
        "Live App Shell sidebar wrapping the Playground canvas.",
      ],
      ["resizable", "shell", "Draggable split-pane layout panels."],
      [
        "scroll-area",
        "shell",
        "Themed vertical and horizontal scroll container.",
      ],
    ],
  },
  {
    id: "sec-data",
    number: "06",
    title: "Data & Schedules",
    shortLabel: "Data & Schedules",
    eyebrow: "Tables, Charts & Calendars",
    description:
      "Sortable contrast audit table with tabular numerals, themed multi-series bar chart, and interactive date-range calendar.",
    entries: [
      ["table", "data", "Sortable contrast audit table with tabular numerals."],
      [
        "chart",
        "data",
        "Recharts multi-series visualization mapped to chart tokens.",
      ],
      [
        "calendar",
        "data",
        "Interactive single-day and date-range month picker.",
      ],
    ],
  },
  {
    id: "sec-overlays",
    number: "07",
    title: "Overlays & Portals",
    shortLabel: "Overlays & Portals",
    eyebrow: "Floating Surfaces & Command",
    description:
      "Interactive launchpad for dialogs, drawers, sheets, popovers, contextual menus, toasts, and a searchable command palette.",
    entries: [
      ["dialog", "overlays", "Modal dialog with form input and close actions."],
      [
        "alert-dialog",
        "overlays",
        "Destructive confirmation modal requiring action.",
      ],
      ["sheet", "overlays", "Edge-anchored slide-over detail sheet."],
      ["drawer", "overlays", "Swipeable bottom drawer panel with drag handle."],
      ["popover", "overlays", "Origin-aware floating popover panel."],
      [
        "hover-card",
        "overlays",
        "Rich preview card triggered on hover or focus.",
      ],
      ["tooltip", "overlays", "Short contextual label on hover or focus."],
      [
        "dropdown-menu",
        "overlays",
        "Grouped action menu with checkboxes and shortcuts.",
      ],
      ["context-menu", "overlays", "Right-click contextual action canvas."],
      [
        "command",
        "overlays",
        "Searchable command palette (inline and Cmd/Ctrl+K).",
      ],
      [
        "toast",
        "overlays",
        "Stacked floating notification toasts above backdrops.",
      ],
    ],
  },
  {
    id: "sec-media",
    number: "08",
    title: "Media & Lists",
    shortLabel: "Media & Lists",
    eyebrow: "Carousel & Structured Lists",
    description:
      "Direction-aware preset carousel and structured release activity list with an opted-in segmented item.",
    entries: [
      [
        "carousel",
        "cards",
        "Keyboard and arrow-controlled Flagship slide deck.",
      ],
      ["item", "cards", "Dense structured list rows with media and actions."],
    ],
  },
  {
    id: "sec-feedback",
    number: "09",
    title: "Feedback & Indicators",
    shortLabel: "Feedback & Indicators",
    eyebrow: "Alerts, Status & Loading",
    description:
      "Inline alerts, status badges, avatar stacks, interactive progress tracking, motion-aware skeletons, and activity spinners.",
    entries: [
      ["alert", "feedback", "Default and destructive inline callout banners."],
      ["badge", "badges", "All stock Badge variants, icons, and counters."],
      ["avatar", "badges", "Avatar sizes, status badges, and stacked groups."],
      [
        "progress",
        "feedback",
        "Interactive progress bar with percentage value.",
      ],
      ["skeleton", "feedback", "Motion-aware loading placeholder geometry."],
      [
        "spinner",
        "feedback",
        "Indeterminate activity spinner in standalone and button uses.",
      ],
    ],
  },
] as const

/** The 9 Curated Canvas sections in display order. */
export const playgroundSections: readonly PlaygroundSectionMeta[] =
  RAW_SECTIONS.map((section) => {
    const components: PlaygroundComponentMeta[] = section.entries.map(
      ([slug, family, description, name]) => ({
        slug,
        name: name ?? titleCase(slug),
        sectionId: section.id,
        family,
        description,
      })
    )
    return {
      id: section.id,
      number: section.number,
      title: section.title,
      shortLabel: section.shortLabel,
      eyebrow: section.eyebrow,
      description: section.description,
      components,
      count: components.length,
    }
  })

/** Non-visual direction context provider exercised by the live LTR/RTL shell switch. */
const directionComponent: PlaygroundComponentMeta = {
  slug: "direction",
  name: "Direction",
  sectionId: "shell",
  family: "context",
  description:
    "DirectionProvider context toggled live between LTR and RTL in the App Shell top bar.",
}

/** All 62 visual vendored components displayed on `/`. */
export const visualPlaygroundComponents: readonly PlaygroundComponentMeta[] =
  playgroundSections.flatMap((section) => section.components)

/** All 63 vendored components in `packages/ui/src/components` (`62` visual + `direction`). */
export const playgroundComponents: readonly PlaygroundComponentMeta[] = [
  ...visualPlaygroundComponents,
  directionComponent,
]

export interface PlaygroundFilterResult {
  readonly query: string
  readonly isFiltering: boolean
  readonly matchedSlugs: ReadonlySet<string>
  readonly matchedSectionIds: ReadonlySet<PlaygroundSectionId>
  readonly matchCount: number
}

/**
 * Case-insensitive search across component slugs, names, families, and
 * descriptions. Returns matched slugs plus parent section IDs so nested
 * containers stay visible (ancestor-safe filtering).
 */
export function filterPlaygroundCatalog(
  rawQuery: string
): PlaygroundFilterResult {
  const query = rawQuery.trim().toLowerCase()
  if (!query) {
    return {
      query: "",
      isFiltering: false,
      matchedSlugs: new Set(visualPlaygroundComponents.map((c) => c.slug)),
      matchedSectionIds: new Set(playgroundSections.map((s) => s.id)),
      matchCount: visualPlaygroundComponents.length,
    }
  }

  const matchedSlugs = new Set<string>()
  const matchedSectionIds = new Set<PlaygroundSectionId>()

  for (const section of playgroundSections) {
    for (const component of section.components) {
      const haystack =
        `${component.slug} ${component.name} ${component.family} ${component.description} ${section.title}`.toLowerCase()
      if (haystack.includes(query)) {
        matchedSlugs.add(component.slug)
        matchedSectionIds.add(section.id)
      }
    }
  }

  return {
    query,
    isFiltering: true,
    matchedSlugs,
    matchedSectionIds,
    matchCount: matchedSlugs.size,
  }
}
