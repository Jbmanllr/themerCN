"use client"

import { ChevronsUpDownIcon, LayersIcon } from "lucide-react"
import { useId, useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { ComponentSlot } from "@/components/playground/component-slot"
import { FramingComposer } from "@/components/playground/framing-composer"
import { PlaygroundSection } from "@/components/playground/playground-section"
import { SurfaceOpticsLab } from "@/components/playground/surface-optics-lab"
import { BentoGrid } from "@/components/primitives/bento-grid"
import { CardSurface } from "@/components/primitives/card-surface"
import {
  FRAMING_PRESET_RECIPES,
  formatFrameTuple,
  frameProps,
  type FrameComposition,
} from "@/components/primitives/frame-props"
import {
  Section,
  SectionAction,
  SectionContainer,
  SectionContent,
  SectionDescription,
  SectionEyebrow,
  SectionHeader,
  SectionTitle,
  type SectionGuide,
  type SectionMarks,
} from "@/components/primitives/section"
import { Well } from "@/components/primitives/well"
import {
  CORNER_MARKS_OPTIONS,
  SECTION_GUIDE_OPTIONS,
  isCanvasGridMode,
  isCornerMarksOption,
  isSectionGuideOption,
  type CanvasGridMode,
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

const BENTO_SLOT_SLUGS = [
  "separator",
  "aspect-ratio",
  "accordion",
  "collapsible",
  "empty",
] as const

const GRID_VARIANT_OPTIONS: readonly {
  readonly value: CanvasGridMode
  readonly label: string
}[] = [
  { value: "seamless", label: "Seamless" },
  { value: "gapped", label: "Gapped" },
] as const

interface BentoSectionControlsBarProps {
  readonly testId: string
  readonly guideAriaLabel: string
  readonly guide: SectionGuide
  readonly onGuideChange: (next: SectionGuide) => void
  readonly sectionMarksAriaLabel: string
  readonly sectionMarks: SectionMarks
  readonly onSectionMarksChange: (next: SectionMarks) => void
  readonly variantAriaLabel: string
  readonly variant: CanvasGridMode
  readonly onVariantChange: (next: CanvasGridMode) => void
  readonly flushControl?: {
    readonly id: string
    readonly checked: boolean
    readonly disabled: boolean
    readonly onCheckedChange: (checked: boolean) => void
  }
  readonly gridMarksAriaLabel: string
  readonly gridMarksValue: CornerMarksOption
  readonly gridMarksDisabled: boolean
  readonly onGridMarksChange: (next: CornerMarksOption) => void
}

function BentoSectionControlsBar({
  testId,
  guideAriaLabel,
  guide,
  onGuideChange,
  sectionMarksAriaLabel,
  sectionMarks,
  onSectionMarksChange,
  variantAriaLabel,
  variant,
  onVariantChange,
  flushControl,
  gridMarksAriaLabel,
  gridMarksValue,
  gridMarksDisabled,
  onGridMarksChange,
}: BentoSectionControlsBarProps) {
  const idPrefix = useId()
  const guideSelectId = `${idPrefix}-guide`
  const sectionMarksSelectId = `${idPrefix}-section-marks`
  const variantSelectId = `${idPrefix}-variant`
  const gridMarksSelectId = `${idPrefix}-grid-marks`

  return (
    <div
      data-testid={testId}
      className="flex flex-wrap items-end gap-x-4 gap-y-3"
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={guideSelectId}>Section guide</Label>
        <Select
          items={SECTION_GUIDE_OPTIONS}
          value={guide}
          onValueChange={(next) => {
            if (isSectionGuideOption(next)) {
              onGuideChange(next)
            }
          }}
        >
          <SelectTrigger
            id={guideSelectId}
            size="sm"
            aria-label={guideAriaLabel}
            className="w-28"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {SECTION_GUIDE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={sectionMarksSelectId}>Section marks</Label>
        <Select
          items={CORNER_MARKS_OPTIONS}
          value={sectionMarks}
          onValueChange={(next) => {
            if (isCornerMarksOption(next)) {
              onSectionMarksChange(next)
            }
          }}
        >
          <SelectTrigger
            id={sectionMarksSelectId}
            size="sm"
            aria-label={sectionMarksAriaLabel}
            className="w-32"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {CORNER_MARKS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={variantSelectId}>Grid</Label>
        <Select
          items={GRID_VARIANT_OPTIONS}
          value={variant}
          onValueChange={(next) => {
            if (isCanvasGridMode(next)) {
              onVariantChange(next)
            }
          }}
        >
          <SelectTrigger
            id={variantSelectId}
            size="sm"
            aria-label={variantAriaLabel}
            className="w-32"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {GRID_VARIANT_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={gridMarksSelectId}>Corner marks</Label>
        <Select
          items={CORNER_MARKS_OPTIONS}
          value={gridMarksDisabled ? "none" : gridMarksValue}
          disabled={gridMarksDisabled}
          onValueChange={(next) => {
            if (isCornerMarksOption(next)) {
              onGridMarksChange(next)
            }
          }}
        >
          <SelectTrigger
            id={gridMarksSelectId}
            size="sm"
            aria-label={gridMarksAriaLabel}
            className="w-32"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {CORNER_MARKS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {flushControl && (
        <div className="flex h-8 flex-wrap items-center gap-4 ps-1">
          <div className="flex items-center gap-2">
            <Switch
              id={flushControl.id}
              size="sm"
              checked={flushControl.checked}
              disabled={flushControl.disabled}
              onCheckedChange={flushControl.onCheckedChange}
            />
            <Label htmlFor={flushControl.id}>Flush to rails</Label>
          </div>
        </div>
      )}
    </div>
  )
}

export function SectionFraming({ filter }: { filter: PlaygroundFilterResult }) {
  const [composerComposition, setComposerComposition] =
    useState<FrameComposition>(FRAMING_PRESET_RECIPES.unified)
  const [bentoSectionGuide, setBentoSectionGuide] =
    useState<SectionGuide>("grid")
  const [bentoSectionMarks, setBentoSectionMarks] =
    useState<SectionMarks>("extend")
  const [paddedSectionGuide, setPaddedSectionGuide] =
    useState<SectionGuide>("grid")
  const [paddedSectionMarks, setPaddedSectionMarks] =
    useState<SectionMarks>("none")
  const [paddedGridVariant, setPaddedGridVariant] =
    useState<CanvasGridMode>("seamless")
  const [paddedGridMarks, setPaddedGridMarks] =
    useState<CornerMarksOption>("crosshair")
  const [showAnatomyTags, setShowAnatomyTags] = useState(false)
  const {
    railGuide,
    sectionRhythm,
    gridVariant,
    setGridVariant,
    gridFlush,
    setGridFlush,
    gridMarks,
    setGridMarks,
    gridGapClass,
    resolveCols,
  } = useCanvasLayout()

  const activeRecipe = matchCanonicalRecipe(composerComposition)
  const showRecipesBand = !filter.isFiltering || filter.matchedSlugs.has("card")
  const showBentoGrid =
    !filter.isFiltering ||
    BENTO_SLOT_SLUGS.some((slug) => filter.matchedSlugs.has(slug))

  const isSeamlessFlush = gridVariant === "seamless" && gridFlush
  const activeBentoGridMarks: CornerMarksOption =
    gridVariant === "seamless" && !isSeamlessFlush ? gridMarks : "none"
  const activePaddedGridMarks: CornerMarksOption =
    paddedGridVariant === "seamless" ? paddedGridMarks : "none"
  const contentFrame = isSeamlessFlush ? "flush" : "open"
  const jsxSnippet = [
    `<Section guide="${bentoSectionGuide}"${bentoSectionMarks !== "none" ? ` marks="${bentoSectionMarks}"` : ""} tone="muted">`,
    `  <SectionContainer>`,
    `    <SectionHeader>...</SectionHeader>`,
    `    <SectionContent frame="${contentFrame}">`,
    `      <BentoGrid variant="${gridVariant}"${isSeamlessFlush ? " flush" : ""}${activeBentoGridMarks !== "none" ? ` marks="${activeBentoGridMarks}"` : ""}>`,
    `        {/* <div> cells or untouched <Card> / <Panel> */}`,
    `      </BentoGrid>`,
    `    </SectionContent>`,
    `  </SectionContainer>`,
    `</Section>`,
  ].join("\n")
  const paddedJsxSnippet = [
    `<Section guide="${paddedSectionGuide}"${paddedSectionMarks !== "none" ? ` marks="${paddedSectionMarks}"` : ""}>`,
    `  <SectionContainer>`,
    `    <SectionHeader>...</SectionHeader>`,
    `    <SectionContent frame="open">`,
    `      <BentoGrid variant="${paddedGridVariant}"${activePaddedGridMarks !== "none" ? ` marks="${activePaddedGridMarks}"` : ""}>`,
    `        {/* grid floats inside section padding with its own border */}`,
    `      </BentoGrid>`,
    `    </SectionContent>`,
    `  </SectionContainer>`,
    `</Section>`,
  ].join("\n")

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

      {showBentoGrid && (
        <Section
          as="section"
          id="sec-bento-grid"
          aria-label="Grid inside a Section (Live Anatomy)"
          tone="muted"
          rhythm={sectionRhythm}
          guide={bentoSectionGuide}
          marks={bentoSectionMarks}
          className="scroll-mt-14"
        >
          <SectionContainer>
            <SectionHeader>
              <SectionEyebrow>
                {showAnatomyTags
                  ? "<SectionHeader> · Architecture 04 · Grid in Section"
                  : "Architecture 04 · Structural Primitives"}
              </SectionEyebrow>
              <SectionTitle as="h2">
                BentoGrid inside a Section (Live Anatomy)
              </SectionTitle>
              <SectionDescription>
                Override this section&apos;s guide independently from the page,
                or snap the seamless grid flush against the rails with no double
                borders.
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

            <BentoSectionControlsBar
              testId="bento-grid-controls"
              guideAriaLabel="This section guide override"
              guide={bentoSectionGuide}
              onGuideChange={setBentoSectionGuide}
              sectionMarksAriaLabel="This section marks override"
              sectionMarks={bentoSectionMarks}
              onSectionMarksChange={setBentoSectionMarks}
              variantAriaLabel="BentoGrid layout variant"
              variant={gridVariant}
              onVariantChange={setGridVariant}
              flushControl={{
                id: "bento-flush-rails",
                checked: gridFlush,
                disabled: gridVariant === "gapped",
                onCheckedChange: (checked) => setGridFlush(checked),
              }}
              gridMarksAriaLabel="BentoGrid corner marks"
              gridMarksValue={activeBentoGridMarks}
              gridMarksDisabled={gridVariant === "gapped" || isSeamlessFlush}
              onGridMarksChange={setGridMarks}
            />

            {showAnatomyTags && (
              <div
                data-testid="section-grid-anatomy-legend"
                className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-background/80 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="font-mono text-foreground">
                    SectionRail ({railGuide}) → Section ({bentoSectionGuide}
                    {bentoSectionMarks !== "none"
                      ? `, ${bentoSectionMarks}`
                      : ""}
                    ) → SectionContent ({contentFrame}) → BentoGrid (
                    {gridVariant}
                    {isSeamlessFlush ? ", flush" : ""}
                    {activeBentoGridMarks !== "none"
                      ? `, ${activeBentoGridMarks}`
                      : ""}
                    )
                  </code>
                  <span className="text-muted-foreground">
                    {isSeamlessFlush
                      ? "Section owns outer rails; grid draws inner seams only."
                      : gridVariant === "seamless"
                        ? "Grid sits inside section padding with its own outer border."
                        : "Spaced cells sit inside section padding."}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="flex flex-col gap-0.5">
                    <p className="font-mono font-medium text-foreground">
                      &lt;Section&gt; + &lt;SectionContainer&gt;
                    </p>
                    <p className="text-muted-foreground">
                      Controls band tone, rail width, section padding, vertical
                      rails, and corner marks—independent of Card framing.
                    </p>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <p className="font-mono font-medium text-foreground">
                      &lt;SectionContent frame=&quot;{contentFrame}&quot;&gt;
                    </p>
                    <p className="text-muted-foreground">
                      {isSeamlessFlush
                        ? "Spans rail-to-rail beneath a single divider without negative margins."
                        : "Keeps normal section padding around the grid."}
                    </p>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <p className="font-mono font-medium text-foreground">
                      &lt;BentoGrid&gt; + Cells
                    </p>
                    <p className="text-muted-foreground">
                      {isSeamlessFlush
                        ? "Draws shared inner seams so trailing empty slots stay transparent."
                        : "Accepts plain cells or untouched Card and Panel components."}
                    </p>
                  </div>
                </div>

                <pre
                  tabIndex={0}
                  aria-label="Flush BentoGrid JSX snippet"
                  className="overflow-x-auto rounded-lg border border-border bg-muted/60 px-3 py-2 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <code>{jsxSnippet}</code>
                </pre>
              </div>
            )}

            <SectionContent frame={contentFrame}>
              <BentoGrid
                variant={gridVariant}
                flush={isSeamlessFlush}
                marks={activeBentoGridMarks}
                className={cn(
                  resolveCols(
                    "grid-cols-[minmax(0,1fr)] md:grid-cols-2 xl:grid-cols-3"
                  ),
                  gridVariant === "gapped" && gridGapClass
                )}
              >
                <div className="flex min-w-0 flex-col gap-4 bg-card p-5">
                  {showAnatomyTags && (
                    <span className="font-mono text-xs text-muted-foreground">
                      Cell 1 · &lt;div&gt; + &lt;Well&gt;
                    </span>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium">Recessed Well</h3>
                    <Badge variant="outline">Local Primitive</Badge>
                  </div>
                  <Well>
                    <p className="text-sm font-medium">
                      Sunken Telemetry Cavity
                    </p>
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
                        <Separator
                          orientation="vertical"
                          className="self-center"
                        />
                        <span>10 Families</span>
                        <Separator
                          orientation="vertical"
                          className="self-center"
                        />
                        <span>17 Components</span>
                      </div>
                    </div>
                  </ComponentSlot>

                  <ComponentSlot slug="aspect-ratio" filter={filter}>
                    <AspectRatio ratio={16 / 6}>
                      <div className="flex size-full items-center justify-between rounded-xl border border-border bg-muted p-4">
                        <div className="flex flex-col gap-0.5">
                          <p className="text-sm font-medium">
                            AspectRatio 16:6
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Concentric inner surface frame
                          </p>
                        </div>
                        <Badge>Clean</Badge>
                      </div>
                    </AspectRatio>
                  </ComponentSlot>
                </div>

                <div className="flex min-w-0 flex-col gap-4 bg-card p-5">
                  {showAnatomyTags && (
                    <span className="font-mono text-xs text-muted-foreground">
                      Cell 2 · &lt;div&gt; + &lt;Accordion&gt;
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
                            The CSS Bridge styles every vendored component from
                            the consuming side using layered tokens, so CLI
                            updates stay clean and conflict-free.
                          </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="concentric">
                          <AccordionTrigger>
                            How are concentric radii computed?
                          </AccordionTrigger>
                          <AccordionContent>
                            Inner radii subtract frame padding and border width
                            directly in CSS while preserving sharp corners at
                            zero radius.
                          </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="guardrails">
                          <AccordionTrigger>
                            What do live Guardrails verify?
                          </AccordionTrigger>
                          <AccordionContent>
                            Accessible text and boundary contrast, advisory
                            perceptual readability, and surface finish
                            consistency.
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
                          <p>
                            29 / 29 contrast pairs pass WCAG 2.2 AA standards
                          </p>
                          <p>
                            Zero conflicting surface physics defaults active
                          </p>
                          <p>
                            Pre-paint restoration stays flicker-free on reload
                          </p>
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  </ComponentSlot>
                </div>

                <Card className="min-w-0 justify-center md:col-span-2 xl:col-span-1">
                  <CardContent>
                    <div className="flex flex-col gap-4">
                      {showAnatomyTags && (
                        <span className="font-mono text-xs text-muted-foreground">
                          Cell 3 · &lt;Card&gt; (auto-flattened in seamless)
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
                              inherit your active global Theme cleanly until you
                              add a scoped override.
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
              </BentoGrid>
            </SectionContent>
          </SectionContainer>
        </Section>
      )}

      {!filter.isFiltering && (
        <Section
          as="section"
          id="sec-bento-grid-padded"
          aria-label="Padded BentoGrid inside a Section"
          tone="default"
          rhythm={sectionRhythm}
          guide={paddedSectionGuide}
          marks={paddedSectionMarks}
          className="scroll-mt-14"
        >
          <SectionContainer>
            <SectionHeader>
              <SectionEyebrow>
                {showAnatomyTags
                  ? "<SectionHeader> · Architecture 04B · Padded Grid in Section"
                  : "Architecture 04B · Padded Grid"}
              </SectionEyebrow>
              <SectionTitle as="h2">
                Padded BentoGrid inside a Section
              </SectionTitle>
              <SectionDescription>
                Unlike the flush grid above, keeping{" "}
                <code className="font-mono text-xs">
                  frame=&quot;open&quot;
                </code>{" "}
                preserves section padding so the grid floats inside with its own
                outer border or gapped cards.
              </SectionDescription>
              <SectionAction>
                <Badge variant="outline">frame=&quot;open&quot; · Padded</Badge>
              </SectionAction>
            </SectionHeader>

            <BentoSectionControlsBar
              testId="bento-grid-padded-controls"
              guideAriaLabel="Padded section guide override"
              guide={paddedSectionGuide}
              onGuideChange={setPaddedSectionGuide}
              sectionMarksAriaLabel="Padded section marks override"
              sectionMarks={paddedSectionMarks}
              onSectionMarksChange={setPaddedSectionMarks}
              variantAriaLabel="Padded BentoGrid layout variant"
              variant={paddedGridVariant}
              onVariantChange={setPaddedGridVariant}
              gridMarksAriaLabel="Padded BentoGrid corner marks"
              gridMarksValue={activePaddedGridMarks}
              gridMarksDisabled={paddedGridVariant === "gapped"}
              onGridMarksChange={setPaddedGridMarks}
            />

            {showAnatomyTags && (
              <div
                data-testid="section-grid-padded-anatomy-legend"
                className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-muted/35 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="font-mono text-foreground">
                    Section ({paddedSectionGuide}
                    {paddedSectionMarks !== "none"
                      ? `, ${paddedSectionMarks}`
                      : ""}
                    ) → SectionContainer → SectionContent (open) → BentoGrid (
                    {paddedGridVariant}
                    {activePaddedGridMarks !== "none"
                      ? `, ${activePaddedGridMarks}`
                      : ""}
                    )
                  </code>
                  <span className="text-muted-foreground">
                    {paddedGridVariant === "seamless"
                      ? "Grid floats inside section padding with its own outer frame."
                      : "Gapped cards breathe inside section padding using active Theme framing."}
                  </span>
                </div>

                <pre
                  tabIndex={0}
                  aria-label="Padded BentoGrid JSX snippet"
                  className="overflow-x-auto rounded-lg border border-border bg-background/80 px-3 py-2 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <code>{paddedJsxSnippet}</code>
                </pre>
              </div>
            )}

            <SectionContent frame="open">
              <BentoGrid
                variant={paddedGridVariant}
                marks={activePaddedGridMarks}
                className={cn(
                  resolveCols(
                    "grid-cols-[minmax(0,1fr)] md:grid-cols-2 xl:grid-cols-3"
                  ),
                  paddedGridVariant === "gapped" && gridGapClass
                )}
              >
                <Card className="min-w-0">
                  <CardHeader>
                    {showAnatomyTags && (
                      <span className="font-mono text-xs text-muted-foreground">
                        Cell 1 · &lt;Card&gt; inside padded grid
                      </span>
                    )}
                    <CardTitle>Outer Grid Border</CardTitle>
                    <CardDescription>
                      With <code className="font-mono text-xs">flush</code> off,
                      the grid stays inset from the section rails and draws its
                      own outer border.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    <Badge variant="secondary">frame=&quot;open&quot;</Badge>
                    <Badge variant="outline">Padded inset</Badge>
                  </CardContent>
                </Card>

                <Card className="min-w-0">
                  <CardHeader>
                    {showAnatomyTags && (
                      <span className="font-mono text-xs text-muted-foreground">
                        Cell 2 · &lt;Card&gt; (follows Theme framing in gapped)
                      </span>
                    )}
                    <CardTitle>Seamless vs Gapped</CardTitle>
                    <CardDescription>
                      Switch Grid to <strong>Gapped</strong> above so every Card
                      regains its active Container Framing, radius, and shadow.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    <Badge variant="secondary">{paddedGridVariant}</Badge>
                    <Badge variant="outline">
                      {paddedGridVariant === "seamless"
                        ? "Cards auto-flattened"
                        : "Cards framed"}
                    </Badge>
                  </CardContent>
                </Card>

                <div className="flex min-w-0 flex-col justify-between gap-4 rounded-xl bg-card p-5 md:col-span-2 xl:col-span-1">
                  <div className="flex flex-col gap-2">
                    {showAnatomyTags && (
                      <span className="font-mono text-xs text-muted-foreground">
                        Cell 3 · &lt;div&gt; + &lt;Well&gt;
                      </span>
                    )}
                    <h3 className="text-sm font-medium">
                      Clean Separation from Rails
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Section rails and the grid border stay separated by normal
                      section padding—never stacked on top of each other.
                    </p>
                  </div>
                  <Well size="sm">
                    <p className="font-mono text-xs text-muted-foreground">
                      Flush = edge-to-edge on rails · Open = padded inset grid
                    </p>
                  </Well>
                </div>
              </BentoGrid>
            </SectionContent>
          </SectionContainer>
        </Section>
      )}
    </>
  )
}
