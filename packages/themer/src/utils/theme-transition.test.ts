// @vitest-environment happy-dom
// Proves runThemeTransition against the real DOM: the update is committed
// synchronously, unanimated, when the View Transitions API is missing or the
// user prefers reduced motion; otherwise the reveal starts at the click point
// (the centre without one) and commits the update synchronously; and an older
// transition finishing never clears a newer one's origin.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  runThemeTransition,
  THEME_TRANSITION_ATTRIBUTE,
  THEME_TRANSITION_X,
  THEME_TRANSITION_Y,
} from "./theme-transition"

function stubTransitionDom({
  viewTransitions = true,
  reducedMotion = false,
}: { viewTransitions?: boolean; reducedMotion?: boolean } = {}) {
  const finishers: (() => void)[] = []
  const startViewTransition = vi.fn((callback: () => void) => {
    callback()
    return {
      finished: new Promise<void>((resolve) => {
        finishers.push(resolve)
      }),
    }
  })

  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width: 1000, height: 500 })

  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: reducedMotion,
        media: query,
      }) as MediaQueryList
  )

  const doc = document as unknown as {
    startViewTransition?: typeof startViewTransition
  }
  if (viewTransitions) {
    doc.startViewTransition = startViewTransition
  } else {
    delete doc.startViewTransition
  }

  return {
    startViewTransition,
    finish: (index = finishers.length - 1) => finishers[index]?.(),
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  document.documentElement.removeAttribute(THEME_TRANSITION_ATTRIBUTE)
  document.documentElement.style.removeProperty(THEME_TRANSITION_X)
  document.documentElement.style.removeProperty(THEME_TRANSITION_Y)
})

afterEach(() => {
  delete (document as unknown as { startViewTransition?: unknown })
    .startViewTransition
  vi.restoreAllMocks()
})

describe("runThemeTransition", () => {
  it("commits the update synchronously, unanimated, when the View Transitions API is missing", () => {
    stubTransitionDom({ viewTransitions: false })
    const update = vi.fn()

    expect(runThemeTransition(update, { x: 10, y: 10 })).toBe(false)
    expect(update).toHaveBeenCalledOnce()
    expect(
      document.documentElement.hasAttribute(THEME_TRANSITION_ATTRIBUTE)
    ).toBe(false)
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_X)
    ).toBe("")
  })

  it("commits the update synchronously, unanimated, when the user prefers reduced motion", () => {
    const dom = stubTransitionDom({ reducedMotion: true })
    const update = vi.fn()

    expect(runThemeTransition(update)).toBe(false)
    expect(update).toHaveBeenCalledOnce()
    expect(dom.startViewTransition).not.toHaveBeenCalled()
    expect(
      document.documentElement.hasAttribute(THEME_TRANSITION_ATTRIBUTE)
    ).toBe(false)
  })

  it("reveals from the click point and commits the update synchronously", async () => {
    const dom = stubTransitionDom()
    const update = vi.fn()

    expect(runThemeTransition(update, { x: 250, y: 125 })).toBe(true)
    expect(update).toHaveBeenCalledOnce()
    expect(
      document.documentElement.hasAttribute(THEME_TRANSITION_ATTRIBUTE)
    ).toBe(true)
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_X)
    ).toBe("25%")
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_Y)
    ).toBe("25%")

    dom.finish()
    await settle()
    expect(
      document.documentElement.hasAttribute(THEME_TRANSITION_ATTRIBUTE)
    ).toBe(false)
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_X)
    ).toBe("")
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_Y)
    ).toBe("")
  })

  it("reveals from the centre without a point", () => {
    stubTransitionDom()
    runThemeTransition(() => {})
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_X)
    ).toBe("50%")
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_Y)
    ).toBe("50%")
  })

  it("leaves a newer transition's origin in place when an older one ends", async () => {
    const dom = stubTransitionDom()
    runThemeTransition(() => {}, { x: 100, y: 100 })
    runThemeTransition(() => {}, { x: 900, y: 100 })

    dom.finish(0)
    await settle()
    expect(
      document.documentElement.hasAttribute(THEME_TRANSITION_ATTRIBUTE)
    ).toBe(true)
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_X)
    ).toBe("90%")

    dom.finish(1)
    await settle()
    expect(
      document.documentElement.hasAttribute(THEME_TRANSITION_ATTRIBUTE)
    ).toBe(false)
  })

  it("clamps points outside the viewport", () => {
    stubTransitionDom()
    runThemeTransition(() => {}, { x: -20, y: 900 })
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_X)
    ).toBe("0%")
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_Y)
    ).toBe("100%")
  })

  it("skips the View Transition when animate is false", () => {
    const dom = stubTransitionDom()
    const update = vi.fn()

    expect(runThemeTransition(update, { x: 100, y: 100 }, false)).toBe(false)
    expect(update).toHaveBeenCalledOnce()
    expect(dom.startViewTransition).not.toHaveBeenCalled()
    expect(
      document.documentElement.hasAttribute(THEME_TRANSITION_ATTRIBUTE)
    ).toBe(false)
  })

  it("cleans up attributes and still runs update when startViewTransition throws", () => {
    stubTransitionDom()
    const doc = document as unknown as { startViewTransition?: () => never }
    doc.startViewTransition = () => {
      throw new Error("transition aborted")
    }
    const update = vi.fn()

    expect(runThemeTransition(update, { x: 200, y: 100 })).toBe(false)
    expect(update).toHaveBeenCalledOnce()
    expect(
      document.documentElement.hasAttribute(THEME_TRANSITION_ATTRIBUTE)
    ).toBe(false)
    expect(
      document.documentElement.style.getPropertyValue(THEME_TRANSITION_X)
    ).toBe("")
  })
})
