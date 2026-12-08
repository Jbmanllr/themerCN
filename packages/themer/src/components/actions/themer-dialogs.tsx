"use client"

import * as React from "react"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemerDialog } from "../../types/editor"
import { GuardrailsDialog } from "../editor/guardrails-dialog"
import { CssImportDialog } from "./css-import-dialog"
import { SettingsDialog } from "./settings/settings-dialog"

const LazyCodePanelDialog = React.lazy(() =>
  import("./code-panel-dialog").then((m) => ({ default: m.CodePanelDialog }))
)

interface ThemerDialogComponentProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const EAGER_DIALOGS: Record<
  Exclude<ThemerDialog, "code">,
  React.ComponentType<ThemerDialogComponentProps>
> = {
  guardrails: GuardrailsDialog,
  importCss: CssImportDialog,
  settings: SettingsDialog,
}

const EAGER_DIALOG_IDS = Object.keys(EAGER_DIALOGS) as Exclude<
  ThemerDialog,
  "code"
>[]

export function ThemerDialogs() {
  const dialog = useThemerUIStore((state) => state.dialog)
  const closeDialog = useThemerUIStore((state) => state.closeDialog)
  const [codeLoaded, setCodeLoaded] = React.useState(false)

  if (dialog === "code" && !codeLoaded) {
    setCodeLoaded(true)
  }

  const onOpenChange = (open: boolean) => {
    if (!open) closeDialog()
  }

  return (
    <>
      {EAGER_DIALOG_IDS.map((id) => {
        const DialogComponent = EAGER_DIALOGS[id]
        return (
          <DialogComponent
            key={id}
            open={dialog === id}
            onOpenChange={onOpenChange}
          />
        )
      })}
      {(codeLoaded || dialog === "code") && (
        <React.Suspense fallback={null}>
          <LazyCodePanelDialog
            open={dialog === "code"}
            onOpenChange={onOpenChange}
          />
        </React.Suspense>
      )}
    </>
  )
}
