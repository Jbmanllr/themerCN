"use client"

import {
  BellIcon,
  CompassIcon,
  FormInputIcon,
  GalleryHorizontalEndIcon,
  LayersIcon,
  LayoutGridIcon,
  MoonIcon,
  PanelTopIcon,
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

import { LiveThemeIsland } from "@/components/playground/live-theme-island"
import { SectionActions } from "@/components/playground/section-actions"
import { SectionAi } from "@/components/playground/section-ai"
import { SectionData } from "@/components/playground/section-data"
import { SectionForms } from "@/components/playground/section-forms"
import { SectionFraming } from "@/components/playground/section-framing"
import {
  SectionFeedback,
  SectionMedia,
} from "@/components/playground/section-media-feedback"
import { SectionNavigation } from "@/components/playground/section-navigation"
import { SectionOverlays } from "@/components/playground/section-overlays"
import { AppSidebar } from "@/components/primitives/app-sidebar"
import {
  filterPlaygroundCatalog,
  isShellSidebarVariant,
  playgroundSections,
  type PlaygroundFilterResult,
  type PlaygroundSectionId,
  type PlaygroundSectionMeta,
  type ShellSidebarCollapsible,
  type ShellSidebarVariant,
} from "@/lib/design-system"
import { Badge } from "@workspace/ui/components/badge"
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

const SECTION_ICONS: Record<PlaygroundSectionId, ComponentType> = {
  "sec-framing": LayersIcon,
  "sec-ai": SparklesIcon,
  "sec-actions": SlidersHorizontalIcon,
  "sec-forms": FormInputIcon,
  "sec-nav": CompassIcon,
  "sec-data": TableIcon,
  "sec-overlays": PanelTopIcon,
  "sec-media": GalleryHorizontalEndIcon,
  "sec-feedback": BellIcon,
}

function SectionHeading({ section }: { section: PlaygroundSectionMeta }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
      <div className="flex flex-col gap-1">
        <span className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
          {section.eyebrow}
        </span>
        <h2 className="font-heading text-xl font-medium tracking-tight">
          {section.title}
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {section.description}
        </p>
      </div>
      <Badge variant="outline">
        <span className="tabular-nums">{section.count}</span> components
      </Badge>
    </div>
  )
}

export type PlaygroundNavigationTarget =
  PlaygroundSectionId | "live-theme-island"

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
  if (targetId === "live-theme-island") return true
  return !filter.matchedSectionIds.has(targetId)
}

/**
 * Navigates reliably to any Playground section or Live Theme Island from
 * sidebar links, topbar quick links, or the Command Palette: clears an active
 * component filter when the destination is unmounted, updates `activeSection`,
 * dismisses the mobile sidebar Sheet, and scrolls the mounted target into view.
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
  setActiveSection: (sectionId: PlaygroundSectionId) => void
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
  activeSection: PlaygroundSectionId
  setActiveSection: (next: PlaygroundSectionId) => void
  filter: PlaygroundFilterResult
}) {
  const { setOpenMobile } = useSidebar()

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

  const renderSectionBody = (id: PlaygroundSectionId) => {
    switch (id) {
      case "sec-framing":
        return <SectionFraming filter={filter} />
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

  return (
    <>
      {/* Consuming AppSidebar adapter follows live html[data-ui-shell]
          and opts in to physical Themer Push offsets automatically. */}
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
                render={<a href="#sec-framing" />}
                onClick={(event) => handleNavigate("sec-framing", event)}
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary font-mono text-xs font-semibold text-sidebar-primary-foreground">
                  tC
                </div>
                <div className="flex min-w-0 flex-col text-start leading-tight">
                  <span className="truncate font-heading text-sm font-semibold">
                    themerCN
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    Curated Canvas · 62/62
                  </span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>

          <div className="px-1 group-data-[collapsible=icon]:hidden">
            <div className="relative flex items-center">
              <SidebarInput
                aria-label="Filter components"
                placeholder="Filter 62 components…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query.length > 0 && (
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Clear component filter"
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
            <SidebarGroupLabel>9 Showcase Sections</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {playgroundSections.map((section) => {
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
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </AppSidebar>

      <SidebarInset id="main" className="min-w-0">
        <header
          data-testid="playground-topbar"
          className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-xs"
        >
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-4" />
            <nav
              aria-label="Quick section links"
              className="hidden items-center gap-3 text-sm sm:flex"
            >
              <a
                href="#sec-forms"
                onClick={(event) => handleNavigate("sec-forms", event)}
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                Forms
              </a>
              <a
                href="#sec-ai"
                onClick={(event) => handleNavigate("sec-ai", event)}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                AI Workspace
              </a>
              <a
                href="#sec-overlays"
                onClick={(event) => handleNavigate("sec-overlays", event)}
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                Overlays
              </a>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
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
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-12 px-4 py-8 sm:px-6 lg:px-8">
          <section
            aria-labelledby="playground-hero-title"
            className="flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
                  All-in-One Curated Canvas · Clean Flagship Default
                </span>
                <h1
                  id="playground-hero-title"
                  className="font-heading text-3xl font-medium tracking-tight text-balance sm:text-4xl"
                >
                  Curated Canvas Playground
                </h1>
                <p className="max-w-3xl text-sm text-muted-foreground sm:text-base">
                  Boots on built-in Clean tokens and{" "}
                  <code className="font-mono">&lt;= 19 data-ui-*</code>{" "}
                  attributes. Inspect all 62 visual vendored components, all 8
                  Container Framings, 7 Local Primitives, Family &amp; Component
                  Overrides, and live App Shell chrome on one continuous canvas.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge>
                  <LayoutGridIcon data-icon="inline-start" />
                  62 / 62 visual
                </Badge>
                <Badge variant="secondary">
                  direction ({direction.toUpperCase()})
                </Badge>
                <Badge variant="outline">7 Local Primitives</Badge>
              </div>
            </div>

            {filter.isFiltering && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-muted px-4 py-2 text-xs">
                <span>
                  Showing{" "}
                  <strong className="tabular-nums">{filter.matchCount}</strong>{" "}
                  matching components for{" "}
                  <code className="font-mono">{filter.query}</code>
                </span>
                <Button size="xs" variant="ghost" onClick={() => setQuery("")}>
                  Clear filter
                </Button>
              </div>
            )}

            {!filter.isFiltering && <LiveThemeIsland />}
          </section>

          {filter.isFiltering && filter.matchCount === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchIcon />
                </EmptyMedia>
                <EmptyTitle>No components match &quot;{query}&quot;</EmptyTitle>
                <EmptyDescription>
                  Try searching by component slug (e.g. code-block, drawer,
                  slider) or family (e.g. fields, overlays, conversation).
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
          ) : (
            playgroundSections.map((section) => {
              if (
                filter.isFiltering &&
                !filter.matchedSectionIds.has(section.id)
              ) {
                return null
              }
              return (
                <section
                  key={section.id}
                  id={section.id}
                  aria-label={section.title}
                  className="flex scroll-mt-20 flex-col gap-5"
                >
                  <SectionHeading section={section} />
                  {renderSectionBody(section.id)}
                </section>
              )
            })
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
    useState<ShellSidebarCollapsible>("icon")
  const [direction, setDirection] = useState<"ltr" | "rtl">("ltr")
  const [query, setQuery] = useState("")
  const [activeSection, setActiveSection] =
    useState<PlaygroundSectionId>("sec-framing")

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

        <SidebarProvider>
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
        </SidebarProvider>
      </div>
    </DirectionProvider>
  )
}
