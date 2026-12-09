"use client"

// Shared 5-domain Design Axis and precision-pin control primitives for the
// 4-panel Themer UI.
//
// Contract:
// - Every domain axis control writes through the corresponding domain action
//   on `EditorStore` (`setColorTransform`, `updateFraming`, `updateFinish`,
//   `setTypographyPairing`, `updateTypography`, `updateInteraction`), preserving
//   author Explicit Pins across recipe switches until explicitly reset.
// - Every precision control displays a `Derived (<Source>)` or `Pinned` badge
//   and, when pinned, a 1-click Reset button.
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
  selectComponentOverrides,
  selectFamilyOverrides,
} from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type {
  ComponentFamilyId,
  ContinuousOverrideKey,
  ContrastLevel,
  ControlShape,
  Density,
  FieldFill,
  Finish,
  Motion,
  NeutralTint,
  OpticalTracking,
  ResolvedSurfacePhysics,
  ThemeState,
  TypographyPairing,
} from "../../types"
import { CONTINUOUS_OVERRIDE_BOUNDS } from "../../types/design-axes"
import {
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
} from "../../types/slot-registry"
import {
  resolveDiscretePhysicsValue,
  resolveLengthPhysicsValue,
  type DiscretePhysicsKey,
} from "../../utils/derive-surface"
import { parseLength } from "../../utils/length"
import { singleToggleProps } from "../../utils/single-toggle"
import { SliderWithInput } from "../editor/slider-with-input"

interface AxisChipMap {
  neutralTint: NeutralTint
  contrastLevel: ContrastLevel
  controlShape: ControlShape
  density: Density
  finish: Finish
  fieldFill: FieldFill
  typographyPairing: TypographyPairing
  opticalTracking: OpticalTracking
  motion: Motion
}

type AxisChipKey = keyof AxisChipMap

interface AxisChipAccessor<K extends AxisChipKey> {
  readonly read: (state: ThemeState) => AxisChipMap[K]
  readonly write: (value: AxisChipMap[K]) => void
}

const AXIS_CHIP_ACCESSORS: {
  readonly [K in AxisChipKey]: AxisChipAccessor<K>
} = {
  neutralTint: {
    read: (state) => state.color.neutralTint,
    write: (value) =>
      useEditorStore.getState().setColorTransform("neutralTint", value),
  },
  contrastLevel: {
    read: (state) => state.color.contrastLevel,
    write: (value) =>
      useEditorStore.getState().setColorTransform("contrastLevel", value),
  },
  controlShape: {
    read: (state) => state.framing.controlShape,
    write: (value) =>
      useEditorStore.getState().updateFraming({ controlShape: value }),
  },
  density: {
    read: (state) => state.framing.density,
    write: (value) =>
      useEditorStore.getState().updateFraming({ density: value }),
  },
  finish: {
    read: (state) => state.finish.profile,
    write: (value) =>
      useEditorStore.getState().updateFinish({ profile: value }),
  },
  fieldFill: {
    read: (state) => state.finish.fieldFill,
    write: (value) =>
      useEditorStore.getState().updateFinish({ fieldFill: value }),
  },
  typographyPairing: {
    read: (state) => state.typography.pairing,
    write: (value) => useEditorStore.getState().setTypographyPairing(value),
  },
  opticalTracking: {
    read: (state) => state.typography.opticalTracking,
    write: (value) =>
      useEditorStore.getState().updateTypography({ opticalTracking: value }),
  },
  motion: {
    read: (state) => state.interaction.motion,
    write: (value) =>
      useEditorStore.getState().updateInteraction({ motion: value }),
  },
}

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

interface AxisChipGroupProps<K extends AxisChipKey> {
  axis: K
  label: string
  hint?: string
  options: readonly ChipOption<AxisChipMap[K]>[]
  cols?: GridCols
}

/** Domain axis single-select chip group. */
export function AxisChipGroup<K extends AxisChipKey>({
  axis,
  label,
  hint,
  options,
  cols = 3,
}: AxisChipGroupProps<K>) {
  const value = useEditorStore((state) =>
    AXIS_CHIP_ACCESSORS[axis].read(state.themeState)
  )

  const guard = React.useCallback(
    (candidate: unknown): candidate is AxisChipMap[K] =>
      typeof candidate === "string" &&
      options.some((option) => option.value === candidate),
    [options]
  )

  const handleChange = React.useCallback(
    (next: AxisChipMap[K]) => AXIS_CHIP_ACCESSORS[axis].write(next),
    [axis]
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
  source?: string
}

/** Header row for any Layer 3 precision control: label + Derived (<Source>)/Pinned badge + 1-click Reset. */
function OverrideRowHeader({
  label,
  isOverridden,
  onReset,
  meta,
  source,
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
          {isOverridden ? "Pinned" : source ? `Derived (${source})` : "Derived"}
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

type DiscreteEnumOverrideKey = DiscretePhysicsKey

interface DiscretePinAccessor<K extends DiscreteEnumOverrideKey> {
  readonly isOverridden: (theme: ThemeState) => boolean
  readonly write: (value: ResolvedSurfacePhysics[K] | undefined) => void
}

const DISCRETE_PIN_ACCESSORS: {
  readonly [K in DiscreteEnumOverrideKey]: DiscretePinAccessor<K>
} = {
  accentChroma: {
    isOverridden: (theme) => theme.color.accentChroma !== "balanced",
    write: (value) =>
      useEditorStore
        .getState()
        .setColorTransform("accentChroma", value ?? "balanced"),
  },
  regionPolarity: {
    isOverridden: (theme) => theme.color.regionPolarity !== "matched",
    write: (value) =>
      useEditorStore.getState().setRegionPolarity(value ?? "matched"),
  },
  typeScale: {
    isOverridden: (theme) => theme.typography.typeScale !== undefined,
    write: (value) =>
      useEditorStore.getState().updateTypography({ typeScale: value }),
  },
  headingWeight: {
    isOverridden: (theme) => theme.typography.headingWeight !== undefined,
    write: (value) =>
      useEditorStore.getState().updateTypography({ headingWeight: value }),
  },
  iconStroke: {
    isOverridden: (theme) => theme.typography.iconStroke !== undefined,
    write: (value) =>
      useEditorStore.getState().updateTypography({ iconStroke: value }),
  },
  cornerShape: {
    isOverridden: (theme) => theme.framing.cornerShape !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFraming({ cornerShape: value }),
  },
  radiusMode: {
    isOverridden: (theme) => theme.framing.radiusMode !== "concentric",
    write: (value) =>
      useEditorStore
        .getState()
        .updateFraming({ radiusMode: value ?? "concentric" }),
  },
  stateResponse: {
    isOverridden: (theme) => theme.interaction.stateResponse !== undefined,
    write: (value) =>
      useEditorStore.getState().updateInteraction({ stateResponse: value }),
  },
  focusRing: {
    isOverridden: (theme) => theme.interaction.focusRing !== undefined,
    write: (value) =>
      useEditorStore.getState().updateInteraction({ focusRing: value }),
  },
  material: {
    isOverridden: (theme) => theme.finish.material !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFinish({ material: value }),
  },
  elevation: {
    isOverridden: (theme) => theme.finish.elevation !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFinish({ elevation: value }),
  },
  darkElevation: {
    isOverridden: (theme) => theme.finish.darkElevation !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFinish({ darkElevation: value }),
  },
  surfaceContour: {
    isOverridden: (theme) => theme.finish.surfaceContour !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFinish({ surfaceContour: value }),
  },
  controlBevel: {
    isOverridden: (theme) => theme.finish.controlBevel !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFinish({ controlBevel: value }),
  },
  specularRim: {
    isOverridden: (theme) => theme.finish.specularRim !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFinish({ specularRim: value }),
  },
  lightAngle: {
    isOverridden: (theme) => theme.finish.lightAngle !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFinish({ lightAngle: value }),
  },
  shadowTint: {
    isOverridden: (theme) => theme.finish.shadowTint !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFinish({ shadowTint: value }),
  },
  borderStyle: {
    isOverridden: (theme) => theme.finish.borderStyle !== undefined,
    write: (value) =>
      useEditorStore.getState().updateFinish({ borderStyle: value }),
  },
}

function readNumericPin(
  theme: ThemeState,
  key: ContinuousOverrideKey
): number | undefined {
  switch (key) {
    case "radiusOuterPx":
      return theme.framing.radiusOuterPx
    case "radiusInnerPx":
      return theme.framing.radiusInnerPx
    case "segmentedGapPx":
      return theme.framing.segmentedGapPx
    case "borderOpacityPct":
      return theme.finish.borderOpacityPct
    case "glassBlurPx":
      return theme.finish.glassBlurPx
    case "elevationStrengthPct":
      return theme.finish.elevationStrengthPct
    case "elevationDepthPx":
      return theme.finish.elevationDepthPx
    case "contourStrengthPct":
      return theme.finish.contourStrengthPct
    case "bevelDepthPct":
      return theme.finish.bevelDepthPct
    case "specularIntensityPct":
      return theme.finish.specularIntensityPct
    case "lightAngleDeg":
      return theme.finish.lightAngleDeg
  }
}

function writeNumericPin(
  key: ContinuousOverrideKey,
  value: number | undefined
): void {
  const store = useEditorStore.getState()
  switch (key) {
    case "radiusOuterPx":
    case "radiusInnerPx":
    case "segmentedGapPx":
      store.updateFraming({ [key]: value })
      return
    default:
      store.updateFinish({ [key]: value })
  }
}

interface OverrideChipGroupProps<K extends DiscreteEnumOverrideKey> {
  overrideKey: K
  label: string
  options: readonly ChipOption<ResolvedSurfacePhysics[K]>[]
  cols?: GridCols
  source?: string
}

/** Discrete surface-physics precision control with Derived (<Source>)/Pinned badge and 1-click Reset. */
export function OverrideChipGroup<K extends DiscreteEnumOverrideKey>({
  overrideKey,
  label,
  options,
  cols = 2,
  source,
}: OverrideChipGroupProps<K>) {
  const resolvedValue = useEditorStore((state) =>
    resolveDiscretePhysicsValue(state.themeState, overrideKey)
  )
  const isOverridden = useEditorStore((state) =>
    DISCRETE_PIN_ACCESSORS[overrideKey].isOverridden(state.themeState)
  )

  const guard = React.useCallback(
    (candidate: unknown): candidate is ResolvedSurfacePhysics[K] =>
      typeof candidate === "string" &&
      options.some((option) => option.value === candidate),
    [options]
  )

  const handleChange = React.useCallback(
    (next: ResolvedSurfacePhysics[K]) =>
      DISCRETE_PIN_ACCESSORS[overrideKey].write(next),
    [overrideKey]
  )

  const handleReset = React.useCallback(
    () => DISCRETE_PIN_ACCESSORS[overrideKey].write(undefined),
    [overrideKey]
  )

  return (
    <div className="flex flex-col gap-1.5">
      <OverrideRowHeader
        label={label}
        isOverridden={isOverridden}
        onReset={handleReset}
        source={source}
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
  source?: string
}

/**
 * Layer 3 CSS-length override (`borderWidth`, `framePad`) with bidirectionally
 * synced preset chips and continuous slider, plus Derived/Pinned badge & Reset.
 */
export function OverrideLengthControl({
  overrideKey,
  label,
  presets,
  min,
  max,
  step,
  source,
}: OverrideLengthControlProps) {
  const resolvedValue = useEditorStore((state) =>
    resolveLengthPhysicsValue(state.themeState, overrideKey)
  )
  const isOverridden = useEditorStore((state) =>
    overrideKey === "framePad"
      ? state.themeState.framing.framePad !== undefined
      : state.themeState.finish.borderWidth !== undefined
  )
  const updateFraming = useEditorStore((state) => state.updateFraming)
  const updateFinish = useEditorStore((state) => state.updateFinish)

  const numericValue = parseLength(resolvedValue, "px", 0)
  const activePreset = presets.find(
    (preset) => Math.abs(parseLength(preset, "px", -1) - numericValue) < 0.001
  )

  const isPreset = React.useCallback(
    (candidate: unknown): candidate is string =>
      typeof candidate === "string" && presets.includes(candidate),
    [presets]
  )

  const writeLength = React.useCallback(
    (next: string | undefined) => {
      if (overrideKey === "framePad") updateFraming({ framePad: next })
      else updateFinish({ borderWidth: next })
    },
    [overrideKey, updateFraming, updateFinish]
  )

  const handlePresetChange = React.useCallback(
    (next: string) => writeLength(next),
    [writeLength]
  )

  const handleSliderChange = React.useCallback(
    (next: number) => writeLength(`${next}px`),
    [writeLength]
  )

  const handleReset = React.useCallback(
    () => writeLength(undefined),
    [writeLength]
  )

  return (
    <div className="flex flex-col gap-2">
      <OverrideRowHeader
        label={label}
        isOverridden={isOverridden}
        onReset={handleReset}
        source={source}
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
  source?: string
}

/**
 * Layer 3 continuous numeric override (from `CONTINUOUS_OVERRIDE_BOUNDS`) with
 * optional bidirectionally synced chips, slider, Derived/Pinned badge & Reset.
 */
export function OverrideNumericControl({
  overrideKey,
  label,
  defaultValue,
  step,
  unit,
  presets,
  source,
}: OverrideNumericControlProps) {
  const rawValue = useEditorStore((state) =>
    readNumericPin(state.themeState, overrideKey)
  )

  const [min, max] = CONTINUOUS_OVERRIDE_BOUNDS[overrideKey]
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
      if (Number.isFinite(parsed)) writeNumericPin(overrideKey, parsed)
    },
    [overrideKey]
  )

  const handleSliderChange = React.useCallback(
    (next: number) => writeNumericPin(overrideKey, next),
    [overrideKey]
  )

  const handleReset = React.useCallback(
    () => writeNumericPin(overrideKey, undefined),
    [overrideKey]
  )

  return (
    <div className="flex flex-col gap-2">
      <OverrideRowHeader
        label={label}
        isOverridden={isOverridden}
        onReset={handleReset}
        source={source}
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
  const componentOverrides = useEditorStore(selectComponentOverrides)
  const openFamilyDrawer = useThemerUIStore((state) => state.openFamilyDrawer)

  return (
    <div className="flex flex-col gap-1.5 pt-0.5">
      <span className="text-2xs font-medium text-muted-foreground">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-1">
        {families.map((familyId) => {
          const entry = familyOverrides[familyId]
          let count = entry ? Object.keys(entry).length : 0
          for (const compId of COMPONENT_OVERRIDE_IDS) {
            if (COMPONENT_OVERRIDE_REGISTRY[compId].family !== familyId) {
              continue
            }
            const compEntry = componentOverrides[compId]
            if (compEntry) count += Object.keys(compEntry).length
          }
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

export type PinBarScope = "framing" | "finish" | "type"

const FINISH_PIN_KEYS = [
  "borderWidth",
  "borderStyle",
  "borderOpacityPct",
  "material",
  "glassBlurPx",
  "elevation",
  "elevationStrengthPct",
  "elevationDepthPx",
  "darkElevation",
  "surfaceContour",
  "contourStrengthPct",
  "controlBevel",
  "bevelDepthPct",
  "specularRim",
  "specularIntensityPct",
  "lightAngle",
  "lightAngleDeg",
  "shadowTint",
] as const

export function countDomainPins(
  themeState: ThemeState,
  scope: PinBarScope
): number {
  let count = 0
  if (scope === "framing") {
    const f = themeState.framing
    if (f.cornerShape !== undefined) count += 1
    if (f.radiusMode !== "concentric") count += 1
    if (f.framePad !== undefined) count += 1
    if (f.radiusOuterPx !== undefined) count += 1
    if (f.radiusInnerPx !== undefined) count += 1
    if (f.segmentedGapPx !== undefined) count += 1
    return count
  }
  if (scope === "finish") {
    const fin = themeState.finish
    for (const key of FINISH_PIN_KEYS) {
      if (fin[key] !== undefined) count += 1
    }
    return count
  }
  const t = themeState.typography
  const inter = themeState.interaction
  if (t.typeScale !== undefined) count += 1
  if (t.headingWeight !== undefined) count += 1
  if (t.iconStroke !== undefined) count += 1
  if (inter.stateResponse !== undefined) count += 1
  if (inter.focusRing !== undefined) count += 1
  return count
}

export function countAllThemePins(themeState: ThemeState): number {
  return (
    countDomainPins(themeState, "framing") +
    countDomainPins(themeState, "finish") +
    countDomainPins(themeState, "type")
  )
}

/**
 * Per-domain `"N pinned · Reset to defaults"` bar (1 undo) plus optional
 * Theme-level `"Reset all precision pins to recipe defaults"` trigger.
 */
export function DomainPinBar({
  scope,
  showGlobalReset = false,
}: {
  scope: PinBarScope
  showGlobalReset?: boolean
}) {
  const domainCount = useEditorStore((state) =>
    countDomainPins(state.themeState, scope)
  )
  const totalCount = useEditorStore((state) =>
    showGlobalReset ? countAllThemePins(state.themeState) : 0
  )
  const resetRecipeDefaults = useEditorStore(
    (state) => state.resetRecipeDefaults
  )

  if (domainCount === 0 && totalCount === 0) return null

  const label =
    scope === "framing"
      ? "Framing"
      : scope === "finish"
        ? "Finish & Depth"
        : "Type & Motion"

  const handleDomainReset = () => {
    if (scope === "type") {
      resetRecipeDefaults(["typography", "interaction"])
    } else {
      resetRecipeDefaults(scope)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {domainCount > 0 ? (
        <div
          data-testid={`themer-pin-bar-${scope}`}
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs"
        >
          <span className="text-muted-foreground tabular-nums">
            <span className="font-medium text-foreground">
              {domainCount} pinned
            </span>{" "}
            in {label}
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handleDomainReset}
          >
            Reset to defaults
          </Button>
        </div>
      ) : null}

      {showGlobalReset && totalCount > 0 ? (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          data-testid="themer-reset-all-pins"
          onClick={() => resetRecipeDefaults()}
          className="w-full justify-center"
        >
          Reset all precision pins to recipe defaults ({totalCount})
        </Button>
      ) : null}
    </div>
  )
}
