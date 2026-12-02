"use client"

// Push: the Themer layout where the sidebar sits beside the Host app's real
// page and shifts it aside instead of covering it. It is the in-place sidebar
// layout (in-place-sidebar-layout.tsx) plus a page inset. The Themer never
// wraps the Host tree (ADR 0001), so there is no SidebarInset: the page moves
// by a physical margin on <html>.
//
// Contract:
// - While open on desktop, <html> gets `margin-left` + `--themer-inset-left`
//   (when docked left) or `margin-right` + `--themer-inset-right` (when docked
//   right) set to the sidebar's width (expanded or collapsed, from
//   useThemerSidebarWidth) as inline styles. Like the sidebar, the page moves
//   at once, without a transition. When the side toggles or the layout
//   unmounts (close, a switch to another layout, the drawer below the mobile
//   breakpoint, the Themer unmounted), the Host's own inline values of those
//   two properties are put back as they were, priority included, and absent
//   ones removed.
// - The properties are physical, not logical: the sidebar is pinned to the
//   configured physical edge in every document direction, so the page shifts
//   on that edge in a right-to-left Host too.
// - Accepted limits: the Host's `position: fixed` elements stay on the
//   viewport unless they opt in with `left: var(--themer-inset-left, 0)` or
//   `right: var(--themer-inset-right, 0)`; the viewport does not shrink, so
//   breakpoints and viewport units do not react.

import * as React from "react"
import { useThemerSetting } from "../../../hooks/use-themer-settings"
import type { ThemerSidebarSide } from "../../../types"
import { overrideInlineStyles } from "../../../utils/inline-style"
import { useThemerSidebarWidth } from "../themer-sidebar-provider"
import { InPlaceSidebarLayout } from "./in-place-sidebar-layout"
import type { ThemerLayoutProps } from "./types"

const INSET_BY_SIDE: Record<
  ThemerSidebarSide,
  { variable: string; margin: string }
> = {
  left: { variable: "--themer-inset-left", margin: "margin-left" },
  right: { variable: "--themer-inset-right", margin: "margin-right" },
}

function usePageInset(width: string, side: ThemerSidebarSide) {
  React.useLayoutEffect(() => {
    const { variable, margin } = INSET_BY_SIDE[side]
    return overrideInlineStyles(document.documentElement, {
      [variable]: width,
      [margin]: width,
    })
  }, [width, side])
}

export function PushLayout(props: ThemerLayoutProps) {
  const sidebarSide = useThemerSetting("sidebarSide")
  usePageInset(useThemerSidebarWidth(), sidebarSide)
  return <InPlaceSidebarLayout layout="push" {...props} />
}
