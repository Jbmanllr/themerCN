// Contract tests for Tailwind v4-only `globals.css` (Full & Minimal Diff) and
// Next.js `layout.tsx` exports.
// - Pins `STOCK_SHADCN_V4_BASELINE` and the 7 shadcn radius steps (`sm..4xl`)
//   to untouched `packages/ui/src/styles/globals.css`, while verifying extended
//   concentric geometry radius tokens (`--radius-outer/inner/control/textarea/segment`)
//   independently.
// - Verifies per-mode shadows (including `0 0 #0000` sentinel when off),
//   derived Layer 2/3 tokens, sparse Component Family overrides, CSS Bridge
//   layers + top-level `@property --_ui-*`, and all 6 top-level unlayered A11y
//   & input `@media` blocks.
// - Verifies alpha-preserving (`formatHex8`) Minimal Diff omission and compact
//   output when axes/overrides are untouched.
// - Verifies `layout.tsx` auto-emitted non-variable Google font `weight`,
//   `<body>` font variable binding, and non-default `data-ui-*` attrs on `<html>`.
import { readFileSync } from "node:fs"
import postcss from "postcss"
import { describe, expect, it, vi } from "vitest"

import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultThemeState,
} from "../config/defaults"
import { resolvePreset } from "../config/presets"
import type {
  ContainerFraming,
  ThemeColorDomain,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeState,
  ThemeTypographyDomain,
} from "../types"
import { FRAMING_RECIPES } from "../types/design-axes"
import {
  A11Y_MEDIA_BLOCKS,
  EXTENDED_RADIUS_TOKENS,
  RADIUS_SCALE,
  STOCK_SHADCN_V4_BASELINE,
  generateLayoutCode,
  generateThemeCss,
} from "./theme-generator"

function withState(patch: {
  presetId?: string | null
  color?: Partial<ThemeColorDomain>
  typography?: Partial<ThemeTypographyDomain>
  framing?: Partial<ThemeFramingDomain> & { recipe?: ContainerFraming }
  finish?: Partial<ThemeFinishDomain>
  interaction?: Partial<ThemeInteractionDomain>
  familyOverrides?: ThemeState["familyOverrides"]
  light?: Partial<ThemeState["color"]["light"]>
  dark?: Partial<ThemeState["color"]["dark"]>
}): ThemeState {
  const { recipe, ...framingRest } = patch.framing ?? {}
  return {
    ...defaultThemeState,
    ...(patch.presetId !== undefined ? { presetId: patch.presetId } : {}),
    color: {
      ...defaultThemeState.color,
      ...patch.color,
      light: { ...defaultThemeState.color.light, ...patch.light },
      dark: { ...defaultThemeState.color.dark, ...patch.dark },
    },
    typography: {
      ...defaultThemeState.typography,
      ...patch.typography,
    },
    framing: {
      ...defaultThemeState.framing,
      ...(recipe ? FRAMING_RECIPES[recipe] : {}),
      ...framingRest,
    },
    finish: {
      ...defaultThemeState.finish,
      ...patch.finish,
    },
    interaction: {
      ...defaultThemeState.interaction,
      ...patch.interaction,
    },
    familyOverrides: patch.familyOverrides ?? defaultThemeState.familyOverrides,
  }
}

const stylesheet = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8")

/** Every `--radius-<step>` in a CSS block matching the 7 stock shadcn steps. */
const SHADCN_RADIUS_STEP_SET = new Set<string>(
  RADIUS_SCALE.map(([step]) => step)
)

const stockRadiusScale = (css: string) =>
  Array.from(
    css.matchAll(/--radius-([\w-]+):\s*([^;]+);/g),
    ([, step = "", value = ""]) => [step, value.trim()] as const
  ).filter(([step]) => SHADCN_RADIUS_STEP_SET.has(step))

const allRadiusDecls = (css: string) =>
  Array.from(
    css.matchAll(/--radius-([\w-]+):\s*([^;]+);/g),
    ([, step = "", value = ""]) => [step, value.trim()] as const
  )

function block(
  css: string,
  selector: ":root" | ".dark" | "@theme inline"
): string {
  const candidates =
    selector === ":root"
      ? [':root, [data-ui-mode="light"] {', ":root {"]
      : selector === ".dark"
        ? ['.dark, [data-ui-mode="dark"] {', ".dark {"]
        : ["@theme inline {"]
  for (const prefix of candidates) {
    const start = css.indexOf(prefix)
    if (start !== -1) {
      return css.slice(start, css.indexOf("}", start) + 1)
    }
  }
  return ""
}

function parseRootVarBlock(css: string, selector: ":root" | ".dark") {
  const vars: Record<string, string> = {}
  const root = postcss.parse(css)
  root.walkRules((rule) => {
    if (rule.selector.trim() !== selector) return
    rule.walkDecls((decl) => {
      if (decl.prop.startsWith("--")) {
        vars[decl.prop.slice(2)] = decl.value.trim()
      }
    })
  })
  return vars
}

describe("STOCK_SHADCN_V4_BASELINE parity", () => {
  it("matches packages/ui/src/styles/globals.css verbatim for :root and .dark", () => {
    const uiGlobals = stylesheet("../../../ui/src/styles/globals.css")
    const uiLight = parseRootVarBlock(uiGlobals, ":root")
    const uiDark = parseRootVarBlock(uiGlobals, ".dark")

    expect(STOCK_SHADCN_V4_BASELINE.light).toEqual(uiLight)
    expect(STOCK_SHADCN_V4_BASELINE.dark).toEqual(uiDark)
  })
})

describe("generateThemeCss (full mode)", () => {
  it("emits themercn-code header, Tailwind v4 imports, 7-layer order, Tier A radii marker, and top-level @property rules", () => {
    const css = generateThemeCss(defaultThemeState)

    expect(css.startsWith("/* themercn-code: b0 */\n")).toBe(true)
    expect(css).toContain('@import "tailwindcss";')
    expect(css).toContain('@import "tw-animate-css";')
    expect(css).toContain('@import "shadcn/tailwind.css";')
    expect(css).toContain(
      '@custom-variant dark {\n  @scope (.dark, [data-ui-mode="dark"]) to ([data-ui-mode="light"]) {\n    & {\n      @slot;\n    }\n  }\n}'
    )
    expect(css).toContain("--themer-tier-a-radii: 1;")
    expect(css).toContain(
      "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"
    )
    expect(css).not.toContain("@tailwind ")
    expect(css).not.toContain("!important")
    expect(css).not.toContain("data-themer")

    const root = postcss.parse(css)
    const topLevelProperties: string[] = []
    root.each((node) => {
      if (node.type === "atrule" && node.name === "property") {
        topLevelProperties.push(node.params.trim())
      }
    })
    expect(topLevelProperties.length).toBeGreaterThanOrEqual(20)
    expect(topLevelProperties).toContain("--_ui-bg")
    expect(topLevelProperties).toContain("--_ui-r-sm")
    expect(topLevelProperties).toContain("--_ui-r-4xl")
    expect(topLevelProperties).toContain("--_ui-shadow")
  })

  it("omits themercn-code comment when includeShareCodeComment is false", () => {
    const css = generateThemeCss(defaultThemeState, {
      includeShareCodeComment: false,
    })
    expect(css).not.toContain("themercn-code:")
    expect(css.startsWith('@import "tailwindcss";')).toBe(true)
  })

  it("declares letter spacing in :root without self-reference", () => {
    const css = generateThemeCss(
      withState({
        typography: { letterSpacing: "0.02em" },
      }),
      { colorFormat: "oklch" }
    )
    expect(block(css, ":root")).toContain("--tracking-normal: 0.02em;")
    expect(css).toContain("letter-spacing: var(--tracking-normal);")
    expect(css).toContain(
      "--tracking-wide: calc(var(--tracking-normal) + 0.025em);"
    )
    expect(css).not.toContain("--tracking-normal: var(--tracking-normal)")
    expect(block(css, "@theme inline")).not.toContain("--spacing:")
  })

  it("exports the heading font in :root and @theme inline", () => {
    const css = generateThemeCss(
      withState({
        typography: {
          fonts: {
            ...defaultThemeState.typography.fonts,
            heading: "Fraunces, serif",
          },
        },
      }),
      { colorFormat: "oklch" }
    )
    expect(block(css, ":root")).toContain("--font-heading: Fraunces, serif;")
    expect(block(css, "@theme inline")).toContain(
      "--font-heading: var(--font-heading);"
    )
  })

  it("preserves per-mode shadow opacity and emits 0 0 #0000 sentinel (never none) when opacity is 0", () => {
    const css = generateThemeCss(
      withState({
        finish: {
          shadows: {
            ...DEFAULT_CUSTOM_SHADOW_SCALE,
            light: { ...DEFAULT_CUSTOM_SHADOW_SCALE.light, opacity: "0" },
            dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark, opacity: "0.4" },
          },
        },
      }),
      { colorFormat: "oklch" }
    )
    const lightBlock = block(css, ":root")
    const darkBlock = block(css, ".dark")

    expect(lightBlock).toContain("--shadow-opacity: 0;")
    expect(lightBlock).toContain("--shadow-md: 0 0 #0000;")
    expect(lightBlock).not.toMatch(/--shadow(?:-[\w-]+)?:\s*none;/)
    expect(block(generateThemeCss(defaultThemeState), ":root")).toContain(
      "--shadow-surface: 0 0 #0000;"
    )
    // Default theme has no custom shadows: omits raw --shadow-opacity / --shadow-md from :root.
    expect(block(generateThemeCss(defaultThemeState), ":root")).not.toContain(
      "--shadow-opacity:"
    )

    expect(darkBlock).toContain("--shadow-opacity: 0.4;")
    expect(darkBlock).toContain("hsl(0 0% 0% / 0.40)")
  })

  it("emits [data-ui-mode] island selectors with color-scheme, sparse darkFonts, doom-64 per-mode shadow blur, opposing-mode initial resets, and updated A11y [data-frame=section] rules", () => {
    const doomState: ThemeState = {
      currentMode: "light",
      presetId: "doom-64",
      ...resolvePreset("doom-64"),
      typography: {
        ...resolvePreset("doom-64").typography,
        darkFonts: { mono: '"Fira Code", monospace' },
      },
      familyOverrides: {
        cards: { bg: { light: "#fafafa" } },
      },
      componentOverrides: {
        card: { bg: { dark: "#121216" } },
      },
    }
    const css = generateThemeCss(doomState, { colorFormat: "hex" })

    expect(css).toContain(':root, [data-ui-mode="light"] {')
    expect(css).toContain('.dark, [data-ui-mode="dark"] {')
    expect(css).toContain('[data-ui-mode="light"] {\n  color-scheme: light;\n}')
    expect(css).toContain('[data-ui-mode="dark"] {\n  color-scheme: dark;\n}')

    const lightBlock = block(css, ":root")
    const darkBlock = block(css, ".dark")
    // Sparse darkFonts: only divergent mono slot appears in dark block.
    expect(darkBlock).toContain('--font-mono: "Fira Code", monospace;')
    expect(darkBlock).not.toContain("--font-sans:")
    // doom-64 mode-aware shadow blur: 4px light vs 5px dark.
    expect(lightBlock).toContain("--shadow-blur: 4px;")
    expect(darkBlock).toContain("--shadow-blur: 5px;")
    // Opposing-mode initial resets for single-mode Tier 2/3 overrides.
    expect(lightBlock).toContain("--cards-bg: #fafafa;")
    expect(darkBlock).toContain("--cards-bg: initial;")
    expect(lightBlock).toContain("--card-bg: initial;")
    expect(darkBlock).toContain("--card-bg: #121216;")
    // A11y @media blocks cover [data-frame="panel"] and [data-ui-mode].
    expect(css).toContain('[data-frame="panel"]')
    expect(css).toContain(
      ':root, .dark, [data-ui-mode="light"], [data-ui-mode="dark"]'
    )
  })

  // The preview's host rounds on shadcn v4's 7 multiplicative steps (`sm..4xl`);
  // scope 4-way parity strictly to those 7 steps against untouched
  // `packages/ui/src/styles/globals.css`, while validating extended concentric
  // geometry radius tokens independently.
  it("preserves exact Tier A 7-step radius parity (sm..4xl) and exports extended concentric radius tokens", () => {
    const css = generateThemeCss(defaultThemeState, { colorFormat: "oklch" })
    const themeInline = block(css, "@theme inline")
    const exportedStock = stockRadiusScale(themeInline)
    const uiStock = stockRadiusScale(
      stylesheet("../../../ui/src/styles/globals.css")
    )
    const expectedTierA = uiStock.map(
      ([step, stockVal]) => [step, `var(--_ui-r-${step}, ${stockVal})`] as const
    )

    expect(exportedStock.map(([step]) => step)).toEqual([
      "sm",
      "md",
      "lg",
      "xl",
      "2xl",
      "3xl",
      "4xl",
    ])
    expect(exportedStock).toEqual(expectedTierA)
    expect(Object.fromEntries(exportedStock)).toMatchObject({
      sm: "var(--_ui-r-sm, calc(var(--radius) * 0.6))",
      lg: "var(--_ui-r-lg, var(--radius))",
    })
    const themerCss = stylesheet("../styles/themer.css")
    expect(stockRadiusScale(block(themerCss, "@theme inline"))).toEqual(
      expectedTierA
    )
    // Default neutral Themer UI surface keeps bare stock radii so editor chrome stays immune.
    expect(
      stockRadiusScale(themerCss.slice(themerCss.indexOf("@layer base")))
    ).toEqual(uiStock)

    // Never emit `--radius-xs` (would alter Host `rounded-xs`).
    expect(themeInline).not.toContain("--radius-xs:")

    // Extended concentric radius tokens exist in both `:root` and `@theme inline`.
    const extendedSteps = allRadiusDecls(themeInline)
      .map(([step]) => step)
      .filter((step) => !SHADCN_RADIUS_STEP_SET.has(step))
    expect(extendedSteps).toEqual([...EXTENDED_RADIUS_TOKENS])
    const lightBlock = block(css, ":root")
    for (const token of EXTENDED_RADIUS_TOKENS) {
      expect(lightBlock).toContain(`--radius-${token}:`)
      expect(themeInline).toContain(`--radius-${token}:`)
    }
  })

  it("emits derived Layer 2/3 tokens, surface & inset-shadow @theme mappings, and only active Component Family overrides", () => {
    const untouched = generateThemeCss(defaultThemeState)
    expect(untouched).toContain("--surface-tray:")
    expect(untouched).toContain("--ui-stroke-transparent: transparent;")
    expect(untouched).toContain("--color-surface-tray: var(--surface-tray);")
    expect(untouched).toContain(
      "--inset-shadow-specular: var(--inset-shadow-specular);"
    )
    expect(untouched).toContain(
      "--inset-shadow-well: var(--inset-shadow-well);"
    )
    expect(untouched).not.toContain("--cards-bg:")
    expect(untouched).not.toContain("--buttons-radius:")
    expect(untouched).not.toContain("/* Component Family overrides */")

    const withFamilies = generateThemeCss(
      withState({
        familyOverrides: {
          cards: {
            bg: { light: "#fafafa", dark: "#18181b" },
            radius: "16px",
          },
          buttons: {
            fontWeight: "600",
          },
        },
      }),
      { colorFormat: "hex" }
    )
    expect(block(withFamilies, ":root")).toContain("--cards-bg: #fafafa;")
    expect(block(withFamilies, ":root")).toContain("--cards-radius: 16px;")
    expect(block(withFamilies, ":root")).toContain(
      "--buttons-font-weight: 600;"
    )
    expect(block(withFamilies, ".dark")).toContain("--cards-bg: #18181b;")
    // Non-overridden families emit zero vars.
    expect(withFamilies).not.toContain("--fields-bg:")
    expect(withFamilies).not.toContain("--badges-radius:")
  })

  it("includes @layer base selection/tabular rules, @layer components + @layer themer-bridge, and all 6 top-level unlayered A11y @media blocks", () => {
    const css = generateThemeCss(defaultThemeState)
    expect(css).toContain("::selection")
    expect(css).toContain("font-variant-numeric: tabular-nums;")
    expect(css).toContain("@layer components")
    expect(css).toContain("@layer themer-bridge")

    const root = postcss.parse(css)
    const topLevelMedia: string[] = []
    root.each((node) => {
      if (node.type === "atrule" && node.name === "media") {
        topLevelMedia.push(node.params.trim())
      }
    })
    for (const mediaBlock of A11Y_MEDIA_BLOCKS) {
      expect(topLevelMedia).toContain(mediaBlock.params)
    }
    expect(css).toContain("--ui-stroke-transparent: CanvasText;")
    expect(css).toContain("outline: 2px solid Highlight;")
    expect(css).toContain("min-height: 44px;")

    for (const blockId of ["contrast-more", "forced-colors"] as const) {
      const a11yBlock = A11Y_MEDIA_BLOCKS.find((b) => b.id === blockId)
      expect(a11yBlock, `missing A11Y_MEDIA_BLOCKS ${blockId}`).toBeDefined()
      const staleSectionBreakRule = a11yBlock!.rules.find((r) =>
        r.selector.includes('data-frame-part="section-break"')
      )
      expect(
        staleSectionBreakRule,
        `stale data-frame-part section-break rule still present in ${blockId}`
      ).toBeUndefined()
      const focusRule = a11yBlock!.rules.find(
        (r) => r.selector === ":where(:focus-visible)"
      )
      expect(
        focusRule,
        `missing focus-visible rule in ${blockId}`
      ).toBeDefined()
    }
    expect(css).not.toContain('data-frame-part="section-break"')
    expect(css).not.toContain("data-section-break")
    expect(css).toContain("[data-container]:not(html)")
    expect(css).toContain('[data-cell][data-pattern="hatched"]')
    expect(css).toContain('[data-cell][data-pattern="dotted"]')
    expect(css).toContain("[data-grid-mark]")
    expect(css).toContain("border-width: var(--border-width);")
  })

  it("exports Host extraColors only when set and passed via extraColorKeys", () => {
    const theme = withState({
      light: { signal: "#3457FF" },
      dark: { signal: "#6E86FF" },
    })
    const extras = ["signal", "success"]

    const css = generateThemeCss(theme, {
      colorFormat: "hex",
      extraColorKeys: extras,
    })
    expect(block(css, ":root")).toContain("--signal: #3457ff;")
    expect(block(css, ".dark")).toContain("--signal: #6e86ff;")
    expect(block(css, "@theme inline")).toContain(
      "--color-signal: var(--signal);"
    )
    expect(css).not.toContain("--success")
    expect(css).not.toContain("--color-success")

    expect(generateThemeCss(theme, { colorFormat: "hex" })).not.toContain(
      "--signal"
    )
  })

  it("never calls JSON.stringify during generateThemeCss (ADR 0002 store-action safety)", () => {
    const stringifySpy = vi.spyOn(JSON, "stringify")
    try {
      generateThemeCss(defaultThemeState, { mode: "full" })
      generateThemeCss(defaultThemeState, { mode: "minimal" })
      expect(stringifySpy).not.toHaveBeenCalled()
    } finally {
      stringifySpy.mockRestore()
    }
  })
})

describe("generateThemeCss (minimal diff mode)", () => {
  it("omits boilerplate, untouched stock colors, and bridge rules for a pure color edit, while preserving alpha differences via formatHex8", () => {
    // Match stock shadcn v4 light & dark baselines except primary + dark border alpha test.
    const stockLike = withState({
      light: {
        ...STOCK_SHADCN_V4_BASELINE.light,
        primary: "oklch(0.52 0.22 260)",
      },
      dark: {
        ...STOCK_SHADCN_V4_BASELINE.dark,
        // Exact match with stock `oklch(1 0 0 / 10%)` -> omitted!
        border: "oklch(1 0 0 / 10%)",
        // Opaque white vs stock `oklch(1 0 0 / 15%)` -> MUST be emitted (alpha differs)!
        input: "oklch(1 0 0)",
      },
    })

    const css = generateThemeCss(stockLike, {
      colorFormat: "oklch",
      mode: "minimal",
    })

    expect(css).toContain("/* themercn-code:")
    expect(css).not.toContain('@import "tailwindcss";')
    expect(css).toContain(
      '@custom-variant dark {\n  @scope (.dark, [data-ui-mode="dark"]) to ([data-ui-mode="light"])'
    )
    expect(css).not.toContain("@layer base")
    expect(css).not.toContain("@property --_ui-")
    expect(css).not.toContain("@layer components")
    expect(css).not.toContain("@layer themer-bridge")

    const lightBlock = block(css, ":root")
    const darkBlock = block(css, ".dark")
    expect(lightBlock).toContain("--primary:")
    expect(lightBlock).not.toContain("--background:")
    expect(lightBlock).not.toContain("--radius:")
    expect(lightBlock).not.toContain("--font-sans:")

    expect(darkBlock).not.toContain("--border:")
    expect(darkBlock).toContain("--input:")
    expect(darkBlock).not.toContain("--background:")
  })

  it("includes @property, bridge layers, and material-applicable A11y @media when non-default axes are active", () => {
    const luminousState: ThemeState = {
      currentMode: "light",
      presetId: "luminous",
      ...resolvePreset("luminous"),
    }

    const css = generateThemeCss(luminousState, {
      colorFormat: "oklch",
      mode: "minimal",
    })
    expect(css).toContain("@property --_ui-bg")
    expect(css).toContain("@layer components")
    expect(css).toContain("@layer themer-bridge")
    expect(css).toContain("prefers-reduced-transparency: reduce")
    expect(css).toContain("forced-colors: active")
    expect(css).toContain("hover: none")
  })
})

describe("generateLayoutCode", () => {
  it("imports a family shared by heading and serif once and binds font variables on <html>", () => {
    const code = generateLayoutCode(
      withState({
        typography: {
          fonts: {
            ...defaultThemeState.typography.fonts,
            heading: "Fraunces, serif",
            serif: "Fraunces, serif",
          },
        },
      })
    )
    expect(code).toMatch(/import \{ Fraunces \} from "next\/font\/google"/)
    expect(code).toContain('variable: "--font-heading"')
    expect(code).toContain('variable: "--font-serif"')
    expect(code).toContain('<body className="font-sans antialiased">')
    expect(code).toContain("fontHeading.variable")
    expect(code).toContain("fontSerif.variable")
    expect(code).toMatch(/<html[\s\S]*?fontHeading\.variable[\s\S]*?>/)
  })

  it("imports no OS family or var(...) host font and attaches next/font variables on <html>", () => {
    const code = generateLayoutCode(
      withState({
        typography: {
          fonts: {
            sans: "DM Sans, sans-serif",
            heading: "Georgia, serif",
            serif: "Georgia, serif",
            mono: "Menlo, monospace",
          },
        },
      })
    )
    expect(code).toMatch(/import \{ DM_Sans \} from "next\/font\/google"/)
    expect(code).not.toContain("Georgia(")
    expect(code).not.toContain("Menlo(")
    expect(code).toContain(
      '<html lang="en" className={`${fontSans.variable}`} suppressHydrationWarning>'
    )
    expect(code).toContain('<body className="font-sans antialiased">')

    const systemOnly = generateLayoutCode(defaultThemeState)
    expect(systemOnly).not.toContain("next/font/google")
    expect(systemOnly).toContain('<html lang="en" suppressHydrationWarning>')
    expect(systemOnly).toContain('<body className="font-sans antialiased">')
  })

  it("auto-emits weight for non-variable Google fonts and omits weight for variable fonts", () => {
    const code = generateLayoutCode(
      withState({
        typography: {
          fonts: {
            sans: "Lato, sans-serif",
            heading: "Instrument Serif, serif",
            serif: "Inter, sans-serif",
            mono: "JetBrains Mono, monospace",
          },
        },
      })
    )
    // Lato is non-variable with ["100", "300", "400", "700", "900"] -> ["400", "700"]
    expect(code).toMatch(
      /const fontSans = Lato\(\{[\s\S]*?weight: \["400", "700"\],[\s\S]*?\}\);/
    )
    // Instrument Serif is non-variable with single weight ["400"] -> string "400"
    expect(code).toMatch(
      /const fontHeading = Instrument_Serif\(\{[\s\S]*?weight: "400",[\s\S]*?\}\);/
    )
    // Inter and JetBrains Mono are variable -> no weight prop
    expect(code).not.toMatch(/const fontSerif = Inter\(\{[\s\S]*?weight:/)
    expect(code).not.toMatch(
      /const fontMono = JetBrains_Mono\(\{[\s\S]*?weight:/
    )
  })

  it("emits bare <html> on neutral baseline and complete canonical v2 root attributes + split darkFonts + static bridge parity comment when customized", () => {
    const defaultCode = generateLayoutCode(defaultThemeState)
    expect(defaultCode).toContain('<html lang="en" suppressHydrationWarning>')
    expect(defaultCode).not.toContain("data-ui-")
    expect(defaultCode).toContain("ThemerHeadScript")

    const customCode = generateLayoutCode(
      withState({
        framing: { recipe: "detached", shell: "floating" },
        finish: { profile: "glazed" },
        familyOverrides: {
          cards: { framing: "sleeve" },
          buttons: { bevel: "machined" },
        },
      })
    )
    expect(customCode).toContain("suppressHydrationWarning")
    expect(customCode).toContain(
      'data-ui-framing="e-split h-integrated f-detached"'
    )
    expect(customCode).toContain('data-ui-shell="floating"')
    expect(customCode).toContain('data-ui-finish="glazed"')
    expect(customCode).toContain('data-ui-material="frosted"')
    expect(customCode).toContain('data-ui-density="standard"')
    expect(customCode).toContain('data-ui-field-fill="outlined"')
    expect(customCode).toContain(
      'data-ui-families="buttons-bevel buttons-bevel-machined cards-e-split cards-f-sleeve cards-framing cards-h-integrated"'
    )
    // Forbidden attributes per ADR 0004.
    expect(customCode).not.toContain("data-themer")
    expect(customCode).not.toContain("data-ui-mode")
    expect(customCode).not.toContain("data-depth")
    expect(customCode).not.toContain("data-container")
    expect(customCode).not.toContain("data-section")
    expect(customCode).not.toContain("data-grid")

    // Mode-divergent darkFonts bind split --font-*-light / --font-*-dark variables so <body> never shadows .dark.
    const divergentCode = generateLayoutCode({
      currentMode: "light",
      presetId: "quantum-rose",
      ...resolvePreset("quantum-rose"),
    })
    expect(divergentCode).toContain("--font-sans-light")
    expect(divergentCode).toContain("--font-sans-dark")
    expect(divergentCode).not.toContain('variable: "--font-sans"')
  })

  it("classifies --overlays-blur, --buttons-pad-x, and --data-cell-pad-y as non-color dimensions (never reformatting them as colors)", () => {
    const state = withState({
      familyOverrides: {
        cards: { bg: "red" },
        overlays: { blur: "red" },
        buttons: { padX: "red" },
        data: { cellPadY: "red" },
      },
    })
    const css = generateThemeCss(state, { colorFormat: "hex" })
    expect(css).toContain("--cards-bg: #ff0000;")
    expect(css).toContain("--overlays-blur: red;")
    expect(css).toContain("--buttons-pad-x: red;")
    expect(css).toContain("--data-cell-pad-y: red;")
  })

  it("emits bridge scaffolding, layout attrs, and [data-ui-mode] @custom-variant dark for custom-shadow-only and dark-diff Minimal Diff exports (P4)", () => {
    const shadowOnly = withState({
      finish: {
        shadows: {
          blur: "6px",
          spread: "0px",
          offsetX: "0px",
          offsetY: "3px",
          light: { color: "#000000", opacity: "0.18" },
          dark: { color: "#000000", opacity: "0.45" },
        },
      },
    })
    const minimalCss = generateThemeCss(shadowOnly, { mode: "minimal" })
    expect(minimalCss).toContain("@layer")
    expect(minimalCss).toContain(
      '@custom-variant dark {\n  @scope (.dark, [data-ui-mode="dark"]) to ([data-ui-mode="light"])'
    )

    const layoutCode = generateLayoutCode(shadowOnly)
    expect(layoutCode).toContain('data-ui-finish="flat"')

    const darkColorOnly = withState({
      dark: { primary: "#60a5fa" },
    })
    const darkOnlyMinimal = generateThemeCss(darkColorOnly, { mode: "minimal" })
    expect(darkOnlyMinimal).toContain(
      '@custom-variant dark {\n  @scope (.dark, [data-ui-mode="dark"]) to ([data-ui-mode="light"])'
    )
  })

  it("guards layout.tsx against non-Google/hyphenated/malicious font names and emits weight for non-bundled static Google Fonts (S3-02, S5-F08, S3-16)", () => {
    const code = generateLayoutCode(
      withState({
        typography: {
          fonts: {
            sans: '"Acme-Sans", sans-serif',
            heading: 'Inter } from "x"; alert(1)//, serif',
            serif: "Aguafina Script, cursive",
            mono: "JetBrains Mono, monospace",
          },
        },
      })
    )
    // Hyphenated and malicious families MUST NEVER produce next/font/google imports!
    expect(code).not.toContain("Acme-Sans")
    expect(code).not.toContain("alert(1)")
    expect(code).not.toContain('from "x"')
    // Non-bundled static Google Font gets required fallback weight: "400"
    expect(code).toMatch(
      /import \{ Aguafina_Script, JetBrains_Mono \} from "next\/font\/google"/
    )
    expect(code).toMatch(
      /const fontSerif = Aguafina_Script\(\{[\s\S]*?weight: "400",[\s\S]*?\}\);/
    )
    // Font .variable classes are attached on <html>, NOT <body>
    expect(code).toMatch(
      /<html[\s\S]*?className=\{`\$\{fontSerif\.variable\} \$\{fontMono\.variable\}`\}[\s\S]*?>/
    )
    expect(code).toContain('<body className="font-sans antialiased">')
    expect(code).not.toContain("on `<body>`")
  })

  it("sanitizes unsafe CSS values, emits opposing-mode initial resets for one-mode extra colors, guards prototype extra keys, and anchors Minimal Diff light fonts (S3-02, S3-09, S3-19, S3-20)", () => {
    // S3-02: Unsafe CSS injection value dropped defensively in Full & Minimal exports
    const injected = withState({
      typography: {
        fonts: {
          ...defaultThemeState.typography.fonts,
          sans: '"Inter"; } body { content: "pwned-css-inject"; } :root { --x: "a"',
        },
        darkFonts: { mono: '"Fira Code", monospace' },
      },
      familyOverrides: {
        cards: { bg: "red; } body { background: url(https://evil.test/x)" },
      },
      light: { brand: "#2563eb" } as Partial<ThemeState["color"]["light"]>,
    })

    for (const mode of ["full", "minimal"] as const) {
      const css = generateThemeCss(injected, {
        mode,
        extraColorKeys: ["brand", "constructor"],
      })
      expect(css).not.toContain("pwned-css-inject")
      expect(css).not.toContain("evil.test")
      // S3-19: Light-only Host extra color emits `--brand: initial;` in dark block!
      expect(block(css, ":root")).toContain("--brand:")
      expect(block(css, ".dark")).toContain("--brand: initial;")
      // S3-20: Prototype key "constructor" never throws or emits
      expect(css).not.toContain("--constructor:")
      // S3-09: Minimal Diff emits :root --font-mono anchor when .dark diverges!
      expect(block(css, ":root")).toContain("--font-mono:")
      expect(block(css, ".dark")).toContain(
        '--font-mono: "Fira Code", monospace;'
      )
    }
  })

  it("fixes reduced-motion pseudo-elements and non-cyclic More Contrast border-width in A11Y_MEDIA_BLOCKS (S2-F21, S2-P1#2)", () => {
    const css = generateThemeCss(defaultThemeState)
    // S2-F21: Direct `*, *::before, *::after` (not invalid `:where(*, *::before, *::after)`)
    expect(css).not.toContain(":where(*, *::before, *::after)")
    expect(css).toContain("*, *::before, *::after {")
    // S2-P1#2 + P3: Non-cyclic `--border-width` reads `--ui-border-width-base` so all 45+ bridge consumers & concentric radii stay synced
    expect(css).not.toContain("--border-width: max(1.5px, var(--border-width")
    expect(css).toContain(
      "--border-width: max(1.5px, var(--ui-border-width-base, 1px));"
    )
    expect(css).toContain("border-width: var(--border-width);")
  })

  it("re-emits mode-bound derived and var()-bearing family tokens in dark blocks for dark Theme Islands (P4)", () => {
    const theme: ThemeState = {
      ...defaultThemeState,
      finish: { ...defaultThemeState.finish, profile: "soft" },
      familyOverrides: {
        cards: { bg: "color-mix(in oklab, var(--card) 92%, var(--primary))" },
      },
    }
    for (const mode of ["full", "minimal"] as const) {
      const css = generateThemeCss(theme, { mode })
      const darkBlock = block(css, ".dark")
      expect(darkBlock, `${mode}: --surface-floating`).toContain(
        "--surface-floating: var(--popover);"
      )
      expect(darkBlock, `${mode}: --border-subtle`).toContain(
        "--border-subtle:"
      )
      expect(darkBlock, `${mode}: --ui-surface-current`).toContain(
        "--ui-surface-current: var(--background);"
      )
      expect(darkBlock, `${mode}: --ui-state-hover`).toContain(
        "--ui-state-hover:"
      )
      expect(darkBlock, `${mode}: --ui-state-active`).toContain(
        "--ui-state-active:"
      )
      expect(darkBlock, `${mode}: --cards-bg`).toContain(
        "--cards-bg: color-mix(in oklab, var(--card) 92%, var(--primary));"
      )
    }
  })

  it("uses options.fontCatalog in generateLayoutCode so non-bundled variable fonts omit weight and Buda emits weight '300' (S8, P7)", () => {
    const theme: ThemeState = {
      ...defaultThemeState,
      typography: {
        ...defaultThemeState.typography,
        fonts: {
          ...defaultThemeState.typography.fonts,
          sans: '"Schibsted Grotesk", sans-serif',
          serif: '"Buda", serif',
        },
      },
    }
    const code = generateLayoutCode(theme, {
      fontCatalog: [
        {
          family: "Schibsted Grotesk",
          category: "sans-serif",
          variants: ["400", "500", "600", "700"],
          variable: true,
        },
        {
          family: "Buda",
          category: "display",
          variants: ["300"],
          variable: false,
        },
      ],
    })
    expect(code).toContain("Schibsted_Grotesk")
    const schibstedCall =
      code.match(/const fontSans = Schibsted_Grotesk\(\{[\s\S]*?\}\)/)?.[0] ??
      ""
    expect(schibstedCall).not.toContain("weight:")

    const budaCall =
      code.match(/const fontSerif = Buda\(\{[\s\S]*?\}\)/)?.[0] ?? ""
    expect(budaCall).toContain('weight: "300"')
  })
})
