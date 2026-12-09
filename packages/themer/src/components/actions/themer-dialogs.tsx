"use client"

// The dialogs the Themer's actions open (Guardrails, CSS import, code export,
// settings), rendered once by ThemerUI beside the Themer layout. They read
// the open dialog from the ThemerUIStore, so the surface that opened one
// (action bar, Toolbar menu, collapsed rail menu, mobile drawer) can unmount
// without closing it. Each dialog keeps its inner body inside DialogContent,
// so closed dialogs carry zero store subscriptions and Base UI's exit
// transitions run consistently across all four.

import * as React from "react"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemerDialog } from "../../types/editor"
import { GuardrailsDialog } from "../editor/guardrails-dialog"
import { CssImportDialog } from "./css-import-dialog"
import { SettingsDialog } from "./settings/settings-dialog"

interface ThemerDialogComponentProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const LazyCodePanelDialog = React.lazy(() =>
  import("./code-panel-dialog").then((mod) => ({
    default: mod.CodePanelDialog,
  }))
)

type EagerDialogId = Exclude<ThemerDialog, "code">

const EAGER_DIALOG_COMPONENTS: Record<
  EagerDialogId,
  React.ComponentType<ThemerDialogComponentProps>
> = {
  guardrails: GuardrailsDialog,
  importCss: CssImportDialog,
  settings: SettingsDialog,
}

const EAGER_DIALOG_IDS = Object.keys(EAGER_DIALOG_COMPONENTS) as EagerDialogId[]

export function ThemerDialogs() {
  const dialog = useThemerUIStore((state) => state.dialog)
  const closeDialog = useThemerUIStore((state) => state.closeDialog)
  const onOpenChange = (open: boolean) => {
    if (!open) closeDialog()
  }

  return (
    <>
      {EAGER_DIALOG_IDS.map((id) => {
        const DialogComponent = EAGER_DIALOG_COMPONENTS[id]
        return (
          <DialogComponent
            key={id}
            open={dialog === id}
            onOpenChange={onOpenChange}
          />
        )
      })}
      {dialog === "code" ? (
        <React.Suspense fallback={null}>
          <LazyCodePanelDialog open onOpenChange={onOpenChange} />
        </React.Suspense>
      ) : null}
    </>
  )
}
