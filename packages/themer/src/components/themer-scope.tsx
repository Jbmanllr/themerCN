"use client"

// The Themer's CSS boundary: its precompiled CSS (src/styles/themer.css,
// built into src/generated/themer-css.ts) applies only under the
// `[data-themer]` root rendered here, and stops at `[data-themer-host]`.
//
// Contract:
// - `[data-themer]` is a bare wrapper with no class or style: `@scope` rules
//   match the root's descendants, so anything styled goes inside it.
// - The root sets `dir="ltr"` (the Themer UI, popups included, is laid out
//   left-to-right in every Host direction) and `data-themer-theme` (`"default"`
//   or `"active"`), which gates neutral default tokens on `[data-themer-surface]`
//   descendants without affecting Workspace Preview canvases.
// - Base UI popups for Themer UI controls portal into `[data-themer-portals]`
//   (marked `data-themer-surface`) through @workspace/ui's
//   PortalContainerContext, never to <body>, where the scoped CSS would not
//   reach them. Popups opened inside non-frame Workspace Preview tabs portal
//   into the sibling `[data-themer-preview-portals]` (outside
//   `data-themer-surface`, so they render in the active Theme). Both containers
//   are fixed at the viewport origin with no size and no overflow clipping, one
//   layer above the Themer UI, so popups position against the viewport and show
//   above it.
// - The <style> is injected while a Themer is mounted and removed after.

import * as React from "react"
import { PortalContainerContext } from "@workspace/ui/lib/portal-container"

import { THEMER_STYLE_ATTRIBUTE } from "../config/themer-style-attribute"
import { THEMER_CSS } from "../generated/themer-css"
import type { A11ySimulatorsState, ThemerTheme } from "../types"
import { DEFAULT_A11Y_SIMULATORS } from "../types/guardrails"
import { getA11ySimulatorAttributeProps } from "../utils/a11y-simulators"

/** Injects the Themer's CSS into <head> while the caller is mounted. */
export function useThemerStyle() {
  React.useInsertionEffect(() => {
    const style = document.createElement("style")
    style.setAttribute(THEMER_STYLE_ATTRIBUTE, "")
    style.textContent = THEMER_CSS
    document.head.append(style)
    return () => style.remove()
  }, [])
}

interface ThemerScopeProps {
  children: React.ReactNode
  /** The z-index of the popup layer; above the Themer UI's. */
  popupLayer: number
  /** Whether the Themer UI keeps its neutral default theme or follows the active Theme. */
  themerTheme?: ThemerTheme
  /** Transient OS A11y simulators stamped onto `[data-themer-preview-portals]` in Workspace. */
  previewSimulators?: A11ySimulatorsState
}

/**
 * Portal container for popups opened inside Workspace Preview tabs so they
 * stay outside `[data-themer-surface]` and render in the active Theme.
 */
const PreviewPortalContainerContext = React.createContext<HTMLElement | null>(
  null
)

/** Returns the active-Theme portal container for Workspace Preview tabs. */
export function usePreviewPortalContainer() {
  return React.useContext(PreviewPortalContainerContext)
}

/** The `[data-themer]` root, with the containers its popups portal into. */
export function ThemerScope({
  children,
  popupLayer,
  themerTheme = "default",
  previewSimulators = DEFAULT_A11Y_SIMULATORS,
}: ThemerScopeProps) {
  const [container, setContainer] = React.useState<HTMLDivElement | null>(null)
  const [previewContainer, setPreviewContainer] =
    React.useState<HTMLDivElement | null>(null)
  const previewSimProps = getA11ySimulatorAttributeProps(previewSimulators)

  return (
    <div data-themer="" data-themer-theme={themerTheme} dir="ltr">
      <PortalContainerContext value={container}>
        <PreviewPortalContainerContext value={previewContainer}>
          {children}
        </PreviewPortalContainerContext>
      </PortalContainerContext>
      <div
        ref={setPreviewContainer}
        data-themer-preview-portals=""
        {...previewSimProps}
        className="fixed top-0 left-0"
        style={{ zIndex: popupLayer }}
      />
      <div
        ref={setContainer}
        data-themer-portals=""
        data-themer-surface=""
        data-ui-isolate=""
        className="fixed top-0 left-0"
        style={{ zIndex: popupLayer }}
      />
    </div>
  )
}
