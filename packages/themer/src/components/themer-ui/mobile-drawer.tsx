"use client"

// The editor on a phone-sized viewport: a resizable bottom drawer with snap
// points, a swipe handle, header actions, the preset select, and the same
// PanelTabs as the desktop sidebar. ThemerUI renders it
// instead of the desktop layout when useIsMobileDrawer() is true; there is no
// preview pane here.
//
// Contract:
// - Kept mounted by ThemerUI on mobile with controlled `open` so Base UI's
//   exit transition runs on close (swipe down, close button, Escape, or
//   backdrop press) and the snap point resets to mid once closed.
// - Header actions live inside DrawerContent, so closed mobile page loads add
//   no store subscriptions.
// - Snap points shift the popup downward via `--drawer-snap-point-offset`
//   (registered non-inheriting on DrawerPrimitive.Popup). Matching bottom
//   padding on DrawerContent keeps the scrollable panel body inside the
//   visible viewport at every snap point.
// - The header is `select-none` so dragging does not highlight the title text.

import * as React from "react"
import { X } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@workspace/ui/components/drawer"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { PresetSelect } from "../actions/preset-select"
import {
  ActiveSimulatorsChip,
  GuardrailsStatusPill,
  ThemerActionButton,
  ThemerActionsMenu,
  ThemerMenuActions,
} from "../actions/themer-actions"
import { PanelTabs } from "../sidebar/panel-tabs"
import {
  ContextualFamilyDrawer,
  FamilyOverrideFooter,
} from "../panels/family-override-drawer"
import { ModeToggle } from "../ui/mode-toggle"

type DrawerSnapPoint = NonNullable<
  React.ComponentProps<typeof Drawer>["snapPoints"]
>[number]

/** Peek, mid (default) and expanded heights as viewport fractions. */
const DEFAULT_MOBILE_DRAWER_SNAP_POINT: DrawerSnapPoint = 0.72
const MOBILE_DRAWER_SNAP_POINTS: DrawerSnapPoint[] = [
  0.4,
  DEFAULT_MOBILE_DRAWER_SNAP_POINT,
  1,
]

interface MobileDrawerProps {
  open: boolean
  onClose: () => void
}

/**
 * Controlled bottom drawer for mobile viewports. Stays mounted while closed so
 * Base UI plays the slide-out transition before unmounting the portal content.
 */
export function MobileDrawer({ open, onClose }: MobileDrawerProps) {
  const [snapPoint, setSnapPoint] = React.useState<DrawerSnapPoint | null>(
    DEFAULT_MOBILE_DRAWER_SNAP_POINT
  )
  const mobileDrawerModal = usePreferencesStore(
    (state) => state.mobileDrawerModal
  )
  const hasOpenDialog = useThemerUIStore((state) => state.dialog !== null)
  const isFamilyDrawerOpen = useThemerUIStore(
    (state) => state.activeFamilyDrawer !== null || state.familyBrowserOpen
  )

  return (
    <Drawer
      // Defer Base UI's modal inertness while a sibling action dialog (such as
      // Settings) is open on top of the drawer, so switching to Modal inside
      // Settings never marks the open dialog inert.
      modal={mobileDrawerModal && !hasOpenDialog}
      // In non-modal mode (and while a sibling action dialog like Settings is
      // open), outside clicks or focus moves must interact with the page or
      // dialog without dismissing the drawer.
      disablePointerDismissal={!mobileDrawerModal || hasOpenDialog}
      open={open}
      onOpenChange={(nextOpen, eventDetails) => {
        if (!nextOpen) {
          if (hasOpenDialog && eventDetails.reason === "escape-key") return
          onClose()
        }
      }}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) setSnapPoint(DEFAULT_MOBILE_DRAWER_SNAP_POINT)
      }}
      showSwipeHandle
      snapPoints={MOBILE_DRAWER_SNAP_POINTS}
      snapPoint={snapPoint}
      onSnapPointChange={setSnapPoint}
    >
      <DrawerContent
        data-themer-surface=""
        data-ui-isolate=""
        className="max-h-[90dvh] pb-[max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))] data-ending-style:pb-0 data-starting-style:pb-0"
      >
        <MobileDrawerHeader />
        <div className="shrink-0 border-b px-4 py-2" data-base-ui-swipe-ignore>
          <PresetSelect />
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div
            inert={isFamilyDrawerOpen}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <PanelTabs
              className="min-h-0 flex-1"
              listClassName="shrink-0 px-4 pt-3 pb-2"
              contentClassName="overflow-y-auto overscroll-contain px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
            />
            <FamilyOverrideFooter />
          </div>
          <ContextualFamilyDrawer />
        </div>
      </DrawerContent>
    </Drawer>
  )
}

/** Header rendered inside DrawerContent so store subscriptions mount only while open. */
function MobileDrawerHeader() {
  return (
    <DrawerHeader className="flex-row items-center justify-between gap-2 border-b px-4 py-2.5 select-none group-data-[swipe-axis=y]/drawer-popup:text-left md:gap-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <DrawerTitle>Themer</DrawerTitle>
        <div className="flex items-center gap-1" data-base-ui-swipe-ignore>
          <GuardrailsStatusPill variant="compact" />
          <ActiveSimulatorsChip />
        </div>
      </div>
      <div className="flex items-center gap-0.5" data-base-ui-swipe-ignore>
        <ThemerActionButton id="undo" />
        <ThemerActionButton id="redo" />
        <ModeToggle data-testid="themer-mode-toggle" />
        <ThemerActionButton id="settings" />
        <ThemerActionsMenu>
          <ThemerMenuActions />
        </ThemerActionsMenu>
        <DrawerClose
          render={
            <Button variant="ghost" size="icon" aria-label="Close Themer" />
          }
        >
          <X />
        </DrawerClose>
      </div>
    </DrawerHeader>
  )
}
