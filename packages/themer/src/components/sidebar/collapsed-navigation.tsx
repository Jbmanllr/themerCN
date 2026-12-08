"use client"

// The editor sidebar's icon-only state (ThemerSidebar renders it while the
// SidebarProvider is collapsed): one button per panel in PANELS, the same set
// PanelTabs shows when the sidebar is expanded, plus a Guardrails shield icon
// button in the rail footer. Each panel button opens its panel in a popup
// beside the rail (./panel-popover.tsx), where inline Component Family chips
// swap in-place (`← Back`, zero nested popovers) while keeping the rail
// collapsed.
//
// Contract: every panel button keeps its `aria-label`; the tooltip is not an
// accessible name (pinned by themer-layout.test.tsx).

import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "@workspace/ui/components/sidebar"
import { PopoverTrigger } from "@workspace/ui/components/popover"
import { getOppositeSidebarSide } from "../../config/settings"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemerSidebarSide } from "../../types"
import { GuardrailsStatusPill } from "../actions/themer-actions"
import { PanelPopover, usePanelPopovers } from "./panel-popover"
import { PANELS } from "./panels-config"

export function CollapsedNavigation({
  side = "left",
}: {
  side?: ThemerSidebarSide
}) {
  const activePanel = useThemerUIStore((state) => state.activePanel)
  const { openPanel, popoverProps } = usePanelPopovers()
  const popupSide = getOppositeSidebarSide(side)

  return (
    <div className="flex flex-1 flex-col justify-between">
      <SidebarGroup>
        <SidebarMenu>
          {PANELS.map((panel) => (
            <SidebarMenuItem key={panel.id}>
              <PanelPopover
                panel={panel.id}
                side={popupSide}
                align="start"
                data-testid={`themer-rail-panel-${panel.id}`}
                {...popoverProps(panel.id)}
                trigger={
                  <PopoverTrigger
                    render={
                      <SidebarMenuButton
                        isActive={
                          openPanel
                            ? openPanel === panel.id
                            : activePanel === panel.id
                        }
                        aria-label={panel.label}
                        tooltip={{ children: panel.label, side: popupSide }}
                      />
                    }
                  >
                    <panel.icon className="size-4" />
                  </PopoverTrigger>
                }
              />
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroup>

      <div className="flex flex-col items-center border-t py-2">
        <GuardrailsStatusPill variant="icon" tooltipSide={popupSide} />
      </div>
    </div>
  )
}
