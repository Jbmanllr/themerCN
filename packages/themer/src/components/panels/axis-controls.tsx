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
  selectComponentOverrides,
  selectFamilyOverrides,
} from "../../selectors/editor-selectors"
import {
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
} from "../../types/slot-registry"
import { useEditorStore } from "../../stores/editor-store"
import type {
  AccentChroma,
  ComponentFamilyId,
  ContinuousOverrideKey,
  ContrastLevel,
  ControlShape,
  Density,
  FieldFill,
  Finish,
  FocusRing,
  HeadingWeight,
  IconStroke,
  Motion,
  NeutralTint,
  OpticalTracking,
  RegionPolarity,
  ResolvedSurfacePhysics,
  StateResponse,
  ThemeState,
  TypeScale,
  TypographyPairing,
} from "../../types"
import { CONTINUOUS_OVERRIDE_BOUNDS } from "../../types/design-axes"
import { resolveEffectivePhysics } from "../../utils/derive-surface"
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

function readAxisChipValue<K extends AxisChipKey>(
  state: ThemeState,
  axis: K
): AxisChipMap[K] {
  switch (axis) {
    case "neutralTint":
      return state.color.neutralTint as AxisChipMap[K]
    case "contrastLevel":
      return state.color.contrastLevel as AxisChipMap[K]
    case "controlShape":
      return state.framing.controlShape as AxisChipMap[K]
    case "density":
      return state.framing.density as AxisChipMap[K]
    case "finish":
      return state.finish.profile as AxisChipMap[K]
    case "fieldFill":
      return state.finish.fieldFill as AxisChipMap[K]
    case "typographyPairing":
      return state.typography.pairing as AxisChipMap[K]
    case "opticalTracking":
      return state.typography.opticalTracking as AxisChipMap[K]
    case "motion":
      return state.interaction.motion as AxisChipMap[K]
  }
}

function writeAxisChipValue<K extends AxisChipKey>(
  axis: K,
  value: AxisChipMap[K]
): void {
  const store = useEditorStore.getState()
  switch (axis) {
    case "neutralTint":
      store.setColorTransform("neutralTint", value as NeutralTint)
      return
    case "contrastLevel":
      store.setColorTransform("contrastLevel", value as ContrastLevel)
      return
    case "controlShape":
      store.updateFraming({ controlShape: value as ControlShape })
      return
    case "density":
      store.updateFraming({ density: value as Density })
      return
    case "finish":
      store.updateFinish({ profile: value as Finish })
      return
    case "fieldFill":
      store.updateFinish({ fieldFill: value as FieldFill })
      return
    case "typographyPairing":
      store.setTypographyPairing(value as TypographyPairing)
      return
    case "opticalTracking":
      store.updateTypography({ opticalTracking: value as OpticalTracking })
      return
    case "motion":
      store.updateInteraction({ motion: value as Motion })
      return
  }
}

import { useThemerUIStore } from "../../stores/themer-ui-store"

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
    readAxisChipValue(state.themeState, axis)
  )

  const guard = React.useCallback(
    (candidate: unknown): candidate is AxisChipMap[K] =>
      typeof candidate === "string" &&
      options.some((option) => option.value === candidate),
    [options]
  )

  const handleChange = React.useCallback(
    (next: AxisChipMap[K]) => writeAxisChipValue(axis, next),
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

type DiscreteEnumOverrideKey = Exclude<
  keyof ResolvedSurfacePhysics,
  "borderWidth" | "framePad"
>

const FINISH_DISCRETE_PINS = new Set<string>([
  "material",
  "elevation",
  "darkElevation",
  "surfaceContour",
  "controlBevel",
  "specularRim",
  "lightAngle",
  "shadowTint",
  "borderStyle",
])

function isDiscretePinOverridden(
  theme: ThemeState,
  key: DiscreteEnumOverrideKey
): boolean {
  switch (key) {
    case "accentChroma":
      return theme.color.accentChroma !== "balanced"
    case "regionPolarity":
      return theme.color.regionPolarity !== "matched"
    case "typeScale":
      return theme.typography.typeScale !== undefined
    case "headingWeight":
      return theme.typography.headingWeight !== undefined
    case "iconStroke":
      return theme.typography.iconStroke !== undefined
    case "cornerShape":
      return theme.framing.cornerShape !== undefined
    case "radiusMode":
      return theme.framing.radiusMode !== "concentric"
    case "stateResponse":
      return theme.interaction.stateResponse !== undefined
    case "focusRing":
      return theme.interaction.focusRing !== undefined
    default:
      if (FINISH_DISCRETE_PINS.has(key)) {
        return (
          (theme.finish as unknown as Record<string, unknown>)[key] !==
          undefined
        )
      }
      return false
  }
}

function writeDiscretePin<K extends DiscreteEnumOverrideKey>(
  key: K,
  value: ResolvedSurfacePhysics[K] | undefined
): void {
  const store = useEditorStore.getState()
  switch (key) {
    case "accentChroma":
      store.setColorTransform(
        "accentChroma",
        (value ?? "balanced") as AccentChroma
      )
      return
    case "regionPolarity":
      store.setRegionPolarity((value ?? "matched") as RegionPolarity)
      return
    case "typeScale":
      store.updateTypography({ typeScale: value as TypeScale | undefined })
      return
    case "headingWeight":
      store.updateTypography({
        headingWeight: value as HeadingWeight | undefined,
      })
      return
    case "iconStroke":
      store.updateTypography({ iconStroke: value as IconStroke | undefined })
      return
    case "cornerShape":
      store.updateFraming({
        cornerShape: value as ResolvedSurfacePhysics["cornerShape"] | undefined,
      })
      return
    case "radiusMode":
      store.updateFraming({
        radiusMode: (value ??
          "concentric") as ResolvedSurfacePhysics["radiusMode"],
      })
      return
    case "stateResponse":
      store.updateInteraction({
        stateResponse: value as StateResponse | undefined,
      })
      return
    case "focusRing":
      store.updateInteraction({ focusRing: value as FocusRing | undefined })
      return
    default:
      if (FINISH_DISCRETE_PINS.has(key)) {
        store.updateFinish({ [key]: value })
      }
  }
}

const FRAMING_NUMERIC_KEYS = new Set<ContinuousOverrideKey>([
  "radiusOuterPx",
  "radiusInnerPx",
  "segmentedGapPx",
])

function readNumericPin(
  theme: ThemeState,
  key: ContinuousOverrideKey
): number | undefined {
  if (FRAMING_NUMERIC_KEYS.has(key)) {
    return (theme.framing as unknown as Record<string, number | undefined>)[key]
  }
  return (theme.finish as unknown as Record<string, number | undefined>)[key]
}

function writeNumericPin(
  key: ContinuousOverrideKey,
  value: number | undefined
): void {
  const store = useEditorStore.getState()
  if (FRAMING_NUMERIC_KEYS.has(key)) {
    store.updateFraming({ [key]: value })
  } else {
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
  const themeState = useEditorStore((state) => state.themeState)
  const resolvedValue = resolveEffectivePhysics(themeState)[overrideKey]
  const isOverridden = isDiscretePinOverridden(themeState, overrideKey)

  const guard = React.useCallback(
    (candidate: unknown): candidate is ResolvedSurfacePhysics[K] =>
      typeof candidate === "string" &&
      options.some((option) => option.value === candidate),
    [options]
  )

  const handleChange = React.useCallback(
    (next: ResolvedSurfacePhysics[K]) => writeDiscretePin(overrideKey, next),
    [overrideKey]
  )

  const handleReset = React.useCallback(
    () => writeDiscretePin(overrideKey, undefined),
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
  const themeState = useEditorStore((state) => state.themeState)
  const updateFraming = useEditorStore((state) => state.updateFraming)
  const updateFinish = useEditorStore((state) => state.updateFinish)

  const resolvedValue = resolveEffectivePhysics(themeState)[overrideKey]
  const isOverridden =
    overrideKey === "framePad"
      ? themeState.framing.framePad !== undefined
      : themeState.finish.borderWidth !== undefined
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
    if (f.framePad !== undefined) count += 1
    if (f.radiusOuterPx !== undefined) count += 1
    if (f.radiusInnerPx !== undefined) count += 1
    if (f.segmentedGapPx !== undefined) count += 1
    return count
  }
  if (scope === "finish") {
    const fin = themeState.finish as unknown as Record<string, unknown>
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
