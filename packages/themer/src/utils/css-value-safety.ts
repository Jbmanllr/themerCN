// Pure CSS value safety and HTML-safe inline JS string serialization.
// Layer: utils (zero store/component imports; safe for isolated `head-script`
// and `next` entries under `scripts/check-entries.mjs`).

/**
 * Characters and comment delimiters that can break out of a CSS declaration
 * or `<style>` block or introduce CSS backslash escapes.
 */
export const UNSAFE_CSS_VALUE_RE = /[{};<>\\\r\n\f]|\/\*|\*\//

const FORBIDDEN_CSS_CONSTRUCT_RE = /url\s*\(|@import/i

const HTML_UNSAFE_JS_CHARS_RE = /[<>&\u2028\u2029]/g

const HTML_ESCAPE_MAP: Readonly<Record<string, string>> = {
  "<": "\\u003c",
  ">": "\\u003e",
  "&": "\\u0026",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
}

function hasBalancedCssDelimiters(value: string): boolean {
  let quote: '"' | "'" | null = null
  const stack: Array<"(" | "["> = []
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i]
    if (quote !== null) {
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === "(" || ch === "[") {
      stack.push(ch)
    } else if (ch === ")") {
      if (stack.pop() !== "(") return false
    } else if (ch === "]") {
      if (stack.pop() !== "[") return false
    }
  }
  return quote === null && stack.length === 0
}

/**
 * Returns `true` when `value` is safe to interpolate into a CSS custom-property
 * declaration: rejects syntax-breaking characters, CSS comments, backslashes,
 * `url(...)`, `@import`, and unbalanced `()`, `[]`, `""`, or `''` delimiters.
 */
export function isSafeCssValue(value: string): boolean {
  if (UNSAFE_CSS_VALUE_RE.test(value)) return false
  if (FORBIDDEN_CSS_CONSTRUCT_RE.test(value)) return false
  return hasBalancedCssDelimiters(value)
}

/**
 * Serializes a string as a JavaScript literal safe to embed inside an inline
 * HTML `<script>` element: escapes `<`, `>`, `&`, U+2028, and U+2029 so
 * untrusted values (such as a Host `storageNamespace`) cannot break out of
 * `</script>` or `<!--`.
 */
export function serializeJsStringForHtml(value: string): string {
  return JSON.stringify(value).replace(
    HTML_UNSAFE_JS_CHARS_RE,
    (ch) => HTML_ESCAPE_MAP[ch] ?? ch
  )
}
