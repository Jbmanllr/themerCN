"use client"

// A panel (Colors, Framing, Finish & Depth, Type & Motion) in a popup: how the
// Toolbar's panel groups and the collapsed sidebar rail show a panel without
// the expanded sidebar.
//
// Contract:
// - One panel popup at a time; opening one makes its panel the active panel
//   (kept across a layout switch and an expand).
// - Standard Base UI Popover dismissal: clicking outside, Escape, its trigger
//   or another panel's trigger closes it, while interacting with nested
//   portalled popups (colour palette, font picker, selects) keeps it open.
// - Contextual Drawer Family Overrides swap `PopoverContent` in-place
//   (`← Back`) — ZERO nested popovers, strictly preserving
//   `PortalContainerContext` and ESLint placement-only positioner rules.
// - Its body scrolls inside the room Base UI leaves it (--available-height).

import * as React from "react"
import { Popover, PopoverContent } from "@workspace/ui/components/popover"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import {
  FamilyBrowserView,
  FamilyOverrideFooter,
  FamilyOverrideView,
} from "../panels/family-override-drawer"
import { PANEL_BY_ID, type Panel } from "./panels-config"

/** Which panel popup is open, and the props that open and close each one. */
export function usePanelPopovers() {
  const setActivePanel = useThemerUIStore((state) => state.setActivePanel)
  const closeFamilyDrawer = useThemerUIStore((state) => state.closeFamilyDrawer)
  const [openPanel, setOpenPanel] = React.useState<Panel | null>(null)

  const popoverProps = (panel: Panel) => ({
    open: openPanel === panel,
    onOpenChange: (open: boolean) => {
      if (open) {
        if (openPanel !== panel) closeFamilyDrawer()
        setActivePanel(panel)
        setOpenPanel(panel)
      } else if (openPanel === panel) {
        closeFamilyDrawer()
        setOpenPanel(null)
      }
    },
  })

  return { openPanel, setOpenPanel, popoverProps }
}

type PanelPopoverProps = React.ComponentProps<typeof Popover> & {
  panel: Panel
  /** The trigger, when it sits inside the Popover (no detached handle). */
  trigger?: React.ReactNode
  side?: React.ComponentProps<typeof PopoverContent>["side"]
  align?: React.ComponentProps<typeof PopoverContent>["align"]
  "data-testid"?: string
}

export function PanelPopover({
  panel,
  trigger,
  side,
  align,
  "data-testid": testId,
  ...props
}: PanelPopoverProps) {
  const PanelComponent = PANEL_BY_ID[panel].Component
  const activeFamily = useThemerUIStore((state) => state.activeFamilyDrawer)
  const browserOpen = useThemerUIStore((state) => state.familyBrowserOpen)
  const closeFamilyDrawer = useThemerUIStore((state) => state.closeFamilyDrawer)
  const openFamilyBrowser = useThemerUIStore((state) => state.openFamilyBrowser)
  const closeFamilyBrowser = useThemerUIStore(
    (state) => state.closeFamilyBrowser
  )

  const showingFamilySubView = activeFamily !== null || browserOpen

  return (
    <Popover {...props}>
      {trigger}
      <PopoverContent
        data-testid={testId}
        side={side}
        align={align}
        className="max-h-[calc(100dvh-5rem)] w-md max-w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0"
      >
        {/* Native scrolling in a host running Lenis (see useLenisPause). */}
        {showingFamilySubView ? (
          <div
            data-testid="themer-popover-family-container"
            data-lenis-prevent
            className="flex max-h-[min(calc(100dvh-5.75rem),calc(var(--available-height,100dvh)-0.75rem))] flex-col overflow-hidden"
          >
            {activeFamily ? (
              <FamilyOverrideView
                family={activeFamily}
                backLabel="Back"
                onBack={closeFamilyDrawer}
                onBrowseAll={openFamilyBrowser}
              />
            ) : (
              <FamilyBrowserView backLabel="Back" onBack={closeFamilyBrowser} />
            )}
          </div>
        ) : (
          <>
            <ScrollArea
              data-lenis-prevent
              className="*:data-[slot=scroll-area-viewport]:max-h-[min(calc(100dvh-7.75rem),calc(var(--available-height,100dvh)-2.75rem))]"
            >
              <div className="p-4">
                <PanelComponent />
              </div>
            </ScrollArea>
            <FamilyOverrideFooter />
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}
