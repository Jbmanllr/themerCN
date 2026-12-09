// Guardrails, contrast engine (WCAG 2.2 AA/AAA + SC 1.4.11 + advisory beta
// APCA 0.0.98G-4g), 4 Physical Laws, Visual Weight Budget (`W`), and
// non-destructive OS A11y simulator types.
//
// Contract:
// - Imports only types from `./design-axes` and `./theme` (ADR 0003 `types`
//   layer; acyclic).
// - Every exported type, interface, and member carries TSDoc.
// - APCA fields are strictly advisory beta alongside normative WCAG 2.2
//   grading (ADR 0005); never claim WCAG 3 compliance or Myndex marks.

import type { ContrastLevel } from "./design-axes"
import type { ThemeMode } from "./theme"

/** Gamut-clamped, alpha-composited sRGB colour tuple with channels in `[0, 1]`. */
export interface SrgbTuple {
  /** Red channel in `[0, 1]`. */
  readonly r: number
  /** Green channel in `[0, 1]`. */
  readonly g: number
  /** Blue channel in `[0, 1]`. */
  readonly b: number
}

/** Advisory perceptual readability band derived from `|Lc|` (APCA `0.0.98G-4g`). */
export type ApcaBand =
  | "preferred-body"
  | "body"
  | "content"
  | "large"
  | "spot"
  | "invisible"
  | "none"

/**
 * Normative WCAG 2.2 compliance levels:
 * - Text pairs: `"AAA"` (`>= 7`), `"AA"` (`>= 4.5`), `"AA Large"` (`>= 3`,
 *   fails normal text), `"Fail"` (`< 3`).
 * - Non-text SC 1.4.11 UI pairs: `"AA UI"` (`>= 3`), `"Fail"` (`< 3`).
 */
export type WCAGLevel = "AAA" | "AA" | "AA Large" | "AA UI" | "Fail"

/** Whether an audited contrast pair evaluates text or non-text UI components. */
export type ContrastPairCategory = "text" | "non-text"

/**
 * Three-tier severity classification for contrast pairs:
 * - `"required"`: normative WCAG 2.2 failure; increments `blockingCount`.
 * - `"advisory"`: non-blocking amber warning with optional 1-click Auto-Fix.
 * - `"informational"`: displayed for transparency; never warns or blocks.
 */
export type ContrastSeverityTier = "required" | "advisory" | "informational"

/** How a contrast pair's background surface is resolved before compositing. */
export type ContrastBackgroundKind = "token" | "well" | "destructive-tint"

/** Static specification of one pair in the 29-pair WCAG 2.2 contrast catalog. */
export interface ContrastPairSpec {
  /** Stable pair identifier (e.g. `"fg/bg"`, `"muted-fg/well"`, `"ring/card"`). */
  readonly id: string
  /** Foreground token key without `--`. */
  readonly fg: string
  /** Background token key without `--`, or synthetic surface identifier. */
  readonly bg: string
  /** Resolution strategy for the background surface. */
  readonly bgKind: ContrastBackgroundKind
  /** Human-readable pair label shown in the Guardrails UI. */
  readonly label: string
  /** Optional grouping label (e.g. `"Sidebar"`, `"Focus (SC 1.4.11)"`). */
  readonly group?: string
  /** Text (`SC 1.4.3`/`1.4.6`) vs non-text UI (`SC 1.4.11`). */
  readonly category: ContrastPairCategory
  /** Token key adjusted by 1-click Auto-Fix. */
  readonly autoFixTarget: string
  /** Advisory `|Lc|` target under `soft` / `standard` Contrast Level. */
  readonly apcaTargetStandard: number
  /** Advisory `|Lc|` target under `high` Contrast Level. */
  readonly apcaTargetHigh: number
}

/** Evaluated contrast rating for one audited pair (normative WCAG 2.2 + advisory beta APCA). */
export interface ContrastResult {
  /** Stable pair identifier from `ContrastPairSpec`. */
  readonly id: string
  /** Foreground token key without `--`. */
  readonly fg: string
  /** Background token key without `--`, or synthetic surface identifier. */
  readonly bg: string
  /** Resolution strategy used for the background surface. */
  readonly bgKind: ContrastBackgroundKind
  /** Human-readable pair label. */
  readonly label: string
  /** Optional group heading label. */
  readonly group?: string
  /** Text vs non-text UI category. */
  readonly category: ContrastPairCategory
  /** Active severity tier under the Theme's Contrast Level and Field Fill. */
  readonly tier: ContrastSeverityTier
  /** Raw foreground CSS value (or effective link value when yellow-ink remapped). */
  readonly foreground: string
  /** Raw or numerically resolved background CSS value for swatch previews. */
  readonly background: string
  /** Normative WCAG 2.2 contrast ratio (e.g. `4.52`). */
  readonly ratio: number
  /** Active normative WCAG 2.2 ratio threshold (`4.5`, `7`, or `3`). */
  readonly threshold: number
  /** Normative WCAG 2.2 compliance badge level. */
  readonly level: WCAGLevel
  /** Whether the pair meets its active normative `threshold`. */
  readonly passes: boolean
  /** True when foreground or background could not be parsed as a concrete CSS colour (e.g. unresolved `var(...)`). */
  readonly unresolved?: boolean
  /** Signed advisory beta APCA `0.0.98G-4g` lightness contrast (`+` dark-on-light, `-` light-on-dark). */
  readonly apcaLc: number
  /** Signed formatted APCA label (e.g. `"Lc +72"`, `"Lc -64"`, `"Lc 0"`). */
  readonly apcaFormatted: string
  /** Advisory APCA readability band. */
  readonly apcaBand: ApcaBand
  /** Active advisory `|Lc|` target for this pair. */
  readonly apcaTarget: number
  /** True when normative WCAG 2.2 passes while advisory `|Lc|` sits below `apcaTarget`. */
  readonly apcaAdvisoryBelowTarget: boolean
  /** Token key adjusted by 1-click Auto-Fix. */
  readonly autoFixTarget: string
  /** True when `input/*` was evaluated at `50%` opacity under `Field Fill = "filled"`. */
  readonly effectiveInputFill50?: boolean
  /** True when `primary/*` link text is remapped to `--foreground` via Law 4 yellow-ink `--ui-link-color`. */
  readonly yellowLinkRemapped?: boolean
}

/** Result of computing an OKLCH 1-click Auto-Fix for one failing contrast pair. */
export interface ContrastAutoFixResult {
  /** Token key modified in the active Color mode. */
  readonly token: string
  /** Original CSS colour string before Auto-Fix. */
  readonly previousValue: string
  /** Gamut-safe OKLCH replacement string (`oklch(L C H)` or `oklch(L C H / A)`). */
  readonly nextValue: string
  /** Contrast ratio before Auto-Fix. */
  readonly previousRatio: number
  /** Verified contrast ratio after Auto-Fix serialization. */
  readonly nextRatio: number
  /** Normative target ratio sought (`4.5`, `7`, or `3`). */
  readonly targetRatio: number
  /** False only when the target ratio is mathematically unreachable against the fixed background. */
  readonly reachedTarget: boolean
  /** True when Auto-Fix inverted lightness polarity across the background (e.g. yellow ink snap). */
  readonly polarityInverted: boolean
}

/** Result of computing a multi-surface atomic Fix All patch for one Color mode. */
export interface ContrastFixAllResult {
  /** Per-token style updates for the target Color mode (empty when nothing needs fixing). */
  readonly modeStyles: Readonly<Record<string, string>>
  /** Per-token Auto-Fix details for UI reporting. */
  readonly fixes: readonly ContrastAutoFixResult[]
}

/** Identifier of one of the 4 Physical Laws or Visual Weight Budget rules. */
export type PhysicsRuleId =
  | "law-1-separation"
  | "law-1-well-separation"
  | "law-2-hard-glass"
  | "law-2-sunken-portal"
  | "law-2-pillow-conflict"
  | "law-2-angle-desync"
  | "law-2-glass-on-glass"
  | "law-2-sunken-graphic"
  | "law-2-false-signifier"
  | "law-3-radius-inversion"
  | "law-3-zero-guard"
  | "law-3-concentric-drift"
  | "law-3-textarea-pill"
  | "law-4-dark-elevation"
  | "law-4-dark-inversion"
  | "law-4-chroma-clamp"
  | "law-4-anti-halation"
  | "law-4-yellow-ink"
  | "law-4-black-floor-well"
  | "visual-weight-overload"
  | "visual-weight-underload"

/** Physical Law number (`1`–`4`) or `"weight"` for Visual Weight Budget (`W`) notices. */
export type PhysicsLawCategory = 1 | 2 | 3 | 4 | "weight"

/** Severity of a Physical Law or Visual Weight Budget finding. */
export type PhysicsRuleSeverity = "error" | "warn"

/** One Physical Law or Visual Weight Budget (`W`) finding produced by `evaluateGuardrails`. */
export interface PhysicsFinding {
  /** Stable rule identifier. */
  readonly id: PhysicsRuleId
  /** Law number (`1`–`4`) or `"weight"`. */
  readonly law: PhysicsLawCategory
  /** `"error"` marks a physical-law conflict (`physicsErrorCount`, non-blocking); `"warn"` is a calibration advisory. */
  readonly severity: PhysicsRuleSeverity
  /** Short human-readable heading. */
  readonly title: string
  /** Concise actionable explanation in domain language. */
  readonly message: string
  /** Whether 1-click Harmonize or Auto-Fix resolves this finding. */
  readonly autoFixable: boolean
  /** Optional colour token key related to the finding. */
  readonly targetToken?: string
}

/** Visual Weight Budget (`W`) zone classification. */
export type VisualWeightZone = "under" | "sweet-spot" | "margin" | "overload"

/** Per-dimension Visual Weight Budget (`W`) breakdown (symbol `W`, never `E`). */
export interface VisualWeightBreakdown {
  /** Border relief weight (`0.0`–`2.0`). */
  readonly border: number
  /** Elevation relief weight (`0.0`–`2.2`). */
  readonly elevation: number
  /** Surface Contour relief weight (`0.0`–`2.0`). */
  readonly contour: number
  /** Control Bevel relief weight (`0.0`–`1.5`). */
  readonly bevel: number
  /** Specular Rim relief weight (`0.0`–`1.5`). */
  readonly specular: number
  /** Material optical transmission weight (`0.0`–`2.0`). */
  readonly material: number
  /** Cumulative global Visual Weight Budget `W` rounded to 2 decimal places. */
  readonly total: number
  /** Local Visual Weight when previewing a sunken `<Well>` cavity (`W + 1.0`). */
  readonly localSunkenTotal: number
  /** Non-blocking calibration zone (`sweet-spot`: `1.0–4.0`, `overload`: `> 4.5`). */
  readonly zone: VisualWeightZone
}

/** High-level Guardrails pill status indicator. */
export type GuardrailsStatus = "ok" | "warn" | "error"

/** Compact Guardrails summary consumed by the ActionBar badge and Guardrails pill. */
export interface GuardrailsSummary {
  /** Normative WCAG 2.2 blocking issue total: required text failures + required SC 1.4.11 failures. */
  readonly blockingCount: number
  /** Count of failing required text contrast pairs. */
  readonly textFailCount: number
  /** Count of failing required SC 1.4.11 non-text contrast pairs. */
  readonly nonTextFailCount: number
  /** Count of non-blocking physical-law contradiction findings (`severity === "error"`). */
  readonly physicsErrorCount: number
  /** Count of non-blocking advisories (advisory contrast pairs, APCA beta notes, Law 4/W nudges). */
  readonly advisoryCount: number
  /** Global Visual Weight Budget `W`, rounded to 2 decimals. */
  readonly visualWeight: number
  /** Aggregate Guardrails pill status (`"error"` when `blockingCount > 0`, `"warn"` when `physicsErrorCount > 0`, `advisoryCount > 0`, or `visualWeight > OVERLOAD_NUDGE`, else `"ok"`). */
  readonly status: GuardrailsStatus
  /** Number of currently active non-destructive OS A11y simulators (`0`–`4`). */
  readonly activeSimulatorCount: number
}

/** Complete `WeakMap`-memoized Guardrails evaluation report for one `(themeState, mode)`. */
export interface GuardrailsReport {
  /** Color mode evaluated. */
  readonly mode: ThemeMode
  /** Active Contrast Level axis (`soft` | `standard` | `high`). */
  readonly contrastLevel: ContrastLevel
  /** All evaluated contrast pairs (up to 29: 21 text + 8 SC 1.4.11 non-text). */
  readonly contrastResults: readonly ContrastResult[]
  /** All Physical Law (Laws 1–4) and Visual Weight Budget (`W`) findings. */
  readonly physicsFindings: readonly PhysicsFinding[]
  /** Detailed Visual Weight Budget (`W`) breakdown. */
  readonly visualWeight: VisualWeightBreakdown
  /** Theme-derived summary counts (excluding transient simulator count). */
  readonly summary: Readonly<Omit<GuardrailsSummary, "activeSimulatorCount">>
  /** True when `harmonizeTheme` will resolve at least one hard contradiction or trim `W > 4.5`. */
  readonly canHarmonize: boolean
  /** True when at least one required contrast pair can be fixed automatically. */
  readonly canFixContrast: boolean
}

/** Keys of the 4 non-destructive OS accessibility simulators. */
export const A11Y_SIMULATOR_KEYS = [
  "reducedMotion",
  "reducedTransparency",
  "moreContrast",
  "forcedColors",
] as const

/** Identifier of one of the 4 non-destructive OS accessibility simulators. */
export type A11ySimulatorKey = (typeof A11Y_SIMULATOR_KEYS)[number]

/**
 * Transient OS accessibility simulator toggles held in `ThemerUIStore`.
 * Never persisted to storage, never mutates `EditorStore`, and auto-resets
 * when the Themer closes or unmounts.
 */
export interface A11ySimulatorsState {
  /** Simulate `prefers-reduced-motion: reduce`. */
  readonly reducedMotion: boolean
  /** Simulate `prefers-reduced-transparency: reduce`. */
  readonly reducedTransparency: boolean
  /** Simulate `prefers-contrast: more`. */
  readonly moreContrast: boolean
  /** Simulate `forced-colors: active` (Windows High Contrast Mode + `--ui-stroke-transparent`). */
  readonly forcedColors: boolean
}

/** Default all-off state for the 4 transient OS A11y simulators. */
export const DEFAULT_A11Y_SIMULATORS: Readonly<A11ySimulatorsState> = {
  reducedMotion: false,
  reducedTransparency: false,
  moreContrast: false,
  forcedColors: false,
}
