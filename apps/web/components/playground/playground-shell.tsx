"use client"

import {
  BellIcon,
  CompassIcon,
  FormInputIcon,
  GalleryHorizontalEndIcon,
  LayersIcon,
  LayoutGridIcon,
  MoonIcon,
  PaintbrushIcon,
  PanelTopIcon,
  ScanEyeIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TableIcon,
  XIcon,
} from "lucide-react"
import {
  useCallback,
  useEffect,
  useState,
  type ComponentType,
  type MouseEvent,
} from "react"

import {
  CanvasLayoutProvider,
  useCanvasLayout,
} from "@/components/playground/canvas-layout-context"
import { CanvasStudioBar } from "@/components/playground/canvas-studio-bar"
import { PlaygroundSection } from "@/components/playground/playground-section"
import { SectionActions } from "@/components/playground/section-actions"
import { SectionAi } from "@/components/playground/section-ai"
import { SectionData } from "@/components/playground/section-data"
import { SectionForms } from "@/components/playground/section-forms"
import { SectionFraming } from "@/components/playground/section-framing"
import { SectionHero } from "@/components/playground/section-hero"
import { SectionLayers } from "@/components/playground/section-layers"
import { SectionLayoutAtlas } from "@/components/playground/section-layout-atlas"
import {
  SectionFeedback,
  SectionMedia,
} from "@/components/playground/section-media-feedback"
import { SectionNavigation } from "@/components/playground/section-navigation"
import { SectionOverlays } from "@/components/playground/section-overlays"
import { SectionScopes } from "@/components/playground/section-scopes"
import { AppSidebar } from "@/components/primitives/app-sidebar"
import {
  Page,
  Section,
  SectionAction,
  SectionBreak,
  SectionDescription,
  SectionEyebrow,
  SectionHeader,
  SectionTitle,
  type SectionTone,
} from "@/components/primitives/section"
import { pageGuideToProps } from "@/lib/canvas-layout"
import {
  ARCHITECTURE_SECTIONS,
  filterPlaygroundCatalog,
  isShellSidebarVariant,
  playgroundSections,
  type ArchitectureSectionId,
  type PlaygroundFilterResult,
  type PlaygroundSectionId,
  type PlaygroundSectionMeta,
  type ShellSidebarCollapsible,
  type ShellSidebarVariant,
} from "@/lib/design-system"
import { toggleMountedThemer } from "@/lib/live-theme-attrs"
import { Button } from "@workspace/ui/components/button"
import { DirectionProvider } from "@workspace/ui/components/direction"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import { Separator } from "@workspace/ui/components/separator"
import {
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import { Toaster } from "@workspace/ui/components/toast"
import { Toggle } from "@workspace/ui/components/toggle"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"

const ARCHITECTURE_ICONS: Record<ArchitectureSectionId, ComponentType> = {
  overview: CompassIcon,
  "sec-layout-atlas": LayoutGridIcon,
  "sec-layers": LayersIcon,
  "sec-scopes": ScanEyeIcon,
}

const SECTION_ICONS: Record<PlaygroundSectionId, ComponentType> = {
  "sec-framing": LayoutGridIcon,
  "sec-ai": SparklesIcon,
  "sec-actions": SlidersHorizontalIcon,
  "sec-forms": FormInputIcon,
  "sec-nav": CompassIcon,
  "sec-data": TableIcon,
  "sec-overlays": PanelTopIcon,
  "sec-media": GalleryHorizontalEndIcon,
  "sec-feedback": BellIcon,
}

type ShowcaseSectionId = Exclude<PlaygroundSectionId, "sec-framing">

const SHOWCASE_SECTION_TONES: Record<ShowcaseSectionId, SectionTone> = {
  "sec-ai": "muted",
  "sec-actions": "default",
  "sec-forms": "muted",
  "sec-nav": "default",
  "sec-data": "muted",
  "sec-overlays": "default",
  "sec-media": "muted",
  "sec-feedback": "default",
}

export type PlaygroundActiveSectionId =
  ArchitectureSectionId | PlaygroundSectionId

export type PlaygroundNavigationTarget =
  PlaygroundActiveSectionId | "live-theme-island"

/**
 * Syncs the Playground RTL toggle onto `document.documentElement` so portalled
 * overlays (`document.body`) and `themercn`'s `useHostDirection()` observe RTL,
 * restoring the previous `dir` attribute cleanly when returning to LTR or unmounting.
 */
export function syncDocumentDirection(
  direction: "ltr" | "rtl",
  root: Pick<
    Element,
    "getAttribute" | "setAttribute" | "removeAttribute"
  > = document.documentElement
): (() => void) | undefined {
  if (direction !== "rtl") return undefined
  const previousDir = root.getAttribute("dir")
  root.setAttribute("dir", "rtl")
  return () => {
    if (previousDir === null) {
      root.removeAttribute("dir")
    } else {
      root.setAttribute("dir", previousDir)
    }
  }
}

export function isTargetFilteredOut(
  targetId: PlaygroundNavigationTarget,
  filter: PlaygroundFilterResult
): boolean {
  if (!filter.isFiltering) return false
  if (
    targetId === "live-theme-island" ||
    targetId === "overview" ||
    targetId === "sec-framing" ||
    targetId === "sec-layout-atlas" ||
    targetId === "sec-layers" ||
    targetId === "sec-scopes"
  ) {
    return true
  }
  return !filter.matchedSectionIds.has(targetId)
}

/**
 * Navigates reliably to any Playground architecture section, component section,
 * or Live Theme Island from sidebar links, topbar quick links, or the Command
 * Palette: clears an active component filter when the destination is unmounted,
 * updates `activeSection`, dismisses the mobile sidebar Sheet, and scrolls the
 * mounted target into view.
 */
export function navigateToPlaygroundTarget({
  targetId,
  filter,
  clearFilter,
  setActiveSection,
  closeMobileSidebar,
}: {
  targetId: PlaygroundNavigationTarget
  filter: PlaygroundFilterResult
  clearFilter: () => void
  setActiveSection: (sectionId: PlaygroundActiveSectionId) => void
  closeMobileSidebar: () => void
}): boolean {
  const filteredOut = isTargetFilteredOut(targetId, filter)
  if (filteredOut) {
    clearFilter()
  }
  if (targetId !== "live-theme-island") {
    setActiveSection(targetId)
  }
  closeMobileSidebar()

  const scrollToDestination = () => {
    if (typeof document === "undefined") return
    document
      .getElementById(targetId)
      ?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  if (filteredOut && typeof requestAnimationFrame === "function") {
    requestAnimationFrame(scrollToDestination)
  } else {
    scrollToDestination()
  }
  return filteredOut
}

function PlaygroundWorkspace({
  sidebarVariant,
  setSidebarVariant,
  sidebarCollapsible,
  setSidebarCollapsible,
  direction,
  setDirection,
  query,
  setQuery,
  activeSection,
  setActiveSection,
  filter,
}: {
  sidebarVariant: ShellSidebarVariant
  setSidebarVariant: (next: ShellSidebarVariant) => void
  sidebarCollapsible: ShellSidebarCollapsible
  setSidebarCollapsible: (next: ShellSidebarCollapsible) => void
  direction: "ltr" | "rtl"
  setDirection: (next: "ltr" | "rtl") => void
  query: string
  setQuery: (next: string) => void
  activeSection: PlaygroundActiveSectionId
  setActiveSection: (next: PlaygroundActiveSectionId) => void
  filter: PlaygroundFilterResult
}) {
  const { setOpenMobile } = useSidebar()
  const { railGuide, railMarks, railWidth } = useCanvasLayout()
  const pageGuide = pageGuideToProps(railGuide)
  const railInsetClass = pageGuide.rails ? "px-5 sm:px-6" : undefined

  const handleNavigate = useCallback(
    (
      targetId: PlaygroundNavigationTarget,
      event?: Pick<MouseEvent<HTMLElement>, "preventDefault">
    ) => {
      if (event && isTargetFilteredOut(targetId, filter)) {
        event.preventDefault()
      }
      navigateToPlaygroundTarget({
        targetId,
        filter,
        clearFilter: () => setQuery(""),
        setActiveSection,
        closeMobileSidebar: () => setOpenMobile(false),
      })
    },
    [filter, setActiveSection, setOpenMobile, setQuery]
  )

  const framingSection = playgroundSections.find(
    (section) => section.id === "sec-framing"
  )
  const componentSections = playgroundSections.filter(
    (section): section is PlaygroundSectionMeta & { id: ShowcaseSectionId } =>
      section.id !== "sec-framing"
  )

  const renderSectionBody = (id: ShowcaseSectionId) => {
    switch (id) {
      case "sec-ai":
        return <SectionAi filter={filter} />
      case "sec-actions":
        return <SectionActions filter={filter} />
      case "sec-forms":
        return <SectionForms filter={filter} />
      case "sec-nav":
        return (
          <SectionNavigation
            filter={filter}
            sidebarVariant={sidebarVariant}
            onSidebarVariantChange={setSidebarVariant}
            sidebarCollapsible={sidebarCollapsible}
            onSidebarCollapsibleChange={setSidebarCollapsible}
          />
        )
      case "sec-data":
        return <SectionData filter={filter} />
      case "sec-overlays":
        return <SectionOverlays filter={filter} onNavigate={handleNavigate} />
      case "sec-media":
        return <SectionMedia filter={filter} direction={direction} />
      case "sec-feedback":
        return <SectionFeedback filter={filter} />
      default: {
        const _exhaustive: never = id
        return _exhaustive
      }
    }
  }

  const renderShowcaseSection = (
    section: PlaygroundSectionMeta & { id: ShowcaseSectionId },
    eyebrowPrefix: string
  ) => (
    <PlaygroundSection
      key={section.id}
      id={section.id}
      eyebrow={`${eyebrowPrefix} · ${section.eyebrow}`}
      title={section.title}
      description={section.description}
      badge={`${section.count} components`}
      tone={SHOWCASE_SECTION_TONES[section.id]}
    >
      {renderSectionBody(section.id)}
    </PlaygroundSection>
  )

  return (
    <>
      {/* Consuming AppSidebar adapter starts collapsed off-canvas so `/` opens
          edge-to-edge full screen while remaining available on demand (Ctrl/Cmd+B). */}
      <AppSidebar
        variant={sidebarVariant}
        collapsible={sidebarCollapsible}
        side={direction === "rtl" ? "right" : "left"}
      >
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                render={<a href="#overview" />}
                onClick={(event) => handleNavigate("overview", event)}
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary font-mono text-xs font-semibold text-sidebar-primary-foreground">
                  tC
                </div>
                <div className="flex min-w-0 flex-col text-start leading-tight">
                  <span className="truncate font-heading text-sm font-semibold">
                    themerCN
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    Theme Engine · 62 UI
                  </span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>

          <div className="px-1 group-data-[collapsible=icon]:hidden">
            <div className="relative flex items-center">
              <SidebarInput
                aria-label="Filter components in sidebar"
                placeholder="Filter 62 components…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query.length > 0 && (
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Clear sidebar component filter"
                  onClick={() => setQuery("")}
                  className="absolute end-1"
                >
                  <XIcon />
                </Button>
              )}
            </div>
          </div>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Architecture</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {ARCHITECTURE_SECTIONS.map((section) => {
                  const Icon = ARCHITECTURE_ICONS[section.id]
                  return (
                    <SidebarMenuItem key={section.id}>
                      <SidebarMenuButton
                        tooltip={section.shortLabel}
                        isActive={
                          !filter.isFiltering && activeSection === section.id
                        }
                        render={<a href={`#${section.id}`} />}
                        onClick={(event) => handleNavigate(section.id, event)}
                      >
                        <Icon />
                        <span
                          className={
                            filter.isFiltering
                              ? "text-muted-foreground"
                              : undefined
                          }
                        >
                          {section.shortLabel}
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
                {framingSection && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      tooltip={framingSection.shortLabel}
                      isActive={activeSection === framingSection.id}
                      render={<a href={`#${framingSection.id}`} />}
                      onClick={(event) =>
                        handleNavigate(framingSection.id, event)
                      }
                    >
                      <LayoutGridIcon />
                      <span
                        className={
                          filter.isFiltering &&
                          !filter.matchedSectionIds.has(framingSection.id)
                            ? "text-muted-foreground"
                            : undefined
                        }
                      >
                        {framingSection.shortLabel}
                      </span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge>{framingSection.count}</SidebarMenuBadge>
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>Component Showcase</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {componentSections.map((section) => {
                  const Icon = SECTION_ICONS[section.id]
                  const dimmed =
                    filter.isFiltering &&
                    !filter.matchedSectionIds.has(section.id)
                  return (
                    <SidebarMenuItem key={section.id}>
                      <SidebarMenuButton
                        tooltip={section.shortLabel}
                        isActive={activeSection === section.id}
                        render={<a href={`#${section.id}`} />}
                        onClick={(event) => handleNavigate(section.id, event)}
                      >
                        <Icon />
                        <span
                          className={
                            dimmed ? "text-muted-foreground" : undefined
                          }
                        >
                          {section.shortLabel}
                        </span>
                      </SidebarMenuButton>
                      <SidebarMenuBadge>{section.count}</SidebarMenuBadge>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip="Live Theme Island"
                render={<a href="#live-theme-island" />}
                onClick={(event) => handleNavigate("live-theme-island", event)}
              >
                <MoonIcon />
                <span>Live Theme Island</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip="Open Theme Editor"
                onClick={() => toggleMountedThemer()}
              >
                <PaintbrushIcon />
                <span>Open Theme Editor</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </AppSidebar>

      <SidebarInset id="main" className="min-w-0">
        <header
          data-testid="playground-topbar"
          className="@container/topbar sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-xs sm:px-6"
        >
          <div className="flex min-w-0 items-center gap-2.5 overflow-hidden">
            <SidebarTrigger />
            <a
              href="#overview"
              onClick={(event) => handleNavigate("overview", event)}
              className="flex shrink-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary font-mono text-xs font-semibold text-primary-foreground">
                tC
              </span>
              <span className="font-heading text-sm font-semibold tracking-tight text-foreground">
                themerCN
              </span>
            </a>
            <Separator
              orientation="vertical"
              className="hidden h-4 shrink-0 self-center @[62rem]/topbar:block"
            />
            <nav
              aria-label="Quick section links"
              className="hidden min-w-0 items-center gap-3 overflow-hidden text-sm whitespace-nowrap @[62rem]/topbar:flex"
            >
              <a
                href="#sec-framing"
                onClick={(event) => handleNavigate("sec-framing", event)}
                className="hidden shrink-0 text-muted-foreground transition-colors hover:text-foreground @[78rem]/topbar:inline"
              >
                Framing
              </a>
              <a
                href="#sec-layout-atlas"
                onClick={(event) => handleNavigate("sec-layout-atlas", event)}
                className="hidden shrink-0 text-muted-foreground transition-colors hover:text-foreground @[78rem]/topbar:inline"
              >
                Sections &amp; Grids
              </a>
              <a
                href="#sec-layers"
                onClick={(event) => handleNavigate("sec-layers", event)}
                className="hidden shrink-0 text-muted-foreground transition-colors hover:text-foreground @[78rem]/topbar:inline"
              >
                Layers
              </a>
              <a
                href="#sec-scopes"
                onClick={(event) => handleNavigate("sec-scopes", event)}
                className="hidden shrink-0 text-muted-foreground transition-colors hover:text-foreground @[78rem]/topbar:inline"
              >
                Scopes
              </a>
              <a
                href="#sec-forms"
                onClick={(event) => handleNavigate("sec-forms", event)}
                className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
              >
                Forms
              </a>
              <a
                href="#sec-ai"
                onClick={(event) => handleNavigate("sec-ai", event)}
                className="shrink-0 font-medium text-primary underline-offset-4 hover:underline"
              >
                AI Workspace
              </a>
              <a
                href="#sec-overlays"
                onClick={(event) => handleNavigate("sec-overlays", event)}
                className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
              >
                Overlays
              </a>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <InputGroup className="hidden w-44 sm:flex @[78rem]/topbar:w-56">
              <InputGroupAddon align="inline-start">
                <SearchIcon aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                aria-label="Filter components"
                placeholder="Filter 62 components…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query.length > 0 && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Clear component filter"
                    onClick={() => setQuery("")}
                  >
                    <XIcon />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            <div className="hidden lg:block">
              <ToggleGroup
                variant="outline"
                size="sm"
                spacing={0}
                value={[sidebarVariant]}
                onValueChange={(next) => {
                  const picked = next[0]
                  if (isShellSidebarVariant(picked)) {
                    setSidebarVariant(picked)
                  }
                }}
                aria-label="Sidebar variant"
              >
                <ToggleGroupItem value="sidebar">Sidebar</ToggleGroupItem>
                <ToggleGroupItem value="floating">Floating</ToggleGroupItem>
                <ToggleGroupItem value="inset">Inset</ToggleGroupItem>
              </ToggleGroup>
            </div>

            <Toggle
              size="sm"
              variant="outline"
              pressed={direction === "rtl"}
              onPressedChange={(pressed) =>
                setDirection(pressed ? "rtl" : "ltr")
              }
            >
              <span className="sr-only">Text direction: </span>
              {direction.toUpperCase()}
            </Toggle>

            <Button
              type="button"
              size="sm"
              data-testid="topbar-open-themer"
              onClick={() => toggleMountedThemer()}
            >
              <SlidersHorizontalIcon data-icon="inline-start" />
              Theme Editor
            </Button>
          </div>
        </header>

        <div
          data-testid="playground-canvas"
          className="flex min-w-0 flex-1 flex-col"
        >
          {!filter.isFiltering && (
            <Page
              data-testid="playground-page"
              rails={pageGuide.rails}
              breaks={pageGuide.breaks}
              marks={railMarks}
              width={railWidth}
            >
              <SectionHero
                direction={direction}
                sidebarVariant={sidebarVariant}
                onNavigate={handleNavigate}
              />

              <CanvasStudioBar />

              <SectionFraming filter={filter} />

              <SectionLayoutAtlas />

              <PlaygroundSection
                id="sec-layers"
                eyebrow="Architecture 05 · Layers & Cascade"
                title="Layers, Domains & CSS Cascade"
                description="Explore how five independent Theme domains, live document Design Axes, and seven CSS layers coordinate untouched components."
                badge="3 Layers · 5 Domains"
                tone="default"
              >
                <SectionLayers />
              </PlaygroundSection>

              <SectionScopes />

              <SectionBreak
                variant="hatched"
                size="default"
                data-testid="playground-showcase-break"
              />

              <Section
                as="section"
                tone="inverted"
                space="sm"
                marks="crosshair"
                aria-label="Component Showcase"
                data-testid="component-showcase-divider"
              >
                <SectionHeader className={railInsetClass}>
                  <SectionEyebrow>Component Catalog</SectionEyebrow>
                  <SectionTitle as="h2">Component Showcase</SectionTitle>
                  <SectionDescription>
                    Every untouched shadcn/ui component grouped by role and
                    styled live by the active Theme, with Meso Panels and Cards
                    living inside editorial page bands.
                  </SectionDescription>
                  <SectionAction>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-current/25 px-3 py-1 font-mono text-xs">
                      <span className="tabular-nums">62</span> components · 10
                      Local Primitives
                    </span>
                  </SectionAction>
                </SectionHeader>
              </Section>

              {componentSections.map((section, index) =>
                renderShowcaseSection(
                  section,
                  `Catalog ${String(index + 1).padStart(2, "0")}`
                )
              )}
            </Page>
          )}

          {filter.isFiltering && (
            <Page
              data-testid="playground-page"
              rails={pageGuide.rails}
              breaks={pageGuide.breaks}
              marks={railMarks}
              width={railWidth}
            >
              <Section as="section" space="sm" tone="muted">
                <div
                  className={
                    railInsetClass
                      ? `flex flex-wrap items-center justify-between gap-2 text-xs ${railInsetClass}`
                      : "flex flex-wrap items-center justify-between gap-2 text-xs"
                  }
                >
                  <span>
                    Showing{" "}
                    <strong className="tabular-nums">
                      {filter.matchCount}
                    </strong>{" "}
                    matching components for{" "}
                    <code className="font-mono">{filter.query}</code>
                  </span>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setQuery("")}
                  >
                    Clear filter
                  </Button>
                </div>
              </Section>

              {filter.matchCount === 0 ? (
                <Section as="section" space="default">
                  <div className={railInsetClass}>
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <SearchIcon />
                        </EmptyMedia>
                        <EmptyTitle>
                          No components match &quot;{query}&quot;
                        </EmptyTitle>
                        <EmptyDescription>
                          Try searching by component slug (e.g. code-block,
                          drawer, slider) or family (e.g. fields, overlays,
                          conversation).
                        </EmptyDescription>
                      </EmptyHeader>
                      <EmptyContent>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setQuery("")}
                        >
                          Reset filter
                        </Button>
                      </EmptyContent>
                    </Empty>
                  </div>
                </Section>
              ) : (
                <>
                  {framingSection &&
                    filter.matchedSectionIds.has(framingSection.id) && (
                      <SectionFraming filter={filter} />
                    )}

                  {componentSections
                    .filter((section) =>
                      filter.matchedSectionIds.has(section.id)
                    )
                    .map((section, index) =>
                      renderShowcaseSection(
                        section,
                        `Catalog ${String(index + 1).padStart(2, "0")}`
                      )
                    )}
                </>
              )}
            </Page>
          )}
        </div>
      </SidebarInset>
    </>
  )
}

export function CuratedPlayground() {
  const [sidebarVariant, setSidebarVariant] =
    useState<ShellSidebarVariant>("sidebar")
  const [sidebarCollapsible, setSidebarCollapsible] =
    useState<ShellSidebarCollapsible>("offcanvas")
  const [direction, setDirection] = useState<"ltr" | "rtl">("ltr")
  const [query, setQuery] = useState("")
  const [activeSection, setActiveSection] =
    useState<PlaygroundActiveSectionId>("overview")

  useEffect(() => syncDocumentDirection(direction), [direction])

  const filter = filterPlaygroundCatalog(query)

  return (
    <DirectionProvider direction={direction}>
      <div
        dir={direction === "rtl" ? "rtl" : undefined}
        data-playground-dir={direction}
        className="min-h-svh w-full"
      >
        <Toaster />
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-[calc(var(--themer-inset-left,0px)+--spacing(2))]"
        >
          Skip to content
        </a>

        <SidebarProvider defaultOpen={false}>
          <CanvasLayoutProvider>
            <PlaygroundWorkspace
              sidebarVariant={sidebarVariant}
              setSidebarVariant={setSidebarVariant}
              sidebarCollapsible={sidebarCollapsible}
              setSidebarCollapsible={setSidebarCollapsible}
              direction={direction}
              setDirection={setDirection}
              query={query}
              setQuery={setQuery}
              activeSection={activeSection}
              setActiveSection={setActiveSection}
              filter={filter}
            />
          </CanvasLayoutProvider>
        </SidebarProvider>
      </div>
    </DirectionProvider>
  )
}
