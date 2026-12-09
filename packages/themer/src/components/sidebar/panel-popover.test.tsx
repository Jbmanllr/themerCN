// @vitest-environment happy-dom

import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { defaultThemeState } from "../../config/defaults"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { PanelPopover } from "./panel-popover"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement

async function mount(node: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  await act(async () =>
    root?.render(
      <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
    )
  )
}

beforeEach(() => {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  useEditorStore.setState({
    ...useEditorStore.getInitialState(),
    themeState: defaultThemeState,
  })
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  document.body.innerHTML = ""
})

describe("PanelPopover layout for normal panels vs family sub-views (N-13)", () => {
  it("wraps normal panel content in ScrollArea + FamilyOverrideFooter and switches to a height-bounded flex container without outer ScrollArea when showing a family sub-view", async () => {
    await mount(
      <PanelPopover
        open
        panel="colors"
        data-testid="themer-test-panel-popover"
      />
    )

    const content = document.body.querySelector(
      '[data-testid="themer-test-panel-popover"]'
    )
    expect(content).not.toBeNull()
    expect(content?.querySelector('[data-slot="scroll-area"]')).not.toBeNull()
    expect(
      content?.querySelector('[data-testid="themer-popover-family-container"]')
    ).toBeNull()
    expect(
      content?.querySelector('[data-testid="themer-family-footer"]')
    ).not.toBeNull()

    // Open a Family drawer sub-view -> height-bounded flex column owns scrolling
    // inside FamilyOverrideView instead of an outer ScrollArea.
    await act(async () => {
      useThemerUIStore.getState().openFamilyDrawer("cards")
    })

    const familyContainer = content?.querySelector(
      '[data-testid="themer-popover-family-container"]'
    )
    expect(familyContainer).not.toBeNull()
    expect(familyContainer?.className).toContain("flex-col")
    expect(familyContainer?.className).toContain("overflow-hidden")
    // Outer ScrollArea is not wrapping FamilyOverrideView; internal ScrollArea stays inside the sub-view.
    expect(familyContainer?.closest('[data-slot="scroll-area"]')).toBeNull()
    expect(
      content?.querySelector('[data-testid="themer-family-footer"]')
    ).toBeNull()
  })
})
