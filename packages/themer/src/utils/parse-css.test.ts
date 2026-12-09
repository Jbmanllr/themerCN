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
import { resolvePreset } from "../config/presets"
import type { ThemeState } from "../types"
import { FRAMING_RECIPES, matchFramingRecipe } from "../types/design-axes"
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
    const withHtmlAttr = `<html lang="en" data-ui-framing="nested" data-ui-density="compact">\n${css}`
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
        --surface-hairline: color-mix(in oklab, var(--border) 35%, transparent);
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
})
