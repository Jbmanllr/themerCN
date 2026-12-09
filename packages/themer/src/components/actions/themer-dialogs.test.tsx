// @vitest-environment happy-dom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const dialogCalls = {
  code: [] as boolean[],
  importCss: [] as boolean[],
  guardrails: [] as boolean[],
}
const unmountSpy = vi.fn()

function makeMockDialog(key: keyof typeof dialogCalls) {
  return function MockDialog({ open }: { open: boolean }) {
    dialogCalls[key].push(open)
    React.useEffect(() => () => unmountSpy(key), [])
    return <div data-testid={`mock-dialog-${key}`} data-open={String(open)} />
  }
}

vi.mock("./code-panel-dialog", () => ({
  CodePanelDialog: makeMockDialog("code"),
}))
vi.mock("./css-import-dialog", () => ({
  CssImportDialog: makeMockDialog("importCss"),
}))
vi.mock("../editor/guardrails-dialog", () => ({
  GuardrailsDialog: makeMockDialog("guardrails"),
}))
vi.mock("./settings/settings-dialog", () => ({
  SettingsDialog: ({ open }: { open: boolean }) => (
    <div data-testid="mock-dialog-settings" data-open={String(open)} />
  ),
}))

import { useThemerUIStore } from "../../stores/themer-ui-store"
import { ThemerDialogs } from "./themer-dialogs"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement

beforeEach(() => {
  dialogCalls.code.length = 0
  dialogCalls.importCss.length = 0
  dialogCalls.guardrails.length = 0
  unmountSpy.mockReset()
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  document.body.innerHTML = ""
})

describe("ThemerDialogs lazy mounting & close lifecycle (N-13 / S3-18)", () => {
  it("defers mounting Code, Import CSS, and Guardrails dialogs until first open and keeps them mounted with open=false on close", async () => {
    await act(async () => root?.render(<ThemerDialogs />))

    // None of the three heavy dialogs mount before their first open.
    expect(
      container.querySelector('[data-testid="mock-dialog-code"]')
    ).toBeNull()
    expect(
      container.querySelector('[data-testid="mock-dialog-importCss"]')
    ).toBeNull()
    expect(
      container.querySelector('[data-testid="mock-dialog-guardrails"]')
    ).toBeNull()

    for (const id of ["code", "importCss", "guardrails"] as const) {
      await act(async () => {
        useThemerUIStore.getState().openDialog(id)
      })
      const el = container.querySelector(`[data-testid="mock-dialog-${id}"]`)
      expect(el?.getAttribute("data-open")).toBe("true")

      // Closing transitions open=true -> open=false without unmounting the Dialog root.
      await act(async () => {
        useThemerUIStore.getState().closeDialog()
      })
      const closedEl = container.querySelector(
        `[data-testid="mock-dialog-${id}"]`
      )
      expect(closedEl).not.toBeNull()
      expect(closedEl?.getAttribute("data-open")).toBe("false")
      expect(unmountSpy).not.toHaveBeenCalledWith(id)
      expect(dialogCalls[id]).toEqual([true, false])
    }
  })
})
