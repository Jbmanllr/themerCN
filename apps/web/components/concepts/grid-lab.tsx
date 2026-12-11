"use client"

import { useId, useState } from "react"

import {
  CONCEPT_RULE_WIDTH_CLASS,
  CONCEPT_RULE_WIDTH_OPTIONS,
  ConceptCodeSection,
  InlineSelect,
  PATTERN_BREAK_OPTIONS,
  PageInspectorBar,
  RULE_STYLE_CLASS,
  RULE_STYLE_OPTIONS,
  ScopeSwitcher,
  SpotlightOverlay,
  SpotlightTag,
  isConceptRuleWidth,
  isPatternBreakOption,
  isRuleStyleOption,
  useSpotlightInspector,
  type ConceptRuleWidth,
  type ConceptSelectOption,
  type PatternBreakOption,
  type RuleStyleOption,
  type SpotlightLayerMeta,
} from "@/components/concepts/concept-controls"
import {
  Cell,
  Grid,
  GridMark,
  type GridMarkFinish,
} from "@/components/primitives/grid"
import { GridVertices } from "@/components/primitives/grid-vertices"
import {
  Container,
  Section,
  SectionDescription,
  SectionHeader,
  SectionTitle,
  type ContainerWidth,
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
import { Label } from "@workspace/ui/components/label"
import { Switch } from "@workspace/ui/components/switch"
import { cn } from "@workspace/ui/lib/utils"

type GridLayerId = "container" | "grid" | "cell" | "mark"
type ControlScope = "grid" | "marks" | "cell" | "container"
type GridColOption = "2" | "3" | "4"
type HeroSpanOption = "1" | "2" | "3"

const SCOPE_OPTIONS: readonly ConceptSelectOption<ControlScope>[] = [
  { value: "grid", label: "Grid" },
  { value: "marks", label: "Marks" },
  { value: "cell", label: "Cell" },
  { value: "container", label: "Container" },
]

const LAYER_TO_SCOPE: Readonly<Record<GridLayerId, ControlScope>> = {
  container: "container",
  grid: "grid",
  cell: "cell",
  mark: "marks",
}

const BY_ID: Readonly<Record<GridLayerId, SpotlightLayerMeta<GridLayerId>>> = {
  container: {
    id: "container",
    tag: "<Container>",
    summary: "Sets max width and side padding. Draws no lines of its own.",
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
      "2D CSS Grid. Controls inner lines (rules), outer border (edges), and corner marks.",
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
      "One slot in the grid. Supports span, padded, and hatched/dotted patterns.",
    tokens: "span · rowSpan · padded · pattern",
    dotClass: "bg-rose-500",
    overlayClass: "ring-1 ring-inset ring-rose-500/55 bg-rose-500/8",
    badgeClass:
      "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-200",
  },
  mark: {
    id: "mark",
    tag: "<GridMark> / <GridVertices>",
    summary:
      "GridMark pins a + or dot to one (col, row) intersection in CSS. GridVertices adds all intersections via JS.",
    tokens: "col · row · finish · --mark-size",
    dotClass: "bg-amber-500",
    overlayClass: "ring-1 ring-inset ring-amber-500/60 bg-amber-500/10",
    badgeClass:
      "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
}

const LAYERS: readonly SpotlightLayerMeta<GridLayerId>[] = [
  BY_ID.container,
  BY_ID.grid,
  BY_ID.cell,
  BY_ID.mark,
]

const COL_OPTIONS: readonly ConceptSelectOption<GridColOption>[] = [
  { value: "2", label: "2 cols" },
  { value: "3", label: "3 cols" },
  { value: "4", label: "4 cols" },
]

const HERO_SPAN_OPTIONS: readonly ConceptSelectOption<HeroSpanOption>[] = [
  { value: "1", label: "Span 1" },
  { value: "2", label: "Span 2" },
  { value: "3", label: "Span 3" },
]

const GRID_MARK_FINISH_OPTIONS: readonly ConceptSelectOption<GridMarkFinish>[] =
  [
    { value: "crosshair", label: "Cross" },
    { value: "dots", label: "Dot" },
  ]

const COLS_CLASS: Readonly<Record<GridColOption, string>> = {
  "2": "[--cols:1] md:[--cols:2]",
  "3": "[--cols:1] md:[--cols:3]",
  "4": "[--cols:1] sm:[--cols:2] lg:[--cols:4]",
}

function isGridColOption(v: string | null): v is GridColOption {
  return v === "2" || v === "3" || v === "4"
}
function isHeroSpanOption(v: string | null): v is HeroSpanOption {
  return v === "1" || v === "2" || v === "3"
}
function isGridMarkFinish(v: string | null): v is GridMarkFinish {
  return v === "crosshair" || v === "dots"
}

export function GridLab() {
  const idPrefix = useId()
  const [scope, setScope] = useState<ControlScope>("grid")
  const inspector = useSpotlightInspector<GridLayerId>({
    onPin: (id) => setScope(LAYER_TO_SCOPE[id]),
  })
  const { isLit, hoverProps, overlayOpacity } = inspector

  // Grid params
  const [cols, setCols] = useState<GridColOption>("3")
  const [rules, setRules] = useState<CanvasGridRules>("rows cols")
  const [edges, setEdges] = useState<CanvasGridEdges>("all")
  const [ruleStyle, setRuleStyle] = useState<RuleStyleOption>("solid")
  const [ruleWidth, setRuleWidth] = useState<ConceptRuleWidth>("theme")

  // Marks params
  const [marks, setMarks] = useState<CornerMarksOption>("crosshair")
  const [showGridMarks, setShowGridMarks] = useState(true)
  const [gridMarkFinish, setGridMarkFinish] =
    useState<GridMarkFinish>("crosshair")
  const [exactVertices, setExactVertices] = useState(false)

  // Cell params
  const [heroSpan, setHeroSpan] = useState<HeroSpanOption>("2")
  const [cellPadded, setCellPadded] = useState(true)
  const [fillerPattern, setFillerPattern] =
    useState<PatternBreakOption>("hatched")

  // Container params
  const [width, setWidth] = useState<ContainerWidth>("default")

  const isPartitioned = rules !== "none" || edges !== "none"
  const activeVertices = exactVertices && marks !== "none"
  const tokenClasses = cn(
    RULE_STYLE_CLASS[ruleStyle],
    CONCEPT_RULE_WIDTH_CLASS[ruleWidth]
  )
  const colNum = Number(cols)
  const heroSpanNum = Number(heroSpan)

  const reset = () => {
    setCols("3")
    setRules("rows cols")
    setEdges("all")
    setRuleStyle("solid")
    setRuleWidth("theme")
    setMarks("crosshair")
    setShowGridMarks(true)
    setGridMarkFinish("crosshair")
    setExactVertices(false)
    setHeroSpan("2")
    setCellPadded(true)
    setFillerPattern("hatched")
    setWidth("default")
    inspector.reset()
  }

  const gridPropsStr = [
    `columns={${colNum}}`,
    rules !== "none" ? `rules="${rules}"` : "",
    edges !== "none" ? `edges="${edges}"` : "",
    marks !== "none" ? `marks="${marks}"` : "",
    activeVertices ? "markOverlay={<GridVertices />}" : "",
    tokenClasses ? `className="${tokenClasses}"` : "",
  ]
    .filter(Boolean)
    .join(" ")

  const cellPropsStr = [
    heroSpanNum > 1 ? `span={${heroSpanNum}}` : "",
    !cellPadded ? "padded={false}" : "",
  ]
    .filter(Boolean)
    .join(" ")

  const fillerCellProps = [
    !cellPadded ? "padded={false}" : "",
    fillerPattern !== "none" ? `pattern="${fillerPattern}"` : "",
  ]
    .filter(Boolean)
    .join(" ")

  const code = [
    `import { Container, Section } from "@/components/primitives/section"`,
    `import { Grid, Cell${showGridMarks ? ", GridMark" : ""} } from "@/components/primitives/grid"`,
    activeVertices
      ? `import { GridVertices } from "@/components/primitives/grid-vertices"`
      : null,
    ``,
    `<Section>`,
    `  <Container${width !== "default" ? ` width="${width}"` : ""}>`,
    `    <Grid ${gridPropsStr}>`,
    showGridMarks
      ? `      <GridMark col={2} row={2}${gridMarkFinish !== "crosshair" ? ` finish="${gridMarkFinish}"` : ""} />`
      : null,
    showGridMarks && colNum >= 3
      ? `      <GridMark col={3} row={2}${gridMarkFinish !== "crosshair" ? ` finish="${gridMarkFinish}"` : ""} />`
      : null,
    `      <Cell${cellPropsStr ? ` ${cellPropsStr}` : ""}>Wide cell</Cell>`,
    `      <Cell${!cellPadded ? " padded={false}" : ""}>Single cell</Cell>`,
    `      <Cell${!cellPadded ? " padded={false}" : ""}>Cell 3</Cell>`,
    `      <Cell${!cellPadded ? " padded={false}" : ""}>Cell 4</Cell>`,
    `      <Cell${fillerCellProps ? ` ${fillerCellProps}` : ""}>${fillerPattern !== "none" ? "" : "Cell 5"}</Cell>`,
    `    </Grid>`,
    `  </Container>`,
    `</Section>`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n")

  return (
    <>
      <PageInspectorBar
        layers={LAYERS}
        inspector={inspector}
        onReset={reset}
        idleHint="Hover a chip or click Grid, Cell, Marks, or Container below."
        controls={
          <>
            <ScopeSwitcher
              ariaLabel="Grid parameter group"
              value={scope}
              options={SCOPE_OPTIONS}
              onChange={setScope}
            />

            {scope === "grid" && (
              <>
                <InlineSelect
                  id={`${idPrefix}-cols`}
                  label="Columns"
                  ariaLabel="Grid lab columns"
                  value={cols}
                  items={COL_OPTIONS}
                  widthClass="w-24"
                  onValueChange={(v) => {
                    if (isGridColOption(v)) setCols(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-rules`}
                  label="Rules"
                  ariaLabel="Grid lab rules"
                  value={rules}
                  items={CANVAS_GRID_RULES_OPTIONS}
                  widthClass="w-44"
                  onValueChange={(v) => {
                    if (isCanvasGridRules(v)) setRules(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-edges`}
                  label="Edges"
                  ariaLabel="Grid lab edges"
                  value={edges}
                  items={CANVAS_GRID_EDGES_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isCanvasGridEdges(v)) setEdges(v)
                  }}
                />
              </>
            )}

            {scope === "marks" && (
              <>
                <InlineSelect
                  id={`${idPrefix}-marks`}
                  label="Corners"
                  ariaLabel="Grid lab corner marks"
                  value={marks}
                  items={CORNER_MARKS_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isCornerMarksOption(v)) setMarks(v)
                  }}
                />
                <div className="flex items-center gap-1.5">
                  <Switch
                    id={`${idPrefix}-grid-marks`}
                    size="sm"
                    checked={showGridMarks}
                    onCheckedChange={setShowGridMarks}
                  />
                  <Label htmlFor={`${idPrefix}-grid-marks`}>GridMark</Label>
                </div>
                {showGridMarks && (
                  <InlineSelect
                    id={`${idPrefix}-grid-mark-finish`}
                    label="Pin"
                    ariaLabel="Grid lab GridMark finish"
                    value={gridMarkFinish}
                    items={GRID_MARK_FINISH_OPTIONS}
                    widthClass="w-24"
                    onValueChange={(v) => {
                      if (isGridMarkFinish(v)) setGridMarkFinish(v)
                    }}
                  />
                )}
                <div className="flex items-center gap-1.5">
                  <Switch
                    id={`${idPrefix}-exact-vertices`}
                    size="sm"
                    checked={activeVertices}
                    disabled={marks === "none"}
                    onCheckedChange={setExactVertices}
                  />
                  <Label htmlFor={`${idPrefix}-exact-vertices`}>
                    Auto vertices (JS)
                  </Label>
                </div>
              </>
            )}

            {scope === "cell" && (
              <>
                <InlineSelect
                  id={`${idPrefix}-hero-span`}
                  label="First cell"
                  ariaLabel="Grid lab hero cell span"
                  value={heroSpan}
                  items={HERO_SPAN_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isHeroSpanOption(v)) setHeroSpan(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-filler-pattern`}
                  label="Last cell"
                  ariaLabel="Grid lab filler pattern"
                  value={fillerPattern}
                  items={PATTERN_BREAK_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isPatternBreakOption(v)) setFillerPattern(v)
                  }}
                />
                <div className="flex items-center gap-1.5">
                  <Switch
                    id={`${idPrefix}-cell-padded`}
                    size="sm"
                    checked={cellPadded}
                    onCheckedChange={setCellPadded}
                  />
                  <Label htmlFor={`${idPrefix}-cell-padded`}>Padding</Label>
                </div>
              </>
            )}

            {scope === "container" && (
              <>
                <InlineSelect
                  id={`${idPrefix}-container-width`}
                  label="Width"
                  ariaLabel="Grid lab container width"
                  value={width}
                  items={CONTAINER_WIDTH_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isContainerWidthOption(v)) setWidth(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-style`}
                  label="Lines"
                  ariaLabel="Grid lab rule style"
                  value={ruleStyle}
                  items={RULE_STYLE_OPTIONS}
                  widthClass="w-24"
                  onValueChange={(v) => {
                    if (isRuleStyleOption(v)) setRuleStyle(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-width`}
                  label="Thickness"
                  ariaLabel="Grid lab rule width"
                  value={ruleWidth}
                  items={CONCEPT_RULE_WIDTH_OPTIONS}
                  widthClass="w-24"
                  onValueChange={(v) => {
                    if (isConceptRuleWidth(v)) setRuleWidth(v)
                  }}
                />
              </>
            )}
          </>
        }
      />

      <Section
        as="section"
        tone="default"
        space="default"
        className={tokenClasses}
      >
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
            positionClass="top-0 end-4"
            opacity={overlayOpacity}
          />

          <SectionHeader>
            <SectionTitle as="h1">2D Grid &amp; Marks</SectionTitle>
            <SectionDescription>
              Inner lines (
              <code className="font-mono text-foreground">rules</code>), outer
              borders (<code className="font-mono text-foreground">edges</code>
              ), corner marks (
              <code className="font-mono text-foreground">marks</code>), and
              cell patterns all live on{" "}
              <code className="font-mono text-foreground">&lt;Grid&gt;</code>{" "}
              and{" "}
              <code className="font-mono text-foreground">&lt;Cell&gt;</code>.
            </SectionDescription>
          </SectionHeader>

          <Grid
            columns={colNum}
            rules={rules}
            edges={edges}
            marks={marks}
            markOverlay={activeVertices ? <GridVertices /> : undefined}
            {...hoverProps("grid")}
            className={cn(COLS_CLASS[cols], !isPartitioned && "gap-4")}
          >
            {showGridMarks && (
              <>
                <GridMark
                  col={2}
                  row={2}
                  finish={gridMarkFinish}
                  className={cn(
                    isLit("mark") &&
                      "scale-125 rounded-full ring-2 ring-chart-4"
                  )}
                />
                {colNum >= 3 && (
                  <GridMark
                    col={3}
                    row={2}
                    finish={gridMarkFinish}
                    className={cn(
                      isLit("mark") &&
                        "scale-125 rounded-full ring-2 ring-chart-4"
                    )}
                  />
                )}
              </>
            )}

            <Cell
              span={heroSpanNum}
              padded={cellPadded}
              {...hoverProps("cell")}
              className={cn(
                "relative flex min-h-36 flex-col justify-between gap-4 bg-card/60",
                !isPartitioned && "rounded-xl border border-border"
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
                label={`<Grid columns={${colNum}} rules="${rules}" edges="${edges}">`}
                badgeClass={BY_ID.grid.badgeClass}
                positionClass="top-2 end-20"
                opacity={overlayOpacity}
              />
              <SpotlightTag
                visible={isLit("cell")}
                label={`<Cell span={${heroSpanNum}}${!cellPadded ? " padded={false}" : ""}>`}
                badgeClass={BY_ID.cell.badgeClass}
                positionClass="bottom-2 end-2"
                opacity={overlayOpacity}
              />
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-foreground">
                  Wide cell
                </h2>
                <Badge variant="secondary">span={heroSpanNum}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Clamps safely to available columns on narrow viewports.
              </p>
            </Cell>

            <Cell
              padded={cellPadded}
              {...hoverProps("cell")}
              className={cn(
                "relative flex min-h-36 flex-col justify-between gap-4 bg-card/60",
                !isPartitioned && "rounded-xl border border-border"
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
                visible={isLit("mark")}
                label={
                  activeVertices
                    ? "<GridVertices /> (JS)"
                    : `<GridMark col={2${colNum >= 3 ? "|3" : ""}} row={2} />`
                }
                badgeClass={BY_ID.mark.badgeClass}
                positionClass="top-2 end-2"
                opacity={overlayOpacity}
              />
              <h2 className="text-sm font-medium text-foreground">
                Single cell
              </h2>
              <p className="text-xs text-muted-foreground">
                Inner lines and outer borders are controlled separately.
              </p>
            </Cell>

            {["Cell 3", "Cell 4"].map((label) => (
              <Cell
                key={label}
                padded={cellPadded}
                {...hoverProps("cell")}
                className={cn(
                  "relative flex min-h-28 flex-col justify-between gap-2 bg-card/40",
                  !isPartitioned && "rounded-xl border border-border"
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
                <span className="text-sm font-medium text-foreground">
                  {label}
                </span>
                <span className="text-xs text-muted-foreground">
                  Auto-placed in the next grid slot.
                </span>
              </Cell>
            ))}

            <Cell
              padded={cellPadded}
              pattern={fillerPattern !== "none" ? fillerPattern : undefined}
              {...hoverProps("cell")}
              className={cn(
                "relative flex min-h-28 flex-col justify-between gap-2",
                fillerPattern === "none" && "bg-card/40",
                !isPartitioned && "rounded-xl border border-border"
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
                visible={isLit("cell") && fillerPattern !== "none"}
                label={`<Cell pattern="${fillerPattern}" />`}
                badgeClass={BY_ID.cell.badgeClass}
                positionClass="bottom-2 end-2"
                opacity={overlayOpacity}
              />
              {fillerPattern === "none" && (
                <>
                  <span className="text-sm font-medium text-foreground">
                    Cell 5
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Switch Last cell to Hatched or Dotted for a pattern filler.
                  </span>
                </>
              )}
            </Cell>
          </Grid>
        </Container>
      </Section>

      <ConceptCodeSection
        title="Best-practice JSX"
        note="Default Grid + GridMark + Cell pattern ships 0 client JS. Pass markOverlay={<GridVertices />} only when you want automatic interior T-junctions & crosses."
        code={code}
      />
    </>
  )
}
