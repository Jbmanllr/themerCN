// The editor's tunable constants: timings, layers, sizes, shortcut and storage
// names, and the ranges and presets of the style controls. Internal: no
// package entry exports them.

import type { A11ySimulatorKey } from "../types/guardrails"
import type { ThemeShadowKey, ThemeSpacingKey } from "../types/theme"

type NumericStyleControlKey =
  ThemeSpacingKey | Exclude<ThemeShadowKey, "shadow-color">

/**
 * Delay before a native or typed colour edit commits to the theme
 * (components/editor/color-picker.tsx).
 */
export const COLOR_INPUT_DEBOUNCE_MS = 150

/**
 * How long the ring that marks a picker after focusColor stays on it
 * (hooks/use-color-focus.ts).
 */
export const HIGHLIGHT_ANIMATION_MS = 1500

/**
 * Layers of the Themer's elements: `trigger` (the floating trigger) and
 * `sidebar` (the Themer UI, whatever its layout), each unless the Host
 * sets ThemerConfig.zIndex. Popups take the layer one above the Themer UI's:
 * themer-root.tsx passes it to ThemerScope as `popupLayer`.
 */
export const Z_INDEX = {
  trigger: 9990,
  sidebar: 10000,
} as const

/**
 * Editor sidebar widths, set as `--sidebar-width`/`--sidebar-width-icon` on
 * its own SidebarProvider. Wider than the app Sidebar's 16rem default in
 * @workspace/ui (packages/ui/src/components/sidebar.tsx) to fit the controls.
 */
export const SIDEBAR_WIDTHS = {
  expanded: "20rem",
  collapsed: "3rem",
} as const

/**
 * The editor's shortcuts, defined once. Role bindings parse them inside
 * `useKeyboardShortcut` (hooks/use-keyboard-shortcut.ts); tooltips format these
 * strings. `toggle` is the default of ThemerConfig.shortcut. It must stay out
 * of the browsers' reserved set (Cmd/Ctrl+Shift+T reopens a closed tab, +N
 * and +W open and close windows, +Q quits, +Tab switches tabs) and use no
 * Option/Alt; `ctrl` also matches Cmd on macOS.
 */
export const SHORTCUTS = {
  toggle: "ctrl+shift+e",
  undo: "ctrl+z",
  redo: "ctrl+shift+z",
  inspector: "ctrl+i",
} as const

// Default `storageNamespace` of `<Themer>`. Line comments (not TSDoc) on the
// storage/restore constants below keep the size-budgeted head-script and next
// entries free of internal comment weight.
export const DEFAULT_STORAGE_NAMESPACE = "themercn"

// localStorage keys of a storage namespace (`editor`, `preferences`, and
// uncontrolled `colorMode`); utils/theme-script.ts reads all three.
export function getStorageKeys(namespace: string = DEFAULT_STORAGE_NAMESPACE) {
  return {
    editor: `${namespace}:editor`,
    preferences: `${namespace}:preferences`,
    colorMode: `${namespace}:color-mode`,
  } as const
}

// `window` key of the head script's colour-mode record (color-mode.tsx).
export const COLOR_MODE_RECORD = "__themercnColorMode"

type ColorModeRecordHost = {
  [COLOR_MODE_RECORD]?: Record<string, string | null>
}

// The page's `window`, typed as the colour-mode record's holder.
export const colorModeRecordHost = (): ColorModeRecordHost =>
  window as ColorModeRecordHost

// `window` key recording original Host `data-ui-*` attribute values overwritten
// by the pre-paint head script so override-off/unmount restores static Host
// attributes without adding DOM `data-*` attributes (ADR 0004).
export const RESTORE_ATTRS_RECORD = "__themercnRestoreAttrs"

export type RestoreAttrsRecordHost = {
  [RESTORE_ATTRS_RECORD]?: Record<string, string | null>
}

export const restoreAttrsRecordHost = (): RestoreAttrsRecordHost =>
  window as RestoreAttrsRecordHost

// Persisted store versions (zustand persist `version`); bumped on persisted
// shape changes with no migrations (pre-release). Kept here so head-script
// reaches no store code (scripts/check-entries.mjs).
export const EDITOR_STATE_VERSION = 2
export const PREFERENCES_VERSION = 3

// Id of the <style> the pre-hydration script writes the saved Theme into;
// ThemerProvider removes it once it applies the Theme itself.
export const RESTORE_STYLE_ID = "themercn-restore"

// Marks the font links the pre-hydration script adds: the font link registry
// (utils/font-links.ts) adopts only marked links, never a Host's own. Not a
// `data-themer` name, which the head-script string never contains. A line
// comment, not TSDoc, so the size-budgeted `next` entry doesn't carry it.
export const HEAD_FONT_LINK_ATTRIBUTE = "data-tcn-head-font"

export { THEMER_STYLE_ATTRIBUTE } from "./themer-style-attribute"

// Attribute on the runtime CSS Bridge <style> injected by apply-theme.
export const THEMER_BRIDGE_ATTRIBUTE = "data-themer-bridge"

// Attribute on the lazily-loaded Workspace Preview CSS Bridge <style> (ADR 0004).
export const THEMER_PREVIEW_BRIDGE_ATTRIBUTE = "data-themer-preview-bridge"

// Attribute on the managed dual-mode Theme token <style> injected by apply-theme.
export const THEMER_TOKENS_ATTRIBUTE = "data-themer-tokens"

// Attribute on transient OS simulator <style> tags (ADR 0004); skipped by CSSOM walks.
export const THEMER_SIM_ATTRIBUTE = "data-themer-sim"

/**
 * WCAG 2.2 contrast ratio thresholds (SC 1.4.3, SC 1.4.6, SC 1.4.11) that
 * utils/contrast-checker.ts grades text and non-text UI pairs against.
 */
export const WCAG_CONTRAST = {
  AA_LARGE: 3,
  SC_1411_NON_TEXT: 3,
  AA_NORMAL: 4.5,
  AAA_NORMAL: 7,
} as const

/**
 * Advisory beta APCA `0.0.98G-4g` `|Lc|` readability band thresholds
 * (ADR 0005). Never normative and never counted toward blocking failures.
 */
export const APCA_THRESHOLDS = {
  PREFERRED_BODY: 90,
  BODY: 75,
  CONTENT: 60,
  LARGE: 45,
  SPOT: 30,
  INVISIBLE: 15,
} as const

/**
 * Visual Weight Budget (`W`, symbol `W` per GLOSSARY.md) calibration zones:
 * sweet spot `1.0–4.0`, tolerated margin up to `4.5`, non-blocking overload
 * nudge above `4.5`.
 */
export const VISUAL_WEIGHT_BUDGET = {
  MIN_TONAL_ONLY: 0.5,
  SWEET_SPOT_MIN: 1.0,
  SWEET_SPOT_MAX: 4.0,
  OVERLOAD_NUDGE: 4.5,
  SUNKEN_LOCAL_DELTA: 1.0,
} as const

/**
 * Debounce delay for off-path live Guardrails evaluations on store edits
 * (ADR 0002: keeps `Store action: selector colour parses = 0`).
 */
export const GUARDRAILS_DEBOUNCE_MS = 200

/**
 * Transient DOM attributes (`data-themer-sim-*`, ADR 0004) toggled on the
 * simulated Preview / Host / Live frame surface by the OS A11y simulators.
 */
export const A11Y_SIMULATOR_ATTRIBUTES: Readonly<
  Record<A11ySimulatorKey, string>
> = {
  reducedMotion: "data-themer-sim-reduced-motion",
  reducedTransparency: "data-themer-sim-reduced-transparency",
  moreContrast: "data-themer-sim-contrast-more",
  forcedColors: "data-themer-sim-forced-colors",
} as const

/**
 * Slider bounds for the numeric style controls. Ranges follow tweakcn's
 * controls (radius up to 5rem, shadow offsets and spread ±50px, blur in
 * half pixels); letter spacing keeps the finer 0.005em step this editor had.
 * Values outside a range (a preset such as `full`, or imported CSS) are
 * stored as given; the slider only clamps what it shows.
 */
export const CONTROL_RANGES = {
  radius: { min: 0, max: 5, step: 0.025, unit: "rem" },
  spacing: { min: 0.15, max: 0.35, step: 0.01, unit: "rem" },
  "letter-spacing": { min: -0.5, max: 0.5, step: 0.005, unit: "em" },
  "shadow-opacity": { min: 0, max: 1, step: 0.01, unit: "" },
  "shadow-blur": { min: 0, max: 50, step: 0.5, unit: "px" },
  "shadow-spread": { min: -50, max: 50, step: 0.5, unit: "px" },
  "shadow-offset-x": { min: -50, max: 50, step: 0.5, unit: "px" },
  "shadow-offset-y": { min: -50, max: 50, step: 0.5, unit: "px" },
} as const satisfies Record<
  NumericStyleControlKey,
  { min: number; max: number; step: number; unit: "" | "px" | "rem" | "em" }
>

/**
 * Radius presets in rem. `full` stays a pill value (9999px); the radius
 * slider converts it and shows its maximum instead of getting stuck.
 */
export const RADIUS_PRESETS = {
  none: "0",
  sm: "0.25rem",
  md: "0.5rem",
  lg: "0.625rem",
  xl: "1rem",
  "2xl": "1.5rem",
  full: "9999px",
} as const

export const SPACING_PRESETS = {
  tight: "0.15rem",
  normal: "0.25rem",
  relaxed: "0.35rem",
} as const

export const LETTER_SPACING_PRESETS = {
  tighter: "-0.05em",
  tight: "-0.025em",
  normal: "0em",
  wide: "0.025em",
  wider: "0.05em",
  widest: "0.1em",
} as const

type TrackingName = keyof typeof LETTER_SPACING_PRESETS

const TRACKING_NAMES: readonly TrackingName[] = [
  "tighter",
  "tight",
  "normal",
  "wide",
  "wider",
  "widest",
]

/**
 * Tailwind's tracking scale as offsets from the Theme's letter spacing
 * (tweakcn's app/globals.css); `normal` is the letter spacing itself. The one
 * list: a Theme apply writes `--tracking-*` from it (utils/apply-theme.ts)
 * and the export declares the same scale (utils/theme-generator.ts).
 */
export const TRACKING_OFFSETS: ReadonlyArray<
  readonly [TrackingName, string | null]
> = /* @__PURE__ */ TRACKING_NAMES.map((name) => {
  const offset = LETTER_SPACING_PRESETS[name]
  if (offset === "0em") return [name, null]
  return [name, offset.startsWith("-") ? `- ${offset.slice(1)}` : `+ ${offset}`]
})
