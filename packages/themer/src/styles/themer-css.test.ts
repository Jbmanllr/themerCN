// The Themer's precompiled CSS (scripts/build-css.mjs → src/generated/), as
// <Themer> injects it. It must style the Themer UI only, keep `:scope` free
// of hardcoded Theme values so Preview surfaces and active mode inherit
// directly from <html>, and confine neutral defaults to the gated
// `[data-themer-theme="default"] [data-themer-surface]` rules.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import postcss, { type AtRule, type Container, type Rule } from "postcss"
import { describe, expect, it } from "vitest"

import { WORKSPACE_PREVIEW_BRIDGE_CSS } from "../generated/bridge-preview-css"
import { THEMER_CSS } from "../generated/themer-css"

const SCOPE = "([data-themer]) to ([data-themer-host])"
const DEFAULT_SURFACE_LIGHT_SOURCE =
  ':where([data-themer][data-themer-theme="default"] [data-themer-surface])'
const DEFAULT_SURFACE_DARK_SOURCE =
  ':where(.dark [data-themer][data-themer-theme="default"] [data-themer-surface])'
// LightningCSS minifies valid identifier attribute values (`"default"` -> `default`).
const DEFAULT_SURFACE_LIGHT =
  ":where([data-themer][data-themer-theme=default] [data-themer-surface])"
const DEFAULT_SURFACE_DARK =
  ":where(.dark [data-themer][data-themer-theme=default] [data-themer-surface])"
const DEFAULT_SURFACE_SELECTORS = new Set([
  DEFAULT_SURFACE_LIGHT,
  DEFAULT_SURFACE_DARK,
])
const root = postcss.parse(THEMER_CSS)

/** Rules reached without crossing an `@scope` (the unscoped part). */
function unscopedRules(container: Container = root): Rule[] {
  const found: Rule[] = []
  container.each((node) => {
    if (node.type === "rule") found.push(node)
    const opaque = ["scope", "keyframes"]
    if (node.type === "atrule" && !opaque.includes(node.name) && node.nodes)
      found.push(...unscopedRules(node))
  })
  return found
}

/** The declarations of every rule with exactly this selector, merged. */
function utility(selector: string): Record<string, string> {
  const declarations: Record<string, string> = {}
  root.walkRules((rule) => {
    if (rule.selector !== selector) return
    rule.each((n) => {
      if (n.type === "decl") declarations[n.prop] = n.value
    })
  })
  if (!Object.keys(declarations).length)
    throw new Error(`no rule for ${selector}`)
  return declarations
}

describe("the Themer's CSS", () => {
  it("declares no custom property whose value reads itself", () => {
    const selfReferences: string[] = []
    root.walkDecls((decl) => {
      const own = new RegExp(`^var\\(\\s*${decl.prop}\\s*[,)]`)
      if (decl.prop.startsWith("--") && own.test(decl.value))
        selfReferences.push(`${decl.prop}: ${decl.value}`)
    })

    expect(selfReferences).toEqual([])
  })

  // Tailwind keeps a theme key as a variable only where a class names it
  // (`[--radius:var(--radius-xl)]`): on `:scope` it may hold only the page's
  // variables (never a hardcoded value, so Workspace previews and active mode
  // inherit directly from <html>). Hardcoded neutral defaults may live ONLY on
  // the gated `[data-themer-theme="default"] [data-themer-surface]` rules inside
  // `@scope`, and never land on the Host page's root.
  it("declares Theme keys only on its scope root (as page vars) or the gated default-surface rules", () => {
    const themeKey = /^--(color-|radius-|spacing$|font-|tracking-|shadow)/
    const declared: string[] = []
    root.walkDecls((decl) => {
      if (!themeKey.test(decl.prop)) return
      const rule = decl.parent as Rule
      const inScope = (rule.parent as AtRule | undefined)?.name === "scope"
      const onScopeRoot =
        inScope && rule.selector === ":scope" && /var\(--/.test(decl.value)
      const onDefaultSurface =
        inScope && DEFAULT_SURFACE_SELECTORS.has(rule.selector)
      if (!onScopeRoot && !onDefaultSurface)
        declared.push(`${rule.selector} -> ${decl.prop}: ${decl.value}`)
    })
    const pageRoots: string[] = []
    root.walkRules((rule) => {
      if (rule.selectors.some((s) => /^(html|:root|:host)$/.test(s.trim())))
        pageRoots.push(rule.selector)
    })

    expect(declared).toEqual([])
    expect(pageRoots).toEqual([])
  })

  it("keeps the default Themer UI surface tokens in sync with packages/ui globals.css and resets all inherited & :scope-derived properties", () => {
    const globalsCss = postcss.parse(
      readFileSync(join(uiSrc, "styles/globals.css"), "utf8")
    )
    const sourceCss = postcss.parse(
      readFileSync(join(here, "themer.css"), "utf8")
    )
    const normalizeSelector = (selector: string) =>
      selector
        .replace(/\s+/g, " ")
        .replace(/\(\s+/g, "(")
        .replace(/\s+\)/g, ")")
        .trim()
    const declsOf = (tree: Container, selector: string) => {
      const target = normalizeSelector(selector)
      const decls: Record<string, string> = {}
      tree.walkRules((rule) => {
        if (normalizeSelector(rule.selector) !== target) return
        rule.each((node) => {
          if (node.type === "decl") decls[node.prop] = node.value
        })
      })
      return decls
    }

    const uiLight = declsOf(globalsCss, ":root")
    const uiDark = declsOf(globalsCss, ".dark")
    const sourceLight = declsOf(sourceCss, DEFAULT_SURFACE_LIGHT_SOURCE)
    const sourceDark = declsOf(sourceCss, DEFAULT_SURFACE_DARK_SOURCE)
    const compiledLight = utility(DEFAULT_SURFACE_LIGHT)
    const compiledDark = utility(DEFAULT_SURFACE_DARK)

    // Stock neutral light values for --muted-foreground (4.34:1 on --muted) and
    // --destructive (4.05:1 on bg-destructive/10) are darkened slightly so Kbd,
    // pressed ToggleGroupItem, and destructive buttons pass WCAG AA (>= 4.5:1).
    const lightContrastOverrides: Record<string, string> = {
      "--muted-foreground": "oklch(0.53 0 0)",
      "--destructive": "oklch(0.53 0.22 27.325)",
    }

    for (const [prop, value] of Object.entries(uiLight)) {
      const expected = lightContrastOverrides[prop] ?? value
      expect(sourceLight[prop], `source light ${prop}`).toBe(expected)
      expect(compiledLight[prop], `compiled light ${prop}`).toBeTruthy()
    }
    for (const [prop, value] of Object.entries(uiDark)) {
      expect(sourceDark[prop], `source dark ${prop}`).toBe(value)
      expect(compiledDark[prop], `compiled dark ${prop}`).toBeTruthy()
    }

    // Every derived custom property emitted on `:scope` (e.g. `--radius-xl`,
    // `--color-popover`, `--color-border`) MUST be redeclared on the default
    // Themer UI surface so `:scope`'s active-Theme computed value never leaks.
    const scopeDerivedProps = Object.entries(utility(":scope"))
      .filter(
        ([prop, value]) => prop.startsWith("--") && value.includes("var(")
      )
      .map(([prop]) => prop)
    expect(scopeDerivedProps.length).toBeGreaterThan(0)
    for (const prop of scopeDerivedProps) {
      expect(compiledLight[prop], `redeclared :scope var ${prop}`).toBeTruthy()
    }

    // Non-colour Theme tokens & inherited root properties are also reset on Themer UI surfaces.
    for (const prop of [
      "--spacing",
      "--font-sans",
      "--font-heading",
      "--font-serif",
      "--font-mono",
      "--letter-spacing",
      "--tracking-tighter",
      "--tracking-tight",
      "--tracking-normal",
      "--tracking-wide",
      "--tracking-wider",
      "--tracking-widest",
      "--shadow-2xs",
      "--shadow-xs",
      "--shadow-sm",
      "--shadow",
      "--shadow-md",
      "--shadow-lg",
      "--shadow-xl",
      "--shadow-2xl",
      "--default-transition-duration",
      "--default-transition-timing-function",
      "--font-weight-heading",
      "--icon-stroke-width",
      "--ui-surface-current",
    ]) {
      expect(compiledLight[prop], `default surface ${prop}`).toBeTruthy()
    }
    expect(compiledLight["color"]).toBe("var(--foreground)")
    expect(compiledLight["font-family"]).toBe("var(--font-sans)")
    expect(compiledLight["letter-spacing"]).toBe("var(--letter-spacing)")
  })

  it("allows only the 7 Tier A --_ui-r-* radius pipes in themer.css and stays free of all other --_ui-* properties and @layer themer-bridge", () => {
    const ALLOWED_TIER_A_PIPES = new Set([
      "--_ui-r-sm",
      "--_ui-r-md",
      "--_ui-r-lg",
      "--_ui-r-xl",
      "--_ui-r-2xl",
      "--_ui-r-3xl",
      "--_ui-r-4xl",
    ])
    const findDisallowedUiVars = (css: string) =>
      [...new Set(css.match(/--_ui-[a-z0-9-]+/g) ?? [])].filter(
        (name) => !ALLOWED_TIER_A_PIPES.has(name)
      )

    expect(findDisallowedUiVars(THEMER_CSS)).toEqual([])
    expect(THEMER_CSS).not.toContain("themer-bridge")
    const sourceText = readFileSync(join(here, "themer.css"), "utf8")
    expect(findDisallowedUiVars(sourceText)).toEqual([])
    expect(sourceText).not.toContain("themer-bridge")
    for (const pipe of ALLOWED_TIER_A_PIPES) {
      expect(sourceText, `missing Tier A pipe ${pipe} in themer.css`).toContain(
        pipe
      )
    }
    expect(sourceText).toContain("--themer-tier-a-radii: 1")
    expect(THEMER_CSS).toContain("--themer-tier-a-radii:1")
    expect(sourceText).toContain('[data-ui-mode="dark"]')
    expect(sourceText).toContain('[data-ui-mode="light"]')
  })

  it("ships unlayered, with Preflight and utilities inside the Themer's scope", () => {
    const topScopes: AtRule[] = []
    const innerScopes: AtRule[] = []
    root.walkAtRules("scope", (rule) => {
      if (rule.parent === root) topScopes.push(rule)
      else innerScopes.push(rule)
    })
    const layers: AtRule[] = []
    root.walkAtRules("layer", (rule) => {
      layers.push(rule)
    })

    expect(layers).toEqual([])
    expect(topScopes.map((s) => s.params)).toEqual([SCOPE])
    // Inner `@scope` blocks come exclusively from nearest-ancestor `@custom-variant dark`
    // rewritten for the outer `[data-themer]` scope so nested dark islands inside light islands work (Neon S2-P2#6).
    expect(innerScopes.length).toBeGreaterThan(0)
    for (const inner of innerScopes) {
      expect(inner.params).toContain(".dark :scope")
      expect(inner.params).toContain("[data-ui-mode=dark]")
      expect(inner.params).toContain("to ([data-ui-mode=light])")
    }
    // Only the light/dark reveal stays outside: it targets <html>.
    expect(
      unscopedRules().filter(
        (r) => !r.selector.startsWith("html[data-themer-vt]")
      )
    ).toEqual([])
    // Preflight, rooted at the scope root instead of <html>.
    expect(utility(":scope")).toMatchObject({ "line-height": "1.5" })
  })

  it("resolves Theme utilities to the page's own variables and Tier A radius pipes", () => {
    expect(utility(".bg-primary")).toEqual({
      "background-color": "var(--primary)",
    })
    expect(utility(".rounded-lg")).toEqual({
      "border-radius": "var(--_ui-r-lg,var(--radius))",
    })
    expect(utility(".p-4")["padding"]).toMatch(/var\(--spacing\b/)
    expect(utility(".font-mono")["font-family"]).toMatch(/^var\(--font-mono\b/)
  })

  // `@keyframes` are document-wide: an unprefixed `spin` or `enter` would
  // replace the Host's own animation of that name while the Themer is
  // mounted.
  it("names every @keyframes it declares with the themer- prefix", () => {
    const keyframes: string[] = []
    root.walkAtRules("keyframes", (rule) => {
      keyframes.push(rule.params)
    })

    expect(keyframes).toContain("themer-spin")
    expect(keyframes.filter((name) => !name.startsWith("themer-"))).toEqual([])
  })

  it("animates only with its own, prefixed @keyframes", () => {
    const declared = new Set<string>()
    root.walkAtRules("keyframes", (rule) => {
      declared.add(rule.params)
    })
    const unprefixed = [...declared].map((name) => name.replace(/^themer-/, ""))
    const leaking: string[] = []
    root.walkDecls(/^animation(-name)?$/, (decl) => {
      for (const name of unprefixed)
        if (new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(decl.value))
          leaking.push(`${decl.prop}: ${decl.value}`)
    })

    expect(utility(".animate-spin")["animation"]).toMatch(/\bthemer-spin\b/)
    expect(leaking).toEqual([])
  })

  // build-css.mjs extracts compiled variant shadow rules from THEMER_CSS into
  // the unlayered Workspace Preview tail (zero `!important`, zero `--_ui-shadow`)
  // and guards Dashboard's wildcard `*:data-[slot=card]:shadow-xs` under
  // transparent outer framing wrappers while keeping direct utilities above it.
  it("extracts compiled variant shadows into the Workspace Preview tail with a transparent-wrapper guard", () => {
    const previewRoot = postcss.parse(WORKSPACE_PREVIEW_BRIDGE_CSS)
    const tailRules: Array<{
      selector: string
      value: string
      parent: string
    }> = []
    previewRoot.walkRules((rule) => {
      rule.walkDecls("--tw-shadow", (decl) => {
        expect(Boolean(decl.important)).toBe(false)
        if (
          rule.selector.includes("shadow-xs") ||
          rule.selector.includes("shadow-none") ||
          rule.selector.includes("hover\\:shadow-md") ||
          rule.selector.includes("xl\\:shadow-md")
        ) {
          tailRules.push({
            selector: rule.selector,
            value: decl.value,
            parent:
              rule.parent?.type === "atrule"
                ? `@${rule.parent.name} ${rule.parent.params}`
                : "root",
          })
        }
      })
    })

    const wildcardCardRules = tailRules.filter((r) =>
      r.selector.includes("data-\\[slot\\=card\\]\\:shadow-xs")
    )
    expect(wildcardCardRules.length).toBeGreaterThanOrEqual(2)
    expect(
      wildcardCardRules.some((r) => r.value.startsWith("var(--shadow-xs,"))
    ).toBe(true)
    expect(
      wildcardCardRules.some(
        (r) =>
          r.value === "0 0 #0000" &&
          r.parent.includes("e-split") &&
          r.parent.includes("e-nested") &&
          r.parent.includes("e-open")
      )
    ).toBe(true)
    expect(
      tailRules.some((r) => r.selector.includes("hover\\:shadow-md"))
    ).toBe(true)
    // Astra S2-F11: single-class direct responsive shadow rules (`2xl:shadow-md`)
    // are boosted to (0,2,0) so they beat (0,2,0) wildcard card shadow rules & guard.
    expect(
      tailRules.some(
        (r) =>
          r.selector.includes("xl\\:shadow-md") &&
          r.selector.includes(".\\32 xl\\:shadow-md.\\32 xl\\:shadow-md")
      )
    ).toBe(true)
    expect(
      tailRules.some(
        (r) => r.selector.includes("shadow-none") && r.value === "0 0 #0000"
      )
    ).toBe(true)
  })

  it("carries shadcn's base border rule", () => {
    expect(utility("*")).toMatchObject({ "border-color": "var(--border)" })
  })

  it("extracts all static floating trigger corner and responsive visibility utilities", () => {
    for (const selector of [
      ".top-4",
      ".bottom-4",
      ".left-4",
      ".right-4",
      ".inline-flex",
      ".hidden",
      ".sm\\:inline-flex",
      ".sm\\:hidden",
      ".md\\:inline-flex",
      ".md\\:hidden",
      ".lg\\:inline-flex",
      ".lg\\:hidden",
      ".xl\\:inline-flex",
      ".xl\\:hidden",
      ".\\32 xl\\:inline-flex",
      ".\\32 xl\\:hidden",
    ]) {
      expect(utility(selector), selector).toBeTruthy()
    }
  })
})

const here = dirname(fileURLToPath(import.meta.url))
const themerSrc = join(here, "..")
const uiSrc = join(here, "../../../ui/src")

const sourceFiles = (dir: string, { includeGenerated = true } = {}): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!includeGenerated && entry.name === "generated") return []
      return sourceFiles(file, { includeGenerated })
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\.|test-helper/.test(file)
      ? [file]
      : []
  })

const SEMANTIC_COLOR_ROOTS = [
  "background",
  "foreground",
  "card",
  "popover",
  "primary",
  "secondary",
  "muted",
  "accent",
  "destructive",
  "border",
  "input",
  "ring",
  "chart",
  "sidebar",
]

const SEMANTIC_COLOR_UTILITY = new RegExp(
  `(?<![-\\w])(?:text|bg|border(?:-[trblsexy])?|ring(?:-offset)?|outline|fill|stroke|divide|decoration|caret|placeholder)-((?:${SEMANTIC_COLOR_ROOTS.join("|")})(?:-[a-z0-9]+)*)(?![\\w-])`,
  "g"
)

function stripComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1")
}

function findUndefinedSemanticColorUtilities(
  source: string,
  declaredColors: ReadonlySet<string>
): string[] {
  const unknown: string[] = []
  for (const match of stripComments(source).matchAll(SEMANTIC_COLOR_UTILITY)) {
    const token = match[1]
    if (token && !declaredColors.has(token)) unknown.push(match[0])
  }
  return unknown
}

// Tailwind v4 silently drops utilities whose `--color-*` token is not declared
// in `@theme inline` (e.g. shadcn v3's `text-destructive-foreground`).
describe("semantic Tailwind colour tokens in themer.css", () => {
  const css = readFileSync(join(here, "themer.css"), "utf8")
  const declaredColors = new Set(
    Array.from(
      css.matchAll(/--color-([a-z0-9-]+)\s*:/g),
      ([, token = ""]) => token
    )
  )

  it("flags undefined semantic colour utilities such as text-destructive-foreground", () => {
    expect(declaredColors.has("destructive")).toBe(true)
    expect(
      findUndefinedSemanticColorUtilities(
        'className="bg-primary text-muted-foreground border-t-2 outline-none ring-offset-background text-destructive-foreground hover:bg-destructive-foreground/80 border-t-card-ghost"',
        declaredColors
      )
    ).toEqual([
      "text-destructive-foreground",
      "bg-destructive-foreground",
      "border-t-card-ghost",
    ])
  })

  it("declares every semantic colour utility used in packages/themer/src", () => {
    const missing: string[] = []
    for (const file of sourceFiles(themerSrc, { includeGenerated: false })) {
      const content = readFileSync(file, "utf8")
      for (const utilityName of findUndefinedSemanticColorUtilities(
        content,
        declaredColors
      )) {
        missing.push(`${file.slice(themerSrc.length + 1)}: ${utilityName}`)
      }
    }

    expect(missing).toEqual([])
  })
})

// themer.css scans the UI package for class names, minus the components the
// Themer never renders (their classes would ship in every Host page). The
// exclusions must be exactly the components no Themer module reaches: one too
// many and a rendered component loses its styles; one too few and dead CSS
// ships again.
describe("the UI components themer.css leaves out", () => {
  /** The UI package file an import names, if it names one. */
  function uiFile(from: string, specifier: string): string | undefined {
    const base = specifier.startsWith("@workspace/ui/")
      ? join(uiSrc, specifier.slice("@workspace/ui/".length))
      : from.startsWith(uiSrc) && specifier.startsWith(".")
        ? join(dirname(from), specifier)
        : undefined
    return (
      base && [`${base}.tsx`, `${base}.ts`].find((file) => existsSync(file))
    )
  }

  function reachedUiFiles(): Set<string> {
    const reached = new Set<string>()
    const queue = sourceFiles(themerSrc)
    for (let file = queue.pop(); file; file = queue.pop()) {
      const imports = readFileSync(file, "utf8").matchAll(
        /(?:from|import\(?)\s*["']([^"']+)["']/g
      )
      for (const [, specifier = ""] of imports) {
        const target = uiFile(file, specifier)
        if (!target || reached.has(target)) continue
        reached.add(target)
        queue.push(target)
      }
    }
    return reached
  }

  it("are exactly the ones no Themer module reaches", () => {
    const css = readFileSync(join(here, "themer.css"), "utf8")
    const excluded = Array.from(
      css.matchAll(/@source not "[./]+\/ui\/src\/components\/([\w-]+)\.tsx";/g),
      ([, name = ""]) => name
    )
    const reached = reachedUiFiles()
    const unreached = readdirSync(join(uiSrc, "components"))
      .filter((name) => name.endsWith(".tsx"))
      .filter((name) => !reached.has(join(uiSrc, "components", name)))
      .map((name) => name.replace(/\.tsx$/, ""))

    expect(excluded.sort()).toEqual(unreached.sort())
  })
})
