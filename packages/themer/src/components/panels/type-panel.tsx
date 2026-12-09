"use client"

// Panel 4 — Type & Motion:
// - Level 1 (always visible): Typography Pairing (6 options), Optical Tracking
//   (tight / normal / wide), Motion (instant / crisp / fluid / bouncy), plus
//   inline family chips (Buttons, Badges, AI).
// - Level 2 (collapsible): Font Families (existing 4-slot FontControls),
//   Type, State & Focus Precision (State Response, Focus Ring, Type Scale,
//   Heading Weight, Icon Stroke), and Letter Spacing (PresetSliderControl).

import type { CSSProperties } from "react"
import { LETTER_SPACING_PRESETS } from "../../config/constants"
import { useEditorStore } from "../../stores/editor-store"
import type {
  ComponentFamilyId,
  FocusRing,
  HeadingWeight,
  IconStroke,
  Motion,
  OpticalTracking,
  StateResponse,
  TypeScale,
  TypographyPairing,
} from "../../types"
import { FINISH_PROFILES } from "../../utils/derive-surface"
import { ControlSection } from "../editor/control-section"
import { FontControls } from "../editor/font-picker"
import { PresetSliderControl } from "../editor/preset-slider-control"
import {
  AxisChipGroup,
  DomainPinBar,
  InlineFamilyChips,
  OverrideChipGroup,
  type ChipOption,
} from "./axis-controls"

const TYPOGRAPHY_PAIRING_OPTIONS: readonly ChipOption<TypographyPairing>[] = [
  { value: "system", label: "System" },
  { value: "geometric", label: "Geometric" },
  { value: "editorial", label: "Editorial" },
  { value: "technical", label: "Technical" },
  { value: "rounded", label: "Rounded" },
  { value: "custom", label: "Custom" },
]

const OPTICAL_TRACKING_OPTIONS: readonly ChipOption<OpticalTracking>[] = [
  { value: "tight", label: "Tight" },
  { value: "normal", label: "Normal" },
  { value: "wide", label: "Wide" },
]

const MOTION_OPTIONS: readonly ChipOption<Motion>[] = [
  { value: "instant", label: "Instant" },
  { value: "crisp", label: "Crisp" },
  { value: "fluid", label: "Fluid" },
  { value: "bouncy", label: "Bouncy" },
]

const STATE_RESPONSE_OPTIONS: readonly ChipOption<StateResponse>[] = [
  { value: "surface-tint", label: "Surface Tint" },
  { value: "border-brighten", label: "Border Brighten" },
  { value: "press-depress", label: "Press Depress" },
  { value: "lift", label: "Lift" },
  { value: "invert", label: "Invert" },
]

const FOCUS_RING_OPTIONS: readonly ChipOption<FocusRing>[] = [
  { value: "offset-ring", label: "Offset Ring" },
  { value: "soft-glow", label: "Soft Glow" },
  { value: "solid-outline", label: "Solid Outline" },
  { value: "high-contrast", label: "High-Contrast" },
]

const TYPE_SCALE_OPTIONS: readonly ChipOption<TypeScale>[] = [
  { value: "compact", label: "Compact" },
  { value: "standard", label: "Standard" },
  { value: "expressive", label: "Expressive" },
]

const HEADING_WEIGHT_OPTIONS: readonly ChipOption<HeadingWeight>[] = [
  { value: "400", label: "400" },
  { value: "500", label: "500" },
  { value: "600", label: "600" },
  { value: "700", label: "700" },
]

const ICON_STROKE_OPTIONS: readonly ChipOption<IconStroke>[] = [
  { value: "1.25", label: "1.25" },
  { value: "1.5", label: "1.5" },
  { value: "1.75", label: "1.75" },
  { value: "2", label: "2" },
]

const TYPE_FAMILIES: readonly ComponentFamilyId[] = [
  "buttons",
  "badges",
  "conversation",
]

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

export function TypePanel() {
  const motion = useEditorStore((state) => state.themeState.interaction.motion)
  const pinnedStateResponse = useEditorStore(
    (state) => state.themeState.interaction.stateResponse
  )
  const finishProfile = useEditorStore(
    (state) => state.themeState.finish.profile
  )
  const rawStateResponse =
    pinnedStateResponse ?? FINISH_PROFILES[finishProfile].stateResponse
  const isStateResponseClamped =
    motion === "instant" &&
    (rawStateResponse === "lift" || rawStateResponse === "press-depress")

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <AxisChipGroup
          axis="typographyPairing"
          label="Typography Pairing"
          options={TYPOGRAPHY_PAIRING_OPTIONS}
          cols={3}
        />
        <AxisChipGroup
          axis="opticalTracking"
          label="Optical Tracking"
          options={OPTICAL_TRACKING_OPTIONS}
          cols={3}
        />
        <AxisChipGroup
          axis="motion"
          label="Motion"
          options={MOTION_OPTIONS}
          cols={2}
        />
        <InlineFamilyChips families={TYPE_FAMILIES} />
        <DomainPinBar scope="type" showGlobalReset />
      </div>

      <div className="flex flex-col">
        <ControlSection
          id="typography-fonts"
          title="Font Families"
          description="Choose fonts for your theme"
        >
          <FontControls />
        </ControlSection>

        <ControlSection
          id="type-precision"
          title="Type, State & Focus Precision"
          description="State response, focus ring, scale, weight & icon stroke"
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <OverrideChipGroup
                overrideKey="stateResponse"
                label="State Response"
                options={STATE_RESPONSE_OPTIONS}
                cols={2}
                source="Finish"
              />
              {isStateResponseClamped ? (
                <p
                  data-testid="themer-state-response-clamp-hint"
                  className="text-2xs rounded-md border bg-muted/50 px-2.5 py-1.5 text-muted-foreground"
                >
                  Clamped to <code className="font-mono">surface-tint</code>{" "}
                  while Motion is Instant (your pin is preserved).
                </p>
              ) : null}
            </div>
            <OverrideChipGroup
              overrideKey="focusRing"
              label="Focus Ring"
              options={FOCUS_RING_OPTIONS}
              cols={2}
              source="Contrast"
            />
            <OverrideChipGroup
              overrideKey="typeScale"
              label="Type Scale"
              options={TYPE_SCALE_OPTIONS}
              cols={3}
              source="Density"
            />
            <OverrideChipGroup
              overrideKey="headingWeight"
              label="Heading Weight"
              options={HEADING_WEIGHT_OPTIONS}
              cols={4}
              source="Pairing"
            />
            <OverrideChipGroup
              overrideKey="iconStroke"
              label="Icon Stroke"
              options={ICON_STROKE_OPTIONS}
              cols={4}
              source="Finish"
            />
          </div>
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
    </div>
  )
}
