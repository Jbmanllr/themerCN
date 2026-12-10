"use client"

import { useState, type ReactNode } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { BentoGrid } from "@/components/primitives/bento-grid"
import {
  Section,
  SectionAction,
  SectionContainer,
  SectionContent,
  SectionDescription,
  SectionEyebrow,
  SectionFooter,
  SectionHeader,
  SectionRail,
  SectionTitle,
  type SectionContentFrame,
  type SectionFooterFrame,
  type SectionGuide,
  type SectionTone,
} from "@/components/primitives/section"
import { Well } from "@/components/primitives/well"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Separator } from "@workspace/ui/components/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"

import { cn } from "@workspace/ui/lib/utils"

type AtlasBorderWidthOverride = "theme" | "0px" | "0.5px" | "1px" | "2px"
type AtlasBorderColorOverride = "subtle" | "default" | "primary"

const BORDER_WIDTH_OPTIONS: readonly {
  readonly value: AtlasBorderWidthOverride
  readonly label: string
  readonly className: string
}[] = [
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

const BORDER_COLOR_OPTIONS: readonly {
  readonly value: AtlasBorderColorOverride
  readonly label: string
  readonly className: string
  readonly tokenLabel: string
}[] = [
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

function isAtlasBorderWidthOverride(
  value: string | undefined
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
  value: string | undefined
): value is AtlasBorderColorOverride {
  return value === "subtle" || value === "default" || value === "primary"
}

const MINI_SECTION_CLASSES =
  "[--frame-section-py:0.875rem] [--frame-section-px:1rem] [--frame-section-gap:0.625rem]"

interface GuideSpecimenMeta {
  readonly guide: SectionGuide
  readonly label: string
  readonly propsBadge: string
  readonly ownership: string
  readonly description: string
}

const SECTION_GUIDE_SPECIMENS: readonly GuideSpecimenMeta[] = [
  {
    guide: "none",
    label: "Open (Whitespace + Tone)",
    propsBadge: '<SectionRail guide="none">',
    ownership: "No section borders — separation comes from rhythm & tone",
    description:
      "Calm default for SaaS and editorial pages. Bands alternate tone cleanly without drawing structural lines.",
  },
  {
    guide: "ruled",
    label: "Ruled (Horizontal Dividers)",
    propsBadge: '<SectionRail guide="ruled">',
    ownership: "<Section> owns full-width top/bottom horizontal dividers",
    description:
      "Draws a single horizontal rule between bands via --section-border-width with zero vertical rail chrome.",
  },
  {
    guide: "rails",
    label: "Rails (Vertical Measure Lines)",
    propsBadge: '<SectionRail guide="rails">',
    ownership:
      "<SectionContainer> owns vertical rails + top/closing horizontal rules",
    description:
      "Frames the centered editorial measure from top to bottom. Collapses to horizontal bands below 40rem.",
  },
  {
    guide: "crosshairs",
    label: "Crosshairs (Rails + Registration Marks)",
    propsBadge: '<SectionRail guide="crosshairs">',
    ownership:
      "<SectionContainer> rails + crisp 11px + crosshairs at every corner",
    description:
      "Adds high-contrast 11px + crosshairs at top, band seams, and closing corners (see marks={false} opt-out in Tones below).",
  },
] as const

const SECTION_TONE_SPECIMENS: readonly {
  readonly tone: SectionTone
  readonly label: string
  readonly note: string
}[] = [
  {
    tone: "default",
    label: 'tone="default"',
    note: "Transparent canvas inheriting --background.",
  },
  {
    tone: "muted",
    label: 'tone="muted"',
    note: "Subtle muted band mix (42% --muted).",
  },
  {
    tone: "accent",
    label: 'tone="accent"',
    note: "Soft primary tint (6% --primary).",
  },
  {
    tone: "inverted",
    label: 'tone="inverted"',
    note: "High-contrast --foreground band with inverted borders.",
  },
] as const

interface ContentFrameSpecimenMeta {
  readonly frame: SectionContentFrame
  readonly footerFrame: SectionFooterFrame
  readonly label: string
  readonly ownership: string
  readonly description: string
}

const CONTENT_FRAME_SPECIMENS: readonly ContentFrameSpecimenMeta[] = [
  {
    frame: "open",
    footerFrame: "open",
    label: 'frame="open" (Default Padded)',
    ownership: "@scope adds --frame-section-px padding directly to child",
    description:
      "Standard editorial slot. Keeps inline gutters for prose, forms, and gapped card grids.",
  },
  {
    frame: "ruled",
    footerFrame: "ruled",
    label: 'frame="ruled" (Top Rule + Padded)',
    ownership: "Top divider spans rail-to-rail; inner content stays padded",
    description:
      'Separates header from body with a single --_section-bw rule, paired with <SectionFooter frame="ruled">.',
  },
  {
    frame: "flush",
    footerFrame: "open",
    label: 'frame="flush" (Edge-to-Edge, Zero Negative Margins)',
    ownership: "Zero inline padding; top rule joins rails cleanly",
    description:
      "Reaches full container width with zero negative margins. Designed for flush seamless grids or edge-to-edge media.",
  },
  {
    frame: "surface",
    footerFrame: "open",
    label: 'frame="surface" (Inset Stage — Flat Content Only)',
    ownership:
      "Inset rounded stage using --_section-bw (keep flat content inside)",
    description:
      "Hold borderless prose, tables, or recessed wells here — never bordered <Card>s, avoiding box-in-box double frames.",
  },
] as const

const ORPHAN_PROOF_CELLS = [
  {
    index: 1,
    title: "Cell 1 of 5",
    detail: "Draws inline-end + block-end seam",
  },
  {
    index: 2,
    title: "Cell 2 of 5",
    detail: "Shares row 1 with single-width seams",
  },
  {
    index: 3,
    title: "Cell 3 of 5",
    detail: "Outer frame clips trailing edge cleanly",
  },
  {
    index: 4,
    title: "Cell 4 of 5",
    detail: "Row 2 cell 1 — transparent grid backing",
  },
  {
    index: 5,
    title: "Cell 5 of 5",
    detail: "Slot 6 stays empty & transparent (no colored block)",
  },
] as const

const ATLAS_REFERENCE_ROWS = [
  {
    element: "<SectionRail>",
    props:
      'guide="none | ruled | rails | crosshairs" · width="default | wide | full"',
    tokens:
      "--frame-rail-width, --section-border-width, --section-border-color",
    ownership: "Page-level guide & measure cascade for child <Section> bands",
  },
  {
    element: "<Section>",
    props:
      'tone="default | muted | accent | inverted" · layout="contained | bleed" · guide · marks',
    tokens:
      "--_section-bw → --section-border-width → --ui-control-border-width → --border-width → 1px, --_section-bc → --border",
    ownership:
      "Band tone, horizontal rules (ruled/bleed), per-band guide & tri-state marks",
  },
  {
    element: "<SectionContainer>",
    props: 'size="narrow | default | wide | full" · container={boolean}',
    tokens: "--frame-section-px, --frame-section-py, --frame-section-gap",
    ownership:
      "Vertical rails (rails/crosshairs); @scope applies inline padding per child frame",
  },
  {
    element: "<SectionContent>",
    props: 'frame="open | ruled | flush | surface"',
    tokens: "--_section-bw, --_section-bc, --radius-outer",
    ownership:
      "Zero negative margins: open/ruled pad, flush spans rail-to-rail, surface insets",
  },
  {
    element: "<SectionFooter>",
    props: 'frame="open | ruled"',
    tokens: "--_section-bw, --_section-bc, --frame-section-muted-fg",
    ownership: "Optional closing band rule and padded footer metadata/actions",
  },
  {
    element: "<BentoGrid>",
    props: 'variant="gapped | seamless" · marks · flush',
    tokens:
      "--_grid-bw → --grid-border-width → --ui-control-border-width → --border-width → 1px, --_grid-bc → --border",
    ownership:
      "Single-edge cell collapse (orphan-safe); rounded frame wrapper for standalone seamless",
  },
] as const

function ElementTag({ children }: { readonly children: ReactNode }) {
  return (
    <code className="border-border-subtle inline-flex items-center rounded border bg-muted/70 px-1.5 py-0.5 font-mono text-xs leading-none text-foreground">
      {children}
    </code>
  )
}

/**
 * Exhaustive homepage reference of every `<SectionRail>`, `<Section>`,
 * `<SectionContainer>`, `<SectionContent>`, `<SectionFooter>`, and
 * `<BentoGrid>` arrangement, driven live by the active Theme tokens and
 * optional local `--section-border-*` / `--grid-border-*` cascade overrides.
 */
export function SectionLayoutAtlas() {
  const { sectionRhythm } = useCanvasLayout()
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
    activeWidthOption?.className,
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
          <SectionEyebrow>
            Architecture 04C · Section &amp; Grid Atlas
          </SectionEyebrow>
          <SectionTitle as="h2" id="sec-layout-atlas-heading">
            Complete Section &amp; Grid Layout Atlas
          </SectionTitle>
          <SectionDescription>
            Every valid arrangement of{" "}
            <code className="font-mono text-xs">&lt;SectionRail&gt;</code>,{" "}
            <code className="font-mono text-xs">&lt;Section&gt;</code>,{" "}
            <code className="font-mono text-xs">&lt;SectionContent&gt;</code>,{" "}
            <code className="font-mono text-xs">&lt;SectionFooter&gt;</code>,
            and <code className="font-mono text-xs">&lt;BentoGrid&gt;</code>{" "}
            rendered live. All lines cascade through{" "}
            <code className="font-mono text-xs">--ui-control-border-width</code>{" "}
            / <code className="font-mono text-xs">--border-width</code> and{" "}
            <code className="font-mono text-xs">--border</code> (with optional{" "}
            <code className="font-mono text-xs">--border-subtle</code>) using
            CSS <code className="font-mono text-xs">@scope</code> — zero
            hardcoded 1px rules, zero negative margins, and zero orphan-cell
            blocks.
          </SectionDescription>
          <SectionAction>
            <Badge variant="outline">4 Guides · 4 Frames · 5 Grids</Badge>
          </SectionAction>
        </SectionHeader>

        <SectionContent frame="open" className="flex flex-col gap-10">
          {/* Interactive Scoped Border Token Cascade Bar */}
          <div
            data-testid="atlas-token-cascade-bar"
            className="flex flex-col gap-4 rounded-xl border border-border bg-muted/35 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-sm font-medium text-foreground">
                  Scoped Token Cascade Preview
                </span>
                <Badge variant="secondary">Tailwind v4 + @scope</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-muted-foreground">
                <ElementTag>
                  --section-border-width:{" "}
                  {borderWidthOverride === "theme"
                    ? "var(--ui-control-border-width, var(--border-width))"
                    : borderWidthOverride}
                </ElementTag>
                <ElementTag>
                  --grid-border-width:{" "}
                  {borderWidthOverride === "theme"
                    ? "var(--ui-control-border-width, var(--border-width))"
                    : borderWidthOverride}
                </ElementTag>
                <ElementTag>color: {activeColorOption.tokenLabel}</ElementTag>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
                  Local Border Width Override
                </span>
                <ToggleGroup
                  aria-label="Atlas scoped border width"
                  variant="outline"
                  size="sm"
                  spacing={0}
                  className="flex max-w-full flex-wrap"
                  value={[borderWidthOverride]}
                  onValueChange={(next) => {
                    const picked = next[0]
                    if (isAtlasBorderWidthOverride(picked)) {
                      setBorderWidthOverride(picked)
                    }
                  }}
                >
                  {BORDER_WIDTH_OPTIONS.map((option) => (
                    <ToggleGroupItem key={option.value} value={option.value}>
                      {option.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>

              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
                  Local Border Color Token
                </span>
                <ToggleGroup
                  aria-label="Atlas scoped border color"
                  variant="outline"
                  size="sm"
                  spacing={0}
                  className="flex max-w-full flex-wrap"
                  value={[borderColorOverride]}
                  onValueChange={(next) => {
                    const picked = next[0]
                    if (isAtlasBorderColorOverride(picked)) {
                      setBorderColorOverride(picked)
                    }
                  }}
                >
                  {BORDER_COLOR_OPTIONS.map((option) => (
                    <ToggleGroupItem key={option.value} value={option.value}>
                      {option.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Cascade chain:{" "}
              <code className="font-mono text-foreground">
                --section-border-width → --ui-control-border-width →
                --border-width → 1px
              </code>{" "}
              and{" "}
              <code className="font-mono text-foreground">
                --section-border-color → --border
              </code>
              . Leave on <strong>Follow Theme</strong> to watch the global
              Themer Border Width control drive every specimen below.
            </p>
          </div>

          {/* All Live Specimens Scope */}
          <div
            data-testid="atlas-specimens"
            className={cn("flex min-w-0 flex-col gap-10", cascadeClassName)}
          >
            {/* PART A: SectionRail & Section Guide Modes */}
            <div
              data-testid="atlas-section-guides"
              className="flex min-w-0 flex-col gap-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <h3 className="font-heading text-base font-semibold tracking-tight text-foreground">
                    1. Page Section Guides &amp; Rail Modes
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Set once on{" "}
                    <code className="font-mono text-foreground">
                      &lt;SectionRail guide=&quot;...&quot;&gt;
                    </code>{" "}
                    or overridden per{" "}
                    <code className="font-mono text-foreground">
                      &lt;Section&gt;
                    </code>
                    . Each mini-stage below renders real stacked sections.
                  </p>
                </div>
                <Badge variant="outline">4 Guide Modes</Badge>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {SECTION_GUIDE_SPECIMENS.map((specimen) => (
                  <div
                    key={specimen.guide}
                    data-atlas-guide={specimen.guide}
                    className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-medium text-foreground">
                        {specimen.label}
                      </h4>
                      <ElementTag>{specimen.propsBadge}</ElementTag>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      {specimen.description}
                    </p>

                    <div className="border-border-subtle rounded-lg border border-dashed bg-background p-3">
                      <SectionRail guide={specimen.guide} width="full">
                        <Section
                          as="div"
                          tone="default"
                          rhythm="sm"
                          className={MINI_SECTION_CLASSES}
                        >
                          <SectionContainer container={false}>
                            <SectionContent frame="open">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-mono font-medium text-foreground">
                                  Band 1 · &lt;Section
                                  tone=&quot;default&quot;&gt;
                                </span>
                                <span className="font-mono text-xs text-muted-foreground">
                                  &lt;SectionContainer&gt;
                                </span>
                              </div>
                            </SectionContent>
                          </SectionContainer>
                        </Section>

                        <Section
                          as="div"
                          tone="muted"
                          rhythm="sm"
                          className={MINI_SECTION_CLASSES}
                        >
                          <SectionContainer container={false}>
                            <SectionContent frame="open">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-mono font-medium text-foreground">
                                  Band 2 · &lt;Section
                                  tone=&quot;muted&quot;&gt;
                                </span>
                                <span className="font-mono text-xs text-muted-foreground">
                                  Adjacent band
                                </span>
                              </div>
                            </SectionContent>
                          </SectionContainer>
                        </Section>
                      </SectionRail>
                    </div>

                    <p className="font-mono text-xs text-muted-foreground">
                      Border ownership: {specimen.ownership}
                    </p>
                  </div>
                ))}
              </div>

              {/* Tones & Bleed vs Contained Layout Strip */}
              <div
                data-testid="atlas-section-tones-layouts"
                className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-medium text-foreground">
                    Section Tones,{" "}
                    <code className="font-mono text-xs">
                      marks=&#123;false&#125;
                    </code>{" "}
                    Opt-Out &amp; Full-Bleed Breakout
                  </h4>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ElementTag>
                      tone=&quot;default | muted | accent | inverted&quot;
                    </ElementTag>
                    <ElementTag>
                      layout=&quot;contained | bleed&quot;
                    </ElementTag>
                    <ElementTag>marks=&#123;false&#125;</ElementTag>
                  </div>
                </div>

                <div className="border-border-subtle rounded-lg border border-dashed bg-background p-3">
                  <SectionRail
                    guide="crosshairs"
                    className="[--frame-rail-width:36rem]"
                  >
                    {SECTION_TONE_SPECIMENS.map((item) => (
                      <Section
                        key={item.tone}
                        as="div"
                        tone={item.tone}
                        layout={
                          item.tone === "inverted" ? "bleed" : "contained"
                        }
                        marks={item.tone === "accent" ? false : undefined}
                        rhythm="sm"
                        className={MINI_SECTION_CLASSES}
                      >
                        <SectionContainer container={false}>
                          <SectionContent frame="open">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-mono font-medium">
                                &lt;Section {item.label}
                                {item.tone === "inverted"
                                  ? ' layout="bleed"'
                                  : ' layout="contained"'}
                                {item.tone === "accent" ? " marks={false}" : ""}
                                &gt;
                              </span>
                              <span className="opacity-80">
                                {item.tone === "accent"
                                  ? `${item.note} Crosshairs suppressed on this band.`
                                  : item.note}
                              </span>
                            </div>
                          </SectionContent>
                        </SectionContainer>
                      </Section>
                    ))}
                  </SectionRail>
                </div>
              </div>
            </div>

            <Separator />

            {/* PART B: SectionContent & SectionFooter Frame Modes */}
            <div
              data-testid="atlas-content-frames"
              className="flex min-w-0 flex-col gap-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <h3 className="font-heading text-base font-semibold tracking-tight text-foreground">
                    2. SectionContent &amp; SectionFooter Frame Modes
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    <code className="font-mono text-foreground">
                      &lt;SectionContainer&gt;
                    </code>{" "}
                    uses{" "}
                    <code className="font-mono text-foreground">
                      padding-inline: 0
                    </code>{" "}
                    and lets CSS{" "}
                    <code className="font-mono text-foreground">@scope</code>{" "}
                    apply{" "}
                    <code className="font-mono text-foreground">
                      --frame-section-px
                    </code>{" "}
                    only to padded children — so{" "}
                    <code className="font-mono text-foreground">
                      frame=&quot;flush&quot;
                    </code>{" "}
                    needs zero negative margins.
                  </p>
                </div>
                <Badge variant="outline">
                  4 Content Frames · 2 Footer Frames
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {CONTENT_FRAME_SPECIMENS.map((specimen) => (
                  <div
                    key={specimen.frame}
                    data-atlas-content-frame={specimen.frame}
                    className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-medium text-foreground">
                        {specimen.label}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ElementTag>
                          {`<SectionContent frame="${specimen.frame}">`}
                        </ElementTag>
                        <ElementTag>
                          {`<SectionFooter frame="${specimen.footerFrame}">`}
                        </ElementTag>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      {specimen.description}
                    </p>

                    <div className="border-border-subtle rounded-lg border border-dashed bg-background p-3">
                      <SectionRail guide="rails" width="full">
                        <Section
                          as="div"
                          tone="default"
                          rhythm="sm"
                          className={MINI_SECTION_CLASSES}
                        >
                          <SectionContainer container={false}>
                            <SectionHeader>
                              <SectionEyebrow>
                                &lt;SectionHeader&gt;
                              </SectionEyebrow>
                              <p className="font-heading text-sm font-semibold text-foreground">
                                Band Title inside &lt;SectionContainer&gt;
                              </p>
                            </SectionHeader>

                            <SectionContent frame={specimen.frame}>
                              {specimen.frame === "flush" ? (
                                <div className="bg-muted/50 px-4 py-3 font-mono text-xs text-foreground">
                                  &lt;SectionContent frame=&quot;flush&quot;&gt;
                                  — edge-to-edge rail contact with 0px negative
                                  margin
                                </div>
                              ) : specimen.frame === "surface" ? (
                                <div className="flex flex-col gap-2">
                                  <p className="font-mono text-xs font-medium text-foreground">
                                    Flat content inside
                                    frame=&quot;surface&quot;
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    Keep tables, prose, media, or flat rows here
                                    — never bordered &lt;Card&gt; wrappers.
                                  </p>
                                </div>
                              ) : (
                                <div className="border-border-subtle rounded-lg border border-dashed bg-muted/30 px-3 py-2.5 font-mono text-xs text-foreground">
                                  &lt;SectionContent frame=&quot;
                                  {specimen.frame}&quot;&gt; — padded by
                                  --frame-section-px
                                </div>
                              )}
                            </SectionContent>

                            <SectionFooter frame={specimen.footerFrame}>
                              <span className="font-mono text-xs">
                                &lt;SectionFooter frame=&quot;
                                {specimen.footerFrame}&quot;&gt;
                              </span>
                            </SectionFooter>
                          </SectionContainer>
                        </Section>
                      </SectionRail>
                    </div>

                    <p className="font-mono text-xs text-muted-foreground">
                      {specimen.ownership}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <Separator />

            {/* PART C: BentoGrid Arrangements + Orphan-Cell & Nested Proofs */}
            <div
              data-testid="atlas-bento-grids"
              className="flex min-w-0 flex-col gap-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <h3 className="font-heading text-base font-semibold tracking-tight text-foreground">
                    3. BentoGrid Modes, Orphan-Cell Proof &amp; Nesting Guard
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Seamless grids use{" "}
                    <code className="font-mono text-foreground">
                      gap: 0; background: transparent
                    </code>{" "}
                    with single-edge{" "}
                    <code className="font-mono text-foreground">
                      border-inline-end
                    </code>{" "}
                    and{" "}
                    <code className="font-mono text-foreground">
                      border-block-end
                    </code>{" "}
                    inside{" "}
                    <code className="font-mono text-foreground">@scope</code> —
                    eliminating orphan-cell blocks and double borders.
                  </p>
                </div>
                <Badge variant="outline">5 Grid Arrangements + 2 Proofs</Badge>
              </div>

              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                {/* 3.1 Gapped */}
                <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-foreground">
                      A. Gapped Grid (Default)
                    </h4>
                    <ElementTag>
                      &lt;BentoGrid variant=&quot;gapped&quot;&gt;
                    </ElementTag>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Spaced grid where every untouched{" "}
                    <code className="font-mono text-foreground">
                      &lt;Card&gt;
                    </code>{" "}
                    keeps its active Theme Framing, radius, border, and shadow.
                  </p>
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
                </div>

                {/* 3.2 Standalone Rounded Seamless */}
                <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-foreground">
                      B. Standalone Seamless (Rounded Frame)
                    </h4>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ElementTag>
                        &lt;BentoGrid variant=&quot;seamless&quot;&gt;
                      </ElementTag>
                      <ElementTag>
                        data-grid-frame=&quot;rounded&quot;
                      </ElementTag>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Wraps in{" "}
                    <code className="font-mono text-foreground">
                      data-grid-frame=&quot;rounded&quot;
                    </code>{" "}
                    (
                    <code className="font-mono text-foreground">
                      overflow: clip
                    </code>
                    ) so all 4 outer corners curve cleanly at{" "}
                    <code className="font-mono text-foreground">
                      --radius-outer
                    </code>{" "}
                    with single-width inner seams.
                  </p>
                  <BentoGrid
                    variant="seamless"
                    className="grid-cols-1 sm:grid-cols-3"
                  >
                    {["Cell A", "Cell B", "Cell C"].map((title) => (
                      <div
                        key={title}
                        className="flex min-w-0 flex-col gap-1 bg-background p-3.5"
                      >
                        <span className="font-mono text-xs font-medium text-foreground">
                          {title}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          border-inline-end + border-block-end
                        </span>
                      </div>
                    ))}
                  </BentoGrid>
                </div>

                {/* 3.3 Standalone Seamless + Marks */}
                <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-foreground">
                      C. Seamless + Corner Marks (Square)
                    </h4>
                    <ElementTag>
                      &lt;BentoGrid variant=&quot;seamless&quot; marks&gt;
                    </ElementTag>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Omits the clipped wrapper (
                    <code className="font-mono text-foreground">
                      overflow: visible
                    </code>
                    ) and draws{" "}
                    <code className="font-mono text-foreground">
                      border-inline-start
                    </code>{" "}
                    +{" "}
                    <code className="font-mono text-foreground">
                      border-block-start
                    </code>{" "}
                    so all four 9px{" "}
                    <code className="font-mono text-foreground">+</code> marks
                    sit unclipped on the outer vertices.
                  </p>
                  <div className="p-2">
                    <BentoGrid
                      variant="seamless"
                      marks
                      className="grid-cols-1 sm:grid-cols-3"
                    >
                      {["Vertex 1", "Vertex 2", "Vertex 3"].map((title) => (
                        <div
                          key={title}
                          className="flex min-w-0 flex-col gap-1 bg-background p-3.5"
                        >
                          <span className="font-mono text-xs font-medium text-foreground">
                            {title}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Unclipped + corner marks
                          </span>
                        </div>
                      ))}
                    </BentoGrid>
                  </div>
                </div>

                {/* 3.4 Flush Seamless inside SectionContent frame="flush" */}
                <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-foreground">
                      D. Flush Seamless Fused to Section Rails
                    </h4>
                    <ElementTag>
                      frame=&quot;flush&quot; + &lt;BentoGrid
                      variant=&quot;seamless&quot; flush&gt;
                    </ElementTag>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Strips outer border &amp; radius on the grid so inner seams
                    join directly into{" "}
                    <code className="font-mono text-foreground">
                      &lt;SectionContainer&gt;
                    </code>{" "}
                    rails with zero double borders.
                  </p>
                  <div className="border-border-subtle rounded-lg border border-dashed bg-background p-3">
                    <SectionRail guide="crosshairs" width="full">
                      <Section
                        as="div"
                        tone="muted"
                        rhythm="sm"
                        className={MINI_SECTION_CLASSES}
                      >
                        <SectionContainer container={false}>
                          <SectionHeader>
                            <SectionEyebrow>
                              &lt;Section guide=&quot;crosshairs&quot;&gt;
                            </SectionEyebrow>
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
                                <div
                                  key={cell}
                                  className="flex min-w-0 flex-col gap-0.5 bg-card p-3"
                                >
                                  <span className="font-mono text-xs font-medium text-foreground">
                                    {cell}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    0 double border
                                  </span>
                                </div>
                              ))}
                            </BentoGrid>
                          </SectionContent>
                        </SectionContainer>
                      </Section>
                    </SectionRail>
                  </div>
                </div>

                {/* 3.5 Orphan-Cell Proof: 5 items in 3 columns */}
                <div
                  data-testid="atlas-orphan-proof"
                  className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-foreground">
                      E. Orphan-Cell Proof (5 Cells in 3 Columns)
                    </h4>
                    <Badge variant="secondary">Slot 6 stays transparent</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Unlike{" "}
                    <code className="font-mono text-foreground">gap: 1px</code>{" "}
                    over a solid border background, single-edge cell collapse
                    leaves trailing empty slots completely transparent on{" "}
                    <code className="font-mono text-foreground">
                      grid-cols-3
                    </code>
                    .
                  </p>
                  <div className="rounded-lg bg-muted/40 p-2">
                    <BentoGrid
                      variant="seamless"
                      className="grid-cols-2 sm:grid-cols-3"
                    >
                      {ORPHAN_PROOF_CELLS.map((cell) => (
                        <div
                          key={cell.index}
                          data-atlas-orphan-cell={cell.index}
                          className="flex min-w-0 flex-col gap-1 bg-background p-3"
                        >
                          <span className="font-mono text-xs font-medium text-foreground">
                            {cell.title}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {cell.detail}
                          </span>
                        </div>
                      ))}
                    </BentoGrid>
                  </div>
                </div>

                {/* 3.6 Nested Seamless Guard Proof */}
                <div
                  data-testid="atlas-nested-guard"
                  className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-foreground">
                      F. Nested Seamless Auto-Degradation Guard
                    </h4>
                    <Badge variant="outline">1-Level @scope Cap</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    A nested{" "}
                    <code className="font-mono text-foreground">
                      &lt;BentoGrid variant=&quot;seamless&quot;&gt;
                    </code>{" "}
                    inside another seamless grid is caught by{" "}
                    <code className="font-mono text-foreground">
                      :not([data-grid=&quot;seamless&quot;]
                      [data-grid=&quot;seamless&quot;])
                    </code>{" "}
                    and degrades cleanly to gapped spacing.
                  </p>
                  <BentoGrid
                    variant="seamless"
                    className="grid-cols-1 sm:grid-cols-2"
                  >
                    <div className="flex min-w-0 flex-col gap-2 bg-background p-3.5">
                      <span className="font-mono text-xs font-medium text-foreground">
                        Outer Seamless Cell 1
                      </span>
                      <Well size="sm">
                        <p className="text-xs text-muted-foreground">
                          Standard cell with recessed{" "}
                          <code className="font-mono text-foreground">
                            &lt;Well&gt;
                          </code>
                        </p>
                      </Well>
                    </div>
                    <div className="flex min-w-0 flex-col gap-2 bg-background p-3.5">
                      <span className="font-mono text-xs font-medium text-foreground">
                        Outer Cell 2 → Nested Seamless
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
                </div>
              </div>
            </div>

            <Separator />

            {/* PART D: Element & Token Ownership Quick Reference */}
            <div
              data-testid="atlas-reference-matrix"
              className="flex min-w-0 flex-col gap-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-heading text-base font-semibold tracking-tight text-foreground">
                  4. Element &amp; Token Ownership Matrix
                </h3>
                <span className="font-mono text-xs text-muted-foreground">
                  Single-owner borders · Zero overlap
                </span>
              </div>

              <div className="rounded-xl border border-border bg-card">
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>
                          <span className="font-mono text-xs">Element</span>
                        </TableHead>
                        <TableHead>
                          <span className="font-mono text-xs">Key Props</span>
                        </TableHead>
                        <TableHead>
                          <span className="font-mono text-xs">
                            Cascading Tokens
                          </span>
                        </TableHead>
                        <TableHead>
                          <span className="font-mono text-xs">
                            Border &amp; Geometry Ownership
                          </span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ATLAS_REFERENCE_ROWS.map((row) => (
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
                  {ATLAS_REFERENCE_ROWS.map((row) => (
                    <div
                      key={row.element}
                      className="flex flex-col gap-1.5 p-3.5 text-xs"
                    >
                      <code className="font-mono font-medium text-foreground">
                        {row.element}
                      </code>
                      <p className="font-mono text-muted-foreground">
                        {row.props}
                      </p>
                      <code className="font-mono text-foreground">
                        {row.tokens}
                      </code>
                      <p className="text-muted-foreground">{row.ownership}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </SectionContent>
      </SectionContainer>
    </Section>
  )
}
