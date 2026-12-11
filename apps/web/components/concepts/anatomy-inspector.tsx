"use client"

import { useId, useState } from "react"

import {
  CONCEPT_RULE_WIDTH_CLASS,
  CONCEPT_RULE_WIDTH_OPTIONS,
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

type LayerId = "section" | "container" | "grid" | "cell" | "item"
type ControlScope = "section" | "container" | "grid" | "cell" | "items"
type BreakHeight = "sm" | "default" | "lg"

const SCOPE_OPTIONS: readonly ConceptSelectOption<ControlScope>[] = [
  { value: "section", label: "Section" },
  { value: "container", label: "Container" },
  { value: "grid", label: "Grid" },
  { value: "cell", label: "Cell" },
  { value: "items", label: "Items" },
]

const LAYER_TO_SCOPE: Readonly<Record<LayerId, ControlScope>> = {
  section: "section",
  container: "container",
  grid: "grid",
  cell: "cell",
  item: "items",
}

const BY_ID: Readonly<Record<LayerId, SpotlightLayerMeta<LayerId>>> = {
  section: {
    id: "section",
    tag: "<Section>",
    summary: "Full-width band. Sets background tone and vertical padding only.",
    tokens: "tone · space · --section-space",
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
      "Draws inner lines, outer border, and corner marks. Adjacent square grids stack with 1px seams.",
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
      "One slot inside a grid. Owns internal padding (--cell-pad), spans, and hatched or dotted patterns.",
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
}

const LAYERS: readonly SpotlightLayerMeta<LayerId>[] = [
  BY_ID.section,
  BY_ID.container,
  BY_ID.grid,
  BY_ID.cell,
  BY_ID.item,
]

const BREAK_HEIGHT_OPTIONS: readonly ConceptSelectOption<BreakHeight>[] = [
  { value: "sm", label: "Small" },
  { value: "default", label: "Default" },
  { value: "lg", label: "Large" },
]

const BREAK_HEIGHT_CLASS: Readonly<Record<BreakHeight, string>> = {
  sm: "h-6",
  default: "h-10",
  lg: "h-16",
}

const STACKED_THREE_COL_CELLS = [
  {
    title: "Sibling grids, not nested",
    body: "Need 3 columns under a 2-column block? Stack a second <Grid columns={3}> right below it — borders collapse cleanly to 1px.",
  },
  {
    title: "Padding lives on <Cell>",
    body: "Toggle Padding in the Cell scope to see how --cell-pad gives content room without wrapping grids inside extra frames.",
  },
  {
    title: "Zero double borders",
    body: "Because every grid is a direct sibling inside <Container>, horizontal seams stay single-owner with zero double alpha in dark mode.",
  },
] as const

function isBreakHeight(v: string | null): v is BreakHeight {
  return v === "sm" || v === "default" || v === "lg"
}

export function AnatomyInspector() {
  const idPrefix = useId()
  const [scope, setScope] = useState<ControlScope>("grid")
  const inspector = useSpotlightInspector<LayerId>({
    onPin: (id) => setScope(LAYER_TO_SCOPE[id]),
  })
  const { isLit, hoverProps, overlayOpacity } = inspector

  // Section + token controls
  const [sectionTone, setSectionTone] = useState<SectionTone>("default")
  const [sectionSpace, setSectionSpace] = useState<SectionSpace>("default")
  const [ruleStyle, setRuleStyle] = useState<RuleStyleOption>("solid")
  const [ruleWidth, setRuleWidth] = useState<ConceptRuleWidth>("theme")

  // Container controls
  const [width, setWidth] = useState<ContainerWidth>("default")

  // Grid controls
  const [gridRules, setGridRules] = useState<CanvasGridRules>("rows cols")
  const [gridEdges, setGridEdges] = useState<CanvasGridEdges>("all")
  const [gridMarks, setGridMarks] = useState<CornerMarksOption>("crosshair")
  const [showGridMark, setShowGridMark] = useState(true)

  // Cell & pattern break controls
  const [cellPadded, setCellPadded] = useState(true)
  const [breakPattern, setBreakPattern] =
    useState<PatternBreakOption>("hatched")
  const [breakHeight, setBreakHeight] = useState<BreakHeight>("default")

  // Items controls
  const [itemRules, setItemRules] = useState<ItemRules>("rows")
  const [itemEdges, setItemEdges] = useState<CanvasGridEdges>("rounded")

  const isPartitioned = gridRules !== "none" || gridEdges !== "none"
  const isStacked = gridEdges === "all"
  const tokenClasses = cn(
    RULE_STYLE_CLASS[ruleStyle],
    CONCEPT_RULE_WIDTH_CLASS[ruleWidth]
  )

  const reset = () => {
    setSectionTone("default")
    setSectionSpace("default")
    setRuleStyle("solid")
    setRuleWidth("theme")
    setWidth("default")
    setGridRules("rows cols")
    setGridEdges("all")
    setGridMarks("crosshair")
    setShowGridMark(true)
    setCellPadded(true)
    setBreakPattern("hatched")
    setBreakHeight("default")
    setItemRules("rows")
    setItemEdges("rounded")
    inspector.reset()
  }

  const sectionPropsStr = [
    sectionTone !== "default" ? `tone="${sectionTone}"` : "",
    sectionSpace !== "default" ? `space="${sectionSpace}"` : "",
    tokenClasses ? `className="${tokenClasses}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const containerPropsStr = width !== "default" ? `width="${width}"` : ""
  const headerGridPropsStr = [
    "columns={1}",
    gridEdges !== "none" ? `edges="${gridEdges}"` : "",
    gridMarks !== "none" ? `marks="${gridMarks}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const twoColGridPropsStr = [
    "columns={2}",
    gridRules !== "none" ? `rules="${gridRules}"` : "",
    gridEdges !== "none" ? `edges="${gridEdges}"` : "",
    gridMarks !== "none" ? `marks="${gridMarks}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const threeColGridPropsStr = [
    "columns={3}",
    gridRules !== "none" ? `rules="${gridRules}"` : "",
    gridEdges !== "none" ? `edges="${gridEdges}"` : "",
    gridMarks !== "none" ? `marks="${gridMarks}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const itemPropsStr = [
    itemRules !== "none" ? `data-rules="${itemRules}"` : "",
    itemEdges !== "none" ? `data-edges="${itemEdges}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const cellPadAttr = cellPadded ? "" : " padded={false}"

  const code = [
    `import { Container, Section, SectionHeader, SectionTitle } from "@/components/primitives/section"`,
    `import { Grid, Cell${showGridMark ? ", GridMark" : ""} } from "@/components/primitives/grid"`,
    `import { ItemGroup, Item } from "@workspace/ui/components/item"`,
    ``,
    `<Section${sectionPropsStr ? ` ${sectionPropsStr}` : ""}>`,
    `  <Container${containerPropsStr ? ` ${containerPropsStr}` : ""}>`,
    `    {/* 1. Header band */}`,
    `    <Grid ${headerGridPropsStr}>`,
    `      <Cell${cellPadAttr}>`,
    `        <SectionHeader>`,
    `          <SectionTitle as="h1">One line engine: Grid</SectionTitle>`,
    `        </SectionHeader>`,
    `      </Cell>`,
    `    </Grid>`,
    ``,
    `    {/* 2. 2-column content grid */}`,
    `    <Grid ${twoColGridPropsStr}>`,
    showGridMark ? `      <GridMark col={2} row={2} />` : null,
    `      <Cell${cellPadAttr}>Stacked grids share 1px borders</Cell>`,
    `      <Cell${cellPadAttr}>`,
    `        <ItemGroup${itemPropsStr ? ` ${itemPropsStr}` : ""}>`,
    `          <Item role="listitem">...</Item>`,
    `        </ItemGroup>`,
    `      </Cell>`,
    `      <Cell span={2}${cellPadAttr}>Full-row cell</Cell>`,
    `    </Grid>`,
    breakPattern !== "none"
      ? [
          ``,
          `    {/* 3. Pattern break */}`,
          `    <Grid ${headerGridPropsStr}>`,
          `      <Cell padded={false} pattern="${breakPattern}" className="${BREAK_HEIGHT_CLASS[breakHeight]}" />`,
          `    </Grid>`,
        ].join("\n")
      : null,
    ``,
    `    {/* 4. Sibling 3-column grid (no nested grids) */}`,
    `    <Grid ${threeColGridPropsStr}>`,
    `      <Cell${cellPadAttr}>Sibling grids, not nested</Cell>`,
    `      <Cell${cellPadAttr}>Padding lives on Cell</Cell>`,
    `      <Cell${cellPadAttr}>Zero double borders</Cell>`,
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
        idleHint="Hover a chip or click Section, Container, Grid, Cell, or ItemGroup on the page below."
        controls={
          <>
            <ScopeSwitcher
              ariaLabel="Layout parameter group"
              value={scope}
              options={SCOPE_OPTIONS}
              onChange={setScope}
            />

            {scope === "section" && (
              <>
                <InlineSelect
                  id={`${idPrefix}-sec-tone`}
                  label="Tone"
                  ariaLabel="Layout section tone"
                  value={sectionTone}
                  items={SECTION_TONE_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isSectionTone(v)) setSectionTone(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-sec-space`}
                  label="Padding"
                  ariaLabel="Layout section space"
                  value={sectionSpace}
                  items={SECTION_SPACE_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isSectionSpace(v)) setSectionSpace(v)
                  }}
                />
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
              </>
            )}

            {scope === "container" && (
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
                  id={`${idPrefix}-c-style`}
                  label="Lines"
                  ariaLabel="Container rule style"
                  value={ruleStyle}
                  items={RULE_STYLE_OPTIONS}
                  widthClass="w-24"
                  onValueChange={(v) => {
                    if (isRuleStyleOption(v)) setRuleStyle(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-c-thickness`}
                  label="Thickness"
                  ariaLabel="Container rule width"
                  value={ruleWidth}
                  items={CONCEPT_RULE_WIDTH_OPTIONS}
                  widthClass="w-24"
                  onValueChange={(v) => {
                    if (isConceptRuleWidth(v)) setRuleWidth(v)
                  }}
                />
              </>
            )}

            {scope === "grid" && (
              <>
                <InlineSelect
                  id={`${idPrefix}-grid-rules`}
                  label="Rules"
                  ariaLabel="Layout grid rules"
                  value={gridRules}
                  items={CANVAS_GRID_RULES_OPTIONS}
                  widthClass="w-44"
                  onValueChange={(v) => {
                    if (isCanvasGridRules(v)) setGridRules(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-grid-edges`}
                  label="Edges"
                  ariaLabel="Layout grid edges"
                  value={gridEdges}
                  items={CANVAS_GRID_EDGES_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isCanvasGridEdges(v)) setGridEdges(v)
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
                <div className="flex items-center gap-1.5">
                  <Switch
                    id={`${idPrefix}-grid-mark`}
                    size="sm"
                    checked={showGridMark}
                    onCheckedChange={setShowGridMark}
                  />
                  <Label htmlFor={`${idPrefix}-grid-mark`}>GridMark</Label>
                </div>
              </>
            )}

            {scope === "cell" && (
              <>
                <div className="flex items-center gap-1.5">
                  <Switch
                    id={`${idPrefix}-cell-pad`}
                    size="sm"
                    checked={cellPadded}
                    onCheckedChange={setCellPadded}
                  />
                  <Label htmlFor={`${idPrefix}-cell-pad`}>Cell padding</Label>
                </div>
                <InlineSelect
                  id={`${idPrefix}-break-pattern`}
                  label="Break"
                  ariaLabel="Layout pattern break"
                  value={breakPattern}
                  items={PATTERN_BREAK_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isPatternBreakOption(v)) setBreakPattern(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-break-height`}
                  label="Height"
                  ariaLabel="Layout pattern break height"
                  value={breakHeight}
                  items={BREAK_HEIGHT_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isBreakHeight(v)) setBreakHeight(v)
                  }}
                />
              </>
            )}

            {scope === "items" && (
              <>
                <InlineSelect
                  id={`${idPrefix}-item-rules`}
                  label="Dividers"
                  ariaLabel="Layout item rules"
                  value={itemRules}
                  items={ITEM_RULES_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isItemRules(v)) setItemRules(v)
                  }}
                />
                <InlineSelect
                  id={`${idPrefix}-item-edges`}
                  label="Border"
                  ariaLabel="Layout item edges"
                  value={itemEdges}
                  items={ITEM_EDGES_OPTIONS}
                  widthClass="w-28"
                  onValueChange={(v) => {
                    if (isCanvasGridEdges(v)) setItemEdges(v)
                  }}
                />
              </>
            )}
          </>
        }
      />

      {/* REAL FULL-VIEWPORT <Section> + <Container> + stacked sibling <Grid>s */}
      <Section
        as="section"
        tone={sectionTone}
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
          label={`<Section tone="${sectionTone}" space="${sectionSpace}">`}
          badgeClass={BY_ID.section.badgeClass}
          positionClass="top-2 start-4"
          opacity={overlayOpacity}
        />

        <Container
          width={width}
          {...hoverProps("container")}
          className={cn("relative flex flex-col", !isStacked && "gap-6")}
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

          {/* Stacked Grid 1: Section intro */}
          <Grid
            columns={1}
            edges={gridEdges}
            marks={gridMarks}
            {...hoverProps("grid")}
          >
            <Cell
              padded={cellPadded}
              {...hoverProps("cell")}
              className={cn(
                "relative bg-card/30",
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
                label={`<Grid columns={1} edges="${gridEdges}"${gridMarks !== "none" ? ` marks="${gridMarks}"` : ""}>`}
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
                  only sets background and padding.{" "}
                  <code className="font-mono text-foreground">
                    &lt;Container&gt;
                  </code>{" "}
                  only centers width.{" "}
                  <code className="font-mono text-foreground">
                    &lt;Grid&gt;
                  </code>{" "}
                  draws every border, divider, and corner mark — stack sibling
                  square grids and touching borders collapse to 1px.
                </SectionDescription>
              </SectionHeader>
            </Cell>
          </Grid>

          {/* Stacked Grid 2: 2D content grid */}
          <Grid
            columns={2}
            rules={gridRules}
            edges={gridEdges}
            marks={gridMarks}
            {...hoverProps("grid")}
            className={cn(
              "[--cols:1] md:[--cols:2]",
              !isPartitioned && "gap-4"
            )}
          >
            {showGridMark && <GridMark col={2} row={2} />}

            <Cell
              padded={cellPadded}
              {...hoverProps("cell")}
              className={cn(
                "relative flex flex-col gap-2 bg-card/50 text-foreground",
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
                label={`<Grid columns={2} rules="${gridRules}" edges="${gridEdges}">`}
                badgeClass={BY_ID.grid.badgeClass}
                positionClass="top-2 end-2"
                opacity={overlayOpacity}
              />
              <SpotlightTag
                visible={isLit("cell")}
                label={cellPadded ? "<Cell>" : "<Cell padded={false}>"}
                badgeClass={BY_ID.cell.badgeClass}
                positionClass="bottom-2 end-2"
                opacity={overlayOpacity}
              />
              <h2 className="text-sm font-medium">Geist-style grid stacking</h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                With{" "}
                <code className="font-mono text-foreground">
                  edges=&quot;all&quot;
                </code>
                , adjacent grids connect with a single 1px seam and no double
                corner marks. Switch to{" "}
                <code className="font-mono text-foreground">Rounded</code> or{" "}
                <code className="font-mono text-foreground">Inner only</code> to
                separate them.
              </p>
            </Cell>

            <Cell
              padded={cellPadded}
              {...hoverProps("cell")}
              className={cn(
                "relative flex flex-col gap-3 bg-card/50 text-foreground",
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
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium">&lt;ItemGroup&gt;</h2>
                <SpotlightTag
                  visible={isLit("item")}
                  label={`<ItemGroup${itemPropsStr ? ` ${itemPropsStr}` : ""}>`}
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
                  data-rules={itemRules !== "none" ? itemRules : undefined}
                  data-edges={itemEdges !== "none" ? itemEdges : undefined}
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
              padded={cellPadded}
              {...hoverProps("cell")}
              className={cn(
                "relative flex flex-col gap-1.5 bg-card/30 text-foreground",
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

          {/* Stacked Grid 3: Pattern break cell */}
          {breakPattern !== "none" && (
            <Grid
              columns={1}
              edges={gridEdges}
              marks={gridMarks}
              {...hoverProps("grid")}
            >
              <Cell
                padded={false}
                pattern={breakPattern}
                {...hoverProps("cell")}
                className={cn(
                  "relative",
                  BREAK_HEIGHT_CLASS[breakHeight],
                  !isPartitioned && "rounded-xl border border-border"
                )}
              >
                <SpotlightOverlay
                  visible={isLit("cell")}
                  overlayClass={BY_ID.cell.overlayClass}
                  opacity={overlayOpacity}
                />
                <SpotlightTag
                  visible={isLit("cell")}
                  label={`<Cell pattern="${breakPattern}" />`}
                  badgeClass={BY_ID.cell.badgeClass}
                  positionClass="top-1/2 end-3 -translate-y-1/2"
                  opacity={overlayOpacity}
                />
              </Cell>
            </Grid>
          )}

          {/* Stacked Grid 4: Clean 3-column sibling Grid (zero nesting) */}
          <Grid
            columns={3}
            rules={gridRules}
            edges={gridEdges}
            marks={gridMarks}
            {...hoverProps("grid")}
            className={cn(
              "[--cols:1] md:[--cols:3]",
              !isPartitioned && "gap-4"
            )}
          >
            {STACKED_THREE_COL_CELLS.map((item, idx) => (
              <Cell
                key={item.title}
                padded={cellPadded}
                {...hoverProps("cell")}
                className={cn(
                  "relative flex flex-col gap-1.5 bg-card/40 text-foreground",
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
                {idx === 0 && (
                  <SpotlightTag
                    visible={isLit("grid")}
                    label={`<Grid columns={3} rules="${gridRules}" edges="${gridEdges}">`}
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
        </Container>
      </Section>

      {/* Second Section showing independent background tone */}
      <Section
        as="section"
        tone="muted"
        space="sm"
        className={cn("border-t border-border", tokenClasses)}
      >
        <Container width={width}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              <strong className="font-medium text-foreground">
                Second &lt;Section tone=&quot;muted&quot;&gt;
              </strong>{" "}
              — full-bleed background band, zero hidden grid rails.
            </span>
            <span className="font-mono">Container width: {width}</span>
          </div>
        </Container>
      </Section>

      <ConceptCodeSection
        title="Best-practice JSX"
        note="Three primitives only: Section (background + padding), Container (max-width), Grid (all borders, dividers, patterns, and marks — stack sibling grids to change columns)."
        code={code}
      />
    </>
  )
}
