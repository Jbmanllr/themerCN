"use client"

// The editor on a phone-sized viewport: a resizable bottom drawer with snap
// points, a swipe handle, header actions, the preset select, and the same
// panel tabs as the desktop sidebar (MobilePanelContent). ThemerUI renders it
// instead of the desktop layout when useIsMobile() is true; there is no
// preview pane here.
//
// Contract:
// - Open for as long as it is mounted: ThemerUI renders it only while the
//   Themer UI is open, and calls `onClose` whenever the drawer asks to close
//   (swipe down, close button, Escape, or backdrop press).
// - Snap points shift the popup downward via `--drawer-snap-point-offset`
//   (registered non-inheriting on DrawerPrimitive.Popup). Matching bottom
//   padding on DrawerContent keeps the scrollable panel body inside the
//   visible viewport at every snap point.
// - The header and title are `select-none` so dragging does not highlight text.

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
import { PresetSelect } from "../actions/preset-select"
import {
  ThemerActionButton,
  ThemerActionsMenu,
  ThemerMenuActions,
  useThemerActions,
} from "../actions/themer-actions"
import { ModeToggle } from "../ui/mode-toggle"
import { MobilePanelContent } from "./mobile-panel-content"

type DrawerSnapPoint = NonNullable<
  React.ComponentProps<typeof Drawer>["snapPoints"]
>[number]

/** Peek, mid (default) and expanded heights as viewport fractions. */
const MOBILE_DRAWER_SNAP_POINTS: DrawerSnapPoint[] = [0.4, 0.72, 1]
const DEFAULT_MOBILE_DRAWER_SNAP_POINT: DrawerSnapPoint = 0.72

interface MobileDrawerProps {
  onClose: () => void
}

/**
 * Open for as long as it is mounted: ThemerUI renders it only while the
 * Themer UI is open. Calls `onClose` whenever the drawer asks to close.
 */
export function MobileDrawer({ onClose }: MobileDrawerProps) {
  const { actions } = useThemerActions()

  return (
    <Drawer
      open
      onOpenChange={(open) => !open && onClose()}
      showSwipeHandle
      snapPoints={MOBILE_DRAWER_SNAP_POINTS}
      defaultSnapPoint={DEFAULT_MOBILE_DRAWER_SNAP_POINT}
    >
      <DrawerContent className="max-h-[90dvh] pb-[max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))] data-ending-style:pb-0 data-starting-style:pb-0">
        <DrawerHeader className="flex-row items-center justify-between gap-2 border-b px-4 py-2.5 select-none group-data-[swipe-axis=y]/drawer-popup:text-left md:gap-2">
          <DrawerTitle className="select-none">Themer</DrawerTitle>
          <div className="flex items-center gap-0.5" data-base-ui-swipe-ignore>
            <ThemerActionButton action={actions.undo} />
            <ThemerActionButton action={actions.redo} />
            <ModeToggle data-testid="themer-mode-toggle" />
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
        <div className="shrink-0 border-b px-4 py-2" data-base-ui-swipe-ignore>
          <PresetSelect />
        </div>
        <MobilePanelContent />
      </DrawerContent>
    </Drawer>
  )
}
