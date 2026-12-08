// Compiles the Themer UI's CSS (src/styles/themer.css) with Tailwind v4 and
// writes it as a string module, src/generated/themer-css.ts, that <Themer>
// injects at mount. Run by the `build:css` script before typecheck, test
// and build (turbo.json); the output is not checked in.
//
// After Tailwind, four rewrites (the scoping decision of #11, see
// src/styles/themer.css):
// 1. Strip every custom property declared as a reference to itself
//    (`--spacing: var(--spacing, …)`): `@theme inline` keys named like the
//    page's variables compile to those, and on the page they form a cycle
//    that invalidates the Host's own value.
// 2. Unwrap every `@layer`; Preflight, the base rules and the utilities go
//    into one `@scope ([data-themer]) to ([data-themer-host])`, with `html`,
//    `:root` and `:host` selectors rewritten to `:scope`.
// 3. Prefix every `@keyframes` name with `themer-` and rewrite each
//    `animation`/`animation-name` reference to match: keyframes are
//    document-wide, so an unprefixed `spin` or `enter` would replace the
//    Host's own animation of that name.
// 4. `@property`, `@keyframes` and `@font-face` stay at the top level
//    (document-wide by nature), and view-transition.css is appended as is.
//    The `@property` registrations (Tailwind's `--tw-*`) are the one
//    remaining leak, listed in the README.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import tailwind from "@tailwindcss/postcss"
import postcss from "postcss"

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const entry = path.join(pkg, "src/styles/themer.css")
const appended = path.join(pkg, "src/styles/view-transition.css")
const outFile = path.join(pkg, "src/generated/themer-css.ts")
const bridgeEntry = path.join(pkg, "src/styles/css-bridge.css")
const bridgeOutFile = path.join(pkg, "src/generated/bridge-css.ts")

const SCOPE_PRELUDE = "([data-themer]) to ([data-themer-host])"
const PREVIEW_SCOPE_PRELUDE =
  "([data-themer-preview-canvas], [data-themer-preview-portals]) to ([data-themer-host], [data-ui-isolate])"
const TOP_LEVEL_AT_RULES = new Set(["property", "keyframes", "font-face"])
const ROOT_SELECTOR = /^(html|:root|:host)$/
const KEYFRAMES_PREFIX = "themer-"

/**
 * Tier A `@theme inline` indirection block for Host apps and exported CSS
 * (Spec 2). Redeclaring this after `@import "@workspace/ui/globals.css"`
 * remaps Tailwind v4's inlined radius and shadow utilities without touching
 * `packages/ui`.
 */
const TIER_A_THEME_INLINE_CSS = [
  "@theme inline {",
  "  --radius-sm: calc(var(--radius) * 0.6);",
  "  --radius-md: calc(var(--radius) * 0.8);",
  "  --radius-lg: var(--radius);",
  "  --radius-xl: calc(var(--radius) * 1.4);",
  "  --radius-2xl: calc(var(--radius) * 1.8);",
  "  --radius-3xl: calc(var(--radius) * 2.2);",
  "  --radius-4xl: var(--_ui-r-4xl, calc(var(--radius) * 2.6));",
  "  --shadow-2xs: var(--shadow-2xs, 0 1px rgb(0 0 0 / 0.05));",
  "  --shadow-xs: var(--shadow-xs, 0 1px 2px 0 rgb(0 0 0 / 0.05));",
  "  --shadow-sm: var(--shadow-sm, 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1));",
  "  --shadow: var(--shadow, 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1));",
  "  --shadow-md: var(--shadow-md, 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1));",
  "  --shadow-lg: var(--shadow-lg, 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1));",
  "  --shadow-xl: var(--shadow-xl, 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1));",
  "  --shadow-2xl: var(--shadow-2xl, 0 25px 50px -12px rgb(0 0 0 / 0.25));",
  "}",
].join("\n")

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** True for `--x: var(--x)` and `--x: var(--x, fallback)`. */
function isSelfReference(decl) {
  if (!decl.prop.startsWith("--")) return false
  return new RegExp(`^var\\(\\s*${escapeRegExp(decl.prop)}\\s*[,)]`).test(
    decl.value.trim()
  )
}

/** Drops rules and blocks left empty, repeating as parents empty in turn. */
function removeEmpty(container) {
  let removed = true
  while (removed) {
    removed = false
    container.walk((node) => {
      if (node.nodes?.length === 0) {
        node.remove()
        removed = true
      }
    })
  }
}

function rootToScope(node) {
  const rewrite = (rule) => {
    const selectors = rule.selectors.map((s) =>
      ROOT_SELECTOR.test(s.trim()) ? ":scope" : s
    )
    rule.selectors = [...new Set(selectors)]
  }
  if (node.type === "rule") rewrite(node)
  node.walkRules?.(rewrite)
}

function unlayer(nodes) {
  return nodes.flatMap((node) => {
    if (node.type === "atrule" && node.name === "layer")
      return node.nodes ? unlayer(node.nodes.slice()) : []
    return [node]
  })
}

/**
 * Renames every `@keyframes` to `themer-<name>` (names already prefixed are
 * kept) and rewrites the `animation`/`animation-name` declarations that use
 * them.
 */
function prefixKeyframes(root) {
  const renamed = new Map()
  root.walkAtRules("keyframes", (rule) => {
    const name = rule.params.trim()
    if (name.startsWith(KEYFRAMES_PREFIX)) return
    renamed.set(name, `${KEYFRAMES_PREFIX}${name}`)
    rule.params = renamed.get(name)
  })
  if (!renamed.size) return
  // A name is a whole identifier: `enter` but not `--tw-enter-opacity`.
  const names = new RegExp(
    `(?<![\\w-])(${[...renamed.keys()].map(escapeRegExp).join("|")})(?![\\w-])`,
    "g"
  )
  root.walkDecls(/^animation(-name)?$/, (decl) => {
    decl.value = decl.value.replace(names, (name) => renamed.get(name))
  })
}

function scopeThemerCss(css) {
  const root = postcss.parse(css)

  root.walkDecls((decl) => {
    if (isSelfReference(decl)) decl.remove()
  })
  removeEmpty(root)
  prefixKeyframes(root)

  const scope = postcss.atRule({ name: "scope", params: SCOPE_PRELUDE })
  const top = []
  for (const node of unlayer(root.nodes.slice())) {
    if (node.type === "comment") continue
    if (node.type === "atrule" && TOP_LEVEL_AT_RULES.has(node.name)) {
      top.push(node)
      continue
    }
    rootToScope(node)
    scope.append(node)
  }

  const out = postcss.root()
  out.append(top.map((n) => n.clone()))
  if (scope.nodes.length) out.append(scope)
  return out.toString()
}

function expandSelfSelector(selector) {
  const trimmed = selector.trim()
  if (trimmed.includes(":scope")) return [trimmed]
  // Preserve leading type selectors (`svg.lucide` -> `svg:where(:scope).lucide`)
  // and keep self-match specificity equal to descendant-match specificity via `:where(:scope)`.
  const typeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9-]*)(.*)$/)
  const selfSelector = typeMatch
    ? `${typeMatch[1]}:where(:scope)${typeMatch[2]}`
    : `:where(:scope)${trimmed}`
  return [selfSelector, trimmed]
}

/**
 * Inside CSS `@scope (root) to (limit)`, a bare selector like `[data-slot="card"]`
 * only matches descendants of the scoping root, never the root element itself.
 * Expand every selector inside axis/framing `@scope` blocks so local overrides
 * placed directly on a component (e.g. `<Card data-ui-framing="open">`) match
 * identically to ancestor wrappers (`<section data-ui-framing="open"><Card>`).
 */
function expandSelfScopedRules(root) {
  root.walkAtRules("scope", (atRule) => {
    if (
      atRule.params.replace(/\s+/g, " ").trim() ===
      "(:root) to ([data-ui-isolate])"
    )
      return
    atRule.walkRules((rule) => {
      rule.selectors = rule.selectors.flatMap(expandSelfSelector)
    })
  })
}

function wrapSelectorInWhere(selector) {
  const trimmed = selector.trim()
  const pseudoMatch = trimmed.match(/^(.*?)(::[a-z-]+(?:\([^)]*\))?)$/i)
  if (pseudoMatch) {
    return `:where(${pseudoMatch[1].trim()})${pseudoMatch[2]}`
  }
  return `:where(${trimmed})`
}

function scopeSelectorToPreview(selector, { keepSpecificity = false } = {}) {
  const trimmed = selector.trim()
  const pseudoMatch = trimmed.match(/^(.*?)(::[a-z-]+(?:\([^)]*\))?)$/i)
  const base = pseudoMatch ? pseudoMatch[1].trim() : trimmed
  const pseudo = pseudoMatch ? pseudoMatch[2] : ""
  if (!keepSpecificity) {
    // Specificity (0, 0, 1): beats THEMER_CSS Preflight `*, :after, :before`
    // (0, 0, 0) regardless of @scope proximity, while yielding to every
    // consumer/stock Tailwind utility (0, 1, 0)+.
    return `html :where(:is([data-themer-preview-canvas], [data-themer-preview-portals]) ${base}):where(:not([data-themer-host] *, [data-ui-isolate] *, [data-ui-isolate]))${pseudo}`
  }
  return `:is([data-themer-preview-canvas], [data-themer-preview-portals]) ${base}:where(:not([data-themer-host] *, [data-ui-isolate] *, [data-ui-isolate]))${pseudo}`
}

function zeroSpecificityRules(container) {
  container.walkRules((rule) => {
    rule.selectors = rule.selectors.map(wrapSelectorInWhere)
  })
}

function scopeRulesToPreview(container, options) {
  container.walkRules((rule) => {
    rule.selectors = rule.selectors.map((s) =>
      scopeSelectorToPreview(s, options)
    )
  })
}

/**
 * Builds the unlayered Workspace Preview mirror of `@layer components` and
 * `@layer themer-bridge` scoped strictly to `[data-themer-preview-canvas]` and
 * `[data-themer-preview-portals]` (stopping at `[data-themer-host]` and
 * `[data-ui-isolate]`). This lets built-in Workspace Preview tabs respond live
 * to all 8 Container Framings, Finishes, Design Axes, local element overrides,
 * and Family Overrides without adding bridge rules to `themer.css` or touching
 * Themer UI chrome.
 */
function buildWorkspacePreviewMirror(bridgeRoot) {
  const out = postcss.root()

  const wrapPreviewScope = (nodes) => {
    const scope = postcss.atRule({
      name: "scope",
      params: PREVIEW_SCOPE_PRELUDE,
    })
    for (const node of nodes) scope.append(node)
    return scope
  }

  const mirrorNode = (node, { keepSpecificity }) => {
    const clone = node.clone()
    if (clone.type === "atrule" && clone.name === "scope") {
      if (
        clone.params.replace(/\s+/g, " ").trim() ===
        "(:root) to ([data-ui-isolate])"
      ) {
        if (keepSpecificity) {
          return wrapPreviewScope(clone.nodes.slice())
        }
        // Keep `(:root)` proximity on `@layer components` base hooks equal to
        // axis `@scope` blocks so later framing/finish rules win by source order.
        scopeRulesToPreview(clone, { keepSpecificity: false })
        return clone
      }
      // Keep the outer axis `@scope` intact and constrain each rule selector
      // to `[data-themer-preview-canvas]` / `[data-themer-preview-portals]`.
      // `@layer components` lowers to `(0, 0, 0)` so consumer utilities win;
      // `@layer themer-bridge` keeps specificity so class-guarded hooks beat
      // `THEMER_CSS` stock utilities regardless of `@scope` proximity.
      scopeRulesToPreview(clone, { keepSpecificity })
      return clone
    }
    if (
      clone.type === "atrule" &&
      (clone.name === "supports" || clone.name === "media")
    ) {
      const mirroredChildren = clone.nodes.map((child) =>
        mirrorNode(child, { keepSpecificity })
      )
      clone.removeAll()
      for (const child of mirroredChildren) clone.append(child)
      return clone
    }
    if (!keepSpecificity) {
      if (clone.type === "rule") {
        clone.selectors = clone.selectors.map(wrapSelectorInWhere)
      } else {
        zeroSpecificityRules(clone)
      }
    }
    return wrapPreviewScope([clone])
  }

  bridgeRoot.each((node) => {
    if (node.type !== "atrule" || node.name !== "layer" || !node.nodes) return
    const layerName = node.params.trim()
    if (layerName === "components") {
      for (const child of node.nodes) {
        out.append(mirrorNode(child, { keepSpecificity: false }))
      }
    } else if (layerName === "themer-bridge") {
      for (const child of node.nodes) {
        out.append(mirrorNode(child, { keepSpecificity: true }))
      }
    }
  })

  return out.toString()
}

function compactCss(css) {
  return css
    .replace(/\s*\n\s*/g, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\s*{\s*/g, "{")
    .replace(/\s*}\s*/g, "}")
    .replace(/\s*;\s*/g, ";")
    .replace(/;}/g, "}")
    .trim()
}

function normalizeRegistryText(value) {
  return value
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .trim()
}

/**
 * Converts a PostCSS AST into the nested JSON shape accepted by
 * `@shadcn/registry` `css` (`update-css.ts`), normalizing every selector,
 * at-rule prelude, and value to canonical single-line single-spaced strings so
 * repeated `npx shadcn@latest add` runs are byte-for-byte idempotent.
 */
function astToRegistryCss(container) {
  const out = {}
  container.each((node) => {
    if (node.type === "decl") {
      out[node.prop] = normalizeRegistryText(node.value)
    } else if (node.type === "rule") {
      const key = normalizeRegistryText(node.selector)
      const val = astToRegistryCss(node)
      out[key] =
        out[key] && typeof out[key] === "object" ? { ...out[key], ...val } : val
    } else if (node.type === "atrule") {
      if (node.name === "property") return
      const key = node.params
        ? `@${node.name} ${normalizeRegistryText(node.params)}`
        : `@${node.name}`
      const val = node.nodes ? astToRegistryCss(node) : {}
      out[key] =
        out[key] && typeof out[key] === "object" ? { ...out[key], ...val } : val
    }
  })
  return out
}

function buildBridgeModule() {
  const raw = fs.readFileSync(bridgeEntry, "utf8")
  const root = postcss.parse(raw, { from: bridgeEntry })

  root.walkComments((comment) => comment.remove())

  root.walkDecls((decl) => {
    if (decl.important) {
      throw new Error(
        `css-bridge.css must not use !important (${decl.prop}: ${decl.value})`
      )
    }
  })

  const propertyNames = []
  const propertyRoot = postcss.root()
  const rulesRoot = postcss.root()

  root.each((node) => {
    if (node.type === "atrule" && node.name === "property") {
      propertyNames.push(node.params.trim())
      propertyRoot.append(node.clone())
    } else {
      rulesRoot.append(node.clone())
    }
  })

  expandSelfScopedRules(rulesRoot)

  let layerOrderCss =
    "@layer theme, base, components, utilities, themer-bridge;"
  const layersRoot = postcss.root()
  rulesRoot.each((node) => {
    if (node.type === "atrule" && node.name === "layer" && !node.nodes) {
      layerOrderCss = `@layer ${normalizeRegistryText(node.params)};`
    } else {
      layersRoot.append(node.clone())
    }
  })

  const propertiesPrettyCss = propertyRoot.toString().trim()
  const layersPrettyCss = layersRoot.toString().trim()
  const registryCss = astToRegistryCss(rulesRoot)

  const propertiesCss = compactCss(propertiesPrettyCss)
  const rulesCss = compactCss(rulesRoot.toString())
  const hostBridgeCss = `${propertiesCss}\n${rulesCss}`
  if (hostBridgeCss.includes("data-themer")) {
    throw new Error(
      "css-bridge.css must not contain data-themer* selectors (ADR 0004)"
    )
  }

  const workspacePreviewCss = compactCss(buildWorkspacePreviewMirror(rulesRoot))
  const runtimeBridgeCss = `${hostBridgeCss}\n${workspacePreviewCss}`

  const moduleSource = [
    "// Generated by scripts/build-css.mjs from src/styles/css-bridge.css. Do not edit.",
    "export interface BridgeRegistryCssTree {",
    "  readonly [key: string]: string | BridgeRegistryCssTree",
    "}",
    `export const BRIDGE_PROPERTY_NAMES = ${JSON.stringify(propertyNames)} as const;`,
    `export const TIER_A_THEME_INLINE_CSS = ${JSON.stringify(TIER_A_THEME_INLINE_CSS)};`,
    `export const BRIDGE_PROPERTIES_CSS = ${JSON.stringify(propertiesCss)};`,
    `export const BRIDGE_PROPERTIES_PRETTY_CSS = ${JSON.stringify(propertiesPrettyCss)};`,
    `export const BRIDGE_LAYER_ORDER_CSS = ${JSON.stringify(layerOrderCss)};`,
    `export const BRIDGE_LAYERS_PRETTY_CSS = ${JSON.stringify(layersPrettyCss)};`,
    `export const BRIDGE_RULES_CSS = ${JSON.stringify(rulesCss)};`,
    `export const BRIDGE_REGISTRY_CSS: BridgeRegistryCssTree = ${JSON.stringify(registryCss)};`,
    `export const WORKSPACE_PREVIEW_BRIDGE_CSS = ${JSON.stringify(workspacePreviewCss)};`,
    "export const HOST_BRIDGE_CSS = `${BRIDGE_PROPERTIES_CSS}\\n${BRIDGE_RULES_CSS}`;",
    "export const RUNTIME_BRIDGE_CSS = `${HOST_BRIDGE_CSS}\\n${WORKSPACE_PREVIEW_BRIDGE_CSS}`;",
    "",
  ].join("\n")

  fs.mkdirSync(path.dirname(bridgeOutFile), { recursive: true })
  const tmp = `${bridgeOutFile}.${process.pid}.tmp`
  fs.writeFileSync(tmp, moduleSource)
  fs.renameSync(tmp, bridgeOutFile)
  console.log(
    `bridge css: host ${(hostBridgeCss.length / 1024).toFixed(1)} kB, runtime ${(runtimeBridgeCss.length / 1024).toFixed(1)} kB -> ${path.relative(pkg, bridgeOutFile)}`
  )
}

async function build() {
  const input = fs.readFileSync(entry, "utf8")
  const compiled = await postcss([
    tailwind({ optimize: { minify: true } }),
  ]).process(input, { from: entry })
  const css = `${scopeThemerCss(compiled.css)}\n${fs.readFileSync(appended, "utf8")}`
  const moduleSource = [
    "// Generated by scripts/build-css.mjs from src/styles/. Do not edit.",
    "/** The Themer UI's CSS, scoped to `[data-themer]`; injected at mount. */",
    `export const THEMER_CSS = ${JSON.stringify(css)};`,
    "",
  ].join("\n")

  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  // Atomic: typecheck and test may build concurrently.
  const tmp = `${outFile}.${process.pid}.tmp`
  fs.writeFileSync(tmp, moduleSource)
  fs.renameSync(tmp, outFile)
  console.log(
    `themer css: ${(css.length / 1024).toFixed(1)} kB -> ${path.relative(pkg, outFile)}`
  )

  buildBridgeModule()
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
)
  await build()
