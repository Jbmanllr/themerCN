import { expect, type Page } from "@playwright/test"

// Shared by the Playground specs: hydration and colours.
// The Themer UI's helpers live in themer-ui.ts.

/**
 * Waits until the page has hydrated: the Themer loader mounts its trigger (or,
 * with the panel open, its close button) only after hydration, slowly under
 * parallel load. Every Playground page mounts the Themer, so it is the
 * hydration signal for specs that never use it too. Call it after every navigation that precedes an interaction,
 * so a click or submit never lands on server HTML with no handlers attached.
 */
export async function hydrated(page: Page) {
  await expect(
    page.getByRole("button", { name: /^(Open|Close) Themer$/ }).first()
  ).toBeVisible({ timeout: 15_000 })
}

/**
 * Resolves a colour on the page (or inside `selector`, defaulting to
 * `document.body`) to sRGB `rgb(r, g, b)`, through a probe element and a canvas
 * pixel, so values compare whatever syntax the Themer or the CSS build wrote
 * them in (the build may lower oklch() to lab()).
 */
export function resolveColor(page: Page, color: string, selector?: string) {
  return page.evaluate(
    ([value, targetSelector]) => {
      const container = targetSelector
        ? document.querySelector<HTMLElement>(targetSelector)
        : document.body
      if (!container) throw new Error(`missing element: ${targetSelector}`)
      const probe = document.createElement("span")
      probe.style.color = value!
      container.append(probe)
      const computed = getComputedStyle(probe).color
      probe.remove()
      const canvas = document.createElement("canvas")
      canvas.width = canvas.height = 1
      const context = canvas.getContext("2d")!
      context.fillStyle = computed
      context.fillRect(0, 0, 1, 1)
      const [r, g, b] = context.getImageData(0, 0, 1, 1).data
      return `rgb(${r}, ${g}, ${b})`
    },
    [color, selector ?? null] as const
  )
}

/** Resolves a CSS custom property on `document.body` to sRGB `rgb(r, g, b)`. */
export const pageColor = (page: Page, variable: string) =>
  resolveColor(page, `var(${variable})`)

/** Reads an inline style property value written on `<html>`. */
export const rootStyleProp = (page: Page, property: string) =>
  page.evaluate(
    (prop) => document.documentElement.style.getPropertyValue(prop).trim(),
    property
  )
