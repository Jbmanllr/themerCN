"use client"

// Themer Settings dialog: 4 category tabs for layout/display, floating
// trigger visibility/positioning, editor/export preferences, and shortcuts &
// data reset. Owned by ThemerDialogs (actions/themer-dialogs.tsx); its body
// mounts inside DialogContent so closed pages carry zero extra subscriptions
// or matchMedia listeners.

import * as React from "react"
import {
  Code2,
  Keyboard,
  LayoutPanelLeft,
  MousePointerClick,
  type LucideIcon,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import { isOneOf } from "../../../config/settings"
import { EditorExportTab } from "./editor-export-tab"
import { FloatingButtonTab } from "./floating-button-tab"
import { LayoutDisplayTab } from "./layout-display-tab"
import { ShortcutsResetTab } from "./shortcuts-reset-tab"

const SETTINGS_TAB_IDS = ["layout", "trigger", "editor", "shortcuts"] as const
type SettingsTabId = (typeof SETTINGS_TAB_IDS)[number]
const isSettingsTabId = isOneOf(SETTINGS_TAB_IDS)

interface SettingsTabDefinition {
  readonly label: string
  readonly icon: LucideIcon
  readonly Component: React.ComponentType
}

const SETTINGS_TABS: Record<SettingsTabId, SettingsTabDefinition> = {
  layout: {
    label: "Layout & Display",
    icon: LayoutPanelLeft,
    Component: LayoutDisplayTab,
  },
  trigger: {
    label: "Floating Button",
    icon: MousePointerClick,
    Component: FloatingButtonTab,
  },
  editor: {
    label: "Editor & Export",
    icon: Code2,
    Component: EditorExportTab,
  },
  shortcuts: {
    label: "Shortcuts & Reset",
    icon: Keyboard,
    Component: ShortcutsResetTab,
  },
}

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[min(85dvh,42rem)] max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        data-testid="themer-settings-dialog"
      >
        <SettingsDialogBody />
      </DialogContent>
    </Dialog>
  )
}

function SettingsDialogBody() {
  const [activeTab, setActiveTab] = React.useState<SettingsTabId>("layout")

  return (
    <>
      <DialogHeader className="shrink-0 border-b px-6 py-4">
        <DialogTitle>Settings</DialogTitle>
        <DialogDescription>
          Customize Themer layout, floating button, editor defaults, and
          shortcuts. Changes apply immediately.
        </DialogDescription>
      </DialogHeader>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (isSettingsTabId(value)) setActiveTab(value)
        }}
        className="flex min-h-0 flex-1 flex-col gap-0 md:flex-row"
      >
        <div className="shrink-0 overflow-x-auto border-b px-4 py-2 md:w-52 md:overflow-visible md:border-e md:border-b-0 md:p-3">
          <TabsList
            variant="line"
            aria-label="Settings categories"
            className="flex w-max gap-1 p-0 md:h-fit md:w-full md:flex-col md:items-stretch"
          >
            {SETTINGS_TAB_IDS.map((id) => {
              const { label, icon: Icon } = SETTINGS_TABS[id]
              return (
                <TabsTrigger
                  key={id}
                  value={id}
                  data-testid={`themer-settings-tab-${id}`}
                  className="flex-none justify-start px-3 py-2 md:w-full"
                >
                  <Icon />
                  <span className="text-sm">{label}</span>
                </TabsTrigger>
              )
            })}
          </TabsList>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 md:p-6">
          {SETTINGS_TAB_IDS.map((id) => {
            const { Component } = SETTINGS_TABS[id]
            return (
              <TabsContent key={id} value={id} className="mt-0">
                <Component />
              </TabsContent>
            )
          })}
        </div>
      </Tabs>
    </>
  )
}
