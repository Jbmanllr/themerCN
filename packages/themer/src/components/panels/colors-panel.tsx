"use client"

// Panel 1 — Colors:
// - Level 1 (always visible): Neutral Tint (6 chips) & Contrast Level (3 chips)
//   + inline Component Family chips (Cards, Shell, Overlays, Fields).
// - Level 2 (collapsible): Color & Region Precision (Accent Chroma, Region
//   Polarity — replacing legacy Sidebar Sync), HSL Adjustments, and directly
//   reachable ColorControls (preserving "Primary & Secondary" and "Primary" for
//   apps/vite @smoke).

import { ColorControls } from "../editor/color-controls"
import { ControlSection } from "../editor/control-section"
import { HSLAdjustments } from "../editor/hsl-adjustments"
import { ColorPaletteGrid } from "./color-palette-grid"
import type {
  AccentChroma,
  ComponentFamilyId,
  ContrastLevel,
  NeutralTint,
  RegionPolarity,
} from "../../types"
import {
  AxisChipGroup,
  InlineFamilyChips,
  OverrideChipGroup,
  type ChipOption,
} from "./axis-controls"

const NEUTRAL_TINT_OPTIONS: readonly ChipOption<NeutralTint>[] = [
  { value: "auto", label: "Auto" },
  { value: "neutral", label: "Neutral" },
  { value: "warm", label: "Warm" },
  { value: "cool", label: "Cool" },
  { value: "sage", label: "Sage" },
  { value: "mauve", label: "Mauve" },
]

const CONTRAST_LEVEL_OPTIONS: readonly ChipOption<ContrastLevel>[] = [
  { value: "soft", label: "Soft" },
  { value: "standard", label: "Standard" },
  { value: "high", label: "High" },
]

const ACCENT_CHROMA_OPTIONS: readonly ChipOption<AccentChroma>[] = [
  { value: "monochrome", label: "Monochrome" },
  { value: "muted", label: "Muted" },
  { value: "balanced", label: "Balanced" },
  { value: "vivid", label: "Vivid" },
]

const REGION_POLARITY_OPTIONS: readonly ChipOption<RegionPolarity>[] = [
  { value: "matched", label: "Matched" },
  { value: "synced-sidebar", label: "Synced Sidebar" },
  { value: "inverted-sidebar", label: "Inverted Sidebar" },
  { value: "inverted-overlays", label: "Inverted Overlays" },
]

const COLOR_FAMILIES: readonly ComponentFamilyId[] = [
  "cards",
  "shell",
  "overlays",
  "fields",
]

export function ColorsPanel() {
  return (
    <div className="flex flex-col gap-4">
      <ColorPaletteGrid />

      <div className="flex flex-col gap-3">
        <AxisChipGroup
          axis="neutralTint"
          label="Neutral Tint"
          options={NEUTRAL_TINT_OPTIONS}
          cols={3}
        />
        <AxisChipGroup
          axis="contrastLevel"
          label="Contrast Level"
          options={CONTRAST_LEVEL_OPTIONS}
          cols={3}
        />
        <InlineFamilyChips families={COLOR_FAMILIES} />
      </div>

      <div className="flex flex-col">
        <ControlSection
          id="colors-precision"
          title="Color & Region Precision"
          description="Accent chroma & secondary region polarity"
        >
          <div className="flex flex-col gap-4">
            <OverrideChipGroup
              overrideKey="accentChroma"
              label="Accent Chroma"
              options={ACCENT_CHROMA_OPTIONS}
              cols={2}
            />
            <OverrideChipGroup
              overrideKey="regionPolarity"
              label="Region Polarity"
              options={REGION_POLARITY_OPTIONS}
              cols={2}
            />
          </div>
        </ControlSection>

        <ControlSection
          id="colors-hsl"
          title="HSL Adjustments"
          description="Adjust all colors at once"
        >
          <HSLAdjustments />
        </ControlSection>

        <ColorControls />
      </div>
    </div>
  )
}
