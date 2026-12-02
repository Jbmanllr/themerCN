// Settings dialog metadata, runtime guards, and the canonical preference schema.
// Kept outside config/constants.ts so isolated entries (head-script, next)
// never bundle settings metadata, UI icons, or lookup tables.
// Imports only types/ (ADR 0003); shortcut parsing stays in utils/shortcuts.ts.

import type {
  ColorFormat,
  HistoryDebounceMs,
  HistoryLimit,
  PackageManager,
  PreferencesState,
  TailwindVersion,
  ThemerBreakpoint,
  ThemerConfig,
  ThemerLayout,
  ThemerMobileBreakpoint,
  ThemerSidebarSide,
  ThemerTheme,
  ThemerToolbarPosition,
  ThemerTriggerCorner,
} from "../types"
import {
  COLOR_SELECTOR_TABS,
  HISTORY_DEBOUNCE_OPTIONS,
  HISTORY_LIMITS,
  PACKAGE_MANAGERS,
  THEMER_BREAKPOINTS,
  THEMER_LAYOUT_IDS,
  THEMER_MOBILE_BREAKPOINTS,
  THEMER_SIDEBAR_SIDES,
  THEMER_THEMES,
  THEMER_TOOLBAR_POSITIONS,
  THEMER_TRIGGER_CORNERS,
  type ColorSelectorTab,
} from "../types/editor"
import { COLOR_FORMATS, TAILWIND_VERSIONS } from "../types/theme"

/** Builds a runtime union type guard backed by a Set for O(1) lookups. */
export function isOneOf<const T extends readonly (string | number)[]>(
  values: T
): (value: unknown) => value is T[number] {
  const allowed: ReadonlySet<unknown> = new Set(values)
  return (value: unknown): value is T[number] => allowed.has(value)
}

const isBoolean = (value: unknown): value is boolean =>
  typeof value === "boolean"

export const isString = (value: unknown): value is string =>
  typeof value === "string"

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isSectionStates = (value: unknown): value is Record<string, boolean> =>
  isRecord(value) && Object.values(value).every(isBoolean)

/**
 * Canonical Tailwind v4 minimum viewport widths (in px) for every breakpoint
 * above `xs`. Every label, range description, drawer threshold, and media query
 * derives from this table.
 */
const BREAKPOINT_MIN_PX = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  "2xl": 1536,
} as const satisfies Record<Exclude<ThemerBreakpoint, "xs">, number>

/** Ordered largest-to-smallest `(min-width)` queries for live slice detection. */
export const BREAKPOINT_MIN_QUERIES: readonly (readonly [
  Exclude<ThemerBreakpoint, "xs">,
  string,
])[] = THEMER_BREAKPOINTS.filter(
  (bp): bp is Exclude<ThemerBreakpoint, "xs"> => bp !== "xs"
)
  .reverse()
  .map((bp) => [bp, `(min-width: ${BREAKPOINT_MIN_PX[bp]}px)`] as const)

/**
 * Stock @workspace/ui Sidebar turns into a Sheet below 768 px, so sidebar
 * Themer layouts (workspace, overlay, push) cannot run below 768 px.
 */
export const SIDEBAR_MIN_DESKTOP_PX = BREAKPOINT_MIN_PX.md

export const MOBILE_BREAKPOINT_PX: Record<ThemerMobileBreakpoint, number> = {
  never: 0,
  ...BREAKPOINT_MIN_PX,
  always: Number.POSITIVE_INFINITY,
}

export const MOBILE_BREAKPOINT_LABELS: Record<ThemerMobileBreakpoint, string> =
  {
    never: "Always desktop",
    sm: `sm · ${BREAKPOINT_MIN_PX.sm} px`,
    md: `md · ${BREAKPOINT_MIN_PX.md} px`,
    lg: `lg · ${BREAKPOINT_MIN_PX.lg} px`,
    xl: `xl · ${BREAKPOINT_MIN_PX.xl} px`,
    "2xl": `2xl · ${BREAKPOINT_MIN_PX["2xl"]} px`,
    always: "Always mobile",
  }

export const MOBILE_BREAKPOINT_OPTIONS: readonly {
  value: ThemerMobileBreakpoint
  label: string
}[] = THEMER_MOBILE_BREAKPOINTS.map((value) => ({
  value,
  label: MOBILE_BREAKPOINT_LABELS[value],
}))

export const THEMER_BREAKPOINT_META: readonly {
  id: ThemerBreakpoint
  label: string
  range: string
}[] = [
  { id: "xs", label: "xs", range: `< ${BREAKPOINT_MIN_PX.sm} px` },
  {
    id: "sm",
    label: "sm",
    range: `${BREAKPOINT_MIN_PX.sm}–${BREAKPOINT_MIN_PX.md - 1} px`,
  },
  {
    id: "md",
    label: "md",
    range: `${BREAKPOINT_MIN_PX.md}–${BREAKPOINT_MIN_PX.lg - 1} px`,
  },
  {
    id: "lg",
    label: "lg",
    range: `${BREAKPOINT_MIN_PX.lg}–${BREAKPOINT_MIN_PX.xl - 1} px`,
  },
  {
    id: "xl",
    label: "xl",
    range: `${BREAKPOINT_MIN_PX.xl}–${BREAKPOINT_MIN_PX["2xl"] - 1} px`,
  },
  { id: "2xl", label: "2xl", range: `≥ ${BREAKPOINT_MIN_PX["2xl"]} px` },
]

export const TRIGGER_BREAKPOINT_PRESETS: readonly {
  id: string
  label: string
  breakpoints: readonly ThemerBreakpoint[]
}[] = [
  { id: "all", label: "All", breakpoints: THEMER_BREAKPOINTS },
  { id: "gte-sm", label: "≥ sm", breakpoints: THEMER_BREAKPOINTS.slice(1) },
  { id: "gte-md", label: "≥ md", breakpoints: THEMER_BREAKPOINTS.slice(2) },
  {
    id: "desktop",
    label: "Desktop (≥ lg)",
    breakpoints: THEMER_BREAKPOINTS.slice(3),
  },
  { id: "never", label: "Never", breakpoints: [] },
]

export const TRIGGER_CORNER_META: readonly {
  id: ThemerTriggerCorner
  label: string
}[] = [
  { id: "top-left", label: "Top left" },
  { id: "top-right", label: "Top right" },
  { id: "bottom-left", label: "Bottom left" },
  { id: "bottom-right", label: "Bottom right" },
]

export const isThemerLayout: (value: unknown) => value is ThemerLayout =
  isOneOf(THEMER_LAYOUT_IDS)
export const isThemerMobileBreakpoint: (
  value: unknown
) => value is ThemerMobileBreakpoint = isOneOf(THEMER_MOBILE_BREAKPOINTS)
export const isThemerBreakpoint: (value: unknown) => value is ThemerBreakpoint =
  isOneOf(THEMER_BREAKPOINTS)
export const isThemerTriggerCorner: (
  value: unknown
) => value is ThemerTriggerCorner = isOneOf(THEMER_TRIGGER_CORNERS)
export const isThemerSidebarSide: (
  value: unknown
) => value is ThemerSidebarSide = isOneOf(THEMER_SIDEBAR_SIDES)
export const isThemerToolbarPosition: (
  value: unknown
) => value is ThemerToolbarPosition = isOneOf(THEMER_TOOLBAR_POSITIONS)
export const isThemerTheme: (value: unknown) => value is ThemerTheme =
  isOneOf(THEMER_THEMES)

function isThemerBreakpointList(
  value: unknown
): value is readonly ThemerBreakpoint[] {
  return Array.isArray(value) && value.every(isThemerBreakpoint)
}

/** Returns unique slices in canonical `xs..2xl` order. */
export function normalizeTriggerBreakpoints(
  breakpoints: readonly ThemerBreakpoint[]
): ThemerBreakpoint[] {
  const set = new Set(breakpoints)
  return THEMER_BREAKPOINTS.filter((bp) => set.has(bp))
}

/**
 * Computes the minimal show/hide visibility transitions across `xs..2xl`
 * breakpoint slices for the floating trigger.
 */
export function getTriggerVisibilityTransitions(
  breakpoints: readonly ThemerBreakpoint[]
): Partial<Record<ThemerBreakpoint, "show" | "hide">> {
  const active = new Set(breakpoints)
  const transitions: Partial<Record<ThemerBreakpoint, "show" | "hide">> = {}
  let visible: boolean | undefined

  for (const slice of THEMER_BREAKPOINTS) {
    const shouldShow = active.has(slice)
    if (shouldShow !== visible) {
      transitions[slice] = shouldShow ? "show" : "hide"
      visible = shouldShow
    }
  }

  return transitions
}

/** Physical edge opposite to the docked sidebar (where popups/tooltips open). */
export function getOppositeSidebarSide(
  side: ThemerSidebarSide
): ThemerSidebarSide {
  return side === "right" ? "left" : "right"
}

export const DEFAULT_HISTORY_LIMIT: HistoryLimit = 30
export const DEFAULT_HISTORY_DEBOUNCE_MS: HistoryDebounceMs = 500

export const HISTORY_LIMIT_LABELS: Record<string, string> = Object.fromEntries(
  HISTORY_LIMITS.map((limit) => [String(limit), `${limit} entries`])
)

export const HISTORY_DEBOUNCE_LABELS: Record<string, string> =
  Object.fromEntries(
    HISTORY_DEBOUNCE_OPTIONS.map((ms) => [
      String(ms),
      ms === 0 ? "0 ms (every edit)" : `${ms} ms`,
    ])
  )

export const isHistoryLimit = isOneOf(HISTORY_LIMITS)
export const isHistoryDebounceMs = isOneOf(HISTORY_DEBOUNCE_OPTIONS)
export const isColorFormat: (value: unknown) => value is ColorFormat =
  isOneOf(COLOR_FORMATS)
export const isTailwindVersion: (value: unknown) => value is TailwindVersion =
  isOneOf(TAILWIND_VERSIONS)
export const isPackageManager: (value: unknown) => value is PackageManager =
  isOneOf(PACKAGE_MANAGERS)
export const isColorSelectorTab: (value: unknown) => value is ColorSelectorTab =
  isOneOf(COLOR_SELECTOR_TABS)

/** Color export formats supported by each Tailwind CSS version. */
export const COLOR_FORMATS_BY_TAILWIND: Record<
  TailwindVersion,
  readonly ColorFormat[]
> = {
  "3": ["hex", "rgb", "hsl"],
  "4": COLOR_FORMATS,
}

/**
 * `format` when Tailwind `version` supports it, else `"hsl"` (Tailwind v3
 * wraps variables in `hsl()` and has no oklch colour tokens).
 */
export function resolveColorFormatForTailwind(
  version: TailwindVersion,
  format: ColorFormat
): ColorFormat {
  return COLOR_FORMATS_BY_TAILWIND[version].includes(format) ? format : "hsl"
}

interface PlainPreferenceDescriptor<Value> {
  readonly kind: "plain"
  readonly defaultValue: Value
  readonly validate: (value: unknown) => value is Value
  readonly restore: (value: unknown, fallback: Value) => Value
}

interface HostPreferenceDescriptor<
  Resolved,
  HostKey extends keyof ThemerConfig = keyof ThemerConfig,
  Accepted = Resolved,
> {
  readonly kind: "host"
  readonly hostKey: HostKey
  readonly defaultValue: Accepted
  readonly validate: (value: unknown) => value is Accepted
  readonly normalize?: (value: Accepted) => Resolved
  readonly resolve: (userChoice: unknown, hostDefault: unknown) => Resolved
  readonly restore: (
    value: unknown,
    fallback: Resolved | null
  ) => Resolved | null
}

interface ExternalHostPreferenceDescriptor<
  HostKey extends keyof ThemerConfig = keyof ThemerConfig,
> {
  readonly kind: "host-external"
  readonly hostKey: HostKey
}

function plainPreference<Value>(
  defaultValue: Value,
  validate: (value: unknown) => value is Value
): PlainPreferenceDescriptor<Value> {
  return {
    kind: "plain",
    defaultValue,
    validate,
    restore: (value, fallback) => (validate(value) ? value : fallback),
  }
}

function hostPreference<Resolved, HostKey extends keyof ThemerConfig>(options: {
  hostKey: HostKey
  defaultValue: Resolved
  validate: (value: unknown) => value is Resolved
}): HostPreferenceDescriptor<Resolved, HostKey, Resolved>
function hostPreference<
  Resolved,
  HostKey extends keyof ThemerConfig,
  Accepted,
>(options: {
  hostKey: HostKey
  defaultValue: Accepted
  validate: (value: unknown) => value is Accepted
  normalize: (value: Accepted) => Resolved
}): HostPreferenceDescriptor<Resolved, HostKey, Accepted>
function hostPreference<
  Resolved,
  HostKey extends keyof ThemerConfig,
  Accepted = Resolved,
>(options: {
  hostKey: HostKey
  defaultValue: Accepted
  validate: (value: unknown) => value is Accepted
  normalize?: (value: Accepted) => Resolved
}): HostPreferenceDescriptor<Resolved, HostKey, Accepted> {
  const toResolved = (value: Accepted): Resolved =>
    options.normalize
      ? options.normalize(value)
      : (value as unknown as Resolved)

  return {
    kind: "host",
    hostKey: options.hostKey,
    defaultValue: options.defaultValue,
    validate: options.validate,
    normalize: options.normalize,
    resolve: (userChoice, hostDefault) => {
      if (options.validate(userChoice)) return toResolved(userChoice)
      if (options.validate(hostDefault)) return toResolved(hostDefault)
      return toResolved(options.defaultValue)
    },
    restore: (value, fallback) => {
      if (value === null) return null
      if (options.validate(value)) return toResolved(value)
      return fallback
    },
  }
}

type PreferenceSchemaEntry<K extends keyof PreferencesState> =
  K extends "toggleShortcut"
    ? ExternalHostPreferenceDescriptor<"shortcut">
    : null extends PreferencesState[K]
      ? HostPreferenceDescriptor<
          NonNullable<PreferencesState[K]>,
          keyof ThemerConfig,
          NonNullable<PreferencesState[K]> extends readonly (infer Item)[]
            ? readonly Item[]
            : NonNullable<PreferencesState[K]>
        >
      : PlainPreferenceDescriptor<PreferencesState[K]>

/**
 * Single declarative schema for every key of `PreferencesState`: initial
 * defaults, storage validators, optional normalizers, and Host `ThemerConfig`
 * fallback keys. Drives initial store state, persisted-state restoration,
 * `resolveSetting`, and `useThemerSetting`.
 */
export const PREFERENCE_SCHEMA = {
  colorFormat: plainPreference<ColorFormat>("oklch", isColorFormat),
  tailwindVersion: plainPreference<TailwindVersion>("4", isTailwindVersion),
  packageManager: plainPreference<PackageManager>("pnpm", isPackageManager),
  showContrastWarnings: plainPreference(true, isBoolean),
  // Any id: one that names no tab falls back to the first tab at render.
  previewTab: plainPreference("cards", isString),
  sidebarCollapsed: plainPreference(false, isBoolean),
  layout: hostPreference<ThemerLayout, "layout">({
    hostKey: "layout",
    defaultValue: "toolbar",
    validate: isThemerLayout,
  }),
  mobileBreakpoint: hostPreference<ThemerMobileBreakpoint, "mobileBreakpoint">({
    hostKey: "mobileBreakpoint",
    defaultValue: "md",
    validate: isThemerMobileBreakpoint,
  }),
  triggerBreakpoints: hostPreference<
    ThemerBreakpoint[],
    "triggerBreakpoints",
    readonly ThemerBreakpoint[]
  >({
    hostKey: "triggerBreakpoints",
    defaultValue: THEMER_BREAKPOINTS,
    validate: isThemerBreakpointList,
    normalize: normalizeTriggerBreakpoints,
  }),
  triggerCorner: hostPreference<ThemerTriggerCorner, "triggerCorner">({
    hostKey: "triggerCorner",
    defaultValue: "bottom-right",
    validate: isThemerTriggerCorner,
  }),
  sidebarSide: hostPreference<ThemerSidebarSide, "sidebarSide">({
    hostKey: "sidebarSide",
    defaultValue: "left",
    validate: isThemerSidebarSide,
  }),
  toolbarPosition: hostPreference<ThemerToolbarPosition, "toolbarPosition">({
    hostKey: "toolbarPosition",
    defaultValue: "top",
    validate: isThemerToolbarPosition,
  }),
  themerTheme: hostPreference<ThemerTheme, "themerTheme">({
    hostKey: "themerTheme",
    defaultValue: "default",
    validate: isThemerTheme,
  }),
  mobileDrawerModal: plainPreference(false, isBoolean),
  reopenOnLoad: plainPreference(false, isBoolean),
  lastOpen: plainPreference(false, isBoolean),
  themeTransitions: plainPreference(true, isBoolean),
  historyLimit: plainPreference<HistoryLimit>(
    DEFAULT_HISTORY_LIMIT,
    isHistoryLimit
  ),
  historyDebounceMs: plainPreference<HistoryDebounceMs>(
    DEFAULT_HISTORY_DEBOUNCE_MS,
    isHistoryDebounceMs
  ),
  shortcutsEnabled: plainPreference(true, isBoolean),
  // Shortcut parsing/validation lives in utils/shortcuts.ts (ADR 0003).
  toggleShortcut: { kind: "host-external", hostKey: "shortcut" } as const,
  themeOverrideEnabled: plainPreference(true, isBoolean),
  sidebarColorSync: plainPreference(false, isBoolean),
  colorSelectorTab: plainPreference<ColorSelectorTab>(
    "list",
    isColorSelectorTab
  ),
  sectionStates: plainPreference<Record<string, boolean>>({}, isSectionStates),
} satisfies { [K in keyof PreferencesState]: PreferenceSchemaEntry<K> }

export const PREFERENCE_KEYS = Object.keys(
  PREFERENCE_SCHEMA
) as readonly (keyof PreferencesState)[]

export type HostSettingKey = {
  [
    K in keyof typeof PREFERENCE_SCHEMA
  ]: (typeof PREFERENCE_SCHEMA)[K]["kind"] extends "host" ? K : never
}[keyof typeof PREFERENCE_SCHEMA]

export type HostSettingValue<K extends HostSettingKey> = NonNullable<
  PreferencesState[K]
>

export type ExternalPreferenceKey = {
  [
    K in keyof typeof PREFERENCE_SCHEMA
  ]: (typeof PREFERENCE_SCHEMA)[K]["kind"] extends "host-external" ? K : never
}[keyof typeof PREFERENCE_SCHEMA]

/**
 * Resolves a Host-overridable preference: valid user override over valid Host
 * default over the library fallback, applying any normalizer.
 */
export function resolveSetting<K extends HostSettingKey>(
  key: K,
  userChoice: unknown,
  hostDefault: unknown
): HostSettingValue<K> {
  return PREFERENCE_SCHEMA[key].resolve(
    userChoice,
    hostDefault
  ) as HostSettingValue<K>
}

/** Derives a fresh initial `PreferencesState` from `PREFERENCE_SCHEMA`. */
export function createInitialPreferences(): PreferencesState {
  const initial: Record<string, unknown> = {}
  for (const key of PREFERENCE_KEYS) {
    const descriptor = PREFERENCE_SCHEMA[key]
    if (descriptor.kind === "plain") {
      initial[key] = isRecord(descriptor.defaultValue)
        ? { ...descriptor.defaultValue }
        : descriptor.defaultValue
    } else {
      initial[key] = null
    }
  }
  return initial as unknown as PreferencesState
}
