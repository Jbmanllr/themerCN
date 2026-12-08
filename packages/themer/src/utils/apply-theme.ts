// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// Writes the editor's theme onto a live document: the host page's <html> and
// the Live preview iframe's (same-origin) document go through the same code.
//
// Why it differs from tweakcn: the hosts' stylesheets are not tweakcn's.
// - Colours are applied verbatim. Hosts declare `--color-x: var(--x)` in
//   `@theme inline`, so any valid CSS colour (oklch, hex, hsl) works; forcing
//   hsl() as tweakcn does would rewrite the host's own oklch values.
// - Letter-spacing has no host reader, so it is applied as the root element's
//   `letter-spacing` plus `--tracking-*` derived from it (the same offsets as
//   tweakcn's app/globals.css), which Tailwind's tracking utilities read.
// - Shadows: Tailwind compiles `.shadow-*` with literal values, so setting
//   `--shadow-*` alone changes nothing. One injected
//   `<style data-themer-overrides>` per document points each utility's
//   `--tw-shadow` at the variable, keeping Tailwind's ring/inset composition.
//   Its rules are `!important`, so the host's own variant shadow rules
//   (`hover:shadow-md`, `data-active:shadow-sm`) are mirrored into it too, and
//   the sheet is written again when the document's stylesheet count changes
//   (a CSS chunk that loaded later). The walk skips the Themer's own sheets
//   (the override sheet and `<style data-themer-style>`).
//   Written only when the shadow inputs differ from the library defaults (a
//   preset that declares shadows, or an edit): a preset without shadows, such
//   as a host brand preset, keeps the host's own Tailwind shadow scale.
// - Host extra colours (ThemerProps.extraColors) are ordinary style keys:
//   written as `--key` when the theme sets them, absent (the host's CSS
//   shows) when it does not.
// - Diffed write: the value last written for each property is recorded per
//   element, so an apply writes only the properties whose value changed,
//   removes only the ones the new theme dropped, and removal takes away
//   exactly what was set. An element without a record (a first apply, a new
//   Live frame document, a record lost to a hot reload) gets the whole theme.
//   Accepted trade-off: an outside write to a Theme property on <html>
//   persists until that value changes, the Theme is removed, or the document
//   is new, since an unchanged value is never written again.
// - The property map is built once per ThemeEditorState and mode and shared
//   by the Host page and the Live frame (read-only). The shadow scale, the
//   only step that parses a colour, is memoised per mode on its shadow inputs,
//   so an edit that touches no shadow input parses nothing.
//
// Contract: the colour mode's owner (the Host app, or an uncontrolled
// Themer's ColorModeProvider) sets `.dark` in every themed document, so this
// module never toggles it. The override sheet exists only while a `--shadow-*`
// variable is written, and removing the theme removes the sheet with it.
//
// See: packages/themer/ARCHITECTURE.md ("Applying a theme").
import type { StoreApi } from "zustand"
import {
  RESTORE_STYLE_ID,
  THEMER_BRIDGE_ATTRIBUTE,
  THEMER_SIM_ATTRIBUTE,
  THEMER_STYLE_ATTRIBUTE,
  THEMER_TOKENS_ATTRIBUTE,
  TRACKING_OFFSETS,
} from "../config/constants"
import { defaultLightStyles } from "../config/defaults"
import { getExtraColorKeys } from "../config/extra-colors"
import type { ThemeEditorState, ThemeMode } from "../types"
import { KNOWN_DATA_UI_ATTRIBUTES } from "../types/design-axes"
import { FAMILY_OVERRIDE_SCHEMA } from "../types/families"
import { SHADOW_INPUT_KEYS } from "../types/theme"
import { getRuntimeBridgeCss } from "./css-bridge"
import {
  KNOWN_DERIVED_GLOBAL_PROPERTIES,
  computeThemeAttributes,
  deriveSurfaceProperties,
  hasOwnShadowsForMode,
} from "./derive-surface"
import { clearThemeFonts, setThemeFonts } from "./font-links"
import { getThemeFonts } from "./font-names"
import { SHADOW_SCALE_KEYS, getShadowMap, type ShadowMap } from "./shadows"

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

/**
 * Variant classes the sheet always covers. The sheet's `!important` would
 * otherwise freeze an element on its base size (`shadow-xs hover:shadow-md`
 * never growing); these rules come later and are more specific. Any other
 * variant the host's CSS uses is mirrored from it (collectVariantShadowRules).
 */
const SHADOW_STATE_VARIANTS = [
  ["hover", ":hover"],
  ["focus", ":focus"],
  ["focus-visible", ":focus-visible"],
  ["active", ":active"],
] as const

/**
 * Variant shadow rules of the Themer's own sheet that sit on an element with
 * a base size, as `[selector, size]`. The CSSOM walk skips that sheet, so
 * without these the base size's `!important` would win. The Dashboard
 * preview's section cards: Card's `shadow-md` under the grid's
 * `*:data-[slot=card]:shadow-xs`. The Themer's other variant shadows sit on
 * elements without a base size, or are `shadow-none!`. The selector is
 * Tailwind's compiled one; themer-css.test.ts checks it is in THEMER_CSS.
 */
export const THEMER_VARIANT_SHADOWS = [
  [
    String.raw`:is(.\*\:data-\[slot\=card\]\:shadow-xs > *)[data-slot=card]`,
    "shadow-xs",
  ],
] as const

/**
 * 7-layer cascade shadow overrides (ADR 0006 / #251): ZERO `!important`, ZERO `--_ui-shadow`.
 * - Base `.shadow-*` live in `@layer themer-shadow-base` (below `@layer themer-bridge`),
 *   so stock `<Card>`'s `.shadow-md` follows bridge Finish/Framing shadows while
 *   `<Card className="shadow-xl">` (which strips `.shadow-md` via `cn()`) gets `--shadow-xl`.
 * - State variants (`hover:`, `focus:`, `focus-visible:`, `active:`) + mirrored Host
 *   variant shadows live in `@layer themer-shadow-variants` (above `@layer themer-bridge`),
 *   so `<Card className="md:shadow-xl">` and `hover:shadow-xl` win without touching rings.
 */
export const SHADOW_OVERRIDE_CSS = [
  SHADOW_LAYER_ORDER_CSS,
  "@layer themer-shadow-base {",
  ...SHADOW_SCALE_KEYS.map((name) => `  .${name} { --tw-shadow: var(--${name}); }`),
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

/** The value last written per property, per element (custom properties
 *  keep `--`). An element without a record gets the whole Theme. */
const appliedProperties = new WeakMap<HTMLElement, Map<string, string>>()
/** The `data-ui-*` attributes last written per element (ADR 0004). */
const appliedAttributes = new WeakMap<HTMLElement, Map<string, string>>()
/**
 * The property map per ThemeEditorState and mode, so one Theme state's map is
 * built once and shared by every themed document while any state-level change
 * (styles, mode, or derived properties) produces a fresh map.
 */
const propertyMaps = new WeakMap<
  ThemeEditorState,
  Partial<Record<ThemeMode, Readonly<Record<string, string>>>>
>()
/** The last shadow scale per mode, with the shadow inputs it was built from:
 *  an apply whose shadow inputs did not change parses no colour. */
const shadowScales: Partial<
  Record<ThemeMode, { inputs: string; scale: ShadowMap }>
> = {}
/** The managed dual-mode `<style data-themer-tokens>` per themed document. */
const tokenStyles = new WeakMap<Document, HTMLStyleElement>()
/** Last written CSS string per document (skip-on-no-op when unchanged, e.g. mode toggle). */
const lastTokenCss = new WeakMap<Document, string>()
/** Memoized dual-mode token stylesheet string per ThemeEditorState. */
const tokenSheetCssCache = new WeakMap<ThemeEditorState, string>()
/** Lightweight token-revision listeners per document (preserves `<html> observers = 1`). */
const rootTokenRevisions = new WeakMap<Document, number>()
const rootTokenListeners = new WeakMap<Document, Set<() => void>>()

export function getRootTokenRevision(doc: Document): number {
  return rootTokenRevisions.get(doc) ?? 0
}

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
  return () => {
    set.delete(listener)
    if (set.size === 0) rootTokenListeners.delete(doc)
  }
}

function notifyRootTokenUpdate(doc: Document): void {
  rootTokenRevisions.set(doc, (rootTokenRevisions.get(doc) ?? 0) + 1)
  const listeners = rootTokenListeners.get(doc)
  if (listeners) {
    for (const listener of listeners) listener()
  }
}

function formatDeclarations(entries: readonly (readonly [string, string])[]): string {
  if (entries.length === 0) return ""
  return entries.map(([k, v]) => `  ${k}: ${v};`).join("\n")
}

/**
 * Builds the 3-block `(0,2,0)` dual-mode token stylesheet shared between Host
 * page and Live frame (`WeakMap`-memoized per `ThemeEditorState`):
 * 1. Shared mode-invariant tokens: `:root:root { ... }`
 * 2. Light-divergent tokens (+ `initial` for dark-only keys): `:root:root, [data-ui-mode="light"][data-ui-mode="light"] { ... }`
 * 3. Dark-divergent tokens (+ `initial` for light-only keys): `.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] { ... }`
 */
export function buildTokenSheetCss(themeState: ThemeEditorState): string {
  const cached = tokenSheetCssCache.get(themeState)
  if (cached !== undefined) return cached

  const light = computeThemeProperties(themeState, "light")
  const dark = computeThemeProperties(themeState, "dark")
  const allKeys = new Set([...Object.keys(light), ...Object.keys(dark)])

  const shared: [string, string][] = []
  const lightOnly: [string, string][] = []
  const darkOnly: [string, string][] = []

  for (const key of allKeys) {
    const lv = light[key]
    const dv = dark[key]
    if (lv !== undefined && lv === dv) {
      shared.push([key, lv])
    } else {
      lightOnly.push([key, lv ?? "initial"])
      darkOnly.push([key, dv ?? "initial"])
    }
  }

  const blocks: string[] = []
  if (shared.length > 0) {
    blocks.push(`:root:root {\n${formatDeclarations(shared)}\n}`)
  }
  if (lightOnly.length > 0) {
    blocks.push(
      `:root:root, [data-ui-mode="light"][data-ui-mode="light"] {\n${formatDeclarations(lightOnly)}\n}`
    )
  }
  if (darkOnly.length > 0) {
    blocks.push(
      `.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {\n${formatDeclarations(darkOnly)}\n}`
    )
  }
  blocks.push('[data-ui-mode="light"] { color-scheme: light; }')
  blocks.push('[data-ui-mode="dark"] { color-scheme: dark; }')

  const css = blocks.join("\n")
  tokenSheetCssCache.set(themeState, css)
  return css
}

function ensureTokenStyle(doc: Document, css: string): boolean {
  const existing = tokenStyles.get(doc)
  const connected = existing?.isConnected === true
  if (connected && lastTokenCss.get(doc) === css) return false

  if (existing && connected) {
    existing.textContent = css
  } else {
    const style = doc.createElement("style")
    style.setAttribute(THEMER_TOKENS_ATTRIBUTE, "")
    style.textContent = css
    doc.head.appendChild(style)
    tokenStyles.set(doc, style)
  }
  lastTokenCss.set(doc, css)
  notifyRootTokenUpdate(doc)
  return true
}

function removeTokenStyle(doc: Document | null | undefined): void {
  if (!doc) return
  const had = tokenStyles.has(doc)
  tokenStyles.get(doc)?.remove()
  tokenStyles.delete(doc)
  lastTokenCss.delete(doc)
  if (had) notifyRootTokenUpdate(doc)
}

/** The runtime CSS Bridge `<style>` per themed document. */
const bridgeStyles = new WeakMap<Document, HTMLStyleElement>()
/** The override `<style>` per document. */
const overrideStyles = new WeakMap<Document, HTMLStyleElement>()
/** How many stylesheets the document had when its override was written. */
const overrideSheetCounts = new WeakMap<Document, number>()

function trackingBase(letterSpacing: string): string {
  // `normal` is a keyword calc() cannot take; it equals zero tracking.
  return letterSpacing === "normal" ? "0em" : "var(--letter-spacing)"
}

/** The per-size shadow scale for one mode, built again only when that
 *  mode's shadow inputs changed (the only step that parses a colour). */
function shadowScaleFor(
  themeState: ThemeEditorState,
  mode: ThemeMode
): ShadowMap {
  const styles = themeState.styles[mode]
  const inputs = SHADOW_INPUT_KEYS.map((key) => styles[key] ?? "").join("\0")
  const last = shadowScales[mode]
  if (last?.inputs === inputs) return last.scale
  const scale = getShadowMap(themeState, mode)
  shadowScales[mode] = { inputs, scale }
  return scale
}

function buildThemeProperties(
  themeState: ThemeEditorState,
  mode: ThemeMode
): Record<string, string> {
  const styles = themeState.styles[mode]
  const properties: Record<string, string> = {}

  for (const [key, raw] of Object.entries(styles) as [string, unknown][]) {
    const value = typeof raw === "string" ? raw.trim() : ""
    if (!value || key.startsWith("shadow-")) continue
    // Colours and the common variables alike are valid CSS as stored.
    properties[`--${key}`] = value
  }

  const letterSpacing = styles["letter-spacing"]?.trim()
  if (letterSpacing) {
    properties["letter-spacing"] = letterSpacing
    const base = trackingBase(letterSpacing)
    for (const [name, offset] of TRACKING_OFFSETS) {
      properties[`--tracking-${name}`] = offset
        ? `calc(${base} ${offset})`
        : base
    }
  }

  if (hasOwnShadowsForMode(styles, mode)) {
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
 * Every property the theme writes for one mode, as `property → value`.
 * Pure: the same input gives the same map, so callers and tests can inspect
 * what will be applied without a DOM. The map is built once per Theme state
 * and mode and shared by every themed document, so it is read-only.
 */
export function computeThemeProperties(
  themeState: ThemeEditorState,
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

/** What collectVariantShadowRules reads of a CSSOM rule. */
type CssRuleLike = {
  cssText: string
  selectorText?: string
  style?: { getPropertyValue(property: string): string }
  cssRules?: ArrayLike<CssRuleLike>
  /** A layer block's (or keyframes') name. */
  name?: string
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
    // Unwrap `@layer` so mirrored rules land inside `@layer themer-shadow-variants`;
    // preserve `@media`, `@supports`, and `@container` wrappers.
    if (typeof rule.name === "string") out.push(...inner)
    else {
      const prelude = rule.cssText.slice(0, rule.cssText.indexOf("{")).trim()
      out.push(`${prelude} {\n${inner.join("\n")}\n}`)
    }
  }
}

/**
 * A sheet the Themer wrote: the override sheet itself, the Themer's own CSS,
 * the runtime CSS Bridge sheet, the managed token sheet, or transient OS simulator sheets.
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

/**
 * Mounts the static runtime CSS Bridge sheet once per themed document.
 * Checks `--themer-tier-a-radii: 1` once at mount so Tier A Hosts omit
 * `BRIDGE_RADII_FALLBACK_CSS` while unpatched Hosts receive it automatically.
 */
function ensureBridgeStyle(doc: Document): void {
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

  const style = doc.createElement("style")
  style.setAttribute(THEMER_BRIDGE_ATTRIBUTE, "")
  style.textContent = getRuntimeBridgeCss({ tierARadii })
  doc.head.appendChild(style)
  bridgeStyles.set(doc, style)
}

function removeBridgeStyle(doc: Document | null | undefined): void {
  if (!doc) return
  bridgeStyles.get(doc)?.remove()
  bridgeStyles.delete(doc)
}

/**
 * The host's variant shadow rules (`hover:shadow-md` inside its @media,
 * `data-active:shadow-sm`), pointed at the theme's variables like the fixed
 * part. Tailwind inlines shadow values, so without these a compound or
 * variant-only class would show the stock shadow, or lose to the base
 * size's `!important`. Base classes, `shadow-none`, arbitrary values and
 * opacity modifiers are left alone; a cross-origin sheet cannot be read,
 * and the Themer's own sheets are skipped.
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
  overrideStyles.get(doc)?.remove()
  overrideStyles.delete(doc)
  overrideSheetCounts.delete(doc)
}

/**
 * Adjust the cached stylesheet count for `doc` when a Themer-owned `<style>`
 * sheet skipped by `isThemerSheet` (such as `<style data-themer-sim>`) is
 * appended or removed after `ensureOverrideStyle` ran, preventing redundant
 * CSSOM walks and override sheet writes (ADR 0002).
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
  themeState: ThemeEditorState,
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
 * (preserving `data-ui-isolate` and all non-Theme attributes). Called by
 * `ThemerProvider` when Theme override is disabled.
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

/**
 * Apply the theme's dual-mode tokens via managed `<style data-themer-tokens>`
 * (ZERO inline `html.style` writes so localized `.dark` / `[data-ui-mode]`
 * islands render live!) plus diffed `data-ui-*` attributes and layered shadow overrides.
 */
export function applyThemeToElement(
  themeState: ThemeEditorState,
  element: HTMLElement
): void {
  const doc = element.ownerDocument
  const tokenCss = buildTokenSheetCss(themeState)
  // Mount `<style data-themer-tokens>` BEFORE `ensureOverrideStyle` snapshots stylesheet count.
  ensureTokenStyle(doc, tokenCss)
  applyThemeAttributes(themeState, element)

  const hasOwnShadows =
    hasOwnShadowsForMode(themeState.styles.light, "light") ||
    hasOwnShadowsForMode(themeState.styles.dark, "dark")
  if (hasOwnShadows) {
    ensureOverrideStyle(doc)
  } else {
    removeOverrideStyle(doc)
  }
}

const KNOWN_FAMILY_VAR_PROPERTIES: readonly string[] = Object.values(
  FAMILY_OVERRIDE_SCHEMA
).flatMap((schema) =>
  Object.values(schema)
    .filter(
      (descriptor): descriptor is Extract<typeof descriptor, { kind: "var" }> =>
        descriptor.kind === "var"
    )
    .map((descriptor) => descriptor.cssVar)
)

/**
 * Fallback for an element this module has no record of (its state was lost,
 * e.g. to a hot reload): every property a theme with the default keys or
 * the registered extra colours can write. Other inline variables on the
 * element are not the editor's.
 */
function knownThemeProperties(): string[] {
  const keys = new Set<string>(["letter-spacing"])
  for (const key of [
    ...Object.keys(defaultLightStyles),
    ...getExtraColorKeys(),
  ]) {
    if (!key.startsWith("shadow-")) keys.add(`--${key}`)
  }
  for (const key of SHADOW_SCALE_KEYS) keys.add(`--${key}`)
  for (const [name] of TRACKING_OFFSETS) keys.add(`--tracking-${name}`)
  for (const key of KNOWN_DERIVED_GLOBAL_PROPERTIES) keys.add(key)
  for (const key of KNOWN_FAMILY_VAR_PROPERTIES) keys.add(key)
  return [...keys]
}

/**
 * Remove the theme from an element: what was last applied to it, or every
 * property and `data-ui-*` attribute a theme can write when it has no record.
 * Also removes its document's shadow override sheet.
 */
export function removeThemeFromElement(element: HTMLElement): void {
  const recorded = appliedProperties.get(element)
  if (recorded) {
    for (const key of recorded.keys()) element.style.removeProperty(key)
    appliedProperties.delete(element)
  }

  const recordedAttrs = appliedAttributes.get(element)
  const attrTargets = recordedAttrs
    ? [...recordedAttrs.keys()]
    : KNOWN_DATA_UI_ATTRIBUTES
  for (const name of attrTargets) {
    if (isManagedUiAttribute(name)) element.removeAttribute(name)
  }
  appliedAttributes.delete(element)

  removeTokenStyle(element.ownerDocument)
  removeOverrideStyle(element.ownerDocument)
}

/**
 * Apply the theme to a whole document: variables on its <html>, the shadow
 * override sheet in its <head> and the theme's Google fonts (fonts are per
 * document, so a frame needs its own links). The head script's restore sheet
 * (RESTORE_STYLE_ID) in that document is removed: the theme applied here
 * replaces it. The `dark` class is the colour mode owner's: never toggled.
 */
function applyThemeToDocument(doc: Document, themeState: ThemeEditorState) {
  applyThemeToElement(themeState, doc.documentElement)
  doc.getElementById(RESTORE_STYLE_ID)?.remove()
  setThemeFonts(doc, getThemeFonts(themeState.styles).families)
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
  StoreApi<{ themeState: ThemeEditorState }>,
  "getState" | "subscribe"
>

/**
 * Theme one document for as long as the caller keeps it running: apply the
 * store's current Theme with its fonts (removing the head script's restore
 * sheet), then again on every Theme state change. The returned stop ends the
 * subscription and removes the Theme, the shadow override sheet and the
 * Theme fonts from the document. The caller decides when it runs (while the
 * Theme override is on); one instance themes one document: the provider runs
 * one on the Host page, the Live view one per Live frame document.
 * The `dark` class in a themed document is the colour mode owner's, so it
 * is never toggled here.
 *
 * A document that is gone (its frame navigated away or was removed) is not
 * themed: an apply to it is skipped, and the caller starts a new instance on
 * the new document. Stopping still removes what was written to it. Any error
 * from an apply to a live document is the caller's.
 */
export function startThemedDocument(
  doc: Document,
  store: ThemeStateSource
): () => void {
  const apply = (themeState: ThemeEditorState) => {
    if (isGone(doc)) return
    ensureBridgeStyle(doc)
    applyThemeToDocument(doc, themeState)
  }

  apply(store.getState().themeState)
  const unsubscribe = store.subscribe((next, previous) => {
    if (next.themeState !== previous.themeState) apply(next.themeState)
  })
  return () => {
    unsubscribe()
    removeThemeFromDocument(doc)
  }
}
