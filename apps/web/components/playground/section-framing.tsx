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
import { Well } from "@/components/primitives/well"
import { isCanvasGridMode } from "@/lib/canvas-layout"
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

export function SectionFraming({ filter }: { filter: PlaygroundFilterResult }) {
  const [composerComposition, setComposerComposition] =
    useState<FrameComposition>(FRAMING_PRESET_RECIPES.unified)
  const {
    gridVariant,
    setGridVariant,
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
        <PlaygroundSection
          id="sec-bento-grid"
          eyebrow="Architecture 04 · Structural Primitives"
          title="BentoGrid & Structural Primitives"
          description="Switch between shared hairline cells and spaced cards, and toggle corner registration marks on seamless grids."
          tone="muted"
          headerAction={
            <div
              data-testid="bento-grid-controls"
              className="flex flex-wrap items-center gap-4"
            >
              <ToggleGroup
                aria-label="BentoGrid layout variant"
                variant="outline"
                size="sm"
                spacing={1}
                value={[gridVariant]}
                onValueChange={(next) => {
                  const picked = next[0]
                  if (isCanvasGridMode(picked)) {
                    setGridVariant(picked)
                  }
                }}
              >
                <ToggleGroupItem value="seamless">Seamless</ToggleGroupItem>
                <ToggleGroupItem value="gapped">Gapped</ToggleGroupItem>
              </ToggleGroup>

              <div className="flex items-center gap-2">
                <Switch
                  id="bento-corner-marks"
                  size="sm"
                  checked={gridMarks}
                  disabled={gridVariant === "gapped"}
                  onCheckedChange={(checked) => setGridMarks(checked)}
                />
                <Label htmlFor="bento-corner-marks">Corner marks</Label>
              </div>
            </div>
          }
        >
          <BentoGrid
            variant={gridVariant}
            marks={gridVariant === "seamless" && gridMarks}
            className={cn(
              resolveCols(
                "grid-cols-[minmax(0,1fr)] md:grid-cols-2 xl:grid-cols-3"
              ),
              gridVariant === "gapped" && gridGapClass
            )}
          >
            <div className="flex min-w-0 flex-col gap-4 bg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">Recessed Well</h3>
                <Badge variant="outline">Local Primitive</Badge>
              </div>
              <Well>
                <p className="text-sm font-medium">Sunken Telemetry Cavity</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Creates a recessed surface plane inside a raised card while
                  adapting its hairline and contrast automatically in both light
                  and dark Color modes.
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
            </div>

            <div className="flex min-w-0 flex-col gap-4 bg-card p-5">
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
                        directly in CSS while preserving crisp sharp corners at
                        zero radius.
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
            </div>

            <div className="flex min-w-0 flex-col justify-center bg-card p-5 md:col-span-2 xl:col-span-1">
              <ComponentSlot slug="empty" filter={filter}>
                <Empty>
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <LayersIcon />
                    </EmptyMedia>
                    <EmptyTitle>No Scoped Overrides Active</EmptyTitle>
                    <EmptyDescription>
                      All Component Families and individual components inherit
                      your active global Theme cleanly until you add a scoped
                      override.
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
          </BentoGrid>
        </PlaygroundSection>
      )}
    </>
  )
}
