"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"

export type GridVertexRole =
  "tl" | "tr" | "bl" | "br" | "t" | "b" | "l" | "r" | "x"

export type GridOuterEdge = "tl" | "tr" | "bl" | "br" | "t" | "b" | "l" | "r"

export interface GridCellBox {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

export interface GridVertex {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly role: GridVertexRole
  readonly outer?: GridOuterEdge
}

const SNAP_TOLERANCE_PX = 1
const NESTED_PARTITION_SELECTOR =
  '[data-grid][data-rules], [data-grid-frame]:has(> [data-mark-layer="vertices"])'
const GRID_TARGET_SELECTOR =
  ":scope > [data-grid], :scope > [data-grid-clip] > [data-grid]"

function hasOuterPartition(host: HTMLElement): boolean {
  // Start above the host so the grid's own vertex layer never counts.
  return Boolean(host.parentElement?.closest(NESTED_PARTITION_SELECTOR))
}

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

function isMarkOverlayChild(el: HTMLElement): boolean {
  return (
    el.hasAttribute("data-mark-layer") ||
    el.hasAttribute("data-mark-vertex") ||
    el.hasAttribute("data-grid-mark")
  )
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
): GridVertexRole | null {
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
export function computeGridVertices(
  rawBoxes: readonly GridCellBox[]
): readonly GridVertex[] {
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

  const boxes: GridCellBox[] = validBoxes.map((box) => ({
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

  const vertices: GridVertex[] = []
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

    let outer: GridOuterEdge | undefined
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
  prev: readonly GridVertex[] | null,
  next: readonly GridVertex[]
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

function measureGridVertices(grid: HTMLElement, overlayHost: HTMLElement) {
  const gridRect = grid.getBoundingClientRect()
  const hostRect =
    overlayHost === grid ? gridRect : overlayHost.getBoundingClientRect()
  const useRect =
    gridRect.width > 0 &&
    gridRect.height > 0 &&
    hostRect.width > 0 &&
    hostRect.height > 0
  const gridStyle =
    typeof getComputedStyle === "function" ? getComputedStyle(grid) : null
  const isRtl = gridStyle?.direction === "rtl"
  const hostStyle =
    overlayHost === grid
      ? gridStyle
      : useRect
        ? getComputedStyle(overlayHost)
        : null
  const hostBorderLeft =
    hostStyle !== null ? parseFloat(hostStyle.borderLeftWidth) || 0 : 0
  const hostBorderTop =
    hostStyle !== null ? parseFloat(hostStyle.borderTopWidth) || 0 : 0
  const scaleSource =
    overlayHost.offsetWidth > 0 && overlayHost.offsetHeight > 0
      ? { el: overlayHost, rect: hostRect }
      : { el: grid, rect: gridRect }
  const scaleX =
    useRect &&
    scaleSource.el.offsetWidth > 0 &&
    Math.abs(scaleSource.rect.width - scaleSource.el.offsetWidth) > 1
      ? scaleSource.rect.width / scaleSource.el.offsetWidth
      : 1
  const scaleY =
    useRect &&
    scaleSource.el.offsetHeight > 0 &&
    Math.abs(scaleSource.rect.height - scaleSource.el.offsetHeight) > 1
      ? scaleSource.rect.height / scaleSource.el.offsetHeight
      : 1
  const originX = hostRect.left + hostBorderLeft * scaleX
  const originY = hostRect.top + hostBorderTop * scaleY

  // CSS centers marks on the preceding rule. Include a grid-owned end
  // border only where the cell reaches it, leaving orphan slots untouched.
  const inlineEndWidth = parseFloat(
    (isRtl ? gridStyle?.borderLeftWidth : gridStyle?.borderRightWidth) ?? "0"
  )
  const bottomWidth = parseFloat(gridStyle?.borderBottomWidth ?? "0")
  const touchesBorder = (gap: number, width: number) =>
    width > 0 && Math.abs(gap - width) <= SNAP_TOLERANCE_PX

  const boxes: GridCellBox[] = []
  for (const child of Array.from(grid.children)) {
    if (!(child instanceof HTMLElement) || isMarkOverlayChild(child)) {
      continue
    }
    if (useRect) {
      const rect = child.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      const inlineGap = isRtl
        ? rect.left - gridRect.left
        : gridRect.right - rect.right
      const atEnd = touchesBorder(inlineGap / scaleX, inlineEndWidth)
      const left = isRtl && atEnd ? gridRect.left : rect.left
      const right = !isRtl && atEnd ? gridRect.right : rect.right
      const bottomGap = gridRect.bottom - rect.bottom
      const bottom = touchesBorder(bottomGap / scaleY, bottomWidth)
        ? gridRect.bottom
        : rect.bottom
      boxes.push({
        left: roundSubpixel((left - originX) / scaleX),
        top: roundSubpixel((rect.top - originY) / scaleY),
        right: roundSubpixel((right - originX) / scaleX),
        bottom: roundSubpixel((bottom - originY) / scaleY),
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
  return { vertices: computeGridVertices(boxes), isRtl }
}

type VertexListener = (
  vertices: readonly GridVertex[] | null,
  isRtl: boolean
) => void

/**
 * Attaches `ResizeObserver`, `MutationObserver`, and a shared ref-counted
 * `documentElement[dir]` observer to a partitioned grid element, invoking
 * `onChange(vertices, isRtl)` whenever measured subpixel vertices or computed
 * text direction change relative to `overlayHost`'s padding box. Returns a
 * teardown callback that disconnects observers and resets state to `(null, false)`.
 */
export function observeGridVertices(
  grid: HTMLElement,
  onChange: VertexListener,
  overlayHost: HTMLElement = grid
): () => void {
  if (hasOuterPartition(overlayHost)) return () => {}
  return observeVertexChanges(grid, onChange, overlayHost)
}

function observeVertexChanges(
  grid: HTMLElement,
  onChange: VertexListener,
  overlayHost: HTMLElement
): () => void {
  let prev: readonly GridVertex[] | null = null
  let prevRtl: boolean | null = null
  const update = () => {
    const { vertices: next, isRtl: nextRtl } = measureGridVertices(
      grid,
      overlayHost
    )
    if (!verticesEqual(prev, next) || prevRtl !== nextRtl) {
      prev = next
      prevRtl = nextRtl
      onChange(next, nextRtl)
    }
  }

  update()

  const ro =
    typeof ResizeObserver === "function" ? new ResizeObserver(update) : null
  if (ro !== null) {
    ro.observe(grid)
    if (overlayHost !== grid) {
      ro.observe(overlayHost)
    }
    for (const child of Array.from(grid.children)) {
      if (child instanceof HTMLElement && !isMarkOverlayChild(child)) {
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
              if (node instanceof HTMLElement && !isMarkOverlayChild(node)) {
                needsUpdate = true
                ro?.observe(node)
              }
            }
            for (const node of Array.from(record.removedNodes)) {
              if (node instanceof HTMLElement && !isMarkOverlayChild(node)) {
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
    onChange(null, false)
  }
}

/**
 * Standalone opt-in Client Component overlay (`data-mark-layer="vertices"`)
 * passed via `<Grid markOverlay={<GridVertices />} />`. Discovers its sibling
 * `[data-grid]` inside `[data-grid-frame]` and paints measured subpixel
 * topological vertices across all outer corners, T-junctions, and 4-way crosses.
 */
export function GridVertices() {
  const layerRef = useRef<HTMLDivElement | null>(null)
  const [state, setState] = useState<{
    readonly vertices: readonly GridVertex[] | null
    readonly isRtl: boolean
  }>({ vertices: null, isRtl: false })

  useEffect(() => {
    const layer = layerRef.current
    const host = layer?.parentElement
    if (!host) return

    let observedGrid: HTMLElement | null = null
    let teardownGrid: (() => void) | null = null

    const handleChange: VertexListener = (nextVertices, nextRtl) => {
      setState({ vertices: nextVertices, isRtl: nextRtl })
    }

    const bind = () => {
      const next = hasOuterPartition(host)
        ? null
        : host.querySelector(GRID_TARGET_SELECTOR)
      const nextGrid = next instanceof HTMLElement ? next : null
      if (nextGrid === observedGrid) return
      teardownGrid?.()
      observedGrid = nextGrid
      teardownGrid =
        nextGrid === null
          ? null
          : observeVertexChanges(nextGrid, handleChange, host)
    }

    bind()

    const hostObserver =
      typeof MutationObserver === "function" ? new MutationObserver(bind) : null
    hostObserver?.observe(host, { childList: true })
    // An outer grid can toggle rules or its overlay without remounting this layer.
    for (
      let el = host.parentElement;
      hostObserver && el;
      el = el.parentElement
    ) {
      if (el.hasAttribute("data-grid")) {
        hostObserver.observe(el, { attributeFilter: ["data-rules"] })
      } else if (el.hasAttribute("data-grid-frame")) {
        hostObserver.observe(el, { childList: true })
      }
    }

    return () => {
      hostObserver?.disconnect()
      teardownGrid?.()
      teardownGrid = null
      observedGrid = null
    }
  }, [])

  const { vertices, isRtl } = state

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      data-mark-layer="vertices"
      dir={isRtl ? "rtl" : undefined}
      data-measured={vertices !== null ? "true" : undefined}
      className="pointer-events-none absolute inset-0 z-10"
    >
      {vertices?.map((v) => (
        <span
          key={v.key}
          data-mark-vertex={v.role}
          data-mark-outer={v.outer}
          style={
            {
              "--_gv-x": `${v.x}px`,
              "--_gv-y": `${v.y}px`,
            } as CSSProperties
          }
          className="pointer-events-none absolute"
        />
      ))}
    </div>
  )
}
