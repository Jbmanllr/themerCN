"use client"

import {
  ChevronDownIcon,
  ChevronUpIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { FramingTupleControls } from "@/components/playground/framing-tuple-controls"
import {
  ENVELOPE_COMPATIBLE_CAPS,
  FRAME_CAPS,
  FRAMING_PRESET_RECIPES,
  coerceFrameComposition,
  formatFrameTuple,
  type FrameCap,
  type FrameComposition,
} from "@/components/primitives/frame-props"
import { Section, SectionContainer } from "@/components/primitives/section"
import {
  CANVAS_GRID_COLUMN_OPTIONS,
  CANVAS_GRID_GAP_OPTIONS,
  PAGE_RAIL_WIDTH_OPTIONS,
  PAGE_SECTION_RHYTHM_OPTIONS,
  SECTION_GUIDE_OPTIONS,
  isCanvasGridColumns,
  isCanvasGridGap,
  isCanvasGridMode,
  isPageRailWidthOption,
  isPageSectionRhythmOption,
  isPanelSizeOption,
  isSectionGuideOption,
} from "@/lib/canvas-layout"
import { CONTAINER_FRAMINGS } from "@/lib/design-system"
import {
  getLegalCompositionIndex,
  isContainerFramingRecipeId,
  matchCanonicalRecipe,
} from "@/lib/framing-catalog"
import { useLiveDocumentTheme } from "@/lib/live-theme-attrs"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import { Separator } from "@workspace/ui/components/separator"
import { Switch } from "@workspace/ui/components/switch"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"

export interface CustomPanelFramingPanelProps {
  readonly composition: FrameComposition
  readonly onCompositionChange: (next: FrameComposition) => void
}

/**
 * Expandable 5x7 custom panel framing composer controlling Envelope,
 * Header Cap, and Footer Cap across all 50 legal tuples for Meso `<Panel>`
 * containers without altering Macro `<Section>` bands.
 */
export function CustomPanelFramingPanel({
  composition,
  onCompositionChange,
}: CustomPanelFramingPanelProps) {
  const compatibleCaps: readonly FrameCap[] =
    ENVELOPE_COMPATIBLE_CAPS[composition.envelope]
  const tuple = formatFrameTuple(composition)
  const legalIndex = getLegalCompositionIndex(composition)

  return (
    <div
      id="canvas-studio-custom-framing"
      data-testid="canvas-studio-custom-framing"
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-background p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-foreground">
            Custom 5×7 Panel Tuple
          </span>
          <code
            data-testid="canvas-studio-custom-tuple"
            className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs text-foreground"
          >
            {tuple}
          </code>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          Tuple #{legalIndex} of 50 · {compatibleCaps.length} /{" "}
          {FRAME_CAPS.length} compatible caps
        </span>
      </div>

      <FramingTupleControls
        composition={composition}
        onCompositionChange={onCompositionChange}
        ariaLabels={{
          envelope: "Custom panel envelope",
          header: "Custom panel header cap",
          footer: "Custom panel footer cap",
        }}
      />
    </div>
  )
}

/**
 * Full-bleed editorial Page & Container Studio ribbon aligned to the active
 * `<SectionRail>` measure. Controls style-agnostic consumer `<SectionRail>`
 * guides (`open`, `rails`, `crosshairs`, `ruled`, rail width, vertical rhythm)
 * independently from Meso `<Panel>` Container Framing (8 recipes + 5x7 tuple
 * composer + panel size) and BentoGrid geometry (including `flush` mode).
 */
export function CanvasStudioBar() {
  const {
    railGuide,
    railWidth,
    sectionRhythm,
    panelFraming,
    panelSize,
    gridVariant,
    gridFlush,
    gridMarks,
    gridGap,
    gridCols,
    isCustomized,
    setRailGuide,
    setRailWidth,
    setSectionRhythm,
    setPanelFraming,
    setPanelSize,
    setGridVariant,
    setGridFlush,
    setGridMarks,
    setGridGap,
    setGridCols,
    resetCanvasLayout,
  } = useCanvasLayout()
  const theme = useLiveDocumentTheme()
  const [customOpen, setCustomOpen] = useState(false)

  const activeComposition: FrameComposition =
    panelFraming === "global"
      ? coerceFrameComposition(theme.framingTuple)
      : panelFraming
  const matchedRecipe =
    panelFraming === "global" ? "global" : matchCanonicalRecipe(panelFraming)
  const effectiveTuple =
    panelFraming === "global" ? theme.framing : formatFrameTuple(panelFraming)
  const railGuideLabel = railGuide === "none" ? "open" : railGuide

  return (
    <Section
      as="section"
      tone="muted"
      rhythm="sm"
      aria-label="Page and container layout controls"
      data-testid="canvas-studio-bar"
      className="border-y border-border"
    >
      <SectionContainer
        size={railWidth}
        container={false}
        className="gap-4 py-5"
      >
        {/* Header strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SlidersHorizontalIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="font-heading text-sm font-medium text-foreground">
              Page &amp; Container Studio
            </span>
            <Badge variant="outline" data-testid="canvas-studio-rail-guide">
              rail: {railGuideLabel}
            </Badge>
            <code
              data-testid="canvas-studio-framing-tuple"
              className="max-w-full truncate rounded-md border border-border bg-background px-2 py-0.5 font-mono text-xs text-foreground"
            >
              {effectiveTuple}
            </code>
          </div>

          <Button
            type="button"
            size="xs"
            variant="ghost"
            data-testid="canvas-studio-reset"
            disabled={!isCustomized}
            onClick={() => {
              resetCanvasLayout()
              setCustomOpen(false)
            }}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Reset
          </Button>
        </div>

        {/* Row 1: Style-agnostic Consumer SectionRail Guides & Rhythm */}
        <div className="flex min-w-0 flex-wrap items-end gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
              Section Guides
            </span>
            <ToggleGroup
              aria-label="Playground section rail guide"
              variant="outline"
              size="sm"
              spacing={0}
              className="flex max-w-full flex-wrap"
              value={[railGuide]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isSectionGuideOption(picked)) {
                  setRailGuide(picked)
                }
              }}
            >
              {SECTION_GUIDE_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
              Rail Width
            </span>
            <ToggleGroup
              aria-label="Page rail width"
              variant="outline"
              size="sm"
              spacing={0}
              value={[railWidth]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isPageRailWidthOption(picked)) {
                  setRailWidth(picked)
                }
              }}
            >
              {PAGE_RAIL_WIDTH_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
              Section Rhythm
            </span>
            <ToggleGroup
              aria-label="Page section rhythm"
              variant="outline"
              size="sm"
              spacing={0}
              value={[sectionRhythm]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isPageSectionRhythmOption(picked)) {
                  setSectionRhythm(picked)
                }
              }}
            >
              {PAGE_SECTION_RHYTHM_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        <Separator />

        {/* Row 2: Meso Panel Framing + Panel Size + Custom 5x7 toggle */}
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-5 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
                Panel Framing (Meso)
              </span>
              <Button
                type="button"
                size="xs"
                variant={customOpen ? "secondary" : "outline"}
                data-testid="canvas-studio-custom-toggle"
                aria-expanded={customOpen}
                aria-controls="canvas-studio-custom-framing"
                onClick={() => setCustomOpen((open) => !open)}
              >
                Custom 5×7
                {customOpen ? (
                  <ChevronUpIcon data-icon="inline-end" />
                ) : (
                  <ChevronDownIcon data-icon="inline-end" />
                )}
              </Button>
            </div>

            <ToggleGroup
              aria-label="Playground panel framing"
              variant="outline"
              size="sm"
              spacing={1}
              className="flex max-w-full flex-wrap"
              value={matchedRecipe !== null ? [matchedRecipe] : []}
              onValueChange={(next) => {
                const picked = next[0]
                if (picked === "global") {
                  setPanelFraming("global")
                } else if (isContainerFramingRecipeId(picked)) {
                  setPanelFraming(FRAMING_PRESET_RECIPES[picked])
                }
              }}
            >
              <ToggleGroupItem value="global">Global</ToggleGroupItem>
              {CONTAINER_FRAMINGS.map((recipe) => (
                <ToggleGroupItem key={recipe.id} value={recipe.id}>
                  {recipe.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
              Panel Size
            </span>
            <ToggleGroup
              aria-label="Panel spacing density"
              variant="outline"
              size="sm"
              spacing={0}
              value={[panelSize]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isPanelSizeOption(picked)) {
                  setPanelSize(picked)
                }
              }}
            >
              <ToggleGroupItem value="default">Default</ToggleGroupItem>
              <ToggleGroupItem value="sm">Compact</ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>

        {customOpen && (
          <CustomPanelFramingPanel
            composition={activeComposition}
            onCompositionChange={setPanelFraming}
          />
        )}

        {/* Row 3: BentoGrid Mode & Marks, Grid Spacing, Columns */}
        <div className="flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
              Grid Mode &amp; Marks
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <ToggleGroup
                aria-label="Page grid layout mode"
                variant="outline"
                size="sm"
                spacing={0}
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
                  id="studio-grid-flush"
                  size="sm"
                  checked={gridFlush}
                  disabled={gridVariant !== "seamless"}
                  onCheckedChange={setGridFlush}
                />
                <Label htmlFor="studio-grid-flush">Flush to rails</Label>
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  id="studio-grid-marks"
                  size="sm"
                  checked={gridMarks && !gridFlush}
                  disabled={gridVariant !== "seamless" || gridFlush}
                  onCheckedChange={setGridMarks}
                />
                <Label htmlFor="studio-grid-marks">Corner marks</Label>
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
              Grid Spacing
            </span>
            <ToggleGroup
              aria-label="Page grid spacing"
              variant="outline"
              size="sm"
              spacing={1}
              className="flex max-w-full flex-wrap"
              value={[gridGap]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isCanvasGridGap(picked)) {
                  setGridGap(picked)
                }
              }}
            >
              {CANVAS_GRID_GAP_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label} ({option.token})
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
              Columns
            </span>
            <ToggleGroup
              aria-label="Page grid columns"
              variant="outline"
              size="sm"
              spacing={0}
              value={[gridCols]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isCanvasGridColumns(picked)) {
                  setGridCols(picked)
                }
              }}
            >
              {CANVAS_GRID_COLUMN_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>
      </SectionContainer>
    </Section>
  )
}
