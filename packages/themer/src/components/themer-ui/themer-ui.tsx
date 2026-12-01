"use client"

// The Themer UI: the desktop Themer layout in force, or a Drawer below the
// effective mobileBreakpoint (default md / 768 px; sidebar layouts enforce a
// 768 px floor). Renders nothing while closed. ThemerRoot mounts it in a portal
// on document.body inside the Themer's `[data-themer]` scope and passes the
// resolved open/mobile/layout/zIndex state so idle Host pages bind only one
// matchMedia listener.
//
// Contract:
// - LAYOUT_COMPONENTS is the one map from a layout to its component; the
//   rest of what a layout is lives in config/themer-layouts.ts.
// - Layouts read every editing state from the stores, so switching layout
//   keeps the Theme, undo history and active panel. The inspector is the
//   exception: each layout inspects its own surface (Preview tabs or the
//   Host page), so a switch turns it off, as closing does: the switch action
//   clears it, and a Host-driven switch leaves it inactive
//   (hooks/use-themer-layout.ts), then clears it as the old layout leaves.
// - The action dialogs render here, once, beside the layout (ThemerDialogs):
//   a dialog survives the surface that opened it, a layout switch and the
//   drawer taking over below the breakpoint.
//
// See: packages/themer/ARCHITECTURE.md ("Themer layouts").

import { useLayoutEffect, type ComponentType } from "react"
import { useFullscreenSync } from "../../hooks/use-fullscreen"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemerLayout } from "../../types"
import { ThemerDialogs } from "../actions/themer-dialogs"
import { OverlayLayout } from "./layouts/in-place-sidebar-layout"
import { PushLayout } from "./layouts/push-layout"
import { ToolbarLayout } from "./layouts/toolbar-layout"
import type { ThemerLayoutProps } from "./layouts/types"
import { WorkspaceLayout } from "./layouts/workspace-layout"
import { MobileDrawer } from "./mobile-drawer"

const LAYOUT_COMPONENTS: Record<
  ThemerLayout,
  ComponentType<ThemerLayoutProps>
> = {
  workspace: WorkspaceLayout,
  overlay: OverlayLayout,
  push: PushLayout,
  toolbar: ToolbarLayout,
}

const getFullscreen = () => useThemerUIStore.getState().fullscreenPreview
const setFullscreen = (fullscreenPreview: boolean) =>
  useThemerUIStore.setState({ fullscreenPreview })

interface ThemerUIProps {
  isOpen: boolean
  isMobile: boolean
  layout: ThemerLayout
  zIndex: number
}

export function ThemerUI({ isOpen, isMobile, layout, zIndex }: ThemerUIProps) {
  const close = useThemerUIStore((state) => state.close)
  const isFullscreen = useThemerUIStore((state) => state.fullscreenPreview)

  // Mounted here, not in Workspace (the only layout with a fullscreen
  // preview): closing unmounts the layout, and leaving native fullscreen on
  // close must still run.
  useFullscreenSync({
    enabled: isOpen && !isMobile,
    active: isFullscreen,
    getActive: getFullscreen,
    setActive: setFullscreen,
  })

  // A Host-driven switch has no event to turn the inspector off in, and the
  // derived check alone would turn it back on when the Host switches back.
  // So the layout that leaves (unmounts) drops an inspector it owned; it is
  // already inactive by then, so no listener binds in between.
  useLayoutEffect(() => {
    if (!isOpen || isMobile) return undefined
    return () => {
      const { inspectorLayout, turnOffInspector } = useThemerUIStore.getState()
      if (inspectorLayout === layout) turnOffInspector()
    }
  }, [isOpen, isMobile, layout])

  const Layout = LAYOUT_COMPONENTS[layout]

  return (
    <>
      {isMobile ? (
        /* Kept mounted on mobile so Base UI's Drawer exit transition plays on close. */
        <MobileDrawer open={isOpen} onClose={close} />
      ) : isOpen ? (
        <Layout onClose={close} zIndex={zIndex} />
      ) : null}
      {isOpen ? <ThemerDialogs /> : null}
    </>
  )
}
