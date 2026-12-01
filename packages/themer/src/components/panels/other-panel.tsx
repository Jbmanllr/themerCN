"use client"

import { SPACING_PRESETS } from "../../config/constants"
import { ControlSection } from "../editor/control-section"
import { HSLAdjustments } from "../editor/hsl-adjustments"
import { PresetSliderControl } from "../editor/preset-slider-control"
import { RadiusControl } from "../editor/radius-control"
import { ShadowControl } from "../editor/shadow-control"

/**
 * Other panel - HSL Adjustments + Radius + Spacing + Shadows
 */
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
        <RadiusControl />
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
