// @vitest-environment happy-dom

import { act, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, onTestFinished, vi } from "vitest"

import { Cell, Grid, type GridEdges } from "./grid"
import { GridVertices } from "./grid-vertices"

function setup() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  // happy-dom has no layout. The frame and grid span the full row.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 300, 50)
  )
  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  return {
    container,
    render: (node: ReactNode) => act(async () => root.render(node)),
  }
}

function row(edges: GridEdges, markOverlay?: ReactNode) {
  return (
    <Grid
      columns={3}
      edges={edges}
      rules="rows cols"
      marks="brackets"
      markOverlay={markOverlay}
    >
      {[0, 100, 200].map((left) => (
        <Cell
          key={left}
          ref={(cell) => {
            if (cell)
              cell.getBoundingClientRect = () => new DOMRect(left, 0, 100, 50)
          }}
        />
      ))}
    </Grid>
  )
}

it.each(["ltr", "rtl"] as const)(
  "extends only the cell edges touching a grid-owned border in %s",
  async (direction) => {
    const { container, render } = setup()
    // A 150 × 25 grid at scale(2), with the last slot empty.
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(150)
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(25)
    const rtl = direction === "rtl"
    const cells = [
      new DOMRect(4, 4, 146, 21),
      new DOMRect(150, 4, 146, 21),
      new DOMRect(rtl ? 150 : 4, 25, 146, 21),
    ]
    await render(
      <Grid
        columns={2}
        edges="all"
        marks="dots"
        markOverlay={<GridVertices />}
        ref={(grid) => {
          if (!grid) return
          grid.style.direction = direction
          grid.style.border = "2px solid"
        }}
      >
        {cells.map((rect) => (
          <Cell
            key={`${rect.x}:${rect.y}`}
            ref={(cell) => {
              if (cell) cell.getBoundingClientRect = () => rect
            }}
          />
        ))}
      </Grid>
    )
    const corners = container.querySelectorAll<HTMLElement>(
      `[data-mark-vertex="${rtl ? "bl" : "br"}"]`
    )
    expect(
      Array.from(corners, ({ style }) => [
        style.getPropertyValue("--_gv-x"),
        style.getPropertyValue("--_gv-y"),
      ])
    ).toEqual([
      [rtl ? "0px" : "150px", "12.5px"],
      ["75px", "25px"],
    ])
  }
)

it.each(["all", "rounded"] as const)(
  "measures eight vertices only while opted in with %s edges",
  async (edges) => {
    const { container, render } = setup()
    await render(row(edges))
    expect(container.querySelector("[data-mark-layer]")).toBeNull()

    await render(row(edges, <GridVertices />))
    expect(container.querySelectorAll("[data-mark-vertex]")).toHaveLength(8)

    await render(row(edges))
    expect(container.querySelector("[data-mark-layer]")).toBeNull()
  }
)

it("measures a grid in a padded cell when the parent only provides edges", async () => {
  const { container, render } = setup()
  await render(
    <Grid edges="rounded">
      <Cell>{row("all", <GridVertices />)}</Cell>
    </Grid>
  )
  expect(container.querySelectorAll("[data-mark-vertex]")).toHaveLength(8)
})

it("keeps the inner grid on CSS marks beneath a ruled grid", async () => {
  const { container, render } = setup()
  await render(
    <Grid rules="rows cols">
      <Cell>{row("all", <GridVertices />)}</Cell>
    </Grid>
  )
  expect(container.querySelectorAll("[data-mark-layer]")).toHaveLength(1)
  expect(container.querySelector("[data-measured]")).toBeNull()
})

it("measures only the outer grid when both grids opt in without outer rules", async () => {
  const { container, render } = setup()
  await render(
    <Grid edges="all" marks="dots" markOverlay={<GridVertices />}>
      <Cell>{row("rounded", <GridVertices />)}</Cell>
    </Grid>
  )
  expect(container.querySelectorAll("[data-mark-layer]")).toHaveLength(2)
  expect(container.querySelectorAll("[data-mark-vertex]")).toHaveLength(4)
})

it.each([
  { name: "rules", outer: { rules: "rows cols" }, measuredLayers: 0 },
  {
    name: "overlay",
    outer: { markOverlay: <GridVertices /> },
    measuredLayers: 1,
  },
] as const)(
  "suspends and resumes the mounted inner grid when toggling the outer $name",
  async ({ outer, measuredLayers }) => {
    const { container, render } = setup()
    const child = <Cell>{row("rounded", <GridVertices />)}</Cell>
    const plain = (
      <Grid edges="all" marks="dots">
        {child}
      </Grid>
    )
    await render(plain)
    const inner = container.querySelector("[data-mark-layer]")
    expect(inner?.querySelectorAll("[data-mark-vertex]")).toHaveLength(8)

    await render(
      <Grid edges="all" marks="dots" {...outer}>
        {child}
      </Grid>
    )
    expect(container.querySelectorAll("[data-measured]")).toHaveLength(
      measuredLayers
    )
    expect(inner?.hasAttribute("data-measured")).toBe(false)

    await render(plain)
    expect(inner?.querySelectorAll("[data-mark-vertex]")).toHaveLength(8)
  }
)
