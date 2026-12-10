"use client"

import { ChevronsUpDownIcon, LayersIcon } from "lucide-react"
import { useId, useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { ComponentSlot } from "@/components/playground/component-slot"
import { FramingComposer } from "@/components/playground/framing-composer"
import { PlaygroundSection } from "@/components/playground/playground-section"
import { SurfaceOpticsLab } from "@/components/playground/surface-optics-lab"
import { CardSurface } from "@/components/primitives/card-surface"
import {
  FRAMING_PRESET_RECIPES,
  formatFrameTuple,
  frameProps,
  type FrameComposition,
} from "@/components/primitives/frame-props"
import { Cell, Grid } from "@/components/primitives/grid"
import { GridVertices } from "@/components/primitives/grid-vertices"
import {
  Section,
  SectionAction,
  SectionDescription,
  SectionEyebrow,
  SectionHeader,
  SectionTitle,
  type MarkFinish,
} from "@/components/primitives/section"
import { Well } from "@/components/primitives/well"
import {
  CANVAS_GRID_COLUMN_OPTIONS,
  CANVAS_GRID_EDGES_OPTIONS,
  CANVAS_GRID_GAP_OPTIONS,
  CANVAS_GRID_RULES_OPTIONS,
  CORNER_MARKS_OPTIONS,
  isCanvasGridColumns,
  isCanvasGridEdges,
  isCanvasGridGap,
  isCanvasGridRules,
  isCornerMarksOption,
  pageGuideToProps,
  type CanvasGridColumns,
  type CanvasGridEdges,
  type CanvasGridGap,
  type CanvasGridRules,
  type CornerMarksOption,
} from "@/lib/canvas-layout"
import {
  CONTAINER_FRAMINGS,
  type PlaygroundFilterResult,
} from "@/lib/design-system"
import { matchCanonicalRecipe } from "@/lib/framing-catalog"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/ui/components/accordion"
import { AspectRatio } from "@workspace/ui/components/aspect-ratio"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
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
import { toast } from "@workspace/ui/components/toast"
import { cn } from "@workspace/ui/lib/utils"

const GRID_SLOT_SLUGS = [
  "separator",
  "aspect-ratio",
  "accordion",
  "collapsible",
  "empty",
] as const

const GRID_GAP_SELECT_ITEMS: readonly {
  readonly value: CanvasGridGap
  readonly label: string
}[] = CANVAS_GRID_GAP_OPTIONS.map((option) => ({
  value: option.value,
  label: `${option.label} (${option.token})`,
}))

interface SelectOption<T extends string> {
  readonly value: T
  readonly label: string
}

function ControlSelectField<T extends string>({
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
  readonly onValueChange: (next: string | null) => void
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
            {items.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

interface GridControlsBarProps {
  readonly testId: string
  readonly className?: string
  readonly sectionMarksAriaLabel: string
  readonly sectionMarks: MarkFinish
  readonly onSectionMarksChange: (next: MarkFinish) => void
  readonly rulesAriaLabel: string
  readonly rules: CanvasGridRules
  readonly onRulesChange: (next: CanvasGridRules) => void
  readonly edgesAriaLabel: string
  readonly edges: CanvasGridEdges
  readonly onEdgesChange: (next: CanvasGridEdges) => void
  readonly marksAriaLabel: string
  readonly marks: CornerMarksOption
  readonly onMarksChange: (next: CornerMarksOption) => void
  readonly gapControl?: {
    readonly ariaLabel: string
    readonly value: CanvasGridGap
    readonly onChange: (next: CanvasGridGap) => void
  }
  readonly colsControl?: {
    readonly ariaLabel: string
    readonly value: CanvasGridColumns
    readonly onChange: (next: CanvasGridColumns) => void
  }
  readonly exactVerticesControl: {
    readonly id: string
    readonly checked: boolean
    readonly onCheckedChange: (checked: boolean) => void
  }
  readonly bareControl?: {
    readonly id: string
    readonly checked: boolean
    readonly onCheckedChange: (checked: boolean) => void
  }
}

function GridControlsBar({
  testId,
  className,
  sectionMarksAriaLabel,
  sectionMarks,
  onSectionMarksChange,
  rulesAriaLabel,
  rules,
  onRulesChange,
  edgesAriaLabel,
  edges,
  onEdgesChange,
  marksAriaLabel,
  marks,
  onMarksChange,
  gapControl,
  colsControl,
  exactVerticesControl,
  bareControl,
}: GridControlsBarProps) {
  const idPrefix = useId()

  return (
    <div
      data-testid={testId}
      className={cn("flex flex-wrap items-end gap-x-4 gap-y-3", className)}
    >
      <ControlSelectField
        id={`${idPrefix}-rules`}
        label="Rules"
        ariaLabel={rulesAriaLabel}
        value={rules}
        items={CANVAS_GRID_RULES_OPTIONS}
        widthClass="w-40"
        onValueChange={(next) => {
          if (isCanvasGridRules(next)) onRulesChange(next)
        }}
      />

      <ControlSelectField
        id={`${idPrefix}-edges`}
        label="Edges"
        ariaLabel={edgesAriaLabel}
        value={edges}
        items={CANVAS_GRID_EDGES_OPTIONS}
        widthClass="w-32"
        onValueChange={(next) => {
          if (isCanvasGridEdges(next)) onEdgesChange(next)
        }}
      />

      <ControlSelectField
        id={`${idPrefix}-grid-marks`}
        label="Corner marks"
        ariaLabel={marksAriaLabel}
        value={marks}
        items={CORNER_MARKS_OPTIONS}
        widthClass="w-32"
        onValueChange={(next) => {
          if (isCornerMarksOption(next)) onMarksChange(next)
        }}
      />

      {gapControl && (
        <ControlSelectField
          id={`${idPrefix}-gap`}
          label="Spacing"
          ariaLabel={gapControl.ariaLabel}
          value={gapControl.value}
          items={GRID_GAP_SELECT_ITEMS}
          widthClass="w-40"
          onValueChange={(next) => {
            if (isCanvasGridGap(next)) gapControl.onChange(next)
          }}
        />
      )}

      {colsControl && (
        <ControlSelectField
          id={`${idPrefix}-cols`}
          label="Columns"
          ariaLabel={colsControl.ariaLabel}
          value={colsControl.value}
          items={CANVAS_GRID_COLUMN_OPTIONS}
          widthClass="w-28"
          onValueChange={(next) => {
            if (isCanvasGridColumns(next)) colsControl.onChange(next)
          }}
        />
      )}

      <ControlSelectField
        id={`${idPrefix}-section-marks`}
        label="Section marks"
        ariaLabel={sectionMarksAriaLabel}
        value={sectionMarks}
        items={CORNER_MARKS_OPTIONS}
        widthClass="w-32"
        onValueChange={(next) => {
          if (isCornerMarksOption(next)) onSectionMarksChange(next)
        }}
      />

      <div className="flex h-8 flex-wrap items-center gap-4 ps-1">
        <div className="flex items-center gap-2">
          <Switch
            id={exactVerticesControl.id}
            size="sm"
            checked={marks !== "none" && exactVerticesControl.checked}
            disabled={marks === "none"}
            onCheckedChange={exactVerticesControl.onCheckedChange}
          />
          <Label htmlFor={exactVerticesControl.id}>
            Exact vertices (&lt;GridVertices /&gt;)
          </Label>
        </div>

        {bareControl && (
          <div className="flex items-center gap-2">
            <Switch
              id={bareControl.id}
              size="sm"
              checked={bareControl.checked}
              onCheckedChange={bareControl.onCheckedChange}
            />
            <Label htmlFor={bareControl.id}>Bare section</Label>
          </div>
        )}
      </div>
    </div>
  )
}

function formatGridSnippet({
  tone,
  bare,
  sectionMarks,
  rules,
  edges,
  marks,
  exactVertices,
}: {
  readonly tone?: string
  readonly bare?: boolean
  readonly sectionMarks: MarkFinish
  readonly rules: CanvasGridRules
  readonly edges: CanvasGridEdges
  readonly marks: CornerMarksOption
  readonly exactVertices: boolean
}): string {
  const sectionAttrs = [
    tone ? `tone="${tone}"` : "",
    bare ? "bare" : "",
    sectionMarks !== "none" ? `marks="${sectionMarks}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const gridAttrs = [
    rules !== "none" ? `rules="${rules}"` : "",
    edges !== "none" ? `edges="${edges}"` : "",
    marks !== "none" ? `marks="${marks}"` : "",
    exactVertices ? "markOverlay={<GridVertices />}" : "",
  ]
    .filter(Boolean)
    .join(" ")

  return [
    `<Section${sectionAttrs ? ` ${sectionAttrs}` : ""}>`,
    `  <SectionHeader>...</SectionHeader>`,
    `  <Grid${gridAttrs ? ` ${gridAttrs}` : ""}>`,
    `    <Cell>{/* or untouched <Card> / <Panel> */}</Cell>`,
    `  </Grid>`,
    `</Section>`,
  ].join("\n")
}

export function SectionFraming({ filter }: { filter: PlaygroundFilterResult }) {
  const [composerComposition, setComposerComposition] =
    useState<FrameComposition>(FRAMING_PRESET_RECIPES.unified)
  const [bentoSectionMarks, setBentoSectionMarks] =
    useState<MarkFinish>("extend")
  const [bentoSectionBare, setBentoSectionBare] = useState(false)
  const [paddedSectionMarks, setPaddedSectionMarks] =
    useState<MarkFinish>("none")
  const [paddedGridRules, setPaddedGridRules] =
    useState<CanvasGridRules>("rows cols")
  const [paddedGridEdges, setPaddedGridEdges] = useState<CanvasGridEdges>("all")
  const [paddedGridMarks, setPaddedGridMarks] =
    useState<CornerMarksOption>("crosshair")
  const [paddedExactVertices, setPaddedExactVertices] = useState(false)
  const [showAnatomyTags, setShowAnatomyTags] = useState(false)
  const {
    railGuide,
    sectionRhythm,
    gridRules,
    setGridRules,
    gridEdges,
    setGridEdges,
    gridMarks,
    setGridMarks,
    gridExactVertices,
    setGridExactVertices,
    gridGap,
    setGridGap,
    gridCols,
    setGridCols,
    gridGapClass,
    resolveCols,
  } = useCanvasLayout()

  const activeRecipe = matchCanonicalRecipe(composerComposition)
  const showRecipesBand = !filter.isFiltering || filter.matchedSlugs.has("card")
  const showGridShowcase =
    !filter.isFiltering ||
    GRID_SLOT_SLUGS.some((slug) => filter.matchedSlugs.has(slug))

  const { rails: pageHasRails } = pageGuideToProps(railGuide)
  const bentoInsetClass =
    pageHasRails && !bentoSectionBare ? "px-5 sm:px-6" : undefined
  const paddedInsetClass = pageHasRails ? "px-5 sm:px-6" : undefined

  const isMainPartitioned = gridRules !== "none" || gridEdges !== "none"
  const isPaddedPartitioned =
    paddedGridRules !== "none" || paddedGridEdges !== "none"

  const jsxSnippet = formatGridSnippet({
    tone: "muted",
    bare: bentoSectionBare,
    sectionMarks: bentoSectionMarks,
    rules: gridRules,
    edges: gridEdges,
    marks: gridMarks,
    exactVertices: gridMarks !== "none" && gridExactVertices,
  })
  const paddedJsxSnippet = formatGridSnippet({
    sectionMarks: paddedSectionMarks,
    rules: paddedGridRules,
    edges: paddedGridEdges,
    marks: paddedGridMarks,
    exactVertices: paddedGridMarks !== "none" && paddedExactVertices,
  })

  return (
    <>
      {!filter.isFiltering && (
        <PlaygroundSection
          id="sec-framing"
          eyebrow="Architecture 01 · Container Framing"
          title="Interactive Container Framing Composer"
          description="Pair 5 outer envelopes with 7 header and footer caps to preview how Card, Panel, and Item respond together without altering page sections."
          badge="50 Legal Tuples"
          tone="default"
        >
          <FramingComposer
            composition={composerComposition}
            onCompositionChange={setComposerComposition}
          />
        </PlaygroundSection>
      )}

      {showRecipesBand && (
        <PlaygroundSection
          id="sec-framing-recipes"
          eyebrow="Architecture 02 · Named Recipes"
          title="All 8 Container Framing Recipes"
          description="Compare all 8 preset container layouts side by side, or load any recipe into the composer above."
          badge={
            activeRecipe !== null
              ? `Composer: ${activeRecipe}`
              : formatFrameTuple(composerComposition)
          }
          tone="muted"
        >
          <ComponentSlot slug="card" filter={filter}>
            <div
              className={cn(
                "grid",
                gridGapClass,
                resolveCols(
                  "grid-cols-[minmax(0,1fr)] sm:grid-cols-2 xl:grid-cols-4"
                )
              )}
            >
              {CONTAINER_FRAMINGS.map((framing) => {
                const isSelected = activeRecipe === framing.id
                const header = (
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between gap-2">
                      <span>{framing.label}</span>
                      <Badge variant={isSelected ? "default" : "secondary"}>
                        {framing.usesCardSurface ? "CardSurface" : "Universal"}
                      </Badge>
                    </CardTitle>
                    <CardDescription>{framing.summary}</CardDescription>
                  </CardHeader>
                )
                const body = (
                  <CardContent>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Release gate
                      </span>
                      <span className="font-mono font-medium tabular-nums">
                        99.4%
                      </span>
                    </div>
                  </CardContent>
                )

                return (
                  <div
                    key={framing.id}
                    data-framing-demo={framing.id}
                    className="min-w-0"
                    {...frameProps(framing.id)}
                  >
                    <Card size="sm">
                      {framing.usesCardSurface ? (
                        <CardSurface>
                          {header}
                          {body}
                        </CardSurface>
                      ) : (
                        <>
                          {header}
                          {body}
                        </>
                      )}
                      <CardFooter className="justify-between gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          {framing.id}
                        </span>
                        <Button
                          size="xs"
                          variant={isSelected ? "default" : "outline"}
                          onClick={() =>
                            setComposerComposition(
                              FRAMING_PRESET_RECIPES[framing.id]
                            )
                          }
                        >
                          {isSelected ? "In Composer" : "Load"}
                        </Button>
                      </CardFooter>
                    </Card>
                  </div>
                )
              })}
            </div>
          </ComponentSlot>
        </PlaygroundSection>
      )}

      {!filter.isFiltering && (
        <PlaygroundSection
          id="sec-surface-optics"
          eyebrow="Architecture 03 · Local Optics"
          title="Local Surface Optics"
          description="Try local surface material, contour, bevel, corner shape, and field fill on an isolated specimen without changing global Theme tokens."
          badge="Class B Opt-Ins"
          tone="default"
        >
          <SurfaceOpticsLab />
        </PlaygroundSection>
      )}

      {showGridShowcase && (
        <Section
          as="section"
          id="sec-bento-grid"
          aria-label="Grid inside a Section (Live Anatomy)"
          tone="muted"
          space={sectionRhythm}
          bare={bentoSectionBare}
          marks={bentoSectionMarks}
          className="scroll-mt-14 gap-y-6"
        >
          <SectionHeader className={bentoInsetClass}>
            <SectionEyebrow>
              {showAnatomyTags
                ? "<SectionHeader> · Architecture 04 · Grid in Section"
                : "Architecture 04 · Partition Primitives"}
            </SectionEyebrow>
            <SectionTitle as="h2">
              Grid inside a Section (Live Anatomy)
            </SectionTitle>
            <SectionDescription>
              Compose 0-JS subgrid sections with orthogonal interior rules,
              outer edge modes, pure-CSS 4-corner marks, and opt-in{" "}
              <code className="font-mono text-xs">&lt;GridVertices /&gt;</code>{" "}
              topological intersections.
            </SectionDescription>
            <SectionAction>
              <div className="flex items-center gap-2">
                <Switch
                  id="bento-anatomy-tags"
                  size="sm"
                  checked={showAnatomyTags}
                  onCheckedChange={setShowAnatomyTags}
                />
                <Label htmlFor="bento-anatomy-tags">Anatomy labels</Label>
              </div>
            </SectionAction>
          </SectionHeader>

          <GridControlsBar
            testId="bento-grid-controls"
            className={bentoInsetClass}
            sectionMarksAriaLabel="This section marks override"
            sectionMarks={bentoSectionMarks}
            onSectionMarksChange={setBentoSectionMarks}
            rulesAriaLabel="Grid partition rules"
            rules={gridRules}
            onRulesChange={setGridRules}
            edgesAriaLabel="Grid outer edges"
            edges={gridEdges}
            onEdgesChange={setGridEdges}
            marksAriaLabel="Grid corner marks"
            marks={gridMarks}
            onMarksChange={setGridMarks}
            gapControl={{
              ariaLabel: "Grid cell spacing",
              value: gridGap,
              onChange: setGridGap,
            }}
            colsControl={{
              ariaLabel: "Grid columns",
              value: gridCols,
              onChange: setGridCols,
            }}
            exactVerticesControl={{
              id: "bento-exact-vertices",
              checked: gridExactVertices,
              onCheckedChange: setGridExactVertices,
            }}
            bareControl={{
              id: "bento-section-bare",
              checked: bentoSectionBare,
              onCheckedChange: setBentoSectionBare,
            }}
          />

          {showAnatomyTags && (
            <div className={bentoInsetClass}>
              <div
                data-testid="section-grid-anatomy-legend"
                className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-background/80 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="font-mono text-foreground">
                    Page ({railGuide}) → Section (tone=&quot;muted&quot;
                    {bentoSectionBare ? ", bare" : ""}
                    {bentoSectionMarks !== "none"
                      ? `, marks="${bentoSectionMarks}"`
                      : ""}
                    ) → Grid (rules=&quot;{gridRules}&quot;, edges=&quot;
                    {gridEdges}&quot;
                    {gridMarks !== "none" ? `, marks="${gridMarks}"` : ""}
                    {gridExactVertices ? ", GridVertices" : ", 0-JS CSS"})
                  </code>
                  <span className="text-muted-foreground">
                    {gridEdges === "flush"
                      ? "Section owns page rails; Grid clips outer edges for zero double borders."
                      : isMainPartitioned
                        ? "Grid owns its own perimeter and interior cell rules."
                        : "Spaced cells and untouched Cards breathe with active Theme framing."}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="flex flex-col gap-0.5">
                    <p className="font-mono font-medium text-foreground">
                      &lt;Page&gt; → &lt;Section&gt; (Subgrid)
                    </p>
                    <p className="text-muted-foreground">
                      1-level 3-track CSS subgrid aligns direct children to the
                      content column with zero wrapper nesting.
                    </p>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <p className="font-mono font-medium text-foreground">
                      &lt;Grid rules=&quot;{gridRules}&quot; edges=&quot;
                      {gridEdges}&quot;&gt;
                    </p>
                    <p className="text-muted-foreground">
                      Pure Server Component by default. Rules, edges, and
                      4-corner marks ship with zero client JS.
                    </p>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <p className="font-mono font-medium text-foreground">
                      {gridExactVertices
                        ? "<GridVertices /> (Opt-in JS)"
                        : "0-JS CSS 4-Corner Marks"}
                    </p>
                    <p className="text-muted-foreground">
                      {gridExactVertices
                        ? "Measures subpixel cell geometry to paint all 9 topological vertex roles."
                        : "Toggle Exact vertices above to opt into full T-junction & cross vertices."}
                    </p>
                  </div>
                </div>

                <pre
                  tabIndex={0}
                  aria-label="Flush Grid JSX snippet"
                  className="overflow-x-auto rounded-lg border border-border bg-muted/60 px-3 py-2 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <code>{jsxSnippet}</code>
                </pre>
              </div>
            </div>
          )}

          <Grid
            rules={gridRules}
            edges={gridEdges}
            marks={gridMarks}
            markOverlay={
              gridMarks !== "none" && gridExactVertices ? (
                <GridVertices />
              ) : undefined
            }
            frameClassName={
              gridEdges === "flush" ? "border-y border-border" : undefined
            }
            className={cn(
              resolveCols(
                "grid-cols-[minmax(0,1fr)] md:grid-cols-2 xl:grid-cols-3"
              ),
              !isMainPartitioned && gridGapClass
            )}
          >
            <Cell
              className={cn(
                "flex flex-col gap-4 bg-card",
                !isMainPartitioned && "rounded-xl border border-border"
              )}
            >
              {showAnatomyTags && (
                <span className="font-mono text-xs text-muted-foreground">
                  Cell 1 · &lt;Cell&gt; + &lt;Well&gt;
                </span>
              )}
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">Recessed Well</h3>
                <Badge variant="outline">Local Primitive</Badge>
              </div>
              <Well>
                <p className="text-sm font-medium">Sunken Telemetry Cavity</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Creates a recessed surface inside a raised container that
                  adapts automatically in both light and dark Color modes.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge variant="secondary">Sunken depth</Badge>
                  <Badge variant="outline">Surface-aware</Badge>
                </div>
              </Well>

              <ComponentSlot slug="separator" filter={filter}>
                <div className="flex flex-col gap-2">
                  <Separator />
                  <div className="flex h-5 items-center gap-3 text-xs text-muted-foreground">
                    <span>5 Domains</span>
                    <Separator orientation="vertical" className="self-center" />
                    <span>10 Families</span>
                    <Separator orientation="vertical" className="self-center" />
                    <span>17 Components</span>
                  </div>
                </div>
              </ComponentSlot>

              <ComponentSlot slug="aspect-ratio" filter={filter}>
                <AspectRatio ratio={16 / 6}>
                  <div className="flex size-full items-center justify-between rounded-xl border border-border bg-muted p-4">
                    <div className="flex flex-col gap-0.5">
                      <p className="text-sm font-medium">AspectRatio 16:6</p>
                      <p className="text-xs text-muted-foreground">
                        Concentric inner surface frame
                      </p>
                    </div>
                    <Badge>Clean</Badge>
                  </div>
                </AspectRatio>
              </ComponentSlot>
            </Cell>

            <Cell
              className={cn(
                "flex flex-col gap-4 bg-card",
                !isMainPartitioned && "rounded-xl border border-border"
              )}
            >
              {showAnatomyTags && (
                <span className="font-mono text-xs text-muted-foreground">
                  Cell 2 · &lt;Cell&gt; + &lt;Accordion&gt;
                </span>
              )}
              <ComponentSlot slug="accordion" filter={filter}>
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">Accordion</h3>
                  <Accordion defaultValue={["bridge"]}>
                    <AccordionItem value="bridge">
                      <AccordionTrigger>
                        Why do vendored components stay untouched?
                      </AccordionTrigger>
                      <AccordionContent>
                        The CSS Bridge styles every vendored component from the
                        consuming side using layered tokens, so CLI updates stay
                        clean and conflict-free.
                      </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="concentric">
                      <AccordionTrigger>
                        How are concentric radii computed?
                      </AccordionTrigger>
                      <AccordionContent>
                        Inner radii subtract frame padding and border width
                        directly in CSS while preserving sharp corners at zero
                        radius.
                      </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="guardrails">
                      <AccordionTrigger>
                        What do live Guardrails verify?
                      </AccordionTrigger>
                      <AccordionContent>
                        Accessible text and boundary contrast, advisory
                        perceptual readability, and surface finish consistency.
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </div>
              </ComponentSlot>

              <ComponentSlot slug="collapsible" filter={filter}>
                <Collapsible defaultOpen className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      Guardrails Summary (3)
                    </span>
                    <CollapsibleTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Toggle Guardrails summary"
                        />
                      }
                    >
                      <ChevronsUpDownIcon />
                    </CollapsibleTrigger>
                  </div>
                  <CollapsibleContent>
                    <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
                      <p>29 / 29 contrast pairs pass WCAG 2.2 AA standards</p>
                      <p>Zero conflicting surface physics defaults active</p>
                      <p>Pre-paint restoration stays flicker-free on reload</p>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </ComponentSlot>
            </Cell>

            <Card className="min-w-0 justify-center md:col-span-2 xl:col-span-1">
              <CardContent>
                <div className="flex flex-col gap-4">
                  {showAnatomyTags && (
                    <span className="font-mono text-xs text-muted-foreground">
                      Cell 3 · &lt;Card&gt; (auto-flattened when partitioned)
                    </span>
                  )}
                  <ComponentSlot slug="empty" filter={filter}>
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <LayersIcon />
                        </EmptyMedia>
                        <EmptyTitle>No Scoped Overrides Active</EmptyTitle>
                        <EmptyDescription>
                          All Component Families and individual components
                          inherit your active global Theme cleanly until you add
                          a scoped override.
                        </EmptyDescription>
                      </EmptyHeader>
                      <EmptyContent>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            toast.add({
                              title: "Tip: Open the Themer",
                              description:
                                "Use Family & Component Override chips or click any element with the Inspector to customize its scope.",
                              type: "info",
                            })
                          }
                        >
                          Preview Scope Drawer tip
                        </Button>
                      </EmptyContent>
                    </Empty>
                  </ComponentSlot>
                </div>
              </CardContent>
            </Card>
          </Grid>
        </Section>
      )}

      {!filter.isFiltering && (
        <Section
          as="section"
          id="sec-bento-grid-padded"
          aria-label="Framed Grid inside a Section"
          tone="default"
          space={sectionRhythm}
          marks={paddedSectionMarks}
          className="scroll-mt-14 gap-y-6"
        >
          <SectionHeader className={paddedInsetClass}>
            <SectionEyebrow>
              {showAnatomyTags
                ? "<SectionHeader> · Architecture 04B · Framed Grid"
                : "Architecture 04B · Framed Grid & Opt-in Vertices"}
            </SectionEyebrow>
            <SectionTitle as="h2">Framed Grid inside a Section</SectionTitle>
            <SectionDescription>
              Compare{" "}
              <code className="font-mono text-xs">edges=&quot;all&quot;</code>{" "}
              and{" "}
              <code className="font-mono text-xs">
                edges=&quot;rounded&quot;
              </code>{" "}
              against flush rails above, and toggle{" "}
              <code className="font-mono text-xs">&lt;GridVertices /&gt;</code>{" "}
              to upgrade 0-JS 4-corner marks into exact measured vertices.
            </SectionDescription>
            <SectionAction>
              <Badge variant="outline">
                edges=&quot;{paddedGridEdges}&quot; ·{" "}
                {paddedExactVertices ? "GridVertices" : "0-JS CSS"}
              </Badge>
            </SectionAction>
          </SectionHeader>

          <GridControlsBar
            testId="bento-grid-padded-controls"
            className={paddedInsetClass}
            sectionMarksAriaLabel="Padded section marks override"
            sectionMarks={paddedSectionMarks}
            onSectionMarksChange={setPaddedSectionMarks}
            rulesAriaLabel="Padded grid partition rules"
            rules={paddedGridRules}
            onRulesChange={setPaddedGridRules}
            edgesAriaLabel="Padded grid outer edges"
            edges={paddedGridEdges}
            onEdgesChange={setPaddedGridEdges}
            marksAriaLabel="Padded grid corner marks"
            marks={paddedGridMarks}
            onMarksChange={setPaddedGridMarks}
            exactVerticesControl={{
              id: "bento-padded-exact-vertices",
              checked: paddedExactVertices,
              onCheckedChange: setPaddedExactVertices,
            }}
          />

          {showAnatomyTags && (
            <div className={paddedInsetClass}>
              <div
                data-testid="section-grid-padded-anatomy-legend"
                className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-muted/35 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="font-mono text-foreground">
                    Section (marks=&quot;{paddedSectionMarks}&quot;) → Grid
                    (rules=&quot;{paddedGridRules}&quot;, edges=&quot;
                    {paddedGridEdges}&quot;, marks=&quot;{paddedGridMarks}&quot;
                    {paddedExactVertices ? ", GridVertices" : ", 0-JS CSS"})
                  </code>
                  <span className="text-muted-foreground">
                    {isPaddedPartitioned
                      ? "Grid owns its perimeter frame and inner partition rules."
                      : "Gapped Cards breathe inside the content column with active Theme framing."}
                  </span>
                </div>

                <pre
                  tabIndex={0}
                  aria-label="Framed Grid JSX snippet"
                  className="overflow-x-auto rounded-lg border border-border bg-background/80 px-3 py-2 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <code>{paddedJsxSnippet}</code>
                </pre>
              </div>
            </div>
          )}

          <div className={paddedInsetClass}>
            <Grid
              rules={paddedGridRules}
              edges={paddedGridEdges}
              marks={paddedGridMarks}
              markOverlay={
                paddedGridMarks !== "none" && paddedExactVertices ? (
                  <GridVertices />
                ) : undefined
              }
              className={cn(
                resolveCols(
                  "grid-cols-[minmax(0,1fr)] md:grid-cols-2 xl:grid-cols-3"
                ),
                !isPaddedPartitioned && gridGapClass
              )}
            >
              <Card className="min-w-0">
                <CardHeader>
                  {showAnatomyTags && (
                    <span className="font-mono text-xs text-muted-foreground">
                      Cell 1 · &lt;Card&gt; inside framed Grid
                    </span>
                  )}
                  <CardTitle>Orthogonal Edges</CardTitle>
                  <CardDescription>
                    Switch <code className="font-mono text-xs">edges</code>{" "}
                    between <strong>All edges</strong>, <strong>Rounded</strong>
                    , <strong>Inner only</strong>, and <strong>Flush</strong>{" "}
                    independently of interior rules.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  <Badge variant="secondary">
                    edges=&quot;{paddedGridEdges}&quot;
                  </Badge>
                  <Badge variant="outline">
                    rules=&quot;{paddedGridRules}&quot;
                  </Badge>
                </CardContent>
              </Card>

              <Card className="min-w-0">
                <CardHeader>
                  {showAnatomyTags && (
                    <span className="font-mono text-xs text-muted-foreground">
                      Cell 2 · &lt;Card&gt; (follows Theme framing in gapped)
                    </span>
                  )}
                  <CardTitle>Partitioned vs Gapped</CardTitle>
                  <CardDescription>
                    Set Rules to <strong>Gapped</strong> and Edges to{" "}
                    <strong>Inner only</strong> so every Card regains its active
                    Container Framing, radius, and shadow.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  <Badge variant="secondary">
                    {isPaddedPartitioned ? "Partitioned" : "Gapped"}
                  </Badge>
                  <Badge variant="outline">
                    {isPaddedPartitioned
                      ? "Cards auto-flattened"
                      : "Cards framed"}
                  </Badge>
                </CardContent>
              </Card>

              <Cell
                className={cn(
                  "flex flex-col justify-between gap-4 bg-card md:col-span-2 xl:col-span-1",
                  !isPaddedPartitioned && "rounded-xl border border-border"
                )}
              >
                <div className="flex flex-col gap-2">
                  {showAnatomyTags && (
                    <span className="font-mono text-xs text-muted-foreground">
                      Cell 3 · &lt;Cell&gt; + &lt;Well&gt;
                    </span>
                  )}
                  <h3 className="text-sm font-medium">
                    0-JS Default, Opt-in Vertices
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Pure-CSS 4-corner marks paint with zero observers. Enable{" "}
                    <strong>Exact vertices</strong> to mount{" "}
                    <code className="font-mono text-xs">
                      &lt;GridVertices /&gt;
                    </code>{" "}
                    for interior T-junctions and crosses.
                  </p>
                </div>
                <Well size="sm">
                  <p className="font-mono text-xs text-muted-foreground">
                    {paddedExactVertices
                      ? "Active: <GridVertices /> measured subpixel vertices"
                      : "Active: 0-JS CSS ::after 4-corner marks (0 observers)"}
                  </p>
                </Well>
              </Cell>
            </Grid>
          </div>
        </Section>
      )}
    </>
  )
}
