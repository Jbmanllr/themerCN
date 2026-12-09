// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "enableIframePageLoading": true, "handleDisabledFileLoadingAsSuccess": true } }
// The Theme-apply count test: the counted work of one Theme apply on one
// document, against the Theme apply rows of the Quality register
// (TESTING.md), whose caps are the paths ADR's Theme apply contract. Run it
// with `pnpm --filter themercn exec vitest run src/utils/apply-theme.count.test.tsx`.
//
// - Row tests drive one apply through the apply-theme interface on the fake
//   document, once per outcome the contract splits: a store edit reaching
//   startThemedDocument, as the provider starts it on the Host page and the
//   Live view on each Live frame document.
// - A themed document's work is told apart by its document, not its caller:
//   its applies run under the store's subscription, whose stack names no
//   caller of the document's own. The startThemedDocument export is wrapped
//   to record which document's instance is running.
// - Font label tests mount one font label on the real document and theme it
//   with startThemedDocument, as the provider does; the label observes its
//   <html>.
// - The composition run mounts <Themer> (Workspace) on the Live tab, with one
//   font label, and counts one store edit on the Host page and on the Live
//   frame, each its own unit, and asserts one derivation of the Theme's font
//   families for both together. The feature-off runs turn the Theme override
//   off, leave the Live tab, and use a Theme without its own shadows.
// - Each counter has a failing seed: one extra unit of its work, which the
//   comparison against the unseeded figure must catch, naming the row.
import * as React from "react"
import { act } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createRoot, type Root } from "react-dom/client"
import { createStore } from "zustand/vanilla"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import {
  calledFrom,
  checkCounts,
  checkReach,
  checkSeedCaught,
  countCalls,
  countExport,
  madeBy,
  measure,
  override,
  readingStack,
  type Counter,
  type Counts,
} from "../../../../tests/counting"
import { RESTORE_STYLE_ID } from "../config/constants"
import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultThemeState,
} from "../config/defaults"
import { configurePresets } from "../config/presets"
import { FontPicker } from "../components/editor/font-picker"
import { useEditorStore } from "../stores/editor-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import { Themer } from "../index"
import type { CustomShadowScale, ThemeState } from "../types"
import { FRAMING_RECIPES } from "../types/design-axes"
import {
  THEMER_OVERRIDES_ATTRIBUTE,
  THEMER_TOKENS_ATTRIBUTE,
  computeThemeProperties,
  startThemedDocument,
} from "./apply-theme"
import { FakeDocument, type FakeStyleSheet } from "./fake-document.test-helper"
import { acquireGoogleFont, setThemeFonts } from "./font-links"
import { getThemeFonts } from "./font-names"

// Work that crosses no platform boundary is counted on its module export.
// Each export of the colour helpers parses the colour text it is given.
vi.mock("./color-converter", async (importOriginal) => {
  const { passThrough } = await import("../../../../tests/counting")
  const real = await importOriginal<typeof import("./color-converter")>()
  return Object.fromEntries(
    Object.entries(real).map(([name, value]) => [
      name,
      typeof value === "function" ? passThrough("colour parse", value) : value,
    ])
  )
})
vi.mock("./font-links", async (importOriginal) => {
  const { passThrough } = await import("../../../../tests/counting")
  const real = await importOriginal<typeof import("./font-links")>()
  return {
    ...real,
    setThemeFonts: passThrough("theme font update", real.setThemeFonts),
  }
})
/** The document whose themed-document instance is running now, if any. */
const theming = vi.hoisted(() => {
  let current: Document | null = null
  return {
    current: () => current,
    during<T>(doc: Document, run: () => T): T {
      const previous = current
      current = doc
      try {
        return run()
      } finally {
        current = previous
      }
    },
  }
})
// Each themed document's start and store-driven applies run marked with
// its document.
vi.mock("./apply-theme", async (importOriginal) => {
  const real = await importOriginal<typeof import("./apply-theme")>()
  type Store = Parameters<typeof real.startThemedDocument>[1]
  return {
    ...real,
    startThemedDocument: (doc: Document, store: Store) =>
      theming.during(doc, () =>
        real.startThemedDocument(doc, {
          getState: () => store.getState(),
          subscribe: (listener) =>
            store.subscribe((next, previous) =>
              theming.during(doc, () => listener(next, previous))
            ),
        })
      ),
  }
})
// happy-dom overflows on the real sheet's custom properties (themer.test.tsx).
vi.mock("../generated/themer-css", () => ({
  THEMER_CSS:
    "@scope ([data-themer]) to ([data-themer-host]) { .stand-in { color: red } }",
}))
;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const PATH = "Theme apply"

// The outcomes, in the paths ADR's names (its Register rows column).
const ONE_TOKEN = ["one-token edit"] as const
const SHADOW_INPUT = ["shadow-input edit"] as const
const SHEET_COUNT = ["stylesheet-count change"] as const
// A mode toggle is an outcome of `token-sheet writes`, `attribute writes`, and
// `shadow colour parses`: the dual-mode `<style data-themer-tokens>` sheet
// already carries both modes, so a mode toggle incurs 0 token-sheet writes,
// 0 inline property writes, 0 attribute writes, and 0 shadow colour parses.
const MODE_TOGGLE = {
  "token-sheet writes": "mode toggle",
  "attribute writes": "mode toggle",
  "shadow colour parses": "mode toggle",
} as const
const AXIS_SWITCH = {
  "token-sheet writes": "axis switch",
  "attribute writes": "axis switch",
} as const
const FINISH_SWITCH = {
  "token-sheet writes": "Finish switch",
  "attribute writes": "Finish switch",
  "shadow colour parses": "Finish switch",
} as const

// Stacks that tell the work apart: the apply-theme module itself, a font
// label, and the shared <html> observer that performs the label's layout read.
const APPLY_THEME = /\/utils\/apply-theme\.ts/
const FONT_LABEL = /\/components\/editor\/font-picker\.tsx/
const ROOT_OBSERVER = /\/hooks\/html-attribute-observer\.ts/
// The colour mode's own switch of the `.dark` class (setRootClassMode).
const COLOUR_MODE_SWITCH = /\/hooks\/use-color-mode\.ts/
const DOM_TOKEN_LIST = /\/happy-dom\/lib\/dom\/DOMTokenList\.js/
// The Theme fonts module: it keeps each Theme state's font families, so each
// derivation is one store into its memo.
const THEME_FONTS = /\/utils\/font-names\.ts/

/** One document's unit: the document applied to, what marks its apply
 *  (none when the test calls the interface itself), the code whose own
 *  class toggle is the outcome itself rather than its work (a mode toggle's
 *  switch of the `.dark` class), and whether this document's font labels
 *  count. */
type Unit = {
  doc: Document
  marks: (() => boolean) | null
  outcomeToggle?: RegExp
  labels: boolean
}

/** A themed document's unit: its themed-document instance's work, and on
 *  the Host page its font labels'. */
const THEMED_DOCUMENT = (doc: Document): Unit => ({
  doc,
  marks: () => theming.current() === doc,
  labels: doc === document,
})

const isTag = (node: unknown, tag: string) =>
  String((node as { tagName?: string } | null)?.tagName).toLowerCase() === tag

const isOverrideSheet = (node: unknown) =>
  (node as Element | null)?.getAttribute?.(THEMER_OVERRIDES_ATTRIBUTE) != null

const isTokenSheet = (node: unknown) =>
  (node as Element | null)?.getAttribute?.(THEMER_TOKENS_ATTRIBUTE) != null

/** A walk over the document's stylesheets: an Array.from of the list its
 *  `styleSheets` returned (happy-dom returns a new list on each read). */
const countCssomWalks = (doc: Document): Counter => ({
  row: "CSSOM walks",
  install(bump) {
    const lists = new WeakSet<object>()
    const own = Object.getOwnPropertyDescriptor(doc, "styleSheets")
    let stored: unknown = own?.value
    const getter = (() => {
      for (let at: object | null = doc; at; at = Object.getPrototypeOf(at)) {
        const found = Object.getOwnPropertyDescriptor(at, "styleSheets")
        if (found) return found.get
      }
      return undefined
    })()
    Object.defineProperty(doc, "styleSheets", {
      configurable: true,
      get() {
        const list = (getter ? getter.call(doc) : stored) as object
        lists.add(list)
        return list
      },
      set(value: unknown) {
        stored = value
      },
    })
    const from = Array.from
    Array.from = function (this: unknown, ...args: unknown[]) {
      if (typeof args[0] === "object" && args[0] && lists.has(args[0])) bump()
      return (from as (...a: unknown[]) => unknown[]).apply(Array, args)
    } as typeof Array.from
    return () => {
      Array.from = from
      if (own)
        Object.defineProperty(doc, "styleSheets", { ...own, value: stored })
      else delete (doc as unknown as Record<string, unknown>).styleSheets
    }
  },
})

/** A write of a managed Themer `<style>` sheet: a new one appended to <head>,
 *  or new text written into the one already there. */
const countManagedSheetWrites = (
  row: string,
  doc: Document,
  matches: (node: unknown) => boolean
): Counter => ({
  row,
  install(bump) {
    const head = doc.head
    const append = head.appendChild
    const restoreAppend = override(head, "appendChild", {
      writable: true,
      value: function <T extends Node>(this: unknown, node: T): T {
        if (matches(node)) bump()
        return append.call(head, node) as T
      },
    })
    const existing = Array.prototype.find.call(head.children, matches) as
      Element | undefined
    let restoreText = () => {}
    if (existing) {
      const own = Object.getOwnPropertyDescriptor(existing, "textContent")
      let inherited: PropertyDescriptor | undefined
      for (
        let at = Object.getPrototypeOf(existing);
        at && !inherited;
        at = Object.getPrototypeOf(at)
      )
        inherited = Object.getOwnPropertyDescriptor(at, "textContent")
      let stored = own?.value as string | undefined
      Object.defineProperty(existing, "textContent", {
        configurable: true,
        get() {
          return own ? stored : inherited?.get?.call(existing)
        },
        set(value: string) {
          bump()
          if (own) stored = value
          else inherited?.set?.call(existing, value)
        },
      })
      restoreText = () => {
        if (own)
          Object.defineProperty(existing, "textContent", {
            ...own,
            value: stored,
          })
        else delete (existing as unknown as Record<string, unknown>).textContent
      }
    }
    return () => {
      restoreText()
      restoreAppend()
    }
  },
})

const countTokenSheetWrites = (doc: Document): Counter =>
  countManagedSheetWrites("token-sheet writes", doc, isTokenSheet)

const countOverrideSheetWrites = (doc: Document): Counter =>
  countManagedSheetWrites("override sheet writes", doc, isOverrideSheet)

/** Whether `pattern`'s code made the current class toggle: directly, or
 *  through the DOM's own token list (happy-dom's toggle calls its add or
 *  remove), so the one switch is left out whole. */
const switchedBy = (pattern: RegExp) =>
  madeBy(pattern) || (madeBy(DOM_TOKEN_LIST) && calledFrom(pattern))

/** The register's Theme apply counters for one document's unit. */
function counters({ doc, marks, outcomeToggle, labels }: Unit): Counter[] {
  const inUnit = () => !marks || marks()
  const inLabel = () => labels && calledFrom(FONT_LABEL)
  const inLabelRead = () =>
    labels && (calledFrom(FONT_LABEL) || calledFrom(ROOT_OBSERVER))
  const root = doc.documentElement
  const classList = root.classList
  return [
    countCalls("property writes", root.style, "setProperty"),
    countCalls("property writes", root.style, "removeProperty"),
    countTokenSheetWrites(doc),
    countCalls(
      "attribute writes",
      root,
      "setAttribute",
      (name) => typeof name === "string" && name.startsWith("data-ui-")
    ),
    countCalls(
      "attribute writes",
      root,
      "removeAttribute",
      (name) => typeof name === "string" && name.startsWith("data-ui-")
    ),
    countExport(
      "shadow colour parses",
      "colour parse",
      () => calledFrom(APPLY_THEME) && inUnit()
    ),
    countCssomWalks(doc),
    countOverrideSheetWrites(doc),
    countCalls(
      "restore-sheet lookups",
      doc,
      "getElementById",
      (id) => id === RESTORE_STYLE_ID
    ),
    ...(["toggle", "add", "remove"] as const)
      .filter((key) => typeof classList[key] === "function")
      .map((key) =>
        countCalls(
          "class toggles",
          classList,
          key,
          () => outcomeToggle === undefined || !switchedBy(outcomeToggle)
        )
      ),
    countExport(
      "Theme font updates",
      "theme font update",
      (target: Document | undefined) => target === doc
    ),
    countCalls("font link appends", doc.head, "appendChild", (node) =>
      isTag(node, "link")
    ),
    countCalls(
      "font label layout reads",
      globalThis,
      "getComputedStyle",
      inLabelRead
    ),
    countCalls("font label stringifies", JSON, "stringify", inLabel),
    countCalls("font label parses", JSON, "parse", inLabelRead),
  ]
}

/** Prints a run's counts, labelled, for the first measurement. */
function report(run: string, counts: Counts) {
  console.log(`${PATH} [${run}]: ${JSON.stringify(counts)}`)
}

// --- Themes -----------------------------------------------------------------

interface PatchSpec {
  primary?: string
  sans?: string
  heading?: string
  shadows?: CustomShadowScale | undefined
  hasShadowsKey?: boolean
}

/** Shadow inputs that differ from the library's: a Theme with own shadows. */
const OWN_SHADOWS: CustomShadowScale = {
  ...DEFAULT_CUSTOM_SHADOW_SCALE,
  offsetX: "2px",
  light: {
    ...DEFAULT_CUSTOM_SHADOW_SCALE.light,
    color: "oklch(0.3 0.1 250)",
  },
  dark: {
    ...DEFAULT_CUSTOM_SHADOW_SCALE.dark,
    color: "oklch(0.3 0.1 250)",
  },
}
const DEFAULT_SHADOWS: CustomShadowScale | undefined = undefined

function applyPatch(base: ThemeState, patch: PatchSpec): ThemeState {
  const nextColor =
    patch.primary !== undefined
      ? {
          ...base.color,
          light: { ...base.color.light, primary: patch.primary },
          dark: { ...base.color.dark, primary: patch.primary },
        }
      : base.color
  const nextTypography =
    patch.sans !== undefined || patch.heading !== undefined
      ? {
          ...base.typography,
          fonts: {
            ...base.typography.fonts,
            ...(patch.sans !== undefined ? { sans: patch.sans } : {}),
            ...(patch.heading !== undefined ? { heading: patch.heading } : {}),
          },
        }
      : base.typography
  let nextFinish = base.finish
  if (patch.hasShadowsKey || patch.shadows !== undefined) {
    if (patch.shadows) {
      nextFinish = { ...base.finish, shadows: patch.shadows }
    } else {
      const rest = { ...base.finish }
      delete rest.shadows
      nextFinish = rest
    }
  }
  return {
    ...base,
    color: nextColor,
    typography: nextTypography,
    finish: nextFinish,
  }
}

function themeWith(patch: PatchSpec): ThemeState {
  return applyPatch({ ...defaultThemeState, currentMode: "light" }, patch)
}

let edits = 0
/** A new value for one colour token, different on every call. */
const nextPrimary = (): PatchSpec => ({ primary: `oklch(0.5 0.1 ${++edits})` })

/** A sheet of the Host's with a variant shadow rule the override mirrors. */
const VARIANT_SHEET: FakeStyleSheet = {
  cssRules: [
    {
      cssText: ".hover\\:shadow-md:hover { --tw-shadow: 0 0 1px red; }",
      selectorText: ".hover\\:shadow-md:hover",
      style: { getPropertyValue: () => "0 0 1px red" },
    },
  ],
}

// --- Row tests on the fake document -----------------------------------------

const cleanups: (() => void)[] = []

/** Themes a document with a first Theme; returns the apply of a next one. */
type Start = (
  doc: FakeDocument,
  first: ThemeState
) => (theme: ThemeState) => void

/** A themed document, as the provider starts it on the Host page and the
 *  Live view on a Live frame document: a next Theme is a store edit. */
function themeDocument(doc: Document, first: ThemeState) {
  const store = createStore(() => ({ themeState: first }))
  cleanups.push(startThemedDocument(doc, store))
  return (theme: ThemeState) => store.setState({ themeState: theme })
}
const startThemed: Start = (doc, first) => themeDocument(doc.asDocument, first)

const fakeUnit = (doc: FakeDocument): Unit => ({
  doc: doc.asDocument,
  marks: null,
  labels: false,
})

describe("Theme apply rows", () => {
  const cases: readonly {
    outcome: string
    outcomes: readonly string[]
    perRow?: Readonly<Record<string, string>>
    nextTheme: () => ThemeState
    sheetLoaded?: boolean
  }[] = [
    {
      outcome: "a one-token edit",
      outcomes: ONE_TOKEN,
      nextTheme: () => themeWith({ shadows: OWN_SHADOWS, ...nextPrimary() }),
    },
    {
      outcome: "a one-token edit naming a new Google family",
      outcomes: ONE_TOKEN,
      nextTheme: () =>
        themeWith({ shadows: OWN_SHADOWS, sans: "Inter, sans-serif" }),
    },
    {
      outcome: "a shadow-input edit with own shadows",
      outcomes: SHADOW_INPUT,
      nextTheme: () => {
        const nextShadowColor = `oklch(0.32 0.11 ${250 + ++edits})`
        return themeWith({
          shadows: {
            ...OWN_SHADOWS,
            offsetX: "4px",
            light: { ...OWN_SHADOWS.light, color: nextShadowColor },
            dark: { ...OWN_SHADOWS.dark, color: nextShadowColor },
          },
        })
      },
    },
    {
      outcome: "a stylesheet-count change",
      outcomes: SHEET_COUNT,
      nextTheme: () => themeWith({ shadows: OWN_SHADOWS, ...nextPrimary() }),
      sheetLoaded: true,
    },
    {
      outcome: "a single orthogonal Design Axis switch",
      outcomes: ONE_TOKEN,
      perRow: AXIS_SWITCH,
      nextTheme: () => {
        const base = themeWith({ shadows: OWN_SHADOWS })
        return {
          ...base,
          framing: { ...base.framing, ...FRAMING_RECIPES.nested },
        }
      },
    },
    {
      outcome: "a coupled Finish switch",
      outcomes: ONE_TOKEN,
      perRow: FINISH_SWITCH,
      nextTheme: () => {
        const base = themeWith({ shadows: OWN_SHADOWS })
        return {
          ...base,
          finish: { ...base.finish, profile: "glazed" },
        }
      },
    },
  ]
  for (const { outcome, outcomes, perRow, nextTheme, sheetLoaded } of cases) {
    it(`counts ${outcome} on a themed document`, async () => {
      const doc = new FakeDocument()
      const apply = startThemed(doc, themeWith({ shadows: OWN_SHADOWS }))
      if (sheetLoaded) doc.styleSheets = [...doc.styleSheets, VARIANT_SHEET]

      const counts = await measure(counters(fakeUnit(doc)), () =>
        apply(nextTheme())
      )

      report(`row: themed document, ${outcome}`, counts)
      checkCounts({ path: PATH, outcomes, perRow, counts })
    })
  }
})

// --- Font labels on the real document ---------------------------------------

const roots: Root[] = []

async function render(node: React.ReactNode) {
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  roots.push(root)
  await act(async () => root.render(node))
}

/** The work, then the observer callbacks, effects and frame it schedules. */
async function settle(work: () => void) {
  await act(async () => work())
  await act(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  )
}

/** One font label naming a Host variable, resolved against <html>. */
function FontLabel() {
  return (
    <FontPicker
      value="var(--font-heading)"
      onChange={() => {}}
      category="heading"
      label="Heading font"
    />
  )
}

const renderFontLabels = (count = 1) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      {Array.from({ length: count }, (_, index) => (
        <FontLabel key={index} />
      ))}
    </QueryClientProvider>
  )

const hostUnit = (): Unit => ({ doc: document, marks: null, labels: true })

/** The Host page's apply to the real <html>, which font labels observe: a
 *  store edit reaching the page's themed document, which startLabels starts. */
let applyToPage: (patch: PatchSpec) => void = () => {
  throw new Error("the Host page is not themed: call startLabels first")
}

/** A label mounted and settled on a first Theme, so the edit is steady state. */
async function startLabels(count = 1) {
  await settle(() => {
    const apply = themeDocument(
      document,
      themeWith({ shadows: OWN_SHADOWS, heading: "Lora, serif" })
    )
    applyToPage = (patch) => apply(themeWith(patch))
  })
  await renderFontLabels(count)
}

let fontEdits = 0
const nextHeadingFont = (): PatchSpec => ({
  shadows: OWN_SHADOWS,
  heading: `Font${++fontEdits}, serif`,
})

describe("Theme apply font labels", () => {
  it("counts a one-token edit the label shows (its font)", async () => {
    await startLabels()

    const counts = await measure(counters(hostUnit()), () =>
      settle(() => applyToPage(nextHeadingFont()))
    )

    report("font label: a font edit the label shows", counts)
    checkCounts({ path: PATH, outcomes: ONE_TOKEN, counts })
  })

  it("counts a one-token edit the label does not show (a colour)", async () => {
    await startLabels()

    const counts = await measure(counters(hostUnit()), () =>
      settle(() =>
        applyToPage({
          shadows: OWN_SHADOWS,
          heading: "Lora, serif",
          ...nextPrimary(),
        })
      )
    )

    report("font label: a colour edit", counts)
    checkCounts({ path: PATH, outcomes: ONE_TOKEN, counts })
  })
})

// --- Composition ------------------------------------------------------------

let namespace = 0

beforeAll(() => {
  // The Live frame loads an empty page instead of the network.
  ;(
    window as unknown as {
      happyDOM: {
        settings: {
          fetch: {
            interceptor: {
              beforeAsyncRequest: (context: {
                window: { Response: typeof Response }
              }) => Promise<Response>
            }
          }
        }
      }
    }
  ).happyDOM.settings.fetch.interceptor = {
    beforeAsyncRequest: async ({ window: requester }) =>
      new requester.Response("<!doctype html><html><body></body></html>", {
        headers: { "content-type": "text/html" },
      }),
  }
})

beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
  configurePresets({})
  localStorage.clear()
  document.documentElement.className = ""
  document.documentElement.removeAttribute("style")
  for (const attr of document.documentElement.getAttributeNames()) {
    if (attr.startsWith("data-ui-")) {
      document.documentElement.removeAttribute(attr)
    }
  }
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
})

afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount())
  for (const cleanup of cleanups.splice(0)) cleanup()
  document.body.innerHTML = ""
  vi.restoreAllMocks()
})

/** One store edit: the given domain patch in both modes. */
function editTheme(patch: PatchSpec) {
  useEditorStore.getState().setThemeState((prev) => applyPatch(prev, patch))
}

/** <Themer> open in Workspace on the Live tab, one font label beside it,
 *  and the Live frame loaded and themed. Returns the frame's document. */
async function mountComposition(
  shadows: CustomShadowScale | undefined
): Promise<Document> {
  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width: 1440, height: 900 })
  await render(
    <Themer
      storageNamespace={`theme-apply-count-${++namespace}`}
      layout="workspace"
    />
  )
  const trigger = document.querySelector<HTMLElement>(
    '[data-testid="themer-trigger"]'
  )
  if (!trigger) throw new Error("the Themer trigger did not render")
  await act(async () => trigger.click())
  await act(async () => usePreferencesStore.getState().setPreviewTab("live"))
  await renderFontLabels()

  const iframe = await vi.waitFor(() => {
    const found = document.querySelector("iframe")
    if (!found?.contentDocument?.documentElement) throw new Error("no frame")
    return found
  })
  await act(async () => iframe.dispatchEvent(new Event("load")))
  // One saved edit first, so the measured edit is a steady-state one.
  await settle(() =>
    editTheme({ shadows, hasShadowsKey: true, heading: "Lora, serif" })
  )
  const frameDoc = iframe.contentDocument
  if (!frameDoc?.head.querySelector(`style[${THEMER_TOKENS_ATTRIBUTE}]`))
    throw new Error("the Live frame was not themed")
  return frameDoc
}

/** A derivation of a Theme state's font families: the Theme fonts module
 *  stores each one it derives, so the Host page and the Live frame share it.
 *  Counted across both documents, as the paths ADR builds it once per Theme
 *  state; an assertion of this test, not a register row. */
const FONT_FAMILY_DERIVATIONS = "font family derivations"
const countFontFamilyDerivations = (): Counter =>
  countCalls(
    FONT_FAMILY_DERIVATIONS,
    WeakMap.prototype,
    "set",
    () => !readingStack() && madeBy(THEME_FONTS)
  )

/** One edit, counted on the Host page and on the Live frame, each a unit,
 *  and the font family derivations of both together (`shared`). */
async function measureBoth(frameDoc: Document, edit: () => void) {
  let live: Counts = {}
  let host: Counts = {}
  const shared = await measure([countFontFamilyDerivations()], async () => {
    host = await measure(counters(THEMED_DOCUMENT(document)), async () => {
      live = await measure(counters(THEMED_DOCUMENT(frameDoc)), () =>
        settle(edit)
      )
    })
  })
  return { host, live, shared, derivations: shared[FONT_FAMILY_DERIVATIONS] }
}

/** A light/dark toggle through the Themer's mode toggle, counted on the
 *  Host page: its counts, and exactly 1 Host page apply, seen as its 1 Theme
 *  font update (once applies are diffed, a second apply in the same mode
 *  writes no property, so the property writes alone would not see it). */
async function expectOneApplyPerModeToggle(name: string) {
  const toggle = document.querySelector<HTMLElement>(
    '[aria-label="Switch to dark mode"]'
  )
  if (!toggle) throw new Error("the mode toggle did not render")
  // The toggle's one switch of the `.dark` class is the outcome, not its
  // work; any other class toggle on the toggle's path still counts.
  const unit = {
    ...THEMED_DOCUMENT(document),
    outcomeToggle: COLOUR_MODE_SWITCH,
  }
  const host = await measure(counters(unit), () => settle(() => toggle.click()))

  report(`composition: ${name}, mode toggle, Host page`, host)
  expect(document.documentElement.classList.contains("dark")).toBe(true)
  checkCounts({
    path: PATH,
    outcomes: ONE_TOKEN,
    perRow: MODE_TOGGLE,
    counts: host,
  })
  // Each apply of a themed document updates its Theme fonts once.
  expect(host["Theme font updates"]).toBe(1)
}

describe("Theme apply composition", () => {
  const runs = [
    { name: "default features", shadows: OWN_SHADOWS, modeToggle: true },
    { name: "Theme override off", shadows: OWN_SHADOWS, overrideOff: true },
    { name: "Workspace off the Live tab", shadows: OWN_SHADOWS, liveOff: true },
    { name: "a Theme without its own shadows", shadows: DEFAULT_SHADOWS },
  ]

  for (const { name, shadows, overrideOff, liveOff, modeToggle } of runs) {
    it(`reports every row on the Host page and the Live frame, ${name}`, async () => {
      const frameDoc = await mountComposition(shadows)
      if (overrideOff)
        await act(async () =>
          usePreferencesStore.getState().setThemeOverrideEnabled(false)
        )
      if (liveOff)
        await act(async () =>
          usePreferencesStore.getState().setPreviewTab("cards")
        )
      // The preview tabs load their examples lazily. On a loaded machine the
      // import resolves late, and the stylesheets it adds would land in the
      // measured edit: settle every import, then one edit that takes in the
      // new stylesheet count, so the measured edit is a steady-state one.
      await act(() => vi.dynamicImportSettled())
      await settle(() =>
        editTheme({ shadows, hasShadowsKey: true, ...nextPrimary() })
      )

      const { host, live, derivations } = await measureBoth(frameDoc, () =>
        editTheme({ shadows, hasShadowsKey: true, ...nextPrimary() })
      )

      report(`composition: ${name}, Host page`, host)
      report(`composition: ${name}, Live frame`, live)
      // A colour-only edit preserves `theme.typography` reference identity, so
      // `getThemeFonts(theme.typography)` derives 0 times across Host + Live.
      expect(derivations).toBe(0)
      checkCounts({ path: PATH, outcomes: ONE_TOKEN, counts: host })
      checkCounts({ path: PATH, outcomes: ONE_TOKEN, counts: live })
      if (overrideOff || liveOff) {
        const removed = overrideOff ? { ...host, ...live } : live
        expect(Object.values(removed).every((count) => count === 0)).toBe(true)
      }
      if (modeToggle) await expectOneApplyPerModeToggle(name)
    })
  }

  it("mounting and toggling <style data-themer-sim> causes 0 CSSOM walks and 0 override sheet writes", async () => {
    const frameDoc = await mountComposition(OWN_SHADOWS)
    await act(() => vi.dynamicImportSettled())
    await settle(() =>
      editTheme({ shadows: OWN_SHADOWS, hasShadowsKey: true, ...nextPrimary() })
    )

    // Turn an OS simulator on -> mounts <style data-themer-sim> on Host & Live frame.
    const onToggle = await measureBoth(frameDoc, () =>
      useThemerUIStore.getState().toggleA11ySimulator("reducedMotion")
    )
    expect(document.head.querySelector("[data-themer-sim]")).not.toBeNull()
    expect(frameDoc.head.querySelector("[data-themer-sim]")).not.toBeNull()
    expect(onToggle.host["CSSOM walks"]).toBe(0)
    expect(onToggle.host["override sheet writes"]).toBe(0)
    expect(onToggle.live["CSSOM walks"]).toBe(0)
    expect(onToggle.live["override sheet writes"]).toBe(0)

    // Subsequent steady-state Theme apply while <style data-themer-sim> is mounted
    // must still incur 0 CSSOM walks and 0 override sheet writes.
    const editWhileSimOn = await measureBoth(frameDoc, () =>
      editTheme({ shadows: OWN_SHADOWS, hasShadowsKey: true, ...nextPrimary() })
    )
    expect(editWhileSimOn.host["CSSOM walks"]).toBe(0)
    expect(editWhileSimOn.host["override sheet writes"]).toBe(0)
    expect(editWhileSimOn.live["CSSOM walks"]).toBe(0)
    expect(editWhileSimOn.live["override sheet writes"]).toBe(0)
    checkCounts({
      path: PATH,
      outcomes: ONE_TOKEN,
      counts: editWhileSimOn.host,
    })
    checkCounts({
      path: PATH,
      outcomes: ONE_TOKEN,
      counts: editWhileSimOn.live,
    })

    // Turn simulator off -> removes <style data-themer-sim>, still 0 walks & 0 writes.
    const offToggle = await measureBoth(frameDoc, () =>
      useThemerUIStore.getState().toggleA11ySimulator("reducedMotion")
    )
    expect(document.head.querySelector("[data-themer-sim]")).toBeNull()
    expect(frameDoc.head.querySelector("[data-themer-sim]")).toBeNull()
    expect(offToggle.host["CSSOM walks"]).toBe(0)
    expect(offToggle.host["override sheet writes"]).toBe(0)
    expect(offToggle.live["CSSOM walks"]).toBe(0)
    expect(offToggle.live["override sheet writes"]).toBe(0)

    const editAfterSimOff = await measureBoth(frameDoc, () =>
      editTheme({ shadows: OWN_SHADOWS, hasShadowsKey: true, ...nextPrimary() })
    )
    expect(editAfterSimOff.host["CSSOM walks"]).toBe(0)
    expect(editAfterSimOff.host["override sheet writes"]).toBe(0)
    expect(editAfterSimOff.live["CSSOM walks"]).toBe(0)
    expect(editAfterSimOff.live["override sheet writes"]).toBe(0)
    checkCounts({
      path: PATH,
      outcomes: ONE_TOKEN,
      counts: editAfterSimOff.host,
    })
    checkCounts({
      path: PATH,
      outcomes: ONE_TOKEN,
      counts: editAfterSimOff.live,
    })
  })
})

// --- Failing seeds ----------------------------------------------------------

/** The comparison of a seeded run with the unseeded figure fails on `row`. */
const expectCaught = (row: string, unseeded: Counts, seeded: Counts) =>
  checkSeedCaught({ path: PATH, row, unseeded, seeded })

describe("Theme apply failing seeds", () => {
  /** A one-token edit on the Live frame, then the same with the seed. */
  type Seeded = (
    apply: (theme: ThemeState) => void,
    doc: FakeDocument,
    theme: ThemeState
  ) => void

  async function expectSeedCaught(row: string, seeded: Seeded) {
    const doc = new FakeDocument()
    const apply = startThemed(doc, themeWith({ shadows: OWN_SHADOWS }))
    const plain = await measure(counters(fakeUnit(doc)), () =>
      apply(themeWith({ shadows: OWN_SHADOWS, ...nextPrimary() }))
    )
    const withSeed = await measure(counters(fakeUnit(doc)), () =>
      seeded(apply, doc, themeWith({ shadows: OWN_SHADOWS, ...nextPrimary() }))
    )
    expectCaught(row, plain, withSeed)
  }

  const after =
    (extra: (doc: FakeDocument) => void): Seeded =>
    (apply, doc, theme) => {
      apply(theme)
      extra(doc)
    }

  it("catches an extra property write", () =>
    expectSeedCaught(
      "property writes",
      after((doc) => doc.documentElement.style.setProperty("--seed", "1"))
    ))

  it("catches an extra token-sheet write", () =>
    expectSeedCaught(
      "token-sheet writes",
      after((doc) => {
        const sheet = doc.head.children.find(isTokenSheet)
        if (!sheet) throw new Error("no token sheet")
        sheet.textContent = `${sheet.textContent}\n`
      })
    ))

  it("catches an extra attribute write", () =>
    expectSeedCaught(
      "attribute writes",
      after((doc) => doc.documentElement.setAttribute("data-ui-seed", "1"))
    ))

  // Shadow colour parsing is memoised by colour value, so the seed's second
  // property step uses a shadow colour the memo has not seen.
  it("catches a second property step that parses the shadow colour", () =>
    expectSeedCaught(
      "shadow colour parses",
      after(() => {
        const freshColor = `oklch(0.35 0.12 ${260 + ++edits})`
        computeThemeProperties(
          themeWith({
            shadows: {
              ...OWN_SHADOWS,
              blur: `${++edits}px`,
              light: { ...OWN_SHADOWS.light, color: freshColor },
              dark: { ...OWN_SHADOWS.dark, color: freshColor },
            },
          })
        )
      })
    ))

  it("catches a CSSOM walk on an apply whose stylesheet count changed", () =>
    expectSeedCaught("CSSOM walks", (apply, doc, theme) => {
      doc.styleSheets = [...doc.styleSheets, VARIANT_SHEET]
      apply(theme)
    }))

  it("catches a second override sheet write", () =>
    expectSeedCaught(
      "override sheet writes",
      after((doc) => {
        const sheet = doc.head.children.find(isOverrideSheet)
        if (!sheet) throw new Error("no override sheet")
        sheet.textContent = `${sheet.textContent}\n`
      })
    ))

  it("catches a second restore-sheet lookup", () =>
    expectSeedCaught(
      "restore-sheet lookups",
      after((doc) => doc.getElementById(RESTORE_STYLE_ID))
    ))

  it("catches a class toggle", () =>
    expectSeedCaught(
      "class toggles",
      after((doc) => doc.documentElement.classList.toggle("dark"))
    ))

  it("catches a second Theme font update", () =>
    expectSeedCaught(
      "Theme font updates",
      after((doc) => setThemeFonts(doc.asDocument, []))
    ))

  it("catches a font link append", () =>
    expectSeedCaught(
      "font link appends",
      after((doc) => acquireGoogleFont("Seed Sans", { doc: doc.asDocument }))
    ))

  it("catches a second font family derivation of one Theme state", async () => {
    const frameDoc = await mountComposition(OWN_SHADOWS)
    const plain = await measureBoth(frameDoc, () =>
      editTheme(nextHeadingFont())
    )
    expect(plain.derivations).toBe(1)
    const withSeed = await measureBoth(frameDoc, () => {
      editTheme(nextHeadingFont())
      // A caller that rebuilds typography derives the families again.
      getThemeFonts({ ...useEditorStore.getState().themeState.typography })
    })
    expectCaught(FONT_FAMILY_DERIVATIONS, plain.shared, withSeed.shared)
  })

  /** A font edit the label shows, then the same with the seed (by default a
   *  second label) in place. `seed` returns the function that removes it. */
  async function expectLabelSeedCaught(
    row: string,
    seed: () => Promise<() => void> = async () => {
      await renderFontLabels()
      return () => {}
    }
  ) {
    await startLabels()
    const plain = await measure(counters(hostUnit()), () =>
      settle(() => applyToPage(nextHeadingFont()))
    )
    const removeSeed = await seed()
    try {
      const withSeed = await measure(counters(hostUnit()), () =>
        settle(() => applyToPage(nextHeadingFont()))
      )
      expectCaught(row, plain, withSeed)
    } finally {
      removeSeed()
    }
  }

  // Mounted labels share one root getComputedStyle per mutation batch, so a
  // second label adds no layout read: the seed performs an extra unshared
  // getComputedStyle during the read, as private per-label caches once did.
  it("catches an extra font label layout read", () =>
    expectLabelSeedCaught("font label layout reads", async () => {
      const read = globalThis.getComputedStyle
      let seeding = false
      globalThis.getComputedStyle = (...args) => {
        if (!seeding) {
          seeding = true
          try {
            globalThis.getComputedStyle(...args)
          } finally {
            seeding = false
          }
        }
        return read(...args)
      }
      return () => {
        globalThis.getComputedStyle = read
      }
    }))

  it("catches a second font label's stringify", () =>
    expectLabelSeedCaught("font label stringifies"))

  // A label parses nothing, so a second label adds no parse: the seed is a
  // label whose layout read parses, as the JSON round trip once did.
  it("catches a font label's parse", () =>
    expectLabelSeedCaught("font label parses", async () => {
      const read = globalThis.getComputedStyle
      globalThis.getComputedStyle = (...args) => {
        JSON.parse("{}")
        return read(...args)
      }
      return () => {
        globalThis.getComputedStyle = read
      }
    }))
})

// Last: every unseeded run above has been compared with the register.
describe("Theme apply reach", () => {
  it("reaches every register figure in its unseeded runs", () => {
    checkReach({ path: PATH })
  })
})
