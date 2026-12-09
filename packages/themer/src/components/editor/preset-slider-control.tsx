"use client"

// One control for a shared length style (radius, spacing, letter spacing):
// a row of named presets as a single-select ToggleGroup and a slider with a
// numeric input. Reads the domain field narrowly from the store and writes
// through `updateFraming` (`radius`, `spacing`) or `updateTypography`
// (`letter-spacing`), so every write is an atomic domain update (no stale
// snapshot of the theme state).

import * as React from "react"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"
import { useEditorStore } from "../../stores/editor-store"
import { CONTROL_RANGES } from "../../config/constants"
import {
  DEFAULT_FRAMING_DOMAIN,
  DEFAULT_TYPOGRAPHY_DOMAIN,
} from "../../config/defaults"
import type { ThemeState } from "../../types"
import { parseLength } from "../../utils/length"
import { singleToggleProps } from "../../utils/single-toggle"
import { SliderWithInput } from "./slider-with-input"

type PresetSliderKey = "radius" | "spacing" | "letter-spacing"

const DEFAULT_SLIDER_VALUES: Readonly<Record<PresetSliderKey, string>> = {
  radius: DEFAULT_FRAMING_DOMAIN.radius,
  spacing: DEFAULT_FRAMING_DOMAIN.spacing,
  "letter-spacing": DEFAULT_TYPOGRAPHY_DOMAIN.letterSpacing,
}

function readSliderValue(state: ThemeState, key: PresetSliderKey): string {
  switch (key) {
    case "radius":
      return state.framing.radius
    case "spacing":
      return state.framing.spacing
    case "letter-spacing":
      return state.typography.letterSpacing
  }
}

interface PresetSliderControlProps {
  /** The shared style this control edits; its range is CONTROL_RANGES[key]. */
  styleKey: PresetSliderKey
  /** Named preset values, shown in order as toggle items. */
  presets: Readonly<Record<string, string>>
  /** Accessible name of the preset group, e.g. "Radius presets". */
  presetsLabel: string
  /** Label of the slider's numeric input. */
  sliderLabel: string
  /** Extra classes for each preset item (e.g. `capitalize`). */
  presetClassName?: string
  /** Preview below the slider, given the stored CSS value. */
  renderPreview?: (value: string) => React.ReactNode
}

export function PresetSliderControl({
  styleKey,
  presets,
  presetsLabel,
  sliderLabel,
  presetClassName,
  renderPreview,
}: PresetSliderControlProps) {
  const storedValue = useEditorStore((state) =>
    readSliderValue(state.themeState, styleKey)
  )
  const updateFraming = useEditorStore((state) => state.updateFraming)
  const updateTypography = useEditorStore((state) => state.updateTypography)
  const range = CONTROL_RANGES[styleKey]

  const handleChange = React.useCallback(
    (value: string) => {
      if (styleKey === "radius") updateFraming({ radius: value })
      else if (styleKey === "spacing") updateFraming({ spacing: value })
      else updateTypography({ letterSpacing: value })
    },
    [styleKey, updateFraming, updateTypography]
  )

  const isPresetKey = React.useCallback(
    (candidate: unknown): candidate is string =>
      typeof candidate === "string" && Object.hasOwn(presets, candidate),
    [presets]
  )

  const handlePresetChange = React.useCallback(
    (name: string) => {
      const value = presets[name]
      if (value !== undefined) handleChange(value)
    },
    [handleChange, presets]
  )

  const activePreset = Object.entries(presets).find(
    ([, value]) => value === storedValue
  )?.[0]

  return (
    <div className="space-y-3">
      <ToggleGroup
        aria-label={presetsLabel}
        variant="outline"
        size="sm"
        spacing={1}
        className="flex-wrap"
        {...singleToggleProps({
          value: activePreset,
          guard: isPresetKey,
          onValueChange: handlePresetChange,
        })}
      >
        {Object.keys(presets).map((name) => (
          <ToggleGroupItem key={name} value={name}>
            <span className={cn("text-xs", presetClassName)}>{name}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <SliderWithInput
        label={sliderLabel}
        // A stored value that cannot be parsed shows the default Preset's.
        value={parseLength(
          storedValue,
          range.unit,
          parseLength(DEFAULT_SLIDER_VALUES[styleKey], range.unit)
        )}
        onChange={(value) => handleChange(`${value}${range.unit}`)}
        min={range.min}
        max={range.max}
        step={range.step}
        unit={range.unit}
      />

      {renderPreview?.(storedValue ?? "")}
    </div>
  )
}
