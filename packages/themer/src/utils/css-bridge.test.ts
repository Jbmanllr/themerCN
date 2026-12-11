// Contract tests for the consuming-side CSS Bridge (src/styles/css-bridge.css
// -> src/generated/bridge-runtime-css.ts + bridge-export-css.ts
// -> src/utils/css-bridge.ts + css-bridge-export.ts):
// - Zero `!important` in bridge CSS; zero `data-themer` in Host/exported CSS.
// - All 14+ non-inheritable `@property --_ui-*` declarations (`inherits: false`).
// - All 8 Container Framings with `@scope (...) to (..., [data-ui-isolate])`,
//   direct-child anti-nesting, and `[data-slot="card-surface"]` using
//   `display: flex` (never `display: contents`).
// - Structural `[data-depth="sunken"]` blocking on `<html>` and all 14
//   floating portal components.
// - All 10 Component Families' scoped `--<family>-*` CSS custom properties
//   consumed with fallback to global/stock values.
// - Tier A `@theme inline` builder and runtime Workspace Preview mirror.
import postcss, { type AtRule, type Declaration, type Rule } from "postcss"
import { describe, expect, it } from "vitest"

import {
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_PROPERTY_NAMES,
  BRIDGE_RADII_FALLBACK_CSS,
  BRIDGE_RULES_CSS,
  HOST_BRIDGE_CSS,
  getRuntimeBridgeCss,
} from "./css-bridge"
import { WORKSPACE_PREVIEW_BRIDGE_CSS } from "./css-bridge-preview"
import {
  BRIDGE_LAYERS_PRETTY_CSS,
  BRIDGE_REGISTRY_CSS,
  TIER_A_THEME_INLINE_CSS,
  getHostBridgeCss,
} from "./css-bridge-export"
import { COMPONENT_FAMILY_IDS, FAMILY_OVERRIDE_SCHEMA } from "../types/families"
import { SHADOW_OVERRIDE_CSS } from "./apply-theme"
import { KNOWN_DERIVED_GLOBAL_PROPERTIES } from "./derive-surface"

const REQUIRED_BRIDGE_PROPERTIES = [
  "--_ui-bg",
  "--_ui-overflow",
  "--_ui-ring-shadow",
  "--_ui-shadow",
  "--_ui-radius",
  "--_ui-r-sm",
  "--_ui-r-md",
  "--_ui-r-lg",
  "--_ui-r-xl",
  "--_ui-r-2xl",
  "--_ui-r-3xl",
  "--_ui-r-4xl",
  "--_ui-card-spacing",
  "--_ui-card-gap",
  "--_ui-border-w",
  "--_ui-border-c",
  "--_ui-border-style",
  "--_ui-field-bg",
  "--_ui-field-border",
  "--_ui-field-bw",
  "--_ui-control-h",
  "--_ui-control-h-sm",
  "--_ui-control-h-lg",
  "--_ui-cell-py",
  "--_ui-contour-bg",
  "--_ui-card-bar-bg",
] as const

const PORTAL_SLOTS_BLOCKED_FROM_SUNKEN = [
  "dialog-content",
  "alert-dialog-content",
  "sheet-content",
  "drawer-popup",
  "popover-content",
  "hover-card-content",
  "tooltip-content",
  "dropdown-menu-content",
  "context-menu-content",
  "menubar-content",
  "select-content",
  "combobox-content",
  "navigation-menu-content",
  "toast",
] as const

describe("CSS Bridge stylesheet invariants", () => {
  const hostRoot = postcss.parse(HOST_BRIDGE_CSS)
  const previewRootTop = postcss.parse(WORKSPACE_PREVIEW_BRIDGE_CSS)

  it("contains zero !important declarations anywhere in Host or preview bridge CSS", () => {
    const importantDecls: string[] = []
    for (const [label, tree] of [
      ["host", hostRoot],
      ["preview", previewRootTop],
    ] as const) {
      tree.walkDecls((decl: Declaration) => {
        if (decl.important) {
          importantDecls.push(`${label}: ${decl.prop}: ${decl.value}`)
        }
      })
    }

    expect(importantDecls).toEqual([])
    expect(HOST_BRIDGE_CSS).not.toContain("!important")
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toContain("!important")
    expect(BRIDGE_RADII_FALLBACK_CSS).not.toContain("!important")
    expect(TIER_A_THEME_INLINE_CSS).not.toContain("!important")
    // Hard ban on `[class*=]` attribute-substring guards across Host, fallback, and preview CSS.
    expect(HOST_BRIDGE_CSS).not.toMatch(/\[class\s*\*=/)
    expect(BRIDGE_RADII_FALLBACK_CSS).not.toMatch(/\[class\s*\*=/)
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toMatch(/\[class\s*\*=/)
  })

  it("keeps Host and exported bridge builders free of data-themer strings (ADR 0004)", () => {
    expect(HOST_BRIDGE_CSS).not.toContain("data-themer")
    expect(BRIDGE_PROPERTIES_CSS).not.toContain("data-themer")
    expect(BRIDGE_RULES_CSS).not.toContain("data-themer")
    expect(TIER_A_THEME_INLINE_CSS).not.toContain("data-themer")
    expect(
      getHostBridgeCss({ includeThemeInline: true, includeProperties: true })
    ).not.toContain("data-themer")
  })

  it("registers only actively written and read non-inheritable @property --_ui-* declarations and keeps Tier A registered (P4)", () => {
    const props = new Map<string, Record<string, string>>()
    hostRoot.walkAtRules("property", (rule: AtRule) => {
      const decls: Record<string, string> = {}
      rule.walkDecls((d) => {
        decls[d.prop] = d.value
      })
      props.set(rule.params.trim(), decls)
    })

    // Unused --_ui-inset-shadow must not be registered.
    expect(BRIDGE_PROPERTY_NAMES).not.toContain("--_ui-inset-shadow")
    expect(props.has("--_ui-inset-shadow")).toBe(false)

    for (const name of REQUIRED_BRIDGE_PROPERTIES) {
      expect(BRIDGE_PROPERTY_NAMES).toContain(name)
      const decls = props.get(name)
      expect(decls, `missing @property ${name}`).toBeDefined()
      expect(decls?.syntax).toBe('"*"')
      expect(decls?.inherits).toBe("false")
      // Omitting initial-value lets var(--_ui-*, fallback) take the fallback.
      expect(decls?.["initial-value"]).toBeUndefined()
    }

    // Every --_ui-* referenced in Host bridge, Tier A, or SHADOW_OVERRIDE_CSS must be registered.
    const combinedReaders = `${BRIDGE_RULES_CSS}\n${TIER_A_THEME_INLINE_CSS}\n${SHADOW_OVERRIDE_CSS}`
    const referenced = new Set(
      [...combinedReaders.matchAll(/var\(\s*(--_ui-[a-z0-9-]+)/g)].map(
        (m) => m[1]!
      )
    )
    const written = new Set(
      [...BRIDGE_RULES_CSS.matchAll(/(--_ui-[a-z0-9-]+)\s*:/g)].map(
        (m) => m[1]!
      )
    )
    for (const name of referenced) {
      expect(
        props.has(name),
        `unregistered --_ui-* token referenced: ${name}`
      ).toBe(true)
    }
    // Every declared @property --_ui-* must be both actively written and actively read.
    for (const name of props.keys()) {
      expect(
        written.has(name),
        `declared @property never written: ${name}`
      ).toBe(true)
      expect(
        referenced.has(name),
        `declared @property never read: ${name}`
      ).toBe(true)
    }
  })

  it("declares the 7-layer cascade order with themer-shadow-base, themer-bridge, and themer-shadow-variants", () => {
    const layerStatements: string[] = []
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (!rule.nodes) layerStatements.push(rule.params.trim())
    })

    expect(layerStatements).toContain(
      "theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants"
    )

    const layerBlocks: string[] = []
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.nodes) layerBlocks.push(rule.params.trim())
    })
    expect(layerBlocks).toContain("components")
    expect(layerBlocks).toContain("themer-bridge")
  })

  it("covers all 8 Container Framings with @scope ending at [data-ui-isolate] and flex card-surface (zero display: contents)", () => {
    const scopeParams: string[] = []
    hostRoot.walkAtRules("scope", (rule: AtRule) => {
      scopeParams.push(rule.params)
    })

    for (const token of [
      "e-unified",
      "e-nested",
      "e-split",
      "e-immersive",
      "e-open",
      "h-nested",
      "f-nested",
      "h-segmented",
      "f-segmented",
      "h-outboard",
      "f-outboard",
      "h-detached",
      "f-detached",
      "h-sleeve",
      "f-sleeve",
      "h-immersive",
      "f-immersive",
    ]) {
      const matching = scopeParams.filter(
        (params) =>
          params.includes(`data-ui-framing~="${token}"`) &&
          params.includes(`data-ui-families~="cards-${token}"`)
      )
      expect(
        matching.length,
        `missing @scope for framing token "${token}"`
      ).toBeGreaterThan(0)
      for (const params of matching) {
        expect(params).toContain("[data-ui-isolate]")
      }
    }

    // Every @scope in the Host bridge (including BentoGrid seamless) must stop at [data-ui-isolate].
    for (const params of scopeParams) {
      expect(params, `scope missing isolation stop: ${params}`).toContain(
        "[data-ui-isolate]"
      )
      if (params.includes("[data-grid]:not(html):is(")) {
        expect(params).toContain("[data-grid]")
      }
    }

    // `[data-slot="card-surface"]` must use display: flex and NEVER display: contents.
    const contentsDecls: string[] = []
    let hasFlexCardSurface = false
    hostRoot.walkRules((rule: Rule) => {
      rule.walkDecls("display", (decl) => {
        if (decl.value.trim() === "contents") {
          contentsDecls.push(rule.selector)
        }
        if (
          rule.selector.includes('[data-slot="card-surface"]') &&
          decl.value.trim() === "flex"
        ) {
          hasFlexCardSurface = true
        }
      })
    })

    expect(contentsDecls).toEqual([])
    expect(hasFlexCardSurface).toBe(true)

    // Local axis overrides directly on a component (e.g. `<Card data-ui-framing="open">`)
    // require `:where(:scope)` self-matching alongside descendant matching inside `@scope`.
    expect(HOST_BRIDGE_CSS).toContain(':where(:scope)[data-slot="card"]')
    for (const focus of [
      "offset-ring",
      "soft-glow",
      "solid-outline",
      "high-contrast",
    ]) {
      expect(HOST_BRIDGE_CSS).toContain(`data-ui-focus="${focus}"`)
    }
  })

  it("handles CVA-without-data-variant selectors, tabs inset shadow, drawer-popup, and navigation-menu popup", () => {
    // Button bevel targets stock class tokens (`.bg-primary`, `.bg-secondary`, `.border-border`),
    // never non-existent `[data-slot="button"][data-variant=...]`.
    expect(HOST_BRIDGE_CSS).not.toMatch(/\[data-slot="button"\]\[data-variant/)
    expect(HOST_BRIDGE_CSS).not.toMatch(/\[data-slot="alert"\]\[data-variant/)
    expect(HOST_BRIDGE_CSS).not.toMatch(/\[data-slot="toggle"\]\[data-variant/)
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="button"].bg-primary')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="drawer-popup"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="navigation-menu-content"]')

    // Tabs trigger avoids border-color fight against `border-transparent!` by using inset box-shadow.
    let hasTabsInsetShadow = false
    hostRoot.walkRules((rule: Rule) => {
      if (!rule.selector.includes('[data-slot="tabs-trigger"]')) return
      rule.walkDecls("box-shadow", (decl) => {
        if (decl.value.includes("inset")) hasTabsInsetShadow = true
      })
    })
    expect(hasTabsInsetShadow).toBe(true)
  })

  it("structurally blocks [data-depth='sunken'] on <html> and all 14 floating portal components", () => {
    expect(HOST_BRIDGE_CSS).toContain('html[data-depth="sunken"]')

    const portalBlockSelectors: string[] = []
    hostRoot.walkRules((rule: Rule) => {
      if (rule.selector.includes('[data-depth="sunken"]')) {
        portalBlockSelectors.push(rule.selector)
      }
    })
    const joined = portalBlockSelectors.join("\n")
    for (const slot of PORTAL_SLOTS_BLOCKED_FROM_SUNKEN) {
      expect(
        joined,
        `missing sunken portal block for [data-slot="${slot}"]`
      ).toContain(`[data-slot="${slot}"]`)
    }
  })

  it("consumes every scoped --<family>-* CSS variable across all 10 Component Families", () => {
    const missing: string[] = []
    for (const familyId of COMPONENT_FAMILY_IDS) {
      const schema = FAMILY_OVERRIDE_SCHEMA[familyId]
      for (const descriptor of Object.values(schema)) {
        if (descriptor.kind !== "var") continue
        if (!HOST_BRIDGE_CSS.includes(`var(${descriptor.cssVar}`)) {
          missing.push(`${familyId}: ${descriptor.cssVar}`)
        }
      }
    }

    expect(missing).toEqual([])
  })

  it("provides reusable Tier A @theme inline, Host export builder, and Workspace Preview runtime mirror", () => {
    expect(TIER_A_THEME_INLINE_CSS).toContain("@theme inline")
    expect(TIER_A_THEME_INLINE_CSS).toContain("--themer-tier-a-radii: 1;")
    for (const step of ["sm", "md", "lg", "xl", "2xl", "3xl", "4xl"]) {
      expect(TIER_A_THEME_INLINE_CSS).toContain(
        `--radius-${step}: var(--_ui-r-${step},`
      )
    }
    for (const size of ["2xs", "xs", "sm", "md", "lg", "xl", "2xl"]) {
      expect(TIER_A_THEME_INLINE_CSS).toContain(`--shadow-${size}:`)
    }

    const withTheme = getHostBridgeCss({ includeThemeInline: true })
    expect(withTheme).toContain("@theme inline")
    expect(withTheme).toContain("@property --_ui-bg")
    expect(withTheme).toContain("@layer themer-bridge")

    const withoutProps = getHostBridgeCss({ includeProperties: false })
    expect(withoutProps).not.toContain("@property --_ui-bg")
    expect(withoutProps).toContain("@layer themer-bridge")

    expect(BRIDGE_RADII_FALLBACK_CSS.length).toBeGreaterThan(0)
    expect(BRIDGE_RADII_FALLBACK_CSS).not.toContain("data-themer")
    expect(HOST_BRIDGE_CSS).not.toContain(BRIDGE_RADII_FALLBACK_CSS)
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toContain(
      BRIDGE_RADII_FALLBACK_CSS
    )

    // Static-only `--themer-static-bridge: 1` lives in BRIDGE_LAYERS_PRETTY_CSS
    // (synced into apps/web/app/themer-bridge.css), never in runtime HOST_BRIDGE_CSS.
    expect(BRIDGE_LAYERS_PRETTY_CSS).toContain("--themer-static-bridge: 1;")
    expect(HOST_BRIDGE_CSS).not.toContain("--themer-static-bridge")

    const runtime = getRuntimeBridgeCss()
    expect(runtime).toBe(HOST_BRIDGE_CSS)
    expect(runtime).not.toContain("[data-themer-preview-canvas]")
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      "[data-themer-preview-canvas]"
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      "[data-themer-preview-portals]"
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      "to ([data-themer-host], [data-ui-isolate])"
    )
    const runtimeUnpatched = getRuntimeBridgeCss({ tierARadii: false })
    expect(runtimeUnpatched).toContain(BRIDGE_RADII_FALLBACK_CSS)
    expect(runtimeUnpatched).not.toContain("[data-themer-preview-canvas]")
  })

  it("fixes button .px-3 icon padding and card .ring-1 focus-visible clobbers and propagates --_ui-r-4xl to card images", () => {
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="button"]:not(:has([data-icon="inline-start"])), .group\\/button:not(:has([data-icon="inline-start"])), [data-slot="toggle"]:not(:has([data-icon="inline-start"])), [data-slot="toggle-group-item"]:not(:has([data-icon="inline-start"]))).px-3{padding-inline-start:'
    )
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="button"]:not(:has([data-icon="inline-end"])), .group\\/button:not(:has([data-icon="inline-end"])), [data-slot="toggle"]:not(:has([data-icon="inline-end"])), [data-slot="toggle-group-item"]:not(:has([data-icon="inline-end"]))).px-3{padding-inline-end:'
    )
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="card"]:not(:focus-visible)).ring-1{'
    )
    expect(HOST_BRIDGE_CSS).not.toContain(':where([data-slot="card"]).ring-1{')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="card"] > img:first-child')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="card"] > img:last-child')
    expect(HOST_BRIDGE_CSS).toContain(
      '[data-slot="card-surface"] > img:first-child'
    )
  })

  it("contains zero unlayered Spec 2 @media guardrails so Themer UI and consumer utilities are never leaked into (S2/P3/P6)", () => {
    const unlayeredMedia: string[] = []
    for (const node of hostRoot.nodes) {
      if (node.type === "atrule" && node.name === "media") {
        unlayeredMedia.push(node.params)
      }
    }
    expect(unlayeredMedia).toEqual([])
    for (const forbidden of [
      "prefers-reduced-motion",
      "prefers-reduced-transparency",
      "prefers-contrast",
      "forced-colors",
      "hover: none",
      "pointer: coarse",
    ]) {
      expect(HOST_BRIDGE_CSS).not.toContain(forbidden)
      expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toContain(forbidden)
    }
  })

  it("consumes --ui-bevel-depth across bevel rules and reads zero unemitted --ui-* variables (P2)", () => {
    expect(HOST_BRIDGE_CSS).toContain("var(--ui-bevel-depth")
    const knownUiVars = new Set(KNOWN_DERIVED_GLOBAL_PROPERTIES)
    const readUiVars = new Set(
      [...BRIDGE_RULES_CSS.matchAll(/var\(\s*(--ui-[a-z0-9-]+)/g)].map(
        (m) => m[1]!
      )
    )
    for (const name of readUiVars) {
      expect(
        knownUiVars.has(name),
        `css-bridge reads unemitted derived variable ${name}`
      ).toBe(true)
    }
  })

  it("places utility-fighting hooks in class-guarded @layer themer-bridge, wires flat/unified card borders & shadow routing, and preserves Preview specificity (P5)", () => {
    let themerBridgeCss = ""
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.params.trim() === "themer-bridge" && rule.nodes) {
        themerBridgeCss += rule.toString()
      }
    })

    // Focus rings, heading weight, type scale, instant skeleton, high-contrast controls in @layer themer-bridge.
    for (const focus of [
      "offset-ring",
      "soft-glow",
      "solid-outline",
      "high-contrast",
    ]) {
      expect(themerBridgeCss).toContain(`data-ui-focus="${focus}"`)
    }
    expect(themerBridgeCss).toContain("var(--font-weight-heading")
    expect(themerBridgeCss).toContain('data-ui-type-scale="compact"')
    expect(themerBridgeCss).toContain('data-ui-type-scale="expressive"')
    expect(themerBridgeCss).toContain('data-ui-motion="instant"')
    expect(themerBridgeCss).toContain(".animate-pulse")
    expect(themerBridgeCss).toContain('data-ui-contrast="high"')
    expect(themerBridgeCss).toContain(".outline-none:focus-visible")

    // Utility-fighting override & family hooks in @layer themer-bridge (neutral-default fallbacks match stock).
    for (const familyVar of [
      "--_ui-override-bg",
      "--_ui-override-fg",
      "--_ui-override-border-width",
      "--_ui-override-border-color",
      "--_ui-override-font-weight",
      "--_ui-override-shadow",
      "--_ui-override-pad",
      "--_ui-override-pad-x",
      "--_ui-override-pad-y",
      "--_ui-override-height",
      "--input-ring-color",
      "--textarea-ring-color",
      "--select-ring-color",
      "--fields-ring-color",
      "--shell-border-color",
      "--shell-divider-width",
      "--table-row-hover-bg",
      "--data-row-hover-bg",
      "--conversation-border-color",
      "--ui-control-border-width",
      "--ui-link-color",
    ]) {
      expect(
        themerBridgeCss,
        `expected ${familyVar} in @layer themer-bridge`
      ).toContain(`var(${familyVar}`)
    }
    // Scale-radius override & family hooks route through Tier A `--_ui-r-*` pipes in `@layer components`
    // and Tier B fallbacks in `BRIDGE_RADII_FALLBACK_CSS`.
    for (const radiusVar of ["--_ui-override-radius", "--shell-radius"]) {
      expect(
        HOST_BRIDGE_CSS,
        `expected ${radiusVar} in Tier A pipes`
      ).toContain(`var(${radiusVar}`)
      expect(
        BRIDGE_RADII_FALLBACK_CSS,
        `expected ${radiusVar} in Tier B fallback`
      ).toContain(`var(${radiusVar}`)
    }
    expect(HOST_BRIDGE_CSS).toContain("var(--badges-radius")

    // Card and overlay family/component shadow overrides route through --_ui-shadow so SHADOW_OVERRIDE_CSS honors them,
    // and flat/unified card borders default to 0px while honoring Tier 3 -> Tier 2 border overrides.
    let hasCardShadowPipe = false
    let hasCardFlatBorderHook = false
    let hasOverlayShadowPipe = false
    hostRoot.walkRules((rule: Rule) => {
      if (rule.selector === '[data-slot="card"]') {
        rule.walkDecls((decl) => {
          if (
            decl.prop === "--_ui-shadow" &&
            decl.value === "var(--_ui-override-shadow)"
          ) {
            hasCardShadowPipe = true
          }
          if (
            decl.prop === "border-width" &&
            decl.value ===
              "var(--_ui-border-w, var(--_ui-override-border-width, 0px))"
          ) {
            hasCardFlatBorderHook = true
          }
        })
      }
      if (rule.selector.includes('[data-slot="dialog-content"]')) {
        rule.walkDecls((decl) => {
          if (
            decl.prop === "--_ui-shadow" &&
            decl.value === "var(--_ui-override-shadow)"
          ) {
            hasOverlayShadowPipe = true
          }
        })
      }
    })
    expect(hasCardShadowPipe).toBe(true)
    expect(hasCardFlatBorderHook).toBe(true)
    expect(hasOverlayShadowPipe).toBe(true)
    expect(SHADOW_OVERRIDE_CSS).not.toContain("--_ui-shadow")
    expect(SHADOW_OVERRIDE_CSS).not.toContain("!important")
    expect(SHADOW_OVERRIDE_CSS).toContain("@layer themer-shadow-base")
    expect(SHADOW_OVERRIDE_CSS).toContain("@layer themer-shadow-variants")
    expect(SHADOW_OVERRIDE_CSS).toContain(
      ".shadow-md { --tw-shadow: var(--shadow-md); }"
    )
    expect(SHADOW_OVERRIDE_CSS).toContain(
      ".shadow-lg { --tw-shadow: var(--shadow-lg); }"
    )

    // Workspace Preview mirror uses a SINGLE outer `@scope` donut with `S :scope, S` inner roots:
    // - `@layer components` rules drop to `(0, 0, 0)` via `:where(...)`
    // - `@layer themer-bridge` axis `@scope` rules keep exact specificity with zero per-selector prefixing.
    const previewRoot = postcss.parse(WORKSPACE_PREVIEW_BRIDGE_CSS)
    const topLevelScopes = previewRoot.nodes.filter(
      (n): n is AtRule => n.type === "atrule" && n.name === "scope"
    )
    expect(topLevelScopes).toHaveLength(1)
    expect(topLevelScopes[0]!.params).toContain("[data-themer-preview-canvas]")
    expect(topLevelScopes[0]!.params).toContain("[data-themer-preview-portals]")
    expect(topLevelScopes[0]!.params).toContain(
      "to ([data-themer-host], [data-ui-isolate])"
    )

    const previewFocusSelectors: string[] = []
    const previewSkeletonSelectors: string[] = []
    const previewNestedCardSelectors: string[] = []
    previewRoot.walkAtRules("scope", (scopeRule: AtRule) => {
      if (scopeRule.params.includes('data-ui-focus="high-contrast"')) {
        expect(scopeRule.params).toContain(":scope")
        scopeRule.walkRules((r) => {
          previewFocusSelectors.push(r.selector)
        })
      }
      if (scopeRule.params.includes('data-ui-motion="instant"')) {
        scopeRule.walkRules((r) => {
          if (r.selector.includes(".animate-pulse")) {
            previewSkeletonSelectors.push(r.selector)
          }
        })
      }
      if (
        scopeRule.params.includes('data-ui-framing~="e-nested"') &&
        scopeRule.params.includes('data-ui-families~="cards-e-nested"') &&
        !scopeRule.params.includes("e-split")
      ) {
        expect(scopeRule.params).toContain(":scope")
        scopeRule.walkRules((r) => {
          previewNestedCardSelectors.push(r.selector)
        })
      }
    })
    expect(previewFocusSelectors.length).toBeGreaterThan(0)
    expect(previewSkeletonSelectors.length).toBeGreaterThan(0)
    expect(previewNestedCardSelectors.length).toBeGreaterThan(0)
    for (const sel of [...previewFocusSelectors, ...previewSkeletonSelectors]) {
      expect(sel).not.toMatch(/^:where\(:is\(\[data-themer-preview-canvas\]/)
      expect(sel).not.toMatch(/^html :where\(/)
    }
    for (const sel of previewNestedCardSelectors) {
      expect(sel).toMatch(/^:where\(/)
    }
  })

  it("keeps Container Framing slots off --radius-control, honours Family Override radii & multi-line caps under pill Control Shape, and preserves ButtonGroup, ToggleGroup, and line/vertical Tabs", () => {
    // 1. Immersive and detached card container slots in @layer components must use card inner radius, never --radius-control.
    hostRoot.walkAtRules("layer", (layerRule: AtRule) => {
      if (layerRule.params.trim() !== "components") return
      layerRule.walkAtRules("scope", (scopeRule: AtRule) => {
        const p = scopeRule.params
        if (
          (p.includes('data-ui-framing~="h-immersive"') ||
            p.includes('data-ui-framing~="f-immersive"') ||
            p.includes('data-ui-framing~="h-detached"') ||
            p.includes('data-ui-framing~="f-detached"')) &&
          p.includes("cards-")
        ) {
          const css = scopeRule.toString()
          expect(
            css,
            `framing scope must not depend on --radius-control: ${p}`
          ).not.toContain("--radius-control")
          expect(css).toContain(
            "var(--_ui-local-r-inner, var(--card-inner-radius, var(--cards-inner-radius, var(--radius-inner))))"
          )
        }
      })
    })

    // 2. Pill Control Shape must respect Tier 3/Tier 2 override radii, cap multi-line containers, and keep checkbox consistent.
    let pillScope: AtRule | undefined
    hostRoot.walkAtRules("scope", (scopeRule: AtRule) => {
      if (scopeRule.params.includes('data-ui-control-shape="pill"')) {
        pillScope = scopeRule
      }
    })
    expect(pillScope).toBeDefined()

    const barePillDecls: string[] = []
    let hasCheckboxInPill = false
    let hasMultiLineInputGroupCap = false
    let hasComboboxChipsCap = false
    let hasVerticalTabsCap = false
    const pillOverrideFallbacks = new Set<string>()

    pillScope!.walkRules((rule: Rule) => {
      rule.walkDecls("--_ui-radius", (decl) => {
        const val = decl.value.trim()
        if (val === "9999px") {
          barePillDecls.push(`${rule.selector}: ${val}`)
        }
        for (const fam of [
          "--_ui-override-radius",
          "--fields-radius",
          "--overlays-radius",
          "--conversation-bubble-radius",
        ]) {
          if (val.includes(`var(${fam}`)) pillOverrideFallbacks.add(fam)
        }
        if (
          rule.selector.includes('[data-slot="checkbox"]') &&
          val.includes("min(6px")
        ) {
          hasCheckboxInPill = true
        }
        if (
          rule.selector.includes('[data-slot="input-group"]:has(') &&
          val.includes("--radius-textarea")
        ) {
          hasMultiLineInputGroupCap = true
        }
        if (
          rule.selector.includes('[data-slot="combobox-chips"]') &&
          val.includes("--radius-textarea")
        ) {
          hasComboboxChipsCap = true
        }
        if (
          rule.selector.includes('[data-orientation="vertical"]') &&
          rule.selector.includes('[data-slot="tabs-list"]') &&
          val.includes("--radius-textarea")
        ) {
          hasVerticalTabsCap = true
        }
      })
    })

    expect(barePillDecls).toEqual([])
    expect([...pillOverrideFallbacks].sort()).toEqual([
      "--_ui-override-radius",
      "--conversation-bubble-radius",
      "--fields-radius",
      "--overlays-radius",
    ])
    expect(hasCheckboxInPill).toBe(true)
    expect(hasMultiLineInputGroupCap).toBe(true)
    expect(hasComboboxChipsCap).toBe(true)
    expect(hasVerticalTabsCap).toBe(true)

    // 3. ButtonGroup joined corners stay in @layer themer-bridge; scale radii fallbacks live in BRIDGE_RADII_FALLBACK_CSS
    //    while Tier A hosts read --_ui-r-* pipes in @layer components.
    const fallbackRoot = postcss.parse(BRIDGE_RADII_FALLBACK_CSS)
    let hasButtonGroupJoinedRule = false
    let hasButtonGroupTextRadius = false
    let hasToggleGroupItemRadius = false
    hostRoot.walkAtRules("layer", (layerRule: AtRule) => {
      if (layerRule.params.trim() !== "themer-bridge") return
      layerRule.walkRules((rule: Rule) => {
        if (
          rule.selector.includes('[data-slot="button-group"]') &&
          rule.some(
            (n) =>
              n.type === "decl" &&
              n.prop === "border-start-end-radius" &&
              n.value === "0px"
          )
        ) {
          hasButtonGroupJoinedRule = true
        }
      })
    })
    fallbackRoot.walkRules((rule: Rule) => {
      if (
        rule.selector.includes('[data-slot="button-group-text"]') &&
        rule.some((n) => n.type === "decl" && n.prop === "border-radius")
      ) {
        hasButtonGroupTextRadius = true
      }
      if (
        rule.selector.includes('[data-slot="toggle-group-item"]') &&
        rule.some(
          (n) =>
            n.type === "decl" &&
            (n.prop === "border-radius" ||
              n.prop === "border-start-start-radius")
        )
      ) {
        hasToggleGroupItemRadius = true
      }
    })
    expect(hasButtonGroupJoinedRule).toBe(true)
    expect(hasButtonGroupTextRadius).toBe(true)
    expect(hasToggleGroupItemRadius).toBe(true)

    // 4. Tabs variant="line" excluded from active pill background, inset shadow, and rounded-full radius.
    const tabsActiveShadowSelectors: string[] = []
    const tabsBgSelectors: string[] = []
    const tabsRoundedFullSelectors: string[] = []
    hostRoot.walkRules((rule: Rule) => {
      if (
        rule.selector.includes('[data-slot="tabs-trigger"][data-active]') &&
        rule.some((n) => n.type === "decl" && n.prop === "box-shadow") &&
        rule.toString().includes("inset")
      ) {
        tabsActiveShadowSelectors.push(rule.selector)
      }
      if (rule.selector.includes("data-active\\:bg-background")) {
        tabsBgSelectors.push(rule.selector)
      }
      if (
        rule.selector.includes('[data-slot="tabs-list"]') &&
        rule.selector.includes(".rounded-full")
      ) {
        tabsRoundedFullSelectors.push(rule.selector)
      }
    })
    expect(tabsActiveShadowSelectors.length).toBeGreaterThan(0)
    expect(tabsBgSelectors.length).toBeGreaterThan(0)
    expect(tabsRoundedFullSelectors.length).toBeGreaterThan(0)
    for (const sel of [
      ...tabsActiveShadowSelectors,
      ...tabsBgSelectors,
      ...tabsRoundedFullSelectors,
    ]) {
      expect(sel, `must exclude variant="line": ${sel}`).toContain(
        ':not([data-variant="line"])'
      )
    }
  })

  it("orders Density, Surface Contour, and ring Border Style relative to Container Framings, supports CardSurface in immersive/open, and guards inverted-overlays card bars", () => {
    const scopeOrder: string[] = []
    let componentsLayer: AtRule | undefined
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.params.trim() === "components" && rule.nodes) {
        componentsLayer = rule
      }
    })
    expect(componentsLayer).toBeDefined()
    componentsLayer!.each((node) => {
      if (node.type === "atrule" && node.name === "scope") {
        scopeOrder.push(node.params)
      }
    })

    const indexOfScope = (needle: string) =>
      scopeOrder.findIndex((p) => p.includes(needle))

    // 1. Density compact/comfortable and pillow contour come BEFORE all 5 framing envelopes
    //    so structural framing spacing and transparent-wrapper background-image: none always win.
    const compactIdx = indexOfScope('data-ui-density="compact"')
    const comfortableIdx = indexOfScope('data-ui-density="comfortable"')
    const pillowIdx = indexOfScope('data-ui-contour="pillow"')
    expect(compactIdx).toBeGreaterThanOrEqual(0)
    expect(comfortableIdx).toBeGreaterThanOrEqual(0)
    expect(pillowIdx).toBeGreaterThanOrEqual(0)
    for (const env of [
      "e-unified",
      "e-nested",
      "e-immersive",
      "e-split",
      "e-open",
    ]) {
      const fIdx = indexOfScope(`data-ui-framing~="${env}"`)
      expect(fIdx, `missing envelope ${env}`).toBeGreaterThan(compactIdx)
      expect(fIdx, `missing envelope ${env}`).toBeGreaterThan(comfortableIdx)
      expect(fIdx, `missing envelope ${env}`).toBeGreaterThan(pillowIdx)
    }

    // 2. ring comes AFTER closed outer envelopes (e-unified, e-nested, e-immersive)
    //    and BEFORE transparent-wrapper envelopes (e-split, e-open).
    const ringIdx = indexOfScope('data-ui-border-style="ring"')
    expect(ringIdx).toBeGreaterThan(indexOfScope('data-ui-framing~="e-nested"'))
    expect(ringIdx).toBeGreaterThan(
      indexOfScope('data-ui-framing~="e-immersive"')
    )
    for (const transparentEnv of ["e-split", "e-open"]) {
      expect(
        indexOfScope(`data-ui-framing~="${transparentEnv}"`),
        `${transparentEnv} must come after ring to suppress phantom outer rings`
      ).toBeGreaterThan(ringIdx)
    }

    // 3. Pillow contour pipes through --_ui-contour-bg (zero cross-framing descendant combinators),
    //    immersive & open handle CardSurface children, and inverted-overlays pipes through
    //    --_ui-card-bar-bg in @layer components guarded by :not(.dark) (never unguarded in @layer themer-bridge).
    let pillowScopeCss = ""
    let invertedComponentsCss = ""
    componentsLayer!.walkAtRules("scope", (scopeRule: AtRule) => {
      const p = scopeRule.params
      const css = scopeRule.toString()
      if (p.includes('data-ui-contour="pillow"')) {
        pillowScopeCss += css
      }
      for (const env of ["e-nested", "e-split", "e-open"]) {
        if (p.includes(`data-ui-framing~="${env}"`) && p.includes("cards-")) {
          expect(css, `${env} must clear pillow background-image`).toContain(
            "background-image: none"
          )
        }
      }
      if (
        p.includes('data-ui-framing~="e-immersive"') &&
        p.includes("cards-")
      ) {
        expect(css).toContain(
          '[data-slot="card-surface"] > [data-slot="card-header"]'
        )
        expect(css).toContain(
          '[data-slot="card-surface"] > [data-slot="card-content"]'
        )
      }
      if (
        (p.includes('data-ui-framing~="h-immersive"') ||
          p.includes('data-ui-framing~="f-immersive"')) &&
        p.includes("cards-")
      ) {
        expect(css).toContain("var(--_ui-card-bar-bg, var(--surface-floating))")
      }
      if (
        (p.includes('data-ui-framing~="h-detached"') ||
          p.includes('data-ui-framing~="f-detached"')) &&
        p.includes("cards-")
      ) {
        expect(css).toContain("var(--_ui-card-bar-bg, var(--surface-floating))")
      }
      if (p.includes('data-ui-framing~="e-open"') && p.includes("cards-")) {
        expect(css).toContain(
          '[data-slot="card-surface"] > [data-slot="card-header"]'
        )
        expect(css).not.toContain("--_ui-contour-bg")
      }
    })
    expect(pillowScopeCss).toContain("--_ui-contour-bg:")
    expect(pillowScopeCss).not.toContain("data-ui-framing")
    expect(pillowScopeCss).not.toContain("data-ui-card-framing")

    let invertedBridgeCount = 0
    hostRoot.walkAtRules("layer", (layerRule: AtRule) => {
      const layer = layerRule.params.trim()
      layerRule.walkAtRules("scope", (scopeRule: AtRule) => {
        if (
          !scopeRule.params.includes(
            'data-ui-region-polarity="inverted-overlays"'
          )
        )
          return
        if (layer === "themer-bridge") invertedBridgeCount += 1
        if (
          layer === "components" &&
          scopeRule.toString().includes("--_ui-card-bar-bg")
        ) {
          expect(scopeRule.params).toContain(":not(.dark)")
          expect(scopeRule.params).toContain(".dark")
          invertedComponentsCss += scopeRule.toString()
        }
      })
    })
    expect(invertedBridgeCount).toBe(0)
    expect(invertedComponentsCss).toContain("--_ui-card-bar-bg:")
    expect(invertedComponentsCss).not.toContain("data-ui-framing")

    // Workspace Preview mirror must contain zero leading [data-ui-framing] selectors inside
    // pillow or inverted-overlays scopes (so global html framings work inside preview canvas).
    const previewRoot = postcss.parse(WORKSPACE_PREVIEW_BRIDGE_CSS)
    previewRoot.walkAtRules("scope", (scopeRule: AtRule) => {
      if (
        scopeRule.params.includes('data-ui-contour="pillow"') ||
        scopeRule.params.includes('data-ui-region-polarity="inverted-overlays"')
      ) {
        scopeRule.walkRules((rule: Rule) => {
          expect(rule.selector).not.toContain("data-ui-framing")
          expect(rule.selector).not.toContain("data-ui-card-framing")
        })
      }
    })
  })

  it("guards NavigationMenu popup :has() selectors, enforces >= 1px underlined fields (including OTP), places border-brighten & invert State Responses in @layer themer-bridge (including Workspace Preview), and routes borders through --border-subtle / --ui-border-opacity", () => {
    // 1. Every `:has([data-slot="navigation-menu-content"])` selector must be class-guarded (never bare ancestor match onto html/body).
    const unguardedNavHas: string[] = []
    hostRoot.walkRules((rule: Rule) => {
      for (const sel of rule.selectors) {
        if (!sel.includes(':has([data-slot="navigation-menu-content"])'))
          continue
        if (
          !sel.includes(".bg-popover") &&
          !sel.includes(".rounded-3xl") &&
          !sel.includes(".text-popover-foreground") &&
          !sel.includes(".ring-1") &&
          !sel.includes(".shadow-lg")
        ) {
          unguardedNavHas.push(sel)
        }
      }
    })
    expect(unguardedNavHas).toEqual([])

    // 2. Field Fill underlined enforces at least 1px bottom border even when --border-width is 0px,
    //    and styles input-otp-slot in @layer themer-bridge.
    let underlinedComponentsCss = ""
    let underlinedBridgeCss = ""
    hostRoot.walkAtRules("layer", (layerRule: AtRule) => {
      const layer = layerRule.params.trim()
      layerRule.walkAtRules("scope", (scopeRule: AtRule) => {
        if (!scopeRule.params.includes('data-ui-field-fill="underlined"'))
          return
        if (layer === "components")
          underlinedComponentsCss += scopeRule.toString()
        if (layer === "themer-bridge")
          underlinedBridgeCss += scopeRule.toString()
      })
    })
    expect(underlinedComponentsCss).toContain(
      "max(1px, var(--border-width, 1px))"
    )
    expect(underlinedBridgeCss).toContain('[data-slot="input-otp-slot"]')

    // 3. State Responses that override Tailwind utilities (border-brighten, invert) live in @layer themer-bridge,
    //    not @layer components, and keep full specificity (no `html :where(...)` lowering) in Workspace Preview.
    let componentsCss = ""
    let bridgeCss = ""
    hostRoot.walkAtRules("layer", (layerRule: AtRule) => {
      if (!layerRule.nodes) return
      if (layerRule.params.trim() === "components")
        componentsCss += layerRule.toString()
      if (layerRule.params.trim() === "themer-bridge")
        bridgeCss += layerRule.toString()
    })
    expect(componentsCss).not.toContain(
      'data-ui-state-response="border-brighten"'
    )
    expect(componentsCss).not.toContain('data-ui-state-response="invert"')
    expect(bridgeCss).toContain('data-ui-state-response="border-brighten"')
    expect(bridgeCss).toContain('data-ui-state-response="invert"')

    const previewRoot = postcss.parse(WORKSPACE_PREVIEW_BRIDGE_CSS)
    let previewStateResponseCount = 0
    let previewHasDarkInvertHover = false
    let previewToggleGroupPipe = false
    previewRoot.walkAtRules("scope", (scopeRule: AtRule) => {
      if (
        scopeRule.params.includes('data-ui-state-response="border-brighten"') ||
        scopeRule.params.includes('data-ui-state-response="invert"')
      ) {
        scopeRule.walkRules((rule: Rule) => {
          previewStateResponseCount += 1
          expect(rule.selector).not.toContain("html :where(")
          expect(rule.selector).not.toMatch(
            /^:where\(:is\(\[data-themer-preview-canvas\]/
          )
          if (rule.selector.includes("dark\\:hover\\:bg-input\\/30")) {
            let parent = rule.parent as
              | {
                  type: string
                  name?: string
                  params?: string
                  parent?: unknown
                }
              | undefined
            while (parent) {
              if (
                parent.type === "atrule" &&
                parent.name === "scope" &&
                parent.params?.includes('[data-ui-mode="dark"]') &&
                parent.params.includes(
                  'to ([data-ui-mode="light"], [data-ui-isolate])'
                )
              ) {
                previewHasDarkInvertHover = true
                break
              }
              parent = parent.parent as typeof parent
            }
          }
        })
      }
    })
    previewRoot.walkRules((rule: Rule) => {
      if (
        rule.selector.includes('[data-slot="toggle-group-item"]') &&
        rule.some((n) => n.type === "decl" && n.prop === "--_ui-r-3xl")
      ) {
        previewToggleGroupPipe = true
      }
    })
    expect(previewStateResponseCount).toBeGreaterThanOrEqual(2)
    expect(previewHasDarkInvertHover).toBe(true)
    expect(previewToggleGroupPipe).toBe(true)

    // 4. Border Opacity (`--border-subtle` & `--ui-border-opacity`) applies uniformly across
    //    all 8 Container Framings, overlays, dividers, outline buttons/badges, and fields,
    //    and every `@layer themer-bridge` `border-color` rule guards on a color utility (never width-only `.border`/`.border-b`).
    const rawBorderFallbackDecls: string[] = []
    hostRoot.walkDecls((decl: Declaration) => {
      if (
        !/var\(--(?:card|overlay|data|shell|conversation)-border-color,\s*var\(--border\)\)/.test(
          decl.value
        )
      )
        return
      rawBorderFallbackDecls.push(`${decl.prop}: ${decl.value}`)
    })
    expect(rawBorderFallbackDecls).toEqual([])
    const widthGuardedBridgeBorderColors: string[] = []
    let hasOutlineButtonBorderRule = false
    let hasOutlineBadgeBorderRule = false
    hostRoot.walkAtRules("layer", (layerRule: AtRule) => {
      if (layerRule.params.trim() !== "themer-bridge") return
      layerRule.walkRules((rule: Rule) => {
        if (
          rule.some((n) => n.type === "decl" && n.prop === "border-color") &&
          !rule.selector.includes(".border-border") &&
          !rule.selector.includes(".border-input") &&
          !rule.selector.includes(".border-transparent") &&
          !rule.selector.includes(".border-popover") &&
          !rule.selector.includes("dark\\:border-border") &&
          !rule.selector.includes(".bg-sidebar")
        ) {
          widthGuardedBridgeBorderColors.push(rule.selector)
        }
        if (
          rule.selector.includes('[data-slot="button"]') &&
          rule.selector.includes(".border-border") &&
          rule.some(
            (n) =>
              n.type === "decl" &&
              n.prop === "border-color" &&
              n.value.includes("--border-subtle")
          )
        ) {
          hasOutlineButtonBorderRule = true
        }
        if (
          rule.selector.includes('[data-slot="badge"]') &&
          rule.selector.includes(".border-border") &&
          rule.some(
            (n) =>
              n.type === "decl" &&
              n.prop === "border-color" &&
              n.value.includes("--border-subtle")
          )
        ) {
          hasOutlineBadgeBorderRule = true
        }
      })
    })
    expect(widthGuardedBridgeBorderColors).toEqual([])
    expect(hasOutlineButtonBorderRule).toBe(true)
    expect(hasOutlineBadgeBorderRule).toBe(true)
    expect(HOST_BRIDGE_CSS).toContain("var(--ui-border-opacity, 100%)")

    // 5. Clean token vocabulary & modern Partition Architecture cascade contract:
    //    - Zero legacy `hairline`, `section-border`, `grid-border`, `data-frame="rail"`, `data-frame="section"`, `data-grid="seamless"`, `[data-page]`, `[data-rails]`, `[data-breaks]`, `[data-bleed]`, `[data-section-break]`, or `data-grid-frame="flush"` in Host or Preview bridge CSS.
    //    - Unified Partition tokens (`--rule-*`, `--mark-*`, `--container-*`, `--section-space`, `--cell-pad`, `--edge-radius`) cascade cleanly across Container, Section, Grid, Marks, and vendored slots.
    for (const css of [HOST_BRIDGE_CSS, WORKSPACE_PREVIEW_BRIDGE_CSS]) {
      expect(css).not.toContain("--surface-hairline")
      expect(css).not.toContain("--hairline-width")
      expect(css).not.toContain("--frame-section-hairline")
      expect(css).not.toContain('data-ui-border-style="hairline-ring"')
      expect(css).not.toContain('data-ui-finish="hairline"')
      expect(css).not.toContain("--section-border-width")
      expect(css).not.toContain("--grid-border-width")
      expect(css).not.toContain('data-frame="rail"')
      expect(css).not.toContain('data-frame="section"')
      expect(css).not.toContain('data-grid="seamless"')
      expect(css).not.toContain("[data-page]")
      expect(css).not.toContain("[data-rails]")
      expect(css).not.toContain("[data-breaks]")
      expect(css).not.toContain("[data-bare]")
      expect(css).not.toContain("[data-bleed]")
      expect(css).not.toContain("data-section-break")
      expect(css).not.toContain('data-grid-frame="flush"')
      expect(css).not.toContain("--page-gutter")
      expect(css).not.toContain("--page-content")
    }
    expect(HOST_BRIDGE_CSS).toContain("--rule-width")
    expect(HOST_BRIDGE_CSS).toContain("--rule-style")
    expect(HOST_BRIDGE_CSS).toContain("--rule-color")
    expect(HOST_BRIDGE_CSS).toContain("--container-gutter")
    expect(HOST_BRIDGE_CSS).toContain("--container-width")
    expect(HOST_BRIDGE_CSS).toContain("--section-space")
    expect(HOST_BRIDGE_CSS).toContain("--cell-pad")
    expect(HOST_BRIDGE_CSS).toContain("--edge-radius")
    expect(HOST_BRIDGE_CSS).toContain('[data-grid-frame="rounded"]')
    expect(HOST_BRIDGE_CSS).toContain("[data-grid-clip]")
    expect(HOST_BRIDGE_CSS).not.toContain("calc(var(--frame-section-px")
    expect(HOST_BRIDGE_CSS).not.toContain("calc(var(--frame-section-py")
  })

  it("wires .group/button wrappers, concentric overlay/container/choice/conversation/menu/calendar/OTP radii, ghost/outline Bubble guards, and QuestionnaireChoice border opacity", () => {
    // 1. Button wrappers that overwrite data-slot="button" (Questionnaire, DialogClose, AlertDialogAction, etc.)
    //    inherit Control Shape, Density, Bevel, Focus Ring, State Response, and Tier B overrides via .group\/button,
    //    with Tier A `--_ui-r-*` pipes in HOST_BRIDGE_CSS and Tier B fallbacks in BRIDGE_RADII_FALLBACK_CSS.
    expect(BRIDGE_RADII_FALLBACK_CSS).toContain(
      ':where([data-slot="button"]:not([data-range-middle="true"]), .group\\/button:not([data-range-middle="true"]), [data-slot="button-group-text"]).rounded-4xl'
    )
    expect(BRIDGE_RADII_FALLBACK_CSS).toContain(
      ':where([data-slot="button"][data-size="xs"], [data-slot="button"][data-size="icon-xs"], [data-slot="input-group-button"]).rounded-xl'
    )
    expect(HOST_BRIDGE_CSS).not.toContain(
      ':where([data-slot="button"][data-size="xs"], [data-slot="button"][data-size="icon-xs"], [data-slot="input-group-button"]).rounded-xl'
    )
    expect(HOST_BRIDGE_CSS).toContain(
      "--_ui-r-4xl: var(--_ui-radius, var(--_ui-override-radius))"
    )
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="button"], .group\\/button, [data-slot="toggle"], [data-slot="toggle-group-item"]).h-9'
    )
    expect(HOST_BRIDGE_CSS).toContain(".group\\/button.bg-primary")
    expect(HOST_BRIDGE_CSS).toContain(".group\\/button.border-border")

    // 2. Concentric --_ui-radius pipes wire overlays (including context-menu-sub-content & CommandDialog),
    //    choice cards, conversation primitives, small code blocks, menu/command items, tooltips, OTP,
    //    all sidebar sub-slots, and calendar cells via independent finish/framing @scope blocks
    //    without altering neutral-default flat+unified parity.
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="context-menu-sub-content"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="questionnaire-choice"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="input-otp-slot"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="command-item"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="tooltip-content"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="sidebar-menu-button"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="sidebar-group-label"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="sidebar-menu-badge"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-slot="attachment-media"]')
    expect(HOST_BRIDGE_CSS).toContain(".group\\/calendar")

    // 3. BubbleContent preserves variant="ghost" rounded-none and variant="outline" subtle border (leaving focus ring intact).
    expect(HOST_BRIDGE_CSS).toContain(
      '[data-slot="bubble"]:not([data-variant="ghost"]) > [data-slot="bubble-content"]'
    )
    expect(HOST_BRIDGE_CSS).toContain(
      '[data-slot="bubble"][data-variant="outline"] > [data-slot="bubble-content"]:not(:focus-visible)'
    )

    // 4. Resting QuestionnaireChoice routes its border-input through --ui-border-opacity
    //    without clobbering checked, invalid, or focused states.
    expect(HOST_BRIDGE_CSS).toContain(
      '[data-slot="questionnaire-choice"]:not([data-checked]):not([data-invalid]):not(:has(> input:focus-visible))'
    )
  })

  it("propagates --_ui-r-4xl onto Card img children across e-nested, e-immersive, e-split, and non-flat finishes (P1)", () => {
    const scopes = new Map<string, string>()
    const root = postcss.parse(HOST_BRIDGE_CSS)
    root.walkAtRules("scope", (rule) => {
      scopes.set(rule.params, rule.toString())
    })
    for (const marker of [
      'data-ui-framing~="e-nested"',
      'data-ui-framing~="e-immersive"',
      'data-ui-framing~="e-split"',
      '[data-ui-finish]:not([data-ui-finish="flat"])',
    ]) {
      const matching = [...scopes.entries()].find(
        ([params, body]) =>
          params.includes(marker) &&
          body.includes('[data-slot="card"] > img:first-child')
      )
      expect(
        matching,
        `missing img --_ui-r-4xl propagation in ${marker}`
      ).toBeDefined()
      expect(matching![1]).toContain(
        "--_ui-r-4xl: var(--card-radius, var(--cards-radius, var(--radius-outer)))"
      )
    }
  })

  it("anchors global contour, corner-shape, material, and bevel descendant @scope preludes to html[...] with zero :not(html) descendant leakage (P12)", () => {
    const root = postcss.parse(HOST_BRIDGE_CSS)
    const leaking: string[] = []
    root.walkAtRules("scope", (atRule) => {
      const params = atRule.params
      const isClassBGlobalAttr =
        params.includes("data-ui-contour=") ||
        params.includes("data-ui-corner-shape=") ||
        params.includes("data-ui-material=") ||
        params.includes("data-ui-bevel=")
      if (!isClassBGlobalAttr) return
      // Self-only Class B rules start with :not(html) and only target :where(:scope).
      if (params.startsWith("(:not(html)")) {
        atRule.walkRules((r) => {
          if (
            !r.selectors.every((s) => s.trim().startsWith(":where(:scope)"))
          ) {
            leaking.push(`non-self rule inside ${params}: ${r.selector}`)
          }
        })
        return
      }
      // Every root selector in global descendant Class B scopes must be anchored to html[...].
      const rootPart = params
        .replace(/\s+to\s+\([\s\S]*$/, "")
        .replace(/^\(|\)$/g, "")
      for (const sel of rootPart.split(",").map((s) => s.trim())) {
        if (!sel.startsWith("html[")) {
          leaking.push(`unanchored global Class B @scope root: ${sel}`)
        }
      }
    })
    expect(leaking).toEqual([])
  })

  it("wires --button-bg and --button-fg escape-lane tokens onto primary buttons (P25.1) and guards Workspace Preview shadow reset against cards-framing/Section/Item/Sidebar (P26.3)", () => {
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="button"], .group\\/button).bg-primary'
    )
    expect(HOST_BRIDGE_CSS).toContain("var(--button-bg, var(--primary))")
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="button"], .group\\/button).text-primary-foreground'
    )
    expect(HOST_BRIDGE_CSS).toContain(
      "var(--button-fg, var(--primary-foreground))"
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      '[data-ui-framing~="e-split"]:not([data-ui-families~="cards-framing"]):not([data-frame="panel"]):not([data-slot="item"]):not([data-slot="sidebar"]):not([data-slot="sidebar-container"])'
    )
  })

  it("maintains subject-exact non-inheritable @property --_ui-* pipe integrity across every bridge slot (Neon S2-P1#4)", () => {
    const nonInheritable = new Set<string>()
    hostRoot.walkAtRules("property", (rule: AtRule) => {
      let inherits = true
      rule.walkDecls("inherits", (decl: Declaration) => {
        if (decl.value.trim() === "false") inherits = false
      })
      if (!inherits) nonInheritable.add(rule.params.trim())
    })

    const stripBalancedFn = (input: string, names: readonly string[]) => {
      let out = ""
      const pattern = new RegExp(`^:(?:${names.join("|")})\\(`)
      for (let i = 0; i < input.length;) {
        const match = input.slice(i).match(pattern)
        if (match) {
          let depth = 1
          let j = i + match[0].length
          while (j < input.length && depth > 0) {
            if (input[j] === "(") depth += 1
            else if (input[j] === ")") depth -= 1
            j += 1
          }
          i = j
        } else {
          out += input[i]
          i += 1
        }
      }
      return out
    }

    const unwrapLeadingWhere = (input: string) => {
      let cur = input.trim()
      while (cur.startsWith(":where(")) {
        let depth = 0
        let end = -1
        for (let i = 6; i < cur.length; i += 1) {
          if (cur[i] === "(") depth += 1
          else if (cur[i] === ")") {
            depth -= 1
            if (depth === 0) {
              end = i
              break
            }
          }
        }
        if (end === -1) break
        cur = cur.slice(7, end) + cur.slice(end + 1)
      }
      return cur
    }

    const rightmostCompound = (selector: string) => {
      let depth = 0
      let lastComb = -1
      for (let i = 0; i < selector.length; i += 1) {
        const ch = selector[i]
        if (ch === "(" || ch === "[") depth += 1
        else if (ch === ")" || ch === "]") depth -= 1
        else if (
          depth === 0 &&
          (ch === " " || ch === ">" || ch === "+" || ch === "~")
        ) {
          lastComb = i
        }
      }
      return lastComb >= 0 ? selector.slice(lastComb + 1) : selector
    }

    const extractSubject = (selector: string): string => {
      const normalized = selector.replace(/\s+/g, " ").trim()
      let tail = rightmostCompound(normalized)
      if (tail.startsWith(":where(")) {
        tail = rightmostCompound(unwrapLeadingWhere(tail))
      }
      if (
        tail.includes("navigation-menu-content") &&
        tail.includes(":not([data-slot])")
      ) {
        return "nav-menu-viewport"
      }
      const cleaned = stripBalancedFn(tail, ["has", "not"])
      const slotMatches = [
        ...cleaned.matchAll(/\[data-(?:slot|frame|frame-part)="([^"]+)"\]/g),
      ]
      if (slotMatches.length > 0) {
        return slotMatches[slotMatches.length - 1]![0]
      }
      if (cleaned.includes("group\\/button")) return ".group\\/button"
      if (cleaned.includes("group\\/calendar")) return ".group\\/calendar"
      if (/^img(?::|$)/.test(cleaned)) return "img"
      if (cleaned.includes(":scope")) return ":scope"
      return cleaned
    }

    const writers = new Map<string, Set<string>>()
    const singleSubjectReads: Array<{
      prop: string
      subject: string
      selector: string
    }> = []

    const combined = postcss.parse(
      `${HOST_BRIDGE_CSS}\n${BRIDGE_RADII_FALLBACK_CSS}`
    )
    combined.walkRules((rule: Rule) => {
      const subjects = [...new Set(rule.selectors.map(extractSubject))]
      rule.walkDecls((decl: Declaration) => {
        if (nonInheritable.has(decl.prop)) {
          let set = writers.get(decl.prop)
          if (!set) {
            set = new Set<string>()
            writers.set(decl.prop, set)
          }
          for (const subj of subjects) set.add(subj)
        }
        for (const match of decl.value.matchAll(
          /var\(\s*(--_ui-[a-z0-9-]+)/g
        )) {
          const prop = match[1]!
          if (!nonInheritable.has(prop)) continue
          // Only enforce exact subject match on concrete subjects (excluding wildcard `:scope` and generic `[data-slot]`).
          if (subjects.length === 1) {
            const subject = subjects[0]!
            if (subject !== ":scope" && !subject.startsWith("[data-slot]")) {
              singleSubjectReads.push({
                prop,
                subject,
                selector: rule.selector,
              })
            }
          }
        }
      })
    })

    const unbound = singleSubjectReads.filter(({ prop, subject }) => {
      // `input-group-button` is rendered via `<Button>` (`.group/button`) which writes `--_ui-radius`.
      if (
        prop === "--_ui-radius" &&
        subject === '[data-slot="input-group-button"]'
      )
        return false
      const propWriters = writers.get(prop)
      if (!propWriters) return true
      return !propWriters.has(subject) && !propWriters.has(":scope")
    })
    expect(unbound).toEqual([])

    // Explicitly verify all 6 Neon S2-P1#4 groups have active writers on the exact slots.
    expect(writers.get("--_ui-contour-bg")?.has('[data-frame="panel"]')).toBe(
      true
    )
    expect(
      writers.get("--_ui-contour-bg")?.has('[data-frame-part="surface"]')
    ).toBe(true)
    expect(
      writers.get("--_ui-override-bg")?.has('[data-slot="sidebar-wrapper"]')
    ).toBe(true)
    expect(
      writers
        .get("--_ui-override-border-color")
        ?.has('[data-slot="sidebar-container"]')
    ).toBe(true)
    expect(
      writers
        .get("--_ui-override-border-color")
        ?.has('[data-slot="accordion-item"]')
    ).toBe(true)
    for (const slot of [
      "sidebar-group-label",
      "sidebar-group-action",
      "sidebar-menu-button",
      "sidebar-menu-sub-button",
      "sidebar-menu-action",
      "sidebar-menu-badge",
      "sidebar-menu-skeleton",
    ]) {
      expect(
        writers.get("--_ui-override-radius")?.has(`[data-slot="${slot}"]`),
        `missing --_ui-override-radius writer for ${slot}`
      ).toBe(true)
    }
    expect(HOST_BRIDGE_CSS).toContain(
      '[data-slot="sidebar-menu-skeleton"] > [data-slot="skeleton"]'
    )
    for (const slot of [
      '[data-slot="sidebar-inner"]',
      '[data-slot="sidebar-inset"]',
      '[data-slot="sidebar-content"]',
      '[data-slot="item"]',
      '[data-frame-part="item-body"]',
    ]) {
      expect(
        writers.get("--_ui-border-style")?.has(slot),
        `missing --_ui-border-style writer for ${slot}`
      ).toBe(true)
    }
    expect(writers.get("--_ui-override-pad")?.has('[data-slot="item"]')).toBe(
      true
    )
    // Panel corner-shape & title typography coverage.
    expect(HOST_BRIDGE_CSS).toContain(
      '[data-frame="panel"]:not([data-ui-corner-shape])'
    )
    expect(HOST_BRIDGE_CSS).toContain(
      '[data-frame-part="surface"]:not([data-ui-corner-shape])'
    )
    expect(HOST_BRIDGE_CSS).toContain('[data-frame-part="title"]')
  })

  it("enforces self-only Class B exclusions (Astra S2-F08), local bevel button pipes (Astra S2-F09), nearest-ancestor dark donut scopes (Neon S2-P2#6), and zero non-adjacent duplicate keys in BRIDGE_REGISTRY_CSS (Neon S2-P2#10)", () => {
    // Astra S2-F08: global Class B @scope blocks exclude self via :not(...) instead of stopping entire descendant subtrees.
    hostRoot.walkAtRules("scope", (rule: AtRule) => {
      if (
        rule.params.startsWith("(html[data-ui-contour=") ||
        rule.params.startsWith("(html[data-ui-corner-shape=") ||
        rule.params.startsWith("(html[data-ui-material=") ||
        rule.params.startsWith("(html[data-ui-bevel=")
      ) {
        expect(rule.params).not.toContain(":scope [data-ui-contour]")
        expect(rule.params).not.toContain(":scope [data-ui-corner-shape]")
        expect(rule.params).not.toContain(":scope [data-ui-material]")
        expect(rule.params).not.toContain(":scope [data-ui-bevel]")
      }
    })

    // Astra S2-F09: local bevel writes --_ui-bevel-shadow and --_ui-bevel-bg-image consumed by stock buttons/toggles.
    expect(HOST_BRIDGE_CSS).toContain("--_ui-bevel-shadow:")
    expect(HOST_BRIDGE_CSS).toContain("--_ui-bevel-bg-image:")
    expect(HOST_BRIDGE_CSS).toContain(
      "box-shadow: var(--_ui-bevel-shadow, var(--_ui-override-shadow, none))"
    )

    // Neon S2-P2#6: zero `:not(:where([data-ui-mode="light"]` anti-patterns; uses donut @scope for dark mode.
    expect(HOST_BRIDGE_CSS).not.toContain(':not(:where([data-ui-mode="light"]')
    expect(HOST_BRIDGE_CSS).toContain(
      '@scope (.dark, [data-ui-mode="dark"]) to ([data-ui-mode="light"], [data-ui-isolate])'
    )

    // Neon S2-P2#10: BRIDGE_REGISTRY_CSS preserves distinct late @layer components scopes without hoisting.
    const componentsTree = BRIDGE_REGISTRY_CSS["@layer components"] as Record<
      string,
      unknown
    >
    expect(componentsTree).toBeDefined()
    const keys = Object.keys(componentsTree)
    expect(
      keys.indexOf("@scope (html) to ([data-ui-isolate])")
    ).toBeGreaterThan(
      keys.findIndex((k) => k.includes('data-ui-framing~="e-open"'))
    )
    expect(
      keys.indexOf(
        "@scope (html:not([data-ui-isolate])) to ([data-ui-isolate])"
      )
    ).toBeGreaterThan(keys.indexOf("@scope (html) to ([data-ui-isolate])"))
  })

  it("wires Partition Architecture Container/Section primitives (zero line-drawing), unified 5-finish marks, Grid/Cell clip frames, opt-in vertices, and Density cadence with Workspace Preview parity", () => {
    let componentsLayer: AtRule | undefined
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.params.trim() === "components" && rule.nodes) {
        componentsLayer = rule
      }
    })
    expect(componentsLayer).toBeDefined()

    // 1. Container/Section rules live inside the `:root` scope (plus Density compact/comfortable scopes for Section);
    //    zero legacy data-frame-part="section-break" or [data-page] rules remain.
    const sectionScopes: string[] = []
    componentsLayer!.walkAtRules("scope", (scopeRule: AtRule) => {
      if (scopeRule.toString().includes("[data-section]")) {
        sectionScopes.push(scopeRule.params.replace(/\s+/g, " ").trim())
      }
    })
    expect(sectionScopes).toEqual([
      "(:root) to ([data-ui-isolate])",
      '([data-ui-density="compact"]) to (:scope [data-ui-density], [data-ui-isolate])',
      '([data-ui-density="comfortable"]) to (:scope [data-ui-density], [data-ui-isolate])',
    ])

    const rootScope = componentsLayer!.nodes!.find(
      (n): n is AtRule =>
        n.type === "atrule" &&
        n.name === "scope" &&
        n.params.replace(/\s+/g, " ").trim() ===
          "(:root) to ([data-ui-isolate])"
    )
    expect(rootScope).toBeDefined()
    const rootScopeCss = rootScope!.toString()

    // 2. Dumb <Container> (max-width + centering + responsive gutter) and dumb <Section> (tone + vertical spacing) with zero line-drawing.
    for (const fragment of [
      "[data-container]:not(html)",
      "max-width: min(var(--container-width), 100%)",
      "margin-inline: auto",
      "padding-inline: var(--container-gutter)",
      '[data-container-width="wide"]',
      '[data-container-width="full"]',
      "--container-gutter: 2.5rem",
      '[data-section-space="none"]',
      '[data-section-space="sm"]',
      '[data-section-space="lg"]',
      '[data-section-tone="muted"]',
      '[data-section-tone="accent"]',
      '[data-section-tone="inverted"]',
      '[data-section-part="header"]',
      '[data-section-part="eyebrow"]',
      '[data-section-part="description"]',
      '[data-section-part="footer"]',
      "[data-footer-ruled]",
    ]) {
      expect(
        rootScopeCss,
        `missing Container/Section rule ${fragment}`
      ).toContain(fragment)
    }
    expect(rootScopeCss).not.toContain('data-frame-part="section-break"')
    expect(rootScopeCss).not.toContain("data-rail-guide")
    expect(rootScopeCss).not.toContain("data-section-guide")
    expect(rootScopeCss).not.toContain("[data-page]")
    expect(rootScopeCss).not.toContain("[data-rails]")
    expect(rootScopeCss).not.toContain("[data-breaks]")
    expect(rootScopeCss).not.toContain("[data-bleed]")

    // Prove zero line-drawing on non-html `[data-container]` and unruled `[data-section]` (no ::before/::after on Container/Section subjects, and borders on Section only via explicit `[data-section-ruled]` opt-in).
    const layoutLineDrawingViolations: string[] = []
    hostRoot.walkRules((rule: Rule) => {
      for (const sel of rule.selectors) {
        const trimmed = sel.trim()
        if (trimmed.includes("html[data-")) continue
        const subject = trimmed.split(/\s*>\s*/).at(-1) ?? trimmed
        const subjectIsContainerOrSection =
          subject.includes("[data-container]") ||
          subject.includes("[data-section]")
        if (!subjectIsContainerOrSection) continue
        if (/::(?:before|after)\b/.test(subject)) {
          layoutLineDrawingViolations.push(`pseudo-element on ${trimmed}`)
        }
        const isExplicitSectionRule =
          subject.includes("[data-section]") &&
          !subject.includes("[data-container]") &&
          subject.includes("[data-section-ruled")
        rule.walkDecls(/^border/, (d) => {
          if (
            isExplicitSectionRule &&
            (d.prop === "border-block-start" ||
              d.prop === "border-block-end" ||
              d.prop === "border-block-start-width")
          ) {
            return
          }
          layoutLineDrawingViolations.push(
            `${d.prop}: ${d.value} on ${trimmed}`
          )
        })
      }
    })
    expect(layoutLineDrawingViolations).toEqual([])

    // 3. Unified 5-finish marks (`extend`, `crop`, `crosshair`, `brackets`, `dots`) share ONE
    //    recipe across `[data-grid-frame]`, `[data-marks-frame]`, and opt-in vertices.
    for (const mark of [
      "extend",
      "crosshair",
      "brackets",
      "crop",
      "dots",
    ] as const) {
      expect(rootScopeCss).toContain(`[data-marks="${mark}"]`)
    }
    for (const token of [
      "--mark-width",
      "--mark-color",
      "--mark-size",
      "--mark-offset",
      "--mark-dot-size",
      "--_mark-gap: 0px",
      "--_mark-gap: var(--_mark-offset)",
      "--_bracket-up-h",
      "--_mark-up-h: 0px",
      "--_mark-dn-h: 0px",
      "[data-marks-frame]",
      '[data-mark-layer="vertices"]',
      '[data-measured="true"]',
      "[data-mark-vertex]",
      '[data-mark-vertex="x"]',
      '[data-mark-outer="t"]',
      '[dir="rtl"]',
    ]) {
      expect(rootScopeCss, `missing unified marks token ${token}`).toContain(
        token
      )
    }

    // Shared 4-corner ::after mark paint uses ONE rule across [data-grid-frame] and [data-marks-frame].
    const bottomMarkRules: Rule[] = []
    rootScope!.walkRules((rule: Rule) => {
      const hasBottomLayer = rule.some(
        (n) =>
          n.type === "decl" &&
          n.prop === "background-position" &&
          n.value.includes("--_mark-bot-pos")
      )
      if (hasBottomLayer) bottomMarkRules.push(rule)
    })
    expect(bottomMarkRules).toHaveLength(1)
    const bottomSelectors = bottomMarkRules.flatMap((r) =>
      r.selectors.map((s) => s.replace(/\s+/g, " ").trim())
    )
    expect(bottomSelectors).toEqual([
      '[data-grid-frame][data-marks]:not([data-marks="none"]):not(html)::after',
      '[data-marks-frame][data-marks]:not([data-marks="none"]):not(html)::after',
    ])

    // Zero `:has(~ ...)` on any container, section, or grid rule (O(1) adjacent-only continuity).
    hostRoot.walkRules((rule: Rule) => {
      if (
        rule.selector.includes("[data-container]") ||
        rule.selector.includes("[data-section]") ||
        rule.selector.includes("[data-grid")
      ) {
        expect(rule.selector).not.toMatch(/:has\(\s*~/i)
      }
    })

    // 4. Local <Grid> + <Cell> rules: `--cols`, `[data-min]`/`--cell-min`, `--span` clamped off `[data-min]`,
    //    `--row-span`, `[data-cell-padded]`, `[data-pattern]`, `[data-grid-frame]` / `[data-grid-clip]`, and forbidden `html` guards.
    for (const fragment of [
      "--cols: initial",
      "--_cols: initial",
      "--cell-min: initial",
      "--span: initial",
      "--row-span: initial",
      "repeat(var(--cols, var(--_cols, 1)), minmax(0, 1fr))",
      "var(--cell-min, 16rem)",
      "[data-grid]:not([data-min]) > [data-cell]",
      "span min(var(--span), var(--cols, var(--_cols, 999)))",
      "span var(--row-span)",
      "[data-cell][data-cell-padded]",
      '[data-cell][data-pattern="hatched"]',
      '[data-cell][data-pattern="dotted"]',
      "var(--pattern-color, var(--_rule-bc, var(--border)))",
      "[data-grid-frame]",
      "[data-grid-clip]",
      '[data-grid-frame="rounded"] > [data-grid-clip]',
      '[data-edges="all"]',
    ]) {
      expect(rootScopeCss, `missing Grid/Cell rule ${fragment}`).toContain(
        fragment
      )
    }
    expect(HOST_BRIDGE_CSS).toContain(
      ":where(html[data-grid], html[data-container], html[data-section])"
    )
    expect(HOST_BRIDGE_CSS).not.toContain("html[data-page]")

    // 5. Responsive container gutter media query inside `:root` scope (`@media (width >= 48rem)`).
    const containerMediaBlocks: AtRule[] = []
    rootScope!.walkAtRules("media", (atRule: AtRule) => {
      if (atRule.params.replace(/\s+/g, " ").trim() === "(width >= 48rem)") {
        containerMediaBlocks.push(atRule)
      }
    })
    expect(containerMediaBlocks).toHaveLength(1)
    expect(containerMediaBlocks[0]!.toString()).toContain(
      "[data-container]:not(html)"
    )
    expect(containerMediaBlocks[0]!.toString()).toContain(
      "--container-gutter: 2.5rem"
    )

    // 6. Density adaptation adjusts default `--section-space` while guarding explicit `none`/`sm`/`lg`.
    for (const [density, expectedSpace] of [
      ["compact", "2.5rem"],
      ["comfortable", "4.75rem"],
    ] as const) {
      const densityScope = componentsLayer!.nodes!.find(
        (n): n is AtRule =>
          n.type === "atrule" &&
          n.name === "scope" &&
          n.params.includes(`data-ui-density="${density}"`)
      )
      expect(densityScope).toBeDefined()
      const densityCss = densityScope!.toString()
      expect(densityCss).toContain("[data-section]:not(html)")
      expect(densityCss).toContain(
        `--_section-space: var(--section-space, ${expectedSpace})`
      )
    }

    // 7. Workspace Preview mirrors Partition rules at (0,0,0) via `:where(...)`.
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      ":where([data-container]:not(html))"
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      ":where([data-section]:not(html))"
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      ":where([data-marks-frame]:not(html))"
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toContain(
      'data-frame-part="section-break"'
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toContain("[data-page]")
  })

  it("never traps ::before or ::after pseudo-elements inside :where(...) in WORKSPACE_PREVIEW_BRIDGE_CSS", () => {
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toMatch(
      /:where\([^)]*::(?:before|after)\b/i
    )

    const invalidSelectors: string[] = []
    previewRootTop.walkRules((rule: Rule) => {
      for (const selector of rule.selectors) {
        let index = 0
        while (index < selector.length) {
          const whereStart = selector.indexOf(":where(", index)
          if (whereStart === -1) break
          let depth = 1
          let cursor = whereStart + ":where(".length
          while (cursor < selector.length && depth > 0) {
            if (selector[cursor] === "(") depth += 1
            else if (selector[cursor] === ")") depth -= 1
            cursor += 1
          }
          const insideWhere = selector.slice(
            whereStart + ":where(".length,
            cursor - 1
          )
          if (/::(?:before|after)\b/i.test(insideWhere)) {
            invalidSelectors.push(selector)
            break
          }
          index = cursor
        }
      }
    })

    expect(invalidSelectors).toEqual([])
  })

  it("gives local Class B data-ui-material opt-ins (0,1,1) specificity so translucent --_ui-bg beats [data-slot=card] (0,1,0)", () => {
    const hostRoot = postcss.parse(HOST_BRIDGE_CSS)
    const matched = new Map<string, string[]>()
    hostRoot.walkAtRules("scope", (atRule) => {
      for (const material of ["frosted", "liquid-glass", "opaque"] as const) {
        if (
          !atRule.params.startsWith(
            `(:not(html)[data-ui-material="${material}"]`
          )
        ) {
          continue
        }
        const decls: string[] = []
        atRule.walkRules((rule) => {
          expect(rule.selector).toBe(
            `:where(:scope):not(html)[data-ui-material="${material}"]`
          )
          rule.walkDecls((d) => {
            decls.push(`${d.prop}:${d.value}`)
          })
        })
        matched.set(material, decls)
      }
    })
    expect(
      matched
        .get("frosted")
        ?.some((d) => d.startsWith("--_ui-bg:") && d.includes("transparent"))
    ).toBe(true)
    expect(
      matched
        .get("liquid-glass")
        ?.some((d) => d.startsWith("--_ui-bg:") && d.includes("transparent"))
    ).toBe(true)
    expect(
      matched
        .get("opaque")
        ?.some((d) => d.startsWith("--_ui-bg:") && d.includes("var(--card)"))
    ).toBe(true)
  })

  it("collapses adjacent squared <Grid edges='all'> vertically (Geist-style) with zero duplicate bottom marks, zero vertical extend stubs, and back-to-back brackets", () => {
    const normalize = (sel: string) => sel.replace(/\s+/g, " ").trim()
    const stackedNextDecls = new Map<string, string>()
    const stackedPrevDecls = new Map<string, string>()
    const stackedBracketsDecls = new Map<string, string>()
    const stackedBottomSuppressDecls = new Map<string, string>()

    const stackedUnit =
      ':is([data-grid][data-edges="all"], [data-grid-frame="all"]:has(> [data-grid][data-edges="all"])):not(html)'
    const stackedBracketsUnit =
      '[data-grid-frame="all"][data-marks="brackets"]:has(> [data-grid][data-edges="all"]):not(html)'
    const stackedMarkedUnit =
      '[data-grid-frame="all"][data-marks]:not([data-marks="none"]):has(> [data-grid][data-edges="all"]):not(html)'
    let bareFrameStackingRuleCount = 0

    hostRoot.walkRules((rule) => {
      const sel = normalize(rule.selector)
      if (sel === `${stackedUnit} + ${stackedUnit}`) {
        rule.walkDecls((d) => {
          stackedNextDecls.set(d.prop, d.value)
        })
      }
      if (sel === `${stackedUnit}:has(+ ${stackedUnit})`) {
        rule.walkDecls((d) => {
          stackedPrevDecls.set(d.prop, d.value)
        })
      }
      if (sel === `${stackedBracketsUnit} + ${stackedBracketsUnit}`) {
        rule.walkDecls((d) => {
          stackedBracketsDecls.set(d.prop, d.value)
        })
      }
      if (sel === `${stackedMarkedUnit}:has(+ ${stackedMarkedUnit})::after`) {
        rule.walkDecls((d) => {
          stackedBottomSuppressDecls.set(d.prop, d.value)
        })
      }
      if (
        sel.includes('[data-grid-frame="all"]') &&
        sel.includes("+") &&
        !sel.includes(':has(> [data-grid][data-edges="all"])') &&
        !sel.includes('> [data-grid][data-edges="all"]')
      ) {
        bareFrameStackingRuleCount += 1
      }
    })

    // Adjacent `edges="all"` grids drop the lower `border-block-start-width` (zero double-alpha on semi-transparent dark borders), shift top marks onto the shared seam, and strip touching vertical `extend` stubs.
    expect(stackedNextDecls.get("--_mark-pad-t")).toBe("var(--_rule-bw)")
    expect(stackedNextDecls.get("--_mark-up-h")).toBe("0px")
    expect(stackedPrevDecls.get("--_mark-dn-h")).toBe("0px")
    expect(HOST_BRIDGE_CSS).toContain("border-block-start-width: 0px")
    // Guarded against gapped marked grids (`edges="none"`): no unguarded `[data-grid-frame="all"] + ...` stacking rules exist.
    expect(bareFrameStackingRuleCount).toBe(0)
    expect(HOST_BRIDGE_CSS).not.toContain("data-grid-padded")

    // Stacked `brackets` draw back-to-back vertical arms seamlessly across the shared seam.
    expect(stackedBracketsDecls.get("--_bracket-up-h")).toBe(
      "calc(var(--_mark-size) - var(--_mark-bw))"
    )

    // Upper stacked `[data-grid-frame="all"]` suppresses bottom `::after` mark layer (zero double-alpha).
    expect(stackedBottomSuppressDecls.get("background-image")).toBe(
      "var(--_mark-top-img)"
    )
    expect(stackedBottomSuppressDecls.get("background-size")).toBe(
      "var(--_mark-top-size)"
    )
    expect(stackedBottomSuppressDecls.get("background-position")).toBe(
      "var(--_mark-top-pos)"
    )

    // Workspace Preview parity for single-owner stacked `<Grid edges="all">` seams.
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      "border-block-start-width: 0px"
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      "--_mark-pad-t: var(--_rule-bw)"
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      "--_bracket-up-h: calc(var(--_mark-size) - var(--_mark-bw))"
    )
  })

  it("strips --tw-inset-shadow, --_ui-contour-bg, --_ui-border-w, --_ui-r-xl, and clips background to padding-box inside @layer themer-bridge so direct partitioned Grid children beat utility borders/radii", () => {
    const hostRoot = postcss.parse(HOST_BRIDGE_CSS)
    let matched = false
    let inBridgeLayer = false
    let marksFrameInBridge = false
    const props = new Map<string, string>()
    hostRoot.walkAtRules("layer", (layerRule) => {
      if (layerRule.params.trim() !== "themer-bridge" || !layerRule.nodes)
        return
      layerRule.walkAtRules("scope", (atRule) => {
        if (atRule.params.includes("[data-grid]:not(html):is(")) {
          inBridgeLayer = true
          atRule.walkRules((rule) => {
            if (
              rule.selector.trim() ===
              ":scope > :not([data-mark-layer]):not([data-grid-mark])"
            ) {
              matched = true
              rule.walkDecls((d) => {
                props.set(d.prop, d.value)
              })
            }
          })
        }
        if (
          atRule.params.includes(
            '[data-marks-frame]:not(html)[data-marks]:not([data-marks="none"])'
          )
        ) {
          marksFrameInBridge = true
        }
      })
    })
    expect(inBridgeLayer).toBe(true)
    expect(marksFrameInBridge).toBe(true)
    expect(matched).toBe(true)
    expect(props.get("--tw-inset-shadow")).toBe("0 0 #0000")
    expect(props.get("--_ui-contour-bg")).toBe("none")
    expect(props.get("--_ui-border-w")).toBe("0px")
    expect(props.get("--_ui-r-xl")).toBe("0px")
    expect(props.get("background-clip")).toBe("padding-box")
    expect(HOST_BRIDGE_CSS).toContain("var(--section-space, 2.25rem)")
    expect(HOST_BRIDGE_CSS).toContain("var(--section-space, 5rem)")
    expect(HOST_BRIDGE_CSS).toContain("var(--section-space, 0px)")
  })

  it("wires transversal data-rules, data-edges, and data-cols on vendored ItemGroup, Table, and Accordion inside @layer themer-bridge with Workspace Preview specificity parity", () => {
    let bridgeLayer: AtRule | undefined
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.params.trim() === "themer-bridge" && rule.nodes) {
        bridgeLayer = rule
      }
    })
    expect(bridgeLayer).toBeDefined()
    const bridgeCss = bridgeLayer!.toString()

    // 1. ItemGroup: 1D rows, 2D data-cols L-gutter via `> [data-slot="item"]::after` (never bare `> ::after`), and edges.
    for (const fragment of [
      '[data-slot="item-group"]',
      '[data-slot="item-group"][data-rules]:not([data-rules="none"]):not(html)',
      '[data-slot="item-group"][data-cols]:not(html)',
      '> [data-slot="item-separator"]',
      '> [data-slot="item"]',
      "outline-offset: -2px",
      '[data-slot="item-group"]:not([data-cols])[data-rules~="rows"] > [data-slot="item"]:not(:last-child)',
      '[data-slot="item-group"][data-cols][data-rules~="cols"] > [data-slot="item"]::after',
      '[data-slot="item-group"][data-cols][data-rules~="rows"] > [data-slot="item"]::after',
      '[data-slot="item-group"][data-edges="all"]:not(html)',
      '[data-slot="item-group"][data-edges="rounded"]:not(html)',
    ]) {
      expect(bridgeCss, `missing ItemGroup rule ${fragment}`).toContain(
        fragment
      )
    }
    expect(bridgeCss).not.toMatch(/>\s*::(?:before|after)\b/)

    // 2. Table: border-collapse, rows/cols/none rules, last-row suppression, and table-container :has() edges.
    for (const fragment of [
      '[data-slot="table"][data-rules]:not(html)',
      "border-collapse: collapse",
      '[data-slot="table"]:is([data-rules="cols"], [data-rules="none"]):not(html)',
      '[data-slot="table"][data-rules~="rows"]:not(html) [data-slot="table-row"]',
      '[data-slot="table"][data-rules~="rows"]:not(html) [data-slot="table-body"] > [data-slot="table-row"]:last-child',
      '[data-slot="table"][data-rules~="cols"]:not(html) :is([data-slot="table-head"], [data-slot="table-cell"]) + :is([data-slot="table-head"], [data-slot="table-cell"])',
      '[data-slot="table-container"]:has(> [data-slot="table"]:is([data-edges="all"], [data-edges=""])):not(html)',
      '[data-slot="table-container"]:has(> [data-slot="table"][data-edges="rounded"]):not(html)',
    ]) {
      expect(bridgeCss, `missing Table rule ${fragment}`).toContain(fragment)
    }
    expect(bridgeCss).not.toContain('data-edges="flush"')

    // 3. Accordion: outer edges (`all`, `rounded`, `none`, omitted) and item row dividers (`rows`, `none`).
    for (const fragment of [
      ':is([data-slot="item-group"], [data-slot="table"], [data-slot="accordion"]):is([data-rules], [data-edges]):not(html)',
      '[data-slot="accordion"][data-rules]:not([data-edges]):not(html)',
      '[data-slot="accordion"][data-edges="all"]:not(html)',
      '[data-slot="accordion"][data-edges="rounded"]:not(html)',
      '[data-slot="accordion"][data-rules~="rows"]:not(html) > [data-slot="accordion-item"]:not(:last-child)',
      '[data-slot="accordion"][data-rules="none"]:not(html) > [data-slot="accordion-item"]:not(:last-child)',
    ]) {
      expect(bridgeCss, `missing Accordion rule ${fragment}`).toContain(
        fragment
      )
    }

    // 4. Workspace Preview keeps full specificity (unwrapped from `:where(...)`) so multi-part utilities are beaten cleanly.
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      '[data-slot="item-group"][data-rules]:not([data-rules="none"]):not(html){gap: 0px}'
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      '[data-slot="accordion"][data-rules="none"]:not(html) > [data-slot="accordion-item"]:not(:last-child){border-block-end-width: 0px}'
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      '[data-slot="table"][data-rules]:not(html){border-collapse: collapse}'
    )
  })

  it("isolates per-host mark variables, neutralizes forbidden html root layout attrs, establishes a BFC on [data-grid-clip], uses dir=rtl on vertices, flattens direct Card sub-slots in partitioned grids, and squares rounded corners under corner-touching marks", () => {
    const hostRoot = postcss.parse(HOST_BRIDGE_CSS)
    let componentsLayer: AtRule | undefined
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.params.trim() === "components" && rule.nodes) {
        componentsLayer = rule
      }
    })
    const rootScope = componentsLayer?.nodes?.find(
      (n): n is AtRule =>
        n.type === "atrule" &&
        n.name === "scope" &&
        n.params.replace(/\s+/g, " ").trim() ===
          "(:root) to ([data-ui-isolate])"
    )
    expect(rootScope).toBeDefined()
    const rootCss = rootScope!.toString()

    // 1. Per-host mark variable resets prevent parent <Container>/<Section> vars from leaking into child <Grid>/<Marks>.
    const hostResetDecls = new Map<string, string>()
    rootScope!.walkRules((rule: Rule) => {
      if (
        rule.selector.includes("[data-container]:not(html)") &&
        rule.selector.includes("[data-section]:not(html)") &&
        rule.selector.includes("[data-grid-frame]:not(html)") &&
        rule.selector.includes("[data-marks-frame]:not(html)")
      ) {
        rule.walkDecls((d) => {
          hostResetDecls.set(d.prop, d.value)
        })
      }
    })
    expect(hostResetDecls.get("--_mark-pad-x")).toBe("0px")
    expect(hostResetDecls.get("--_mark-pad-t")).toBe("0px")
    expect(hostResetDecls.get("--_mark-pad-b")).toBe("0px")
    expect(hostResetDecls.get("--_mark-up-h")).toBe("var(--_mark-size)")
    expect(hostResetDecls.get("--_mark-dn-h")).toBe("var(--_mark-size)")
    expect(hostResetDecls.get("--_bracket-up-h")).toBe("0px")
    expect(hostResetDecls.get("--_mark-gap")).toBe("0px")
    expect(hostResetDecls.get("--_mark-out-x")).toBe("0px")
    expect(hostResetDecls.get("--_mark-out-t")).toBe("0px")
    expect(hostResetDecls.get("--_mark-out-b")).toBe("0px")

    // Every finish explicitly sets --_mark-out-t and --_mark-out-b so parent brackets never shift child crosshairs/crop/dots.
    for (const finishToken of [
      ':is([data-marks="extend"], [data-marks="crop"])',
      '[data-marks="crosshair"]',
      '[data-marks="dots"]',
    ]) {
      let sawOutT = false
      let sawOutB = false
      rootScope!.walkRules((rule: Rule) => {
        if (
          rule.selector.includes(finishToken) &&
          rule.selector.includes("[data-grid-frame]")
        ) {
          rule.walkDecls("--_mark-out-t", () => {
            sawOutT = true
          })
          rule.walkDecls("--_mark-out-b", () => {
            sawOutB = true
          })
        }
      })
      expect(sawOutT, `${finishToken} missing explicit --_mark-out-t`).toBe(
        true
      )
      expect(sawOutB, `${finishToken} missing explicit --_mark-out-b`).toBe(
        true
      )
    }

    // 2. Forbidden root layout attributes (`html[data-grid]`, `html[data-container]`, `html[data-section]`) are neutralized cleanly.
    const htmlNeutralDecls = new Map<string, string>()
    hostRoot.walkRules((rule: Rule) => {
      if (
        rule.selector.includes("html[data-grid]") &&
        rule.selector.includes("html[data-container]") &&
        rule.selector.includes("html[data-section]")
      ) {
        rule.walkDecls((d) => {
          htmlNeutralDecls.set(d.prop, d.value)
        })
      }
    })
    expect(htmlNeutralDecls.get("gap")).toBe("normal")
    expect(htmlNeutralDecls.get("background-color")).toBe("var(--background)")
    expect(htmlNeutralDecls.get("border-width")).toBe("0px")

    // 3. [data-grid-clip] establishes a BFC (`display: flow-root`) so negative margin-block-end never collapses out.
    let clipHasFlowRoot = false
    rootScope!.walkRules((rule: Rule) => {
      if (rule.selector.trim() === ":where([data-grid-clip]:not(html))") {
        rule.walkDecls("display", (d) => {
          if (d.value === "flow-root") clipHasFlowRoot = true
        })
      }
    })
    expect(clipHasFlowRoot).toBe(true)

    // 4. Squared `[data-grid][data-edges="all"]` owns its outer border without double-drawing internal rules; zero `edges="flush"`.
    expect(rootCss).not.toContain('data-grid-frame="flush"')
    expect(rootCss).toContain(':where([data-grid][data-edges="all"]:not(html))')
    expect(rootCss).toContain(
      ':where([data-grid][data-edges="all"]:not([data-rules~="cols"]):not(html))'
    )
    expect(rootCss).toContain(
      ':where([data-grid][data-edges="all"]:not([data-rules~="rows"]):not(html))'
    )

    // 5. RTL GridVertices uses standard HTML [dir="rtl"] on [data-mark-layer="vertices"] (immune to LightningCSS :dir() -> :lang() downleveling, zero new data-* attributes).
    expect(rootCss).toContain(
      '[data-mark-layer="vertices"][dir="rtl"] > [data-mark-vertex]'
    )
    expect(rootCss).not.toContain('[data-marks="none"]):dir(rtl)')

    // 6. Direct <Card> framing & sub-slot flattening lives in `@layer components` (so consumer utilities win)
    //    with full position/backdrop-filter/--card-spacing resets, while `::after` suppression lives in `@layer themer-bridge`.
    const cardSubSlotDecls = new Map<string, string>()
    const cardShellDecls = new Map<string, string>()
    componentsLayer!.walkAtRules("scope", (atRule: AtRule) => {
      if (!atRule.params.includes("[data-grid]:not(html):is(")) return
      atRule.walkRules((rule: Rule) => {
        if (rule.selector.trim() === ':scope[data-slot="card"]') {
          rule.walkDecls((d) => {
            cardShellDecls.set(d.prop, d.value)
          })
        }
        if (rule.selector.includes('[data-slot="card-content"]')) {
          rule.walkDecls((d) => {
            cardSubSlotDecls.set(d.prop, d.value)
          })
        }
      })
    })
    expect(cardShellDecls.get("--_ui-bg")).toBe(
      "var(--_ui-override-bg, var(--card))"
    )
    expect(cardShellDecls.has("background-color")).toBe(false)
    expect(cardShellDecls.get("--_ui-card-spacing")).toBe("1rem")
    expect(cardSubSlotDecls.get("--card-spacing")).toBe("inherit")
    expect(cardSubSlotDecls.get("position")).toBe("static")
    expect(cardSubSlotDecls.get("inset")).toBe("auto")
    expect(cardSubSlotDecls.get("z-index")).toBe("auto")
    expect(cardSubSlotDecls.get("backdrop-filter")).toBe("none")
    expect(cardSubSlotDecls.get("background-color")).toBe("transparent")
    expect(cardSubSlotDecls.get("border-width")).toBe("0px")

    let bridgeLayer: AtRule | undefined
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.params.trim() === "themer-bridge" && rule.nodes) {
        bridgeLayer = rule
      }
    })
    expect(bridgeLayer).toBeDefined()
    let hasBridgeCardAfterHide = false
    bridgeLayer!.walkAtRules("scope", (atRule: AtRule) => {
      if (!atRule.params.includes("[data-grid]:not(html):is(")) return
      atRule.walkRules((rule: Rule) => {
        if (rule.selector.trim() === ':scope > [data-slot="card"]::after') {
          rule.walkDecls("display", (d) => {
            if (d.value === "none") hasBridgeCardAfterHide = true
          })
        }
      })
    })
    expect(hasBridgeCardAfterHide).toBe(true)

    // 7. Rounded grid clip squares corners under corner-touching marks while preserving radius for marks="none" and marks="crop".
    expect(rootCss).toContain(
      '[data-grid-frame="rounded"][data-marks]:not([data-marks="none"]):not([data-marks="crop"]) > [data-grid-clip]'
    )

    // 8. Workspace Preview parity for all Partition & Grid QA rules.
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain("display: flow-root")
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      '[data-mark-layer="vertices"][dir="rtl"] > [data-mark-vertex]'
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain("--card-spacing: inherit")
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain("backdrop-filter: none")
  })

  it("wires patterned <Cell> (hatched/dotted), inner extend zero-stub strictness, and pure-CSS 0-JS <GridMark> with Workspace Preview parity", () => {
    const hostRoot = postcss.parse(HOST_BRIDGE_CSS)
    let componentsLayer: AtRule | undefined
    let bridgeLayer: AtRule | undefined
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.params.trim() === "components" && rule.nodes) {
        componentsLayer = rule
      }
      if (rule.params.trim() === "themer-bridge" && rule.nodes) {
        bridgeLayer = rule
      }
    })
    expect(componentsLayer).toBeDefined()
    expect(bridgeLayer).toBeDefined()

    const rootScope = componentsLayer!.nodes!.find(
      (n): n is AtRule =>
        n.type === "atrule" &&
        n.name === "scope" &&
        n.params.replace(/\s+/g, " ").trim() ===
          "(:root) to ([data-ui-isolate])"
    )
    expect(rootScope).toBeDefined()

    const normalizeSelector = (sel: string) => sel.replace(/\s+/g, " ").trim()
    const findRuleDecls = (
      container: AtRule,
      predicate: (selector: string) => boolean
    ): Map<string, string> => {
      const decls = new Map<string, string>()
      container.each((node) => {
        if (
          node.type === "rule" &&
          predicate(normalizeSelector(node.selector))
        ) {
          node.walkDecls((d) => {
            decls.set(d.prop, d.value)
          })
        }
      })
      return decls
    }

    // 1. Patterned <Cell> (`data-pattern="hatched"|"dotted"`): CSS gradients driven by `--pattern-*` & `--hatch-angle`.
    const cellHatched = findRuleDecls(
      rootScope!,
      (s) => s === '[data-cell][data-pattern="hatched"]:not(html)'
    )
    expect(cellHatched.get("background-image")).toContain(
      "repeating-linear-gradient("
    )
    expect(cellHatched.get("background-image")).toContain(
      "var(--hatch-angle, 315deg)"
    )
    expect(cellHatched.get("background-image")).toContain(
      "var(--pattern-color, var(--_rule-bc, var(--border)))"
    )
    expect(cellHatched.get("background-size")).toBe(
      "var(--pattern-size, 10px) var(--pattern-size, 10px)"
    )

    const cellDotted = findRuleDecls(
      rootScope!,
      (s) => s === '[data-cell][data-pattern="dotted"]:not(html)'
    )
    expect(cellDotted.get("background-image")).toContain("radial-gradient(")
    expect(cellDotted.get("background-image")).toContain(
      "var(--pattern-color, var(--_rule-bc, var(--border)))"
    )
    expect(cellDotted.get("background-size")).toBe(
      "var(--pattern-size, 10px) var(--pattern-size, 10px)"
    )
    expect(cellDotted.get("background-position")).toBe("center")

    // Physical `extend` strictness: inner-only grids draw zero orphan outer stubs, and vertices honor `--_mark-up-h`/`--_mark-dn-h`.
    const innerExtend = findRuleDecls(
      rootScope!,
      (s) => s === '[data-grid-frame="inner"][data-marks="extend"]:not(html)'
    )
    expect(innerExtend.get("--_mark-up-h")).toBe("0px")
    expect(innerExtend.get("--_mark-dn-h")).toBe("0px")
    expect(innerExtend.get("--_mark-top-h-w")).toBe("0px")
    expect(innerExtend.get("--_mark-bot-h-w")).toBe("0px")

    const verticesTopOuter = findRuleDecls(
      rootScope!,
      (s) =>
        s.includes('[data-mark-outer="tl"]') &&
        s.includes('[data-mark-outer="tr"]')
    )
    expect(verticesTopOuter.get("background-size")).toContain(
      "var(--_mark-up-h, var(--_mark-size))"
    )
    const verticesBotOuter = findRuleDecls(
      rootScope!,
      (s) =>
        s.includes('[data-mark-outer="bl"]') &&
        s.includes('[data-mark-outer="br"]')
    )
    expect(verticesBotOuter.get("background-size")).toContain(
      "var(--_mark-dn-h, var(--_mark-size))"
    )

    // Zero legacy section-break rules and zero O(N) `~` combinators inside `:has(...)`.
    const rootCss = rootScope!.toString()
    expect(rootCss).not.toContain('data-frame-part="section-break"')
    expect(rootCss).not.toContain("data-section-break")
    expect(rootCss).not.toMatch(/:has\([^)]*~/)

    // 2. Pure-CSS 0-JS <GridMark>: containing block on unpartitioned Grid, :not(html) guarded, 1-level direct/clip dots inheritance (no nested <Grid> leak), logical LTR/RTL inset.
    const gridMarkHost = findRuleDecls(
      rootScope!,
      (s) => s === ":where([data-grid]:has(> [data-grid-mark]):not(html))"
    )
    expect(gridMarkHost.get("position")).toBe("relative")

    const gridMarkBase = findRuleDecls(
      rootScope!,
      (s) => s === ":where([data-grid]:not(html) > [data-grid-mark])"
    )
    expect(gridMarkBase.get("grid-column-start")).toBe("var(--mark-col)")
    expect(gridMarkBase.get("grid-row-start")).toBe("var(--mark-row)")
    expect(gridMarkBase.get("inset-inline-start")).toContain("var(--_rule-bw)")
    expect(gridMarkBase.get("inset-block-start")).toContain("var(--_rule-bw)")

    let dotsGridMarkSelector = ""
    rootScope!.walkRules((rule: Rule) => {
      const sel = normalizeSelector(rule.selector)
      if (sel.includes('[data-grid-mark-finish="dots"]')) {
        dotsGridMarkSelector = sel
      }
    })
    expect(dotsGridMarkSelector).toContain(
      '[data-grid]:not(html) > [data-grid-mark][data-grid-mark-finish="dots"]'
    )
    expect(dotsGridMarkSelector).toContain(
      '[data-grid-frame][data-marks="dots"]:not(html) > [data-grid] > [data-grid-mark]:not([data-grid-mark-finish])'
    )
    expect(dotsGridMarkSelector).toContain(
      '[data-grid-frame][data-marks="dots"]:not(html) > [data-grid-clip] > [data-grid] > [data-grid-mark]:not([data-grid-mark-finish])'
    )

    const bridgeCss = bridgeLayer!.toString()
    expect(bridgeCss).toContain(
      ":scope > :not([data-mark-layer]):not([data-grid-mark])"
    )

    // 3. Workspace Preview parity for patterned <Cell> and <GridMark>.
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).not.toContain("data-section-break")
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      '[data-cell][data-pattern="hatched"]:not(html)'
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      '[data-cell][data-pattern="dotted"]:not(html)'
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      "[data-grid]:not(html) > [data-grid-mark]"
    )
  })

  it("wires full-width <Section ruled>, clip-owned <Grid edges='inline'> rails, seam mark registration, back-to-back brackets, duplicate seam suppression, and extend/crop no-op with Workspace Preview source-order parity", () => {
    const hostRoot = postcss.parse(HOST_BRIDGE_CSS)
    let componentsLayer: AtRule | undefined
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.params.trim() === "components" && rule.nodes) {
        componentsLayer = rule
      }
    })
    expect(componentsLayer).toBeDefined()

    const rootScope = componentsLayer!.nodes!.find(
      (n): n is AtRule =>
        n.type === "atrule" &&
        n.name === "scope" &&
        n.params.replace(/\s+/g, " ").trim() ===
          "(:root) to ([data-ui-isolate])"
    )
    expect(rootScope).toBeDefined()

    const normalize = (sel: string) => sel.replace(/\s+/g, " ").trim()
    const rules: Array<{ index: number; selector: string; rule: Rule }> = []
    rootScope!.each((node, index) => {
      if (node.type === "rule") {
        rules.push({ index, selector: normalize(node.selector), rule: node })
      }
    })

    const getDecls = (rule: Rule) => {
      const map = new Map<string, string>()
      rule.walkDecls((d) => {
        map.set(d.prop, d.value)
      })
      return map
    }

    // 1. Full-width <Section ruled="top"|"bottom"|"both"> and single-owner adjacent collapse (ordered AFTER draw rules).
    const secTopRule = rules.find(
      (r) =>
        r.selector === '[data-section][data-section-ruled~="top"]:not(html)'
    )
    const secBotRule = rules.find(
      (r) =>
        r.selector === '[data-section][data-section-ruled~="bottom"]:not(html)'
    )
    const secCollapseRule = rules.find(
      (r) =>
        r.selector ===
        '[data-section][data-section-ruled~="bottom"]:not(html) + [data-section][data-section-ruled~="top"]:not(html)'
    )
    expect(secTopRule).toBeDefined()
    expect(secBotRule).toBeDefined()
    expect(secCollapseRule).toBeDefined()
    expect(getDecls(secTopRule!.rule).get("border-block-start")).toBe(
      "var(--_rule-bw) var(--_rule-style) var(--_rule-bc)"
    )
    expect(getDecls(secBotRule!.rule).get("border-block-end")).toBe(
      "var(--_rule-bw) var(--_rule-style) var(--_rule-bc)"
    )
    expect(
      getDecls(secCollapseRule!.rule).get("border-block-start-width")
    ).toBe("0px")
    expect(secCollapseRule!.index).toBeGreaterThan(secTopRule!.index)
    expect(secCollapseRule!.index).toBeGreaterThan(secBotRule!.index)

    // 2. Clip-owned inline rails (`edges="inline"`) and single-owner stacked inline horizontal seam.
    const inlineClipRule = rules.find(
      (r) =>
        r.selector === ':where([data-grid-frame="inline"] > [data-grid-clip])'
    )
    const stackedInlineClipRule = rules.find(
      (r) =>
        r.selector ===
        ':where([data-grid-frame="inline"] + [data-grid-frame="inline"] > [data-grid-clip])'
    )
    expect(inlineClipRule).toBeDefined()
    expect(stackedInlineClipRule).toBeDefined()
    expect(getDecls(inlineClipRule!.rule).get("border-inline")).toBe(
      "var(--_rule-bw) var(--_rule-style) var(--_rule-bc)"
    )
    expect(getDecls(inlineClipRule!.rule).get("overflow")).toBe("clip")
    expect(
      getDecls(stackedInlineClipRule!.rule).get("border-block-start")
    ).toBe("var(--_rule-bw) var(--_rule-style) var(--_rule-bc)")
    expect(stackedInlineClipRule!.index).toBeGreaterThan(inlineClipRule!.index)

    // 3. Mark registration on `<Section space="none">` seams & stacked inline frames, plus back-to-back brackets.
    const hostResetRule = rules.find(
      (r) =>
        r.selector.includes("[data-section]:not(html)") &&
        r.selector.includes("[data-grid-frame]:not(html)")
    )
    expect(hostResetRule).toBeDefined()

    const inlinePadTRule = rules.find(
      (r) =>
        r.selector.includes('[data-grid-frame="inline"]:first-child') &&
        getDecls(r.rule).get("--_mark-pad-t") === "var(--_rule-bw)"
    )
    expect(inlinePadTRule).toBeDefined()
    expect(inlinePadTRule!.index).toBeGreaterThan(hostResetRule!.index)
    expect(inlinePadTRule!.selector).toContain(
      '[data-section][data-section-space="none"][data-section-ruled~="top"]:not(html) > [data-grid-frame="inline"]:first-child'
    )
    expect(inlinePadTRule!.selector).toContain(
      '[data-section][data-section-space="none"][data-section-ruled~="top"]:not(html) > [data-container]:first-child > [data-grid-frame="inline"]:first-child'
    )
    expect(inlinePadTRule!.selector).toContain(
      '[data-section][data-section-ruled~="bottom"]:not(html) + [data-section][data-section-space="none"]:not(html) > [data-grid-frame="inline"]:first-child'
    )
    expect(inlinePadTRule!.selector).toContain(
      '[data-section][data-section-ruled~="bottom"]:not(html) + [data-section][data-section-space="none"]:not(html) > [data-container]:first-child > [data-grid-frame="inline"]:first-child'
    )

    const inlinePadBRule = rules.find(
      (r) =>
        r.selector.includes('[data-grid-frame="inline"]:last-child') &&
        getDecls(r.rule).get("--_mark-pad-b") === "var(--_rule-bw)"
    )
    expect(inlinePadBRule).toBeDefined()
    expect(inlinePadBRule!.index).toBeGreaterThan(hostResetRule!.index)
    expect(inlinePadBRule!.selector).toContain(
      '[data-section][data-section-space="none"][data-section-ruled~="bottom"]:not(html) > [data-grid-frame="inline"]:last-child'
    )
    expect(inlinePadBRule!.selector).toContain(
      '[data-section][data-section-space="none"][data-section-ruled~="bottom"]:not(html) > [data-container]:last-child > [data-grid-frame="inline"]:last-child'
    )
    expect(inlinePadBRule!.selector).toContain(
      ':has(+ [data-section][data-section-ruled*="top"]:not(html))'
    )
    expect(inlinePadBRule!.selector).toContain(
      '[data-grid-frame="inline"]:not(html):has(+ [data-grid-frame="inline"]:not(html))'
    )

    const inlineBracketsRule = rules.find(
      (r) =>
        r.selector.includes(
          '[data-grid-frame="inline"][data-marks="brackets"]'
        ) &&
        getDecls(r.rule).get("--_bracket-up-h") ===
          "calc(var(--_mark-size) - var(--_mark-bw))"
    )
    expect(inlineBracketsRule).toBeDefined()
    expect(inlineBracketsRule!.index).toBeGreaterThan(hostResetRule!.index)
    expect(inlineBracketsRule!.selector).toContain(
      '[data-grid-frame="inline"][data-marks="brackets"]:not(html) + [data-grid-frame="inline"][data-marks="brackets"]:not(html)'
    )
    expect(inlineBracketsRule!.selector).toContain(
      '[data-section][data-section-space="none"]:not(html):has('
    )

    // 4. Duplicate seam mark suppression & `extend`/`crop` no-op on `inline` (ordered AFTER shared `::after` paint).
    const sharedAfterRule = rules.find(
      (r) =>
        r.selector ===
        '[data-grid-frame][data-marks]:not([data-marks="none"]):not(html)::after, [data-marks-frame][data-marks]:not([data-marks="none"]):not(html)::after'
    )
    expect(sharedAfterRule).toBeDefined()

    const inlineSuppressRule = rules.find(
      (r) =>
        r.selector.includes('[data-grid-frame="inline"]') &&
        r.selector.includes("::after") &&
        getDecls(r.rule).get("background-image") === "var(--_mark-top-img)"
    )
    expect(inlineSuppressRule).toBeDefined()
    expect(inlineSuppressRule!.index).toBeGreaterThan(sharedAfterRule!.index)
    expect(getDecls(inlineSuppressRule!.rule).get("background-size")).toBe(
      "var(--_mark-top-size)"
    )
    expect(getDecls(inlineSuppressRule!.rule).get("background-position")).toBe(
      "var(--_mark-top-pos)"
    )
    expect(inlineSuppressRule!.selector).toContain(
      '[data-section][data-section-space="none"]:not(html):has('
    )
    expect(inlineSuppressRule!.selector).toContain(
      '+ [data-grid-frame="inline"][data-marks]:not([data-marks="none"])'
    )

    const inlineExtendCropNoop = rules.find(({ rule }) =>
      rule.selectors
        .map(normalize)
        .includes(
          '[data-grid-frame="inline"]:is([data-marks="extend"], [data-marks="crop"]):not(html)::after'
        )
    )
    expect(inlineExtendCropNoop).toBeDefined()
    expect(inlineExtendCropNoop!.index).toBeGreaterThan(sharedAfterRule!.index)
    expect(getDecls(inlineExtendCropNoop!.rule).get("display")).toBe("none")

    // 5. Workspace Preview parity & zero-specificity source order verification.
    const previewRoot = postcss.parse(WORKSPACE_PREVIEW_BRIDGE_CSS)
    const previewSelectors: string[] = []
    previewRoot.walkRules((rule) => {
      previewSelectors.push(normalize(rule.selector))
    })
    const idxPreviewSecTop = previewSelectors.findIndex((s) =>
      s.includes('[data-section][data-section-ruled~="top"]:not(html)')
    )
    const idxPreviewSecBot = previewSelectors.findIndex((s) =>
      s.includes('[data-section][data-section-ruled~="bottom"]:not(html)')
    )
    const idxPreviewSecCollapse = previewSelectors.findIndex((s) =>
      s.includes(
        '[data-section][data-section-ruled~="bottom"]:not(html) + [data-section][data-section-ruled~="top"]:not(html)'
      )
    )
    expect(idxPreviewSecTop).toBeGreaterThanOrEqual(0)
    expect(idxPreviewSecBot).toBeGreaterThanOrEqual(0)
    expect(idxPreviewSecCollapse).toBeGreaterThan(idxPreviewSecTop)
    expect(idxPreviewSecCollapse).toBeGreaterThan(idxPreviewSecBot)

    const idxPreviewSharedAfter = previewSelectors.findIndex((s) =>
      s.includes(
        ':where([data-grid-frame][data-marks]:not([data-marks="none"]):not(html))::after'
      )
    )
    const idxPreviewInlineSuppress = previewSelectors.findIndex(
      (s) =>
        s.includes('[data-grid-frame="inline"]') &&
        s.includes("::after") &&
        s.includes('[data-section][data-section-space="none"]')
    )
    const idxPreviewInlineNoop = previewSelectors.findIndex((s) =>
      s.includes(
        ':where([data-grid-frame="inline"]:is([data-marks="extend"], [data-marks="crop"]):not(html))::after'
      )
    )
    expect(idxPreviewSharedAfter).toBeGreaterThanOrEqual(0)
    expect(idxPreviewInlineSuppress).toBeGreaterThan(idxPreviewSharedAfter)
    expect(idxPreviewInlineNoop).toBeGreaterThan(idxPreviewSharedAfter)

    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      '[data-grid-frame="inline"] > [data-grid-clip]'
    )
    expect(WORKSPACE_PREVIEW_BRIDGE_CSS).toContain(
      '[data-grid-frame="inline"] + [data-grid-frame="inline"] > [data-grid-clip]'
    )
  })
})
