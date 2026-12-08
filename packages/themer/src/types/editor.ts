// State and action shapes of the editor, preferences and Themer UI stores in
// src/stores/, and ThemerLayout, the Themer layout the preferences and the
// Themer UI state hold (public: it is also the value of `ThemerProps.layout`).
// Imports only ./theme; ./index re-exports this file. Behaviour rules (undo
// batching, persistence versions, what resets on close) are written in the
// store files.

import type {
  DesignAxisKey,
  ThemeDesignAxes,
  ThemeExpertOverrides,
  ThemeOverrideKey,
} from "./design-axes"
import type {
  ComponentFamilyId,
  FamilyOverrideKey,
  FamilyOverrideValue,
  ThemeFamilyOverrides,
} from "./families"
import type { A11ySimulatorKey, A11ySimulatorsState } from "./guardrails"
import type {
  ColorFormat,
  CommonStyleKey,
  CssExportMode,
  HSLAdjustments,
  PartialThemeStyleProps,
  ThemeMode,
  ThemeStyles,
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

/**
 * The four Theme state slices that define a Theme's visual identity and are
 * compared together against a Preset or baseline in a single deep-equality
 * check (`isOnPreset`, `isUntouchedPreset`, `shouldAdoptPreset`).
 */
export interface ThemeComparable {
  /** Per-mode raw CSS token values (colours, fonts, spacing, shadows, extras). */
  styles: ThemeStyles
  /** Layer 2 orthogonal Design Axis selections. */
  axes: ThemeDesignAxes
  /** Sparse Layer 3 discrete and continuous overrides unlocked from `axes`. */
  overrides: ThemeExpertOverrides
  /** Sparse Layer 3 Component Family overrides keyed by family id. */
  familyOverrides: ThemeFamilyOverrides
}

/**
 * Complete 3-layer Theme editor state.
 */
export interface ThemeEditorState extends ThemeComparable {
  currentMode: ThemeMode
  /**
   * Id of the preset the theme started from: every Theme has one, since a
   * fresh store starts on the built-in default Preset and no action removes
   * it. On reset, a stale id (a removed Host Preset) falls back to the Host
   * app's default preset.
   */
  preset: string
  /** HSL adjustment values; absent or neutral means no adjustment */
  hslAdjustments?: HSLAdjustments
}

export interface HistoryEntry {
  /** The theme as it was BEFORE the change this entry records. */
  state: ThemeEditorState
  /** `Date.now()` when recorded; setThemeState batches against the last one. */
  timestamp: number
}

/**
 * The preset's resolved 3-layer snapshot as it was when the preset was last
 * put on the theme. refreshUntouchedPreset compares the theme with it, so
 * only a theme that no edit, import or undo has moved off its preset follows
 * the preset's source.
 */
export interface PresetBaseline extends ThemeComparable {
  preset: string
}

export interface EditorStoreState {
  themeState: ThemeEditorState
  /**
   * The theme before the first HSL adjustment: the base the HSL controls
   * recompute from. "Unsaved changes" compares with the resolved preset, not
   * with this. Persisted.
   */
  themeCheckpoint: ThemeEditorState | null
  /**
   * What refreshUntouchedPreset compares the theme with; null on a store
   * saved before it existed. Persisted.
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

export type SetThemeStateArg =
  ThemeEditorState | ((prev: ThemeEditorState) => ThemeEditorState)

/** Theme payload parsed from imported CSS, Share Codes, or `registry-item.json`. */
export interface ImportedThemeStyles {
  light?: PartialThemeStyleProps
  dark?: PartialThemeStyleProps
  axes?: Partial<ThemeDesignAxes>
  overrides?: ThemeExpertOverrides
  familyOverrides?: ThemeFamilyOverrides
  preset?: string
  hslAdjustments?: HSLAdjustments
}

interface ImportThemeStylesOptions {
  /**
   * Start from the default preset's resolved styles instead of the current
   * ones, so keys the import does not mention are reset.
   */
  replace?: boolean
}

/** Options controlling `setDesignAxis` child-override clearing behaviour. */
export interface SetDesignAxisOptions {
  /**
   * When `true`, keeps existing Layer 3 child overrides instead of clearing
   * overrides dependent on the changed Layer 2 axis.
   */
  preserveOverrides?: boolean
}

/**
 * Atomic patch applied in a single non-debounced undo step by
 * `applyHarmonizePatch` (used by Guardrails Auto-Fix and Harmonize).
 */
export interface HarmonizePatch {
  /** Optional per-mode style token updates merged onto current styles. */
  styles?: ImportedThemeStyles
  /** Optional Layer 2 Design Axis updates merged onto current axes. */
  axes?: Partial<ThemeDesignAxes>
  /**
   * Optional Layer 3 overrides merged onto current overrides (`undefined`
   * clears that key back to its derived value).
   */
  overrides?: {
    [K in ThemeOverrideKey]?: ThemeExpertOverrides[K] | undefined
  }
  /** Optional explicit list of Layer 3 override keys to clear. */
  clearOverrides?: readonly ThemeOverrideKey[]
  /**
   * Optional Component Family override updates (`undefined` clears that whole
   * family's overrides).
   */
  familyOverrides?: {
    [F in ComponentFamilyId]?: ThemeFamilyOverrides[F] | undefined
  }
}

interface EditorStoreActions {
  /**
   * Update theme state with undo tracking (supports functional updates).
   * Edits within `historyDebounceMs` (default 500 ms; 0 records every edit)
   * share one entry; a mode-only change records nothing.
   */
  setThemeState: (stateOrUpdater: SetThemeStateArg) => void
  /**
   * Apply a registered preset (an unknown id is ignored): one undo entry and
   * a new checkpoint.
   */
  applyThemePreset: (preset: string) => void
  /**
   * Set the HSL adjustment: every colour recomputed from the checkpoint, the
   * Theme as it was before the first adjustment away from neutral, so a
   * second step never compounds the first and neutral gives the colours
   * back. Moves the checkpoint to the Theme when the adjustment leaves
   * neutral. Goes through setThemeState, so it batches into undo history.
   */
  setHslAdjustments: (adjustments: HSLAdjustments) => void
  /**
   * Reset to the current preset's resolved styles (the Host app's default preset
   * when that id is no longer registered). Clears undo and redo and moves the
   * checkpoint.
   */
  resetToCurrentPreset: () => void
  /** Undo last change; moves the checkpoint to the restored state. */
  undo: () => void
  /** Redo last undone change; moves the checkpoint to the restored state. */
  redo: () => void
  setCurrentMode: (mode: ThemeMode) => void
  /**
   * Write a style shared by both modes (fonts, radius, spacing, letter
   * spacing, shadow lengths) to light and dark at once. Goes through
   * setThemeState, so it batches into undo history.
   */
  updateCommonStyle: (key: CommonStyleKey, value: string) => void
  /**
   * Write a style each mode holds its own value for (a colour, the shadow
   * colour, shadow opacity, a Host extra colour) to the mode the editor shows.
   * Goes through setThemeState, so it batches into undo history.
   */
  updateModeStyle: (key: string, value: string) => void
  /**
   * Apply styles parsed from imported CSS: one undo entry, a new checkpoint
   * and reset HSL adjustments. Common keys set only in light also reach dark.
   */
  importThemeStyles: (
    styles: ImportedThemeStyles,
    options?: ImportThemeStylesOptions
  ) => void
  /**
   * Start a fresh store (nothing restored from storage, nothing edited) on
   * the Host app's default preset, without an undo entry. No-op otherwise.
   */
  adoptDefaultPreset: (presetId: string) => void
  /**
   * Make an untouched preset follow its source: when the theme still equals
   * its presetBaseline (same preset, neutral HSL) but the preset now resolves
   * differently (its host tokens changed), replace theme, checkpoint and
   * baseline with the fresh preset, keeping the mode and adding no undo
   * entry. An edited, imported or undone theme is left alone. A store with no
   * baseline gets one when its theme equals its preset. Call after the Host
   * Presets are registered.
   */
  refreshUntouchedPreset: () => void
  /**
   * Set the maximum undo history depth (preferences store) and immediately
   * trim existing in-memory `history` when lowered. Keeping trimming in this
   * explicit user action ensures namespace switches and `resetPreferences`
   * never mutate `useEditorStore`.
   */
  setHistoryLimit: (limit: HistoryLimit) => void
  /**
   * Reset the Theme to the Host app's default Preset and clear undo/redo
   * history (used by "Reset all Themer data" before clearing persisted
   * storage).
   */
  resetAllData: () => void
  /**
   * Update one Layer 2 Design Axis in a single store commit, automatically
   * clearing dependent child Layer 3 overrides unless `preserveOverrides` is
   * set. Handles typography pairing stacks and OKLCH colour-axis recomputation
   * atomically in the same commit.
   */
  setDesignAxis: <K extends DesignAxisKey>(
    axis: K,
    value: ThemeDesignAxes[K],
    options?: SetDesignAxisOptions
  ) => void
  /**
   * Unlock and set one Layer 3 discrete or continuous override (passing
   * `undefined` clears it back to its derived value).
   */
  setExpertOverride: <K extends ThemeOverrideKey>(
    key: K,
    value: ThemeExpertOverrides[K]
  ) => void
  /** Clear one Layer 3 override key so it snaps back to its derived value. */
  resetExpertOverride: (key: ThemeOverrideKey) => void
  /** Clear all Layer 3 child overrides dependent on `axis`. */
  resetOverridesForAxis: (axis: DesignAxisKey) => void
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
  /** Clear every scoped override across all Component Families. */
  resetAllFamilyOverrides: () => void
  /**
   * Commit a multi-layer Harmonize or Auto-Fix patch atomically as one
   * non-debounced undo history entry (moving the checkpoint to the result).
   */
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
   * `layout` prop. A value that names no implemented layout is ignored at
   * render (resolveSetting). Set through the Themer UI store's
   * `setThemerLayout`, which turns the inspector off in the same action.
   */
  layout: ThemerLayout | null
  /**
   * Breakpoint below which the Themer switches to the mobile drawer; null
   * follows the Host's `mobileBreakpoint` prop (else `"md"`).
   */
  mobileBreakpoint: ThemerMobileBreakpoint | null
  /**
   * Viewport slices where the floating trigger button is shown; null follows
   * the Host's `triggerBreakpoints` prop (else all six slices). Ignored when
   * the Host sets `showTrigger={false}`.
   */
  triggerBreakpoints: ThemerBreakpoint[] | null
  /**
   * Physical corner where the floating trigger button sits; null follows the
   * Host's `triggerCorner` prop (else `"bottom-right"`).
   */
  triggerCorner: ThemerTriggerCorner | null
  /**
   * Physical docking edge for sidebar Themer layouts (`"left"` or `"right"`);
   * null follows the Host's `sidebarSide` prop (else `"left"`).
   */
  sidebarSide: ThemerSidebarSide | null
  /**
   * Viewport edge for the Toolbar layout (`"top"` or `"bottom"`); null follows
   * the Host's `toolbarPosition` prop (else `"top"`).
   */
  toolbarPosition: ThemerToolbarPosition | null
  /**
   * Whether the Themer UI uses its own neutral theme (`"default"`) or follows
   * the active Theme being edited (`"active"`); null follows the Host's
   * `themerTheme` prop (else `"default"`).
   */
  themerTheme: ThemerTheme | null
  /**
   * Whether the mobile drawer is modal (backdrop + scroll lock + Lenis pause).
   * Off by default so touch users can scroll and interact with the Host page.
   */
  mobileDrawerModal: boolean
  /**
   * Whether the Themer automatically reopens on page reload when it was left
   * open (`lastOpen`).
   */
  reopenOnLoad: boolean
  /**
   * Recorded open state for `reopenOnLoad`; updated when opening or closing
   * while `reopenOnLoad` is enabled.
   */
  lastOpen: boolean
  /**
   * Whether switching light/dark uses the circular View Transition reveal
   * (respecting OS reduced-motion when on).
   */
  themeTransitions: boolean
  /**
   * Maximum in-memory undo history entries kept by the editor store. Set
   * through the editor store's `setHistoryLimit`, which trims existing history
   * when lowered.
   */
  historyLimit: HistoryLimit
  /** Undo batching window in milliseconds (`0` records every edit separately). */
  historyDebounceMs: HistoryDebounceMs
  /** Whether global Themer keyboard shortcuts (`toggle`, `undo`, `redo`, `inspector`) are active. */
  shortcutsEnabled: boolean
  /**
   * User-customized open/close toggle shortcut string; null follows the Host
   * app's `shortcut` prop (else `SHORTCUTS.toggle`).
   */
  toggleShortcut: string | null
  /**
   * Whether the editor theme overrides the host application's production
   * theme. Off: nothing is applied to the page, and utils/theme-script.ts
   * skips its pre-hydration apply.
   */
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

/** Allowed panel tabs of the 4-panel Themer UI. */
export const THEMER_PANELS = ["colors", "framing", "finish", "type"] as const

/** One of the 4 panels in the Themer UI (`Colors`, `Framing`, `Finish & Depth`, `Type & Motion`). */
export type ThemerPanel = (typeof THEMER_PANELS)[number]

/** The dialogs the Themer's actions open (one at a time). */
export type ThemerDialog = "code" | "importCss" | "guardrails" | "settings"

/** Allowed tabs inside the 3-tab Guardrails dialog. */
export const GUARDRAILS_TABS = ["contrast", "physics", "simulators"] as const

/** Active tab inside the 3-tab Guardrails dialog (`Contrast`, `Physics & W`, `OS Simulators`). */
export type GuardrailsTab = (typeof GUARDRAILS_TABS)[number]

/** Pending imperative jump to a Component Family's Contextual Drawer. */
export interface FamilyFocusRequest {
  /** Component Family targeted by the jump. */
  readonly family: ComponentFamilyId
  /** Monotonic sequence counter so repeated jumps to the same family still fire. */
  readonly seq: number
}

interface ThemerUIState {
  isOpen: boolean
  /** Active Global panel tab; resets to `"colors"` on `close()`. */
  activePanel: ThemerPanel
  /** Active Component Family open in the Contextual Drawer (`null` = Global panels). */
  activeFamilyDrawer: ComponentFamilyId | null
  /** Whether the 10-family browser list is open inside the Contextual Drawer. */
  familyBrowserOpen: boolean
  /**
   * Pending imperative jump to a Component Family (`requestFamilyFocus`):
   * sidebar layouts expand a collapsed rail and Toolbar opens the matching
   * `PanelPopover` directly onto the family view.
   */
  familyFocusRequest: FamilyFocusRequest | null
  /** Active tab inside `<GuardrailsDialog />`; resets to `"contrast"` on `close()`. */
  guardrailsTab: GuardrailsTab
  /**
   * The Themer layout the inspector was turned on in, or null when off. It
   * is active only while that layout is in force (useInspectorMode): each
   * layout inspects its own surface.
   */
  inspectorLayout: ThemerLayout | null
  /** Fullscreen preview layout flag (see utils/fullscreen.ts) */
  fullscreenPreview: boolean
  /** The open action dialog, whichever surface opened it. */
  dialog: ThemerDialog | null
  /**
   * Token name of the colour picker currently highlighted after a `focusColor`
   * jump. Picker DOM elements stay in a module-level registry in
   * `hooks/use-color-focus.ts`, never in reactive state.
   */
  highlightTarget: string | null
  /** Colour list search query; kept across panel switches, reset on close. */
  colorSearch: string
  /**
   * The token a `focusColor` jump is opening, until its picker is highlighted
   * or the jump ends. Each Themer layout shows the Colors panel while it is
   * set: the sidebar layouts expand their sidebar, the Toolbar opens its
   * Colors popup.
   */
  focusRequest: string | null
  /**
   * Transient OS accessibility simulator toggles. Never persisted, never
   * mutates `EditorStore`, and auto-resets on `close()` and unmount.
   */
  a11ySimulators: A11ySimulatorsState
}

interface ThemerUIActions {
  open: () => void
  close: () => void
  toggle: () => void
  setActivePanel: (panel: ThemerPanel) => void
  /** Open the Contextual Drawer directly on one Component Family. */
  openFamilyDrawer: (family: ComponentFamilyId) => void
  /** Close the Contextual Drawer and return to the active Global panel. */
  closeFamilyDrawer: () => void
  /** Open the 10-family Contextual Drawer directory ("Browse 10"). */
  openFamilyBrowser: () => void
  /** Close the 10-family Contextual Drawer directory. */
  closeFamilyBrowser: () => void
  /**
   * Jump directly to a Component Family's Contextual Drawer from any surface
   * (Inspector dual jump, Workspace fullscreen, Collapsed Rail, Toolbar, or
   * MobileDrawer): exits fullscreen preview, selects the family's panel, sets
   * `activeFamilyDrawer`, and posts `familyFocusRequest`.
   */
  requestFamilyFocus: (family: ComponentFamilyId) => void
  /** Clear the pending `familyFocusRequest` after a layout handles it. */
  clearFamilyFocusRequest: () => void
  /** Switch the active tab inside `<GuardrailsDialog />`. */
  setGuardrailsTab: (tab: GuardrailsTab) => void
  /**
   * Persist the user's chosen Themer layout in `usePreferencesStore` and turn
   * the inspector off atomically so callers cannot bypass inspector cleanup.
   */
  setThemerLayout: (layout: ThemerLayout) => void
  toggleInspector: (layout: ThemerLayout) => void
  turnOffInspector: () => void
  toggleFullscreen: () => void
  openDialog: (dialog: ThemerDialog) => void
  closeDialog: () => void
  /** Enable/disable reopen-on-load and sync `lastOpen` with the current `isOpen` state. */
  setReopenOnLoad: (enabled: boolean) => void
  setHighlightTarget: (target: string | null) => void
  setColorSearch: (query: string) => void
  setFocusRequest: (request: string | null) => void
  /**
   * Prepare the UI session for a `focusColor` jump: close any open Family
   * Override drawer, switch to the Colors panel, exit fullscreen preview
   * (including native fullscreen), post `focusRequest`, and clear a
   * `colorSearch` that hides the token.
   */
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
