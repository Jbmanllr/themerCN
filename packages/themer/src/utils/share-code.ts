// Versioned 64-bit Base62 share code v"b" codec with synchronous authored-base
// JSON delta (up to 2,000 chars) and explicit fidelity/breakdown reporting.
//
// Contract:
// - Pure `utils` layer module (ADR 0003): zero DOM, zero localStorage, zero
//   network, zero `JSON.stringify` calls (uses canonical sorted-key JSON
//   serialization so `CodePanelDialog` stays at 0 extra stringifies in
//   `store-action.count.test.tsx`), and zero `isDeepEqual` calls.
// - `BigInt` is strictly internal to this module (never exposed in exported
//   types, store state, or JSON payloads).
// - Version `"b"` packs 20 global fields into 62 active bits + 2 reserved global
//   headroom bits (bits 62..63, must be `0`) = 64 bits (`2..12` Base62 chars,
//   default `"b0"`).
// - Append-only tables: index 0 is always the canonical default (`finish[0]` is
//   `"flat"` per C7; `preset[0]` is `"default"`; `palette[0]` is `"default"`;
//   `framing[0]` is `"e-unified h-integrated f-integrated"`; `cornerShape[0]`
//   is `"auto"`). Never reorder entries.
// - Decoding never throws and never silently clamps: rejects v`"a"` or unknown
//   versions, Base62 values `> 2^64 - 1`, non-zero reserved bits `62..63`,
//   out-of-range table/enum indices, and prototype-pollution keys.

import { RADIUS_PRESETS } from "../config/constants"
import {
  BUILT_IN_DEFAULT_PRESET_ID,
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultHSLAdjustments,
} from "../config/defaults"
import {
  CORE_FLAGSHIP_PRESET_IDS,
  SHADCN_FLAGSHIP_PRESET_IDS,
} from "../config/flagship-presets"
import {
  BUILT_IN_PALETTE_IDS,
  hasPalette,
  resolveBuiltInColorPalette,
} from "../config/palettes"
import {
  collapseAppliedMix,
  hasPreset,
  resolveBuiltInPreset,
} from "../config/presets"
import {
  pruneComponentOverrides,
  pruneDarkFonts,
  pruneFamilyOverrides,
  pruneFinishDomain,
  pruneFramingDomain,
  pruneInteractionDomain,
  pruneTypographyDomain,
} from "../config/theme-normalization"
import { FROZEN_TWEAKCN_PRESET_IDS } from "../config/tweakcn-presets"
import { TYPOGRAPHY_PAIRING_FONTS } from "../config/typography-pairings"
import type {
  AccentChroma,
  AppShellMode,
  ColorTransformCheckpoint,
  ComponentFamilyId,
  ComponentOverrideId,
  ComponentOverrideTokenDescriptor,
  ContainerFraming,
  ContinuousOverrideKey,
  ContrastLevel,
  CustomShadowModeSpec,
  CustomShadowScale,
  FontSlotKey,
  HSLAdjustments,
  ModeScopedValue,
  NeutralTint,
  PageSectionStyle,
  ResolvedSurfacePhysics,
  ThemeColorDomain,
  ThemeColorTokens,
  ThemeComponentOverrides,
  ThemeDomain,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeFontSlots,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeState,
  ThemeTypographyDomain,
} from "../types"
import {
  ACCENT_CHROMAS,
  APP_SHELL_MODES,
  BORDER_STYLES,
  CONTINUOUS_OVERRIDE_BOUNDS,
  CONTRAST_LEVELS,
  CONTROL_BEVELS,
  CONTROL_SHAPES,
  CORNER_SHAPES,
  DARK_ELEVATIONS,
  ELEVATIONS,
  ENVELOPE_DEFAULT_CAP,
  FIELD_FILLS,
  FINISHES,
  FOCUS_RINGS,
  FRAMING_RECIPES,
  HEADING_WEIGHTS,
  ICON_STROKES,
  LEGAL_FRAME_COMPOSITIONS,
  LIGHT_ANGLES,
  MATERIALS,
  NEUTRAL_TINTS,
  PAGE_SECTION_STYLES,
  RADIUS_MODES,
  SHADOW_TINTS,
  SPECULAR_RIMS,
  STATE_RESPONSES,
  SURFACE_CONTOURS,
  THEME_DOMAINS,
  TYPE_SCALES,
  formatFramingAttr,
  matchFramingRecipe,
} from "../types/design-axes"
import {
  COMPONENT_FAMILY_IDS,
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/slot-registry"
import { FONT_SLOT_KEYS, THEME_COLOR_KEYS } from "../types/theme"
import { isValidColor } from "./color-converter"
import { applyColorTransforms } from "./color-transforms"
import { isSafeCssValue } from "./css-value-safety"
import { isIdentityHslAdjustment } from "./hsl-adjust"
import { convertLength } from "./length"

const BASE62_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
const BASE62_RADIX = 62n
const MAX_U64 = (1n << 64n) - 1n
const RESERVED_GLOBAL_BITS_MASK = 3n << 62n

/** Active Share Code wire version (`"b"` — 64-bit BigInt v2 codec). */
export const SHARE_CODE_VERSION = "b" as const

/** Maximum character length of a lossless extended share code (`b<base62>.<delta>`). */
export const MAX_EXTENDED_SHARE_CODE_CHARS = 2000

/** Append-only preset table indexed by bits 0..6 (`0 = "default"`, `1..7` Core Flagships, `8..49` tweakcn, `50..57` shadcn Flagships). */
export const SHARE_CODE_PRESET_TABLE: readonly string[] = [
  BUILT_IN_DEFAULT_PRESET_ID,
  ...CORE_FLAGSHIP_PRESET_IDS,
  ...FROZEN_TWEAKCN_PRESET_IDS,
  ...SHADCN_FLAGSHIP_PRESET_IDS,
]

/** Immutable append-only 53-entry built-in Color Palette table indexed by bits 7..13. */
export const SHARE_CODE_PALETTE_TABLE: readonly string[] = BUILT_IN_PALETTE_IDS

/** Canonical 50-entry legal Container Framing tuple table indexed by bits 25..30 (`0..7` recipes, `8..49` asymmetric; `50..63` reserved). */
export const SHARE_CODE_FRAMING_TABLE: readonly string[] =
  LEGAL_FRAME_COMPOSITIONS.map(formatFramingAttr)

const NEUTRAL_TINT_TABLE = [
  "neutral",
  "auto",
  "warm",
  "cool",
  "sage",
  "mauve",
] as const
const CONTRAST_LEVEL_TABLE = ["standard", "soft", "high"] as const
const ACCENT_CHROMA_TABLE = [
  "balanced",
  "monochrome",
  "muted",
  "vivid",
] as const
const REGION_POLARITY_TABLE = [
  "matched",
  "synced-sidebar",
  "inverted-sidebar",
  "inverted-overlays",
] as const
const APP_SHELL_TABLE = APP_SHELL_MODES
const RADIUS_STEP_TABLE = [
  "preset",
  "none",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
  "full",
] as const
const CONTROL_SHAPE_TABLE = CONTROL_SHAPES
const CORNER_SHAPE_TABLE = ["auto", ...CORNER_SHAPES] as const
const DENSITY_TABLE = ["standard", "compact", "comfortable"] as const
// C7: index 0 MUST be "flat" (neutral baseline).
const FINISH_TABLE = FINISHES
const FIELD_FILL_TABLE = FIELD_FILLS
const DARK_ELEVATION_TABLE = [
  "auto",
  "luminance-step",
  "border-rim",
  "shadow",
] as const
const TYPOGRAPHY_PAIRING_TABLE = [
  "preset",
  "system",
  "geometric",
  "editorial",
  "technical",
  "rounded",
  "custom",
] as const
const OPTICAL_TRACKING_TABLE = ["normal", "tight", "wide"] as const
const MOTION_TABLE = ["crisp", "instant", "fluid", "bouncy"] as const
const STATE_RESPONSE_TABLE = [
  "auto",
  "surface-tint",
  "border-brighten",
  "press-depress",
  "lift",
  "invert",
] as const
const FOCUS_RING_TABLE = [
  "auto",
  "offset-ring",
  "soft-glow",
  "solid-outline",
  "high-contrast",
] as const

export interface ShareCodeFieldSpec {
  readonly key: string
  readonly offset: number
  readonly bits: number
  readonly values: readonly string[]
}

/** Complete 20-field, 62-active-bit (+ 2 reserved global bits = 64-bit) version `"b"` specification. */
export const SHARE_CODE_FIELDS: readonly ShareCodeFieldSpec[] = [
  { key: "preset", offset: 0, bits: 7, values: SHARE_CODE_PRESET_TABLE },
  { key: "palette", offset: 7, bits: 7, values: SHARE_CODE_PALETTE_TABLE },
  { key: "neutralTint", offset: 14, bits: 3, values: NEUTRAL_TINT_TABLE },
  { key: "contrastLevel", offset: 17, bits: 2, values: CONTRAST_LEVEL_TABLE },
  { key: "accentChroma", offset: 19, bits: 2, values: ACCENT_CHROMA_TABLE },
  { key: "regionPolarity", offset: 21, bits: 2, values: REGION_POLARITY_TABLE },
  { key: "appShell", offset: 23, bits: 2, values: APP_SHELL_TABLE },
  { key: "framing", offset: 25, bits: 6, values: SHARE_CODE_FRAMING_TABLE },
  { key: "radiusStep", offset: 31, bits: 3, values: RADIUS_STEP_TABLE },
  { key: "controlShape", offset: 34, bits: 1, values: CONTROL_SHAPE_TABLE },
  { key: "cornerShape", offset: 35, bits: 2, values: CORNER_SHAPE_TABLE },
  { key: "density", offset: 37, bits: 2, values: DENSITY_TABLE },
  { key: "finish", offset: 39, bits: 4, values: FINISH_TABLE },
  { key: "fieldFill", offset: 43, bits: 3, values: FIELD_FILL_TABLE },
  { key: "darkElevation", offset: 46, bits: 2, values: DARK_ELEVATION_TABLE },
  {
    key: "typographyPairing",
    offset: 48,
    bits: 4,
    values: TYPOGRAPHY_PAIRING_TABLE,
  },
  {
    key: "opticalTracking",
    offset: 52,
    bits: 2,
    values: OPTICAL_TRACKING_TABLE,
  },
  { key: "motion", offset: 54, bits: 2, values: MOTION_TABLE },
  { key: "stateResponse", offset: 56, bits: 3, values: STATE_RESPONSE_TABLE },
  { key: "focusRing", offset: 59, bits: 3, values: FOCUS_RING_TABLE },
] as const

/** Active packed bit width for version `"b"` (`62` active + `2` reserved global bits = `64`). */
export const SHARE_CODE_TOTAL_BITS = SHARE_CODE_FIELDS.reduce(
  (sum, field) => sum + field.bits,
  0
)

const PRESET_INDEX_MAP = new Map<string, number>(
  SHARE_CODE_PRESET_TABLE.map((id, idx) => [id, idx])
)
const PALETTE_INDEX_MAP = new Map<string, number>(
  SHARE_CODE_PALETTE_TABLE.map((id, idx) => [id, idx])
)
const FRAMING_INDEX_MAP = new Map<string, number>(
  SHARE_CODE_FRAMING_TABLE.map((attr, idx) => [attr, idx])
)

const COMPACT_CODE_PATTERN = /^b[0-9A-Za-z]{1,11}$/
const EXTENDED_CODE_PATTERN = /^b[0-9A-Za-z]{1,11}\.[A-Za-z0-9_-]+$/

/** Fidelity classification for an encoded share code. */
export type ShareCodeFidelity = "exact" | "extended" | "axes-only"

/** Per-category breakdown of overrides omitted when `fidelity === "axes-only"`. */
export interface ShareCodeExcludedBreakdown {
  readonly colors: number
  readonly typography: number
  readonly framing: number
  readonly shadows: number
  readonly pins: number
  readonly families: number
  readonly components: number
  readonly metadata: number
}

const ZERO_BREAKDOWN: ShareCodeExcludedBreakdown = Object.freeze({
  colors: 0,
  typography: 0,
  framing: 0,
  shadows: 0,
  pins: 0,
  families: 0,
  components: 0,
  metadata: 0,
})

/** Result of encoding a v2 5-domain `ThemeState` into a Share Code v`"b"`. */
export interface EncodedShareCode {
  /** Compact 2–12 char versioned Base62 axis code (`b<base62>`). */
  readonly compact: string
  /** Lossless share code (`compact` when exact, `compact.<delta>` when `<= 2,000` chars, or `null` when over cap). */
  readonly full: string | null
  /** Honest fidelity indicator (`"exact"`, `"extended"`, or `"axes-only"`). */
  readonly fidelity: ShareCodeFidelity
  /** Total count of custom overrides excluded when `fidelity === "axes-only"` (`0` otherwise). */
  readonly excludedCount: number
  /** Category breakdown of overrides omitted when `fidelity === "axes-only"` (all zeros otherwise). */
  readonly excludedBreakdown: ShareCodeExcludedBreakdown
  /** Character length of the full lossless representation (even when over cap). */
  readonly byteLength: number
  /** Explicit warning emitted when `fidelity === "axes-only"` pointing to lossless exports. */
  readonly warning?: string
}

/** Options controlling `decodeShareCode` Host token admission. */
export interface DecodeShareCodeOptions {
  /** Registered Host extra colour keys (without `--`) allowed alongside the 32 built-in colour keys. */
  readonly extraColorKeys?: readonly string[]
}

/** Discriminated result of decoding a Share Code v`"b"` into v2 5-domain state. */
export type DecodeShareCodeResult =
  | {
      readonly ok: true
      readonly presetId: string | null
      readonly appliedMix?: Partial<Record<ThemeDomain, string>>
      readonly color: ThemeColorDomain
      readonly typography: ThemeTypographyDomain
      readonly framing: ThemeFramingDomain
      readonly finish: ThemeFinishDomain
      readonly interaction: ThemeInteractionDomain
      readonly familyOverrides: ThemeFamilyOverrides
      readonly componentOverrides: ThemeComponentOverrides
      readonly fidelity: "exact" | "extended"
      readonly warnings: string[]
    }
  | {
      readonly ok: false
      readonly reason: string
    }

interface ShareCodeShadowModeDelta {
  color?: string
  opacity?: string
  blur?: string | null
  spread?: string | null
  offsetX?: string | null
  offsetY?: string | null
}

interface ShareCodeShadowsDelta {
  blur?: string
  spread?: string
  offsetX?: string
  offsetY?: string
  light?: ShareCodeShadowModeDelta
  dark?: ShareCodeShadowModeDelta
}

interface ShareCodeCheckpointBaseDelta {
  t?: NeutralTint
  c?: ContrastLevel
  a?: AccentChroma
}

interface ShareCodeDelta {
  p?: string | null
  pal?: string | null
  m?: Partial<Record<ThemeDomain, string>>
  l?: Record<string, string>
  d?: Record<string, string>
  bk?: 1
  cb?: ShareCodeCheckpointBaseDelta
  h?: HSLAdjustments
  tf?: Partial<ThemeFontSlots>
  tdf?: Partial<ThemeFontSlots>
  tdfc?: FontSlotKey[]
  tl?: string
  gp?: PageSectionStyle
  gr?: string
  gs?: string
  sh?: ShareCodeShadowsDelta | null
  x?: Record<string, string | number>
  xc?: string[]
  f?: Record<string, Record<string, ModeScopedValue | number>>
  fc?: string[]
  c?: Record<string, Record<string, ModeScopedValue>>
  cc?: string[]
}

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"])
const BUILT_IN_COLOR_KEY_SET = new Set<string>(THEME_COLOR_KEYS)
const THEME_DOMAIN_SET = new Set<string>(THEME_DOMAINS)
const FONT_SLOT_SET = new Set<string>(FONT_SLOT_KEYS)
const FAMILY_ID_SET = new Set<string>(COMPONENT_FAMILY_IDS)
const COMPONENT_ID_SET = new Set<string>(COMPONENT_OVERRIDE_IDS)
const SHADOW_MODE_KEYS = new Set([
  "color",
  "opacity",
  "blur",
  "spread",
  "offsetX",
  "offsetY",
])
const SHADOW_TOP_KEYS = new Set([
  "blur",
  "spread",
  "offsetX",
  "offsetY",
  "light",
  "dark",
])

function toBase62BigInt(value: bigint): string {
  if (value === 0n) return "0"
  let remaining = value
  let out = ""
  while (remaining > 0n) {
    const digit = Number(remaining % BASE62_RADIX)
    out = BASE62_ALPHABET[digit]! + out
    remaining /= BASE62_RADIX
  }
  return out
}

function fromBase62BigInt(payload: string): bigint | null {
  if (!payload) return null
  let value = 0n
  for (let i = 0; i < payload.length; i++) {
    const idx = BASE62_ALPHABET.indexOf(payload[i]!)
    if (idx < 0) return null
    value = value * BASE62_RADIX + BigInt(idx)
    if (value > MAX_U64) return null
  }
  return value
}

function indexOfOrZero(table: readonly string[], value: string): number {
  const idx = table.indexOf(value)
  return idx >= 0 ? idx : 0
}

function normalizeRadiusStep(
  radius: string | undefined,
  presetRadius: string | undefined
): (typeof RADIUS_STEP_TABLE)[number] {
  const current = radius?.trim() ?? ""
  const base = presetRadius?.trim() ?? ""
  if (current === base) return "preset"
  for (const [step, value] of Object.entries(RADIUS_PRESETS) as [
    keyof typeof RADIUS_PRESETS,
    string,
  ][]) {
    if (current === value) return step
    const curPx = convertLength(current, "px")
    const valPx = convertLength(value, "px")
    if (curPx !== null && valPx !== null && Math.abs(curPx - valPx) < 0.01) {
      return step
    }
  }
  return "preset"
}

function packCompactValue(themeState: ThemeState): bigint {
  const presetIndex =
    themeState.presetId !== null
      ? (PRESET_INDEX_MAP.get(themeState.presetId) ?? 0)
      : 0
  const presetId = SHARE_CODE_PRESET_TABLE[presetIndex]!
  const presetResolved = resolveBuiltInPreset(presetId)

  const paletteIndex =
    themeState.color.paletteId !== null
      ? (PALETTE_INDEX_MAP.get(themeState.color.paletteId) ?? 0)
      : 0

  const framingIndex =
    FRAMING_INDEX_MAP.get(formatFramingAttr(themeState.framing)) ?? 0

  const radiusStep = normalizeRadiusStep(
    themeState.framing.radius,
    presetResolved.framing.radius
  )

  const typographyStep =
    themeState.typography.pairing === presetResolved.typography.pairing
      ? "preset"
      : themeState.typography.pairing

  const cornerShapeStep = themeState.framing.cornerShape ?? "auto"
  const darkElevationStep = themeState.finish.darkElevation ?? "auto"
  const stateResponseStep = themeState.interaction.stateResponse ?? "auto"
  const focusRingStep = themeState.interaction.focusRing ?? "auto"

  const indices: readonly number[] = [
    presetIndex,
    paletteIndex,
    indexOfOrZero(NEUTRAL_TINT_TABLE, themeState.color.neutralTint),
    indexOfOrZero(CONTRAST_LEVEL_TABLE, themeState.color.contrastLevel),
    indexOfOrZero(ACCENT_CHROMA_TABLE, themeState.color.accentChroma),
    indexOfOrZero(REGION_POLARITY_TABLE, themeState.color.regionPolarity),
    indexOfOrZero(APP_SHELL_TABLE, themeState.framing.shell),
    framingIndex,
    indexOfOrZero(RADIUS_STEP_TABLE, radiusStep),
    indexOfOrZero(CONTROL_SHAPE_TABLE, themeState.framing.controlShape),
    indexOfOrZero(CORNER_SHAPE_TABLE, cornerShapeStep),
    indexOfOrZero(DENSITY_TABLE, themeState.framing.density),
    indexOfOrZero(FINISH_TABLE, themeState.finish.profile),
    indexOfOrZero(FIELD_FILL_TABLE, themeState.finish.fieldFill),
    indexOfOrZero(DARK_ELEVATION_TABLE, darkElevationStep),
    indexOfOrZero(TYPOGRAPHY_PAIRING_TABLE, typographyStep),
    indexOfOrZero(
      OPTICAL_TRACKING_TABLE,
      themeState.typography.opticalTracking
    ),
    indexOfOrZero(MOTION_TABLE, themeState.interaction.motion),
    indexOfOrZero(STATE_RESPONSE_TABLE, stateResponseStep),
    indexOfOrZero(FOCUS_RING_TABLE, focusRingStep),
  ]

  let packed = 0n
  for (let i = 0; i < SHARE_CODE_FIELDS.length; i++) {
    const field = SHARE_CODE_FIELDS[i]!
    packed |= BigInt(indices[i]!) << BigInt(field.offset)
  }
  return packed
}

interface UnpackedCompactState {
  presetId: string
  paletteBase: {
    paletteId: string
    light: ThemeColorTokens
    dark: ThemeColorTokens
    neutralTint: NeutralTint
    contrastLevel: ContrastLevel
    accentChroma: AccentChroma
  }
  color: ThemeColorDomain
  typography: ThemeTypographyDomain
  framing: ThemeFramingDomain
  finish: ThemeFinishDomain
  interaction: ThemeInteractionDomain
  familyOverrides: ThemeFamilyOverrides
  componentOverrides: ThemeComponentOverrides
}

function unpackCompactValue(
  packed: bigint
): { ok: true; state: UnpackedCompactState } | { ok: false; reason: string } {
  if ((packed & RESERVED_GLOBAL_BITS_MASK) !== 0n) {
    return {
      ok: false,
      reason: "Share code has non-zero reserved global bits (62..63).",
    }
  }

  const readIndex = (fieldIndex: number): number | null => {
    const field = SHARE_CODE_FIELDS[fieldIndex]!
    const mask = (1n << BigInt(field.bits)) - 1n
    const idx = Number((packed >> BigInt(field.offset)) & mask)
    return idx < field.values.length ? idx : null
  }

  const indices: number[] = []
  for (let i = 0; i < SHARE_CODE_FIELDS.length; i++) {
    const idx = readIndex(i)
    if (idx === null) {
      const field = SHARE_CODE_FIELDS[i]!
      return {
        ok: false,
        reason: `Share code field "${field.key}" has an out-of-range index.`,
      }
    }
    indices.push(idx)
  }

  const presetId = SHARE_CODE_PRESET_TABLE[indices[0]!]!
  const paletteId = SHARE_CODE_PALETTE_TABLE[indices[1]!]!
  const neutralTint = NEUTRAL_TINT_TABLE[indices[2]!]!
  const contrastLevel = CONTRAST_LEVEL_TABLE[indices[3]!]!
  const accentChroma = ACCENT_CHROMA_TABLE[indices[4]!]!
  const regionPolarity = REGION_POLARITY_TABLE[indices[5]!]!
  const appShell: AppShellMode = APP_SHELL_TABLE[indices[6]!]!
  const framingTuple = LEGAL_FRAME_COMPOSITIONS[indices[7]!]!
  const radiusStep = RADIUS_STEP_TABLE[indices[8]!]!
  const controlShape = CONTROL_SHAPE_TABLE[indices[9]!]!
  const cornerShapeStep = CORNER_SHAPE_TABLE[indices[10]!]!
  const density = DENSITY_TABLE[indices[11]!]!
  const finishProfile = FINISH_TABLE[indices[12]!]!
  const fieldFill = FIELD_FILL_TABLE[indices[13]!]!
  const darkElevationStep = DARK_ELEVATION_TABLE[indices[14]!]!
  const typographyStep = TYPOGRAPHY_PAIRING_TABLE[indices[15]!]!
  const opticalTracking = OPTICAL_TRACKING_TABLE[indices[16]!]!
  const motion = MOTION_TABLE[indices[17]!]!
  const stateResponseStep = STATE_RESPONSE_TABLE[indices[18]!]!
  const focusRingStep = FOCUS_RING_TABLE[indices[19]!]!

  const base = resolveBuiltInPreset(presetId)
  const paletteSource =
    paletteId === base.color.paletteId
      ? {
          paletteId,
          light: base.color.light,
          dark: base.color.dark,
          neutralTint: base.color.neutralTint,
          contrastLevel: base.color.contrastLevel,
          accentChroma: base.color.accentChroma,
        }
      : resolveBuiltInColorPalette(paletteId)

  const authoredLight: ThemeColorTokens = { ...paletteSource.light }
  const authoredDark: ThemeColorTokens = { ...paletteSource.dark }

  const transformsDiverge =
    neutralTint !== paletteSource.neutralTint ||
    contrastLevel !== paletteSource.contrastLevel ||
    accentChroma !== paletteSource.accentChroma

  let finalLight = authoredLight
  let finalDark = authoredDark
  let checkpoint: ColorTransformCheckpoint | undefined
  if (transformsDiverge) {
    const transformed = applyColorTransforms(
      { light: authoredLight, dark: authoredDark },
      {
        neutralTint,
        baseNeutralTint: paletteSource.neutralTint,
        contrastLevel,
        baseContrastLevel: paletteSource.contrastLevel,
        accentChroma,
        baseAccentChroma: paletteSource.accentChroma,
        hslAdjustments: defaultHSLAdjustments,
      }
    )
    finalLight = transformed.light
    finalDark = transformed.dark
    checkpoint = {
      light: authoredLight,
      dark: authoredDark,
      baseNeutralTint: paletteSource.neutralTint,
      baseContrastLevel: paletteSource.contrastLevel,
      baseAccentChroma: paletteSource.accentChroma,
    }
  }

  const color: ThemeColorDomain = {
    paletteId,
    light: finalLight,
    dark: finalDark,
    neutralTint,
    contrastLevel,
    accentChroma,
    regionPolarity,
    hslAdjustments: defaultHSLAdjustments,
    ...(checkpoint ? { checkpoint } : {}),
  }

  const typographyPairing: ThemeTypographyDomain["pairing"] =
    typographyStep === "preset" ? base.typography.pairing : typographyStep
  let fonts: ThemeFontSlots = { ...base.typography.fonts }
  let darkFonts = base.typography.darkFonts
    ? { ...base.typography.darkFonts }
    : undefined
  if (
    typographyStep !== "preset" &&
    typographyStep !== "custom" &&
    typographyStep !== base.typography.pairing
  ) {
    fonts = {
      ...TYPOGRAPHY_PAIRING_FONTS[
        typographyStep as keyof typeof TYPOGRAPHY_PAIRING_FONTS
      ],
    }
    darkFonts = undefined
  }
  const typography: ThemeTypographyDomain = pruneTypographyDomain({
    ...base.typography,
    pairing: typographyPairing,
    fonts,
    darkFonts,
    opticalTracking,
  })

  const framing: ThemeFramingDomain = pruneFramingDomain({
    ...base.framing,
    shell: appShell,
    envelope: framingTuple.envelope,
    header: framingTuple.header,
    footer: framingTuple.footer,
    controlShape,
    density,
    radius:
      radiusStep !== "preset"
        ? RADIUS_PRESETS[radiusStep]
        : base.framing.radius,
    cornerShape: cornerShapeStep !== "auto" ? cornerShapeStep : undefined,
  })

  const finish: ThemeFinishDomain = pruneFinishDomain({
    ...base.finish,
    profile: finishProfile,
    fieldFill,
    darkElevation: darkElevationStep !== "auto" ? darkElevationStep : undefined,
  })

  const interaction: ThemeInteractionDomain = pruneInteractionDomain({
    ...base.interaction,
    motion,
    stateResponse: stateResponseStep !== "auto" ? stateResponseStep : undefined,
    focusRing: focusRingStep !== "auto" ? focusRingStep : undefined,
  })

  const familyOverrides: ThemeFamilyOverrides = {}
  for (const [family, values] of Object.entries(base.familyOverrides)) {
    if (values) {
      familyOverrides[family as ComponentFamilyId] = { ...values } as never
    }
  }

  const componentOverrides: ThemeComponentOverrides = {}
  for (const [component, values] of Object.entries(base.componentOverrides)) {
    if (values) {
      componentOverrides[component as ComponentOverrideId] = {
        ...values,
      } as never
    }
  }

  return {
    ok: true,
    state: {
      presetId,
      paletteBase: paletteSource,
      color,
      typography,
      framing,
      finish,
      interaction,
      familyOverrides: pruneFamilyOverrides(familyOverrides),
      componentOverrides: pruneComponentOverrides(componentOverrides),
    },
  }
}

// --- Canonical JSON serializer (zero `JSON.stringify` calls for ADR 0002) ----

function escapeJsonString(value: string): string {
  let out = '"'
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code === 0x22) out += '\\"'
    else if (code === 0x5c) out += "\\\\"
    else if (code === 0x08) out += "\\b"
    else if (code === 0x0c) out += "\\f"
    else if (code === 0x0a) out += "\\n"
    else if (code === 0x0d) out += "\\r"
    else if (code === 0x09) out += "\\t"
    else if (code < 0x20) out += `\\u${code.toString(16).padStart(4, "0")}`
    else out += value[i]
  }
  return `${out}"`
}

function serializeCanonicalJson(value: unknown): string {
  if (value === null) return "null"
  if (typeof value === "boolean") return value ? "true" : "false"
  if (typeof value === "number")
    return Number.isFinite(value) ? `${value}` : "null"
  if (typeof value === "string") return escapeJsonString(value)
  if (Array.isArray(value)) {
    return `[${value.map((item) => serializeCanonicalJson(item)).join(",")}]`
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryVal]) => entryVal !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries
      .map(([k, v]) => `${escapeJsonString(k)}:${serializeCanonicalJson(v)}`)
      .join(",")}}`
  }
  return "null"
}

function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "")
}

function decodeBase64UrlUtf8(encoded: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null
  const padded = encoded
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(encoded.length / 4) * 4, "=")
  try {
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

function modeScopedEqual(
  a: ModeScopedValue | undefined,
  b: ModeScopedValue | undefined
): boolean {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false
  return a.light === b.light && a.dark === b.dark
}

function diffColorTokens(
  actual: ThemeColorTokens,
  base: ThemeColorTokens
): Record<string, string> | undefined {
  let diff: Record<string, string> | undefined
  for (const [key, value] of Object.entries(actual)) {
    if (value === undefined) continue
    if (base[key] !== value) {
      diff ??= {}
      diff[key] = value
    }
  }
  return diff
}

/** Extract non-compact optional domain pins (`cornerShape`, `darkElevation`, `stateResponse`, `focusRing` live in the 64-bit word). */
function extractDeltaPins(
  state: Pick<ThemeState, "typography" | "framing" | "finish" | "interaction">
): Record<string, string | number | undefined> {
  const pins: Record<string, string | number | undefined> = {}
  const add = (k: string, v: string | number | undefined) => {
    if (v !== undefined) pins[k] = v
  }
  add("typeScale", state.typography.typeScale)
  add("headingWeight", state.typography.headingWeight)
  add("iconStroke", state.typography.iconStroke)
  if (state.framing.radiusMode !== "concentric") {
    add("radiusMode", state.framing.radiusMode)
  }
  add("framePad", state.framing.framePad)
  add("radiusOuterPx", state.framing.radiusOuterPx)
  add("radiusInnerPx", state.framing.radiusInnerPx)
  add("segmentedGapPx", state.framing.segmentedGapPx)
  add("material", state.finish.material)
  add("elevation", state.finish.elevation)
  add("surfaceContour", state.finish.surfaceContour)
  add("controlBevel", state.finish.controlBevel)
  add("specularRim", state.finish.specularRim)
  add("lightAngle", state.finish.lightAngle)
  add("shadowTint", state.finish.shadowTint)
  add("borderWidth", state.finish.borderWidth)
  add("borderStyle", state.finish.borderStyle)
  add("borderOpacityPct", state.finish.borderOpacityPct)
  add("elevationStrengthPct", state.finish.elevationStrengthPct)
  add("elevationDepthPx", state.finish.elevationDepthPx)
  add("contourStrengthPct", state.finish.contourStrengthPct)
  add("bevelDepthPct", state.finish.bevelDepthPct)
  add("specularIntensityPct", state.finish.specularIntensityPct)
  add("glassBlurPx", state.finish.glassBlurPx)
  add("lightAngleDeg", state.finish.lightAngleDeg)
  return pins
}

function diffShadowModeSpec(
  actual: CustomShadowModeSpec,
  base: CustomShadowModeSpec
): { spec?: ShareCodeShadowModeDelta; count: number } {
  const out: ShareCodeShadowModeDelta = {}
  let count = 0
  if (actual.color !== base.color) {
    out.color = actual.color
    count += 1
  }
  if (actual.opacity !== base.opacity) {
    out.opacity = actual.opacity
    count += 1
  }
  for (const geomKey of ["blur", "spread", "offsetX", "offsetY"] as const) {
    const a = actual[geomKey]
    const b = base[geomKey]
    if (a !== b) {
      out[geomKey] = a === undefined ? null : a
      count += 1
    }
  }
  return count > 0 ? { spec: out, count } : { count: 0 }
}

function diffShadows(
  actual: CustomShadowScale | undefined,
  base: CustomShadowScale | undefined
): { sh?: ShareCodeShadowsDelta | null; count: number } {
  if (!actual && !base) return { count: 0 }
  if (!actual && base) return { sh: null, count: 1 }
  if (!actual) return { count: 0 }

  const ref = base ?? DEFAULT_CUSTOM_SHADOW_SCALE
  const out: ShareCodeShadowsDelta = {}
  let count = 0

  for (const key of ["blur", "spread", "offsetX", "offsetY"] as const) {
    if (actual[key] !== ref[key]) {
      out[key] = actual[key]
      count += 1
    }
  }
  const lightDiff = diffShadowModeSpec(actual.light, ref.light)
  if (lightDiff.spec) {
    out.light = lightDiff.spec
    count += lightDiff.count
  }
  const darkDiff = diffShadowModeSpec(actual.dark, ref.dark)
  if (darkDiff.spec) {
    out.dark = darkDiff.spec
    count += darkDiff.count
  }

  // If base had no shadows, we still emit `sh: {}` when actual === DEFAULT_CUSTOM_SHADOW_SCALE.
  if (!base && count === 0) {
    return { sh: {}, count: 1 }
  }
  return count > 0 ? { sh: out, count } : { count: 0 }
}

function computeDelta(
  themeState: ThemeState,
  unpacked: UnpackedCompactState
): {
  delta: ShareCodeDelta
  count: number
  breakdown: ShareCodeExcludedBreakdown
} {
  const delta: ShareCodeDelta = {}
  let colorsCount = 0
  let typographyCount = 0
  let framingCount = 0
  let shadowsCount = 0
  let pinsCount = 0
  let familiesCount = 0
  let componentsCount = 0
  let metadataCount = 0

  // 1. Metadata: custom/null presetId, custom/null paletteId, collapsed appliedMix
  if (themeState.presetId === null) {
    delta.p = null
    metadataCount += 1
  } else if (!PRESET_INDEX_MAP.has(themeState.presetId)) {
    delta.p = themeState.presetId
    metadataCount += 1
  }

  if (themeState.color.paletteId === null) {
    delta.pal = null
    metadataCount += 1
  } else if (!PALETTE_INDEX_MAP.has(themeState.color.paletteId)) {
    delta.pal = themeState.color.paletteId
    metadataCount += 1
  }

  const collapsedMix = collapseAppliedMix(
    themeState.appliedMix,
    themeState.presetId,
    themeState.color.paletteId
  )
  if (collapsedMix) {
    delta.m = collapsedMix
    metadataCount += Object.keys(collapsedMix).length
  }

  // 2. Colors & reversible transform checkpoint (authored-base diffing)
  const hsl = themeState.color.hslAdjustments
  const hasNonIdentityHsl = !isIdentityHslAdjustment(hsl)
  if (hasNonIdentityHsl) {
    delta.h = {
      hueShift: hsl.hueShift,
      saturationScale: hsl.saturationScale,
      lightnessScale: hsl.lightnessScale,
    }
    colorsCount += 1
  }

  const cp = themeState.color.checkpoint
  const paletteBase = unpacked.paletteBase
  const transformsDivergeFromPalette =
    themeState.color.neutralTint !== paletteBase.neutralTint ||
    themeState.color.contrastLevel !== paletteBase.contrastLevel ||
    themeState.color.accentChroma !== paletteBase.accentChroma ||
    hasNonIdentityHsl

  if (cp !== undefined) {
    const lightDiff = diffColorTokens(cp.light, paletteBase.light)
    if (lightDiff) {
      delta.l = lightDiff
      colorsCount += Object.keys(lightDiff).length
    }
    const darkDiff = diffColorTokens(cp.dark, paletteBase.dark)
    if (darkDiff) {
      delta.d = darkDiff
      colorsCount += Object.keys(darkDiff).length
    }
    const cb: ShareCodeCheckpointBaseDelta = {}
    let cbCount = 0
    if (cp.baseNeutralTint !== paletteBase.neutralTint) {
      cb.t = cp.baseNeutralTint
      cbCount += 1
    }
    if (cp.baseContrastLevel !== paletteBase.contrastLevel) {
      cb.c = cp.baseContrastLevel
      cbCount += 1
    }
    if (cp.baseAccentChroma !== paletteBase.accentChroma) {
      cb.a = cp.baseAccentChroma
      cbCount += 1
    }
    if (cbCount > 0) {
      delta.cb = cb
      colorsCount += cbCount
    }
  } else if (transformsDivergeFromPalette) {
    // Baked colours without live checkpoint: diff against unpacked transformed base & mark bk=1.
    delta.bk = 1
    colorsCount += 1
    const lightDiff = diffColorTokens(
      themeState.color.light,
      unpacked.color.light
    )
    if (lightDiff) {
      delta.l = lightDiff
      colorsCount += Object.keys(lightDiff).length
    }
    const darkDiff = diffColorTokens(themeState.color.dark, unpacked.color.dark)
    if (darkDiff) {
      delta.d = darkDiff
      colorsCount += Object.keys(darkDiff).length
    }
  } else {
    const lightDiff = diffColorTokens(themeState.color.light, paletteBase.light)
    if (lightDiff) {
      delta.l = lightDiff
      colorsCount += Object.keys(lightDiff).length
    }
    const darkDiff = diffColorTokens(themeState.color.dark, paletteBase.dark)
    if (darkDiff) {
      delta.d = darkDiff
      colorsCount += Object.keys(darkDiff).length
    }
  }

  // 3. Typography: light fonts, sparse darkFonts + cleared darkFont slots, letterSpacing
  let fontDiff: Partial<ThemeFontSlots> | undefined
  for (const slot of FONT_SLOT_KEYS) {
    if (themeState.typography.fonts[slot] !== unpacked.typography.fonts[slot]) {
      fontDiff ??= {}
      fontDiff[slot] = themeState.typography.fonts[slot]
      typographyCount += 1
    }
  }
  if (fontDiff) delta.tf = fontDiff

  let darkFontDiff: Partial<ThemeFontSlots> | undefined
  const clearedDarkFonts: FontSlotKey[] = []
  for (const slot of FONT_SLOT_KEYS) {
    const actualVal = themeState.typography.darkFonts?.[slot]
    const baseVal = unpacked.typography.darkFonts?.[slot]
    if (actualVal !== undefined && actualVal !== baseVal) {
      darkFontDiff ??= {}
      darkFontDiff[slot] = actualVal
      typographyCount += 1
    } else if (actualVal === undefined && baseVal !== undefined) {
      clearedDarkFonts.push(slot)
      typographyCount += 1
    }
  }
  if (darkFontDiff) delta.tdf = darkFontDiff
  if (clearedDarkFonts.length > 0) delta.tdfc = clearedDarkFonts

  if (
    themeState.typography.letterSpacing !== unpacked.typography.letterSpacing
  ) {
    delta.tl = themeState.typography.letterSpacing
    typographyCount += 1
  }

  // 4. Framing page section style & non-step radius & spacing
  if (themeState.framing.page !== unpacked.framing.page) {
    delta.gp = themeState.framing.page
    framingCount += 1
  }
  if (themeState.framing.radius !== unpacked.framing.radius) {
    delta.gr = themeState.framing.radius
    framingCount += 1
  }
  if (themeState.framing.spacing !== unpacked.framing.spacing) {
    delta.gs = themeState.framing.spacing
    framingCount += 1
  }

  // 5. Mode-aware Finish shadows
  const shadowResult = diffShadows(
    themeState.finish.shadows,
    unpacked.finish.shadows
  )
  if (shadowResult.sh !== undefined) {
    delta.sh = shadowResult.sh
    shadowsCount += shadowResult.count
  }

  // 6. Sparse optional domain pins + cleared pins
  const actualPins = extractDeltaPins(themeState)
  const basePins = extractDeltaPins(unpacked)
  let pinDiff: Record<string, string | number> | undefined
  for (const [key, val] of Object.entries(actualPins)) {
    if (val !== undefined && basePins[key] !== val) {
      pinDiff ??= {}
      pinDiff[key] = val
      pinsCount += 1
    }
  }
  if (pinDiff) delta.x = pinDiff

  const clearedPins: string[] = []
  for (const key of Object.keys(basePins)) {
    if (basePins[key] !== undefined && actualPins[key] === undefined) {
      clearedPins.push(key)
      pinsCount += 1
    }
  }
  if (clearedPins.length > 0) delta.xc = clearedPins.sort()

  // 7. Tier 2 Family Overrides (cards.framing encoded as canonical 6-bit index 0..49)
  let familyDiff:
    Record<string, Record<string, ModeScopedValue | number>> | undefined
  const clearedFamilies: string[] = []
  for (const familyId of COMPONENT_FAMILY_IDS) {
    const actualFamily = themeState.familyOverrides[familyId] as
      Record<string, ModeScopedValue | undefined> | undefined
    const baseFamily = unpacked.familyOverrides[familyId] as
      Record<string, ModeScopedValue | undefined> | undefined
    if (actualFamily) {
      for (const [prop, val] of Object.entries(actualFamily)) {
        if (val === undefined) continue
        if (!modeScopedEqual(val, baseFamily?.[prop])) {
          familyDiff ??= {}
          let famOut = familyDiff[familyId]
          if (!famOut) {
            famOut = {}
            familyDiff[familyId] = famOut
          }
          if (
            familyId === "cards" &&
            prop === "framing" &&
            typeof val === "string" &&
            Object.hasOwn(FRAMING_RECIPES, val)
          ) {
            const tuple = FRAMING_RECIPES[val as ContainerFraming]
            const idx = FRAMING_INDEX_MAP.get(formatFramingAttr(tuple)) ?? 0
            famOut[prop] = idx
          } else {
            famOut[prop] = typeof val === "object" ? { ...val } : val
          }
          familiesCount += 1
        }
      }
    }
    if (baseFamily) {
      for (const prop of Object.keys(baseFamily)) {
        if (
          baseFamily[prop] !== undefined &&
          actualFamily?.[prop] === undefined
        ) {
          clearedFamilies.push(`${familyId}.${prop}`)
          familiesCount += 1
        }
      }
    }
  }
  if (familyDiff) delta.f = familyDiff
  if (clearedFamilies.length > 0) delta.fc = clearedFamilies.sort()

  // 8. Tier 3 Component Overrides across all 17 curated primitives
  let componentDiff: Record<string, Record<string, ModeScopedValue>> | undefined
  const clearedComponents: string[] = []
  for (const componentId of COMPONENT_OVERRIDE_IDS) {
    const actualComp = themeState.componentOverrides[componentId] as
      Record<string, ModeScopedValue | undefined> | undefined
    const baseComp = unpacked.componentOverrides[componentId] as
      Record<string, ModeScopedValue | undefined> | undefined
    if (actualComp) {
      for (const [prop, val] of Object.entries(actualComp)) {
        if (val === undefined) continue
        if (!modeScopedEqual(val, baseComp?.[prop])) {
          componentDiff ??= {}
          let compOut = componentDiff[componentId]
          if (!compOut) {
            compOut = {}
            componentDiff[componentId] = compOut
          }
          compOut[prop] = typeof val === "object" ? { ...val } : val
          componentsCount += 1
        }
      }
    }
    if (baseComp) {
      for (const prop of Object.keys(baseComp)) {
        if (baseComp[prop] !== undefined && actualComp?.[prop] === undefined) {
          clearedComponents.push(`${componentId}.${prop}`)
          componentsCount += 1
        }
      }
    }
  }
  if (componentDiff) delta.c = componentDiff
  if (clearedComponents.length > 0) delta.cc = clearedComponents.sort()

  const breakdown: ShareCodeExcludedBreakdown = Object.freeze({
    colors: colorsCount,
    typography: typographyCount,
    framing: framingCount,
    shadows: shadowsCount,
    pins: pinsCount,
    families: familiesCount,
    components: componentsCount,
    metadata: metadataCount,
  })
  const count =
    colorsCount +
    typographyCount +
    framingCount +
    shadowsCount +
    pinsCount +
    familiesCount +
    componentsCount +
    metadataCount

  return { delta, count, breakdown }
}

// --- Boundary validators for untrusted decoded delta JSON --------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isOneOfSet<const T extends readonly string[]>(
  values: T
): (v: unknown) => v is T[number] {
  const allowed = new Set<unknown>(values)
  return (v: unknown): v is T[number] => allowed.has(v)
}

function isNonNegativeCssLength(value: unknown): value is string {
  if (typeof value !== "string") return false
  const px = convertLength(value, "px")
  return px !== null && px >= 0
}

type DiscretePinKey = Exclude<
  keyof ResolvedSurfacePhysics,
  "accentChroma" | "regionPolarity"
>

type ClearablePinKey = DiscretePinKey | ContinuousOverrideKey

const isValidCornerShape = isOneOfSet(CORNER_SHAPES)
const isValidPageSectionStyle = isOneOfSet(PAGE_SECTION_STYLES)
const isValidBorderStyle = isOneOfSet(BORDER_STYLES)
const isValidRadiusMode = isOneOfSet(RADIUS_MODES)
const isValidMaterial = isOneOfSet(MATERIALS)
const isValidElevation = isOneOfSet(ELEVATIONS)
const isValidDarkElevation = isOneOfSet(DARK_ELEVATIONS)
const isValidSurfaceContour = isOneOfSet(SURFACE_CONTOURS)
const isValidControlBevel = isOneOfSet(CONTROL_BEVELS)
const isValidSpecularRim = isOneOfSet(SPECULAR_RIMS)
const isValidLightAngle = isOneOfSet(LIGHT_ANGLES)
const isValidShadowTint = isOneOfSet(SHADOW_TINTS)
const isValidTypeScale = isOneOfSet(TYPE_SCALES)
const isValidHeadingWeight = isOneOfSet(HEADING_WEIGHTS)
const isValidIconStroke = isOneOfSet(ICON_STROKES)
const isValidStateResponse = isOneOfSet(STATE_RESPONSES)
const isValidFocusRing = isOneOfSet(FOCUS_RINGS)

const DISCRETE_PIN_KEYS: readonly DiscretePinKey[] = [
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
]

const DISCRETE_PIN_KEY_SET: ReadonlySet<string> = new Set(DISCRETE_PIN_KEYS)

const CONTINUOUS_PIN_KEY_SET: ReadonlySet<string> = new Set(
  Object.keys(CONTINUOUS_OVERRIDE_BOUNDS)
)

const CLEARABLE_PIN_KEY_SET: ReadonlySet<string> = new Set<string>([
  ...DISCRETE_PIN_KEYS,
  ...Object.keys(CONTINUOUS_OVERRIDE_BOUNDS),
])

function isDiscretePinKey(key: string): key is DiscretePinKey {
  return DISCRETE_PIN_KEY_SET.has(key)
}

function isContinuousPinKey(key: string): key is ContinuousOverrideKey {
  return CONTINUOUS_PIN_KEY_SET.has(key)
}

function isClearablePinKey(key: string): key is ClearablePinKey {
  return CLEARABLE_PIN_KEY_SET.has(key)
}

function findUnsafeKey(value: unknown, depth = 0): string | null {
  if (depth > 16) return "<max-depth>"
  if (value === null || typeof value !== "object") return null
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findUnsafeKey(item, depth + 1)
      if (found !== null) return found
    }
    return null
  }
  for (const [key, child] of Object.entries(value)) {
    if (UNSAFE_KEYS.has(key)) return key
    const found = findUnsafeKey(child, depth + 1)
    if (found !== null) return found
  }
  return null
}

const isValidNeutralTint = isOneOfSet(NEUTRAL_TINTS)
const isValidContrastLevel = isOneOfSet(CONTRAST_LEVELS)
const isValidAccentChroma = isOneOfSet(ACCENT_CHROMAS)

function clampNumber(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}

function formatDiagnosticValue(value: unknown): string {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null ||
    value === undefined
  ) {
    return String(value)
  }
  return Array.isArray(value) ? "<array>" : "<object>"
}

function isValidModeScopedValue(value: unknown): value is ModeScopedValue {
  if (typeof value === "string") return isSafeCssValue(value)
  if (!isRecord(value)) return false
  for (const [k, v] of Object.entries(value)) {
    if (k !== "light" && k !== "dark") return false
    if (v !== undefined && (typeof v !== "string" || !isSafeCssValue(v))) {
      return false
    }
  }
  return true
}

function canonicalRecipeForEnvelope(
  envelope: (typeof LEGAL_FRAME_COMPOSITIONS)[number]["envelope"]
): ContainerFraming {
  const defaultCap = ENVELOPE_DEFAULT_CAP[envelope]
  return (
    matchFramingRecipe({ envelope, header: defaultCap, footer: defaultCap }) ??
    "unified"
  )
}

/** Whether `input` matches the version `"b"` compact (`2..12` chars) or extended share code syntax. */
export function isShareCode(input: string): boolean {
  const trimmed = input.trim()
  return (
    COMPACT_CODE_PATTERN.test(trimmed) || EXTENDED_CODE_PATTERN.test(trimmed)
  )
}

/**
 * Encode a v2 5-domain `ThemeState` into a 64-bit version `"b"` Base62 share
 * code (`2..12` chars exact, lossless `b<base62>.<delta>` up to 2,000 chars, or
 * explicit `"axes-only"` with `excludedCount`, `excludedBreakdown`, and warning).
 */
export function encodeShareCode(themeState: ThemeState): EncodedShareCode {
  const packed = packCompactValue(themeState)
  const compact = `${SHARE_CODE_VERSION}${toBase62BigInt(packed)}`
  const unpackedResult = unpackCompactValue(packed)
  if (!unpackedResult.ok) {
    return {
      compact,
      full: compact,
      fidelity: "exact",
      excludedCount: 0,
      excludedBreakdown: ZERO_BREAKDOWN,
      byteLength: compact.length,
    }
  }

  const { delta, count, breakdown } = computeDelta(
    themeState,
    unpackedResult.state
  )

  if (count === 0) {
    return {
      compact,
      full: compact,
      fidelity: "exact",
      excludedCount: 0,
      excludedBreakdown: ZERO_BREAKDOWN,
      byteLength: compact.length,
    }
  }

  const encodedDelta = encodeBase64UrlUtf8(serializeCanonicalJson(delta))
  const extended = `${compact}.${encodedDelta}`
  if (extended.length <= MAX_EXTENDED_SHARE_CODE_CHARS) {
    return {
      compact,
      full: extended,
      fidelity: "extended",
      excludedCount: 0,
      excludedBreakdown: ZERO_BREAKDOWN,
      byteLength: extended.length,
    }
  }

  return {
    compact,
    full: null,
    fidelity: "axes-only",
    excludedCount: count,
    excludedBreakdown: breakdown,
    byteLength: extended.length,
    warning: `Share code delta exceeds ${MAX_EXTENDED_SHARE_CODE_CHARS} characters (${extended.length} chars; ${count} custom overrides omitted). Export W3C DTCG JSON for a lossless authored-state backup (or globals.css / registry-item.json for rendered token exports).`,
  }
}

/**
 * Decode a compact (`b<base62>`) or extended (`b<base62>.<delta>`) Share Code
 * v`"b"`. Never throws; invalid, legacy v`"a"`, overflow, or reserved-bit
 * payloads return `{ ok: false, reason }`.
 */
export function decodeShareCode(
  input: string,
  options?: DecodeShareCodeOptions
): DecodeShareCodeResult {
  const trimmed = input.trim()
  if (!trimmed) {
    return { ok: false, reason: "Share code is empty." }
  }
  if (!trimmed.startsWith(SHARE_CODE_VERSION)) {
    return {
      ok: false,
      reason: `Unsupported share code version "${trimmed[0]}". Expected v"${SHARE_CODE_VERSION}".`,
    }
  }
  if (trimmed.length > MAX_EXTENDED_SHARE_CODE_CHARS) {
    return {
      ok: false,
      reason: `Share code exceeds maximum length of ${MAX_EXTENDED_SHARE_CODE_CHARS} characters.`,
    }
  }
  if (!isShareCode(trimmed)) {
    return { ok: false, reason: "Malformed share code format." }
  }

  const dot = trimmed.indexOf(".")
  const compactPart = dot < 0 ? trimmed : trimmed.slice(0, dot)
  const deltaPart = dot < 0 ? null : trimmed.slice(dot + 1)

  const packed = fromBase62BigInt(compactPart.slice(1))
  if (packed === null) {
    return {
      ok: false,
      reason: "Share code payload exceeds 64-bit range or has invalid digits.",
    }
  }

  const unpackedResult = unpackCompactValue(packed)
  if (!unpackedResult.ok) {
    return unpackedResult
  }

  const decoded = unpackedResult.state
  const warnings: string[] = []
  let presetId: string | null = decoded.presetId
  let paletteId: string | null = decoded.color.paletteId
  let appliedMix: Partial<Record<ThemeDomain, string>> | undefined

  const fonts: ThemeFontSlots = { ...decoded.typography.fonts }
  const darkFonts: Partial<ThemeFontSlots> = {
    ...(decoded.typography.darkFonts ?? {}),
  }
  const typography: ThemeTypographyDomain = { ...decoded.typography, fonts }
  const framing: ThemeFramingDomain = { ...decoded.framing }
  const finish: ThemeFinishDomain = {
    ...decoded.finish,
    ...(decoded.finish.shadows
      ? {
          shadows: {
            ...decoded.finish.shadows,
            light: { ...decoded.finish.shadows.light },
            dark: { ...decoded.finish.shadows.dark },
          },
        }
      : {}),
  }
  const interaction: ThemeInteractionDomain = { ...decoded.interaction }

  const familyOverrides: Record<
    string,
    Record<string, unknown>
  > = Object.create(null) as Record<string, Record<string, unknown>>
  for (const [family, values] of Object.entries(decoded.familyOverrides)) {
    if (values) familyOverrides[family] = { ...values }
  }

  const componentOverrides: Record<
    string,
    Record<string, unknown>
  > = Object.create(null) as Record<string, Record<string, unknown>>
  for (const [comp, values] of Object.entries(decoded.componentOverrides)) {
    if (values) componentOverrides[comp] = { ...values }
  }

  if (deltaPart === null) {
    return {
      ok: true,
      presetId,
      color: decoded.color,
      typography: pruneTypographyDomain({ ...typography, darkFonts }),
      framing: pruneFramingDomain(framing),
      finish: pruneFinishDomain(finish),
      interaction: pruneInteractionDomain(interaction),
      familyOverrides: pruneFamilyOverrides(
        familyOverrides as ThemeFamilyOverrides
      ),
      componentOverrides: pruneComponentOverrides(
        componentOverrides as ThemeComponentOverrides
      ),
      fidelity: "exact",
      warnings,
    }
  }

  const jsonText = decodeBase64UrlUtf8(deltaPart)
  if (jsonText === null) {
    return { ok: false, reason: "Corrupted base64url delta payload." }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    return { ok: false, reason: "Corrupted JSON inside share code delta." }
  }
  if (!isRecord(parsed)) {
    return { ok: false, reason: "Share code delta must be a JSON object." }
  }

  // Reject prototype-pollution keys anywhere in the decoded delta tree.
  const unsafeKey = findUnsafeKey(parsed)
  if (unsafeKey !== null) {
    return {
      ok: false,
      reason: `Unsafe key "${unsafeKey}" in share code delta.`,
    }
  }

  // 1. Metadata: p, pal, m
  if (parsed.p !== undefined) {
    if (parsed.p === null) {
      presetId = null
    } else if (typeof parsed.p === "string" && parsed.p.trim()) {
      if (hasPreset(parsed.p)) {
        presetId = parsed.p
      } else {
        warnings.push(
          `Preset "${parsed.p}" is not registered in this app; applied overrides on top of the default base.`
        )
      }
    } else {
      return { ok: false, reason: "Invalid preset id in share code delta." }
    }
  }

  if (parsed.pal !== undefined) {
    if (parsed.pal === null) {
      paletteId = null
    } else if (typeof parsed.pal === "string" && parsed.pal.trim()) {
      paletteId = parsed.pal
      if (!hasPalette(parsed.pal)) {
        warnings.push(
          `Palette "${parsed.pal}" is not registered in this app; applied explicit color overrides.`
        )
      }
    } else {
      return { ok: false, reason: "Invalid palette id in share code delta." }
    }
  }

  if (parsed.m !== undefined) {
    if (!isRecord(parsed.m)) {
      return {
        ok: false,
        reason: "Invalid appliedMix map in share code delta.",
      }
    }
    const nextMix: Partial<Record<ThemeDomain, string>> = {}
    let hasMix = false
    for (const [domain, source] of Object.entries(parsed.m)) {
      if (
        UNSAFE_KEYS.has(domain) ||
        !THEME_DOMAIN_SET.has(domain) ||
        typeof source !== "string" ||
        !source.trim()
      ) {
        return {
          ok: false,
          reason: `Invalid appliedMix entry "${domain}" in share code delta.`,
        }
      }
      nextMix[domain as ThemeDomain] = source
      hasMix = true
    }
    if (hasMix) appliedMix = nextMix
  }

  // 2. Colors, HSL adjustments, and live checkpoint reconstruction
  let hslAdjustments: HSLAdjustments = { ...defaultHSLAdjustments }
  if (parsed.h !== undefined) {
    if (
      !isRecord(parsed.h) ||
      typeof parsed.h.hueShift !== "number" ||
      !Number.isFinite(parsed.h.hueShift) ||
      typeof parsed.h.saturationScale !== "number" ||
      !Number.isFinite(parsed.h.saturationScale) ||
      typeof parsed.h.lightnessScale !== "number" ||
      !Number.isFinite(parsed.h.lightnessScale)
    ) {
      return {
        ok: false,
        reason: "Invalid HSL adjustments in share code delta.",
      }
    }
    hslAdjustments = {
      hueShift: clampNumber(parsed.h.hueShift, -180, 180),
      saturationScale: clampNumber(parsed.h.saturationScale, 0, 2),
      lightnessScale: clampNumber(parsed.h.lightnessScale, 0.2, 2),
    }
  }

  const isBaked = parsed.bk === 1
  if (parsed.bk !== undefined && parsed.bk !== 1) {
    return { ok: false, reason: "Invalid baked flag in share code delta." }
  }

  let baseNeutralTint = decoded.paletteBase.neutralTint
  let baseContrastLevel = decoded.paletteBase.contrastLevel
  let baseAccentChroma = decoded.paletteBase.accentChroma
  if (parsed.cb !== undefined) {
    if (!isRecord(parsed.cb)) {
      return {
        ok: false,
        reason: "Invalid checkpoint base in share code delta.",
      }
    }
    if (parsed.cb.t !== undefined) {
      if (!isValidNeutralTint(parsed.cb.t)) {
        return { ok: false, reason: "Invalid checkpoint baseNeutralTint." }
      }
      baseNeutralTint = parsed.cb.t
    }
    if (parsed.cb.c !== undefined) {
      if (!isValidContrastLevel(parsed.cb.c)) {
        return { ok: false, reason: "Invalid checkpoint baseContrastLevel." }
      }
      baseContrastLevel = parsed.cb.c
    }
    if (parsed.cb.a !== undefined) {
      if (!isValidAccentChroma(parsed.cb.a)) {
        return { ok: false, reason: "Invalid checkpoint baseAccentChroma." }
      }
      baseAccentChroma = parsed.cb.a
    }
  }

  const targetLight: ThemeColorTokens = isBaked
    ? { ...decoded.color.light }
    : { ...decoded.paletteBase.light }
  const targetDark: ThemeColorTokens = isBaked
    ? { ...decoded.color.dark }
    : { ...decoded.paletteBase.dark }

  const extraColorKeys = options?.extraColorKeys ?? []
  const allowedColorKeys =
    extraColorKeys.length > 0
      ? new Set<string>([...BUILT_IN_COLOR_KEY_SET, ...extraColorKeys])
      : BUILT_IN_COLOR_KEY_SET

  for (const [deltaKey, mode, target] of [
    ["l", "light", targetLight],
    ["d", "dark", targetDark],
  ] as const) {
    const bag = parsed[deltaKey]
    if (bag === undefined) continue
    if (!isRecord(bag)) {
      return {
        ok: false,
        reason: `Invalid ${mode} color map in share code delta.`,
      }
    }
    for (const [k, v] of Object.entries(bag)) {
      if (UNSAFE_KEYS.has(k) || typeof v !== "string") {
        return {
          ok: false,
          reason: `Invalid ${mode} color entry "${k}" in share code delta.`,
        }
      }
      if (!allowedColorKeys.has(k)) {
        warnings.push(
          `Ignored unregistered color key "${k}" in share code delta.`
        )
        continue
      }
      if (!isSafeCssValue(v) || !isValidColor(v)) {
        return {
          ok: false,
          reason: `Invalid ${mode} color value for "${k}" in share code delta.`,
        }
      }
      target[k] = v
    }
  }

  let finalLight = targetLight
  let finalDark = targetDark
  let checkpoint: ColorTransformCheckpoint | undefined

  if (!isBaked) {
    const transformsActive =
      decoded.color.neutralTint !== baseNeutralTint ||
      decoded.color.contrastLevel !== baseContrastLevel ||
      decoded.color.accentChroma !== baseAccentChroma ||
      !isIdentityHslAdjustment(hslAdjustments)
    if (transformsActive) {
      const transformed = applyColorTransforms(
        { light: targetLight, dark: targetDark },
        {
          neutralTint: decoded.color.neutralTint,
          baseNeutralTint,
          contrastLevel: decoded.color.contrastLevel,
          baseContrastLevel,
          accentChroma: decoded.color.accentChroma,
          baseAccentChroma,
          hslAdjustments,
          extraColorKeys,
        }
      )
      finalLight = transformed.light
      finalDark = transformed.dark
      checkpoint = {
        light: targetLight,
        dark: targetDark,
        baseNeutralTint,
        baseContrastLevel,
        baseAccentChroma,
      }
    }
  }

  // 3. Typography: tf, tdf, tdfc, tl
  if (parsed.tf !== undefined) {
    if (!isRecord(parsed.tf)) {
      return {
        ok: false,
        reason: "Invalid light fonts map in share code delta.",
      }
    }
    for (const [slot, val] of Object.entries(parsed.tf)) {
      if (
        UNSAFE_KEYS.has(slot) ||
        !FONT_SLOT_SET.has(slot) ||
        typeof val !== "string" ||
        !isSafeCssValue(val)
      ) {
        return {
          ok: false,
          reason: `Invalid light font slot "${slot}" in share code delta.`,
        }
      }
      fonts[slot as FontSlotKey] = val
    }
  }

  if (parsed.tdfc !== undefined) {
    if (
      !Array.isArray(parsed.tdfc) ||
      !parsed.tdfc.every(
        (slot) => typeof slot === "string" && FONT_SLOT_SET.has(slot)
      )
    ) {
      return {
        ok: false,
        reason: "Invalid cleared dark font slots in share code delta.",
      }
    }
    for (const slot of parsed.tdfc as FontSlotKey[]) {
      delete darkFonts[slot]
    }
  }

  if (parsed.tdf !== undefined) {
    if (!isRecord(parsed.tdf)) {
      return {
        ok: false,
        reason: "Invalid dark fonts map in share code delta.",
      }
    }
    for (const [slot, val] of Object.entries(parsed.tdf)) {
      if (
        UNSAFE_KEYS.has(slot) ||
        !FONT_SLOT_SET.has(slot) ||
        typeof val !== "string" ||
        !isSafeCssValue(val)
      ) {
        return {
          ok: false,
          reason: `Invalid dark font slot "${slot}" in share code delta.`,
        }
      }
      darkFonts[slot as FontSlotKey] = val
    }
  }

  if (parsed.tl !== undefined) {
    if (typeof parsed.tl !== "string" || !isSafeCssValue(parsed.tl)) {
      return { ok: false, reason: "Invalid letterSpacing in share code delta." }
    }
    typography.letterSpacing = parsed.tl
  }

  // 4. Framing page section style & non-step radius & spacing: gp, gr, gs
  if (parsed.gp !== undefined) {
    if (!isValidPageSectionStyle(parsed.gp)) {
      return {
        ok: false,
        reason: "Invalid page section style in share code delta.",
      }
    }
    framing.page = parsed.gp
  }
  if (parsed.gr !== undefined) {
    if (typeof parsed.gr !== "string" || !isSafeCssValue(parsed.gr)) {
      return { ok: false, reason: "Invalid radius in share code delta." }
    }
    framing.radius = parsed.gr
  }
  if (parsed.gs !== undefined) {
    if (typeof parsed.gs !== "string" || !isSafeCssValue(parsed.gs)) {
      return { ok: false, reason: "Invalid spacing in share code delta." }
    }
    framing.spacing = parsed.gs
  }

  // 5. Mode-aware shadows: sh
  if (parsed.sh !== undefined) {
    if (parsed.sh === null) {
      delete finish.shadows
    } else if (isRecord(parsed.sh)) {
      for (const k of Object.keys(parsed.sh)) {
        if (UNSAFE_KEYS.has(k) || !SHADOW_TOP_KEYS.has(k)) {
          return {
            ok: false,
            reason: `Invalid shadow key "${k}" in share code delta.`,
          }
        }
      }
      const baseShadows: CustomShadowScale = finish.shadows
        ? {
            ...finish.shadows,
            light: { ...finish.shadows.light },
            dark: { ...finish.shadows.dark },
          }
        : {
            ...DEFAULT_CUSTOM_SHADOW_SCALE,
            light: { ...DEFAULT_CUSTOM_SHADOW_SCALE.light },
            dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark },
          }

      for (const topKey of ["blur", "spread", "offsetX", "offsetY"] as const) {
        const val = parsed.sh[topKey]
        if (val !== undefined) {
          if (typeof val !== "string" || !isSafeCssValue(val)) {
            return {
              ok: false,
              reason: `Invalid shadow "${topKey}" in share code delta.`,
            }
          }
          baseShadows[topKey] = val
        }
      }

      for (const modeKey of ["light", "dark"] as const) {
        const modeVal = parsed.sh[modeKey]
        if (modeVal === undefined) continue
        if (!isRecord(modeVal)) {
          return {
            ok: false,
            reason: `Invalid ${modeKey} shadow spec in share code delta.`,
          }
        }
        for (const [k, v] of Object.entries(modeVal)) {
          if (UNSAFE_KEYS.has(k) || !SHADOW_MODE_KEYS.has(k)) {
            return {
              ok: false,
              reason: `Invalid ${modeKey} shadow key "${k}" in share code delta.`,
            }
          }
          if (k === "color" || k === "opacity") {
            if (typeof v !== "string" || !isSafeCssValue(v)) {
              return {
                ok: false,
                reason: `Invalid ${modeKey} shadow "${k}" in share code delta.`,
              }
            }
            baseShadows[modeKey][k] = v
          } else {
            const geomKey = k as "blur" | "spread" | "offsetX" | "offsetY"
            if (v === null) {
              delete baseShadows[modeKey][geomKey]
            } else if (typeof v === "string" && isSafeCssValue(v)) {
              baseShadows[modeKey][geomKey] = v
            } else {
              return {
                ok: false,
                reason: `Invalid ${modeKey} shadow "${k}" in share code delta.`,
              }
            }
          }
        }
      }
      finish.shadows = baseShadows
    } else {
      return { ok: false, reason: "Invalid shadows value in share code delta." }
    }
  }

  // 6. Optional domain pins: xc, x
  const clearPinInDomains = (key: ClearablePinKey) => {
    switch (key) {
      case "typeScale":
        delete typography.typeScale
        break
      case "headingWeight":
        delete typography.headingWeight
        break
      case "iconStroke":
        delete typography.iconStroke
        break
      case "cornerShape":
        delete framing.cornerShape
        break
      case "radiusMode":
        framing.radiusMode = "concentric"
        break
      case "framePad":
        delete framing.framePad
        break
      case "radiusOuterPx":
        delete framing.radiusOuterPx
        break
      case "radiusInnerPx":
        delete framing.radiusInnerPx
        break
      case "segmentedGapPx":
        delete framing.segmentedGapPx
        break
      case "borderWidth":
        delete finish.borderWidth
        break
      case "borderStyle":
        delete finish.borderStyle
        break
      case "material":
        delete finish.material
        break
      case "elevation":
        delete finish.elevation
        break
      case "darkElevation":
        delete finish.darkElevation
        break
      case "surfaceContour":
        delete finish.surfaceContour
        break
      case "controlBevel":
        delete finish.controlBevel
        break
      case "specularRim":
        delete finish.specularRim
        break
      case "lightAngle":
        delete finish.lightAngle
        break
      case "shadowTint":
        delete finish.shadowTint
        break
      case "borderOpacityPct":
        delete finish.borderOpacityPct
        break
      case "elevationStrengthPct":
        delete finish.elevationStrengthPct
        break
      case "elevationDepthPx":
        delete finish.elevationDepthPx
        break
      case "contourStrengthPct":
        delete finish.contourStrengthPct
        break
      case "bevelDepthPct":
        delete finish.bevelDepthPct
        break
      case "specularIntensityPct":
        delete finish.specularIntensityPct
        break
      case "glassBlurPx":
        delete finish.glassBlurPx
        break
      case "lightAngleDeg":
        delete finish.lightAngleDeg
        break
      case "stateResponse":
        delete interaction.stateResponse
        break
      case "focusRing":
        delete interaction.focusRing
        break
      default: {
        const _exhaustive: never = key
        return _exhaustive
      }
    }
  }

  const applyDiscretePin = (key: DiscretePinKey, val: unknown): boolean => {
    switch (key) {
      case "typeScale":
        if (!isValidTypeScale(val)) return false
        typography.typeScale = val
        return true
      case "headingWeight":
        if (!isValidHeadingWeight(val)) return false
        typography.headingWeight = val
        return true
      case "iconStroke":
        if (!isValidIconStroke(val)) return false
        typography.iconStroke = val
        return true
      case "cornerShape":
        if (!isValidCornerShape(val)) return false
        framing.cornerShape = val
        return true
      case "radiusMode":
        if (!isValidRadiusMode(val)) return false
        framing.radiusMode = val
        return true
      case "framePad":
        if (!isNonNegativeCssLength(val)) return false
        framing.framePad = val
        return true
      case "borderWidth":
        if (!isNonNegativeCssLength(val)) return false
        finish.borderWidth = val
        return true
      case "borderStyle":
        if (!isValidBorderStyle(val)) return false
        finish.borderStyle = val
        return true
      case "material":
        if (!isValidMaterial(val)) return false
        finish.material = val
        return true
      case "elevation":
        if (!isValidElevation(val)) return false
        finish.elevation = val
        return true
      case "darkElevation":
        if (!isValidDarkElevation(val)) return false
        finish.darkElevation = val
        return true
      case "surfaceContour":
        if (!isValidSurfaceContour(val)) return false
        finish.surfaceContour = val
        return true
      case "controlBevel":
        if (!isValidControlBevel(val)) return false
        finish.controlBevel = val
        return true
      case "specularRim":
        if (!isValidSpecularRim(val)) return false
        finish.specularRim = val
        return true
      case "lightAngle":
        if (!isValidLightAngle(val)) return false
        finish.lightAngle = val
        return true
      case "shadowTint":
        if (!isValidShadowTint(val)) return false
        finish.shadowTint = val
        return true
      case "stateResponse":
        if (!isValidStateResponse(val)) return false
        interaction.stateResponse = val
        return true
      case "focusRing":
        if (!isValidFocusRing(val)) return false
        interaction.focusRing = val
        return true
      default: {
        const _exhaustive: never = key
        return _exhaustive
      }
    }
  }

  const applyContinuousPin = (key: ContinuousOverrideKey, val: number) => {
    switch (key) {
      case "radiusOuterPx":
        framing.radiusOuterPx = val
        break
      case "radiusInnerPx":
        framing.radiusInnerPx = val
        break
      case "segmentedGapPx":
        framing.segmentedGapPx = val
        break
      case "borderOpacityPct":
        finish.borderOpacityPct = val
        break
      case "elevationStrengthPct":
        finish.elevationStrengthPct = val
        break
      case "elevationDepthPx":
        finish.elevationDepthPx = val
        break
      case "contourStrengthPct":
        finish.contourStrengthPct = val
        break
      case "bevelDepthPct":
        finish.bevelDepthPct = val
        break
      case "specularIntensityPct":
        finish.specularIntensityPct = val
        break
      case "glassBlurPx":
        finish.glassBlurPx = val
        break
      case "lightAngleDeg":
        finish.lightAngleDeg = val
        break
      default: {
        const _exhaustive: never = key
        return _exhaustive
      }
    }
  }

  if (parsed.xc !== undefined) {
    if (!Array.isArray(parsed.xc)) {
      return { ok: false, reason: "Invalid cleared pins list in delta." }
    }
    for (const rawKey of parsed.xc) {
      if (typeof rawKey !== "string" || !isClearablePinKey(rawKey)) {
        return {
          ok: false,
          reason: `Invalid cleared pin "${formatDiagnosticValue(rawKey)}" in share code delta.`,
        }
      }
      clearPinInDomains(rawKey)
    }
  }

  if (parsed.x !== undefined) {
    if (!isRecord(parsed.x)) {
      return { ok: false, reason: "Invalid domain pins map in delta." }
    }
    for (const [key, val] of Object.entries(parsed.x)) {
      if (UNSAFE_KEYS.has(key)) {
        return { ok: false, reason: `Unsafe pin key "${key}".` }
      }
      if (isDiscretePinKey(key)) {
        if (!applyDiscretePin(key, val)) {
          return {
            ok: false,
            reason: `Invalid pin value for "${key}" in share code delta.`,
          }
        }
        continue
      }
      if (isContinuousPinKey(key)) {
        const [min, max] = CONTINUOUS_OVERRIDE_BOUNDS[key]
        if (
          typeof val !== "number" ||
          !Number.isFinite(val) ||
          val < min ||
          val > max
        ) {
          return {
            ok: false,
            reason: `Out-of-range numeric pin "${key}" in share code delta.`,
          }
        }
        applyContinuousPin(key, val)
        continue
      }
      return {
        ok: false,
        reason: `Unknown pin "${key}" in share code delta.`,
      }
    }
  }

  // 7. Tier 2 Family Overrides: fc, f (cards.framing validated strictly against 0..49)
  if (parsed.fc !== undefined) {
    if (
      !Array.isArray(parsed.fc) ||
      !parsed.fc.every((k) => typeof k === "string")
    ) {
      return { ok: false, reason: "Invalid cleared family overrides list." }
    }
    for (const item of parsed.fc) {
      const parts = item.split(".")
      const fam = parts[0]
      const prop = parts[1]
      if (parts.length !== 2 || !fam || !prop) {
        return {
          ok: false,
          reason: `Invalid cleared family override "${item}" in delta.`,
        }
      }
      if (!FAMILY_ID_SET.has(fam) || UNSAFE_KEYS.has(prop)) {
        return {
          ok: false,
          reason: `Invalid cleared family override "${item}" in delta.`,
        }
      }
      const schema = FAMILY_OVERRIDE_SCHEMA[fam as ComponentFamilyId] as Record<
        string,
        FamilyOverrideDescriptor | undefined
      >
      if (!Object.hasOwn(schema, prop)) {
        return {
          ok: false,
          reason: `Unknown cleared family override "${fam}.${prop}" in delta.`,
        }
      }
      const existingFamily = Object.hasOwn(familyOverrides, fam)
        ? familyOverrides[fam]
        : undefined
      if (existingFamily) {
        delete existingFamily[prop]
      }
    }
  }

  if (parsed.f !== undefined) {
    if (!isRecord(parsed.f)) {
      return { ok: false, reason: "Invalid family overrides map in delta." }
    }
    for (const [family, entries] of Object.entries(parsed.f)) {
      if (
        UNSAFE_KEYS.has(family) ||
        !FAMILY_ID_SET.has(family) ||
        !isRecord(entries)
      ) {
        return {
          ok: false,
          reason: `Unknown or invalid Component Family "${family}" in delta.`,
        }
      }
      const schema = FAMILY_OVERRIDE_SCHEMA[
        family as ComponentFamilyId
      ] as Record<string, FamilyOverrideDescriptor | undefined>
      let famBag = familyOverrides[family]
      if (!famBag) {
        famBag = {}
        familyOverrides[family] = famBag
      }
      for (const [propKey, val] of Object.entries(entries)) {
        const descriptor =
          !UNSAFE_KEYS.has(propKey) && Object.hasOwn(schema, propKey)
            ? schema[propKey]
            : undefined
        if (!descriptor) {
          return {
            ok: false,
            reason: `Unknown family override "${family}.${propKey}" in delta.`,
          }
        }
        if (descriptor.kind === "attr") {
          if (family === "cards" && propKey === "framing") {
            const tuple =
              typeof val === "number" &&
              Number.isInteger(val) &&
              val >= 0 &&
              val < LEGAL_FRAME_COMPOSITIONS.length
                ? LEGAL_FRAME_COMPOSITIONS[val]
                : undefined
            if (!tuple) {
              return {
                ok: false,
                reason: `Invalid cards.framing index "${formatDiagnosticValue(val)}" in share code delta (expected integer 0..49).`,
              }
            }
            const recipe = matchFramingRecipe(tuple)
            if (recipe) {
              famBag[propKey] = recipe
            } else {
              const fallback = canonicalRecipeForEnvelope(tuple.envelope)
              famBag[propKey] = fallback
              warnings.push(
                `Coerced non-recipe cards.framing tuple "${formatFramingAttr(tuple)}" to "${fallback}".`
              )
            }
            continue
          }
          if (family === "buttons" && propKey === "bevel") {
            if (!isValidControlBevel(val)) {
              return {
                ok: false,
                reason: `Invalid attribute value for "buttons.bevel".`,
              }
            }
          } else if (family === "overlays" && propKey === "material") {
            if (!isValidMaterial(val)) {
              return {
                ok: false,
                reason: `Invalid attribute value for "overlays.material".`,
              }
            }
          }
          famBag[propKey] = val
        } else if (descriptor.modeScoped) {
          if (!isValidModeScopedValue(val)) {
            return {
              ok: false,
              reason: `Invalid mode-scoped value for "${family}.${propKey}".`,
            }
          }
          famBag[propKey] = typeof val === "object" ? { ...val } : val
        } else {
          if (typeof val !== "string" || !isSafeCssValue(val)) {
            return {
              ok: false,
              reason: `Invalid value for "${family}.${propKey}".`,
            }
          }
          famBag[propKey] = val
        }
      }
    }
  }

  // 8. Tier 3 Component Overrides: cc, c
  if (parsed.cc !== undefined) {
    if (
      !Array.isArray(parsed.cc) ||
      !parsed.cc.every((k) => typeof k === "string")
    ) {
      return { ok: false, reason: "Invalid cleared component overrides list." }
    }
    for (const item of parsed.cc) {
      const parts = item.split(".")
      const comp = parts[0]
      const prop = parts[1]
      if (parts.length !== 2 || !comp || !prop) {
        return {
          ok: false,
          reason: `Invalid cleared component override "${item}" in delta.`,
        }
      }
      if (!COMPONENT_ID_SET.has(comp) || UNSAFE_KEYS.has(prop)) {
        return {
          ok: false,
          reason: `Invalid cleared component override "${item}" in delta.`,
        }
      }
      const tokens = COMPONENT_OVERRIDE_REGISTRY[comp as ComponentOverrideId]
        .tokens as Record<string, ComponentOverrideTokenDescriptor | undefined>
      if (!Object.hasOwn(tokens, prop)) {
        return {
          ok: false,
          reason: `Unknown cleared component override "${comp}.${prop}" in delta.`,
        }
      }
      const existingComp = Object.hasOwn(componentOverrides, comp)
        ? componentOverrides[comp]
        : undefined
      if (existingComp) {
        delete existingComp[prop]
      }
    }
  }

  if (parsed.c !== undefined) {
    if (!isRecord(parsed.c)) {
      return { ok: false, reason: "Invalid component overrides map in delta." }
    }
    for (const [comp, entries] of Object.entries(parsed.c)) {
      if (
        UNSAFE_KEYS.has(comp) ||
        !COMPONENT_ID_SET.has(comp) ||
        !isRecord(entries)
      ) {
        return {
          ok: false,
          reason: `Unknown or invalid Component Override "${comp}" in delta.`,
        }
      }
      const tokens = COMPONENT_OVERRIDE_REGISTRY[comp as ComponentOverrideId]
        .tokens as Record<string, ComponentOverrideTokenDescriptor | undefined>
      let compBag = componentOverrides[comp]
      if (!compBag) {
        compBag = {}
        componentOverrides[comp] = compBag
      }
      for (const [propKey, val] of Object.entries(entries)) {
        const descriptor =
          !UNSAFE_KEYS.has(propKey) && Object.hasOwn(tokens, propKey)
            ? tokens[propKey]
            : undefined
        if (!descriptor) {
          return {
            ok: false,
            reason: `Unknown component override "${comp}.${propKey}" in delta.`,
          }
        }
        if (descriptor.modeScoped) {
          if (!isValidModeScopedValue(val)) {
            return {
              ok: false,
              reason: `Invalid mode-scoped value for "${comp}.${propKey}".`,
            }
          }
          compBag[propKey] = typeof val === "object" ? { ...val } : val
        } else {
          if (typeof val !== "string" || !isSafeCssValue(val)) {
            return {
              ok: false,
              reason: `Invalid value for "${comp}.${propKey}".`,
            }
          }
          compBag[propKey] = val
        }
      }
    }
  }

  return {
    ok: true,
    presetId,
    ...(appliedMix ? { appliedMix } : {}),
    color: {
      paletteId,
      light: finalLight,
      dark: finalDark,
      neutralTint: decoded.color.neutralTint,
      contrastLevel: decoded.color.contrastLevel,
      accentChroma: decoded.color.accentChroma,
      regionPolarity: decoded.color.regionPolarity,
      hslAdjustments,
      ...(checkpoint ? { checkpoint } : {}),
    },
    typography: pruneTypographyDomain({
      ...typography,
      darkFonts: pruneDarkFonts(fonts, darkFonts),
    }),
    framing: pruneFramingDomain(framing),
    finish: pruneFinishDomain(finish),
    interaction: pruneInteractionDomain(interaction),
    familyOverrides: pruneFamilyOverrides(
      familyOverrides as ThemeFamilyOverrides
    ),
    componentOverrides: pruneComponentOverrides(
      componentOverrides as ThemeComponentOverrides
    ),
    fidelity: "extended",
    warnings,
  }
}
