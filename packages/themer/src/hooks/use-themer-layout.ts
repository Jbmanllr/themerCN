"use client"

// Layout-scoped inspector state.
//
// Each layout inspects its own surface (Preview tabs or the Host page), so
// the inspector belongs to the layout it was turned on in:
// - `useThemerUIStore`'s `setThemerLayout` turns it off atomically when the
//   user switches layout;
// - `useInspectorMode` derives "active" during render, so a Host-driven switch
//   (a new `layout` prop) leaves it inactive without binding its listeners;
//   `ThemerUI` clears it as the old layout unmounts, so a switch back keeps it
//   off.

import { useCallback } from "react"
import { useThemerUIStore } from "../stores/themer-ui-store"
import { useThemerSetting } from "./use-themer-settings"

export function useInspectorMode() {
  const layout = useThemerSetting("layout")
  const active = useThemerUIStore((state) => state.inspectorLayout === layout)
  const toggleInspector = useThemerUIStore((state) => state.toggleInspector)
  const toggle = useCallback(
    () => toggleInspector(layout),
    [toggleInspector, layout]
  )

  return { active, toggle }
}
