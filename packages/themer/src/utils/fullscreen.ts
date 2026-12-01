// Fullscreen preview, the document logic: the preview area covers the editor
// chrome (sidebar, header, action bar) and, where the browser allows it, the
// page itself goes fullscreen through the Fullscreen API on <html>.
//
// The flag lives in the Themer UI store (`fullscreenPreview`) so the Themer UI
// and the preview tab bar agree. This module never imports the store, so the
// store can call it:
// - `enterFullscreen` sets the flag at once (the CSS layout is the fallback)
//   and then asks for native fullscreen; a missing API or a refused request
//   leaves the CSS fallback in place.
// - `exitFullscreen` clears the flag and leaves native fullscreen if it is on.
// - `subscribeFullscreen` keeps the flag in step with the browser: leaving
//   native fullscreen (Esc, browser UI) fires `fullscreenchange`; in the CSS
//   fallback the browser does nothing on Esc, so a keydown listener exits,
//   unless an earlier listener already took that Esc (preventDefault).
// The React side (useFullscreenSync) is in hooks/use-fullscreen.ts.

type FullscreenKind = "native" | "fallback"

/** Whether <html> itself is natively fullscreen (another element is not ours). */
export function isNativeFullscreen(): boolean {
  return (
    typeof document !== "undefined" &&
    document.fullscreenElement != null &&
    document.fullscreenElement === document.documentElement
  )
}

export async function enterFullscreen(
  setActive: (active: boolean) => void
): Promise<FullscreenKind> {
  setActive(true)
  if (typeof document === "undefined") return "fallback"
  const root = document.documentElement
  if (
    document.fullscreenEnabled === false ||
    typeof root.requestFullscreen !== "function"
  ) {
    return "fallback"
  }
  try {
    await root.requestFullscreen()
    return "native"
  } catch {
    // Refused (no user gesture, permissions policy, iframe without
    // allowfullscreen): the CSS layout already covers the editor.
    return "fallback"
  }
}

export async function exitFullscreen(
  setActive: (active: boolean) => void
): Promise<void> {
  setActive(false)
  if (
    typeof document === "undefined" ||
    !isNativeFullscreen() ||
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
  let wasNative = isNativeFullscreen()

  const handleChange = () => {
    const native = isNativeFullscreen()
    // Only our own fullscreen counts: a video going fullscreen is not the
    // preview, but leaving ours (Esc, browser UI) must drop the flag.
    if (native) setActive(true)
    else if (wasNative) setActive(false)
    wasNative = native
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return
    if (!isActive() || isNativeFullscreen()) return
    setActive(false)
  }

  document.addEventListener("fullscreenchange", handleChange)
  document.addEventListener("keydown", handleKeyDown)
  return () => {
    document.removeEventListener("fullscreenchange", handleChange)
    document.removeEventListener("keydown", handleKeyDown)
  }
}
