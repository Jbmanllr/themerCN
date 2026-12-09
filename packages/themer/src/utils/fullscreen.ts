// Fullscreen preview, the document logic: the preview area covers the editor
// chrome (sidebar, header, action bar) and, where the browser allows it, the
// page itself goes fullscreen through the Fullscreen API on <html>.
//
// The flag lives in the Themer UI store (`fullscreenPreview`) so the Themer UI
// and the preview tab bar agree. This module never imports the store, so the
// store can call it:
// - Tracks whether Themer itself initiated native fullscreen (`ownedNative`) so
//   closing or unmounting Themer never exits a Host-owned fullscreen session
//   and Host fullscreen on `<html>` is never hijacked as Themer preview state.
// - `enterFullscreen` sets the flag at once (the CSS layout is the fallback)
//   and then asks for native fullscreen unless the document already holds a
//   Host-owned fullscreen session; a missing API or a refused request leaves
//   the CSS fallback in place.
// - `exitFullscreen` clears the flag and leaves native fullscreen ONLY when
//   Themer owns it.
// - `subscribeFullscreen` keeps the flag in step with the browser: leaving
//   Themer-owned native fullscreen (Esc, browser UI) fires `fullscreenchange`;
//   in the CSS fallback the browser does nothing on Esc, so a keydown listener
//   exits, unless an earlier listener already took that Esc (preventDefault).
// The React side (useFullscreenSync) is in hooks/use-fullscreen.ts.

type FullscreenKind = "native" | "fallback"

let ownedNative = false
let pendingRequest = false
let requestSeq = 0

/** Whether <html> itself is natively fullscreen (another element is not ours). */
function isNativeFullscreen(): boolean {
  return (
    typeof document !== "undefined" &&
    document.fullscreenElement != null &&
    document.fullscreenElement === document.documentElement
  )
}

/** Whether Themer currently owns an active native fullscreen session on `<html>`. */
export function isThemerOwnedNativeFullscreen(): boolean {
  return ownedNative && isNativeFullscreen()
}

export async function enterFullscreen(
  setActive: (active: boolean) => void
): Promise<FullscreenKind> {
  setActive(true)
  if (typeof document === "undefined") return "fallback"
  // Never hijack an existing Host-owned fullscreen session; use CSS fallback.
  if (document.fullscreenElement != null) return "fallback"
  const root = document.documentElement
  if (
    document.fullscreenEnabled === false ||
    typeof root.requestFullscreen !== "function"
  ) {
    return "fallback"
  }
  const seq = ++requestSeq
  pendingRequest = true
  try {
    await root.requestFullscreen()
    if (seq !== requestSeq) {
      // Cancelled by exitFullscreen while requestFullscreen was in flight.
      ownedNative = false
      if (
        isNativeFullscreen() &&
        typeof document.exitFullscreen === "function"
      ) {
        try {
          await document.exitFullscreen()
        } catch {
          // Already left; nothing to undo.
        }
      }
      return "fallback"
    }
    if (isNativeFullscreen()) {
      ownedNative = true
      return "native"
    }
    ownedNative = false
    return "fallback"
  } catch {
    // Refused (no user gesture, permissions policy, iframe without
    // allowfullscreen): the CSS layout already covers the editor.
    ownedNative = false
    return "fallback"
  } finally {
    if (seq === requestSeq) {
      pendingRequest = false
    }
  }
}

export async function exitFullscreen(
  setActive: (active: boolean) => void
): Promise<void> {
  requestSeq += 1
  pendingRequest = false
  setActive(false)
  const shouldExitNative = ownedNative && isNativeFullscreen()
  ownedNative = false
  if (
    !shouldExitNative ||
    typeof document === "undefined" ||
    typeof document.exitFullscreen !== "function"
  ) {
    return
  }
  try {
    await document.exitFullscreen()
  } catch {
    // Already left (the browser raced us); nothing to undo.
  }
}

export function subscribeFullscreen(
  isActive: () => boolean,
  setActive: (active: boolean) => void
): () => void {
  if (typeof document === "undefined") return () => {}

  const handleChange = () => {
    const native = isNativeFullscreen()
    if (native) {
      // Only adopt native fullscreen that Themer requested; never hijack a
      // Host-initiated fullscreen session on <html>.
      if (pendingRequest || ownedNative) {
        ownedNative = true
        setActive(true)
      }
    } else if (ownedNative) {
      ownedNative = false
      setActive(false)
    }
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return
    if (!isActive() || (ownedNative && isNativeFullscreen())) return
    setActive(false)
  }

  document.addEventListener("fullscreenchange", handleChange)
  document.addEventListener("keydown", handleKeyDown)
  return () => {
    document.removeEventListener("fullscreenchange", handleChange)
    document.removeEventListener("keydown", handleKeyDown)
  }
}
