// Pure W3C DTCG 2025.10 JSON import adapter (`tokens.json` & `themer.resolver.json`).
//
// Contract:
// - Pure `utils` layer module (ADR 0003): zero DOM, zero I/O, never throws.
// - Contract B (`$extensions["dev.themercn"]`): decodes Share Code v`"b"` in
//   Stage 1 and recovers `presetId`, `paletteId`, `appliedMix`, structural
//   `axes`, `discreteOverrides`, `modeOverrides`, and (when `shareCodeFidelity`
//   is `"axes-only"` or share code is absent) resolved token values for 100%
//   lossless v2 round-trip.
// - Third-party fallback (Figma, Tokens Studio, Style Dictionary): traverses
//   `$value` / `$type` token trees (with group `$type` inheritance, `$root`,
//   and `{ref}` alias resolution) to import semantic OKLCH / hex colours,
//   `fontFamily` stacks, and `dimension` radius / spacing values, reporting
//   unrecognized types, unmapped groups, and unresolved refs in `ignored` and
//   `warnings`.

import * as culori from "culori"
import { defaultHSLAdjustments } from "../config/defaults"
import { hasPalette } from "../config/palettes"
import { hasPreset } from "../config/presets"
import type {
  ColorTransformCheckpoint,
  ComponentFamilyId,
  ComponentOverrideId,
  ComponentOverrideTokenDescriptor,
  FontSlotKey,
  HSLAdjustments,
  ModeScopedValue,
  PartialCustomShadowScale,
  PartialThemeColorDomain,
  PartialThemeColorTokens,
  PartialThemeFinishDomain,
  PartialThemeFramingDomain,
  PartialThemeInteractionDomain,
  PartialThemeTypographyDomain,
  ThemeColorTokens,
  ThemeComponentOverrides,
  ThemeDomain,
  ThemeFamilyOverrides,
  ThemeFontSlots,
} from "../types"
import {
  ACCENT_CHROMAS,
  APP_SHELL_MODES,
  BORDER_STYLES,
  CONTAINER_FRAMINGS,
  CONTINUOUS_OVERRIDE_BOUNDS,
  CONTRAST_LEVELS,
  CONTROL_BEVELS,
  CONTROL_SHAPES,
  CORNER_SHAPES,
  DARK_ELEVATIONS,
  DENSITIES,
  ELEVATIONS,
  ENVELOPE_DEFAULT_CAP,
  FIELD_FILLS,
  FINISHES,
  FOCUS_RINGS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  FRAMING_RECIPES,
  HEADING_WEIGHTS,
  ICON_STROKES,
  LIGHT_ANGLES,
  MATERIALS,
  MOTIONS,
  NEUTRAL_TINTS,
  OPTICAL_TRACKINGS,
  PAGE_SECTION_STYLES,
  RADIUS_MODES,
  REGION_POLARITIES,
  SHADOW_TINTS,
  SPECULAR_RIMS,
  STATE_RESPONSES,
  SURFACE_CONTOURS,
  THEME_DOMAINS,
  TYPE_SCALES,
  TYPOGRAPHY_PAIRINGS,
  coerceFrameComposition,
  matchFramingRecipe,
  parseFramingAttr,
} from "../types/design-axes"
import {
  COMPONENT_FAMILY_IDS,
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/slot-registry"
import { FONT_SLOT_KEYS, THEME_COLOR_KEYS } from "../types/theme"
import { isSafeCssValue } from "./css-value-safety"
import { convertLength, formatCssNumber } from "./length"
import { decodeShareCode } from "./share-code"

type Mode = "light" | "dark"

export interface ParsedDtcgResult {
  color: PartialThemeColorDomain & {
    hslAdjustments?: HSLAdjustments
    checkpoint?: ColorTransformCheckpoint
  }
  typography: PartialThemeTypographyDomain
  framing: PartialThemeFramingDomain
  finish: PartialThemeFinishDomain
  interaction: PartialThemeInteractionDomain
  familyOverrides: ThemeFamilyOverrides
  componentOverrides: ThemeComponentOverrides
  source: "dtcg-json"
  isSnapshot: boolean
  presetId?: string | null
  appliedMix?: Partial<Record<ThemeDomain, string>>
  shareCodeFidelity?: "exact" | "extended" | "axes-only"
  ignored: string[]
  warnings: string[]
}

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"])
const COLOR_KEY_SET = new Set<string>(THEME_COLOR_KEYS)
const FONT_SLOT_SET = new Set<string>(FONT_SLOT_KEYS)
const FAMILY_ID_SET = new Set<string>(COMPONENT_FAMILY_IDS)
const COMPONENT_ID_SET = new Set<string>(COMPONENT_OVERRIDE_IDS)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isOneOf<const T extends readonly string[]>(
  allowed: T,
  value: unknown
): value is T[number] {
  return (
    typeof value === "string" && (allowed as readonly string[]).includes(value)
  )
}

const MAX_DTCG_NODES = 10_000

function isValidModeScoped(value: unknown): value is ModeScopedValue {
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

function normalizeFontStackForCompare(stack: string): string {
  return stack
    .split(",")
    .map((part) =>
      part
        .trim()
        .replace(/^['"]|['"]$/g, "")
        .trim()
    )
    .filter(Boolean)
    .join(", ")
}

function hasDtcgTokenLeaf(node: unknown, depth = 0): boolean {
  if (depth > 8 || !isRecord(node)) return false
  if ("$value" in node) return true
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith("$") && k !== "$root") continue
    if (hasDtcgTokenLeaf(v, depth + 1)) return true
  }
  return false
}

/** Detect whether a parsed JSON object is a W3C DTCG 2025.10 token or resolver document. */
export function isDtcgJsonObject(obj: Record<string, unknown>): boolean {
  if (isRecord(obj.$extensions) && isRecord(obj.$extensions["dev.themercn"])) {
    return true
  }
  if (
    typeof obj.$schema === "string" &&
    obj.$schema.toLowerCase().includes("designtokens.org")
  ) {
    return true
  }
  if (isRecord(obj.sets) && isRecord(obj.modifiers)) {
    return true
  }
  return hasDtcgTokenLeaf(obj)
}

function toKebabCase(segment: string): string {
  return segment
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[_\s]+/g, "-")
    .toLowerCase()
}

function formatDtcgColor(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim()
    return isSafeCssValue(trimmed) && culori.parse(trimmed) ? trimmed : null
  }
  if (!isRecord(value)) return null

  const colorSpace = value.colorSpace
  const components = value.components
  const alpha =
    typeof value.alpha === "number" && Number.isFinite(value.alpha)
      ? value.alpha
      : undefined
  const hex = typeof value.hex === "string" ? value.hex.trim() : undefined

  if (
    colorSpace === "oklch" &&
    Array.isArray(components) &&
    components.length === 3
  ) {
    const [l, c, h] = components as [unknown, unknown, unknown]
    if (
      typeof l === "number" &&
      Number.isFinite(l) &&
      typeof c === "number" &&
      Number.isFinite(c) &&
      (h === "none" || (typeof h === "number" && Number.isFinite(h)))
    ) {
      const hPart = h === "none" ? "0" : formatCssNumber(h, 4)
      const base = `oklch(${formatCssNumber(l, 4)} ${formatCssNumber(c, 4)} ${hPart}`
      const candidate =
        alpha !== undefined && alpha < 1
          ? `${base} / ${formatCssNumber(alpha, 4)})`
          : `${base})`
      if (culori.parse(candidate)) return candidate
    }
  }

  if (
    colorSpace === "srgb" &&
    Array.isArray(components) &&
    components.length === 3 &&
    components.every((c) => typeof c === "number" && Number.isFinite(c))
  ) {
    const [r, g, b] = components as [number, number, number]
    const formatted = culori.formatHex8({
      mode: "rgb",
      r,
      g,
      b,
      ...(alpha !== undefined ? { alpha } : {}),
    })
    if (formatted) {
      return alpha !== undefined && alpha < 1
        ? formatted
        : formatted.slice(0, 7)
    }
  }

  if (hex && culori.parse(hex)) {
    if (alpha !== undefined && alpha < 1) {
      const parsed = culori.parse(hex)
      if (parsed) {
        return culori.formatHex8({ ...parsed, alpha })
      }
    }
    return hex
  }
  return null
}

function formatDtcgFontFamily(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim()
    return trimmed && isSafeCssValue(trimmed) ? trimmed : null
  }
  if (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((entry): entry is string => typeof entry === "string")
  ) {
    const joined = value
      .map((name) => {
        const trimmed = name.trim()
        if (!trimmed) return ""
        if (
          /\s/.test(trimmed) &&
          !trimmed.startsWith('"') &&
          !trimmed.startsWith("'") &&
          !trimmed.startsWith("var(")
        ) {
          return `"${trimmed}"`
        }
        return trimmed
      })
      .filter(Boolean)
      .join(", ")
    return joined && isSafeCssValue(joined) ? joined : null
  }
  return null
}

function formatDtcgDimensionRem(value: unknown): string | null {
  if (typeof value === "string") {
    const rem = convertLength(value, "rem", { requireUnitForNonZero: true })
    return rem !== null ? `${formatCssNumber(rem)}rem` : null
  }
  if (
    isRecord(value) &&
    typeof value.value === "number" &&
    Number.isFinite(value.value) &&
    (value.unit === "px" || value.unit === "rem")
  ) {
    const rem = value.unit === "rem" ? value.value : value.value / 16
    return `${formatCssNumber(rem)}rem`
  }
  return null
}

interface ExtractedLeaf {
  readonly path: readonly string[]
  readonly rawPath: readonly string[]
  readonly dotPath: string
  readonly mode: Mode
  readonly type: string | undefined
  readonly value: unknown
}

const DTCG_REF_RE = /^\{([A-Za-z0-9_.$ -]+)\}$/

function isAliasRefValue(value: unknown): boolean {
  return typeof value === "string" && DTCG_REF_RE.test(value.trim())
}

function registerAliasLeaf(
  aliasMap: Map<string, ExtractedLeaf>,
  key: string,
  leaf: ExtractedLeaf
): void {
  const existing = aliasMap.get(key)
  if (!existing) {
    aliasMap.set(key, leaf)
    return
  }
  // Never let an alias reference overwrite a concrete value leaf at the same key.
  if (isAliasRefValue(leaf.value) && !isAliasRefValue(existing.value)) {
    return
  }
  aliasMap.set(key, leaf)
}

function collectLeavesFromTree(
  node: unknown,
  path: readonly string[],
  rawPath: readonly string[],
  mode: Mode,
  inheritedType: string | undefined,
  out: ExtractedLeaf[],
  aliasMap: Map<string, ExtractedLeaf>,
  budget: { visited: number; truncated: boolean },
  depth = 0
): void {
  if (depth > 16 || !isRecord(node)) return
  if (budget.visited >= MAX_DTCG_NODES) {
    budget.truncated = true
    return
  }
  budget.visited += 1
  const currentType =
    typeof node.$type === "string" ? node.$type : inheritedType

  if ("$value" in node) {
    const dotPath = path.join(".")
    const rawDotPath = rawPath.join(".")
    const leaf: ExtractedLeaf = {
      path,
      rawPath,
      dotPath,
      mode,
      type: currentType,
      value: node.$value,
    }
    out.push(leaf)
    registerAliasLeaf(aliasMap, rawDotPath, leaf)
    if (rawPath[rawPath.length - 1] === "$root" && rawPath.length > 1) {
      registerAliasLeaf(aliasMap, rawPath.slice(0, -1).join("."), leaf)
    }
    return
  }

  for (const [key, child] of Object.entries(node)) {
    if (budget.visited >= MAX_DTCG_NODES) {
      budget.truncated = true
      return
    }
    if (UNSAFE_KEYS.has(key)) continue
    if (key.startsWith("$") && key !== "$root") continue
    if (!isRecord(child)) continue

    // Route top-level `mode.light` / `mode.dark` or `light` / `dark` buckets.
    if (path.length === 0 && key === "mode") {
      if (isRecord(child.light)) {
        collectLeavesFromTree(
          child.light,
          [],
          [...rawPath, "mode", "light"],
          "light",
          currentType,
          out,
          aliasMap,
          budget,
          depth + 1
        )
      }
      if (isRecord(child.dark)) {
        collectLeavesFromTree(
          child.dark,
          [],
          [...rawPath, "mode", "dark"],
          "dark",
          currentType,
          out,
          aliasMap,
          budget,
          depth + 1
        )
      }
      continue
    }
    if (path.length === 0 && (key === "light" || key === "dark")) {
      collectLeavesFromTree(
        child,
        [],
        [...rawPath, key],
        key,
        currentType,
        out,
        aliasMap,
        budget,
        depth + 1
      )
      continue
    }

    collectLeavesFromTree(
      child,
      [...path, key],
      [...rawPath, key],
      mode,
      currentType,
      out,
      aliasMap,
      budget,
      depth + 1
    )
  }
}

function resolveDtcgLeafValue(
  leaf: ExtractedLeaf,
  aliasMap: ReadonlyMap<string, ExtractedLeaf>,
  seen = new Set<string>()
):
  | { ok: true; value: unknown; type: string | undefined }
  | { ok: false; ref: string } {
  if (typeof leaf.value === "string") {
    const match = DTCG_REF_RE.exec(leaf.value.trim())
    if (match?.[1]) {
      const refPath = match[1].trim()
      if (seen.has(refPath) || seen.size >= 10) {
        return { ok: false, ref: refPath }
      }
      const modePrefix = `mode.${leaf.mode}.${refPath}`
      const shortModePrefix = `${leaf.mode}.${refPath}`
      const stripped = refPath.replace(/^mode\.(?:light|dark)\./, "")
      const candidate =
        aliasMap.get(refPath) ??
        aliasMap.get(`${refPath}.$root`) ??
        aliasMap.get(modePrefix) ??
        aliasMap.get(`${modePrefix}.$root`) ??
        aliasMap.get(shortModePrefix) ??
        aliasMap.get(`${shortModePrefix}.$root`) ??
        (stripped !== refPath ? aliasMap.get(stripped) : undefined)
      const target = candidate && candidate !== leaf ? candidate : undefined
      if (!target) {
        return { ok: false, ref: refPath }
      }
      const nextSeen = new Set(seen)
      nextSeen.add(refPath)
      return resolveDtcgLeafValue(target, aliasMap, nextSeen)
    }
  }
  return { ok: true, value: leaf.value, type: leaf.type }
}

function resolveSemanticColorKey(
  path: readonly string[],
  allowedColors: ReadonlySet<string>
): string | null {
  const cleaned = path.filter((s) => s !== "$root")
  if (cleaned.length === 0) return null

  const normalized = cleaned.map(toKebabCase)
  // Tier 2/3 override namespaces (`family.*`, `component.*`) are never root semantic colour roles.
  if (normalized[0] === "family" || normalized[0] === "component") {
    return null
  }
  // Strip leading namespace segments such as `color`, `colors`, `semantic`, `theme`.
  const prefixes = new Set(["color", "colors", "semantic", "theme", "tokens"])
  let start = 0
  while (start < normalized.length - 1 && prefixes.has(normalized[start]!)) {
    start += 1
  }
  const rest = normalized.slice(start)
  const joined = rest.join("-")
  if (allowedColors.has(joined)) return joined

  // Single-segment match on last segment (e.g. `palette.primaryForeground` -> `primary-foreground`)
  const last = rest[rest.length - 1]!
  if (allowedColors.has(last)) return last

  return null
}

function resolveFontSlot(path: readonly string[]): FontSlotKey | null {
  const cleaned = path.filter((s) => s !== "$root").map(toKebabCase)
  if (cleaned.length === 0) return null
  const last = cleaned[cleaned.length - 1]!
  if (FONT_SLOT_SET.has(last)) return last as FontSlotKey
  if (last.startsWith("font-")) {
    const stripped = last.slice(5)
    if (FONT_SLOT_SET.has(stripped)) return stripped as FontSlotKey
  }
  return null
}

function resolveDimensionRole(
  path: readonly string[]
): "radius" | "spacing" | null {
  const cleaned = path.filter((s) => s !== "$root").map(toKebabCase)
  const joined = cleaned.join(".")
  const last = cleaned[cleaned.length - 1] ?? ""
  const prev = cleaned[cleaned.length - 2] ?? ""

  if (
    joined === "radius" ||
    joined === "radius.base" ||
    joined === "radius.default" ||
    joined === "radius.lg" ||
    joined === "dimension.radius" ||
    joined === "border-radius.base" ||
    joined === "border-radius.default" ||
    ((prev === "radius" || prev === "border-radius") &&
      (last === "base" || last === "default"))
  ) {
    return "radius"
  }
  if (
    joined === "spacing" ||
    joined === "spacing.base" ||
    joined === "spacing.default" ||
    joined === "dimension.spacing" ||
    (prev === "spacing" && (last === "base" || last === "default"))
  ) {
    return "spacing"
  }
  return null
}

function extractTokensFromDtcgObject(
  obj: Record<string, unknown>,
  defaultMode: Mode,
  allowedColors: ReadonlySet<string>,
  result: {
    lightColors: PartialThemeColorTokens
    darkColors: PartialThemeColorTokens
    fonts: Partial<ThemeFontSlots>
    darkFonts: Partial<ThemeFontSlots>
    framing: PartialThemeFramingDomain
    ignored: Set<string>
    warnings: string[]
  },
  recordIgnored: boolean
): void {
  const leafEntries: Array<{
    readonly leaf: ExtractedLeaf
    readonly aliasMap: ReadonlyMap<string, ExtractedLeaf>
  }> = []
  const budget = { visited: 0, truncated: false }

  if (isRecord(obj.sets) && isRecord(obj.modifiers)) {
    const baseLeaves: ExtractedLeaf[] = []
    const baseAliasMap = new Map<string, ExtractedLeaf>()
    for (const setKey of ["foundation", "semantic", "families", "components"]) {
      const setObj = obj.sets[setKey]
      if (!isRecord(setObj) || !Array.isArray(setObj.sources)) continue
      for (const src of setObj.sources) {
        collectLeavesFromTree(
          src,
          [],
          [],
          "light",
          undefined,
          baseLeaves,
          baseAliasMap,
          budget
        )
      }
    }
    for (const leaf of baseLeaves) {
      leafEntries.push({ leaf, aliasMap: baseAliasMap })
    }

    const colorModeMod = isRecord(obj.modifiers.colorMode)
      ? obj.modifiers.colorMode
      : null
    const contexts =
      colorModeMod && isRecord(colorModeMod.contexts)
        ? colorModeMod.contexts
        : null
    if (contexts && Array.isArray(contexts.dark)) {
      const darkLeaves: ExtractedLeaf[] = []
      const darkAliasMap = new Map<string, ExtractedLeaf>(baseAliasMap)
      for (const src of contexts.dark) {
        collectLeavesFromTree(
          src,
          [],
          [],
          "dark",
          undefined,
          darkLeaves,
          darkAliasMap,
          budget
        )
      }
      for (const leaf of darkLeaves) {
        leafEntries.push({ leaf, aliasMap: darkAliasMap })
      }
    }
  } else {
    const leaves: ExtractedLeaf[] = []
    const aliasMap = new Map<string, ExtractedLeaf>()
    collectLeavesFromTree(
      obj,
      [],
      [],
      defaultMode,
      undefined,
      leaves,
      aliasMap,
      budget
    )
    for (const leaf of leaves) {
      leafEntries.push({ leaf, aliasMap })
    }
  }

  if (budget.truncated) {
    result.warnings.push(
      `DTCG document exceeded the ${MAX_DTCG_NODES}-node traversal limit; remaining tokens were skipped.`
    )
  }

  for (const { leaf, aliasMap } of leafEntries) {
    const resolved = resolveDtcgLeafValue(leaf, aliasMap)
    if (!resolved.ok) {
      if (recordIgnored) {
        result.ignored.add(leaf.dotPath)
        result.warnings.push(
          `Token "${leaf.dotPath}" references "{${resolved.ref}}", which could not be resolved.`
        )
      }
      continue
    }

    const { value, type } = resolved
    if (
      type === "color" ||
      (isRecord(value) && typeof value.colorSpace === "string")
    ) {
      const colorKey = resolveSemanticColorKey(leaf.path, allowedColors)
      if (colorKey) {
        const formatted = formatDtcgColor(value)
        if (formatted) {
          if (leaf.mode === "dark") result.darkColors[colorKey] = formatted
          else result.lightColors[colorKey] = formatted
          continue
        }
        result.warnings.push(
          `Could not parse DTCG color token "${leaf.dotPath}".`
        )
        continue
      }
      if (recordIgnored) result.ignored.add(leaf.dotPath)
      continue
    }

    if (type === "fontFamily") {
      const slot = resolveFontSlot(leaf.path)
      if (slot) {
        const formatted = formatDtcgFontFamily(value)
        if (formatted) {
          if (leaf.mode === "dark") result.darkFonts[slot] = formatted
          else result.fonts[slot] = formatted
          continue
        }
      }
      if (recordIgnored) result.ignored.add(leaf.dotPath)
      continue
    }

    if (type === "dimension") {
      const role = resolveDimensionRole(leaf.path)
      if (role) {
        const formatted = formatDtcgDimensionRem(value)
        if (formatted) {
          result.framing[role] = formatted
          continue
        }
      }
      if (recordIgnored) result.ignored.add(leaf.dotPath)
      continue
    }

    if (recordIgnored) {
      result.ignored.add(leaf.dotPath)
    }
  }
}

function isNonNegativeLength(value: unknown): value is string {
  if (typeof value !== "string") return false
  const px = convertLength(value.trim(), "px")
  return px !== null && px >= 0
}

function readBoundedPin(
  axes: Record<string, unknown>,
  key: keyof typeof CONTINUOUS_OVERRIDE_BOUNDS
): number | undefined {
  const val = axes[key]
  if (typeof val !== "number" || !Number.isFinite(val)) return undefined
  const [min, max] = CONTINUOUS_OVERRIDE_BOUNDS[key]
  return val >= min && val <= max ? val : undefined
}

function applyContractBAxes(
  axes: Record<string, unknown>,
  target: {
    color: PartialThemeColorDomain
    typography: PartialThemeTypographyDomain
    framing: PartialThemeFramingDomain
    finish: PartialThemeFinishDomain
    interaction: PartialThemeInteractionDomain
  }
): void {
  if (isOneOf(NEUTRAL_TINTS, axes.neutralTint)) {
    target.color.neutralTint = axes.neutralTint
  }
  if (isOneOf(CONTRAST_LEVELS, axes.contrastLevel)) {
    target.color.contrastLevel = axes.contrastLevel
  }
  if (isOneOf(ACCENT_CHROMAS, axes.accentChroma)) {
    target.color.accentChroma = axes.accentChroma
  }
  if (isOneOf(REGION_POLARITIES, axes.regionPolarity)) {
    target.color.regionPolarity = axes.regionPolarity
  }
  if (isOneOf(TYPOGRAPHY_PAIRINGS, axes.typographyPairing)) {
    target.typography.pairing = axes.typographyPairing
  }
  if (isOneOf(OPTICAL_TRACKINGS, axes.opticalTracking)) {
    target.typography.opticalTracking = axes.opticalTracking
  }
  if (
    typeof axes.letterSpacing === "string" &&
    axes.letterSpacing.trim() &&
    isSafeCssValue(axes.letterSpacing.trim())
  ) {
    target.typography.letterSpacing = axes.letterSpacing.trim()
  }
  if (isOneOf(TYPE_SCALES, axes.typeScale)) {
    target.typography.typeScale = axes.typeScale
  }
  if (isOneOf(HEADING_WEIGHTS, axes.headingWeight)) {
    target.typography.headingWeight = axes.headingWeight
  }
  if (isOneOf(ICON_STROKES, axes.iconStroke)) {
    target.typography.iconStroke = axes.iconStroke
  }
  if (isOneOf(APP_SHELL_MODES, axes.shell)) {
    target.framing.shell = axes.shell
  }
  if (isOneOf(PAGE_SECTION_STYLES, axes.page)) {
    target.framing.page = axes.page
  }
  if (typeof axes.framing === "string") {
    const parsedTuple = parseFramingAttr(axes.framing)
    if (parsedTuple) {
      target.framing.envelope = parsedTuple.envelope
      target.framing.header = parsedTuple.header
      target.framing.footer = parsedTuple.footer
    } else if (isOneOf(CONTAINER_FRAMINGS, axes.framing)) {
      const recipe = FRAMING_RECIPES[axes.framing]
      target.framing.envelope = recipe.envelope
      target.framing.header = recipe.header
      target.framing.footer = recipe.footer
    }
  } else if (isRecord(axes.framing)) {
    const env = axes.framing.envelope
    if (isOneOf(FRAME_ENVELOPES, env)) {
      const head = isOneOf(FRAME_CAPS, axes.framing.header)
        ? axes.framing.header
        : ENVELOPE_DEFAULT_CAP[env]
      const foot = isOneOf(FRAME_CAPS, axes.framing.footer)
        ? axes.framing.footer
        : ENVELOPE_DEFAULT_CAP[env]
      const coerced = coerceFrameComposition(env, head, foot)
      target.framing.envelope = coerced.envelope
      target.framing.header = coerced.header
      target.framing.footer = coerced.footer
    }
  }
  if (isOneOf(CONTROL_SHAPES, axes.controlShape)) {
    target.framing.controlShape = axes.controlShape
  }
  if (isOneOf(CORNER_SHAPES, axes.cornerShape)) {
    target.framing.cornerShape = axes.cornerShape
  }
  if (isOneOf(DENSITIES, axes.density)) {
    target.framing.density = axes.density
  }
  if (isOneOf(RADIUS_MODES, axes.radiusMode)) {
    target.framing.radiusMode = axes.radiusMode
  }
  if (isNonNegativeLength(axes.framePad)) {
    target.framing.framePad = axes.framePad.trim()
  }
  const radiusOuterPx = readBoundedPin(axes, "radiusOuterPx")
  if (radiusOuterPx !== undefined) target.framing.radiusOuterPx = radiusOuterPx
  const radiusInnerPx = readBoundedPin(axes, "radiusInnerPx")
  if (radiusInnerPx !== undefined) target.framing.radiusInnerPx = radiusInnerPx
  const segmentedGapPx = readBoundedPin(axes, "segmentedGapPx")
  if (segmentedGapPx !== undefined) {
    target.framing.segmentedGapPx = segmentedGapPx
  }
  if (isOneOf(FINISHES, axes.finish)) {
    target.finish.profile = axes.finish
  }
  if (isOneOf(FIELD_FILLS, axes.fieldFill)) {
    target.finish.fieldFill = axes.fieldFill
  }
  if (isNonNegativeLength(axes.borderWidth)) {
    target.finish.borderWidth = axes.borderWidth.trim()
  }
  if (isOneOf(MATERIALS, axes.material)) {
    target.finish.material = axes.material
  }
  if (isOneOf(ELEVATIONS, axes.elevation)) {
    target.finish.elevation = axes.elevation
  }
  if (isOneOf(DARK_ELEVATIONS, axes.darkElevation)) {
    target.finish.darkElevation = axes.darkElevation
  }
  if (isOneOf(SURFACE_CONTOURS, axes.surfaceContour)) {
    target.finish.surfaceContour = axes.surfaceContour
  }
  if (isOneOf(CONTROL_BEVELS, axes.controlBevel)) {
    target.finish.controlBevel = axes.controlBevel
  }
  if (isOneOf(SPECULAR_RIMS, axes.specularRim)) {
    target.finish.specularRim = axes.specularRim
  }
  if (isOneOf(LIGHT_ANGLES, axes.lightAngle)) {
    target.finish.lightAngle = axes.lightAngle
  }
  if (isOneOf(SHADOW_TINTS, axes.shadowTint)) {
    target.finish.shadowTint = axes.shadowTint
  }
  if (isOneOf(BORDER_STYLES, axes.borderStyle)) {
    target.finish.borderStyle = axes.borderStyle
  }
  const borderOpacityPct = readBoundedPin(axes, "borderOpacityPct")
  if (borderOpacityPct !== undefined) {
    target.finish.borderOpacityPct = borderOpacityPct
  }
  const elevationStrengthPct = readBoundedPin(axes, "elevationStrengthPct")
  if (elevationStrengthPct !== undefined) {
    target.finish.elevationStrengthPct = elevationStrengthPct
  }
  const elevationDepthPx = readBoundedPin(axes, "elevationDepthPx")
  if (elevationDepthPx !== undefined) {
    target.finish.elevationDepthPx = elevationDepthPx
  }
  const contourStrengthPct = readBoundedPin(axes, "contourStrengthPct")
  if (contourStrengthPct !== undefined) {
    target.finish.contourStrengthPct = contourStrengthPct
  }
  const bevelDepthPct = readBoundedPin(axes, "bevelDepthPct")
  if (bevelDepthPct !== undefined) target.finish.bevelDepthPct = bevelDepthPct
  const specularIntensityPct = readBoundedPin(axes, "specularIntensityPct")
  if (specularIntensityPct !== undefined) {
    target.finish.specularIntensityPct = specularIntensityPct
  }
  const glassBlurPx = readBoundedPin(axes, "glassBlurPx")
  if (glassBlurPx !== undefined) target.finish.glassBlurPx = glassBlurPx
  const lightAngleDeg = readBoundedPin(axes, "lightAngleDeg")
  if (lightAngleDeg !== undefined) target.finish.lightAngleDeg = lightAngleDeg
  if (isOneOf(MOTIONS, axes.motion)) {
    target.interaction.motion = axes.motion
  }
  if (isOneOf(STATE_RESPONSES, axes.stateResponse)) {
    target.interaction.stateResponse = axes.stateResponse
  }
  if (isOneOf(FOCUS_RINGS, axes.focusRing)) {
    target.interaction.focusRing = axes.focusRing
  }
}

function mergeSafeFamilyOverrides(
  target: ThemeFamilyOverrides,
  source: Record<string, unknown>
): void {
  for (const [family, rawEntries] of Object.entries(source)) {
    if (
      UNSAFE_KEYS.has(family) ||
      !FAMILY_ID_SET.has(family) ||
      !isRecord(rawEntries)
    ) {
      continue
    }
    const schema = FAMILY_OVERRIDE_SCHEMA[
      family as ComponentFamilyId
    ] as Record<string, FamilyOverrideDescriptor | undefined>
    const existing = {
      ...((target[family as ComponentFamilyId] ?? {}) as Record<
        string,
        unknown
      >),
    }
    for (const [prop, val] of Object.entries(rawEntries)) {
      if (UNSAFE_KEYS.has(prop) || !Object.hasOwn(schema, prop)) continue
      const descriptor = schema[prop]!
      if (descriptor.kind === "attr") {
        if (family === "cards" && prop === "framing") {
          if (isOneOf(CONTAINER_FRAMINGS, val)) {
            existing[prop] = val
          } else if (isRecord(val)) {
            if (
              isOneOf(FRAME_ENVELOPES, val.envelope) &&
              isOneOf(FRAME_CAPS, val.header) &&
              isOneOf(FRAME_CAPS, val.footer)
            ) {
              const matched = matchFramingRecipe({
                envelope: val.envelope,
                header: val.header,
                footer: val.footer,
              })
              if (matched) existing[prop] = matched
            }
          }
        } else if (
          family === "buttons" &&
          prop === "bevel" &&
          isOneOf(CONTROL_BEVELS, val)
        ) {
          existing[prop] = val
        } else if (
          family === "overlays" &&
          prop === "material" &&
          isOneOf(MATERIALS, val)
        ) {
          existing[prop] = val
        }
      } else if (descriptor.modeScoped && isValidModeScoped(val)) {
        existing[prop] = typeof val === "object" ? { ...val } : val
      } else if (
        !descriptor.modeScoped &&
        typeof val === "string" &&
        isSafeCssValue(val)
      ) {
        existing[prop] = val
      }
    }
    if (Object.keys(existing).length > 0) {
      ;(target as Record<string, Record<string, unknown>>)[family] = existing
    }
  }
}

function mergeSafeComponentOverrides(
  target: ThemeComponentOverrides,
  source: Record<string, unknown>
): void {
  for (const [comp, rawEntries] of Object.entries(source)) {
    if (
      UNSAFE_KEYS.has(comp) ||
      !COMPONENT_ID_SET.has(comp) ||
      !isRecord(rawEntries)
    ) {
      continue
    }
    const tokens = COMPONENT_OVERRIDE_REGISTRY[comp as ComponentOverrideId]
      .tokens as Record<string, ComponentOverrideTokenDescriptor | undefined>
    const existing = {
      ...((target[comp as ComponentOverrideId] ?? {}) as Record<
        string,
        unknown
      >),
    }
    for (const [prop, val] of Object.entries(rawEntries)) {
      if (UNSAFE_KEYS.has(prop) || !Object.hasOwn(tokens, prop)) continue
      const descriptor = tokens[prop]!
      if (descriptor.modeScoped && isValidModeScoped(val)) {
        existing[prop] = typeof val === "object" ? { ...val } : val
      } else if (
        !descriptor.modeScoped &&
        typeof val === "string" &&
        isSafeCssValue(val)
      ) {
        existing[prop] = val
      }
    }
    if (Object.keys(existing).length > 0) {
      ;(target as Record<string, Record<string, unknown>>)[comp] = existing
    }
  }
}

function parseSafeShadows(
  value: unknown
): PartialCustomShadowScale | undefined {
  if (!isRecord(value)) return undefined
  const out: PartialCustomShadowScale = {}
  const safeStr = (v: unknown): string | undefined =>
    typeof v === "string" && isSafeCssValue(v) ? v : undefined
  const blur = safeStr(value.blur)
  if (blur !== undefined) out.blur = blur
  const spread = safeStr(value.spread)
  if (spread !== undefined) out.spread = spread
  const offsetX = safeStr(value.offsetX)
  if (offsetX !== undefined) out.offsetX = offsetX
  const offsetY = safeStr(value.offsetY)
  if (offsetY !== undefined) out.offsetY = offsetY
  for (const mode of ["light", "dark"] as const) {
    const rawMode = value[mode]
    if (!isRecord(rawMode)) continue
    const spec: NonNullable<PartialCustomShadowScale[typeof mode]> = {}
    const color = safeStr(rawMode.color)
    if (color !== undefined) spec.color = color
    const opacity = safeStr(rawMode.opacity)
    if (opacity !== undefined) spec.opacity = opacity
    const mBlur = safeStr(rawMode.blur)
    if (mBlur !== undefined) spec.blur = mBlur
    const mSpread = safeStr(rawMode.spread)
    if (mSpread !== undefined) spec.spread = mSpread
    const mOffsetX = safeStr(rawMode.offsetX)
    if (mOffsetX !== undefined) spec.offsetX = mOffsetX
    const mOffsetY = safeStr(rawMode.offsetY)
    if (mOffsetY !== undefined) spec.offsetY = mOffsetY
    if (Object.keys(spec).length > 0) out[mode] = spec
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function parseSafeHslAdjustments(value: unknown): HSLAdjustments | undefined {
  if (!isRecord(value)) return undefined
  const h = value.hueShift
  const s = value.saturationScale
  const l = value.lightnessScale
  if (
    typeof h !== "number" ||
    !Number.isFinite(h) ||
    typeof s !== "number" ||
    !Number.isFinite(s) ||
    typeof l !== "number" ||
    !Number.isFinite(l)
  ) {
    return undefined
  }
  return {
    hueShift: Math.max(-180, Math.min(180, h)),
    saturationScale: Math.max(0, Math.min(2, s)),
    lightnessScale: Math.max(0.2, Math.min(2, l)),
  }
}

function isCompleteColorTokens(
  tokens: Record<string, string | undefined>
): tokens is ThemeColorTokens {
  return THEME_COLOR_KEYS.every(
    (requiredKey) =>
      Object.hasOwn(tokens, requiredKey) &&
      typeof tokens[requiredKey] === "string"
  )
}

function parseSafeColorCheckpoint(
  value: unknown,
  allowedColors: ReadonlySet<string>
): ColorTransformCheckpoint | undefined {
  if (!isRecord(value)) return undefined
  if (!isRecord(value.light) || !isRecord(value.dark)) return undefined
  if (
    !isOneOf(NEUTRAL_TINTS, value.baseNeutralTint) ||
    !isOneOf(CONTRAST_LEVELS, value.baseContrastLevel) ||
    !isOneOf(ACCENT_CHROMAS, value.baseAccentChroma)
  ) {
    return undefined
  }
  const light: Record<string, string> = {}
  const dark: Record<string, string> = {}
  for (const [k, v] of Object.entries(value.light)) {
    if (!UNSAFE_KEYS.has(k) && allowedColors.has(k)) {
      const formatted = formatDtcgColor(v)
      if (formatted) light[k] = formatted
    }
  }
  for (const [k, v] of Object.entries(value.dark)) {
    if (!UNSAFE_KEYS.has(k) && allowedColors.has(k)) {
      const formatted = formatDtcgColor(v)
      if (formatted) dark[k] = formatted
    }
  }
  if (!isCompleteColorTokens(light) || !isCompleteColorTokens(dark)) {
    return undefined
  }
  return {
    light,
    dark,
    baseNeutralTint: value.baseNeutralTint,
    baseContrastLevel: value.baseContrastLevel,
    baseAccentChroma: value.baseAccentChroma,
  }
}

/**
 * Parse a W3C DTCG 2025.10 `tokens.json` or `themer.resolver.json` object into
 * sparse 5-domain v2 Theme state.
 */
export function parseDtcgJson(
  obj: Record<string, unknown>,
  extraColorKeys: readonly string[] = []
): ParsedDtcgResult {
  const allowedColors = new Set<string>([...COLOR_KEY_SET, ...extraColorKeys])
  const warnings: string[] = []
  const ignored = new Set<string>()
  const color: ParsedDtcgResult["color"] = {}
  const typography: PartialThemeTypographyDomain = {}
  const framing: PartialThemeFramingDomain = {}
  const finish: PartialThemeFinishDomain = {}
  const interaction: PartialThemeInteractionDomain = {}
  const familyOverrides: ThemeFamilyOverrides = {}
  const componentOverrides: ThemeComponentOverrides = {}
  let presetId: string | null | undefined
  let appliedMix: Partial<Record<ThemeDomain, string>> | undefined
  let shareCodeFidelity: "exact" | "extended" | "axes-only" | undefined

  const setsObj = isRecord(obj.sets) ? obj.sets : null
  const isResolver = setsObj !== null && isRecord(obj.modifiers)
  const foundationSet =
    isResolver && isRecord(setsObj.foundation) ? setsObj.foundation : undefined
  const extContainer = isResolver
    ? foundationSet && isRecord(foundationSet.$extensions)
      ? foundationSet.$extensions
      : undefined
    : isRecord(obj.$extensions)
      ? obj.$extensions
      : undefined
  const extRoot = extContainer ? extContainer["dev.themercn"] : undefined
  let ext = isRecord(extRoot) ? extRoot : null

  if (ext && ext.schemaVersion !== 2) {
    const rawVer =
      typeof ext.schemaVersion === "number" ||
      typeof ext.schemaVersion === "string"
        ? String(ext.schemaVersion)
        : "invalid"
    warnings.push(
      `Unsupported DTCG Contract B schemaVersion (${rawVer}); ignoring dev.themercn metadata and falling back to standard DTCG tokens.`
    )
    ext = null
  }

  if (ext) {
    // Stage 1: Decode Contract B shareCode if present
    let shareCodeDecoded = false
    if (typeof ext.shareCode === "string" && ext.shareCode.trim()) {
      const code = ext.shareCode.trim()
      if (code.startsWith("a")) {
        warnings.push(
          'Legacy Share Code v"a" inside DTCG $extensions was ignored; falling back to DTCG tokens.'
        )
      } else {
        const decoded = decodeShareCode(code, { extraColorKeys })
        if (decoded.ok) {
          shareCodeDecoded = true
          presetId = decoded.presetId
          appliedMix = decoded.appliedMix
          shareCodeFidelity = decoded.fidelity
          Object.assign(color, decoded.color)
          Object.assign(typography, decoded.typography)
          Object.assign(framing, decoded.framing)
          Object.assign(finish, decoded.finish)
          Object.assign(interaction, decoded.interaction)
          mergeSafeFamilyOverrides(
            familyOverrides,
            decoded.familyOverrides as Record<string, unknown>
          )
          mergeSafeComponentOverrides(
            componentOverrides,
            decoded.componentOverrides as Record<string, unknown>
          )
          warnings.push(...decoded.warnings)
        } else {
          warnings.push(`Could not decode DTCG shareCode: ${decoded.reason}`)
        }
      }
    }

    // Derive fidelity strictly from verified decoding: only allow downgrading
    // a verified compact decode to "axes-only" when overflow metadata is declared.
    if (shareCodeDecoded && ext.shareCodeFidelity === "axes-only") {
      shareCodeFidelity = "axes-only"
    }

    if (ext.presetId === null) {
      presetId = null
    } else if (typeof ext.presetId === "string") {
      const id = ext.presetId.trim()
      if (!id || UNSAFE_KEYS.has(id)) {
        warnings.push("Ignored invalid DTCG presetId.")
      } else if (!hasPreset(id)) {
        warnings.push(
          `DTCG presetId "${id}" is not registered in this Host; leaving presetId unassigned.`
        )
      } else {
        presetId = id
      }
    }
    if (ext.paletteId === null) {
      color.paletteId = null
    } else if (typeof ext.paletteId === "string") {
      const id = ext.paletteId.trim()
      if (!id || UNSAFE_KEYS.has(id)) {
        warnings.push("Ignored invalid DTCG paletteId.")
      } else if (!hasPalette(id)) {
        warnings.push(
          `DTCG paletteId "${id}" is not registered in this Host; leaving paletteId unassigned.`
        )
      } else {
        color.paletteId = id
      }
    }
    if (isRecord(ext.appliedMix)) {
      const nextMix: Partial<Record<ThemeDomain, string>> = {}
      for (const [domain, source] of Object.entries(ext.appliedMix)) {
        if (
          !UNSAFE_KEYS.has(domain) &&
          isOneOf(THEME_DOMAINS, domain) &&
          typeof source === "string" &&
          source.trim() &&
          !UNSAFE_KEYS.has(source.trim())
        ) {
          nextMix[domain] = source.trim()
        }
      }
      if (Object.keys(nextMix).length > 0) appliedMix = nextMix
    }

    const isAxesOnly = shareCodeFidelity === "axes-only"

    if (isRecord(ext.axes)) {
      if (isAxesOnly) {
        delete typography.typeScale
        delete typography.headingWeight
        delete typography.iconStroke
        delete framing.cornerShape
        delete framing.framePad
        delete framing.radiusOuterPx
        delete framing.radiusInnerPx
        delete framing.segmentedGapPx
        delete finish.borderWidth
        delete finish.borderStyle
        delete finish.material
        delete finish.elevation
        delete finish.darkElevation
        delete finish.surfaceContour
        delete finish.controlBevel
        delete finish.specularRim
        delete finish.lightAngle
        delete finish.shadowTint
        delete finish.borderOpacityPct
        delete finish.elevationStrengthPct
        delete finish.elevationDepthPx
        delete finish.contourStrengthPct
        delete finish.bevelDepthPct
        delete finish.specularIntensityPct
        delete finish.glassBlurPx
        delete finish.lightAngleDeg
        delete interaction.stateResponse
        delete interaction.focusRing
      }
      applyContractBAxes(ext.axes, {
        color,
        typography,
        framing,
        finish,
        interaction,
      })
    }

    const mo = isRecord(ext.modeOverrides) ? ext.modeOverrides : null
    if (isAxesOnly && mo && isRecord(mo.familyOverrides)) {
      for (const fam of Object.keys(familyOverrides) as ComponentFamilyId[]) {
        delete familyOverrides[fam]
      }
    }
    if (isAxesOnly && mo && isRecord(mo.componentOverrides)) {
      for (const comp of Object.keys(
        componentOverrides
      ) as ComponentOverrideId[]) {
        delete componentOverrides[comp]
      }
    }

    if (isRecord(ext.discreteOverrides)) {
      mergeSafeFamilyOverrides(familyOverrides, ext.discreteOverrides)
    }

    const moFonts: Partial<ThemeFontSlots> = {}
    const moDarkFonts: Partial<ThemeFontSlots> = {}
    const moLightColors: PartialThemeColorTokens = {}
    const moDarkColors: PartialThemeColorTokens = {}

    if (mo) {
      if (isRecord(mo.fonts)) {
        for (const [slot, val] of Object.entries(mo.fonts)) {
          if (
            FONT_SLOT_SET.has(slot) &&
            typeof val === "string" &&
            val.trim() &&
            isSafeCssValue(val.trim())
          ) {
            moFonts[slot as FontSlotKey] = val
          }
        }
        if (Object.keys(moFonts).length > 0) {
          typography.fonts = { ...(typography.fonts ?? {}), ...moFonts }
        }
      }
      if (isAxesOnly) {
        delete typography.darkFonts
        delete finish.shadows
      }
      if (isRecord(mo.darkFonts)) {
        for (const [slot, val] of Object.entries(mo.darkFonts)) {
          if (
            FONT_SLOT_SET.has(slot) &&
            typeof val === "string" &&
            val.trim() &&
            isSafeCssValue(val.trim())
          ) {
            moDarkFonts[slot as FontSlotKey] = val
          }
        }
        if (Object.keys(moDarkFonts).length > 0) {
          typography.darkFonts = {
            ...(typography.darkFonts ?? {}),
            ...moDarkFonts,
          }
        }
      }
      const parsedShadows = parseSafeShadows(mo.shadows)
      if (parsedShadows) {
        finish.shadows = parsedShadows
      }
      if (isRecord(mo.familyOverrides)) {
        mergeSafeFamilyOverrides(familyOverrides, mo.familyOverrides)
      }
      if (isRecord(mo.componentOverrides)) {
        mergeSafeComponentOverrides(componentOverrides, mo.componentOverrides)
      }
      let moColorsApplied = false
      if (isRecord(mo.colors)) {
        if (isRecord(mo.colors.light)) {
          for (const [k, v] of Object.entries(mo.colors.light)) {
            if (!UNSAFE_KEYS.has(k) && allowedColors.has(k)) {
              const formatted = formatDtcgColor(v)
              if (formatted) moLightColors[k] = formatted
            }
          }
          if (Object.keys(moLightColors).length > 0) {
            color.light = { ...(color.light ?? {}), ...moLightColors }
            moColorsApplied = true
          }
        }
        if (isRecord(mo.colors.dark)) {
          for (const [k, v] of Object.entries(mo.colors.dark)) {
            if (!UNSAFE_KEYS.has(k) && allowedColors.has(k)) {
              const formatted = formatDtcgColor(v)
              if (formatted) moDarkColors[k] = formatted
            }
          }
          if (Object.keys(moDarkColors).length > 0) {
            color.dark = { ...(color.dark ?? {}), ...moDarkColors }
            moColorsApplied = true
          }
        }
      }
      const moHsl = parseSafeHslAdjustments(mo.hslAdjustments)
      const moCheckpoint = parseSafeColorCheckpoint(
        mo.checkpoint,
        allowedColors
      )
      if (moCheckpoint) {
        color.checkpoint = moCheckpoint
        color.hslAdjustments = moHsl ?? defaultHSLAdjustments
      } else if (moColorsApplied && isAxesOnly) {
        delete color.checkpoint
        color.hslAdjustments = moHsl ?? defaultHSLAdjustments
      } else if (moHsl) {
        color.hslAdjustments = moHsl
      }
    }

    // When axes-only (delta overflowed 2,000 chars) or shareCode missing, also
    // recover explicit token values from the DTCG document body (precedence:
    // shareCode base < DTCG body < explicit Contract B modeOverrides).
    if (!shareCodeDecoded || isAxesOnly) {
      const defaultMode: Mode = ext.mode === "dark" ? "dark" : "light"
      const bodyLight: PartialThemeColorTokens = {}
      const bodyDark: PartialThemeColorTokens = {}
      const bodyFonts: Partial<ThemeFontSlots> = {}
      const bodyDarkFonts: Partial<ThemeFontSlots> = {}
      extractTokensFromDtcgObject(
        obj,
        defaultMode,
        allowedColors,
        {
          lightColors: bodyLight,
          darkColors: bodyDark,
          fonts: bodyFonts,
          darkFonts: bodyDarkFonts,
          framing,
          ignored,
          warnings,
        },
        false
      )
      const mergedLight = {
        ...(color.light ?? {}),
        ...bodyLight,
        ...moLightColors,
      }
      const mergedDark = {
        ...(color.dark ?? {}),
        ...bodyDark,
        ...moDarkColors,
      }
      const mergedFonts = {
        ...(typography.fonts ?? {}),
        ...bodyFonts,
        ...moFonts,
      }
      const filteredBodyDarkFonts: Partial<ThemeFontSlots> = {}
      for (const [slot, val] of Object.entries(bodyDarkFonts) as [
        FontSlotKey,
        string | undefined,
      ][]) {
        if (val === undefined) continue
        const lightVal = mergedFonts[slot]
        if (
          lightVal !== undefined &&
          normalizeFontStackForCompare(val) ===
            normalizeFontStackForCompare(lightVal)
        ) {
          continue
        }
        filteredBodyDarkFonts[slot] = val
      }
      const mergedDarkFonts = {
        ...(typography.darkFonts ?? {}),
        ...filteredBodyDarkFonts,
        ...moDarkFonts,
      }
      if (Object.keys(mergedLight).length > 0) color.light = mergedLight
      if (Object.keys(mergedDark).length > 0) color.dark = mergedDark
      if (Object.keys(mergedFonts).length > 0) typography.fonts = mergedFonts
      if (Object.keys(mergedDarkFonts).length > 0) {
        typography.darkFonts = mergedDarkFonts
      }
    }

    return {
      color,
      typography,
      framing,
      finish,
      interaction,
      familyOverrides,
      componentOverrides,
      source: "dtcg-json",
      isSnapshot: shareCodeDecoded,
      presetId,
      ...(appliedMix ? { appliedMix } : {}),
      ...(shareCodeFidelity ? { shareCodeFidelity } : {}),
      ignored: [...ignored],
      warnings: [...new Set(warnings)],
    }
  }

  // Fallback: External third-party W3C DTCG 2025.10 JSON (Figma, Tokens Studio, Style Dictionary)
  const lightColors: PartialThemeColorTokens = {}
  const darkColors: PartialThemeColorTokens = {}
  const fonts: Partial<ThemeFontSlots> = {}
  const darkFonts: Partial<ThemeFontSlots> = {}

  extractTokensFromDtcgObject(
    obj,
    "light",
    allowedColors,
    {
      lightColors,
      darkColors,
      fonts,
      darkFonts,
      framing,
      ignored,
      warnings,
    },
    true
  )

  if (Object.keys(lightColors).length > 0) color.light = lightColors
  if (Object.keys(darkColors).length > 0) color.dark = darkColors
  if (Object.keys(fonts).length > 0) typography.fonts = fonts
  const filteredDarkFonts: Partial<ThemeFontSlots> = {}
  for (const [slot, val] of Object.entries(darkFonts) as [
    FontSlotKey,
    string | undefined,
  ][]) {
    const lightFont = fonts[slot]
    if (
      val !== undefined &&
      (lightFont === undefined ||
        normalizeFontStackForCompare(val) !==
          normalizeFontStackForCompare(lightFont))
    ) {
      filteredDarkFonts[slot] = val
    }
  }
  if (Object.keys(filteredDarkFonts).length > 0) {
    typography.darkFonts = filteredDarkFonts
  }

  return {
    color,
    typography,
    framing,
    finish,
    interaction,
    familyOverrides,
    componentOverrides,
    source: "dtcg-json",
    isSnapshot: false,
    ignored: [...ignored],
    warnings: [...new Set(warnings)],
  }
}
