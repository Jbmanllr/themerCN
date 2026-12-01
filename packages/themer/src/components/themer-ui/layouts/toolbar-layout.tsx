"use client"

// Toolbar: the Themer layout with no sidebar. Every control sits in a bar
// centred at the top or bottom (`toolbarPosition`) of the Host app's real page
// (ADR 0001: it renders beside the Host tree and never wraps it).
//
// Contract:
// - Every control of the sidebar layouts is reachable: the panel groups,
//   the preset picker, undo/redo, mode and Close in the bar; the rest of the
//   ActionBar, the Theme override and the layout switcher in its overflow
//   menu.
// - Clicking outside, Escape, its trigger or another group's trigger closes a
//   panel popup; interacting with nested popups keeps it open. Opening one
//   makes its panel the active panel (kept across a layout switch).
// - The bar is a region labelled "Themer toolbar", not a role="toolbar": it
//   has no arrow-key navigation, so it must not announce any.
// - The inspector works on the real page (PageInspector, mounted beside the
//   bar so its card is not read as part of it); its toggle sits in the bar's
//   ButtonGroup, beside undo/redo.
// - No Preview, no page pause, no scroll lock. Nested popups portal after
//   the panel popup, into the same layer, so they paint above it.

import * as React from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { X } from "lucide-react"
import { ButtonGroup } from "@workspace/ui/components/button-group"
import {
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { Separator } from "@workspace/ui/components/separator"
import { PopoverTrigger } from "@workspace/ui/components/popover"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import {
  useThemerLayout,
  useToolbarPosition,
} from "../../../hooks/use-themer-layout"
import { cn } from "@workspace/ui/lib/utils"
import { useColorFocusStore } from "../../../stores/color-focus-store"
import { PresetSelect } from "../../actions/preset-select"
import {
  ThemerActionButton,
  ThemerActionsMenu,
  ThemerMenuActions,
} from "../../actions/themer-actions"
import { LayoutRadioGroup } from "../layout-switcher"
import { PageInspector, PageInspectorToggle } from "../page-inspector"
import { THEMER_LAYOUTS } from "../../../config/themer-layouts"
import { PanelPopover, usePanelPopovers } from "../../sidebar/panel-popover"
import { ActionButton } from "../../ui/action-button"
import { ModeToggle } from "../../ui/mode-toggle"
import { PANELS, type Panel } from "../../sidebar/panels-config"
import type { ThemerLayoutProps } from "./types"

export function ToolbarLayout({ onClose, zIndex }: ThemerLayoutProps) {
  const toolbarPosition = useToolbarPosition()
  const popupSide = toolbarPosition === "bottom" ? "top" : "bottom"

  return (
    // The root holds the layer. The inspector's card sits beside the bar, so
    // it is never read as part of it.
    <div
      data-themer-ui
      data-themer-layout="toolbar"
      data-toolbar-position={toolbarPosition}
      data-testid="themer-ui"
      className="relative"
      style={{ zIndex }}
    >
      <PageInspector />
      <div
        role="region"
        aria-label="Themer toolbar"
        className={cn(
          "fixed inset-x-0 mx-auto flex w-fit max-w-[calc(100vw-1rem)] items-center gap-1 overflow-x-auto rounded-4xl border bg-background p-1 shadow-lg md:gap-2 md:p-1.5",
          toolbarPosition === "bottom" ? "bottom-3" : "top-3"
        )}
      >
        <PanelGroups popupSide={popupSide} />

        <Separator orientation="vertical" className="h-6.5 shrink-0" />

        <div className="w-44 shrink-0 sm:w-52 md:w-64">
          <PresetSelect side={popupSide} />
        </div>

        <Separator orientation="vertical" className="h-6.5 shrink-0" />

        <ButtonGroup aria-label="Themer actions" className="shrink-0">
          <ThemerActionButton id="undo" />
          <ThemerActionButton id="redo" />
          <PageInspectorToggle size="default" />
          <ModeToggle data-testid="themer-mode-toggle" />
          <ActionButton label="Close Themer" onClick={onClose}>
            <X />
          </ActionButton>
        </ButtonGroup>

        {/* The rest of the actions, the Theme override and the layouts. */}
        <div className="shrink-0">
          <ThemerActionsMenu side={popupSide}>
            <ThemerMenuActions />
            <DropdownMenuSeparator />
            <LayoutSubmenu />
          </ThemerActionsMenu>
        </div>
      </div>
    </div>
  )
}

/** The layouts, as a submenu of the Toolbar's "More actions" menu. */
function LayoutSubmenu() {
  const layout = THEMER_LAYOUTS[useThemerLayout()]
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <layout.icon />
        Themer layout: {layout.label}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <LayoutRadioGroup />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

function createPanelPopoverHandles(): Record<
  Panel,
  PopoverPrimitive.Handle<unknown>
> {
  return Object.fromEntries(
    PANELS.map((panel) => [panel.id, PopoverPrimitive.createHandle()])
  ) as Record<Panel, PopoverPrimitive.Handle<unknown>>
}

/**
 * Colors, Typography, Other: popover triggers drawn as a ToggleGroup, the
 * pressed item being the open popup (sidebar/panel-popover.tsx). A colour
 * focus jump (`focusRequest`, hooks/use-color-focus.ts) opens Colors so the
 * picker can mount.
 */
function PanelGroups({ popupSide }: { popupSide: "top" | "bottom" }) {
  const [panelPopovers] = React.useState(createPanelPopoverHandles)
  const { openPanel, setOpenPanel, popoverProps } = usePanelPopovers()

  React.useEffect(() => {
    if (useColorFocusStore.getState().focusRequest) setOpenPanel("colors")
    return useColorFocusStore.subscribe((state) => {
      if (state.focusRequest) setOpenPanel("colors")
    })
  }, [setOpenPanel])

  return (
    <>
      <ToggleGroup
        value={openPanel ? [openPanel] : []}
        aria-label="Panels"
        className="shrink-0"
      >
        {PANELS.map((panel) => (
          <PopoverTrigger
            key={panel.id}
            handle={panelPopovers[panel.id]}
            render={
              <ToggleGroupItem value={panel.id} aria-label={panel.label} />
            }
          >
            <panel.icon aria-hidden />
            <span className="hidden md:inline">{panel.label}</span>
          </PopoverTrigger>
        ))}
      </ToggleGroup>
      {/* The popups sit outside the ToggleGroup: a portal keeps React
          context, and a Toggle in a panel (the Sidebar sync) would join the
          group. The triggers reach them through their handles. */}
      {PANELS.map((panel) => (
        <PanelPopover
          key={panel.id}
          panel={panel.id}
          side={popupSide}
          handle={panelPopovers[panel.id]}
          data-testid={`themer-toolbar-panel-${panel.id}`}
          {...popoverProps(panel.id)}
        />
      ))}
    </>
  )
}
