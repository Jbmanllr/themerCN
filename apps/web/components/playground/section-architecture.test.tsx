import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  AdaptivePanelSlots,
  PlaygroundSection,
  resolveEffectivePanelFraming,
} from "@/components/playground/playground-section"
import { SectionActions } from "@/components/playground/section-actions"
import { SectionAi } from "@/components/playground/section-ai"
import { SectionData } from "@/components/playground/section-data"
import { SectionForms } from "@/components/playground/section-forms"
import { SectionHero } from "@/components/playground/section-hero"
import { SectionLayers } from "@/components/playground/section-layers"
import {
  SectionFeedback,
  SectionMedia,
} from "@/components/playground/section-media-feedback"
import { SectionNavigation } from "@/components/playground/section-navigation"
import { SectionOverlays } from "@/components/playground/section-overlays"
import { SectionScopes } from "@/components/playground/section-scopes"
import { FRAMING_PRESET_RECIPES } from "@/components/primitives/frame-props"
import {
  PanelBody,
  PanelFooter,
  PanelHeader,
} from "@/components/primitives/panel"
import { filterPlaygroundCatalog } from "@/lib/design-system"
import { SidebarProvider } from "@workspace/ui/components/sidebar"

describe("Playground architecture labs SSR render & contracts", () => {
  it("renders SectionHero with editorial H1, actions, live telemetry, and 4 quick-map links", () => {
    const onNavigate = vi.fn()
    const html = renderToStaticMarkup(
      <SectionHero
        direction="rtl"
        sidebarVariant="floating"
        onNavigate={onNavigate}
      />
    )

    expect(html).toContain('id="overview"')
    expect(html).toContain('data-section=""')
    expect(html).toContain('data-section-space="lg"')
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="default"')
    expect(html).not.toContain("data-bare=")
    expect(html).toContain("10 Local Primitives")
    expect(html).not.toContain('data-frame-part="section-container"')
    expect(html).toMatch(
      /<h1[^>]*id="playground-hero-title"[^>]*>themerCN Playground<\/h1>/
    )
    expect(html).toContain('data-testid="hero-open-themer"')
    expect(html).toContain("Open Theme Editor")
    expect(html).toContain("Framing")
    expect(html).toContain("Scopes")
    expect(html).toContain("62 Components")

    expect(html).toContain('data-testid="hero-live-telemetry"')
    expect(html).toContain(
      'data-framing-tuple="e-unified h-integrated f-integrated"'
    )
    expect(html).toContain("auto (floating)")
    expect(html).toContain("minimal")
    expect(html).toContain("opaque · round")
    expect(html).toContain("RTL")

    for (const href of [
      "#sec-layout-atlas",
      "#sec-layers",
      "#sec-scopes",
      "#sec-framing",
      "#sec-ai",
    ]) {
      expect(html, `quick-map ${href}`).toContain(`href="${href}"`)
    }
    expect(html).not.toMatch(/data-mode="(light|dark)"/)
  })

  it("renders SectionLayers inside layers-explorer without duplicating section#sec-layers, with 3 layer tabs, 5 domain controls, and Plane 2 apply scopes", () => {
    const html = renderToStaticMarkup(<SectionLayers />)

    expect(html).toContain('data-testid="layers-explorer"')
    expect(html).not.toContain('id="sec-layers"')
    expect(html).not.toContain('id="sec-layers-heading"')
    expect(html).not.toMatch(/<h2\b/)
    expect(html).toContain('data-testid="layers-tab-domains"')
    expect(html).toContain('data-testid="layers-tab-axes"')
    expect(html).toContain('data-testid="layers-tab-cascade"')
    expect(html).toContain("grid-cols-[minmax(0,1fr)]")

    for (const label of ["Color", "Type", "Framing", "Finish", "Motion"]) {
      expect(html, `domain ${label}`).toContain(label)
    }
    expect(html).toContain("Colors &amp; Type")
    expect(html).toContain("Framing &amp; Finish")
    expect(html).not.toContain("rounded-2xl border border-border bg-card p-5")
    expect(html).not.toMatch(/data-mode="(light|dark)"/)
  })

  it("renders SectionScopes as 4 dedicated Macro Section bands without box-in-box wrappers, preserving Flow 1/2/4/6/8/9 testids, Panel isolation, Mode Islands, and Escape Hatches", () => {
    const html = renderToStaticMarkup(<SectionScopes />)

    for (const sectionId of [
      "sec-scopes",
      "sec-isolation",
      "live-theme-island",
      "sec-escape-hatches",
    ]) {
      expect(html, `band ${sectionId}`).toContain(`id="${sectionId}"`)
    }
    expect(html.match(/<section[^>]*data-section=""/g)).toHaveLength(4)
    expect(html).toContain('aria-labelledby="sec-scopes-heading"')
    expect(html).not.toContain('data-frame-part="section-container"')
    expect(html).not.toContain('data-frame-part="section-content"')
    expect(html).not.toContain("rounded-2xl border border-border bg-card p-5")
    expect(html).toContain('data-testid="scope-cascade-ladder"')

    // Global <Panel> inherits global framing (no local data-ui-framing) and houses all Tier 3 probes.
    const globalPanelOpenTag = html.match(
      /<div[^>]*data-testid="playground-panel-global"[^>]*>/
    )
    expect(globalPanelOpenTag).not.toBeNull()
    expect(globalPanelOpenTag?.[0]).toContain('data-frame="panel"')
    expect(globalPanelOpenTag?.[0]).not.toContain("data-ui-framing=")
    expect(html).toContain('data-frame-part="surface"')
    expect(html).toContain('data-frame-part="footer"')

    for (const probeTestId of [
      "tier3-probe-card",
      "tier3-probe-button",
      "tier3-probe-badge",
      "tier3-probe-dialog-trigger",
      "tier3-probe-input",
      "tier3-probe-alert",
    ]) {
      expect(html, probeTestId).toContain(`data-testid="${probeTestId}"`)
    }

    // Self-only open Panel isolation keeps child Cards free of data-ui-framing.
    const openPanelOpenTag = html.match(
      /<div[^>]*data-testid="playground-panel-open-isolation"[^>]*>/
    )
    expect(openPanelOpenTag).not.toBeNull()
    expect(openPanelOpenTag?.[0]).toContain('data-frame="panel"')
    expect(openPanelOpenTag?.[0]).toContain(
      'data-ui-framing="e-open h-integrated f-integrated"'
    )
    for (const childId of [
      "open-isolation-child-card-1",
      "open-isolation-child-card-2",
    ]) {
      const childTag = html.match(
        new RegExp(`<div[^>]*data-testid="${childId}"[^>]*>`)
      )
      expect(childTag, childId).not.toBeNull()
      expect(childTag?.[0]).not.toContain("data-ui-framing=")
    }

    // Asymmetric CardSurface preserves exact 3-token tuple and direct card-surface child.
    expect(html).toMatch(
      /data-testid="playground-card-asymmetric"[^>]*data-ui-framing="e-nested h-integrated f-nested"|data-ui-framing="e-nested h-integrated f-nested"[^>]*data-testid="playground-card-asymmetric"/
    )
    expect(html).toContain('data-slot="card-surface"')

    // Live Mode Islands contracts.
    for (const islandTestId of [
      "playground-live-theme-island",
      "playground-ambient-canvas",
      "playground-dark-island",
      "playground-nested-light-island",
      "dark-island-popover-trigger",
      "dark-island-select-trigger",
      "dark-island-dark-variant-probe",
      "nested-light-dark-variant-probe",
    ]) {
      expect(html, islandTestId).toContain(`data-testid="${islandTestId}"`)
    }
    expect(html).toContain('data-ui-mode="dark"')
    expect(html).toContain('data-ui-mode="light"')
    expect(html).toContain("data-island-portals")
    expect(html).toContain('data-depth="sunken"')

    // Escape Hatches renders as a Macro Section band with 3 depth-1 Cards (never wrapped in a Meso Panel).
    const escapeBandTag = html.match(
      /<section[^>]*data-testid="playground-escape-hatches"[^>]*>/
    )
    expect(escapeBandTag).not.toBeNull()
    expect(escapeBandTag?.[0]).toContain('data-section=""')
    expect(escapeBandTag?.[0]).toContain(
      'aria-labelledby="sec-escape-hatches-heading"'
    )
    for (const escapeTestId of [
      "playground-escape-hatches",
      "escape-hatch-lane-1",
      "escape-hatch-lane-2",
      "escape-hatch-lane-3",
      "escape-lane-1-card",
      "escape-lane-1-button",
      "escape-lane-2-card",
      "escape-lane-3-card",
      "escape-lane-3-icon-button",
    ]) {
      expect(html, escapeTestId).toContain(`data-testid="${escapeTestId}"`)
    }
    expect(html).toContain("rounded-t-none")
    expect(html).toContain("border-b-2")
    expect(html).toContain("md:shadow-xl")
    expect(html).not.toMatch(/data-mode="(light|dark)"/)
  })

  it("wires showcase sections to mobile-safe grids, live Section primitives, and the Navigation App Shell toggle while keeping card contracts intact", () => {
    const emptyFilter = filterPlaygroundCatalog("")

    const aiHtml = renderToStaticMarkup(<SectionAi filter={emptyFilter} />)
    expect(aiHtml).toContain("grid-cols-[minmax(0,1fr)]")
    expect(aiHtml).toContain('data-slot="card-surface"')

    const actionsHtml = renderToStaticMarkup(
      <SectionActions filter={emptyFilter} />
    )
    expect(actionsHtml).toContain("grid-cols-[minmax(0,1fr)]")
    expect(actionsHtml).not.toContain('data-slot="card"')

    const formsHtml = renderToStaticMarkup(
      <SectionForms filter={emptyFilter} />
    )
    expect(formsHtml).toContain("grid-cols-[minmax(0,1fr)]")
    expect(formsHtml).not.toContain('data-slot="card"')

    const navHtml = renderToStaticMarkup(
      <SidebarProvider>
        <SectionNavigation
          filter={emptyFilter}
          sidebarVariant="sidebar"
          onSidebarVariantChange={() => undefined}
          sidebarCollapsible="icon"
          onSidebarCollapsibleChange={() => undefined}
        />
      </SidebarProvider>
    )
    expect(navHtml).toContain('data-testid="section-nav-app-sidebar"')
    expect(navHtml).toContain('data-testid="section-nav-shell-badge"')
    expect(navHtml).toContain('data-testid="section-nav-toggle-app-shell"')
    expect(navHtml).toContain('aria-label="Host shell variant"')
    expect(navHtml).toContain('aria-label="Collapse mode (⌘B)"')
    expect(navHtml).not.toContain('data-slot="toggle-group"')
    expect(navHtml).toContain("Toggle Page App Shell (⌘B)")
    expect(navHtml).not.toContain('data-slot="card"')

    const dataHtml = renderToStaticMarkup(<SectionData filter={emptyFilter} />)
    const tablePanelTag = dataHtml.match(
      /<div[^>]*data-testid="playground-panel-table"[^>]*>/
    )
    expect(tablePanelTag).not.toBeNull()
    expect(tablePanelTag?.[0]).toContain('data-frame="panel"')
    expect(tablePanelTag?.[0]).toContain('data-size="default"')
    expect(tablePanelTag?.[0]).not.toContain("data-ui-framing=")
    expect(dataHtml).toContain('data-frame-part="header"')
    expect(dataHtml).toContain('data-frame-part="body"')
    expect(dataHtml).not.toContain('data-frame-part="surface"')
    expect(dataHtml).toContain('data-slot="card"')
    expect(dataHtml).toContain("grid-cols-[minmax(0,1fr)]")

    const overlaysHtml = renderToStaticMarkup(
      <SectionOverlays filter={emptyFilter} />
    )
    expect(overlaysHtml).toContain("grid-cols-[minmax(0,1fr)]")
    expect(overlaysHtml).not.toContain('data-slot="card"')

    const mediaHtml = renderToStaticMarkup(
      <SectionMedia filter={emptyFilter} direction="ltr" />
    )
    const itemsPanelTag = mediaHtml.match(
      /<div[^>]*data-testid="playground-panel-items"[^>]*>/
    )
    expect(itemsPanelTag).not.toBeNull()
    expect(itemsPanelTag?.[0]).toContain('data-frame="panel"')
    expect(itemsPanelTag?.[0]).toContain('data-size="default"')
    expect(itemsPanelTag?.[0]).not.toContain("data-ui-framing=")
    expect(mediaHtml).toContain('data-frame-part="header"')
    expect(mediaHtml).toContain('data-frame-part="body"')
    expect(mediaHtml).not.toContain('data-slot="card"')
    expect(mediaHtml).not.toContain('data-frame-part="surface"')
    expect(mediaHtml).toContain('data-testid="playground-item-body-demo"')
    expect(mediaHtml).toContain('data-frame-part="item-body"')
    expect(mediaHtml).toContain("grid-cols-[minmax(0,1fr)]")

    const nestedSlotsHtml = renderToStaticMarkup(
      <AdaptivePanelSlots
        composition={FRAMING_PRESET_RECIPES.nested}
        header={<PanelHeader>H</PanelHeader>}
        body={<PanelBody>B</PanelBody>}
        footer={<PanelFooter>F</PanelFooter>}
      />
    )
    expect(nestedSlotsHtml).toContain('data-frame-part="surface"')

    const segmentedSlotsHtml = renderToStaticMarkup(
      <AdaptivePanelSlots
        composition={FRAMING_PRESET_RECIPES.segmented}
        header={<PanelHeader>H</PanelHeader>}
        body={<PanelBody>B</PanelBody>}
        footer={<PanelFooter>F</PanelFooter>}
      />
    )
    expect(segmentedSlotsHtml).not.toContain('data-frame-part="surface"')
    expect(segmentedSlotsHtml).toContain('data-frame-part="header"')
    expect(segmentedSlotsHtml).toContain('data-frame-part="body"')

    expect(
      resolveEffectivePanelFraming(FRAMING_PRESET_RECIPES.nested, "global")
    ).toBeUndefined()
    expect(
      resolveEffectivePanelFraming(FRAMING_PRESET_RECIPES.nested, undefined)
    ).toEqual(FRAMING_PRESET_RECIPES.nested)
    expect(resolveEffectivePanelFraming("global", "segmented")).toEqual(
      FRAMING_PRESET_RECIPES.segmented
    )

    const scopesHtml = renderToStaticMarkup(<SectionScopes />)
    expect(scopesHtml).toContain('data-testid="playground-sidebar-self-scope"')
    expect(scopesHtml).toContain('data-testid="playground-item-self-scope"')

    const feedbackHtml = renderToStaticMarkup(
      <SectionFeedback filter={emptyFilter} />
    )
    expect(feedbackHtml).toContain("grid-cols-[minmax(0,1fr)]")
    expect(feedbackHtml).not.toContain('data-slot="card"')

    // PlaygroundSection renders dumb <Section> + <Container> with header and ruled footer.
    const sectionHtml = renderToStaticMarkup(
      <PlaygroundSection
        id="sec-container-demo"
        title="Container Demo"
        description="Dumb section + container wrapper"
        showFooter
        footerNote="Container note"
      >
        <div data-testid="container-body-child">Inside container</div>
      </PlaygroundSection>
    )
    expect(sectionHtml).toContain('data-section=""')
    expect(sectionHtml).toContain('data-container=""')
    expect(sectionHtml).toContain('data-section-space="default"')
    expect(sectionHtml).toContain(
      'aria-labelledby="sec-container-demo-heading"'
    )
    expect(sectionHtml).toContain('data-section-part="header"')
    expect(sectionHtml).toContain('data-testid="container-body-child"')
    expect(sectionHtml).toContain('data-footer-ruled=""')
    expect(sectionHtml).toContain("rules: rows cols · edges: all")
  })

  it("keeps all architecture lab runtime modules free of themercn imports and legacy data-mode attributes", () => {
    const playgroundDir = dirname(fileURLToPath(import.meta.url))
    const webDir = join(playgroundDir, "../..")
    const files = [
      "lib/live-theme-attrs.ts",
      "lib/architecture-catalog.ts",
      "components/playground/section-hero.tsx",
      "components/playground/section-layers.tsx",
      "components/playground/section-scopes.tsx",
      "components/playground/live-theme-island.tsx",
      "components/playground/escape-hatches-card.tsx",
    ] as const

    for (const relPath of files) {
      const source = readFileSync(join(webDir, relPath), "utf8")
      expect(source, `${relPath} must not import themercn`).not.toMatch(
        /from\s+["']themercn/
      )
      expect(
        source,
        `${relPath} must not dynamically import themercn`
      ).not.toMatch(/import\(\s*["']themercn/)
      expect(source, `${relPath} must not emit data-mode=`).not.toContain(
        "data-mode="
      )
    }
  })
})
