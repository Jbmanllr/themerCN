// The package's types: re-exports of the theme and editor types that other
// layers import through this file (the font types are imported from
// ./fonts, and a type only its own file uses is not re-exported), plus
// ThemerProps (the public `<Themer>` props) and the preview-tab and
// extra-colour types it uses. ThemerProps and the types its props reference
// (ThemePreset, PartialThemeStyles, ThemerExtraColorGroup, ThemerExtraColor,
// ThemerLayout, ThemerColorMode, ThemerPreviewTab) leave the package
// (src/index.ts); the rest is internal.

export type {
  AccentChroma,
  AppShellMode,
  ApplyScope,
  BorderStyle,
  ContainerFraming,
  ContinuousOverrideKey,
  ContrastLevel,
  ControlBevel,
  ControlShape,
  CornerShape,
  DarkElevation,
  Density,
  Elevation,
  FieldFill,
  Finish,
  FocusRing,
  FrameCap,
  FrameComposition,
  FrameEnvelope,
  HeadingWeight,
  IconStroke,
  LightAngle,
  Material,
  Motion,
  NeutralTint,
  OpticalTracking,
  RadiusMode,
  RegionPolarity,
  ResolvedRestoreCache,
  ResolvedRestoreFonts,
  ResolvedSurfacePhysics,
  ShadowTint,
  SpecularRim,
  StateResponse,
  SurfaceContour,
  ThemeDomain,
  TypeScale,
  TypographyPairing,
} from "./design-axes"

export type {
  AlertComponentOverrides,
  BadgeComponentOverrides,
  BadgesFamilyOverrides,
  ButtonComponentOverrides,
  ButtonsFamilyOverrides,
  CardComponentOverrides,
  CardsFamilyOverrides,
  CodeBlockComponentOverrides,
  ComponentFamilyDefinition,
  ComponentFamilyId,
  ComponentOverrideId,
  ComponentOverrideKey,
  ComponentOverrideMap,
  ComponentOverrideSpec,
  ComponentOverrideTokenDescriptor,
  ComponentOverrideValue,
  ConversationFamilyOverrides,
  DataFamilyOverrides,
  DialogComponentOverrides,
  DrawerComponentOverrides,
  FamilyOverrideDescriptor,
  FamilyOverrideKey,
  FamilyOverrideMap,
  FamilyOverrideValue,
  FamilyOverrideValueType,
  FeedbackFamilyOverrides,
  FieldsFamilyOverrides,
  FrameAttrCapability,
  InputComponentOverrides,
  ModeScopedValue,
  NavigationFamilyOverrides,
  OverlaysFamilyOverrides,
  PopoverComponentOverrides,
  SectionComponentOverrides,
  SelectComponentOverrides,
  SheetComponentOverrides,
  ShellFamilyOverrides,
  SidebarComponentOverrides,
  SlotCapability,
  TableComponentOverrides,
  TabsComponentOverrides,
  TextareaComponentOverrides,
  ThemeComponentOverrides,
  ThemeFamilyOverrides,
  ToggleComponentOverrides,
} from "./slot-registry"

export type {
  A11ySimulatorKey,
  A11ySimulatorsState,
  ApcaBand,
  ContrastAutoFixResult,
  ContrastBackgroundKind,
  ContrastFixAllResult,
  ContrastPairCategory,
  ContrastPairSpec,
  ContrastResult,
  ContrastSeverityTier,
  GuardrailsReport,
  GuardrailsStatus,
  GuardrailsSummary,
  PhysicsFinding,
  PhysicsLawCategory,
  PhysicsRuleId,
  PhysicsRuleSeverity,
  SrgbTuple,
  VisualWeightBreakdown,
  VisualWeightZone,
  WCAGLevel,
} from "./guardrails"

export type {
  ColorFormat,
  ColorTransformCheckpoint,
  CssExportMode,
  CustomShadowModeSpec,
  CustomShadowScale,
  FontSlotKey,
  HSLAdjustments,
  PartialCustomShadowScale,
  PartialThemeColorDomain,
  PartialThemeColorTokens,
  PartialThemeFinishDomain,
  PartialThemeFramingDomain,
  PartialThemeInteractionDomain,
  PartialThemeTypographyDomain,
  ThemeColorDomain,
  ThemeColorKey,
  ThemeColorTokens,
  ThemeComparable,
  ThemeFinishDomain,
  ThemeFontKey,
  ThemeFontSlots,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeMode,
  ThemePreset,
  ThemeShadowKey,
  ThemeSpacingKey,
  ThemeState,
  ThemeTypographyDomain,
} from "./theme"

export type {
  ColorTransformAxis,
  GuardrailsHarmonizePreview,
  HarmonizeDiffItem,
  HarmonizePatch,
  HistoryEntry,
  ImportedThemePayload,
  ImportThemeStylesOptions,
  PresetBaseline,
  SetThemeStateArg,
  EditorStoreState,
  EditorStore,
  PreferencesState,
  PreferencesStore,
  PackageManager,
  ThemerDialog,
  ThemerPanel,
  GuardrailsTab,
  DrawerScopeTarget,
  InspectorSampledTelemetry,
  ScopeDrawerOpenOptions,
  FamilyFocusRequest,
  ThemerUIStore,
  ThemerLayout,
  ThemerMobileBreakpoint,
  ThemerBreakpoint,
  ThemerTriggerCorner,
  ThemerSidebarSide,
  ThemerToolbarPosition,
  ThemerTheme,
  HistoryLimit,
  HistoryDebounceMs,
} from "./editor"

import type { ComponentType, ReactNode } from "react"
import type {
  ThemerBreakpoint,
  ThemerLayout,
  ThemerMobileBreakpoint,
  ThemerSidebarSide,
  ThemerTheme,
  ThemerToolbarPosition,
  ThemerTriggerCorner,
} from "./editor"
import type { ThemeMode, ThemePreset } from "./theme"

/**
 * A preview tab a Host adds next to the built-in ones (Live, Cards,
 * Dashboard, …). The component renders inside the Themer's preview area,
 * wrapped by `ThemerProps.previewWrapper`, outside the Themer's CSS scope
 * (the Host's own styles apply), and reads the live Theme from the CSS
 * variables the Themer writes on `<html>`.
 */
export interface ThemerPreviewTab {
  /**
   * Unique tab id; persisted as the selected tab (`previewTab` preference).
   * A host tab with a built-in id replaces that built-in tab.
   */
  id: string
  /** Label shown in the preview tab bar. */
  label: string
  /**
   * Tab content. Pass a `React.lazy` component so the host's preview code
   * loads only when the tab is opened (the preview area wraps it in Suspense).
   */
  component: ComponentType
  /** Scrolling of the tab body: vertical (default), both axes, or none. */
  scroll?: "y" | "xy" | "none"
  /**
   * Sort position among all tabs. Built-in tabs use 0, 10, 20, …; a Host tab
   * without `order` goes after them, in array order.
   */
  order?: number
}

/** One Host extra colour: a CSS custom property the editor also edits. */
export interface ThemerExtraColor {
  /**
   * CSS custom property name without `--`, kebab-case (`signal`,
   * `success-foreground`). Dropped (normalizeExtraColorGroups) when it is not
   * kebab-case, names a built-in style key, starts with `shadow-`, or repeats
   * an earlier key.
   */
  key: string
  /** Label shown in the colour list. */
  label: string
}

/**
 * A group of Host extra colours, listed after the built-in colour groups.
 * Titles should be unique: the section's persisted open state is keyed by a
 * slug of the title (getColorSectionId).
 */
export interface ThemerExtraColorGroup {
  /** Section heading in the colour list; keep it unique. */
  title: string
  /** Short text shown under the heading. */
  description?: string
  /** The tokens of the group, in display order. */
  colors: readonly ThemerExtraColor[]
}

/** Light or dark: the value of `ThemerProps.colorMode`. */
export type ThemerColorMode = ThemeMode

/**
 * Props of `<Themer>`. Every prop is optional. Props that take arrays or
 * components (`presets`, `extraColors`, `previewTabs`, `previewWrapper`) must
 * be stable module-level values: a new identity re-registers or rebuilds them.
 */
export interface ThemerProps {
  /**
   * Preset a fresh Themer starts on when nothing is persisted yet, and the
   * fallback target of "reset" when the stored preset id no longer exists.
   * Must name a built-in (Flagship, `"default"`, or Classic Catalog) or Host
   * Preset; an unknown id falls back to `"default"`. When it names a Host-only
   * Preset, that Preset is promoted to index `0` of `App Presets`.
   */
  defaultPreset?: string
  /**
   * Host Presets, listed first in the `App Presets` group (in array order,
   * promoting `defaultPreset` to index `0` when it belongs there). On an id
   * clash the Host Preset wins and replaces that built-in Preset in its
   * existing group slot (for example id `"default"` or `"clean"`). Pass a
   * module-level constant.
   */
  presets?: readonly ThemePreset[]
  /**
   * Host colour tokens beyond the built-in shadcn colours. The Themer lists,
   * edits, applies, adjusts, imports and exports them like the built-in ones.
   * Pass a module-level constant.
   */
  extraColors?: readonly ThemerExtraColorGroup[]
  /**
   * Host preview tabs, merged with the built-in ones. Pass a module-level
   * constant with lazy components.
   */
  previewTabs?: readonly ThemerPreviewTab[]
  /**
   * Wraps every Host preview tab (not the built-in ones), so Host components
   * get the providers they need. Pass a stable module-level component.
   */
  previewWrapper?: ComponentType<{ children: ReactNode }>
  /**
   * Keyboard shortcut that toggles the Themer (default `"ctrl+shift+e"`; on
   * macOS Cmd stands in for ctrl). Modifiers: `ctrl`/`control`, `alt`/`option`,
   * `shift`, `meta`/`cmd`/`command`. An unrecognisable shortcut warns in
   * development and falls back to the default.
   */
  shortcut?: string
  /**
   * Themer layout the Themer opens in (default `"toolbar"`). The user can
   * switch from the Themer UI's header, overflow menu, or Settings; their
   * choice is remembered in this browser and wins over this default. Below the
   * effective `mobileBreakpoint` every layout opens as the same bottom drawer.
   */
  layout?: ThemerLayout
  /**
   * Viewport breakpoint below which the Themer opens as the mobile bottom
   * drawer (default `"md"` / 768 px). Sidebar layouts (`"workspace"`,
   * `"overlay"`, `"push"`) enforce a 768 px minimum desktop width; `"toolbar"`
   * honours `"sm"` (640 px) and `"never"` in a compact responsive bar. The
   * user's choice in Settings wins over this default.
   */
  mobileBreakpoint?: ThemerMobileBreakpoint
  /**
   * Show the floating trigger button (default `true`). Setting `false` is a
   * strict Host lock: the floating button never renders and users cannot
   * re-enable it in Settings. To hide it by default while letting users
   * re-enable it, pass `triggerBreakpoints={[]}` instead.
   */
  showTrigger?: boolean
  /**
   * Viewport width slices on which the floating trigger button is visible by
   * default (default: all six slices `["xs", "sm", "md", "lg", "xl", "2xl"]`).
   * Pass `[]` to hide the button by default while letting users re-enable it
   * in Settings. Ignored when `showTrigger={false}`.
   */
  triggerBreakpoints?: readonly ThemerBreakpoint[]
  /**
   * Physical screen corner for the floating trigger button at a 16 px inset
   * (default `"bottom-right"`). The user's choice in Settings wins over this
   * default.
   */
  triggerCorner?: ThemerTriggerCorner
  /**
   * Physical edge where sidebar Themer layouts (`"workspace"`, `"overlay"`,
   * `"push"`) dock by default (default `"left"`). When `"right"`, Push sets
   * `margin-right` and `--themer-inset-right` on `<html>`. The user's choice
   * in Settings wins over this default.
   */
  sidebarSide?: ThemerSidebarSide
  /**
   * Viewport edge where the `"toolbar"` Themer layout anchors by default
   * (default `"top"`). When `"bottom"`, panel popups, the Preset picker, and
   * the overflow menu open upward. The user's choice in Settings wins over
   * this default.
   */
  toolbarPosition?: ThemerToolbarPosition
  /**
   * Appearance of the Themer UI itself (default `"default"`):
   * - `"default"`: keeps the Themer UI in its own default neutral light/dark
   *   theme, isolated from the Theme being edited (while Preview surfaces and
   *   the Host page always show the active Theme).
   * - `"active"`: styles the Themer UI with the active Theme being edited.
   *
   * The user's choice in Settings wins over this default.
   */
  themerTheme?: ThemerTheme
  /** Z-index of the Themer UI and the trigger (default: the Themer's own layers). */
  zIndex?: number
  /**
   * Prefix of the localStorage keys the Themer persists to (default
   * `"themercn"`):
   * - `<storageNamespace>:editor`: the edited Theme;
   * - `<storageNamespace>:preferences`: Themer UI choices (layout, colour
   *   format, preview tab, sidebar state, override on/off);
   * - `<storageNamespace>:color-mode`: the light/dark mode, saved only when
   *   the Themer owns the mode (`colorMode` and `onColorModeChange` unset).
   *
   * Give `getThemerHeadScript` / `<ThemerHeadScript>` the same value. It may
   * change at runtime (per tenant or user): the Themer then shows what the
   * new namespace stored, or your default Preset when it stored nothing, and
   * the undo history starts empty.
   */
  storageNamespace?: string
  /**
   * Controlled light/dark mode, for a Host app with its own mode state (a
   * theme library). Pass it with `onColorModeChange`; the Host keeps the
   * `.dark` class on `<html>`. Leave both unset and the Themer toggles `.dark`
   * on `<html>` itself and follows changes made by anyone else.
   */
  colorMode?: ThemerColorMode
  /** Called with the mode the user switched to, in controlled mode. */
  onColorModeChange?: (mode: ThemerColorMode) => void
  /**
   * Font catalog endpoint, answering
   * `GET ?q=&category=&limit=&offset=` with
   * `{ fonts, total, offset, limit, hasMore }`. Unset: the font picker
   * searches the bundled list in the browser.
   */
  fontCatalogEndpoint?: string
}

/**
 * What `<Themer>` passes to the internal ThemerProvider: the editor-facing
 * props (everything but storage and mode, which the Themer handles itself).
 */
export type ThemerConfig = Omit<
  ThemerProps,
  "storageNamespace" | "colorMode" | "onColorModeChange"
>

export interface ThemerContextValue {
  /** Current configuration: the host's `config` merged over the defaults. */
  config: ThemerConfig
  /** Active localStorage namespace prefix (`ThemerProps.storageNamespace`). */
  storageNamespace: string
}
