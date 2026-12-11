"use client"

import {
  useId,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { Cell, Grid, GridMark } from "@/components/primitives/grid"
import { GridVertices } from "@/components/primitives/grid-vertices"
import { Marks } from "@/components/primitives/marks"
import {
  Page,
  Section,
  SectionBreak,
  SectionDescription,
  SectionEyebrow,
  SectionFooter,
  SectionHeader,
  SectionTitle,
  type MarkFinish,
  type SectionBreakSize,
  type SectionBreakVariant,
  type SectionSpace,
  type SectionTone,
} from "@/components/primitives/section"
import { Well } from "@/components/primitives/well"
import {
  CANVAS_GRID_EDGES_OPTIONS,
  CANVAS_GRID_RULES_OPTIONS,
  CORNER_MARKS_OPTIONS,
  SECTION_GUIDE_OPTIONS,
  isCanvasGridEdges,
  isCanvasGridRules,
  isCornerMarksOption,
  isSectionGuideOption,
  pageGuideToProps,
  type CanvasGridEdges,
  type CanvasGridRules,
  type CornerMarksOption,
  type SectionGuideOption,
} from "@/lib/canvas-layout"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/ui/components/accordion"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@workspace/ui/components/item"
import { Label } from "@workspace/ui/components/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Separator } from "@workspace/ui/components/separator"
import { Switch } from "@workspace/ui/components/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

interface SelectOption<T extends string> {
  readonly value: T
  readonly label: string
}

type AtlasRuleWidthOverride = "theme" | "0px" | "0.5px" | "1px" | "2px"
type AtlasRuleStyleOverride = "solid" | "dashed" | "dotted"
type AtlasRuleColorOverride = "default" | "subtle" | "primary"
type AtlasMarkColorOverride = "cascade" | "border" | "strong" | "primary"
type AtlasMarkSizeOverride = "8px" | "10px" | "14px"
type ItemGroupEdgeOption = "all" | "rounded" | "none"

const RULE_WIDTH_OPTIONS = [
  { value: "theme", label: "Follow Theme", className: "" },
  { value: "0px", label: "0px", className: "[--rule-width:0px]" },
  { value: "0.5px", label: "0.5px", className: "[--rule-width:0.5px]" },
  { value: "1px", label: "1px", className: "[--rule-width:1px]" },
  { value: "2px", label: "2px", className: "[--rule-width:2px]" },
] as const

const DEFAULT_RULE_STYLE_OPTION = {
  value: "solid",
  label: "Solid",
  className: "",
} as const

const RULE_STYLE_OPTIONS = [
  DEFAULT_RULE_STYLE_OPTION,
  { value: "dashed", label: "Dashed", className: "[--rule-style:dashed]" },
  { value: "dotted", label: "Dotted", className: "[--rule-style:dotted]" },
] as const

const BREAK_VARIANT_OPTIONS: readonly SelectOption<SectionBreakVariant>[] = [
  { value: "gap", label: "Gap (open)" },
  { value: "rails", label: "Rails" },
  { value: "hatched", label: "Hatched" },
  { value: "dotted", label: "Dotted" },
]

const BREAK_SIZE_OPTIONS: readonly SelectOption<SectionBreakSize>[] = [
  { value: "sm", label: "Compact (sm)" },
  { value: "default", label: "Default" },
  { value: "lg", label: "Spacious (lg)" },
]

const DEFAULT_RULE_COLOR_OPTION = {
  value: "default",
  label: "Default (--border)",
  className: "",
  tokenLabel: "var(--border)",
} as const

const RULE_COLOR_OPTIONS = [
  DEFAULT_RULE_COLOR_OPTION,
  {
    value: "subtle",
    label: "Subtle (--border-subtle)",
    className: "[--rule-color:var(--border-subtle)]",
    tokenLabel: "var(--border-subtle)",
  },
  {
    value: "primary",
    label: "Accent tint",
    className:
      "[--rule-color:color-mix(in_oklab,var(--primary)_45%,transparent)]",
    tokenLabel: "color-mix(primary 45%)",
  },
] as const

const DEFAULT_MARK_COLOR_OPTION = {
  value: "cascade",
  label: "Default cascade",
  className: "",
  tokenLabel: "auto (border / 36% fg)",
} as const

const MARK_COLOR_OPTIONS = [
  DEFAULT_MARK_COLOR_OPTION,
  {
    value: "border",
    label: "Exact border",
    className: "[--mark-color:var(--border)]",
    tokenLabel: "var(--border)",
  },
  {
    value: "strong",
    label: "Strong foreground",
    className:
      "[--mark-color:color-mix(in_oklab,var(--foreground)_60%,transparent)]",
    tokenLabel: "foreground 60%",
  },
  {
    value: "primary",
    label: "Primary accent",
    className: "[--mark-color:var(--primary)]",
    tokenLabel: "var(--primary)",
  },
] as const

const DEFAULT_MARK_SIZE_OPTION = {
  value: "10px",
  label: "Default (10px)",
  className: "",
} as const

const MARK_SIZE_OPTIONS: readonly {
  readonly value: AtlasMarkSizeOverride
  readonly label: string
  readonly className: string
}[] = [
  { value: "8px", label: "Compact (8px)", className: "[--mark-size:8px]" },
  DEFAULT_MARK_SIZE_OPTION,
  { value: "14px", label: "Large (14px)", className: "[--mark-size:14px]" },
]

const ITEM_GROUP_EDGE_OPTIONS: readonly SelectOption<ItemGroupEdgeOption>[] = [
  { value: "all", label: "All edges" },
  { value: "rounded", label: "Rounded" },
  { value: "none", label: "Inner only" },
]

const TABLE_RULES_OPTIONS: readonly SelectOption<CanvasGridRules>[] = [
  { value: "rows cols", label: "Rows + cols" },
  { value: "rows", label: "Rows only" },
  { value: "cols", label: "Cols only" },
  { value: "none", label: "No rules" },
]

const TABLE_EDGES_OPTIONS: readonly SelectOption<CanvasGridEdges>[] = [
  { value: "all", label: "All edges" },
  { value: "rounded", label: "Rounded" },
  { value: "flush", label: "Flush" },
  { value: "none", label: "Inner only" },
]

function isAtlasRuleWidthOverride(
  value: string | null
): value is AtlasRuleWidthOverride {
  return (
    value === "theme" ||
    value === "0px" ||
    value === "0.5px" ||
    value === "1px" ||
    value === "2px"
  )
}

function isAtlasRuleStyleOverride(
  value: string | null
): value is AtlasRuleStyleOverride {
  return value === "solid" || value === "dashed" || value === "dotted"
}

function isSectionBreakVariant(
  value: string | null
): value is SectionBreakVariant {
  return (
    value === "gap" ||
    value === "rails" ||
    value === "hatched" ||
    value === "dotted"
  )
}

function isSectionBreakSize(value: string | null): value is SectionBreakSize {
  return value === "sm" || value === "default" || value === "lg"
}

function isAtlasRuleColorOverride(
  value: string | null
): value is AtlasRuleColorOverride {
  return value === "default" || value === "subtle" || value === "primary"
}

function isAtlasMarkColorOverride(
  value: string | null
): value is AtlasMarkColorOverride {
  return (
    value === "cascade" ||
    value === "border" ||
    value === "strong" ||
    value === "primary"
  )
}

function isAtlasMarkSizeOverride(
  value: string | null
): value is AtlasMarkSizeOverride {
  return value === "8px" || value === "10px" || value === "14px"
}

function isItemGroupEdgeOption(
  value: string | null
): value is ItemGroupEdgeOption {
  return value === "all" || value === "rounded" || value === "none"
}

const GUIDE_SPECIMENS: readonly {
  readonly guide: SectionGuideOption
  readonly title: string
  readonly snippet: string
  readonly summary: string
}[] = [
  {
    guide: "none",
    title: "Open",
    snippet: "<Page>",
    summary:
      "Calm default. Subgrid sections separate through band tone and vertical space alone.",
  },
  {
    guide: "ruled",
    title: "Ruled",
    snippet: "<Page breaks>",
    summary:
      "Full-width horizontal breaks between stacked sections without vertical rails.",
  },
  {
    guide: "rails",
    title: "Rails",
    snippet: "<Page rails>",
    summary:
      "Continuous vertical content rails only — no horizontal breaks between bands.",
  },
  {
    guide: "grid",
    title: "Grid",
    snippet: "<Page rails breaks>",
    summary:
      "Full architectural grid combining vertical content rails and horizontal section breaks.",
  },
]

const TONE_SPECIMENS: readonly {
  readonly id: string
  readonly tone: SectionTone
  readonly bare?: boolean
  readonly bleed?: boolean
  readonly marks?: MarkFinish
  readonly snippet: string
  readonly summary: string
}[] = [
  {
    id: "default",
    tone: "default",
    snippet: '<Section tone="default">',
    summary: "Transparent canvas inheriting --background.",
  },
  {
    id: "muted",
    tone: "muted",
    snippet: '<Section tone="muted">',
    summary: "Soft muted wash for alternating editorial rhythm.",
  },
  {
    id: "accent",
    tone: "accent",
    marks: "none",
    snippet: '<Section tone="accent" marks="none">',
    summary: "Subtle primary wash suppressing inherited page marks locally.",
  },
  {
    id: "bare",
    tone: "default",
    bare: true,
    snippet: "<Section bare>",
    summary:
      "Opts out of page rails, breaks, and marks — creates an open visual breath.",
  },
  {
    id: "inverted",
    tone: "inverted",
    bleed: true,
    snippet: '<Section tone="inverted"> + data-bleed',
    summary:
      "High-contrast inverted band with a direct data-bleed child spanning grid-column: full.",
  },
]

const SPACE_SPECIMENS: readonly {
  readonly space: SectionSpace
  readonly tokenValue: string
  readonly summary: string
}[] = [
  { space: "none", tokenValue: "0px", summary: "Flush media & zero-gap bands" },
  { space: "sm", tokenValue: "2.25rem", summary: "Compact utility strips" },
  {
    space: "default",
    tokenValue: "3.5rem",
    summary: "Standard editorial band",
  },
  { space: "lg", tokenValue: "5rem", summary: "Airy hero & milestone bands" },
]

const MARK_SPECIMENS: readonly {
  readonly id: string
  readonly guide: SectionGuideOption
  readonly marks: MarkFinish
  readonly title: string
  readonly snippet: string
  readonly summary: string
}[] = [
  {
    id: "extend",
    guide: "grid",
    marks: "extend",
    title: "Extend (Overshoot)",
    snippet: '<Page rails breaks marks="extend">',
    summary:
      "Extends border lines past outer corners with identical width and color — zero alpha overlap.",
  },
  {
    id: "crosshair",
    guide: "grid",
    marks: "crosshair",
    title: "Crosshair",
    snippet: '<Page rails breaks marks="crosshair">',
    summary:
      "Centered + registration marks aligned to --rule-width at every corner intersection.",
  },
  {
    id: "brackets-grid",
    guide: "grid",
    marks: "brackets",
    title: "Brackets on Grid",
    snippet: '<Page rails breaks marks="brackets">',
    summary:
      "Crisp L-shaped corner brackets anchoring outer corners along active rails and breaks.",
  },
  {
    id: "brackets-open",
    guide: "none",
    marks: "brackets",
    title: "Viewfinder (Open + Brackets)",
    snippet: '<Page marks="brackets">',
    summary:
      "Frames an open band at its four corners without enclosing the band in full borders.",
  },
  {
    id: "crop",
    guide: "grid",
    marks: "crop",
    title: "Crop Marks",
    snippet: '<Page rails breaks marks="crop">',
    summary:
      "Detached print crop ticks separated by --mark-offset matching the active rule token.",
  },
  {
    id: "dots",
    guide: "grid",
    marks: "dots",
    title: "Nodal Dots",
    snippet: '<Page rails breaks marks="dots">',
    summary:
      "Centered micro nodes at each corner scaling smoothly with --mark-width.",
  },
]

const BREAK_GALLERY_SPECIMENS: readonly {
  readonly id: string
  readonly variant: SectionBreakVariant
  readonly bleed?: boolean
  readonly title: string
  readonly snippet: string
  readonly summary: string
}[] = [
  {
    id: "gap",
    variant: "gap",
    title: "Gap (Open Breather)",
    snippet: '<SectionBreak variant="gap" />',
    summary:
      "Pure vertical cadence between bands — interrupts continuous rails cleanly with zero chrome.",
  },
  {
    id: "rails",
    variant: "rails",
    title: "Rails (Continuous Track)",
    snippet: '<SectionBreak variant="rails" />',
    summary:
      "Extends vertical page rails through empty architectural space while keeping rail corner marks uninterrupted.",
  },
  {
    id: "hatched",
    variant: "hatched",
    title: "Hatched (45° Integer Tile)",
    snippet: '<SectionBreak variant="hatched" />',
    summary:
      "Anti-aliased 10px integer-tile 45° hatch inside the subgrid content track with zero double seams against broken sections.",
  },
  {
    id: "dotted-bleed",
    variant: "dotted",
    bleed: true,
    title: "Dotted (Full-Width Bleed)",
    snippet: '<SectionBreak variant="dotted" bleed />',
    summary:
      "Radial micro-dot field spanning grid-column: full from edge to edge, driven purely by --pattern-* and --rule-* tokens.",
  },
]

const ORPHAN_PROOF_CELLS = [
  { index: 1, title: "Cell 1 of 5", detail: "Right + bottom rules" },
  { index: 2, title: "Cell 2 of 5", detail: "Single-width interior seams" },
  { index: 3, title: "Cell 3 of 5", detail: "Outer perimeter frame" },
  { index: 4, title: "Cell 4 of 5", detail: "Transparent grid backing" },
  { index: 5, title: "Cell 5 of 5", detail: "Slot 6 stays transparent" },
] as const

const VENDORED_ITEMS_1D = [
  {
    id: "tokens",
    title: "Single-Owner Rule Tokens",
    description:
      "ItemGroup reads --rule-width, --rule-style, and --rule-color directly via CSS Bridge.",
    badge: "0 edits",
  },
  {
    id: "list-a11y",
    title: "Preserves List Semantics",
    description:
      'Keeps native role="list" on ItemGroup and role="listitem" on direct Item rows.',
    badge: "WCAG AA",
  },
  {
    id: "radius",
    title: "Automatic Corner Flattening",
    description:
      "Inner Item radii drop to 0px while outer edges follow data-edges.",
    badge: "CSS only",
  },
] as const

const VENDORED_ITEMS_2D = [
  {
    id: "grid-1",
    title: "Page Subgrid",
    description: "3-track [full] / [content] layout",
    badge: "0 JS",
  },
  {
    id: "grid-2",
    title: "Grid Partitions",
    description: "rules × edges orthogonal matrix",
    badge: "0 JS",
  },
  {
    id: "grid-3",
    title: "Unified Marks",
    description: "5 finishes across Page, Grid & Marks",
    badge: "0 JS",
  },
  {
    id: "grid-4",
    title: "Opt-in Vertices",
    description: "9 measured roles on demand",
    badge: "Client",
  },
] as const

const VENDORED_TABLE_ROWS = [
  {
    primitive: "ItemGroup",
    attrs: 'data-rules="rows cols" data-cols=""',
    scope: "1D list & 2D grid list",
  },
  {
    primitive: "Table",
    attrs: 'data-rules="rows cols" data-edges="all"',
    scope: "Cell & outer frame rules",
  },
  {
    primitive: "Accordion",
    attrs: 'data-rules="rows" data-edges="flush"',
    scope: "Rail-to-rail or sharp frame",
  },
] as const

const TOKEN_SUMMARY = [
  {
    name: "--rule-width",
    fallback: "var(--ui-control-border-width, var(--border-width, 1px))",
  },
  { name: "--rule-style", fallback: "solid" },
  { name: "--rule-color", fallback: "var(--border)" },
  { name: "--mark-width", fallback: "var(--rule-width)" },
  { name: "--mark-color", fallback: "border (extend/crop) · 36% fg (accents)" },
  { name: "--mark-size", fallback: "10px" },
  { name: "--mark-offset", fallback: "4px" },
  {
    name: "--edge-radius",
    fallback: "var(--cards-radius, var(--radius-outer))",
  },
  { name: "--break-size", fallback: "3rem (sm: 1.5rem · lg: 5rem)" },
  { name: "--pattern-size", fallback: "10px" },
  { name: "--pattern-color", fallback: "var(--rule-color)" },
  { name: "--hatch-angle", fallback: "315deg" },
] as const

const REFERENCE_ROWS = [
  {
    element: "<Page>",
    props:
      'as="div | main" · rails · breaks · marks="none | extend | crosshair | brackets | crop | dots" · width="default | wide | full"',
    tokens: "--page-gutter, --page-content, --rule-*, --mark-*",
    ownership:
      "Pure RSC 3-track CSS subgrid coordinating page rails, full-width or rail-clipped breaks, and section marks.",
  },
  {
    element: "<Section>",
    props:
      'as · tone="default | muted | accent | inverted" · space="none | sm | default | lg" · bare · marks',
    tokens: "--section-space, --rule-width, --rule-color, --mark-*",
    ownership:
      "Pure RSC subgrid band placing direct children on [content] (or [full] via data-bleed) with zero wrapper nesting.",
  },
  {
    element: "<SectionBreak>",
    props:
      'variant="gap | rails | hatched | dotted" · size="sm | default | lg" · bleed · decorative',
    tokens:
      "--break-size, --rule-*, --pattern-size, --pattern-stroke, --pattern-color, --hatch-angle",
    ownership:
      "Pure RSC subgrid-native inter-section band inheriting Page rails and breaks with zero double seams and 0 JS.",
  },
  {
    element: "<SectionHeader> / <SectionFooter>",
    props: 'align="start | center" · ruled (on SectionFooter)',
    tokens: "--rule-width, --rule-style, --rule-color",
    ownership:
      "Semantic editorial header (inline-size container action grid) and optional top-ruled footer.",
  },
  {
    element: "<Grid>",
    props:
      'columns · min · rules="none | rows | cols | rows cols" · edges="none | all | rounded | flush" · marks · markOverlay',
    tokens: "--cols, --cell-min, --rule-*, --edge-radius, --mark-*",
    ownership:
      "Pure RSC local partition grid with 0-JS 4-corner marks, orphan-safe seams, and @scope-isolated nesting.",
  },
  {
    element: "<Cell>",
    props: "span · rowSpan · padded (default true)",
    tokens: "--span, --row-span, --cell-pad",
    ownership:
      "Grid cell with safe min(--span, --cols) clamping, row spanning, and opt-out padded={false} for nested grids.",
  },
  {
    element: "<Marks>",
    props:
      'finish="none | extend | crosshair | brackets | crop | dots" · as="div | section | figure"',
    tokens:
      "--mark-width, --mark-color, --mark-size, --mark-offset, --mark-dot-size",
    ownership:
      "Pure RSC standalone 4-corner marks frame wrapping any surface or vendored component with zero JS.",
  },
  {
    element: "<GridMark>",
    props: 'col · row · finish="crosshair | dots" (1-based CSS grid lines)',
    tokens:
      "--mark-col, --mark-row, --rule-width, --mark-size, --mark-color, --mark-dot-size",
    ownership:
      "Pure RSC explicit intersection mark pinned directly onto any CSS grid line (outer or interior) in LTR and RTL with 0 JS.",
  },
  {
    element: "<GridVertices />",
    props: "Passed via <Grid markOverlay={<GridVertices />} />",
    tokens: "--_gv-x, --_gv-y, --rule-width, --mark-*",
    ownership:
      "Standalone opt-in client overlay painting all 9 subpixel topological vertex roles (tl/tr/bl/br/t/b/l/r/x).",
  },
  {
    element: "ItemGroup / Table / Accordion",
    props: "data-rules · data-edges · data-cols (0 edits to packages/ui)",
    tokens: "--rule-width, --rule-style, --rule-color, --edge-radius, --cols",
    ownership:
      "Transversal CSS Bridge attributes enabling crisp partition rules and outer edges on untouched vendored UI.",
  },
] as const

function AtlasSelectField<T extends string>({
  id,
  label,
  ariaLabel,
  value,
  items,
  widthClass,
  onValueChange,
}: {
  readonly id: string
  readonly label: string
  readonly ariaLabel: string
  readonly value: T
  readonly items: readonly SelectOption<T>[]
  readonly widthClass: string
  readonly onValueChange: (value: string | null) => void
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select items={items} value={value} onValueChange={onValueChange}>
        <SelectTrigger
          id={id}
          size="sm"
          aria-label={ariaLabel}
          className={widthClass}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

function SubsectionHeader({
  title,
  description,
}: {
  readonly title: string
  readonly description: string
}) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="font-heading text-base font-semibold tracking-tight text-foreground">
        {title}
      </h3>
      <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
    </div>
  )
}

function SpecimenBlock({
  title,
  snippet,
  summary,
  stage = false,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  readonly title: string
  readonly snippet: string
  readonly summary: string
  readonly stage?: boolean
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)} {...props}>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h4 className="text-sm font-medium text-foreground">{title}</h4>
          <code className="font-mono text-xs text-muted-foreground">
            {snippet}
          </code>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {summary}
        </p>
      </div>
      {stage ? (
        <div className="rounded-lg bg-muted/25 p-3">{children}</div>
      ) : (
        children
      )}
    </div>
  )
}

function MiniBand({
  tone = "default",
  bare = false,
  marks,
  children,
}: {
  readonly tone?: SectionTone
  readonly bare?: boolean
  readonly marks?: MarkFinish
  readonly children: ReactNode
}) {
  return (
    <Section
      as="div"
      tone={tone}
      bare={bare}
      marks={marks}
      space="sm"
      className="[--section-space:0.875rem]"
    >
      <div className="px-3">{children}</div>
    </Section>
  )
}

function PartitionCell({
  title,
  detail,
  span,
  rowSpan,
  monoTitle = false,
  className,
  ...props
}: Omit<ComponentProps<typeof Cell>, "title"> & {
  readonly title: string
  readonly detail: string
  readonly monoTitle?: boolean
}) {
  return (
    <Cell
      span={span}
      rowSpan={rowSpan}
      className={cn(
        "flex flex-col gap-0.5 bg-background [--cell-pad:0.875rem]",
        className
      )}
      {...props}
    >
      <span
        className={cn(
          "text-xs font-medium text-foreground",
          monoTitle && "font-mono"
        )}
      >
        {title}
      </span>
      <span className="text-xs text-muted-foreground">{detail}</span>
    </Cell>
  )
}

function PageAndSectionDemo() {
  return (
    <div
      data-testid="atlas-section-guides"
      className="flex min-w-0 flex-col gap-8"
    >
      <SubsectionHeader
        title="1. Page & Section (2×2 Subgrid Geometry, Tones, Bare & Bleed)"
        description="Compose <Page rails breaks> across four orthogonal line geometries with zero wrapper elements. Every direct <Section> joins the 3-track subgrid automatically."
      />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {GUIDE_SPECIMENS.map((specimen) => {
          const { rails, breaks } = pageGuideToProps(specimen.guide)
          return (
            <SpecimenBlock
              key={specimen.guide}
              data-atlas-guide={specimen.guide}
              title={specimen.title}
              snippet={specimen.snippet}
              summary={specimen.summary}
              stage
            >
              <Page
                rails={rails}
                breaks={breaks}
                width="full"
                className="[--page-gutter:1rem]"
              >
                <MiniBand tone="default">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground">
                      Band 1 · default
                    </span>
                    <code className="font-mono text-muted-foreground">
                      grid-column: content
                    </code>
                  </div>
                </MiniBand>
                <MiniBand tone="muted">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground">
                      Band 2 · muted
                    </span>
                    <span className="text-muted-foreground">
                      Subgrid sibling
                    </span>
                  </div>
                </MiniBand>
              </Page>
            </SpecimenBlock>
          )
        })}
      </div>

      <div
        data-testid="atlas-section-tones-layouts"
        className="flex min-w-0 flex-col gap-4"
      >
        <div className="flex flex-col gap-1">
          <h4 className="text-sm font-medium text-foreground">
            Tones, &lt;Section bare&gt;, data-bleed &amp; Local Mark Override
          </h4>
          <p className="text-xs text-muted-foreground">
            Shift emphasis with{" "}
            <code className="font-mono text-foreground">tone</code>, opt a band
            out of rails and breaks with{" "}
            <code className="font-mono text-foreground">bare</code>, suppress
            marks with{" "}
            <code className="font-mono text-foreground">
              marks=&quot;none&quot;
            </code>
            , or let any direct child span full width via{" "}
            <code className="font-mono text-foreground">data-bleed</code>.
          </p>
        </div>

        <div className="rounded-lg bg-muted/25 p-5">
          <Page
            rails
            breaks
            marks="crosshair"
            className="[--page-content:38rem] [--page-gutter:1.25rem]"
          >
            {TONE_SPECIMENS.map((item) => (
              <Section
                key={item.id}
                as="div"
                tone={item.tone}
                bare={item.bare}
                marks={item.marks}
                space="sm"
                className="gap-y-2 [--section-space:0.875rem]"
              >
                {item.bleed ? (
                  <div
                    data-bleed=""
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 text-xs"
                  >
                    <code className="font-mono font-medium">
                      {item.snippet}
                    </code>
                    <span className="opacity-80">{item.summary}</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 text-xs">
                    <code className="font-mono font-medium">
                      {item.snippet}
                    </code>
                    <span className="text-muted-foreground">
                      {item.summary}
                    </span>
                  </div>
                )}
                {item.id === "muted" && (
                  <SectionFooter ruled className="px-3 text-xs">
                    <code className="font-mono">
                      &lt;SectionFooter ruled&gt;
                    </code>
                    <span>Single rule token</span>
                  </SectionFooter>
                )}
              </Section>
            ))}
          </Page>
        </div>
      </div>

      <div
        data-testid="atlas-section-space"
        className="flex min-w-0 flex-col gap-3"
      >
        <div className="flex flex-col gap-1">
          <h4 className="text-sm font-medium text-foreground">
            Section Vertical Space Cadence
          </h4>
          <p className="text-xs text-muted-foreground">
            Control band padding directly via{" "}
            <code className="font-mono text-foreground">
              space=&quot;none | sm | default | lg&quot;
            </code>
            ; default adapts automatically to Theme density.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SPACE_SPECIMENS.map((item) => (
            <div
              key={item.space}
              className="flex min-w-0 flex-col justify-between gap-2 rounded-lg bg-muted/25 p-3"
            >
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <code className="font-mono font-medium text-foreground">
                  space=&quot;{item.space}&quot;
                </code>
                <span className="font-mono text-muted-foreground">
                  {item.tokenValue}
                </span>
              </div>
              <Page
                rails
                breaks
                width="full"
                className="[--page-gutter:0.5rem]"
              >
                <Section as="div" tone="muted" space={item.space}>
                  <div className="bg-background px-2.5 py-1.5 text-xs text-muted-foreground">
                    {item.summary}
                  </div>
                </Section>
              </Page>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function CornerMarksDemo() {
  const idPrefix = useId()
  const [guide, setGuide] = useState<SectionGuideOption>("grid")
  const [marks, setMarks] = useState<CornerMarksOption>("brackets")
  const [markSize, setMarkSize] = useState<AtlasMarkSizeOverride>("10px")
  const [exactVertices, setExactVertices] = useState(false)

  const activeSizeOption =
    MARK_SIZE_OPTIONS.find((item) => item.value === markSize) ??
    DEFAULT_MARK_SIZE_OPTION
  const guideProps = pageGuideToProps(guide)

  const activeExactVertices = marks !== "none" && exactVertices
  const liveSnippet = `<Grid rules="rows cols" edges="all"${marks === "none" ? "" : ` marks="${marks}"`}${activeExactVertices ? " markOverlay={<GridVertices />}" : ""}>`

  return (
    <div
      data-testid="atlas-corner-marks"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="2. Unified 5-Finish Marks & Standalone <Marks>"
        description="One CSS mark engine powers <Page>, <Section>, <Grid>, and standalone <Marks> with zero JavaScript by default. Toggle Exact vertices to opt into <GridVertices /> for all 9 interior topologies."
      />

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-xl bg-muted/35 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <AtlasSelectField
              id={`${idPrefix}-marks-guide`}
              label="Page guide"
              ariaLabel="Corner marks sandbox page guide"
              value={guide}
              items={SECTION_GUIDE_OPTIONS}
              widthClass="w-32"
              onValueChange={(next) => {
                if (isSectionGuideOption(next)) setGuide(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-marks-finish`}
              label="Mark finish"
              ariaLabel="Corner marks sandbox mark finish"
              value={marks}
              items={CORNER_MARKS_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isCornerMarksOption(next)) setMarks(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-marks-size`}
              label="Mark size"
              ariaLabel="Corner marks sandbox mark size"
              value={markSize}
              items={MARK_SIZE_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isAtlasMarkSizeOverride(next)) setMarkSize(next)
              }}
            />
            <div className="flex h-8 items-center gap-2 ps-1">
              <Switch
                id="atlas-marks-exact-vertices"
                size="sm"
                checked={activeExactVertices}
                disabled={marks === "none"}
                onCheckedChange={setExactVertices}
              />
              <Label htmlFor="atlas-marks-exact-vertices">
                Exact vertices (&lt;GridVertices /&gt;)
              </Label>
            </div>
          </div>
          <code className="font-mono text-xs text-muted-foreground">
            {liveSnippet}
          </code>
        </div>

        <div
          data-testid="atlas-corner-marks-stage"
          className={cn(
            "flex flex-col gap-6 rounded-lg bg-muted/25 p-6",
            activeSizeOption.className
          )}
        >
          <Page
            rails={guideProps.rails}
            breaks={guideProps.breaks}
            marks={marks}
            width="full"
            className="[--page-gutter:1.25rem]"
          >
            <MiniBand tone="default">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-foreground">
                  Upper section
                </span>
                <code className="font-mono text-muted-foreground">
                  rails={String(guideProps.rails)} · breaks=
                  {String(guideProps.breaks)} · marks=&quot;{marks}&quot;
                </code>
              </div>
            </MiniBand>
            <MiniBand tone="muted">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-foreground">
                  Lower section
                </span>
                <code className="font-mono text-muted-foreground">
                  0-JS ::after corner marks
                </code>
              </div>
            </MiniBand>
          </Page>

          <div
            data-testid="atlas-corner-marks-grid-stage"
            className="flex flex-col gap-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                Complex multi-span &lt;Grid&gt; (
                {activeExactVertices
                  ? "Opt-in <GridVertices /> · all 9 roles: ┌ ┐ └ ┘ ┬ ┴ ├ ┤ ┼"
                  : "0-JS CSS default · 4 outer corners, 0 observers"}
                )
              </span>
              <code className="font-mono">
                --cols: 4 · span=2 rowSpan=2 · span=3
              </code>
            </div>
            <div className="p-5">
              <Grid
                rules="rows cols"
                edges="all"
                marks={marks}
                markOverlay={activeExactVertices ? <GridVertices /> : undefined}
                className="[--cols:1] md:[--cols:4]"
              >
                <PartitionCell
                  span={2}
                  rowSpan={2}
                  title="Hero Span (2×2)"
                  detail="Outer ┌ + interior ├ & ┴ seams"
                  className="min-h-32 justify-between [--cell-pad:1rem]"
                />
                <PartitionCell
                  title="Top Mid (1×1)"
                  detail="Top ┬ + interior ┼"
                  className="[--cell-pad:1rem]"
                />
                <PartitionCell
                  title="Top End (1×1)"
                  detail="Outer ┐ + right ┤"
                  className="[--cell-pad:1rem]"
                />
                <PartitionCell
                  title="Center (1×1)"
                  detail="Interior ├, ┼, ┴"
                  className="[--cell-pad:1rem]"
                />
                <PartitionCell
                  title="Mid End (1×1)"
                  detail="Right ┤ + interior ┴"
                  className="[--cell-pad:1rem]"
                />
                <PartitionCell
                  title="Footer Lead (1×1)"
                  detail="Left ├ + bottom ┴"
                  className="[--cell-pad:1rem]"
                />
                <PartitionCell
                  span={3}
                  title="Footer Wide (3×1)"
                  detail="Interior ┬ & ┴ + outer ┘"
                  className="[--cell-pad:1rem]"
                />
              </Grid>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <SpecimenBlock
          data-testid="atlas-standalone-marks"
          title="Standalone <Marks> Wrapper (0 JS)"
          snippet='<Marks finish="crosshair"><Card /></Marks>'
          summary="Frames any untouched vendored component with 4-corner marks and sharpens its outer radius automatically."
          stage
        >
          <div className="p-5">
            <Marks finish="crosshair">
              <Card size="sm">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-2">
                    <span>Framed Vendored Card</span>
                    <Badge variant="outline">0 JS</Badge>
                  </CardTitle>
                  <CardDescription>
                    Wrapped directly in{" "}
                    <code className="font-mono text-xs">
                      &lt;Marks finish=&quot;crosshair&quot;&gt;
                    </code>{" "}
                    with zero observers or modifications to{" "}
                    <code className="font-mono text-xs">packages/ui</code>.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Well size="sm">
                    <span className="font-mono text-xs text-muted-foreground">
                      data-marks-frame + data-marks=&quot;crosshair&quot;
                    </span>
                  </Well>
                </CardContent>
              </Card>
            </Marks>
          </div>
        </SpecimenBlock>

        <SpecimenBlock
          data-testid="atlas-opt-in-vertices-specimen"
          title="Opt-in <GridVertices /> Overlay"
          snippet='<Grid rules="rows cols" edges="all" marks="crosshair" markOverlay={<GridVertices />}>'
          summary="Mounts a sibling vertex layer outside clip bounds and atomically suppresses static ::after corners once measured."
          stage
        >
          <div className="p-5">
            <Grid
              rules="rows cols"
              edges="all"
              marks="crosshair"
              markOverlay={<GridVertices />}
              className="[--cols:1] sm:[--cols:3]"
            >
              <PartitionCell
                rowSpan={2}
                title="Lead Span (1×2)"
                detail="Row span · interior ├"
                className="justify-between"
              />
              <PartitionCell title="Cell B" detail="Top ┬ + interior ┼" />
              <PartitionCell title="Cell C" detail="Outer ┐ + right ┤" />
              <PartitionCell title="Cell D" detail="Interior ┼ + bottom ┴" />
              <PartitionCell title="Cell E" detail="Outer ┘ vertex" />
            </Grid>
          </div>
        </SpecimenBlock>
      </div>

      <SpecimenBlock
        data-testid="atlas-grid-mark-specimen"
        title="Pure-CSS Explicit <GridMark col={x} row={y} /> (0 JS)"
        snippet="<GridMark col={1} row={1} /> · <GridMark col={2} row={2} /> · <GridMark col={4} row={3} />"
        summary="Pin crosshair or dot marks directly onto any 1-based CSS grid line — outer corners or interior intersections — with zero rows prop, zero ResizeObserver, and pixel-exact LTR + RTL alignment."
        stage
      >
        <div className="grid grid-cols-1 gap-8 p-5 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                Crosshair pins (outer + interior lines)
              </span>
              <code className="font-mono">(1,1) · (2,2) · (3,2) · (4,3)</code>
            </div>
            <div className="p-3">
              <Grid
                columns={3}
                rules="rows cols"
                edges="all"
                data-testid="atlas-grid-mark-crosshair-grid"
              >
                <GridMark col={1} row={1} />
                <GridMark col={2} row={2} />
                <GridMark col={3} row={2} />
                <GridMark col={4} row={3} />
                <PartitionCell title="1,1" detail="Outer top-start" monoTitle />
                <PartitionCell title="2,1" detail="Interior col 2" monoTitle />
                <PartitionCell title="3,1" detail="Interior col 3" monoTitle />
                <PartitionCell title="1,2" detail="Row 2 start" monoTitle />
                <PartitionCell
                  title="2,2"
                  detail="Between (2,2)&(3,2)"
                  monoTitle
                />
                <PartitionCell
                  title="3,2"
                  detail="Outer bottom-end"
                  monoTitle
                />
              </Grid>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                Nodal dot pins (finish=&quot;dots&quot;)
              </span>
              <code className="font-mono">(1,1) · (2,2) · (3,3)</code>
            </div>
            <div className="p-3">
              <Grid
                columns={2}
                rules="rows cols"
                edges="all"
                data-testid="atlas-grid-mark-dots-grid"
              >
                <GridMark col={1} row={1} finish="dots" />
                <GridMark col={2} row={2} finish="dots" />
                <GridMark col={3} row={3} finish="dots" />
                <PartitionCell title="A" detail="Corner (1,1)" monoTitle />
                <PartitionCell
                  title="B"
                  detail="Shared center (2,2)"
                  monoTitle
                />
                <PartitionCell title="C" detail="Zero JS overlay" monoTitle />
                <PartitionCell title="D" detail="Corner (3,3)" monoTitle />
              </Grid>
            </div>
          </div>
        </div>
      </SpecimenBlock>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {MARK_SPECIMENS.map((specimen) => {
          const { rails, breaks } = pageGuideToProps(specimen.guide)
          return (
            <SpecimenBlock
              key={specimen.id}
              data-atlas-mark={specimen.id}
              title={specimen.title}
              snippet={specimen.snippet}
              summary={specimen.summary}
              stage
            >
              <div className="p-2">
                <Page
                  rails={rails}
                  breaks={breaks}
                  marks={specimen.marks}
                  width="full"
                  className="[--page-gutter:1rem]"
                >
                  <MiniBand tone="default">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-foreground">
                        Band 1 · default
                      </span>
                      <code className="font-mono text-muted-foreground">
                        marks=&quot;{specimen.marks}&quot;
                      </code>
                    </div>
                  </MiniBand>
                  <MiniBand tone="muted">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-foreground">
                        Band 2 · muted
                      </span>
                      <span className="text-muted-foreground">
                        {specimen.guide}
                      </span>
                    </div>
                  </MiniBand>
                </Page>
              </div>
            </SpecimenBlock>
          )
        })}
      </div>
    </div>
  )
}

function SectionBreaksDemo() {
  const idPrefix = useId()
  const [variant, setVariant] = useState<SectionBreakVariant>("hatched")
  const [size, setSize] = useState<SectionBreakSize>("default")
  const [guide, setGuide] = useState<SectionGuideOption>("grid")
  const [marks, setMarks] = useState<CornerMarksOption>("extend")
  const [bleed, setBleed] = useState(false)

  const guideProps = pageGuideToProps(guide)
  const canBleed = variant === "hatched" || variant === "dotted"
  const activeBleed = canBleed && bleed
  const liveSnippet = `<SectionBreak variant="${variant}"${size === "default" ? "" : ` size="${size}"`}${activeBleed ? " bleed" : ""} />`

  return (
    <div
      data-testid="atlas-section-breaks"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="3. Inter-Section Breaks (<SectionBreak> · 0 JS)"
        description="Subgrid-native architectural rhythm strips placed directly inside <Page>. Inherits --page-content and --rule-* automatically, suppresses duplicate horizontal borders against broken <Section> siblings, keeps rail marks continuous, and collapses gracefully on narrow viewports."
      />

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-xl bg-muted/35 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <AtlasSelectField
              id={`${idPrefix}-break-variant`}
              label="Break variant"
              ariaLabel="Section break sandbox variant"
              value={variant}
              items={BREAK_VARIANT_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isSectionBreakVariant(next)) setVariant(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-break-size`}
              label="Break size"
              ariaLabel="Section break sandbox size"
              value={size}
              items={BREAK_SIZE_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isSectionBreakSize(next)) setSize(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-break-guide`}
              label="Page guide"
              ariaLabel="Section break sandbox page guide"
              value={guide}
              items={SECTION_GUIDE_OPTIONS}
              widthClass="w-32"
              onValueChange={(next) => {
                if (isSectionGuideOption(next)) setGuide(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-break-marks`}
              label="Corner marks"
              ariaLabel="Section break sandbox corner marks"
              value={marks}
              items={CORNER_MARKS_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isCornerMarksOption(next)) setMarks(next)
              }}
            />
            <div className="flex h-8 items-center gap-2 ps-1">
              <Switch
                id="atlas-section-break-bleed"
                size="sm"
                checked={activeBleed}
                disabled={!canBleed}
                onCheckedChange={setBleed}
              />
              <Label htmlFor="atlas-section-break-bleed">
                Full-width bleed
              </Label>
            </div>
          </div>
          <code className="font-mono text-xs text-muted-foreground">
            {liveSnippet}
          </code>
        </div>

        <div
          data-testid="atlas-section-breaks-stage"
          className="rounded-lg bg-muted/25 p-6"
        >
          <Page
            rails={guideProps.rails}
            breaks={guideProps.breaks}
            marks={marks}
            width="full"
            className="[--page-gutter:1.25rem]"
          >
            <MiniBand tone="default">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-foreground">
                  Upper &lt;Section&gt; · default
                </span>
                <code className="font-mono text-muted-foreground">
                  rails={String(guideProps.rails)} · breaks=
                  {String(guideProps.breaks)}
                </code>
              </div>
            </MiniBand>

            <SectionBreak
              variant={variant}
              size={size}
              bleed={activeBleed}
              data-testid="atlas-section-break-live"
            />

            <MiniBand tone="muted">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-foreground">
                  Lower &lt;Section&gt; · muted
                </span>
                <code className="font-mono text-muted-foreground">
                  Zero double border · 100% CSS subgrid
                </code>
              </div>
            </MiniBand>
          </Page>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {BREAK_GALLERY_SPECIMENS.map((specimen) => (
          <SpecimenBlock
            key={specimen.id}
            data-atlas-break={specimen.id}
            title={specimen.title}
            snippet={specimen.snippet}
            summary={specimen.summary}
            stage
          >
            <div className="p-2">
              <Page
                rails
                breaks
                marks="extend"
                width="full"
                className="[--page-gutter:1rem]"
              >
                <MiniBand tone="default">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground">Band A</span>
                    <code className="font-mono text-muted-foreground">
                      variant=&quot;{specimen.variant}&quot;
                    </code>
                  </div>
                </MiniBand>
                <SectionBreak
                  variant={specimen.variant}
                  bleed={specimen.bleed}
                />
                <MiniBand tone="muted">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground">Band B</span>
                    <span className="text-muted-foreground">
                      {specimen.bleed
                        ? "grid-column: full"
                        : "grid-column: content"}
                    </span>
                  </div>
                </MiniBand>
              </Page>
            </div>
          </SpecimenBlock>
        ))}
      </div>
    </div>
  )
}

function GridPartitionsDemo() {
  const idPrefix = useId()
  const [sandboxRules, setSandboxRules] = useState<CanvasGridRules>("rows cols")
  const [sandboxEdges, setSandboxEdges] = useState<CanvasGridEdges>("all")

  const isSandboxPartitioned =
    sandboxRules !== "none" || sandboxEdges !== "none"
  const sandboxSnippet = `<Grid${sandboxRules !== "none" ? ` rules="${sandboxRules}"` : ""}${sandboxEdges !== "none" ? ` edges="${sandboxEdges}"` : ""}>`

  return (
    <div
      data-testid="atlas-bento-grids"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="4. <Grid> & <Cell> Partitions"
        description="Pair interior rules (none, rows, cols, rows cols) independently with outer edges (none, all, rounded, flush). Orphan slots stay transparent, spans clamp to --cols, and nested grids stay isolated."
      />

      <div
        data-testid="atlas-grid-partition-sandbox"
        className="flex min-w-0 flex-col gap-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-xl bg-muted/35 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <AtlasSelectField
              id={`${idPrefix}-grid-rules`}
              label="Grid rules"
              ariaLabel="Atlas grid sandbox rules"
              value={sandboxRules}
              items={CANVAS_GRID_RULES_OPTIONS}
              widthClass="w-44"
              onValueChange={(next) => {
                if (isCanvasGridRules(next)) setSandboxRules(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-grid-edges`}
              label="Grid edges"
              ariaLabel="Atlas grid sandbox edges"
              value={sandboxEdges}
              items={CANVAS_GRID_EDGES_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isCanvasGridEdges(next)) setSandboxEdges(next)
              }}
            />
          </div>
          <code className="font-mono text-xs text-muted-foreground">
            {sandboxSnippet}
          </code>
        </div>

        <div className="rounded-lg bg-muted/25 p-4">
          <Grid
            rules={sandboxRules}
            edges={sandboxEdges}
            className={cn(
              "[--cols:1] sm:[--cols:3]",
              !isSandboxPartitioned && "gap-3"
            )}
          >
            <PartitionCell
              title="Cell 1"
              detail={`rules="${sandboxRules}"`}
              className={cn(
                !isSandboxPartitioned && "rounded-xl border border-border"
              )}
            />
            <PartitionCell
              title="Cell 2"
              detail={`edges="${sandboxEdges}"`}
              className={cn(
                !isSandboxPartitioned && "rounded-xl border border-border"
              )}
            />
            <Card size="sm" className="min-w-0">
              <CardHeader>
                <CardTitle>Untouched &lt;Card&gt;</CardTitle>
                <CardDescription>
                  {isSandboxPartitioned
                    ? "Auto-flattened inside partition"
                    : "Owns active Theme framing"}
                </CardDescription>
              </CardHeader>
            </Card>
          </Grid>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <SpecimenBlock
          title="Gapped (Unpartitioned)"
          snippet="<Grid>"
          summary="Plain grid with zero frame wrapper — every Card keeps its active Theme border, radius, and shadow."
        >
          <Grid className="grid-cols-1 gap-3 sm:grid-cols-3">
            {["Card 1", "Card 2", "Card 3"].map((title) => (
              <Card key={title} size="sm" className="min-w-0">
                <CardHeader>
                  <CardTitle>{title}</CardTitle>
                  <CardDescription>Owns Theme border</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </Grid>
        </SpecimenBlock>

        <SpecimenBlock
          title="Rounded Outer Clip"
          snippet='<Grid rules="rows cols" edges="rounded">'
          summary="Interior seams clipped cleanly to --edge-radius (defaults to Theme outer radius)."
        >
          <Grid
            rules="rows cols"
            edges="rounded"
            className="[--cols:1] sm:[--cols:3]"
          >
            {["Cell A", "Cell B", "Cell C"].map((title) => (
              <PartitionCell
                key={title}
                title={title}
                detail="Clipped to --edge-radius"
              />
            ))}
          </Grid>
        </SpecimenBlock>

        <SpecimenBlock
          title="Flush to Page Rails"
          snippet='<Grid rules="rows cols" edges="flush">'
          summary="Drops the grid outer border inside a railed <Section> so inner rules meet page rails with zero double border."
          stage
        >
          <Page
            rails
            breaks
            marks="extend"
            width="full"
            className="[--page-gutter:1rem]"
          >
            <Section as="div" tone="muted" space="none">
              <div className="px-3 py-2.5 text-xs font-semibold text-foreground">
                Header padded · Grid flush rail-to-rail below
              </div>
              <Grid
                rules="rows cols"
                edges="flush"
                className="[--cols:1] sm:[--cols:3]"
              >
                {["Flush 1", "Flush 2", "Flush 3"].map((cell) => (
                  <PartitionCell
                    key={cell}
                    title={cell}
                    detail="Zero double border"
                    className="bg-card"
                  />
                ))}
              </Grid>
            </Section>
          </Page>
        </SpecimenBlock>

        <SpecimenBlock
          data-testid="atlas-orphan-proof"
          title="Orphan-Free Proof (5 Cells in 3 Columns)"
          snippet='<Grid columns={3} rules="rows cols" edges="all">'
          summary="Rules paint on cell edges over a transparent grid backing, leaving slot 6 completely clean."
        >
          <div className="rounded-lg bg-muted/35 p-2">
            <Grid columns={3} rules="rows cols" edges="all">
              {ORPHAN_PROOF_CELLS.map((cell) => (
                <PartitionCell
                  key={cell.index}
                  data-atlas-orphan-cell={cell.index}
                  title={cell.title}
                  detail={cell.detail}
                  monoTitle
                />
              ))}
            </Grid>
          </div>
        </SpecimenBlock>

        <SpecimenBlock
          data-testid="atlas-span-clamp"
          title="Responsive columns={3} Span Clamping & min Auto-fit"
          snippet='<Grid columns={3}> + <Cell span={5}> · <Grid min="10rem">'
          summary="Oversized spans clamp safely via min(--span, --cols) so layouts never overflow tracks; min enables CSS auto-fit."
        >
          <div className="flex flex-col gap-3">
            <Grid columns={3} rules="rows cols" edges="all">
              <PartitionCell
                span={5}
                title="span={5} → clamped to 3 cols"
                detail="grid-column: span min(5, 3)"
                monoTitle
              />
              <PartitionCell
                span={2}
                title="span={2}"
                detail="Occupies 2 of 3 tracks"
                monoTitle
              />
              <PartitionCell
                title="span={1}"
                detail="Remaining track"
                monoTitle
              />
            </Grid>
            <Grid min="10rem" rules="rows cols" edges="rounded">
              <PartitionCell
                title='min="10rem" · A'
                detail="auto-fit track"
                monoTitle
              />
              <PartitionCell
                title='min="10rem" · B'
                detail="auto-fit track"
                monoTitle
              />
            </Grid>
          </div>
        </SpecimenBlock>

        <SpecimenBlock
          data-testid="atlas-nested-guard"
          title="Independent Nested <Grid> inside <Cell padded={false}>"
          snippet='<Cell padded={false}><Grid rules="rows" edges="none" /></Cell>'
          summary="@scope stops outer cell flattening at any nested <Grid> boundary — mount gapped cards or flush sub-partitions cleanly."
        >
          <Grid
            rules="rows cols"
            edges="all"
            className="[--cols:1] sm:[--cols:2]"
          >
            <Cell className="flex flex-col gap-2.5 bg-background [--cell-pad:0.875rem]">
              <span className="text-xs font-medium text-foreground">
                Outer cell 1 · Well + nested gapped Grid
              </span>
              <Well size="sm">
                <p className="text-xs text-muted-foreground">
                  Recessed{" "}
                  <code className="font-mono text-foreground">
                    &lt;Well&gt;
                  </code>{" "}
                  cavity
                </p>
              </Well>
              <Grid className="grid-cols-2">
                <Card size="sm" className="min-w-0">
                  <CardContent>
                    <span className="font-mono text-xs">Nested A</span>
                  </CardContent>
                </Card>
                <Card size="sm" className="min-w-0">
                  <CardContent>
                    <span className="font-mono text-xs">Nested B</span>
                  </CardContent>
                </Card>
              </Grid>
            </Cell>

            <Cell padded={false} className="flex flex-col bg-background">
              <div className="border-b border-border px-3.5 py-2 text-xs font-medium text-foreground">
                Outer cell 2 · &lt;Cell padded=&#123;false&#125;&gt; + nested
                rows Grid
              </div>
              <Grid rules="rows" edges="none">
                <PartitionCell
                  title="Sub-row 1"
                  detail="Flush inner row rule (zero double border)"
                />
                <PartitionCell
                  title="Sub-row 2"
                  detail="Independent @scope boundary"
                />
                <PartitionCell
                  title="Sub-row 3"
                  detail="Outer edge clipped cleanly"
                />
              </Grid>
            </Cell>
          </Grid>
        </SpecimenBlock>
      </div>
    </div>
  )
}

function VendoredPartitionsDemo() {
  const idPrefix = useId()
  const [itemEdges, setItemEdges] = useState<ItemGroupEdgeOption>("all")
  const [tableRules, setTableRules] = useState<CanvasGridRules>("rows cols")
  const [tableEdges, setTableEdges] = useState<CanvasGridEdges>("all")

  const itemEdgeAttr = itemEdges === "none" ? undefined : itemEdges
  const tableEdgeAttr = tableEdges === "none" ? undefined : tableEdges

  return (
    <div
      data-testid="atlas-vendored-partitions"
      className="flex min-w-0 flex-col gap-8"
    >
      <SubsectionHeader
        title="5. Transversal Vendored packages/ui Partitions"
        description="Apply data-rules, data-edges, and data-cols directly on untouched vendored ItemGroup, Table, and Accordion components — zero edits to packages/ui, full cascade from --rule-* tokens."
      />

      {/* ItemGroup 1D + 2D */}
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl bg-muted/35 p-4">
          <div className="flex flex-col gap-0.5">
            <h4 className="text-sm font-medium text-foreground">
              &lt;ItemGroup&gt; (1D Joined List &amp; 2D Grid List)
            </h4>
            <p className="text-xs text-muted-foreground">
              Preserves native{" "}
              <code className="font-mono text-foreground">
                role=&quot;list&quot;
              </code>{" "}
              and{" "}
              <code className="font-mono text-foreground">
                role=&quot;listitem&quot;
              </code>{" "}
              while switching between single-column rows and multi-column grids.
            </p>
          </div>
          <AtlasSelectField
            id={`${idPrefix}-item-edges`}
            label="ItemGroup edges"
            ariaLabel="Atlas ItemGroup outer edges"
            value={itemEdges}
            items={ITEM_GROUP_EDGE_OPTIONS}
            widthClass="w-36"
            onValueChange={(next) => {
              if (isItemGroupEdgeOption(next)) setItemEdges(next)
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <SpecimenBlock
            data-testid="atlas-item-group-1d"
            title="1D Joined List"
            snippet={`<ItemGroup data-rules="rows"${itemEdgeAttr ? ` data-edges="${itemEdgeAttr}"` : ""}>`}
            summary="Collapses vertical gap and draws single-width --rule-width dividers between direct Item rows."
          >
            <ItemGroup data-rules="rows" data-edges={itemEdgeAttr}>
              {VENDORED_ITEMS_1D.map((entry) => (
                <Item key={entry.id} role="listitem" size="sm">
                  <ItemContent>
                    <ItemTitle>{entry.title}</ItemTitle>
                    <ItemDescription>{entry.description}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Badge variant="outline">{entry.badge}</Badge>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          </SpecimenBlock>

          <SpecimenBlock
            data-testid="atlas-item-group-2d"
            title="2D Grid List (--cols: 2)"
            snippet={`<ItemGroup data-rules="rows cols" data-cols="" style={{ "--cols": 2 }}>`}
            summary="Switches ItemGroup to CSS Grid with row & column rules while keeping list accessibility intact."
          >
            <ItemGroup
              data-rules="rows cols"
              data-edges={itemEdgeAttr}
              data-cols=""
              style={{ "--cols": 2 } as CSSProperties}
            >
              {VENDORED_ITEMS_2D.map((entry) => (
                <Item key={entry.id} role="listitem" size="sm">
                  <ItemContent>
                    <ItemTitle>{entry.title}</ItemTitle>
                    <ItemDescription>{entry.description}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Badge variant="secondary">{entry.badge}</Badge>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          </SpecimenBlock>
        </div>
      </div>

      {/* Table interactive */}
      <div
        data-testid="atlas-table-partition"
        className="flex min-w-0 flex-col gap-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-xl bg-muted/35 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <AtlasSelectField
              id={`${idPrefix}-table-rules`}
              label="Table rules"
              ariaLabel="Atlas table partition rules"
              value={tableRules}
              items={TABLE_RULES_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isCanvasGridRules(next)) setTableRules(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-table-edges`}
              label="Table edges"
              ariaLabel="Atlas table outer edges"
              value={tableEdges}
              items={TABLE_EDGES_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isCanvasGridEdges(next)) setTableEdges(next)
              }}
            />
          </div>
          <code className="font-mono text-xs text-muted-foreground">
            {`<Table data-rules="${tableRules}"${tableEdgeAttr ? ` data-edges="${tableEdgeAttr}"` : ""}>`}
          </code>
        </div>

        <Table data-rules={tableRules} data-edges={tableEdgeAttr}>
          <TableHeader>
            <TableRow>
              <TableHead className="whitespace-normal">Component</TableHead>
              <TableHead className="whitespace-normal">
                Opt-in Attributes
              </TableHead>
              <TableHead className="whitespace-normal">
                Partition Scope
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {VENDORED_TABLE_ROWS.map((row) => (
              <TableRow key={row.primitive}>
                <TableCell className="font-medium whitespace-normal">
                  {row.primitive}
                </TableCell>
                <TableCell className="whitespace-normal">
                  <code className="font-mono text-xs break-words text-muted-foreground">
                    {row.attrs}
                  </code>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <span className="text-muted-foreground">{row.scope}</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Accordion comparison */}
      <div
        data-testid="atlas-accordion-partition"
        className="flex min-w-0 flex-col gap-4"
      >
        <div className="flex flex-col gap-1">
          <h4 className="text-sm font-medium text-foreground">
            &lt;Accordion&gt; (Flush vs Sharp vs Stock Rounded)
          </h4>
          <p className="text-xs text-muted-foreground">
            Strip the stock outer box for rail-to-rail flush lists with{" "}
            <code className="font-mono text-foreground">
              data-rules=&quot;rows&quot;
            </code>
            , keep a sharp outer frame with{" "}
            <code className="font-mono text-foreground">
              data-edges=&quot;all&quot;
            </code>
            , or leave attributes off for stock rounded styling.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SpecimenBlock
            data-testid="atlas-accordion-flush"
            title="Flush (Rail-to-Rail)"
            snippet='<Accordion data-rules="rows">'
            summary="Zero outer border or radius — interior row dividers only."
            stage
          >
            <Accordion data-rules="rows" defaultValue={["flush-1"]}>
              <AccordionItem value="flush-1">
                <AccordionTrigger>Flush outer edges</AccordionTrigger>
                <AccordionContent>
                  Drops outer border and radius so items sit seamlessly against
                  section rails or table panels.
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="flush-2">
                <AccordionTrigger>Shared --rule-width</AccordionTrigger>
                <AccordionContent>
                  Row dividers cascade automatically from the scoped rule width
                  and color tokens.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </SpecimenBlock>

          <SpecimenBlock
            data-testid="atlas-accordion-sharp"
            title="Sharp Frame"
            snippet='<Accordion data-rules="rows" data-edges="all">'
            summary="0px corners with full perimeter border and crisp row rules."
            stage
          >
            <Accordion
              data-rules="rows"
              data-edges="all"
              defaultValue={["sharp-1"]}
            >
              <AccordionItem value="sharp-1">
                <AccordionTrigger>Sharp 0px perimeter</AccordionTrigger>
                <AccordionContent>
                  Matches adjacent partitioned grids and sharp tables with zero
                  corner radius mismatch.
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="sharp-2">
                <AccordionTrigger>Zero packages/ui edits</AccordionTrigger>
                <AccordionContent>
                  Styled purely via CSS Bridge specificity over stock Base UI
                  accordion slots.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </SpecimenBlock>

          <SpecimenBlock
            data-testid="atlas-accordion-stock"
            title="Stock Rounded"
            snippet="<Accordion>"
            summary="Unmodified vendored Accordion keeping Theme outer radius."
            stage
          >
            <Accordion defaultValue={["stock-1"]}>
              <AccordionItem value="stock-1">
                <AccordionTrigger>Stock rounded shell</AccordionTrigger>
                <AccordionContent>
                  Omitting data-rules and data-edges leaves stock shadcn/ui
                  styling completely untouched.
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="stock-2">
                <AccordionTrigger>Coexists cleanly</AccordionTrigger>
                <AccordionContent>
                  Stock and partitioned accordions can appear side by side on
                  the same page.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </SpecimenBlock>
        </div>
      </div>
    </div>
  )
}

function AtlasReferenceMatrix() {
  return (
    <div
      data-testid="atlas-reference-matrix"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="6. Scoped Token Cascade & Primitive Reference"
        description="Every rule, break, edge, and mark reads one unified token cascade (--rule-width, --rule-style, --rule-color, --mark-color, --mark-size) across all Partition primitives and vendored UI opt-ins."
      />

      <div className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-muted/25 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {TOKEN_SUMMARY.map((token) => (
          <div key={token.name} className="flex min-w-0 flex-col gap-0.5">
            <code className="font-mono text-xs font-medium text-foreground">
              {token.name}
            </code>
            <span className="truncate font-mono text-xs text-muted-foreground">
              {token.fallback}
            </span>
          </div>
        ))}
      </div>

      <div className="hidden md:block">
        <Table data-rules="rows" data-edges="rounded">
          <TableHeader>
            <TableRow>
              <TableHead>Primitive / Target</TableHead>
              <TableHead>Props / Attributes</TableHead>
              <TableHead>CSS Tokens</TableHead>
              <TableHead>Responsibility</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {REFERENCE_ROWS.map((row) => (
              <TableRow key={row.element}>
                <TableCell>
                  <code className="font-mono text-xs font-medium text-foreground">
                    {row.element}
                  </code>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <span className="font-mono text-xs text-muted-foreground">
                    {row.props}
                  </span>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <code className="font-mono text-xs text-foreground">
                    {row.tokens}
                  </code>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <span className="text-xs text-muted-foreground">
                    {row.ownership}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card md:hidden">
        {REFERENCE_ROWS.map((row) => (
          <div
            key={row.element}
            className="flex flex-col gap-1.5 p-3.5 text-xs"
          >
            <code className="font-mono font-medium text-foreground">
              {row.element}
            </code>
            <p className="font-mono text-muted-foreground">{row.props}</p>
            <code className="font-mono text-foreground">{row.tokens}</code>
            <p className="text-muted-foreground">{row.ownership}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Live visual atlas of the Partition Architecture: `<Page>`/`<Section>` 3-track
 * subgrid geometry, unified 5-finish corner marks (`<Marks>` & opt-in
 * `<GridVertices />`), `<Grid>`/`<Cell>` rules & edges, transversal vendored
 * `packages/ui` partitions (`ItemGroup`, `Table`, `Accordion`), and unified
 * `--rule-*` / `--mark-*` token cascade.
 */
export function SectionLayoutAtlas() {
  const { sectionRhythm, railGuide } = useCanvasLayout()
  const idPrefix = useId()
  const [ruleWidthOverride, setRuleWidthOverride] =
    useState<AtlasRuleWidthOverride>("theme")
  const [ruleStyleOverride, setRuleStyleOverride] =
    useState<AtlasRuleStyleOverride>("solid")
  const [ruleColorOverride, setRuleColorOverride] =
    useState<AtlasRuleColorOverride>("default")
  const [markColorOverride, setMarkColorOverride] =
    useState<AtlasMarkColorOverride>("cascade")
  const [markSizeOverride, setMarkSizeOverride] =
    useState<AtlasMarkSizeOverride>("10px")

  const activeWidthOption =
    RULE_WIDTH_OPTIONS.find((item) => item.value === ruleWidthOverride) ??
    RULE_WIDTH_OPTIONS[0]
  const activeStyleOption =
    RULE_STYLE_OPTIONS.find((item) => item.value === ruleStyleOverride) ??
    DEFAULT_RULE_STYLE_OPTION
  const activeColorOption =
    RULE_COLOR_OPTIONS.find((item) => item.value === ruleColorOverride) ??
    DEFAULT_RULE_COLOR_OPTION
  const activeMarkColorOption =
    MARK_COLOR_OPTIONS.find((item) => item.value === markColorOverride) ??
    DEFAULT_MARK_COLOR_OPTION
  const activeMarkSizeOption =
    MARK_SIZE_OPTIONS.find((item) => item.value === markSizeOverride) ??
    DEFAULT_MARK_SIZE_OPTION

  const cascadeClassName = cn(
    activeWidthOption.className,
    activeStyleOption.className,
    activeColorOption.className,
    activeMarkColorOption.className,
    activeMarkSizeOption.className
  )
  const insetClass = pageGuideToProps(railGuide).rails
    ? "px-5 sm:px-6"
    : undefined

  return (
    <Section
      as="section"
      id="sec-layout-atlas"
      aria-labelledby="sec-layout-atlas-heading"
      tone="default"
      space={sectionRhythm}
      className="scroll-mt-14 gap-y-8"
    >
      <SectionHeader className={insetClass}>
        <SectionEyebrow>Architecture 04C · Partition Atlas</SectionEyebrow>
        <SectionTitle as="h2" id="sec-layout-atlas-heading">
          Partition Architecture Layout Atlas
        </SectionTitle>
        <SectionDescription>
          A live visual guide to 0-JS subgrid pages and sections, unified
          5-finish corner marks, opt-in topological grid vertices, local{" "}
          <code className="font-mono text-xs">&lt;Grid&gt;</code> partitions,
          and transversal <code className="font-mono text-xs">data-rules</code>{" "}
          / <code className="font-mono text-xs">data-edges</code> on untouched
          vendored components.
        </SectionDescription>
      </SectionHeader>

      <div className={cn("flex min-w-0 flex-col gap-12", insetClass)}>
        <div
          data-testid="atlas-token-cascade-bar"
          className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-xl bg-muted/35 p-4"
        >
          <div className="flex flex-wrap items-end gap-4">
            <AtlasSelectField
              id={`${idPrefix}-rule-width`}
              label="Rule width"
              ariaLabel="Atlas scoped rule width"
              value={ruleWidthOverride}
              items={RULE_WIDTH_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isAtlasRuleWidthOverride(next)) {
                  setRuleWidthOverride(next)
                }
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-rule-style`}
              label="Rule style"
              ariaLabel="Atlas scoped rule style"
              value={ruleStyleOverride}
              items={RULE_STYLE_OPTIONS}
              widthClass="w-32"
              onValueChange={(next) => {
                if (isAtlasRuleStyleOverride(next)) {
                  setRuleStyleOverride(next)
                }
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-rule-color`}
              label="Rule color"
              ariaLabel="Atlas scoped rule color"
              value={ruleColorOverride}
              items={RULE_COLOR_OPTIONS}
              widthClass="w-52"
              onValueChange={(next) => {
                if (isAtlasRuleColorOverride(next)) {
                  setRuleColorOverride(next)
                }
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-mark-color`}
              label="Mark color"
              ariaLabel="Atlas scoped mark color"
              value={markColorOverride}
              items={MARK_COLOR_OPTIONS}
              widthClass="w-44"
              onValueChange={(next) => {
                if (isAtlasMarkColorOverride(next)) {
                  setMarkColorOverride(next)
                }
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-mark-size`}
              label="Mark size"
              ariaLabel="Atlas scoped mark size"
              value={markSizeOverride}
              items={MARK_SIZE_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isAtlasMarkSizeOverride(next)) {
                  setMarkSizeOverride(next)
                }
              }}
            />
          </div>

          <p className="font-mono text-xs text-muted-foreground">
            <span className="text-foreground">--rule-width</span>:{" "}
            {ruleWidthOverride === "theme"
              ? "Theme (--border-width)"
              : ruleWidthOverride}{" "}
            · <span className="text-foreground">--rule-style</span>:{" "}
            {ruleStyleOverride} ·{" "}
            <span className="text-foreground">--rule-color</span>:{" "}
            {activeColorOption.tokenLabel} ·{" "}
            <span className="text-foreground">--mark-color</span>:{" "}
            {activeMarkColorOption.tokenLabel} ·{" "}
            <span className="text-foreground">--mark-size</span>:{" "}
            {markSizeOverride}
          </p>
        </div>

        <div
          data-testid="atlas-specimens"
          className={cn("flex min-w-0 flex-col gap-12", cascadeClassName)}
        >
          <PageAndSectionDemo />
          <Separator />
          <CornerMarksDemo />
          <Separator />
          <SectionBreaksDemo />
          <Separator />
          <GridPartitionsDemo />
          <Separator />
          <VendoredPartitionsDemo />
          <Separator />
          <AtlasReferenceMatrix />
        </div>
      </div>
    </Section>
  )
}
