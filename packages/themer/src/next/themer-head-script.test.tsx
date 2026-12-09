// @vitest-environment happy-dom

// The Next Host's pre-paint restore: a plain inline script carrying exactly
// the head-script string in the server HTML, which hydrates without a
// warning; and, when the document renders again on the client (a not-found
// page under next dev), a data block React does not warn about and the
// browser never runs. These checks fail if the script stops being a raw
// element (next/script's inline `beforeInteractive` need not run before first
// paint), if its body drifts from getThemerHeadScript for the given
// namespace, or if a client render brings back React's "Encountered a script
// tag" warning. The string is built once per namespace for the module's
// life (the paths ADR's Page load contract), so the build counts fail if a
// render builds it again, or if two namespaces share one string.
import { act } from "react"
import { createRoot, hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { getThemerHeadScript } from "../head-script"
import { ThemerHeadScript } from "./index"

vi.mock("../head-script", async (importOriginal) => {
  const real = await importOriginal<typeof import("../head-script")>()
  return { ...real, getThemerHeadScript: vi.fn(real.getThemerHeadScript) }
})

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement
let consoleError: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  container = document.createElement("div")
  document.body.append(container)
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  consoleError.mockRestore()
})

it("puts the restore code in the server HTML as a raw inline script", () => {
  expect(renderToString(<ThemerHeadScript />)).toBe(
    `<script id="themer-head-script">${getThemerHeadScript()}</script>`
  )
})

it("restores the Host's storage namespace", () => {
  expect(renderToString(<ThemerHeadScript storageNamespace="shop" />)).toBe(
    `<script id="themer-head-script">${getThemerHeadScript({ storageNamespace: "shop" })}</script>`
  )
})

it("hydrates the server's script as it is, without a warning", async () => {
  container.innerHTML = renderToString(<ThemerHeadScript />)
  const script = container.querySelector("script")

  await act(async () => {
    root = hydrateRoot(container, <ThemerHeadScript />)
  })

  expect(container.querySelector("script")).toBe(script)
  expect(script?.textContent).toBe(getThemerHeadScript())
  expect(consoleError).not.toHaveBeenCalled()
})

it("renders an inert data block, without a warning, when drawn on the client", async () => {
  root = createRoot(container)
  await act(async () => root?.render(<ThemerHeadScript />))

  expect(container.querySelector("script")?.type).toBe("application/json")
  expect(consoleError).not.toHaveBeenCalled()
})

it("builds the default namespace's string once, named or not", async () => {
  // A fresh module, so no earlier test's string is cached.
  vi.resetModules()
  const fresh = await import("./index")
  const { getThemerHeadScript: build } = await import("../head-script")

  const unnamed = renderToString(<fresh.ThemerHeadScript />)
  const named = renderToString(
    <fresh.ThemerHeadScript storageNamespace="themercn" />
  )

  expect(vi.mocked(build)).toHaveBeenCalledTimes(1)
  expect(named).toBe(unnamed)
})

it("gives each namespace its own string", () => {
  const first = renderToString(<ThemerHeadScript storageNamespace="first" />)
  const second = renderToString(<ThemerHeadScript storageNamespace="second" />)

  expect(first).toContain(JSON.stringify("first:editor"))
  expect(first).not.toContain("second:")
  expect(second).toContain(JSON.stringify("second:editor"))
  expect(second).not.toContain("first:")
})

it("escapes hostile namespaces inside the inline script tag", () => {
  const html = renderToString(
    <ThemerHeadScript storageNamespace="tenant</script><img src=x>" />
  )
  expect(html.match(/<\/script>/g)).toHaveLength(1)
  expect(html).not.toContain("<img")
})

it("bounds the head-script cache with LRU eviction across many namespaces", async () => {
  vi.resetModules()
  const fresh = await import("./index")
  const { getThemerHeadScript: build } = await import("../head-script")

  // Populate hot entry + 128 distinct entries (129 total -> evicts least recently used).
  renderToString(<fresh.ThemerHeadScript storageNamespace="hot-ns" />)
  renderToString(<fresh.ThemerHeadScript storageNamespace="cold-ns" />)
  for (let i = 0; i < 126; i += 1) {
    renderToString(<fresh.ThemerHeadScript storageNamespace={`tenant-${i}`} />)
  }
  // Touch hot-ns to refresh recency so cold-ns is the LRU entry.
  renderToString(<fresh.ThemerHeadScript storageNamespace="hot-ns" />)
  expect(vi.mocked(build)).toHaveBeenCalledTimes(128)

  // Adding one more namespace evicts cold-ns, keeping hot-ns cached.
  renderToString(<fresh.ThemerHeadScript storageNamespace="tenant-overflow" />)
  expect(vi.mocked(build)).toHaveBeenCalledTimes(129)

  // hot-ns hits cache (no new build); cold-ns was evicted (rebuilds).
  renderToString(<fresh.ThemerHeadScript storageNamespace="hot-ns" />)
  expect(vi.mocked(build)).toHaveBeenCalledTimes(129)

  renderToString(<fresh.ThemerHeadScript storageNamespace="cold-ns" />)
  expect(vi.mocked(build)).toHaveBeenCalledTimes(130)
})
