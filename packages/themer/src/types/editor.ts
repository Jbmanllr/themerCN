// State and action shapes of the editor, preferences and Themer UI stores in
// src/stores/, and ThemerLayout, the Themer layout the preferences and the
// Themer UI state hold (public: it is also the value of `ThemerProps.layout`).
// Imports only ./design-axes, ./families, ./guardrails, ./theme; ./index
// re-exports this file. Behaviour rules (undo batching, persistence versions,
// what resets on close) are written in the store files.

import type {
  AccentChroma,
  ApplyScope,
  ContainerFraming,
  ContrastLevel,
  FrameCap,
  FrameEnvelope,
  NeutralTint,
  RegionPolarity,
  ThemeDomain,
  TypographyPairing,
} from "./design-axes"
import type {
  ComponentFamilyId,
  ComponentOverrideId,
  ComponentOverrideKey,
  ComponentOverrideValue,
  FamilyOverrideKey,
  FamilyOverrideValue,
  ThemeComponentOverrides,
  ThemeFamilyOverrides,
} from "./slot-registry"
import type { A11ySimulatorKey, A11ySimulatorsState } from "./guardrails"
import type {
  ColorFormat,
  ColorTransformCheckpoint,
  CssExportMode,
  FontSlotKey,
  HSLAdjustments,
  PartialThemeColorDomain,
  PartialThemeFinishDomain,
  PartialThemeFramingDomain,
  PartialThemeInteractionDomain,
  PartialThemeTypographyDomain,
  ThemeComparable,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeMode,
  ThemeShadowKey,
  ThemeState,
  ThemeTypographyDomain,
} from "./theme"

export const THEMER_LAYOUT_IDS = [
  "workspace",
  "overlay",
  "push",
  "toolbar",
] as const

/**
 * How the Themer UI is arranged on screen while it is open: the value of
 * `ThemerProps.layout`.
 * - `"workspace"`: covers the whole page, the sidebar beside the Preview.
 * - `"overlay"`: the sidebar floats over the Host app's real page, which
 *   stays usable beside it.
 * - `"push"`: the sidebar sits beside the Host app's real page and shifts it
 *   aside (`margin-left`/`--themer-inset-left` when left-docked,
 *   `margin-right`/`--themer-inset-right` when right-docked, on `<html>`).
 * - `"toolbar"`: no sidebar; every control sits in a bar at the top or bottom
 *   (`toolbarPosition`) of the Host app's real page, each group of controls in
 *   its own popup.
 */
export type ThemerLayout = (typeof THEMER_LAYOUT_IDS)[number]

/**
 * Viewport threshold presets below which the Themer UI switches to the mobile
 * drawer: the one list its union, Settings control, and stored-state guard
 * share.
 */
export const THEMER_MOBILE_BREAKPOINTS = [
  "never",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
  "always",
] as const

/**
 * Named Tailwind-aligned breakpoint below which the Themer UI switches to the
 * mobile drawer (`ThemerProps.mobileBreakpoint`):
 * - `"never"`: always desktop (`Toolbar` works at any width; sidebar layouts
 *   enforce a 768 px floor).
 * - `"sm"`: 640 px (`Toolbar` stays desktop down to 640 px; sidebar layouts
 *   enforce a 768 px floor).
 * - `"md"`: 768 px (default).
 * - `"lg"`: 1024 px.
 * - `"xl"`: 1280 px.
 * - `"2xl"`: 1536 px.
 * - `"always"`: always mobile drawer regardless of viewport width.
 */
export type ThemerMobileBreakpoint = (typeof THEMER_MOBILE_BREAKPOINTS)[number]

/**
 * Tailwind-aligned viewport width slices for floating trigger visibility:
 * `xs` (<640 px), `sm` (640–767 px), `md` (768–1023 px), `lg` (1024–1279 px),
 * `xl` (1280–1535 px), `2xl` (≥1536 px).
 */
export const THEMER_BREAKPOINTS = ["xs", "sm", "md", "lg", "xl", "2xl"] as const

/**
 * One Tailwind viewport width slice used in `ThemerProps.triggerBreakpoints`.
 */
export type ThemerBreakpoint = (typeof THEMER_BREAKPOINTS)[number]

/**
 * Physical screen corners where the floating trigger button can sit at a
 * 16 px inset (`ThemerProps.triggerCorner`).
 */
export const THEMER_TRIGGER_CORNERS = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const

/** Physical corner position of the floating trigger (`ThemerProps.triggerCorner`). */
export type ThemerTriggerCorner = (typeof THEMER_TRIGGER_CORNERS)[number]

/** Physical docking sides for sidebar Themer layouts (`ThemerProps.sidebarSide`). */
export const THEMER_SIDEBAR_SIDES = ["left", "right"] as const

/** Physical side where sidebar Themer layouts dock (`ThemerProps.sidebarSide`). */
export type ThemerSidebarSide = (typeof THEMER_SIDEBAR_SIDES)[number]

/** Viewport edges where Toolbar can anchor (`ThemerProps.toolbarPosition`). */
export const THEMER_TOOLBAR_POSITIONS = ["top", "bottom"] as const

/** Viewport edge where the Toolbar layout anchors (`ThemerProps.toolbarPosition`). */
export type ThemerToolbarPosition = (typeof THEMER_TOOLBAR_POSITIONS)[number]

/**
 * Appearance modes for the Themer UI itself (`ThemerProps.themerTheme`):
 * - `"default"`: keeps the Themer UI in its default neutral light/dark theme,
 *   isolated from the active Theme being edited.
 * - `"active"`: styles the Themer UI with the active Theme being edited.
 */
export const THEMER_THEMES = ["default", "active"] as const

/** Appearance of the Themer UI itself (`ThemerProps.themerTheme`). */
export type ThemerTheme = (typeof THEMER_THEMES)[number]

/** Allowed maximum undo history entry counts. */
export const HISTORY_LIMITS = [10, 30, 50, 100, 200] as const

export type HistoryLimit = (typeof HISTORY_LIMITS)[number]

/** Allowed undo batching windows in milliseconds (`0` disables batching). */
export const HISTORY_DEBOUNCE_OPTIONS = [0, 250, 500, 1000, 1500, 2000] as const

export type HistoryDebounceMs = (typeof HISTORY_DEBOUNCE_OPTIONS)[number]

/**
 * The package managers the Code dialog writes commands for, in menu order:
 * the one list its union, the menu and the stored preference's check share.
 */
export const PACKAGE_MANAGERS = ["pnpm", "npm", "yarn", "bun"] as const

export type PackageManager = (typeof PACKAGE_MANAGERS)[number]

/** The views of the Tailwind colour selector popover: the one list. */
export const COLOR_SELECTOR_TABS = ["list", "palette"] as const

export type ColorSelectorTab = (typeof COLOR_SELECTOR_TABS)[number]

export interface HistoryEntry {
  /** The complete 5-domain Theme (including any conditional `color.checkpoint`) BEFORE the change. */
  state: ThemeState
  /** The `presetBaseline` paired with `state` so `undo`/`redo` restore untouched-Preset tracking accurately. */
  presetBaseline: PresetBaseline | null
  /** `Date.now()` when recorded; `setThemeState` batches against the last non-atomic entry. */
  timestamp: number
  /** When true, recorded by an atomic action and never coalesced by a subsequent debounced edit. */
  atomic?: boolean
}

/**
 * The Preset's resolved 5-domain snapshot as it was when the Preset was last
 * put on the Theme. `refreshUntouchedPreset` compares the Theme with it so
 * only an untouched Theme follows Host Preset source updates.
 */
export interface PresetBaseline extends ThemeComparable {
  presetId: string
}

export interface EditorStoreState {
  themeState: ThemeState
  /**
   * Transient, non-persisted live preview Theme rendered in place of
   * `themeState` while hovering/keyboard-focusing a Preset, Color Palette, or
   * Guardrails Harmonize preview. Strictly excluded from persistence and undo
   * history; automatically cleared on any real Theme commit or editor close.
   */
  previewThemeState: ThemeState | null
  /**
   * What `refreshUntouchedPreset` compares the Theme with; null on a store
   * without an anchored Preset baseline. Persisted.
   */
  presetBaseline: PresetBaseline | null
  /** Undo stack, oldest first. Not persisted. */
  history: HistoryEntry[]
  /** Redo stack, next redo first; a recorded edit empties it. Not persisted. */
  future: HistoryEntry[]
  /**
   * True when the state was restored from localStorage at start-up. Not
   * persisted; `adoptDefaultPreset` only acts on a fresh store.
   */
  restoredFromStorage: boolean
}

export type SetThemeStateArg = ThemeState | ((prev: ThemeState) => ThemeState)

/** Reversible OKLCH colour transform axis key inside `ThemeColorDomain`. */
export type ColorTransformAxis =
  "neutralTint" | "contrastLevel" | "accentChroma"

/** Sparse 5-domain theme payload parsed from imported CSS, Share Codes, `registry-item.json`, or W3C DTCG JSON. */
export interface ImportedThemePayload {
  color?: PartialThemeColorDomain & {
    hslAdjustments?: HSLAdjustments
    checkpoint?: ColorTransformCheckpoint
  }
  typography?: PartialThemeTypographyDomain
  framing?: PartialThemeFramingDomain
  finish?: PartialThemeFinishDomain
  interaction?: PartialThemeInteractionDomain
  familyOverrides?: {
    [F in ComponentFamilyId]?: ThemeFamilyOverrides[F] | undefined
  }
  componentOverrides?: {
    [C in ComponentOverrideId]?: ThemeComponentOverrides[C] | undefined
  }
  presetId?: string | null
  appliedMix?: Partial<Record<ThemeDomain, string>>
}

export interface ImportThemeStylesOptions {
  /**
   * Start from the neutral built-in `"default"` baseline instead of the current
   * state so keys the import omits are reset without leaking Host defaultPreset pins.
   */
  replace?: boolean
}

/**
 * Atomic patch applied in a single non-debounced undo step by
 * `applyHarmonizePatch` (used by Guardrails Auto-Fix and Harmonize).
 */
export interface HarmonizePatch {
  color?: PartialThemeColorDomain & { hslAdjustments?: HSLAdjustments }
  typography?: Partial<ThemeTypographyDomain>
  framing?: Partial<ThemeFramingDomain>
  finish?: Partial<ThemeFinishDomain>
  interaction?: Partial<ThemeInteractionDomain>
  familyOverrides?: {
    [F in ComponentFamilyId]?: ThemeFamilyOverrides[F] | undefined
  }
  componentOverrides?: {
    [C in ComponentOverrideId]?: ThemeComponentOverrides[C] | undefined
  }
}

/** One human-readable before -> after entry inside a Guardrails Harmonize preview. */
export interface HarmonizeDiffItem {
  /** Human-readable token or surface-physics label. */
  readonly label: string
  /** Effective value prior to Harmonize. */
  readonly before: string
  /** Proposed value after Harmonize. */
  readonly after: string
}

/**
 * Preview payload for Guardrails Harmonize: renders `previewState` ephemerally
 * through `EditorStore.setPreviewThemeState` (zero history, zero storage) until
 * committed via `applyHarmonizePatch(patch)` in one Undo step.
 */
export interface GuardrailsHarmonizePreview {
  /** Atomic patch applied on `Commit Harmonize (1 undo)`. */
  readonly patch: HarmonizePatch
  /** Proposed ThemeState rendered ephemerally on the canvas via `previewThemeState`. */
  readonly previewState: ThemeState
  /** Explicit before -> after change summary shown in the Guardrails dialog. */
  readonly diffs: readonly HarmonizeDiffItem[]
  /** Visual Weight Budget `W` prior to Harmonize. */
  readonly weightBefore: number
  /** Visual Weight Budget `W` after Harmonize. */
  readonly weightAfter: number
}

interface EditorStoreActions {
  /**
   * Update theme state with undo tracking (supports functional updates).
   * Edits within `historyDebounceMs` (default 500 ms; 0 records every edit)
   * share one entry; a mode-only change records nothing. Always clears
   * `previewThemeState`.
   */
  setThemeState: (stateOrUpdater: SetThemeStateArg) => void
  /**
   * Set or clear the transient non-persisted live preview Theme (zero
   * stringifies, zero storage writes, zero store deep compares, zero history).
   */
  setPreviewThemeState: (next: ThemeState | null) => void
  /**
   * Apply a registered Preset using the composable domain-mask `scope`
   * (default `APPLY_SCOPE_FULL`). Full apply replaces all 5 domains and
   * overrides, anchors `presetId`, and clears `appliedMix`. Partial apply
   * replaces only unlocked domains, preserves locked domains & overrides,
   * keeps `presetId` anchored, and tracks/collapses `appliedMix`. One
   * non-debounced undo entry.
   */
  applyThemePreset: (presetId: string, scope?: ApplyScope) => void
  /**
   * Apply a registered Color Palette from the 53-entry built-in (or Host)
   * catalog independently of Typography, Framing, Finish, and Interaction.
   * One non-debounced undo entry.
   */
  applyColorPalette: (paletteId: string) => void
  /**
   * Derive `primary`, WCAG AA (`>= 4.5:1`) `primary-foreground`, `ring`, and
   * (when `regionPolarity !== "synced-sidebar"`) `sidebar-primary`,
   * `sidebar-primary-foreground`, and `sidebar-ring` across light and dark from
   * one OKLCH seed colour in a single undo step without mutating neutrals
   * (unless `neutralTint === "auto"`), `destructive`, or charts.
   */
  applyBrandAccent: (seedColor: string) => void
  /**
   * Update one colour token in `mode` (default `currentMode`). Respects the
   * conditional `color.checkpoint` preservation/baking contract and auto-unbinds
   * `synced-sidebar` atomically in one undo step when editing a sidebar role.
   */
  updateColor: (key: string, value: string, mode?: ThemeMode) => void
  /**
   * Materialize all 8 read-only synced sidebar colour aliases into authored
   * `color.light`/`color.dark`, switch `regionPolarity` to `"matched"`, and
   * optionally apply an edit in one undo step.
   */
  unbindSyncedSidebar: (edit?: {
    key: string
    value: string
    mode?: ThemeMode
  }) => void
  /**
   * Update one reversible OKLCH colour transform (`neutralTint`,
   * `contrastLevel`, or `accentChroma`) deterministically from the in-domain
   * `color.checkpoint` (omitting `checkpoint` when all transforms return to
   * baseline).
   */
  setColorTransform: <K extends ColorTransformAxis>(
    axis: K,
    value: K extends "neutralTint"
      ? NeutralTint
      : K extends "contrastLevel"
        ? ContrastLevel
        : AccentChroma
  ) => void
  /**
   * Update `color.regionPolarity` without ever mutating authored sidebar
   * colour values.
   */
  setRegionPolarity: (polarity: RegionPolarity) => void
  /**
   * Set HSL adjustments: recomputed deterministically from `color.checkpoint`
   * (captured inside `ThemeState.color` when leaving baseline, omitted on
   * return to neutral). Batches into undo history.
   */
  setHslAdjustments: (adjustments: HSLAdjustments) => void
  /** Switch curated Typography pairing, updating font stacks and clearing sparse `darkFonts`. */
  setTypographyPairing: (pairing: TypographyPairing) => void
  /** Update one font stack slot (`mode` `"dark"` writes sparse `darkFonts`; `"light"` updates shared `fonts`). */
  updateFontSlot: (slot: FontSlotKey, value: string, mode?: ThemeMode) => void
  /** Remove a sparse dark-mode font override so dark inherits light `fonts[slot]`. */
  clearDarkFontSlot: (slot: FontSlotKey) => void
  /** Update Typography domain fields/pins (passing `undefined` clears an Explicit Pin). */
  updateTypography: (patch: Partial<ThemeTypographyDomain>) => void
  /** Switch Meso Container Framing envelope with compatible-cap coercion. */
  setFrameEnvelope: (envelope: FrameEnvelope) => void
  /** Update header or footer FrameCap (coerced if incompatible with active envelope). */
  setFrameCap: (position: "header" | "footer", cap: FrameCap) => void
  /** Apply one of the 8 canonical 1-click Container Framing recipes. */
  setFrameRecipe: (recipe: ContainerFraming) => void
  /** Update Framing & Geometry domain fields/pins (passing `undefined` clears an Explicit Pin). */
  updateFraming: (patch: Partial<ThemeFramingDomain>) => void
  /** Update Finish & Depth domain fields/pins (passing `undefined` clears an Explicit Pin). */
  updateFinish: (patch: Partial<ThemeFinishDomain>) => void
  /** Update one custom shadow parameter (`shadow-color` / `shadow-opacity` per mode; lengths shared or per-mode override). */
  updateShadowParam: (
    key: ThemeShadowKey,
    value: string,
    mode?: ThemeMode
  ) => void
  /** Clear custom shadow scale override (`finish.shadows` omitted). */
  clearCustomShadows: () => void
  /**
   * Sync mode-divergent shadow geometry keys (`blur`, `spread`, `offsetX`,
   * `offsetY`) from the active Color mode across both light and dark modes in
   * one non-debounced undo entry.
   */
  syncShadowGeometryModes: () => void
  /** Update Motion & Interaction domain fields/pins (passing `undefined` clears an Explicit Pin). */
  updateInteraction: (patch: Partial<ThemeInteractionDomain>) => void
  /**
   * Reset all Explicit Pins back to `undefined` (recipe defaults) across one
   * domain, a list of domains, or the entire Theme in a single non-debounced
   * undo entry.
   */
  resetRecipeDefaults: (domain?: ThemeDomain | readonly ThemeDomain[]) => void
  /**
   * Reset to the anchored Preset's resolved 5-domain state (or the Host's
   * default Preset when stale/null), clearing `appliedMix` in a single
   * non-debounced undo entry (never wiping undo history).
   */
  resetToCurrentPreset: () => void
  /** Undo last change (restoring any in-domain `color.checkpoint`). */
  undo: () => void
  /** Redo last undone change (restoring any in-domain `color.checkpoint`). */
  redo: () => void
  setCurrentMode: (mode: ThemeMode) => void
  /**
   * Apply a structured 5-domain payload parsed from imported CSS, Share Code,
   * or `registry-item.json`: one undo entry.
   */
  importThemeStyles: (
    payload: ImportedThemePayload,
    options?: ImportThemeStylesOptions
  ) => void
  /**
   * Replace the active Theme atomically with a complete decoded snapshot
   * (preserving `currentMode` and omitting absent optional fields cleanly):
   * one non-debounced undo entry.
   */
  applyThemeSnapshot: (nextState: ThemeState) => void
  /**
   * Start a fresh store (nothing restored from storage, nothing edited) on
   * the Host app's default preset, without an undo entry. No-op otherwise.
   */
  adoptDefaultPreset: (presetId: string) => void
  /**
   * Make an untouched preset follow its source when Host Preset tokens change,
   * without adding an undo entry.
   */
  refreshUntouchedPreset: () => void
  /** Set maximum undo history depth and trim in-memory history immediately. */
  setHistoryLimit: (limit: HistoryLimit) => void
  /**
   * Reset the Theme to the Host app's default Preset and clear undo/redo
   * history (used by "Reset all Themer data" before clearing persisted storage).
   */
  resetAllData: () => void
  /**
   * Set one scoped override property on a Component Family (passing `undefined`
   * clears that property and prunes an empty family object).
   */
  setFamilyOverride: <
    F extends ComponentFamilyId,
    K extends FamilyOverrideKey<F>,
  >(
    family: F,
    key: K,
    value: FamilyOverrideValue<F, K>
  ) => void
  /** Clear one property from a Component Family, pruning empty family objects. */
  resetFamilyOverride: <
    F extends ComponentFamilyId,
    K extends FamilyOverrideKey<F>,
  >(
    family: F,
    key: K
  ) => void
  /** Clear every scoped override on one Component Family. */
  resetFamilyOverrides: (family: ComponentFamilyId) => void
  /**
   * Clear every curated Tier 3 Component Override belonging to `family` in a
   * single non-debounced undo entry without touching Tier 2 family defaults.
   */
  resetFamilyChildOverrides: (family: ComponentFamilyId) => void
  /** Clear every scoped override across all Component Families. */
  resetAllFamilyOverrides: () => void
  /**
   * Clear every Tier 2 Component Family and Tier 3 Component Override
   * atomically in a single non-debounced undo entry.
   */
  resetAllScopeOverrides: () => void
  /**
   * Set one scoped continuous override property on a curated Tier 3 primitive
   * (passing `undefined` clears that property and prunes an empty object).
   */
  setComponentOverride: <
    C extends ComponentOverrideId,
    K extends ComponentOverrideKey<C>,
  >(
    component: C,
    key: K,
    value: ComponentOverrideValue<C, K>
  ) => void
  /** Clear one property from a curated Tier 3 primitive, pruning empty objects. */
  resetComponentOverride: <
    C extends ComponentOverrideId,
    K extends ComponentOverrideKey<C>,
  >(
    component: C,
    key: K
  ) => void
  /** Clear every scoped override on one curated Tier 3 primitive. */
  resetComponentOverrides: (component: ComponentOverrideId) => void
  /** Clear every scoped override across all curated Tier 3 primitives. */
  resetAllComponentOverrides: () => void
  /** Commit a multi-domain Harmonize or Auto-Fix patch atomically in one undo entry. */
  applyHarmonizePatch: (patch: HarmonizePatch) => void
}

export type EditorStore = EditorStoreState & EditorStoreActions

export interface PreferencesState {
  /** Preferred color format for display */
  colorFormat: ColorFormat
  /** Preferred `globals.css` export mode (`"full"` or `"minimal"` diff). */
  cssExportMode: CssExportMode
  /** Package manager for registry commands */
  packageManager: PackageManager
  showContrastWarnings: boolean
  /**
   * Id of the last selected preview tab, built-in or host. An id that no
   * longer exists falls back to the first tab at render.
   */
  previewTab: string
  /** Sidebar collapsed state, shared by every sidebar Themer layout */
  sidebarCollapsed: boolean
  /**
   * The Themer layout the user switched to; null follows the Host's
   * `layout` prop. Set through `setThemerLayout`, which turns inspector off.
   */
  layout: ThemerLayout | null
  /** Breakpoint below which the Themer switches to the mobile drawer; null follows Host prop. */
  mobileBreakpoint: ThemerMobileBreakpoint | null
  /** Viewport slices where the floating trigger button is shown; null follows Host prop. */
  triggerBreakpoints: ThemerBreakpoint[] | null
  /** Physical corner where the floating trigger button sits; null follows Host prop. */
  triggerCorner: ThemerTriggerCorner | null
  /** Physical docking edge for sidebar Themer layouts; null follows Host prop. */
  sidebarSide: ThemerSidebarSide | null
  /** Viewport edge for the Toolbar layout; null follows Host prop. */
  toolbarPosition: ThemerToolbarPosition | null
  /** Whether the Themer UI uses its own neutral theme or active Theme; null follows Host prop. */
  themerTheme: ThemerTheme | null
  /** Whether the mobile drawer is modal. */
  mobileDrawerModal: boolean
  /** Whether the Themer automatically reopens on page reload when left open. */
  reopenOnLoad: boolean
  /** Recorded open state for `reopenOnLoad`. */
  lastOpen: boolean
  /** Whether switching light/dark uses the circular View Transition reveal. */
  themeTransitions: boolean
  /** Maximum in-memory undo history entries kept by the editor store. */
  historyLimit: HistoryLimit
  /** Undo batching window in milliseconds (`0` records every edit separately). */
  historyDebounceMs: HistoryDebounceMs
  /** Whether global Themer keyboard shortcuts are active. */
  shortcutsEnabled: boolean
  /** User-customized open/close toggle shortcut string; null follows Host prop. */
  toggleShortcut: string | null
  /** Whether the editor theme overrides the host application's production theme. */
  themeOverrideEnabled: boolean
  /** Last view of the Tailwind colour selector popover. */
  colorSelectorTab: ColorSelectorTab
  /** Open state of each editor ControlSection, by section id. */
  sectionStates: Record<string, boolean>
}

interface PreferencesActions {
  setColorFormat: (format: PreferencesState["colorFormat"]) => void
  setCssExportMode: (mode: CssExportMode) => void
  setPackageManager: (packageManager: PackageManager) => void
  setShowContrastWarnings: (show: boolean) => void
  setPreviewTab: (tab: string) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  setMobileBreakpoint: (breakpoint: ThemerMobileBreakpoint) => void
  setTriggerBreakpoints: (breakpoints: ThemerBreakpoint[]) => void
  setTriggerCorner: (corner: ThemerTriggerCorner) => void
  setSidebarSide: (side: ThemerSidebarSide) => void
  setToolbarPosition: (position: ThemerToolbarPosition) => void
  setThemerTheme: (theme: ThemerTheme) => void
  setMobileDrawerModal: (modal: boolean) => void
  setThemeTransitions: (enabled: boolean) => void
  setHistoryDebounceMs: (ms: HistoryDebounceMs) => void
  setShortcutsEnabled: (enabled: boolean) => void
  setToggleShortcut: (shortcut: string | null) => void
  /** Reset all preference fields to their initial defaults (restoring Host props). */
  resetPreferences: () => void
  setThemeOverrideEnabled: (enabled: boolean) => void
  setColorSelectorTab: (tab: PreferencesState["colorSelectorTab"]) => void
  setSectionOpen: (id: string, open: boolean) => void
}

export type PreferencesStore = PreferencesState & PreferencesActions

/** One of the 4 panels in the Themer UI (`Colors`, `Framing`, `Finish & Depth`, `Type & Motion`). */
export type ThemerPanel = "colors" | "framing" | "finish" | "type"

/** The dialogs the Themer's actions open (one at a time). */
export type ThemerDialog = "code" | "importCss" | "guardrails" | "settings"

/** Allowed tabs inside the 3-tab Guardrails dialog. */
export const GUARDRAILS_TABS = ["contrast", "physics", "simulators"] as const

/** Active tab inside the 3-tab Guardrails dialog (`Contrast`, `Physics & W`, `OS Simulators`). */
export type GuardrailsTab = (typeof GUARDRAILS_TABS)[number]

/** Ephemeral Inspector-sampled rendered telemetry displayed inside the 320px Scope Drawer (strictly separated from configured tokens). */
export interface InspectorSampledTelemetry {
  /** Matched `data-slot` or `data-frame` identifier sampled at element pick. */
  readonly slot: string
  /** Sampled CSS property name (e.g. `"border-radius"`). */
  readonly property: string
  /** Computed rendered value captured once at element pick (e.g. `"12px"`). */
  readonly renderedValue: string
}

/** Active scope inside the 320px Contextual Scope Drawer: `"all"` for Tier 2 family defaults or a curated Tier 3 component ID. */
export type DrawerScopeTarget = "all" | ComponentOverrideId

/** Optional scope and Inspector telemetry passed when opening or focusing the 320px Contextual Scope Drawer. */
export interface ScopeDrawerOpenOptions {
  /** Target Tier 2 (`"all"`) or curated Tier 3 component scope. Defaults to `"all"`. */
  readonly scope?: DrawerScopeTarget
  /** Ephemeral rendered telemetry populated strictly on Inspector jump. */
  readonly sampled?: InspectorSampledTelemetry | null
}

/** Pending imperative jump to a Component Family's Contextual Drawer. */
export interface FamilyFocusRequest {
  /** Component Family targeted by the jump. */
  readonly family: ComponentFamilyId
  /** Target Tier 2 (`"all"`) or curated Tier 3 component scope within `family`. */
  readonly scope: DrawerScopeTarget
  /** Monotonic sequence counter so repeated jumps to the same family still fire. */
  readonly seq: number
}

interface ThemerUIState {
  isOpen: boolean
  /** Active Global panel tab; resets to `"colors"` on `close()`. */
  activePanel: ThemerPanel
  /**
   * Composable commit-time domain-mask scope governing Preset clicks, Enter,
   * Shuffle, and closed-popover cycling. Always a non-empty subset of the five
   * Theme domains; resets to `APPLY_SCOPE_FULL` on `close()`.
   */
  applyScope: ApplyScope
  /** Active Component Family open in the Contextual Drawer (`null` = Global panels). */
  activeFamilyDrawer: ComponentFamilyId | null
  /** Active scope inside the 320px Contextual Scope Drawer (`"all"` or a curated Tier 3 component ID). */
  activeComponentScope: DrawerScopeTarget
  /** Ephemeral rendered telemetry populated strictly on Inspector jump; cleared on scope/family switch or close. */
  inspectorSampled: InspectorSampledTelemetry | null
  /** Whether the 10-family browser list is open inside the Contextual Drawer. */
  familyBrowserOpen: boolean
  /** Pending imperative jump to a Component Family (`requestFamilyFocus`). */
  familyFocusRequest: FamilyFocusRequest | null
  /** Active tab inside `<GuardrailsDialog />`; resets to `"contrast"` on `close()`. */
  guardrailsTab: GuardrailsTab
  /** The Themer layout the inspector was turned on in, or null when off. */
  inspectorLayout: ThemerLayout | null
  /** Fullscreen preview layout flag (see utils/fullscreen.ts). */
  fullscreenPreview: boolean
  /** The open action dialog, whichever surface opened it. */
  dialog: ThemerDialog | null
  /** Token name of the colour picker currently highlighted after a `focusColor` jump. */
  highlightTarget: string | null
  /** Colour list search query; kept across panel switches, reset on close. */
  colorSearch: string
  /** The token a `focusColor` jump is opening, until its picker is highlighted or cancelled. */
  focusRequest: string | null
  /** Transient OS accessibility simulator toggles. Never persisted; auto-resets on `close()`. */
  a11ySimulators: A11ySimulatorsState
}

interface ThemerUIActions {
  open: () => void
  close: () => void
  toggle: () => void
  setActivePanel: (panel: ThemerPanel) => void
  /** Set the session-only composable `applyScope` (empty lists are ignored). */
  setApplyScope: (scope: ApplyScope) => void
  /** Toggle one domain in `applyScope`, enforcing the non-empty invariant. */
  toggleApplyDomain: (domain: ThemeDomain) => void
  /** Open the Contextual Drawer directly on one Component Family (optionally scoped to a curated Tier 3 component). */
  openFamilyDrawer: (
    family: ComponentFamilyId,
    options?: ScopeDrawerOpenOptions
  ) => void
  /** Switch the active scope inside the open Contextual Scope Drawer (`"all"` or a curated Tier 3 component ID). */
  setActiveComponentScope: (scope: DrawerScopeTarget) => void
  /** Close the Contextual Drawer and return to the active Global panel. */
  closeFamilyDrawer: () => void
  /** Open the 10-family Contextual Drawer directory ("Browse 10"). */
  openFamilyBrowser: () => void
  /** Close the 10-family Contextual Drawer directory. */
  closeFamilyBrowser: () => void
  /** Jump directly to a Component Family (or curated Tier 3 component scope) inside the Contextual Drawer from any surface. */
  requestFamilyFocus: (
    family: ComponentFamilyId,
    options?: ScopeDrawerOpenOptions
  ) => void
  /** Clear the pending `familyFocusRequest` after a layout handles it. */
  clearFamilyFocusRequest: () => void
  /** Switch the active tab inside `<GuardrailsDialog />`. */
  setGuardrailsTab: (tab: GuardrailsTab) => void
  /** Persist the user's chosen Themer layout and turn inspector off atomically. */
  setThemerLayout: (layout: ThemerLayout) => void
  toggleInspector: (layout: ThemerLayout) => void
  turnOffInspector: () => void
  toggleFullscreen: () => void
  openDialog: (dialog: ThemerDialog) => void
  closeDialog: () => void
  /** Enable/disable reopen-on-load and sync `lastOpen` with current `isOpen`. */
  setReopenOnLoad: (enabled: boolean) => void
  setHighlightTarget: (target: string | null) => void
  setColorSearch: (query: string) => void
  setFocusRequest: (request: string | null) => void
  /** Prepare the UI session for a `focusColor` jump. */
  requestColorFocus: (token: string) => void
  /** Highlight a colour token and withdraw its `focusRequest` atomically. */
  completeColorFocus: (token: string) => void
  /** Set one transient OS accessibility simulator on or off. */
  setA11ySimulator: (key: A11ySimulatorKey, enabled: boolean) => void
  /** Toggle one transient OS accessibility simulator. */
  toggleA11ySimulator: (key: A11ySimulatorKey) => void
  /** Reset all four transient OS accessibility simulators to off. */
  resetA11ySimulators: () => void
}

export type ThemerUIStore = ThemerUIState & ThemerUIActions
