// Proves apply-theme's contract on a FakeDocument (no browser): values are
// written verbatim, tracking derives from letter spacing, the shadow
// variables and override sheet exist only for a theme that declares shadows
// (the sheet also mirrors the host's variant shadow rules), a re-apply or a
// removal touches exactly what was written, and Host extra colours are
// ordinary keys.
import { afterEach, describe, expect, it, vi } from "vitest"
import { createStore } from "zustand/vanilla"
import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultThemeState,
} from "../config/defaults"
import {
  RESTORE_ATTRS_RECORD,
  THEMER_BRIDGE_ATTRIBUTE,
  THEMER_SIM_ATTRIBUTE,
  THEMER_STYLE_ATTRIBUTE,
  THEMER_TOKENS_ATTRIBUTE,
} from "../config/constants"
import { BRIDGE_RADII_FALLBACK_CSS, getRuntimeBridgeCss } from "./css-bridge"
import { configureExtraColors } from "../config/extra-colors"
import type { CustomShadowScale, ThemeState } from "../types"
import { FRAMING_RECIPES } from "../types/design-axes"
import { FAMILY_OVERRIDE_SCHEMA } from "../types/families"
import { SHADOW_INPUT_KEYS } from "../types/theme"
import {
  SHADOW_OVERRIDE_CSS,
  THEMER_OVERRIDES_ATTRIBUTE,
  applyThemeToElement,
  buildTokenSheetCss,
  clearRestoreAttributes,
  computeThemeAttributes,
  computeThemeProperties,
  removeThemeFromElement,
  startThemedDocument,
} from "./apply-theme"
import { FakeDocument } from "./fake-document.test-helper"
import { SHADOW_SCALE_KEYS } from "./shadows"

interface FlatPatch {
  primary?: string
  background?: string
  accent?: string
  "font-sans"?: string
  "font-heading"?: string
  "font-serif"?: string
  "font-mono"?: string
  "letter-spacing"?: string
  "shadow-offset-x"?: string
  "shadow-opacity"?: string
  signal?: string
  "success-foreground"?: string
  [extra: string]: string | undefined
}

function themeWith(
  patch: FlatPatch,
  mode: ThemeState["currentMode"] = "light"
): ThemeState {
  const lightColors: ThemeState["color"]["light"] = {
    ...defaultThemeState.color.light,
  }
  const darkColors: ThemeState["color"]["dark"] = {
    ...defaultThemeState.color.dark,
  }
  const fonts = { ...defaultThemeState.typography.fonts }
  let letterSpacing = defaultThemeState.typography.letterSpacing
  let shadows: CustomShadowScale | undefined = defaultThemeState.finish.shadows

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    if (key === "font-sans") fonts.sans = value
    else if (key === "font-heading") fonts.heading = value
    else if (key === "font-serif") fonts.serif = value
    else if (key === "font-mono") fonts.mono = value
    else if (key === "letter-spacing") letterSpacing = value
    else if (key === "shadow-offset-x") {
      shadows = { ...(shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE), offsetX: value }
    } else if (key === "shadow-opacity") {
      const base = shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE
      shadows = {
        ...base,
        light: { ...base.light, opacity: value },
        dark: { ...base.dark, opacity: value },
      }
    } else {
      lightColors[key] = value
      darkColors[key] = value
    }
  }

  return {
    ...defaultThemeState,
    currentMode: mode,
    color: {
      ...defaultThemeState.color,
      light: lightColors as ThemeState["color"]["light"],
      dark: darkColors as ThemeState["color"]["dark"],
    },
    typography: {
      ...defaultThemeState.typography,
      fonts,
      letterSpacing,
    },
    finish: shadows
      ? { ...defaultThemeState.finish, shadows }
      : defaultThemeState.finish,
  }
}

function root(doc: FakeDocument) {
  return doc.documentElement as unknown as HTMLElement
}

function tokenSheet(doc: FakeDocument) {
  return doc
    .headChildren("style")
    .find((el) => el.hasAttribute(THEMER_TOKENS_ATTRIBUTE))
}

function overrideSheet(doc: FakeDocument) {
  return doc
    .headChildren("style")
    .find((el) => el.hasAttribute(THEMER_OVERRIDES_ATTRIBUTE))
}

function bridgeSheet(doc: FakeDocument) {
  return doc
    .headChildren("style")
    .find((el) => el.hasAttribute(THEMER_BRIDGE_ATTRIBUTE))
}

function parseTokenSheetMode(
  css: string,
  mode: "light" | "dark"
): Record<string, string> {
  const parseBlock = (selector: string): Record<string, string> => {
    const marker = `${selector} {\n`
    const start = css.indexOf(marker)
    if (start === -1) return {}
    const bodyStart = start + marker.length
    const end = css.indexOf("\n}", bodyStart)
    const body = css.slice(bodyStart, end)
    const result: Record<string, string> = {}
    for (const line of body.split("\n")) {
      const m = /^\s*([a-zA-Z0-9-]+|--[a-zA-Z0-9-]+):\s*(.+);$/.exec(line)
      if (m) result[m[1]!] = m[2]!
    }
    return result
  }
  const common = parseBlock(":root:root")
  const modeBlock = parseBlock(
    mode === "dark"
      ? '.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"]'
      : ':root:root, [data-ui-mode="light"][data-ui-mode="light"]'
  )
  const hostOptLight =
    mode === "light"
      ? parseBlock(
          ':root:not(.dark), [data-ui-mode="light"][data-ui-mode="light"]'
        )
      : {}
  const merged = { ...common, ...modeBlock, ...hostOptLight }
  for (const [k, v] of Object.entries(merged)) {
    if (v === "initial") delete merged[k]
  }
  return merged
}

describe("computeThemeProperties", () => {
  it("keeps colour and font values exactly as stored", () => {
    const properties = computeThemeProperties(
      themeWith({
        primary: "oklch(0.55 0.2 280)",
        background: "#FAF7F2",
        accent: "hsl(20 80% 50%)",
        "font-sans": "var(--font-dm-sans), sans-serif",
        "font-heading": '"Source Serif 4", ui-serif, serif',
      })
    )

    expect(properties["--primary"]).toBe("oklch(0.55 0.2 280)")
    expect(properties["--background"]).toBe("#FAF7F2")
    expect(properties["--accent"]).toBe("hsl(20 80% 50%)")
    expect(properties["--font-sans"]).toBe("var(--font-dm-sans), sans-serif")
    expect(properties["--font-heading"]).toBe(
      '"Source Serif 4", ui-serif, serif'
    )
  })

  it("derives the tracking scale from the letter-spacing", () => {
    const properties = computeThemeProperties(
      themeWith({ "letter-spacing": "0.02em" })
    )

    expect(properties["letter-spacing"]).toBe("0.02em")
    expect(properties["--letter-spacing"]).toBe("0.02em")
    expect(properties["--tracking-tighter"]).toBe(
      "calc(var(--letter-spacing) - 0.05em)"
    )
    expect(properties["--tracking-tight"]).toBe(
      "calc(var(--letter-spacing) - 0.025em)"
    )
    expect(properties["--tracking-normal"]).toBe("var(--letter-spacing)")
    expect(properties["--tracking-wide"]).toBe(
      "calc(var(--letter-spacing) + 0.025em)"
    )
    expect(properties["--tracking-wider"]).toBe(
      "calc(var(--letter-spacing) + 0.05em)"
    )
    expect(properties["--tracking-widest"]).toBe(
      "calc(var(--letter-spacing) + 0.1em)"
    )
  })

  it('uses "0em" as the tracking calc base when letter-spacing is "normal" and omits neutral bare letter-spacing', () => {
    const properties = computeThemeProperties(
      themeWith({ "letter-spacing": "normal" })
    )

    expect(properties["letter-spacing"]).toBeUndefined()
    expect(properties["--letter-spacing"]).toBe("normal")
    expect(properties["--tracking-normal"]).toBe("0em")
    expect(properties["--tracking-tighter"]).toBe("calc(0em - 0.05em)")
    expect(properties["--tracking-widest"]).toBe("calc(0em + 0.1em)")
  })

  it("leaves the host's shadow scale alone while the inputs are the defaults in both light and dark modes", () => {
    const scaleSet = new Set(SHADOW_SCALE_KEYS.map((key) => `--${key}`))
    const rawSet = new Set(SHADOW_INPUT_KEYS.map((key) => `--${key}`))

    const lightProps = computeThemeProperties(defaultThemeState, "light")
    expect(Object.keys(lightProps).filter((key) => scaleSet.has(key))).toEqual(
      []
    )
    expect(Object.keys(lightProps).filter((key) => rawSet.has(key))).toEqual([])
    expect(lightProps["--shadow-surface"]).toBe("0 0 #0000")
    expect(lightProps["--shadow-floating"]).toBeTruthy()

    const darkProps = computeThemeProperties(defaultThemeState, "dark")
    expect(Object.keys(darkProps).filter((key) => scaleSet.has(key))).toEqual(
      []
    )
    expect(Object.keys(darkProps).filter((key) => rawSet.has(key))).toEqual([])
    expect(darkProps["--shadow-surface"]).toBe("0 0 #0000")

    // Light's default opacity ("0.1") differs from dark's default ("0.25"),
    // so setting "0.1" in dark mode counts as own shadows.
    const darkWithLightOpacity: ThemeState = {
      ...defaultThemeState,
      currentMode: "dark",
      finish: {
        ...defaultThemeState.finish,
        shadows: {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark, opacity: "0.1" },
        },
      },
    }
    expect(
      Object.keys(computeThemeProperties(darkWithLightOpacity, "dark")).filter(
        (key) => scaleSet.has(key)
      )
    ).toHaveLength(8)
  })

  it("re-keys the property map cache on ThemeState identity and never calls JSON.stringify", () => {
    const first = themeWith({ "shadow-offset-x": "4px" })
    const second: ThemeState = { ...first }

    const stringifySpy = vi.spyOn(JSON, "stringify")
    try {
      const firstMap = computeThemeProperties(first, "light")
      const firstMapAgain = computeThemeProperties(first, "light")
      const secondMap = computeThemeProperties(second, "light")

      expect(firstMapAgain).toBe(firstMap)
      expect(secondMap).not.toBe(firstMap)
      expect(secondMap).toEqual(firstMap)
      expect(stringifySpy).not.toHaveBeenCalled()
    } finally {
      stringifySpy.mockRestore()
    }
  })

  it("writes the per-size shadows and derived surface shadows without leaking raw shadow inputs", () => {
    const keys = Object.keys(
      computeThemeProperties(themeWith({ "shadow-offset-x": "4px" }))
    )

    for (const size of ["2xs", "xs", "sm", "md", "lg", "xl", "2xl"]) {
      expect(keys).toContain(`--shadow-${size}`)
    }
    expect(keys).toContain("--shadow")
    expect(keys).toContain("--shadow-surface")
    expect(keys).toContain("--shadow-floating")
    const allowed = new Set([
      ...SHADOW_SCALE_KEYS.map((key) => `--${key}`),
      "--shadow-surface",
      "--shadow-floating",
    ])
    expect(
      keys.filter((key) => key.startsWith("--shadow") && !allowed.has(key))
    ).toEqual([])
  })

  it("exposes derived surface tokens and active Component Family overrides via computeThemeProperties", () => {
    const themed: ThemeState = {
      ...defaultThemeState,
      framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.nested },
      finish: { ...defaultThemeState.finish, profile: "glazed" },
      familyOverrides: { cards: { radius: "22px" } },
    }
    const props = computeThemeProperties(themed, "light")
    expect(props["--material-blur"]).toBe("12px")
    expect(props["--cards-radius"]).toBe("22px")
    expect(props["--buttons-radius"]).toBeUndefined()
  })
})

describe("applyThemeToElement / removeThemeFromElement", () => {
  it("emits all properties via managed <style data-themer-tokens> and leaves inline host styles alone", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    html.style.setProperty("--host-owned", "1")

    applyThemeToElement(defaultThemeState, html)
    const keys = Object.keys(computeThemeProperties(defaultThemeState, "light"))
    expect(keys.length).toBeGreaterThan(0)
    expect([...doc.documentElement.style.values.keys()]).toEqual([
      "--host-owned",
    ])
    const sheet = tokenSheet(doc)
    expect(sheet).toBeDefined()
    const lightEmitted = parseTokenSheetMode(sheet!.textContent, "light")
    for (const key of keys) expect(lightEmitted[key]).toBeTruthy()

    removeThemeFromElement(html)
    expect(tokenSheet(doc)).toBeUndefined()
    expect([...doc.documentElement.style.values.keys()]).toEqual([
      "--host-owned",
    ])
  })

  it("drops properties a re-applied theme no longer has", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    const withExtra = themeWith({ "letter-spacing": "0.01em" })
    applyThemeToElement(
      {
        ...withExtra,
        color: {
          ...withExtra.color,
          light: { ...withExtra.color.light, "chart-9": "red" },
        },
      },
      html
    )
    expect(
      parseTokenSheetMode(tokenSheet(doc)!.textContent, "light")["--chart-9"]
    ).toBe("red")

    applyThemeToElement(withExtra, html)
    expect(
      parseTokenSheetMode(tokenSheet(doc)!.textContent, "light")["--chart-9"]
    ).toBeUndefined()
  })

  it("writes zero inline styles and updates the managed token sheet once on a one-token edit, on each document", () => {
    const host = new FakeDocument()
    const frame = new FakeDocument()
    const before = themeWith({ "shadow-offset-x": "2px" })
    applyThemeToElement(before, root(host))
    const store = createStore(() => ({ themeState: before }))
    const stop = startThemedDocument(frame.asDocument, store)
    const after = themeWith({
      "shadow-offset-x": "2px",
      primary: "oklch(0.5 0.1 42)",
    })

    for (const doc of [host, frame]) {
      const style = doc.documentElement.style
      const set = vi.spyOn(style, "setProperty")
      const remove = vi.spyOn(style, "removeProperty")
      if (doc === host) applyThemeToElement(after, root(doc))
      else store.setState({ themeState: after })

      expect(set).not.toHaveBeenCalled()
      expect(remove).not.toHaveBeenCalled()
      const emitted = parseTokenSheetMode(tokenSheet(doc)!.textContent, "light")
      for (const [key, value] of Object.entries(
        computeThemeProperties(after, "light")
      )) {
        expect(emitted[key]).toBe(value)
      }
    }
    stop()
  })

  it("writes the whole Theme onto a document it has no record of", () => {
    const old = new FakeDocument()
    const theme = themeWith({ primary: "#123456" })
    const store = createStore(() => ({ themeState: theme }))
    const stopOld = startThemedDocument(old.asDocument, store)

    // The Live frame navigated: a new document, same Theme state.
    const navigated = new FakeDocument()
    const stop = startThemedDocument(navigated.asDocument, store)

    const keys = Object.keys(computeThemeProperties(theme, "light"))
    const emitted = parseTokenSheetMode(
      tokenSheet(navigated)!.textContent,
      "light"
    )
    expect(keys.length).toBeGreaterThan(0)
    expect(Object.keys(emitted).sort()).toEqual([...keys].sort())
    stop()
    stopOld()
  })

  it("writes the whole Theme again after it was removed from the element", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    const theme = themeWith({ primary: "#123456" })
    applyThemeToElement(theme, html)
    removeThemeFromElement(html)

    applyThemeToElement(theme, html)

    const keys = Object.keys(computeThemeProperties(theme, "light"))
    const emitted = parseTokenSheetMode(tokenSheet(doc)!.textContent, "light")
    expect(Object.keys(emitted).sort()).toEqual([...keys].sort())
  })

  it("injects one 7-layer shadow override sheet per document (zero !important, zero --_ui-shadow) and removes it", () => {
    const doc = new FakeDocument()
    const html = root(doc)

    applyThemeToElement(defaultThemeState, html)
    applyThemeToElement(themeWith({ "shadow-opacity": "0.3" }), html)

    const override = overrideSheet(doc)
    expect(override).toBeDefined()
    expect(
      doc
        .headChildren("style")
        .filter((el) => el.hasAttribute(THEMER_OVERRIDES_ATTRIBUTE))
    ).toHaveLength(1)
    expect(override!.getAttribute(THEMER_OVERRIDES_ATTRIBUTE)).toBe("")
    expect(override!.textContent).toBe(SHADOW_OVERRIDE_CSS)
    expect(SHADOW_OVERRIDE_CSS).not.toContain("!important")
    expect(SHADOW_OVERRIDE_CSS).not.toContain("--_ui-shadow")
    expect(SHADOW_OVERRIDE_CSS).toContain(
      "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"
    )
    expect(SHADOW_OVERRIDE_CSS).toContain("@layer themer-shadow-base")
    expect(SHADOW_OVERRIDE_CSS).toContain(
      ".shadow-sm { --tw-shadow: var(--shadow-sm); }"
    )
    expect(SHADOW_OVERRIDE_CSS).toContain(
      ".shadow { --tw-shadow: var(--shadow); }"
    )
    // State variants live in @layer themer-shadow-variants above @layer themer-bridge.
    expect(SHADOW_OVERRIDE_CSS).toContain("@layer themer-shadow-variants")
    expect(SHADOW_OVERRIDE_CSS).toContain(
      String.raw`.hover\:shadow-md:hover { --tw-shadow: var(--shadow-md); }`
    )

    removeThemeFromElement(html)
    expect(doc.headChildren("style")).toEqual([])
  })

  // Tailwind inlines shadow values, so a host variant rule left alone shows
  // the stock shadow; mirrored rules live in `@layer themer-shadow-variants`
  // with zero `!important`, zero `--_ui-shadow`, preserving `@media`,
  // `@supports`, `@container`, and `shadow-none`.
  it("mirrors the host's variant shadow rules into @layer themer-shadow-variants, keeping @media, @container, and shadow-none", () => {
    const doc = new FakeDocument()
    const hover = String.raw`.\[button\]\:not-disabled\:hover\:shadow-md:is(button):not(:disabled):hover`
    const active = String.raw`.data-active\:shadow-sm[data-active]`
    const hoverNone = String.raw`.hover\:shadow-none:hover`
    const wide = String.raw`.\32 xl\:shadow-lg`
    const inCard = String.raw`.\@md\/card\:shadow-xl`
    doc.styleSheets = [
      {
        cssRules: [
          {
            name: "utilities",
            cssText: "@layer utilities {}",
            cssRules: [
              shadowRule(".shadow-xs"),
              shadowRule(active),
              shadowRule(hoverNone),
              shadowRule(String.raw`.hover\:shadow-md\/50:hover`),
              {
                cssText: "@media (hover: hover) {}",
                cssRules: [shadowRule(hover)],
              },
              {
                cssText: "@media (width >= 96rem) {}",
                cssRules: [shadowRule(wide)],
              },
              {
                containerName: "card",
                containerQuery: "(width >= 28rem)",
                cssText: "@container card (width >= 28rem) {}",
                cssRules: [shadowRule(inCard)],
              },
            ],
          },
        ],
      },
      // A cross-origin sheet cannot be read.
      {
        get cssRules(): never {
          throw new Error("SecurityError")
        },
      },
    ]

    applyThemeToElement(themeWith({ "shadow-opacity": "0.3" }), root(doc))

    const text = overrideSheet(doc)!.textContent
    expect(text.startsWith(SHADOW_OVERRIDE_CSS)).toBe(true)
    expect(text).not.toContain("!important")
    expect(text).not.toContain("--_ui-shadow")
    expect(text.slice(SHADOW_OVERRIDE_CSS.length)).toBe(
      [
        "",
        "@layer themer-shadow-variants {",
        `${active} { --tw-shadow: var(--shadow-sm); }`,
        `${hoverNone} { --tw-shadow: 0 0 #0000; }`,
        "@media (hover: hover) {",
        `${hover} { --tw-shadow: var(--shadow-md); }`,
        "}",
        "@media (width >= 96rem) {",
        `${wide} { --tw-shadow: var(--shadow-lg); }`,
        "}",
        "@container card (width >= 28rem) {",
        `${inCard} { --tw-shadow: var(--shadow-xl); }`,
        "}",
        "}",
      ].join("\n")
    )
  })

  it("covers a stylesheet that loaded since the sheet was written on the next apply", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    const theme = themeWith({ "shadow-opacity": "0.3" })
    applyThemeToElement(theme, html)
    expect(overrideSheet(doc)!.textContent).toBe(SHADOW_OVERRIDE_CSS)

    const active = String.raw`.data-active\:shadow:is([data-active])`
    doc.styleSheets.push({ cssRules: [shadowRule(active)] })
    applyThemeToElement(theme, html)

    expect(
      doc
        .headChildren("style")
        .filter((el) => el.hasAttribute(THEMER_OVERRIDES_ATTRIBUTE))
    ).toHaveLength(1)
    expect(overrideSheet(doc)!.textContent).toBe(
      `${SHADOW_OVERRIDE_CSS}\n@layer themer-shadow-variants {\n${active} { --tw-shadow: var(--shadow); }\n}`
    )
  })
  // The Themer's own sheet holds variant shadow rules scoped to its UI; on a
  // stylesheet-count change only the Host's sheets are read.
  it("mirrors a variant shadow rule from a Host sheet but not the same rule from the Themer's own sheet", () => {
    const doc = new FakeDocument()
    const active = String.raw`.data-active\:shadow-sm[data-active]`
    const themerStyle = doc.createElement("style")
    themerStyle.setAttribute(THEMER_STYLE_ATTRIBUTE, "")
    const hostStyle = doc.createElement("style")
    expect(themerStyle.hasAttribute(THEMER_STYLE_ATTRIBUTE)).toBe(true)
    expect(themerStyle.getAttributeNames()).toEqual([THEMER_STYLE_ATTRIBUTE])
    hostStyle.setAttribute("data-temp", "1")
    hostStyle.removeAttribute("data-temp")
    expect(hostStyle.hasAttribute("data-temp")).toBe(false)
    expect(hostStyle.getAttributeNames()).toEqual([])

    doc.styleSheets = [
      {
        ownerNode: themerStyle,
        cssRules: [shadowRule(active)],
      },
      { ownerNode: hostStyle, cssRules: [shadowRule(active)] },
    ]

    applyThemeToElement(themeWith({ "shadow-opacity": "0.3" }), root(doc))

    expect(overrideSheet(doc)!.textContent).toBe(
      `${SHADOW_OVERRIDE_CSS}\n@layer themer-shadow-variants {\n${active} { --tw-shadow: var(--shadow-sm); }\n}`
    )
  })

  it("skips data-themer-bridge, data-themer-tokens, and data-themer-sim sheets during variant shadow CSSOM walks", () => {
    const doc = new FakeDocument()
    const active = String.raw`.data-active\:shadow-lg[data-active]`
    const bridgeStyle = doc.createElement("style")
    bridgeStyle.setAttribute(THEMER_BRIDGE_ATTRIBUTE, "")
    const tokensStyle = doc.createElement("style")
    tokensStyle.setAttribute(THEMER_TOKENS_ATTRIBUTE, "")
    const simStyle = doc.createElement("style")
    simStyle.setAttribute(THEMER_SIM_ATTRIBUTE, "")

    doc.styleSheets = [
      { ownerNode: bridgeStyle, cssRules: [shadowRule(active)] },
      { ownerNode: tokensStyle, cssRules: [shadowRule(active)] },
      { ownerNode: simStyle, cssRules: [shadowRule(active)] },
    ]

    applyThemeToElement(themeWith({ "shadow-opacity": "0.3" }), root(doc))

    expect(overrideSheet(doc)!.textContent).toBe(SHADOW_OVERRIDE_CSS)
  })

  it("re-mirrors variant shadow rules on an equal-length SPA stylesheet swap without using Array.from on steady-state edits (Neon P3#11)", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    const theme = themeWith({ "shadow-opacity": "0.3" })
    const routeA = String.raw`.data-active\:shadow-sm[data-active]`
    const routeB = String.raw`.data-active\:shadow-xl[data-active]`
    const sheetA = { cssRules: [shadowRule(routeA)] }
    const sheetB = { cssRules: [shadowRule(routeB)] }

    doc.styleSheets = [sheetA]
    applyThemeToElement(theme, html)
    expect(overrideSheet(doc)!.textContent).toContain(routeA)

    // Steady-state edit with unchanged sheet references triggers zero CSSOM walks.
    const arrayFromSpy = vi.spyOn(Array, "from")
    applyThemeToElement(
      themeWith({ "shadow-opacity": "0.3", primary: "#123456" }),
      html
    )
    expect(
      arrayFromSpy.mock.calls.filter(([arg]) => arg === doc.styleSheets)
    ).toHaveLength(0)

    // Equal-length swap (1 sheet -> 1 different sheet) must re-mirror routeB.
    doc.styleSheets = [sheetB]
    applyThemeToElement(theme, html)
    expect(overrideSheet(doc)!.textContent).toContain(routeB)
    expect(overrideSheet(doc)!.textContent).not.toContain(routeA)
  })

  it("skips disabled sheets, preserves sheet-level media conditions, walks nested CSS rules, and guards wildcard card shadow rules (S2-F12, Neon P2#5)", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    const printOnly = String.raw`.data-active\:shadow-sm[data-active]`
    const disabledRule = String.raw`.data-active\:shadow-xs[data-active]`
    const nestedHover = String.raw`&:hover`
    const nestedParent = String.raw`.hover\:shadow-md`
    const wildcardCard = String.raw`:is(.\*\:data-\[slot\=card\]\:shadow-xs > *)[data-slot=card]`
    const directWide = String.raw`.\32 xl\:shadow-lg`

    doc.styleSheets = [
      {
        disabled: true,
        cssRules: [shadowRule(disabledRule)],
      },
      {
        media: { mediaText: "print" },
        cssRules: [shadowRule(printOnly)],
      },
      {
        cssRules: [
          {
            cssText: `${nestedParent} { ${nestedHover} { --tw-shadow: 0 4px 6px red; } }`,
            selectorText: nestedParent,
            cssRules: [
              {
                cssText: `${nestedHover} { --tw-shadow: 0 4px 6px red; }`,
                selectorText: nestedHover,
                style: {
                  getPropertyValue: (p: string) =>
                    p === "--tw-shadow" ? "0 4px 6px red" : "",
                },
              },
            ],
          },
          shadowRule(wildcardCard),
          shadowRule(directWide),
        ],
      },
    ]

    applyThemeToElement(themeWith({ "shadow-opacity": "0.3" }), html)

    const text = overrideSheet(doc)!.textContent
    expect(text).not.toContain(disabledRule)
    expect(text).toContain(
      `@media print {\n${printOnly} { --tw-shadow: var(--shadow-sm); }\n}`
    )
    expect(text).toContain(
      `${nestedParent} {\n${nestedHover} { --tw-shadow: var(--shadow-md); }\n}`
    )
    // Wildcard card shadow rule is guarded by transparent outer framing @scope before direct rules,
    // and single-class direct utilities are boosted to (0,2,0) so they beat the (0,2,0) guard.
    const wildcardGuardIdx = text.indexOf(
      '@scope ([data-ui-framing~="e-split"]'
    )
    const directWideIdx = text.indexOf(
      `${directWide}${directWide} { --tw-shadow: var(--shadow-lg); }`
    )
    expect(wildcardGuardIdx).toBeGreaterThan(-1)
    expect(text).toContain(`${wildcardCard} { --tw-shadow: 0 0 #0000; }`)
    expect(directWideIdx).toBeGreaterThan(wildcardGuardIdx)
  })

  it("skips scanning doc.head.children on steady-state shadow-free applies (S2-F23)", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    applyThemeToElement(defaultThemeState, html)

    const childrenGetter = vi.spyOn(doc.head, "children", "get")
    applyThemeToElement(themeWith({ primary: "#123456" }), html)
    // Only token sheet update happens via cached reference; head.children is never scanned.
    expect(childrenGetter).not.toHaveBeenCalled()
  })
})

/** A compiled Tailwind shadow rule, as the CSSOM gives it. */
function shadowRule(selectorText: string) {
  const shadow = "0 4px 6px -1px var(--tw-shadow-color, #0000001a)"
  return {
    cssText: `${selectorText} { --tw-shadow: ${shadow}; }`,
    selectorText,
    style: {
      getPropertyValue: (property: string) =>
        property === "--tw-shadow" ? shadow : "",
    },
  }
}

describe("startThemedDocument", () => {
  const OWN_SHADOWS = { "shadow-offset-x": "4px" }

  /** A document holding the head script's restore sheet. */
  function documentWithRestoreSheet() {
    const doc = new FakeDocument()
    const restore = doc.createElement("style")
    restore.setAttribute("id", "themercn-restore")
    doc.head.appendChild(restore)
    return doc
  }

  const fontLinks = (doc: FakeDocument) =>
    doc
      .headChildren("link")
      .map((link) => link.getAttribute("data-themer-font"))

  it("themes the document with the store's Theme and its fonts, in place of the restore sheet", () => {
    const doc = documentWithRestoreSheet()
    const store = createStore(() => ({
      themeState: themeWith({
        ...OWN_SHADOWS,
        primary: "#123456",
        "font-sans": "Inter, sans-serif",
      }),
    }))

    const stop = startThemedDocument(doc.asDocument, store)

    expect(
      parseTokenSheetMode(tokenSheet(doc)!.textContent, "light")["--primary"]
    ).toBe("#123456")
    expect(doc.getElementById("themercn-restore")).toBeNull()
    expect(fontLinks(doc)).toEqual(["Inter"])
    expect(
      doc.head.children.filter(
        (child) => child.getAttribute(THEMER_OVERRIDES_ATTRIBUTE) != null
      )
    ).toHaveLength(1)
    stop()
  })

  it("follows every Theme state change without toggling the dark class", () => {
    const doc = new FakeDocument()
    const store = createStore(() => ({ themeState: themeWith({}) }))
    const stop = startThemedDocument(doc.asDocument, store)

    store.setState({
      themeState: themeWith(
        { primary: "#abcdef", "font-sans": "Lora, serif" },
        "dark"
      ),
    })

    expect(
      parseTokenSheetMode(tokenSheet(doc)!.textContent, "dark")["--primary"]
    ).toBe("#abcdef")
    expect(fontLinks(doc)).toEqual(["Lora"])
    expect(doc.documentElement.classList.contains("dark")).toBe(false)
    stop()
  })

  it("keeps one link per Google family through re-applies, skipping host and system fonts", () => {
    const doc = new FakeDocument()
    const fonts = {
      "font-sans": "Inter, ui-sans-serif, sans-serif",
      "font-heading": '"Source Serif 4", ui-serif, serif',
      "font-serif": "var(--font-fraunces), ui-serif, Georgia, serif",
      "font-mono": "ui-monospace, monospace",
    }
    const store = createStore(() => ({ themeState: themeWith(fonts) }))
    const stop = startThemedDocument(doc.asDocument, store)

    store.setState({ themeState: themeWith({ ...fonts, primary: "#abcdef" }) })

    expect(fontLinks(doc).sort()).toEqual(["Inter", "Source Serif 4"])
    stop()
    expect(doc.head.children).toEqual([])
  })

  it("on stop, removes everything it wrote and no longer follows the store", () => {
    const doc = new FakeDocument()
    const store = createStore(() => ({
      themeState: themeWith({
        ...OWN_SHADOWS,
        "font-sans": "Inter, sans-serif",
      }),
    }))
    const stop = startThemedDocument(doc.asDocument, store)

    stop()
    store.setState({ themeState: themeWith({ primary: "#abcdef" }) })

    expect(doc.documentElement.style.length).toBe(0)
    expect(doc.head.children).toEqual([])
  })

  it("skips a document that is gone, and still cleans it on stop", () => {
    const doc = new FakeDocument()
    const store = createStore(() => ({
      themeState: themeWith({ "font-sans": "Inter, sans-serif" }),
    }))
    const stop = startThemedDocument(doc.asDocument, store)
    const written = tokenSheet(doc)!.textContent

    // The frame navigated away: the next edit must not reach the old page.
    doc.gone = true
    store.setState({ themeState: themeWith({ primary: "#abcdef" }) })
    expect(tokenSheet(doc)!.textContent).toBe(written)

    stop()
    expect(doc.documentElement.style.length).toBe(0)
    expect(doc.head.children).toEqual([])
  })

  it("mounts <style data-themer-bridge>, <style data-themer-tokens>, and <style data-themer-overrides> in order and removes them cleanly on stop", () => {
    const doc = new FakeDocument()
    const store = createStore(() => ({
      themeState: themeWith({ ...OWN_SHADOWS, primary: "#123456" }),
    }))

    const stop = startThemedDocument(doc.asDocument, store)

    const styles = doc.headChildren("style")
    expect(styles).toHaveLength(3)
    expect(styles[0]!.getAttribute(THEMER_BRIDGE_ATTRIBUTE)).toBe("")
    expect(styles[0]!.textContent).toBe(
      getRuntimeBridgeCss({ tierARadii: false })
    )
    expect(styles[1]!.getAttribute(THEMER_TOKENS_ATTRIBUTE)).toBe("")
    expect(styles[1]!.textContent).toBe(
      buildTokenSheetCss(store.getState().themeState)
    )
    expect(styles[2]!.getAttribute(THEMER_OVERRIDES_ATTRIBUTE)).toBe("")

    // Re-applies reuse the existing bridge and token sheets without inserting another.
    const appendSpy = vi.spyOn(doc.head, "appendChild")
    store.setState({
      themeState: themeWith({ ...OWN_SHADOWS, primary: "#654321" }),
    })
    expect(appendSpy).not.toHaveBeenCalled()
    expect(
      doc
        .headChildren("style")
        .filter((el) => el.hasAttribute(THEMER_BRIDGE_ATTRIBUTE))
    ).toHaveLength(1)

    stop()
    expect(doc.headChildren("style")).toEqual([])
  })

  it("omits fallback radii on Tier A hosts, skips duplicating HOST_BRIDGE_CSS when Host signals --themer-static-bridge: 1, and adopts/cleans orphan bridge styles (Neon S2-P2#9)", () => {
    const tierADoc = new FakeDocument()
    tierADoc.view = {
      getComputedStyle: () => ({
        getPropertyValue: (prop: string) =>
          prop === "--themer-tier-a-radii" ? "1" : "",
      }),
    }
    const store = createStore(() => ({ themeState: themeWith({}) }))
    const stopTierA = startThemedDocument(tierADoc.asDocument, store)
    const tierABridge = bridgeSheet(tierADoc)!.textContent
    expect(tierABridge).toBe(getRuntimeBridgeCss({ tierARadii: true }))
    expect(tierABridge).not.toContain("[data-themer-preview-canvas]")
    stopTierA()

    // Static Tier A Host (e.g. apps/web shipping static themer-bridge.css):
    // skips mounting `<style data-themer-bridge>` completely.
    const staticTierADoc = new FakeDocument()
    staticTierADoc.view = {
      getComputedStyle: () => ({
        getPropertyValue: (prop: string) =>
          prop === "--themer-tier-a-radii" || prop === "--themer-static-bridge"
            ? "1"
            : "",
      }),
    }
    const stopStaticTierA = startThemedDocument(
      staticTierADoc.asDocument,
      store
    )
    expect(bridgeSheet(staticTierADoc)).toBeUndefined()
    stopStaticTierA()

    // Static Tier B Host (static bridge present, but no Tier A @theme inline):
    // mounts ONLY BRIDGE_RADII_FALLBACK_CSS.
    const staticTierBDoc = new FakeDocument()
    staticTierBDoc.view = {
      getComputedStyle: () => ({
        getPropertyValue: (prop: string) =>
          prop === "--themer-static-bridge" ? "1" : "",
      }),
    }
    const stopStaticTierB = startThemedDocument(
      staticTierBDoc.asDocument,
      store
    )
    expect(bridgeSheet(staticTierBDoc)!.textContent).toBe(
      BRIDGE_RADII_FALLBACK_CSS
    )
    stopStaticTierB()

    // Live frame document: omits Workspace preview mirror and respects Tier A.
    const frameDoc = new FakeDocument()
    frameDoc.view = {
      frameElement: {},
      getComputedStyle: () => ({
        getPropertyValue: (prop: string) =>
          prop === "--themer-tier-a-radii" ? "1" : "",
      }),
    }
    const stopFrame = startThemedDocument(frameDoc.asDocument, store)
    const frameBridge = bridgeSheet(frameDoc)!.textContent
    expect(frameBridge).toBe(getRuntimeBridgeCss({ tierARadii: true }))
    expect(frameBridge).not.toContain("[data-themer-preview-canvas]")
    stopFrame()
  })

  it("loads dark Google fonts for a dark Live iframe even while the Host store is in light mode (S2-F14)", () => {
    const frameDoc = new FakeDocument()
    frameDoc.view = { frameElement: {} }
    frameDoc.documentElement.classList.toggle("dark", true)

    const theme: ThemeState = {
      ...defaultThemeState,
      currentMode: "light",
      typography: {
        ...defaultThemeState.typography,
        fonts: {
          ...defaultThemeState.typography.fonts,
          sans: "Inter, sans-serif",
        },
        darkFonts: {
          sans: "Space Grotesk, sans-serif",
        },
      },
    }
    const store = createStore(() => ({ themeState: theme }))
    const stop = startThemedDocument(frameDoc.asDocument, store)

    expect(fontLinks(frameDoc)).toEqual(["Space Grotesk"])
    stop()
  })

  it("lets a fault in an apply to a shown document reach the caller", () => {
    const doc = new FakeDocument()
    const store = createStore(() => ({ themeState: themeWith({}) }))
    const stop = startThemedDocument(doc.asDocument, store)
    const sheet = tokenSheet(doc)!
    Object.defineProperty(sheet, "textContent", {
      configurable: true,
      get: () => "",
      set: () => {
        throw new Error("style write failed")
      },
    })

    expect(() =>
      store.setState({ themeState: themeWith({ primary: "#abcdef" }) })
    ).toThrow("style write failed")
    stop()
  })
})

describe("host extra colours", () => {
  afterEach(() => configureExtraColors())

  it("writes set extras into <style data-themer-tokens> and removes them with the theme", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    const theme = themeWith({ signal: "#3457FF", "success-foreground": "" })

    applyThemeToElement(theme, html)
    expect(
      parseTokenSheetMode(tokenSheet(doc)!.textContent, "light")["--signal"]
    ).toBe("#3457FF")
    // An unset (blank) extra is not written: the host's CSS value shows.
    expect(
      parseTokenSheetMode(tokenSheet(doc)!.textContent, "light")[
        "--success-foreground"
      ]
    ).toBeUndefined()

    applyThemeToElement(themeWith({}), html)
    expect(
      parseTokenSheetMode(tokenSheet(doc)!.textContent, "light")["--signal"]
    ).toBeUndefined()

    applyThemeToElement(theme, html)
    removeThemeFromElement(html)
    expect(tokenSheet(doc)).toBeUndefined()
    expect(doc.documentElement.style.length).toBe(0)
  })

  it("removes an orphaned <style data-themer-tokens> even without a WeakMap record while leaving host inline styles intact", () => {
    configureExtraColors([
      { title: "Brand", colors: [{ key: "signal", label: "Signal" }] },
    ])
    const doc = new FakeDocument()
    const html = root(doc)
    const orphanTokens = doc.createElement("style")
    orphanTokens.setAttribute(THEMER_TOKENS_ATTRIBUTE, "")
    orphanTokens.textContent = ":root:root { --signal: red; }"
    doc.head.appendChild(orphanTokens)
    html.style.setProperty("--host-owned", "1")

    removeThemeFromElement(html)
    expect(tokenSheet(doc)).toBeUndefined()
    expect([...doc.documentElement.style.values.keys()]).toEqual([
      "--host-owned",
    ])
  })

  it("removes all FAMILY_OVERRIDE_SCHEMA CSS variables atomically when <style data-themer-tokens> is removed", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    const familyVars: string[] = []
    for (const schema of Object.values(FAMILY_OVERRIDE_SCHEMA)) {
      for (const descriptor of Object.values(schema)) {
        if (descriptor.kind === "var") {
          familyVars.push(descriptor.cssVar)
        }
      }
    }
    const orphanTokens = doc.createElement("style")
    orphanTokens.setAttribute(THEMER_TOKENS_ATTRIBUTE, "")
    orphanTokens.textContent = `:root:root { ${familyVars.map((v) => `${v}: 12px;`).join(" ")} }`
    doc.head.appendChild(orphanTokens)
    html.style.setProperty("--host-owned", "1")
    expect(familyVars.length).toBeGreaterThan(0)

    removeThemeFromElement(html)
    expect(tokenSheet(doc)).toBeUndefined()
    expect([...doc.documentElement.style.values.keys()]).toEqual([
      "--host-owned",
    ])
  })
})

describe("diffed data-ui-* attributes and restore reconciliation", () => {
  it("applies 16+ diffed data-ui-* attributes, skips unchanged attributes, removes dropped conditional ones, and clears on teardown", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    html.setAttribute("lang", "en")

    applyThemeToElement(defaultThemeState, html)
    const initialAttrs = computeThemeAttributes(defaultThemeState)
    expect(Object.keys(initialAttrs)).toHaveLength(16)
    for (const [name, value] of Object.entries(initialAttrs)) {
      expect(html.getAttribute(name)).toBe(value)
    }

    // One-token colour edit triggers ZERO attribute writes.
    const setSpy = vi.spyOn(doc.documentElement, "setAttribute")
    const removeSpy = vi.spyOn(doc.documentElement, "removeAttribute")
    applyThemeToElement(themeWith({ primary: "#123456" }), html)
    expect(setSpy).not.toHaveBeenCalled()
    expect(removeSpy).not.toHaveBeenCalled()

    // Single orthogonal axis switch writes exactly 1 attribute.
    const nested: ThemeState = {
      ...defaultThemeState,
      framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.nested },
    }
    applyThemeToElement(nested, html)
    expect(setSpy.mock.calls).toEqual([
      ["data-ui-framing", "e-nested h-nested f-nested"],
    ])
    expect(removeSpy).not.toHaveBeenCalled()

    // Adding and removing a conditional family attribute sets then removes consolidated data-ui-families.
    setSpy.mockClear()
    const withCardFraming: ThemeState = {
      ...nested,
      familyOverrides: { cards: { framing: "segmented" } },
    }
    applyThemeToElement(withCardFraming, html)
    expect(setSpy.mock.calls).toEqual([
      [
        "data-ui-families",
        "cards-e-split cards-f-segmented cards-framing cards-h-segmented",
      ],
    ])

    setSpy.mockClear()
    applyThemeToElement(nested, html)
    expect(setSpy).not.toHaveBeenCalled()
    expect(removeSpy.mock.calls).toEqual([["data-ui-families"]])

    // Teardown removes every data-ui-* attribute and preserves non-Theme attributes.
    removeThemeFromElement(html)
    expect(html.getAttribute("lang")).toBe("en")
    expect(
      doc.documentElement
        .getAttributeNames()
        .filter((name) => name.startsWith("data-ui-"))
    ).toEqual([])
  })

  it("reconciles pre-paint head-script data-ui-* attributes on first apply without redundant writes", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    const attrs = computeThemeAttributes(defaultThemeState)
    for (const [name, value] of Object.entries(attrs)) {
      html.setAttribute(name, value)
    }
    // Stale conditional attribute left over from an outdated/invalid pre-paint entry.
    html.setAttribute("data-ui-families", "cards-framing cards-framing-sleeve")

    const setSpy = vi.spyOn(doc.documentElement, "setAttribute")
    const removeSpy = vi.spyOn(doc.documentElement, "removeAttribute")
    applyThemeToElement(defaultThemeState, html)

    expect(setSpy).not.toHaveBeenCalled()
    expect(removeSpy.mock.calls).toEqual([["data-ui-families"]])
  })

  it("clearRestoreAttributes restores recorded pre-paint baseline values and preserves untouched static Host data-ui-* attributes", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    html.setAttribute("lang", "en")
    html.setAttribute("data-ui-finish", "glazed")
    html.setAttribute("data-ui-framing", "e-nested h-nested f-nested")
    html.setAttribute("data-ui-shell", "floating")
    html.setAttribute("data-ui-custom-host", "keep")
    html.setAttribute("data-ui-isolate", "")
    doc.view[RESTORE_ATTRS_RECORD] = {
      "data-ui-finish": "hairline",
      "data-ui-framing": null,
      "data-ui-shell": null,
    }

    clearRestoreAttributes(html)

    expect(html.getAttribute("lang")).toBe("en")
    expect(html.getAttribute("data-ui-isolate")).toBe("")
    expect(html.getAttribute("data-ui-custom-host")).toBe("keep")
    expect(html.getAttribute("data-ui-finish")).toBe("hairline")
    expect(html.getAttribute("data-ui-framing")).toBeNull()
    expect(html.getAttribute("data-ui-shell")).toBeNull()
    expect(doc.view[RESTORE_ATTRS_RECORD]).toBeUndefined()

    // Calling clearRestoreAttributes again with no recorded pre-paint mutations leaves static Host attrs untouched.
    clearRestoreAttributes(html)
    expect(html.getAttribute("data-ui-finish")).toBe("hairline")
    expect(html.getAttribute("data-ui-custom-host")).toBe("keep")
  })

  it("snapshots preexisting Host data-ui-* baseline before first live apply (or from pre-paint record) and restores it on removeThemeFromElement", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    html.setAttribute("data-ui-finish", "hairline")
    html.setAttribute("data-ui-framing", "e-unified h-integrated f-integrated")
    html.setAttribute("data-ui-shell", "inset")
    html.setAttribute("data-ui-custom-host", "keep")

    const glazedTheme: ThemeState = {
      ...defaultThemeState,
      finish: { ...defaultThemeState.finish, profile: "glazed" },
      framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.nested },
    }
    applyThemeToElement(glazedTheme, html)
    expect(html.getAttribute("data-ui-finish")).toBe("glazed")
    expect(html.getAttribute("data-ui-framing")).toBe(
      "e-nested h-nested f-nested"
    )
    // Active theme has shell="auto" so Host's data-ui-shell is hidden while override is on.
    expect(html.getAttribute("data-ui-shell")).toBeNull()
    expect(html.getAttribute("data-ui-custom-host")).toBe("keep")

    // Disabling / unmounting restores exact original Host attributes and strips Themer-added ones.
    removeThemeFromElement(html)
    expect(html.getAttribute("data-ui-finish")).toBe("hairline")
    expect(html.getAttribute("data-ui-framing")).toBe(
      "e-unified h-integrated f-integrated"
    )
    expect(html.getAttribute("data-ui-shell")).toBe("inset")
    expect(html.getAttribute("data-ui-custom-host")).toBe("keep")
    expect(html.getAttribute("data-ui-material")).toBeNull()
  })

  it("adopts pre-paint RESTORE_ATTRS_RECORD baseline on first live apply so subsequent teardown restores original Host values rather than pre-paint values", () => {
    const doc = new FakeDocument()
    const html = root(doc)
    // Simulate head script having already mutated data-ui-finish from "hairline" -> "molded"
    // and added data-ui-shell="floating" (originally null).
    html.setAttribute("data-ui-finish", "molded")
    html.setAttribute("data-ui-shell", "floating")
    doc.view[RESTORE_ATTRS_RECORD] = {
      "data-ui-finish": "hairline",
      "data-ui-shell": null,
    }

    applyThemeToElement(defaultThemeState, html)
    expect(html.getAttribute("data-ui-finish")).toBe("flat")
    expect(html.getAttribute("data-ui-shell")).toBeNull()

    removeThemeFromElement(html)
    expect(html.getAttribute("data-ui-finish")).toBe("hairline")
    expect(html.getAttribute("data-ui-shell")).toBeNull()
  })
})
