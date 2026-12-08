"use client"

// Panel 2 — Framing:
// - Level 1 (always visible): Container Framing (8 visual mini-diagram tiles),
//   Control Shape (matched / pill with Textarea 16px cap note), Density
//   (compact / standard / comfortable), plus inline family chips.
// - Level 2 (collapsible): Border Radius (presets + slider + live Law 3
//   concentric inner radius readout), Geometry Precision (Corner Shape,
//   Radius Mode, Border Width, Border Style, Border Opacity, Frame Pad,
//   Outer/Inner Radius & Segmented Gap overrides), and Base Spacing.

import * as React from "react"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { RADIUS_PRESETS, SPACING_PRESETS } from "../../config/constants"
import { defaultLightStyles } from "../../config/defaults"
import { isOneOf } from "../../config/settings"
import {
  selectDesignAxes,
  selectExpertOverrides,
} from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import type {
  BorderStyle,
  ComponentFamilyId,
  ContainerFraming,
  ControlShape,
  CornerShape,
  Density,
  RadiusMode,
} from "../../types"
import { CONTAINER_FRAMINGS } from "../../types/design-axes"
import { resolveEffectivePhysics } from "../../utils/derive-surface"
import { formatCssNumber, parseLength } from "../../utils/length"
import { singleToggleProps } from "../../utils/single-toggle"
import { ControlSection } from "../editor/control-section"
import { PresetSliderControl } from "../editor/preset-slider-control"
import {
  AxisChipGroup,
  InlineFamilyChips,
  OverrideChipGroup,
  OverrideLengthControl,
  OverrideNumericControl,
  type ChipOption,
} from "./axis-controls"

const isContainerFraming = isOneOf(CONTAINER_FRAMINGS)

const CONTROL_SHAPE_OPTIONS: readonly ChipOption<ControlShape>[] = [
  { value: "matched", label: "Matched" },
  { value: "pill", label: "Pill" },
]

const DENSITY_OPTIONS: readonly ChipOption<Density>[] = [
  { value: "compact", label: "Compact" },
  { value: "standard", label: "Standard" },
  { value: "comfortable", label: "Comfortable" },
]

const CORNER_SHAPE_OPTIONS: readonly ChipOption<CornerShape>[] = [
  { value: "round", label: "Round" },
  { value: "squircle", label: "Squircle" },
  { value: "chamfer", label: "Chamfer" },
]

const RADIUS_MODE_OPTIONS: readonly ChipOption<RadiusMode>[] = [
  { value: "concentric", label: "Concentric" },
  { value: "uniform", label: "Uniform" },
]

const BORDER_STYLE_OPTIONS: readonly ChipOption<BorderStyle>[] = [
  { value: "solid", label: "Solid" },
  { value: "hairline-ring", label: "Hairline Ring" },
  { value: "dashed", label: "Dashed" },
]

const BORDER_WIDTH_PRESETS = ["0px", "1px", "1.5px", "2px", "3px"] as const
const FRAME_PAD_PRESETS = ["0px", "4px", "6px", "8px", "12px"] as const

const FRAMING_FAMILIES: readonly ComponentFamilyId[] = [
  "cards",
  "navigation",
  "data",
]
const SHAPE_FAMILIES: readonly ComponentFamilyId[] = [
  "buttons",
  "fields",
  "badges",
]

function FramingGlyph({ framing }: { framing: ContainerFraming }) {
  switch (framing) {
    case "unified":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col justify-between rounded-xs border border-border bg-background p-0.5"
        >
          <span className="h-1 w-4 rounded-xs bg-foreground/40" />
          <span className="h-1.5 w-full rounded-xs bg-muted" />
        </span>
      )
    case "nested":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col justify-between rounded-xs border border-border bg-muted p-0.5"
        >
          <span className="h-1 w-4 rounded-xs bg-foreground/40" />
          <span className="h-2 w-full rounded-xs border border-border bg-background" />
        </span>
      )
    case "segmented":
      return (
        <span aria-hidden className="flex h-5 w-8 flex-col gap-0.5">
          <span className="h-1.5 w-full rounded-xs border border-border bg-background" />
          <span className="h-3 w-full rounded-xs border border-border bg-background" />
        </span>
      )
    case "outboard":
      return (
        <span aria-hidden className="flex h-5 w-8 flex-col gap-0.5">
          <span className="h-1 w-4 rounded-xs bg-foreground/50" />
          <span className="h-3.5 w-full rounded-xs border border-border bg-background" />
        </span>
      )
    case "detached":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col justify-between rounded-xs border border-border bg-background p-0.5"
        >
          <span className="h-1 w-5 rounded-xs bg-foreground/40" />
          <span className="h-1.5 w-full rounded-xs bg-muted" />
        </span>
      )
    case "open":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col justify-between border-t border-b border-border py-0.5"
        >
          <span className="h-1 w-4 rounded-xs bg-foreground/40" />
          <span className="h-1.5 w-full rounded-xs bg-muted" />
        </span>
      )
    case "sleeve":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col overflow-hidden rounded-xs border border-border bg-background"
        >
          <span className="h-1.5 w-full bg-muted" />
          <span className="flex-1 bg-background" />
        </span>
      )
    case "immersive":
      return (
        <span
          aria-hidden
          className="relative flex h-5 w-8 items-end overflow-hidden rounded-xs border border-border bg-primary/20 p-0.5"
        >
          <span className="h-1.5 w-5 rounded-xs bg-background" />
        </span>
      )
  }
}

function ContainerFramingPicker() {
  const framing = useEditorStore((state) => state.themeState.axes.framing)
  const setDesignAxis = useEditorStore((state) => state.setDesignAxis)

  const handleChange = React.useCallback(
    (next: ContainerFraming) => setDesignAxis("framing", next),
    [setDesignAxis]
  )

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground">
          Container Framing
        </span>
        <span className="text-2xs text-muted-foreground capitalize">
          {framing}
        </span>
      </div>
      <ToggleGroup
        aria-label="Container Framing"
        variant="outline"
        size="lg"
        spacing={1}
        className="grid w-full grid-cols-4"
        {...singleToggleProps({
          value: framing,
          guard: isContainerFraming,
          onValueChange: handleChange,
        })}
      >
        {CONTAINER_FRAMINGS.map((option) => (
          <ToggleGroupItem
            key={option}
            value={option}
            className="flex flex-col gap-0.5 px-1 py-1"
          >
            <FramingGlyph framing={option} />
            <span className="text-2xs leading-none capitalize">{option}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

function RadiusPreviewWithConcentricReadout({ radius }: { radius: string }) {
  const axes = useEditorStore(selectDesignAxes)
  const overrides = useEditorStore(selectExpertOverrides)
  const physics = resolveEffectivePhysics(axes, overrides)

  const outerPx =
    overrides.radiusOuterPx ??
    parseLength(radius || defaultLightStyles.radius, "px", 10)
  const padPx = parseLength(physics.framePad, "px", 6)
  const borderPx = parseLength(physics.borderWidth, "px", 1)
  const innerPx =
    overrides.radiusInnerPx ??
    (outerPx <= 0
      ? 0
      : physics.radiusMode === "uniform"
        ? outerPx
        : Math.max(0, outerPx - padPx - borderPx))

  return (
    <div className="flex flex-col gap-2 pt-2">
      <div className="grid grid-cols-4 gap-2">
        <div
          className="h-10 w-full rounded-(length:--preview-radius) bg-primary"
          style={{ "--preview-radius": radius } as React.CSSProperties}
        />
        <div
          className="h-10 w-full rounded-(length:--preview-radius) border-2 border-primary"
          style={{ "--preview-radius": radius } as React.CSSProperties}
        />
        <div
          className="h-10 w-full rounded-(length:--preview-radius) bg-secondary"
          style={
            {
              "--preview-radius": `calc(${radius} - 2px)`,
            } as React.CSSProperties
          }
        />
        <div
          className="h-10 w-full rounded-(length:--preview-radius) bg-muted"
          style={
            {
              "--preview-radius": `calc(${radius} + 4px)`,
            } as React.CSSProperties
          }
        />
      </div>
      <div className="text-2xs flex items-center justify-between rounded-md border bg-muted/50 px-2.5 py-1.5 text-muted-foreground tabular-nums">
        <span>Outer radius: {formatCssNumber(outerPx, 1)}px</span>
        <span>
          Inner radius ({physics.radiusMode}): {formatCssNumber(innerPx, 1)}px
        </span>
      </div>
    </div>
  )
}

function renderRadiusPreview(radius: string) {
  return <RadiusPreviewWithConcentricReadout radius={radius} />
}

export function FramingPanel() {
  const radiusRaw = useEditorStore(
    (state) => state.themeState.styles[state.themeState.currentMode].radius
  )
  const axes = useEditorStore(selectDesignAxes)
  const overrides = useEditorStore(selectExpertOverrides)
  const physics = resolveEffectivePhysics(axes, overrides)

  const defaultOuterPx = Math.min(
    64,
    Math.round(parseLength(radiusRaw || defaultLightStyles.radius, "px", 10))
  )
  const defaultPadPx = parseLength(physics.framePad, "px", 6)
  const defaultBorderPx = parseLength(physics.borderWidth, "px", 1)
  const defaultInnerPx = Math.max(
    0,
    Math.round(defaultOuterPx - defaultPadPx - defaultBorderPx)
  )
  const defaultSegGapPx = Math.max(3, Math.round(defaultBorderPx * 2 + 1))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <ContainerFramingPicker />
        <InlineFamilyChips families={FRAMING_FAMILIES} />
        <AxisChipGroup
          axis="controlShape"
          label="Control Shape"
          hint="Textarea capped at 16px"
          options={CONTROL_SHAPE_OPTIONS}
          cols={2}
        />
        <AxisChipGroup
          axis="density"
          label="Density"
          options={DENSITY_OPTIONS}
          cols={3}
        />
        <InlineFamilyChips families={SHAPE_FAMILIES} />
      </div>

      <div className="flex flex-col">
        <ControlSection
          id="framing-radius"
          title="Border Radius"
          description="Corner rounding & concentric inner radius"
        >
          <PresetSliderControl
            styleKey="radius"
            presets={RADIUS_PRESETS}
            presetsLabel="Radius presets"
            sliderLabel="Custom"
            renderPreview={renderRadiusPreview}
          />
        </ControlSection>

        <ControlSection
          id="framing-geometry"
          title="Geometry Precision"
          description="Corners, borders, frame padding & nested radii"
        >
          <div className="flex flex-col gap-4">
            <OverrideChipGroup
              overrideKey="cornerShape"
              label="Corner Shape"
              options={CORNER_SHAPE_OPTIONS}
              cols={3}
            />
            <OverrideChipGroup
              overrideKey="radiusMode"
              label="Radius Mode"
              options={RADIUS_MODE_OPTIONS}
              cols={2}
            />
            <OverrideLengthControl
              overrideKey="borderWidth"
              label="Border Width"
              presets={BORDER_WIDTH_PRESETS}
              min={0}
              max={4}
              step={0.5}
            />
            <OverrideChipGroup
              overrideKey="borderStyle"
              label="Border Style"
              options={BORDER_STYLE_OPTIONS}
              cols={3}
            />
            <OverrideNumericControl
              overrideKey="borderOpacityPct"
              label="Border Opacity"
              defaultValue={100}
              step={5}
              unit="%"
            />
            <OverrideLengthControl
              overrideKey="framePad"
              label="Frame Pad"
              presets={FRAME_PAD_PRESETS}
              min={0}
              max={24}
              step={1}
            />
            <OverrideNumericControl
              overrideKey="radiusOuterPx"
              label="Outer Radius"
              defaultValue={defaultOuterPx}
              step={1}
              unit="px"
            />
            <OverrideNumericControl
              overrideKey="radiusInnerPx"
              label="Inner Radius"
              defaultValue={defaultInnerPx}
              step={1}
              unit="px"
            />
            <OverrideNumericControl
              overrideKey="segmentedGapPx"
              label="Segmented Gap"
              defaultValue={defaultSegGapPx}
              step={1}
              unit="px"
            />
          </div>
        </ControlSection>

        <ControlSection
          id="framing-spacing"
          title="Base Spacing"
          description="Component spacing scale"
        >
          <PresetSliderControl
            styleKey="spacing"
            presets={SPACING_PRESETS}
            presetsLabel="Spacing presets"
            sliderLabel="Custom"
            presetClassName="capitalize"
          />
        </ControlSection>
      </div>
    </div>
  )
}
