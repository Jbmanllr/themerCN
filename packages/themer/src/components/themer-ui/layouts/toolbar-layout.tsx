"use client"

// Toolbar: the Themer layout with no sidebar. Every control sits in a bar
// centred at the top or bottom (`toolbarPosition`) of the Host app's real page
// (ADR 0001: it renders beside the Host tree and never wraps it).
//
// Contract:
// - Every control of the sidebar layouts is reachable: the 4 panel groups
//   (Colors, Framing, Finish, Type), the preset picker, compact Guardrails
//   pill + active OS-simulator chip, undo/redo, mode and Close in the bar;
//   Component Families, the rest of the ActionBar, Theme override and the
//   layout switcher in its overflow menu.
// - Inline Component Family chips inside an open PanelPopover swap
//   PopoverContent in-place (`← Back`, zero nested popovers).
// - Clicking outside, Escape, its trigger or another group's trigger closes a
//   panel popup; interacting with nested portalled popups keeps it open.
// - The bar is a region labelled "Themer toolbar", not a role="toolbar".

import * as React from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { Layers, X } from "lucide-react"
import { ButtonGroup } from "@workspace/ui/components/button-group"
import {
  DropdownMenuGroup,
  DropdownMenuItem,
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
import { FAMILY_DEFAULT_PANEL } from "../../../config/themer-panels"
import { THEMER_LAYOUTS } from "../../../config/themer-layouts"
import {
  useColorFocusRequest,
  useFamilyFocusRequest,
} from "../../../hooks/use-color-focus"
import { useThemerSetting } from "../../../hooks/use-themer-settings"
import { useThemerUIStore } from "../../../stores/themer-ui-store"
import { cn } from "@workspace/ui/lib/utils"
import { PresetSelect } from "../../actions/preset-select"
import {
  ActiveSimulatorsChip,
  GuardrailsStatusPill,
  ThemerActionButton,
  ThemerActionsMenu,
  ThemerMenuActions,
} from "../../actions/themer-actions"
import { LayoutRadioGroup } from "../layout-switcher"
import { PageInspector, PageInspectorToggle } from "../page-inspector"
import { PanelPopover, usePanelPopovers } from "../../sidebar/panel-popover"
import { ActionButton } from "../../ui/action-button"
import { ModeToggle } from "../../ui/mode-toggle"
import { PANELS, type Panel } from "../../sidebar/panels-config"
import type { ThemerLayoutProps } from "./types"

function createPanelPopoverHandles(): Record<
  Panel,
  PopoverPrimitive.Handle<unknown>
> {
  return Object.fromEntries(
    PANELS.map((panel) => [panel.id, PopoverPrimitive.createHandle()])
  ) as Record<Panel, PopoverPrimitive.Handle<unknown>>
}

export function ToolbarLayout({ onClose, zIndex }: ThemerLayoutProps) {
  const toolbarPosition = useThemerSetting("toolbarPosition")
  const popupSide = toolbarPosition === "bottom" ? "top" : "bottom"
  const [panelPopovers] = React.useState(createPanelPopoverHandles)
  const { openPanel, setOpenPanel, popoverProps } = usePanelPopovers()

  useColorFocusRequest(() => setOpenPanel("colors"))
  useFamilyFocusRequest((family) => setOpenPanel(FAMILY_DEFAULT_PANEL[family]))

  const handleOpenFamilyBrowser = React.useCallback(() => {
    const targetPanel = openPanel ?? useThemerUIStore.getState().activePanel
    useThemerUIStore.getState().openFamilyBrowser()
    setOpenPanel(targetPanel)
  }, [openPanel, setOpenPanel])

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
        data-themer-surface=""
        data-ui-isolate=""
        className={cn(
          "fixed inset-x-0 mx-auto flex w-fit max-w-[calc(100vw-1rem)] items-center gap-1 overflow-x-auto rounded-4xl border bg-background p-1 shadow-lg md:gap-2 md:p-1.5",
          toolbarPosition === "bottom" ? "bottom-3" : "top-3"
        )}
      >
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
              <span className="hidden md:inline">{panel.compactLabel}</span>
            </PopoverTrigger>
          ))}
        </ToggleGroup>

        <Separator orientation="vertical" className="h-6.5 shrink-0" />

        <div className="w-40 shrink-0 sm:w-48 md:w-56">
          <PresetSelect side={popupSide} />
        </div>

        <Separator orientation="vertical" className="h-6.5 shrink-0" />

        <div className="flex shrink-0 items-center gap-1">
          <GuardrailsStatusPill variant="compact" />
          <ActiveSimulatorsChip />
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
          <ThemerActionsMenu side={popupSide}>
            <DropdownMenuGroup>
              <DropdownMenuItem
                data-testid="themer-toolbar-families-item"
                onClick={handleOpenFamilyBrowser}
              >
                <Layers />
                Component Families…
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <ThemerMenuActions />
            <DropdownMenuSeparator />
            <LayoutSubmenu />
          </ThemerActionsMenu>
        </ButtonGroup>
      </div>

      {/* The popups sit outside the ToggleGroup: a portal keeps React context,
          and a Toggle inside a panel would join the group. The triggers reach
          them through their handles. */}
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
    </div>
  )
}

function LayoutSubmenu() {
  const layout = THEMER_LAYOUTS[useThemerSetting("layout")]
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
