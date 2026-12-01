"use client"

// The mobile drawer's body; the desktop twin is sidebar/expanded-content.tsx.

import { PanelTabs } from "../sidebar/panel-tabs"

/**
 * Mobile drawer content: the same panel tabs and panels as the desktop
 * sidebar (PanelTabs), filling the drawer with a single native scroll body.
 */
export function MobilePanelContent() {
  return (
    <PanelTabs
      className="min-h-0 flex-1"
      listClassName="shrink-0 px-4 pt-3 pb-2"
      contentClassName="overflow-y-auto overscroll-contain px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
    />
  )
}
