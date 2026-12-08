"use client"

// The sidebar Themer layouts that sit on the Host app's real page, Overlay
// and Push: the sidebar docked on the configured physical edge, the page
// usable beside it (ADR 0001: it renders beside the Host tree and never wraps
// it). Push adds its page inset (push-layout.tsx); this file holds everything
// they share.
//
// Contract:
// - The container covers only the sidebar's width (it shrinks to the
//   sidebar's gap), so clicks and scrolling reach the page beside it.
// - No Preview, no SidebarInset, no page pause or scroll lock.
// - Its header is the sidebar's: collapse toggle, inspector toggle, layout
//   switcher, Close. The actions Workspace shows above its preview
//   (undo/redo, mode, Code, …) sit at the foot of the expanded sidebar. The
//   collapsed rail hides that footer, so its header adds a "More actions"
//   menu with the same actions (ThemerActionsMenu). A dialog opened from it
//   belongs to ThemerUI, so it stays open when the sidebar expands and the
//   menu unmounts.
// - The inspector works on the real page (PageInspector).
// - Like Workspace, it must not clip overflow: popups position against the
//   viewport.

import {
  SidebarFooter,
  SidebarTrigger,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import { ActionBar } from "../../action-bar"
import { DropdownMenuSeparator } from "@workspace/ui/components/dropdown-menu"
import {
  ThemerActionsMenu,
  ThemerHistoryMenuGroup,
  ThemerMenuActions,
} from "../../actions/themer-actions"
import { ThemerSidebar } from "../../themer-sidebar"
import { getOppositeSidebarSide } from "../../../config/settings"
import { useThemerSetting } from "../../../hooks/use-themer-settings"
import type { ThemerSidebarSide } from "../../../types"
import { LayoutSwitcher } from "../layout-switcher"
import { PageInspector, PageInspectorToggle } from "../page-inspector"
import { ThemerSidebarProvider } from "../themer-sidebar-provider"
import type { ThemerLayoutProps } from "./types"

export function OverlayLayout(props: ThemerLayoutProps) {
  return <InPlaceSidebarLayout layout="overlay" {...props} />
}

export function InPlaceSidebarLayout({
  layout,
  onClose,
  zIndex,
}: ThemerLayoutProps & { layout: "overlay" | "push" }) {
  const sidebarSide = useThemerSetting("sidebarSide")

  return (
    <div
      data-themer-ui
      data-themer-layout={layout}
      data-sidebar-side={sidebarSide}
      data-testid="themer-ui"
      className={
        sidebarSide === "right"
          ? "fixed inset-y-0 right-0"
          : "fixed inset-y-0 left-0"
      }
      style={{ zIndex }}
    >
      <PageInspector />
      <ThemerSidebarProvider isolate className="min-h-0 w-auto">
        <ThemerSidebar
          side={sidebarSide}
          onClose={onClose}
          headerActions={
            <>
              <SidebarTrigger />
              <PageInspectorToggle
                tooltipSide={sidebarSide === "right" ? "left" : undefined}
              />
              <LayoutSwitcher />
              <CollapsedRailActions side={sidebarSide} />
            </>
          }
          footer={
            <SidebarFooter className="border-t group-data-[collapsible=icon]:hidden">
              <ActionBar variant="stacked" />
            </SidebarFooter>
          }
        />
      </ThemerSidebarProvider>
    </div>
  )
}

/**
 * The footer's actions as a menu, only on the collapsed rail (the footer is
 * hidden there); it opens inward beside the rail.
 */
function CollapsedRailActions({ side }: { side: ThemerSidebarSide }) {
  const { state } = useSidebar()
  if (state !== "collapsed") return null
  return (
    <ThemerActionsMenu side={getOppositeSidebarSide(side)} align="start">
      <ThemerHistoryMenuGroup />
      <DropdownMenuSeparator />
      <ThemerMenuActions />
    </ThemerActionsMenu>
  )
}
