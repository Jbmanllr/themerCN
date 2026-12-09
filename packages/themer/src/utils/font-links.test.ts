// Proves the link registry on a FakeDocument: one link per family is shared
// per document and removed with its last holder, host `var(...)` and system
// stacks never reach Google, previews are text subsets, a rejected weight
// retries once at the default weight, theme fonts follow the theme, and
// waitForFont waits for the stylesheet (and its retry) before the face, and
// a link the head script already added for a family is adopted, not doubled,
// while a Host's own link with the same URL is left to the Host.
import { afterEach, describe, expect, it, vi } from "vitest"
import { HEAD_FONT_LINK_ATTRIBUTE } from "../config/constants"
import { FakeDocument } from "./fake-document.test-helper"
import {
  acquireFontPreview,
  acquireGoogleFont,
  clearThemeFonts,
  createFontSelectionController,
  setThemeFonts,
  waitForFont,
} from "./font-links"

const FONT_LINK_ATTRIBUTE = "data-themer-font"

function links(doc: FakeDocument) {
  return doc.headChildren("link")
}

function familiesIn(doc: FakeDocument) {
  return links(doc)
    .map((link) => link.getAttribute(FONT_LINK_ATTRIBUTE))
    .sort()
}

describe("link registry", () => {
  it("shares one link per family and removes it with the last holder", () => {
    const doc = new FakeDocument()
    const first = acquireGoogleFont("Inter", { doc: doc.asDocument })
    const second = acquireGoogleFont("Inter", { doc: doc.asDocument })
    expect(links(doc)).toHaveLength(1)

    first()
    first()
    expect(links(doc)).toHaveLength(1)
    second()
    expect(links(doc)).toHaveLength(0)
  })

  it("keeps documents apart, so an iframe gets its own link", () => {
    const page = new FakeDocument()
    const frame = new FakeDocument()
    acquireGoogleFont("Lora", { doc: page.asDocument })
    acquireGoogleFont("Lora", { doc: frame.asDocument })

    expect(links(page)).toHaveLength(1)
    expect(links(frame)).toHaveLength(1)
  })

  it("never requests var() or system families from Google", () => {
    const doc = new FakeDocument()
    acquireGoogleFont("var(--font-dm-sans)", { doc: doc.asDocument })()
    acquireGoogleFont("sans-serif", { doc: doc.asDocument })
    acquireFontPreview("var(--font-fraunces)", { doc: doc.asDocument })

    expect(links(doc)).toHaveLength(0)
  })

  it("loads previews as a text subset, separately from the full family", () => {
    const doc = new FakeDocument()
    const release = acquireFontPreview("Source Serif 4", {
      doc: doc.asDocument,
    })
    acquireGoogleFont("Source Serif 4", { doc: doc.asDocument })

    const preview = links(doc).find((link) =>
      link.getAttribute("href")?.includes("&text=")
    )
    expect(preview?.getAttribute("href")).toContain(
      `&text=${encodeURIComponent("Source Serif 4")}`
    )
    expect(links(doc)).toHaveLength(2)

    release()
    expect(links(doc)).toHaveLength(1)
  })

  it("retries with the default weight when Google rejects the weights", () => {
    const doc = new FakeDocument()
    acquireGoogleFont("Bebas Neue", {
      doc: doc.asDocument,
      weights: ["400", "700"],
    })
    const [link] = links(doc)
    expect(link?.getAttribute("href")).toContain(":wght@400;700")

    link?.dispatch("error")
    expect(link?.getAttribute("href")).toBe(
      "https://fonts.googleapis.com/css2?family=Bebas%20Neue&display=swap"
    )
  })
})

const INTER_FULL =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
const INTER_FALLBACK =
  "https://fonts.googleapis.com/css2?family=Inter&display=swap"

/** A Host's own stylesheet link: neither marker. */
function hostLink(doc: FakeDocument, href: string) {
  const link = doc.createElement("link")
  link.setAttribute("rel", "stylesheet")
  link.setAttribute("href", href)
  doc.head.appendChild(link)
  return link
}

/** A link as the head script adds it: its marker, no registry attribute. */
function headScriptLink(doc: FakeDocument, href: string) {
  const link = hostLink(doc, href)
  link.setAttribute(HEAD_FONT_LINK_ATTRIBUTE, "Inter")
  return link
}

describe("head-script links", () => {
  it("adopts the head script's link by its full or its fallback href", () => {
    for (const href of [INTER_FULL, INTER_FALLBACK]) {
      const doc = new FakeDocument()
      const link = headScriptLink(doc, href)
      acquireGoogleFont("Inter", { doc: doc.asDocument })

      expect(links(doc)).toEqual([link])
      expect(link.getAttribute(FONT_LINK_ATTRIBUTE)).toBe("Inter")
    }
  })

  it("counts holders on an adopted link and removes it with the last", () => {
    const doc = new FakeDocument()
    headScriptLink(doc, INTER_FULL)
    const first = acquireGoogleFont("Inter", { doc: doc.asDocument })
    const second = acquireGoogleFont("Inter", { doc: doc.asDocument })

    first()
    expect(links(doc)).toHaveLength(1)
    second()
    expect(links(doc)).toHaveLength(0)
  })

  it("removes an adopted theme font when the Theme override goes off", () => {
    const doc = new FakeDocument()
    headScriptLink(doc, INTER_FULL)
    setThemeFonts(doc.asDocument, ["Inter", "Lora"])
    expect(familiesIn(doc)).toEqual(["Inter", "Lora"])

    clearThemeFonts(doc.asDocument)
    expect(links(doc)).toHaveLength(0)
  })

  it("adds a fresh link after an adopted one was removed", () => {
    const doc = new FakeDocument()
    const adopted = headScriptLink(doc, INTER_FULL)
    acquireGoogleFont("Inter", { doc: doc.asDocument })
    adopted.remove()

    acquireGoogleFont("Inter", { doc: doc.asDocument })
    const [fresh] = links(doc)
    expect(fresh).not.toBe(adopted)
    expect(fresh?.getAttribute("href")).toBe(INTER_FULL)
  })

  it("leaves a Host's own link with the same URL to the Host", () => {
    const doc = new FakeDocument()
    const own = hostLink(doc, INTER_FULL)
    setThemeFonts(doc.asDocument, ["Inter"])

    const added = links(doc).filter((link) => link !== own)
    expect(added).toHaveLength(1)
    expect(added[0]?.getAttribute(FONT_LINK_ATTRIBUTE)).toBe("Inter")
    expect(own.getAttribute(FONT_LINK_ATTRIBUTE)).toBeNull()

    clearThemeFonts(doc.asDocument)
    expect(links(doc)).toEqual([own])
  })

  it("shares an adopted family link with a preview", () => {
    const doc = new FakeDocument()
    headScriptLink(doc, INTER_FULL)
    acquireGoogleFont("Inter", { doc: doc.asDocument })
    acquireFontPreview("Inter", { doc: doc.asDocument })

    expect(links(doc)).toHaveLength(1)
  })

  it("removes unadopted head-script font links when setThemeFonts supersedes them while preserving unmarked Host links", () => {
    const doc = new FakeDocument()
    headScriptLink(doc, INTER_FULL)
    const own = hostLink(doc, INTER_FULL)

    setThemeFonts(doc.asDocument, ["Lora"])

    const remaining = links(doc)
    expect(remaining).toContain(own)
    expect(
      remaining.filter(
        (link) => link.getAttribute(HEAD_FONT_LINK_ATTRIBUTE) !== null
      )
    ).toEqual([])
    expect(
      remaining
        .map((link) => link.getAttribute(FONT_LINK_ATTRIBUTE))
        .filter(Boolean)
    ).toEqual(["Lora"])
  })

  it("removes unadopted head-script font links on clearThemeFonts even before setThemeFonts ran", () => {
    const doc = new FakeDocument()
    headScriptLink(doc, INTER_FULL)
    const own = hostLink(doc, INTER_FULL)

    clearThemeFonts(doc.asDocument)

    expect(links(doc)).toEqual([own])
  })
})

describe("theme font slot", () => {
  it("releases a replaced family and clears all on demand", () => {
    const doc = new FakeDocument()
    setThemeFonts(doc.asDocument, ["Inter", "Lora"])
    setThemeFonts(doc.asDocument, ["Inter", "Lora"])
    expect(familiesIn(doc)).toEqual(["Inter", "Lora"])

    setThemeFonts(doc.asDocument, ["Inter", "Fira Code"])
    expect(familiesIn(doc)).toEqual(["Fira Code", "Inter"])

    clearThemeFonts(doc.asDocument)
    expect(links(doc)).toHaveLength(0)
  })

  it("keeps a family another holder still uses", () => {
    const doc = new FakeDocument()
    const picker = acquireGoogleFont("Lora", { doc: doc.asDocument })
    setThemeFonts(doc.asDocument, ["Lora"])
    clearThemeFonts(doc.asDocument)

    expect(familiesIn(doc)).toEqual(["Lora"])
    picker()
    expect(links(doc)).toHaveLength(0)
  })
})

describe("waitForFont", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("clears its timeout once the font loads", async () => {
    vi.useFakeTimers()
    const doc = new FakeDocument()
    doc.fonts = {
      check: () => true,
      load: () => Promise.resolve([]),
    }

    await expect(
      waitForFont("Source Serif 4", "400", 3000, doc.asDocument)
    ).resolves.toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it("gives up after the timeout", async () => {
    vi.useFakeTimers()
    const doc = new FakeDocument()
    doc.fonts = {
      check: () => false,
      load: () => new Promise(() => {}),
    }

    const result = waitForFont("Lora", "400", 50, doc.asDocument)
    await vi.advanceTimersByTimeAsync(50)
    await expect(result).resolves.toBe(false)
  })

  it("waits for the family's stylesheet before it loads the face", async () => {
    vi.useFakeTimers()
    const doc = new FakeDocument()
    const load = vi.fn(() => Promise.resolve([]))
    doc.fonts = { check: () => true, load }
    acquireGoogleFont("Lora", { doc: doc.asDocument })

    const settled = vi.fn()
    const result = waitForFont("Lora", "400", 3000, doc.asDocument)
    void result.then(settled)
    await vi.advanceTimersByTimeAsync(1000)
    expect(load).not.toHaveBeenCalled()
    expect(settled).not.toHaveBeenCalled()

    links(doc)[0]?.dispatch("load")
    await expect(result).resolves.toBe(true)
    expect(load).toHaveBeenCalledWith("400 16px Lora")
  })

  it("waits for the retry when Google rejects the weights", async () => {
    vi.useFakeTimers()
    const doc = new FakeDocument()
    const load = vi.fn(() => Promise.resolve([]))
    doc.fonts = { check: () => false, load }
    acquireGoogleFont("Bebas Neue", {
      doc: doc.asDocument,
      weights: ["400", "700"],
    })
    const [link] = links(doc)

    const result = waitForFont("Bebas Neue", "400", 3000, doc.asDocument)
    link?.dispatch("error")
    await vi.advanceTimersByTimeAsync(1000)
    expect(load).not.toHaveBeenCalled()

    link?.dispatch("error")
    await expect(result).resolves.toBe(false)
    expect(load).toHaveBeenCalledOnce()
  })

  it("settles at once for an adopted link that already loaded", async () => {
    vi.useFakeTimers()
    const doc = new FakeDocument()
    const load = vi.fn(() => Promise.resolve([]))
    doc.fonts = { check: () => true, load }
    headScriptLink(doc, INTER_FULL).sheet = {}
    acquireGoogleFont("Inter", { doc: doc.asDocument })

    await expect(
      waitForFont("Inter", "400", 3000, doc.asDocument)
    ).resolves.toBe(true)
    expect(load).toHaveBeenCalledOnce()
  })

  it("waits for an adopted link's load, through the head script's retry", async () => {
    vi.useFakeTimers()
    const doc = new FakeDocument()
    const load = vi.fn(() => Promise.resolve([]))
    doc.fonts = { check: () => true, load }
    const link = headScriptLink(doc, INTER_FULL)
    acquireGoogleFont("Inter", { doc: doc.asDocument })

    const result = waitForFont("Inter", "400", 3000, doc.asDocument)
    // The head script's own listener switches to the fallback href.
    link.setAttribute("href", INTER_FALLBACK)
    link.dispatch("error")
    await vi.advanceTimersByTimeAsync(1000)
    expect(load).not.toHaveBeenCalled()

    link.dispatch("load")
    await expect(result).resolves.toBe(true)
  })

  it("leaves an adopted link that failed both URLs to the wait's timeout", async () => {
    vi.useFakeTimers()
    const doc = new FakeDocument()
    doc.fonts = { check: () => true, load: () => Promise.resolve([]) }
    // Failed both URLs before the registry saw it: no sheet, no more events.
    headScriptLink(doc, INTER_FALLBACK)
    acquireGoogleFont("Inter", { doc: doc.asDocument })

    const result = waitForFont("Inter", "400", 3000, doc.asDocument)
    await vi.advanceTimersByTimeAsync(3000)
    await expect(result).resolves.toBe(false)
    expect(links(doc)).toHaveLength(1)
  })

  it("gives up when the family's stylesheet never loads", async () => {
    vi.useFakeTimers()
    const doc = new FakeDocument()
    doc.fonts = { check: () => true, load: () => Promise.resolve([]) }
    acquireGoogleFont("Lora", { doc: doc.asDocument })

    const result = waitForFont("Lora", "400", 50, doc.asDocument)
    await vi.advanceTimersByTimeAsync(50)
    await expect(result).resolves.toBe(false)
  })
})

describe("createFontSelectionController", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  function docWithFonts(loaded = true) {
    const doc = new FakeDocument()
    doc.fonts = {
      check: () => loaded,
      load: () => Promise.resolve([]),
    }
    return doc
  }

  function linkFor(doc: FakeDocument, family: string) {
    const found = links(doc).find(
      (link) => link.getAttribute(FONT_LINK_ATTRIBUTE) === family
    )
    if (!found) throw new Error(`no link for ${family}`)
    return found
  }

  it("loads catalogue weights, commits when ready, and hands the link off continuously to setThemeFonts", async () => {
    const doc = docWithFonts(true)
    const controller = createFontSelectionController({ doc: doc.asDocument })
    const onCommit = vi.fn(() => {
      setThemeFonts(doc.asDocument, ["Lora"])
    })

    const pending = controller.select(
      { family: "Lora", variants: ["300", "400", "500", "600", "700", "800"] },
      onCommit
    )

    const link = linkFor(doc, "Lora")
    expect(link.getAttribute("href")).toContain(":wght@400;500;600;700")
    expect(onCommit).not.toHaveBeenCalled()

    link.dispatch("load")
    await expect(pending).resolves.toEqual({
      status: "committed",
      loaded: true,
    })
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(true)
    // The Theme's font slot took its reference during onCommit before the
    // controller released its hold, so the exact same <link> stayed mounted.
    expect(links(doc)).toEqual([link])

    // Clearing theme fonts removes it, proving the controller dropped its hold.
    clearThemeFonts(doc.asDocument)
    expect(links(doc)).toHaveLength(0)
  })

  it("releases its stylesheet hold after commit when nothing else adopts the family", async () => {
    const doc = docWithFonts(true)
    const controller = createFontSelectionController({ doc: doc.asDocument })
    const onCommit = vi.fn()

    const pending = controller.select(
      { family: "Inter", variants: ["400"] },
      onCommit
    )
    linkFor(doc, "Inter").dispatch("load")

    await expect(pending).resolves.toEqual({
      status: "committed",
      loaded: true,
    })
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(true)
    expect(links(doc)).toHaveLength(0)
  })

  it("still commits with loaded=false and releases its hold on timeout", async () => {
    vi.useFakeTimers()
    const doc = new FakeDocument()
    doc.fonts = {
      check: () => false,
      load: () => new Promise(() => {}),
    }
    const controller = createFontSelectionController({
      doc: doc.asDocument,
      timeout: 50,
    })
    const onCommit = vi.fn()

    const pending = controller.select(
      { family: "Lora", variants: ["400"] },
      onCommit
    )
    await vi.advanceTimersByTimeAsync(49)
    expect(onCommit).not.toHaveBeenCalled()
    expect(links(doc)).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(1)
    await expect(pending).resolves.toEqual({
      status: "committed",
      loaded: false,
    })
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(false)
    expect(links(doc)).toHaveLength(0)
  })

  it("lets the last pick win when an earlier, slower load finishes after it", async () => {
    const doc = docWithFonts(true)
    const controller = createFontSelectionController({ doc: doc.asDocument })
    const commitFirst = vi.fn()
    const commitSecond = vi.fn(() => {
      setThemeFonts(doc.asDocument, ["Lora"])
    })

    const first = controller.select(
      { family: "Inter", variants: ["400"] },
      commitFirst
    )
    const second = controller.select(
      { family: "Lora", variants: ["400"] },
      commitSecond
    )

    linkFor(doc, "Lora").dispatch("load")
    await expect(second).resolves.toEqual({ status: "committed", loaded: true })

    linkFor(doc, "Inter").dispatch("load")
    await expect(first).resolves.toEqual({ status: "superseded" })

    expect(commitFirst).not.toHaveBeenCalled()
    expect(commitSecond).toHaveBeenCalledExactlyOnceWith(true)
    expect(familiesIn(doc)).toEqual(["Lora"])
  })

  it("drops an earlier pick without disturbing a newer pick still loading", async () => {
    const doc = docWithFonts(true)
    const controller = createFontSelectionController({ doc: doc.asDocument })
    const commitFirst = vi.fn()
    const commitSecond = vi.fn()

    const first = controller.select(
      { family: "Inter", variants: ["400"] },
      commitFirst
    )
    const second = controller.select(
      { family: "Lora", variants: ["400"] },
      commitSecond
    )

    linkFor(doc, "Inter").dispatch("load")
    await expect(first).resolves.toEqual({ status: "superseded" })
    expect(commitFirst).not.toHaveBeenCalled()
    expect(commitSecond).not.toHaveBeenCalled()
    expect(familiesIn(doc)).toEqual(["Lora"])

    linkFor(doc, "Lora").dispatch("load")
    await expect(second).resolves.toEqual({ status: "committed", loaded: true })
    expect(commitSecond).toHaveBeenCalledExactlyOnceWith(true)
    expect(links(doc)).toHaveLength(0)
  })

  it("cancels an in-flight pick so it drops its hold without committing", async () => {
    const doc = docWithFonts(true)
    const controller = createFontSelectionController({ doc: doc.asDocument })
    const onCommit = vi.fn()

    const pending = controller.select(
      { family: "Inter", variants: ["400"] },
      onCommit
    )
    controller.cancel()
    linkFor(doc, "Inter").dispatch("load")

    await expect(pending).resolves.toEqual({ status: "superseded" })
    expect(onCommit).not.toHaveBeenCalled()
    expect(links(doc)).toHaveLength(0)
  })

  it("releases its stylesheet hold even when onCommit throws", async () => {
    const doc = docWithFonts(true)
    const controller = createFontSelectionController({ doc: doc.asDocument })

    const pending = controller.select(
      { family: "Inter", variants: ["400"] },
      () => {
        throw new Error("commit failed")
      }
    )
    linkFor(doc, "Inter").dispatch("load")

    await expect(pending).rejects.toThrow("commit failed")
    expect(links(doc)).toHaveLength(0)
  })
})
