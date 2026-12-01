"use client"

import type { CSSProperties } from "react"
import { LETTER_SPACING_PRESETS } from "../../config/constants"
import { ControlSection } from "../editor/control-section"
import { FontControls } from "../editor/font-picker"
import { PresetSliderControl } from "../editor/preset-slider-control"

function renderLetterSpacingPreview(letterSpacing: string) {
  return (
    <div
      className="mt-2 rounded bg-muted p-3 text-sm tracking-(--preview-tracking) text-foreground"
      style={{ "--preview-tracking": letterSpacing } as CSSProperties}
    >
      The quick brown fox jumps over the lazy dog.
    </div>
  )
}

export function TypographyPanel() {
  return (
    <div>
      <ControlSection
        id="typography-fonts"
        title="Font Families"
        description="Choose fonts for your theme"
      >
        <FontControls />
      </ControlSection>

      <ControlSection
        id="typography-letter-spacing"
        title="Letter Spacing"
        description="Adjust character spacing"
      >
        <PresetSliderControl
          styleKey="letter-spacing"
          presets={LETTER_SPACING_PRESETS}
          presetsLabel="Letter spacing presets"
          sliderLabel="Custom Letter Spacing"
          presetClassName="capitalize"
          renderPreview={renderLetterSpacingPreview}
        />
      </ControlSection>
    </div>
  )
}
