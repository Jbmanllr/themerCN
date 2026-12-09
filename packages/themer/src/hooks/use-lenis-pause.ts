"use client"

// Keeps the editor's native scrolling working in a Host app that uses Lenis
// smooth scroll. Called by ThemerRoot while a Themer UI that hides the page
// is open (Workspace, modal mobile drawer); in-place layouts leave the page's
// scrolling alone. In a Host app without Lenis it does nothing.

import { useEffect } from "react"

interface LenisLike {
  readonly isStopped?: boolean
  stop: () => void
  start: () => void
}

function findLenis(): LenisLike | null {
  const w = window as typeof window & {
    lenis?: Partial<LenisLike>
    __lenis?: Partial<LenisLike>
  }
  const lenis = w.lenis ?? w.__lenis
  return lenis &&
    typeof lenis.stop === "function" &&
    typeof lenis.start === "function"
    ? (lenis as LenisLike)
    : null
}

/**
 * Pauses Lenis smooth scroll while `active`, so native scroll works inside
 * the Themer UI. Looks for the Lenis instance on `window.lenis` or
 * `window.__lenis`; calls `stop()` once per open and `start()` once per close
 * (or unmount) on the exact instance that was stopped.
 */
export function useLenisPause(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined

    const lenis = findLenis()
    if (!lenis || lenis.isStopped === true) return undefined
    lenis.stop()
    return () => lenis.start()
  }, [active])
}
