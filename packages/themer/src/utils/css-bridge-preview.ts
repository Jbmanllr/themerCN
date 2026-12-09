// Lazy Workspace Preview CSS Bridge mount helper (`generated/bridge-preview-css.ts`).
// Dynamically imported only by `WorkspaceLayout` so eager `dist/index.js` never
// bundles the ~250 KB Workspace Preview mirror stylesheet.

import { THEMER_PREVIEW_BRIDGE_ATTRIBUTE } from "../config/constants"
import { WORKSPACE_PREVIEW_BRIDGE_CSS } from "../generated/bridge-preview-css"

export { WORKSPACE_PREVIEW_BRIDGE_CSS }

interface PreviewBridgeEntry {
  style: HTMLStyleElement
  refs: number
}

const mountedPreviewBridges = new WeakMap<Document, PreviewBridgeEntry>()

function findPreviewBridgeStyle(doc: Document): HTMLStyleElement | undefined {
  const children = doc.head?.children
  if (!children) return undefined
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i]
    if (
      child &&
      "hasAttribute" in child &&
      typeof child.hasAttribute === "function" &&
      child.hasAttribute(THEMER_PREVIEW_BRIDGE_ATTRIBUTE)
    ) {
      return child as HTMLStyleElement
    }
  }
  return undefined
}

/**
 * Mounts `<style data-themer-preview-bridge>` into `doc.head` with reference
 * counting and returns an idempotent cleanup function that unmounts it once
 * the last `WorkspaceLayout` closes.
 */
export function mountWorkspacePreviewBridge(doc: Document): () => void {
  let entry = mountedPreviewBridges.get(doc)
  if (!entry || !entry.style.isConnected) {
    const existing = findPreviewBridgeStyle(doc)
    const style = existing ?? doc.createElement("style")
    if (!existing) {
      style.setAttribute(THEMER_PREVIEW_BRIDGE_ATTRIBUTE, "")
      style.textContent = WORKSPACE_PREVIEW_BRIDGE_CSS
      doc.head.appendChild(style)
    } else if (!style.textContent) {
      style.textContent = WORKSPACE_PREVIEW_BRIDGE_CSS
    }
    entry = { style, refs: 0 }
    mountedPreviewBridges.set(doc, entry)
  }

  entry.refs += 1
  let cleanedUp = false
  return () => {
    if (cleanedUp) return
    cleanedUp = true
    const current = mountedPreviewBridges.get(doc)
    if (!current) return
    current.refs = Math.max(0, current.refs - 1)
    if (current.refs === 0) {
      current.style.remove()
      mountedPreviewBridges.delete(doc)
    }
  }
}
