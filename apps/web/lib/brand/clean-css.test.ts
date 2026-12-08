import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
  CLEAN_PRESET_ID,
  cleanHtmlAttributes,
  cleanPreset,
  renderCleanCss,
} from "./clean"

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "../..")
const repoRoot = join(webRoot, "../..")

describe("Clean baseline CSS & CSS Bridge parity", () => {
  it("app/clean.css matches renderCleanCss()", async () => {
    await expect(renderCleanCss()).toMatchFileSnapshot("../../app/clean.css")
  })

  it("matches the built-in Clean Flagship Preset tokens in packages/themer", () => {
    const source = readFileSync(
      join(repoRoot, "packages/themer/src/config/flagship-presets.ts"),
      "utf8"
    )
    const cleanBlockMatch = source.match(
      /clean:\s*\{[\s\S]*?\n\s{2}\},\n\n\s{2}classic:/
    )
    expect(cleanBlockMatch).not.toBeNull()
    const cleanBlock = cleanBlockMatch![0]

    expect(CLEAN_PRESET_ID).toBe("clean")
    for (const [key, value] of Object.entries(cleanPreset.styles.light)) {
      if (key.startsWith("font-")) continue
      expect(cleanBlock, `light.${key}`).toContain(value)
    }
    for (const [key, value] of Object.entries(cleanPreset.styles.dark)) {
      if (key.startsWith("font-")) continue
      expect(cleanBlock, `dark.${key}`).toContain(value)
    }
  })

  it("app/themer-bridge.css stays in exact sync with packages/themer CSS Bridge and has no !important or data-themer*", () => {
    const appBridge = readFileSync(
      join(webRoot, "app/themer-bridge.css"),
      "utf8"
    )
    const packageBridge = readFileSync(
      join(repoRoot, "packages/themer/src/styles/css-bridge.css"),
      "utf8"
    )

    expect(appBridge).toBe(packageBridge)
    const stripped = appBridge.replace(/\/\*[\s\S]*?\*\//g, "")
    expect(stripped).not.toContain("!important")
    expect(stripped).not.toContain("data-themer")
    expect(stripped).toContain("@layer themer-bridge")
    expect(stripped).toContain("@property --_ui-bg")
  })

  it("stamps Clean data-ui-* attributes on <html>, loads Inter/Source Serif 4/Geist Mono on <body>, and maps fonts & Tier A tokens in globals.css", () => {
    const layout = readFileSync(join(webRoot, "app/layout.tsx"), "utf8")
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
    expect(Object.keys(cleanHtmlAttributes)).toHaveLength(16)
    expect(cleanHtmlAttributes["data-ui-finish"]).toBe("hairline")
    expect(cleanHtmlAttributes["data-ui-framing"]).toBe("unified")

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
    expect(appGlobals).toContain("--radius-4xl: var(--_ui-r-4xl")
    expect(appGlobals).toContain("@custom-variant dark")
  })
})
