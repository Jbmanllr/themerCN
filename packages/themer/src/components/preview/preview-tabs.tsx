"use client"

// The editor's preview area: a data-driven tab list (built-in tabs from
// ./builtin-tabs plus the host's `ThemerConfig.previewTabs`), the inspector
// and the fullscreen controls.
//
// - The selected tab is persisted; an unknown id (removed host tab, old
//   build) shows the first tab, derived in render.
// - Only the active tab mounts. PreviewTabs subscribes to no theme state:
//   each tab subscribes to what it needs (the palette to styles, Live to the
//   whole theme it injects), so an edit does not re-render the demos.
// - Host tabs render inside `previewWrapper` so they get the host's providers
//   (the editor is portaled outside the host tree).
// - Inspector: its session rules (mode, pick, Ctrl+I) live in
//   useInspectorSession (./inspector/use-inspector-session.ts); this entry
//   point passes the active tab as its surface and renders the toggle and
//   overlay. A cross-origin Live frame makes it unavailable.
// - Fullscreen: this area goes `fixed` over the editor; WorkspaceLayout unmounts
//   the sidebar and header. The light/dark toggle (ModeToggle) shows here
//   meanwhile, since the action bar is covered.
//
// See: packages/themer/ARCHITECTURE.md (Preview System)

import * as React from "react"
import { Maximize, Minimize, MoreVertical } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { ScrollArea, ScrollBar } from "@workspace/ui/components/scroll-area"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Spinner } from "@workspace/ui/components/spinner"
import { Tabs, TabsContent, TabsList } from "@workspace/ui/components/tabs"
import { PortalContainerContext } from "@workspace/ui/lib/portal-container"
import { cn } from "@workspace/ui/lib/utils"
import { focusColor } from "../../hooks/use-color-focus"
import { useHostDirection } from "../../hooks/html-attribute-observer"
import { useThemerContext } from "../../hooks/use-themer-context"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemerConfig } from "../../types"
import { getA11ySimulatorAttributeProps } from "../../utils/a11y-simulators"
import { usePreviewPortalContainer } from "../themer-scope"
import { ActionButton } from "../ui/action-button"
import { ModeToggle } from "../ui/mode-toggle"
import { BUILTIN_TABS } from "./builtin-tabs"
import {
  InspectorOverlay,
  InspectorToggle,
  useInspectorSession,
} from "./inspector"
import {
  mergePreviewTabs,
  resolveActiveTabId,
  type PreviewTabDefinition,
} from "./preview-tab-registry"
import TabsTriggerPill from "./theme-preview/tabs-trigger-pill"

export function PreviewTabs() {
  const { previewTabs, previewWrapper } = useThemerContext().config
  const previewTab = usePreferencesStore((state) => state.previewTab)
  const tabs = React.useMemo(
    () => mergePreviewTabs(BUILTIN_TABS, previewTabs),
    [previewTabs]
  )
  const activeTabId = resolveActiveTabId(tabs, previewTab)
  const activeTab = tabs.find((tab) => tab.id === activeTabId)
  const setPreviewTab = usePreferencesStore((state) => state.setPreviewTab)
  const isFullscreen = useThemerUIStore((state) => state.fullscreenPreview)
  const toggleFullscreen = useThemerUIStore((state) => state.toggleFullscreen)
  const a11ySimulators = useThemerUIStore((state) => state.a11ySimulators)
  const previewSimProps = getA11ySimulatorAttributeProps(a11ySimulators)

  const hostRef = React.useRef<HTMLDivElement>(null)
  const containerRef = React.useRef<HTMLElement>(null)

  const {
    state: inspector,
    active: inspectorMode,
    toggle: toggleInspector,
    available: inspectorAvailable,
  } = useInspectorSession({
    frame: activeTab?.frame === true,
    bindingKey: activeTabId,
    hostRef,
    containerRef,
  })

  const handleTabChange = React.useCallback(
    (value: unknown) => {
      if (typeof value === "string") setPreviewTab(value)
    },
    [setPreviewTab]
  )

  return (
    /* Wrapper: no data-lenis-prevent here; the scroller inside carries it. */
    <div className="relative min-h-0 flex-1">
      <div
        data-testid="themer-preview-scroll"
        className={cn(
          "absolute inset-0 overflow-y-auto",
          activeTab?.bare ? "px-2 pt-2 pb-6" : "px-6 pt-2 pb-6"
        )}
        data-lenis-prevent
      >
        <Tabs
          value={activeTabId}
          onValueChange={handleTabChange}
          data-testid="themer-preview"
          data-fullscreen={isFullscreen ? "" : undefined}
          className={cn(
            "flex h-[calc(100vh-8rem)] min-h-[680px] flex-col overflow-hidden",
            isFullscreen && "fixed inset-0 z-50 h-auto min-h-0 bg-background"
          )}
        >
          <div
            data-themer-surface=""
            data-ui-isolate=""
            className="mt-2 mb-1 flex w-full items-center justify-between gap-2 overflow-x-auto rounded-lg bg-background px-4 py-1"
          >
            <PreviewTabList
              tabs={tabs}
              activeTabId={activeTabId}
              onTabChange={handleTabChange}
            />

            <div className="flex shrink-0 items-center gap-1">
              {isFullscreen && <ModeToggle size="icon-sm" />}
              <InspectorToggle
                pressed={inspectorMode && inspectorAvailable}
                available={inspectorAvailable}
                blockedReason="Pages from another origin cannot be inspected"
                onToggle={toggleInspector}
                data-testid="themer-preview-inspector"
              />
              <ActionButton
                label={isFullscreen ? "Exit full screen" : "Full screen"}
                shortcut={isFullscreen ? "esc" : undefined}
                size="icon-sm"
                onClick={toggleFullscreen}
                data-testid="themer-preview-fullscreen"
              >
                {isFullscreen ? <Minimize /> : <Maximize />}
              </ActionButton>
            </div>
          </div>

          <section
            ref={containerRef}
            className={cn(
              "relative size-full min-h-0 overflow-hidden",
              activeTab?.bare ? "p-0" : "p-4 pt-1"
            )}
          >
            <div
              ref={hostRef}
              data-themer-preview-canvas=""
              {...previewSimProps}
              className={cn(
                "relative isolate size-full min-h-0 overflow-hidden",
                !activeTab?.bare && "rounded-lg"
              )}
            >
              {tabs.map((tab) => (
                <TabsContent
                  key={tab.id}
                  value={tab.id}
                  className="m-0 size-full"
                >
                  {tab.id === activeTabId ? (
                    <PreviewTabBody tab={tab} wrapper={previewWrapper} />
                  ) : null}
                </TabsContent>
              ))}
            </div>
            <InspectorOverlay state={inspector} onFocusColor={focusColor} />
          </section>
        </Tabs>
      </div>
    </div>
  )
}

function PreviewLoadingSkeleton() {
  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="flex flex-1 flex-col opacity-50">
        <Skeleton className="w-full flex-1" />
      </div>

      <div className="absolute inset-0 flex items-center justify-center text-foreground/50">
        <Spinner className="size-6" />
      </div>
    </div>
  )
}

function HostPreviewTabBody({
  component: Component,
  wrapper: Wrapper,
}: {
  component: React.ComponentType
  wrapper: ThemerConfig["previewWrapper"]
}) {
  const hostDirection = useHostDirection()
  // A host tab is styled by the Host's CSS alone: `[data-themer-host]` is the
  // lower boundary of the Themer's @scope (themer-scope.tsx). It takes the
  // Host page's direction back from the Themer root's `dir="ltr"`.
  return (
    <div
      data-themer-host=""
      dir={hostDirection}
      style={{ display: "contents" }}
    >
      {Wrapper ? (
        <Wrapper>
          <Component />
        </Wrapper>
      ) : (
        <Component />
      )}
    </div>
  )
}

/**
 * One tab's content: Suspense for lazy tabs, the scroll mode, and the host
 * wrapper for host tabs. Memoised so PreviewTabs re-renders (inspector,
 * focus store) do not re-render the demo.
 */
const PreviewTabBody = React.memo(function PreviewTabBody({
  tab,
  wrapper,
}: {
  tab: PreviewTabDefinition
  wrapper: ThemerConfig["previewWrapper"]
}) {
  const previewPortalContainer = usePreviewPortalContainer()
  const Component = tab.component
  const content =
    tab.source === "host" ? (
      <HostPreviewTabBody component={Component} wrapper={wrapper} />
    ) : (
      <Component />
    )

  const body = (
    <div className="@container size-full">
      <React.Suspense fallback={<PreviewLoadingSkeleton />}>
        {tab.scroll === "none" ? (
          content
        ) : (
          <ScrollArea className="size-full">
            {content}
            {tab.scroll === "xy" && <ScrollBar orientation="horizontal" />}
          </ScrollArea>
        )}
      </React.Suspense>
    </div>
  )

  // Frame tabs (LivePreview) render their preview in an iframe while their URL
  // bar is a Themer UI surface whose tooltips belong in [data-themer-portals].
  return !tab.frame && previewPortalContainer ? (
    <PortalContainerContext value={previewPortalContainer}>
      {body}
    </PortalContainerContext>
  ) : (
    body
  )
})

function PreviewTabList({
  tabs,
  activeTabId,
  onTabChange,
}: {
  tabs: readonly PreviewTabDefinition[]
  activeTabId: string
  onTabChange: (value: string) => void
}) {
  const menuTabs = tabs.filter((tab) => tab.inMenu)
  const activeMenuTab = menuTabs.find((tab) => tab.id === activeTabId)

  // The menu sits beside the tablist, not in it: a tablist may only own tabs,
  // and its arrow-key handling would otherwise catch the menu's keys.
  return (
    <div className="flex items-center gap-1">
      <TabsList
        data-testid="themer-preview-tabs"
        className="inline-flex w-fit items-center justify-center rounded-full bg-background px-0 text-muted-foreground"
      >
        {tabs
          .filter((tab) => !tab.inMenu)
          .map((tab) => (
            <TabsTriggerPill
              key={tab.id}
              data-testid={`themer-preview-tab-${tab.id}`}
              value={tab.id}
            >
              {tab.label}
            </TabsTriggerPill>
          ))}
      </TabsList>
      {menuTabs.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={
                  activeMenuTab
                    ? `More previews, ${activeMenuTab.label} shown`
                    : "More previews"
                }
              >
                <MoreVertical />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            {menuTabs.map((tab) => (
              <DropdownMenuItem
                key={tab.id}
                data-testid={`themer-preview-tab-${tab.id}`}
                onClick={() => onTabChange(tab.id)}
              >
                {tab.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
