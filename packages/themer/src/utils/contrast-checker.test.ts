// Proves the WCAG levels the contrast checker reports: AAA 7, AA 4.5 and AA
// Large 3 for normal text (AA Large fails there), sidebar pairs carrying
// their group, pairs with missing tokens skipped, and unparseable colours
// rated as black with a development-only warning.
import { afterEach, describe, expect, it, vi } from "vitest"

import { checkThemeContrast } from "./contrast-checker"

function rate(foreground: string, background: string) {
  return checkThemeContrast({ foreground, background })[0]!
}

describe("checkThemeContrast", () => {
  const styles = {
    foreground: "#000000",
    background: "#ffffff",
    sidebar: "#ffffff",
    "sidebar-foreground": "#777777",
    "sidebar-accent": "#ffffff",
    "sidebar-accent-foreground": "#ffffff",
  }

  it("rates the sidebar accent pair with the sidebar group", () => {
    const results = checkThemeContrast(styles)
    const accent = results.find((result) => result.bg === "sidebar-accent")
    expect(accent).toMatchObject({
      fg: "sidebar-accent-foreground",
      group: "Sidebar",
      level: "Fail",
      passes: false,
    })
    expect(accent?.ratio).toBeCloseTo(1)
  })

  it("skips pairs with a missing token and keeps the token names", () => {
    const results = checkThemeContrast(styles)
    expect(results.map((result) => `${result.fg}/${result.bg}`)).toEqual([
      "foreground/background",
      "sidebar-foreground/sidebar",
      "sidebar-accent-foreground/sidebar-accent",
    ])
    expect(results[0]).toMatchObject({ level: "AAA", passes: true })
    expect(results[0]?.group).toBeUndefined()
  })

  it("keeps AAA 7, AA 4.5 and AA Large 3, with AA Large failing normal text", () => {
    expect(rate("#000", "#fff")).toMatchObject({ level: "AAA", passes: true })
    // #767676 on white is ~4.54:1.
    expect(rate("#767676", "#fff")).toMatchObject({ level: "AA", passes: true })
    // #949494 on white is ~3.03:1.
    expect(rate("#949494", "#fff")).toMatchObject({
      level: "AA Large",
      passes: false,
    })
    expect(rate("#eeeeee", "#fff")).toMatchObject({
      level: "Fail",
      passes: false,
    })
  })
})

describe("a colour culori cannot parse", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it("counts as black, with a warning in development only", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})

    expect(rate("var(--brand)", "#fff").ratio).toBeCloseTo(21)
    expect(warn).toHaveBeenCalledTimes(1)

    vi.stubEnv("NODE_ENV", "production")
    expect(rate("var(--brand)", "#fff").ratio).toBeCloseTo(21)
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
