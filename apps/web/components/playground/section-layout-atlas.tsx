"use client"

import { useId, useState, type ComponentProps, type ReactNode } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { BentoGrid } from "@/components/primitives/bento-grid"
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
  type SectionTone,
} from "@/components/primitives/section"
import { Well } from "@/components/primitives/well"
import {
  SECTION_GUIDE_OPTIONS,
  isSectionGuideOption,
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
      "Adds a full-width horizontal divider between stacked bands without vertical rails.",
  },
  {
    guide: "rails",
    title: "Rails",
    snippet: '<SectionRail guide="rails">',
    summary:
      "Frames the centered page measure with continuous vertical rails and closing rules.",
  },
  {
    guide: "crosshairs",
    title: "Crosshairs",
    snippet: '<SectionRail guide="crosshairs">',
    summary:
      "Adds + registration marks at rail intersections (suppress per band with marks={false}).",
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
  readonly marks?: boolean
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
    marks: false,
    snippet: '<Section tone="accent" marks={false}>',
    summary: "Gentle primary tint with corner marks turned off on this band.",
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
    props: 'guide="none | ruled | rails | crosshairs" · width',
    tokens:
      "--frame-rail-width, --section-border-width, --section-border-color",
    ownership:
      "Sets page-level guide cadence and rail measure for child bands.",
  },
  {
    element: "<Section>",
    props: 'tone · layout="contained | bleed" · rhythm · guide · marks',
    tokens:
      "--section-border-width (--border-width), --border / --border-subtle",
    ownership:
      "Owns band tone, full-bleed breakout, horizontal rules, and marks overrides.",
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
      "Owns vertical rails and applies inline gutters to non-flush children.",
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
    props: 'variant="gapped | seamless" · marks · flush',
    tokens: "--grid-border-width (--border-width), --grid-border-color",
    ownership:
      "Arranges spaced cards or orphan-safe shared-seam cells with 1-level nesting guard.",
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
  readonly marks?: boolean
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
        title="1. Section Guides"
        description="Choose how stacked bands separate at the page level. Set guide once on <SectionRail> or override individual sections."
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

function SectionBreaksDemo() {
  const idPrefix = useId()
  const [variant, setVariant] = useState<SectionBreakVariant>("hatched")
  const [size, setSize] = useState<SectionBreakSize>("default")
  const [railGuide, setRailGuide] = useState<SectionGuide>("crosshairs")

  const liveSnippet = `<SectionBreak variant="${variant}"${size === "default" ? "" : ` size="${size}"`} />`

  return (
    <div
      data-testid="atlas-section-breaks"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="2. Section Breaks"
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
              widthClass="w-36"
              onValueChange={(next) => {
                if (isSectionGuideOption(next)) setRailGuide(next)
              }}
            />
          </div>
          <code className="font-mono text-xs text-muted-foreground">
            {liveSnippet}
          </code>
        </div>

        <div
          data-testid="atlas-section-breaks-stage"
          className="rounded-lg bg-muted/25 p-4"
        >
          <SectionRail guide={railGuide} width="full">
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
            <SectionRail guide="rails" width="full">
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
        <SectionRail guide="rails" width="full">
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
        title="3. Band Tones & Full Bleed"
        description='Shift visual emphasis with tone, break edge-to-edge past the rails with layout="bleed", or hide corner marks on a single band with marks={false}.'
      />
      <div className="rounded-lg bg-muted/25 p-4">
        <SectionRail guide="crosshairs" className="[--frame-rail-width:36rem]">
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
        title="4. Content & Footer Frames"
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
            <SectionRail guide="rails" width="full">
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
  return (
    <div
      data-testid="atlas-bento-grids"
      className="flex min-w-0 flex-col gap-6"
    >
      <SubsectionHeader
        title="5. BentoGrid Arrangements"
        description="Choose spaced cards or shared-seam cells. Seamless grids keep trailing empty slots transparent and automatically stop nested grids from stacking borders."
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
          title="Seamless + corner marks"
          snippet='<BentoGrid variant="seamless" marks>'
          summary="Square vertices with unclipped + registration marks at all four corners."
        >
          <div className="p-2">
            <BentoGrid
              variant="seamless"
              marks
              className="grid-cols-1 sm:grid-cols-3"
            >
              {["Vertex 1", "Vertex 2", "Vertex 3"].map((title) => (
                <SeamlessCell
                  key={title}
                  title={title}
                  detail="Unclipped + marks"
                  className="p-3.5"
                />
              ))}
            </BentoGrid>
          </div>
        </SpecimenBlock>

        <SpecimenBlock
          title="Flush to section rails"
          snippet='<BentoGrid variant="seamless" flush>'
          summary='Drops the outer grid border inside frame="flush" so seams join the rails cleanly.'
          stage
        >
          <SectionRail guide="crosshairs" width="full">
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
        title="6. Quick Reference"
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

  const activeWidthOption =
    BORDER_WIDTH_OPTIONS.find((item) => item.value === borderWidthOverride) ??
    BORDER_WIDTH_OPTIONS[0]
  const activeColorOption =
    BORDER_COLOR_OPTIONS.find((item) => item.value === borderColorOverride) ??
    DEFAULT_BORDER_COLOR_OPTION

  const cascadeClassName = cn(
    activeWidthOption.className,
    activeColorOption.className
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
            A live visual guide to every page-band, structural break, content
            frame, and grid primitive. Every line inherits your active Theme
            border tokens automatically.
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
            </div>

            <p className="font-mono text-xs text-muted-foreground">
              <span className="text-foreground">--section-border-width</span>{" "}
              &amp; <span className="text-foreground">--grid-border-width</span>
              :{" "}
              {borderWidthOverride === "theme"
                ? "Theme (--border-width)"
                : borderWidthOverride}{" "}
              · {activeColorOption.tokenLabel}
            </p>
          </div>

          <div
            data-testid="atlas-specimens"
            className={cn("flex min-w-0 flex-col gap-12", cascadeClassName)}
          >
            <SectionGuidesDemo />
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
