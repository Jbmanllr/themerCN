"use client"

import {
  ChevronDownIcon,
  ChevronUpIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import {
  ENVELOPE_COMPATIBLE_CAPS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  FRAMING_PRESET_RECIPES,
  coerceFrameComposition,
  formatFrameTuple,
  type FrameCap,
  type FrameComposition,
} from "@/components/primitives/frame-props"
import {
  CANVAS_GRID_COLUMN_OPTIONS,
  CANVAS_GRID_GAP_OPTIONS,
  CANVAS_WIDTH_OPTIONS,
  isCanvasGridColumns,
  isCanvasGridGap,
  isCanvasGridMode,
  isCanvasWidthOption,
  isSectionSizeOption,
} from "@/lib/canvas-layout"
import { CONTAINER_FRAMINGS } from "@/lib/design-system"
import {
  FRAME_CAP_BY_ID,
  FRAME_ENVELOPE_BY_ID,
  getLegalCompositionIndex,
  isCatalogFrameCap,
  isCatalogFrameEnvelope,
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

export interface CustomSectionFramingPanelProps {
  readonly composition: FrameComposition
  readonly onCompositionChange: (next: FrameComposition) => void
}

/**
 * Expandable 5x7 custom section framing composer controlling Envelope,
 * Header Cap, and Footer Cap across all 50 legal tuples for every page `<Section>`.
 */
export function CustomSectionFramingPanel({
  composition,
  onCompositionChange,
}: CustomSectionFramingPanelProps) {
  const compatibleCaps: readonly FrameCap[] =
    ENVELOPE_COMPATIBLE_CAPS[composition.envelope]
  const tuple = formatFrameTuple(composition)
  const legalIndex = getLegalCompositionIndex(composition)

  return (
    <div
      id="canvas-studio-custom-framing"
      data-testid="canvas-studio-custom-framing"
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-muted/40 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-foreground">
            Custom 5×7 Section Tuple
          </span>
          <code
            data-testid="canvas-studio-custom-tuple"
            className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-xs text-foreground"
          >
            {tuple}
          </code>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          Tuple #{legalIndex} of 50 · {compatibleCaps.length} /{" "}
          {FRAME_CAPS.length} compatible caps
        </span>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Envelope
          </span>
          <ToggleGroup
            aria-label="Custom section envelope"
            variant="outline"
            size="sm"
            spacing={1}
            className="flex max-w-full flex-wrap"
            value={[composition.envelope]}
            onValueChange={(next) => {
              const picked = next[0]
              if (isCatalogFrameEnvelope(picked)) {
                onCompositionChange(
                  coerceFrameComposition({
                    envelope: picked,
                    header: composition.header,
                    footer: composition.footer,
                  })
                )
              }
            }}
          >
            {FRAME_ENVELOPES.map((envelope) => (
              <ToggleGroupItem key={envelope} value={envelope}>
                {FRAME_ENVELOPE_BY_ID[envelope].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Header Cap
          </span>
          <ToggleGroup
            aria-label="Custom section header cap"
            variant="outline"
            size="sm"
            spacing={1}
            className="flex max-w-full flex-wrap"
            value={[composition.header]}
            onValueChange={(next) => {
              const picked = next[0]
              if (isCatalogFrameCap(picked)) {
                onCompositionChange(
                  coerceFrameComposition({
                    envelope: composition.envelope,
                    header: picked,
                    footer: composition.footer,
                  })
                )
              }
            }}
          >
            {FRAME_CAPS.map((cap) => (
              <ToggleGroupItem
                key={cap}
                value={cap}
                disabled={!compatibleCaps.includes(cap)}
              >
                {FRAME_CAP_BY_ID[cap].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Footer Cap
          </span>
          <ToggleGroup
            aria-label="Custom section footer cap"
            variant="outline"
            size="sm"
            spacing={1}
            className="flex max-w-full flex-wrap"
            value={[composition.footer]}
            onValueChange={(next) => {
              const picked = next[0]
              if (isCatalogFrameCap(picked)) {
                onCompositionChange(
                  coerceFrameComposition({
                    envelope: composition.envelope,
                    header: composition.header,
                    footer: picked,
                  })
                )
              }
            }}
          >
            {FRAME_CAPS.map((cap) => (
              <ToggleGroupItem
                key={cap}
                value={cap}
                disabled={!compatibleCaps.includes(cap)}
              >
                {FRAME_CAP_BY_ID[cap].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>
    </div>
  )
}

/**
 * Full-width interactive Section & Grid Control Studio driving live Section
 * Framing (8 recipes + 5x7 tuple composer), Section Size, Grid Mode & Corner
 * Marks, Grid Spacing, Columns, and Canvas Width across the entire Playground.
 */
export function CanvasStudioBar() {
  const {
    sectionFraming,
    sectionSize,
    gridVariant,
    gridMarks,
    gridGap,
    gridCols,
    canvasWidth,
    isCustomized,
    setSectionFraming,
    setSectionSize,
    setGridVariant,
    setGridMarks,
    setGridGap,
    setGridCols,
    setCanvasWidth,
    resetCanvasLayout,
  } = useCanvasLayout()
  const theme = useLiveDocumentTheme()
  const [customOpen, setCustomOpen] = useState(false)

  const activeComposition: FrameComposition =
    sectionFraming === "global"
      ? coerceFrameComposition(theme.framingTuple)
      : sectionFraming
  const matchedRecipe =
    sectionFraming === "global"
      ? "global"
      : matchCanonicalRecipe(sectionFraming)
  const effectiveTuple =
    sectionFraming === "global"
      ? theme.framing
      : formatFrameTuple(sectionFraming)
  const modeBadgeLabel =
    sectionFraming === "global"
      ? "Inheriting global"
      : matchedRecipe !== null
        ? `Recipe: ${matchedRecipe}`
        : "Custom tuple"

  return (
    <div
      role="region"
      aria-label="Section and grid layout controls"
      data-testid="canvas-studio-bar"
      className="flex max-w-full min-w-0 flex-col gap-3.5 rounded-2xl border border-border bg-card/95 p-4 backdrop-blur-sm"
    >
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <SlidersHorizontalIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <span className="font-heading text-sm font-medium text-foreground">
            Section &amp; Grid Studio
          </span>
          <Badge variant="outline">{modeBadgeLabel}</Badge>
          <code
            data-testid="canvas-studio-framing-tuple"
            className="max-w-full truncate rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs text-foreground"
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

      {/* Row 1: Section Framing + Custom 5x7 toggle */}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Section Framing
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
          aria-label="Page section framing"
          variant="outline"
          size="sm"
          spacing={1}
          className="flex max-w-full flex-wrap"
          value={matchedRecipe !== null ? [matchedRecipe] : []}
          onValueChange={(next) => {
            const picked = next[0]
            if (picked === "global") {
              setSectionFraming("global")
            } else if (isContainerFramingRecipeId(picked)) {
              setSectionFraming(FRAMING_PRESET_RECIPES[picked])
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

      {customOpen && (
        <CustomSectionFramingPanel
          composition={activeComposition}
          onCompositionChange={setSectionFraming}
        />
      )}

      <Separator />

      {/* Row 2: Section Size, Grid Mode & Marks, Grid Spacing, Columns, Canvas Width */}
      <div className="flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Section Size
          </span>
          <ToggleGroup
            aria-label="Section spacing density"
            variant="outline"
            size="sm"
            spacing={0}
            value={[sectionSize]}
            onValueChange={(next) => {
              const picked = next[0]
              if (isSectionSizeOption(picked)) {
                setSectionSize(picked)
              }
            }}
          >
            <ToggleGroupItem value="default">Default</ToggleGroupItem>
            <ToggleGroupItem value="sm">Compact</ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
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
                id="studio-grid-marks"
                size="sm"
                checked={gridMarks}
                disabled={gridVariant !== "seamless"}
                onCheckedChange={setGridMarks}
              />
              <Label htmlFor="studio-grid-marks">Corner marks</Label>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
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
          <span className="text-xs font-medium text-muted-foreground">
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

        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Width
          </span>
          <ToggleGroup
            aria-label="Page canvas width"
            variant="outline"
            size="sm"
            spacing={0}
            value={[canvasWidth]}
            onValueChange={(next) => {
              const picked = next[0]
              if (isCanvasWidthOption(picked)) {
                setCanvasWidth(picked)
              }
            }}
          >
            {CANVAS_WIDTH_OPTIONS.map((option) => (
              <ToggleGroupItem key={option.value} value={option.value}>
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>
    </div>
  )
}
