"use client"

import { ChevronsUpDownIcon, LayersIcon } from "lucide-react"
import { useState } from "react"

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
} from "@/components/primitives/section"
import { Well } from "@/components/primitives/well"
import {
  SECTION_GUIDE_OPTIONS,
  isCanvasGridMode,
  isSectionGuideOption,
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
import { Separator } from "@workspace/ui/components/separator"
import { Switch } from "@workspace/ui/components/switch"
import { toast } from "@workspace/ui/components/toast"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"

const BENTO_SLOT_SLUGS = [
  "separator",
  "aspect-ratio",
  "accordion",
  "collapsible",
  "empty",
] as const

interface BentoSectionControlsBarProps {
  readonly testId: string
  readonly guideAriaLabel: string
  readonly guide: SectionGuide
  readonly onGuideChange: (next: SectionGuide) => void
  readonly variantAriaLabel: string
  readonly variant: "seamless" | "gapped"
  readonly onVariantChange: (next: "seamless" | "gapped") => void
  readonly flushControl?: {
    readonly id: string
    readonly checked: boolean
    readonly disabled: boolean
    readonly onCheckedChange: (checked: boolean) => void
  }
  readonly marksId: string
  readonly marksChecked: boolean
  readonly marksDisabled: boolean
  readonly onMarksCheckedChange: (checked: boolean) => void
}

function BentoSectionControlsBar({
  testId,
  guideAriaLabel,
  guide,
  onGuideChange,
  variantAriaLabel,
  variant,
  onVariantChange,
  flushControl,
  marksId,
  marksChecked,
  marksDisabled,
  onMarksCheckedChange,
}: BentoSectionControlsBarProps) {
  return (
    <div
      data-testid={testId}
      className="flex flex-wrap items-center gap-x-5 gap-y-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground">
          Section guide:
        </span>
        <ToggleGroup
          aria-label={guideAriaLabel}
          variant="outline"
          size="sm"
          spacing={0}
          value={[guide]}
          onValueChange={(next) => {
            const picked = next[0]
            if (isSectionGuideOption(picked)) {
              onGuideChange(picked)
            }
          }}
        >
          {SECTION_GUIDE_OPTIONS.map((opt) => (
            <ToggleGroupItem key={opt.value} value={opt.value}>
              {opt.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground">Grid:</span>
        <ToggleGroup
          aria-label={variantAriaLabel}
          variant="outline"
          size="sm"
          spacing={0}
          value={[variant]}
          onValueChange={(next) => {
            const picked = next[0]
            if (isCanvasGridMode(picked)) {
              onVariantChange(picked)
            }
          }}
        >
          <ToggleGroupItem value="seamless">Seamless</ToggleGroupItem>
          <ToggleGroupItem value="gapped">Gapped</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {flushControl && (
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
      )}

      <div className="flex items-center gap-2">
        <Switch
          id={marksId}
          size="sm"
          checked={marksChecked}
          disabled={marksDisabled}
          onCheckedChange={onMarksCheckedChange}
        />
        <Label htmlFor={marksId}>Grid corner marks</Label>
      </div>
    </div>
  )
}

export function SectionFraming({ filter }: { filter: PlaygroundFilterResult }) {
  const [composerComposition, setComposerComposition] =
    useState<FrameComposition>(FRAMING_PRESET_RECIPES.unified)
  const [bentoSectionGuide, setBentoSectionGuide] =
    useState<SectionGuide>("crosshairs")
  const [paddedSectionGuide, setPaddedSectionGuide] =
    useState<SectionGuide>("rails")
  const [paddedGridVariant, setPaddedGridVariant] = useState<
    "seamless" | "gapped"
  >("seamless")
  const [paddedGridMarks, setPaddedGridMarks] = useState(true)
  const [showAnatomyTags, setShowAnatomyTags] = useState(true)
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
  const showBentoGridMarks =
    gridVariant === "seamless" && !isSeamlessFlush && gridMarks
  const contentFrame = isSeamlessFlush ? "flush" : "open"
  const jsxSnippet = [
    `<Section guide="${bentoSectionGuide}" tone="muted">`,
    `  <SectionContainer>`,
    `    <SectionHeader>...</SectionHeader>`,
    `    <SectionContent frame="${contentFrame}">`,
    `      <BentoGrid variant="${gridVariant}"${isSeamlessFlush ? " flush" : ""}${showBentoGridMarks ? " marks" : ""}>`,
    `        {/* <div> cells or untouched <Card> / <Panel> */}`,
    `      </BentoGrid>`,
    `    </SectionContent>`,
    `  </SectionContainer>`,
    `</Section>`,
  ].join("\n")
  const paddedJsxSnippet = [
    `<Section guide="${paddedSectionGuide}">`,
    `  <SectionContainer> {/* keeps --frame-section-px / --frame-section-py padding */}`,
    `    <SectionHeader>...</SectionHeader>`,
    `    <SectionContent frame="open">`,
    `      <BentoGrid variant="${paddedGridVariant}"${paddedGridVariant === "seamless" && paddedGridMarks ? " marks" : ""}>`,
    `        {/* own outer border & radius inside container padding */}`,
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
          description="Combine 5 outer envelopes and 7 header/footer caps across all 50 legal compositions and inspect how Card, Panel, and Item respond together without affecting Macro page Sections."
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
          description="Compare every named one-click recipe side by side and load any card directly into the composer above."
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
          description="Exercise four local Class B surface opt-ins (Material, Contour, Bevel, Corner Shape) plus scoped Field Fill directly on an isolated specimen without changing global page tokens."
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
                Compose a per-section guide independently from the rest of the
                page, and toggle flush alignment so a seamless grid snaps
                edge-to-edge against the section rails with zero double borders.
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
              variantAriaLabel="BentoGrid layout variant"
              variant={gridVariant}
              onVariantChange={setGridVariant}
              flushControl={{
                id: "bento-flush-rails",
                checked: gridFlush,
                disabled: gridVariant === "gapped",
                onCheckedChange: (checked) => setGridFlush(checked),
              }}
              marksId="bento-corner-marks"
              marksChecked={showBentoGridMarks}
              marksDisabled={gridVariant === "gapped" || isSeamlessFlush}
              onMarksCheckedChange={(checked) => setGridMarks(checked)}
            />

            {showAnatomyTags && (
              <div
                data-testid="section-grid-anatomy-legend"
                className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-background/80 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono">
                    <Badge variant="outline">
                      1. &lt;SectionRail guide=&quot;{railGuide}&quot;&gt;
                    </Badge>
                    <span className="text-muted-foreground">→</span>
                    <Badge variant="secondary">
                      2. &lt;Section guide=&quot;{bentoSectionGuide}&quot;
                      tone=&quot;muted&quot;&gt;
                    </Badge>
                    <span className="text-muted-foreground">→</span>
                    <Badge variant="outline">3. &lt;SectionContainer&gt;</Badge>
                    <span className="text-muted-foreground">→</span>
                    <Badge variant="secondary">
                      4. &lt;SectionContent frame=&quot;{contentFrame}&quot;&gt;
                    </Badge>
                    <span className="text-muted-foreground">→</span>
                    <Badge variant="default">
                      5. &lt;BentoGrid variant=&quot;{gridVariant}&quot;
                      {isSeamlessFlush ? " flush" : ""}
                      {showBentoGridMarks ? " marks" : ""}
                      &gt;
                    </Badge>
                  </div>
                  <span className="font-mono text-muted-foreground">
                    {isSeamlessFlush
                      ? "0 double borders: Section owns outer rails; BentoGrid draws inner --border-width seams only"
                      : gridVariant === "seamless"
                        ? "Padded inside SectionContainer: BentoGrid owns its outer frame and inner --border-width seams"
                        : "Gapped grid: spaced cells inside SectionContainer padding"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                  <div className="rounded-lg border border-border bg-card p-2.5">
                    <p className="font-mono font-medium text-foreground">
                      &lt;Section&gt; + &lt;SectionContainer&gt;
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                      Owns the page band tone, max-width rail, gutters
                      (--frame-section-px/py), optional vertical rails, and
                      corner + marks. Independent of the Theme&apos;s Card
                      Framing.
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-card p-2.5">
                    <p className="font-mono font-medium text-foreground">
                      &lt;SectionContent frame=&quot;{contentFrame}&quot;&gt;
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                      {isSeamlessFlush
                        ? "Zero negative margins: @scope places --frame-section-px on padded children only, so flush spans rail-to-rail with a single top divider."
                        : "Keeps normal editorial section padding around the grid so it floats cleanly inside the container."}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-card p-2.5 md:col-span-2 xl:col-span-1">
                    <p className="font-mono font-medium text-foreground">
                      &lt;BentoGrid&gt; + Cells
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                      {isSeamlessFlush
                        ? "flush uses single-edge border-collapse (border-inline-end & border-block-end via --grid-border-width) so trailing orphan slots stay transparent and seams fuse with rails."
                        : "Accepts plain <div> cells or untouched shadcn <Card> / <Panel> (seamless flattens card borders/radius automatically via @scope)."}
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
                marks={showBentoGridMarks}
                className={cn(
                  resolveCols(
                    "grid-cols-[minmax(0,1fr)] md:grid-cols-2 xl:grid-cols-3"
                  ),
                  gridVariant === "gapped" && gridGapClass
                )}
              >
                <div className="flex min-w-0 flex-col gap-4 bg-card p-5">
                  {showAnatomyTags && (
                    <span className="w-fit rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                      Cell 1 · &lt;div&gt; + &lt;Well&gt; inside BentoGrid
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
                      Creates a recessed surface plane inside a raised card
                      while adapting its border subtle tint and contrast
                      automatically in both light and dark Color modes.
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
                    <span className="w-fit rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                      Cell 2 · &lt;div&gt; + &lt;Accordion&gt; inside BentoGrid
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
                            directly in CSS while preserving crisp sharp corners
                            at zero radius.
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
                        <span className="w-fit rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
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
                Compare with the flush section above: here{" "}
                <code className="font-mono text-xs">
                  &lt;SectionContent frame=&quot;open&quot;&gt;
                </code>{" "}
                keeps the container padding around the grid, so{" "}
                <code className="font-mono text-xs">&lt;BentoGrid&gt;</code>{" "}
                floats inside with its own outer border, radius, or gapped card
                spacing.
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
              variantAriaLabel="Padded BentoGrid layout variant"
              variant={paddedGridVariant}
              onVariantChange={setPaddedGridVariant}
              marksId="bento-padded-corner-marks"
              marksChecked={paddedGridMarks}
              marksDisabled={paddedGridVariant === "gapped"}
              onMarksCheckedChange={setPaddedGridMarks}
            />

            {showAnatomyTags && (
              <div
                data-testid="section-grid-padded-anatomy-legend"
                className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-muted/35 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono">
                    <Badge variant="outline">
                      1. &lt;Section guide=&quot;{paddedSectionGuide}&quot;&gt;
                    </Badge>
                    <span className="text-muted-foreground">→</span>
                    <Badge variant="secondary">
                      2. &lt;SectionContainer&gt; (keeps px/py gutters)
                    </Badge>
                    <span className="text-muted-foreground">→</span>
                    <Badge variant="outline">
                      3. &lt;SectionContent frame=&quot;open&quot;&gt;
                    </Badge>
                    <span className="text-muted-foreground">→</span>
                    <Badge variant="default">
                      4. &lt;BentoGrid variant=&quot;{paddedGridVariant}&quot;
                      {paddedGridVariant === "seamless" && paddedGridMarks
                        ? " marks"
                        : ""}
                      &gt;
                    </Badge>
                  </div>
                  <span className="font-mono text-muted-foreground">
                    {paddedGridVariant === "seamless"
                      ? "Grid floats inside container padding with its own --border-width outer frame & radius"
                      : "Gapped cards breathe inside container padding using active Theme framing"}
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
                marks={paddedGridVariant === "seamless" && paddedGridMarks}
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
                      <span className="mb-1 w-fit rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                        Cell 1 · &lt;Card&gt; inside padded BentoGrid
                      </span>
                    )}
                    <CardTitle>Outer Grid Border</CardTitle>
                    <CardDescription>
                      Because <code className="font-mono text-xs">flush</code>{" "}
                      is off, the grid keeps breathing room from the section
                      rails and draws its own outer frame.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    <Badge variant="secondary">frame=&quot;open&quot;</Badge>
                    <Badge variant="outline">Container padding intact</Badge>
                  </CardContent>
                </Card>

                <Card className="min-w-0">
                  <CardHeader>
                    {showAnatomyTags && (
                      <span className="mb-1 w-fit rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                        Cell 2 · &lt;Card&gt; (tracks Theme Framing in gapped)
                      </span>
                    )}
                    <CardTitle>Seamless vs Gapped</CardTitle>
                    <CardDescription>
                      Switch to <strong>Gapped</strong> above to watch every
                      untouched{" "}
                      <code className="font-mono text-xs">&lt;Card&gt;</code>{" "}
                      immediately regain its active Theme Container Framing,
                      radius, and elevation.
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
                      <span className="w-fit rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                        Cell 3 · &lt;div&gt; + &lt;Well&gt; inside padded
                        BentoGrid
                      </span>
                    )}
                    <h3 className="text-sm font-medium">
                      Clear Separation of Concerns
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      No double border here either: the section&apos;s outer
                      rails are separated by intentional editorial gutters
                      (--frame-section-px), not colliding borders.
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
