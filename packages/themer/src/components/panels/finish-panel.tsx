"use client"

// Panel 3 — Finish & Depth:
// - Level 1 (always visible): Finish (7 coupled CMF profiles), Field Fill
//   (4 form-only fills), plus inline family chips (Overlays, Buttons, Cards, Feedback).
// - Level 2 (collapsible): Surface Physics Precision (Material + Glass Blur,
//   Elevation + Strength/Depth, Dark Elevation, Surface Contour + Strength,
//   Control Bevel + Depth, Specular Rim + Intensity, Light Angle + Azimuth,
//   Shadow Tint) and Shadows (with per-mode shadow-opacity).

import {
  selectDesignAxes,
  selectExpertOverrides,
} from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import type {
  ComponentFamilyId,
  ControlBevel,
  DarkElevation,
  Elevation,
  FieldFill,
  Finish,
  LightAngle,
  Material,
  ShadowTint,
  SpecularRim,
  SurfaceContour,
} from "../../types"
import { resolveEffectivePhysics } from "../../utils/derive-surface"
import { ControlSection } from "../editor/control-section"
import { ShadowControl } from "../editor/shadow-control"
import {
  AxisChipGroup,
  InlineFamilyChips,
  OverrideChipGroup,
  OverrideNumericControl,
  type ChipOption,
} from "./axis-controls"

const FINISH_OPTIONS: readonly ChipOption<Finish>[] = [
  { value: "flat", label: "Flat" },
  { value: "hairline", label: "Hairline" },
  { value: "soft", label: "Soft" },
  { value: "machined", label: "Machined" },
  { value: "glazed", label: "Glazed" },
  { value: "molded", label: "Molded" },
  { value: "graphic", label: "Graphic" },
]

const FIELD_FILL_OPTIONS: readonly ChipOption<FieldFill>[] = [
  { value: "outlined", label: "Outlined" },
  { value: "filled", label: "Filled" },
  { value: "underlined", label: "Underlined" },
  { value: "ghost", label: "Ghost" },
]

const MATERIAL_OPTIONS: readonly ChipOption<Material>[] = [
  { value: "opaque", label: "Opaque" },
  { value: "frosted", label: "Frosted" },
  { value: "liquid-glass", label: "Liquid-Glass" },
]

const ELEVATION_OPTIONS: readonly ChipOption<Elevation>[] = [
  { value: "none", label: "None" },
  { value: "hairline", label: "Hairline" },
  { value: "soft", label: "Soft" },
  { value: "diffused", label: "Diffused" },
  { value: "stepped", label: "Stepped" },
  { value: "hard", label: "Hard" },
]

const DARK_ELEVATION_OPTIONS: readonly ChipOption<DarkElevation>[] = [
  { value: "luminance-step", label: "Luminance" },
  { value: "border-rim", label: "Border Rim" },
  { value: "shadow", label: "Shadow" },
]

const SURFACE_CONTOUR_OPTIONS: readonly ChipOption<SurfaceContour>[] = [
  { value: "flat", label: "Flat" },
  { value: "pillow", label: "Pillow" },
]

const CONTROL_BEVEL_OPTIONS: readonly ChipOption<ControlBevel>[] = [
  { value: "none", label: "None" },
  { value: "subtle", label: "Subtle" },
  { value: "machined", label: "Machined" },
  { value: "press", label: "Press" },
]

const SPECULAR_RIM_OPTIONS: readonly ChipOption<SpecularRim>[] = [
  { value: "off", label: "Off" },
  { value: "subtle", label: "Subtle" },
  { value: "crisp", label: "Crisp" },
]

const LIGHT_ANGLE_OPTIONS: readonly ChipOption<LightAngle>[] = [
  { value: "overhead", label: "Overhead (180°)" },
  { value: "top-left", label: "Top-Left (135°)" },
]

const SHADOW_TINT_OPTIONS: readonly ChipOption<ShadowTint>[] = [
  { value: "neutral", label: "Neutral" },
  { value: "surface-tinted", label: "Surface" },
  { value: "accent-tinted", label: "Accent" },
]

const FINISH_FAMILIES: readonly ComponentFamilyId[] = [
  "overlays",
  "buttons",
  "cards",
  "feedback",
]

const GLASS_BLUR_PRESETS = [0, 8, 12, 20, 32] as const
const ELEVATION_STRENGTH_PRESETS = [0, 50, 100, 150, 200] as const

export function FinishPanel() {
  const axes = useEditorStore(selectDesignAxes)
  const overrides = useEditorStore(selectExpertOverrides)
  const physics = resolveEffectivePhysics(axes, overrides)

  const defaultGlassBlur =
    physics.material === "liquid-glass"
      ? 20
      : physics.material === "frosted"
        ? 12
        : 0
  const defaultLightDeg = physics.lightAngle === "top-left" ? 135 : 180

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <AxisChipGroup
          axis="finish"
          label="Finish"
          options={FINISH_OPTIONS}
          cols="wrap"
        />
        <AxisChipGroup
          axis="fieldFill"
          label="Field Fill"
          hint="Form fields only"
          options={FIELD_FILL_OPTIONS}
          cols={2}
        />
        <InlineFamilyChips families={FINISH_FAMILIES} />
      </div>

      <div className="flex flex-col">
        <ControlSection
          id="finish-physics"
          title="Surface Physics Precision"
          description="Material, elevation, bevel, rim & lighting"
        >
          <div className="flex flex-col gap-4">
            <OverrideChipGroup
              overrideKey="material"
              label="Material"
              options={MATERIAL_OPTIONS}
              cols={3}
            />
            <OverrideNumericControl
              overrideKey="glassBlurPx"
              label="Glass Blur"
              defaultValue={defaultGlassBlur}
              step={2}
              unit="px"
              presets={GLASS_BLUR_PRESETS}
            />
            <OverrideChipGroup
              overrideKey="elevation"
              label="Elevation"
              options={ELEVATION_OPTIONS}
              cols={3}
            />
            <OverrideNumericControl
              overrideKey="elevationStrengthPct"
              label="Elevation Strength"
              defaultValue={100}
              step={10}
              unit="%"
              presets={ELEVATION_STRENGTH_PRESETS}
            />
            <OverrideNumericControl
              overrideKey="elevationDepthPx"
              label="Elevation Depth"
              defaultValue={12}
              step={2}
              unit="px"
            />
            <OverrideChipGroup
              overrideKey="darkElevation"
              label="Dark Elevation"
              options={DARK_ELEVATION_OPTIONS}
              cols={3}
            />
            <OverrideChipGroup
              overrideKey="surfaceContour"
              label="Surface Contour"
              options={SURFACE_CONTOUR_OPTIONS}
              cols={2}
            />
            <OverrideNumericControl
              overrideKey="contourStrengthPct"
              label="Contour Strength"
              defaultValue={physics.surfaceContour === "pillow" ? 50 : 0}
              step={5}
              unit="%"
            />
            <OverrideChipGroup
              overrideKey="controlBevel"
              label="Control Bevel"
              options={CONTROL_BEVEL_OPTIONS}
              cols={2}
            />
            <OverrideNumericControl
              overrideKey="bevelDepthPct"
              label="Bevel Depth"
              defaultValue={physics.controlBevel === "none" ? 0 : 50}
              step={5}
              unit="%"
            />
            <OverrideChipGroup
              overrideKey="specularRim"
              label="Specular Rim"
              options={SPECULAR_RIM_OPTIONS}
              cols={3}
            />
            <OverrideNumericControl
              overrideKey="specularIntensityPct"
              label="Specular Intensity"
              defaultValue={
                physics.specularRim === "crisp"
                  ? 100
                  : physics.specularRim === "subtle"
                    ? 50
                    : 0
              }
              step={5}
              unit="%"
            />
            <OverrideChipGroup
              overrideKey="lightAngle"
              label="Light Angle"
              options={LIGHT_ANGLE_OPTIONS}
              cols={2}
            />
            <OverrideNumericControl
              overrideKey="lightAngleDeg"
              label="Light Azimuth"
              defaultValue={defaultLightDeg}
              step={15}
              unit="°"
            />
            <OverrideChipGroup
              overrideKey="shadowTint"
              label="Shadow Tint"
              options={SHADOW_TINT_OPTIONS}
              cols={3}
            />
          </div>
        </ControlSection>

        <ControlSection
          id="finish-shadows"
          title="Shadows"
          description="Per-mode opacity & shadow parameters"
        >
          <ShadowControl />
        </ControlSection>
      </div>
    </div>
  )
}
