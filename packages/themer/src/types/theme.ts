// The v2 5-domain Theme data model: Color, Typography, Framing & Geometry,
// Finish & Depth, and Motion & Interaction, plus sparse Tier 2 Family
// Overrides, Tier 3 Component Overrides, and the public ThemePreset contract.
//
// Contract:
// - Imports only types from `./design-axes` and `./families` (ADR 0003 `types`).
// - `THEME_COLOR_KEYS` lists the 32 shadcn/ui colour roles (`shadow-color` is
//   never part of Color; it belongs to `finish.shadows`).
// - Optional fields (`checkpoint`, `darkFonts`, `shadows`, `appliedMix`,
//   optional Explicit Pins) MUST be omitted rather than stored as `undefined`
//   own keys so `isDeepEqual` stays exact.
// - Every exported type, interface, and interface member carries TSDoc so
//   `public-api-docs.test.ts` stays green.

import type {
  AccentChroma,
  AppShellMode,
  BorderStyle,
  ContrastLevel,
  ControlBevel,
  ControlShape,
  CornerShape,
  DarkElevation,
  Density,
  Elevation,
  FieldFill,
  Finish,
  FocusRing,
  FrameCap,
  FrameEnvelope,
  HeadingWeight,
  IconStroke,
  LightAngle,
  Material,
  Motion,
  NeutralTint,
  OpticalTracking,
  PageSectionStyle,
  RadiusMode,
  RegionPolarity,
  ShadowTint,
  SpecularRim,
  StateResponse,
  SurfaceContour,
  ThemeDomain,
  TypeScale,
  TypographyPairing,
} from "./design-axes"
import type {
  ThemeComponentOverrides,
  ThemeFamilyOverrides,
} from "./slot-registry"

/**
 * The 32 shadcn/ui colour variable names: the colour family's one source.
 * Every colour union and list derives from it.
 */
export const THEME_COLOR_KEYS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "destructive-foreground",
  "border",
  "input",
  "ring",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
  "sidebar-primary-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
  "sidebar-border",
  "sidebar-ring",
] as const

/** Union of the 32 built-in shadcn/ui colour token keys. */
export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number]

// Style keys that carry a font-family CSS variable name. Line comment so
// size-budgeted head-script and next entries don't carry internal TSDoc.
export const THEME_FONT_KEYS = [
  "font-sans",
  "font-heading",
  "font-serif",
  "font-mono",
] as const

/** CSS variable name (without `--`) for one of the four font slots. */
export type ThemeFontKey = (typeof THEME_FONT_KEYS)[number]

/** Ordered domain slot names for the four Typography font stacks. */
export const FONT_SLOT_KEYS = ["sans", "heading", "serif", "mono"] as const

/** Domain key for one of the four Typography font slots. */
export type FontSlotKey = (typeof FONT_SLOT_KEYS)[number]

/** Maps a Typography domain font slot to its CSS custom property name (without `--`). */
export const FONT_SLOT_TO_CSS_KEY: Readonly<Record<FontSlotKey, ThemeFontKey>> =
  {
    sans: "font-sans",
    heading: "font-heading",
    serif: "font-serif",
    mono: "font-mono",
  }

/** Maps a CSS font variable name (without `--`) back to its Typography domain slot. */
export const CSS_KEY_TO_FONT_SLOT: Readonly<Record<ThemeFontKey, FontSlotKey>> =
  {
    "font-sans": "sans",
    "font-heading": "heading",
    "font-serif": "serif",
    "font-mono": "mono",
  }

/**
 * The six CSS custom properties a custom shadow scale expands from.
 */
export const SHADOW_INPUT_KEYS = [
  "shadow-color",
  "shadow-opacity",
  "shadow-blur",
  "shadow-spread",
  "shadow-offset-x",
  "shadow-offset-y",
] as const

/** CSS variable name (without `--`) for one of the six custom shadow inputs. */
export type ThemeShadowKey = (typeof SHADOW_INPUT_KEYS)[number]

/**
 * Radius, spacing, and letter spacing CSS variable names (without `--`).
 */
const THEME_SPACING_KEYS = ["radius", "spacing", "letter-spacing"] as const

/** CSS variable name (without `--`) for radius, spacing, or letter-spacing. */
export type ThemeSpacingKey = (typeof THEME_SPACING_KEYS)[number]

function joinKeys<const Lists extends readonly (readonly string[])[]>(
  ...lists: Lists
): readonly Lists[number][number][] {
  return lists.flat()
}

/** Every built-in root CSS custom property key across all five domains. */
export const THEME_STYLE_KEYS = /* @__PURE__ */ joinKeys(
  THEME_COLOR_KEYS,
  THEME_FONT_KEYS,
  THEME_SPACING_KEYS,
  SHADOW_INPUT_KEYS
)

/** Active Color mode of a Themed document. */
export type ThemeMode = "light" | "dark"

/**
 * HSL adjustment values for colour manipulation: `hueShift` in degrees, the
 * two scales as multipliers (`1` = unchanged). Neutral is `{ 0, 1, 1 }`.
 */
export interface HSLAdjustments {
  /** Hue rotation in degrees (`-180` to `180`). */
  hueShift: number
  /** Saturation multiplier (`1` = unchanged). */
  saturationScale: number
  /** Lightness multiplier (`1` = unchanged). */
  lightnessScale: number
}

/**
 * Values of Host extra colours (`ThemerProps.extraColors`) keyed by CSS custom
 * property name without `--`. Optional by nature: an unset extra is absent.
 */
type ExtraColorValues = { [extraKey: string]: string | undefined }

/**
 * Complete colour token map for one Color mode: all 32 shadcn/ui colour roles
 * plus any set Host extra colour keys.
 */
export type ThemeColorTokens = Record<ThemeColorKey, string> & ExtraColorValues

/**
 * Partial colour token map for Presets and imports: only the colour roles
 * explicitly declared.
 */
export type PartialThemeColorTokens = Partial<Record<ThemeColorKey, string>> &
  ExtraColorValues

/**
 * Pre-transform authored base colours stored conditionally inside
 * `ThemeColorDomain.checkpoint` ONLY while a reversible colour transform
 * (`neutralTint`, `contrastLevel`, `accentChroma`, or `hslAdjustments`)
 * diverges from its baseline.
 */
export interface ColorTransformCheckpoint {
  /** Pre-transform authored light-mode colour tokens. */
  light: ThemeColorTokens
  /** Pre-transform authored dark-mode colour tokens. */
  dark: ThemeColorTokens
  /** Neutral Tint active when this checkpoint was captured. */
  baseNeutralTint: NeutralTint
  /** Contrast Level active when this checkpoint was captured. */
  baseContrastLevel: ContrastLevel
  /** Accent Chroma active when this checkpoint was captured. */
  baseAccentChroma: AccentChroma
}

/**
 * Domain 1 (**Color**): palette provenance, displayed pre-polarity light and
 * dark colours, OKLCH colour transforms, region polarity, HSL adjustments, and
 * conditional in-domain transform checkpoint.
 */
export interface ThemeColorDomain {
  /** Built-in or Host Color Palette provenance ID (`null` on unmatched raw CSS import). */
  paletteId: string | null
  /** Displayed pre-polarity light-mode colour tokens (32 shadcn roles + set Host extras). */
  light: ThemeColorTokens
  /** Displayed pre-polarity dark-mode colour tokens (32 shadcn roles + set Host extras). */
  dark: ThemeColorTokens
  /** Subtle chromatic cast applied across neutral surfaces and borders. */
  neutralTint: NeutralTint
  /** Foreground-to-surface contrast tier. */
  contrastLevel: ContrastLevel
  /** Perceptual colorfulness tier of accent tokens in OKLCH. */
  accentChroma: AccentChroma
  /** Secondary-region polarity (`synced-sidebar` derives sidebar aliases read-only). */
  regionPolarity: RegionPolarity
  /** HSL adjustment parameters (`{ hueShift: 0, saturationScale: 1, lightnessScale: 1 }` when neutral). */
  hslAdjustments: HSLAdjustments
  /**
   * Conditional authored base colours preserved while any reversible colour
   * transform diverges from baseline; omitted when transforms match baseline.
   */
  checkpoint?: ColorTransformCheckpoint
}

/** Sparse Color domain payload for a `ThemePreset`. */
export interface PartialThemeColorDomain {
  /** Optional Color Palette ID (defaults to `preset.id` when omitted). */
  paletteId?: string | null
  /** Light-mode colour tokens overridden by the Preset. */
  light?: PartialThemeColorTokens
  /** Dark-mode colour tokens overridden by the Preset (omitted keys inherit light, then defaults). */
  dark?: PartialThemeColorTokens
  /** Optional Neutral Tint default for the Preset. */
  neutralTint?: NeutralTint
  /** Optional Contrast Level default for the Preset. */
  contrastLevel?: ContrastLevel
  /** Optional Accent Chroma default for the Preset. */
  accentChroma?: AccentChroma
  /** Optional Region Polarity default for the Preset. */
  regionPolarity?: RegionPolarity
}

/** Complete set of four font-family stacks for one mode. */
export interface ThemeFontSlots {
  /** Primary body sans-serif font stack (`--font-sans`). */
  sans: string
  /** Heading and display font stack (`--font-heading`). */
  heading: string
  /** Serif font stack (`--font-serif`). */
  serif: string
  /** Monospace font stack (`--font-mono`). */
  mono: string
}

/**
 * Domain 2 (**Typography**): curated pairing, four light font slots, sparse
 * dark-mode font overrides, optical tracking, letter spacing, and optional
 * Explicit Pins.
 */
export interface ThemeTypographyDomain {
  /** Curated typography pairing (`"custom"` when fonts are edited manually). */
  pairing: TypographyPairing
  /** Light-mode (and default) font-family stacks across all four slots. */
  fonts: ThemeFontSlots
  /** Sparse dark-mode font overrides; omitted when dark matches `fonts`. */
  darkFonts?: Partial<ThemeFontSlots>
  /** Size-coupled optical tracking tier. */
  opticalTracking: OpticalTracking
  /** Base `--tracking-normal` letter-spacing offset (e.g. `"0em"`). */
  letterSpacing: string
  /** Explicit Pin for heading/display type scale (derives from `framing.density` when omitted). */
  typeScale?: TypeScale
  /** Explicit Pin for heading weight (derives from `typography.pairing` when omitted). */
  headingWeight?: HeadingWeight
  /** Explicit Pin for vector icon stroke width (derives from `finish.profile` when omitted). */
  iconStroke?: IconStroke
}

/** Sparse Typography domain payload for a `ThemePreset`. */
export interface PartialThemeTypographyDomain {
  /** Curated typography pairing identifier. */
  pairing?: TypographyPairing
  /** Light-mode (and default) font-family stacks. */
  fonts?: Partial<ThemeFontSlots>
  /** Sparse dark-mode font overrides for slots differing from `fonts`. */
  darkFonts?: Partial<ThemeFontSlots>
  /** Size-coupled optical tracking tier. */
  opticalTracking?: OpticalTracking
  /** Base `--tracking-normal` letter-spacing offset. */
  letterSpacing?: string
  /** Explicit Pin for heading/display type scale. */
  typeScale?: TypeScale
  /** Explicit Pin for heading weight. */
  headingWeight?: HeadingWeight
  /** Explicit Pin for vector icon stroke width. */
  iconStroke?: IconStroke
}

/**
 * Domain 3 (**Framing & Geometry**): Macro App Shell, Macro Page Sections,
 * Meso 3-scale Container Framing tuple (`envelope × header × footer`),
 * silhouette, corner curvature, radius/spacing/density, and optional Micro
 * geometry Explicit Pins.
 */
export interface ThemeFramingDomain {
  /** Macro App Shell sidebar chrome mode (`"auto"` omits `data-ui-shell`). */
  shell: AppShellMode
  /** Macro Page Sections layout cadence (`"open"` omits `data-ui-page`). */
  page: PageSectionStyle
  /** Meso outer Container Framing envelope. */
  envelope: FrameEnvelope
  /** Meso header cap attachment mode compatible with `envelope`. */
  header: FrameCap
  /** Meso footer cap attachment mode compatible with `envelope`. */
  footer: FrameCap
  /** Interactive control silhouette (`"matched"` or `"pill"`). */
  controlShape: ControlShape
  /** Explicit Pin for corner curvature (derives from `finish.profile` when omitted). */
  cornerShape?: CornerShape
  /** Base `--radius` CSS length (e.g. `"0.625rem"`). */
  radius: string
  /** Base `--spacing` CSS length (e.g. `"0.25rem"`). */
  spacing: string
  /** Spacing and control-height density tier. */
  density: Density
  /** Concentric vs uniform nested radius calculation mode. */
  radiusMode: RadiusMode
  /** Explicit Pin for outer-to-inner frame padding (derives from Finish + density when omitted). */
  framePad?: string
  /** Explicit Pin for outer container radius in pixels (`0`–`64`). */
  radiusOuterPx?: number
  /** Explicit Pin for inner container radius in pixels (`0`–`64`). */
  radiusInnerPx?: number
  /** Explicit Pin for segmented framing gap in pixels (`0`–`32`). */
  segmentedGapPx?: number
}

/** Sparse Framing & Geometry domain payload for a `ThemePreset`. */
export interface PartialThemeFramingDomain {
  /** Macro App Shell sidebar chrome mode. */
  shell?: AppShellMode
  /** Macro Page Sections layout cadence. */
  page?: PageSectionStyle
  /** Meso outer Container Framing envelope. */
  envelope?: FrameEnvelope
  /** Meso header cap attachment mode. */
  header?: FrameCap
  /** Meso footer cap attachment mode. */
  footer?: FrameCap
  /** Interactive control silhouette. */
  controlShape?: ControlShape
  /** Explicit Pin for corner curvature. */
  cornerShape?: CornerShape
  /** Base `--radius` CSS length. */
  radius?: string
  /** Base `--spacing` CSS length. */
  spacing?: string
  /** Spacing and control-height density tier. */
  density?: Density
  /** Concentric vs uniform nested radius calculation mode. */
  radiusMode?: RadiusMode
  /** Explicit Pin for outer-to-inner frame padding. */
  framePad?: string
  /** Explicit Pin for outer container radius in pixels (`0`–`64`). */
  radiusOuterPx?: number
  /** Explicit Pin for inner container radius in pixels (`0`–`64`). */
  radiusInnerPx?: number
  /** Explicit Pin for segmented framing gap in pixels (`0`–`32`). */
  segmentedGapPx?: number
}

/** Mode-specific custom shadow colour, opacity, and optional geometry overrides. */
export interface CustomShadowModeSpec {
  /** Shadow base colour for this Color mode (`--shadow-color`). */
  color: string
  /** Shadow opacity multiplier string (`--shadow-opacity`). */
  opacity: string
  /** Optional per-mode shadow blur override (inherits `CustomShadowScale.blur` when omitted). */
  blur?: string
  /** Optional per-mode shadow spread override (inherits `CustomShadowScale.spread` when omitted). */
  spread?: string
  /** Optional per-mode horizontal offset override (inherits `CustomShadowScale.offsetX` when omitted). */
  offsetX?: string
  /** Optional per-mode vertical offset override (inherits `CustomShadowScale.offsetY` when omitted). */
  offsetY?: string
}

/**
 * Mode-aware custom shadow scale overriding Tailwind's default `--shadow-*`
 * ramp. Omitted from `ThemeFinishDomain` when a Theme uses no custom shadow
 * scale override.
 */
export interface CustomShadowScale {
  /** Shared shadow blur length across modes (`--shadow-blur`). */
  blur: string
  /** Shared shadow spread length across modes (`--shadow-spread`). */
  spread: string
  /** Shared horizontal shadow offset across modes (`--shadow-offset-x`). */
  offsetX: string
  /** Shared vertical shadow offset across modes (`--shadow-offset-y`). */
  offsetY: string
  /** Light-mode shadow colour, opacity, and optional geometry overrides. */
  light: CustomShadowModeSpec
  /** Dark-mode shadow colour, opacity, and optional geometry overrides. */
  dark: CustomShadowModeSpec
}

/** Partial custom shadow scale payload for a `ThemePreset`. */
export interface PartialCustomShadowScale {
  /** Shared shadow blur length across modes. */
  blur?: string
  /** Shared shadow spread length across modes. */
  spread?: string
  /** Shared horizontal shadow offset across modes. */
  offsetX?: string
  /** Shared vertical shadow offset across modes. */
  offsetY?: string
  /** Partial light-mode shadow colour, opacity, and optional geometry overrides. */
  light?: Partial<CustomShadowModeSpec>
  /** Partial dark-mode shadow colour, opacity, and optional geometry overrides. */
  dark?: Partial<CustomShadowModeSpec>
}

/**
 * Domain 4 (**Finish & Depth**): coupled surface-physics profile, form field
 * fill, optional mode-aware custom shadow scale, and optional surface/stroke
 * Explicit Pins.
 */
export interface ThemeFinishDomain {
  /** Coupled surface-physics profile (`"flat"` default). */
  profile: Finish
  /** Visual treatment scoped strictly to form data-entry fields. */
  fieldFill: FieldFill
  /** Optional custom Tailwind `--shadow-*` scale override (omitted when unused). */
  shadows?: CustomShadowScale
  /** Explicit Pin for surface optical transmission medium. */
  material?: Material
  /** Explicit Pin for raised surface elevation mechanism. */
  elevation?: Elevation
  /** Explicit Pin for dark-mode raised surface separation strategy. */
  darkElevation?: DarkElevation
  /** Explicit Pin for raised surface face micro-curvature. */
  surfaceContour?: SurfaceContour
  /** Explicit Pin for interactive control directional bevel style. */
  controlBevel?: ControlBevel
  /** Explicit Pin for exposed edge specular rim highlight intensity. */
  specularRim?: SpecularRim
  /** Explicit Pin for virtual light source direction. */
  lightAngle?: LightAngle
  /** Explicit Pin for chromatic tinting strategy of derived elevation shadows. */
  shadowTint?: ShadowTint
  /** Explicit Pin for container border stroke width as a CSS length. */
  borderWidth?: string
  /** Explicit Pin for structural border rendering style. */
  borderStyle?: BorderStyle
  /** Explicit Pin for border opacity in percent (`0`–`100`). */
  borderOpacityPct?: number
  /** Explicit Pin for elevation shadow strength multiplier in percent (`0`–`200`). */
  elevationStrengthPct?: number
  /** Explicit Pin for elevation drop depth in pixels (`0`–`64`). */
  elevationDepthPx?: number
  /** Explicit Pin for surface contour highlight intensity in percent (`0`–`100`). */
  contourStrengthPct?: number
  /** Explicit Pin for control bevel depth intensity in percent (`0`–`100`). */
  bevelDepthPct?: number
  /** Explicit Pin for specular rim highlight intensity in percent (`0`–`100`). */
  specularIntensityPct?: number
  /** Explicit Pin for backdrop glass blur radius in pixels (`0`–`48`). */
  glassBlurPx?: number
  /** Explicit Pin for virtual light azimuth angle in degrees (`0`–`360`). */
  lightAngleDeg?: number
}

/** Sparse Finish & Depth domain payload for a `ThemePreset`. */
export interface PartialThemeFinishDomain {
  /** Coupled surface-physics profile. */
  profile?: Finish
  /** Visual treatment scoped strictly to form data-entry fields. */
  fieldFill?: FieldFill
  /** Optional custom Tailwind `--shadow-*` scale override. */
  shadows?: PartialCustomShadowScale
  /** Explicit Pin for surface optical transmission medium. */
  material?: Material
  /** Explicit Pin for raised surface elevation mechanism. */
  elevation?: Elevation
  /** Explicit Pin for dark-mode raised surface separation strategy. */
  darkElevation?: DarkElevation
  /** Explicit Pin for raised surface face micro-curvature. */
  surfaceContour?: SurfaceContour
  /** Explicit Pin for interactive control directional bevel style. */
  controlBevel?: ControlBevel
  /** Explicit Pin for exposed edge specular rim highlight intensity. */
  specularRim?: SpecularRim
  /** Explicit Pin for virtual light source direction. */
  lightAngle?: LightAngle
  /** Explicit Pin for chromatic tinting strategy of derived elevation shadows. */
  shadowTint?: ShadowTint
  /** Explicit Pin for container border stroke width as a CSS length. */
  borderWidth?: string
  /** Explicit Pin for structural border rendering style. */
  borderStyle?: BorderStyle
  /** Explicit Pin for border opacity in percent (`0`–`100`). */
  borderOpacityPct?: number
  /** Explicit Pin for elevation shadow strength multiplier in percent (`0`–`200`). */
  elevationStrengthPct?: number
  /** Explicit Pin for elevation drop depth in pixels (`0`–`64`). */
  elevationDepthPx?: number
  /** Explicit Pin for surface contour highlight intensity in percent (`0`–`100`). */
  contourStrengthPct?: number
  /** Explicit Pin for control bevel depth intensity in percent (`0`–`100`). */
  bevelDepthPct?: number
  /** Explicit Pin for specular rim highlight intensity in percent (`0`–`100`). */
  specularIntensityPct?: number
  /** Explicit Pin for backdrop glass blur radius in pixels (`0`–`48`). */
  glassBlurPx?: number
  /** Explicit Pin for virtual light azimuth angle in degrees (`0`–`360`). */
  lightAngleDeg?: number
}

/**
 * Domain 5 (**Motion & Interaction**): transition tempo plus optional Explicit
 * Pins for pointer state response and keyboard focus ring.
 */
export interface ThemeInteractionDomain {
  /** Transition duration and easing cadence across interactive elements. */
  motion: Motion
  /**
   * Explicit Pin for pointer hover/press response (derives from `finish.profile`
   * when omitted; non-destructively clamped to `"surface-tint"` when `motion` is
   * `"instant"` and set to `"lift"` or `"press-depress"`).
   */
  stateResponse?: StateResponse
  /** Explicit Pin for keyboard `:focus-visible` indicator style (derives from `contrastLevel` when omitted). */
  focusRing?: FocusRing
}

/** Sparse Motion & Interaction domain payload for a `ThemePreset`. */
export interface PartialThemeInteractionDomain {
  /** Transition duration and easing cadence across interactive elements. */
  motion?: Motion
  /** Explicit Pin for pointer hover/press response. */
  stateResponse?: StateResponse
  /** Explicit Pin for keyboard `:focus-visible` indicator style. */
  focusRing?: FocusRing
}

export type { ThemeComponentOverrides } from "./slot-registry"

/**
 * The seven visual identity slices compared together against a resolved Preset
 * or baseline in one deep-equality check (`isOnPreset`, `isUntouchedPreset`).
 * Excludes `color.checkpoint`, `currentMode`, `presetId`, and `appliedMix`.
 */
export interface ThemeComparable {
  /** Color domain visual state without transient transform checkpoint. */
  color: Omit<ThemeColorDomain, "checkpoint">
  /** Typography domain visual state. */
  typography: ThemeTypographyDomain
  /** Framing & Geometry domain visual state. */
  framing: ThemeFramingDomain
  /** Finish & Depth domain visual state. */
  finish: ThemeFinishDomain
  /** Motion & Interaction domain visual state. */
  interaction: ThemeInteractionDomain
  /** Sparse Tier 2 Component Family overrides keyed by family id. */
  familyOverrides: ThemeFamilyOverrides
  /** Sparse Tier 3 Component overrides keyed by curated primitive id. */
  componentOverrides: ThemeComponentOverrides
}

/**
 * Complete v2 5-domain Theme state held by `EditorStore`, `HistoryEntry`, and
 * persisted storage (`EDITOR_STATE_VERSION = 2`).
 */
export interface ThemeState {
  /** Domain 1: Color tokens, transforms, polarity, and conditional checkpoint. */
  color: ThemeColorDomain
  /** Domain 2: Typography stacks, sparse dark fonts, tracking, and pins. */
  typography: ThemeTypographyDomain
  /** Domain 3: 3-scale Framing & Geometry settings and pins. */
  framing: ThemeFramingDomain
  /** Domain 4: Finish & Depth profile, field fill, optional shadows, and pins. */
  finish: ThemeFinishDomain
  /** Domain 5: Motion & Interaction tempo and pins. */
  interaction: ThemeInteractionDomain
  /** Sparse Tier 2 Component Family overrides keyed by family id. */
  familyOverrides: ThemeFamilyOverrides
  /** Sparse Tier 3 Component overrides keyed by curated primitive id. */
  componentOverrides: ThemeComponentOverrides
  /** Active Color mode shown in the editor and applied to Themed documents. */
  currentMode: ThemeMode
  /**
   * Anchored Preset ID serving as the reset baseline (`null` only when imported
   * from an unmatched stylesheet with no Preset provenance).
   */
  presetId: string | null
  /**
   * Optional per-domain Custom Mix provenance recorded on partial apply scopes;
   * omitted whenever all five domains and `color.paletteId` converge to `presetId`.
   */
  appliedMix?: Partial<Record<ThemeDomain, string>>
}

/**
 * A Preset: a named Theme the preset picker offers as a starting point.
 * Each of the five orthogonal domains is optional and sparse — the Themer
 * fills omitted fields from built-in defaults (and for dark colours, inherits
 * the Preset's light values before falling back to dark defaults).
 */
export interface ThemePreset {
  /**
   * Unique id, persisted as the Theme's `presetId`. A Host Preset with a
   * built-in id replaces that built-in Preset.
   */
  id: string
  /**
   * Name shown in the preset picker. Host-only Presets keep their array order
   * (with `defaultPreset` promoted first), Flagship Presets stay in curated
   * order, and Classic Catalog Presets sort alphabetically by label.
   */
  label: string
  /** Free-form description; the Themer UI does not show it. */
  description?: string
  /** Free-form origin tag; the Themer UI does not read it. */
  source?: string
  /**
   * Date string (ISO 8601). The picker shows a "New" badge for 5 days after
   * it.
   */
  createdAt?: string
  /** Optional sparse Color domain tokens and colour-axis defaults. */
  color?: PartialThemeColorDomain
  /** Optional sparse Typography domain font stacks, tracking, and pins. */
  typography?: PartialThemeTypographyDomain
  /** Optional sparse Framing & Geometry domain settings and pins. */
  framing?: PartialThemeFramingDomain
  /** Optional sparse Finish & Depth profile, field fill, shadows, and pins. */
  finish?: PartialThemeFinishDomain
  /** Optional sparse Motion & Interaction tempo and pins. */
  interaction?: PartialThemeInteractionDomain
  /**
   * Optional sparse Tier 2 Component Family overrides keyed by family id.
   * Untouched families inherit global derived tokens and emit zero scoped CSS
   * variables.
   */
  familyOverrides?: ThemeFamilyOverrides
  /**
   * Optional sparse Tier 3 Component overrides keyed by curated primitive id.
   * Untouched primitives inherit Tier 2 family and global derived tokens.
   */
  componentOverrides?: ThemeComponentOverrides
}

/**
 * The export's colour formats: the one list. Its union, the format menu, and
 * the check of a stored preference derive from it.
 */
export const COLOR_FORMATS = ["hex", "rgb", "hsl", "oklch"] as const

/** Colour string format used in CSS export and pickers. */
export type ColorFormat = (typeof COLOR_FORMATS)[number]

/** Supported CSS export modes (`"full"` standalone vs `"minimal"` diff against stock shadcn v4). */
export const CSS_EXPORT_MODES = ["full", "minimal"] as const

/** CSS export mode (`"full"` standalone vs `"minimal"` diff). */
export type CssExportMode = (typeof CSS_EXPORT_MODES)[number]
