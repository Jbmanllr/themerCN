"use client"

// The floating button that opens the editor; ThemerRoot mounts it.
// `showTrigger={false}` is a strict Host lock. Otherwise visibility per
// Tailwind breakpoint slice and physical screen corner resolve from user
// preferences over Host props over defaults, using static literal Tailwind
// lookup tables so every utility is extracted into THEMER_CSS.

import * as React from "react"
import { Paintbrush } from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"
import { usePreferencesStore } from "../stores/preferences-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import { useThemerContext } from "../hooks/use-themer-context"
import {
  useTriggerBreakpoints,
  useTriggerCorner,
} from "../hooks/use-mobile-drawer"
import { SHORTCUTS, Z_INDEX } from "../config/constants"
import { getTriggerVisibilityTransitions } from "../config/settings"
import { isValidToggleShortcut } from "../utils/shortcuts"
import { ActionButton } from "./ui/action-button"

/**
 * Floating button to open the Themer, positioned in the configured physical
 * corner at a 16 px inset and visible on the configured Tailwind breakpoint
 * slices.
 */
export function ThemerTrigger() {
  const { config } = useThemerContext()
  const isOpen = useThemerUIStore((state) => state.isOpen)
  const toggle = useThemerUIStore((state) => state.toggle)
  const shortcutsEnabled = usePreferencesStore(
    (state) => state.shortcutsEnabled
  )
  const userToggleShortcut = usePreferencesStore(
    (state) => state.toggleShortcut
  )
  const triggerBreakpoints = useTriggerBreakpoints()
  const triggerCorner = useTriggerCorner()

  if (!config.showTrigger || isOpen || triggerBreakpoints.length === 0) {
    return null
  }

  const activeShortcut =
    userToggleShortcut && isValidToggleShortcut(userToggleShortcut)
      ? userToggleShortcut
      : (config.shortcut ?? SHORTCUTS.toggle)

  const visibility = getTriggerVisibilityTransitions(triggerBreakpoints)

  return (
    <ActionButton
      label="Open Themer"
      shortcut={shortcutsEnabled ? activeShortcut : undefined}
      variant="outline"
      size="icon-lg"
      data-themer-trigger
      data-corner={triggerCorner}
      data-testid="themer-trigger"
      onClick={toggle}
      className={cn(
        // size="icon-lg" supplies Button's built-in size-10 (40px); never
        // override Button's size-* with h-/w- utilities because tailwind-merge
        // only drops size-* for another size-* class.
        "fixed rounded-full shadow-lg",
        "bg-background/80 backdrop-blur-sm",
        "transition-transform hover:scale-105",
        triggerCorner === "top-left" && "top-4 left-4",
        triggerCorner === "top-right" && "top-4 right-4",
        triggerCorner === "bottom-left" && "bottom-4 left-4",
        triggerCorner === "bottom-right" && "right-4 bottom-4",
        visibility.xs === "show" && "inline-flex",
        visibility.xs === "hide" && "hidden",
        visibility.sm === "show" && "sm:inline-flex",
        visibility.sm === "hide" && "sm:hidden",
        visibility.md === "show" && "md:inline-flex",
        visibility.md === "hide" && "md:hidden",
        visibility.lg === "show" && "lg:inline-flex",
        visibility.lg === "hide" && "lg:hidden",
        visibility.xl === "show" && "xl:inline-flex",
        visibility.xl === "hide" && "xl:hidden",
        visibility["2xl"] === "show" && "2xl:inline-flex",
        visibility["2xl"] === "hide" && "2xl:hidden"
      )}
      style={{ zIndex: config.zIndex ?? Z_INDEX.trigger }}
    >
      <Paintbrush />
    </ActionButton>
  )
}
