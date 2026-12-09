// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
// Sources: hooks/use-theme-inspector-regex.ts, lib/inspector/theme-class-finder.ts,
// lib/inspector/class-utils.ts.
//
// Which classes on a hovered element use an editor colour token. The regex is
// built from the editor's colour keys (not a hand list), so a new token is
// inspectable as soon as the editor knows it. Changes from tweakcn: more
// colour utilities (outline, decoration, caret, divide, gradient stops,
// ring-offset), arbitrary opacity (`/[0.35]`), important markers, and each
// class tested whole (`^…$`) so `ring-offset-background` is not read as a
// `ring-*` match. Elements come from the parent page or a same-origin iframe
// (another realm), so nodes are duck-typed by `nodeType`, never `instanceof`.
// The host's extra colours (ThemerConfig.extraColors) are inspectable too:
// the default regex is rebuilt when their registration changes.

import { THEME_COLOR_KEYS } from "../../../types/theme"
import {
  DATA_SLOT_TO_CAPABILITY,
  FRAME_ATTR_TO_CAPABILITY,
  type ComponentFamilyId,
  type ComponentOverrideId,
} from "../../../types/slot-registry"
import { getExtraColorKeys } from "../../../config/extra-colors"

/**
 * Colour utility prefixes, longest first so `ring-offset` wins over `ring`.
 * `segmentClassName` splits on the same list.
 */
export const COLOR_UTILITY_PREFIXES = [
  "ring-offset",
  "decoration",
  "outline",
  "border",
  "divide",
  "stroke",
  "caret",
  "text",
  "fill",
  "from",
  "ring",
  "via",
  "bg",
  "to",
] as const

/** The editor's colour tokens that appear in utilities (not shadow-color). */
const INSPECTABLE_COLOR_KEYS: readonly string[] = THEME_COLOR_KEYS

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** Variant chain such as `hover:` or `data-[state=open]:` (brackets may hold `:`). */
export const VARIANT_PATTERN = String.raw`(?:(?:[^:\s\[]|\[[^\]]*\])+:)*`

/** Opacity modifier: `/50` or `/[0.35]`. */
const OPACITY_PATTERN = String.raw`(?:\/(?:\d{1,3}|\[[^\]]+\]))?`

/**
 * A regex that matches one whole class using a colour token, e.g.
 * `bg-primary`, `hover:text-muted-foreground/80`, `!border-input`.
 */
export function createThemeClassRegex(
  colorKeys: readonly string[] = INSPECTABLE_COLOR_KEYS
): RegExp {
  const tokens = [...colorKeys]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join("|")
  const prefixes = COLOR_UTILITY_PREFIXES.map(escapeRegex).join("|")
  return new RegExp(
    `^${VARIANT_PATTERN}!?(?:${prefixes})-(?:${tokens})${OPACITY_PATTERN}!?$`
  )
}

let cachedExtraKeys: readonly string[] = getExtraColorKeys()
let cachedRegex: RegExp = createThemeClassRegex([
  ...INSPECTABLE_COLOR_KEYS,
  ...cachedExtraKeys,
])

/**
 * Ensure the cached class regex reflects the currently registered Host extra
 * colours. Called once when binding the inspector or when extra-colour
 * registration changes so pointer moves compile zero regexes (ADR 0002).
 */
export function prepareThemeClassRegex(): RegExp {
  const extras = getExtraColorKeys()
  if (extras !== cachedExtraKeys) {
    cachedExtraKeys = extras
    cachedRegex = createThemeClassRegex([...INSPECTABLE_COLOR_KEYS, ...extras])
  }
  return cachedRegex
}

/**
 * The regex for the built-in colour keys plus the registered host extras,
 * cached until the extras registration changes.
 */
function getThemeClassRegex(): RegExp {
  return prepareThemeClassRegex()
}

/** Duck-typed element: works across realms (iframe documents). */
export interface ElementLike {
  readonly nodeType: number
  readonly parentElement: ElementLike | null
  readonly className: unknown
  getAttribute?(name: string): string | null
  getBoundingClientRect(): DOMRect
}

function isElementLike(value: unknown): value is ElementLike {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { nodeType?: unknown }).nodeType === 1
  )
}

/** An element's class attribute; SVG elements expose it as `baseVal`. */
function getClassString(element: ElementLike): string {
  const { className } = element
  if (typeof className === "string") return className
  if (
    className &&
    typeof className === "object" &&
    "baseVal" in className &&
    typeof (className as { baseVal: unknown }).baseVal === "string"
  ) {
    return (className as { baseVal: string }).baseVal
  }
  return ""
}

/** The token classes of one class string, deduplicated, in source order. */
export function matchThemeClasses(
  classString: string,
  regex: RegExp = getThemeClassRegex(),
  tested?: Set<string>
): string[] {
  const seen = new Set<string>()
  const localTested = tested ?? new Set<string>()
  for (const name of classString.split(/\s+/)) {
    if (!name || localTested.has(name)) continue
    localTested.add(name)
    if (regex.test(name)) seen.add(name)
  }
  return [...seen]
}

/** Result of a single-walk element inspection: colour token matches, Component Family, and optional Tier 3 component target. */
export interface FoundThemeElement {
  readonly element: ElementLike
  readonly familyElement: ElementLike | null
  readonly matches: string[]
  readonly family: ComponentFamilyId | null
  readonly component: ComponentOverrideId | null
  readonly slot: string | null
}

/**
 * Walk up from `target` in one `parentElement` pass to resolve both the
 * nearest element with editor colour token classes and the nearest vendored
 * `data-slot` or Local Primitive `data-frame` capability (via static O(1)
 * lookup maps, never calling `closest(...)`), stopping before `boundary`.
 */
export function findThemeClasses(
  target: unknown,
  boundary: unknown
): FoundThemeElement | null {
  const regex = getThemeClassRegex()
  const tested = new Set<string>()
  let current: ElementLike | null = isElementLike(target) ? target : null
  let matchedElement: ElementLike | null = null
  let matchedClasses: string[] = []
  let familyElement: ElementLike | null = null
  let family: ComponentFamilyId | null = null
  let component: ComponentOverrideId | null = null
  let slot: string | null = null

  while (current && current !== boundary) {
    if (family === null) {
      const candidateSlot = current.getAttribute?.("data-slot")
      if (candidateSlot) {
        const cap = DATA_SLOT_TO_CAPABILITY.get(candidateSlot)
        if (cap) {
          family = cap.family
          component = cap.component
          slot = candidateSlot
          familyElement = current
        }
      }
      if (family === null) {
        const candidateFrame = current.getAttribute?.("data-frame")
        if (candidateFrame) {
          const cap = FRAME_ATTR_TO_CAPABILITY.get(candidateFrame)
          if (cap) {
            family = cap.family
            component = cap.component
            slot = candidateFrame
            familyElement = current
          }
        }
      }
    }

    if (matchedElement === null) {
      const matches = matchThemeClasses(getClassString(current), regex, tested)
      if (matches.length > 0) {
        matchedElement = current
        matchedClasses = matches
      }
    }

    if (matchedElement !== null && family !== null) {
      return {
        element: matchedElement,
        familyElement,
        matches: matchedClasses,
        family,
        component,
        slot,
      }
    }

    current = current.parentElement
  }

  if (matchedElement !== null) {
    return {
      element: matchedElement,
      familyElement,
      matches: matchedClasses,
      family,
      component,
      slot,
    }
  }

  if (familyElement !== null && family !== null) {
    return {
      element: familyElement,
      familyElement,
      matches: [],
      family,
      component,
      slot,
    }
  }

  return null
}
