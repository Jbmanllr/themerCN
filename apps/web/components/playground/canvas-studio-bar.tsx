"use client"

import {
  ChevronDownIcon,
  ChevronUpIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { useId, useState } from "react"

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
import { Section } from "@/components/primitives/section"
import {
  CANVAS_GRID_COLUMN_OPTIONS,
  CANVAS_GRID_EDGES_OPTIONS,
  CANVAS_GRID_GAP_OPTIONS,
  CANVAS_GRID_RULES_OPTIONS,
  CORNER_MARKS_OPTIONS,
  PAGE_RAIL_WIDTH_OPTIONS,
  PAGE_SECTION_RHYTHM_OPTIONS,
  SECTION_GUIDE_OPTIONS,
  isCanvasGridColumns,
  isCanvasGridEdges,
  isCanvasGridGap,
  isCanvasGridRules,
  isCornerMarksOption,
  isPageRailWidthOption,
  isPageSectionRhythmOption,
  isPanelSizeOption,
  isSectionGuideOption,
  pageGuideToProps,
  type CanvasGridGap,
  type PanelSizeOption,
} from "@/lib/canvas-layout"
import {
  CONTAINER_FRAMINGS,
  type ContainerFramingId,
} from "@/lib/design-system"
import {
  getLegalCompositionIndex,
  isContainerFramingRecipeId,
  matchCanonicalRecipe,
} from "@/lib/framing-catalog"
import { useLiveDocumentTheme } from "@/lib/live-theme-attrs"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Switch } from "@workspace/ui/components/switch"

interface SelectOption<T extends string> {
  readonly value: T
  readonly label: string
}

type StudioPanelFramingOption = "global" | ContainerFramingId | "custom"

const PANEL_FRAMING_OPTIONS: readonly SelectOption<
  "global" | ContainerFramingId
>[] = [
  { value: "global", label: "Global" },
  ...CONTAINER_FRAMINGS.map((recipe) => ({
    value: recipe.id,
    label: recipe.label,
  })),
]

const CUSTOM_PANEL_FRAMING_OPTION: SelectOption<"custom"> = {
  value: "custom",
  label: "Custom",
}

const PANEL_SIZE_OPTIONS: readonly SelectOption<PanelSizeOption>[] = [
  { value: "default", label: "Default" },
  { value: "sm", label: "Compact" },
]

const GRID_GAP_SELECT_ITEMS: readonly SelectOption<CanvasGridGap>[] =
  CANVAS_GRID_GAP_OPTIONS.map((option) => ({
    value: option.value,
    label: `${option.label} (${option.token})`,
  }))

interface StudioSelectFieldProps<T extends string> {
  readonly id: string
  readonly label: string
  readonly ariaLabel: string
  readonly value: T
  readonly items: readonly SelectOption<T>[]
  readonly widthClass: string
  readonly disabled?: boolean
  readonly disabledValue?: T
  readonly onValueChange: (value: string | null) => void
}

function StudioSelectField<T extends string>({
  id,
  label,
  ariaLabel,
  value,
  items,
  widthClass,
  disabled = false,
  disabledValue,
  onValueChange,
}: StudioSelectFieldProps<T>) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select
        items={items}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
      >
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
            {items.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                disabled={
                  disabledValue !== undefined && item.value === disabledValue
                }
              >
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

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
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-background p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-foreground">
            Custom 5×7 Panel Tuple
          </span>
          <code
            data-testid="canvas-studio-custom-tuple"
            className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-foreground"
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
 * Full-bleed editorial Page & Container Studio bar aligned to the active
 * `<Page>` subgrid content track via `<Section bare>`. Controls style-agnostic
 * `<Page>` guides (`none`, `ruled`, `rails`, `grid` -> `rails`/`breaks`),
 * orthogonal corner marks (`none`, `extend`, `crosshair`, `brackets`, `crop`,
 * `dots`), page width, and section space independently from Meso `<Panel>`
 * Container Framing (8 recipes + 5x7 tuple composer + panel spacing) and local
 * `<Grid>` geometry (`rules`, `edges`, `marks`, opt-in `exactVertices`,
 * spacing, columns).
 */
export function CanvasStudioBar() {
  const {
    railGuide,
    railMarks,
    railWidth,
    sectionRhythm,
    panelFraming,
    panelSize,
    gridRules,
    gridEdges,
    gridMarks,
    gridExactVertices,
    gridGap,
    gridCols,
    isCustomized,
    setRailGuide,
    setRailMarks,
    setRailWidth,
    setSectionRhythm,
    setPanelFraming,
    setPanelSize,
    setGridRules,
    setGridEdges,
    setGridMarks,
    setGridExactVertices,
    setGridGap,
    setGridCols,
    resetCanvasLayout,
  } = useCanvasLayout()
  const theme = useLiveDocumentTheme()
  const [customOpen, setCustomOpen] = useState(false)
  const idPrefix = useId()

  const activeComposition: FrameComposition =
    panelFraming === "global"
      ? coerceFrameComposition(theme.framingTuple)
      : panelFraming
  const matchedRecipe =
    panelFraming === "global" ? "global" : matchCanonicalRecipe(panelFraming)
  const effectiveTuple =
    panelFraming === "global" ? theme.framing : formatFrameTuple(panelFraming)
  const railGuideLabel = railGuide === "none" ? "open" : railGuide

  const panelFramingValue: StudioPanelFramingOption = matchedRecipe ?? "custom"
  const panelFramingItems: readonly SelectOption<StudioPanelFramingOption>[] =
    matchedRecipe !== null
      ? PANEL_FRAMING_OPTIONS
      : [...PANEL_FRAMING_OPTIONS, CUSTOM_PANEL_FRAMING_OPTION]

  return (
    <Section
      as="section"
      tone="muted"
      space="none"
      bare
      aria-label="Page and container layout controls"
      data-testid="canvas-studio-bar"
      className={
        pageGuideToProps(railGuide).breaks
          ? "border-t border-border"
          : "border-y border-border"
      }
    >
      <div className="flex min-w-0 flex-col gap-4 py-5">
        {/* Header strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontalIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
              <span className="font-heading text-sm font-medium text-foreground">
                Page &amp; Container Studio
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span
                data-testid="canvas-studio-rail-guide"
                className="font-mono"
              >
                rail: {railGuideLabel}
                {railMarks !== "none" ? ` · marks: ${railMarks}` : ""}
              </span>
              <span aria-hidden="true">·</span>
              <code
                data-testid="canvas-studio-framing-tuple"
                className="max-w-full truncate rounded-md bg-background/80 px-2 py-0.5 font-mono text-xs text-foreground"
              >
                {effectiveTuple}
              </code>
            </div>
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

        {/* Row 1: Page & Panels */}
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-8 gap-y-4">
          {/* Page group */}
          <div className="flex min-w-0 flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Page
            </span>
            <div className="flex flex-wrap items-end gap-3">
              <StudioSelectField
                id={`${idPrefix}-rail-guide`}
                label="Page Guide"
                ariaLabel="Playground section rail guide"
                value={railGuide}
                items={SECTION_GUIDE_OPTIONS}
                widthClass="w-28"
                onValueChange={(next) => {
                  if (isSectionGuideOption(next)) {
                    setRailGuide(next)
                  }
                }}
              />
              <StudioSelectField
                id={`${idPrefix}-rail-marks`}
                label="Corner Marks"
                ariaLabel="Page corner marks"
                value={railMarks}
                items={CORNER_MARKS_OPTIONS}
                widthClass="w-32"
                onValueChange={(next) => {
                  if (isCornerMarksOption(next)) {
                    setRailMarks(next)
                  }
                }}
              />
              <StudioSelectField
                id={`${idPrefix}-rail-width`}
                label="Rail Width"
                ariaLabel="Page rail width"
                value={railWidth}
                items={PAGE_RAIL_WIDTH_OPTIONS}
                widthClass="w-28"
                onValueChange={(next) => {
                  if (isPageRailWidthOption(next)) {
                    setRailWidth(next)
                  }
                }}
              />
              <StudioSelectField
                id={`${idPrefix}-section-rhythm`}
                label="Section Space"
                ariaLabel="Page section rhythm"
                value={sectionRhythm}
                items={PAGE_SECTION_RHYTHM_OPTIONS}
                widthClass="w-28"
                onValueChange={(next) => {
                  if (isPageSectionRhythmOption(next)) {
                    setSectionRhythm(next)
                  }
                }}
              />
            </div>
          </div>

          {/* Panels group */}
          <div className="flex min-w-0 flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Panels
            </span>
            <div className="flex flex-wrap items-end gap-3">
              <StudioSelectField
                id={`${idPrefix}-panel-framing`}
                label="Panel Framing"
                ariaLabel="Playground panel framing"
                value={panelFramingValue}
                items={panelFramingItems}
                widthClass="w-36"
                disabledValue={matchedRecipe === null ? "custom" : undefined}
                onValueChange={(next) => {
                  if (next === "global") {
                    setPanelFraming("global")
                  } else if (isContainerFramingRecipeId(next)) {
                    setPanelFraming(FRAMING_PRESET_RECIPES[next])
                  }
                }}
              />
              <StudioSelectField
                id={`${idPrefix}-panel-size`}
                label="Panel Spacing"
                ariaLabel="Panel spacing density"
                value={panelSize}
                items={PANEL_SIZE_OPTIONS}
                widthClass="w-28"
                onValueChange={(next) => {
                  if (isPanelSizeOption(next)) {
                    setPanelSize(next)
                  }
                }}
              />
              <Button
                type="button"
                size="sm"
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
          </div>
        </div>

        {customOpen && (
          <CustomPanelFramingPanel
            composition={activeComposition}
            onCompositionChange={setPanelFraming}
          />
        )}

        {/* Row 2: Grid */}
        <div className="flex min-w-0 flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Grid
          </span>
          <div className="flex min-w-0 flex-wrap items-end gap-3">
            <StudioSelectField
              id={`${idPrefix}-grid-rules`}
              label="Rules"
              ariaLabel="Page grid rules"
              value={gridRules}
              items={CANVAS_GRID_RULES_OPTIONS}
              widthClass="w-44"
              onValueChange={(next) => {
                if (isCanvasGridRules(next)) {
                  setGridRules(next)
                }
              }}
            />
            <StudioSelectField
              id={`${idPrefix}-grid-edges`}
              label="Edges"
              ariaLabel="Page grid edges"
              value={gridEdges}
              items={CANVAS_GRID_EDGES_OPTIONS}
              widthClass="w-32"
              onValueChange={(next) => {
                if (isCanvasGridEdges(next)) {
                  setGridEdges(next)
                }
              }}
            />
            <StudioSelectField
              id={`${idPrefix}-grid-spacing`}
              label="Spacing"
              ariaLabel="Page grid spacing"
              value={gridGap}
              items={GRID_GAP_SELECT_ITEMS}
              widthClass="w-40"
              onValueChange={(next) => {
                if (isCanvasGridGap(next)) {
                  setGridGap(next)
                }
              }}
            />
            <StudioSelectField
              id={`${idPrefix}-grid-cols`}
              label="Columns"
              ariaLabel="Page grid columns"
              value={gridCols}
              items={CANVAS_GRID_COLUMN_OPTIONS}
              widthClass="w-28"
              onValueChange={(next) => {
                if (isCanvasGridColumns(next)) {
                  setGridCols(next)
                }
              }}
            />
            <StudioSelectField
              id={`${idPrefix}-grid-marks`}
              label="Grid Marks"
              ariaLabel="Studio grid marks"
              value={gridMarks}
              items={CORNER_MARKS_OPTIONS}
              widthClass="w-32"
              onValueChange={(next) => {
                if (isCornerMarksOption(next)) {
                  setGridMarks(next)
                }
              }}
            />

            <div className="flex h-8 flex-wrap items-center gap-4 ps-1">
              <div className="flex items-center gap-2">
                <Switch
                  id="studio-grid-exact-vertices"
                  size="sm"
                  checked={gridExactVertices}
                  disabled={gridMarks === "none"}
                  onCheckedChange={setGridExactVertices}
                />
                <Label htmlFor="studio-grid-exact-vertices">
                  Exact vertices
                </Label>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Section>
  )
}
