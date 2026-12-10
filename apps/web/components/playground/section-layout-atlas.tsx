"use client"

import { useId, useState, type ComponentProps, type ReactNode } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import {
  BentoGrid,
  type BentoGridMarkScope,
} from "@/components/primitives/bento-grid"
import {
  Section,
  SectionBreak,
  SectionContainer,
  SectionContent,
  SectionDescription,
  SectionEyebrow,
  SectionFooter,
  SectionHeader,
  SectionRail,
  SectionTitle,
  type SectionBreakSize,
  type SectionBreakVariant,
  type SectionContentFrame,
  type SectionFooterFrame,
  type SectionGuide,
  type SectionMarks,
  type SectionTone,
} from "@/components/primitives/section"
import { Well } from "@/components/primitives/well"
import {
  CORNER_MARKS_OPTIONS,
  SECTION_GUIDE_OPTIONS,
  isCornerMarksOption,
  isSectionGuideOption,
  type CornerMarksOption,
} from "@/lib/canvas-layout"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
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

type AtlasBorderWidthOverride = "theme" | "0px" | "0.5px" | "1px" | "2px"
type AtlasBorderColorOverride = "default" | "subtle" | "primary"
type AtlasMarkColorOverride = "cascade" | "border" | "strong" | "primary"
type AtlasMarkSizeOverride = "8px" | "10px" | "14px"

const BORDER_WIDTH_OPTIONS = [
  { value: "theme", label: "Follow Theme", className: "" },
  {
    value: "0px",
    label: "0px",
    className: "[--section-border-width:0px] [--grid-border-width:0px]",
  },
  {
    value: "0.5px",
    label: "0.5px",
    className: "[--section-border-width:0.5px] [--grid-border-width:0.5px]",
  },
  {
    value: "1px",
    label: "1px",
    className: "[--section-border-width:1px] [--grid-border-width:1px]",
  },
  {
    value: "2px",
    label: "2px",
    className: "[--section-border-width:2px] [--grid-border-width:2px]",
  },
] as const

const DEFAULT_BORDER_COLOR_OPTION = {
  value: "default",
  label: "Default (--border)",
  className: "",
  tokenLabel: "var(--border)",
} as const

const BORDER_COLOR_OPTIONS = [
  DEFAULT_BORDER_COLOR_OPTION,
  {
    value: "subtle",
    label: "Subtle (--border-subtle)",
    className:
      "[--section-border-color:var(--border-subtle)] [--grid-border-color:var(--border-subtle)]",
    tokenLabel: "var(--border-subtle)",
  },
  {
    value: "primary",
    label: "Accent tint",
    className:
      "[--section-border-color:color-mix(in_oklab,var(--primary)_45%,transparent)] [--grid-border-color:color-mix(in_oklab,var(--primary)_45%,transparent)]",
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

const MARK_SCOPE_OPTIONS: readonly SelectOption<BentoGridMarkScope>[] = [
  { value: "all", label: "All intersections" },
  { value: "corners", label: "Outer corners" },
]

function isBentoGridMarkScope(
  value: string | null
): value is BentoGridMarkScope {
  return value === "all" || value === "corners"
}

const BREAK_VARIANT_OPTIONS: readonly SelectOption<SectionBreakVariant>[] = [
  { value: "gap", label: "Gap" },
  { value: "rails", label: "Rails" },
  { value: "hatched", label: "Hatched" },
]

const BREAK_SIZE_OPTIONS: readonly SelectOption<SectionBreakSize>[] = [
  { value: "sm", label: "Small (1.5rem)" },
  { value: "default", label: "Default (3rem)" },
  { value: "lg", label: "Large (5rem)" },
]

function isAtlasBorderWidthOverride(
  value: string | null
): value is AtlasBorderWidthOverride {
  return (
    value === "theme" ||
    value === "0px" ||
    value === "0.5px" ||
    value === "1px" ||
    value === "2px"
  )
}

function isAtlasBorderColorOverride(
  value: string | null
): value is AtlasBorderColorOverride {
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

function isSectionBreakVariant(
  value: string | null
): value is SectionBreakVariant {
  return value === "gap" || value === "rails" || value === "hatched"
}

function isSectionBreakSize(value: string | null): value is SectionBreakSize {
  return value === "sm" || value === "default" || value === "lg"
}

const MINI_SECTION_CLASSES =
  "[--frame-section-py:0.875rem] [--frame-section-px:1rem] [--frame-section-gap:0.5rem]"

const GUIDE_SPECIMENS: readonly {
  readonly guide: SectionGuide
  readonly title: string
  readonly snippet: string
  readonly summary: string
}[] = [
  {
    guide: "none",
    title: "Open",
    snippet: '<SectionRail guide="none">',
    summary:
      "Calm default. Bands separate through tone and vertical rhythm alone.",
  },
  {
    guide: "ruled",
    title: "Ruled",
    snippet: '<SectionRail guide="ruled">',
    summary:
      "Full-width horizontal dividers between stacked bands without vertical rails.",
  },
  {
    guide: "rails",
    title: "Rails",
    snippet: '<SectionRail guide="rails">',
    summary:
      "Continuous vertical side rails only — no horizontal dividers between bands.",
  },
  {
    guide: "grid",
    title: "Grid",
    snippet: '<SectionRail guide="grid">',
    summary:
      "Full architectural grid combining vertical side rails and horizontal dividers.",
  },
]

const MARK_SPECIMENS: readonly {
  readonly id: string
  readonly guide: SectionGuide
  readonly marks: SectionMarks
  readonly title: string
  readonly snippet: string
  readonly summary: string
}[] = [
  {
    id: "extend",
    guide: "grid",
    marks: "extend",
    title: "Extend (Overshoot)",
    snippet: '<SectionRail guide="grid" marks="extend">',
    summary:
      "Extends border lines cleanly past outer corners with identical width, color, and opacity — zero alpha overlap.",
  },
  {
    id: "crosshair",
    guide: "grid",
    marks: "crosshair",
    title: "Crosshair",
    snippet: '<SectionRail guide="grid" marks="crosshair">',
    summary:
      "Centered + registration marks aligned to the active border thickness at every intersection.",
  },
  {
    id: "brackets-grid",
    guide: "grid",
    marks: "brackets",
    title: "Brackets on Grid",
    snippet: '<SectionRail guide="grid" marks="brackets">',
    summary:
      "Crisp L-shaped corner brackets anchoring outer corners along the active grid.",
  },
  {
    id: "brackets-open",
    guide: "none",
    marks: "brackets",
    title: "Viewfinder (Open + Brackets)",
    snippet: '<SectionRail guide="none" marks="brackets">',
    summary:
      "Frames an open band at its four corners without enclosing the surface in full borders.",
  },
  {
    id: "crop",
    guide: "grid",
    marks: "crop",
    title: "Crop Marks",
    snippet: '<SectionRail guide="grid" marks="crop">',
    summary:
      "Detached outer print crop ticks separated by --mark-offset using the exact border token.",
  },
  {
    id: "dots",
    guide: "grid",
    marks: "dots",
    title: "Nodal Dots",
    snippet: '<SectionRail guide="grid" marks="dots">',
    summary:
      "Centered micro nodes at each intersection scaling smoothly with --border-width.",
  },
]

const BREAK_COMPARISON_ITEMS: readonly {
  readonly variant: SectionBreakVariant
  readonly title: string
  readonly snippet: string
  readonly summary: string
}[] = [
  {
    variant: "gap",
    title: "Gap",
    snippet: '<SectionBreak variant="gap" />',
    summary:
      "Closes upper borders and reopens the next band across open canvas space.",
  },
  {
    variant: "rails",
    title: "Rails",
    snippet: '<SectionBreak variant="rails" />',
    summary:
      "Keeps vertical guide rails running continuously between separated bands.",
  },
  {
    variant: "hatched",
    title: "Hatched",
    snippet: '<SectionBreak variant="hatched" />',
    summary:
      "Fills the pause with a crisp diagonal hatch aligned to the active rail width.",
  },
]

const TONE_SPECIMENS: readonly {
  readonly tone: SectionTone
  readonly layout: "contained" | "bleed"
  readonly marks?: SectionMarks
  readonly snippet: string
  readonly summary: string
}[] = [
  {
    tone: "default",
    layout: "contained",
    snippet: '<Section tone="default">',
    summary: "Transparent canvas inheriting --background.",
  },
  {
    tone: "muted",
    layout: "contained",
    snippet: '<Section tone="muted">',
    summary: "Soft muted band tint for alternating visual rhythm.",
  },
  {
    tone: "accent",
    layout: "contained",
    marks: "none",
    snippet: '<Section tone="accent" marks="none">',
    summary: "Gentle primary tint with corner marks suppressed on this band.",
  },
  {
    tone: "inverted",
    layout: "bleed",
    snippet: '<Section tone="inverted" layout="bleed">',
    summary: "High-contrast inverted band breaking edge-to-edge.",
  },
]

const CONTENT_FRAME_SPECIMENS: readonly {
  readonly frame: SectionContentFrame
  readonly footerFrame: SectionFooterFrame
  readonly title: string
  readonly snippet: string
  readonly summary: string
}[] = [
  {
    frame: "open",
    footerFrame: "open",
    title: "Open (default)",
    snippet: '<SectionContent frame="open">',
    summary: "Standard padded slot for prose, forms, and spaced card grids.",
  },
  {
    frame: "ruled",
    footerFrame: "ruled",
    title: "Ruled",
    snippet: '<SectionContent frame="ruled">',
    summary:
      'Draws a divider under the header; pairs with <SectionFooter frame="ruled">.',
  },
  {
    frame: "flush",
    footerFrame: "open",
    title: "Flush",
    snippet: '<SectionContent frame="flush">',
    summary:
      "Spans rail-to-rail with zero horizontal padding or negative margins.",
  },
  {
    frame: "surface",
    footerFrame: "open",
    title: "Surface",
    snippet: '<SectionContent frame="surface">',
    summary:
      "Inset rounded stage for flat prose, tables, or wells — keep bordered cards outside.",
  },
]

const ORPHAN_PROOF_CELLS = [
  { index: 1, title: "Cell 1 of 5", detail: "Right + bottom seams" },
  { index: 2, title: "Cell 2 of 5", detail: "Single-width shared seams" },
  { index: 3, title: "Cell 3 of 5", detail: "Outer frame clips edge" },
  { index: 4, title: "Cell 4 of 5", detail: "Transparent grid backing" },
  { index: 5, title: "Cell 5 of 5", detail: "Slot 6 stays transparent" },
] as const

const REFERENCE_ROWS = [
  {
    element: "<SectionRail>",
    props:
      'guide="none | ruled | rails | grid" · marks="none | extend | crosshair | brackets | crop | dots" · width',
    tokens:
      "--frame-rail-width, --section-border-width, --section-border-color, --mark-*",
    ownership:
      "Sets page-level 2×2 line geometry, orthogonal corner marks, and rail measure for child bands.",
  },
  {
    element: "<Section>",
    props: 'tone · layout="contained | bleed" · rhythm · guide · marks',
    tokens:
      "--section-border-width (--border-width), --border / --border-subtle, --mark-*",
    ownership:
      "Owns band tone, full-bleed breakout, horizontal rules, and per-band guide/marks overrides.",
  },
  {
    element: "<SectionBreak />",
    props:
      'variant="gap | rails | hatched" · size="sm | default | lg" · decorative',
    tokens:
      "--section-break-size, --section-break-width, --section-break-pattern-*",
    ownership:
      "Closes preceding band rules and inserts an open gap, continuous rails, or hatch.",
  },
  {
    element: "<SectionContainer>",
    props: 'size="narrow | default | wide | full" · container',
    tokens: "--frame-section-px, --frame-section-py, --frame-section-gap",
    ownership:
      "Owns vertical rails, corner mark pseudo-elements, and inline gutters for non-flush children.",
  },
  {
    element: "<SectionContent>",
    props: 'frame="open | ruled | flush | surface"',
    tokens: "--section-border-width, --section-border-color, --radius-outer",
    ownership:
      "Controls padded body, top rule, rail-to-rail flush contact, or inset stage.",
  },
  {
    element: "<SectionFooter>",
    props: 'frame="open | ruled"',
    tokens: "--section-border-width, --frame-section-muted-fg",
    ownership: "Optional closing band divider and padded footer action row.",
  },
  {
    element: "<BentoGrid>",
    props:
      'variant="gapped | seamless" · marks="none | extend | crosshair | brackets | crop | dots" · markScope="all | corners" · flush',
    tokens:
      "--grid-border-width (--border-width), --grid-border-color, --mark-width, --mark-color, --mark-size, --mark-offset",
    ownership:
      "Arranges spaced cards or orphan-safe shared-seam cells with 1-level nesting guard and outer/inner intersection marks.",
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
  layout = "contained",
  marks,
  children,
}: {
  readonly tone?: SectionTone
  readonly layout?: "contained" | "bleed"
  readonly marks?: SectionMarks
  readonly children: ReactNode
}) {
  return (
    <Section
      as="div"
      tone={tone}
      layout={layout}
      marks={marks}
      rhythm="sm"
      className={MINI_SECTION_CLASSES}
    >
      <SectionContainer container={false}>
        <SectionContent frame="open">{children}</SectionContent>
      </SectionContainer>
    </Section>
  )
}

function SeamlessCell({
  title,
  detail,
  monoTitle = false,
  className,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  readonly title: string
  readonly detail: string
  readonly monoTitle?: boolean
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-0.5 bg-background p-3",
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
    </div>
  )
}

function SectionGuidesDemo() {
  return (
    <div
      data-testid="atlas-section-guides"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="1. Section Guides (2×2 Line Geometry)"
        description="Choose purely which structural lines are drawn — none, horizontal rules, vertical rails only, or a full grid. Corner finishes compose independently below."
      />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {GUIDE_SPECIMENS.map((specimen) => (
          <SpecimenBlock
            key={specimen.guide}
            data-atlas-guide={specimen.guide}
            title={specimen.title}
            snippet={specimen.snippet}
            summary={specimen.summary}
            stage
          >
            <SectionRail guide={specimen.guide} width="full">
              <MiniBand tone="default">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">
                    Band 1 · default
                  </span>
                  <code className="font-mono text-muted-foreground">
                    &lt;SectionContainer&gt;
                  </code>
                </div>
              </MiniBand>
              <MiniBand tone="muted">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">
                    Band 2 · muted
                  </span>
                  <span className="text-muted-foreground">Adjacent band</span>
                </div>
              </MiniBand>
            </SectionRail>
          </SpecimenBlock>
        ))}
      </div>
    </div>
  )
}

function CornerMarksDemo() {
  const idPrefix = useId()
  const [guide, setGuide] = useState<SectionGuide>("grid")
  const [marks, setMarks] = useState<CornerMarksOption>("brackets")
  const [markScope, setMarkScope] = useState<BentoGridMarkScope>("all")
  const [markSize, setMarkSize] = useState<AtlasMarkSizeOverride>("10px")

  const activeSizeOption =
    MARK_SIZE_OPTIONS.find((item) => item.value === markSize) ??
    DEFAULT_MARK_SIZE_OPTION

  const liveSnippet = `<BentoGrid variant="seamless"${marks === "none" ? "" : ` marks="${marks}"`}${markScope === "all" ? "" : ' markScope="corners"'}>`

  return (
    <div
      data-testid="atlas-corner-marks"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="2. Corner Marks & Finishes"
        description="Pair any section guide or complex multi-span BentoGrid with orthogonal finishes. Every outer corner, T-junction (┬ ┴ ├ ┤), and interior cross (┼) cascades from scoped border tokens."
      />

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-xl bg-muted/35 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <AtlasSelectField
              id={`${idPrefix}-marks-guide`}
              label="Rail guide"
              ariaLabel="Corner marks sandbox rail guide"
              value={guide}
              items={SECTION_GUIDE_OPTIONS}
              widthClass="w-32"
              onValueChange={(next) => {
                if (isSectionGuideOption(next)) setGuide(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-marks-finish`}
              label="Corner finish"
              ariaLabel="Corner marks sandbox corner finish"
              value={marks}
              items={CORNER_MARKS_OPTIONS}
              widthClass="w-36"
              onValueChange={(next) => {
                if (isCornerMarksOption(next)) setMarks(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-marks-scope`}
              label="Grid vertices"
              ariaLabel="Corner marks sandbox grid vertices"
              value={markScope}
              items={MARK_SCOPE_OPTIONS}
              widthClass="w-44"
              onValueChange={(next) => {
                if (isBentoGridMarkScope(next)) setMarkScope(next)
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
          <SectionRail guide={guide} marks={marks} width="full">
            <MiniBand tone="default">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-foreground">
                  Upper section
                </span>
                <code className="font-mono text-muted-foreground">
                  guide=&quot;{guide}&quot; · marks=&quot;{marks}&quot;
                </code>
              </div>
            </MiniBand>
            <MiniBand tone="muted">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-foreground">
                  Lower section
                </span>
                <code className="font-mono text-muted-foreground">
                  --mark-width · --mark-color
                </code>
              </div>
            </MiniBand>
          </SectionRail>

          <div
            data-testid="atlas-corner-marks-grid-stage"
            className="flex flex-col gap-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                Complex asymmetric BentoGrid (all 9 vertex topologies: ┌ ┐ └ ┘ ┬
                ┴ ├ ┤ ┼)
              </span>
              <code className="font-mono">
                grid-cols-4 · col-span-2 · row-span-2 · col-span-3
              </code>
            </div>
            <div className="p-3">
              <BentoGrid
                variant="seamless"
                marks={marks}
                markScope={markScope}
                className="grid-cols-1 md:grid-cols-4"
              >
                <SeamlessCell
                  title="Hero Span (2×2)"
                  detail="Outer ┌ + interior ├ & ┴ against right & bottom seams"
                  className="min-h-32 justify-between p-4 md:col-span-2 md:row-span-2"
                />
                <SeamlessCell
                  title="Top Mid (1×1)"
                  detail="Top ┬ + interior ┼"
                  className="p-4"
                />
                <SeamlessCell
                  title="Top End (1×1)"
                  detail="Outer ┐ + right ┤"
                  className="p-4"
                />
                <SeamlessCell
                  title="Center (1×1)"
                  detail="Interior ├, ┼, ┴"
                  className="p-4"
                />
                <SeamlessCell
                  title="Mid End (1×1)"
                  detail="Right ┤ + interior ┴"
                  className="p-4"
                />
                <SeamlessCell
                  title="Footer Lead (1×1)"
                  detail="Left ├ + bottom ┴"
                  className="p-4"
                />
                <SeamlessCell
                  title="Footer Wide (3×1)"
                  detail="Interior ┬ & ┴ + outer ┘"
                  className="p-4 md:col-span-3"
                />
              </BentoGrid>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {MARK_SPECIMENS.map((specimen) => (
          <SpecimenBlock
            key={specimen.id}
            data-atlas-mark={specimen.id}
            title={specimen.title}
            snippet={specimen.snippet}
            summary={specimen.summary}
            stage
          >
            <div className="p-2">
              <SectionRail
                guide={specimen.guide}
                marks={specimen.marks}
                width="full"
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
                      guide=&quot;{specimen.guide}&quot;
                    </span>
                  </div>
                </MiniBand>
              </SectionRail>
            </div>
          </SpecimenBlock>
        ))}
      </div>
    </div>
  )
}

function SectionBreaksDemo() {
  const idPrefix = useId()
  const [variant, setVariant] = useState<SectionBreakVariant>("hatched")
  const [size, setSize] = useState<SectionBreakSize>("default")
  const [railGuide, setRailGuide] = useState<SectionGuide>("grid")
  const [railMarks, setRailMarks] = useState<CornerMarksOption>("extend")

  const liveSnippet = `<SectionBreak variant="${variant}"${size === "default" ? "" : ` size="${size}"`} />`

  return (
    <div
      data-testid="atlas-section-breaks"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="3. Section Breaks"
        description="Place <SectionBreak /> between two bands to pause vertical flow with an open gap, continuous guide rails, or a diagonal hatch."
      />

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-xl bg-muted/35 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <AtlasSelectField
              id={`${idPrefix}-variant`}
              label="Break variant"
              ariaLabel="Section break variant"
              value={variant}
              items={BREAK_VARIANT_OPTIONS}
              widthClass="w-32"
              onValueChange={(next) => {
                if (isSectionBreakVariant(next)) setVariant(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-size`}
              label="Break size"
              ariaLabel="Section break size"
              value={size}
              items={BREAK_SIZE_OPTIONS}
              widthClass="w-40"
              onValueChange={(next) => {
                if (isSectionBreakSize(next)) setSize(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-rail-guide`}
              label="Rail guide"
              ariaLabel="Section break rail guide"
              value={railGuide}
              items={SECTION_GUIDE_OPTIONS}
              widthClass="w-32"
              onValueChange={(next) => {
                if (isSectionGuideOption(next)) setRailGuide(next)
              }}
            />
            <AtlasSelectField
              id={`${idPrefix}-rail-marks`}
              label="Corner marks"
              ariaLabel="Section break corner marks"
              value={railMarks}
              items={CORNER_MARKS_OPTIONS}
              widthClass="w-32"
              onValueChange={(next) => {
                if (isCornerMarksOption(next)) setRailMarks(next)
              }}
            />
          </div>
          <code className="font-mono text-xs text-muted-foreground">
            {liveSnippet}
          </code>
        </div>

        <div
          data-testid="atlas-section-breaks-stage"
          className="rounded-lg bg-muted/25 p-5"
        >
          <SectionRail guide={railGuide} marks={railMarks} width="full">
            <MiniBand tone="default">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-foreground">
                  Upper section
                </span>
                <code className="font-mono text-muted-foreground">
                  guide=&quot;{railGuide}&quot;
                </code>
              </div>
            </MiniBand>
            <SectionBreak variant={variant} size={size} />
            <MiniBand tone="muted">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-foreground">
                  Lower section
                </span>
                <code className="font-mono text-muted-foreground">
                  --section-break-size
                </code>
              </div>
            </MiniBand>
          </SectionRail>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {BREAK_COMPARISON_ITEMS.map((item) => (
          <SpecimenBlock
            key={item.variant}
            data-atlas-break-variant={item.variant}
            title={item.title}
            snippet={item.snippet}
            summary={item.summary}
            stage
          >
            <SectionRail guide="grid" width="full">
              <MiniBand tone="default">
                <span className="text-xs font-medium text-foreground">
                  Above
                </span>
              </MiniBand>
              <SectionBreak variant={item.variant} size="sm" />
              <MiniBand tone="muted">
                <span className="text-xs font-medium text-foreground">
                  Below
                </span>
              </MiniBand>
            </SectionRail>
          </SpecimenBlock>
        ))}
      </div>

      <SpecimenBlock
        data-testid="atlas-section-break-custom-tokens"
        title="Custom token override"
        snippet="[--section-break-size:2.25rem] [--section-break-pattern-size:14px] [--section-break-pattern-angle:45deg]"
        summary="Override height, hatch pitch, or stripe angle on any single <SectionBreak /> via CSS custom properties."
        stage
      >
        <SectionRail guide="grid" width="full">
          <MiniBand tone="default">
            <span className="text-xs font-medium text-foreground">Above</span>
          </MiniBand>
          <SectionBreak
            variant="hatched"
            className="[--section-break-pattern-angle:45deg] [--section-break-pattern-size:14px] [--section-break-size:2.25rem]"
          />
          <MiniBand tone="muted">
            <span className="text-xs font-medium text-foreground">Below</span>
          </MiniBand>
        </SectionRail>
      </SpecimenBlock>
    </div>
  )
}

function SectionTonesDemo() {
  return (
    <div
      data-testid="atlas-section-tones-layouts"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="4. Band Tones & Full Bleed"
        description='Shift visual emphasis with tone, break edge-to-edge past the rails with layout="bleed", or suppress corner marks on a single band with marks="none".'
      />
      <div className="rounded-lg bg-muted/25 p-5">
        <SectionRail
          guide="grid"
          marks="crosshair"
          className="[--frame-rail-width:36rem]"
        >
          {TONE_SPECIMENS.map((item) => (
            <MiniBand
              key={item.tone}
              tone={item.tone}
              layout={item.layout}
              marks={item.marks}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
                <code className="font-mono font-medium">{item.snippet}</code>
                <span className="text-(--frame-section-muted-fg,var(--muted-foreground))">
                  {item.summary}
                </span>
              </div>
            </MiniBand>
          ))}
        </SectionRail>
      </div>
    </div>
  )
}

function ContentFramesDemo() {
  return (
    <div
      data-testid="atlas-content-frames"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="5. Content & Footer Frames"
        description="Control how <SectionContent> and <SectionFooter> align inside <SectionContainer> — padded gutters, top dividers, edge-to-edge flush contact, or an inset surface."
      />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {CONTENT_FRAME_SPECIMENS.map((specimen) => (
          <SpecimenBlock
            key={specimen.frame}
            data-atlas-content-frame={specimen.frame}
            title={specimen.title}
            snippet={specimen.snippet}
            summary={specimen.summary}
            stage
          >
            <SectionRail guide="grid" width="full">
              <Section
                as="div"
                tone="default"
                rhythm="sm"
                className={MINI_SECTION_CLASSES}
              >
                <SectionContainer container={false}>
                  <SectionHeader>
                    <p className="font-heading text-sm font-semibold text-foreground">
                      Band Header
                    </p>
                  </SectionHeader>
                  <SectionContent frame={specimen.frame}>
                    {specimen.frame === "flush" ? (
                      <div className="bg-muted/50 px-4 py-3 text-xs text-foreground">
                        Touches both section rails edge to edge.
                      </div>
                    ) : specimen.frame === "surface" ? (
                      <p className="text-xs text-muted-foreground">
                        Flat prose, tables, or recessed wells belong here —
                        never nested cards.
                      </p>
                    ) : (
                      <div className="rounded-md bg-muted/45 px-3 py-2.5 text-xs text-foreground">
                        Padded content aligned to section gutters.
                      </div>
                    )}
                  </SectionContent>
                  <SectionFooter frame={specimen.footerFrame}>
                    <code className="font-mono text-xs">
                      {`<SectionFooter frame="${specimen.footerFrame}">`}
                    </code>
                  </SectionFooter>
                </SectionContainer>
              </Section>
            </SectionRail>
          </SpecimenBlock>
        ))}
      </div>
    </div>
  )
}

function BentoGridsDemo() {
  const idPrefix = useId()
  const [bentoMarks, setBentoMarks] = useState<CornerMarksOption>("brackets")
  const [bentoMarkScope, setBentoMarkScope] =
    useState<BentoGridMarkScope>("all")

  return (
    <div
      data-testid="atlas-bento-grids"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="6. BentoGrid Arrangements"
        description="Choose spaced cards or shared-seam cells. Seamless grids share the exact same corner mark finishes, keep trailing empty slots transparent, and stop nested grids from stacking borders."
      />
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <SpecimenBlock
          title="Gapped"
          snippet='<BentoGrid variant="gapped">'
          summary="Spaced layout where every Card keeps its active Theme border, radius, and shadow."
        >
          <BentoGrid
            variant="gapped"
            className="grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {["Card 1", "Card 2", "Card 3"].map((title) => (
              <Card key={title} size="sm" className="min-w-0">
                <CardHeader>
                  <CardTitle>{title}</CardTitle>
                  <CardDescription>Owns Theme border</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </BentoGrid>
        </SpecimenBlock>

        <SpecimenBlock
          title="Seamless (rounded frame)"
          snippet='<BentoGrid variant="seamless">'
          summary="Single-width inner seams clipped cleanly to outer theme radius."
        >
          <BentoGrid variant="seamless" className="grid-cols-1 sm:grid-cols-3">
            {["Cell A", "Cell B", "Cell C"].map((title) => (
              <SeamlessCell
                key={title}
                title={title}
                detail="Shared inner seam"
                className="p-3.5"
              />
            ))}
          </BentoGrid>
        </SpecimenBlock>

        <SpecimenBlock
          data-testid="atlas-bento-marks-specimen"
          title="Seamless + intersection marks"
          snippet={
            bentoMarks === "none"
              ? '<BentoGrid variant="seamless">'
              : `<BentoGrid variant="seamless" marks="${bentoMarks}"${bentoMarkScope === "all" ? "" : ' markScope="corners"'}>`
          }
          summary="Marks outer corners, T-junctions, and interior crosses aligned to --grid-border-width."
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <AtlasSelectField
                id={`${idPrefix}-bento-marks`}
                label="Corner finish"
                ariaLabel="Atlas BentoGrid corner finish"
                value={bentoMarks}
                items={CORNER_MARKS_OPTIONS}
                widthClass="w-36"
                onValueChange={(next) => {
                  if (isCornerMarksOption(next)) setBentoMarks(next)
                }}
              />
              <AtlasSelectField
                id={`${idPrefix}-bento-mark-scope`}
                label="Grid vertices"
                ariaLabel="Atlas BentoGrid grid vertices"
                value={bentoMarkScope}
                items={MARK_SCOPE_OPTIONS}
                widthClass="w-44"
                onValueChange={(next) => {
                  if (isBentoGridMarkScope(next)) setBentoMarkScope(next)
                }}
              />
            </div>
            <div className="p-3">
              <BentoGrid
                variant="seamless"
                marks={bentoMarks}
                markScope={bentoMarkScope}
                className="grid-cols-1 sm:grid-cols-3"
              >
                <SeamlessCell
                  title="Lead Span (1×2)"
                  detail="Row span · interior ├"
                  className="justify-between p-3.5 sm:row-span-2"
                />
                <SeamlessCell
                  title="Cell B"
                  detail="Top ┬ + interior ┼"
                  className="p-3.5"
                />
                <SeamlessCell
                  title="Cell C"
                  detail="Outer ┐ + right ┤"
                  className="p-3.5"
                />
                <SeamlessCell
                  title="Cell D"
                  detail="Interior ┼ + bottom ┴"
                  className="p-3.5"
                />
                <SeamlessCell
                  title="Cell E"
                  detail={
                    bentoMarks === "none"
                      ? "Rounded outer clip"
                      : `marks="${bentoMarks}"`
                  }
                  className="p-3.5"
                />
              </BentoGrid>
            </div>
          </div>
        </SpecimenBlock>

        <SpecimenBlock
          title="Flush to section rails"
          snippet='<BentoGrid variant="seamless" flush>'
          summary='Drops the outer grid border inside frame="flush" so seams join the rails cleanly.'
          stage
        >
          <SectionRail guide="grid" marks="extend" width="full">
            <Section
              as="div"
              tone="muted"
              rhythm="sm"
              className={MINI_SECTION_CLASSES}
            >
              <SectionContainer container={false}>
                <SectionHeader>
                  <p className="font-heading text-xs font-semibold text-foreground">
                    Header padded · Grid flush below
                  </p>
                </SectionHeader>
                <SectionContent frame="flush">
                  <BentoGrid
                    variant="seamless"
                    flush
                    className="grid-cols-1 sm:grid-cols-3"
                  >
                    {["Flush 1", "Flush 2", "Flush 3"].map((cell) => (
                      <SeamlessCell
                        key={cell}
                        title={cell}
                        detail="Zero double border"
                        className="bg-card"
                      />
                    ))}
                  </BentoGrid>
                </SectionContent>
              </SectionContainer>
            </Section>
          </SectionRail>
        </SpecimenBlock>

        <SpecimenBlock
          data-testid="atlas-orphan-proof"
          title="Orphan-free proof (5 cells in 3 columns)"
          snippet="grid-cols-3 · slot 6 transparent"
          summary="Seams live on cell edges instead of a tinted grid gap, leaving empty slots transparent."
        >
          <div className="rounded-lg bg-muted/35 p-2">
            <BentoGrid
              variant="seamless"
              className="grid-cols-2 sm:grid-cols-3"
            >
              {ORPHAN_PROOF_CELLS.map((cell) => (
                <SeamlessCell
                  key={cell.index}
                  data-atlas-orphan-cell={cell.index}
                  title={cell.title}
                  detail={cell.detail}
                  monoTitle
                />
              ))}
            </BentoGrid>
          </div>
        </SpecimenBlock>

        <SpecimenBlock
          data-testid="atlas-nested-guard"
          title="Nested seamless guard"
          snippet="1-level seamless cap"
          summary="A seamless grid nested inside another automatically degrades to spaced cells."
        >
          <BentoGrid variant="seamless" className="grid-cols-1 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2 bg-background p-3.5">
              <span className="text-xs font-medium text-foreground">
                Outer cell 1
              </span>
              <Well size="sm">
                <p className="text-xs text-muted-foreground">
                  Recessed{" "}
                  <code className="font-mono text-foreground">
                    &lt;Well&gt;
                  </code>{" "}
                  surface
                </p>
              </Well>
            </div>
            <div className="flex min-w-0 flex-col gap-2 bg-background p-3.5">
              <span className="text-xs font-medium text-foreground">
                Outer cell 2 · Nested grid
              </span>
              <BentoGrid variant="seamless" className="grid-cols-2">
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
              </BentoGrid>
            </div>
          </BentoGrid>
        </SpecimenBlock>
      </div>
    </div>
  )
}

function AtlasReferenceMatrix() {
  return (
    <div
      data-testid="atlas-reference-matrix"
      className="flex min-w-0 flex-col gap-4"
    >
      <SubsectionHeader
        title="7. Quick Reference"
        description="Single-owner map of every layout primitive, its key props, and the CSS tokens it reads."
      />
      <div className="rounded-xl border border-border bg-card">
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Element</TableHead>
                <TableHead>Props</TableHead>
                <TableHead>Tokens</TableHead>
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

        <div className="flex flex-col divide-y divide-border md:hidden">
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
    </div>
  )
}

/**
 * Calm visual reference of every `<SectionRail>`, `<Section>`,
 * `<SectionBreak />`, `<SectionContainer>`, `<SectionContent>`,
 * `<SectionFooter>`, and `<BentoGrid>` arrangement, driven live by the active
 * Theme border tokens and optional local cascade overrides.
 */
export function SectionLayoutAtlas() {
  const { sectionRhythm } = useCanvasLayout()
  const idPrefix = useId()
  const [borderWidthOverride, setBorderWidthOverride] =
    useState<AtlasBorderWidthOverride>("theme")
  const [borderColorOverride, setBorderColorOverride] =
    useState<AtlasBorderColorOverride>("default")
  const [markColorOverride, setMarkColorOverride] =
    useState<AtlasMarkColorOverride>("cascade")

  const activeWidthOption =
    BORDER_WIDTH_OPTIONS.find((item) => item.value === borderWidthOverride) ??
    BORDER_WIDTH_OPTIONS[0]
  const activeColorOption =
    BORDER_COLOR_OPTIONS.find((item) => item.value === borderColorOverride) ??
    DEFAULT_BORDER_COLOR_OPTION
  const activeMarkColorOption =
    MARK_COLOR_OPTIONS.find((item) => item.value === markColorOverride) ??
    DEFAULT_MARK_COLOR_OPTION

  const cascadeClassName = cn(
    activeWidthOption.className,
    activeColorOption.className,
    activeMarkColorOption.className
  )

  return (
    <Section
      as="section"
      id="sec-layout-atlas"
      aria-labelledby="sec-layout-atlas-heading"
      tone="default"
      rhythm={sectionRhythm}
      className="scroll-mt-14"
    >
      <SectionContainer>
        <SectionHeader>
          <SectionEyebrow>Architecture 04C · Layout Atlas</SectionEyebrow>
          <SectionTitle as="h2" id="sec-layout-atlas-heading">
            Section &amp; Grid Layout Atlas
          </SectionTitle>
          <SectionDescription>
            A live visual guide to every page-band guide, corner mark finish,
            structural break, content frame, and grid primitive. Every line and
            mark cascades from your active Theme border tokens.
          </SectionDescription>
        </SectionHeader>

        <SectionContent frame="open" className="flex flex-col gap-12">
          <div
            data-testid="atlas-token-cascade-bar"
            className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-xl bg-muted/35 p-4"
          >
            <div className="flex flex-wrap items-end gap-4">
              <AtlasSelectField
                id={`${idPrefix}-border-width`}
                label="Border width"
                ariaLabel="Atlas scoped border width"
                value={borderWidthOverride}
                items={BORDER_WIDTH_OPTIONS}
                widthClass="w-36"
                onValueChange={(next) => {
                  if (isAtlasBorderWidthOverride(next)) {
                    setBorderWidthOverride(next)
                  }
                }}
              />
              <AtlasSelectField
                id={`${idPrefix}-border-color`}
                label="Border color"
                ariaLabel="Atlas scoped border color"
                value={borderColorOverride}
                items={BORDER_COLOR_OPTIONS}
                widthClass="w-52"
                onValueChange={(next) => {
                  if (isAtlasBorderColorOverride(next)) {
                    setBorderColorOverride(next)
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
            </div>

            <p className="font-mono text-xs text-muted-foreground">
              <span className="text-foreground">--section-border-width</span>:{" "}
              {borderWidthOverride === "theme"
                ? "Theme (--border-width)"
                : borderWidthOverride}{" "}
              · {activeColorOption.tokenLabel} ·{" "}
              <span className="text-foreground">--mark-color</span>:{" "}
              {activeMarkColorOption.tokenLabel}
            </p>
          </div>

          <div
            data-testid="atlas-specimens"
            className={cn("flex min-w-0 flex-col gap-12", cascadeClassName)}
          >
            <SectionGuidesDemo />
            <Separator />
            <CornerMarksDemo />
            <Separator />
            <SectionBreaksDemo />
            <Separator />
            <SectionTonesDemo />
            <Separator />
            <ContentFramesDemo />
            <Separator />
            <BentoGridsDemo />
            <Separator />
            <AtlasReferenceMatrix />
          </div>
        </SectionContent>
      </SectionContainer>
    </Section>
  )
}
