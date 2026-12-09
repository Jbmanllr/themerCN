import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
  BRIDGE_LAYERS_PRETTY_CSS,
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_PRETTY_CSS,
} from "../../../../packages/themer/src/utils/css-bridge-export"
import { flagshipThemePresets } from "../../../../packages/themer/src/config/flagship-presets"
import { resolvePreset } from "../../../../packages/themer/src/config/presets"
import { deriveSurfaceProperties } from "../../../../packages/themer/src/utils/derive-surface"
import { getModeShadowMap } from "../../../../packages/themer/src/utils/shadows"
import {
  CLEAN_PRESET_ID,
  cleanHtmlAttributes,
  cleanPreset,
  renderCleanCss,
} from "./clean"

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "../..")
const repoRoot = join(webRoot, "../..")

/** Extract `--key: value;` declarations from a single top-level CSS rule block. */
function parseRuleBlock(css: string, selector: string): Record<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const match = css.match(new RegExp(`^${escaped}\\s*\\{([\\s\\S]*?)^\\}`, "m"))
  if (!match) return {}
  const tokens: Record<string, string> = {}
  for (const decl of match[1]!.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    tokens[decl[1]!] = decl[2]!.replace(/\s+/g, " ").trim()
  }
  return tokens
}

/** Normalize whitespace and trailing zeros in CSS numeric decimals (e.g. `0.40` -> `0.4`). */
function normalizeCssValue(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/(\d+\.\d*?[1-9])0+\b/g, "$1")
    .replace(/(\d+)\.0+\b/g, "$1")
    .trim()
}

describe("Clean baseline CSS & CSS Bridge parity", () => {
  it("app/clean.css matches renderCleanCss()", async () => {
    await expect(renderCleanCss()).toMatchFileSnapshot("../../app/clean.css")
  })

  it("matches flagshipThemePresets.clean across all 5 domains, attributes, shadows, and derived tokens", () => {
    const cleanSource = flagshipThemePresets.clean
    const resolved = resolvePreset(CLEAN_PRESET_ID)

    expect(CLEAN_PRESET_ID).toBe("clean")
    expect(cleanPreset.id).toBe(cleanSource.id)
    expect(cleanPreset.label).toBe(cleanSource.label)
    expect(cleanPreset.color).toEqual(cleanSource.color)
    expect(cleanPreset.typography).toEqual(cleanSource.typography)
    expect(cleanPreset.framing).toEqual(cleanSource.framing)
    expect(cleanPreset.finish).toEqual(cleanSource.finish)
    expect(cleanPreset.interaction).toEqual(cleanSource.interaction)

    // Exact per-mode palette keys/values parity.
    for (const mode of ["light", "dark"] as const) {
      expect(Object.keys(cleanPreset.color[mode]).sort()).toEqual(
        Object.keys(resolved.color[mode]).sort()
      )
      for (const [key, expectedValue] of Object.entries(resolved.color[mode])) {
        expect(cleanPreset.color[mode], `${mode}.${key}`).toHaveProperty(
          key,
          expectedValue
        )
      }
    }

    // Exact 16 data-ui-* attributes, shadows, and derived tokens in (0,1,0) dual-mode CSS.
    const renderedCss = renderCleanCss()
    const sharedTokens = parseRuleBlock(renderedCss, ":root")
    const lightTokens = parseRuleBlock(
      renderedCss,
      ':root, [data-ui-mode="light"]'
    )
    const darkTokens = parseRuleBlock(
      renderedCss,
      '.dark, [data-ui-mode="dark"]'
    )

    expect(renderedCss).not.toContain("data-mode")
    expect(renderedCss).toContain(
      ':root, [data-ui-mode="light"] {\n  color-scheme: light;'
    )
    expect(renderedCss).toContain(
      '.dark, [data-ui-mode="dark"] {\n  color-scheme: dark;'
    )

    for (const mode of ["light", "dark"] as const) {
      const state = {
        currentMode: mode,
        presetId: CLEAN_PRESET_ID,
        ...resolved,
      }
      const derived = deriveSurfaceProperties(state, mode)
      expect(cleanHtmlAttributes, `${mode} data-ui-* attributes`).toEqual(
        derived.attributes
      )
      expect(Object.keys(cleanHtmlAttributes)).toHaveLength(16)

      const block =
        mode === "light"
          ? { ...sharedTokens, ...lightTokens }
          : { ...sharedTokens, ...darkTokens }
      for (const [prop, expectedValue] of Object.entries(derived.properties)) {
        const key = prop.replace(/^--/, "")
        expect(
          normalizeCssValue(block[key] ?? ""),
          `${mode} derived --${key}`
        ).toBe(normalizeCssValue(expectedValue))
      }

      const shadowMap = getModeShadowMap(resolved.finish.shadows, mode)
      for (const [key, expectedShadow] of Object.entries(shadowMap)) {
        expect(
          normalizeCssValue(block[key] ?? ""),
          `${mode} shadow --${key}`
        ).toBe(normalizeCssValue(expectedShadow))
      }
    }
  })

  it("app/themer-bridge.css stays in exact sync with packages/themer Tier-A static CSS Bridge and has no !important or data-themer*", () => {
    const appBridge = readFileSync(
      join(webRoot, "app/themer-bridge.css"),
      "utf8"
    )
    const expectedStaticBridge = `${BRIDGE_PROPERTIES_PRETTY_CSS}\n\n${BRIDGE_LAYER_ORDER_CSS}\n\n${BRIDGE_LAYERS_PRETTY_CSS}\n`
    const compact = (css: string) =>
      css
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\s+/g, " ")
        .replace(/\s*([{};,:])\s*/g, "$1")
        .replace(/\(\s+/g, "(")
        .replace(/\s+\)/g, ")")
        .replace(/;}/g, "}")
        .trim()

    expect(compact(appBridge)).toBe(compact(expectedStaticBridge))
    const stripped = appBridge.replace(/\/\*[\s\S]*?\*\//g, "")
    expect(stripped).not.toContain("!important")
    expect(stripped).not.toContain("data-themer")
    expect(stripped).not.toContain("data-mode")
    expect(stripped).not.toMatch(/\[class\s*\*=/)
    expect(stripped).toContain(
      "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"
    )
    expect(stripped).toContain("@layer themer-bridge")
    expect(stripped).toContain("@property --_ui-bg")
    expect(stripped).toContain("@property --_ui-r-sm")
    expect(stripped).toContain("@property --_ui-r-4xl")
  })

  it("stamps Clean data-ui-* attributes and Next.js font variables on <html>, references them in clean.css, and maps Tier A tokens in globals.css", () => {
    const layout = readFileSync(join(webRoot, "app/layout.tsx"), "utf8")
    const cleanCss = readFileSync(join(webRoot, "app/clean.css"), "utf8")
    const appGlobals = readFileSync(join(webRoot, "app/globals.css"), "utf8")
    const uiGlobals = readFileSync(
      join(repoRoot, "packages/ui/src/styles/globals.css"),
      "utf8"
    )
    const combinedCss = `${uiGlobals}\n${appGlobals}`

    expect(layout).toContain("Inter")
    expect(layout).toContain("Source_Serif_4")
    expect(layout).toContain("Geist_Mono")
    expect(layout).toContain("...cleanHtmlAttributes")
    expect(layout).toContain("<ThemerHeadScript")
    expect(layout).toContain("<PlaygroundThemer")
    expect(layout).toMatch(
      /<html[\s\S]*?fontInter\.variable[\s\S]*?fontSourceSerif\.variable[\s\S]*?fontGeistMono\.variable[\s\S]*?>/
    )
    expect(layout).toContain('<body className="font-sans antialiased">')
    const cleanRootTokens = parseRuleBlock(cleanCss, ":root")
    expect(cleanRootTokens["font-sans"]).toMatch(/^var\(--font-inter\),/)
    expect(cleanRootTokens["font-heading"]).toMatch(/^var\(--font-inter\),/)
    expect(cleanRootTokens["font-serif"]).toMatch(
      /^var\(--font-source-serif-4\),/
    )
    expect(cleanRootTokens["font-mono"]).toMatch(/^var\(--font-geist-mono\),/)

    for (const key of [
      "font-sans",
      "font-heading",
      "font-serif",
      "font-mono",
    ]) {
      expect(combinedCss, `--${key} in @theme inline`).toMatch(
        new RegExp(`--${key}\\s*:\\s*var\\(--${key}`)
      )
    }

    expect(appGlobals).toContain('@import "./clean.css";')
    expect(appGlobals).toContain('@import "./themer-bridge.css";')
    expect(appGlobals).toContain(
      "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"
    )
    expect(appGlobals).toContain("--themer-tier-a-radii: 1;")
    for (const step of ["sm", "md", "lg", "xl", "2xl", "3xl", "4xl"]) {
      expect(appGlobals).toContain(`--radius-${step}: var(--_ui-r-${step}`)
    }
    expect(appGlobals).toContain("@custom-variant dark")
    expect(appGlobals).not.toContain("data-mode")
    expect(cleanCss).not.toContain("data-mode")
  })
})
