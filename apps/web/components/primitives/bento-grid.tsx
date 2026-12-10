"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
} from "react"

import { cn } from "@workspace/ui/lib/utils"

export type BentoGridVariant = "gapped" | "seamless"
export type BentoGridMarks =
  "none" | "extend" | "crosshair" | "brackets" | "crop" | "dots"
export type BentoGridMarkScope = "all" | "corners"
export type BentoGridVertexRole =
  "tl" | "tr" | "bl" | "br" | "t" | "b" | "l" | "r" | "x"
export type BentoGridOuterEdge =
  "tl" | "tr" | "bl" | "br" | "t" | "b" | "l" | "r"

export interface BentoCellBox {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

export interface BentoGridVertex {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly role: BentoGridVertexRole
  readonly outer?: BentoGridOuterEdge
}

export interface BentoGridProps extends ComponentProps<"div"> {
  /** Shared single-seam (`seamless`) or spaced (`gapped`) layout. */
  variant?: BentoGridVariant
  /**
   * Corner & intersection finish (`seamless` only): `"none"`, `"extend"`,
   * `"crosshair"`, `"brackets"`, `"crop"`, or `"dots"`.
   * Inherits scoped border width and color tokens (`--mark-width`,
   * `--mark-color`, `--mark-size`, `--mark-offset`).
   */
  marks?: BentoGridMarks
  /**
   * Which vertices receive marks (`seamless` only, default `"all"`):
   * - `"all"`: outer corners plus every inner T-junction (`┬ ┴ ├ ┤`) and 4-way
   *   cross (`┼`), adapting automatically to responsive spans via `ResizeObserver`.
   * - `"corners"`: four outer vertices only (pure CSS, zero observer).
   */
  markScope?: BentoGridMarkScope
  /**
   * Strip outer border & outer border-radius (`seamless` only) so the grid
   * sits flush inside `<SectionContent frame="flush">` with zero double borders.
   */
  flush?: boolean
  /**
   * Optional classes applied to the outer `[data-grid-frame="rounded"]` wrapper
   * rendered for standalone rounded seamless grids (`mt-*`, `col-span-*`, etc.).
   */
  frameClassName?: string
}

const STATIC_CORNERS = ["tl", "tr", "bl", "br"] as const
const SNAP_TOLERANCE_PX = 1

const dirListeners = new Set<() => void>()
let dirObserver: MutationObserver | null = null

function subscribeDocumentDir(listener: () => void): () => void {
  dirListeners.add(listener)
  if (
    dirObserver === null &&
    typeof document !== "undefined" &&
    typeof MutationObserver === "function"
  ) {
    dirObserver = new MutationObserver(() => {
      for (const cb of dirListeners) cb()
    })
    dirObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["dir"],
    })
  }
  return () => {
    dirListeners.delete(listener)
    if (dirListeners.size === 0 && dirObserver !== null) {
      dirObserver.disconnect()
      dirObserver = null
    }
  }
}

function roundSubpixel(value: number): number {
  return Math.round(value * 64) / 64
}

function snapAxis(values: readonly number[]): Map<number, number> {
  const sorted = Array.from(new Set(values)).sort((a, b) => a - b)
  const map = new Map<number, number>()
  let clusterStart: number | undefined
  let cluster: number[] = []

  const flush = () => {
    if (cluster.length === 0) return
    const avg = roundSubpixel(
      cluster.reduce((acc, v) => acc + v, 0) / cluster.length
    )
    for (const v of cluster) map.set(v, avg)
  }

  for (const v of sorted) {
    if (clusterStart === undefined || v - clusterStart > SNAP_TOLERANCE_PX) {
      flush()
      clusterStart = v
      cluster = [v]
    } else {
      cluster.push(v)
    }
  }
  flush()
  return map
}

function resolveVertexRole(
  up: boolean,
  right: boolean,
  down: boolean,
  left: boolean
): BentoGridVertexRole | null {
  if (up && right && down && left) return "x"
  if (left && right && down && !up) return "t"
  if (left && right && up && !down) return "b"
  if (up && down && right && !left) return "l"
  if (up && down && left && !right) return "r"
  if (right && down && !up && !left) return "tl"
  if (left && down && !up && !right) return "tr"
  if (right && up && !down && !left) return "bl"
  if (left && up && !down && !right) return "br"
  return null
}

/**
 * Pure topological vertex solver for arbitrary responsive CSS Grid layouts
 * (including `col-span-*`, `row-span-*`, and trailing orphan slots). Returns
 * every unique outer corner, perimeter T-junction, interior T-junction, and
 * interior 4-way cross with exact open-edge exposure for `extend` / `crop`.
 */
export function computeBentoVertices(
  rawBoxes: readonly BentoCellBox[]
): readonly BentoGridVertex[] {
  const validBoxes = rawBoxes.filter(
    (box) => box.right > box.left && box.bottom > box.top
  )
  if (validBoxes.length === 0) return []

  const xs: number[] = []
  const ys: number[] = []
  for (const box of validBoxes) {
    xs.push(box.left, box.right)
    ys.push(box.top, box.bottom)
  }
  const snapX = snapAxis(xs)
  const snapY = snapAxis(ys)

  const boxes: BentoCellBox[] = validBoxes.map((box) => ({
    left: snapX.get(box.left) ?? box.left,
    right: snapX.get(box.right) ?? box.right,
    top: snapY.get(box.top) ?? box.top,
    bottom: snapY.get(box.bottom) ?? box.bottom,
  }))

  const pointMap = new Map<string, { x: number; y: number }>()
  for (const box of boxes) {
    for (const [x, y] of [
      [box.left, box.top],
      [box.right, box.top],
      [box.left, box.bottom],
      [box.right, box.bottom],
    ] as const) {
      const key = `${x}:${y}`
      if (!pointMap.has(key)) {
        pointMap.set(key, { x, y })
      }
    }
  }

  const vertices: BentoGridVertex[] = []
  for (const [key, { x, y }] of pointMap) {
    let up = false
    let down = false
    let left = false
    let right = false
    let blockedUp = false
    let blockedDown = false
    let blockedLeft = false
    let blockedRight = false

    for (const box of boxes) {
      if (box.left === x || box.right === x) {
        if (box.top < y && box.bottom >= y) up = true
        if (box.top <= y && box.bottom > y) down = true
      }
      if (box.top === y || box.bottom === y) {
        if (box.left < x && box.right >= x) left = true
        if (box.left <= x && box.right > x) right = true
      }
      if (box.left < x && box.right > x) {
        if (box.top < y && box.bottom >= y) blockedUp = true
        if (box.top <= y && box.bottom > y) blockedDown = true
      }
      if (box.top < y && box.bottom > y) {
        if (box.left < x && box.right >= x) blockedLeft = true
        if (box.left <= x && box.right > x) blockedRight = true
      }
    }

    const role = resolveVertexRole(up, right, down, left)
    if (role === null) continue

    let outer: BentoGridOuterEdge | undefined
    if (role === "tl" || role === "tr" || role === "bl" || role === "br") {
      outer = role
    } else if (role === "t" && !blockedUp) {
      outer = "t"
    } else if (role === "b" && !blockedDown) {
      outer = "b"
    } else if (role === "l" && !blockedLeft) {
      outer = "l"
    } else if (role === "r" && !blockedRight) {
      outer = "r"
    }

    vertices.push({ key, x, y, role, outer })
  }

  return vertices.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x))
}

function verticesEqual(
  prev: readonly BentoGridVertex[] | null,
  next: readonly BentoGridVertex[]
): boolean {
  if (prev === null || prev.length !== next.length) return false
  for (let i = 0; i < prev.length; i++) {
    const a = prev[i]
    const b = next[i]
    if (
      a === undefined ||
      b === undefined ||
      a.key !== b.key ||
      a.role !== b.role ||
      a.outer !== b.outer
    ) {
      return false
    }
  }
  return true
}

function measureGridVertices(grid: HTMLDivElement): readonly BentoGridVertex[] {
  const gridRect = grid.getBoundingClientRect()
  const useRect = gridRect.width > 0 && gridRect.height > 0
  const style = useRect ? getComputedStyle(grid) : null
  const borderLeft = style !== null ? parseFloat(style.borderLeftWidth) || 0 : 0
  const borderTop = style !== null ? parseFloat(style.borderTopWidth) || 0 : 0
  const scaleX =
    useRect &&
    grid.offsetWidth > 0 &&
    Math.abs(gridRect.width - grid.offsetWidth) > 1
      ? gridRect.width / grid.offsetWidth
      : 1
  const scaleY =
    useRect &&
    grid.offsetHeight > 0 &&
    Math.abs(gridRect.height - grid.offsetHeight) > 1
      ? gridRect.height / grid.offsetHeight
      : 1
  const originX = gridRect.left + borderLeft * scaleX
  const originY = gridRect.top + borderTop * scaleY

  const boxes: BentoCellBox[] = []
  for (const child of Array.from(grid.children)) {
    if (
      !(child instanceof HTMLElement) ||
      child.hasAttribute("data-grid-mark")
    ) {
      continue
    }
    if (useRect) {
      const rect = child.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      boxes.push({
        left: roundSubpixel((rect.left - originX) / scaleX),
        top: roundSubpixel((rect.top - originY) / scaleY),
        right: roundSubpixel((rect.right - originX) / scaleX),
        bottom: roundSubpixel((rect.bottom - originY) / scaleY),
      })
    } else {
      if (child.offsetWidth === 0 || child.offsetHeight === 0) continue
      boxes.push({
        left: child.offsetLeft,
        top: child.offsetTop,
        right: child.offsetLeft + child.offsetWidth,
        bottom: child.offsetTop + child.offsetHeight,
      })
    }
  }
  return computeBentoVertices(boxes)
}

/**
 * Attaches `ResizeObserver`, `MutationObserver`, and a shared ref-counted
 * `documentElement[dir]` observer to a seamless `BentoGrid` element, invoking
 * `onChange` whenever measured subpixel vertices change. Returns a teardown
 * callback that disconnects observers and resets state to `null`.
 */
export function observeBentoGridVertices(
  grid: HTMLDivElement,
  onChange: (vertices: readonly BentoGridVertex[] | null) => void
): () => void {
  // 1-level nesting guard: nested seamless grids degrade to gapped with hidden marks.
  if (grid.parentElement?.closest('[data-grid="seamless"]') !== null) {
    return () => {}
  }

  let prev: readonly BentoGridVertex[] | null = null
  const update = () => {
    const next = measureGridVertices(grid)
    if (!verticesEqual(prev, next)) {
      prev = next
      onChange(next)
    }
  }

  update()

  const ro =
    typeof ResizeObserver === "function" ? new ResizeObserver(update) : null
  if (ro !== null) {
    ro.observe(grid)
    for (const child of Array.from(grid.children)) {
      if (
        child instanceof HTMLElement &&
        !child.hasAttribute("data-grid-mark")
      ) {
        ro.observe(child)
      }
    }
  }

  const mo =
    typeof MutationObserver === "function"
      ? new MutationObserver((records) => {
          let needsUpdate = false
          for (const record of records) {
            if (record.type === "attributes") {
              needsUpdate = true
              continue
            }
            for (const node of Array.from(record.addedNodes)) {
              if (
                node instanceof HTMLElement &&
                !node.hasAttribute("data-grid-mark")
              ) {
                needsUpdate = true
                ro?.observe(node)
              }
            }
            for (const node of Array.from(record.removedNodes)) {
              if (
                node instanceof HTMLElement &&
                !node.hasAttribute("data-grid-mark")
              ) {
                needsUpdate = true
                ro?.unobserve(node)
              }
            }
          }
          if (needsUpdate) update()
        })
      : null
  mo?.observe(grid, {
    childList: true,
    attributes: true,
    attributeFilter: ["dir"],
  })

  const unsubDir = subscribeDocumentDir(update)

  return () => {
    ro?.disconnect()
    mo?.disconnect()
    unsubDir()
    onChange(null)
  }
}

/**
 * Opt-in Local Primitive for shared-border grids (`data-grid`) and optional
 * corner / inner-intersection finishes (`data-grid-marks`). Never applied to
 * `<html>`.
 */
export function BentoGrid({
  variant = "gapped",
  marks = "none",
  markScope = "all",
  flush = false,
  frameClassName,
  className,
  style,
  ref,
  children,
  ...props
}: BentoGridProps) {
  const activeMarks =
    variant === "seamless" && marks !== "none" ? marks : undefined
  const isFlush = variant === "seamless" && flush
  const isStandaloneRounded =
    variant === "seamless" && activeMarks === undefined && !isFlush
  const observeIntersections =
    activeMarks !== undefined && markScope === "all" && !isFlush

  const gridElRef = useRef<HTMLDivElement | null>(null)
  const [measuredVertices, setMeasuredVertices] = useState<
    readonly BentoGridVertex[] | null
  >(null)

  const setGridRef = useCallback(
    (node: HTMLDivElement | null) => {
      gridElRef.current = node
      if (typeof ref === "function") {
        ref(node)
      } else if (ref !== null && ref !== undefined) {
        ref.current = node
      }
    },
    [ref]
  )

  useEffect(() => {
    if (!observeIntersections) return
    const grid = gridElRef.current
    if (grid === null) return
    return observeBentoGridVertices(grid, setMeasuredVertices)
  }, [observeIntersections])

  const activeVertices = observeIntersections ? measuredVertices : null

  const grid = (
    <div
      ref={setGridRef}
      data-grid={variant}
      data-grid-marks={activeMarks}
      data-grid-flush={isFlush ? "true" : undefined}
      className={cn("grid", className)}
      style={isStandaloneRounded ? undefined : style}
      {...props}
    >
      {children}
      {activeMarks !== undefined &&
        (activeVertices !== null
          ? activeVertices.map((vertex) => (
              <span
                key={vertex.key}
                aria-hidden="true"
                data-grid-mark={vertex.role}
                data-grid-vertex="true"
                data-grid-outer={vertex.outer}
                style={
                  {
                    "--_gv-x": `${vertex.x}px`,
                    "--_gv-y": `${vertex.y}px`,
                  } as CSSProperties
                }
                className="pointer-events-none absolute z-10"
              />
            ))
          : STATIC_CORNERS.map((pos) => (
              <span
                key={pos}
                aria-hidden="true"
                data-grid-mark={pos}
                className="pointer-events-none absolute z-10"
              />
            )))}
    </div>
  )

  if (isStandaloneRounded) {
    return (
      <div data-grid-frame="rounded" className={frameClassName} style={style}>
        {grid}
      </div>
    )
  }

  return grid
}
