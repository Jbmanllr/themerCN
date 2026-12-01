"use client"

// Border radius: PresetSliderControl bound to `radius` (rem), with a preview
// of four shapes. Shown in the Other panel.

import type { CSSProperties } from "react"
import { PresetSliderControl } from "./preset-slider-control"
import { RADIUS_PRESETS } from "../../config/constants"

function RadiusPreview(radius: string) {
  return (
    <div className="grid grid-cols-4 gap-2 pt-2">
      <div
        className="h-10 w-full rounded-(length:--preview-radius) bg-primary"
        style={{ "--preview-radius": radius } as CSSProperties}
      />
      <div
        className="h-10 w-full rounded-(length:--preview-radius) border-2 border-primary"
        style={{ "--preview-radius": radius } as CSSProperties}
      />
      <div
        className="h-10 w-full rounded-(length:--preview-radius) bg-secondary"
        style={{ "--preview-radius": `calc(${radius} - 2px)` } as CSSProperties}
      />
      <div
        className="h-10 w-full rounded-(length:--preview-radius) bg-muted"
        style={{ "--preview-radius": `calc(${radius} + 4px)` } as CSSProperties}
      />
    </div>
  )
}

/**
 * Border radius control with presets and slider (both modes).
 */
export function RadiusControl() {
  return (
    <PresetSliderControl
      styleKey="radius"
      presets={RADIUS_PRESETS}
      presetsLabel="Radius presets"
      sliderLabel="Custom"
      renderPreview={RadiusPreview}
    />
  )
}
