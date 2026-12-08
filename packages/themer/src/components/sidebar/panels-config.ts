"use client"

import type { ComponentType } from "react"
import {
  Layers,
  LayoutTemplate,
  Palette,
  Type,
  type LucideIcon,
} from "lucide-react"
import type { ThemerPanel } from "../../types"
import { ColorsPanel } from "../panels/colors-panel"
import { FinishPanel } from "../panels/finish-panel"
import { FramingPanel } from "../panels/framing-panel"
import { TypePanel } from "../panels/type-panel"

/** A panel of the 4-panel Themer UI (`ThemerPanel`). */
export type Panel = ThemerPanel

interface PanelConfig {
  readonly id: Panel
  /** Full accessible label shown in tooltips, aria-labels, and headers. */
  readonly label: string
  /** Compact label for tight horizontal bars (Toolbar); prefix of `label` for WCAG 2.5.3. */
  readonly compactLabel: string
  readonly icon: LucideIcon
  readonly Component: ComponentType
}

export const PANEL_BY_ID: Record<Panel, PanelConfig> = {
  colors: {
    id: "colors",
    label: "Colors",
    compactLabel: "Colors",
    icon: Palette,
    Component: ColorsPanel,
  },
  framing: {
    id: "framing",
    label: "Framing",
    compactLabel: "Framing",
    icon: LayoutTemplate,
    Component: FramingPanel,
  },
  finish: {
    id: "finish",
    label: "Finish & Depth",
    compactLabel: "Finish",
    icon: Layers,
    Component: FinishPanel,
  },
  type: {
    id: "type",
    label: "Type & Motion",
    compactLabel: "Type",
    icon: Type,
    Component: TypePanel,
  },
}

export const PANELS: readonly PanelConfig[] = [
  PANEL_BY_ID.colors,
  PANEL_BY_ID.framing,
  PANEL_BY_ID.finish,
  PANEL_BY_ID.type,
]
