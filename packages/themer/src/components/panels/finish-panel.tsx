"use client"

// Panel 3 — Finish & Depth:
// - Level 1 (always visible): Finish (7 coupled CMF profiles), Field Fill
//   (4 form-only fills), plus inline family chips (Overlays, Buttons, Cards, Feedback).
// - Level 2 (collapsible): Surface Physics Precision (Material + Glass Blur,
//   Elevation + Strength/Depth, Dark Elevation, Surface Contour + Strength,
//   Control Bevel + Depth, Specular Rim + Intensity, Light Angle + Azimuth,
//   Shadow Tint) and Shadows (with per-mode shadow-opacity).

import { useShallow } from "zustand/react/shallow"
import { useEditorStore } from "../../stores/editor-store"
import type {
  BorderStyle,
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
import { FINISH_PROFILES } from "../../utils/derive-surface"
import { ControlSection } from "../editor/control-section"
import { ShadowControl } from "../editor/shadow-control"
import {
  AxisChipGroup,
  DomainPinBar,
  InlineFamilyChips,
  OverrideChipGroup,
  OverrideLengthControl,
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

const BORDER_STYLE_OPTIONS: readonly ChipOption<BorderStyle>[] = [
  { value: "solid", label: "Solid" },
  { value: "hairline-ring", label: "Hairline Ring" },
  { value: "dashed", label: "Dashed" },
]

const BORDER_WIDTH_PRESETS = ["0px", "1px", "1.5px", "2px", "3px"] as const
const GLASS_BLUR_PRESETS = [0, 8, 12, 20, 32] as const
const ELEVATION_STRENGTH_PRESETS = [0, 50, 100, 150, 200] as const

/** Surface shadow elevation depth defaults matching `deriveSurfaceShadow` in `utils/derive-surface.ts`. */
function getDefaultElevationDepthPx(elevation: Elevation): number {
  switch (elevation) {
    case "soft":
      return 1
    case "diffused":
      return 8
    case "stepped":
    case "hard":
      return 3
    case "none":
    case "hairline":
      return 0
  }
}

export function FinishPanel() {
  const {
    profile: profileId,
    material: materialPin,
    elevation: elevationPin,
    lightAngle: lightAnglePin,
    surfaceContour: surfaceContourPin,
    controlBevel: controlBevelPin,
    specularRim: specularRimPin,
  } = useEditorStore(
    useShallow((state) => ({
      profile: state.themeState.finish.profile,
      material: state.themeState.finish.material,
      elevation: state.themeState.finish.elevation,
      lightAngle: state.themeState.finish.lightAngle,
      surfaceContour: state.themeState.finish.surfaceContour,
      controlBevel: state.themeState.finish.controlBevel,
      specularRim: state.themeState.finish.specularRim,
    }))
  )
  const profile = FINISH_PROFILES[profileId]
  const material = materialPin ?? profile.material
  const elevation = elevationPin ?? profile.elevation
  const lightAngle = lightAnglePin ?? profile.lightAngle
  const surfaceContour = surfaceContourPin ?? profile.surfaceContour
  const controlBevel = controlBevelPin ?? profile.controlBevel
  const specularRim = specularRimPin ?? profile.specularRim

  const defaultGlassBlur =
    material === "liquid-glass" ? 20 : material === "frosted" ? 12 : 0
  const defaultElevationDepth = getDefaultElevationDepthPx(elevation)
  const defaultLightDeg = lightAngle === "top-left" ? 135 : 180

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
        <DomainPinBar scope="finish" showGlobalReset />
      </div>

      <div className="flex flex-col">
        <div data-testid="themer-finish-borders">
          <ControlSection
            id="finish-borders"
            title="Borders & Strokes"
            description="Border width, stroke style & opacity"
          >
            <div className="flex flex-col gap-4">
              <OverrideLengthControl
                overrideKey="borderWidth"
                label="Border Width"
                presets={BORDER_WIDTH_PRESETS}
                min={0}
                max={4}
                step={0.5}
                source="Finish"
              />
              <OverrideChipGroup
                overrideKey="borderStyle"
                label="Border Style"
                options={BORDER_STYLE_OPTIONS}
                cols={3}
                source="Finish"
              />
              <OverrideNumericControl
                overrideKey="borderOpacityPct"
                label="Border Opacity"
                defaultValue={100}
                step={5}
                unit="%"
                source="Finish"
              />
            </div>
          </ControlSection>
        </div>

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
              source="Finish"
            />
            <OverrideNumericControl
              overrideKey="glassBlurPx"
              label="Glass Blur"
              defaultValue={defaultGlassBlur}
              step={2}
              unit="px"
              presets={GLASS_BLUR_PRESETS}
              source="Material"
            />
            <OverrideChipGroup
              overrideKey="elevation"
              label="Elevation"
              options={ELEVATION_OPTIONS}
              cols={3}
              source="Finish"
            />
            <OverrideNumericControl
              overrideKey="elevationStrengthPct"
              label="Elevation Strength"
              defaultValue={100}
              step={10}
              unit="%"
              presets={ELEVATION_STRENGTH_PRESETS}
              source="Finish"
            />
            <OverrideNumericControl
              overrideKey="elevationDepthPx"
              label="Elevation Depth"
              defaultValue={defaultElevationDepth}
              step={2}
              unit="px"
              source="Finish"
            />
            <OverrideChipGroup
              overrideKey="darkElevation"
              label="Dark Elevation"
              options={DARK_ELEVATION_OPTIONS}
              cols={3}
              source="Finish"
            />
            <OverrideChipGroup
              overrideKey="surfaceContour"
              label="Surface Contour"
              options={SURFACE_CONTOUR_OPTIONS}
              cols={2}
              source="Finish"
            />
            <OverrideNumericControl
              overrideKey="contourStrengthPct"
              label="Contour Strength"
              defaultValue={surfaceContour === "pillow" ? 50 : 0}
              step={5}
              unit="%"
              source="Finish"
            />
            <OverrideChipGroup
              overrideKey="controlBevel"
              label="Control Bevel"
              options={CONTROL_BEVEL_OPTIONS}
              cols={2}
              source="Finish"
            />
            <OverrideNumericControl
              overrideKey="bevelDepthPct"
              label="Bevel Depth"
              defaultValue={controlBevel === "none" ? 0 : 50}
              step={5}
              unit="%"
              source="Finish"
            />
            <OverrideChipGroup
              overrideKey="specularRim"
              label="Specular Rim"
              options={SPECULAR_RIM_OPTIONS}
              cols={3}
              source="Finish"
            />
            <OverrideNumericControl
              overrideKey="specularIntensityPct"
              label="Specular Intensity"
              defaultValue={
                specularRim === "crisp"
                  ? 100
                  : specularRim === "subtle"
                    ? 50
                    : 0
              }
              step={5}
              unit="%"
              source="Finish"
            />
            <OverrideChipGroup
              overrideKey="lightAngle"
              label="Light Angle"
              options={LIGHT_ANGLE_OPTIONS}
              cols={2}
              source="Finish"
            />
            <OverrideNumericControl
              overrideKey="lightAngleDeg"
              label="Light Azimuth"
              defaultValue={defaultLightDeg}
              step={15}
              unit="°"
              source="Finish"
            />
            <OverrideChipGroup
              overrideKey="shadowTint"
              label="Shadow Tint"
              options={SHADOW_TINT_OPTIONS}
              cols={3}
              source="Finish"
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
