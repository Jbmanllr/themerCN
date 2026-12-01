"use client"

// The dialogs the Themer's actions open (contrast checker, CSS import, code
// export, settings), rendered once by ThemerUI beside the Themer layout. They
// read the open dialog from the ThemerUIStore, so the surface that opened one
// (action bar, Toolbar menu, collapsed rail menu, mobile drawer) can unmount
// without closing it. Each dialog keeps its inner body inside DialogContent,
// so closed dialogs carry zero store subscriptions and Base UI's exit
// transitions run consistently across all four.

import type * as React from "react"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemerDialog } from "../../types/editor"
import { ContrastCheckerDialog } from "../editor/contrast-checker-dialog"
import { CodePanelDialog } from "./code-panel-dialog"
import { CssImportDialog } from "./css-import-dialog"
import { SettingsDialog } from "./settings/settings-dialog"

interface ThemerDialogComponentProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const DIALOG_COMPONENTS: Record<
  ThemerDialog,
  React.ComponentType<ThemerDialogComponentProps>
> = {
  contrast: ContrastCheckerDialog,
  importCss: CssImportDialog,
  code: CodePanelDialog,
  settings: SettingsDialog,
}

const DIALOG_IDS = Object.keys(DIALOG_COMPONENTS) as ThemerDialog[]

export function ThemerDialogs() {
  const dialog = useThemerUIStore((state) => state.dialog)
  const closeDialog = useThemerUIStore((state) => state.closeDialog)
  const onOpenChange = (open: boolean) => {
    if (!open) closeDialog()
  }

  return (
    <>
      {DIALOG_IDS.map((id) => {
        const DialogComponent = DIALOG_COMPONENTS[id]
        return (
          <DialogComponent
            key={id}
            open={dialog === id}
            onOpenChange={onOpenChange}
          />
        )
      })}
    </>
  )
}
