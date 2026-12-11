// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "handleDisabledFileLoadingAsSuccess": true } }
// TDD contract test for Ticket #266:
// - Complete 3-token `data-ui-framing="e-<env> h-<head> f-<foot>"` across all
//   50 legal tuples, symmetric `sleeve` on header & footer, zero `clip-path`,
//   verbatim `"e-unified h-integrated f-integrated"` neutral gates, self-only
//   `<Section>` / `<Item>` / `<Sidebar>` isolation.
// - Bidirectional Macro `App Shell` (`docked` / `floating` / `inset`) across
//   physical `side="left"|"right"`, excluding `[data-mobile="true"]` and
//   `collapsible="none"`, plus full Themer UI isolation (InPlaceSidebarLayout
//   `data-ui-isolate` & WorkspaceLayout `<main data-themer-workspace-main>`).
// - Four-container narrow `@container` collapse (`<= 22rem` & `<= 18rem`) with
//   strict ban on unconditional `container-type: inline-size` on stock cards,
//   items, surfaces, BentoGrid, html, and all 14 overlay portals.
// - Two-column RTL logical-property conversion & `:dir(rtl)` joined controls
//   (`ToggleGroup`, `InputOTP`, `ButtonGroup`, zero `!important`) while keeping
//   App Shell dock borders and inset margins physical.
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import postcss, { type AtRule, type Declaration, type Rule } from "postcss"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { defaultThemeState } from "../config/defaults"
import { WORKSPACE_PREVIEW_BRIDGE_CSS } from "../generated/bridge-preview-css"
import { HOST_BRIDGE_CSS } from "../generated/bridge-runtime-css"
import { Themer } from "../index"
import { useEditorStore } from "../stores/editor-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import type { ThemeState } from "../types"
import {
  FRAMING_RECIPES,
  LEGAL_FRAME_COMPOSITIONS,
  formatFramingAttr,
} from "../types/design-axes"
import { computeThemeAttributes } from "./derive-surface"
import { parseThemeCss } from "./parse-css"

vi.mock("../generated/themer-css", () => ({
  THEMER_CSS:
    "@scope ([data-themer]) to ([data-themer-host]) { .stand-in { color: red } }",
}))
;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const hostRoot = postcss.parse(HOST_BRIDGE_CSS)
const previewRoot = postcss.parse(WORKSPACE_PREVIEW_BRIDGE_CSS)

const roots: Root[] = []

beforeEach(() => {
  localStorage.clear()
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
  document.head.innerHTML = ""
  document.body.innerHTML = ""
  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width: 1440, height: 900 })
})

afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount())
  document.head.innerHTML = ""
  document.body.innerHTML = ""
})

describe("3-Scale Framing CSS Bridge & Complete 3-Token Wire Format (#266)", () => {
  it("emits complete 3-token data-ui-framing for all 50 legal tuples and 3-token cards-* sentinels in data-ui-families", () => {
    expect(computeThemeAttributes(defaultThemeState)["data-ui-framing"]).toBe(
      "e-unified h-integrated f-integrated"
    )

    for (const tuple of LEGAL_FRAME_COMPOSITIONS) {
      const state: ThemeState = {
        ...defaultThemeState,
        framing: { ...defaultThemeState.framing, ...tuple },
      }
      expect(computeThemeAttributes(state)["data-ui-framing"]).toBe(
        formatFramingAttr(tuple)
      )
    }

    const withCardFraming: ThemeState = {
      ...defaultThemeState,
      familyOverrides: { cards: { framing: "sleeve" } },
    }
    expect(computeThemeAttributes(withCardFraming)["data-ui-families"]).toBe(
      "cards-e-split cards-f-sleeve cards-framing cards-h-integrated"
    )

    // parseThemeCss round-trips 3-token data-ui-families back to familyOverrides.cards.framing.
    const parsed = parseThemeCss(
      `<html data-ui-framing="e-split h-outboard f-detached" data-ui-shell="inset" data-ui-families="cards-e-split cards-f-sleeve cards-framing cards-h-integrated"></html>`
    )
    expect(parsed.framing.envelope).toBe("split")
    expect(parsed.framing.header).toBe("outboard")
    expect(parsed.framing.footer).toBe("detached")
    expect(parsed.framing.shell).toBe("inset")
    expect(parsed.familyOverrides.cards?.framing).toBe("sleeve")
  })

  it("covers all 5 envelopes, all 7 caps (including symmetric h-sleeve & f-sleeve), verbatim neutral gates, zero clip-path, and self-only Section/Item/Sidebar scoping", () => {
    const scopeParams: string[] = []
    hostRoot.walkAtRules("scope", (rule: AtRule) => {
      scopeParams.push(rule.params)
    })

    // Zero clip-path hacks anywhere in the CSS Bridge.
    expect(HOST_BRIDGE_CSS).not.toContain("clip-path")

    // Zero legacy single-word data-ui-framing="unified" / "nested" / etc.
    for (const recipe of Object.keys(FRAMING_RECIPES)) {
      expect(HOST_BRIDGE_CSS).not.toContain(`data-ui-framing="${recipe}"`)
    }

    // All 5 envelopes present as token selectors (`~=`).
    for (const env of [
      "e-unified",
      "e-nested",
      "e-split",
      "e-immersive",
      "e-open",
    ]) {
      expect(
        scopeParams.some((p) => p.includes(`data-ui-framing~="${env}"`)),
        `missing envelope @scope for ${env}`
      ).toBe(true)
    }

    // All composable caps present symmetrically for BOTH header and footer (including h-sleeve & f-sleeve!).
    for (const cap of [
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
      expect(
        scopeParams.some((p) => p.includes(`data-ui-framing~="${cap}"`)),
        `missing cap @scope for ${cap}`
      ).toBe(true)
    }

    // Neutral default gates match verbatim "e-unified h-integrated f-integrated".
    const neutralGates = scopeParams.filter((p) =>
      p.includes('not([data-ui-framing="e-unified h-integrated f-integrated"])')
    )
    expect(neutralGates.length).toBeGreaterThanOrEqual(3)

    // Outer framing @scope limits pass through self-only Section, Item, and Sidebar.
    const nestedScope = scopeParams.find(
      (p) =>
        p.includes('data-ui-framing~="e-nested"') &&
        p.includes("cards-e-nested")
    )
    expect(nestedScope).toBeDefined()
    expect(nestedScope).toContain(
      ':not([data-frame="panel"]):not([data-slot="item"]):not([data-slot="sidebar"])'
    )

    // Panel is defensively guarded with `:not(html)[data-frame="panel"]`.
    expect(HOST_BRIDGE_CSS).toContain(':not(html)[data-frame="panel"]')

    // Item opt-in switches vertical ONLY when both `:where(:scope)[data-slot="item"]` and `:has(> [data-frame-part="item-body"])`.
    expect(HOST_BRIDGE_CSS).toContain(
      ':where(:scope)[data-slot="item"]:has(> [data-frame-part="item-body"])'
    )

    // Sidebar framing opt-in is strictly `:where(:scope)[data-slot="sidebar"]`.
    expect(HOST_BRIDGE_CSS).toContain(':where(:scope)[data-slot="sidebar"]')
  })
})

describe("Macro App Shell & Full Themer UI Isolation (#266)", () => {
  it("declares bidirectional docked/floating/inset App Shell rules across physical left/right sides with positive isolation guards and zero data-themer*", () => {
    expect(HOST_BRIDGE_CSS).not.toContain("data-themer")

    const shellScopes = new Map<string, string>()
    hostRoot.walkAtRules("scope", (rule: AtRule) => {
      for (const mode of ["docked", "floating", "inset"]) {
        if (rule.params.includes(`data-ui-shell="${mode}"`)) {
          shellScopes.set(mode, rule.toString())
        }
      }
    })

    expect([...shellScopes.keys()].sort()).toEqual([
      "docked",
      "floating",
      "inset",
    ])

    for (const [mode, css] of shellScopes) {
      // Positive direct-child non-isolated sidebar guard (excludes mobile sheets & collapsible="none").
      expect(
        css,
        `shell ${mode} missing non-mobile direct-child guard`
      ).toContain(
        ':not([data-mobile="true"]) > [data-slot="sidebar-container"]:not([data-ui-isolate])'
      )
    }

    // Physical left AND right dock borders on docked shell.
    const dockedCss = shellScopes.get("docked")!
    expect(dockedCss).toContain('[data-side="left"]')
    expect(dockedCss).toContain('[data-side="right"]')
    expect(dockedCss).toContain("border-right:")
    expect(dockedCss).toContain("border-left:")

    // Physical left AND right SidebarInset flush-margin parity on inset shell.
    const insetCss = shellScopes.get("inset")!
    expect(insetCss).toContain('[data-side="left"]')
    expect(insetCss).toContain('[data-side="right"]')
    expect(insetCss).toContain("margin-left: 0px")
    expect(insetCss).toContain("margin-right: 0px")
  })

  it("isolates WorkspaceLayout (plain <main>, zero sidebar-inset) and InPlaceSidebarLayout (data-ui-isolate on sidebar-wrapper)", async () => {
    const mountLayout = async (layout: "workspace" | "overlay" | "push") => {
      const container = document.createElement("div")
      document.body.append(container)
      const root = createRoot(container)
      roots.push(root)
      await act(async () =>
        root.render(
          <Themer storageNamespace={`t266-${layout}`} layout={layout} />
        )
      )
      const trigger = document.querySelector<HTMLElement>(
        '[data-testid="themer-trigger"]'
      )
      await act(async () => trigger?.click())
    }

    // WorkspaceLayout: uses plain <main data-themer-workspace-main>, NEVER [data-slot="sidebar-inset"],
    // and lazily mounts `<style data-themer-preview-bridge>` only while Workspace is open (Neon S2-P2#9).
    await mountLayout("workspace")
    expect(
      document.querySelector("[data-themer-ui] [data-themer-workspace-main]")
    ).not.toBeNull()
    expect(
      document.querySelector(
        '[data-themer-ui] > [data-slot="sidebar-wrapper"] > [data-slot="sidebar-inset"]'
      )
    ).toBeNull()
    // Wait for dynamic `import("../../../utils/css-bridge-preview")` to resolve and mount.
    await vi.waitFor(
      () => {
        expect(
          document.head.querySelector("style[data-themer-preview-bridge]")
        ).not.toBeNull()
      },
      { timeout: 5000 }
    )

    // Reset DOM for overlay check — preview bridge stylesheet must unmount cleanly.
    for (const root of roots.splice(0)) await act(async () => root.unmount())
    expect(
      document.head.querySelector("style[data-themer-preview-bridge]")
    ).toBeNull()
    document.body.innerHTML = ""
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)

    // OverlayLayout (InPlaceSidebarLayout): stamps data-ui-isolate on its sidebar-wrapper
    // and never mounts `<style data-themer-preview-bridge>`.
    await mountLayout("overlay")
    await act(async () => {
      await Promise.resolve()
    })
    expect(
      document.head.querySelector("style[data-themer-preview-bridge]")
    ).toBeNull()
    const overlayWrapper = document.querySelector(
      '[data-themer-ui][data-themer-layout="overlay"] [data-slot="sidebar-wrapper"]'
    )
    expect(overlayWrapper?.hasAttribute("data-ui-isolate")).toBe(true)

    // Reset DOM for push check.
    for (const root of roots.splice(0)) await act(async () => root.unmount())
    document.body.innerHTML = ""
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)

    // PushLayout (InPlaceSidebarLayout): stamps data-ui-isolate on its sidebar-wrapper.
    await mountLayout("push")
    const pushWrapper = document.querySelector(
      '[data-themer-ui][data-themer-layout="push"] [data-slot="sidebar-wrapper"]'
    )
    expect(pushWrapper?.hasAttribute("data-ui-isolate")).toBe(true)
  })
})

describe("Four-Container Narrow @container Collapse Contract (#266)", () => {
  it("declares only the 4 named containers at <= 22rem and <= 18rem, mirrors @container into preview, and bans unconditional inline-size containment on forbidden elements", () => {
    const allowedContainerNames = new Set([
      "panel",
      "panel-header",
      "section-header",
      "card-header",
      "card",
    ])
    const foundNames = new Set<string>()
    const containerParams: string[] = []

    hostRoot.walkAtRules("container", (rule: AtRule) => {
      containerParams.push(rule.params)
      const name = rule.params.trim().split(/\s+/)[0]
      if (name && !name.startsWith("(")) foundNames.add(name)
    })

    // All 4 named containers queried; zero unnamed or unauthorized container names.
    for (const name of allowedContainerNames) {
      expect(foundNames.has(name), `missing @container ${name}`).toBe(true)
    }
    for (const name of foundNames) {
      expect(
        allowedContainerNames.has(name),
        `unauthorized @container name: ${name}`
      ).toBe(true)
    }

    // Both calibrated logical thresholds present.
    expect(
      containerParams.some((p) => p.includes("inline-size <= 22rem"))
    ).toBe(true)
    expect(
      containerParams.some((p) => p.includes("inline-size <= 18rem"))
    ).toBe(true)

    // Workspace Preview mirrors @container rules accurately.
    let previewContainerCount = 0
    previewRoot.walkAtRules("container", () => {
      previewContainerCount += 1
    })
    expect(previewContainerCount).toBeGreaterThanOrEqual(4)

    // Strict prohibition: container / container-type ONLY on section & section-header (NEVER stock card, item, card-surface, surface, BentoGrid, html, or the 14 overlay portals).
    const forbiddenContainmentTargets = [
      '[data-slot="card"]',
      '[data-slot="item"]',
      '[data-slot="card-surface"]',
      '[data-frame-part="surface"]',
      "[data-grid",
      "html",
      "dialog-content",
      "alert-dialog-content",
      "sheet-content",
      "drawer-popup",
      "popover-content",
      "hover-card-content",
      "dropdown-menu-content",
      "context-menu-content",
      "menubar-content",
      "select-content",
      "combobox-content",
      "tooltip-content",
      "navigation-menu-content",
    ]
    hostRoot.walkRules((rule: Rule) => {
      let setsContainment = false
      rule.walkDecls(/^container(-type)?$/, (decl: Declaration) => {
        if (decl.value.includes("inline-size")) setsContainment = true
      })
      if (!setsContainment) return
      // Strip defensive `:not(html)` exclusions before scanning for forbidden targets.
      const effectiveSelector = rule.selector.replaceAll(":not(html)", "")
      expect(
        effectiveSelector.includes('[data-frame="panel"]') ||
          effectiveSelector.includes('[data-section-part="header"]'),
        `unexpected inline-size containment target: ${rule.selector}`
      ).toBe(true)
      for (const forbidden of forbiddenContainmentTargets) {
        expect(
          effectiveSelector,
          `forbidden inline-size containment on ${forbidden}: ${rule.selector}`
        ).not.toContain(forbidden)
      }
    })
  })
})

describe("Two-Column RTL Logical Properties & :dir(rtl) Joined Controls (#266)", () => {
  it("uses logical corner/block properties on framing slots and fixes ToggleGroup, InputOTP, and ButtonGroup via :dir(rtl) with zero !important", () => {
    expect(HOST_BRIDGE_CSS).toContain("border-start-start-radius:")
    expect(HOST_BRIDGE_CSS).toContain("border-start-end-radius:")
    expect(HOST_BRIDGE_CSS).toContain("border-end-start-radius:")
    expect(HOST_BRIDGE_CSS).toContain("border-end-end-radius:")
    expect(HOST_BRIDGE_CSS).toContain("border-block-start")
    expect(HOST_BRIDGE_CSS).toContain("border-block-end")
    expect(HOST_BRIDGE_CSS).toContain("padding-block-start:")
    expect(HOST_BRIDGE_CSS).toContain("padding-block-end:")
    expect(HOST_BRIDGE_CSS).toContain("inset-block-end:")

    // Active :dir(rtl) fixes for all 3 joined controls (zero !important!).
    const rtlRules: string[] = []
    hostRoot.walkRules((rule: Rule) => {
      if (rule.selector.includes(":dir(rtl)")) {
        rtlRules.push(rule.selector)
      }
    })
    expect(rtlRules.some((s) => s.includes("toggle-group"))).toBe(true)
    expect(rtlRules.some((s) => s.includes("input-otp"))).toBe(true)
    expect(rtlRules.some((s) => s.includes("button-group"))).toBe(true)
    expect(HOST_BRIDGE_CSS).not.toContain("!important")

    // P18: RTL ButtonGroup restores end-radius strictly on the last child (never on middle buttons).
    const rtlButtonGroupRules: Rule[] = []
    hostRoot.walkRules((rule: Rule) => {
      if (
        rule.selector.includes('data-slot="button-group"') &&
        rule.selector.includes(":dir(rtl)")
      ) {
        rtlButtonGroupRules.push(rule)
      }
    })
    const middleRule = rtlButtonGroupRules.find(
      (r) =>
        r.selector.includes("> [data-slot] ~ [data-slot]") &&
        !r.selector.includes(":has(")
    )
    const lastChildRule = rtlButtonGroupRules.find((r) =>
      r.selector.includes(":not(:has(~ [data-slot]))")
    )
    expect(middleRule).toBeDefined()
    expect(middleRule!.toString()).not.toContain("border-start-end-radius")
    expect(middleRule!.toString()).not.toContain("border-end-end-radius")
    expect(lastChildRule).toBeDefined()
    expect(lastChildRule!.toString()).toContain("border-start-end-radius")
    expect(lastChildRule!.toString()).toContain("border-end-end-radius")
  })

  it("matches global-inheriting unframed <Section> across envelopes/caps/f-immersive (P11), flattens nested unframed <Section> (P3), allows container={false} opt-out (P13), and keeps @container rules high-specificity with wrapper coverage (P17)", () => {
    // P11: Every envelope and cap has a global-inheriting unframed <Section> @scope block.
    const globalSectionTokens = [
      "e-unified",
      "e-nested",
      "e-immersive",
      "e-split",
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
    ]
    const allScopes: AtRule[] = []
    hostRoot.walkAtRules("scope", (rule: AtRule) => {
      allScopes.push(rule)
    })
    for (const token of globalSectionTokens) {
      const hasGlobalPanelScope = allScopes.some(
        (s) =>
          s.params.includes(`data-ui-framing~="${token}"`) &&
          s.params.includes(':not([data-frame="panel"])') &&
          s.toString().includes('[data-frame="panel"]:not([data-ui-framing])')
      )
      expect(
        hasGlobalPanelScope,
        `missing global unframed <Panel> @scope for ${token}`
      ).toBe(true)
    }

    // Partition Architecture <Container> / <Section> / <Grid> stays style-agnostic from Theme `data-ui-page` and Meso `data-ui-framing`:
    // dumb `[data-container]` + `[data-section]`, patterned `[data-cell][data-pattern]`, unified 5-finish `[data-marks]`
    // (`extend`, `crosshair`, `brackets`, `crop`, `dots`), `[data-marks-frame]`, `[data-grid-frame]`, and `[data-grid-clip]` live in Namespace 4.
    expect(HOST_BRIDGE_CSS).not.toContain("data-ui-page")
    expect(HOST_BRIDGE_CSS).not.toContain("[data-page]")
    expect(HOST_BRIDGE_CSS).not.toContain("[data-rails]")
    expect(HOST_BRIDGE_CSS).not.toContain("[data-breaks]")
    expect(HOST_BRIDGE_CSS).not.toContain("[data-bare]")
    expect(HOST_BRIDGE_CSS).not.toContain("[data-bleed]")
    expect(HOST_BRIDGE_CSS).not.toContain("data-section-break")
    expect(HOST_BRIDGE_CSS).not.toContain('data-grid-frame="flush"')
    expect(HOST_BRIDGE_CSS).not.toContain("data-rail-guide")
    expect(HOST_BRIDGE_CSS).not.toContain("data-section-guide")
    expect(HOST_BRIDGE_CSS).toContain("[data-container]")
    expect(HOST_BRIDGE_CSS).toContain('[data-container-width="wide"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-container-width="full"]')
    expect(HOST_BRIDGE_CSS).toContain("[data-section]")
    expect(HOST_BRIDGE_CSS).toContain('[data-cell][data-pattern="hatched"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-cell][data-pattern="dotted"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-marks="extend"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-marks="crosshair"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-marks="brackets"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-marks="crop"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-marks="dots"]')
    expect(HOST_BRIDGE_CSS).toContain('[data-marks="none"]')
    expect(HOST_BRIDGE_CSS).toContain("[data-marks-frame]")
    expect(HOST_BRIDGE_CSS).toContain("[data-grid-clip]")
    const anyFramingTargetsLayoutPrimitive = allScopes.some(
      (s) =>
        s.params.includes("data-ui-framing") &&
        (s.toString().includes("[data-section]") ||
          s.toString().includes("[data-container]"))
    )
    expect(anyFramingTargetsLayoutPrimitive).toBe(false)

    // Density compact/comfortable scopes match `[data-section]:not(html)` while guarding explicit `none`/`sm`/`lg`.
    for (const density of ["compact", "comfortable"] as const) {
      const densityScope = allScopes.find((s) =>
        s.params.includes(`data-ui-density="${density}"`)
      )
      expect(densityScope, `density scope ${density}`).toBeDefined()
      expect(densityScope?.toString()).toContain("[data-section]:not(html)")
      expect(densityScope?.toString()).toContain("--section-space")
    }
    // Section header uses ADR 0004 `data-section-align` (never Namespace 2 `data-align`) and `inline-size`.
    expect(HOST_BRIDGE_CSS).toContain('[data-section-align="center"]')
    expect(HOST_BRIDGE_CSS).not.toContain(
      '[data-section-part="header"][data-align='
    )
    expect(HOST_BRIDGE_CSS).toContain(
      "@container section-header (inline-size >= 44rem)"
    )

    // P3: Nested unframed <Panel> inside <Panel> flattens cleanly to quiet unified.
    expect(HOST_BRIDGE_CSS).toContain(
      ':not(html)[data-frame="panel"] :not(html)[data-frame="panel"]:not([data-ui-framing])'
    )

    // P13: No unconditional `container: panel / inline-size` on bare `[data-frame="panel"]`.
    let hasUnconditionalPanelContainer = false
    hostRoot.walkRules((rule: Rule) => {
      if (
        rule.selector.trim() === ':not(html)[data-frame="panel"]' &&
        rule.toString().includes("container:")
      ) {
        hasUnconditionalPanelContainer = true
      }
    })
    expect(hasUnconditionalPanelContainer).toBe(false)

    // P17: @container panel & card rules drop specificity-lowering :where(...) and cover card-surface/form/surface wrappers.
    let containerCard22 = ""
    let containerPanel22 = ""
    let containerPanel18 = ""
    hostRoot.walkAtRules("container", (rule: AtRule) => {
      if (rule.params.includes("card (inline-size <= 22rem)")) {
        containerCard22 = rule.toString()
      }
      if (rule.params.includes("panel (inline-size <= 22rem)")) {
        containerPanel22 = rule.toString()
      }
      if (rule.params.includes("panel (inline-size <= 18rem)")) {
        containerPanel18 = rule.toString()
      }
    })
    expect(containerCard22).not.toContain(':where([data-slot="card"])')
    expect(containerCard22).toContain(
      '[data-slot="card"] > [data-slot="card-surface"] > [data-slot="card-content"]'
    )
    expect(containerCard22).toContain(
      '[data-slot="card"] > form > [data-slot="card-content"]'
    )
    expect(containerPanel22).not.toContain(
      ':where(:not(html)[data-frame="panel"])'
    )
    expect(containerPanel22).toContain(
      ':not(html)[data-frame="panel"] > [data-frame-part="surface"] > [data-frame-part="body"]'
    )
    expect(containerPanel18).toContain(
      '[data-frame="panel"]:not([data-ui-framing])'
    )
  })

  it("handles desktop collapsible AppSidebar framing (Astra S2-F07), RTL underlined InputOTP specificity (Astra S2-F10), and Section/Item/Sidebar @layer themer-bridge neutralizations (Neon S2-P1#1)", () => {
    // Astra S2-F07: sidebar-container excluded from Card/Section framing scopes and targeted for e-nested.
    const nestedCardScope = (() => {
      let found = ""
      hostRoot.walkAtRules("scope", (rule: AtRule) => {
        if (
          rule.params.includes('data-ui-framing~="e-nested"') &&
          rule.params.includes("cards-e-nested")
        ) {
          found = rule.params
        }
      })
      return found
    })()
    expect(nestedCardScope).toContain(':not([data-slot="sidebar-container"])')
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="sidebar"]:not([data-collapsible="icon"]) > :scope[data-slot="sidebar-container"]) [data-slot="sidebar-inner"]'
    )

    // Astra S2-F10: RTL InputOTP rules keep `:dir(rtl)` inside `:where(...)` at (0,1,0) so underlined beats them.
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="input-otp-slot"]:dir(rtl)).border-r'
    )
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="input-otp-slot"]:first-child:dir(rtl)).first\\:rounded-l-3xl'
    )
    expect(HOST_BRIDGE_CSS).toContain(
      ':where([data-slot="input-otp-slot"]:last-child:dir(rtl)).last\\:rounded-r-3xl'
    )
    expect(HOST_BRIDGE_CSS).not.toContain(
      ':where([data-slot="input-otp-slot"]).border-r:dir(rtl)'
    )

    // Neon S2-P1#1: <Panel>, <Item>, and <Sidebar> neutralizations in `@layer themer-bridge`.
    let bridgeLayer = ""
    hostRoot.walkAtRules("layer", (rule: AtRule) => {
      if (rule.params.trim() === "themer-bridge") bridgeLayer = rule.toString()
    })
    expect(bridgeLayer).toContain(':where([data-frame="panel"]).bg-card')
    expect(bridgeLayer).toContain(':where([data-frame="panel"]).shadow-md')
    expect(bridgeLayer).toContain(
      ':where([data-frame="panel"]:not(:focus-visible)).ring-1'
    )
    expect(bridgeLayer).toContain(
      ':where([data-frame="panel"]).\\[--panel-spacing\\:--spacing\\(6\\)\\]'
    )
    expect(bridgeLayer).toContain(
      ':where([data-frame="panel"]).py-\\(--panel-spacing\\)'
    )
    expect(bridgeLayer).toContain(':where([data-slot="item"]).items-center')
    expect(bridgeLayer).toContain(':where([data-slot="item"]).bg-muted\\/50')
    expect(bridgeLayer).toContain(':where([data-slot="item"]).px-4')
    expect(bridgeLayer).toContain(':where([data-slot="item"]).border{')
    expect(bridgeLayer).toContain(
      ':where([data-slot="sidebar-inner"]).bg-sidebar{background-color: var(--_ui-bg, var(--_ui-override-bg, var(--sidebar)))'
    )
  })
})
