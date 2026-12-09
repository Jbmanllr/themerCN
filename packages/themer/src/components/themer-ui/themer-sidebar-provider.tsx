"use client"

// The SidebarProvider every sidebar layout shares: the Themer's widths and
// the collapsed state from the `sidebarCollapsed` preference, so collapsing
// in one layout collapses it in the others. A colour focus jump
// (`focusRequest`, hooks/use-color-focus.ts) expands it, so the picker can
// mount. useThemerSidebarWidth gives the width it lays the sidebar out at,
// for what must follow it outside the sidebar (Push's page inset).
//
// Expanding and collapsing is instant: the stock Sidebar animates its width,
// which squeezes the panel content mid-way, so its gap and container get no
// transition here. Popups keep their own animations.
//
// The Host owns the stock provider's `sidebar_state` cookie and window-wide
// Ctrl/Cmd+B, so both are off here: collapsing is kept in the preference.

import * as React from "react"
import { SidebarProvider } from "@workspace/ui/components/sidebar"
import { cn } from "@workspace/ui/lib/utils"
import {
  useColorFocusRequest,
  useFamilyFocusRequest,
} from "../../hooks/use-color-focus"
import { usePreferencesStore } from "../../stores/preferences-store"
import { SIDEBAR_WIDTHS } from "../../config/constants"

export function useThemerSidebarWidth(): string {
  const sidebarCollapsed = usePreferencesStore(
    (state) => state.sidebarCollapsed
  )
  return sidebarCollapsed ? SIDEBAR_WIDTHS.collapsed : SIDEBAR_WIDTHS.expanded
}

const SIDEBAR_STYLE = {
  "--sidebar-width": SIDEBAR_WIDTHS.expanded,
  "--sidebar-width-icon": SIDEBAR_WIDTHS.collapsed,
} as React.CSSProperties

export function ThemerSidebarProvider({
  className,
  isolate = false,
  children,
}: {
  className?: string
  /** Stamp `data-ui-isolate` on the provider wrapper so Macro `App Shell` rules never match in-place Themer UI chrome. */
  isolate?: boolean
  children: React.ReactNode
}) {
  const sidebarCollapsed = usePreferencesStore(
    (state) => state.sidebarCollapsed
  )
  const setSidebarCollapsed = usePreferencesStore(
    (state) => state.setSidebarCollapsed
  )

  // Imperative subscription: a focusColor or requestFamilyFocus jump expands a
  // collapsed sidebar without re-rendering the entire sidebar tree when already expanded.
  useColorFocusRequest(() => {
    if (usePreferencesStore.getState().sidebarCollapsed) {
      usePreferencesStore.getState().setSidebarCollapsed(false)
    }
  })

  useFamilyFocusRequest(() => {
    if (usePreferencesStore.getState().sidebarCollapsed) {
      usePreferencesStore.getState().setSidebarCollapsed(false)
    }
  })

  const handleOpenChange = React.useCallback(
    (open: boolean) => setSidebarCollapsed(!open),
    [setSidebarCollapsed]
  )

  return (
    <SidebarProvider
      open={!sidebarCollapsed}
      onOpenChange={handleOpenChange}
      persistCookie={false}
      keyboardShortcut={false}
      className={cn(
        "[&_[data-slot=sidebar-container]]:transition-none [&_[data-slot=sidebar-gap]]:transition-none",
        className
      )}
      style={SIDEBAR_STYLE}
      {...(isolate ? { "data-ui-isolate": "" } : {})}
    >
      {children}
    </SidebarProvider>
  )
}
