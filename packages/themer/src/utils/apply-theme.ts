// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// Writes the editor's Theme onto a live document: the Host page's document and
// the Live preview iframe's (same-origin) document go through the same code.
//
// Architecture (ADR 0006):
// - Zero inline Theme property writes on `<html>`. All raw and derived CSS
//   custom properties (plus non-neutral bare `letter-spacing`) are emitted
//   atomically into one managed dual-mode `<style data-themer-tokens>` sheet
//   per document with three `(0,2,0)` blocks:
//   - `:root:root` (shared tokens across light and dark)
//   - `:root:root, [data-ui-mode="light"][data-ui-mode="light"]` (light +
//     opposing-mode `initial` resets for dark-only tokens)
//   - `.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"]` (dark +
//     opposing-mode `initial` resets for light-only tokens)
//   plus island-only `[data-ui-mode="light"]` / `[data-ui-mode="dark"]`
//   `color-scheme` rules (never on `:root:root` or `.dark.dark`, preserving
//   unpatched Host app isolation) and omitting neutral zero `letter-spacing`.
// - `buildTokenSheetCss(themeState)` is `WeakMap`-memoized on `ThemeState` so
//   Host page and Live frame share one string and mode toggles skip the DOM
//   write completely (`0` token-sheet writes, `0` inline property writes).
// - Root token-revision seam (`getRootTokenRevision` / `subscribeRootTokenUpdates`)
//   notifies the shared root computed-style observer (`html-attribute-observer.ts`)
//   only when `<style data-themer-tokens>` changes, keeping `<html> observers === 1`.
// - Unified transient preview seam: `startThemedDocument` renders
//   `previewThemeState ?? themeState` through the existing single subscription.
// - Shadows: 7-layer cascade `<style data-themer-overrides>` mounted AFTER
//   `<style data-themer-bridge>` and `<style data-themer-tokens>` (and AFTER
//   removing `<style id="themercn-restore">`), skipping all Themer-owned sheets
//   during CSSOM walks.
//
// Contract: the colour mode's owner (the Host app, or an uncontrolled
// Themer's ColorModeProvider) sets `.dark` in every themed document, so this
// module never toggles it. The override sheet exists only while a mode has own
// shadows, and removing the Theme removes the token sheet, override sheet,
// managed `data-ui-*` attributes, and Theme font links cleanly.
//
// See: packages/themer/ARCHITECTURE.md ("Applying a theme").
import type { StoreApi } from "zustand"
import {
  RESTORE_STYLE_ID,
  THEMER_BRIDGE_ATTRIBUTE,
  THEMER_SIM_ATTRIBUTE,
  THEMER_TOKENS_ATTRIBUTE,
  TRACKING_OFFSETS,
} from "../config/constants"
import { THEMER_STYLE_ATTRIBUTE } from "../config/themer-style-attribute"
import type { ThemeMode, ThemeState } from "../types"
import { KNOWN_DATA_UI_ATTRIBUTES } from "../types/design-axes"
import { FONT_SLOT_KEYS, FONT_SLOT_TO_CSS_KEY } from "../types/theme"
import { getRuntimeBridgeCss } from "./css-bridge"
import {
  computeThemeAttributes,
  deriveSurfaceProperties,
  hasOwnShadowsForMode,
} from "./derive-surface"
import { clearThemeFonts, setThemeFonts } from "./font-links"
import { getThemeFonts, resolveModeFonts } from "./font-names"
import {
  SHADOW_SCALE_KEYS,
  getShadowMap,
  resolveModeShadowInputs,
  type ShadowMap,
} from "./shadows"

export {
  THEMER_BRIDGE_ATTRIBUTE,
  THEMER_TOKENS_ATTRIBUTE,
  computeThemeAttributes,
}

const SHADOW_LAYER_ORDER_CSS =
  "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"

/** Tailwind shadow utilities the override sheet rewires, by variable name. */
const SHADOW_VARIABLE_SET: ReadonlySet<string> = new Set(SHADOW_SCALE_KEYS)

export const THEMER_OVERRIDES_ATTRIBUTE = "data-themer-overrides"

const SAFE_PROP_KEY_RE = /^(?:--)?[a-zA-Z0-9-]+$/
const UNSAFE_CSS_VALUE_RE = /[{};<>\\\r\n\f]|\/\*|\*\//
const NEUTRAL_LETTER_SPACING_RE = /^(?:0(?:em|px|rem)?|normal)$/i

/**
 * Variant classes covered statically inside `@layer themer-shadow-variants`
 * (above `@layer themer-bridge`). Any other responsive/container/variant
 * shadow rule in the Host's CSS is mirrored into the same layer by
 * `collectVariantShadowRules`.
 */
const SHADOW_STATE_VARIANTS = [
  ["hover", ":hover"],
  ["focus", ":focus"],
  ["focus-visible", ":focus-visible"],
  ["active", ":active"],
] as const

/**
 * 7-layer cascade shadow overrides (ADR 0006): zero `!important`, zero
 * `--_ui-shadow`, leaving `--tw-ring-shadow` and `--tw-inset-shadow` untouched.
 * - Base `.shadow-*` live in `@layer themer-shadow-base` (below
 *   `@layer themer-bridge`), so stock `<Card>` `.shadow-md` takes Finish/Framing
 *   shadows while explicit `<Card className="shadow-xl">` wins cleanly.
 * - State variants (`hover:`, `focus:`, `focus-visible:`, `active:`) + mirrored
 *   Host responsive/container/variant shadow rules live in
 *   `@layer themer-shadow-variants` (above `@layer themer-bridge`).
 */
export const SHADOW_OVERRIDE_CSS = [
  SHADOW_LAYER_ORDER_CSS,
  "@layer themer-shadow-base {",
  ...SHADOW_SCALE_KEYS.map(
    (name) => `  .${name} { --tw-shadow: var(--${name}); }`
  ),
  "}",
  "@layer themer-shadow-variants {",
  ...SHADOW_STATE_VARIANTS.flatMap(([variant, pseudo]) =>
    SHADOW_SCALE_KEYS.map(
      (name) =>
        `  .${variant}\\:${name}${pseudo} { --tw-shadow: var(--${name}); }`
    )
  ),
  "}",
].join("\n")

/** The `data-ui-*` attributes last written per element (ADR 0004). */
const appliedAttributes = new WeakMap<HTMLElement, Map<string, string>>()
/**
 * The property map per ThemeState and mode, so one Theme state's map is built
 * once and shared by every themed document while any state-level change
 * produces a fresh map.
 */
const propertyMaps = new WeakMap<
  ThemeState,
  Partial<Record<ThemeMode, Readonly<Record<string, string>>>>
>()
/** Dual-mode `<style data-themer-tokens>` CSS memoized per `ThemeState`. */
const tokenSheetCssCache = new WeakMap<ThemeState, string>()
/** The last shadow scale per mode, with the shadow inputs it was built from:
 *  an apply whose shadow inputs did not change parses no colour. */
const shadowScales: Partial<
  Record<ThemeMode, { inputs: string; scale: ShadowMap }>
> = {}
/** The runtime CSS Bridge `<style>` per themed document. */
const bridgeStyles = new WeakMap<Document, HTMLStyleElement>()
/** The managed dual-mode token `<style data-themer-tokens>` per themed document. */
const tokenStyles = new WeakMap<Document, HTMLStyleElement>()
/** Last token CSS written to a document's managed token sheet (skips mode-toggle no-ops). */
const lastTokenCss = new WeakMap<Document, string>()
/** Monotonic token-sheet revision per document (feeds `useRootComputedStyle` cache key). */
const rootTokenRevisions = new WeakMap<Document, number>()
/** Subscribers notified whenever a document's managed token sheet changes or is removed. */
const rootTokenListeners = new WeakMap<Document, Set<() => void>>()
/** The override `<style>` per document. */
const overrideStyles = new WeakMap<Document, HTMLStyleElement>()
/** How many stylesheets the document had when its override was written. */
const overrideSheetCounts = new WeakMap<Document, number>()

/** Current revision counter of `doc`'s managed `<style data-themer-tokens>` sheet. */
export function getRootTokenRevision(doc: Document): number {
  return rootTokenRevisions.get(doc) ?? 0
}

/**
 * Subscribe to updates of `doc`'s managed `<style data-themer-tokens>` sheet.
 * Attached by `hooks/html-attribute-observer.ts` only while computed-style
 * listeners exist so `<html>` stays at a single `MutationObserver`.
 */
export function subscribeRootTokenUpdates(
  doc: Document,
  listener: () => void
): () => void {
  let set = rootTokenListeners.get(doc)
  if (!set) {
    set = new Set()
    rootTokenListeners.set(doc, set)
  }
  set.add(listener)
  let active = true
  return () => {
    if (!active) return
    active = false
    set.delete(listener)
    if (set.size === 0 && rootTokenListeners.get(doc) === set) {
      rootTokenListeners.delete(doc)
    }
  }
}

function notifyRootTokenUpdate(doc: Document): void {
  rootTokenRevisions.set(doc, (rootTokenRevisions.get(doc) ?? 0) + 1)
  const listeners = rootTokenListeners.get(doc)
  if (!listeners || listeners.size === 0) return
  for (const listener of [...listeners]) {
    listener()
  }
}

function trackingBase(letterSpacing: string): string {
  // `normal` is a keyword calc() cannot take; it equals zero tracking.
  return letterSpacing === "normal" ? "0em" : "var(--letter-spacing)"
}

/** The per-size shadow scale for one mode, built again only when that
 *  mode's shadow inputs changed (the only step that parses a colour). */
function shadowScaleFor(themeState: ThemeState, mode: ThemeMode): ShadowMap {
  const resolved = resolveModeShadowInputs(themeState.finish.shadows, mode)
  const inputs = `${resolved.color}\0${resolved.opacity}\0${resolved.blur}\0${resolved.spread}\0${resolved.offsetX}\0${resolved.offsetY}`
  const last = shadowScales[mode]
  if (last?.inputs === inputs) return last.scale
  const scale = getShadowMap(themeState, mode)
  shadowScales[mode] = { inputs, scale }
  return scale
}

function buildThemeProperties(
  themeState: ThemeState,
  mode: ThemeMode
): Record<string, string> {
  const properties: Record<string, string> = {}

  for (const [key, raw] of Object.entries(themeState.color[mode]) as [
    string,
    unknown,
  ][]) {
    const value = typeof raw === "string" ? raw.trim() : ""
    if (!value) continue
    properties[`--${key}`] = value
  }

  const modeFonts = resolveModeFonts(themeState.typography, mode)
  for (const slot of FONT_SLOT_KEYS) {
    const value = modeFonts[slot].trim()
    if (value) properties[`--${FONT_SLOT_TO_CSS_KEY[slot]}`] = value
  }

  const radius = themeState.framing.radius.trim()
  if (radius) properties["--radius"] = radius
  const spacing = themeState.framing.spacing.trim()
  if (spacing) properties["--spacing"] = spacing

  const letterSpacing = themeState.typography.letterSpacing.trim()
  if (letterSpacing) {
    properties["--letter-spacing"] = letterSpacing
    // Omit neutral zero/`normal` bare `letter-spacing` so unpatched Host app
    // computed styles stay untouched (ADR 0006 / isolation contract).
    if (!NEUTRAL_LETTER_SPACING_RE.test(letterSpacing)) {
      properties["letter-spacing"] = letterSpacing
    }
    const base = trackingBase(letterSpacing)
    for (const [name, offset] of TRACKING_OFFSETS) {
      properties[`--tracking-${name}`] = offset
        ? `calc(${base} ${offset})`
        : base
    }
  }

  if (hasOwnShadowsForMode(themeState.finish.shadows, mode)) {
    for (const [key, value] of Object.entries(shadowScaleFor(themeState, mode)))
      if (value) properties[`--${key}`] = value
  }

  const derived = deriveSurfaceProperties(themeState, mode)
  for (const [key, value] of Object.entries(derived.properties)) {
    properties[key] = value
  }

  return properties
}

/**
 * Every property the Theme emits for one mode, as `property → value`.
 * Pure: the same input gives the same map, so callers and tests can inspect
 * what will be emitted without a DOM. The map is built once per Theme state
 * and mode and shared by every themed document, so it is read-only.
 */
export function computeThemeProperties(
  themeState: ThemeState,
  mode: ThemeMode = themeState.currentMode
): Readonly<Record<string, string>> {
  const cached = propertyMaps.get(themeState)?.[mode]
  if (cached) return cached
  const properties = Object.freeze(buildThemeProperties(themeState, mode))
  propertyMaps.set(themeState, {
    ...propertyMaps.get(themeState),
    [mode]: properties,
  })
  return properties
}

function isSafeDeclaration(key: string, value: string): boolean {
  return SAFE_PROP_KEY_RE.test(key) && !UNSAFE_CSS_VALUE_RE.test(value)
}

/**
 * Build the dual-mode `<style data-themer-tokens>` CSS string for `themeState`,
 * memoized per `ThemeState` identity via `WeakMap` so Host page and Live frame
 * share one string. Emits three `(0,2,0)` blocks (with opposing-mode `initial`
 * resets for live `[data-ui-mode]` theme islands) plus island-only
 * `color-scheme` declarations.
 */
export function buildTokenSheetCss(themeState: ThemeState): string {
  const cached = tokenSheetCssCache.get(themeState)
  if (cached !== undefined) return cached

  const lightProps = computeThemeProperties(themeState, "light")
  const darkProps = computeThemeProperties(themeState, "dark")

  const commonDecls: string[] = []
  const lightDecls: string[] = []
  const darkDecls: string[] = []

  for (const [key, lightVal] of Object.entries(lightProps)) {
    if (!isSafeDeclaration(key, lightVal)) continue
    const darkVal = darkProps[key]
    if (darkVal === lightVal) {
      commonDecls.push(`  ${key}: ${lightVal};`)
    } else {
      lightDecls.push(`  ${key}: ${lightVal};`)
      if (darkVal === undefined) {
        darkDecls.push(`  ${key}: initial;`)
      }
    }
  }

  for (const [key, darkVal] of Object.entries(darkProps)) {
    if (!isSafeDeclaration(key, darkVal)) continue
    if (lightProps[key] === darkVal) continue
    darkDecls.push(`  ${key}: ${darkVal};`)
    if (!(key in lightProps)) {
      lightDecls.push(`  ${key}: initial;`)
    }
  }

  const css = [
    `:root:root {\n${commonDecls.join("\n")}\n}`,
    `:root:root, [data-ui-mode="light"][data-ui-mode="light"] {\n${lightDecls.join("\n")}\n}`,
    `.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {\n${darkDecls.join("\n")}\n}`,
    `[data-ui-mode="light"] { color-scheme: light; }`,
    `[data-ui-mode="dark"] { color-scheme: dark; }`,
  ].join("\n")

  tokenSheetCssCache.set(themeState, css)
  return css
}

/** What collectVariantShadowRules reads of a CSSOM rule. */
type CssRuleLike = {
  cssText: string
  selectorText?: string
  style?: { getPropertyValue(property: string): string }
  cssRules?: ArrayLike<CssRuleLike>
  /** A layer block's (or keyframes') name. */
  name?: string
  /** A `@container` rule's optional container name (`CSSContainerRule.containerName`). */
  containerName?: string
  /** A `@container` rule's query (`CSSContainerRule.containerQuery`). */
  containerQuery?: string
}

/**
 * A class in a selector as the CSSOM serializes it: `\:`-style escapes, and
 * a hex escape for a leading digit (`2xl:shadow-md` is `.\32 xl\:shadow-md`).
 */
const SELECTOR_CLASS = /\.((?:\\[\da-f]{1,6} ?|\\.|[\w-])+)/gi
const CSS_ESCAPE = /\\(?:([\da-f]{1,6}) ?|(.))/gi

function unescapeClass(escaped: string): string {
  return escaped.replace(
    CSS_ESCAPE,
    (_, hex: string | undefined, char: string | undefined) =>
      hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : (char ?? "")
  )
}

/** The one shadow size a rule's variant classes set, if any (including `shadow-none`). */
function variantShadowSize(selectorText: string): string | null {
  let size: string | null = null
  for (const [, escaped = ""] of selectorText.matchAll(SELECTOR_CLASS)) {
    const unescaped = unescapeClass(escaped)
    const colon = unescaped.lastIndexOf(":")
    const found = colon >= 0 ? unescaped.slice(colon + 1) : ""
    if (found !== "shadow-none" && !SHADOW_VARIABLE_SET.has(found)) continue
    if (size !== null && size !== found) return null
    size = found
  }
  return size
}

function groupRulePrelude(rule: CssRuleLike): string {
  const brace = rule.cssText.indexOf("{")
  if (brace >= 0) return rule.cssText.slice(0, brace).trim()
  if (rule.containerName !== undefined) {
    const namePart = rule.containerName ? `${rule.containerName} ` : ""
    return `@container ${namePart}${rule.containerQuery ?? ""}`.trim()
  }
  return ""
}

function mirrorShadowRules(rules: ArrayLike<CssRuleLike>, out: string[]) {
  for (const rule of Array.from(rules)) {
    if (rule.selectorText !== undefined) {
      const size = rule.style?.getPropertyValue("--tw-shadow")
        ? variantShadowSize(rule.selectorText)
        : null
      if (size) {
        const value = size === "shadow-none" ? "0 0 #0000" : `var(--${size})`
        out.push(`${rule.selectorText} { --tw-shadow: ${value}; }`)
      }
      continue
    }
    if (!rule.cssRules) continue
    const inner: string[] = []
    mirrorShadowRules(rule.cssRules, inner)
    if (inner.length === 0) continue
    // Unwrap `@layer` blocks so mirrored rules land directly inside
    // `@layer themer-shadow-variants`; preserve `@media`, `@supports`, and
    // `@container` (`CSSContainerRule.containerName`) wrappers.
    if (typeof rule.name === "string" && rule.containerName === undefined) {
      out.push(...inner)
    } else {
      const prelude = groupRulePrelude(rule)
      if (prelude) out.push(`${prelude} {\n${inner.join("\n")}\n}`)
      else out.push(...inner)
    }
  }
}

/**
 * A sheet the Themer wrote: the override sheet itself, the Themer's own CSS,
 * the runtime CSS Bridge sheet, the managed token sheet, or transient OS
 * simulator sheets.
 */
function isThemerSheet(owner: CSSStyleSheet["ownerNode"]): boolean {
  return (
    !!owner &&
    "hasAttribute" in owner &&
    (owner.hasAttribute(THEMER_OVERRIDES_ATTRIBUTE) ||
      owner.hasAttribute(THEMER_STYLE_ATTRIBUTE) ||
      owner.hasAttribute(THEMER_BRIDGE_ATTRIBUTE) ||
      owner.hasAttribute(THEMER_TOKENS_ATTRIBUTE) ||
      owner.hasAttribute(THEMER_SIM_ATTRIBUTE))
  )
}

function findHeadStyle(
  doc: Document,
  attribute: string
): HTMLStyleElement | undefined {
  const children = doc.head?.children
  if (!children) return undefined
  for (const child of Array.from(children)) {
    if (
      "hasAttribute" in child &&
      typeof child.hasAttribute === "function" &&
      child.hasAttribute(attribute)
    ) {
      return child as HTMLStyleElement
    }
  }
  return undefined
}

/**
 * Mounts the static runtime CSS Bridge sheet once per themed document.
 * Checks `--themer-tier-a-radii: 1` once on document mount so Tier A Hosts
 * omit `BRIDGE_RADII_FALLBACK_CSS` while unpatched Hosts receive it cleanly,
 * and omits `WORKSPACE_PREVIEW_BRIDGE_CSS` inside Live frame documents that
 * contain no Workspace canvas.
 * Must run before `ensureOverrideStyle` caches `doc.styleSheets.length` so
 * steady-state edits incur zero extra CSSOM walks or override sheet writes.
 */
function ensureBridgeStyle(
  doc: Document,
  includePreviewMirror?: boolean
): void {
  const existing = bridgeStyles.get(doc)
  if (existing?.isConnected === true) return

  const view = doc.defaultView
  const tierARadii =
    view !== null &&
    typeof view.getComputedStyle === "function" &&
    view
      .getComputedStyle(doc.documentElement)
      .getPropertyValue("--themer-tier-a-radii")
      .trim() === "1"
  const isIframeDoc =
    view !== null && "frameElement" in view && view.frameElement !== null
  const withPreviewMirror = includePreviewMirror ?? !isIframeDoc

  const style = doc.createElement("style")
  style.setAttribute(THEMER_BRIDGE_ATTRIBUTE, "")
  style.textContent = getRuntimeBridgeCss({
    tierARadii,
    includePreviewMirror: withPreviewMirror,
  })
  doc.head.appendChild(style)
  bridgeStyles.set(doc, style)
}

function removeBridgeStyle(doc: Document | null | undefined): void {
  if (!doc) return
  bridgeStyles.get(doc)?.remove()
  bridgeStyles.delete(doc)
}

/**
 * Mounts or atomically updates `<style data-themer-tokens>` in `doc.head`.
 * Skips the write (and skips notifying token-revision listeners) when the
 * connected sheet already holds identical CSS (e.g. Color mode toggle or pure
 * `data-ui-*` framing/axis switch).
 */
function ensureTokenStyle(doc: Document, css: string): void {
  const existing =
    tokenStyles.get(doc) ?? findHeadStyle(doc, THEMER_TOKENS_ATTRIBUTE)
  const connected = existing?.isConnected === true
  if (connected && lastTokenCss.get(doc) === css) {
    tokenStyles.set(doc, existing)
    return
  }

  if (existing && connected) {
    existing.textContent = css
    tokenStyles.set(doc, existing)
  } else {
    const style = doc.createElement("style")
    style.setAttribute(THEMER_TOKENS_ATTRIBUTE, "")
    style.textContent = css
    doc.head.appendChild(style)
    tokenStyles.set(doc, style)
    noteThemerSheetDelta(doc, 1)
  }

  lastTokenCss.set(doc, css)
  notifyRootTokenUpdate(doc)
}

function removeTokenStyle(doc: Document | null | undefined): void {
  if (!doc) return
  const existing =
    tokenStyles.get(doc) ?? findHeadStyle(doc, THEMER_TOKENS_ATTRIBUTE)
  tokenStyles.delete(doc)
  lastTokenCss.delete(doc)
  if (existing) {
    const wasConnected = existing.isConnected
    existing.remove()
    if (wasConnected) {
      noteThemerSheetDelta(doc, -1)
    }
    notifyRootTokenUpdate(doc)
  }
}

/**
 * The host's variant shadow rules (`hover:shadow-md` inside its @media,
 * `data-active:shadow-sm`), pointed at the theme's variables like the fixed
 * part. Tailwind inlines shadow values, so without these a compound or
 * variant-only class would show the stock shadow. Base classes, `shadow-none`,
 * arbitrary values and opacity modifiers are left alone; a cross-origin sheet
 * cannot be read, and the Themer's own sheets are skipped.
 */
function collectVariantShadowRules(doc: Document): string {
  const out: string[] = []
  for (const sheet of Array.from(doc.styleSheets)) {
    if (isThemerSheet(sheet.ownerNode)) continue
    let rules: ArrayLike<CssRuleLike>
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    mirrorShadowRules(rules, out)
  }
  return out.join("\n")
}

/**
 * Writes the override sheet, and writes it again when the document's
 * stylesheets changed since (a CSS chunk loaded), so the next apply covers
 * that chunk's variant rules too.
 */
function ensureOverrideStyle(doc: Document): void {
  const existing = overrideStyles.get(doc)
  const connected = existing?.isConnected === true
  if (connected && overrideSheetCounts.get(doc) === doc.styleSheets.length)
    return

  const mirrored = collectVariantShadowRules(doc)
  const css = mirrored
    ? `${SHADOW_OVERRIDE_CSS}\n@layer themer-shadow-variants {\n${mirrored}\n}`
    : SHADOW_OVERRIDE_CSS
  if (existing && connected) {
    existing.textContent = css
  } else {
    const style = doc.createElement("style")
    style.setAttribute(THEMER_OVERRIDES_ATTRIBUTE, "")
    style.textContent = css
    doc.head.appendChild(style)
    overrideStyles.set(doc, style)
  }
  // Read after the append: the sheet itself is one of the document's.
  overrideSheetCounts.set(doc, doc.styleSheets.length)
}

function removeOverrideStyle(doc: Document | null | undefined): void {
  if (!doc) return
  const existing =
    overrideStyles.get(doc) ?? findHeadStyle(doc, THEMER_OVERRIDES_ATTRIBUTE)
  existing?.remove()
  overrideStyles.delete(doc)
  overrideSheetCounts.delete(doc)
}

/**
 * Adjust the cached stylesheet count for `doc` when a Themer-owned `<style>`
 * sheet skipped by `isThemerSheet` (such as `<style data-themer-sim>` or
 * `<style data-themer-tokens>`) is appended or removed after
 * `ensureOverrideStyle` ran, preventing redundant CSSOM walks and override
 * sheet writes (ADR 0002).
 */
export function noteThemerSheetDelta(doc: Document, delta: number): void {
  if (delta === 0) return
  const recorded = overrideSheetCounts.get(doc)
  if (recorded !== undefined) {
    overrideSheetCounts.set(doc, Math.max(0, recorded + delta))
  }
}

const DATA_UI_PREFIX = "data-ui-"
const DATA_UI_ISOLATE = "data-ui-isolate"
const DATA_UI_MODE = "data-ui-mode"

function isManagedUiAttribute(name: string): boolean {
  return (
    name.startsWith(DATA_UI_PREFIX) &&
    name !== DATA_UI_ISOLATE &&
    name !== DATA_UI_MODE
  )
}

function applyThemeAttributes(
  themeState: ThemeState,
  element: HTMLElement
): void {
  const attributes = computeThemeAttributes(themeState)
  const previous = appliedAttributes.get(element)

  if (previous) {
    for (const name of previous.keys()) {
      if (!(name in attributes)) element.removeAttribute(name)
    }
    for (const [name, value] of Object.entries(attributes)) {
      if (previous.get(name) !== value) element.setAttribute(name, value)
    }
  } else {
    // First apply reconciles with any pre-paint `data-ui-*` attributes written
    // by the head script: remove stale ones and skip already-matching values.
    const existingNames =
      typeof element.getAttributeNames === "function"
        ? element.getAttributeNames().filter(isManagedUiAttribute)
        : KNOWN_DATA_UI_ATTRIBUTES
    for (const name of existingNames) {
      if (!(name in attributes)) element.removeAttribute(name)
    }
    for (const [name, value] of Object.entries(attributes)) {
      if (element.getAttribute(name) !== value) {
        element.setAttribute(name, value)
      }
    }
  }

  appliedAttributes.set(element, new Map(Object.entries(attributes)))
}

/**
 * Remove any pre-paint or applied `data-ui-*` attributes from `element`
 * (preserving `data-ui-isolate`, `data-ui-mode`, and all non-Theme attributes).
 * Called by `ThemerProvider` when Theme override is disabled.
 */
export function clearRestoreAttributes(element: HTMLElement): void {
  const names =
    typeof element.getAttributeNames === "function"
      ? element.getAttributeNames().filter(isManagedUiAttribute)
      : KNOWN_DATA_UI_ATTRIBUTES
  for (const name of names) {
    element.removeAttribute(name)
  }
  appliedAttributes.delete(element)
}

function applyThemeToElementCore(
  themeState: ThemeState,
  element: HTMLElement,
  removeRestoreBeforeOverride: boolean
): void {
  const doc = element.ownerDocument
  ensureTokenStyle(doc, buildTokenSheetCss(themeState))
  applyThemeAttributes(themeState, element)

  if (removeRestoreBeforeOverride) {
    doc.getElementById(RESTORE_STYLE_ID)?.remove()
  }

  const hasOwnShadows =
    hasOwnShadowsForMode(themeState.finish.shadows, "light") ||
    hasOwnShadowsForMode(themeState.finish.shadows, "dark")
  if (hasOwnShadows) {
    ensureOverrideStyle(doc)
  } else {
    removeOverrideStyle(doc)
  }
}

/**
 * Apply the Theme onto an element's document (`<html>`): updates the managed
 * dual-mode `<style data-themer-tokens>` sheet (zero inline `<html>` writes),
 * diffs `data-ui-*` attributes on `element`, and maintains the shadow override
 * sheet when either mode declares own shadows.
 */
export function applyThemeToElement(
  themeState: ThemeState,
  element: HTMLElement
): void {
  applyThemeToElementCore(themeState, element, false)
}

/**
 * Remove the Theme from an element and its document: removes the managed token
 * sheet, managed `data-ui-*` attributes (preserving `data-ui-isolate`,
 * `data-ui-mode`, and all inline Host styles), and the shadow override sheet.
 */
export function removeThemeFromElement(element: HTMLElement): void {
  removeTokenStyle(element.ownerDocument)

  const recordedAttrs = appliedAttributes.get(element)
  const attrTargets = recordedAttrs
    ? [...recordedAttrs.keys()]
    : KNOWN_DATA_UI_ATTRIBUTES
  for (const name of attrTargets) {
    if (isManagedUiAttribute(name)) element.removeAttribute(name)
  }
  appliedAttributes.delete(element)

  removeOverrideStyle(element.ownerDocument)
}

/**
 * Apply the Theme to a whole document: managed dual-mode token sheet, diffed
 * `data-ui-*` attributes on `<html>`, restore-sheet removal before shadow
 * override sheet mounting, and active-mode Theme Google fonts. The `dark` class
 * is the colour mode owner's: never toggled.
 */
function applyThemeToDocument(doc: Document, themeState: ThemeState) {
  applyThemeToElementCore(themeState, doc.documentElement, true)
  const fonts = getThemeFonts(themeState.typography)
  setThemeFonts(
    doc,
    themeState.currentMode === "dark" ? fonts.darkFamilies : fonts.lightFamilies
  )
}

function removeThemeFromDocument(doc: Document): void {
  removeThemeFromElement(doc.documentElement)
  removeBridgeStyle(doc)
  clearThemeFonts(doc)
}

/**
 * Whether a document is no longer shown: browsers drop its window once its
 * frame navigated away or was removed; happy-dom also disconnects its <html>.
 */
function isGone(doc: Document): boolean {
  return doc.defaultView === null || !doc.documentElement.isConnected
}

type ThemeStateSource = Pick<
  StoreApi<{ themeState: ThemeState; previewThemeState?: ThemeState | null }>,
  "getState" | "subscribe"
>

/** Options for `startThemedDocument`. */
export interface StartThemedDocumentOptions {
  /** Override whether `WORKSPACE_PREVIEW_BRIDGE_CSS` is mounted (default: true for Host page, false for iframes). */
  includePreviewMirror?: boolean
}

export function startThemedDocument(
  doc: Document,
  store: ThemeStateSource,
  options?: StartThemedDocumentOptions
): () => void {
  const apply = (themeState: ThemeState) => {
    if (isGone(doc)) return
    ensureBridgeStyle(doc, options?.includePreviewMirror)
    applyThemeToDocument(doc, themeState)
  }

  const effectiveOf = (s: {
    themeState: ThemeState
    previewThemeState?: ThemeState | null
  }) => s.previewThemeState ?? s.themeState

  apply(effectiveOf(store.getState()))
  const unsubscribe = store.subscribe((next, previous) => {
    const nextEffective = effectiveOf(next)
    if (nextEffective !== effectiveOf(previous)) apply(nextEffective)
  })
  return () => {
    unsubscribe()
    removeThemeFromDocument(doc)
  }
}
