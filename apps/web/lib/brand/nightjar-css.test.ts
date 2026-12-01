import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, it } from "vitest"

import { nightjarPreset, renderNightjarCss } from "./nightjar"

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "../..")

// app/nightjar.css is the page's baseline Theme. It must hold exactly the
// Preset's values, or picking Nightjar in the Themer would change the page.
// After editing the Preset, `pnpm --filter web test -u` rewrites the file; CI
// fails while the two differ.
it("app/nightjar.css matches the Nightjar Preset", async () => {
  await expect(renderNightjarCss()).toMatchFileSnapshot(
    "../../app/nightjar.css"
  )
})

it("declares every Nightjar font variable in app/layout.tsx and maps every font slot in CSS", () => {
  const layout = readFileSync(join(webRoot, "app/layout.tsx"), "utf8")
  const appGlobals = readFileSync(join(webRoot, "app/globals.css"), "utf8")
  const uiGlobals = readFileSync(
    join(webRoot, "../../packages/ui/src/styles/globals.css"),
    "utf8"
  )
  const combinedCss = `${uiGlobals}\n${appGlobals}`

  const styles = nightjarPreset.styles.light
  const fontKeys = Object.keys(styles).filter((key) => key.startsWith("font-"))
  expect(fontKeys.length).toBeGreaterThan(0)

  const referencedVars = new Set<string>()
  for (const key of fontKeys) {
    // Each font-* token must be mapped inside @theme inline (app or UI baseline).
    expect(combinedCss, `--${key} in @theme inline`).toMatch(
      new RegExp(`--${key}\\s*:\\s*var\\(--${key}\\)`)
    )
    const value = styles[key as keyof typeof styles]
    for (const [, varName] of value.matchAll(/var\((--font-[a-z0-9-]+)\)/g)) {
      if (varName) referencedVars.add(varName)
    }
  }

  expect(referencedVars.size).toBeGreaterThan(0)
  for (const varName of referencedVars) {
    expect(layout, `${varName} in app/layout.tsx`).toContain(
      `variable: "${varName}"`
    )
  }
})
