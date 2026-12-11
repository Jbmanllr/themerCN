"use client"

import { useId, useState } from "react"

import {
  CONCEPT_RULE_WIDTH_CLASS,
  CONCEPT_RULE_WIDTH_OPTIONS,
  ConceptCodeBlock,
  ConceptCodeSection,
  ITEM_EDGES_OPTIONS,
  ITEM_RULES_OPTIONS,
  InlineSelect,
  PATTERN_BREAK_OPTIONS,
  PageInspectorBar,
  RULE_STYLE_CLASS,
  RULE_STYLE_OPTIONS,
  SECTION_SPACE_OPTIONS,
  SECTION_TONE_OPTIONS,
  ScopeSwitcher,
  SpotlightOverlay,
  SpotlightTag,
  isConceptRuleWidth,
  isItemRules,
  isPatternBreakOption,
  isRuleStyleOption,
  isSectionSpace,
  isSectionTone,
  useSpotlightInspector,
  type ConceptRuleWidth,
  type ConceptSelectOption,
  type ItemRules,
  type PatternBreakOption,
  type RuleStyleOption,
  type SpotlightLayerMeta,
} from "@/components/concepts/concept-controls"
import { CardSurface } from "@/components/primitives/card-surface"
import { frameProps } from "@/components/primitives/frame-props"
import { Cell, Grid, GridMark } from "@/components/primitives/grid"
import {
  Container,
  Section,
  SectionDescription,
  SectionHeader,
  SectionTitle,
  type ContainerWidth,
  type SectionSpace,
  type SectionTone,
} from "@/components/primitives/section"
import {
  CANVAS_GRID_EDGES_OPTIONS,
  CANVAS_GRID_RULES_OPTIONS,
  CONTAINER_WIDTH_OPTIONS,
  CORNER_MARKS_OPTIONS,
  isCanvasGridEdges,
  isCanvasGridRules,
  isContainerWidthOption,
  isCornerMarksOption,
  type CanvasGridEdges,
  type CanvasGridRules,
  type CornerMarksOption,
} from "@/lib/canvas-layout"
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
import { Switch } from "@workspace/ui/components/switch"
import { cn } from "@workspace/ui/lib/utils"

type LayerId = "section" | "container" | "grid" | "cell" | "item" | "card"
type GlobalScope = "shell" | "lines"
type ScaleSize = "sm" | "default" | "lg"
type OuterFrameEdge = "all" | "rounded"
type TwoOrThreeCols = "2" | "3"
type StandaloneCols = "2" | "3" | "4"
type InnerRulesOption = "rows cols" | "rows" | "cols"
type InnerMarksOption = "none" | "crosshair" | "brackets" | "dots"
type CardFramingMode =
  "stock" | "segmented" | "nested" | "detached" | "outboard"
type Case5RuledOption = "both" | "bottom" | "none"

const GLOBAL_SCOPE_OPTIONS: readonly ConceptSelectOption<GlobalScope>[] = [
  { value: "shell", label: "Shell" },
  { value: "lines", label: "Lines" },
]

const LAYER_TO_SCOPE: Readonly<Record<LayerId, GlobalScope>> = {
  section: "shell",
  container: "shell",
  grid: "lines",
  cell: "lines",
  item: "lines",
  card: "lines",
}

const BY_ID: Readonly<Record<LayerId, SpotlightLayerMeta<LayerId>>> = {
  section: {
    id: "section",
    tag: "<Section>",
    summary:
      "Full-width band. Sets background tone, vertical padding, and optional full-width horizontal rules.",
    tokens: "tone · space · ruled · --section-space",
    dotClass: "bg-emerald-500",
    overlayClass: "ring-1 ring-inset ring-emerald-500/55 bg-emerald-500/8",
    badgeClass:
      "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200",
  },
  container: {
    id: "container",
    tag: "<Container>",
    summary: "Centers content with max width and responsive side padding.",
    tokens: "width · --container-width · --container-gutter",
    dotClass: "bg-indigo-500",
    overlayClass: "ring-1 ring-inset ring-indigo-500/55 bg-indigo-500/8",
    badgeClass:
      "border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200",
  },
  grid: {
    id: "grid",
    tag: "<Grid>",
    summary:
      "With rules or edges: flush frame (gap 0, 1px seams). With neither: loose grid (gap 1rem, children untouched).",
    tokens: "columns · rules · edges · marks",
    dotClass: "bg-violet-500",
    overlayClass: "ring-1 ring-inset ring-violet-500/55 bg-violet-500/8",
    badgeClass:
      "border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-200",
  },
  cell: {
    id: "cell",
    tag: "<Cell>",
    summary:
      "Owns padding (--cell-pad), spans, and patterns. Anything inside a Cell is its own isolated world again.",
    tokens: "span · padded · pattern · --cell-pad",
    dotClass: "bg-rose-500",
    overlayClass: "ring-1 ring-inset ring-rose-500/55 bg-rose-500/8",
    badgeClass:
      "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-200",
  },
  item: {
    id: "item",
    tag: "<ItemGroup>",
    summary: "Stock shadcn list reading the same line style and thickness.",
    tokens: "data-rules · data-edges · --rule-*",
    dotClass: "bg-sky-500",
    overlayClass: "ring-1 ring-inset ring-sky-500/55 bg-sky-500/9",
    badgeClass:
      "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-200",
  },
  card: {
    id: "card",
    tag: "<Card>",
    summary:
      "Stock shadcn Card. Keeps full framing, radius, and border inside a loose Grid or padded Cell.",
    tokens: "frameProps('segmented' | 'nested' | 'detached' | 'outboard')",
    dotClass: "bg-amber-500",
    overlayClass: "ring-1 ring-inset ring-amber-500/60 bg-amber-500/10",
    badgeClass:
      "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
}

const LAYERS: readonly SpotlightLayerMeta<LayerId>[] = [
  BY_ID.section,
  BY_ID.container,
  BY_ID.grid,
  BY_ID.cell,
  BY_ID.item,
  BY_ID.card,
]

const SIZE_OPTIONS: readonly ConceptSelectOption<ScaleSize>[] = [
  { value: "sm", label: "Small" },
  { value: "default", label: "Default" },
  { value: "lg", label: "Large" },
]

const OUTER_EDGE_OPTIONS: readonly ConceptSelectOption<OuterFrameEdge>[] = [
  { value: "all", label: "Square" },
  { value: "rounded", label: "Rounded" },
]

const TWO_OR_THREE_COL_OPTIONS: readonly ConceptSelectOption<TwoOrThreeCols>[] =
  [
    { value: "2", label: "2 cols" },
    { value: "3", label: "3 cols" },
  ]

const STANDALONE_COL_OPTIONS: readonly ConceptSelectOption<StandaloneCols>[] = [
  { value: "2", label: "2 cols" },
  { value: "3", label: "3 cols" },
  { value: "4", label: "4 cols" },
]

const INNER_RULES_OPTIONS: readonly ConceptSelectOption<InnerRulesOption>[] = [
  { value: "rows cols", label: "Rows + cols" },
  { value: "rows", label: "Rows only" },
  { value: "cols", label: "Cols only" },
]

const INNER_MARKS_OPTIONS: readonly ConceptSelectOption<InnerMarksOption>[] = [
  { value: "none", label: "None" },
  { value: "crosshair", label: "Crosshair" },
  { value: "brackets", label: "Brackets" },
  { value: "dots", label: "Dots" },
]

const CARD_FRAMING_OPTIONS: readonly ConceptSelectOption<CardFramingMode>[] = [
  { value: "stock", label: "Default" },
  { value: "segmented", label: "Segmented" },
  { value: "nested", label: "Nested" },
  { value: "outboard", label: "Outboard" },
  { value: "detached", label: "Detached" },
]

const CASE5_RULED_OPTIONS: readonly ConceptSelectOption<Case5RuledOption>[] = [
  { value: "both", label: "Both (collapsed)" },
  { value: "bottom", label: "Bottom only" },
  { value: "none", label: "None" },
]

const RAIL_MARKS_OPTIONS: readonly ConceptSelectOption<InnerMarksOption>[] = [
  { value: "crosshair", label: "Crosshair" },
  { value: "dots", label: "Dots" },
  { value: "brackets", label: "Brackets" },
  { value: "none", label: "None" },
]

const BREAK_HEIGHT_CLASS: Readonly<Record<ScaleSize, string>> = {
  sm: "h-6",
  default: "h-10",
  lg: "h-16",
}

const CELL_PAD_CLASS: Readonly<Record<ScaleSize, string>> = {
  sm: "[--cell-pad:1rem]",
  default: "",
  lg: "[--cell-pad:2rem]",
}

const GAP_CLASS: Readonly<Record<ScaleSize, string>> = {
  sm: "gap-2",
  default: "gap-4",
  lg: "gap-6",
}

const RESPONSIVE_COLS_CLASS: Readonly<Record<StandaloneCols, string>> = {
  "2": "[--cols:1] md:[--cols:2]",
  "3": "[--cols:1] md:[--cols:3]",
  "4": "[--cols:1] sm:[--cols:2] lg:[--cols:4]",
}

const CASE1_SIBLING_CELLS = [
  {
    title: "Sibling 01",
    body: "Need 3 columns under a 2-column block? Stack a sibling <Grid columns={3}> right below.",
  },
  {
    title: "Sibling 02",
    body: "Touching borders collapse to a single 1px seam with zero double alpha in dark mode.",
  },
  {
    title: "Sibling 03",
    body: "Padding lives inside each <Cell padded> via --cell-pad.",
  },
] as const

const CASE2_CARDS = [
  {
    title: "Deployments",
    description: "Zero-downtime rollouts on every branch.",
    meta: "14 active",
  },
  {
    title: "Observability",
    description: "Real-time logs and latency percentiles.",
    meta: "99.98% uptime",
  },
  {
    title: "Edge Cache",
    description: "Instant invalidation across 35 regions.",
    meta: "18ms median",
  },
  {
    title: "Access Control",
    description: "Scoped workspace tokens and SSO roles.",
    meta: "RBAC ready",
  },
] as const

const CASE3_INSET_SLOTS = [
  { label: "01 · Border", value: "--rule-width" },
  { label: "02 · Style", value: "--rule-style" },
  { label: "03 · Color", value: "--rule-color" },
  { label: "04 · Marks", value: "--mark-size" },
  { label: "05 · Padding", value: "--cell-pad" },
  { label: "06 · Gap", value: "0px (flush)" },
] as const

const CASE4_STANDALONE_CARDS = [
  {
    title: "Loose Grid 01",
    body: "No rules and no edges: behaves like a plain CSS Grid with default gap.",
  },
  {
    title: "Loose Grid 02",
    body: "Direct Cards keep their own borders, radii, and shadows untouched.",
  },
  {
    title: "Loose Grid 03",
    body: "Responsive [--cols:1] md:[--cols:N] overrides columns={N} cleanly.",
  },
] as const

const CASE5_RAIL_CELLS = [
  {
    title: "Rail Col 01",
    body: "Left and right vertical rails stay locked to the Container edges.",
  },
  {
    title: "Rail Col 02",
    body: "Interior seams use the same --rule-width and --rule-style tokens.",
  },
  {
    title: "Rail Col 03",
    body: "Trailing cell borders clip cleanly against Section ruled with zero double alpha.",
  },
] as const

const CASE5_FLOATING_CELLS = [
  {
    title: "Inset Left",
    body: "Floats inside a padded Section with breathing room above and below.",
  },
  {
    title: "Inset Right",
    body: "Aligns to the exact same Container edges as the vertical rails above.",
  },
] as const

function isScaleSize(v: string | null): v is ScaleSize {
  return v === "sm" || v === "default" || v === "lg"
}
function isOuterFrameEdge(v: string | null): v is OuterFrameEdge {
  return v === "all" || v === "rounded"
}
function isTwoOrThreeCols(v: string | null): v is TwoOrThreeCols {
  return v === "2" || v === "3"
}
function isStandaloneCols(v: string | null): v is StandaloneCols {
  return v === "2" || v === "3" || v === "4"
}
function isInnerRulesOption(v: string | null): v is InnerRulesOption {
  return v === "rows cols" || v === "rows" || v === "cols"
}
function isInnerMarksOption(v: string | null): v is InnerMarksOption {
  return v === "none" || v === "crosshair" || v === "brackets" || v === "dots"
}
function isCardFramingMode(v: string | null): v is CardFramingMode {
  return (
    v === "stock" ||
    v === "segmented" ||
    v === "nested" ||
    v === "outboard" ||
    v === "detached"
  )
}
function isCase5RuledOption(v: string | null): v is Case5RuledOption {
  return v === "both" || v === "bottom" || v === "none"
}

export function AnatomyInspector() {
  const idPrefix = useId()
  const [globalScope, setGlobalScope] = useState<GlobalScope>("shell")
  const inspector = useSpotlightInspector<LayerId>({
    onPin: (id) => setGlobalScope(LAYER_TO_SCOPE[id]),
  })
  const { isLit, hoverProps, overlayOpacity } = inspector

  // Global shell + cascading line tokens (shared across all 4 separated cases)
  const [width, setWidth] = useState<ContainerWidth>("default")
  const [sectionSpace, setSectionSpace] = useState<SectionSpace>("default")
  const [ruleStyle, setRuleStyle] = useState<RuleStyleOption>("solid")
  const [ruleWidth, setRuleWidth] = useState<ConceptRuleWidth>("theme")
  const [gridMarks, setGridMarks] = useState<CornerMarksOption>("crosshair")

  // Case 1 — Flush stacked grids & pattern break
  const [sec1Tone, setSec1Tone] = useState<SectionTone>("default")
  const [c1Rules, setC1Rules] = useState<CanvasGridRules>("rows cols")
  const [c1Edges, setC1Edges] = useState<CanvasGridEdges>("all")
  const [c1CellPadded, setC1CellPadded] = useState(true)
  const [c1ShowGridMark, setC1ShowGridMark] = useState(true)
  const [c1BreakPattern, setC1BreakPattern] =
    useState<PatternBreakOption>("hatched")
  const [c1BreakHeight, setC1BreakHeight] = useState<ScaleSize>("default")
  const [c1ItemRules, setC1ItemRules] = useState<ItemRules>("rows")
  const [c1ItemEdges, setC1ItemEdges] = useState<CanvasGridEdges>("rounded")

  // Case 2 — Framed band with spaced cards (outer Grid -> padded Cell -> loose Grid)
  const [c2OuterEdges, setC2OuterEdges] = useState<OuterFrameEdge>("all")
  const [c2OuterPad, setC2OuterPad] = useState<ScaleSize>("default")
  const [c2Cols, setC2Cols] = useState<TwoOrThreeCols>("3")
  const [c2Gap, setC2Gap] = useState<ScaleSize>("default")
  const [c2CardFraming, setC2CardFraming] = useState<CardFramingMode>("stock")

  // Case 3 — Inset flush grid inside a padded cell (outer Grid -> padded Cell -> flush Grid)
  const [c3OuterEdges, setC3OuterEdges] = useState<OuterFrameEdge>("all")
  const [c3OuterPad, setC3OuterPad] = useState<ScaleSize>("default")
  const [c3InnerRules, setC3InnerRules] =
    useState<InnerRulesOption>("rows cols")
  const [c3InnerEdges, setC3InnerEdges] = useState<OuterFrameEdge>("all")
  const [c3InnerMarks, setC3InnerMarks] = useState<InnerMarksOption>("none")
  const [c3InnerCellPad, setC3InnerCellPad] = useState(true)

  // Case 4 — Standalone unframed loose grid
  const [c4Cols, setC4Cols] = useState<StandaloneCols>("3")
  const [c4Gap, setC4Gap] = useState<ScaleSize>("default")
  const [c4Pattern, setC4Pattern] = useState<PatternBreakOption>("hatched")

  // Case 5 — Full-width section rules + centered vertical rails
  const [c5Ruled, setC5Ruled] = useState<Case5RuledOption>("both")
  const [c5Band1Tone, setC5Band1Tone] = useState<SectionTone>("default")
  const [c5Break, setC5Break] = useState<PatternBreakOption>("hatched")
  const [c5BreakHeight, setC5BreakHeight] = useState<ScaleSize>("default")
  const [c5Band2Rules, setC5Band2Rules] =
    useState<InnerRulesOption>("rows cols")
  const [c5RailMarks, setC5RailMarks] = useState<InnerMarksOption>("crosshair")
  const [c5FloatingSpace, setC5FloatingSpace] = useState<ScaleSize>("default")
  const [c5SideGutters, setC5SideGutters] = useState(false)

  const tokenClasses = cn(
    RULE_STYLE_CLASS[ruleStyle],
    CONCEPT_RULE_WIDTH_CLASS[ruleWidth]
  )
  const c1IsPartitioned = c1Rules !== "none" || c1Edges !== "none"
  const c1IsStacked = c1Edges === "all"
  const c2ColNum = Number(c2Cols)
  const c2VisibleCards = CASE2_CARDS.slice(0, c2ColNum === 2 ? 4 : 3)
  const c2CardAttrs =
    c2CardFraming === "stock" ? undefined : frameProps(c2CardFraming)
  const c2UsesCardSurface = c2CardFraming === "nested"
  const c4ColNum = Number(c4Cols)

  const reset = () => {
    setWidth("default")
    setSectionSpace("default")
    setRuleStyle("solid")
    setRuleWidth("theme")
    setGridMarks("crosshair")

    setSec1Tone("default")
    setC1Rules("rows cols")
    setC1Edges("all")
    setC1CellPadded(true)
    setC1ShowGridMark(true)
    setC1BreakPattern("hatched")
    setC1BreakHeight("default")
    setC1ItemRules("rows")
    setC1ItemEdges("rounded")

    setC2OuterEdges("all")
    setC2OuterPad("default")
    setC2Cols("3")
    setC2Gap("default")
    setC2CardFraming("stock")

    setC3OuterEdges("all")
    setC3OuterPad("default")
    setC3InnerRules("rows cols")
    setC3InnerEdges("all")
    setC3InnerMarks("none")
    setC3InnerCellPad(true)

    setC4Cols("3")
    setC4Gap("default")
    setC4Pattern("hatched")

    setC5Ruled("both")
    setC5Band1Tone("default")
    setC5Break("hatched")
    setC5BreakHeight("default")
    setC5Band2Rules("rows cols")
    setC5RailMarks("crosshair")
    setC5FloatingSpace("default")
    setC5SideGutters(false)

    inspector.reset()
  }

  // Live JSX snippets (1 per separated case + 4-case cheat sheet at the bottom)
  const containerPropsStr = width !== "default" ? ` width="${width}"` : ""
  const marksAttr = gridMarks !== "none" ? ` marks="${gridMarks}"` : ""
  const c1SectionProps = [
    sec1Tone !== "default" ? `tone="${sec1Tone}"` : "",
    sectionSpace !== "default" ? `space="${sectionSpace}"` : "",
    tokenClasses ? `className="${tokenClasses}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const c1HeaderGridProps = [
    "columns={1}",
    c1Edges !== "none" ? `edges="${c1Edges}"` : "",
    gridMarks !== "none" ? `marks="${gridMarks}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const c1TwoColProps = [
    "columns={2}",
    c1Rules !== "none" ? `rules="${c1Rules}"` : "",
    c1Edges !== "none" ? `edges="${c1Edges}"` : "",
    gridMarks !== "none" ? `marks="${gridMarks}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const c1ThreeColProps = [
    "columns={3}",
    c1Rules !== "none" ? `rules="${c1Rules}"` : "",
    c1Edges !== "none" ? `edges="${c1Edges}"` : "",
    gridMarks !== "none" ? `marks="${gridMarks}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const c1ItemProps = [
    c1ItemRules !== "none" ? `data-rules="${c1ItemRules}"` : "",
    c1ItemEdges !== "none" ? `data-edges="${c1ItemEdges}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const c1CellPadAttr = c1CellPadded ? "" : " padded={false}"

  const case1Code = [
    `<Section${c1SectionProps ? ` ${c1SectionProps}` : ""}>`,
    `  <Container${containerPropsStr}>`,
    `    <Grid ${c1HeaderGridProps}>`,
    `      <Cell${c1CellPadAttr}><SectionHeader>...</SectionHeader></Cell>`,
    `    </Grid>`,
    `    <Grid ${c1TwoColProps}>`,
    c1ShowGridMark ? `      <GridMark col={2} row={2} />` : null,
    `      <Cell${c1CellPadAttr}>Stacked grids share 1px seams</Cell>`,
    `      <Cell${c1CellPadAttr}>`,
    `        <ItemGroup${c1ItemProps ? ` ${c1ItemProps}` : ""}>...</ItemGroup>`,
    `      </Cell>`,
    `      <Cell span={2}${c1CellPadAttr}>Full-row cell</Cell>`,
    `    </Grid>`,
    c1BreakPattern !== "none"
      ? `    <Grid ${c1HeaderGridProps}>\n      <Cell padded={false} pattern="${c1BreakPattern}" className="${BREAK_HEIGHT_CLASS[c1BreakHeight]}" />\n    </Grid>`
      : null,
    `    <Grid ${c1ThreeColProps}>`,
    `      <Cell${c1CellPadAttr}>Sibling 01</Cell>`,
    `      <Cell${c1CellPadAttr}>Sibling 02</Cell>`,
    `      <Cell${c1CellPadAttr}>Sibling 03</Cell>`,
    `    </Grid>`,
    `  </Container>`,
    `</Section>`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n")

  const c2PadClass = CELL_PAD_CLASS[c2OuterPad]
  const c2GapClass = c2Gap !== "default" ? ` ${GAP_CLASS[c2Gap]}` : ""
  const c2CardLine =
    c2CardFraming === "stock"
      ? `        <Card>...</Card>`
      : c2UsesCardSurface
        ? `        <div {...frameProps("${c2CardFraming}")}><Card><CardSurface>...</CardSurface></Card></div>`
        : `        <div {...frameProps("${c2CardFraming}")}><Card>...</Card></div>`
  const case2Code = [
    `{/* Outer Grid draws frame; Cell owns padding; inner loose Grid owns gap */}`,
    `<Grid columns={1} edges="${c2OuterEdges}"${marksAttr}>`,
    `  <Cell${c2PadClass ? ` className="${c2PadClass}"` : ""}>`,
    `    <Grid columns={${c2ColNum}} className="${RESPONSIVE_COLS_CLASS[c2Cols]}${c2GapClass}">`,
    c2CardLine,
    c2CardLine,
    c2CardLine,
    `    </Grid>`,
    `  </Cell>`,
    `</Grid>`,
  ].join("\n")

  const c3PadClass = CELL_PAD_CLASS[c3OuterPad]
  const c3InnerMarksAttr =
    c3InnerMarks !== "none" ? ` marks="${c3InnerMarks}"` : ""
  const c3InnerPadAttr = c3InnerCellPad ? "" : " padded={false}"
  const case3Code = [
    `{/* Outer Grid draws frame; Cell owns padding; inner flush Grid keeps 0px gap + 1px rules */}`,
    `<Grid columns={1} edges="${c3OuterEdges}"${marksAttr}>`,
    `  <Cell${c3PadClass ? ` className="${c3PadClass}"` : ""}>`,
    `    <Grid columns={3} rules="${c3InnerRules}" edges="${c3InnerEdges}"${c3InnerMarksAttr}>`,
    `      <Cell${c3InnerPadAttr}>01 · Border</Cell>`,
    `      <Cell${c3InnerPadAttr}>02 · Style</Cell>`,
    `      <Cell${c3InnerPadAttr}>03 · Color</Cell>`,
    `      <Cell${c3InnerPadAttr}>04 · Marks</Cell>`,
    `      <Cell${c3InnerPadAttr}>05 · Padding</Cell>`,
    `      <Cell${c3InnerPadAttr}>06 · Gap</Cell>`,
    `    </Grid>`,
    `  </Cell>`,
    `</Grid>`,
  ].join("\n")

  const c4GapClass = c4Gap !== "default" ? ` ${GAP_CLASS[c4Gap]}` : ""
  const case4Code = [
    `{/* Neither rules nor edges: loose CSS Grid with default gap, children untouched */}`,
    `<Grid columns={${c4ColNum}} className="${RESPONSIVE_COLS_CLASS[c4Cols]}${c4GapClass}">`,
    `  <Card>...</Card>`,
    `  <Card>...</Card>`,
    `  <Card>...</Card>`,
    c4Pattern !== "none"
      ? `  <Cell padded={false} pattern="${c4Pattern}" className="min-h-24 rounded-xl border border-border" />`
      : null,
    `</Grid>`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n")

  const c5RuledAttr = c5Ruled !== "none" ? ` ruled="${c5Ruled}"` : ""
  const c5RailMarksAttr =
    c5RailMarks !== "none" ? ` marks="${c5RailMarks}"` : ""
  const c5Band1Props = [
    c5Band1Tone !== "default" ? `tone="${c5Band1Tone}"` : "",
    'space="none"',
    c5Ruled !== "none" ? `ruled="${c5Ruled}"` : "",
    tokenClasses ? `className="${tokenClasses}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const c5Band2SectionProps = [
    'space="none"',
    c5Ruled !== "none" ? `ruled="${c5Ruled}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const c5Band3SectionProps = [
    c5FloatingSpace !== "default" ? `space="${c5FloatingSpace}"` : "",
    c5Ruled !== "none" ? `ruled="${c5Ruled}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const case5Code = [
    `{/* Band 1: full-width section rules + centered vertical rails */}`,
    `<Section ${c5Band1Props}>`,
    `  <Container${containerPropsStr}>`,
    `    <Grid columns={1} edges="inline"${c5RailMarksAttr}>`,
    `      <Cell className="py-10 bg-card/30">...</Cell>`,
    `    </Grid>`,
    `  </Container>`,
    `</Section>`,
    c5Break !== "none"
      ? [
          `{/* Hatched break strictly inside the centered rails */}`,
          `<Section as="div" space="none"${c5RuledAttr}>`,
          `  <Container${containerPropsStr}>`,
          `    <Grid columns={1} edges="inline">`,
          `      <Cell padded={false} pattern="${c5Break}" className="${BREAK_HEIGHT_CLASS[c5BreakHeight]}" />`,
          `    </Grid>`,
          `  </Container>`,
          `</Section>`,
        ].join("\n")
      : null,
    `{/* Band 2: flush 3-col grid + full-row bottom cell inside the same rails */}`,
    `<Section ${c5Band2SectionProps}>`,
    `  <Container${containerPropsStr}>`,
    ...(c5SideGutters
      ? [
          `    <Grid rules="cols" edges="inline"${c5RailMarksAttr} className="grid-cols-[1.5rem_minmax(0,1fr)_1.5rem] md:grid-cols-[2.5rem_minmax(0,1fr)_2.5rem]">`,
          `      <Cell padded={false} pattern="hatched" />`,
          `      <Cell padded={false}>`,
          `        <Grid columns={3} rules="${c5Band2Rules}" edges="none" className="[--cols:1] md:[--cols:3]">`,
          `          <Cell>Rail Col 01</Cell>`,
          `          <Cell>Rail Col 02</Cell>`,
          `          <Cell>Rail Col 03</Cell>`,
          `          <Cell span={3}>Full-width row inside centered rails</Cell>`,
          `        </Grid>`,
          `      </Cell>`,
          `      <Cell padded={false} pattern="hatched" />`,
          `    </Grid>`,
        ]
      : [
          `    <Grid columns={3} rules="${c5Band2Rules}" edges="inline"${c5RailMarksAttr} className="[--cols:1] md:[--cols:3]">`,
          `      <Cell>Rail Col 01</Cell>`,
          `      <Cell>Rail Col 02</Cell>`,
          `      <Cell>Rail Col 03</Cell>`,
          `      <Cell span={3}>Full-width row inside centered rails</Cell>`,
          `    </Grid>`,
        ]),
    `  </Container>`,
    `</Section>`,
    `{/* Band 3: floating padded section with inset framed grid aligned to same Container */}`,
    `<Section${c5Band3SectionProps ? ` ${c5Band3SectionProps}` : ""}>`,
    `  <Container${containerPropsStr}>`,
    `    <Grid columns={1} edges="all"${marksAttr}>`,
    `      <Cell className="bg-muted/25">`,
    `        <Grid columns={2} rules="rows cols" edges="all" className="bg-background [--cols:1] md:[--cols:2]">`,
    `          <Cell>Inset Left</Cell>`,
    `          <Cell>Inset Right</Cell>`,
    `        </Grid>`,
    `      </Cell>`,
    `    </Grid>`,
    `  </Container>`,
    `</Section>`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n")

  const cheatSheetCode = [
    `import { Container, Section } from "@/components/primitives/section"`,
    `import { Grid, Cell${c1ShowGridMark ? ", GridMark" : ""} } from "@/components/primitives/grid"`,
    `import { Card } from "@workspace/ui/components/card"`,
    `import { ItemGroup, Item } from "@workspace/ui/components/item"`,
    ``,
    `// 1. Flush stacked grids (edges="all" collapses touching seams to 1px)`,
    case1Code,
    ``,
    `// 2. Framed band with spaced cards (outer Grid -> padded Cell -> loose Grid)`,
    case2Code,
    ``,
    `// 3. Inset flush grid inside a padded cell (outer Grid -> padded Cell -> flush Grid)`,
    case3Code,
    ``,
    `// 4. Standalone loose grid (no rules, no edges)`,
    case4Code,
    ``,
    `// 5. Full-width section rules + centered vertical rails (Section ruled + Grid edges="inline")`,
    case5Code,
  ].join("\n")

  return (
    <>
      <PageInspectorBar
        layers={LAYERS}
        inspector={inspector}
        onReset={reset}
        idleHint="Hover a chip or click Section, Container, Grid, Cell, ItemGroup, or Card below."
        controls={
          <>
            <ScopeSwitcher
              ariaLabel="Layout parameter group"
              value={globalScope}
              options={GLOBAL_SCOPE_OPTIONS}
              onChange={setGlobalScope}
            />

            {globalScope === "shell" && (
              <>
                <InlineSelect
                  id={`${idPrefix}-width`}
                  label="Width"
                  ariaLabel="Layout container width"
                  value={width}
                  items={CONTAINER_WIDTH_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isContainerWidthOption(v)) setWidth(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-sec-space`}
                  label="Section space"
                  ariaLabel="Layout section space"
                  value={sectionSpace}
                  items={SECTION_SPACE_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isSectionSpace(v)) setSectionSpace(v)
                  }}
                />
              </>
            )}

            {globalScope === "lines" && (
              <>
                <InlineSelect
                  id={`${idPrefix}-style`}
                  label="Lines"
                  ariaLabel="Layout rule style"
                  value={ruleStyle}
                  items={RULE_STYLE_OPTIONS}
                  widthClass="w-24"
                  onValueChange={(v) => {
                    if (isRuleStyleOption(v)) setRuleStyle(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-thickness`}
                  label="Thickness"
                  ariaLabel="Layout rule width"
                  value={ruleWidth}
                  items={CONCEPT_RULE_WIDTH_OPTIONS}
                  widthClass="w-24"
                  onValueChange={(v) => {
                    if (isConceptRuleWidth(v)) setRuleWidth(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-grid-marks`}
                  label="Corners"
                  ariaLabel="Layout grid marks"
                  value={gridMarks}
                  items={CORNER_MARKS_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isCornerMarksOption(v)) setGridMarks(v)
                  }}
                />
              </>
            )}
          </>
        }
      />

      {/* =====================================================================
          CASE 1 — Flush stacked sibling Grids + Pattern Break + Stock ItemGroup
         ===================================================================== */}
      <Section
        as="section"
        tone={sec1Tone}
        space={sectionSpace}
        {...hoverProps("section")}
        className={tokenClasses}
      >
        <SpotlightOverlay
          visible={isLit("section")}
          overlayClass={BY_ID.section.overlayClass}
          opacity={overlayOpacity}
        />
        <SpotlightTag
          visible={isLit("section")}
          label={`<Section tone="${sec1Tone}" space="${sectionSpace}">`}
          badgeClass={BY_ID.section.badgeClass}
          positionClass="top-2 start-4"
          opacity={overlayOpacity}
        />

        <Container
          width={width}
          {...hoverProps("container")}
          className="relative flex flex-col gap-6"
        >
          <SpotlightOverlay
            visible={isLit("container")}
            overlayClass={BY_ID.container.overlayClass}
            opacity={overlayOpacity}
          />
          <SpotlightTag
            visible={isLit("container")}
            label={`<Container width="${width}">`}
            badgeClass={BY_ID.container.badgeClass}
            positionClass={
              sectionSpace === "none" ? "bottom-1 start-4" : "-top-7 end-4"
            }
            opacity={overlayOpacity}
          />

          {/* Case 1 Local Control Strip (outside the live Grid frames) */}
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3.5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">Case 1</Badge>
                <span className="text-sm font-medium text-foreground">
                  Flush stacked grids &amp; pattern break
                </span>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                Gap 0 · shared 1px seams · sibling grids
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <InlineSelect
                id={`${idPrefix}-c1-tone`}
                label="Tone"
                ariaLabel="Case 1 section tone"
                value={sec1Tone}
                items={SECTION_TONE_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isSectionTone(v)) setSec1Tone(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c1-rules`}
                label="Rules"
                ariaLabel="Case 1 grid rules"
                value={c1Rules}
                items={CANVAS_GRID_RULES_OPTIONS}
                widthClass="w-44"
                onValueChange={(v) => {
                  if (isCanvasGridRules(v)) setC1Rules(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c1-edges`}
                label="Edges"
                ariaLabel="Case 1 grid edges"
                value={c1Edges}
                items={CANVAS_GRID_EDGES_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isCanvasGridEdges(v)) setC1Edges(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c1-break`}
                label="Break"
                ariaLabel="Case 1 pattern break"
                value={c1BreakPattern}
                items={PATTERN_BREAK_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isPatternBreakOption(v)) setC1BreakPattern(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c1-break-h`}
                label="Height"
                ariaLabel="Case 1 pattern break height"
                value={c1BreakHeight}
                items={SIZE_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isScaleSize(v)) setC1BreakHeight(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c1-item-rules`}
                label="Item rules"
                ariaLabel="Case 1 item rules"
                value={c1ItemRules}
                items={ITEM_RULES_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isItemRules(v)) setC1ItemRules(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c1-item-edges`}
                label="Item border"
                ariaLabel="Case 1 item edges"
                value={c1ItemEdges}
                items={ITEM_EDGES_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isCanvasGridEdges(v)) setC1ItemEdges(v)
                }}
              />
              <div className="flex items-center gap-1.5">
                <Switch
                  id={`${idPrefix}-c1-cell-pad`}
                  size="sm"
                  checked={c1CellPadded}
                  onCheckedChange={setC1CellPadded}
                />
                <Label htmlFor={`${idPrefix}-c1-cell-pad`}>Cell pad</Label>
              </div>
              <div className="flex items-center gap-1.5">
                <Switch
                  id={`${idPrefix}-c1-grid-mark`}
                  size="sm"
                  checked={c1ShowGridMark}
                  onCheckedChange={setC1ShowGridMark}
                />
                <Label htmlFor={`${idPrefix}-c1-grid-mark`}>GridMark</Label>
              </div>
            </div>
          </div>

          {/* Live Case 1 Stacked Grids */}
          <div
            data-testid="case-1-stacked"
            className={cn("flex flex-col", !c1IsStacked && "gap-6")}
          >
            {/* Band 1: Section intro */}
            <Grid
              columns={1}
              edges={c1Edges}
              marks={gridMarks}
              {...hoverProps("grid")}
            >
              <Cell
                padded={c1CellPadded}
                {...hoverProps("cell")}
                className={cn(
                  "relative bg-card/30",
                  !c1IsPartitioned && "rounded-xl border border-border"
                )}
              >
                <SpotlightOverlay
                  visible={isLit("grid")}
                  overlayClass={BY_ID.grid.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightOverlay
                  visible={isLit("cell")}
                  overlayClass={BY_ID.cell.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightTag
                  visible={isLit("grid")}
                  label={`<Grid columns={1} edges="${c1Edges}"${marksAttr}>`}
                  badgeClass={BY_ID.grid.badgeClass}
                  positionClass="top-2 end-2"
                  opacity={overlayOpacity}
                />
                <SectionHeader>
                  <SectionTitle as="h1">One line engine: Grid</SectionTitle>
                  <SectionDescription>
                    <code className="font-mono text-foreground">
                      &lt;Section&gt;
                    </code>{" "}
                    paints,{" "}
                    <code className="font-mono text-foreground">
                      &lt;Container&gt;
                    </code>{" "}
                    measures,{" "}
                    <code className="font-mono text-foreground">
                      &lt;Grid&gt;
                    </code>{" "}
                    draws lines. Padding only ever lives on{" "}
                    <code className="font-mono text-foreground">
                      &lt;Cell&gt;
                    </code>{" "}
                    — and anything inside a Cell is its own isolated world
                    again.
                  </SectionDescription>
                </SectionHeader>
              </Cell>
            </Grid>

            {/* Band 2: 2-column content + stock ItemGroup + span={2} */}
            <Grid
              columns={2}
              rules={c1Rules}
              edges={c1Edges}
              marks={gridMarks}
              {...hoverProps("grid")}
              className={cn(
                "[--cols:1] md:[--cols:2]",
                !c1IsPartitioned && "gap-4"
              )}
            >
              {c1ShowGridMark && (
                <GridMark col={2} row={2} className="hidden md:block" />
              )}

              <Cell
                padded={c1CellPadded}
                {...hoverProps("cell")}
                className={cn(
                  "relative flex flex-col gap-2 bg-card/50 text-foreground",
                  !c1IsPartitioned && "rounded-xl border border-border"
                )}
              >
                <SpotlightOverlay
                  visible={isLit("grid")}
                  overlayClass={BY_ID.grid.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightOverlay
                  visible={isLit("cell")}
                  overlayClass={BY_ID.cell.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightTag
                  visible={isLit("grid")}
                  label={`<Grid columns={2} rules="${c1Rules}" edges="${c1Edges}">`}
                  badgeClass={BY_ID.grid.badgeClass}
                  positionClass="top-2 end-2"
                  opacity={overlayOpacity}
                />
                <SpotlightTag
                  visible={isLit("cell")}
                  label={c1CellPadded ? "<Cell>" : "<Cell padded={false}>"}
                  badgeClass={BY_ID.cell.badgeClass}
                  positionClass="bottom-2 end-2"
                  opacity={overlayOpacity}
                />
                <h2 className="text-sm font-medium">
                  Geist-style grid stacking
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  With{" "}
                  <code className="font-mono text-foreground">
                    edges=&quot;all&quot;
                  </code>
                  , adjacent grids connect with a single 1px seam and no double
                  corner marks. Switch to{" "}
                  <code className="font-mono text-foreground">Rounded</code> or{" "}
                  <code className="font-mono text-foreground">Inner only</code>{" "}
                  to separate them.
                </p>
              </Cell>

              <Cell
                padded={c1CellPadded}
                {...hoverProps("cell")}
                className={cn(
                  "relative flex flex-col gap-3 bg-card/50 text-foreground",
                  !c1IsPartitioned && "rounded-xl border border-border"
                )}
              >
                <SpotlightOverlay
                  visible={isLit("grid")}
                  overlayClass={BY_ID.grid.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightOverlay
                  visible={isLit("cell")}
                  overlayClass={BY_ID.cell.overlayClass}
                  opacity={overlayOpacity}
                />
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-medium">&lt;ItemGroup&gt;</h2>
                  <SpotlightTag
                    visible={isLit("item")}
                    label={`<ItemGroup${c1ItemProps ? ` ${c1ItemProps}` : ""}>`}
                    badgeClass={BY_ID.item.badgeClass}
                    positionClass="top-2 end-2"
                    opacity={overlayOpacity}
                  />
                </div>
                <div {...hoverProps("item")} className="relative rounded-lg">
                  <SpotlightOverlay
                    visible={isLit("item")}
                    overlayClass={BY_ID.item.overlayClass}
                    opacity={overlayOpacity}
                  />
                  <ItemGroup
                    data-rules={
                      c1ItemRules !== "none" ? c1ItemRules : undefined
                    }
                    data-edges={
                      c1ItemEdges !== "none" ? c1ItemEdges : undefined
                    }
                  >
                    <Item role="listitem" size="xs">
                      <ItemContent>
                        <ItemTitle>Shared line style</ItemTitle>
                        <ItemDescription>
                          Follows Lines and Thickness automatically.
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <Badge variant="secondary">CSS</Badge>
                      </ItemActions>
                    </Item>
                    <Item role="listitem" size="xs">
                      <ItemContent>
                        <ItemTitle>Zero component fork</ItemTitle>
                        <ItemDescription>
                          Works on stock shadcn ItemGroup.
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <Badge variant="outline">Stock</Badge>
                      </ItemActions>
                    </Item>
                  </ItemGroup>
                </div>
              </Cell>

              <Cell
                span={2}
                padded={c1CellPadded}
                {...hoverProps("cell")}
                className={cn(
                  "relative flex flex-col gap-1.5 bg-card/30 text-foreground",
                  !c1IsPartitioned && "rounded-xl border border-border"
                )}
              >
                <SpotlightOverlay
                  visible={isLit("grid")}
                  overlayClass={BY_ID.grid.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightOverlay
                  visible={isLit("cell")}
                  overlayClass={BY_ID.cell.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightTag
                  visible={isLit("cell")}
                  label="<Cell span={2}>"
                  badgeClass={BY_ID.cell.badgeClass}
                  positionClass="top-2 end-2"
                  opacity={overlayOpacity}
                />
                <h2 className="text-sm font-medium">Full-row cell</h2>
                <p className="text-xs text-muted-foreground">
                  Spans 2 columns on desktop and clamps cleanly to 1 column on
                  mobile.
                </p>
              </Cell>
            </Grid>

            {/* Band 3: Pattern break cell */}
            {c1BreakPattern !== "none" && (
              <Grid
                columns={1}
                edges={c1Edges}
                marks={gridMarks}
                {...hoverProps("grid")}
              >
                <Cell
                  padded={false}
                  pattern={c1BreakPattern}
                  {...hoverProps("cell")}
                  className={cn(
                    "relative",
                    BREAK_HEIGHT_CLASS[c1BreakHeight],
                    !c1IsPartitioned && "rounded-xl border border-border"
                  )}
                >
                  <SpotlightOverlay
                    visible={isLit("cell")}
                    overlayClass={BY_ID.cell.overlayClass}
                    opacity={overlayOpacity}
                  />
                  <SpotlightTag
                    visible={isLit("cell")}
                    label={`<Cell pattern="${c1BreakPattern}" />`}
                    badgeClass={BY_ID.cell.badgeClass}
                    positionClass="top-1/2 end-3 -translate-y-1/2"
                    opacity={overlayOpacity}
                  />
                </Cell>
              </Grid>
            )}

            {/* Band 4: 3-column flush sibling band */}
            <Grid
              columns={3}
              rules={c1Rules}
              edges={c1Edges}
              marks={gridMarks}
              {...hoverProps("grid")}
              className={cn(
                "[--cols:1] md:[--cols:3]",
                !c1IsPartitioned && "gap-4"
              )}
            >
              {CASE1_SIBLING_CELLS.map((item, idx) => (
                <Cell
                  key={item.title}
                  padded={c1CellPadded}
                  {...hoverProps("cell")}
                  className={cn(
                    "relative flex flex-col gap-1.5 bg-card/40 text-foreground",
                    !c1IsPartitioned && "rounded-xl border border-border"
                  )}
                >
                  <SpotlightOverlay
                    visible={isLit("grid")}
                    overlayClass={BY_ID.grid.overlayClass}
                    opacity={overlayOpacity}
                  />
                  <SpotlightOverlay
                    visible={isLit("cell")}
                    overlayClass={BY_ID.cell.overlayClass}
                    opacity={overlayOpacity}
                  />
                  {idx === 0 && (
                    <SpotlightTag
                      visible={isLit("grid")}
                      label={`<Grid columns={3} rules="${c1Rules}" edges="${c1Edges}">`}
                      badgeClass={BY_ID.grid.badgeClass}
                      positionClass="top-2 end-2"
                      opacity={overlayOpacity}
                    />
                  )}
                  <h2 className="text-sm font-medium">{item.title}</h2>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </Cell>
              ))}
            </Grid>
          </div>

          <ConceptCodeBlock
            title="Case 1 · Flush stacked grids JSX"
            note="Adjacent edges='all' grids collapse touching borders to 1px with zero double alpha."
            code={case1Code}
          />
        </Container>
      </Section>

      {/* =====================================================================
          CASE 2 — Framed Band with Spaced Cards (Outer Grid -> Cell -> Loose Grid)
         ===================================================================== */}
      <Section
        as="section"
        tone="muted"
        space={sectionSpace}
        {...hoverProps("section")}
        className={cn("border-t border-border", tokenClasses)}
      >
        <SpotlightOverlay
          visible={isLit("section")}
          overlayClass={BY_ID.section.overlayClass}
          opacity={overlayOpacity}
        />
        <Container
          width={width}
          {...hoverProps("container")}
          className="relative flex flex-col gap-6"
        >
          <SpotlightOverlay
            visible={isLit("container")}
            overlayClass={BY_ID.container.overlayClass}
            opacity={overlayOpacity}
          />

          <div
            onClick={(event) => event.stopPropagation()}
            className="flex flex-col gap-3 rounded-xl border border-border bg-background/70 p-3.5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">Case 2</Badge>
                <span className="text-sm font-medium text-foreground">
                  Framed band with spaced cards
                </span>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                Outer &lt;Grid edges&gt; → padded &lt;Cell&gt; → loose
                &lt;Grid&gt; + &lt;Card&gt;
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <InlineSelect
                id={`${idPrefix}-c2-edges`}
                label="Outer edges"
                ariaLabel="Case 2 outer edges"
                value={c2OuterEdges}
                items={OUTER_EDGE_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isOuterFrameEdge(v)) setC2OuterEdges(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c2-pad`}
                label="Outer padding"
                ariaLabel="Case 2 outer padding"
                value={c2OuterPad}
                items={SIZE_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isScaleSize(v)) setC2OuterPad(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c2-cols`}
                label="Columns"
                ariaLabel="Case 2 columns"
                value={c2Cols}
                items={TWO_OR_THREE_COL_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isTwoOrThreeCols(v)) setC2Cols(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c2-gap`}
                label="Card gap"
                ariaLabel="Case 2 gap"
                value={c2Gap}
                items={SIZE_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isScaleSize(v)) setC2Gap(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c2-card`}
                label="Card framing"
                ariaLabel="Case 2 card framing"
                value={c2CardFraming}
                items={CARD_FRAMING_OPTIONS}
                widthClass="w-32"
                onValueChange={(v) => {
                  if (isCardFramingMode(v)) setC2CardFraming(v)
                }}
              />
            </div>
          </div>

          <Grid
            columns={1}
            edges={c2OuterEdges}
            marks={gridMarks}
            {...hoverProps("grid")}
          >
            <Cell
              {...hoverProps("cell")}
              className={cn(
                "relative bg-background/40",
                CELL_PAD_CLASS[c2OuterPad]
              )}
            >
              <SpotlightOverlay
                visible={isLit("grid")}
                overlayClass={BY_ID.grid.overlayClass}
                opacity={overlayOpacity}
              />
              <SpotlightOverlay
                visible={isLit("cell")}
                overlayClass={BY_ID.cell.overlayClass}
                opacity={overlayOpacity}
              />
              <SpotlightTag
                visible={isLit("grid")}
                label={`Outer <Grid columns={1} edges="${c2OuterEdges}">`}
                badgeClass={BY_ID.grid.badgeClass}
                positionClass="top-2 end-2"
                opacity={overlayOpacity}
              />
              <SpotlightTag
                visible={isLit("cell")}
                label="Padded <Cell> (--cell-pad)"
                badgeClass={BY_ID.cell.badgeClass}
                positionClass="bottom-2 end-2"
                opacity={overlayOpacity}
              />

              <Grid
                columns={c2ColNum}
                {...hoverProps("grid")}
                className={cn(RESPONSIVE_COLS_CLASS[c2Cols], GAP_CLASS[c2Gap])}
              >
                {c2VisibleCards.map((item, idx) => {
                  const body = (
                    <>
                      <CardHeader>
                        <CardTitle>{item.title}</CardTitle>
                        <CardDescription>{item.description}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <Badge variant="secondary">{item.meta}</Badge>
                      </CardContent>
                    </>
                  )
                  return (
                    <div
                      key={item.title}
                      {...hoverProps("card")}
                      className="relative"
                    >
                      <SpotlightOverlay
                        visible={isLit("card")}
                        overlayClass={BY_ID.card.overlayClass}
                        opacity={overlayOpacity}
                      />
                      {idx === 0 && (
                        <SpotlightTag
                          visible={isLit("card")}
                          label={`<Card> · ${c2CardFraming}`}
                          badgeClass={BY_ID.card.badgeClass}
                          positionClass="top-2 end-2"
                          opacity={overlayOpacity}
                        />
                      )}
                      <div {...c2CardAttrs}>
                        <Card size="sm">
                          {c2UsesCardSurface ? (
                            <CardSurface>{body}</CardSurface>
                          ) : (
                            body
                          )}
                        </Card>
                      </div>
                    </div>
                  )
                })}
              </Grid>
            </Cell>
          </Grid>

          <ConceptCodeBlock
            title="Case 2 · Framed band with spaced cards JSX"
            note="Outer Grid draws the frame, Cell owns padding, and inner loose Grid adds gap without flattening Cards."
            code={case2Code}
          />
        </Container>
      </Section>

      {/* =====================================================================
          CASE 3 — Inset Flush Grid Inside a Padded Cell (0px inner gap + moat)
         ===================================================================== */}
      <Section
        as="section"
        tone="default"
        space={sectionSpace}
        {...hoverProps("section")}
        className={cn("border-t border-border", tokenClasses)}
      >
        <SpotlightOverlay
          visible={isLit("section")}
          overlayClass={BY_ID.section.overlayClass}
          opacity={overlayOpacity}
        />
        <Container
          width={width}
          {...hoverProps("container")}
          className="relative flex flex-col gap-6"
        >
          <SpotlightOverlay
            visible={isLit("container")}
            overlayClass={BY_ID.container.overlayClass}
            opacity={overlayOpacity}
          />

          <div
            onClick={(event) => event.stopPropagation()}
            className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3.5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">Case 3</Badge>
                <span className="text-sm font-medium text-foreground">
                  Inset flush grid inside a padded cell
                </span>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                Outer &lt;Grid edges&gt; → padded &lt;Cell&gt; → flush &lt;Grid
                rules edges&gt; (gap 0)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <InlineSelect
                id={`${idPrefix}-c3-outer-edges`}
                label="Outer edges"
                ariaLabel="Case 3 outer edges"
                value={c3OuterEdges}
                items={OUTER_EDGE_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isOuterFrameEdge(v)) setC3OuterEdges(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c3-outer-pad`}
                label="Outer padding"
                ariaLabel="Case 3 outer padding"
                value={c3OuterPad}
                items={SIZE_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isScaleSize(v)) setC3OuterPad(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c3-inner-rules`}
                label="Inner rules"
                ariaLabel="Case 3 inner rules"
                value={c3InnerRules}
                items={INNER_RULES_OPTIONS}
                widthClass="w-32"
                onValueChange={(v) => {
                  if (isInnerRulesOption(v)) setC3InnerRules(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c3-inner-edges`}
                label="Inner edges"
                ariaLabel="Case 3 inner edges"
                value={c3InnerEdges}
                items={OUTER_EDGE_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isOuterFrameEdge(v)) setC3InnerEdges(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c3-inner-marks`}
                label="Inner corners"
                ariaLabel="Case 3 inner marks"
                value={c3InnerMarks}
                items={INNER_MARKS_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isInnerMarksOption(v)) setC3InnerMarks(v)
                }}
              />
              <div className="flex items-center gap-1.5">
                <Switch
                  id={`${idPrefix}-c3-inner-pad`}
                  size="sm"
                  checked={c3InnerCellPad}
                  onCheckedChange={setC3InnerCellPad}
                />
                <Label htmlFor={`${idPrefix}-c3-inner-pad`}>
                  Inner cell pad
                </Label>
              </div>
            </div>
          </div>

          <Grid
            columns={1}
            edges={c3OuterEdges}
            marks={gridMarks}
            {...hoverProps("grid")}
          >
            <Cell
              {...hoverProps("cell")}
              className={cn("relative bg-muted/25", CELL_PAD_CLASS[c3OuterPad])}
            >
              <SpotlightOverlay
                visible={isLit("cell")}
                overlayClass={BY_ID.cell.overlayClass}
                opacity={overlayOpacity}
              />
              <SpotlightTag
                visible={isLit("cell")}
                label="Outer padded <Cell> (moat)"
                badgeClass={BY_ID.cell.badgeClass}
                positionClass="top-1 end-2"
                opacity={overlayOpacity}
              />

              <Grid
                columns={3}
                rules={c3InnerRules}
                edges={c3InnerEdges}
                marks={c3InnerMarks}
                {...hoverProps("grid")}
                className="bg-background [--cols:1] md:[--cols:3]"
              >
                {CASE3_INSET_SLOTS.map((slot, idx) => (
                  <Cell
                    key={slot.label}
                    padded={c3InnerCellPad}
                    {...hoverProps("cell")}
                    className="relative flex flex-col gap-1 bg-card/50"
                  >
                    <SpotlightOverlay
                      visible={isLit("grid")}
                      overlayClass={BY_ID.grid.overlayClass}
                      opacity={overlayOpacity}
                    />
                    {idx === 0 && (
                      <SpotlightTag
                        visible={isLit("grid")}
                        label={`Inner <Grid columns={3} rules="${c3InnerRules}" edges="${c3InnerEdges}">`}
                        badgeClass={BY_ID.grid.badgeClass}
                        positionClass="top-2 end-2"
                        opacity={overlayOpacity}
                      />
                    )}
                    <span className="text-xs font-medium text-foreground">
                      {slot.label}
                    </span>
                    <code className="font-mono text-xs text-muted-foreground">
                      {slot.value}
                    </code>
                  </Cell>
                ))}
              </Grid>
            </Cell>
          </Grid>

          <ConceptCodeBlock
            title="Case 3 · Inset flush grid JSX"
            note="1 level of nesting inside a padded Cell: zero gap between inner cells, breathing room around the whole inner matrix."
            code={case3Code}
          />
        </Container>
      </Section>

      {/* =====================================================================
          CASE 4 — Standalone Unframed Loose Grid (no rules, no edges)
         ===================================================================== */}
      <Section
        as="section"
        tone="muted"
        space={sectionSpace}
        {...hoverProps("section")}
        className={cn("border-t border-border", tokenClasses)}
      >
        <SpotlightOverlay
          visible={isLit("section")}
          overlayClass={BY_ID.section.overlayClass}
          opacity={overlayOpacity}
        />
        <Container
          width={width}
          {...hoverProps("container")}
          className="relative flex flex-col gap-6"
        >
          <SpotlightOverlay
            visible={isLit("container")}
            overlayClass={BY_ID.container.overlayClass}
            opacity={overlayOpacity}
          />

          <div
            onClick={(event) => event.stopPropagation()}
            className="flex flex-col gap-3 rounded-xl border border-border bg-background/70 p-3.5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">Case 4</Badge>
                <span className="text-sm font-medium text-foreground">
                  Standalone unframed grid
                </span>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                No rules, no edges · plain CSS Grid with gap · untouched Cards
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <InlineSelect
                id={`${idPrefix}-c4-cols`}
                label="Columns"
                ariaLabel="Case 4 columns"
                value={c4Cols}
                items={STANDALONE_COL_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isStandaloneCols(v)) setC4Cols(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c4-gap`}
                label="Gap"
                ariaLabel="Case 4 gap"
                value={c4Gap}
                items={SIZE_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isScaleSize(v)) setC4Gap(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c4-pattern`}
                label="Pattern filler"
                ariaLabel="Case 4 pattern filler"
                value={c4Pattern}
                items={PATTERN_BREAK_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isPatternBreakOption(v)) setC4Pattern(v)
                }}
              />
            </div>
          </div>

          <Grid
            columns={c4ColNum}
            {...hoverProps("grid")}
            className={cn(RESPONSIVE_COLS_CLASS[c4Cols], GAP_CLASS[c4Gap])}
          >
            {CASE4_STANDALONE_CARDS.map((item) => (
              <div
                key={item.title}
                {...hoverProps("card")}
                className="relative"
              >
                <SpotlightOverlay
                  visible={isLit("card")}
                  overlayClass={BY_ID.card.overlayClass}
                  opacity={overlayOpacity}
                />
                <Card size="sm" className="h-full">
                  <CardHeader>
                    <CardTitle>{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </CardContent>
                </Card>
              </div>
            ))}
            {c4Pattern !== "none" && (
              <Cell
                padded={false}
                pattern={c4Pattern}
                {...hoverProps("cell")}
                className="relative min-h-24 rounded-xl border border-border"
              >
                <SpotlightOverlay
                  visible={isLit("cell")}
                  overlayClass={BY_ID.cell.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightTag
                  visible={isLit("cell")}
                  label={`<Cell pattern="${c4Pattern}" />`}
                  badgeClass={BY_ID.cell.badgeClass}
                  positionClass="bottom-2 end-2"
                  opacity={overlayOpacity}
                />
              </Cell>
            )}
          </Grid>

          <ConceptCodeBlock
            title="Case 4 · Standalone grid JSX"
            note="Default <Grid> with no rules or edges never wraps in a frame or flattens child Cards."
            code={case4Code}
          />
        </Container>
      </Section>

      {/* =====================================================================
          CASE 5 — Full-width section rules + centered vertical rails
         ===================================================================== */}
      <Section
        as="div"
        tone="default"
        space="sm"
        className={cn("border-t border-border", tokenClasses)}
      >
        <Container width={width} className="relative flex flex-col gap-3">
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3.5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">Case 5</Badge>
                <span className="text-sm font-medium text-foreground">
                  Full-width section rules &amp; centered rails
                </span>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                Section ruled + Grid edges=&quot;inline&quot; (tailwindcss.com /
                shadcn style)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <InlineSelect
                id={`${idPrefix}-c5-ruled`}
                label="Band rules"
                ariaLabel="Case 5 band rules"
                value={c5Ruled}
                items={CASE5_RULED_OPTIONS}
                widthClass="w-40"
                onValueChange={(v) => {
                  if (isCase5RuledOption(v)) setC5Ruled(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c5-tone`}
                label="Band 1 tone"
                ariaLabel="Case 5 band 1 tone"
                value={c5Band1Tone}
                items={SECTION_TONE_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isSectionTone(v)) setC5Band1Tone(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c5-break`}
                label="Break"
                ariaLabel="Case 5 pattern break"
                value={c5Break}
                items={PATTERN_BREAK_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isPatternBreakOption(v)) setC5Break(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c5-break-h`}
                label="Break height"
                ariaLabel="Case 5 pattern break height"
                value={c5BreakHeight}
                items={SIZE_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isScaleSize(v)) setC5BreakHeight(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c5-b2-rules`}
                label="Band 2 rules"
                ariaLabel="Case 5 band 2 rules"
                value={c5Band2Rules}
                items={INNER_RULES_OPTIONS}
                widthClass="w-32"
                onValueChange={(v) => {
                  if (isInnerRulesOption(v)) setC5Band2Rules(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c5-rail-marks`}
                label="Rail corners"
                ariaLabel="Case 5 rail corners"
                value={c5RailMarks}
                items={RAIL_MARKS_OPTIONS}
                widthClass="w-28"
                onValueChange={(v) => {
                  if (isInnerMarksOption(v)) setC5RailMarks(v)
                }}
              />
              <InlineSelect
                id={`${idPrefix}-c5-float-space`}
                label="Floating space"
                ariaLabel="Case 5 floating space"
                value={c5FloatingSpace}
                items={SIZE_OPTIONS}
                widthClass="w-24"
                onValueChange={(v) => {
                  if (isScaleSize(v)) setC5FloatingSpace(v)
                }}
              />
              <div className="flex items-center gap-1.5">
                <Switch
                  id={`${idPrefix}-c5-gutters`}
                  size="sm"
                  checked={c5SideGutters}
                  onCheckedChange={setC5SideGutters}
                />
                <Label htmlFor={`${idPrefix}-c5-gutters`}>Side gutters</Label>
              </div>
            </div>
          </div>
        </Container>
      </Section>

      {/* Live 4-Band Full-Width Composition (sibling ruled <Section>s) */}
      <div data-testid="case-5-composition" className="w-full">
        {/* Band 1: Hero / centered vertical rails touching top & bottom full-width lines */}
        <Section
          as="section"
          tone={c5Band1Tone}
          space="none"
          ruled={c5Ruled}
          {...hoverProps("section")}
          className={tokenClasses}
        >
          <SpotlightOverlay
            visible={isLit("section")}
            overlayClass={BY_ID.section.overlayClass}
            opacity={overlayOpacity}
          />
          <SpotlightTag
            visible={isLit("section")}
            label={`<Section tone="${c5Band1Tone}" space="none"${c5RuledAttr}>`}
            badgeClass={BY_ID.section.badgeClass}
            positionClass="top-2 start-4"
            opacity={overlayOpacity}
          />
          <Container
            width={width}
            {...hoverProps("container")}
            className="relative"
          >
            <SpotlightOverlay
              visible={isLit("container")}
              overlayClass={BY_ID.container.overlayClass}
              opacity={overlayOpacity}
            />
            <Grid
              columns={1}
              edges="inline"
              marks={c5RailMarks}
              {...hoverProps("grid")}
            >
              <Cell
                {...hoverProps("cell")}
                className="relative bg-card/30 py-10"
              >
                <SpotlightOverlay
                  visible={isLit("grid")}
                  overlayClass={BY_ID.grid.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightOverlay
                  visible={isLit("cell")}
                  overlayClass={BY_ID.cell.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightTag
                  visible={isLit("grid")}
                  label={`<Grid columns={1} edges="inline"${c5RailMarksAttr}>`}
                  badgeClass={BY_ID.grid.badgeClass}
                  positionClass="top-2 end-2"
                  opacity={overlayOpacity}
                />
                <SectionHeader>
                  <SectionTitle>Full-width rules, centered rails</SectionTitle>
                  <SectionDescription>
                    <code className="font-mono text-foreground">
                      &lt;Section ruled&gt;
                    </code>{" "}
                    owns the full-width horizontals while{" "}
                    <code className="font-mono text-foreground">
                      &lt;Grid edges=&quot;inline&quot;&gt;
                    </code>{" "}
                    owns the centered vertical rails.
                  </SectionDescription>
                </SectionHeader>
              </Cell>
            </Grid>
          </Container>
        </Section>

        {/* Hatched break band strictly inside centered vertical rails */}
        {c5Break !== "none" && (
          <Section
            as="div"
            space="none"
            ruled={c5Ruled}
            {...hoverProps("section")}
            className={tokenClasses}
          >
            <SpotlightOverlay
              visible={isLit("section")}
              overlayClass={BY_ID.section.overlayClass}
              opacity={overlayOpacity}
            />
            <Container
              width={width}
              {...hoverProps("container")}
              className="relative"
            >
              <SpotlightOverlay
                visible={isLit("container")}
                overlayClass={BY_ID.container.overlayClass}
                opacity={overlayOpacity}
              />
              <Grid columns={1} edges="inline" {...hoverProps("grid")}>
                <Cell
                  padded={false}
                  pattern={c5Break}
                  {...hoverProps("cell")}
                  className={cn("relative", BREAK_HEIGHT_CLASS[c5BreakHeight])}
                >
                  <SpotlightOverlay
                    visible={isLit("cell")}
                    overlayClass={BY_ID.cell.overlayClass}
                    opacity={overlayOpacity}
                  />
                  <SpotlightTag
                    visible={isLit("cell")}
                    label={`<Cell padded={false} pattern="${c5Break}" />`}
                    badgeClass={BY_ID.cell.badgeClass}
                    positionClass="top-1/2 end-3 -translate-y-1/2"
                    opacity={overlayOpacity}
                  />
                </Cell>
              </Grid>
            </Container>
          </Section>
        )}

        {/* Band 2: 3-column flush grid + full-row bottom cell inside the exact same rails */}
        <Section
          as="section"
          tone="default"
          space="none"
          ruled={c5Ruled}
          {...hoverProps("section")}
          className={tokenClasses}
        >
          <SpotlightOverlay
            visible={isLit("section")}
            overlayClass={BY_ID.section.overlayClass}
            opacity={overlayOpacity}
          />
          <Container
            width={width}
            {...hoverProps("container")}
            className="relative"
          >
            <SpotlightOverlay
              visible={isLit("container")}
              overlayClass={BY_ID.container.overlayClass}
              opacity={overlayOpacity}
            />
            {c5SideGutters ? (
              <Grid
                rules="cols"
                edges="inline"
                marks={c5RailMarks}
                {...hoverProps("grid")}
                className="grid-cols-[1.5rem_minmax(0,1fr)_1.5rem] md:grid-cols-[2.5rem_minmax(0,1fr)_2.5rem]"
              >
                <Cell
                  padded={false}
                  pattern="hatched"
                  {...hoverProps("cell")}
                  className="relative"
                >
                  <SpotlightOverlay
                    visible={isLit("cell")}
                    overlayClass={BY_ID.cell.overlayClass}
                    opacity={overlayOpacity}
                  />
                </Cell>
                <Cell
                  padded={false}
                  {...hoverProps("cell")}
                  className="relative"
                >
                  <Grid
                    columns={3}
                    rules={c5Band2Rules}
                    edges="none"
                    {...hoverProps("grid")}
                    className="[--cols:1] md:[--cols:3]"
                  >
                    {CASE5_RAIL_CELLS.map((item, idx) => (
                      <Cell
                        key={item.title}
                        {...hoverProps("cell")}
                        className="relative flex flex-col gap-1.5 bg-card/40 text-foreground"
                      >
                        <SpotlightOverlay
                          visible={isLit("grid")}
                          overlayClass={BY_ID.grid.overlayClass}
                          opacity={overlayOpacity}
                        />
                        <SpotlightOverlay
                          visible={isLit("cell")}
                          overlayClass={BY_ID.cell.overlayClass}
                          opacity={overlayOpacity}
                        />
                        {idx === 0 && (
                          <SpotlightTag
                            visible={isLit("grid")}
                            label={`<Grid columns={3} rules="${c5Band2Rules}" edges="none">`}
                            badgeClass={BY_ID.grid.badgeClass}
                            positionClass="top-2 end-2"
                            opacity={overlayOpacity}
                          />
                        )}
                        <h3 className="text-sm font-medium">{item.title}</h3>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {item.body}
                        </p>
                      </Cell>
                    ))}
                    <Cell
                      span={3}
                      {...hoverProps("cell")}
                      className="relative flex flex-col gap-1 bg-card/30 text-foreground"
                    >
                      <SpotlightOverlay
                        visible={isLit("grid")}
                        overlayClass={BY_ID.grid.overlayClass}
                        opacity={overlayOpacity}
                      />
                      <SpotlightOverlay
                        visible={isLit("cell")}
                        overlayClass={BY_ID.cell.overlayClass}
                        opacity={overlayOpacity}
                      />
                      <SpotlightTag
                        visible={isLit("cell")}
                        label="<Cell span={3}>"
                        badgeClass={BY_ID.cell.badgeClass}
                        positionClass="top-2 end-2"
                        opacity={overlayOpacity}
                      />
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Full-width row inside the centered rails — bottom border
                        clipped cleanly against Section ruled.
                      </p>
                    </Cell>
                  </Grid>
                </Cell>
                <Cell
                  padded={false}
                  pattern="hatched"
                  {...hoverProps("cell")}
                  className="relative"
                >
                  <SpotlightOverlay
                    visible={isLit("cell")}
                    overlayClass={BY_ID.cell.overlayClass}
                    opacity={overlayOpacity}
                  />
                </Cell>
              </Grid>
            ) : (
              <Grid
                columns={3}
                rules={c5Band2Rules}
                edges="inline"
                marks={c5RailMarks}
                {...hoverProps("grid")}
                className="[--cols:1] md:[--cols:3]"
              >
                {CASE5_RAIL_CELLS.map((item, idx) => (
                  <Cell
                    key={item.title}
                    {...hoverProps("cell")}
                    className="relative flex flex-col gap-1.5 bg-card/40 text-foreground"
                  >
                    <SpotlightOverlay
                      visible={isLit("grid")}
                      overlayClass={BY_ID.grid.overlayClass}
                      opacity={overlayOpacity}
                    />
                    <SpotlightOverlay
                      visible={isLit("cell")}
                      overlayClass={BY_ID.cell.overlayClass}
                      opacity={overlayOpacity}
                    />
                    {idx === 0 && (
                      <SpotlightTag
                        visible={isLit("grid")}
                        label={`<Grid columns={3} rules="${c5Band2Rules}" edges="inline"${c5RailMarksAttr}>`}
                        badgeClass={BY_ID.grid.badgeClass}
                        positionClass="top-2 end-2"
                        opacity={overlayOpacity}
                      />
                    )}
                    <h3 className="text-sm font-medium">{item.title}</h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </Cell>
                ))}
                <Cell
                  span={3}
                  {...hoverProps("cell")}
                  className="relative flex flex-col gap-1 bg-card/30 text-foreground"
                >
                  <SpotlightOverlay
                    visible={isLit("grid")}
                    overlayClass={BY_ID.grid.overlayClass}
                    opacity={overlayOpacity}
                  />
                  <SpotlightOverlay
                    visible={isLit("cell")}
                    overlayClass={BY_ID.cell.overlayClass}
                    opacity={overlayOpacity}
                  />
                  <SpotlightTag
                    visible={isLit("cell")}
                    label="<Cell span={3}>"
                    badgeClass={BY_ID.cell.badgeClass}
                    positionClass="top-2 end-2"
                    opacity={overlayOpacity}
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Full-width row inside the centered rails — bottom border
                    clipped cleanly against Section ruled.
                  </p>
                </Cell>
              </Grid>
            )}
          </Container>
        </Section>

        {/* Band 3: Open padded floating section aligned to exact same Container */}
        <Section
          as="section"
          tone="default"
          space={c5FloatingSpace}
          ruled={c5Ruled}
          {...hoverProps("section")}
          className={tokenClasses}
        >
          <SpotlightOverlay
            visible={isLit("section")}
            overlayClass={BY_ID.section.overlayClass}
            opacity={overlayOpacity}
          />
          <SpotlightTag
            visible={isLit("section")}
            label={`<Section space="${c5FloatingSpace}"${c5RuledAttr}>`}
            badgeClass={BY_ID.section.badgeClass}
            positionClass="top-2 start-4"
            opacity={overlayOpacity}
          />
          <Container
            width={width}
            {...hoverProps("container")}
            className="relative"
          >
            <SpotlightOverlay
              visible={isLit("container")}
              overlayClass={BY_ID.container.overlayClass}
              opacity={overlayOpacity}
            />
            <Grid
              columns={1}
              edges="all"
              marks={gridMarks}
              {...hoverProps("grid")}
            >
              <Cell {...hoverProps("cell")} className="relative bg-muted/25">
                <SpotlightOverlay
                  visible={isLit("cell")}
                  overlayClass={BY_ID.cell.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightTag
                  visible={isLit("cell")}
                  label="Floating inset band (aligned to same Container)"
                  badgeClass={BY_ID.cell.badgeClass}
                  positionClass="top-1 end-2"
                  opacity={overlayOpacity}
                />
                <Grid
                  columns={2}
                  rules="rows cols"
                  edges="all"
                  {...hoverProps("grid")}
                  className="bg-background [--cols:1] md:[--cols:2]"
                >
                  {CASE5_FLOATING_CELLS.map((cell, idx) => (
                    <Cell
                      key={cell.title}
                      {...hoverProps("cell")}
                      className="relative flex flex-col gap-1 bg-card/50 text-foreground"
                    >
                      <SpotlightOverlay
                        visible={isLit("grid")}
                        overlayClass={BY_ID.grid.overlayClass}
                        opacity={overlayOpacity}
                      />
                      {idx === 0 && (
                        <SpotlightTag
                          visible={isLit("grid")}
                          label='<Grid columns={2} rules="rows cols" edges="all">'
                          badgeClass={BY_ID.grid.badgeClass}
                          positionClass="top-2 end-2"
                          opacity={overlayOpacity}
                        />
                      )}
                      <h3 className="text-sm font-medium">{cell.title}</h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {cell.body}
                      </p>
                    </Cell>
                  ))}
                </Grid>
              </Cell>
            </Grid>
          </Container>
        </Section>
      </div>

      {/* Case 5 live JSX code block */}
      <Section as="div" tone="default" space="sm" className={tokenClasses}>
        <Container width={width}>
          <ConceptCodeBlock
            title="Case 5 · Full-width rules & centered rails JSX"
            note="Section ruled owns full-width horizontal seams (auto-collapsing between siblings); Grid edges='inline' owns centered vertical rails."
            code={case5Code}
          />
        </Container>
      </Section>

      <ConceptCodeSection
        title="Best-practice JSX"
        note="Complete 5-case reference: Section paints & rules, Container measures, Grid draws lines & rails, Cell owns padding."
        code={cheatSheetCode}
      />
    </>
  )
}
