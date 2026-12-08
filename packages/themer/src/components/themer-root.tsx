"use client"

// Puts the Themer UI beside the Host app's tree: the floating trigger and the
// Themer UI, portaled to document.body inside the Themer's CSS scope
// (ThemerScope), and the cleanups that run while it is open. It wraps
// nothing: the Host's page renders beside `<Themer>`, never under it.
// `<Themer>` renders it only on a hydrated client, so it portals at once.
//
// See: packages/themer/ARCHITECTURE.md ("Core Entry Points").

import * as React from "react"
import { createPortal } from "react-dom"
import { Z_INDEX } from "../config/constants"
import { THEMER_LAYOUTS } from "../config/themer-layouts"
import { useLenisPause } from "../hooks/use-lenis-pause"
import { useIsMobileDrawer } from "../hooks/use-mobile-drawer"
import { useThemerContext } from "../hooks/use-themer-context"
import { useThemerSetting } from "../hooks/use-themer-settings"
import { usePreferencesStore } from "../stores/preferences-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import { DEFAULT_A11Y_SIMULATORS } from "../types/guardrails"
import {
  clearA11ySimulatorAttributes,
  hasActiveA11ySimulators,
  syncA11ySimulatorAttributes,
  syncA11ySimulatorStyle,
} from "../utils/a11y-simulators"
import { overrideInlineStyles } from "../utils/inline-style"
import { ThemerScope } from "./themer-scope"
import { ThemerTrigger } from "./themer-trigger"
import { ThemerUI } from "./themer-ui/themer-ui"

/**
 * The Themer UI's root: the trigger and ThemerUI in a portal on <body>, the
 * Lenis pause while the open Themer UI hides the page (modal mobile drawer, or
 * a layout that covers the page), and the body scroll lock while it is open on
 * mobile in modal mode.
 */
export function ThemerRoot() {
  const isOpen = useThemerUIStore((state) => state.isOpen)
  const a11ySimulators = useThemerUIStore((state) => state.a11ySimulators)
  const mobileDrawerModal = usePreferencesStore(
    (state) => state.mobileDrawerModal
  )
  const { config } = useThemerContext()
  const isMobile = useIsMobileDrawer()
  const layout = useThemerSetting("layout")
  const themerTheme = useThemerSetting("themerTheme")
  const zIndex = config.zIndex ?? Z_INDEX.sidebar
  const isWorkspaceDesktop = isOpen && !isMobile && layout === "workspace"
  const hidesPage =
    (isMobile && mobileDrawerModal) ||
    (!isMobile && THEMER_LAYOUTS[layout].coversPage)

  useLenisPause(isOpen && hidesPage)

  // Apply transient OS A11y simulators strictly to Host page (Overlay/Push/Toolbar/Mobile)
  // or Workspace Preview nodes via lazy `<style data-themer-sim>` (ADR 0004).
  React.useLayoutEffect(() => {
    const active = isOpen && hasActiveA11ySimulators(a11ySimulators)
    syncA11ySimulatorStyle(document, "document", active)
    if (active && !isWorkspaceDesktop) {
      syncA11ySimulatorAttributes(document.documentElement, a11ySimulators)
    } else {
      clearA11ySimulatorAttributes(document.documentElement)
    }
  }, [isOpen, isWorkspaceDesktop, a11ySimulators])

  // Auto-reset transient OS simulators and remove `<style data-themer-sim>` on unmount.
  React.useLayoutEffect(
    () => () => {
      clearA11ySimulatorAttributes(document.documentElement)
      syncA11ySimulatorStyle(document, "document", false)
      useThemerUIStore.getState().resetA11ySimulators()
    },
    []
  )

  // Disable body scroll when open on mobile in modal mode, preserving any Host
  // inline overflow value and priority.
  React.useEffect(() => {
    if (!isOpen || !isMobile || !mobileDrawerModal) return
    return overrideInlineStyles(document.body, { overflow: "hidden" })
  }, [isOpen, isMobile, mobileDrawerModal])

  return createPortal(
    <ThemerScope
      popupLayer={zIndex + 1}
      themerTheme={themerTheme}
      previewSimulators={
        isWorkspaceDesktop ? a11ySimulators : DEFAULT_A11Y_SIMULATORS
      }
    >
      <ThemerTrigger />
      <ThemerUI
        isOpen={isOpen}
        isMobile={isMobile}
        layout={layout}
        zIndex={zIndex}
      />
    </ThemerScope>,
    document.body
  )
}
