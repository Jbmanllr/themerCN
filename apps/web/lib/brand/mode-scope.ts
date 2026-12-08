// Arbitrary-depth mode-scope CSS generator (`[data-ui-mode="light"|"dark"]`,
// ADR 0004 Namespace 3) for static first-paint clean-boot stylesheets.
//
// Emits `(0,1,0)` rules:
// - Optional shared mode-invariant tokens on `:root`
// - Light palette (+ optional shadows/derived tokens) and `color-scheme: light`
//   on `:root, [data-ui-mode="light"]`
// - Dark palette (+ optional shadows/derived tokens) and `color-scheme: dark`
//   on `.dark, [data-ui-mode="dark"]`
//
// Because custom properties inherit and each island matches its own `(0,1,0)`
// attribute selector directly, arbitrary light-inside-dark nesting renders
// accurately before hydration while runtime `(0,2,0)` `<style data-themer-tokens>`
// and `<style id="themercn-restore">` override both modes live.

type TokenMap = Record<string, string | undefined>

const NON_COLOUR = /^(radius|spacing|letter-spacing|font-|shadow-|tracking-)/

/** True for a colour token (`background`, `chart-1`); false for radius, fonts… */
export const isColourToken = (key: string) => !NON_COLOUR.test(key)

export function formatTokenBlock(
  selector: string,
  tokens: TokenMap,
  extraDeclarations: readonly string[] = []
): string {
  const declarations = [
    ...extraDeclarations.map((decl) => `  ${decl}`),
    ...Object.entries(tokens)
      .filter((entry): entry is [string, string] => entry[1] !== undefined)
      .map(([key, value]) => `  --${key}: ${value};`),
  ].join("\n")
  return `${selector} {\n${declarations}\n}`
}

const colourTokens = (tokens: TokenMap): TokenMap =>
  Object.fromEntries(
    Object.entries(tokens).filter(([key]) => isColourToken(key))
  )

export interface ModeScopeExtras {
  readonly shared?: TokenMap
  readonly light?: TokenMap
  readonly dark?: TokenMap
}

export function renderModeScopeCss(
  styles: {
    readonly light: TokenMap
    readonly dark: TokenMap
  },
  extras?: ModeScopeExtras
): string {
  const blocks: string[] = []
  if (extras?.shared) {
    blocks.push(formatTokenBlock(":root", extras.shared))
  }
  blocks.push(
    formatTokenBlock(
      ':root, [data-ui-mode="light"]',
      { ...colourTokens(styles.light), ...extras?.light },
      ["color-scheme: light;"]
    )
  )
  blocks.push(
    formatTokenBlock(
      '.dark, [data-ui-mode="dark"]',
      { ...colourTokens(styles.dark), ...extras?.dark },
      ["color-scheme: dark;"]
    )
  )
  return `${blocks.join("\n\n")}\n`
}
