// @vitest-environment happy-dom

// FontPicker UI wiring: trigger accessibility, Host CSS variable resolution,
// and delegating selection loading/cancellation to createFontSelectionController
// (whose ticket, timeout, and stylesheet ref-count handoff invariants are
// tested directly in utils/font-links.test.ts).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const selections = vi.hoisted(() => ({
  pending: [] as {
    family: string
    commit: () => void
    supersede: () => void
  }[],
  cancelled: 0,
}))

vi.mock("../../utils/font-links", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/font-links")>()),
  acquireFontPreview: () => () => {},
  createFontSelectionController: () => ({
    select: (font: { family: string }, onCommit: (loaded: boolean) => void) =>
      new Promise((resolve) => {
        selections.pending.push({
          family: font.family,
          commit: () => {
            onCommit(true)
            resolve({ status: "committed", loaded: true })
          },
          supersede: () => resolve({ status: "superseded" }),
        })
      }),
    cancel: () => {
      selections.cancelled += 1
    },
  }),
}))

import { getPopularFonts } from "../../utils/font-catalog-data"
import { buildFontFamily } from "../../utils/font-names"
import { FontPicker } from "./font-picker"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const [first, second] = getPopularFonts("sans-serif")
if (!first || !second) throw new Error("the picker needs two popular fonts")

let root: Root | null = null
let container: HTMLDivElement
const onChange = vi.fn<(font: string) => void>()

async function mountPicker(value = "Lora, serif") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root?.render(
      <QueryClientProvider client={client}>
        <FontPicker
          value={value}
          onChange={onChange}
          category="sans"
          label="Sans-serif"
        />
      </QueryClientProvider>
    )
  )
}

async function openPicker() {
  await mountPicker()
  const trigger =
    container.querySelector<HTMLButtonElement>('[role="combobox"]')
  if (!trigger) throw new Error("no picker trigger")
  await act(async () => trigger.click())
  await vi.waitFor(() => expect(row(first!.family)).not.toBeNull())
}

function row(family: string) {
  return document.querySelector<HTMLElement>(
    `[cmdk-item][data-value="${family}"]`
  )
}

async function pick(family: string) {
  const item = row(family)
  if (!item) throw new Error(`no row for ${family}`)
  await act(async () => item.click())
}

const pendingFor = (family: string) => {
  const entry = selections.pending.find((item) => item.family === family)
  if (!entry) throw new Error(`no selection started for ${family}`)
  return entry
}

beforeEach(() => {
  selections.pending.length = 0
  selections.cancelled = 0
  onChange.mockReset()
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  document.body.innerHTML = ""
})

describe("FontPicker trigger", () => {
  // The slot's visible label is a <label> with no control to attach to, so the
  // trigger names itself by it; without that every slot was an unnamed combobox.
  it("is named by its slot label", async () => {
    await openPicker()
    const trigger = container.querySelector('[role="combobox"]')
    const labelId = trigger?.getAttribute("aria-labelledby")
    expect(labelId).toBeTruthy()
    expect(document.getElementById(labelId ?? "")?.textContent).toBe(
      "Sans-serif"
    )
  })

  // A Host theme or mode class can move the root font variables with no
  // inline style change: the label must follow it, through nested var().
  it("names the family a Host variable resolves to, after a Host class change", async () => {
    const hostSheet = document.createElement("style")
    hostSheet.textContent = `
      :root { --font-host: var(--font-body); --font-body: Inter, sans-serif; }
      :root.alt { --font-body: Lora, serif; }
    `
    document.head.append(hostSheet)
    try {
      await mountPicker("var(--font-host), sans-serif")
      const label = () =>
        container.querySelector('[role="combobox"]')?.textContent
      const previewFont = () =>
        container
          .querySelector<HTMLElement>('[role="combobox"] [style]')
          ?.style.getPropertyValue("--preview-font")
      expect(label()).toContain("Inter")
      expect(previewFont()).toBe("Inter, var(--font-host), sans-serif")

      await act(async () => document.documentElement.classList.add("alt"))

      expect(label()).toContain("Lora")
      expect(previewFont()).toBe("Lora, var(--font-host), sans-serif")
    } finally {
      document.documentElement.classList.remove("alt")
      hostSheet.remove()
    }
  })
})

describe("FontPicker selection", () => {
  it("shows loading while a pick is in flight, applies the full stack on commit, and closes", async () => {
    await openPicker()
    await pick(first.family)
    expect(onChange).not.toHaveBeenCalled()
    expect(row(first.family)?.getAttribute("aria-disabled")).toBe("true")

    await act(async () => pendingFor(first.family).commit())

    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      buildFontFamily(first.family, first.category)
    )
    await vi.waitFor(() => expect(row(first.family)).toBeNull())
  })

  it("keeps the newer pick loading when an earlier pick is superseded and cancels on unmount", async () => {
    await openPicker()
    await pick(first.family)
    await pick(second.family)

    await act(async () => pendingFor(first.family).supersede())
    expect(onChange).not.toHaveBeenCalled()
    expect(row(second.family)?.getAttribute("aria-disabled")).toBe("true")

    await act(async () => root?.unmount())
    root = null
    expect(selections.cancelled).toBe(1)
  })

  it("labels the category Select cleanly and keeps Enter on Clear search from selecting a font (A-F06, N-12)", async () => {
    await openPicker()

    const categoryTrigger = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Font category"]'
    )
    expect(categoryTrigger).not.toBeNull()
    expect(categoryTrigger?.textContent).toContain("Sans Serif Fonts")
    expect(categoryTrigger?.textContent).not.toBe("sans-serif")

    // Type a search query, focus Clear search, press Enter -> clears search without picking a font.
    const searchInput = document.querySelector<HTMLInputElement>(
      'input[placeholder="Search Google fonts..."]'
    )!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(searchInput, "Inter")
      searchInput.dispatchEvent(new Event("input", { bubbles: true }))
    })
    const clearBtn = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Clear search"]'
    )!
    expect(clearBtn).not.toBeNull()
    await act(async () => {
      clearBtn.focus()
      const enterEvent = new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
      })
      clearBtn.dispatchEvent(enterEvent)
      if (!enterEvent.defaultPrevented) {
        clearBtn.click()
      }
    })
    expect(searchInput.value).toBe("")
    expect(selections.pending).toHaveLength(0)
    expect(onChange).not.toHaveBeenCalled()
  })
})
