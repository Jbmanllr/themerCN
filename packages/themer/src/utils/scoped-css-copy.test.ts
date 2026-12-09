// Pure scoped Copy CSS formatter tests for the 320px Contextual Scope Drawer:
// verifies strict isolation between Tier 2 family blocks and Tier 3 component
// blocks, mode-scoped opposing-mode `initial` resets, discrete family attribute
// comments, and `frameProps(...)` snippets when Section or Card framing is active.
import { describe, expect, it } from "vitest"

import { defaultThemeState } from "../config/defaults"
import type { ThemeState } from "../types"
import { FRAMING_RECIPES } from "../types/design-axes"
import { formatScopedOverrideCss } from "./scoped-css-copy"

function makeState(patch: Partial<ThemeState> = {}): ThemeState {
  return {
    ...defaultThemeState,
    ...patch,
    framing: { ...defaultThemeState.framing, ...patch.framing },
    familyOverrides: { ...patch.familyOverrides },
    componentOverrides: { ...patch.componentOverrides },
  }
}

describe("formatScopedOverrideCss", () => {
  it("copies strictly the active Tier 3 component CSS block and excludes parent family and sibling overrides", () => {
    const state = makeState({
      framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.unified },
      familyOverrides: {
        cards: { radius: "1rem", pad: "10px" },
        buttons: { radius: "9999px" },
      },
      componentOverrides: {
        card: {
          radius: "0.75rem",
          bg: { light: "#fef3c7" },
        },
        section: {
          radius: "1.5rem",
        },
        button: {
          height: "40px",
        },
      },
    })

    const cardOut = formatScopedOverrideCss(state, "cards", "card")
    expect(cardOut.hasContent).toBe(true)
    expect(cardOut.css).toContain("--card-radius: 0.75rem;")
    expect(cardOut.css).toContain("--card-bg: #fef3c7;")
    expect(cardOut.css).toContain("--card-bg: initial;")
    expect(cardOut.css).not.toContain("--cards-radius")
    expect(cardOut.css).not.toContain("--section-radius")
    expect(cardOut.css).not.toContain("--button-height")
    expect(cardOut.css).not.toContain("frameProps(")

    const buttonOut = formatScopedOverrideCss(state, "buttons", "button")
    expect(buttonOut.hasContent).toBe(true)
    expect(buttonOut.css).toContain("--button-height: 40px;")
    expect(buttonOut.css).not.toContain("--buttons-radius")
    expect(buttonOut.css).not.toContain("--card-radius")
    expect(buttonOut.css).not.toContain("frameProps(")
  })

  it("copies strictly the active Tier 2 family CSS block without child Tier 3 overrides, including discrete attribute comment", () => {
    const state = makeState({
      familyOverrides: {
        buttons: { radius: "9999px", bevel: "press" },
      },
      componentOverrides: {
        button: { height: "44px" },
      },
    })

    const out = formatScopedOverrideCss(state, "buttons", "all")
    expect(out.hasContent).toBe(true)
    expect(out.css).toContain("--buttons-radius: 9999px;")
    expect(out.css).toContain(
      'data-ui-families="buttons-bevel buttons-bevel-press"'
    )
    expect(out.css).not.toContain("--button-height")
  })

  it("includes a matching frameProps(...) snippet when Section or Card Container Framing is active", () => {
    const splitCustom = makeState({
      framing: {
        ...defaultThemeState.framing,
        envelope: "split",
        header: "outboard",
        footer: "integrated",
      },
      componentOverrides: {
        section: { pad: "12px" },
      },
    })

    const sectionOut = formatScopedOverrideCss(splitCustom, "cards", "section")
    expect(sectionOut.hasContent).toBe(true)
    expect(sectionOut.css).toContain("--section-pad: 12px;")
    expect(sectionOut.css).toContain(
      'frameProps({ envelope: "split", header: "outboard", footer: "integrated" })'
    )
    expect(sectionOut.css).toContain("<Section")

    // Family-level Card framing override drives Card scope frameProps with recipe shorthand.
    const cardNested = makeState({
      framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.unified },
      familyOverrides: {
        cards: { framing: "nested" },
      },
      componentOverrides: {
        card: { radius: "1rem" },
      },
    })

    const cardOut = formatScopedOverrideCss(cardNested, "cards", "card")
    expect(cardOut.hasContent).toBe(true)
    expect(cardOut.css).toContain("--card-radius: 1rem;")
    expect(cardOut.css).toContain('frameProps("nested")')
    expect(cardOut.css).toContain("<Card {...frameProps")
    expect(cardOut.css).not.toContain("<CardSurface")

    // Section scope under global unified MUST ignore cards.framing and emit nothing when it has 0 overrides (S10/P16).
    const cardsOnlyFraming = makeState({
      framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.unified },
      familyOverrides: { cards: { framing: "nested" } },
    })
    const neutralSection = formatScopedOverrideCss(
      cardsOnlyFraming,
      "cards",
      "section"
    )
    expect(neutralSection).toEqual({ css: "", hasContent: false })
  })

  it("reports hasContent: false when the target scope has no overrides and framing is neutral unified", () => {
    const neutral = makeState({
      framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.unified },
    })
    const out = formatScopedOverrideCss(neutral, "buttons", "button")
    expect(out.hasContent).toBe(false)
    expect(out.css).toBe("")
  })

  it("emits [data-ui-mode] island selectors, dark-only opposing initial resets, equal mode-scoped tokens in both blocks, and drops unsafe CSS values (S2-F18, Neon P1#3)", () => {
    const state = makeState({
      componentOverrides: {
        card: {
          bg: { dark: "#111214" },
          borderColor: { light: "#334155", dark: "#334155" },
          shadow: { light: "url(https://evil.example/a.png)", dark: "none" },
          radius: "12px; } body { display: none",
        },
      },
    })

    const out = formatScopedOverrideCss(state, "cards", "card")
    expect(out.hasContent).toBe(true)
    expect(out.css).toContain(':root, [data-ui-mode="light"] {')
    expect(out.css).toContain('.dark, [data-ui-mode="dark"] {')

    const lightIdx = out.css.indexOf(':root, [data-ui-mode="light"] {')
    const darkIdx = out.css.indexOf('.dark, [data-ui-mode="dark"] {')
    const lightBlock = out.css.slice(lightIdx, darkIdx)
    const darkBlock = out.css.slice(darkIdx)

    // Dark-only bg emits opposing initial reset in light block.
    expect(lightBlock).toContain("--card-bg: initial;")
    expect(darkBlock).toContain("--card-bg: #111214;")

    // Equal light/dark mode-scoped borderColor emits in BOTH blocks for live mode islands.
    expect(lightBlock).toContain("--card-border-color: #334155;")
    expect(darkBlock).toContain("--card-border-color: #334155;")

    // Unsafe light shadow dropped -> dark-only safe shadow gets light initial reset; unsafe radius dropped.
    expect(out.css).not.toContain("url(")
    expect(out.css).not.toContain("display: none")
    expect(out.css).not.toContain("--card-radius")
    expect(lightBlock).toContain("--card-shadow: initial;")
    expect(darkBlock).toContain("--card-shadow: none;")
  })
})
