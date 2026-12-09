"use client"

// The editor's own preview tabs. Previews are lazy so their code (recharts in
// Cards and Dashboard, the data table, the mail fixtures) loads only when a
// tab opens; the Live frame and the colour palette are small and eager.
// Wide previews keep a minimum width and scroll on both axes.
//
// Contract: a tab `id` is persisted as the `previewTab` preference, and an
// unknown persisted id falls back to the first tab, so renaming an id resets
// that choice. Orders (0, 10, 20, ...) leave room for host tabs between them;
// the host list (`ThemerConfig.previewTabs`) is merged in by
// `mergePreviewTabs` (./preview-tab-registry.ts), never here.
//
// See: packages/themer/ARCHITECTURE.md (Preview System)

import { lazy, useMemo } from "react"
import { useShallow } from "zustand/react/shallow"
import { useEditorStore } from "../../stores/editor-store"
import { resolveEffectiveModeColors } from "../../utils/effective-color"
import ColorPreview from "./theme-preview/color-preview"
import { LivePreview } from "./live-preview"
import type { BuiltinPreviewTab } from "./preview-tab-registry"

const CardsPreview = lazy(() => import("./examples/cards"))
const MailPreview = lazy(() => import("./examples/mail"))
const DashboardPreview = lazy(() => import("./examples/dashboard"))
const PricingPreview = lazy(() => import("./examples/pricing/pricing"))
const TypographyPreview = lazy(
  () => import("./examples/typography/typography-preview")
)

function DashboardTab() {
  return (
    <div className="size-full min-w-[1400px]">
      <DashboardPreview />
    </div>
  )
}

function MailTab() {
  return (
    <div className="size-full min-w-[1300px] rounded-lg border">
      <MailPreview />
    </div>
  )
}

/**
 * The previews read no editor state (they follow the CSS variables the editor
 * writes on <html>); the palette lists token values, so it subscribes to the
 * theme, and only to the part it shows.
 */
function ColorPaletteTab() {
  const { color, currentMode } = useEditorStore(
    useShallow((state) => {
      const active = state.previewThemeState ?? state.themeState
      return { color: active.color, currentMode: active.currentMode }
    })
  )
  const modeStyles = useMemo(
    () => resolveEffectiveModeColors({ color }, currentMode),
    [color, currentMode]
  )
  return (
    <div className="p-4">
      <ColorPreview styles={modeStyles} />
    </div>
  )
}

/** Built-in tabs; orders leave room for host tabs in between. */
export const BUILTIN_TABS: readonly BuiltinPreviewTab[] = [
  {
    id: "live",
    label: "Live",
    component: LivePreview,
    scroll: "none",
    order: 0,
    frame: true,
    bare: true,
  },
  {
    id: "cards",
    label: "Cards",
    component: CardsPreview,
    scroll: "y",
    order: 10,
  },
  {
    id: "dashboard",
    label: "Dashboard",
    component: DashboardTab,
    scroll: "xy",
    order: 20,
  },
  {
    id: "mail",
    label: "Mail",
    component: MailTab,
    scroll: "xy",
    order: 30,
  },
  {
    id: "pricing",
    label: "Pricing",
    component: PricingPreview,
    scroll: "y",
    order: 40,
  },
  {
    id: "colors",
    label: "Color Palette",
    component: ColorPaletteTab,
    scroll: "y",
    order: 50,
  },
  {
    id: "typography",
    label: "Typography",
    component: TypographyPreview,
    scroll: "y",
    order: 60,
    inMenu: true,
  },
]
