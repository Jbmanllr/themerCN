// Persistence engine and codecs shared by the persisted Themer stores
// (editor-store.ts, preferences-store.ts) and the namespace coordinator
// (hydrate.ts).
//
// Owns:
// - Guarded localStorage adapter with shallow write deduplication, explicit
//   cache invalidation, full-reset write suspension (`withoutPersisting`), and
//   transient non-persisted write suppression (`withoutPersistingTransient`).
// - Pre-release version-drop policy (`dropOtherVersion`, `EDITOR_STATE_VERSION = 2`)
//   and common zustand persist options.
// - Active hydration colour-mode scope.
// - Complete v2 5-domain editor persisted-state codec: `toPersistedEditorState`,
//   `isPersistedEditorState`, `mergeEditorState`, and `baselineOf`.
// - Schema-driven preference restoration (`restorePreferences`).

import type {
  PersistOptions,
  PersistStorage,
  StorageValue,
} from "zustand/middleware"
import { shallow } from "zustand/shallow"
import {
  isOneOf,
  isRecord,
  isString,
  PREFERENCE_KEYS,
  PREFERENCE_SCHEMA,
  type ExternalPreferenceKey,
} from "../config/settings"
import type {
  ColorTransformCheckpoint,
  ComponentFamilyId,
  ContinuousOverrideKey,
  CustomShadowModeSpec,
  CustomShadowScale,
  EditorStore,
  EditorStoreState,
  HSLAdjustments,
  PreferencesState,
  PresetBaseline,
  ResolvedRestoreCache,
  ThemeColorDomain,
  ThemeColorTokens,
  ThemeComponentOverrides,
  ThemeDomain,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeFontSlots,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeMode,
  ThemeState,
  ThemeTypographyDomain,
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
  FIELD_FILLS,
  FINISHES,
  FOCUS_RINGS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  HEADING_WEIGHTS,
  ICON_STROKES,
  LIGHT_ANGLES,
  MATERIALS,
  MOTIONS,
  NEUTRAL_TINTS,
  OPTICAL_TRACKINGS,
  RADIUS_MODES,
  REGION_POLARITIES,
  SHADOW_TINTS,
  SPECULAR_RIMS,
  STATE_RESPONSES,
  SURFACE_CONTOURS,
  THEME_DOMAINS,
  TYPE_SCALES,
  TYPOGRAPHY_PAIRINGS,
  isValidFrameComposition,
} from "../types/design-axes"
import {
  COMPONENT_FAMILY_IDS,
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
  type ComponentOverrideId,
  type ComponentOverrideTokenDescriptor,
  type FamilyOverrideDescriptor,
} from "../types/slot-registry"
import { FONT_SLOT_KEYS } from "../types/theme"
import { buildResolvedRestore } from "../utils/derive-surface"
import { isProduction } from "../utils/is-production"
import { convertLength } from "../utils/length"
import { isValidToggleShortcut } from "../utils/shortcuts"
import { warnLocalStorageOnce } from "../utils/storage"

interface GuardedPersistStorage<PersistedState> extends PersistStorage<
  PersistedState,
  void
> {
  /** Forget cached last writes (all keys, or a single key). */
  clearCache: (name?: string) => void
}

const registeredStorages = new Set<
  Pick<GuardedPersistStorage<unknown>, "clearCache">
>()
let suspendedWriteDepth = 0
let transientWriteDepth = 0
let activeHydrationMode: ThemeMode | null = null

/**
 * Run `work` while persistence writes are suppressed and any cached
 * last-write entries for touched keys are invalidated. Used by full-data
 * reset so resetting stores in memory writes nothing to localStorage.
 */
export function withoutPersisting(work: () => void): void {
  suspendedWriteDepth++
  try {
    work()
  } finally {
    suspendedWriteDepth--
  }
}

/**
 * Run `work` while persistence writes are skipped without invalidating cached
 * last-write entries. Used by transient non-persisted store updates such as
 * `setPreviewThemeState` so they incur zero `stringifies` and zero storage writes.
 */
export function withoutPersistingTransient(work: () => void): void {
  transientWriteDepth++
  try {
    work()
  } finally {
    transientWriteDepth--
  }
}

/**
 * Forget cached last-write entries across all persisted stores (all keys, or
 * a single `name`) so the next write always reaches localStorage.
 */
export function clearPersistCaches(name?: string): void {
  for (const storage of registeredStorages) {
    storage.clearCache(name)
  }
}

/**
 * Run synchronous store rehydration with `mode` recorded as the active
 * hydration colour mode so the editor store's declarative `merge` applies it.
 */
export function withHydrationMode(mode: ThemeMode, hydrate: () => void): void {
  const previous = activeHydrationMode
  activeHydrationMode = mode
  try {
    hydrate()
  } finally {
    activeHydrationMode = previous
  }
}

/**
 * The colour mode of the active hydration, or `fallback` when rehydrated
 * outside `hydrateThemerStores`.
 */
export function getActiveHydrationMode(fallback: ThemeMode): ThemeMode {
  return activeHydrationMode ?? fallback
}

function dropOtherVersion<PersistedState>(): PersistedState {
  return undefined as PersistedState
}

function guardedLocalStorage<
  PersistedState,
>(): GuardedPersistStorage<PersistedState> {
  const lastWrites = new Map<string, StorageValue<PersistedState>>()

  return {
    getItem: (name) => {
      lastWrites.delete(name)
      let raw: string | null
      try {
        raw = localStorage.getItem(name)
      } catch (error) {
        warnLocalStorageOnce(error)
        return null
      }
      if (raw === null) return null
      try {
        return JSON.parse(raw) as StorageValue<PersistedState>
      } catch {
        return null
      }
    },
    setItem: (name, value) => {
      if (transientWriteDepth > 0) return
      if (suspendedWriteDepth > 0) {
        lastWrites.delete(name)
        return
      }
      const last = lastWrites.get(name)
      if (
        last &&
        last.version === value.version &&
        shallow(last.state, value.state)
      ) {
        return
      }
      try {
        localStorage.setItem(name, JSON.stringify(value))
        lastWrites.set(name, value)
      } catch (error) {
        lastWrites.delete(name)
        warnLocalStorageOnce(error)
      }
    },
    removeItem: (name) => {
      lastWrites.delete(name)
      try {
        localStorage.removeItem(name)
      } catch (error) {
        warnLocalStorageOnce(error)
      }
    },
    clearCache: (name) => {
      if (name === undefined) lastWrites.clear()
      else lastWrites.delete(name)
    },
  }
}

interface ThemerPersistConfig<StoreState, PersistedState = StoreState> {
  name: string
  version: number
  merge: (persistedState: unknown) => StoreState
  partialize?: (state: StoreState) => PersistedState
}

export function createPersistOptions<StoreState, PersistedState = StoreState>(
  config: ThemerPersistConfig<StoreState, PersistedState>
): PersistOptions<StoreState, PersistedState> {
  const storage = guardedLocalStorage<PersistedState>()
  registeredStorages.add(storage)
  return {
    name: config.name,
    skipHydration: true,
    version: config.version,
    migrate: dropOtherVersion,
    merge: (persistedState) => config.merge(persistedState),
    ...(config.partialize ? { partialize: config.partialize } : {}),
    storage,
  }
}

/**
 * The stored editor entry (`EDITOR_STATE_VERSION = 2`). `color.checkpoint`
 * lives inside `themeState.color`, never as a detached top-level copy.
 * `presetBaseline` is omitted by identity while it equals `themeState`.
 * `previewThemeState` is strictly excluded.
 */
export type PersistedEditorState = Pick<EditorStoreState, "themeState"> &
  Partial<Pick<EditorStoreState, "presetBaseline">> & {
    resolvedRestore?: ResolvedRestoreCache
  }

function colorWithoutCheckpoint(
  color: ThemeColorDomain
): Omit<ThemeColorDomain, "checkpoint"> {
  if (!("checkpoint" in color)) return color
  const copy = { ...color }
  delete copy.checkpoint
  return copy
}

/**
 * The baseline of a Theme that is on its anchored Preset: built on that
 * Theme state's own references when `presetId !== null` so `toPersistedEditorState`
 * omits it by identity.
 */
export function baselineOf(themeState: ThemeState): PresetBaseline | null {
  if (themeState.presetId === null) return null
  return {
    presetId: themeState.presetId,
    color: colorWithoutCheckpoint(themeState.color),
    typography: themeState.typography,
    framing: themeState.framing,
    finish: themeState.finish,
    interaction: themeState.interaction,
    familyOverrides: themeState.familyOverrides,
    componentOverrides: themeState.componentOverrides,
  }
}

function isBaselineOf(
  baseline: PresetBaseline | null,
  themeState: ThemeState
): boolean {
  return (
    baseline !== null &&
    themeState.presetId !== null &&
    !("checkpoint" in themeState.color) &&
    baseline.presetId === themeState.presetId &&
    baseline.color === themeState.color &&
    baseline.typography === themeState.typography &&
    baseline.framing === themeState.framing &&
    baseline.finish === themeState.finish &&
    baseline.interaction === themeState.interaction &&
    baseline.familyOverrides === themeState.familyOverrides &&
    baseline.componentOverrides === themeState.componentOverrides
  )
}

/**
 * Encode the editor store's persisted slice, excluding `previewThemeState`,
 * omitting `presetBaseline` by identity when it equals `themeState`, and
 * attaching a WeakMap-memoized `resolvedRestore` cache.
 */
export function toPersistedEditorState({
  themeState,
  presetBaseline,
}: EditorStoreState): PersistedEditorState {
  const persisted: PersistedEditorState = {
    themeState,
    resolvedRestore: buildResolvedRestore(themeState),
  }
  if (!isBaselineOf(presetBaseline, themeState)) {
    persisted.presetBaseline = presetBaseline
  }
  return persisted
}

function fromPersisted({
  themeState,
  presetBaseline,
}: PersistedEditorState): Pick<
  EditorStoreState,
  "themeState" | "presetBaseline"
> {
  return {
    themeState,
    presetBaseline:
      presetBaseline === undefined ? baselineOf(themeState) : presetBaseline,
  }
}

// --- v2 5-domain runtime validators ------------------------------------------

const isNeutralTint = isOneOf(NEUTRAL_TINTS)
const isContrastLevel = isOneOf(CONTRAST_LEVELS)
const isAccentChroma = isOneOf(ACCENT_CHROMAS)
const isRegionPolarity = isOneOf(REGION_POLARITIES)
const isAppShellMode = isOneOf(APP_SHELL_MODES)
const isFrameEnvelope = isOneOf(FRAME_ENVELOPES)
const isFrameCap = isOneOf(FRAME_CAPS)
const isContainerFraming = isOneOf(CONTAINER_FRAMINGS)
const isControlShape = isOneOf(CONTROL_SHAPES)
const isCornerShape = isOneOf(CORNER_SHAPES)
const isDensity = isOneOf(DENSITIES)
const isRadiusMode = isOneOf(RADIUS_MODES)
const isFinish = isOneOf(FINISHES)
const isFieldFill = isOneOf(FIELD_FILLS)
const isMaterial = isOneOf(MATERIALS)
const isElevation = isOneOf(ELEVATIONS)
const isDarkElevation = isOneOf(DARK_ELEVATIONS)
const isSurfaceContour = isOneOf(SURFACE_CONTOURS)
const isControlBevel = isOneOf(CONTROL_BEVELS)
const isSpecularRim = isOneOf(SPECULAR_RIMS)
const isLightAngle = isOneOf(LIGHT_ANGLES)
const isShadowTint = isOneOf(SHADOW_TINTS)
const isBorderStyle = isOneOf(BORDER_STYLES)
const isTypographyPairing = isOneOf(TYPOGRAPHY_PAIRINGS)
const isOpticalTracking = isOneOf(OPTICAL_TRACKINGS)
const isTypeScale = isOneOf(TYPE_SCALES)
const isHeadingWeight = isOneOf(HEADING_WEIGHTS)
const isIconStroke = isOneOf(ICON_STROKES)
const isMotion = isOneOf(MOTIONS)
const isStateResponse = isOneOf(STATE_RESPONSES)
const isFocusRing = isOneOf(FOCUS_RINGS)
const isThemeDomain = isOneOf(THEME_DOMAINS)
const isComponentFamilyId = isOneOf(COMPONENT_FAMILY_IDS)
const isComponentOverrideId = isOneOf(COMPONENT_OVERRIDE_IDS)

function isColorTokens(value: unknown): value is ThemeColorTokens {
  return isRecord(value) && Object.values(value).every(isString)
}

function isHslAdjustments(value: unknown): value is HSLAdjustments {
  return (
    isRecord(value) &&
    Number.isFinite(value.hueShift) &&
    Number.isFinite(value.saturationScale) &&
    Number.isFinite(value.lightnessScale)
  )
}

function isNonNegativeCssLength(value: unknown): value is string {
  if (!isString(value)) return false
  const px = convertLength(value, "px")
  return px !== null && px >= 0
}

function isBoundedNumber(key: ContinuousOverrideKey, value: unknown): boolean {
  const [min, max] = CONTINUOUS_OVERRIDE_BOUNDS[key]
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  )
}

function isColorTransformCheckpoint(
  value: unknown
): value is ColorTransformCheckpoint {
  return (
    isRecord(value) &&
    isColorTokens(value.light) &&
    isColorTokens(value.dark) &&
    isNeutralTint(value.baseNeutralTint) &&
    isContrastLevel(value.baseContrastLevel) &&
    isAccentChroma(value.baseAccentChroma)
  )
}

const COLOR_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "paletteId",
  "light",
  "dark",
  "neutralTint",
  "contrastLevel",
  "accentChroma",
  "regionPolarity",
  "hslAdjustments",
  "checkpoint",
])

function isThemeColorDomain(
  value: unknown,
  allowCheckpoint: boolean
): value is ThemeColorDomain {
  if (!isRecord(value)) return false
  for (const key of Object.keys(value)) {
    if (!COLOR_DOMAIN_KEYS.has(key)) return false
  }
  if (!allowCheckpoint && value.checkpoint !== undefined) return false
  return (
    (value.paletteId === null || isString(value.paletteId)) &&
    isColorTokens(value.light) &&
    isColorTokens(value.dark) &&
    isNeutralTint(value.neutralTint) &&
    isContrastLevel(value.contrastLevel) &&
    isAccentChroma(value.accentChroma) &&
    isRegionPolarity(value.regionPolarity) &&
    isHslAdjustments(value.hslAdjustments) &&
    (value.checkpoint === undefined ||
      isColorTransformCheckpoint(value.checkpoint))
  )
}

function isFontSlots(value: unknown): value is ThemeFontSlots {
  if (!isRecord(value)) return false
  for (const key of Object.keys(value)) {
    if (!(FONT_SLOT_KEYS as readonly string[]).includes(key)) return false
  }
  return FONT_SLOT_KEYS.every((slot) => isString(value[slot]))
}

function isPartialFontSlots(value: unknown): value is Partial<ThemeFontSlots> {
  if (!isRecord(value)) return false
  for (const [key, entry] of Object.entries(value)) {
    if (!(FONT_SLOT_KEYS as readonly string[]).includes(key)) return false
    if (entry !== undefined && !isString(entry)) return false
  }
  return true
}

const TYPOGRAPHY_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "pairing",
  "fonts",
  "darkFonts",
  "opticalTracking",
  "letterSpacing",
  "typeScale",
  "headingWeight",
  "iconStroke",
])

function isThemeTypographyDomain(
  value: unknown
): value is ThemeTypographyDomain {
  if (!isRecord(value)) return false
  for (const key of Object.keys(value)) {
    if (!TYPOGRAPHY_DOMAIN_KEYS.has(key)) return false
  }
  return (
    isTypographyPairing(value.pairing) &&
    isFontSlots(value.fonts) &&
    (value.darkFonts === undefined || isPartialFontSlots(value.darkFonts)) &&
    isOpticalTracking(value.opticalTracking) &&
    isString(value.letterSpacing) &&
    (value.typeScale === undefined || isTypeScale(value.typeScale)) &&
    (value.headingWeight === undefined ||
      isHeadingWeight(value.headingWeight)) &&
    (value.iconStroke === undefined || isIconStroke(value.iconStroke))
  )
}

const FRAMING_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "shell",
  "envelope",
  "header",
  "footer",
  "controlShape",
  "cornerShape",
  "radius",
  "spacing",
  "density",
  "radiusMode",
  "framePad",
  "radiusOuterPx",
  "radiusInnerPx",
  "segmentedGapPx",
])

function isThemeFramingDomain(value: unknown): value is ThemeFramingDomain {
  if (!isRecord(value)) return false
  for (const key of Object.keys(value)) {
    if (!FRAMING_DOMAIN_KEYS.has(key)) return false
  }
  if (
    !isAppShellMode(value.shell) ||
    !isFrameEnvelope(value.envelope) ||
    !isFrameCap(value.header) ||
    !isFrameCap(value.footer) ||
    !isValidFrameComposition(value.envelope, value.header, value.footer)
  ) {
    return false
  }
  return (
    isControlShape(value.controlShape) &&
    (value.cornerShape === undefined || isCornerShape(value.cornerShape)) &&
    isString(value.radius) &&
    isString(value.spacing) &&
    isDensity(value.density) &&
    isRadiusMode(value.radiusMode) &&
    (value.framePad === undefined || isNonNegativeCssLength(value.framePad)) &&
    (value.radiusOuterPx === undefined ||
      isBoundedNumber("radiusOuterPx", value.radiusOuterPx)) &&
    (value.radiusInnerPx === undefined ||
      isBoundedNumber("radiusInnerPx", value.radiusInnerPx)) &&
    (value.segmentedGapPx === undefined ||
      isBoundedNumber("segmentedGapPx", value.segmentedGapPx))
  )
}

const SHADOW_MODE_KEYS: ReadonlySet<string> = new Set([
  "color",
  "opacity",
  "blur",
  "spread",
  "offsetX",
  "offsetY",
])

function isShadowModeSpec(value: unknown): value is CustomShadowModeSpec {
  if (!isRecord(value)) return false
  for (const key of Object.keys(value)) {
    if (!SHADOW_MODE_KEYS.has(key)) return false
  }
  return (
    isString(value.color) &&
    isString(value.opacity) &&
    (value.blur === undefined || isString(value.blur)) &&
    (value.spread === undefined || isString(value.spread)) &&
    (value.offsetX === undefined || isString(value.offsetX)) &&
    (value.offsetY === undefined || isString(value.offsetY))
  )
}

const SHADOW_SCALE_KEYS_SET: ReadonlySet<string> = new Set([
  "blur",
  "spread",
  "offsetX",
  "offsetY",
  "light",
  "dark",
])

function isCustomShadowScale(value: unknown): value is CustomShadowScale {
  if (!isRecord(value)) return false
  for (const key of Object.keys(value)) {
    if (!SHADOW_SCALE_KEYS_SET.has(key)) return false
  }
  return (
    isString(value.blur) &&
    isString(value.spread) &&
    isString(value.offsetX) &&
    isString(value.offsetY) &&
    isShadowModeSpec(value.light) &&
    isShadowModeSpec(value.dark)
  )
}

const FINISH_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "profile",
  "fieldFill",
  "shadows",
  "material",
  "elevation",
  "darkElevation",
  "surfaceContour",
  "controlBevel",
  "specularRim",
  "lightAngle",
  "shadowTint",
  "borderWidth",
  "borderStyle",
  "borderOpacityPct",
  "elevationStrengthPct",
  "elevationDepthPx",
  "contourStrengthPct",
  "bevelDepthPct",
  "specularIntensityPct",
  "glassBlurPx",
  "lightAngleDeg",
])

function isThemeFinishDomain(value: unknown): value is ThemeFinishDomain {
  if (!isRecord(value)) return false
  for (const key of Object.keys(value)) {
    if (!FINISH_DOMAIN_KEYS.has(key)) return false
  }
  return (
    isFinish(value.profile) &&
    isFieldFill(value.fieldFill) &&
    (value.shadows === undefined || isCustomShadowScale(value.shadows)) &&
    (value.material === undefined || isMaterial(value.material)) &&
    (value.elevation === undefined || isElevation(value.elevation)) &&
    (value.darkElevation === undefined ||
      isDarkElevation(value.darkElevation)) &&
    (value.surfaceContour === undefined ||
      isSurfaceContour(value.surfaceContour)) &&
    (value.controlBevel === undefined || isControlBevel(value.controlBevel)) &&
    (value.specularRim === undefined || isSpecularRim(value.specularRim)) &&
    (value.lightAngle === undefined || isLightAngle(value.lightAngle)) &&
    (value.shadowTint === undefined || isShadowTint(value.shadowTint)) &&
    (value.borderWidth === undefined ||
      isNonNegativeCssLength(value.borderWidth)) &&
    (value.borderStyle === undefined || isBorderStyle(value.borderStyle)) &&
    (value.borderOpacityPct === undefined ||
      isBoundedNumber("borderOpacityPct", value.borderOpacityPct)) &&
    (value.elevationStrengthPct === undefined ||
      isBoundedNumber("elevationStrengthPct", value.elevationStrengthPct)) &&
    (value.elevationDepthPx === undefined ||
      isBoundedNumber("elevationDepthPx", value.elevationDepthPx)) &&
    (value.contourStrengthPct === undefined ||
      isBoundedNumber("contourStrengthPct", value.contourStrengthPct)) &&
    (value.bevelDepthPct === undefined ||
      isBoundedNumber("bevelDepthPct", value.bevelDepthPct)) &&
    (value.specularIntensityPct === undefined ||
      isBoundedNumber("specularIntensityPct", value.specularIntensityPct)) &&
    (value.glassBlurPx === undefined ||
      isBoundedNumber("glassBlurPx", value.glassBlurPx)) &&
    (value.lightAngleDeg === undefined ||
      isBoundedNumber("lightAngleDeg", value.lightAngleDeg))
  )
}

const INTERACTION_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "motion",
  "stateResponse",
  "focusRing",
])

function isThemeInteractionDomain(
  value: unknown
): value is ThemeInteractionDomain {
  if (!isRecord(value)) return false
  for (const key of Object.keys(value)) {
    if (!INTERACTION_DOMAIN_KEYS.has(key)) return false
  }
  return (
    isMotion(value.motion) &&
    (value.stateResponse === undefined ||
      isStateResponse(value.stateResponse)) &&
    (value.focusRing === undefined || isFocusRing(value.focusRing))
  )
}

type FamilyTokenPrefix = Extract<
  FamilyOverrideDescriptor,
  { kind: "attr" }
>["familyTokenPrefix"]

const FAMILY_ATTR_VALIDATORS: Readonly<
  Record<FamilyTokenPrefix, (value: unknown) => boolean>
> = {
  "cards-framing": isContainerFraming,
  "buttons-bevel": isControlBevel,
  "overlays-material": isMaterial,
}

function isModeScopedValue(value: unknown): boolean {
  if (isString(value)) return true
  if (!isRecord(value)) return false
  for (const [key, entry] of Object.entries(value)) {
    if (key !== "light" && key !== "dark") return false
    if (entry !== undefined && !isString(entry)) return false
  }
  return true
}

function isThemeFamilyOverrides(value: unknown): value is ThemeFamilyOverrides {
  if (!isRecord(value)) return false
  for (const [family, overrides] of Object.entries(value)) {
    if (overrides === undefined) continue
    if (!isComponentFamilyId(family) || !isRecord(overrides)) return false
    const schema = FAMILY_OVERRIDE_SCHEMA[
      family as ComponentFamilyId
    ] as Record<string, FamilyOverrideDescriptor | undefined>
    for (const [key, raw] of Object.entries(overrides)) {
      if (raw === undefined) continue
      if (!Object.hasOwn(schema, key)) return false
      const descriptor = schema[key]
      if (!descriptor) return false
      if (descriptor.kind === "attr") {
        if (
          !Object.hasOwn(
            FAMILY_ATTR_VALIDATORS,
            descriptor.familyTokenPrefix
          ) ||
          !FAMILY_ATTR_VALIDATORS[descriptor.familyTokenPrefix](raw)
        ) {
          return false
        }
      } else if (descriptor.modeScoped) {
        if (!isModeScopedValue(raw)) return false
      } else if (!isString(raw)) {
        return false
      }
    }
  }
  return true
}

function isThemeComponentOverrides(
  value: unknown
): value is ThemeComponentOverrides {
  if (!isRecord(value)) return false
  for (const [componentId, overrides] of Object.entries(value)) {
    if (overrides === undefined) continue
    if (!isComponentOverrideId(componentId) || !isRecord(overrides)) {
      return false
    }
    const tokens = COMPONENT_OVERRIDE_REGISTRY[
      componentId as ComponentOverrideId
    ].tokens as Record<string, ComponentOverrideTokenDescriptor | undefined>
    for (const [key, raw] of Object.entries(overrides)) {
      if (raw === undefined) continue
      if (!Object.hasOwn(tokens, key)) return false
      const descriptor = tokens[key]
      if (!descriptor) return false
      if (descriptor.modeScoped) {
        if (!isModeScopedValue(raw)) return false
      } else if (!isString(raw)) {
        return false
      }
    }
  }
  return true
}

function isAppliedMix(
  value: unknown
): value is Partial<Record<ThemeDomain, string>> {
  if (!isRecord(value)) return false
  for (const [key, entry] of Object.entries(value)) {
    if (!isThemeDomain(key)) return false
    if (entry !== undefined && !isString(entry)) return false
  }
  return true
}

function isThemeState(value: unknown): value is ThemeState {
  return (
    isRecord(value) &&
    isThemeColorDomain(value.color, true) &&
    isThemeTypographyDomain(value.typography) &&
    isThemeFramingDomain(value.framing) &&
    isThemeFinishDomain(value.finish) &&
    isThemeInteractionDomain(value.interaction) &&
    isThemeFamilyOverrides(value.familyOverrides) &&
    isThemeComponentOverrides(value.componentOverrides) &&
    (value.currentMode === "light" || value.currentMode === "dark") &&
    (value.presetId === null || isString(value.presetId)) &&
    (value.appliedMix === undefined || isAppliedMix(value.appliedMix))
  )
}

function isPresetBaseline(value: unknown): value is PresetBaseline {
  return (
    isRecord(value) &&
    isString(value.presetId) &&
    isThemeColorDomain(value.color, false) &&
    isThemeTypographyDomain(value.typography) &&
    isThemeFramingDomain(value.framing) &&
    isThemeFinishDomain(value.finish) &&
    isThemeInteractionDomain(value.interaction) &&
    isThemeFamilyOverrides(value.familyOverrides) &&
    isThemeComponentOverrides(value.componentOverrides)
  )
}

function isPersistedEditorState(value: unknown): value is PersistedEditorState {
  return (
    isRecord(value) &&
    isThemeState(value.themeState) &&
    (value.presetBaseline === undefined ||
      value.presetBaseline === null ||
      isPresetBaseline(value.presetBaseline))
  )
}

/**
 * Hydrate editor state from `persistedState` on the page's colour `mode`.
 */
export function mergeEditorState(
  persistedState: unknown,
  initialState: EditorStore,
  { mode }: { mode: ThemeMode }
): EditorStore {
  const persisted = isPersistedEditorState(persistedState)
    ? persistedState
    : undefined
  if (!persisted) {
    if (persistedState !== undefined && !isProduction()) {
      console.warn(
        "[themercn] The saved Theme is not a valid entry and was ignored: " +
          "the Themer starts on its default Preset."
      )
    }
    const themeState = { ...initialState.themeState, currentMode: mode }
    return { ...initialState, themeState, previewThemeState: null }
  }
  return {
    ...initialState,
    ...fromPersisted({
      ...persisted,
      themeState: { ...persisted.themeState, currentMode: mode },
    }),
    previewThemeState: null,
    restoredFromStorage: true,
  }
}

const EXTERNAL_PREFERENCE_VALIDATORS: {
  [K in ExternalPreferenceKey]: (
    value: unknown
  ) => value is NonNullable<PreferencesState[K]>
} = {
  toggleShortcut: isValidToggleShortcut,
}

function isExternalPreferenceKey(
  key: keyof PreferencesState
): key is ExternalPreferenceKey {
  return PREFERENCE_SCHEMA[key].kind === "host-external"
}

export function restorePreferences(
  stored: unknown,
  defaults: PreferencesState
): PreferencesState {
  const entry = isRecord(stored) ? stored : {}
  const restored: Record<string, unknown> = {}

  for (const key of PREFERENCE_KEYS) {
    const raw = entry[key]
    if (isExternalPreferenceKey(key)) {
      const validate = EXTERNAL_PREFERENCE_VALIDATORS[key]
      restored[key] = raw === null ? null : validate(raw) ? raw : defaults[key]
    } else {
      const descriptor = PREFERENCE_SCHEMA[key]
      restored[key] = descriptor.restore(raw, defaults[key] as never)
    }
  }

  return restored as unknown as PreferencesState
}
