"use client"

// Shared Layer 2 Design Axis and Layer 3 precision override control primitives
// for the 4-panel Themer UI.
//
// Contract:
// - Every Layer 2 control writes through `EditorStore.setDesignAxis`, which
//   clears dependent Layer 3 overrides in the same commit (`EXPERT_OVERRIDE_DEPS`).
// - Every Layer 3 control displays a `Derived` or `Override` badge and, when
//   overridden, a 1-click Reset button (`resetExpertOverride`).
// - Numeric/length controls keep preset chips and `SliderWithInput` strictly
//   bidirectionally synced.
// - Inline Component Family chips display active override counts and open the
//   Contextual Drawer (`openFamilyDrawer`) without widening the sidebar.

import * as React from "react"
import { SlidersHorizontal } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"
import {
  selectDesignAxes,
  selectExpertOverrides,
  selectFamilyOverrides,
} from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type {
  ComponentFamilyId,
  ContinuousOverrideKey,
  DesignAxisKey,
  ResolvedSurfacePhysics,
  ThemeDesignAxes,
} from "../../types"
import { CONTINUOUS_OVERRIDE_BOUNDS } from "../../types/design-axes"
import { resolveEffectivePhysics } from "../../utils/derive-surface"
import { parseLength } from "../../utils/length"
import { singleToggleProps } from "../../utils/single-toggle"
import { SliderWithInput } from "../editor/slider-with-input"

export interface ChipOption<T extends string> {
  readonly value: T
  readonly label: string
}

type GridCols = 2 | 3 | 4 | "wrap"

const SHORT_FAMILY_LABELS: Readonly<Record<ComponentFamilyId, string>> = {
  cards: "Cards",
  buttons: "Buttons",
  fields: "Fields",
  overlays: "Overlays",
  navigation: "Nav",
  shell: "Shell",
  data: "Data",
  badges: "Badges",
  feedback: "Feedback",
  conversation: "AI",
}

interface AxisChipGroupProps<K extends DesignAxisKey> {
  axis: K
  label: string
  hint?: string
  options: readonly ChipOption<ThemeDesignAxes[K]>[]
  cols?: GridCols
}

/** Layer 2 Design Axis single-select chip group. */
export function AxisChipGroup<K extends DesignAxisKey>({
  axis,
  label,
  hint,
  options,
  cols = 3,
}: AxisChipGroupProps<K>) {
  const value = useEditorStore((state) => state.themeState.axes[axis])
  const setDesignAxis = useEditorStore((state) => state.setDesignAxis)

  const guard = React.useCallback(
    (candidate: unknown): candidate is ThemeDesignAxes[K] =>
      typeof candidate === "string" &&
      options.some((option) => option.value === candidate),
    [options]
  )

  const handleChange = React.useCallback(
    (next: ThemeDesignAxes[K]) => setDesignAxis(axis, next),
    [axis, setDesignAxis]
  )

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground">{label}</span>
        {hint ? (
          <span className="text-2xs text-muted-foreground">{hint}</span>
        ) : null}
      </div>
      <ToggleGroup
        aria-label={label}
        variant="outline"
        size="sm"
        spacing={1}
        className={cn(
          cols === 2 && "grid w-full grid-cols-2",
          cols === 3 && "grid w-full grid-cols-3",
          cols === 4 && "grid w-full grid-cols-4",
          cols === "wrap" && "flex w-full flex-wrap"
        )}
        {...singleToggleProps({
          value,
          guard,
          onValueChange: handleChange,
        })}
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            className="min-w-0 flex-1 px-2"
          >
            <span className="truncate text-xs">{option.label}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

interface OverrideRowHeaderProps {
  label: string
  isOverridden: boolean
  onReset: () => void
  meta?: string
}

/** Header row for any Layer 3 precision control: label + Derived/Override badge + 1-click Reset. */
export function OverrideRowHeader({
  label,
  isOverridden,
  onReset,
  meta,
}: OverrideRowHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <div className="flex items-center gap-1.5">
        {meta ? (
          <span className="text-2xs text-muted-foreground tabular-nums">
            {meta}
          </span>
        ) : null}
        <Badge variant={isOverridden ? "default" : "secondary"}>
          {isOverridden ? "Override" : "Derived"}
        </Badge>
        {isOverridden ? (
          <Button
            variant="link"
            size="xs"
            aria-label={`Reset ${label}`}
            onClick={onReset}
          >
            Reset
          </Button>
        ) : null}
      </div>
    </div>
  )
}

type DiscreteEnumOverrideKey = Exclude<
  keyof ResolvedSurfacePhysics,
  "borderWidth" | "framePad"
>

interface OverrideChipGroupProps<K extends DiscreteEnumOverrideKey> {
  overrideKey: K
  label: string
  options: readonly ChipOption<ResolvedSurfacePhysics[K]>[]
  cols?: GridCols
}

/** Layer 3 discrete surface-physics override control with Derived/Override badge and 1-click Reset. */
export function OverrideChipGroup<K extends DiscreteEnumOverrideKey>({
  overrideKey,
  label,
  options,
  cols = 2,
}: OverrideChipGroupProps<K>) {
  const axes = useEditorStore(selectDesignAxes)
  const overrides = useEditorStore(selectExpertOverrides)
  const setExpertOverride = useEditorStore((state) => state.setExpertOverride)
  const resetExpertOverride = useEditorStore(
    (state) => state.resetExpertOverride
  )

  const resolvedValue = resolveEffectivePhysics(axes, overrides)[overrideKey]
  const isOverridden = Object.hasOwn(overrides, overrideKey)

  const guard = React.useCallback(
    (candidate: unknown): candidate is ResolvedSurfacePhysics[K] =>
      typeof candidate === "string" &&
      options.some((option) => option.value === candidate),
    [options]
  )

  const handleChange = React.useCallback(
    (next: ResolvedSurfacePhysics[K]) => setExpertOverride(overrideKey, next),
    [overrideKey, setExpertOverride]
  )

  const handleReset = React.useCallback(
    () => resetExpertOverride(overrideKey),
    [overrideKey, resetExpertOverride]
  )

  return (
    <div className="flex flex-col gap-1.5">
      <OverrideRowHeader
        label={label}
        isOverridden={isOverridden}
        onReset={handleReset}
      />
      <ToggleGroup
        aria-label={label}
        variant="outline"
        size="sm"
        spacing={1}
        className={cn(
          cols === 2 && "grid w-full grid-cols-2",
          cols === 3 && "grid w-full grid-cols-3",
          cols === 4 && "grid w-full grid-cols-4",
          cols === "wrap" && "flex w-full flex-wrap"
        )}
        {...singleToggleProps({
          value: resolvedValue,
          guard,
          onValueChange: handleChange,
        })}
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            className="min-w-0 flex-1 px-2"
          >
            <span className="truncate text-xs">{option.label}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

interface OverrideLengthControlProps {
  overrideKey: "borderWidth" | "framePad"
  label: string
  presets: readonly string[]
  min: number
  max: number
  step: number
}

/**
 * Layer 3 CSS-length override (`borderWidth`, `framePad`) with bidirectionally
 * synced preset chips and continuous slider, plus Derived/Override badge & Reset.
 */
export function OverrideLengthControl({
  overrideKey,
  label,
  presets,
  min,
  max,
  step,
}: OverrideLengthControlProps) {
  const axes = useEditorStore(selectDesignAxes)
  const overrides = useEditorStore(selectExpertOverrides)
  const setExpertOverride = useEditorStore((state) => state.setExpertOverride)
  const resetExpertOverride = useEditorStore(
    (state) => state.resetExpertOverride
  )

  const resolvedValue = resolveEffectivePhysics(axes, overrides)[overrideKey]
  const isOverridden = Object.hasOwn(overrides, overrideKey)
  const numericValue = parseLength(resolvedValue, "px", 0)
  const activePreset = presets.find(
    (preset) => Math.abs(parseLength(preset, "px", -1) - numericValue) < 0.001
  )

  const isPreset = React.useCallback(
    (candidate: unknown): candidate is string =>
      typeof candidate === "string" && presets.includes(candidate),
    [presets]
  )

  const handlePresetChange = React.useCallback(
    (next: string) => setExpertOverride(overrideKey, next),
    [overrideKey, setExpertOverride]
  )

  const handleSliderChange = React.useCallback(
    (next: number) => setExpertOverride(overrideKey, `${next}px`),
    [overrideKey, setExpertOverride]
  )

  const handleReset = React.useCallback(
    () => resetExpertOverride(overrideKey),
    [overrideKey, resetExpertOverride]
  )

  return (
    <div className="flex flex-col gap-2">
      <OverrideRowHeader
        label={label}
        isOverridden={isOverridden}
        onReset={handleReset}
      />
      <ToggleGroup
        aria-label={`${label} presets`}
        variant="outline"
        size="sm"
        spacing={1}
        className="flex w-full flex-wrap"
        {...singleToggleProps({
          value: activePreset,
          guard: isPreset,
          onValueChange: handlePresetChange,
        })}
      >
        {presets.map((preset) => (
          <ToggleGroupItem key={preset} value={preset} className="px-2">
            <span className="text-xs tabular-nums">{preset}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <SliderWithInput
        label={label}
        value={numericValue}
        onChange={handleSliderChange}
        min={min}
        max={max}
        step={step}
        unit="px"
      />
    </div>
  )
}

interface OverrideNumericControlProps {
  overrideKey: ContinuousOverrideKey
  label: string
  defaultValue: number
  step: number
  unit: string
  presets?: readonly number[]
}

/**
 * Layer 3 continuous numeric override (from `CONTINUOUS_OVERRIDE_BOUNDS`) with
 * optional bidirectionally synced chips, slider, Derived/Override badge & Reset.
 */
export function OverrideNumericControl({
  overrideKey,
  label,
  defaultValue,
  step,
  unit,
  presets,
}: OverrideNumericControlProps) {
  const overrides = useEditorStore(selectExpertOverrides)
  const setExpertOverride = useEditorStore((state) => state.setExpertOverride)
  const resetExpertOverride = useEditorStore(
    (state) => state.resetExpertOverride
  )

  const [min, max] = CONTINUOUS_OVERRIDE_BOUNDS[overrideKey]
  const rawValue = overrides[overrideKey]
  const isOverridden = rawValue !== undefined
  const value = rawValue ?? defaultValue

  const presetStrings = React.useMemo(
    () => (presets ? presets.map(String) : []),
    [presets]
  )
  const activePreset = presets?.find(
    (preset) => Math.abs(preset - value) < 0.01
  )

  const isPreset = React.useCallback(
    (candidate: unknown): candidate is string =>
      typeof candidate === "string" && presetStrings.includes(candidate),
    [presetStrings]
  )

  const handlePresetChange = React.useCallback(
    (next: string) => {
      const parsed = Number(next)
      if (Number.isFinite(parsed)) setExpertOverride(overrideKey, parsed)
    },
    [overrideKey, setExpertOverride]
  )

  const handleSliderChange = React.useCallback(
    (next: number) => setExpertOverride(overrideKey, next),
    [overrideKey, setExpertOverride]
  )

  const handleReset = React.useCallback(
    () => resetExpertOverride(overrideKey),
    [overrideKey, resetExpertOverride]
  )

  return (
    <div className="flex flex-col gap-2">
      <OverrideRowHeader
        label={label}
        isOverridden={isOverridden}
        onReset={handleReset}
      />
      {presets && presets.length > 0 ? (
        <ToggleGroup
          aria-label={`${label} presets`}
          variant="outline"
          size="sm"
          spacing={1}
          className="flex w-full flex-wrap"
          {...singleToggleProps({
            value:
              activePreset !== undefined ? String(activePreset) : undefined,
            guard: isPreset,
            onValueChange: handlePresetChange,
          })}
        >
          {presets.map((preset) => (
            <ToggleGroupItem
              key={preset}
              value={String(preset)}
              className="px-2"
            >
              <span className="text-xs tabular-nums">
                {preset}
                {unit}
              </span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}
      <SliderWithInput
        label={label}
        value={value}
        onChange={handleSliderChange}
        min={min}
        max={max}
        step={step}
        unit={unit}
      />
    </div>
  )
}

interface InlineFamilyChipsProps {
  families: readonly ComponentFamilyId[]
  label?: string
}

/**
 * Contextual inline `"Override per family…"` chip strip that opens the
 * single-list Contextual Drawer for any listed Component Family.
 */
export function InlineFamilyChips({
  families,
  label = "Override per family",
}: InlineFamilyChipsProps) {
  const familyOverrides = useEditorStore(selectFamilyOverrides)
  const openFamilyDrawer = useThemerUIStore((state) => state.openFamilyDrawer)

  return (
    <div className="flex flex-col gap-1.5 pt-0.5">
      <span className="text-2xs font-medium text-muted-foreground">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-1">
        {families.map((familyId) => {
          const entry = familyOverrides[familyId]
          const count = entry ? Object.keys(entry).length : 0
          return (
            <Button
              key={familyId}
              variant={count > 0 ? "secondary" : "outline"}
              size="xs"
              data-testid={`themer-family-chip-${familyId}`}
              onClick={() => openFamilyDrawer(familyId)}
            >
              <SlidersHorizontal data-icon="inline-start" aria-hidden />
              <span>{SHORT_FAMILY_LABELS[familyId]}</span>
              {count > 0 ? (
                <span className="tabular-nums">· {count}</span>
              ) : null}
            </Button>
          )
        })}
      </div>
    </div>
  )
}
