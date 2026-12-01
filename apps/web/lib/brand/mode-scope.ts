// The CSS behind a specimen's light and dark halves (`data-mode`).
//
// The page's own mode needs nothing: that half inherits the tokens on <html>,
// including the Themer's live edits. The other half re-declares the Nightjar
// Preset's colours for its mode, and only the colours, so radius, fonts,
// spacing, tracking and shadows still follow the Themer in both halves.
// `dark:` utilities follow the half through the `dark` variant in
// app/globals.css. mode-scope.test.ts pins the colour-token rule against the
// Preset's keys.

export type TokenMap = Record<string, string | undefined>

const NON_COLOUR = /^(radius|spacing|letter-spacing|font-|shadow-|tracking-)/

/** True for a colour token (`background`, `chart-1`); false for radius, fonts… */
export const isColourToken = (key: string) => !NON_COLOUR.test(key)

export function formatTokenBlock(selector: string, tokens: TokenMap): string {
  const declarations = Object.entries(tokens)
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([key, value]) => `  --${key}: ${value};`)
    .join("\n")
  return `${selector} {\n${declarations}\n}`
}

const colourTokens = (tokens: TokenMap): TokenMap =>
  Object.fromEntries(
    Object.entries(tokens).filter(([key]) => isColourToken(key))
  )

export function renderModeScopeCss(styles: {
  light: TokenMap
  dark: TokenMap
}): string {
  return [
    '[data-mode="light"] { color-scheme: light; }',
    '[data-mode="dark"] { color-scheme: dark; }',
    formatTokenBlock('.dark [data-mode="light"]', colourTokens(styles.light)),
    formatTokenBlock(
      ':root:not(.dark) [data-mode="dark"]',
      colourTokens(styles.dark)
    ),
    "",
  ].join("\n")
}
