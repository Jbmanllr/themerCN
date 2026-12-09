import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "culori"
import { expect, it } from "vitest"

import { cleanPreset } from "./clean"
import { isColourToken, renderModeScopeCss } from "./mode-scope"

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "../..")

const preset = {
  light: {
    background: "white",
    primary: "navy",
    radius: "1rem",
    "font-sans": "Inter",
    "shadow-color": "black",
  },
  dark: {
    background: "black",
    primary: "gold",
    radius: "1rem",
    "font-sans": "Inter",
    "shadow-color": "black",
  },
}

it("emits (0,1,0) arbitrary-depth light and dark mode-scope blocks with zero legacy data-mode", () => {
  const css = renderModeScopeCss(preset)

  expect(css).toBe(
    [
      ':root, [data-ui-mode="light"] {',
      "  color-scheme: light;",
      "  --background: white;",
      "  --primary: navy;",
      "}",
      "",
      '.dark, [data-ui-mode="dark"] {',
      "  color-scheme: dark;",
      "  --background: black;",
      "  --primary: gold;",
      "}",
      "",
    ].join("\n")
  )
  expect(css).not.toContain("data-mode")
})

it("supports optional shared :root and mode-specific derived/shadow tokens for clean-boot parity", () => {
  const css = renderModeScopeCss(preset, {
    shared: { radius: "0.75rem" },
    light: { "surface-tray": "oklch(0.95 0 0)" },
    dark: { "surface-tray": "oklch(0.15 0 0)" },
  })

  expect(css).toBe(
    [
      ":root {",
      "  --radius: 0.75rem;",
      "}",
      "",
      ':root, [data-ui-mode="light"] {',
      "  color-scheme: light;",
      "  --background: white;",
      "  --primary: navy;",
      "  --surface-tray: oklch(0.95 0 0);",
      "}",
      "",
      '.dark, [data-ui-mode="dark"] {',
      "  color-scheme: dark;",
      "  --background: black;",
      "  --primary: gold;",
      "  --surface-tray: oklch(0.15 0 0);",
      "}",
      "",
    ].join("\n")
  )
})

// Pins the colour-token rule against the Clean Preset's keys: a non-shadow key
// counts as a colour exactly when its value parses as a colour, while shadow-*
// tokens stay excluded so shadows follow the active Theme in both halves.
it.each(["light", "dark"] as const)(
  "classifies every Clean %s token by whether its value is a palette colour",
  (mode) => {
    const tokens = Object.entries(cleanPreset.color[mode])
    const misclassified = tokens
      .filter(
        ([key, value]) =>
          isColourToken(key) !==
          (!key.startsWith("shadow-") && Boolean(parse(value)))
      )
      .map(([key]) => key)

    expect(tokens.length).toBeGreaterThan(0)
    expect(misclassified).toEqual([])
  }
)

it("declares 7-layer cascade, all 7 Tier A radii, static active flag, nested-island dark variant, and v2 focus-ring fallback in globals.css", () => {
  const globals = readFileSync(join(webRoot, "app/globals.css"), "utf8")

  expect(globals).toContain(
    "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"
  )
  for (const step of ["sm", "md", "lg", "xl", "2xl", "3xl", "4xl"]) {
    expect(globals, `--radius-${step}`).toContain(
      `--radius-${step}: var(--_ui-r-${step}`
    )
  }
  expect(globals).toContain("--themer-tier-a-radii: 1;")
  expect(globals).toContain(
    [
      "@custom-variant dark {",
      '  @scope (.dark, [data-ui-mode="dark"]) to ([data-ui-mode="light"]) {',
      "    & {",
      "      @slot;",
      "    }",
      "  }",
      "}",
    ].join("\n")
  )
  expect(globals).toContain(
    "var(--input-ring-color, var(--fields-ring-color, var(--ring)))"
  )
  expect(globals).not.toContain("data-mode")
  expect(globals).not.toContain("--field-ring-color")
})
