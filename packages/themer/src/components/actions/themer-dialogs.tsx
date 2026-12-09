"use client"

// The dialogs the Themer's actions open (Guardrails, CSS import, code export,
// settings), rendered once by ThemerUI beside the Themer layout. They read
// the open dialog from the ThemerUIStore, so the surface that opened one
// (action bar, Toolbar menu, collapsed rail menu, mobile drawer) can unmount
// without closing it.
//
// Heavy codec/harmonize dialogs (`code`, `importCss`, `guardrails`) lazy-load
// via `React.lazy` on first open so import/export/harmonize bundles stay off
// the initial editor load path. Once opened, each lazy dialog remains mounted
// with `open={dialog === id}` so Base UI's exit transitions and `finalFocus`
// restoration run cleanly while closed bodies stay unmounted inside
// `DialogContent` (zero closed-state store subscriptions).

import * as React from "react"
import { useThemerUIStore } from "../../stores/themer-ui-store"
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

const LazyCssImportDialog = React.lazy(() =>
  import("./css-import-dialog").then((mod) => ({
    default: mod.CssImportDialog,
  }))
)

const LazyGuardrailsDialog = React.lazy(() =>
  import("../editor/guardrails-dialog").then((mod) => ({
    default: mod.GuardrailsDialog,
  }))
)

type LazyDialogId = "code" | "importCss" | "guardrails"

const LAZY_DIALOGS: ReadonlyArray<{
  readonly id: LazyDialogId
  readonly Component: React.LazyExoticComponent<
    React.ComponentType<ThemerDialogComponentProps>
  >
}> = [
  { id: "guardrails", Component: LazyGuardrailsDialog },
  { id: "importCss", Component: LazyCssImportDialog },
  { id: "code", Component: LazyCodePanelDialog },
]

export function ThemerDialogs() {
  const dialog = useThemerUIStore((state) => state.dialog)
  const closeDialog = useThemerUIStore((state) => state.closeDialog)
  const [openedLazy, setOpenedLazy] = React.useState<
    Record<LazyDialogId, boolean>
  >({
    code: false,
    importCss: false,
    guardrails: false,
  })

  if (
    (dialog === "code" || dialog === "importCss" || dialog === "guardrails") &&
    !openedLazy[dialog]
  ) {
    setOpenedLazy((prev) => ({ ...prev, [dialog]: true }))
  }

  const onOpenChange = React.useCallback(
    (open: boolean) => {
      if (!open) closeDialog()
    },
    [closeDialog]
  )

  return (
    <>
      <SettingsDialog
        open={dialog === "settings"}
        onOpenChange={onOpenChange}
      />
      {LAZY_DIALOGS.map(({ id, Component }) =>
        openedLazy[id] ? (
          <React.Suspense key={id} fallback={null}>
            <Component open={dialog === id} onOpenChange={onOpenChange} />
          </React.Suspense>
        ) : null
      )}
    </>
  )
}
