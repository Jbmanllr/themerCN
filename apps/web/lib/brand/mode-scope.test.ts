import { parse } from "culori"
import { expect, it } from "vitest"

import { cleanPreset } from "./clean"
import { isColourToken, renderModeScopeCss } from "./mode-scope"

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

it("pins each half's colours when the page is in the other mode", () => {
  expect(renderModeScopeCss(preset)).toBe(
    [
      '[data-mode="light"] {',
      "  color-scheme: light;",
      "}",
      '[data-mode="dark"] {',
      "  color-scheme: dark;",
      "}",
      '.dark [data-mode="light"] {',
      "  --background: white;",
      "  --primary: navy;",
      "}",
      ':root:not(.dark) [data-mode="dark"] {',
      "  --background: black;",
      "  --primary: gold;",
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
    const tokens = Object.entries(cleanPreset.styles[mode])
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
