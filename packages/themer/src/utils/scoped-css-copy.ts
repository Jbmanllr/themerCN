// Pure scoped Copy CSS formatter for the 320px Contextual Scope Drawer.
//
// Contract:
// - Emits strictly the active Tier 3 Component Override (`--<comp>-*`) OR
//   strictly the active Tier 2 Component Family (`--<family>-*`) CSS custom-
//   property override block — never sibling components or unrelated families.
// - Emits opposing-mode `initial` resets for single-mode colour/shadow overrides
//   so light-only overrides never bleed into `.dark`.
// - Appends a canonical `data-ui-families="..."` root attribute comment when a
//   Tier 2 discrete family override (`cards.framing`, `buttons.bevel`,
//   `overlays.material`) is active.
// - Appends a matching `frameProps(...)` JSX snippet whenever `Section` or
//   `Card` Container Framing is active (non-neutral global framing or active
//   `cards.framing` override).
// - Zero DOM, zero storage, zero `JSON.stringify`, zero `!important`.

import type {
  ComponentFamilyId,
  ComponentOverrideId,
  FamilyOverrideDescriptor,
  FrameComposition,
  ModeScopedValue,
  ThemeState,
} from "../types"
import { FRAMING_RECIPES, matchFramingRecipe } from "../types/design-axes"
import {
  COMPONENT_FAMILIES,
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
} from "../types/slot-registry"

export interface ScopedOverrideCssResult {
  /** Ready-to-paste CSS (and optional `frameProps(...)` snippet) or empty string when nothing is active. */
  readonly css: string
  /** True whenever at least one override declaration, discrete attribute, or active framing snippet exists. */
  readonly hasContent: boolean
}

function appendModeScopedVar(
  cssVar: string,
  value: ModeScopedValue,
  lightLines: string[],
  darkLines: string[]
): void {
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (trimmed) lightLines.push(`  ${cssVar}: ${trimmed};`)
    return
  }
  const lightVal = value.light?.trim()
  const darkVal = value.dark?.trim()
  if (lightVal && darkVal) {
    lightLines.push(`  ${cssVar}: ${lightVal};`)
    if (darkVal !== lightVal) darkLines.push(`  ${cssVar}: ${darkVal};`)
    return
  }
  if (lightVal) {
    lightLines.push(`  ${cssVar}: ${lightVal};`)
    darkLines.push(`  ${cssVar}: initial;`)
    return
  }
  if (darkVal) {
    darkLines.push(`  ${cssVar}: ${darkVal};`)
  }
}

function formatDiscreteFamilyComment(
  themeState: ThemeState,
  familyId: ComponentFamilyId
): string | null {
  const tokens: string[] = []
  if (familyId === "cards" && themeState.familyOverrides.cards?.framing) {
    const tuple = FRAMING_RECIPES[themeState.familyOverrides.cards.framing]
    tokens.push(
      "cards-framing",
      `cards-e-${tuple.envelope}`,
      `cards-h-${tuple.header}`,
      `cards-f-${tuple.footer}`
    )
  } else if (
    familyId === "buttons" &&
    themeState.familyOverrides.buttons?.bevel
  ) {
    tokens.push(
      "buttons-bevel",
      `buttons-bevel-${themeState.familyOverrides.buttons.bevel}`
    )
  } else if (
    familyId === "overlays" &&
    themeState.familyOverrides.overlays?.material
  ) {
    tokens.push(
      "overlays-material",
      `overlays-material-${themeState.familyOverrides.overlays.material}`
    )
  }
  if (tokens.length === 0) return null
  tokens.sort()
  return `/* Root attribute: <html data-ui-families="${tokens.join(" ")}"> */`
}

function isNeutralUnified(tuple: FrameComposition): boolean {
  return (
    tuple.envelope === "unified" &&
    tuple.header === "integrated" &&
    tuple.footer === "integrated"
  )
}

function formatFramePropsSnippet(
  themeState: ThemeState,
  familyId: ComponentFamilyId,
  scope: "all" | ComponentOverrideId
): string | null {
  if (familyId !== "cards") return null
  const isSection = scope === "section"
  const isCard = scope === "card"
  const isCardsAll = scope === "all"
  if (!isSection && !isCard && !isCardsAll) return null

  const cardsFraming = themeState.familyOverrides.cards?.framing
  const effectiveTuple: FrameComposition =
    !isSection && cardsFraming
      ? FRAMING_RECIPES[cardsFraming]
      : {
          envelope: themeState.framing.envelope,
          header: themeState.framing.header,
          footer: themeState.framing.footer,
        }

  if (isNeutralUnified(effectiveTuple) && !cardsFraming) {
    return null
  }

  const matchedRecipe = matchFramingRecipe(effectiveTuple)
  const callExpr = matchedRecipe
    ? `frameProps("${matchedRecipe}")`
    : `frameProps({ envelope: "${effectiveTuple.envelope}", header: "${effectiveTuple.header}", footer: "${effectiveTuple.footer}" })`

  const componentTag = isSection ? "Section" : "CardSurface"
  return [
    `/* Local Primitive framing helper (optional):`,
    ` * <${componentTag} {...${callExpr}}>...</${componentTag}>`,
    ` */`,
  ].join("\n")
}

/**
 * Format strictly the active Component Override (Tier 3) or Component Family
 * (Tier 2) CSS custom-property overrides for 1-click copying from the 320px
 * Contextual Scope Drawer footer.
 */
export function formatScopedOverrideCss(
  themeState: ThemeState,
  familyId: ComponentFamilyId,
  scope: "all" | ComponentOverrideId
): ScopedOverrideCssResult {
  const lightLines: string[] = []
  const darkLines: string[] = []
  const sections: string[] = []

  if (scope === "all") {
    const familyLabel = COMPONENT_FAMILIES[familyId].label
    const entry = themeState.familyOverrides[familyId] as
      Record<string, unknown> | undefined
    const schema = FAMILY_OVERRIDE_SCHEMA[familyId] as Record<
      string,
      FamilyOverrideDescriptor
    >
    if (entry) {
      for (const [key, descriptor] of Object.entries(schema)) {
        if (descriptor.kind !== "var") continue
        const raw = entry[key]
        if (raw === undefined) continue
        if (descriptor.modeScoped) {
          appendModeScopedVar(
            descriptor.cssVar,
            raw as ModeScopedValue,
            lightLines,
            darkLines
          )
        } else if (typeof raw === "string" && raw.trim()) {
          lightLines.push(`  ${descriptor.cssVar}: ${raw.trim()};`)
        }
      }
    }

    const discreteComment = formatDiscreteFamilyComment(themeState, familyId)
    const frameSnippet = formatFramePropsSnippet(themeState, familyId, scope)

    if (
      lightLines.length === 0 &&
      darkLines.length === 0 &&
      !discreteComment &&
      !frameSnippet
    ) {
      return { css: "", hasContent: false }
    }

    sections.push(`/* ${familyLabel} — Tier 2 Family Overrides */`)
    if (discreteComment) sections.push(discreteComment)
    if (lightLines.length > 0) {
      sections.push(`:root {\n${lightLines.join("\n")}\n}`)
    }
    if (darkLines.length > 0) {
      sections.push(`.dark {\n${darkLines.join("\n")}\n}`)
    }
    if (frameSnippet) sections.push(frameSnippet)
    return { css: sections.join("\n\n"), hasContent: true }
  }

  const spec = COMPONENT_OVERRIDE_REGISTRY[scope]
  const entry = themeState.componentOverrides[scope] as
    Record<string, unknown> | undefined
  if (entry) {
    for (const [key, descriptor] of Object.entries(spec.tokens)) {
      const raw = entry[key]
      if (raw === undefined) continue
      if (descriptor.modeScoped) {
        appendModeScopedVar(
          descriptor.cssVar,
          raw as ModeScopedValue,
          lightLines,
          darkLines
        )
      } else if (typeof raw === "string" && raw.trim()) {
        lightLines.push(`  ${descriptor.cssVar}: ${raw.trim()};`)
      }
    }
  }

  const frameSnippet = formatFramePropsSnippet(themeState, familyId, scope)
  if (lightLines.length === 0 && darkLines.length === 0 && !frameSnippet) {
    return { css: "", hasContent: false }
  }

  sections.push(`/* ${spec.label} — Tier 3 Component Overrides */`)
  if (lightLines.length > 0) {
    sections.push(`:root {\n${lightLines.join("\n")}\n}`)
  }
  if (darkLines.length > 0) {
    sections.push(`.dark {\n${darkLines.join("\n")}\n}`)
  }
  if (frameSnippet) sections.push(frameSnippet)
  return { css: sections.join("\n\n"), hasContent: true }
}
