// Contract tests for the consuming-side CSS Bridge (src/styles/css-bridge.css
// -> src/generated/bridge-css.ts -> src/utils/css-bridge.ts):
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

import { WORKSPACE_PREVIEW_BRIDGE_CSS } from "../generated/bridge-css"
import { CONTAINER_FRAMINGS } from "../types/design-axes"
import { COMPONENT_FAMILY_IDS, FAMILY_OVERRIDE_SCHEMA } from "../types/families"
import { SHADOW_OVERRIDE_CSS } from "./apply-theme"
import {
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_PROPERTY_NAMES,
  BRIDGE_RULES_CSS,
  HOST_BRIDGE_CSS,
  RUNTIME_BRIDGE_CSS,
  TIER_A_THEME_INLINE_CSS,
  getHostBridgeCss,
  getRuntimeBridgeCss,
} from "./css-bridge"
import { KNOWN_DERIVED_GLOBAL_PROPERTIES } from "./derive-surface"

const REQUIRED_BRIDGE_PROPERTIES = [
  "--_ui-bg",
  "--_ui-overflow",
  "--_ui-ring-shadow",
  "--_ui-shadow",
  "--_ui-radius",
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
  const runtimeRoot = postcss.parse(RUNTIME_BRIDGE_CSS)

  it("contains zero !important declarations anywhere in Host or runtime bridge CSS", () => {
    const importantDecls: string[] = []
    for (const [label, tree] of [
      ["host", hostRoot],
      ["runtime", runtimeRoot],
    ] as const) {
      tree.walkDecls((decl: Declaration) => {
        if (decl.important) {
          importantDecls.push(`${label}: ${decl.prop}: ${decl.value}`)
        }
      })
    }

    expect(importantDecls).toEqual([])
    expect(HOST_BRIDGE_CSS).not.toContain("!important")
    expect(RUNTIME_BRIDGE_CSS).not.toContain("!important")
    expect(TIER_A_THEME_INLINE_CSS).not.toContain("!important")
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

  it("declares the 5-layer cascade order with themer-bridge after utilities", () => {
    const layerStatements: string[] = []
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (!rule.nodes) layerStatements.push(rule.params.trim())
    })

    expect(layerStatements).toContain(
      "theme, base, components, utilities, themer-bridge"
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

    for (const framing of CONTAINER_FRAMINGS) {
      const matching = scopeParams.filter(
        (params) =>
          params.includes(`data-ui-framing="${framing}"`) &&
          params.includes(`data-ui-card-framing="${framing}"`)
      )
      expect(
        matching.length,
        `missing @scope for framing "${framing}"`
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
      if (params.includes('data-grid="seamless"')) {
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
    for (const step of ["sm", "md", "lg", "xl", "2xl", "3xl", "4xl"]) {
      expect(TIER_A_THEME_INLINE_CSS).toContain(`--radius-${step}:`)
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

    const runtime = getRuntimeBridgeCss()
    expect(runtime).toBe(RUNTIME_BRIDGE_CSS)
    expect(runtime).toContain("[data-themer-preview-canvas]")
    expect(runtime).toContain("[data-themer-preview-portals]")
    expect(runtime).toContain("to ([data-themer-host], [data-ui-isolate])")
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
      expect(RUNTIME_BRIDGE_CSS).not.toContain(forbidden)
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

    // Utility-fighting family hooks in @layer themer-bridge (neutral-default fallbacks match stock).
    for (const familyVar of [
      "--card-fg",
      "--card-border-width",
      "--card-border-color",
      "--button-border-width",
      "--button-font-weight",
      "--field-ring-color",
      "--overlay-fg",
      "--overlay-border-width",
      "--overlay-border-color",
      "--shell-fg",
      "--shell-border-color",
      "--shell-divider-width",
      "--shell-radius",
      "--data-border-color",
      "--data-row-hover-bg",
      "--badge-border-width",
      "--badge-font-weight",
      "--badge-radius",
      "--feedback-border-width",
      "--conversation-border-color",
      "--ui-link-color",
    ]) {
      expect(
        themerBridgeCss,
        `expected ${familyVar} in @layer themer-bridge`
      ).toContain(`var(${familyVar}`)
    }

    // Card and overlay family shadow overrides route through --_ui-shadow so SHADOW_OVERRIDE_CSS honors them,
    // and flat/unified card borders default to 0px while honoring --card-border-width / --card-border-color overrides.
    let hasCardShadowPipe = false
    let hasCardFlatBorderHook = false
    let hasOverlayShadowPipe = false
    hostRoot.walkRules((rule: Rule) => {
      if (rule.selector === '[data-slot="card"]') {
        rule.walkDecls((decl) => {
          if (
            decl.prop === "--_ui-shadow" &&
            decl.value === "var(--card-shadow)"
          ) {
            hasCardShadowPipe = true
          }
          if (
            decl.prop === "border-width" &&
            decl.value === "var(--_ui-border-w, var(--card-border-width, 0px))"
          ) {
            hasCardFlatBorderHook = true
          }
        })
      }
      if (rule.selector.includes('[data-slot="dialog-content"]')) {
        rule.walkDecls((decl) => {
          if (
            decl.prop === "--_ui-shadow" &&
            decl.value === "var(--overlay-shadow)"
          ) {
            hasOverlayShadowPipe = true
          }
        })
      }
    })
    expect(hasCardShadowPipe).toBe(true)
    expect(hasCardFlatBorderHook).toBe(true)
    expect(hasOverlayShadowPipe).toBe(true)
    expect(SHADOW_OVERRIDE_CSS).toContain("var(--_ui-shadow, var(--shadow-md))")
    expect(SHADOW_OVERRIDE_CSS).toContain("var(--_ui-shadow, var(--shadow-lg))")

    // Workspace Preview mirror:
    // - `@layer components` framing rules use `html :where(...)` (0, 0, 1) to beat THEMER_CSS Preflight (0, 0, 0) while yielding to (0, 1, 0) utilities.
    // - `@layer themer-bridge` axis `@scope` rules keep full specificity (never lowered to :where(...) (0, 0, 0)).
    const previewRoot = postcss.parse(WORKSPACE_PREVIEW_BRIDGE_CSS)
    const previewFocusSelectors: string[] = []
    const previewSkeletonSelectors: string[] = []
    const previewNestedCardSelectors: string[] = []
    previewRoot.walkAtRules("scope", (scopeRule: AtRule) => {
      if (scopeRule.params.includes('data-ui-focus="high-contrast"')) {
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
      if (scopeRule.params.includes('data-ui-framing="nested"')) {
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
      expect(sel).toContain(":is([data-themer-preview-canvas]")
    }
    for (const sel of previewNestedCardSelectors) {
      expect(sel).toMatch(/^html :where\(:is\(\[data-themer-preview-canvas\]/)
    }
  })
})
