"use client"

// The HSL adjustment controls: a grid of presets (hslPresets) and three
// sliders (hue shift, saturation and lightness multipliers) that transform
// every colour of the theme at once (Host extra colours the theme sets
// included; an unset extra stays unset).
//
// Contract: the editor store's setHslAdjustments holds the rule (every
// adjustment is recomputed from the checkpoint, the theme before the first
// adjustment, so moving a slider back restores the original colours). The
// debounced updater is created once and calls the store when it fires, so
// nothing is lost to a closure over an older theme.
//
// See: packages/themer/ARCHITECTURE.md (HSL Adjustments).

import * as React from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { cn } from "@workspace/ui/lib/utils"
import { useShallow } from "zustand/react/shallow"
import { SliderWithInput } from "./slider-with-input"
import { useEditorStore } from "../../stores/editor-store"
import { defaultHSLAdjustments } from "../../config/defaults"
import { adjustColor, hslPresets } from "../../utils/hsl-adjust"
import { debounce } from "../../utils/debounce"
import { singleToggleProps } from "../../utils/single-toggle"
import type { HSLAdjustments } from "../../types"

const HSL_UPDATE_DEBOUNCE_MS = 10

const HSL_PRESETS_BY_LABEL: ReadonlyMap<string, (typeof hslPresets)[number]> =
  new Map(hslPresets.map((preset) => [preset.label, preset]))

const isHslPresetLabel = (candidate: unknown): candidate is string =>
  typeof candidate === "string" && HSL_PRESETS_BY_LABEL.has(candidate)

const applyHslAdjustments = (adjustments: HSLAdjustments) =>
  useEditorStore.getState().setHslAdjustments(adjustments)

/** Debounces HSL store commits while tracking whether a store change came from itself. */
function createDebouncedHslCommitter() {
  let flushing = false
  const flush = debounce((adjustments: HSLAdjustments) => {
    flushing = true
    try {
      applyHslAdjustments(adjustments)
    } finally {
      flushing = false
    }
  }, HSL_UPDATE_DEBOUNCE_MS)

  return {
    schedule: flush,
    cancel: () => flush.cancel(),
    isFlushing: () => flushing,
  }
}

export function HSLAdjustments() {
  const [isExpanded, setIsExpanded] = React.useState(false)
  const gridId = React.useId()
  const storeAdjustments = useEditorStore(
    (state) => state.themeState.color.hslAdjustments ?? defaultHSLAdjustments
  )
  // Optimistic adjustments while the 10ms store commit is pending: keeps
  // sliders/inputs in sync across blur and merges rapid multi-slider edits.
  const [pending, setPending] = React.useState<{
    base: HSLAdjustments
    next: HSLAdjustments
  } | null>(null)
  const currentAdjustments =
    pending && pending.base === storeAdjustments
      ? pending.next
      : storeAdjustments

  // Preset previews start from the same base the adjustment uses.
  const baseColors = useEditorStore(
    useShallow((state) => {
      const mode = state.themeState.currentMode
      const base = state.themeState.color.checkpoint ?? state.themeState.color
      return {
        primary: base[mode].primary,
        secondary: base[mode].secondary,
      }
    })
  )

  const committer = React.useMemo(() => createDebouncedHslCommitter(), [])

  // Cancel any pending debounced commit when the Theme changes externally
  // (Undo, Reset, Preset switch) so a stale timer cannot clobber it.
  React.useEffect(() => {
    let prevThemeState = useEditorStore.getState().themeState
    const unsubscribe = useEditorStore.subscribe((state) => {
      if (state.themeState === prevThemeState) return
      prevThemeState = state.themeState
      if (!committer.isFlushing()) {
        committer.cancel()
        setPending(null)
      }
    })
    return () => {
      unsubscribe()
      committer.cancel()
    }
  }, [committer])

  const commitAdjustments = (next: HSLAdjustments) => {
    setPending({ base: storeAdjustments, next })
    committer.schedule(next)
  }

  const handleAdjustmentChange = (key: keyof HSLAdjustments, value: number) => {
    commitAdjustments({ ...currentAdjustments, [key]: value })
  }

  const handlePresetClick = (preset: (typeof hslPresets)[number]) => {
    commitAdjustments({
      hueShift: preset.hueShift,
      saturationScale: preset.saturationScale,
      lightnessScale: preset.lightnessScale,
    })
  }

  const selectedLabel = hslPresets.find(
    (preset) =>
      currentAdjustments.hueShift === preset.hueShift &&
      currentAdjustments.saturationScale === preset.saturationScale &&
      currentAdjustments.lightnessScale === preset.lightnessScale
  )?.label

  return (
    <div className="@container">
      {/* The presets in a responsive grid (container queries, as TweakCN). A
          single-select group: one Tab stop, arrows move between presets.
          Pressing the selected preset again empties the group; that keeps
          the current adjustment instead of writing nothing. It is remounted
          when the grid opens or closes, so the Tab stop goes back to the
          first preset and never stays on one that collapsing hid. */}
      <ToggleGroup
        key={isExpanded ? "expanded" : "collapsed"}
        id={gridId}
        aria-label="HSL presets"
        spacing={2}
        {...singleToggleProps({
          value: selectedLabel,
          guard: isHslPresetLabel,
          onValueChange: (label) => {
            const preset = HSL_PRESETS_BY_LABEL.get(label)
            if (preset) handlePresetClick(preset)
          },
        })}
        className={cn(
          // rounded-none: the stock group's rounding would clip the corner
          // presets' shadows and rings with this overflow-hidden.
          "-m-1 mb-2 grid w-full grid-cols-5 gap-2 overflow-hidden rounded-none p-1 transition-all duration-300 ease-in-out @sm:grid-cols-7 @md:grid-cols-9 @lg:grid-cols-11 @xl:grid-cols-13",
          isExpanded ? "h-auto" : "h-10"
        )}
      >
        {hslPresets.map((preset, index) => (
          <HslPresetButton
            key={preset.label}
            className={
              isExpanded || index < 5
                ? undefined
                : index < 7
                  ? "hidden @sm:block"
                  : index < 9
                    ? "hidden @md:block"
                    : index < 11
                      ? "hidden @lg:block"
                      : index < 13
                        ? "hidden @xl:block"
                        : "hidden"
            }
            preset={preset}
            basePrimary={baseColors.primary}
            baseSecondary={baseColors.secondary}
            isSelected={preset.label === selectedLabel}
          />
        ))}
      </ToggleGroup>

      <Button
        variant="ghost"
        size="sm"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        aria-controls={gridId}
        className="mb-4 flex w-full items-center justify-center"
      >
        <span className="inline-flex items-center text-xs text-muted-foreground">
          {isExpanded ? "Hide" : "Show more"} presets
          <ChevronDown
            className={cn(
              "ms-1 size-4 transition-transform duration-200",
              isExpanded && "rotate-180"
            )}
          />
        </span>
      </Button>

      <div className="space-y-1">
        <SliderWithInput
          label="Hue Shift"
          value={currentAdjustments.hueShift}
          onChange={(value) => handleAdjustmentChange("hueShift", value)}
          min={-180}
          max={180}
          step={1}
          unit="°"
        />

        <SliderWithInput
          label="Saturation Multiplier"
          value={currentAdjustments.saturationScale}
          onChange={(value) => handleAdjustmentChange("saturationScale", value)}
          min={0}
          max={2}
          step={0.01}
          unit="×"
        />

        <SliderWithInput
          label="Lightness Multiplier"
          value={currentAdjustments.lightnessScale}
          onChange={(value) => handleAdjustmentChange("lightnessScale", value)}
          min={0.2}
          max={2}
          step={0.01}
          unit="×"
        />
      </div>
    </div>
  )
}

interface HslPresetButtonProps {
  preset: (typeof hslPresets)[number]
  basePrimary: string
  baseSecondary: string
  isSelected: boolean
  className?: string
}

// Memoised: its props are a constant preset and the two base colours, so a
// slider tick (which changes neither) does not repeat its colour conversions.
const HslPresetButton = React.memo(function HslPresetButton({
  preset,
  basePrimary,
  baseSecondary,
  isSelected,
  className,
}: HslPresetButtonProps) {
  const previewPrimary = adjustColor(basePrimary, preset)
  const previewSecondary = adjustColor(baseSecondary, preset)

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <ToggleGroupItem
            value={preset.label}
            aria-label={preset.label}
            className={cn(
              // min-w-0: a preset narrows with its column, as before the
              // stock toggle's min-w-8.
              "relative h-8 w-full min-w-0 overflow-hidden rounded-md p-0 shadow-sm transition duration-200",
              "hover:scale-105 hover:shadow-md",
              isSelected
                ? "ring-1 ring-primary ring-offset-1"
                : "border border-border",
              className
            )}
          />
        }
      >
        <div className="absolute inset-0 flex">
          <div
            className="h-full flex-1 rounded-s-md bg-(--swatch)"
            style={{ "--swatch": previewPrimary } as React.CSSProperties}
          />
          <div
            className="h-full flex-1 rounded-e-md bg-(--swatch)"
            style={{ "--swatch": previewSecondary } as React.CSSProperties}
          />
        </div>
        {isSelected && (
          <div className="absolute end-0.5 bottom-0.5 size-2 rounded-full bg-primary" />
        )}
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        <p className="text-xs font-medium">{preset.label}</p>
      </TooltipContent>
    </Tooltip>
  )
})
