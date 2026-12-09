"use client"

// The editor sidebar's expanded body (ThemerSidebar renders it while the
// SidebarProvider is open): the preset select, then PanelTabs + compact
// FamilyOverrideFooter inside a relative viewport over which the Contextual
// Drawer slides smoothly without widening the 320 px (`20rem`) sidebar.

import { SidebarGroup } from "@workspace/ui/components/sidebar"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { PresetSelect } from "../actions/preset-select"
import {
  ContextualFamilyDrawer,
  FamilyOverrideFooter,
} from "../panels/family-override-drawer"
import { PanelTabs } from "./panel-tabs"

export function ExpandedContent() {
  const isDrawerOpen = useThemerUIStore(
    (state) => state.activeFamilyDrawer !== null || state.familyBrowserOpen
  )

  return (
    <>
      {/* Preset selector: min-h-12 matches the h-12 action bar beside it at full
          scope (exact 48px bottom-border alignment) and expands cleanly when the
          26px partial-scope strip is active. */}
      <SidebarGroup className="min-h-12 shrink-0 justify-center border-b p-0">
        <div className="flex items-center px-2">
          <PresetSelect />
        </div>
      </SidebarGroup>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          inert={isDrawerOpen}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <PanelTabs
            className="flex-1"
            listClassName="p-2 pb-0"
            contentClassName="overflow-y-auto px-2 pt-4 pb-4"
          />
          <FamilyOverrideFooter />
        </div>
        <ContextualFamilyDrawer />
      </div>
    </>
  )
}
