// Orthogonal Design Axis value lists, 3-scale Framing composition model,
// composable ApplyScope domain masks, continuous pin bounds, and resolved
// surface-physics types.
//
// Contract:
// - Imports nothing (ADR 0003 `types` layer).
// - Each axis has one `as const` list here; its TypeScript union, runtime
//   validators (stores/persisted-state.ts), derivation (utils/derive-surface.ts),
//   and exports derive from it.
// - `FINISHES[0]` is `"flat"` (neutral baseline).
// - `LEGAL_FRAME_COMPOSITIONS` pins the 8 canonical 1-click recipes at indices
//   `0..7` followed by the remaining 42 legal asymmetric tuples at `8..49`.
// - Every exported type, interface, and member carries TSDoc so public API
//   documentation checks (`public-api-docs.test.ts`) stay green.

/** Ordered list of the five atomic Theme domains. */
export const THEME_DOMAINS = [
  "color",
  "typography",
  "framing",
  "finish",
  "interaction",
] as const

/** Identifier of one of the five atomic Theme domains. */
export type ThemeDomain = (typeof THEME_DOMAINS)[number]

/**
 * Composable commit-time domain mask controlling which atomic Theme domains a
 * Preset apply updates. Always a non-empty subset of `ThemeDomain`.
 */
export type ApplyScope = readonly ThemeDomain[]

/** One-click ApplyScope shortcut replacing all five domains and overrides. */
export const APPLY_SCOPE_FULL: ApplyScope = [
  "color",
  "typography",
  "framing",
  "finish",
  "interaction",
]

/** One-click ApplyScope shortcut replacing Visual Identity (Color & Typography). */
export const APPLY_SCOPE_VISUAL_IDENTITY: ApplyScope = ["color", "typography"]

/** One-click ApplyScope shortcut replacing Surface Architecture (Framing & Finish). */
export const APPLY_SCOPE_SURFACE_ARCHITECTURE: ApplyScope = [
  "framing",
  "finish",
]

/**
 * Canonicalize an `ApplyScope` into deduplicated `THEME_DOMAINS` order, falling
 * back to `APPLY_SCOPE_FULL` when given an empty list.
 */
export function normalizeApplyScope(scope: ApplyScope): ApplyScope {
  const present = new Set<ThemeDomain>(scope)
  const ordered = THEME_DOMAINS.filter((domain) => present.has(domain))
  return ordered.length > 0 ? ordered : APPLY_SCOPE_FULL
}

/** Whether `scope` includes all five atomic Theme domains. */
export function isFullApplyScope(scope: ApplyScope): boolean {
  if (scope.length < THEME_DOMAINS.length) return false
  const present = new Set<ThemeDomain>(scope)
  return THEME_DOMAINS.every((domain) => present.has(domain))
}

/** Allowed values for Neutral Tint. */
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

/** Allowed values for Contrast Level. */
export const CONTRAST_LEVELS = ["soft", "standard", "high"] as const

/** Target foreground-to-surface contrast tier. */
export type ContrastLevel = (typeof CONTRAST_LEVELS)[number]

/** Allowed values for Macro App Shell layout mode. */
export const APP_SHELL_MODES = ["auto", "docked", "floating", "inset"] as const

/** Macro application-chrome sidebar shell geometry (`"auto"` omits `data-ui-shell`). */
export type AppShellMode = (typeof APP_SHELL_MODES)[number]

/** Allowed values for Macro Page Sections layout architecture. */
export const PAGE_SECTION_STYLES = [
  "open",
  "rails",
  "crosshairs",
  "ruled",
  "boxed",
] as const

/** Macro editorial/app page-section rhythm and guide-rail geometry (`"open"` omits `data-ui-page`). */
export type PageSectionStyle = (typeof PAGE_SECTION_STYLES)[number]

/** Allowed values for Meso Container Framing outer envelopes. */
export const FRAME_ENVELOPES = [
  "unified",
  "nested",
  "split",
  "immersive",
  "open",
] as const

/** Outer container anatomy envelope for Meso Container Framing. */
export type FrameEnvelope = (typeof FRAME_ENVELOPES)[number]

/** Allowed values for Meso Container Framing header and footer caps. */
export const FRAME_CAPS = [
  "integrated",
  "nested",
  "segmented",
  "outboard",
  "detached",
  "sleeve",
  "immersive",
] as const

/** Header or footer cap attachment mode within a Meso Container Framing envelope. */
export type FrameCap = (typeof FRAME_CAPS)[number]

/** Canonical 1-click Container Framing recipe names. */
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

/** Named 1-click Meso Container Framing recipe. */
export type ContainerFraming = (typeof CONTAINER_FRAMINGS)[number]

/** Valid 3-scale Meso Container Framing tuple (`envelope × header × footer`). */
export interface FrameComposition {
  /** Outer container anatomy envelope. */
  envelope: FrameEnvelope
  /** Header cap attachment mode compatible with `envelope`. */
  header: FrameCap
  /** Footer cap attachment mode compatible with `envelope`. */
  footer: FrameCap
}

/** Compatible header and footer caps allowed for each outer FrameEnvelope (50 tuples total). */
export const ENVELOPE_COMPATIBLE_CAPS: Readonly<
  Record<FrameEnvelope, readonly FrameCap[]>
> = {
  unified: ["integrated"],
  nested: ["integrated", "nested"],
  split: ["integrated", "segmented", "outboard", "detached", "sleeve"],
  immersive: ["integrated", "immersive"],
  open: ["integrated", "outboard", "segmented", "detached"],
}

/** Default cap promoted when switching into an envelope from an incompatible cap or `"unified"`. */
export const ENVELOPE_DEFAULT_CAP: Readonly<Record<FrameEnvelope, FrameCap>> = {
  unified: "integrated",
  nested: "nested",
  split: "segmented",
  immersive: "immersive",
  open: "integrated",
}

/** Eight canonical 1-click Container Framing recipes mapped to their exact 3-token tuples. */
export const FRAMING_RECIPES: Readonly<
  Record<ContainerFraming, Readonly<FrameComposition>>
> = {
  unified: { envelope: "unified", header: "integrated", footer: "integrated" },
  nested: { envelope: "nested", header: "nested", footer: "nested" },
  segmented: { envelope: "split", header: "segmented", footer: "segmented" },
  outboard: { envelope: "split", header: "outboard", footer: "outboard" },
  detached: { envelope: "split", header: "integrated", footer: "detached" },
  open: { envelope: "open", header: "integrated", footer: "integrated" },
  sleeve: { envelope: "split", header: "integrated", footer: "sleeve" },
  immersive: {
    envelope: "immersive",
    header: "immersive",
    footer: "immersive",
  },
}

function buildLegalFrameCompositions(): readonly Readonly<FrameComposition>[] {
  const result: Readonly<FrameComposition>[] = []
  const seen = new Set<string>()
  const push = (tuple: Readonly<FrameComposition>) => {
    const key = `${tuple.envelope}|${tuple.header}|${tuple.footer}`
    if (seen.has(key)) return
    seen.add(key)
    result.push(tuple)
  }

  // Indices 0..7: the 8 canonical 1-click recipes in CONTAINER_FRAMINGS order.
  for (const recipeId of CONTAINER_FRAMINGS) {
    push(FRAMING_RECIPES[recipeId])
  }
  // Indices 8..49: remaining 42 legal asymmetric tuples in canonical order.
  for (const envelope of FRAME_ENVELOPES) {
    const caps = ENVELOPE_COMPATIBLE_CAPS[envelope]
    for (const header of caps) {
      for (const footer of caps) {
        push({ envelope, header, footer })
      }
    }
  }
  return result
}

/**
 * All 50 legal `FrameEnvelope × compatible header × compatible footer` tuples
 * in canonical append-only order (`0..7` canonical recipes, `8..49` asymmetric).
 */
export const LEGAL_FRAME_COMPOSITIONS: readonly Readonly<FrameComposition>[] =
  /* @__PURE__ */ buildLegalFrameCompositions()

/** Check whether `(envelope, header, footer)` is one of the 50 legal framing tuples. */
export function isValidFrameComposition(
  envelope: FrameEnvelope,
  header: FrameCap,
  footer: FrameCap
): boolean {
  const allowed = ENVELOPE_COMPATIBLE_CAPS[envelope]
  return allowed.includes(header) && allowed.includes(footer)
}

/** Coerce any incompatible cap in `(envelope, header, footer)` to `ENVELOPE_DEFAULT_CAP[envelope]`. */
export function coerceFrameComposition(
  envelope: FrameEnvelope,
  header: FrameCap,
  footer: FrameCap
): FrameComposition {
  const allowed = ENVELOPE_COMPATIBLE_CAPS[envelope]
  const fallback = ENVELOPE_DEFAULT_CAP[envelope]
  return {
    envelope,
    header: allowed.includes(header) ? header : fallback,
    footer: allowed.includes(footer) ? footer : fallback,
  }
}

/**
 * Coerce header and footer caps when interactively switching envelopes:
 * - Switching to `"unified"` sets both caps to `"integrated"`.
 * - Leaving `"unified"` promotes both caps to `ENVELOPE_DEFAULT_CAP[nextEnvelope]`.
 * - Switching between multi-cap envelopes preserves compatible caps and coerces
 *   only incompatible caps to `ENVELOPE_DEFAULT_CAP[nextEnvelope]`.
 */
export function coerceFrameEnvelopeSwitch(
  prev: Readonly<FrameComposition>,
  nextEnvelope: FrameEnvelope
): FrameComposition {
  if (nextEnvelope === "unified") {
    return { envelope: "unified", header: "integrated", footer: "integrated" }
  }
  if (prev.envelope === "unified") {
    const defaultCap = ENVELOPE_DEFAULT_CAP[nextEnvelope]
    return { envelope: nextEnvelope, header: defaultCap, footer: defaultCap }
  }
  return coerceFrameComposition(nextEnvelope, prev.header, prev.footer)
}

/** Match a `FrameComposition` back to one of the 8 canonical 1-click recipes, or `null`. */
export function matchFramingRecipe(
  composition: Readonly<FrameComposition>
): ContainerFraming | null {
  for (const recipeId of CONTAINER_FRAMINGS) {
    const recipe = FRAMING_RECIPES[recipeId]
    if (
      recipe.envelope === composition.envelope &&
      recipe.header === composition.header &&
      recipe.footer === composition.footer
    ) {
      return recipeId
    }
  }
  return null
}

/** Format a `FrameComposition` into the 3-token `data-ui-framing` wire attribute string. */
export function formatFramingAttr(
  composition: Readonly<FrameComposition>
): string {
  return `e-${composition.envelope} h-${composition.header} f-${composition.footer}`
}

const FRAME_ENVELOPE_SET: ReadonlySet<string> = /* @__PURE__ */ new Set(
  FRAME_ENVELOPES
)
const FRAME_CAP_SET: ReadonlySet<string> = /* @__PURE__ */ new Set(FRAME_CAPS)

/**
 * Parse a 3-token `data-ui-framing` attribute (`e-<env> h-<head> f-<foot>`,
 * tokens accepted in any order) and validate it against the 50 legal tuples.
 * Returns `null` for malformed or illegal combinations.
 */
export function parseFramingAttr(value: string): FrameComposition | null {
  const tokens = value.trim().split(/\s+/).filter(Boolean)
  if (tokens.length !== 3) return null
  let envelope: FrameEnvelope | undefined
  let header: FrameCap | undefined
  let footer: FrameCap | undefined

  for (const token of tokens) {
    if (token.startsWith("e-")) {
      const candidate = token.slice(2)
      if (envelope !== undefined || !FRAME_ENVELOPE_SET.has(candidate)) {
        return null
      }
      envelope = candidate as FrameEnvelope
    } else if (token.startsWith("h-")) {
      const candidate = token.slice(2)
      if (header !== undefined || !FRAME_CAP_SET.has(candidate)) {
        return null
      }
      header = candidate as FrameCap
    } else if (token.startsWith("f-")) {
      const candidate = token.slice(2)
      if (footer !== undefined || !FRAME_CAP_SET.has(candidate)) {
        return null
      }
      footer = candidate as FrameCap
    } else {
      return null
    }
  }

  if (!envelope || !header || !footer) return null
  if (!isValidFrameComposition(envelope, header, footer)) return null
  return { envelope, header, footer }
}

/** Allowed values for Control Shape. */
export const CONTROL_SHAPES = ["matched", "pill"] as const

/** Silhouette proportion of interactive controls relative to container radii. */
export type ControlShape = (typeof CONTROL_SHAPES)[number]

/** Allowed values for Density. */
export const DENSITIES = ["compact", "standard", "comfortable"] as const

/** Spacing and control-height density tier. */
export type Density = (typeof DENSITIES)[number]

/** Allowed values for Finish profile (`"flat"` is index `0`). */
export const FINISHES = [
  "flat",
  "hairline",
  "soft",
  "machined",
  "glazed",
  "molded",
  "graphic",
] as const

/** Coupled surface-physics profile setting coordinated unpinned defaults. */
export type Finish = (typeof FINISHES)[number]

/** Allowed values for Field Fill. */
export const FIELD_FILLS = [
  "outlined",
  "filled",
  "underlined",
  "ghost",
] as const

/** Visual treatment scoped strictly to form data-entry fields. */
export type FieldFill = (typeof FIELD_FILLS)[number]

/** Allowed values for Typography Pairing. */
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

/** Allowed values for Optical Tracking. */
export const OPTICAL_TRACKINGS = ["tight", "normal", "wide"] as const

/** Size-coupled optical letter-spacing tier. */
export type OpticalTracking = (typeof OPTICAL_TRACKINGS)[number]

/** Allowed values for Motion. */
export const MOTIONS = ["instant", "crisp", "fluid", "bouncy"] as const

/** Transition duration and easing cadence across interactive elements. */
export type Motion = (typeof MOTIONS)[number]

// --- Discrete surface physics & precision pin types --------------------------

/** Allowed values for Accent Chroma. */
export const ACCENT_CHROMAS = [
  "monochrome",
  "muted",
  "balanced",
  "vivid",
] as const

/** Perceptual colorfulness tier of accent tokens in OKLCH. */
export type AccentChroma = (typeof ACCENT_CHROMAS)[number]

/** Allowed values for Region Polarity. */
export const REGION_POLARITIES = [
  "matched",
  "synced-sidebar",
  "inverted-sidebar",
  "inverted-overlays",
] as const

/** Whether secondary regions (sidebar, floating overlays) match, sync with, or invert canvas polarity. */
export type RegionPolarity = (typeof REGION_POLARITIES)[number]

/** Allowed values for Corner Shape. */
export const CORNER_SHAPES = ["round", "squircle", "chamfer"] as const

/** Geometric curvature of container and control corners. */
export type CornerShape = (typeof CORNER_SHAPES)[number]

/** Allowed values for Border Style. */
export const BORDER_STYLES = ["solid", "hairline-ring", "dashed"] as const

/** Structural stroke rendering strategy for container borders. */
export type BorderStyle = (typeof BORDER_STYLES)[number]

/** Allowed values for Radius Mode. */
export const RADIUS_MODES = ["concentric", "uniform"] as const

/** Whether nested radii compute concentrically from padding and border width or stay uniform. */
export type RadiusMode = (typeof RADIUS_MODES)[number]

/** Allowed values for Material. */
export const MATERIALS = ["opaque", "frosted", "liquid-glass"] as const

/** Optical transmission medium of raised and floating surfaces. */
export type Material = (typeof MATERIALS)[number]

/** Allowed values for Elevation. */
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

/** Allowed values for Dark Elevation. */
export const DARK_ELEVATIONS = [
  "luminance-step",
  "border-rim",
  "shadow",
] as const

/** Separation strategy applied to raised surfaces in dark Color mode. */
export type DarkElevation = (typeof DARK_ELEVATIONS)[number]

/** Allowed values for Surface Contour. */
export const SURFACE_CONTOURS = ["flat", "pillow"] as const

/** Micro-curvature across a raised surface's face. */
export type SurfaceContour = (typeof SURFACE_CONTOURS)[number]

/** Allowed values for Control Bevel. */
export const CONTROL_BEVELS = ["none", "subtle", "machined", "press"] as const

/** Directional edge lighting and tactile press travel on interactive controls. */
export type ControlBevel = (typeof CONTROL_BEVELS)[number]

/** Allowed values for Specular Rim. */
export const SPECULAR_RIMS = ["off", "subtle", "crisp"] as const

/** Directional light-catching edge highlight on surfaces and controls. */
export type SpecularRim = (typeof SPECULAR_RIMS)[number]

/** Allowed values for Light Angle. */
export const LIGHT_ANGLES = ["overhead", "top-left"] as const

/** Virtual light source direction driving directional shadows and specular rims. */
export type LightAngle = (typeof LIGHT_ANGLES)[number]

/** Allowed values for Shadow Tint. */
export const SHADOW_TINTS = [
  "neutral",
  "surface-tinted",
  "accent-tinted",
] as const

/** Chromatic tint strategy for derived elevation shadows. */
export type ShadowTint = (typeof SHADOW_TINTS)[number]

/** Allowed values for Type Scale. */
export const TYPE_SCALES = ["compact", "standard", "expressive"] as const

/** Heading and display typography scale tier. */
export type TypeScale = (typeof TYPE_SCALES)[number]

/** Allowed values for Heading Weight. */
export const HEADING_WEIGHTS = ["400", "500", "600", "700"] as const

/** Font weight token for heading typography. */
export type HeadingWeight = (typeof HEADING_WEIGHTS)[number]

/** Allowed values for Icon Stroke. */
export const ICON_STROKES = ["1.25", "1.5", "1.75", "2"] as const

/** Stroke width token for vector icons. */
export type IconStroke = (typeof ICON_STROKES)[number]

/** Allowed values for State Response. */
export const STATE_RESPONSES = [
  "surface-tint",
  "border-brighten",
  "press-depress",
  "lift",
  "invert",
] as const

/** Visual reaction of interactive elements to hover and active states. */
export type StateResponse = (typeof STATE_RESPONSES)[number]

/** Allowed values for Focus Ring. */
export const FOCUS_RINGS = [
  "offset-ring",
  "soft-glow",
  "solid-outline",
  "high-contrast",
] as const

/** Keyboard `:focus-visible` indicator style. */
export type FocusRing = (typeof FOCUS_RINGS)[number]

/**
 * Complete resolved discrete surface physics (all 20 fields), computed
 * read-only from the five orthogonal domains and any Explicit Pins.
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

/**
 * Continuous numeric precision pin keys across Framing & Geometry and
 * Finish & Depth.
 */
export type ContinuousOverrideKey =
  | "borderOpacityPct"
  | "elevationStrengthPct"
  | "elevationDepthPx"
  | "contourStrengthPct"
  | "bevelDepthPct"
  | "specularIntensityPct"
  | "glassBlurPx"
  | "lightAngleDeg"
  | "radiusOuterPx"
  | "radiusInnerPx"
  | "segmentedGapPx"

/** Ordered list of all 11 continuous numeric precision pin keys. */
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

/** Valid numeric `[min, max]` bounds for every continuous precision pin. */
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

/** The conditional `data-ui-*` attributes emitted on `<html>` only when active (ADR 0004). */
const CONDITIONAL_DATA_UI_ATTRIBUTES = [
  "data-ui-region-polarity",
  "data-ui-shell",
  "data-ui-page",
  "data-ui-families",
] as const

/** All managed `data-ui-*` attributes written by `apply-theme` and the pre-paint head script (`<= 20 / 20`). */
export const KNOWN_DATA_UI_ATTRIBUTES = [
  ...ALWAYS_DATA_UI_ATTRIBUTES,
  ...CONDITIONAL_DATA_UI_ATTRIBUTES,
] as const

/** Pre-extracted Google font family names per Color mode for pre-paint `<link>` loading. */
export interface ResolvedRestoreFonts {
  /** Deduplicated Google font families needed in light Color mode (`<= 4`). */
  readonly light: readonly string[]
  /** Deduplicated Google font families needed in dark Color mode (`<= 4`). */
  readonly dark: readonly string[]
}

/**
 * Schema-agnostic pre-paint restore payload embedded inside `<ns>:editor` for
 * the isolated head script (`utils/theme-script.ts`): validated `data-ui-*`
 * attributes, mode-shared and per-mode CSS custom properties (keys without
 * leading `--`, with opposing-mode `initial` resets), and pre-extracted
 * active-mode Google font family names.
 */
export interface ResolvedRestoreCache {
  /** Validated `data-ui-*` attribute map applied to `<html>` before paint. */
  readonly attrs: Readonly<Record<string, string>>
  /** CSS variables shared by both light and dark modes (keys without `--`). */
  readonly common: Readonly<Record<string, string>>
  /** Light-mode-specific CSS variables and opposing-mode `initial` resets (keys without `--`). */
  readonly light: Readonly<Record<string, string>>
  /** Dark-mode-specific CSS variables and opposing-mode `initial` resets (keys without `--`). */
  readonly dark: Readonly<Record<string, string>>
  /** Single-mode light-only Host-owned optional tokens scoped off `.dark` (keys without `--`). */
  readonly lightOnly?: Readonly<Record<string, string>>
  /** Single-mode dark-only Host-owned optional tokens scoped off light `:root` (keys without `--`). */
  readonly darkOnly?: Readonly<Record<string, string>>
  /** Pre-extracted Google font family names per Color mode (`<= 4` per mode). */
  readonly fonts: ResolvedRestoreFonts
}
