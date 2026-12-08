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

import { CONTAINER_FRAMINGS } from "../types/design-axes"
import { COMPONENT_FAMILY_IDS, FAMILY_OVERRIDE_SCHEMA } from "../types/families"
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

const REQUIRED_BRIDGE_PROPERTIES = [
  "--_ui-bg",
  "--_ui-overflow",
  "--_ui-ring-shadow",
  "--_ui-shadow",
  "--_ui-inset-shadow",
  "--_ui-radius",
  "--_ui-r-4xl",
  "--_ui-r-3xl",
  "--_ui-r-2xl",
  "--_ui-r-xl",
  "--_ui-card-spacing",
  "--_ui-card-gap",
  "--_ui-field-bg",
  "--_ui-field-border",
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

  it("registers all 14+ non-inheritable @property --_ui-* declarations with syntax '*' and inherits false", () => {
    const props = new Map<string, Record<string, string>>()
    hostRoot.walkAtRules("property", (rule: AtRule) => {
      const decls: Record<string, string> = {}
      rule.walkDecls((d) => {
        decls[d.prop] = d.value
      })
      props.set(rule.params.trim(), decls)
    })

    for (const name of REQUIRED_BRIDGE_PROPERTIES) {
      expect(BRIDGE_PROPERTY_NAMES).toContain(name)
      const decls = props.get(name)
      expect(decls, `missing @property ${name}`).toBeDefined()
      expect(decls?.syntax).toBe('"*"')
      expect(decls?.inherits).toBe("false")
      // Omitting initial-value lets var(--_ui-*, fallback) take the fallback.
      expect(decls?.["initial-value"]).toBeUndefined()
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

    // Every @scope in the Host bridge must stop at [data-ui-isolate] (except
    // the local BentoGrid seamless flattening scope, which stops at [data-grid]).
    for (const params of scopeParams) {
      if (params.includes('data-grid="seamless"')) {
        expect(params).toContain("[data-grid]")
      } else {
        expect(params, `scope missing isolation stop: ${params}`).toContain(
          "[data-ui-isolate]"
        )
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
})
