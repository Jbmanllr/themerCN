import { fileURLToPath } from "node:url"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, test, type Page } from "@playwright/test"

import { Cell, Grid, GridMark } from "../components/primitives/grid"
import { hydrated } from "./page"

async function renderWithBridge(page: Page, children: ReactNode) {
  await page.setContent(`<!doctype html>${renderToStaticMarkup(children)}`)
  for (const file of ["clean.css", "themer-bridge.css"]) {
    await page.addStyleTag({
      path: fileURLToPath(new URL(`../app/${file}`, import.meta.url)),
    })
  }
}

test("inline rails suppress measured extend and crop marks but keep crosshairs", async ({
  page,
}) => {
  await page.goto("/concepts/grid")
  await hydrated(page)
  await page.getByRole("combobox", { name: "Grid lab edges" }).click()
  await page.getByRole("option", { name: "Rounded" }).click()
  await page
    .locator('[aria-label="Grid parameter group"] button')
    .filter({ hasText: "Marks" })
    .click()
  await page.getByRole("switch", { name: "Auto vertices (JS)" }).click()

  // The lab exposes Rounded, which shares its clip and layer with Inline.
  const frame = page.locator(
    "[data-grid-frame]:has(> [data-mark-layer][data-measured])"
  )
  const corner = frame.locator('[data-mark-vertex="tl"]')
  await expect(corner).toBeVisible()
  await frame.evaluate((el) => {
    el.dataset.gridFrame = "inline"
    el.querySelector<HTMLElement>("[data-grid]")!.dataset.edges = "inline"
  })
  for (const finish of ["extend", "crop", "crosshair"]) {
    await frame.evaluate((el, marks) => {
      el.dataset.marks = marks
    }, finish)
    await expect(corner).toHaveCount(1)
    await expect(corner).toBeVisible({ visible: finish === "crosshair" })
  }
})

test("GridMarks follow the trailing border as auto-fit moves a line between the edge and the interior", async ({
  page,
}) => {
  const rules = ["none", "rows", "cols", "rows cols"] as const
  await renderWithBridge(
    page,
    rules.map((rule) =>
      createElement(
        Grid,
        { key: rule, edges: "all", rules: rule, min: "16rem" },
        createElement(GridMark, { col: 2, row: 3 }),
        createElement(GridMark, { col: 2, row: 3, finish: "dots" }),
        Array.from({ length: 4 }, (_, key) => createElement(Cell, { key }))
      )
    )
  )

  // (2, 3) is on the bottom edge at two columns and the inline end at one.
  for (const width of [640, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const dir of ["ltr", "rtl"]) {
      for (const stroke of [1, 2]) {
        const offsets = await page.locator("[data-grid-mark]").evaluateAll(
          (marks, { dir, stroke, single }) => {
            document.body.dir = dir
            document.body.style.setProperty("--rule-width", `${stroke}px`)
            return marks.map((mark) => {
              const grid = mark.parentElement!
              const [first, second] = grid.querySelectorAll("[data-cell]")
              const inline = (single ? grid : first!).getBoundingClientRect()
              const block = (single ? second! : grid).getBoundingClientRect()
              const box = mark.getBoundingClientRect()
              const x = box.left + box.width / 2
              const y = box.top + box.height / 2
              return [
                dir === "rtl" ? x - inline.left : inline.right - x,
                block.bottom - y,
              ]
            })
          },
          { dir, stroke, single: width === 390 }
        )
        expect(offsets, `${width}px, ${dir}, ${stroke}px rules`).toEqual(
          Array(rules.length * 2).fill([stroke / 2, stroke / 2])
        )
      }
    }
  }
})
