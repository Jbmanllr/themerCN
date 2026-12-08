// Layer 2 orthogonal Design Axes and Layer 3 derived/overrideable surface
// physics types and canonical value lists.
//
// Contract:
// - Imports nothing (ADR 0003 `types` layer).
// - Each axis has one `as const` list here; its TypeScript union, runtime
//   validators (stores/persisted-state.ts), derivation (utils/derive-surface.ts),
//   and exports derive from it.
// - `FINISHES[0]` is `"flat"` (neutral legacy baseline).
// - Every exported type, interface, and member carries TSDoc so public API
//   documentation checks (`public-api-docs.test.ts`) stay green.

/** Allowed values for Layer 2 Neutral Tint. */
export const NEUTRAL_TINTS = [
  "auto",
  "neutral",
  "warm",
  "cool",
  "sage",
  "mauve",
] as const

/** Subtle chromatic cast applied across a Theme's neutral ramp. */
export type NeutralTint = (typeof NEUTRAL_TINTS)[number]

/** Allowed values for Layer 2 Contrast Level. */
export const CONTRAST_LEVELS = ["soft", "standard", "high"] as const

/** Target foreground-to-surface contrast tier. */
export type ContrastLevel = (typeof CONTRAST_LEVELS)[number]

/** Allowed values for Layer 2 Container Framing. */
export const CONTAINER_FRAMINGS = [
  "unified",
  "nested",
  "segmented",
  "outboard",
  "detached",
  "open",
  "sleeve",
  "immersive",
] as const

/** Spatial partition of container anatomy into surfaces, borders, and gaps. */
export type ContainerFraming = (typeof CONTAINER_FRAMINGS)[number]

/** Allowed values for Layer 2 Control Shape. */
export const CONTROL_SHAPES = ["matched", "pill"] as const

/** Silhouette proportion of interactive controls relative to container radii. */
export type ControlShape = (typeof CONTROL_SHAPES)[number]

/** Allowed values for Layer 2 Density. */
export const DENSITIES = ["compact", "standard", "comfortable"] as const

/** Spacing and control-height density tier. */
export type Density = (typeof DENSITIES)[number]

/** Allowed values for Layer 2 Finish (`"flat"` is index `0`). */
export const FINISHES = [
  "flat",
  "hairline",
  "soft",
  "machined",
  "glazed",
  "molded",
  "graphic",
] as const

/** Coupled Layer 2 surface-physics profile setting coordinated Layer 3 defaults. */
export type Finish = (typeof FINISHES)[number]

/** Allowed values for Layer 2 Field Fill. */
export const FIELD_FILLS = [
  "outlined",
  "filled",
  "underlined",
  "ghost",
] as const

/** Visual treatment scoped strictly to form data-entry fields. */
export type FieldFill = (typeof FIELD_FILLS)[number]

/** Allowed values for Layer 2 Typography Pairing. */
export const TYPOGRAPHY_PAIRINGS = [
  "system",
  "geometric",
  "editorial",
  "technical",
  "rounded",
  "custom",
] as const

/** Curated font-family stack pairing across sans, heading, serif, and mono slots. */
export type TypographyPairing = (typeof TYPOGRAPHY_PAIRINGS)[number]

/** Allowed values for Layer 2 Optical Tracking. */
export const OPTICAL_TRACKINGS = ["tight", "normal", "wide"] as const

/** Size-coupled optical letter-spacing tier. */
export type OpticalTracking = (typeof OPTICAL_TRACKINGS)[number]

/** Allowed values for Layer 2 Motion. */
export const MOTIONS = ["instant", "crisp", "fluid", "bouncy"] as const

/** Transition duration and easing cadence across interactive elements. */
export type Motion = (typeof MOTIONS)[number]

/**
 * Layer 2 orthogonal Design Axes stored on every Theme. Lower-level surface
 * physics and derived semantic CSS custom properties compute from these ten
 * axes unless explicitly unlocked in `overrides`.
 */
export interface ThemeDesignAxes {
  /** Chromatic tint cast across neutral surfaces and borders. */
  neutralTint: NeutralTint
  /** Foreground-to-surface contrast tier and high-contrast focus defaults. */
  contrastLevel: ContrastLevel
  /** Container anatomy partition across surfaces, borders, and gaps. */
  framing: ContainerFraming
  /** Interactive control silhouette (`"matched"` or `"pill"`). */
  controlShape: ControlShape
  /** Spacing, padding, and control-height density tier. */
  density: Density
  /** Coupled surface-physics profile (`"flat"` default). */
  finish: Finish
  /** Visual fill treatment scoped to form fields. */
  fieldFill: FieldFill
  /** Curated typography stack pairing (`"custom"` when fonts are edited manually). */
  typographyPairing: TypographyPairing
  /** Size-coupled optical tracking tier. */
  opticalTracking: OpticalTracking
  /** Transition cadence and easing profile. */
  motion: Motion
}

/** Union of all ten Layer 2 Design Axis property keys. */
export type DesignAxisKey = keyof ThemeDesignAxes

/** Ordered list of all ten Layer 2 Design Axis keys. */
export const DESIGN_AXIS_KEYS = [
  "neutralTint",
  "contrastLevel",
  "framing",
  "controlShape",
  "density",
  "finish",
  "fieldFill",
  "typographyPairing",
  "opticalTracking",
  "motion",
] as const satisfies readonly DesignAxisKey[]

/** Neutral Layer 2 Design Axes baseline (used by legacy and default Themes). */
export const DEFAULT_DESIGN_AXES: Readonly<ThemeDesignAxes> = {
  neutralTint: "neutral",
  contrastLevel: "standard",
  framing: "unified",
  controlShape: "matched",
  density: "standard",
  finish: "flat",
  fieldFill: "outlined",
  typographyPairing: "system",
  opticalTracking: "normal",
  motion: "crisp",
}

// --- Layer 3 discrete surface physics & expert controls ----------------------

/** Allowed values for Layer 3 Accent Chroma. */
export const ACCENT_CHROMAS = [
  "monochrome",
  "muted",
  "balanced",
  "vivid",
] as const

/** Perceptual colorfulness tier of accent tokens in OKLCH. */
export type AccentChroma = (typeof ACCENT_CHROMAS)[number]

/** Allowed values for Layer 3 Region Polarity. */
export const REGION_POLARITIES = [
  "matched",
  "synced-sidebar",
  "inverted-sidebar",
  "inverted-overlays",
] as const

/** Whether secondary regions (sidebar, floating overlays) match or invert canvas polarity. */
export type RegionPolarity = (typeof REGION_POLARITIES)[number]

/** Allowed values for Layer 3 Corner Shape. */
export const CORNER_SHAPES = ["round", "squircle", "chamfer"] as const

/** Geometric curvature of container and control corners. */
export type CornerShape = (typeof CORNER_SHAPES)[number]

/** Allowed values for Layer 3 Border Style. */
export const BORDER_STYLES = ["solid", "hairline-ring", "dashed"] as const

/** Structural stroke rendering strategy for container borders. */
export type BorderStyle = (typeof BORDER_STYLES)[number]

/** Allowed values for Layer 3 Radius Mode. */
export const RADIUS_MODES = ["concentric", "uniform"] as const

/** Whether nested radii compute concentrically from padding and border width or stay uniform. */
export type RadiusMode = (typeof RADIUS_MODES)[number]

/** Allowed values for Layer 3 Material. */
export const MATERIALS = ["opaque", "frosted", "liquid-glass"] as const

/** Optical transmission medium of raised and floating surfaces. */
export type Material = (typeof MATERIALS)[number]

/** Allowed values for Layer 3 Elevation. */
export const ELEVATIONS = [
  "none",
  "hairline",
  "soft",
  "diffused",
  "stepped",
  "hard",
] as const

/** Unsigned separation mechanism for raised and floating surfaces. */
export type Elevation = (typeof ELEVATIONS)[number]

/** Allowed values for Layer 3 Dark Elevation. */
export const DARK_ELEVATIONS = [
  "luminance-step",
  "border-rim",
  "shadow",
] as const

/** Separation strategy applied to raised surfaces in dark Color mode. */
export type DarkElevation = (typeof DARK_ELEVATIONS)[number]

/** Allowed values for Layer 3 Surface Contour. */
export const SURFACE_CONTOURS = ["flat", "pillow"] as const

/** Micro-curvature across a raised surface's face. */
export type SurfaceContour = (typeof SURFACE_CONTOURS)[number]

/** Allowed values for Layer 3 Control Bevel. */
export const CONTROL_BEVELS = ["none", "subtle", "machined", "press"] as const

/** Directional edge lighting and tactile press travel on interactive controls. */
export type ControlBevel = (typeof CONTROL_BEVELS)[number]

/** Allowed values for Layer 3 Specular Rim. */
export const SPECULAR_RIMS = ["off", "subtle", "crisp"] as const

/** Directional light-catching edge highlight on surfaces and controls. */
export type SpecularRim = (typeof SPECULAR_RIMS)[number]

/** Allowed values for Layer 3 Light Angle. */
export const LIGHT_ANGLES = ["overhead", "top-left"] as const

/** Virtual light source direction driving directional shadows and specular rims. */
export type LightAngle = (typeof LIGHT_ANGLES)[number]

/** Allowed values for Layer 3 Shadow Tint. */
export const SHADOW_TINTS = [
  "neutral",
  "surface-tinted",
  "accent-tinted",
] as const

/** Chromatic tint strategy for derived elevation shadows. */
export type ShadowTint = (typeof SHADOW_TINTS)[number]

/** Allowed values for Layer 3 Type Scale. */
export const TYPE_SCALES = ["compact", "standard", "expressive"] as const

/** Heading and display typography scale tier. */
export type TypeScale = (typeof TYPE_SCALES)[number]

/** Allowed values for Layer 3 Heading Weight. */
export const HEADING_WEIGHTS = ["400", "500", "600", "700"] as const

/** Font weight token for heading typography. */
export type HeadingWeight = (typeof HEADING_WEIGHTS)[number]

/** Allowed values for Layer 3 Icon Stroke. */
export const ICON_STROKES = ["1.25", "1.5", "1.75", "2"] as const

/** Stroke width token for vector icons. */
export type IconStroke = (typeof ICON_STROKES)[number]

/** Allowed values for Layer 3 State Response. */
export const STATE_RESPONSES = [
  "surface-tint",
  "border-brighten",
  "press-depress",
  "lift",
  "invert",
] as const

/** Visual reaction of interactive elements to hover and active states. */
export type StateResponse = (typeof STATE_RESPONSES)[number]

/** Allowed values for Layer 3 Focus Ring. */
export const FOCUS_RINGS = [
  "offset-ring",
  "soft-glow",
  "solid-outline",
  "high-contrast",
] as const

/** Keyboard `:focus-visible` indicator style. */
export type FocusRing = (typeof FOCUS_RINGS)[number]

/**
 * Complete resolved Layer 3 discrete surface physics (all 20 derived fields),
 * computed from Layer 2 `ThemeDesignAxes` and any unlocked `ThemeExpertOverrides`.
 */
export interface ResolvedSurfacePhysics {
  /** Accent chroma tier in OKLCH. */
  accentChroma: AccentChroma
  /** Polarity strategy for secondary regions (sidebar, overlays). */
  regionPolarity: RegionPolarity
  /** Corner geometric curvature. */
  cornerShape: CornerShape
  /** Container border stroke thickness as a CSS length (e.g. `"1px"`). */
  borderWidth: string
  /** Container border rendering style. */
  borderStyle: BorderStyle
  /** Concentric vs uniform nested radius calculation mode. */
  radiusMode: RadiusMode
  /** Outer-to-inner frame padding as a CSS length (e.g. `"6px"`). */
  framePad: string
  /** Surface optical transmission medium. */
  material: Material
  /** Raised surface elevation mechanism. */
  elevation: Elevation
  /** Dark-mode raised surface separation strategy. */
  darkElevation: DarkElevation
  /** Raised surface face micro-curvature. */
  surfaceContour: SurfaceContour
  /** Interactive control directional bevel style. */
  controlBevel: ControlBevel
  /** Exposed edge specular rim highlight intensity. */
  specularRim: SpecularRim
  /** Virtual light direction for specular highlights and hard shadows. */
  lightAngle: LightAngle
  /** Chromatic tinting strategy for derived elevation shadows. */
  shadowTint: ShadowTint
  /** Heading and display typography scale tier. */
  typeScale: TypeScale
  /** Font weight token for headings. */
  headingWeight: HeadingWeight
  /** Stroke width token for vector icons. */
  iconStroke: IconStroke
  /** Pointer hover and press response style. */
  stateResponse: StateResponse
  /** Keyboard focus-visible ring style. */
  focusRing: FocusRing
}

/** Ordered list of all 20 discrete Layer 3 override keys. */
export const DISCRETE_OVERRIDE_KEYS = [
  "accentChroma",
  "regionPolarity",
  "cornerShape",
  "borderWidth",
  "borderStyle",
  "radiusMode",
  "framePad",
  "material",
  "elevation",
  "darkElevation",
  "surfaceContour",
  "controlBevel",
  "specularRim",
  "lightAngle",
  "shadowTint",
  "typeScale",
  "headingWeight",
  "iconStroke",
  "stateResponse",
  "focusRing",
] as const satisfies readonly (keyof ResolvedSurfacePhysics)[]

/**
 * Optional Layer 3 continuous numeric precision controls (11 fields). Omitted
 * unless explicitly unlocked by the author or a Preset.
 */
export interface ThemeContinuousOverrides {
  /** Border opacity override in percent (`0`–`100`). */
  borderOpacityPct?: number
  /** Elevation shadow strength multiplier in percent (`0`–`200`). */
  elevationStrengthPct?: number
  /** Elevation drop depth override in pixels (`0`–`64`). */
  elevationDepthPx?: number
  /** Surface contour highlight intensity in percent (`0`–`100`). */
  contourStrengthPct?: number
  /** Control bevel depth intensity in percent (`0`–`100`). */
  bevelDepthPct?: number
  /** Specular rim highlight intensity in percent (`0`–`100`). */
  specularIntensityPct?: number
  /** Backdrop glass blur radius override in pixels (`0`–`48`). */
  glassBlurPx?: number
  /** Virtual light azimuth angle override in degrees (`0`–`360`). */
  lightAngleDeg?: number
  /** Explicit outer container radius override in pixels (`0`–`64`). */
  radiusOuterPx?: number
  /** Explicit inner container radius override in pixels (`0`–`64`). */
  radiusInnerPx?: number
  /** Explicit segmented framing gap override in pixels (`0`–`32`). */
  segmentedGapPx?: number
}

/** Union of all 11 continuous numeric Layer 3 override keys. */
export type ContinuousOverrideKey = keyof ThemeContinuousOverrides

/** Ordered list of all 11 continuous numeric Layer 3 override keys. */
export const CONTINUOUS_OVERRIDE_KEYS = [
  "borderOpacityPct",
  "elevationStrengthPct",
  "elevationDepthPx",
  "contourStrengthPct",
  "bevelDepthPct",
  "specularIntensityPct",
  "glassBlurPx",
  "lightAngleDeg",
  "radiusOuterPx",
  "radiusInnerPx",
  "segmentedGapPx",
] as const satisfies readonly ContinuousOverrideKey[]

/** Valid numeric `[min, max]` bounds for every continuous Layer 3 override. */
export const CONTINUOUS_OVERRIDE_BOUNDS: Readonly<
  Record<ContinuousOverrideKey, readonly [min: number, max: number]>
> = {
  borderOpacityPct: [0, 100],
  elevationStrengthPct: [0, 200],
  elevationDepthPx: [0, 64],
  contourStrengthPct: [0, 100],
  bevelDepthPct: [0, 100],
  specularIntensityPct: [0, 100],
  glassBlurPx: [0, 48],
  lightAngleDeg: [0, 360],
  radiusOuterPx: [0, 64],
  radiusInnerPx: [0, 64],
  segmentedGapPx: [0, 32],
}

/**
 * Sparse Layer 3 overrides on a Theme: only unlocked discrete physics or
 * continuous numeric keys appear here; omitted keys derive from Layer 2 axes.
 */
export interface ThemeExpertOverrides
  extends Partial<ResolvedSurfacePhysics>, ThemeContinuousOverrides {}

/** Union of all 31 Layer 3 override keys (20 discrete + 11 continuous). */
export type ThemeOverrideKey = keyof ThemeExpertOverrides

/**
 * Parent-to-child dependency map: changing a Layer 2 Design Axis via
 * `setDesignAxis` clears its dependent Layer 3 overrides in the same store
 * commit (except `motion`, which clears `stateResponse` only when set to
 * `"instant"`).
 */
export const EXPERT_OVERRIDE_DEPS: Readonly<
  Record<DesignAxisKey, readonly ThemeOverrideKey[]>
> = {
  finish: [
    "material",
    "elevation",
    "darkElevation",
    "surfaceContour",
    "controlBevel",
    "specularRim",
    "borderWidth",
    "borderStyle",
    "cornerShape",
    "lightAngle",
    "shadowTint",
    "stateResponse",
    "iconStroke",
    "framePad",
    "borderOpacityPct",
    "elevationStrengthPct",
    "elevationDepthPx",
    "contourStrengthPct",
    "bevelDepthPct",
    "specularIntensityPct",
    "glassBlurPx",
    "lightAngleDeg",
    "segmentedGapPx",
  ],
  contrastLevel: ["focusRing", "accentChroma", "borderOpacityPct"],
  density: ["framePad", "typeScale", "iconStroke"],
  typographyPairing: ["headingWeight"],
  motion: ["stateResponse"],
  neutralTint: ["shadowTint"],
  framing: [],
  controlShape: [],
  opticalTracking: [],
  fieldFill: [],
}

/** The 16 global `data-ui-*` attributes always emitted on `<html>` (ADR 0004). */
export const ALWAYS_DATA_UI_ATTRIBUTES = [
  "data-ui-framing",
  "data-ui-finish",
  "data-ui-field-fill",
  "data-ui-control-shape",
  "data-ui-density",
  "data-ui-contrast",
  "data-ui-tracking",
  "data-ui-motion",
  "data-ui-corner-shape",
  "data-ui-border-style",
  "data-ui-material",
  "data-ui-contour",
  "data-ui-bevel",
  "data-ui-state-response",
  "data-ui-focus",
  "data-ui-type-scale",
] as const

/** The 4 conditional `data-ui-*` attributes emitted on `<html>` only when active (ADR 0004). */
export const CONDITIONAL_DATA_UI_ATTRIBUTES = [
  "data-ui-region-polarity",
  "data-ui-card-framing",
  "data-ui-button-bevel",
  "data-ui-overlay-material",
] as const

/** All 20 `data-ui-*` attributes managed by `apply-theme` and the pre-paint head script. */
export const KNOWN_DATA_UI_ATTRIBUTES = [
  ...ALWAYS_DATA_UI_ATTRIBUTES,
  ...CONDITIONAL_DATA_UI_ATTRIBUTES,
] as const

/**
 * Write-only pre-paint restore payload embedded inside `<ns>:editor` for the
 * isolated head script (`utils/theme-script.ts`): validated `data-ui-*`
 * attributes plus mode-shared and per-mode derived CSS custom properties
 * (keys without leading `--`).
 */
export interface ResolvedRestoreCache {
  /** Validated `data-ui-*` attribute map applied to `<html>` before paint. */
  readonly attrs: Readonly<Record<string, string>>
  /** Derived CSS variables shared by both light and dark modes (keys without `--`). */
  readonly common: Readonly<Record<string, string>>
  /** Light-mode-specific derived CSS variables and overrides (keys without `--`). */
  readonly light: Readonly<Record<string, string>>
  /** Dark-mode-specific derived CSS variables and overrides (keys without `--`). */
  readonly dark: Readonly<Record<string, string>>
}
