"use client"

import type { CSSProperties } from "react"
import { RADIUS_PRESETS, SPACING_PRESETS } from "../../config/constants"
import { ControlSection } from "../editor/control-section"
import { HSLAdjustments } from "../editor/hsl-adjustments"
import { PresetSliderControl } from "../editor/preset-slider-control"
import { ShadowControl } from "../editor/shadow-control"

function renderRadiusPreview(radius: string) {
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

export function OtherPanel() {
  return (
    <div>
      <ControlSection
        id="other-hsl"
        title="HSL Adjustments"
        description="Adjust all colors at once"
      >
        <HSLAdjustments />
      </ControlSection>

      <ControlSection
        id="other-radius"
        title="Border Radius"
        description="Corner rounding"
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
        id="other-spacing"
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

      <ControlSection
        id="other-shadows"
        title="Shadows"
        description="Customize shadow appearance"
      >
        <ShadowControl />
      </ControlSection>
    </div>
  )
}
