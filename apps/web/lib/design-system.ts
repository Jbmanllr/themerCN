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
    eyebrow: "Section 01 · Cards & Local Primitives",
    description:
      "All 8 Container Framings via frameProps, global <Section>/<SectionSurface> Tier 3 probes, asymmetric CardSurface, open Section scoping isolation, Utility & Token Escape Hatches, BentoGrid, Well, AspectRatio, Accordion, Collapsible, Empty, and Separator.",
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
      ["separator", "shell", "Horizontal and vertical hairline divider."],
    ],
  },
  {
    id: "sec-ai",
    number: "02",
    title: "AI & Agent Workspace",
    shortLabel: "AI & Agent Workspace",
    eyebrow: "Section 02 · Conversational & Agentic Primitives",
    description:
      "Interactive Design System Assistant exercising all 8 AI/Agent elements together: Message, MessageScroller, Bubble, Trace, Attachment, Questionnaire, CodeBlock, and Marker.",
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
    eyebrow: "Section 03 · Buttons, Toggles & State Strip",
    description:
      "All 6 Button variants, sizes, loading/disabled states, joined ButtonGroups, Toggle/ToggleGroup, Kbd shortcut chords, and a static interactive state strip.",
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
    eyebrow: "Section 04 · All 13 Fields Components",
    description:
      "All 4 Field Fill treatments (outlined, filled, underlined, ghost), Law 3 Textarea 16px pill cap, OTP, Combobox, Select, NativeSelect, validation errors, and static state strip.",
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
        "Multi-line text input obeying Law 3 16px pill cap.",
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
    eyebrow: "Section 05 · Navigation & Shell",
    description:
      "Live App Shell <AppSidebar> controls alongside Tabs, Breadcrumb, NavigationMenu flyout, Menubar, interactive Pagination, draggable Resizable split pane, and ScrollArea.",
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
    eyebrow: "Section 06 · Tables, Charts & Calendars",
    description:
      "Sortable Token Contrast Audit Table with tabular numerals, Recharts multi-series Chart reading --chart-1..--chart-5, and interactive date-range Calendar.",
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
    eyebrow: "Section 07 · Floating Surfaces (Z = +2)",
    description:
      "Launchpad for all 11 floating portals proving --surface-floating, --shadow-floating, frosted backdrop blur, and Law 2 sunken-portal blocking.",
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
    eyebrow: "Section 08 · Carousel & Dense Rows",
    description:
      "Interactive Flagship showcase Carousel and <Section>-wrapped ItemGroup release-activity list with an opted-in segmented <Item> + <ItemBody>.",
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
    eyebrow: "Section 09 · Alerts, Status & Loading",
    description:
      "Default and destructive tint-contrast Alerts, Badges, Avatar groups, interactive Progress bar, motion-aware Skeleton, and Spinner.",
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
