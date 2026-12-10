// Pure, WeakMap-memoized v2 5-domain surface derivation engine.
//
// Contract:
// - ZERO `culori` / `color-converter` imports and ZERO `JSON.stringify` calls
//   so hot paths (`Theme apply`, `Store action`, `Page load`) never incur
//   hidden colour parses or extra serializations.
// - Region Polarity `synced-sidebar` derives the 8 `--sidebar-*` aliases
//   read-only by O(1) string lookup without mutating authored colour values.
// - Expresses colour-derived surfaces and state layers via CSS
//   `color-mix(in oklab, ...)` and concentric radii via pure CSS `calc()` /
//   `min()` / `max()` with the DaisyUI zero-guard, chamfer `0.586` factor,
//   `<Textarea>` `16px` pill cap, and segmented gap `max(3px, 2B + 1px)`.
// - Emits `"0 0 #0000"` shadow sentinels (never `"none"`) so Tailwind v4
//   `--tw-shadow` composition stays intact.
// - Untouched Component Families emit zero scoped CSS variables.
// - Memoizes `deriveSurfaceProperties`, `computeThemeAttributes`, and
//   `buildResolvedRestore` on `ThemeState` identity via `WeakMap`.

import { TRACKING_OFFSETS } from "../config/constants"
import { DEFAULT_CUSTOM_SHADOW_SCALE } from "../config/defaults"
import type {
  ComponentFamilyId,
  ComponentOverrideId,
  ComponentOverrideTokenDescriptor,
  CustomShadowScale,
  DarkElevation,
  Density,
  Elevation,
  Finish,
  FocusRing,
  HeadingWeight,
  IconStroke,
  Material,
  ModeScopedValue,
  Motion,
  ResolvedRestoreCache,
  ResolvedSurfacePhysics,
  ShadowTint,
  SpecularRim,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeMode,
  ThemeState,
  TypeScale,
  TypographyPairing,
} from "../types"
import { FRAMING_RECIPES, formatFramingAttr } from "../types/design-axes"
import {
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/slot-registry"
import {
  FONT_SLOT_KEYS,
  FONT_SLOT_TO_CSS_KEY,
  THEME_COLOR_KEYS,
} from "../types/theme"
import { isSafeCssValue } from "./css-value-safety"
import { SIDEBAR_SYNC_ENTRIES, resolveEffectiveColor } from "./effective-color"
import { getThemeFonts, resolveModeFonts } from "./font-names"
import { formatCssNumber, parseLength } from "./length"

/** Output of `deriveSurfaceProperties(themeState, mode)` for one mode. */
export interface DerivedSurfaceOutput {
  /** Resolved effective discrete surface physics across all five domains. */
  readonly physics: Readonly<ResolvedSurfacePhysics>
  /** Derived global + active family CSS custom properties (with `--`). */
  readonly properties: Readonly<Record<string, string>>
  /** Global + active family `data-ui-*` attributes for `<html>` (ADR 0004). */
  readonly attributes: Readonly<Record<string, string>>
}

/**
 * Canonical surface shadow elevation depth defaults (px) shared across
 * `deriveSurfaceShadow`, Guardrails physics (`isShadowActive` / visual weight),
 * and `FinishPanel`. `subtle` keeps `2` because it renders a subtle
 * `0 1px 2px` drop shadow.
 */
export const DEFAULT_ELEVATION_DEPTH_PX: Readonly<Record<Elevation, number>> = {
  none: 0,
  subtle: 2,
  soft: 1,
  diffused: 8,
  stepped: 3,
  hard: 3,
}

interface FinishProfile {
  readonly material: Material
  readonly elevation: Elevation
  readonly darkElevation: DarkElevation
  readonly surfaceContour: ResolvedSurfacePhysics["surfaceContour"]
  readonly controlBevel: ResolvedSurfacePhysics["controlBevel"]
  readonly specularRim: SpecularRim
  readonly borderWidth: string
  readonly borderStyle: ResolvedSurfacePhysics["borderStyle"]
  readonly cornerShape: ResolvedSurfacePhysics["cornerShape"]
  readonly lightAngle: ResolvedSurfacePhysics["lightAngle"]
  readonly shadowTint: ShadowTint
  readonly stateResponse: ResolvedSurfacePhysics["stateResponse"]
  readonly iconStroke: IconStroke
  readonly framePadPx: number
}

export const FINISH_PROFILES: Readonly<Record<Finish, FinishProfile>> = {
  flat: {
    material: "opaque",
    elevation: "none",
    darkElevation: "luminance-step",
    surfaceContour: "flat",
    controlBevel: "none",
    specularRim: "off",
    borderWidth: "1px",
    borderStyle: "solid",
    cornerShape: "round",
    lightAngle: "overhead",
    shadowTint: "neutral",
    stateResponse: "surface-tint",
    iconStroke: "1.75",
    framePadPx: 6,
  },
  minimal: {
    material: "opaque",
    elevation: "subtle",
    darkElevation: "border-rim",
    surfaceContour: "flat",
    controlBevel: "none",
    specularRim: "off",
    borderWidth: "0.5px",
    borderStyle: "ring",
    cornerShape: "round",
    lightAngle: "overhead",
    shadowTint: "neutral",
    stateResponse: "surface-tint",
    iconStroke: "1.5",
    framePadPx: 4,
  },
  soft: {
    material: "opaque",
    elevation: "soft",
    darkElevation: "luminance-step",
    surfaceContour: "flat",
    controlBevel: "machined",
    specularRim: "subtle",
    borderWidth: "1px",
    borderStyle: "ring",
    cornerShape: "round",
    lightAngle: "overhead",
    shadowTint: "neutral",
    stateResponse: "press-depress",
    iconStroke: "1.75",
    framePadPx: 4,
  },
  machined: {
    material: "opaque",
    elevation: "none",
    darkElevation: "border-rim",
    surfaceContour: "flat",
    controlBevel: "subtle",
    specularRim: "subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    cornerShape: "round",
    lightAngle: "overhead",
    shadowTint: "surface-tinted",
    stateResponse: "border-brighten",
    iconStroke: "1.5",
    framePadPx: 4,
  },
  glazed: {
    material: "frosted",
    elevation: "diffused",
    darkElevation: "border-rim",
    surfaceContour: "flat",
    controlBevel: "subtle",
    specularRim: "crisp",
    borderWidth: "1px",
    borderStyle: "ring",
    cornerShape: "squircle",
    lightAngle: "overhead",
    shadowTint: "surface-tinted",
    stateResponse: "lift",
    iconStroke: "1.75",
    framePadPx: 7,
  },
  molded: {
    material: "opaque",
    elevation: "stepped",
    darkElevation: "luminance-step",
    surfaceContour: "pillow",
    controlBevel: "press",
    specularRim: "subtle",
    borderWidth: "2px",
    borderStyle: "solid",
    cornerShape: "squircle",
    lightAngle: "overhead",
    shadowTint: "surface-tinted",
    stateResponse: "press-depress",
    iconStroke: "2",
    framePadPx: 6,
  },
  graphic: {
    material: "opaque",
    elevation: "hard",
    darkElevation: "shadow",
    surfaceContour: "flat",
    controlBevel: "none",
    specularRim: "off",
    borderWidth: "2px",
    borderStyle: "solid",
    cornerShape: "round",
    lightAngle: "top-left",
    shadowTint: "neutral",
    stateResponse: "invert",
    iconStroke: "2",
    framePadPx: 6,
  },
}

const HEADING_WEIGHT_BY_PAIRING: Readonly<
  Record<TypographyPairing, HeadingWeight>
> = {
  system: "600",
  geometric: "600",
  editorial: "500",
  technical: "500",
  rounded: "600",
  custom: "600",
}

const TYPE_SCALE_BY_DENSITY: Readonly<Record<Density, TypeScale>> = {
  compact: "compact",
  standard: "standard",
  comfortable: "expressive",
}

const MOTION_TOKENS: Readonly<
  Record<
    Motion,
    {
      readonly duration: string
      readonly timing: string
      readonly fast: string
      readonly slow: string
    }
  >
> = {
  instant: {
    duration: "0ms",
    timing: "linear",
    fast: "0ms",
    slow: "0ms",
  },
  crisp: {
    duration: "120ms",
    timing: "cubic-bezier(0.2, 0, 0, 1)",
    fast: "80ms",
    slow: "200ms",
  },
  fluid: {
    duration: "200ms",
    timing: "cubic-bezier(0.22, 1, 0.36, 1)",
    fast: "140ms",
    slow: "320ms",
  },
  bouncy: {
    duration: "260ms",
    timing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    fast: "180ms",
    slow: "420ms",
  },
}

const FOCUS_RING_TOKENS: Readonly<
  Record<FocusRing, { readonly width: string; readonly offset: string }>
> = {
  "offset-ring": { width: "2px", offset: "2px" },
  "soft-glow": { width: "3px", offset: "0px" },
  "solid-outline": { width: "2px", offset: "0px" },
  "high-contrast": { width: "3px", offset: "2px" },
}

const MATERIAL_OPTICS: Readonly<
  Record<Material, { readonly blur: string; readonly saturate: string }>
> = {
  opaque: { blur: "0px", saturate: "100%" },
  frosted: { blur: "12px", saturate: "140%" },
  "liquid-glass": { blur: "20px", saturate: "180%" },
}

const SHADOW_SENTINEL = "0 0 #0000"

/** All global derived CSS custom property names emitted by `deriveSurfaceProperties`. */
export const KNOWN_DERIVED_GLOBAL_PROPERTIES: readonly string[] = [
  "--surface-tray",
  "--surface-well",
  "--surface-floating",
  "--border-subtle",
  "--ui-surface-current",
  "--ui-stroke-transparent",
  "--radius-outer",
  "--ui-inset-factor",
  "--radius-inner",
  "--radius-inner-pin",
  "--radius-control",
  "--radius-textarea",
  "--radius-segment",
  "--frame-pad",
  "--segment-gap",
  "--segment-gap-pin",
  "--border-width",
  "--ui-border-width-base",
  "--ui-control-border-width",
  "--shadow-surface",
  "--shadow-floating",
  "--inset-shadow-specular",
  "--inset-shadow-well",
  "--material-blur",
  "--material-saturate",
  "--default-transition-duration",
  "--default-transition-timing-function",
  "--duration-fast",
  "--duration-base",
  "--duration-slow",
  "--focus-ring-width",
  "--focus-ring-offset",
  "--ui-state-hover",
  "--ui-state-active",
  "--font-weight-heading",
  "--icon-stroke-width",
  "--ui-contour-strength",
  "--ui-bevel-depth",
  "--ui-border-opacity",
  "--ui-link-color",
]

const OKLCH_LIGHTNESS_PATTERN = /^oklch\(\s*([\d.]+)(%)?/i
const OKLCH_FULL_PATTERN = /^oklch\(\s*([\d.]+)(%)?\s+([\d.]+)\s+([\d.]+)/i
const HEX_COLOR_PATTERN = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const RGB_COLOR_PATTERN =
  /^rgba?\(\s*([+-]?(?:\d+\.?\d*|\.\d+))(%?)\s*(?:,\s*|\s+)([+-]?(?:\d+\.?\d*|\.\d+))(%?)\s*(?:,\s*|\s+)([+-]?(?:\d+\.?\d*|\.\d+))(%?)(?:\s*[,/]\s*[^)]+)?\s*\)$/i
const HSL_COLOR_PATTERN =
  /^hsla?\(\s*([+-]?(?:\d+\.?\d*|\.\d+))(deg|grad|rad|turn)?\s*(?:,\s*|\s+)([+-]?(?:\d+\.?\d*|\.\d+))%\s*(?:,\s*|\s+)([+-]?(?:\d+\.?\d*|\.\d+))%(?:\s*[,/]\s*[^)]+)?\s*\)$/i

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function parseSrgbChannels(
  raw: string
): readonly [number, number, number] | null {
  const hexMatch = HEX_COLOR_PATTERN.exec(raw)
  if (hexMatch) {
    const digits = hexMatch[1]!
    if (digits.length === 3 || digits.length === 4) {
      return [
        Number.parseInt(digits[0]! + digits[0]!, 16) / 255,
        Number.parseInt(digits[1]! + digits[1]!, 16) / 255,
        Number.parseInt(digits[2]! + digits[2]!, 16) / 255,
      ]
    }
    return [
      Number.parseInt(digits.slice(0, 2), 16) / 255,
      Number.parseInt(digits.slice(2, 4), 16) / 255,
      Number.parseInt(digits.slice(4, 6), 16) / 255,
    ]
  }

  const rgbMatch = RGB_COLOR_PATTERN.exec(raw)
  if (rgbMatch) {
    const channel = (valStr: string, pct: string) => {
      const n = Number.parseFloat(valStr)
      if (!Number.isFinite(n)) return Number.NaN
      return clampUnit(pct === "%" ? n / 100 : n / 255)
    }
    const r = channel(rgbMatch[1]!, rgbMatch[2]!)
    const g = channel(rgbMatch[3]!, rgbMatch[4]!)
    const b = channel(rgbMatch[5]!, rgbMatch[6]!)
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [r, g, b]
    }
    return null
  }

  const hslMatch = HSL_COLOR_PATTERN.exec(raw)
  if (hslMatch) {
    const rawH = Number.parseFloat(hslMatch[1]!)
    const unit = hslMatch[2]?.toLowerCase()
    const s = clampUnit(Number.parseFloat(hslMatch[3]!) / 100)
    const l = clampUnit(Number.parseFloat(hslMatch[4]!) / 100)
    if (!Number.isFinite(rawH) || !Number.isFinite(s) || !Number.isFinite(l)) {
      return null
    }
    let deg = rawH
    if (unit === "turn") deg = rawH * 360
    else if (unit === "rad") deg = (rawH * 180) / Math.PI
    else if (unit === "grad") deg = rawH * 0.9
    const h = ((deg % 360) + 360) % 360
    const chroma = (1 - Math.abs(2 * l - 1)) * s
    const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1))
    const m = l - chroma / 2
    const [r1, g1, b1]: readonly [number, number, number] =
      h < 60
        ? [chroma, x, 0]
        : h < 120
          ? [x, chroma, 0]
          : h < 180
            ? [0, chroma, x]
            : h < 240
              ? [0, x, chroma]
              : h < 300
                ? [x, 0, chroma]
                : [chroma, 0, x]
    return [clampUnit(r1 + m), clampUnit(g1 + m), clampUnit(b1 + m)]
  }

  return null
}

function srgbToOklch(
  r: number,
  g: number,
  b: number
): { readonly l: number; readonly c: number; readonly h: number } {
  const lin = (c: number) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  const lr = lin(r)
  const lg = lin(g)
  const lb = lin(b)
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb
  const l_ = Math.cbrt(l)
  const m_ = Math.cbrt(m)
  const s_ = Math.cbrt(s)
  const okL = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
  const okA = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
  const okB = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
  const c = Math.hypot(okA, okB)
  const h = ((Math.atan2(okB, okA) * 180) / Math.PI + 360) % 360
  return { l: okL, c, h }
}

/**
 * Canonical Law 4 bright yellow/lime ink-inversion band predicate
 * (`L >= 0.68`, `C >= 0.06`, `H` in `[65, 125]`). Pure zero-`culori` helper
 * shared across `derive-surface.ts`, `color-transforms.ts`, and
 * `contrast-checker.ts`.
 */
export function isYellowInkOklch(l: number, c: number, h: number): boolean {
  return (
    Number.isFinite(l) &&
    Number.isFinite(c) &&
    Number.isFinite(h) &&
    l >= 0.68 &&
    c >= 0.06 &&
    h >= 65 &&
    h <= 125
  )
}

/**
 * Pure zero-`culori` check for bright yellow-band primaries (`L >= 0.68`,
 * `C >= 0.06`, `H` in `[65, 125]`) across `oklch()`, `#rgb`/`#rgba`/`#rrggbb`/
 * `#rrggbbaa`, `rgb()`/`rgba()`, and `hsl()`/`hsla()` whose link text needs
 * dark foreground ink on light backgrounds (Law 4 / `Ink`).
 */
export function isYellowInkPrimary(primary: string | undefined): boolean {
  if (!primary) return false
  const trimmed = primary.trim()
  const match = OKLCH_FULL_PATTERN.exec(trimmed)
  if (match) {
    const rawL = Number.parseFloat(match[1]!)
    const l = match[2] === "%" ? rawL / 100 : rawL
    const c = Number.parseFloat(match[3]!)
    const h = Number.parseFloat(match[4]!)
    return isYellowInkOklch(l, c, h)
  }

  const srgb = parseSrgbChannels(trimmed)
  if (!srgb) return false
  const { l, c, h } = srgbToOklch(srgb[0], srgb[1], srgb[2])
  return isYellowInkOklch(l, c, h)
}

/**
 * Cheap regex/hex black-floor lightness estimator (`0` culori parses) for
 * Law 4 dark sunken well compensation (`L < 0.16` in OKLCH ≈ relative
 * luminance `Y < 0.022`).
 */
function isDarkBlackFloor(background: string | undefined): boolean {
  if (!background) return false
  const trimmed = background.trim()
  const oklchMatch = OKLCH_LIGHTNESS_PATTERN.exec(trimmed)
  if (oklchMatch) {
    const raw = Number.parseFloat(oklchMatch[1]!)
    if (!Number.isFinite(raw)) return false
    const lightness = oklchMatch[2] === "%" ? raw / 100 : raw
    return lightness < 0.16
  }
  const srgb = parseSrgbChannels(trimmed)
  if (srgb) {
    const linear = (c: number) =>
      c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    const luminance =
      0.2126 * linear(srgb[0]) +
      0.7152 * linear(srgb[1]) +
      0.0722 * linear(srgb[2])
    return luminance < 0.022
  }
  return false
}

function densityAdjustedPad(basePx: number, density: Density): string {
  if (density === "compact") return `${Math.max(3, basePx - 2)}px`
  if (density === "comfortable") return `${basePx + 2}px`
  return `${basePx}px`
}

type DomainInputs = Pick<
  ThemeState,
  "color" | "typography" | "framing" | "finish" | "interaction"
>

/**
 * Resolve read-only unpinned recipe defaults from the five domains before
 * applying any Explicit Pins.
 */
export function resolveFinishDefaults(
  state: DomainInputs
): ResolvedSurfacePhysics {
  const profile = FINISH_PROFILES[state.finish.profile]
  const shadowTint: ShadowTint =
    state.finish.profile === "flat" && state.color.neutralTint !== "neutral"
      ? "surface-tinted"
      : profile.shadowTint
  const stateResponse =
    state.interaction.motion === "instant" &&
    (profile.stateResponse === "lift" ||
      profile.stateResponse === "press-depress")
      ? "surface-tint"
      : profile.stateResponse

  return {
    accentChroma: state.color.accentChroma,
    regionPolarity: state.color.regionPolarity,
    cornerShape: profile.cornerShape,
    borderWidth: profile.borderWidth,
    borderStyle: profile.borderStyle,
    radiusMode: state.framing.radiusMode,
    framePad: densityAdjustedPad(profile.framePadPx, state.framing.density),
    material: profile.material,
    elevation: profile.elevation,
    darkElevation: profile.darkElevation,
    surfaceContour: profile.surfaceContour,
    controlBevel: profile.controlBevel,
    specularRim: profile.specularRim,
    lightAngle: profile.lightAngle,
    shadowTint,
    typeScale: TYPE_SCALE_BY_DENSITY[state.framing.density],
    headingWeight: HEADING_WEIGHT_BY_PAIRING[state.typography.pairing],
    iconStroke: profile.iconStroke,
    stateResponse,
    focusRing:
      state.color.contrastLevel === "high" ? "high-contrast" : "offset-ring",
  }
}

/**
 * Resolve effective discrete surface physics by layering Explicit Pins from
 * each domain over read-only recipe defaults, and non-destructively clamping
 * `stateResponse` when `interaction.motion === "instant"`.
 */
export function resolveEffectivePhysics(
  state: DomainInputs
): ResolvedSurfacePhysics {
  const defaults = resolveFinishDefaults(state)
  const { typography, framing, finish, interaction } = state

  const resolved: ResolvedSurfacePhysics = {
    accentChroma: defaults.accentChroma,
    regionPolarity: defaults.regionPolarity,
    cornerShape: framing.cornerShape ?? defaults.cornerShape,
    borderWidth: finish.borderWidth ?? defaults.borderWidth,
    borderStyle: finish.borderStyle ?? defaults.borderStyle,
    radiusMode: framing.radiusMode,
    framePad: framing.framePad ?? defaults.framePad,
    material: finish.material ?? defaults.material,
    elevation: finish.elevation ?? defaults.elevation,
    darkElevation: finish.darkElevation ?? defaults.darkElevation,
    surfaceContour: finish.surfaceContour ?? defaults.surfaceContour,
    controlBevel: finish.controlBevel ?? defaults.controlBevel,
    specularRim: finish.specularRim ?? defaults.specularRim,
    lightAngle: finish.lightAngle ?? defaults.lightAngle,
    shadowTint: finish.shadowTint ?? defaults.shadowTint,
    typeScale: typography.typeScale ?? defaults.typeScale,
    headingWeight: typography.headingWeight ?? defaults.headingWeight,
    iconStroke: typography.iconStroke ?? defaults.iconStroke,
    stateResponse: interaction.stateResponse ?? defaults.stateResponse,
    focusRing: interaction.focusRing ?? defaults.focusRing,
  }

  if (
    interaction.motion === "instant" &&
    (resolved.stateResponse === "lift" ||
      resolved.stateResponse === "press-depress")
  ) {
    resolved.stateResponse = "surface-tint"
  }

  return resolved
}

export type DiscretePhysicsKey = Exclude<
  keyof ResolvedSurfacePhysics,
  "borderWidth" | "framePad"
>

const DISCRETE_PHYSICS_RESOLVERS: {
  readonly [K in DiscretePhysicsKey]: (
    state: DomainInputs
  ) => ResolvedSurfacePhysics[K]
} = {
  accentChroma: (s) => s.color.accentChroma,
  regionPolarity: (s) => s.color.regionPolarity,
  cornerShape: (s) =>
    s.framing.cornerShape ?? FINISH_PROFILES[s.finish.profile].cornerShape,
  borderStyle: (s) =>
    s.finish.borderStyle ?? FINISH_PROFILES[s.finish.profile].borderStyle,
  radiusMode: (s) => s.framing.radiusMode,
  material: (s) =>
    s.finish.material ?? FINISH_PROFILES[s.finish.profile].material,
  elevation: (s) =>
    s.finish.elevation ?? FINISH_PROFILES[s.finish.profile].elevation,
  darkElevation: (s) =>
    s.finish.darkElevation ?? FINISH_PROFILES[s.finish.profile].darkElevation,
  surfaceContour: (s) =>
    s.finish.surfaceContour ?? FINISH_PROFILES[s.finish.profile].surfaceContour,
  controlBevel: (s) =>
    s.finish.controlBevel ?? FINISH_PROFILES[s.finish.profile].controlBevel,
  specularRim: (s) =>
    s.finish.specularRim ?? FINISH_PROFILES[s.finish.profile].specularRim,
  lightAngle: (s) =>
    s.finish.lightAngle ?? FINISH_PROFILES[s.finish.profile].lightAngle,
  shadowTint: (s) => {
    if (s.finish.shadowTint !== undefined) return s.finish.shadowTint
    return s.finish.profile === "flat" && s.color.neutralTint !== "neutral"
      ? "surface-tinted"
      : FINISH_PROFILES[s.finish.profile].shadowTint
  },
  typeScale: (s) =>
    s.typography.typeScale ?? TYPE_SCALE_BY_DENSITY[s.framing.density],
  headingWeight: (s) =>
    s.typography.headingWeight ??
    HEADING_WEIGHT_BY_PAIRING[s.typography.pairing],
  iconStroke: (s) =>
    s.typography.iconStroke ?? FINISH_PROFILES[s.finish.profile].iconStroke,
  stateResponse: (s) => {
    const raw =
      s.interaction.stateResponse ??
      FINISH_PROFILES[s.finish.profile].stateResponse
    return s.interaction.motion === "instant" &&
      (raw === "lift" || raw === "press-depress")
      ? "surface-tint"
      : raw
  },
  focusRing: (s) =>
    s.interaction.focusRing ??
    (s.color.contrastLevel === "high" ? "high-contrast" : "offset-ring"),
}

/** O(1) per-key resolver for narrow Zustand selectors in precision chip groups. */
export function resolveDiscretePhysicsValue<K extends DiscretePhysicsKey>(
  state: DomainInputs,
  key: K
): ResolvedSurfacePhysics[K] {
  return DISCRETE_PHYSICS_RESOLVERS[key](state)
}

/** O(1) resolver for `borderWidth` / `framePad` narrow Zustand selectors. */
export function resolveLengthPhysicsValue(
  state: Pick<ThemeState, "framing" | "finish">,
  key: "borderWidth" | "framePad"
): string {
  if (key === "framePad") {
    return (
      state.framing.framePad ??
      densityAdjustedPad(
        FINISH_PROFILES[state.finish.profile].framePadPx,
        state.framing.density
      )
    )
  }
  return (
    state.finish.borderWidth ??
    FINISH_PROFILES[state.finish.profile].borderWidth
  )
}

/** Narrow physics slice for FramingPanel & Inspector radius calculations (zero color/type deps). */
export function resolveFramingPhysics(
  framing: Pick<
    ThemeFramingDomain,
    "radiusMode" | "cornerShape" | "framePad" | "density"
  >,
  finishProfile: Finish,
  finishBorderWidth: string | undefined,
  finishBorderStyle?: ResolvedSurfacePhysics["borderStyle"]
): Pick<
  ResolvedSurfacePhysics,
  "radiusMode" | "cornerShape" | "framePad" | "borderWidth" | "borderStyle"
> {
  const profile = FINISH_PROFILES[finishProfile]
  return {
    radiusMode: framing.radiusMode,
    cornerShape: framing.cornerShape ?? profile.cornerShape,
    framePad:
      framing.framePad ??
      densityAdjustedPad(profile.framePadPx, framing.density),
    borderWidth: finishBorderWidth ?? profile.borderWidth,
    borderStyle: finishBorderStyle ?? profile.borderStyle,
  }
}

function isTopLeftLight(
  lightAngle: ResolvedSurfacePhysics["lightAngle"],
  lightAngleDeg: number | undefined
): boolean {
  if (lightAngleDeg !== undefined) {
    const normalized = ((lightAngleDeg % 360) + 360) % 360
    return normalized > 15 && normalized < 345
  }
  return lightAngle === "top-left"
}

function shadowColor(
  mode: ThemeMode,
  tint: ShadowTint,
  baseAlpha: number,
  strengthMultiplier: number
): string {
  const alpha = Math.min(1, Math.max(0, baseAlpha * strengthMultiplier))
  const formattedAlpha = formatCssNumber(alpha, 2)
  if (tint === "neutral") {
    return `oklch(0 0 0 / ${formattedAlpha})`
  }
  const pct = formatCssNumber(Math.min(100, Math.round(alpha * 100)), 0)
  if (tint === "surface-tinted") {
    return mode === "dark"
      ? `color-mix(in oklab, color-mix(in oklab, var(--card) 25%, black) ${pct}%, transparent)`
      : `color-mix(in oklab, var(--foreground) ${pct}%, transparent)`
  }
  return `color-mix(in oklab, color-mix(in oklab, var(--primary) 35%, black) ${pct}%, transparent)`
}

function clampBorderOpacityPct(raw: number | undefined): number | null {
  if (raw === undefined || !Number.isFinite(raw)) return null
  return Math.min(100, Math.max(0, raw))
}

function scaledRimAlpha(baseAlpha: number, borderScale: number | null): string {
  const alpha = borderScale !== null ? baseAlpha * borderScale : baseAlpha
  return formatCssNumber(alpha, 3)
}

function deriveSurfaceShadow(
  mode: ThemeMode,
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain,
  hasOwnShadows: boolean
): string {
  const clampedPct = clampBorderOpacityPct(finish.borderOpacityPct)
  const borderScale = clampedPct !== null ? clampedPct / 100 : null
  if (
    physics.elevation === "none" &&
    finish.elevationStrengthPct === undefined
  ) {
    if (hasOwnShadows) return "var(--shadow-md)"
    if (mode === "dark" && physics.darkElevation === "border-rim") {
      if (borderScale === 0) return SHADOW_SENTINEL
      return `0 0 0 1px oklch(1 0 0 / ${scaledRimAlpha(0.08, borderScale)})`
    }
    return SHADOW_SENTINEL
  }

  const strength =
    finish.elevationStrengthPct !== undefined
      ? Math.max(0, finish.elevationStrengthPct) / 100
      : 1
  if (strength === 0) return SHADOW_SENTINEL

  const topLeft = isTopLeftLight(physics.lightAngle, finish.lightAngleDeg)
  const sc = (alpha: number) =>
    shadowColor(mode, physics.shadowTint, alpha, strength)

  switch (physics.elevation) {
    case "none":
      return `0 1px 2px ${sc(mode === "dark" ? 0.3 : 0.06)}`
    case "subtle": {
      if (mode === "dark") {
        const drop = `0 1px 2px ${sc(0.4)}`
        if (borderScale === 0) return drop
        return `0 0 0 0.5px oklch(1 0 0 / ${scaledRimAlpha(0.12, borderScale)}), ${drop}`
      }
      const drop = `0 1px 1px -1px ${sc(0.1)}, 0 1px 2px 0 ${sc(0.05)}`
      if (borderScale === 0) return drop
      return `0 0 0 0.5px oklch(0 0 0 / ${scaledRimAlpha(0.08, borderScale)}), ${drop}`
    }
    case "soft": {
      const y = finish.elevationDepthPx ?? DEFAULT_ELEVATION_DEPTH_PX.soft
      const blur = Math.max(2, y * 2)
      const drop = `0 ${formatCssNumber(y)}px ${formatCssNumber(blur)}px ${sc(mode === "dark" ? 0.3 : 0.04)}`
      if (borderScale === 0) return drop
      return `0 0 0 1px var(--border-subtle), ${drop}`
    }
    case "diffused": {
      const depth =
        finish.elevationDepthPx ?? DEFAULT_ELEVATION_DEPTH_PX.diffused
      const blur = depth * 3
      const spread = -Math.round(depth * 0.5)
      let rim: string
      if (borderScale === 0) {
        rim = ""
      } else if (mode === "dark" && physics.darkElevation === "border-rim") {
        rim = `0 0 0 0.5px oklch(1 0 0 / ${scaledRimAlpha(0.12, borderScale)}), `
      } else {
        rim = "0 0 0 0.5px var(--border-subtle), "
      }
      return `${rim}0 ${formatCssNumber(depth)}px ${formatCssNumber(blur)}px ${formatCssNumber(spread)}px ${sc(mode === "dark" ? 0.42 : 0.09)}`
    }
    case "stepped": {
      const step = finish.elevationDepthPx ?? DEFAULT_ELEVATION_DEPTH_PX.stepped
      return `0 ${formatCssNumber(step)}px 0 ${sc(mode === "dark" ? 0.45 : 0.14)}, 0 1px 2px ${sc(mode === "dark" ? 0.3 : 0.06)}`
    }
    case "hard": {
      const offset = finish.elevationDepthPx ?? DEFAULT_ELEVATION_DEPTH_PX.hard
      const dx = topLeft ? `${formatCssNumber(offset)}px` : "0px"
      const dy = `${formatCssNumber(offset)}px`
      return `${dx} ${dy} 0 var(--border)`
    }
    default: {
      const _exhaustive: never = physics.elevation
      return _exhaustive
    }
  }
}

function deriveFloatingShadow(
  mode: ThemeMode,
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain,
  hasOwnShadows: boolean
): string {
  if (hasOwnShadows && physics.elevation === "none") {
    return "var(--shadow-xl)"
  }
  const strength =
    finish.elevationStrengthPct !== undefined
      ? Math.max(0, finish.elevationStrengthPct) / 100
      : 1
  if (strength === 0) return SHADOW_SENTINEL

  const topLeft = isTopLeftLight(physics.lightAngle, finish.lightAngleDeg)
  if (physics.elevation === "hard") {
    const offset = finish.elevationDepthPx ?? 4
    const dx = topLeft ? `${formatCssNumber(offset)}px` : "0px"
    const dy = `${formatCssNumber(offset)}px`
    return `${dx} ${dy} 0 var(--border)`
  }

  const clampedPct = clampBorderOpacityPct(finish.borderOpacityPct)
  const borderScale = clampedPct !== null ? clampedPct / 100 : null
  const sc = (alpha: number) =>
    shadowColor(mode, physics.shadowTint, alpha, strength)
  const depth =
    finish.elevationDepthPx !== undefined
      ? finish.elevationDepthPx
      : mode === "dark"
        ? 16
        : 12
  const blur = Math.round(depth * 2.5)
  const drop = `0 ${formatCssNumber(depth)}px ${formatCssNumber(blur)}px -8px ${sc(mode === "dark" ? 0.55 : 0.14)}`
  if (borderScale === 0) return drop
  const darkRim =
    mode === "dark" && physics.darkElevation === "border-rim"
      ? `0 0 0 1px oklch(1 0 0 / ${scaledRimAlpha(0.12, borderScale)})`
      : "0 0 0 1px var(--border-subtle)"
  return `${darkRim}, ${drop}`
}

function deriveSpecularShadow(
  mode: ThemeMode,
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain
): string {
  const sx = isTopLeftLight(physics.lightAngle, finish.lightAngleDeg)
    ? "1px"
    : "0"
  if (finish.specularIntensityPct !== undefined) {
    const pct = Math.max(0, finish.specularIntensityPct)
    if (pct === 0) return SHADOW_SENTINEL
    const alpha = formatCssNumber(Math.min(1, pct / 100), 2)
    return `inset ${sx} 1px 0 oklch(1 0 0 / ${alpha})`
  }
  if (physics.specularRim === "off") return SHADOW_SENTINEL
  const alpha =
    physics.specularRim === "crisp"
      ? mode === "dark"
        ? "0.18"
        : "0.9"
      : mode === "dark"
        ? "0.08"
        : "0.72"
  return `inset ${sx} 1px 0 oklch(1 0 0 / ${alpha})`
}

/** Whether `shadows` declares custom shadow inputs differing from `mode`'s baseline defaults. */
export function hasOwnShadowsForMode(
  shadows: CustomShadowScale | undefined,
  mode: ThemeMode
): boolean {
  if (!shadows) return false
  const spec = shadows[mode]
  const defSpec = DEFAULT_CUSTOM_SHADOW_SCALE[mode]
  const blur = spec.blur ?? shadows.blur
  const spread = spec.spread ?? shadows.spread
  const offsetX = spec.offsetX ?? shadows.offsetX
  const offsetY = spec.offsetY ?? shadows.offsetY
  return (
    spec.color.trim() !== defSpec.color ||
    spec.opacity.trim() !== defSpec.opacity ||
    blur.trim() !== DEFAULT_CUSTOM_SHADOW_SCALE.blur ||
    spread.trim() !== DEFAULT_CUSTOM_SHADOW_SCALE.spread ||
    offsetX.trim() !== DEFAULT_CUSTOM_SHADOW_SCALE.offsetX ||
    offsetY.trim() !== DEFAULT_CUSTOM_SHADOW_SCALE.offsetY
  )
}

function resolveModeScopedValue(
  raw: ModeScopedValue,
  mode: ThemeMode
): string | undefined {
  const value = typeof raw === "string" ? raw : raw[mode]
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

const attributesCache = new WeakMap<
  ThemeState,
  Readonly<Record<string, string>>
>()
const derivedCache = new WeakMap<
  ThemeState,
  Partial<Record<ThemeMode, DerivedSurfaceOutput>>
>()
const resolvedRestoreCache = new WeakMap<ThemeState, ResolvedRestoreCache>()

/**
 * Build the canonically sorted space-delimited `data-ui-families` token list
 * for discrete Tier 2 Family Overrides (`cards.framing`, `buttons.bevel`,
 * `overlays.material`), optionally filtered to one Component Family.
 */
export function formatFamilyAttrTokens(
  familyOverrides: ThemeFamilyOverrides,
  filterFamily?: ComponentFamilyId
): string[] {
  const tokens: string[] = []
  if (
    (!filterFamily || filterFamily === "cards") &&
    familyOverrides.cards?.framing
  ) {
    const cardTuple = FRAMING_RECIPES[familyOverrides.cards.framing]
    tokens.push(
      "cards-framing",
      `cards-e-${cardTuple.envelope}`,
      `cards-h-${cardTuple.header}`,
      `cards-f-${cardTuple.footer}`
    )
  }
  if (
    (!filterFamily || filterFamily === "buttons") &&
    familyOverrides.buttons?.bevel
  ) {
    tokens.push(
      "buttons-bevel",
      `buttons-bevel-${familyOverrides.buttons.bevel}`
    )
  }
  if (
    (!filterFamily || filterFamily === "overlays") &&
    familyOverrides.overlays?.material
  ) {
    tokens.push(
      "overlays-material",
      `overlays-material-${familyOverrides.overlays.material}`
    )
  }
  return tokens.sort()
}

/**
 * Compute all `data-ui-*` attributes for `<html>` (`16` always + conditional
 * per ADR 0004), memoized per `ThemeState` identity.
 */
export function computeThemeAttributes(
  themeState: ThemeState
): Readonly<Record<string, string>> {
  const cached = attributesCache.get(themeState)
  if (cached) return cached

  const { color, typography, framing, finish, interaction, familyOverrides } =
    themeState
  const physics = resolveEffectivePhysics(themeState)
  const framingAttr = formatFramingAttr(framing)

  const attrs: Record<string, string> = {
    "data-ui-framing": framingAttr,
    "data-ui-finish": finish.profile,
    "data-ui-field-fill": finish.fieldFill,
    "data-ui-control-shape": framing.controlShape,
    "data-ui-density": framing.density,
    "data-ui-contrast": color.contrastLevel,
    "data-ui-tracking": typography.opticalTracking,
    "data-ui-motion": interaction.motion,
    "data-ui-corner-shape": physics.cornerShape,
    "data-ui-border-style": physics.borderStyle,
    "data-ui-material": physics.material,
    "data-ui-contour": physics.surfaceContour,
    "data-ui-bevel": physics.controlBevel,
    "data-ui-state-response": physics.stateResponse,
    "data-ui-focus": physics.focusRing,
    "data-ui-type-scale": physics.typeScale,
  }

  if (
    physics.regionPolarity === "inverted-sidebar" ||
    physics.regionPolarity === "inverted-overlays"
  ) {
    attrs["data-ui-region-polarity"] = physics.regionPolarity
  }
  if (framing.shell !== "auto") {
    attrs["data-ui-shell"] = framing.shell
  }
  const familyTokens = formatFamilyAttrTokens(familyOverrides)
  if (familyTokens.length > 0) {
    attrs["data-ui-families"] = familyTokens.join(" ")
  }

  const frozen = Object.freeze(attrs)
  attributesCache.set(themeState, frozen)
  return frozen
}

const CHAMFER_INSET_FACTOR = 0.586
const INNER_RADIUS_FLOOR_PX = 2
const INSET_OUTER_MULTIPLIER = 3
const CONTROL_RADIUS_MAX_PX = 12

/**
 * Resolve the effective outer corner radius in pixels from a CSS radius token
 * and an optional `radiusOuterPx` Explicit Pin.
 */
export function computeOuterRadiusPx(
  radius: string | undefined,
  framing?: Pick<ThemeFramingDomain, "radiusOuterPx">
): number {
  if (framing?.radiusOuterPx !== undefined) {
    return Math.max(0, framing.radiusOuterPx)
  }
  return Math.max(0, parseLength(radius, "px", 10))
}

/**
 * Canonical Law 3 concentric inner corner radius in pixels. Handles explicit
 * `radiusInnerPx` (unless `ignoreInnerOverride` is true), `radiusOuterPx`,
 * `radiusMode === "uniform"`, the `0.586` chamfer inset factor, `3 * outerPx`
 * inset clamp, and `min(2, outerPx)` zero-guard floor.
 */
export function computeInnerRadiusPx(args: {
  radius: string | undefined
  physics: Pick<
    ResolvedSurfacePhysics,
    "radiusMode" | "cornerShape" | "framePad" | "borderWidth"
  > & { readonly borderStyle?: ResolvedSurfacePhysics["borderStyle"] }
  framing?: Pick<ThemeFramingDomain, "radiusOuterPx" | "radiusInnerPx">
  ignoreInnerOverride?: boolean
}): number {
  const { radius, physics, framing, ignoreInnerOverride = false } = args
  if (!ignoreInnerOverride && framing?.radiusInnerPx !== undefined) {
    return Math.max(0, framing.radiusInnerPx)
  }
  const outerPx = computeOuterRadiusPx(radius, framing)
  if (outerPx <= 0) return 0
  if (physics.radiusMode === "uniform") return outerPx
  const padPx = Math.max(0, parseLength(physics.framePad, "px", 6))
  // Ring borders render as external box-shadows (`border-width: 0px`), so they
  // occupy 0px of inner border inset when computing concentric inner radii.
  const borderPx =
    physics.borderStyle === "ring"
      ? 0
      : Math.max(0, parseLength(physics.borderWidth, "px", 1))
  const effectiveInset = Math.min(
    padPx + borderPx,
    INSET_OUTER_MULTIPLIER * outerPx
  )
  const factor = physics.cornerShape === "chamfer" ? CHAMFER_INSET_FACTOR : 1
  return Math.max(
    Math.min(INNER_RADIUS_FLOOR_PX, outerPx),
    outerPx - factor * effectiveInset
  )
}

/**
 * Canonical `--radius-control` pixel computation matching `deriveSurfaceProperties`
 * (`min(12px, max(min(2px, outer), inner))` for concentric framing, `outerPx` for
 * uniform, and `9999` for `pill`), shared with `family-override-schema.ts` and
 * `dtcg-generator.ts`.
 */
export function computeControlRadiusPx(args: {
  controlShape: ThemeFramingDomain["controlShape"]
  radiusMode: ResolvedSurfacePhysics["radiusMode"]
  outerPx: number
  innerPx: number
}): number {
  if (args.controlShape === "pill") return 9999
  if (args.radiusMode === "uniform") return args.outerPx
  return Math.min(
    CONTROL_RADIUS_MAX_PX,
    Math.max(Math.min(INNER_RADIUS_FLOOR_PX, args.outerPx), args.innerPx)
  )
}

function buildDerivedSurface(
  themeState: ThemeState,
  mode: ThemeMode
): DerivedSurfaceOutput {
  const { color, framing, finish, interaction, familyOverrides } = themeState
  const modeColors = color[mode]
  const physics = Object.freeze(resolveEffectivePhysics(themeState))
  const attributes = computeThemeAttributes(themeState)
  const ownShadows = hasOwnShadowsForMode(finish.shadows, mode)

  const properties: Record<string, string> = {}

  // 1-4. Surfaces via CSS color-mix(in oklab, ...).
  if (mode === "light") {
    properties["--surface-tray"] =
      physics.material === "opaque"
        ? "color-mix(in oklab, var(--background) 93%, var(--foreground))"
        : "color-mix(in oklab, var(--card) 72%, transparent)"
    properties["--surface-well"] =
      "color-mix(in oklab, var(--background) 94%, var(--foreground))"
  } else {
    properties["--surface-tray"] =
      physics.material === "opaque"
        ? "color-mix(in oklab, var(--background) 82%, black)"
        : "color-mix(in oklab, var(--card) 74%, transparent)"
    properties["--surface-well"] =
      "color-mix(in oklab, var(--background) 78%, black)"
  }

  const floatingBase =
    mode === "light" && physics.regionPolarity === "inverted-overlays"
      ? color.dark.popover || "var(--popover)"
      : "var(--popover)"
  properties["--surface-floating"] =
    physics.material === "opaque"
      ? floatingBase
      : physics.material === "frosted"
        ? `color-mix(in oklab, ${floatingBase} 84%, transparent)`
        : `color-mix(in oklab, ${floatingBase} 68%, transparent)`

  const borderOpacityPct = clampBorderOpacityPct(finish.borderOpacityPct)
  if (borderOpacityPct !== null) {
    properties["--border-subtle"] =
      borderOpacityPct >= 100
        ? "var(--border)"
        : `color-mix(in oklab, var(--border) ${formatCssNumber(borderOpacityPct, 1)}%, transparent)`
  } else {
    properties["--border-subtle"] =
      finish.profile === "minimal"
        ? "color-mix(in oklab, var(--border) 75%, transparent)"
        : "var(--border)"
  }

  // 5-6. Current surface rebinding hook and WHCM transparent stroke.
  properties["--ui-surface-current"] = "var(--background)"
  properties["--ui-stroke-transparent"] = "transparent"

  // 7-11. Concentric radii (DaisyUI zero-guard, chamfer 0.586, 16px Textarea cap)
  // plus unitless --ui-inset-factor and optional explicit pin tokens for local calc().
  const rawRadius = framing.radius.trim()
  const radiusOuterExpr =
    framing.radiusOuterPx !== undefined
      ? `${formatCssNumber(Math.max(0, framing.radiusOuterPx))}px`
      : rawRadius === "0"
        ? "0px"
        : "var(--radius)"
  properties["--radius-outer"] = radiusOuterExpr
  properties["--ui-inset-factor"] =
    physics.radiusMode === "uniform"
      ? "0"
      : physics.cornerShape === "chamfer"
        ? String(CHAMFER_INSET_FACTOR)
        : "1"

  if (framing.radiusInnerPx !== undefined) {
    const pinnedInner = `${formatCssNumber(Math.max(0, framing.radiusInnerPx))}px`
    properties["--radius-inner"] = pinnedInner
    properties["--radius-inner-pin"] = pinnedInner
  } else if (physics.radiusMode === "uniform") {
    properties["--radius-inner"] = "var(--radius-outer)"
  } else {
    const insetBorderExpr =
      physics.borderStyle === "ring" ? "0px" : "var(--border-width)"
    const insetExpr = `min(var(--frame-pad) + ${insetBorderExpr}, ${INSET_OUTER_MULTIPLIER} * var(--radius-outer))`
    const subtracted =
      physics.cornerShape === "chamfer"
        ? `${CHAMFER_INSET_FACTOR} * ${insetExpr}`
        : insetExpr
    properties["--radius-inner"] =
      `max(min(${INNER_RADIUS_FLOOR_PX}px, var(--radius-outer)), calc(var(--radius-outer) - ${subtracted}))`
  }

  properties["--radius-control"] =
    framing.controlShape === "pill"
      ? "9999px"
      : physics.radiusMode === "uniform"
        ? "var(--radius-outer)"
        : "min(12px, max(min(2px, var(--radius-outer)), var(--radius-inner)))"
  properties["--radius-textarea"] = "min(16px, var(--radius-inner))"
  properties["--radius-segment"] =
    "max(min(2px, var(--radius-outer)), calc(var(--radius-inner) * 0.35))"

  // 12-14. Frame padding, segmented reveal gap (CSS calc()), and borders.
  properties["--frame-pad"] = physics.framePad
  if (framing.segmentedGapPx !== undefined) {
    const pinnedGap = `${formatCssNumber(Math.max(0, framing.segmentedGapPx))}px`
    properties["--segment-gap"] = pinnedGap
    properties["--segment-gap-pin"] = pinnedGap
  } else {
    properties["--segment-gap"] =
      "max(3px, calc(2 * var(--border-width, 1px) + 1px))"
  }
  properties["--border-width"] = physics.borderWidth
  properties["--ui-border-width-base"] = physics.borderWidth
  properties["--ui-control-border-width"] =
    finish.borderWidth !== undefined
      ? physics.borderWidth
      : physics.borderStyle === "ring" && physics.borderWidth === "0.5px"
        ? "1px"
        : physics.borderWidth

  // 16-19. Surface elevation, floating shadow, specular rim, and sunken well.
  properties["--shadow-surface"] = deriveSurfaceShadow(
    mode,
    physics,
    finish,
    ownShadows
  )
  properties["--shadow-floating"] = deriveFloatingShadow(
    mode,
    physics,
    finish,
    ownShadows
  )
  properties["--inset-shadow-specular"] = deriveSpecularShadow(
    mode,
    physics,
    finish
  )

  if (mode === "light") {
    properties["--inset-shadow-well"] =
      "inset 0 1px 2px oklch(0 0 0 / 0.06), inset 0 0 0 0.5px var(--border-subtle)"
  } else {
    const blackFloor = isDarkBlackFloor(color.dark.background)
    properties["--inset-shadow-well"] =
      `inset 0 1px 3px oklch(0 0 0 / ${blackFloor ? "0.68" : "0.45"}), inset 0 -1px 0 oklch(1 0 0 / ${blackFloor ? "0.09" : "0.06"})`
  }

  // 20-21. Material optics.
  const optics = MATERIAL_OPTICS[physics.material]
  properties["--material-blur"] =
    finish.glassBlurPx !== undefined
      ? `${formatCssNumber(Math.max(0, finish.glassBlurPx))}px`
      : optics.blur
  properties["--material-saturate"] = optics.saturate

  // 22-26. Motion tokens (Tailwind v4 native + fast/base/slow scale).
  const motion = MOTION_TOKENS[interaction.motion]
  properties["--default-transition-duration"] = motion.duration
  properties["--default-transition-timing-function"] = motion.timing
  properties["--duration-fast"] = motion.fast
  properties["--duration-base"] = motion.duration
  properties["--duration-slow"] = motion.slow

  // 27-28. Focus ring tokens.
  const focus = FOCUS_RING_TOKENS[physics.focusRing]
  properties["--focus-ring-width"] = focus.width
  properties["--focus-ring-offset"] = focus.offset

  // 29-32. State layers, heading weight, icon stroke.
  const hoverPct = color.contrastLevel === "high" ? "12%" : "8%"
  const activePct = color.contrastLevel === "high" ? "16%" : "10%"
  properties["--ui-state-hover"] =
    `color-mix(in oklab, var(--foreground) ${hoverPct}, transparent)`
  properties["--ui-state-active"] =
    `color-mix(in oklab, var(--foreground) ${activePct}, transparent)`
  properties["--font-weight-heading"] = physics.headingWeight
  properties["--icon-stroke-width"] = physics.iconStroke

  // Optional continuous relief controls emitted only when explicitly pinned.
  if (finish.contourStrengthPct !== undefined) {
    properties["--ui-contour-strength"] =
      `${formatCssNumber(Math.min(100, Math.max(0, finish.contourStrengthPct)))}%`
  }
  if (finish.bevelDepthPct !== undefined) {
    properties["--ui-bevel-depth"] =
      `${formatCssNumber(Math.min(100, Math.max(0, finish.bevelDepthPct)))}%`
  }
  if (borderOpacityPct !== null) {
    properties["--ui-border-opacity"] =
      `${formatCssNumber(borderOpacityPct, 1)}%`
  }
  if (mode === "light" && isYellowInkPrimary(modeColors.primary)) {
    properties["--ui-link-color"] = "var(--foreground)"
  }

  // Region Polarity read-only aliases & inversions (0 culori parses, non-destructive).
  if (physics.regionPolarity === "synced-sidebar") {
    for (const [sidebarKey] of SIDEBAR_SYNC_ENTRIES) {
      const syncedValue = resolveEffectiveColor(
        themeState,
        mode,
        sidebarKey
      ).value?.trim()
      if (syncedValue) properties[`--${sidebarKey}`] = syncedValue
    }
  } else if (
    mode === "light" &&
    physics.regionPolarity === "inverted-sidebar"
  ) {
    for (const [sidebarKey] of SIDEBAR_SYNC_ENTRIES) {
      const darkValue = color.dark[sidebarKey]?.trim()
      if (darkValue) properties[`--${sidebarKey}`] = darkValue
    }
  } else if (
    mode === "light" &&
    physics.regionPolarity === "inverted-overlays"
  ) {
    const darkPopover = color.dark.popover?.trim()
    const darkPopoverFg = color.dark["popover-foreground"]?.trim()
    if (darkPopover) properties["--popover"] = darkPopover
    if (darkPopoverFg) properties["--popover-foreground"] = darkPopoverFg
  }

  // Scoped Tier 2 Component Family overrides: emit ONLY when explicitly present.
  for (const [familyId, familyValues] of Object.entries(familyOverrides) as [
    ComponentFamilyId,
    Record<string, unknown> | undefined,
  ][]) {
    if (!familyValues) continue
    const schema = FAMILY_OVERRIDE_SCHEMA[familyId] as Record<
      string,
      FamilyOverrideDescriptor | undefined
    >
    for (const [propKey, rawValue] of Object.entries(familyValues)) {
      if (rawValue === undefined) continue
      const descriptor = schema[propKey]
      if (!descriptor || descriptor.kind !== "var") continue
      const resolved = resolveModeScopedValue(rawValue as ModeScopedValue, mode)
      if (resolved !== undefined) {
        properties[descriptor.cssVar] = resolved
      }
    }
  }

  // Scoped Tier 3 Component Overrides (17 curated primitives): emit ONLY when explicitly present.
  for (const [componentId, componentValues] of Object.entries(
    themeState.componentOverrides
  ) as [ComponentOverrideId, Record<string, unknown> | undefined][]) {
    if (!componentValues) continue
    const spec = COMPONENT_OVERRIDE_REGISTRY[componentId]
    if (!spec) continue
    const tokens = spec.tokens as Record<
      string,
      ComponentOverrideTokenDescriptor | undefined
    >
    for (const [propKey, rawValue] of Object.entries(componentValues)) {
      if (rawValue === undefined) continue
      const descriptor = tokens[propKey]
      if (!descriptor) continue
      const resolved = resolveModeScopedValue(rawValue as ModeScopedValue, mode)
      if (resolved !== undefined) {
        properties[descriptor.cssVar] = resolved
      }
    }
  }

  return Object.freeze({
    physics,
    properties: Object.freeze(properties),
    attributes,
  })
}

/**
 * Compute derived surface, geometry, motion, focus, and active Component
 * Family CSS custom properties plus `data-ui-*` attributes for one mode.
 * Pure, `WeakMap`-memoized on `ThemeState`, zero `culori`, zero `JSON.stringify`.
 */
export function deriveSurfaceProperties(
  themeState: ThemeState,
  mode: ThemeMode = themeState.currentMode
): DerivedSurfaceOutput {
  const existing = derivedCache.get(themeState)
  const cached = existing?.[mode]
  if (cached) return cached

  const output = buildDerivedSurface(themeState, mode)
  derivedCache.set(themeState, { ...existing, [mode]: output })
  return output
}

const MODE_BOUND_FIXED_KEYS: ReadonlySet<string> = new Set([
  "shadow-2xs",
  "shadow-xs",
  "shadow-sm",
  "shadow",
  "shadow-md",
  "shadow-lg",
  "shadow-xl",
  "shadow-2xl",
  "shadow-surface",
  "shadow-floating",
  "inset-shadow-well",
  "inset-shadow-specular",
  "surface-tray",
  "surface-well",
  "surface-floating",
  "border-subtle",
  "ui-surface-current",
  "ui-state-hover",
  "ui-state-active",
  "ui-link-color",
])

const MODE_SCOPED_OVERRIDE_KEYS: ReadonlySet<string> = (() => {
  const set = new Set<string>()
  for (const schema of Object.values(FAMILY_OVERRIDE_SCHEMA)) {
    for (const descriptor of Object.values(
      schema
    ) as FamilyOverrideDescriptor[]) {
      if (descriptor.kind === "var" && descriptor.modeScoped) {
        set.add(descriptor.cssVar.replace(/^--/, ""))
      }
    }
  }
  for (const spec of Object.values(COMPONENT_OVERRIDE_REGISTRY)) {
    for (const descriptor of Object.values(
      spec.tokens
    ) as ComponentOverrideTokenDescriptor[]) {
      if (descriptor.modeScoped) {
        set.add(descriptor.cssVar.replace(/^--/, ""))
      }
    }
  }
  return set
})()

/**
 * Whether a CSS custom property must emit on BOTH mode boundaries
 * (`:root:root, [data-ui-mode="light"][data-ui-mode="light"]` and
 * `.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"]`) even when
 * `lightVal === darkVal`, so `var()` expressions re-evaluate against the
 * island's local mode and Host static mode blocks (e.g. `clean.css`) never
 * shadow equal color/shadow/override tokens inside Live Theme Islands.
 */
const SHADOW_SCALE_KEY_SET: ReadonlySet<string> = new Set([
  "shadow-2xs",
  "shadow-xs",
  "shadow-sm",
  "shadow",
  "shadow-md",
  "shadow-lg",
  "shadow-xl",
  "shadow-2xl",
])

const BUILTIN_COLOR_KEY_SET: ReadonlySet<string> = new Set(THEME_COLOR_KEYS)

/**
 * Whether `key` (with or without leading `--`) is a Host-owned optional token
 * (an extra Host colour or a Tailwind shadow-scale variable) that must NOT
 * write `--<key>: initial;` onto `.dark.dark` or `:root:root` when set in only
 * one mode so untouched Host stylesheet values are never clobbered.
 */
export function isHostOwnedOptionalToken(
  key: string,
  themeState: Pick<ThemeState, "color">
): boolean {
  if (key === "letter-spacing") return false
  const bare = key.startsWith("--") ? key.slice(2) : key
  if (SHADOW_SCALE_KEY_SET.has(bare)) return true
  if (BUILTIN_COLOR_KEY_SET.has(bare)) return false
  return (
    Object.hasOwn(themeState.color.light, bare) ||
    Object.hasOwn(themeState.color.dark, bare)
  )
}

export function isModeBoundProperty(
  key: string,
  value: string,
  themeState: Pick<ThemeState, "color">
): boolean {
  if (!key.startsWith("--") && key === "letter-spacing") return false
  const bare = key.startsWith("--") ? key.slice(2) : key
  if (
    MODE_BOUND_FIXED_KEYS.has(bare) ||
    MODE_SCOPED_OVERRIDE_KEYS.has(bare) ||
    Object.hasOwn(themeState.color.light, bare) ||
    Object.hasOwn(themeState.color.dark, bare)
  ) {
    return true
  }
  return value.includes("var(")
}

function buildPureRestoreShadowScale(
  shadows: CustomShadowScale,
  mode: ThemeMode
): Record<string, string> {
  const spec = shadows[mode]
  const colorVal = spec.color.trim() || DEFAULT_CUSTOM_SHADOW_SCALE[mode].color
  const rawOpacity = Number.parseFloat(spec.opacity.trim())
  const defaultOpacity = Number.parseFloat(
    DEFAULT_CUSTOM_SHADOW_SCALE[mode].opacity
  )
  const opacity = Number.isFinite(rawOpacity)
    ? clampUnit(rawOpacity)
    : defaultOpacity
  const blur = (spec.blur ?? shadows.blur).trim()
  const spread = (spec.spread ?? shadows.spread).trim()
  const offsetX = (spec.offsetX ?? shadows.offsetX).trim()
  const offsetY = (spec.offsetY ?? shadows.offsetY).trim()
  const spread2 = `${parseLength(spread, "px", 0) - 1}px`

  const mix = (multiplier: number) => {
    const pct = formatCssNumber(
      Math.min(100, Math.max(0, opacity * multiplier * 100)),
      2
    )
    return `color-mix(in oklab, ${colorVal} ${pct}%, transparent)`
  }
  const firstLayer = (multiplier: number) =>
    `${offsetX} ${offsetY} ${blur} ${spread} ${mix(multiplier)}`
  const secondLayer = (fixedOffsetY: string, fixedBlur: string) =>
    `${offsetX} ${fixedOffsetY} ${fixedBlur} ${spread2} ${mix(1.0)}`

  return {
    "shadow-2xs": firstLayer(0.5),
    "shadow-xs": firstLayer(0.5),
    "shadow-sm": `${firstLayer(1.0)}, ${secondLayer("1px", "2px")}`,
    shadow: `${firstLayer(1.0)}, ${secondLayer("1px", "2px")}`,
    "shadow-md": `${firstLayer(1.0)}, ${secondLayer("2px", "4px")}`,
    "shadow-lg": `${firstLayer(1.0)}, ${secondLayer("4px", "6px")}`,
    "shadow-xl": `${firstLayer(1.0)}, ${secondLayer("8px", "10px")}`,
    "shadow-2xl": firstLayer(2.5),
  }
}

function collectRestoreModeTokens(
  themeState: ThemeState,
  mode: ThemeMode,
  derivedProperties: Readonly<Record<string, string>>
): Record<string, string> {
  const tokens: Record<string, string> = {}

  for (const [key, raw] of Object.entries(themeState.color[mode]) as [
    string,
    unknown,
  ][]) {
    const value = typeof raw === "string" ? raw.trim() : ""
    if (value && isSafeCssValue(value)) tokens[key] = value
  }

  const modeFonts = resolveModeFonts(themeState.typography, mode)
  for (const slot of FONT_SLOT_KEYS) {
    const value = modeFonts[slot].trim()
    if (value && isSafeCssValue(value)) {
      tokens[FONT_SLOT_TO_CSS_KEY[slot]] = value
    }
  }

  const radius = themeState.framing.radius.trim()
  if (radius && isSafeCssValue(radius)) tokens.radius = radius
  const spacing = themeState.framing.spacing.trim()
  if (spacing && isSafeCssValue(spacing)) tokens.spacing = spacing

  const letterSpacing = themeState.typography.letterSpacing.trim()
  if (letterSpacing && isSafeCssValue(letterSpacing)) {
    tokens["letter-spacing"] = letterSpacing
    const base = letterSpacing === "normal" ? "0em" : "var(--letter-spacing)"
    for (const [name, offset] of TRACKING_OFFSETS) {
      tokens[`tracking-${name}`] = offset ? `calc(${base} ${offset})` : base
    }
  }

  const shadows = themeState.finish.shadows
  if (shadows && hasOwnShadowsForMode(shadows, mode)) {
    for (const [key, val] of Object.entries(
      buildPureRestoreShadowScale(shadows, mode)
    )) {
      if (val && isSafeCssValue(val)) tokens[key] = val
    }
  }

  for (const [prop, val] of Object.entries(derivedProperties)) {
    const key = prop.startsWith("--") ? prop.slice(2) : prop
    if (val && isSafeCssValue(val)) tokens[key] = val
  }

  return tokens
}

/**
 * Build the complete schema-agnostic, `WeakMap`-memoized pre-paint restore
 * payload embedded inside `<ns>:editor` for the isolated head script
 * (`utils/theme-script.ts`), carrying resolved `common`/`light`/`dark` CSS
 * variables (with opposing-mode `initial` resets), validated `data-ui-*`
 * attributes, and pre-extracted active-mode Google font families (`0` culori).
 */
export function buildResolvedRestore(
  themeState: ThemeState
): ResolvedRestoreCache {
  const cached = resolvedRestoreCache.get(themeState)
  if (cached) return cached

  const lightDerived = deriveSurfaceProperties(themeState, "light")
  const darkDerived = deriveSurfaceProperties(themeState, "dark")

  const lightTokens = collectRestoreModeTokens(
    themeState,
    "light",
    lightDerived.properties
  )
  const darkTokens = collectRestoreModeTokens(
    themeState,
    "dark",
    darkDerived.properties
  )

  const common: Record<string, string> = {}
  const light: Record<string, string> = {}
  const dark: Record<string, string> = {}
  const lightOnly: Record<string, string> = {}
  const darkOnly: Record<string, string> = {}

  for (const [key, lightVal] of Object.entries(lightTokens)) {
    const darkVal = darkTokens[key]
    if (darkVal === lightVal) {
      if (isModeBoundProperty(key, lightVal, themeState)) {
        light[key] = lightVal
        dark[key] = darkVal
      } else {
        common[key] = lightVal
      }
    } else if (darkVal !== undefined) {
      light[key] = lightVal
    } else if (isHostOwnedOptionalToken(key, themeState)) {
      lightOnly[key] = lightVal
    } else {
      light[key] = lightVal
      dark[key] = "initial"
    }
  }

  for (const [key, darkVal] of Object.entries(darkTokens)) {
    if (lightTokens[key] === darkVal) continue
    if (!(key in lightTokens) && isHostOwnedOptionalToken(key, themeState)) {
      darkOnly[key] = darkVal
    } else {
      dark[key] = darkVal
      if (!(key in lightTokens)) {
        light[key] = "initial"
      }
    }
  }

  const themeFonts = getThemeFonts(themeState.typography)
  const restore: ResolvedRestoreCache = Object.freeze({
    attrs: lightDerived.attributes,
    common: Object.freeze(common),
    light: Object.freeze(light),
    dark: Object.freeze(dark),
    ...(Object.keys(lightOnly).length > 0
      ? { lightOnly: Object.freeze(lightOnly) }
      : {}),
    ...(Object.keys(darkOnly).length > 0
      ? { darkOnly: Object.freeze(darkOnly) }
      : {}),
    fonts: Object.freeze({
      light: Object.freeze([...themeFonts.lightFamilies]),
      dark: Object.freeze([...themeFonts.darkFamilies]),
    }),
  })
  resolvedRestoreCache.set(themeState, restore)
  return restore
}
