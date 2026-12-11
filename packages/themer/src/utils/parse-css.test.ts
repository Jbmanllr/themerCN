// Proves parseThemeCss on a Host app's generated token sheet
// (fixtures/host-tokens.css: root and .dark colours verbatim, the light-only
// radius mirrored into dark, .theme-inverse never read, host-only tokens
// listed once as ignored, next/font variables kept in font stacks) and on hand-written CSS: braces in comments and strings, nested
// at-rules, selector lists, repeated blocks, unit and colour normalisation,
// var() chains and cycles, and Host extra colour keys.
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultThemeState,
} from "../config/defaults"
import { resolveColorPalette } from "../config/palettes"
import { resolvePreset } from "../config/presets"
import type { ThemeState } from "../types"
import {
  FRAMING_RECIPES,
  formatFramingAttr,
  matchFramingRecipe,
} from "../types/design-axes"
import { applyColorTransforms } from "./color-transforms"
import { parseImportInput, parseThemeCss } from "./parse-css"
import { generateRegistryItem } from "./registry-item-generator"
import { encodeShareCode } from "./share-code"
import { generateThemeCss } from "./theme-generator"

const webCss = readFileSync(
  resolve(__dirname, "fixtures/host-tokens.css"),
  "utf8"
)

describe("parseThemeCss on a host token sheet", () => {
  const parsed = parseThemeCss(webCss)

  it("reads the root and .dark colours verbatim", () => {
    expect(parsed.color.light?.primary).toBe("#2B2430")
    expect(parsed.color.dark?.primary).toBe("#FAF7F2")
    expect(parsed.color.light?.background).toBe("#FAF7F2")
    expect(parsed.color.dark?.background).toBe("#1B1720")
    expect(parsed.color.light?.["destructive-foreground"]).toBe("#FAF7F2")
  })

  it("reads the shared radius into framing.radius", () => {
    expect(parsed.framing.radius).toBe("0.75rem")
  })

  it("never takes values from .theme-inverse", () => {
    // .theme-inverse swaps modes: reading it would flip light.primary to dark's.
    expect(parsed.color.light?.primary).not.toBe("#FAF7F2")
    expect(parsed.color.dark?.primary).not.toBe("#2B2430")
    expect(parsed.warnings.join("\n")).toContain(".theme-inverse")
  })

  it("lists host-only tokens as ignored, once each", () => {
    expect(parsed.ignored).toEqual(
      expect.arrayContaining(["--blush", "--evidence", "--signal"])
    )
    expect(new Set(parsed.ignored).size).toBe(parsed.ignored.length)
    expect(parsed.ignored).not.toContain("--color-blush")
    expect(parsed.ignored).not.toContain("--radius-lg")
  })

  it("keeps next/font variables in font stacks", () => {
    expect(parsed.typography.fonts?.serif).toBe(
      "var(--font-fraunces), ui-serif, Georgia, serif"
    )
    expect(parsed.typography.fonts?.sans).toBe("var(--font-dm-sans)")
    expect(parsed.ignored).not.toContain("--font-sans")
  })
})

describe("parseThemeCss font stacks", () => {
  it("drops unknown non-font vars but keeps the families around them", () => {
    const { typography, warnings } = parseThemeCss(
      `:root { --font-sans: var(--brand), var(--font-inter), Inter, sans-serif; }`
    )
    expect(typography.fonts?.sans).toBe("var(--font-inter), Inter, sans-serif")
    expect(warnings.join("\n")).toContain("var(--brand)")
    expect(warnings.join("\n")).not.toContain("var(--font-inter)")
  })
})

describe("parseThemeCss scanning", () => {
  it("is not fooled by braces in comments and strings", () => {
    const { color } = parseThemeCss(`
      /* } :root { --primary: red; } */
      :root {
        --content: "} {";
        --primary: #111111; /* trailing } brace */
        --secondary: #222222;
      }`)
    expect(color.light?.primary).toBe("#111111")
    expect(color.light?.secondary).toBe("#222222")
  })

  it("recurses into nested @layer, @media and @supports", () => {
    const { color } = parseThemeCss(`
      @layer base {
        @supports (color: oklch(0 0 0)) {
          @media (min-width: 40rem) { :root { --primary: oklch(0.5 0.1 200); } }
        }
        .dark { --primary: oklch(0.9 0.05 200); }
      }`)
    expect(color.light?.primary).toBe("oklch(0.5 0.1 200)")
    expect(color.dark?.primary).toBe("oklch(0.9 0.05 200)")
  })

  it("treats prefers-color-scheme: dark blocks as dark", () => {
    const { color } = parseThemeCss(`
      :root { --background: #ffffff; }
      @media (prefers-color-scheme: dark) { :root { --background: #000000; } }`)
    expect(color.light?.background).toBe("#ffffff")
    expect(color.dark?.background).toBe("#000000")
  })

  it("accepts selector lists and ignores compound selectors", () => {
    const { color, warnings } = parseThemeCss(`
      :root, html[data-theme="light"] { --primary: #111111; }
      [data-theme='dark'], html.dark { --primary: #eeeeee; }
      .dark .card { --primary: #ff0000; }
      .theme-x { --primary: #00ff00; }`)
    expect(color.light?.primary).toBe("#111111")
    expect(color.dark?.primary).toBe("#eeeeee")
    expect(warnings.join("\n")).toContain(".theme-x")
  })

  it("applies :root, .dark lists to both modes", () => {
    const { color } = parseThemeCss(":root, .dark { --ring: #123456; }")
    expect(color.light?.ring).toBe("#123456")
    expect(color.dark?.ring).toBe("#123456")
  })

  it("merges repeated blocks in source order", () => {
    const { color } = parseThemeCss(
      ":root { --primary: #111111; --accent: #222222; } :root { --primary: #333333; }"
    )
    expect(color.light?.primary).toBe("#333333")
    expect(color.light?.accent).toBe("#222222")
  })

  it("skips non-theme at-rules and their contents", () => {
    const { color, ignored } = parseThemeCss(`
      @import "tailwindcss";
      @keyframes spin { from { --primary: #f00; } }
      @font-face { font-family: X; src: url(data:font/woff2;base64,AAA); }
      @property --angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
      :root { --primary: #111111; }`)
    expect(color.light?.primary).toBe("#111111")
    expect(ignored).toEqual([])
  })

  it("reports unbalanced braces without throwing", () => {
    const { color, warnings } = parseThemeCss(":root { --primary: #111111;")
    expect(color.light?.primary).toBe("#111111")
    expect(warnings.join(" ")).toContain("Unbalanced")
  })

  it("returns nothing for text without theme variables", () => {
    const parsed = parseThemeCss("body { color: red; } hello")
    expect(parsed.color.light ?? {}).toEqual({})
    expect(parsed.color.dark ?? {}).toEqual({})
  })
})

describe("parseThemeCss values", () => {
  it("keeps oklch, hsl, rgb and named colours unconverted", () => {
    const { color } = parseThemeCss(`:root {
      --primary: oklch(0.205 0 0 / 50%);
      --secondary: hsl(210 40% 96%);
      --accent: rgb(10, 20, 30);
      --muted: rebeccapurple;
    }`)
    expect(color.light?.primary).toBe("oklch(0.205 0 0 / 50%)")
    expect(color.light?.secondary).toBe("hsl(210 40% 96%)")
    expect(color.light?.accent).toBe("rgb(10, 20, 30)")
    expect(color.light?.muted).toBe("rebeccapurple")
  })

  it("wraps Tailwind v3 bare HSL", () => {
    const { color } = parseThemeCss(
      ":root { --background: 0 0% 100%; --foreground: 222.2 84% 4.9%; }"
    )
    expect(color.light?.background).toBe("hsl(0 0% 100%)")
    expect(color.light?.foreground).toBe("hsl(222.2 84% 4.9%)")
  })

  it("normalises units", () => {
    const { framing, typography, finish } = parseThemeCss(`:root {
      --radius: 12px;
      --spacing: 0.25rem;
      --letter-spacing: -0.8px;
      --shadow-x: 2;
      --shadow-y: 0.25rem;
      --shadow-blur: 8px;
      --shadow-spread: 0;
      --shadow-opacity: 25%;
      --shadow-color: #000000;
    }`)
    expect(framing.radius).toBe("0.75rem")
    expect(framing.spacing).toBe("0.25rem")
    expect(typography.letterSpacing).toBe("-0.05em")
    expect(finish.shadows?.offsetX).toBe("2px")
    expect(finish.shadows?.offsetY).toBe("4px")
    expect(finish.shadows?.blur).toBe("8px")
    expect(finish.shadows?.spread).toBe("0px")
    expect(finish.shadows?.light?.opacity).toBe("0.25")
    expect(finish.shadows?.light?.color).toBe("#000000")
  })

  it("maps --tracking-normal and normal to 0em", () => {
    expect(
      parseThemeCss(":root { --tracking-normal: normal; }").typography
        .letterSpacing
    ).toBe("0em")
    expect(
      parseThemeCss("@theme { --tracking-normal: 0.02em; }").typography
        .letterSpacing
    ).toBe("0.02em")
  })

  it("preserves sparse darkFonts overrides while keeping non-overridden dark colours absent", () => {
    const { color, framing, typography } = parseThemeCss(`
      :root { --radius: 1rem; --font-mono: monospace; --primary: #111111; }
      .dark { --font-mono: "Fira Code", monospace; }`)
    expect(framing.radius).toBe("1rem")
    expect(typography.fonts?.mono).toBe("monospace")
    expect(typography.darkFonts?.mono).toBe('"Fira Code", monospace')
    expect(color.dark?.primary).toBeUndefined()
  })

  it("derives dark shadow-opacity via Law 4 when only :root sets it, and respects explicit .dark overrides", () => {
    const derived = parseThemeCss(":root { --shadow-opacity: 15%; }")
    expect(derived.finish.shadows?.light?.opacity).toBe("0.15")
    expect(derived.finish.shadows?.dark?.opacity).toBe("0.3")

    const zero = parseThemeCss(":root { --shadow-opacity: 0; }")
    expect(zero.finish.shadows?.dark?.opacity).toBe("0")

    const high = parseThemeCss(":root { --shadow-opacity: 0.9; }")
    expect(high.finish.shadows?.dark?.opacity).toBe("0.9")

    const explicit = parseThemeCss(
      ":root { --shadow-opacity: 0.15; } .dark { --shadow-opacity: 0.4; }"
    )
    expect(explicit.finish.shadows?.light?.opacity).toBe("0.15")
    expect(explicit.finish.shadows?.dark?.opacity).toBe("0.4")
  })

  it("resolves var() chains in the same mode, then light, then fallbacks", () => {
    const { color } = parseThemeCss(`
      :root { --brand: #111111; --primary: var(--brand); --ring: var(--missing, #abcdef); }
      .dark { --brand: #eeeeee; --primary: var(--brand); --accent: var(--brand); }
      :root { --muted: var(--shared); --shared: #444444; }
      .dark { --muted: var(--shared); }`)
    expect(color.light?.primary).toBe("#111111")
    expect(color.dark?.primary).toBe("#eeeeee")
    expect(color.light?.ring).toBe("#abcdef")
    expect(color.light?.muted).toBe("#444444")
    expect(color.dark?.muted).toBe("#444444")
  })

  it("survives var() cycles", () => {
    const { color, ignored } = parseThemeCss(
      ":root { --a: var(--b); --b: var(--a); --primary: var(--a); }"
    )
    expect(color.light?.primary).toBeUndefined()
    expect(ignored).toContain("--primary")
  })

  it("reads Tailwind v4 @theme literals and skips identity mappings", () => {
    const { color, ignored } = parseThemeCss(`
      :root { --primary: #111111; }
      @theme inline {
        --color-primary: var(--primary);
        --color-secondary: #222222;
        --color-brand: #333333;
      }`)
    expect(color.light?.primary).toBe("#111111")
    expect(color.light?.secondary).toBe("#222222")
    expect(ignored).toEqual(["--color-brand"])
  })

  it("warns about colours it cannot read instead of storing them", () => {
    const { color, warnings } = parseThemeCss(
      ":root { --primary: color-mix(in srgb, red, blue); }"
    )
    expect(color.light?.primary).toBeUndefined()
    expect(warnings.join(" ")).toContain("--primary")
  })
})

describe("parseThemeCss with host extra colours", () => {
  const css = `
:root { --signal: #3457FF; --success: 120 40% 30%; --unlisted: red; }
.dark { --signal: oklch(0.7 0.15 265); }
@theme inline { --color-signal: var(--signal); --color-warning: #8A5A00; }
`

  it("imports configured extras as colours and ignores the rest", () => {
    const parsed = parseThemeCss(css, {
      extraColorKeys: ["signal", "success", "warning"],
    })
    expect(parsed.color.light?.signal).toBe("#3457FF")
    expect(parsed.color.dark?.signal).toBe("oklch(0.7 0.15 265)")
    // Tailwind v3 bare HSL reads as a colour, as for built-in keys.
    expect(parsed.color.light?.success).toBe("hsl(120 40% 30%)")
    expect(parsed.color.light?.warning).toBe("#8A5A00")
    expect(parsed.ignored).toContain("--unlisted")
    expect(parsed.ignored).not.toContain("--signal")
  })

  it("ignores extras that are not configured", () => {
    const parsed = parseThemeCss(css)
    expect(parsed.color.light?.signal).toBeUndefined()
    expect(parsed.ignored).toContain("--signal")
  })
})

describe("3-stage parseThemeCss & universal parseImportInput round-trips", () => {
  const luminous = resolvePreset("luminous")
  const customTheme: ThemeState = {
    ...defaultThemeState,
    presetId: "luminous",
    ...luminous,
    color: {
      ...luminous.color,
      light: {
        ...luminous.color.light,
        primary: "oklch(0.55 0.22 260)",
      },
      dark: {
        ...luminous.color.dark,
        primary: "oklch(0.75 0.18 260)",
      },
    },
    framing: {
      ...luminous.framing,
      ...FRAMING_RECIPES.detached,
      controlShape: "pill",
      framePad: "10px",
    },
    finish: {
      ...luminous.finish,
      borderWidth: "2px",
      shadows: {
        ...(luminous.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE),
        light: {
          ...(luminous.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE).light,
          opacity: "0.08",
        },
        dark: {
          ...(luminous.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE).dark,
          opacity: "0.35",
        },
      },
    },
    familyOverrides: {
      cards: {
        bg: { light: "#fafafa", dark: "#16161c" },
        radius: "18px",
        framing: "sleeve",
      },
      buttons: { fontWeight: "700", height: "40px" },
      fields: { bg: "#f4f4f5", borderWidth: "1.5px" },
      overlays: { blur: "16px", radius: "14px" },
      navigation: { radius: "10px" },
      shell: { dividerWidth: "2px" },
      data: { cellPadY: "10px" },
      badges: { radius: "9999px", fontWeight: "600" },
      feedback: { borderWidth: "2px" },
      conversation: { bubbleRadius: "16px" },
    },
  }

  it("round-trips Full exported globals.css with zero warnings and zero ignored tokens", () => {
    const css = generateThemeCss(customTheme, {
      colorFormat: "oklch",
      mode: "full",
    })
    const parsed = parseThemeCss(css)

    expect(parsed.warnings).toEqual([])
    expect(parsed.ignored).toEqual([])
    expect(parsed.finish.shadows?.light?.opacity).toBe("0.08")
    expect(parsed.finish.shadows?.dark?.opacity).toBe("0.35")
    expect(
      matchFramingRecipe({
        envelope: parsed.framing.envelope ?? "unified",
        header: parsed.framing.header ?? "integrated",
        footer: parsed.framing.footer ?? "integrated",
      })
    ).toBe("detached")
    expect(parsed.framing.controlShape).toBe("pill")
    expect(parsed.finish.borderWidth).toBe("2px")
    expect(parsed.framing.framePad).toBe("10px")
    expect(parsed.familyOverrides.cards).toMatchObject({
      radius: "18px",
      framing: "sleeve",
    })
    expect(parsed.familyOverrides.buttons?.fontWeight).toBe("700")
    expect(parsed.familyOverrides.fields?.borderWidth).toBe("1.5px")
    expect(parsed.familyOverrides.overlays?.blur).toBe("16px")
    expect(parsed.familyOverrides.navigation?.radius).toBe("10px")
    expect(parsed.familyOverrides.shell?.dividerWidth).toBe("2px")
    expect(parsed.familyOverrides.data?.cellPadY).toBe("10px")
    expect(parsed.familyOverrides.badges?.fontWeight).toBe("600")
    expect(parsed.familyOverrides.feedback?.borderWidth).toBe("2px")
    expect(parsed.familyOverrides.conversation?.bubbleRadius).toBe("16px")
  })

  it("round-trips Minimal Diff exported globals.css with zero warnings and zero ignored tokens", () => {
    const css = generateThemeCss(customTheme, {
      colorFormat: "oklch",
      mode: "minimal",
    })
    const parsed = parseThemeCss(css)

    expect(parsed.warnings).toEqual([])
    expect(parsed.ignored).toEqual([])
    expect(
      matchFramingRecipe({
        envelope: parsed.framing.envelope ?? "unified",
        header: parsed.framing.header ?? "integrated",
        footer: parsed.framing.footer ?? "integrated",
      })
    ).toBe("detached")
    expect(parsed.familyOverrides.buttons?.height).toBe("40px")
  })

  it("gives hand-edited CSS and root data-ui-* attributes precedence over themercn-code comment and never leaks A11y @media blocks", () => {
    const css = generateThemeCss(customTheme, { mode: "full" }).replace(
      /--primary:\s*[^;]+;/,
      "--primary: #ff1122;"
    )
    const withHtmlAttr = `<html lang="en" data-ui-framing="e-nested h-nested f-nested" data-ui-density="compact">\n${css}`
    const parsed = parseThemeCss(withHtmlAttr)

    expect(parsed.color.light?.primary).toBe("#ff1122")
    expect(parsed.framing.envelope).toBe("nested")
    expect(parsed.framing.density).toBe("compact")
    // A11y @media blocks (`--material-blur: 0px`, `--ui-stroke-transparent: CanvasText`, `--border-width: max(...)`) must NOT leak!
    expect(parsed.finish.glassBlurPx).not.toBe(0)
    expect(parsed.warnings).toEqual([])
  })

  it("never infers root axes from local component override selectors inside @layer components", () => {
    const parsed = parseThemeCss(`
      :root { --primary: #223344; }
      @layer components {
        @scope ([data-ui-framing="open"]) to ([data-ui-isolate]) {
          [data-slot="card"] { border-width: 0px; }
        }
      }
    `)
    expect(parsed.color.light?.primary).toBe("#223344")
    expect(parsed.framing.envelope).toBeUndefined()
    expect(parsed.warnings).toEqual([])
  })

  it("dispatches Base62 Share Codes and custom registry-item.json via parseImportInput with zero warnings", () => {
    const code = encodeShareCode(customTheme).full!
    const fromCode = parseImportInput(code)
    expect(fromCode.warnings).toEqual([])
    expect(fromCode.source).toBe("share-code")
    expect(
      matchFramingRecipe({
        envelope: fromCode.framing.envelope ?? "unified",
        header: fromCode.framing.header ?? "integrated",
        footer: fromCode.framing.footer ?? "integrated",
      })
    ).toBe("detached")
    expect(fromCode.familyOverrides.buttons?.fontWeight).toBe("700")
    expect(fromCode.finish.shadows?.light?.opacity).toBe("0.08")
    expect(fromCode.finish.shadows?.dark?.opacity).toBe("0.35")

    const registry = generateRegistryItem(customTheme, {
      colorFormat: "oklch",
      isCustomized: true,
    })
    const fromRegistry = parseImportInput(registry.json)
    expect(fromRegistry.source).toBe("registry-json")
    expect(fromRegistry.warnings).toEqual([])
    expect(fromRegistry.ignored).toEqual([])
    expect(
      matchFramingRecipe({
        envelope: fromRegistry.framing.envelope ?? "unified",
        header: fromRegistry.framing.header ?? "integrated",
        footer: fromRegistry.framing.footer ?? "integrated",
      })
    ).toBe("detached")
    expect(fromRegistry.finish.shadows?.light?.opacity).toBe("0.08")
    expect(fromRegistry.finish.shadows?.dark?.opacity).toBe("0.35")
    expect(fromRegistry.familyOverrides.cards?.radius).toBe("18px")
    expect(fromRegistry.familyOverrides.conversation?.bubbleRadius).toBe("16px")

    const badJson = parseImportInput("{ not valid json")
    expect(badJson.warnings.length).toBeGreaterThan(0)
  })

  it("keeps --overlays-blur, --buttons-pad-x, and --data-cell-pad-y unclassified as colors on CSS import, and routes singular Tier 3 tokens to componentOverrides", () => {
    const parsed = parseThemeCss(`
      :root {
        --cards-bg: 0 100% 50%;
        --overlays-blur: 0 100% 50%;
        --buttons-pad-x: 0 100% 50%;
        --data-cell-pad-y: 0 100% 50%;
        --card-bg: 0 100% 50%;
        --button-pad-x: 0 100% 50%;
      }
    `)
    expect(parsed.familyOverrides.cards?.bg).toBe("hsl(0 100% 50%)")
    expect(parsed.familyOverrides.overlays?.blur).toBe("0 100% 50%")
    expect(parsed.familyOverrides.buttons?.padX).toBe("0 100% 50%")
    expect(parsed.familyOverrides.data?.cellPadY).toBe("0 100% 50%")
    expect(parsed.componentOverrides?.card?.bg).toBe("hsl(0 100% 50%)")
    expect(parsed.componentOverrides?.button?.padX).toBe("0 100% 50%")
  })

  it("recovers percentage Layer 3 overrides (--ui-border-opacity, --ui-contour-strength, --ui-bevel-depth) and rejects malformed or out-of-range values", () => {
    const parsed = parseThemeCss(`
      :root {
        --ui-border-opacity: 35%;
        --ui-contour-strength: 60%;
        --ui-bevel-depth: 25%;
        --border-subtle: color-mix(in oklab, var(--border) 35%, transparent);
      }
    `)
    expect(parsed.finish.borderOpacityPct).toBe(35)
    expect(parsed.finish.contourStrengthPct).toBe(60)
    expect(parsed.finish.bevelDepthPct).toBe(25)
    expect(parsed.warnings).toEqual([])

    for (const invalid of [".%", "1.2.3%", "999%", "-5%"]) {
      const bad = parseThemeCss(`
        :root {
          --ui-border-opacity: ${invalid};
          --ui-contour-strength: ${invalid};
          --ui-bevel-depth: ${invalid};
        }
      `)
      expect(bad.finish.borderOpacityPct).toBeUndefined()
      expect(bad.finish.contourStrengthPct).toBeUndefined()
      expect(bad.finish.bevelDepthPct).toBeUndefined()
    }
  })

  it('warns on legacy v"a" share-code comments and continues parsing Stages 2 and 3', () => {
    const parsed = parseThemeCss(`
      /* themercn-code: a0 */
      <html data-ui-shell="floating" data-ui-framing="f-detached e-split h-integrated">
      :root { --primary: #2255aa; }
      .dark { --primary: #88aaff; }
    `)
    expect(parsed.warnings.join(" ")).toContain('v"a"')
    expect(parsed.framing.shell).toBe("floating")
    expect(parsed.framing.envelope).toBe("split")
    expect(parsed.framing.header).toBe("integrated")
    expect(parsed.framing.footer).toBe("detached")
    expect(parsed.color.light?.primary).toBe("#2255aa")
    expect(parsed.color.dark?.primary).toBe("#88aaff")
  })

  it("parses 3-token data-ui-framing, coerces invalid/partial tuples with warning, warns on legacy flat values, and parses data-ui-shell + data-ui-families", () => {
    const valid = parseThemeCss(`
      <html data-ui-framing="h-outboard e-split f-sleeve" data-ui-shell="inset" data-ui-families="buttons-bevel buttons-bevel-machined cards-e-split cards-f-sleeve cards-framing cards-h-integrated overlays-material overlays-material-frosted">
      :root { --primary: #112233; }
    `)
    expect(valid.warnings).toEqual([])
    expect(valid.framing.envelope).toBe("split")
    expect(valid.framing.header).toBe("outboard")
    expect(valid.framing.footer).toBe("sleeve")
    expect(valid.framing.shell).toBe("inset")
    expect(valid.familyOverrides.cards?.framing).toBe("sleeve")
    expect(valid.familyOverrides.buttons?.bevel).toBe("machined")
    expect(valid.familyOverrides.overlays?.material).toBe("frosted")

    const invalidTuple = parseThemeCss(`
      <html data-ui-framing="e-unified h-detached f-integrated" data-ui-families="cards-framing cards-e-unified cards-h-detached cards-f-integrated mystery-token">
      :root { --primary: #112233; }
    `)
    expect(invalidTuple.framing.envelope).toBe("unified")
    expect(invalidTuple.framing.header).toBe("integrated")
    expect(invalidTuple.framing.footer).toBe("integrated")
    expect(invalidTuple.familyOverrides.cards?.framing).toBe("unified")
    expect(invalidTuple.warnings.length).toBeGreaterThanOrEqual(3)

    const legacyFlat = parseThemeCss(
      `<html data-ui-framing="nested" data-ui-families="cards-frame">\n:root { --primary: #112233; }`
    )
    expect(legacyFlat.framing.envelope).toBeUndefined()
    expect(legacyFlat.framing.header).toBeUndefined()
    expect(legacyFlat.framing.footer).toBeUndefined()
    expect(legacyFlat.familyOverrides.cards).toBeUndefined()
    expect(legacyFlat.warnings.join(" ")).toContain(
      'Ignored invalid data-ui-framing="nested"'
    )
    expect(legacyFlat.warnings.join(" ")).toContain(
      'Unknown token "cards-frame"'
    )
  })

  it("recognizes (0,2,0) & [data-ui-mode] root selectors, skips shadow layers/non-root blocks, skips opposing-mode initial sentinels, and recovers -pin vars", () => {
    const parsed = parseThemeCss(`
      @layer themer-shadow-base { .shadow-md { --tw-shadow: 0 2px 4px black; } }
      @layer themer-shadow-variants { .hover\\:shadow-lg:hover { --tw-shadow: 0 4px 8px black; } }
      [data-frame="panel"] [data-slot="card"] { --card-radius: 99px; }
      [data-container] { --container-gutter: 2rem; }
      [data-section] { --section-space: 4rem; }
      [data-cell][data-pattern="hatched"] { --cell-pad: 2rem; }
      [data-grid-mark] { --mark-size: 8px; }
      [data-rules="rows cols"] { --rule-width: 2px; }
      [data-edges="rounded"] { --edge-radius: 12px; }
      [data-marks="crosshair"] { --mark-size: 12px; }
      [data-cols] { --cols: 3; }
      [data-mark-layer="vertices"] { --mark-offset: 6px; }
      [data-mark-vertex="tl"] { --_gv-x: 1px; }
      [data-ui-mode="dark"] [data-slot="card"] { --card-radius: 88px; }
      :root:root, [data-ui-mode="light"][data-ui-mode="light"] {
        --primary: #111111;
        --radius-inner-pin: 6px;
        --segment-gap-pin: 5px;
        --cards-bg: #fafafa;
        --card-bg: initial;
        --ui-link-color: var(--foreground);
      }
      .dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {
        --primary: #eeeeee;
        --cards-bg: initial;
        --card-bg: #141418;
        --ui-link-color: initial;
      }
    `)
    expect(parsed.warnings).toEqual([])
    expect(parsed.ignored).toEqual([])
    expect(parsed.color.light?.primary).toBe("#111111")
    expect(parsed.color.dark?.primary).toBe("#eeeeee")
    expect(parsed.framing.radiusInnerPx).toBe(6)
    expect(parsed.framing.segmentedGapPx).toBe(5)
    // Light-only cards.bg preserves { light } (never dark: "initial"); dark-only card.bg preserves { dark }
    expect(parsed.familyOverrides.cards?.bg).toEqual({ light: "#fafafa" })
    expect(parsed.componentOverrides.card?.bg).toEqual({ dark: "#141418" })
  })

  it("clears Stage 1 hslAdjustments when Stage 3 explicitly overrides colors and matches raw 32x2 CSS against built-in palettes", () => {
    const clean = resolvePreset("clean")
    const hslAdjustments = {
      hueShift: 25,
      saturationScale: 1.1,
      lightnessScale: 0.95,
    }
    const transformed = applyColorTransforms(
      { light: clean.color.light, dark: clean.color.dark },
      {
        neutralTint: clean.color.neutralTint,
        baseNeutralTint: clean.color.neutralTint,
        contrastLevel: clean.color.contrastLevel,
        baseContrastLevel: clean.color.contrastLevel,
        accentChroma: clean.color.accentChroma,
        baseAccentChroma: clean.color.accentChroma,
        hslAdjustments,
      }
    )
    const code = encodeShareCode({
      ...defaultThemeState,
      presetId: "clean",
      ...clean,
      color: {
        ...clean.color,
        light: transformed.light,
        dark: transformed.dark,
        hslAdjustments,
        checkpoint: {
          light: clean.color.light,
          dark: clean.color.dark,
          baseNeutralTint: clean.color.neutralTint,
          baseContrastLevel: clean.color.contrastLevel,
          baseAccentChroma: clean.color.accentChroma,
        },
      },
    }).full!

    const edited = parseThemeCss(
      `/* themercn-code: ${code} */\n:root { --primary: #ff0055; }`
    )
    expect(edited.color.light?.primary).toBe("#ff0055")
    expect(edited.color.hslAdjustments).toBeUndefined()

    // Raw 32x2 CSS matching built-in amethyst-haze palette recovers paletteId automatically.
    const amethyst = resolveColorPalette("amethyst-haze")
    const lightDecls = Object.entries(amethyst.light)
      .map(([k, v]) => `  --${k}: ${v};`)
      .join("\n")
    const darkDecls = Object.entries(amethyst.dark)
      .map(([k, v]) => `  --${k}: ${v};`)
      .join("\n")
    const rawMatched = parseThemeCss(
      `:root {\n${lightDecls}\n}\n.dark {\n${darkDecls}\n}`
    )
    expect(rawMatched.color.paletteId).toBe("amethyst-haze")
  })

  it("synthesizes meta.htmlAttributes and skips duplicate [data-ui-mode] island blocks when importing registry-item.json", () => {
    const registryPayload = JSON.stringify({
      $schema: "https://ui.shadcn.com/schema/registry-item.json",
      name: "v2-test",
      type: "registry:theme",
      meta: {
        htmlAttributes: {
          "data-ui-framing": formatFramingAttr(FRAMING_RECIPES.outboard),
          "data-ui-shell": "docked",
          "data-ui-families": "buttons-bevel buttons-bevel-press",
        },
      },
      cssVars: {
        light: { primary: "#123456", radius: "0.75rem" },
        dark: { primary: "#654321" },
      },
      css: {
        ":root": { "--cards-radius": "16px", "--panel-pad": "12px" },
        ".dark": { "--cards-bg": "#18181b" },
        '[data-ui-mode="light"]': {
          "--primary": "#123456",
          "color-scheme": "light",
        },
        '[data-ui-mode="dark"]': {
          "--primary": "#654321",
          "color-scheme": "dark",
        },
      },
    })

    const parsed = parseImportInput(registryPayload)
    expect(parsed.source).toBe("registry-json")
    expect(parsed.warnings).toEqual([])
    expect(parsed.ignored).toEqual([])
    expect(parsed.framing.shell).toBe("docked")
    expect(parsed.framing.envelope).toBe("split")
    expect(parsed.framing.header).toBe("outboard")
    expect(parsed.framing.footer).toBe("outboard")
    expect(parsed.familyOverrides.buttons?.bevel).toBe("press")
    expect(parsed.familyOverrides.cards?.radius).toBe("16px")
    expect(parsed.familyOverrides.cards?.bg).toEqual({ dark: "#18181b" })
    expect(parsed.componentOverrides.panel?.pad).toBe("12px")
  })

  it("round-trips W3C DTCG 2025.10 Contract B JSON (including axes-only modeOverrides & discreteOverrides recovery) and parses external third-party DTCG files", () => {
    const code = encodeShareCode(customTheme).full!
    const contractBJson = JSON.stringify({
      $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
      $extensions: {
        "dev.themercn": {
          schemaVersion: 2,
          shareCode: code,
          shareCodeFidelity: "extended",
          presetId: "luminous",
          appliedMix: { color: "amethyst-haze" },
          discreteOverrides: {
            cards: { framing: "sleeve" },
            buttons: { bevel: "machined" },
            overlays: { material: "frosted" },
          },
          modeOverrides: {
            darkFonts: { mono: '"Fira Code", monospace' },
            shadows: {
              blur: "4px",
              spread: "0px",
              offsetX: "0px",
              offsetY: "2px",
              light: { color: "#000000", opacity: "0.2" },
              dark: { color: "#000000", opacity: "0.5", blur: "7px" },
            },
            familyOverrides: { cards: { bg: { dark: "#101014" } } },
            componentOverrides: { card: { radius: "22px" } },
          },
        },
      },
    })

    const fromContractB = parseImportInput(contractBJson)
    expect(fromContractB.source).toBe("dtcg-json")
    expect(fromContractB.warnings).toEqual([])
    expect(fromContractB.presetId).toBe("luminous")
    expect(fromContractB.appliedMix).toEqual({ color: "amethyst-haze" })
    expect(fromContractB.familyOverrides.cards?.framing).toBe("sleeve")
    expect(fromContractB.familyOverrides.buttons?.bevel).toBe("machined")
    expect(fromContractB.familyOverrides.overlays?.material).toBe("frosted")

    // Axes-only Contract B DTCG document recovers modeOverrides, discreteOverrides, and resolved token values.
    const axesOnlyDtcg = JSON.stringify({
      $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
      $extensions: {
        "dev.themercn": {
          schemaVersion: 2,
          shareCode: encodeShareCode(customTheme).compact,
          shareCodeFidelity: "axes-only",
          mode: "light",
          presetId: "luminous",
          discreteOverrides: { cards: { framing: "sleeve" } },
          modeOverrides: {
            darkFonts: { serif: "Georgia, serif" },
            shadows: {
              blur: "4px",
              spread: "0px",
              offsetX: "0px",
              offsetY: "2px",
              light: { color: "#000000", opacity: "0.2" },
              dark: { color: "#000000", opacity: "0.5", blur: "7px" },
            },
            familyOverrides: { cards: { bg: { dark: "#101014" } } },
            componentOverrides: { panel: { pad: "14px" } },
          },
        },
      },
      color: {
        primary: {
          $root: {
            $type: "color",
            $value: {
              colorSpace: "oklch",
              components: [0.55, 0.22, 260],
              hex: "#4c51bf",
            },
          },
        },
      },
    })
    const fromAxesOnly = parseImportInput(axesOnlyDtcg)
    expect(fromAxesOnly.source).toBe("dtcg-json")
    expect(fromAxesOnly.shareCodeFidelity).toBe("axes-only")
    expect(fromAxesOnly.typography.darkFonts?.serif).toBe("Georgia, serif")
    expect(fromAxesOnly.finish.shadows?.dark?.blur).toBe("7px")
    expect(fromAxesOnly.familyOverrides.cards?.framing).toBe("sleeve")
    expect(fromAxesOnly.familyOverrides.cards?.bg).toEqual({ dark: "#101014" })
    expect(fromAxesOnly.componentOverrides.panel?.pad).toBe("14px")
    expect(fromAxesOnly.color.light?.primary).toBe("oklch(0.55 0.22 260)")

    // External third-party DTCG 2025.10 JSON (Figma / Tokens Studio / Style Dictionary)
    const thirdPartyDtcg = JSON.stringify({
      $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
      color: {
        $type: "color",
        background: { $value: "#ffffff" },
        primary: {
          $root: {
            $value: {
              colorSpace: "oklch",
              components: [0.52, 0.2, 250],
              hex: "#2563eb",
            },
          },
          foreground: { $value: "#f8fafc" },
        },
        brokenAlias: { $value: "{color.doesNotExist}" },
      },
      mode: {
        dark: {
          color: {
            background: { $type: "color", $value: "#09090b" },
            primary: { $type: "color", $value: "#60a5fa" },
          },
        },
      },
      font: {
        sans: { $type: "fontFamily", $value: ["Inter", "sans-serif"] },
        mono: { $type: "fontFamily", $value: ["JetBrains Mono", "monospace"] },
      },
      radius: {
        base: { $type: "dimension", $value: { value: 12, unit: "px" } },
      },
      mystery: {
        wave: { $type: "cubicBezier", $value: [0.2, 0, 0, 1] },
      },
    })
    const fromExternal = parseImportInput(thirdPartyDtcg)
    expect(fromExternal.source).toBe("dtcg-json")
    expect(fromExternal.color.light?.background).toBe("#ffffff")
    expect(fromExternal.color.light?.primary).toBe("oklch(0.52 0.2 250)")
    expect(fromExternal.color.light?.["primary-foreground"]).toBe("#f8fafc")
    expect(fromExternal.color.dark?.background).toBe("#09090b")
    expect(fromExternal.color.dark?.primary).toBe("#60a5fa")
    expect(fromExternal.typography.fonts?.sans).toBe("Inter, sans-serif")
    expect(fromExternal.typography.fonts?.mono).toBe(
      '"JetBrains Mono", monospace'
    )
    expect(fromExternal.framing.radius).toBe("0.75rem")
    expect(fromExternal.ignored).toContain("mystery.wave")
    expect(fromExternal.warnings.join(" ")).toContain("color.doesNotExist")
  })

  it("guards invalid framing objects in Contract B axes without throwing (S4)", () => {
    const invalidEnvelope = JSON.stringify({
      $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
      $extensions: {
        "dev.themercn": {
          schemaVersion: 2,
          axes: {
            framing: {
              envelope: "nonexistent",
              header: "bogus",
              footer: "bogus",
            },
          },
        },
      },
    })
    expect(() => parseImportInput(invalidEnvelope)).not.toThrow()
    const parsedInvalid = parseImportInput(invalidEnvelope)
    expect(parsedInvalid.framing.envelope).toBeUndefined()

    const partialCaps = JSON.stringify({
      $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
      $extensions: {
        "dev.themercn": {
          schemaVersion: 2,
          axes: {
            framing: {
              envelope: "split",
              header: "bogus",
              footer: "detached",
            },
          },
        },
      },
    })
    const parsedPartial = parseImportInput(partialCaps)
    expect(parsedPartial.framing.envelope).toBe("split")
    expect(parsedPartial.framing.header).toBe("segmented")
    expect(parsedPartial.framing.footer).toBe("detached")
  })

  it("does not accept removed v1 per-family attributes (data-ui-card-framing/button-bevel/overlay-material) (S8/P8)", () => {
    const legacy = `
      html[data-ui-card-framing="nested"][data-ui-button-bevel="machined"][data-ui-overlay-material="frosted"] {}
      :root { --primary: #2563eb; }
    `
    const parsed = parseThemeCss(legacy)
    expect(parsed.familyOverrides).toEqual({})
  })

  it("enforces size limit, bounds @rule depth and billion-laughs var() DAGs, strips !important linearly, and rejects unsafe CSS values (S3-02, S3-08, Neon #1)", () => {
    // Size cap (> 512 KiB)
    const oversized = `:root { --primary: #111111; } /* ${"a".repeat(530_000)} */`
    const overRes = parseImportInput(oversized)
    expect(overRes.color.light).toBeUndefined()
    expect(overRes.warnings.join(" ")).toContain("size limit")

    // Deeply nested @layer blocks (5000 levels) must not stack overflow
    const deepLayers = `${"@layer a { ".repeat(5000)}:root { --primary: #223344; }${" }".repeat(5000)}`
    const deepRes = parseThemeCss(deepLayers)
    expect(deepRes.warnings.join(" ")).toContain("depth")

    // Billion-laughs branching var() DAG + cycle must complete quickly and bounded
    const dagCss = `:root {
      --a: var(--b) var(--b) var(--b) var(--b);
      --b: var(--c) var(--c) var(--c) var(--c);
      --c: var(--d) var(--d) var(--d) var(--d);
      --d: var(--e) var(--e) var(--e) var(--e);
      --e: var(--f) var(--f) var(--f) var(--f);
      --f: var(--g) var(--g) var(--g) var(--g);
      --g: "Inter", sans-serif;
      --font-sans: var(--a);
      --cyc-a: var(--cyc-b);
      --cyc-b: var(--cyc-a);
      --primary: var(--cyc-a);
    }`
    const dagStart = Date.now()
    const dagRes = parseThemeCss(dagCss)
    expect(Date.now() - dagStart).toBeLessThan(500)
    expect(dagRes.color.light?.primary).toBeUndefined()

    // Linear !important trailing spaces (100k spaces must finish in <100ms, never ReDoS)
    const trailingSpaces = `:root { --font-sans: "Inter"${" ".repeat(100_000)}!important; }`
    const t0 = Date.now()
    const linRes = parseThemeCss(trailingSpaces)
    expect(Date.now() - t0).toBeLessThan(200)
    expect(linRes.typography.fonts?.sans).toBe('"Inter"')

    // Unsafe CSS injection values rejected in fonts, family/component overrides, and registry JSON
    const unsafeCss = `:root {
      --font-sans: "Inter"; } body { background: red;
      --cards-bg: url(https://evil.example/a.png);
      --card-radius: 12px; } .x { color: red;
    }`
    const unsafeRes = parseThemeCss(unsafeCss)
    expect(unsafeRes.familyOverrides.cards?.bg).toBeUndefined()
    expect(unsafeRes.warnings.length).toBeGreaterThan(0)

    const hostileRegistry = JSON.stringify({
      type: "registry:theme",
      cssVars: {
        light: {
          "primary; } body { display: none } --x": "#000000",
          primary: "#123456; } body { color: red",
        },
      },
    })
    const regRes = parseImportInput(hostileRegistry)
    expect(regRes.color.light?.primary).toBeUndefined()
  })

  it("ignores HTML snippets inside CSS comments, warns on malformed v'b' share-code comments, and preserves regionPolarity, darkFonts, and light-only shadow pins losslessly (S3-09, Neon #4/#8/#10)", () => {
    // Neon #8: Commented <html data-ui-*> MUST NOT be parsed as root attributes
    const commentedHtml = `/* <html data-ui-finish="graphic" data-ui-density="compact"> */\n:root { --primary: #2563eb; }`
    const commentedParsed = parseThemeCss(commentedHtml)
    expect(commentedParsed.finish.profile).toBeUndefined()
    expect(commentedParsed.framing.density).toBeUndefined()

    // Neon #10: Malformed v"b" themercn-code comment emits warning while CSS still imports
    for (const badCode of ["b0.invalidbase64!!!", "b!!!invalid"]) {
      const badParsed = parseThemeCss(
        `/* themercn-code: ${badCode} */\n:root { --primary: #0ea5e9; }`
      )
      expect(badParsed.color.light?.primary).toBe("#0ea5e9")
      expect(badParsed.warnings.length).toBeGreaterThan(0)
    }

    // S3-09: Dark-only `.dark { --font-mono: ... }` writes darkFonts, NEVER promotes to light fonts
    const darkOnlyFont = parseThemeCss(
      `.dark { --font-mono: "Fira Code", monospace; }`
    )
    expect(darkOnlyFont.typography.fonts).toBeUndefined()
    expect(darkOnlyFont.typography.darkFonts?.mono).toBe(
      '"Fira Code", monospace'
    )

    // S3-09: Full CSS, Minimal Diff, and registry-item.json round-trip inverted-sidebar + checkpoint + light-only shadow blur + darkFonts losslessly
    const clean = resolvePreset("clean")
    const hslAdjustments = {
      hueShift: 30,
      saturationScale: 1.15,
      lightnessScale: 0.96,
    }
    const baseLight = { ...clean.color.light, sidebar: "#f1f5f9" }
    const baseDark = { ...clean.color.dark, sidebar: "#0f172a" }
    const transformed = applyColorTransforms(
      { light: baseLight, dark: baseDark },
      {
        neutralTint: "warm",
        baseNeutralTint: clean.color.neutralTint,
        contrastLevel: clean.color.contrastLevel,
        baseContrastLevel: clean.color.contrastLevel,
        accentChroma: clean.color.accentChroma,
        baseAccentChroma: clean.color.accentChroma,
        hslAdjustments,
      }
    )
    const complexState: ThemeState = {
      ...defaultThemeState,
      presetId: "clean",
      ...clean,
      color: {
        ...clean.color,
        light: transformed.light,
        dark: transformed.dark,
        neutralTint: "warm",
        regionPolarity: "inverted-sidebar",
        hslAdjustments,
        checkpoint: {
          light: baseLight,
          dark: baseDark,
          baseNeutralTint: clean.color.neutralTint,
          baseContrastLevel: clean.color.contrastLevel,
          baseAccentChroma: clean.color.accentChroma,
        },
      },
      typography: {
        ...defaultThemeState.typography,
        darkFonts: { mono: '"Fira Code", monospace' },
      },
      finish: {
        ...clean.finish,
        shadows: {
          blur: "4px",
          spread: "0px",
          offsetX: "0px",
          offsetY: "2px",
          light: { color: "#000000", opacity: "0.15", blur: "12px" },
          dark: { color: "#000000", opacity: "0.45" },
        },
      },
    }

    for (const mode of ["full", "minimal"] as const) {
      const css = generateThemeCss(complexState, { mode, colorFormat: "oklch" })
      const parsed = parseThemeCss(css)
      expect(parsed.warnings).toEqual([])
      expect(parsed.color.regionPolarity).toBe("inverted-sidebar")
      // Authored light sidebar stays light (NOT overwritten by projected dark sidebar)!
      expect(parsed.color.light?.sidebar).toBe(transformed.light.sidebar)
      expect(parsed.color.dark?.sidebar).toBe(transformed.dark.sidebar)
      // Checkpoint & hslAdjustments survive round-trip because projected polarity colors were not misclassified as edits!
      expect(parsed.color.hslAdjustments).toEqual(hslAdjustments)
      expect(parsed.color.checkpoint?.light.sidebar).toBe("#f1f5f9")
      expect(parsed.color.checkpoint?.dark.sidebar).toBe("#0f172a")
      // Dark-only font stays in darkFonts without clobbering light fonts!
      expect(parsed.typography.darkFonts?.mono).toBe('"Fira Code", monospace')
      expect(parsed.typography.fonts?.mono).toBe(
        defaultThemeState.typography.fonts.mono
      )
      // Light-only shadow blur pin survives round-trip!
      expect(parsed.finish.shadows?.blur).toBe("4px")
      expect(parsed.finish.shadows?.light?.blur).toBe("12px")
      expect(parsed.finish.shadows?.dark?.blur).toBeUndefined()
    }

    const reg = generateRegistryItem(complexState, { colorFormat: "oklch" })
    const parsedReg = parseImportInput(reg.json)
    expect(parsedReg.warnings).toEqual([])
    expect(parsedReg.color.light?.sidebar).toBe(transformed.light.sidebar)
    expect(parsedReg.color.hslAdjustments).toEqual(hslAdjustments)
    expect(parsedReg.finish.shadows?.light?.blur).toBe("12px")
  })

  it("preserves distinct wide-gamut OKLCH, sub-percent alpha, and transparent Stage 3 edits during Stage 1+3 reconciliation (S5, P9)", () => {
    const baseState: ThemeState = {
      ...defaultThemeState,
      color: {
        ...defaultThemeState.color,
        light: {
          ...defaultThemeState.color.light,
          primary: "oklch(1 0 0 / 10%)",
          accent: "oklch(0.7 0.28 145)",
          border: "transparent",
        },
      },
    }
    const exported = generateThemeCss(baseState, {
      mode: "full",
      colorFormat: "oklch",
    })
    const edited = exported
      .replace(
        /--primary:\s*oklch\([^)]+\);/,
        "--primary: oklch(1 0 0 / 10.1%);"
      )
      .replace(/--accent:\s*oklch\([^)]+\);/, "--accent: oklch(0.7 0.32 145);")
      .replace(/--border:\s*[^;]+;/, "--border: oklch(0 0 0 / 0%);")
    const parsed = parseThemeCss(edited)
    expect(parsed.color.light?.primary).toBe("oklch(1 0 0 / 10.1%)")
    expect(parsed.color.light?.accent).toBe("oklch(0.7 0.32 145)")
    expect(parsed.color.light?.border).toBe("oklch(0 0 0 / 0%)")
  })
})
