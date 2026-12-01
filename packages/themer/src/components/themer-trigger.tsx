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
import {
  TRIGGER_CORNER_CLASSES,
  getTriggerVisibilityClasses,
} from "../config/settings"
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

  return (
    <ActionButton
      label="Open Themer"
      shortcut={shortcutsEnabled ? activeShortcut : undefined}
      variant="outline"
      size="icon"
      data-themer-trigger
      data-corner={triggerCorner}
      data-testid="themer-trigger"
      onClick={toggle}
      className={cn(
        // size-12, not h-12 w-12: tailwind-merge only drops the Button's
        // own size-8 for another size-*; with h/w it stays, and wins wherever
        // the Host app's stylesheet lacks w-12 (the CMS), squashing the
        // circle to 32×48.
        "fixed size-12 rounded-full shadow-lg",
        "bg-background/80 backdrop-blur-sm",
        "transition-transform hover:scale-105",
        TRIGGER_CORNER_CLASSES[triggerCorner],
        getTriggerVisibilityClasses(triggerBreakpoints)
      )}
      style={{ zIndex: config.zIndex ?? Z_INDEX.trigger }}
    >
      <Paintbrush className="size-5" />
    </ActionButton>
  )
}
