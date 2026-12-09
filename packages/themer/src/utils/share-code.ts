// Versioned 52-bit Base62 share code codec with synchronous lossless JSON
// delta (up to 2,000 chars) and honest fidelity reporting beyond.
//
// Contract:
// - Pure `utils` layer module (ADR 0003): zero DOM, zero localStorage, zero
//   network, zero `JSON.stringify` calls (uses canonical sorted-key JSON
//   serialization so `CodePanelDialog` stays at 0 extra stringifies in
//   `store-action.count.test.tsx`), and zero `isDeepEqual` calls.
// - Version `"a"` packs 18 fields into strictly 52 bits (< 53 bits, safe JS
//   number arithmetic via `2 ** offset`, never 32-bit bitwise ops).
// - Append-only tables: index 0 is always the canonical default (`finish[0]`
//   is `"flat"` per C7; `preset[0]` is `"default"`). Never reorder entries.
// - Decoding never throws; untrusted delta payloads are validated strictly
//   against enum/bounds/schema rules before returning.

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
import { hasPreset, resolvePreset } from "../config/presets"
import {
  pruneComponentOverrides,
  pruneFamilyOverrides,
  pruneFinishDomain,
  pruneFramingDomain,
  pruneInteractionDomain,
  pruneTypographyDomain,
} from "../config/theme-normalization"
import { FROZEN_TWEAKCN_PRESET_IDS } from "../config/tweakcn-presets"
import { TYPOGRAPHY_PAIRING_FONTS } from "../config/typography-pairings"
import type {
  ComponentFamilyId,
  ContainerFraming,
  ContinuousOverrideKey,
  CustomShadowScale,
  HSLAdjustments,
  ModeScopedValue,
  ResolvedSurfacePhysics,
  ThemeColorDomain,
  ThemeColorTokens,
  ThemeComponentOverrides,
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
  BORDER_STYLES,
  CONTAINER_FRAMINGS,
  CONTINUOUS_OVERRIDE_BOUNDS,
  CONTROL_BEVELS,
  CONTROL_SHAPES,
  CORNER_SHAPES,
  DARK_ELEVATIONS,
  ELEVATIONS,
  FIELD_FILLS,
  FINISHES,
  FOCUS_RINGS,
  FRAMING_RECIPES,
  HEADING_WEIGHTS,
  ICON_STROKES,
  LIGHT_ANGLES,
  MATERIALS,
  RADIUS_MODES,
  REGION_POLARITIES,
  SHADOW_TINTS,
  SPECULAR_RIMS,
  STATE_RESPONSES,
  SURFACE_CONTOURS,
  TYPE_SCALES,
  matchFramingRecipe,
} from "../types/design-axes"
import {
  COMPONENT_FAMILY_IDS,
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/families"
import {
  CSS_KEY_TO_FONT_SLOT,
  FONT_SLOT_KEYS,
  FONT_SLOT_TO_CSS_KEY,
  THEME_COLOR_KEYS,
  THEME_FONT_KEYS,
  type ThemeFontKey,
} from "../types/theme"
import { applyColorTransforms } from "./color-transforms"
import {
  resolveEffectivePhysics,
  resolveFinishDefaults,
} from "./derive-surface"
import { resolveModeFonts } from "./font-names"
import { isIdentityHslAdjustment } from "./hsl-adjust"
import { convertLength } from "./length"
import { resolveModeShadowInputs } from "./shadows"

const BASE62_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
const BASE62_RADIX = 62
const SHARE_CODE_VERSION = "a"

/** Maximum character length of a lossless extended share code (`a<base62>.<delta>`). */
export const MAX_EXTENDED_SHARE_CODE_CHARS = 2000

/** Append-only preset table indexed by bits 0..6 (`0 = "default"`, `1..7` Core Flagships, `8..49` tweakcn, `50..57` shadcn Flagships). */
export const SHARE_CODE_PRESET_TABLE: readonly string[] = [
  BUILT_IN_DEFAULT_PRESET_ID,
  ...CORE_FLAGSHIP_PRESET_IDS,
  ...FROZEN_TWEAKCN_PRESET_IDS,
  ...SHADCN_FLAGSHIP_PRESET_IDS,
]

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
const FRAMING_TABLE = CONTAINER_FRAMINGS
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
const CORNER_SHAPE_TABLE = CORNER_SHAPES
const DENSITY_TABLE = ["standard", "compact", "comfortable"] as const
// C7: index 0 MUST be "flat" (neutral legacy baseline).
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

/** Complete 18-field, 52-bit version `"a"` bit-packing specification. */
export const SHARE_CODE_FIELDS: readonly ShareCodeFieldSpec[] = [
  { key: "preset", offset: 0, bits: 7, values: SHARE_CODE_PRESET_TABLE },
  { key: "neutralTint", offset: 7, bits: 3, values: NEUTRAL_TINT_TABLE },
  { key: "contrastLevel", offset: 10, bits: 2, values: CONTRAST_LEVEL_TABLE },
  { key: "accentChroma", offset: 12, bits: 2, values: ACCENT_CHROMA_TABLE },
  { key: "regionPolarity", offset: 14, bits: 2, values: REGION_POLARITY_TABLE },
  { key: "framing", offset: 16, bits: 4, values: FRAMING_TABLE },
  { key: "radiusStep", offset: 20, bits: 3, values: RADIUS_STEP_TABLE },
  { key: "controlShape", offset: 23, bits: 1, values: CONTROL_SHAPE_TABLE },
  { key: "cornerShape", offset: 24, bits: 2, values: CORNER_SHAPE_TABLE },
  { key: "density", offset: 26, bits: 2, values: DENSITY_TABLE },
  { key: "finish", offset: 28, bits: 4, values: FINISH_TABLE },
  { key: "fieldFill", offset: 32, bits: 3, values: FIELD_FILL_TABLE },
  { key: "darkElevation", offset: 35, bits: 2, values: DARK_ELEVATION_TABLE },
  {
    key: "typographyPairing",
    offset: 37,
    bits: 5,
    values: TYPOGRAPHY_PAIRING_TABLE,
  },
  {
    key: "opticalTracking",
    offset: 42,
    bits: 2,
    values: OPTICAL_TRACKING_TABLE,
  },
  { key: "motion", offset: 44, bits: 2, values: MOTION_TABLE },
  { key: "stateResponse", offset: 46, bits: 3, values: STATE_RESPONSE_TABLE },
  { key: "focusRing", offset: 49, bits: 3, values: FOCUS_RING_TABLE },
] as const

/** Total packed bit width for version `"a"` (strictly `< 53`). */
export const SHARE_CODE_TOTAL_BITS = SHARE_CODE_FIELDS.reduce(
  (sum, field) => sum + field.bits,
  0
)

const PRESET_INDEX_MAP = new Map<string, number>(
  SHARE_CODE_PRESET_TABLE.map((id, idx) => [id, idx])
)

const COMPACT_CODE_PATTERN = /^a[0-9A-Za-z]{1,9}$/
const EXTENDED_CODE_PATTERN = /^a[0-9A-Za-z]{1,9}\.[A-Za-z0-9_-]+$/

/** Fidelity classification for an encoded share code. */
export type ShareCodeFidelity = "exact" | "extended" | "axes-only"

/** Result of encoding a `ThemeEditorState` into a share code. */
export interface EncodedShareCode {
  /** Compact 2–10 char versioned Base62 axis code (`a<base62>`). */
  readonly compact: string
  /** Lossless share code (`compact` when exact, `compact.<delta>` when `<= 2,000` chars, or `null` when over cap). */
  readonly full: string | null
  /** Honest fidelity indicator (`"exact"`, `"extended"`, or `"axes-only"`). */
  readonly fidelity: ShareCodeFidelity
  /** Count of custom overrides excluded when `fidelity === "axes-only"` (`0` otherwise). */
  readonly excludedCount: number
  /** Character length of the full lossless representation (even when over cap). */
  readonly byteLength: number
}

/** Discriminated result of decoding a share code string into v2 5-domain state. */
export type DecodeShareCodeResult =
  | {
      readonly ok: true
      readonly presetId: string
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

interface ShareCodeDelta {
  p?: string
  l?: Record<string, string>
  d?: Record<string, string>
  x?: Record<string, string | number>
  xc?: string[]
  f?: Record<string, Record<string, ModeScopedValue>>
  fc?: string[]
  h?: HSLAdjustments
}

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"])

function toBase62(value: number): string {
  if (value === 0) return "0"
  let remaining = value
  let out = ""
  while (remaining > 0) {
    const digit = remaining % BASE62_RADIX
    out = BASE62_ALPHABET[digit]! + out
    remaining = Math.floor(remaining / BASE62_RADIX)
  }
  return out
}

function fromBase62(payload: string): number | null {
  if (!payload) return null
  let value = 0
  for (let i = 0; i < payload.length; i++) {
    const idx = BASE62_ALPHABET.indexOf(payload[i]!)
    if (idx < 0) return null
    value = value * BASE62_RADIX + idx
    if (value > Number.MAX_SAFE_INTEGER) return null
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

function packCompactValue(themeState: ThemeState): number {
  const presetIndex =
    themeState.presetId !== null
      ? (PRESET_INDEX_MAP.get(themeState.presetId) ?? 0)
      : 0
  const presetId = SHARE_CODE_PRESET_TABLE[presetIndex]!
  const presetResolved = resolvePreset(presetId)
  const physics = resolveEffectivePhysics(themeState)

  const radiusStep = normalizeRadiusStep(
    themeState.framing.radius,
    presetResolved.framing.radius
  )

  const typographyStep =
    themeState.typography.pairing === presetResolved.typography.pairing
      ? "preset"
      : themeState.typography.pairing

  const darkElevationStep = themeState.finish.darkElevation ?? "auto"
  const stateResponseStep = themeState.interaction.stateResponse ?? "auto"
  const focusRingStep = themeState.interaction.focusRing ?? "auto"
  const framingRecipe: ContainerFraming =
    matchFramingRecipe(themeState.framing) ?? "unified"

  const indices: readonly number[] = [
    presetIndex,
    indexOfOrZero(NEUTRAL_TINT_TABLE, themeState.color.neutralTint),
    indexOfOrZero(CONTRAST_LEVEL_TABLE, themeState.color.contrastLevel),
    indexOfOrZero(ACCENT_CHROMA_TABLE, physics.accentChroma),
    indexOfOrZero(REGION_POLARITY_TABLE, physics.regionPolarity),
    indexOfOrZero(FRAMING_TABLE, framingRecipe),
    indexOfOrZero(RADIUS_STEP_TABLE, radiusStep),
    indexOfOrZero(CONTROL_SHAPE_TABLE, themeState.framing.controlShape),
    indexOfOrZero(CORNER_SHAPE_TABLE, physics.cornerShape),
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

  let packed = 0
  for (let i = 0; i < SHARE_CODE_FIELDS.length; i++) {
    const field = SHARE_CODE_FIELDS[i]!
    packed += indices[i]! * 2 ** field.offset
  }
  return packed
}

function unpackCompactValue(packed: number): {
  presetId: string
  color: ThemeColorDomain
  typography: ThemeTypographyDomain
  framing: ThemeFramingDomain
  finish: ThemeFinishDomain
  interaction: ThemeInteractionDomain
  familyOverrides: ThemeFamilyOverrides
  componentOverrides: ThemeComponentOverrides
} {
  const read = (fieldIndex: number): string => {
    const field = SHARE_CODE_FIELDS[fieldIndex]!
    const idx = Math.floor(packed / 2 ** field.offset) % 2 ** field.bits
    return field.values[idx] ?? field.values[0]!
  }

  const presetId = read(0)
  const neutralTint = read(1) as ThemeColorDomain["neutralTint"]
  const contrastLevel = read(2) as ThemeColorDomain["contrastLevel"]
  const accentChroma = read(3) as ThemeColorDomain["accentChroma"]
  const regionPolarity = read(4) as ThemeColorDomain["regionPolarity"]
  const framingRecipe = read(5) as ContainerFraming
  const radiusStep = read(6) as (typeof RADIUS_STEP_TABLE)[number]
  const controlShape = read(7) as ThemeFramingDomain["controlShape"]
  const cornerShape = read(8) as ResolvedSurfacePhysics["cornerShape"]
  const density = read(9) as ThemeFramingDomain["density"]
  const finishProfile = read(10) as ThemeFinishDomain["profile"]
  const fieldFill = read(11) as ThemeFinishDomain["fieldFill"]
  const darkElevation = read(12) as (typeof DARK_ELEVATION_TABLE)[number]
  const typographyStep = read(13) as (typeof TYPOGRAPHY_PAIRING_TABLE)[number]
  const opticalTracking = read(14) as ThemeTypographyDomain["opticalTracking"]
  const motion = read(15) as ThemeInteractionDomain["motion"]
  const stateResponse = read(16) as (typeof STATE_RESPONSE_TABLE)[number]
  const focusRing = read(17) as (typeof FOCUS_RING_TABLE)[number]

  const base = resolvePreset(presetId)
  const typographyPairing: ThemeTypographyDomain["pairing"] =
    typographyStep === "preset" ? base.typography.pairing : typographyStep

  let colorTokens = {
    light: { ...base.color.light },
    dark: { ...base.color.dark },
  }
  if (
    neutralTint !== base.color.neutralTint ||
    contrastLevel !== base.color.contrastLevel ||
    accentChroma !== base.color.accentChroma
  ) {
    colorTokens = applyColorTransforms(colorTokens, {
      neutralTint,
      baseNeutralTint: base.color.neutralTint,
      contrastLevel,
      baseContrastLevel: base.color.contrastLevel,
      accentChroma,
      baseAccentChroma: base.color.accentChroma,
      hslAdjustments: defaultHSLAdjustments,
    })
  }

  const color: ThemeColorDomain = {
    paletteId: base.color.paletteId,
    light: colorTokens.light,
    dark: colorTokens.dark,
    neutralTint,
    contrastLevel,
    accentChroma,
    regionPolarity,
    hslAdjustments: defaultHSLAdjustments,
  }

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

  const recipeTuple = FRAMING_RECIPES[framingRecipe]
  const finishDefaults = resolveFinishDefaults({
    color,
    typography,
    framing: {
      ...base.framing,
      envelope: recipeTuple.envelope,
      header: recipeTuple.header,
      footer: recipeTuple.footer,
      controlShape,
      density,
    },
    finish: { ...base.finish, profile: finishProfile, fieldFill },
    interaction: { ...base.interaction, motion },
  })

  const framing: ThemeFramingDomain = pruneFramingDomain({
    ...base.framing,
    envelope: recipeTuple.envelope,
    header: recipeTuple.header,
    footer: recipeTuple.footer,
    controlShape,
    density,
    radius:
      radiusStep !== "preset"
        ? RADIUS_PRESETS[radiusStep]
        : base.framing.radius,
    cornerShape:
      cornerShape !== finishDefaults.cornerShape ? cornerShape : undefined,
  })

  const finish: ThemeFinishDomain = pruneFinishDomain({
    ...base.finish,
    profile: finishProfile,
    fieldFill,
    darkElevation: darkElevation !== "auto" ? darkElevation : undefined,
  })

  const interaction: ThemeInteractionDomain = pruneInteractionDomain({
    ...base.interaction,
    motion,
    stateResponse: stateResponse !== "auto" ? stateResponse : undefined,
    focusRing: focusRing !== "auto" ? focusRing : undefined,
  })

  const familyOverrides: ThemeFamilyOverrides = {}
  for (const [family, values] of Object.entries(base.familyOverrides)) {
    if (values) {
      familyOverrides[family as ComponentFamilyId] = { ...values } as never
    }
  }

  return {
    presetId,
    color,
    typography,
    framing,
    finish,
    interaction,
    familyOverrides: pruneFamilyOverrides(familyOverrides),
    componentOverrides: pruneComponentOverrides(base.componentOverrides),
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

function flattenModeTokens(
  state: Pick<ThemeState, "color" | "typography" | "framing" | "finish">,
  mode: "light" | "dark"
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = { ...state.color[mode] }
  const fonts = resolveModeFonts(state.typography, mode)
  for (const slot of FONT_SLOT_KEYS) {
    out[FONT_SLOT_TO_CSS_KEY[slot]] = fonts[slot]
  }
  out.radius = state.framing.radius
  out.spacing = state.framing.spacing
  out["letter-spacing"] = state.typography.letterSpacing
  if (state.finish.shadows) {
    const s = resolveModeShadowInputs(state.finish.shadows, mode)
    out["shadow-color"] = s.color
    out["shadow-opacity"] = s.opacity
    out["shadow-blur"] = s.blur
    out["shadow-spread"] = s.spread
    out["shadow-offset-x"] = s.offsetX
    out["shadow-offset-y"] = s.offsetY
  }
  return out
}

function extractDomainPins(
  state: Pick<ThemeState, "typography" | "framing" | "finish" | "interaction">
): Record<string, string | number | undefined> {
  const pins: Record<string, string | number | undefined> = {}
  const add = (k: string, v: string | number | undefined) => {
    if (v !== undefined) pins[k] = v
  }
  add("typeScale", state.typography.typeScale)
  add("headingWeight", state.typography.headingWeight)
  add("iconStroke", state.typography.iconStroke)
  add("cornerShape", state.framing.cornerShape)
  if (state.framing.radiusMode !== "concentric") {
    add("radiusMode", state.framing.radiusMode)
  }
  add("framePad", state.framing.framePad)
  add("radiusOuterPx", state.framing.radiusOuterPx)
  add("radiusInnerPx", state.framing.radiusInnerPx)
  add("segmentedGapPx", state.framing.segmentedGapPx)
  add("material", state.finish.material)
  add("elevation", state.finish.elevation)
  add("darkElevation", state.finish.darkElevation)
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
  add("stateResponse", state.interaction.stateResponse)
  add("focusRing", state.interaction.focusRing)
  return pins
}

function diffFlatTokens(
  actual: Record<string, string | undefined>,
  base: Record<string, string | undefined>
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

function computeDelta(
  themeState: ThemeState,
  base: ReturnType<typeof unpackCompactValue>
): { delta: ShareCodeDelta; count: number } {
  const delta: ShareCodeDelta = {}
  let count = 0

  if (
    themeState.presetId !== null &&
    !PRESET_INDEX_MAP.has(themeState.presetId)
  ) {
    delta.p = themeState.presetId
    count += 1
  }

  const lightDiff = diffFlatTokens(
    flattenModeTokens(themeState, "light"),
    flattenModeTokens(base, "light")
  )
  if (lightDiff) {
    delta.l = lightDiff
    count += Object.keys(lightDiff).length
  }

  const darkDiff = diffFlatTokens(
    flattenModeTokens(themeState, "dark"),
    flattenModeTokens(base, "dark")
  )
  if (darkDiff) {
    delta.d = darkDiff
    count += Object.keys(darkDiff).length
  }

  const actualPins = extractDomainPins(themeState)
  const basePins = extractDomainPins(base)
  let overrideDiff: Record<string, string | number> | undefined
  for (const [key, val] of Object.entries(actualPins)) {
    if (val !== undefined && basePins[key] !== val) {
      overrideDiff ??= {}
      overrideDiff[key] = val
      count += 1
    }
  }
  if (overrideDiff) delta.x = overrideDiff

  const clearedOverrides: string[] = []
  for (const key of Object.keys(basePins)) {
    if (basePins[key] !== undefined && actualPins[key] === undefined) {
      clearedOverrides.push(key)
      count += 1
    }
  }
  if (clearedOverrides.length > 0) delta.xc = clearedOverrides.sort()

  let familyDiff: Record<string, Record<string, ModeScopedValue>> | undefined
  const clearedFamilies: string[] = []
  for (const familyId of COMPONENT_FAMILY_IDS) {
    const actualFamily = themeState.familyOverrides[familyId] as
      Record<string, ModeScopedValue | undefined> | undefined
    const baseFamily = base.familyOverrides[familyId] as
      Record<string, ModeScopedValue | undefined> | undefined
    if (actualFamily) {
      for (const [prop, val] of Object.entries(actualFamily)) {
        if (val === undefined) continue
        if (!modeScopedEqual(val, baseFamily?.[prop])) {
          familyDiff ??= {}
          familyDiff[familyId] ??= {}
          familyDiff[familyId]![prop] =
            typeof val === "object" ? { ...val } : val
          count += 1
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
          count += 1
        }
      }
    }
  }
  if (familyDiff) delta.f = familyDiff
  if (clearedFamilies.length > 0) delta.fc = clearedFamilies.sort()

  const hsl = themeState.color.hslAdjustments
  if (!isIdentityHslAdjustment(hsl)) {
    delta.h = {
      hueShift: hsl.hueShift,
      saturationScale: hsl.saturationScale,
      lightnessScale: hsl.lightnessScale,
    }
    count += 1
  }

  return { delta, count }
}

// --- Boundary validators for untrusted decoded delta JSON --------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isOneOfSet(values: readonly string[]): (v: unknown) => boolean {
  const allowed = new Set<unknown>(values)
  return (v: unknown) => allowed.has(v)
}

function isNonNegativeCssLength(value: unknown): boolean {
  if (typeof value !== "string") return false
  const px = convertLength(value, "px")
  return px !== null && px >= 0
}

const DISCRETE_VALIDATORS: Readonly<
  Record<keyof ResolvedSurfacePhysics, (value: unknown) => boolean>
> = {
  accentChroma: isOneOfSet(ACCENT_CHROMAS),
  regionPolarity: isOneOfSet(REGION_POLARITIES),
  cornerShape: isOneOfSet(CORNER_SHAPES),
  borderWidth: isNonNegativeCssLength,
  borderStyle: isOneOfSet(BORDER_STYLES),
  radiusMode: isOneOfSet(RADIUS_MODES),
  framePad: isNonNegativeCssLength,
  material: isOneOfSet(MATERIALS),
  elevation: isOneOfSet(ELEVATIONS),
  darkElevation: isOneOfSet(DARK_ELEVATIONS),
  surfaceContour: isOneOfSet(SURFACE_CONTOURS),
  controlBevel: isOneOfSet(CONTROL_BEVELS),
  specularRim: isOneOfSet(SPECULAR_RIMS),
  lightAngle: isOneOfSet(LIGHT_ANGLES),
  shadowTint: isOneOfSet(SHADOW_TINTS),
  typeScale: isOneOfSet(TYPE_SCALES),
  headingWeight: isOneOfSet(HEADING_WEIGHTS),
  iconStroke: isOneOfSet(ICON_STROKES),
  stateResponse: isOneOfSet(STATE_RESPONSES),
  focusRing: isOneOfSet(FOCUS_RINGS),
}

const FAMILY_ATTR_VALIDATORS: Readonly<
  Record<
    | "data-ui-card-framing"
    | "data-ui-button-bevel"
    | "data-ui-overlay-material",
    (value: unknown) => boolean
  >
> = {
  "data-ui-card-framing": isOneOfSet(CONTAINER_FRAMINGS),
  "data-ui-button-bevel": isOneOfSet(CONTROL_BEVELS),
  "data-ui-overlay-material": isOneOfSet(MATERIALS),
}

const FAMILY_ID_SET = new Set<string>(COMPONENT_FAMILY_IDS)

function isValidModeScopedValue(value: unknown): value is ModeScopedValue {
  if (typeof value === "string") return true
  if (!isRecord(value)) return false
  for (const [k, v] of Object.entries(value)) {
    if (k !== "light" && k !== "dark") return false
    if (v !== undefined && typeof v !== "string") return false
  }
  return true
}

/** Whether `input` matches the version `"a"` compact or extended share code syntax. */
export function isShareCode(input: string): boolean {
  const trimmed = input.trim()
  return (
    COMPACT_CODE_PATTERN.test(trimmed) || EXTENDED_CODE_PATTERN.test(trimmed)
  )
}

/**
 * Encode a 3-layer `ThemeEditorState` into a version `"a"` Base62 share code
 * (`2–10` chars exact, lossless `a<base62>.<delta>` up to 2,000 chars, or
 * honest `"axes-only"` with `excludedCount` beyond).
 */
export function encodeShareCode(themeState: ThemeState): EncodedShareCode {
  const packed = packCompactValue(themeState)
  const compact = `${SHARE_CODE_VERSION}${toBase62(packed)}`
  const base = unpackCompactValue(packed)
  const { delta, count } = computeDelta(themeState, base)

  if (count === 0) {
    return {
      compact,
      full: compact,
      fidelity: "exact",
      excludedCount: 0,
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
      byteLength: extended.length,
    }
  }

  return {
    compact,
    full: null,
    fidelity: "axes-only",
    excludedCount: count,
    byteLength: extended.length,
  }
}

/**
 * Decode a compact (`a<base62>`) or extended (`a<base62>.<delta>`) share code.
 * Never throws; invalid or corrupted payloads return `{ ok: false, reason }`.
 */
export function decodeShareCode(input: string): DecodeShareCodeResult {
  const trimmed = input.trim()
  if (!trimmed) {
    return { ok: false, reason: "Share code is empty." }
  }
  if (!trimmed.startsWith(SHARE_CODE_VERSION)) {
    return {
      ok: false,
      reason: `Unsupported share code version "${trimmed[0]}".`,
    }
  }
  if (!isShareCode(trimmed)) {
    return { ok: false, reason: "Malformed share code format." }
  }

  const dot = trimmed.indexOf(".")
  const compactPart = dot < 0 ? trimmed : trimmed.slice(0, dot)
  const deltaPart = dot < 0 ? null : trimmed.slice(dot + 1)

  const packed = fromBase62(compactPart.slice(1))
  if (packed === null || packed > 2 ** SHARE_CODE_TOTAL_BITS - 1) {
    return { ok: false, reason: "Share code payload is out of 52-bit range." }
  }

  const decoded = unpackCompactValue(packed)
  const warnings: string[] = []
  let presetId = decoded.presetId
  const lightColors: ThemeColorTokens = { ...decoded.color.light }
  const darkColors: ThemeColorTokens = { ...decoded.color.dark }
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
  let hslAdjustments: HSLAdjustments = { ...defaultHSLAdjustments }

  if (deltaPart === null) {
    return {
      ok: true,
      presetId,
      color: {
        ...decoded.color,
        light: lightColors,
        dark: darkColors,
        hslAdjustments,
      },
      typography: pruneTypographyDomain({ ...typography, darkFonts }),
      framing: pruneFramingDomain(framing),
      finish: pruneFinishDomain(finish),
      interaction: pruneInteractionDomain(interaction),
      familyOverrides: pruneFamilyOverrides(
        familyOverrides as ThemeFamilyOverrides
      ),
      componentOverrides: decoded.componentOverrides,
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

  if (parsed.p !== undefined) {
    if (typeof parsed.p !== "string" || !parsed.p.trim()) {
      return { ok: false, reason: "Invalid preset id in share code delta." }
    }
    if (hasPreset(parsed.p)) {
      presetId = parsed.p
    } else {
      warnings.push(
        `Preset "${parsed.p}" is not registered in this app; applied overrides on top of the default base.`
      )
    }
  }

  const ensureShadows = (): CustomShadowScale => {
    if (!finish.shadows) {
      finish.shadows = {
        ...DEFAULT_CUSTOM_SHADOW_SCALE,
        light: { ...DEFAULT_CUSTOM_SHADOW_SCALE.light },
        dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark },
      }
    }
    return finish.shadows
  }

  const fontKeySet = new Set<string>(THEME_FONT_KEYS)
  const colorKeySet = new Set<string>(THEME_COLOR_KEYS)

  for (const [deltaKey, mode] of [
    ["l", "light"],
    ["d", "dark"],
  ] as const) {
    const bag = parsed[deltaKey]
    if (bag === undefined) continue
    if (!isRecord(bag)) {
      return {
        ok: false,
        reason: `Invalid ${mode} styles map in share code delta.`,
      }
    }
    for (const [k, v] of Object.entries(bag)) {
      if (UNSAFE_KEYS.has(k) || typeof v !== "string") {
        return {
          ok: false,
          reason: `Invalid ${mode} style entry "${k}" in share code delta.`,
        }
      }
      if (fontKeySet.has(k)) {
        const slot = CSS_KEY_TO_FONT_SLOT[k as ThemeFontKey]
        if (mode === "light") fonts[slot] = v
        else darkFonts[slot] = v
      } else if (k === "radius") {
        framing.radius = v
      } else if (k === "spacing") {
        framing.spacing = v
      } else if (k === "letter-spacing") {
        typography.letterSpacing = v
      } else if (k.startsWith("shadow-")) {
        const s = ensureShadows()
        if (k === "shadow-color") s[mode].color = v
        else if (k === "shadow-opacity") s[mode].opacity = v
        else if (k === "shadow-blur") {
          if (mode === "light") s.blur = v
          else s.dark.blur = v
        } else if (k === "shadow-spread") {
          if (mode === "light") s.spread = v
          else s.dark.spread = v
        } else if (k === "shadow-offset-x") {
          if (mode === "light") s.offsetX = v
          else s.dark.offsetX = v
        } else if (k === "shadow-offset-y") {
          if (mode === "light") s.offsetY = v
          else s.dark.offsetY = v
        }
      } else if (colorKeySet.has(k) || !k.startsWith("shadow-")) {
        if (mode === "light") lightColors[k] = v
        else darkColors[k] = v
      }
    }
  }

  const applyPinToDomains = (key: string, val: unknown) => {
    switch (key) {
      case "typeScale":
      case "headingWeight":
      case "iconStroke":
        ;(typography as unknown as Record<string, unknown>)[key] = val
        break
      case "cornerShape":
      case "radiusMode":
      case "framePad":
      case "radiusOuterPx":
      case "radiusInnerPx":
      case "segmentedGapPx":
        ;(framing as unknown as Record<string, unknown>)[key] = val
        break
      case "stateResponse":
      case "focusRing":
        ;(interaction as unknown as Record<string, unknown>)[key] = val
        break
      default:
        ;(finish as unknown as Record<string, unknown>)[key] = val
        break
    }
  }

  if (parsed.xc !== undefined) {
    if (
      !Array.isArray(parsed.xc) ||
      !parsed.xc.every((k) => typeof k === "string" && !UNSAFE_KEYS.has(k))
    ) {
      return { ok: false, reason: "Invalid cleared overrides list in delta." }
    }
    for (const key of parsed.xc) {
      if (key === "radiusMode") framing.radiusMode = "concentric"
      else applyPinToDomains(key, undefined)
    }
  }

  if (parsed.x !== undefined) {
    if (!isRecord(parsed.x)) {
      return { ok: false, reason: "Invalid Layer 3 overrides map in delta." }
    }
    for (const [key, val] of Object.entries(parsed.x)) {
      if (UNSAFE_KEYS.has(key)) {
        return { ok: false, reason: `Unsafe override key "${key}".` }
      }
      if (Object.hasOwn(DISCRETE_VALIDATORS, key)) {
        const check = DISCRETE_VALIDATORS[key as keyof ResolvedSurfacePhysics]
        if (!check(val)) {
          return {
            ok: false,
            reason: `Invalid Layer 3 override "${key}" in share code delta.`,
          }
        }
        applyPinToDomains(key, val)
        continue
      }
      if (Object.hasOwn(CONTINUOUS_OVERRIDE_BOUNDS, key)) {
        const [min, max] =
          CONTINUOUS_OVERRIDE_BOUNDS[key as ContinuousOverrideKey]
        if (
          typeof val !== "number" ||
          !Number.isFinite(val) ||
          val < min ||
          val > max
        ) {
          return {
            ok: false,
            reason: `Out-of-range numeric override "${key}" in share code delta.`,
          }
        }
        applyPinToDomains(key, val)
        continue
      }
      return {
        ok: false,
        reason: `Unknown Layer 3 override "${key}" in share code delta.`,
      }
    }
  }

  if (parsed.fc !== undefined) {
    if (
      !Array.isArray(parsed.fc) ||
      !parsed.fc.every((k) => typeof k === "string")
    ) {
      return { ok: false, reason: "Invalid cleared family overrides list." }
    }
    for (const item of parsed.fc) {
      const parts = item.split(".")
      if (parts.length !== 2) {
        return {
          ok: false,
          reason: `Invalid cleared family override "${item}" in delta.`,
        }
      }
      const [fam, prop] = parts as [string, string]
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
      if (Object.hasOwn(familyOverrides, fam)) {
        delete familyOverrides[fam]![prop]
      }
    }
  }

  if (parsed.f !== undefined) {
    if (!isRecord(parsed.f)) {
      return { ok: false, reason: "Invalid family overrides map in delta." }
    }
    for (const [family, entries] of Object.entries(parsed.f)) {
      if (!FAMILY_ID_SET.has(family) || !isRecord(entries)) {
        return {
          ok: false,
          reason: `Unknown or invalid Component Family "${family}" in delta.`,
        }
      }
      const schema = FAMILY_OVERRIDE_SCHEMA[
        family as ComponentFamilyId
      ] as Record<string, FamilyOverrideDescriptor | undefined>
      familyOverrides[family] ??= {}
      for (const [propKey, val] of Object.entries(entries)) {
        if (UNSAFE_KEYS.has(propKey) || !Object.hasOwn(schema, propKey)) {
          return {
            ok: false,
            reason: `Unknown family override "${family}.${propKey}" in delta.`,
          }
        }
        const descriptor = schema[propKey]!
        if (descriptor.kind === "attr") {
          if (!FAMILY_ATTR_VALIDATORS[descriptor.attr](val)) {
            return {
              ok: false,
              reason: `Invalid attribute value for "${family}.${propKey}".`,
            }
          }
        } else if (descriptor.modeScoped) {
          if (!isValidModeScopedValue(val)) {
            return {
              ok: false,
              reason: `Invalid mode-scoped value for "${family}.${propKey}".`,
            }
          }
        } else if (typeof val !== "string") {
          return {
            ok: false,
            reason: `Invalid value for "${family}.${propKey}".`,
          }
        }
        familyOverrides[family]![propKey] =
          typeof val === "object" && val !== null ? { ...val } : val
      }
    }
  }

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
      hueShift: parsed.h.hueShift,
      saturationScale: parsed.h.saturationScale,
      lightnessScale: parsed.h.lightnessScale,
    }
  }

  return {
    ok: true,
    presetId,
    color: {
      ...decoded.color,
      light: lightColors,
      dark: darkColors,
      hslAdjustments,
    },
    typography: pruneTypographyDomain({ ...typography, darkFonts }),
    framing: pruneFramingDomain(framing),
    finish: pruneFinishDomain(finish),
    interaction: pruneInteractionDomain(interaction),
    familyOverrides: pruneFamilyOverrides(
      familyOverrides as ThemeFamilyOverrides
    ),
    componentOverrides: decoded.componentOverrides,
    fidelity: "extended",
    warnings,
  }
}
