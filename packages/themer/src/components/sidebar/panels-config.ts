"use client"

import type { ComponentType } from "react"
import { Palette, Sliders, Type, type LucideIcon } from "lucide-react"
import type { ThemerUIStore } from "../../types"
import { ColorControls } from "../editor/color-controls"
import { OtherPanel } from "../panels/other-panel"
import { TypographyPanel } from "../panels/typography-panel"

/** A panel of the Themer UI: the ThemerUIStore's `activePanel`. */
export type Panel = ThemerUIStore["activePanel"]

interface PanelConfig {
  readonly id: Panel
  readonly label: string
  readonly icon: LucideIcon
  readonly Component: ComponentType
}

export const PANEL_BY_ID: Record<Panel, PanelConfig> = {
  colors: {
    id: "colors",
    label: "Colors",
    icon: Palette,
    Component: ColorControls,
  },
  typography: {
    id: "typography",
    label: "Typography",
    icon: Type,
    Component: TypographyPanel,
  },
  other: {
    id: "other",
    label: "Other",
    icon: Sliders,
    Component: OtherPanel,
  },
}

export const PANELS: readonly PanelConfig[] = [
  PANEL_BY_ID.colors,
  PANEL_BY_ID.typography,
  PANEL_BY_ID.other,
]
