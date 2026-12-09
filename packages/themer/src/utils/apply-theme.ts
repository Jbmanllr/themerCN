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
  RESTORE_ATTRS_RECORD,
  RESTORE_STYLE_ID,
  THEMER_BRIDGE_ATTRIBUTE,
  THEMER_PREVIEW_BRIDGE_ATTRIBUTE,
  THEMER_SIM_ATTRIBUTE,
  THEMER_TOKENS_ATTRIBUTE,
  TRACKING_OFFSETS,
  type RestoreAttrsRecordHost,
} from "../config/constants"
import { THEMER_STYLE_ATTRIBUTE } from "../config/themer-style-attribute"
import type { ThemeMode, ThemeState } from "../types"
import { KNOWN_DATA_UI_ATTRIBUTES } from "../types/design-axes"
import { FONT_SLOT_KEYS, FONT_SLOT_TO_CSS_KEY } from "../types/theme"
import {
  BRIDGE_RADII_FALLBACK_CSS,
  TRANSPARENT_OUTER_FRAMING_LIMIT,
  TRANSPARENT_OUTER_FRAMING_SELECTORS,
  getRuntimeBridgeCss,
} from "./css-bridge"
import { isSafeCssValue } from "./css-value-safety"
import {
  computeThemeAttributes,
  deriveSurfaceProperties,
  hasOwnShadowsForMode,
  isHostOwnedOptionalToken,
  isModeBoundProperty,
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
/** Original preexisting Host `data-ui-*` attribute values captured before first mutation (`null` if absent). */
const hostBaselineAttributes = new WeakMap<
  HTMLElement,
  Map<string, string | null>
>()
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
/** Snapshot of non-Themer `CSSStyleSheet` object references when the override was written. */
const overrideSheetSnapshots = new WeakMap<Document, readonly CSSStyleSheet[]>()
/** Documents whose head has been reconciled for orphan override sheets at least once. */
const overrideReconciledDocs = new WeakSet<Document>()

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
  return SAFE_PROP_KEY_RE.test(key) && isSafeCssValue(value)
}

function filterSafeProps(
  props: Readonly<Record<string, string>>
): Record<string, string> {
  const safe: Record<string, string> = {}
  for (const [key, val] of Object.entries(props)) {
    if (isSafeDeclaration(key, val)) safe[key] = val
  }
  return safe
}

/**
 * Build the dual-mode `<style data-themer-tokens>` CSS string for `themeState`,
 * memoized per `ThemeState` identity via `WeakMap` so Host page and Live frame
 * share one string. Emits three `(0,2,0)` blocks (re-emitting mode-bound equal
 * tokens on both modes, scoping single-mode Host-owned optional tokens cleanly
 * without clobbering untouched Host roots, and emitting opposing-mode `initial`
 * resets for live `[data-ui-mode]` theme islands) plus island-only
 * `color-scheme` declarations.
 */
export function buildTokenSheetCss(themeState: ThemeState): string {
  const cached = tokenSheetCssCache.get(themeState)
  if (cached !== undefined) return cached

  const safeLight = filterSafeProps(computeThemeProperties(themeState, "light"))
  const safeDark = filterSafeProps(computeThemeProperties(themeState, "dark"))

  const commonDecls: string[] = []
  const lightDecls: string[] = []
  const darkDecls: string[] = []
  const hostOptLightOnlyDecls: string[] = []
  const hostOptDarkIslandResets: string[] = []
  const hostOptLightIslandResets: string[] = []

  for (const [key, lightVal] of Object.entries(safeLight)) {
    const darkVal = safeDark[key]
    if (darkVal === lightVal) {
      if (isModeBoundProperty(key, lightVal, themeState)) {
        lightDecls.push(`  ${key}: ${lightVal};`)
        darkDecls.push(`  ${key}: ${darkVal};`)
      } else {
        commonDecls.push(`  ${key}: ${lightVal};`)
      }
    } else if (darkVal !== undefined) {
      lightDecls.push(`  ${key}: ${lightVal};`)
    } else if (isHostOwnedOptionalToken(key, themeState)) {
      // Single-mode Host extra colour / one-mode shadow scale: apply on light
      // root & light islands without writing `initial` onto `.dark.dark`.
      hostOptLightOnlyDecls.push(`  ${key}: ${lightVal};`)
      hostOptDarkIslandResets.push(`  ${key}: initial;`)
    } else {
      lightDecls.push(`  ${key}: ${lightVal};`)
      darkDecls.push(`  ${key}: initial;`)
    }
  }

  for (const [key, darkVal] of Object.entries(safeDark)) {
    if (safeLight[key] === darkVal) continue
    darkDecls.push(`  ${key}: ${darkVal};`)
    if (!(key in safeLight)) {
      if (isHostOwnedOptionalToken(key, themeState)) {
        // Leave light `:root` untouched so Host stylesheet value shows; block
        // inheritance into nested light islands at `(0,0,0)`.
        hostOptLightIslandResets.push(`  ${key}: initial;`)
      } else {
        lightDecls.push(`  ${key}: initial;`)
      }
    }
  }

  const blocks = [
    `:root:root {\n${commonDecls.join("\n")}\n}`,
    `:root:root, [data-ui-mode="light"][data-ui-mode="light"] {\n${lightDecls.join("\n")}\n}`,
    `.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {\n${darkDecls.join("\n")}\n}`,
  ]
  if (hostOptLightOnlyDecls.length > 0) {
    blocks.push(
      `:root:not(.dark), [data-ui-mode="light"][data-ui-mode="light"] {\n${hostOptLightOnlyDecls.join("\n")}\n}`,
      `:where([data-ui-mode="dark"]) {\n${hostOptDarkIslandResets.join("\n")}\n}`
    )
  }
  if (hostOptLightIslandResets.length > 0) {
    blocks.push(
      `:where([data-ui-mode="light"]) {\n${hostOptLightIslandResets.join("\n")}\n}`
    )
  }
  blocks.push(
    `[data-ui-mode="light"] { color-scheme: light; }`,
    `[data-ui-mode="dark"] { color-scheme: dark; }`
  )

  const css = blocks.join("\n")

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

type VariantShadowInfo = {
  readonly size: string
  readonly isWildcardCardDescendant: boolean
}

/** The one shadow size a rule's variant classes set, if any (including `shadow-none`). */
function variantShadowInfo(selectorText: string): VariantShadowInfo | null {
  let size: string | null = null
  let isWildcardCardDescendant = false
  for (const [, escaped = ""] of selectorText.matchAll(SELECTOR_CLASS)) {
    const unescaped = unescapeClass(escaped)
    const colon = unescaped.lastIndexOf(":")
    const found = colon >= 0 ? unescaped.slice(colon + 1) : ""
    if (found !== "shadow-none" && !SHADOW_VARIABLE_SET.has(found)) continue
    if (size !== null && size !== found) return null
    size = found
    if (
      (unescaped.startsWith("*:") || unescaped.startsWith("**:")) &&
      selectorText.includes("[data-slot=card]")
    ) {
      isWildcardCardDescendant = true
    }
  }
  return size ? { size, isWildcardCardDescendant } : null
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

const SINGLE_CLASS_SELECTOR_RE =
  /^(\.(?:\\[\da-f]{1,6} ?|\\.|[\w-])+)(::[\w-]+)?$/i

function boostSingleClassSelector(selector: string): string {
  return selector
    .split(",")
    .map((part) => {
      const trimmed = part.trim()
      const match = SINGLE_CLASS_SELECTOR_RE.exec(trimmed)
      if (!match) return trimmed
      const cls = match[1]
      const pseudoEl = match[2] ?? ""
      return `${cls}${cls}${pseudoEl}`
    })
    .join(", ")
}

type DirectShadowEntry =
  | {
      readonly kind: "decl"
      readonly selector: string
      readonly value: string
    }
  | {
      readonly kind: "wrap"
      readonly prelude: string
      readonly children: readonly DirectShadowEntry[]
    }

function renderDirectShadowEntry(
  entry: DirectShadowEntry,
  boostSingleClass: boolean
): string {
  if (entry.kind === "decl") {
    const selector = boostSingleClass
      ? boostSingleClassSelector(entry.selector)
      : entry.selector
    return `${selector} { --tw-shadow: ${entry.value}; }`
  }
  const body = entry.children
    .map((child) => renderDirectShadowEntry(child, boostSingleClass))
    .join("\n")
  return entry.prelude ? `${entry.prelude} {\n${body}\n}` : body
}

interface MirrorBuckets {
  readonly wildcardOut: string[]
  readonly wildcardSelectors: string[]
  readonly directOut: DirectShadowEntry[]
}

function mirrorShadowRules(
  rules: ArrayLike<CssRuleLike>,
  buckets: MirrorBuckets,
  inheritedInfo: VariantShadowInfo | null = null
) {
  for (const rule of Array.from(rules)) {
    const parentSelector = rule.selectorText
    if (parentSelector !== undefined) {
      const ownInfo = variantShadowInfo(parentSelector)
      const effectiveInfo = ownInfo ?? inheritedInfo
      if (effectiveInfo && rule.style?.getPropertyValue("--tw-shadow")) {
        const value =
          effectiveInfo.size === "shadow-none"
            ? "0 0 #0000"
            : `var(--${effectiveInfo.size})`
        if (
          effectiveInfo.isWildcardCardDescendant &&
          effectiveInfo.size !== "shadow-none"
        ) {
          buckets.wildcardOut.push(
            `${parentSelector} { --tw-shadow: ${value}; }`
          )
          buckets.wildcardSelectors.push(parentSelector)
        } else {
          buckets.directOut.push({
            kind: "decl",
            selector: parentSelector,
            value,
          })
        }
      }
      if (rule.cssRules && rule.cssRules.length > 0) {
        const nested: MirrorBuckets = {
          wildcardOut: [],
          wildcardSelectors: [],
          directOut: [],
        }
        mirrorShadowRules(rule.cssRules, nested, effectiveInfo)
        if (nested.wildcardOut.length > 0) {
          buckets.wildcardOut.push(
            `${parentSelector} {\n${nested.wildcardOut.join("\n")}\n}`
          )
          buckets.wildcardSelectors.push(
            ...nested.wildcardSelectors.map((sel) =>
              sel.includes("&")
                ? sel.replaceAll("&", parentSelector)
                : `${parentSelector} ${sel}`
            )
          )
        }
        if (nested.directOut.length > 0) {
          buckets.directOut.push({
            kind: "wrap",
            prelude: parentSelector,
            children: nested.directOut,
          })
        }
      }
      continue
    }
    if (!rule.cssRules) continue
    const inner: MirrorBuckets = {
      wildcardOut: [],
      wildcardSelectors: [],
      directOut: [],
    }
    mirrorShadowRules(rule.cssRules, inner, inheritedInfo)
    if (inner.wildcardOut.length === 0 && inner.directOut.length === 0) continue
    // Unwrap `@layer` blocks so mirrored rules land directly inside
    // `@layer themer-shadow-variants`; preserve `@media`, `@supports`, and
    // `@container` (`CSSContainerRule.containerName`) wrappers.
    if (typeof rule.name === "string" && rule.containerName === undefined) {
      buckets.wildcardOut.push(...inner.wildcardOut)
      buckets.wildcardSelectors.push(...inner.wildcardSelectors)
      buckets.directOut.push(...inner.directOut)
    } else {
      const prelude = groupRulePrelude(rule)
      if (inner.wildcardOut.length > 0) {
        buckets.wildcardOut.push(
          prelude
            ? `${prelude} {\n${inner.wildcardOut.join("\n")}\n}`
            : inner.wildcardOut.join("\n")
        )
        buckets.wildcardSelectors.push(...inner.wildcardSelectors)
      }
      if (inner.directOut.length > 0) {
        buckets.directOut.push({
          kind: "wrap",
          prelude,
          children: inner.directOut,
        })
      }
    }
  }
}

/**
 * A sheet the Themer wrote: the override sheet itself, the Themer's own CSS,
 * the runtime CSS Bridge sheet, the lazy Workspace Preview bridge sheet, the
 * managed token sheet, or transient OS simulator sheets.
 */
function isThemerSheet(owner: CSSStyleSheet["ownerNode"]): boolean {
  return (
    !!owner &&
    "hasAttribute" in owner &&
    (owner.hasAttribute(THEMER_OVERRIDES_ATTRIBUTE) ||
      owner.hasAttribute(THEMER_STYLE_ATTRIBUTE) ||
      owner.hasAttribute(THEMER_BRIDGE_ATTRIBUTE) ||
      owner.hasAttribute(THEMER_PREVIEW_BRIDGE_ATTRIBUTE) ||
      owner.hasAttribute(THEMER_TOKENS_ATTRIBUTE) ||
      owner.hasAttribute(THEMER_SIM_ATTRIBUTE))
  )
}

/** Realm-safe `<style>` element check (works across Live iframe documents). */
function isStyleElement(node: Element): node is HTMLStyleElement {
  return node.tagName.toLowerCase() === "style"
}

/** Locate a Themer-managed `<style>` element in `doc.head` by attribute name. */
export function findHeadStyle(
  doc: Document,
  attribute: string
): HTMLStyleElement | undefined {
  const children = doc.head?.children
  if (!children) return undefined
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i]
    if (
      child &&
      isStyleElement(child) &&
      typeof child.hasAttribute === "function" &&
      child.hasAttribute(attribute)
    ) {
      return child
    }
  }
  return undefined
}

/**
 * Mounts the static runtime Host CSS Bridge sheet once per themed document.
 * Reads `--themer-tier-a-radii: 1` and `--themer-static-bridge: 1` from a
 * single `getComputedStyle(doc.documentElement)` call on mount so:
 * - Static Tier A Hosts (such as `apps/web`, which ships `themer-bridge.css`)
 *   skip duplicating ~225 KB of `HOST_BRIDGE_CSS` entirely.
 * - Static non-Tier-A Hosts receive only `BRIDGE_RADII_FALLBACK_CSS`.
 * - Unpatched Hosts receive `HOST_BRIDGE_CSS` (+ Tier B radii fallbacks).
 * Workspace Preview mirror CSS is lazy-loaded separately by `WorkspaceLayout`
 * into `<style data-themer-preview-bridge>`.
 * Must run before `ensureOverrideStyle` snapshots `doc.styleSheets` so
 * steady-state edits incur zero extra CSSOM walks or override sheet writes.
 */
function ensureBridgeStyle(doc: Document): void {
  const existing =
    bridgeStyles.get(doc) ?? findHeadStyle(doc, THEMER_BRIDGE_ATTRIBUTE)
  if (existing?.isConnected === true) {
    bridgeStyles.set(doc, existing)
    return
  }

  const view = doc.defaultView
  const computed =
    view !== null && typeof view.getComputedStyle === "function"
      ? view.getComputedStyle(doc.documentElement)
      : null
  const tierARadii =
    computed?.getPropertyValue("--themer-tier-a-radii").trim() === "1"
  const staticBridge =
    computed?.getPropertyValue("--themer-static-bridge").trim() === "1"

  if (staticBridge && tierARadii) return

  const css = staticBridge
    ? BRIDGE_RADII_FALLBACK_CSS
    : getRuntimeBridgeCss({ tierARadii })
  if (!css) return

  const style = doc.createElement("style")
  style.setAttribute(THEMER_BRIDGE_ATTRIBUTE, "")
  style.textContent = css
  doc.head.appendChild(style)
  bridgeStyles.set(doc, style)
}

function removeBridgeStyle(doc: Document | null | undefined): void {
  if (!doc) return
  const style =
    bridgeStyles.get(doc) ?? findHeadStyle(doc, THEMER_BRIDGE_ATTRIBUTE)
  style?.remove()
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
    existing.remove()
    notifyRootTokenUpdate(doc)
  }
}

/** Themer-owned `CSSStyleSheet` instances cached for O(1) lookup across browsers and happy-dom. */
const themerStyleSheets = new WeakSet<CSSStyleSheet>()

function isThemerStyleSheet(doc: Document, sheet: CSSStyleSheet): boolean {
  if (themerStyleSheets.has(sheet)) return true
  if (sheet.ownerNode !== undefined) {
    if (isThemerSheet(sheet.ownerNode)) {
      themerStyleSheets.add(sheet)
      return true
    }
    return false
  }
  const children = doc.head?.children
  if (children) {
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i]
      if (child && "sheet" in child && child.sheet === sheet) {
        if (isThemerSheet(child)) {
          themerStyleSheets.add(sheet)
          return true
        }
        return false
      }
    }
  }
  return false
}

function sameNonThemerStyleSheets(
  doc: Document,
  prev: readonly CSSStyleSheet[] | undefined
): boolean {
  if (!prev) return false
  const sheets = doc.styleSheets
  let idx = 0
  for (let i = 0; i < sheets.length; i += 1) {
    const sheet = sheets[i]
    if (!sheet || isThemerStyleSheet(doc, sheet)) continue
    if (idx >= prev.length || prev[idx] !== sheet) return false
    idx += 1
  }
  return idx === prev.length
}

function snapshotNonThemerStyleSheets(doc: Document): CSSStyleSheet[] {
  const sheets = doc.styleSheets
  const snapshot: CSSStyleSheet[] = []
  for (let i = 0; i < sheets.length; i += 1) {
    const sheet = sheets[i]
    if (!sheet || isThemerStyleSheet(doc, sheet)) continue
    snapshot.push(sheet)
  }
  return snapshot
}

/**
 * The host's variant shadow rules (`hover:shadow-md` inside its @media,
 * `data-active:shadow-sm`), pointed at the theme's variables like the fixed
 * part. Tailwind inlines shadow values, so without these a compound or
 * variant-only class would show the stock shadow. Skips disabled and
 * Themer-owned sheets, preserves sheet-level `@media`, walks nested rules, and
 * guards wildcard `*:data-[slot=card]:shadow-*` rules under transparent outer
 * framing wrappers before direct variant rules.
 */
function collectVariantShadowRules(doc: Document): string {
  const wildcardOut: string[] = []
  const wildcardSelectors: string[] = []
  const directOut: DirectShadowEntry[] = []

  for (const sheet of Array.from(doc.styleSheets)) {
    if (sheet.disabled || isThemerStyleSheet(doc, sheet)) continue
    let rules: ArrayLike<CssRuleLike>
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    const sheetBuckets: MirrorBuckets = {
      wildcardOut: [],
      wildcardSelectors: [],
      directOut: [],
    }
    mirrorShadowRules(rules, sheetBuckets)
    const mediaText = sheet.media?.mediaText?.trim()
    const wrapMedia = Boolean(mediaText && mediaText.toLowerCase() !== "all")
    if (sheetBuckets.wildcardOut.length > 0) {
      wildcardOut.push(
        wrapMedia
          ? `@media ${mediaText} {\n${sheetBuckets.wildcardOut.join("\n")}\n}`
          : sheetBuckets.wildcardOut.join("\n")
      )
      wildcardSelectors.push(...sheetBuckets.wildcardSelectors)
    }
    if (sheetBuckets.directOut.length > 0) {
      if (wrapMedia) {
        directOut.push({
          kind: "wrap",
          prelude: `@media ${mediaText}`,
          children: sheetBuckets.directOut,
        })
      } else {
        directOut.push(...sheetBuckets.directOut)
      }
    }
  }

  const out: string[] = [...wildcardOut]
  const hasWildcards = wildcardSelectors.length > 0
  if (hasWildcards) {
    const uniqueWildcard = [...new Set(wildcardSelectors)].join(", ")
    out.push(
      `@scope (${TRANSPARENT_OUTER_FRAMING_SELECTORS.join(", ")}) to (${TRANSPARENT_OUTER_FRAMING_LIMIT}) {\n${uniqueWildcard} { --tw-shadow: 0 0 #0000; }\n}`
    )
  }
  for (const entry of directOut) {
    out.push(renderDirectShadowEntry(entry, hasWildcards))
  }
  return out.join("\n")
}

/**
 * Writes the override sheet, and writes it again when the document's non-Themer
 * stylesheets changed since (a CSS chunk loaded or an equal-length SPA route
 * chunk swapped), so the next apply covers that chunk's variant rules too.
 */
function ensureOverrideStyle(doc: Document): void {
  const existing = overrideStyles.get(doc)
  const connected = existing?.isConnected === true
  if (
    connected &&
    sameNonThemerStyleSheets(doc, overrideSheetSnapshots.get(doc))
  ) {
    return
  }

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
  overrideReconciledDocs.add(doc)
  overrideSheetSnapshots.set(doc, snapshotNonThemerStyleSheets(doc))
}

function removeOverrideStyle(
  doc: Document | null | undefined,
  fullTeardown = false
): void {
  if (!doc) return
  const cached = overrideStyles.get(doc)
  if (cached) {
    cached.remove()
    overrideStyles.delete(doc)
    overrideSheetSnapshots.delete(doc)
    if (fullTeardown) overrideReconciledDocs.delete(doc)
    else overrideReconciledDocs.add(doc)
    return
  }
  if (!fullTeardown && overrideReconciledDocs.has(doc)) return
  findHeadStyle(doc, THEMER_OVERRIDES_ATTRIBUTE)?.remove()
  overrideSheetSnapshots.delete(doc)
  if (fullTeardown) overrideReconciledDocs.delete(doc)
  else overrideReconciledDocs.add(doc)
}

const KNOWN_DATA_UI_SET: ReadonlySet<string> = new Set(KNOWN_DATA_UI_ATTRIBUTES)

function isManagedUiAttribute(name: string): boolean {
  return KNOWN_DATA_UI_SET.has(name)
}

function adoptHeadRestoreBaseline(
  element: HTMLElement
): Map<string, string | null> | undefined {
  const view = element.ownerDocument
    ?.defaultView as RestoreAttrsRecordHost | null
  const raw = view?.[RESTORE_ATTRS_RECORD]
  if (!raw || typeof raw !== "object") return undefined

  const adopted = new Map<string, string | null>()
  for (const [name, value] of Object.entries(raw)) {
    if (!isManagedUiAttribute(name)) continue
    if (value === null || typeof value === "string") {
      adopted.set(name, value)
    }
  }
  delete view[RESTORE_ATTRS_RECORD]
  return adopted.size > 0 ? adopted : undefined
}

function restoreHostAttributes(
  element: HTMLElement,
  baseline: ReadonlyMap<string, string | null>
): void {
  for (const [name, original] of baseline) {
    if (!isManagedUiAttribute(name)) continue
    if (original === null) {
      if (element.hasAttribute(name)) element.removeAttribute(name)
    } else if (element.getAttribute(name) !== original) {
      element.setAttribute(name, original)
    }
  }
}

function applyThemeAttributes(
  themeState: ThemeState,
  element: HTMLElement
): void {
  const attributes = computeThemeAttributes(themeState)
  const previous = appliedAttributes.get(element)

  let baseline = hostBaselineAttributes.get(element)
  if (!baseline) {
    baseline =
      adoptHeadRestoreBaseline(element) ?? new Map<string, string | null>()
    hostBaselineAttributes.set(element, baseline)
  }

  if (previous) {
    for (const name of previous.keys()) {
      if (!(name in attributes)) element.removeAttribute(name)
    }
    for (const [name, value] of Object.entries(attributes)) {
      if (!baseline.has(name)) baseline.set(name, element.getAttribute(name))
      if (previous.get(name) !== value) element.setAttribute(name, value)
    }
  } else {
    // First apply reconciles with any pre-paint `data-ui-*` attributes written
    // by the head script: snapshot preexisting Host values before mutating,
    // remove stale ones, and skip already-matching values.
    const existingNames =
      typeof element.getAttributeNames === "function"
        ? element.getAttributeNames().filter(isManagedUiAttribute)
        : KNOWN_DATA_UI_ATTRIBUTES
    for (const name of existingNames) {
      if (!baseline.has(name)) baseline.set(name, element.getAttribute(name))
      if (!(name in attributes)) element.removeAttribute(name)
    }
    for (const [name, value] of Object.entries(attributes)) {
      if (!baseline.has(name)) baseline.set(name, element.getAttribute(name))
      if (element.getAttribute(name) !== value) {
        element.setAttribute(name, value)
      }
    }
  }

  appliedAttributes.set(element, new Map(Object.entries(attributes)))
}

/**
 * Restore any preexisting Host `data-ui-*` attribute values overwritten by the
 * pre-paint head script (removing attributes the head script added that were
 * originally absent) while leaving untouched Host attributes, `data-ui-isolate`,
 * and `data-ui-mode` intact. Called by `ThemerProvider` when Theme override is
 * disabled.
 */
export function clearRestoreAttributes(element: HTMLElement): void {
  const adopted = adoptHeadRestoreBaseline(element)
  const recorded = hostBaselineAttributes.get(element)
  if (adopted) {
    if (recorded) {
      for (const [name, value] of adopted) {
        if (!recorded.has(name)) recorded.set(name, value)
      }
      restoreHostAttributes(element, recorded)
    } else {
      restoreHostAttributes(element, adopted)
    }
  } else if (recorded) {
    restoreHostAttributes(element, recorded)
  }
  hostBaselineAttributes.delete(element)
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

  const adopted = adoptHeadRestoreBaseline(element)
  const baseline = hostBaselineAttributes.get(element) ?? adopted
  const recordedAttrs = appliedAttributes.get(element)
  if (baseline) {
    if (adopted && adopted !== baseline) {
      for (const [name, value] of adopted) {
        if (!baseline.has(name)) baseline.set(name, value)
      }
    }
    restoreHostAttributes(element, baseline)
    if (recordedAttrs) {
      for (const name of recordedAttrs.keys()) {
        if (!baseline.has(name) && isManagedUiAttribute(name)) {
          element.removeAttribute(name)
        }
      }
    }
  } else if (recordedAttrs) {
    for (const name of recordedAttrs.keys()) {
      if (isManagedUiAttribute(name)) element.removeAttribute(name)
    }
  }
  hostBaselineAttributes.delete(element)
  appliedAttributes.delete(element)

  removeOverrideStyle(element.ownerDocument, true)
}

function isIframeDocument(doc: Document): boolean {
  const view = doc.defaultView
  return view !== null && "frameElement" in view && view.frameElement !== null
}

function resolveDocumentFontMode(
  doc: Document,
  themeState: ThemeState
): ThemeMode {
  if (isIframeDocument(doc)) {
    return doc.documentElement.classList.contains("dark") ? "dark" : "light"
  }
  return themeState.currentMode
}

function syncDocumentThemeFonts(doc: Document, themeState: ThemeState): void {
  const fonts = getThemeFonts(themeState.typography)
  const fontMode = resolveDocumentFontMode(doc, themeState)
  setThemeFonts(
    doc,
    fontMode === "dark" ? fonts.darkFamilies : fonts.lightFamilies
  )
}

/**
 * Apply the Theme to a whole document: managed dual-mode token sheet, diffed
 * `data-ui-*` attributes on `<html>`, restore-sheet removal before shadow
 * override sheet mounting, and active-mode Theme Google fonts. The `dark` class
 * is the colour mode owner's: never toggled.
 */
function applyThemeToDocument(doc: Document, themeState: ThemeState) {
  applyThemeToElementCore(themeState, doc.documentElement, true)
  syncDocumentThemeFonts(doc, themeState)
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

export function startThemedDocument(
  doc: Document,
  store: ThemeStateSource
): () => void {
  const apply = (themeState: ThemeState) => {
    if (isGone(doc)) return
    ensureBridgeStyle(doc)
    applyThemeToDocument(doc, themeState)
  }

  const effectiveOf = (s: {
    themeState: ThemeState
    previewThemeState?: ThemeState | null
  }) => s.previewThemeState ?? s.themeState

  let latestEffective = effectiveOf(store.getState())
  apply(latestEffective)
  const unsubscribe = store.subscribe((next, previous) => {
    const nextEffective = effectiveOf(next)
    if (nextEffective !== effectiveOf(previous)) {
      latestEffective = nextEffective
      apply(nextEffective)
    }
  })

  // Live preview iframes own their own `.dark` class independently of the Host
  // page; observe only iframe `<html>` class flips to refresh mode-specific
  // Google Fonts without touching Host `<html>` observers (ADR 0002).
  let frameClassObserver: MutationObserver | null = null
  if (
    isIframeDocument(doc) &&
    typeof MutationObserver !== "undefined" &&
    typeof Node !== "undefined" &&
    doc.documentElement instanceof Node
  ) {
    let lastDark = doc.documentElement.classList.contains("dark")
    frameClassObserver = new MutationObserver(() => {
      if (isGone(doc)) return
      const isDark = doc.documentElement.classList.contains("dark")
      if (isDark === lastDark) return
      lastDark = isDark
      syncDocumentThemeFonts(doc, latestEffective)
    })
    frameClassObserver.observe(doc.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    })
  }

  return () => {
    frameClassObserver?.disconnect()
    unsubscribe()
    removeThemeFromDocument(doc)
  }
}
