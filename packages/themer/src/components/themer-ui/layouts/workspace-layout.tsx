"use client"

// Workspace: the Themer layout that covers the whole page, the sidebar beside
// the Preview. The only layout with Preview tabs and fullscreen preview; its
// inspector works on the Preview tabs (the in-place layouts inspect the page).
//
// Contract: the container must not clip overflow (no `overflow-hidden`,
// `transform` or `contain`): popups position against the viewport.

import { useEffect } from "react"
import { X } from "lucide-react"
import { SidebarTrigger } from "@workspace/ui/components/sidebar"
import { useThemerSetting } from "../../../hooks/use-themer-settings"
import { useThemerUIStore } from "../../../stores/themer-ui-store"
import { ActionBar } from "../../action-bar"
import { PreviewTabs } from "../../preview/preview-tabs"
import { ThemerSidebar } from "../../themer-sidebar"
import { ActionButton } from "../../ui/action-button"
import { LayoutSwitcher } from "../layout-switcher"
import { ThemerSidebarProvider } from "../themer-sidebar-provider"
import type { ThemerLayoutProps } from "./types"

/**
 * Fullscreen preview: the preview tabs cover the rest of the Themer UI
 * (PreviewTabs goes `fixed`), and the sidebar and header unmount so focus
 * cannot reach hidden chrome. In fullscreen the action bar is `inert` while
 * the preview subtree keeps its position in the tree so the Live frame is not
 * reloaded.
 */
export function WorkspaceLayout({ onClose, zIndex }: ThemerLayoutProps) {
  const isFullscreen = useThemerUIStore((state) => state.fullscreenPreview)
  const sidebarSide = useThemerSetting("sidebarSide")

  useEffect(() => {
    let disposed = false
    let unmountPreviewBridge: (() => void) | undefined
    void import("../../../utils/css-bridge-preview")
      .then((mod) => {
        if (disposed) return
        unmountPreviewBridge = mod.mountWorkspacePreviewBridge(document)
      })
      .catch((error: unknown) => {
        if (!disposed) {
          console.error(
            "[themercn] Failed to load workspace preview styles:",
            error
          )
        }
      })
    return () => {
      disposed = true
      unmountPreviewBridge?.()
    }
  }, [])
  const sidebar = !isFullscreen ? (
    <ThemerSidebar onClose={onClose} side={sidebarSide} />
  ) : null

  return (
    <div
      data-themer-ui
      data-themer-layout="workspace"
      data-sidebar-side={sidebarSide}
      data-testid="themer-ui"
      className="fixed inset-0 bg-background"
      style={{ zIndex }}
    >
      <ThemerSidebarProvider>
        {sidebarSide === "left" ? sidebar : null}
        <main
          data-themer-workspace-main=""
          className="relative flex w-full flex-1 flex-col bg-background"
        >
          {!isFullscreen && (
            <div
              data-themer-surface=""
              data-ui-isolate=""
              className="flex h-12 shrink-0 items-center justify-between border-b bg-background/95 px-4 backdrop-blur-sm"
            >
              <div className="flex items-center gap-2">
                <SidebarTrigger />
                <span className="text-sm font-medium">Preview</span>
              </div>
              <div className="flex items-center gap-1">
                <LayoutSwitcher />
                <ActionButton label="Close Themer" onClick={onClose}>
                  <X />
                </ActionButton>
              </div>
            </div>
          )}
          <div className="flex h-full flex-1 flex-col overflow-hidden">
            <div inert={isFullscreen} className="contents">
              <ActionBar />
            </div>
            <PreviewTabs />
          </div>
        </main>
        {sidebarSide === "right" ? sidebar : null}
      </ThemerSidebarProvider>
    </div>
  )
}
