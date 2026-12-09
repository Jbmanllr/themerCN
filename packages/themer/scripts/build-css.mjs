// Compiles the Themer UI's CSS (src/styles/themer.css) with Tailwind v4 and
// writes src/generated/themer-css.ts, plus splits src/styles/css-bridge.css
// into src/generated/bridge-runtime-css.ts (eager runtime) and
// src/generated/bridge-export-css.ts (export-only pretty/registry CSS strings).
// Run by `build:css` before typecheck, test, and build (turbo.json); generated
// files are gitignored.
//
// After Tailwind, five rewrites:
// 1. Strip self-referencing custom properties (`--spacing: var(--spacing, …)`).
// 2. Unwrap `@layer` and move Preflight, base, and utilities into one unlayered
//    `@scope ([data-themer]) to ([data-themer-host])`, rewriting `html`/`:root`/`:host`
//    to `:scope`.
// 3. Prefix every `@keyframes` name with `themer-` and rewrite references.
// 4. Extract compiled variant shadow rules from `THEMER_CSS` into an unlayered
//    Workspace Preview tail with a transparent-wrapper guard (zero `!important`,
//    zero `--_ui-shadow`, zero runtime CSSOM walk on `THEMER_CSS`).
// 5. Split `css-bridge.css` into Tier A Host rules (`HOST_BRIDGE_CSS`),
//    unpatched-Host Tier B radii fallbacks (`BRIDGE_RADII_FALLBACK_CSS`), a
//    single outer `@scope` Workspace Preview donut (`S :scope, S` inner roots +
//    `@container` recursion), and export-only strings (`bridge-export-css.ts`).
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
const bridgeRuntimeOutFile = path.join(
  pkg,
  "src/generated/bridge-runtime-css.ts"
)
const bridgeExportOutFile = path.join(pkg, "src/generated/bridge-export-css.ts")
const legacyBridgeOutFile = path.join(pkg, "src/generated/bridge-css.ts")

const SCOPE_PRELUDE = "([data-themer]) to ([data-themer-host])"
const PREVIEW_SCOPE_PRELUDE =
  "([data-themer-preview-canvas], [data-themer-preview-portals]) to ([data-themer-host], [data-ui-isolate])"
const TOP_LEVEL_AT_RULES = new Set(["property", "keyframes", "font-face"])
const ROOT_SELECTOR = /^(html|:root|:host)$/
const KEYFRAMES_PREFIX = "themer-"

const SHADOW_SCALE_SET = new Set([
  "shadow-2xs",
  "shadow-xs",
  "shadow-sm",
  "shadow",
  "shadow-md",
  "shadow-lg",
  "shadow-xl",
  "shadow-2xl",
  "shadow-none",
])

/**
 * Framing envelopes whose outer `[data-slot="card"]` is a transparent wrapper
 * (shadows belong to inner surfaces/caps, never the outer wrapper). Guarding
 * wildcard descendant `*:data-[slot=card]:shadow-*` rules here prevents
 * Dashboard preview `section-cards.tsx` from casting phantom outer shadows
 * while direct card shadow utilities (`hover:shadow-md`, `2xl:shadow-md`, etc.)
 * still win cleanly.
 */
const TRANSPARENT_OUTER_FRAMING_SELECTORS = [
  '[data-ui-framing~="e-split"]',
  '[data-ui-framing~="e-nested"]',
  '[data-ui-framing~="e-open"]',
  '[data-ui-framing="nested"]',
  '[data-ui-framing="segmented"]',
  '[data-ui-framing="outboard"]',
  '[data-ui-framing="open"]',
  '[data-ui-framing="detached"]',
  '[data-ui-framing="sleeve"]',
  '[data-ui-families~="cards-e-split"]',
  '[data-ui-families~="cards-e-nested"]',
  '[data-ui-families~="cards-e-open"]',
  '[data-ui-families~="cards-framing-nested"]',
  '[data-ui-families~="cards-framing-segmented"]',
  '[data-ui-families~="cards-framing-outboard"]',
  '[data-ui-families~="cards-framing-open"]',
  '[data-ui-families~="cards-framing-detached"]',
  '[data-ui-families~="cards-framing-sleeve"]',
]

/**
 * Tier A `@theme inline` indirection block for Host apps and exported CSS.
 * Maps all 7 `--radius-sm..4xl` steps through non-inheritable `--_ui-r-*`
 * pipes plus `:root { --themer-tier-a-radii: 1; }` marker so runtime
 * `ensureBridgeStyle` omits competing `BRIDGE_RADII_FALLBACK_CSS` rules.
 */
const TIER_A_THEME_INLINE_CSS = [
  "@theme inline {",
  "  --radius-sm: var(--_ui-r-sm, calc(var(--radius) * 0.6));",
  "  --radius-md: var(--_ui-r-md, calc(var(--radius) * 0.8));",
  "  --radius-lg: var(--_ui-r-lg, var(--radius));",
  "  --radius-xl: var(--_ui-r-xl, calc(var(--radius) * 1.4));",
  "  --radius-2xl: var(--_ui-r-2xl, calc(var(--radius) * 1.8));",
  "  --radius-3xl: var(--_ui-r-3xl, calc(var(--radius) * 2.2));",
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
  ":root {",
  "  --themer-tier-a-radii: 1;",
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

const SELECTOR_CLASS = /\.((?:\\[\da-f]{1,6} ?|\\.|[\w-])+)/gi
const CSS_ESCAPE = /\\(?:([\da-f]{1,6}) ?|(.))/gi

function unescapeClass(escaped) {
  return escaped.replace(CSS_ESCAPE, (_, hex, char) =>
    hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : (char ?? "")
  )
}

function variantShadowInfo(selectorText) {
  let size = null
  let isWildcardCardDescendant = false
  for (const [, escaped = ""] of selectorText.matchAll(SELECTOR_CLASS)) {
    const unescaped = unescapeClass(escaped)
    const colon = unescaped.lastIndexOf(":")
    const found = colon >= 0 ? unescaped.slice(colon + 1) : ""
    if (!SHADOW_SCALE_SET.has(found)) continue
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

/**
 * Extracts compiled variant shadow rules from `THEMER_CSS` into two ordered
 * buckets appended at the tail of `WORKSPACE_PREVIEW_BRIDGE_CSS` (zero
 * `!important`, zero `--_ui-shadow`):
 * 1. `wildcardCardNodes`: descendant `*:data-[slot=card]:shadow-*` rules
 *    (non-`shadow-none`), followed immediately by a transparent-wrapper `@scope`
 *    guard resetting `--tw-shadow: 0 0 #0000` on transparent outer wrappers.
 * 2. `directNodes`: direct responsive/state/variant shadow rules (`hover:`,
 *    `2xl:`, `shadow-none`, etc.), emitted AFTER the guard so direct consumer
 *    card shadow utilities always win cleanly.
 */
function extractPreviewVariantShadows(themerCss) {
  const root = postcss.parse(themerCss)
  const wildcardCardNodes = []
  const wildcardCardSelectors = []
  const directNodes = []

  function walkContainer(container, wildcardTarget, directTarget) {
    container.each((node) => {
      if (node.type === "rule") {
        let shadowDecl = null
        node.walkDecls("--tw-shadow", (decl) => {
          if (!decl.important) shadowDecl = decl
        })
        if (!shadowDecl) return
        const info = variantShadowInfo(node.selector)
        if (!info) return
        const cloned = postcss.rule({ selector: node.selector })
        cloned.append(
          postcss.decl({
            prop: "--tw-shadow",
            value: info.size === "shadow-none" ? "0 0 #0000" : shadowDecl.value,
          })
        )
        if (info.isWildcardCardDescendant && info.size !== "shadow-none") {
          wildcardTarget.push(cloned)
          wildcardCardSelectors.push(node.selector)
        } else {
          directTarget.push(cloned)
        }
        return
      }
      if (node.type === "atrule" && node.nodes) {
        if (node.name === "scope") {
          walkContainer(node, wildcardTarget, directTarget)
          return
        }
        if (
          node.name === "media" ||
          node.name === "supports" ||
          node.name === "container"
        ) {
          const innerWildcard = []
          const innerDirect = []
          walkContainer(node, innerWildcard, innerDirect)
          if (innerWildcard.length > 0) {
            const wrapper = postcss.atRule({
              name: node.name,
              params: node.params,
            })
            for (const item of innerWildcard) wrapper.append(item)
            wildcardTarget.push(wrapper)
          }
          if (innerDirect.length > 0) {
            const wrapper = postcss.atRule({
              name: node.name,
              params: node.params,
            })
            for (const item of innerDirect) wrapper.append(item)
            directTarget.push(wrapper)
          }
        }
      }
    })
  }

  walkContainer(root, wildcardCardNodes, directNodes)
  return { wildcardCardNodes, wildcardCardSelectors, directNodes }
}

function splitTopLevelCommas(input) {
  const parts = []
  let depth = 0
  let start = 0
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]
    if (ch === "(") depth += 1
    else if (ch === ")") depth = Math.max(0, depth - 1)
    else if (ch === "," && depth === 0) {
      parts.push(input.slice(start, i).trim())
      start = i + 1
    }
  }
  const tail = input.slice(start).trim()
  if (tail) parts.push(tail)
  return parts
}

/**
 * Splits a `@scope (roots) to (limits)` prelude into `{ roots, limit }`.
 */
function parseScopePrelude(params) {
  const trimmed = params.trim()
  let depth = 0
  let rootEnd = -1
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i]
    if (ch === "(") depth += 1
    else if (ch === ")") {
      depth -= 1
      if (depth === 0) {
        rootEnd = i
        break
      }
    }
  }
  if (rootEnd === -1 || trimmed[0] !== "(") return null
  const roots = trimmed.slice(1, rootEnd).trim()
  const rest = trimmed.slice(rootEnd + 1).trim()
  const toMatch = rest.match(/^to\s*\(([\s\S]*)\)$/)
  return {
    roots,
    limit: toMatch ? toMatch[1].trim() : null,
  }
}

/**
 * Rewrites an inner `@scope` root prelude inside the outer preview donut
 * (`@scope ([data-themer-preview-canvas], [data-themer-preview-portals]) ...`)
 * so each root selector `S` matches both global ancestors (`S :scope`, where
 * `:scope` is the preview canvas/portals root) and local descendants inside
 * the preview (`S`). Selectors anchored on `html` only need `S :scope`.
 */
function rewriteScopePreludeForPreview(params) {
  const parsed = parseScopePrelude(params)
  if (!parsed) return params
  const rewrittenRoots = splitTopLevelCommas(parsed.roots).flatMap((sel) => {
    if (/^html(?=$|[\s.:[#])/.test(sel)) {
      return [`${sel} :scope`]
    }
    return [`${sel} :scope`, sel]
  })
  const rootPart = `(${rewrittenRoots.join(", ")})`
  return parsed.limit ? `${rootPart} to (${parsed.limit})` : rootPart
}

function expandSelfSelector(selector) {
  const trimmed = selector.trim()
  if (trimmed.includes(":scope")) return [trimmed]
  const typeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9-]*)(.*)$/)
  const selfSelector = typeMatch
    ? `${typeMatch[1]}:where(:scope)${typeMatch[2]}`
    : `:where(:scope)${trimmed}`
  return [selfSelector, trimmed]
}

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

function zeroSpecificityRules(container) {
  container.walkRules((rule) => {
    rule.selectors = rule.selectors.map(wrapSelectorInWhere)
  })
}

/**
 * Builds the unlayered Workspace Preview mirror using a SINGLE outer
 * `@scope ([data-themer-preview-canvas], [data-themer-preview-portals]) to ([data-themer-host], [data-ui-isolate])`
 * donut:
 * - `@layer components`: drops to `(0, 0, 0)` via `:where(...)`.
 * - `@layer themer-bridge`: keeps exact specificity with zero per-selector prefixing.
 * - Recurses into `@supports`, `@media`, and `@container` blocks identically to Host CSS.
 * - Appends build-time extracted preview variant shadow rules plus a transparent-wrapper
 *   guard for wildcard descendant card shadows at the tail of the donut.
 */
function buildWorkspacePreviewMirror(bridgeRoot, previewShadows) {
  const donut = postcss.atRule({
    name: "scope",
    params: PREVIEW_SCOPE_PRELUDE,
  })

  const mirrorNode = (node, { keepSpecificity }) => {
    const clone = node.clone()
    if (clone.type === "atrule" && clone.name === "scope") {
      if (
        clone.params.replace(/\s+/g, " ").trim() ===
        "(:root) to ([data-ui-isolate])"
      ) {
        if (!keepSpecificity) zeroSpecificityRules(clone)
        return clone.nodes.slice()
      }
      clone.params = rewriteScopePreludeForPreview(clone.params)
      if (!keepSpecificity) zeroSpecificityRules(clone)
      return [clone]
    }
    if (
      clone.type === "atrule" &&
      (clone.name === "supports" ||
        clone.name === "media" ||
        clone.name === "container")
    ) {
      const mirroredChildren = clone.nodes.flatMap((child) =>
        mirrorNode(child, { keepSpecificity })
      )
      clone.removeAll()
      for (const child of mirroredChildren) clone.append(child)
      return [clone]
    }
    if (!keepSpecificity) {
      if (clone.type === "rule") {
        clone.selectors = clone.selectors.map(wrapSelectorInWhere)
      } else {
        zeroSpecificityRules(clone)
      }
    }
    return [clone]
  }

  bridgeRoot.each((node) => {
    if (node.type !== "atrule" || node.name !== "layer" || !node.nodes) return
    const layerName = node.params.trim()
    if (layerName === "components") {
      for (const child of node.nodes) {
        for (const outNode of mirrorNode(child, { keepSpecificity: false })) {
          donut.append(outNode)
        }
      }
    } else if (layerName === "themer-bridge") {
      for (const child of node.nodes) {
        for (const outNode of mirrorNode(child, { keepSpecificity: true })) {
          donut.append(outNode)
        }
      }
    }
  })

  for (const shadowNode of previewShadows.wildcardCardNodes) {
    donut.append(shadowNode.clone())
  }
  if (previewShadows.wildcardCardSelectors.length > 0) {
    const guardRoots = TRANSPARENT_OUTER_FRAMING_SELECTORS.flatMap((sel) => [
      `${sel} :scope`,
      sel,
    ]).join(", ")
    const guardScope = postcss.atRule({
      name: "scope",
      params: `(${guardRoots}) to (:scope [data-ui-framing]:not([data-frame="section"]):not([data-slot="item"]):not([data-slot="sidebar"]), :scope [data-ui-families~="cards-framing"], [data-ui-isolate])`,
    })
    const guardRule = postcss.rule({
      selector: [...new Set(previewShadows.wildcardCardSelectors)].join(", "),
    })
    guardRule.append(postcss.decl({ prop: "--tw-shadow", value: "0 0 #0000" }))
    guardScope.append(guardRule)
    donut.append(guardScope)
  }
  for (const shadowNode of previewShadows.directNodes) {
    donut.append(shadowNode.clone())
  }

  const out = postcss.root()
  out.append(donut)
  return out.toString()
}

/**
 * Extracts marked Tier B scale-radius fallback blocks (`@themer-radii-fallback-start`
 * .. `@themer-radii-fallback-end`) out of `@layer themer-bridge` so Tier A
 * builds omit them cleanly while unpatched Hosts can append
 * `BRIDGE_RADII_FALLBACK_CSS` at mount time.
 */
function extractRadiiFallbackRules(root) {
  const fallbackScope = postcss.atRule({
    name: "scope",
    params: "(:root) to ([data-ui-isolate])",
  })

  root.walkAtRules("layer", (layerRule) => {
    if (layerRule.params.trim() !== "themer-bridge" || !layerRule.nodes) return
    layerRule.walkAtRules("scope", (scopeRule) => {
      if (
        scopeRule.params.replace(/\s+/g, " ").trim() !==
        "(:root) to ([data-ui-isolate])"
      )
        return
      let insideFallback = false
      const toMove = []
      for (const node of scopeRule.nodes.slice()) {
        if (node.type === "comment") {
          const text = node.text.trim()
          if (text === "@themer-radii-fallback-start") {
            insideFallback = true
            continue
          }
          if (text === "@themer-radii-fallback-end") {
            insideFallback = false
            continue
          }
        }
        if (insideFallback && node.type !== "comment") {
          toMove.push(node)
        }
      }
      for (const node of toMove) {
        fallbackScope.append(node.clone())
        node.remove()
      }
    })
  })

  if (!fallbackScope.nodes.length) return ""
  const fallbackLayer = postcss.atRule({
    name: "layer",
    params: "themer-bridge",
  })
  fallbackLayer.append(fallbackScope)
  const fallbackRoot = postcss.root()
  fallbackRoot.append(fallbackLayer)
  return fallbackRoot.toString()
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

function writeAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.tmp`
  fs.writeFileSync(tmp, content)
  fs.renameSync(tmp, filePath)
}

function buildBridgeModules(previewShadows) {
  const raw = fs.readFileSync(bridgeEntry, "utf8")
  const root = postcss.parse(raw, { from: bridgeEntry })

  root.walkDecls((decl) => {
    if (decl.important) {
      throw new Error(
        `css-bridge.css must not use !important (${decl.prop}: ${decl.value})`
      )
    }
  })

  // Extract Tier B scale radii fallbacks BEFORE stripping comments.
  const radiiFallbackRaw = extractRadiiFallbackRules(root)
  root.walkComments((comment) => comment.remove())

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
    "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"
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
  const radiiFallbackCss = compactCss(radiiFallbackRaw)
  const hostBridgeCss = `${propertiesCss}\n${rulesCss}`
  if (
    hostBridgeCss.includes("data-themer") ||
    radiiFallbackCss.includes("data-themer")
  ) {
    throw new Error(
      "css-bridge.css must not contain data-themer* selectors (ADR 0004)"
    )
  }

  const workspacePreviewCss = compactCss(
    buildWorkspacePreviewMirror(rulesRoot, previewShadows)
  )
  const runtimeBridgeCss = `${hostBridgeCss}\n${workspacePreviewCss}`

  for (const [label, css] of [
    ["HOST_BRIDGE_CSS", hostBridgeCss],
    ["BRIDGE_RADII_FALLBACK_CSS", radiiFallbackCss],
    ["WORKSPACE_PREVIEW_BRIDGE_CSS", workspacePreviewCss],
  ]) {
    if (/\[class\s*\*=/.test(css)) {
      throw new Error(
        `${label} must not contain [class*=] attribute-substring guards`
      )
    }
  }

  const runtimeModuleSource = [
    "// Generated by scripts/build-css.mjs from src/styles/css-bridge.css. Do not edit.",
    `export const BRIDGE_PROPERTY_NAMES = ${JSON.stringify(propertyNames)} as const;`,
    `export const BRIDGE_PROPERTIES_CSS = ${JSON.stringify(propertiesCss)};`,
    `export const BRIDGE_LAYER_ORDER_CSS = ${JSON.stringify(layerOrderCss)};`,
    `export const BRIDGE_RULES_CSS = ${JSON.stringify(rulesCss)};`,
    `export const BRIDGE_RADII_FALLBACK_CSS = ${JSON.stringify(radiiFallbackCss)};`,
    `export const WORKSPACE_PREVIEW_BRIDGE_CSS = ${JSON.stringify(workspacePreviewCss)};`,
    "export const HOST_BRIDGE_CSS = `${BRIDGE_PROPERTIES_CSS}\\n${BRIDGE_RULES_CSS}`;",
    "export const RUNTIME_BRIDGE_CSS = `${HOST_BRIDGE_CSS}\\n${WORKSPACE_PREVIEW_BRIDGE_CSS}`;",
    "",
  ].join("\n")

  const exportModuleSource = [
    "// Generated by scripts/build-css.mjs from src/styles/css-bridge.css. Do not edit.",
    "// Export-only pretty/registry CSS strings — decoupled from runtime css-bridge.ts.",
    "export interface BridgeRegistryCssTree {",
    "  readonly [key: string]: string | BridgeRegistryCssTree",
    "}",
    `export const TIER_A_THEME_INLINE_CSS = ${JSON.stringify(TIER_A_THEME_INLINE_CSS)};`,
    `export const BRIDGE_PROPERTIES_PRETTY_CSS = ${JSON.stringify(propertiesPrettyCss)};`,
    `export const BRIDGE_LAYERS_PRETTY_CSS = ${JSON.stringify(layersPrettyCss)};`,
    `export const BRIDGE_REGISTRY_CSS: BridgeRegistryCssTree = ${JSON.stringify(registryCss)};`,
    "",
  ].join("\n")

  writeAtomic(bridgeRuntimeOutFile, runtimeModuleSource)
  writeAtomic(bridgeExportOutFile, exportModuleSource)
  if (fs.existsSync(legacyBridgeOutFile)) {
    fs.unlinkSync(legacyBridgeOutFile)
  }

  console.log(
    `bridge css: host ${(hostBridgeCss.length / 1024).toFixed(1)} kB, radii-fallback ${(radiiFallbackCss.length / 1024).toFixed(1)} kB, preview-donut ${(workspacePreviewCss.length / 1024).toFixed(1)} kB, runtime ${(runtimeBridgeCss.length / 1024).toFixed(1)} kB -> src/generated/bridge-runtime-css.ts + bridge-export-css.ts`
  )
}

async function build() {
  const input = fs.readFileSync(entry, "utf8")
  const compiled = await postcss([
    tailwind({ optimize: { minify: true } }),
  ]).process(input, { from: entry })
  const scoped = scopeThemerCss(compiled.css)
  const previewShadows = extractPreviewVariantShadows(scoped)
  const css = `${scoped}\n${fs.readFileSync(appended, "utf8")}`
  const moduleSource = [
    "// Generated by scripts/build-css.mjs from src/styles/. Do not edit.",
    "/** The Themer UI's CSS, scoped to `[data-themer]`; injected at mount. */",
    `export const THEMER_CSS = ${JSON.stringify(css)};`,
    "",
  ].join("\n")

  writeAtomic(outFile, moduleSource)
  console.log(
    `themer css: ${(css.length / 1024).toFixed(1)} kB (${previewShadows.wildcardCardNodes.length + previewShadows.directNodes.length} preview variant shadow nodes) -> ${path.relative(pkg, outFile)}`
  )

  buildBridgeModules(previewShadows)
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
)
  await build()
