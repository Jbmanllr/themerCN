// Contract & real PostCSS integration tests for universal custom
// `registry-item.json` export (`npx shadcn@latest add ./<slug>.json`).
// - Validates generated JSON against installed `shadcn`'s real Zod
//   `registryItemSchema` (`@shadcn/registry`).
// - Runs real `@shadcn/registry` `transformCssVars` + `transformCss` TWICE
//   against untouched `packages/ui/src/styles/globals.css`, proving Run 1 ===
//   Run 2 byte-for-byte idempotency across default, Flagship (`classic`,
//   `luminous`), customized, and `detached`/`sleeve` Themes.
// - Compiles the merged CSS through installed `tailwindcss@4.3.5` `compile()`
//   to prove zero syntax errors and zero self-referential `@theme inline` cycles.
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { compile as compileTailwind } from "tailwindcss"
import { describe, expect, it } from "vitest"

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
  generateRegistryItem,
  getRegistryInstallCommand,
  shouldDefaultIncludePrimitives,
  toThemeSlug,
} from "./registry-item-generator"

// Resolve installed `shadcn` CLI internals without adding any new dependencies.
const pkgDir = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  "../.."
)
const realShadcnPkg = fs.realpathSync(
  path.join(pkgDir, "node_modules/shadcn/package.json")
)
const shadcnReq = createRequire(realShadcnPkg)
const { registryItemSchema } = (await import(
  shadcnReq.resolve("shadcn/schema")
)) as {
  registryItemSchema: {
    safeParse: (
      input: unknown
    ) =>
      | { success: true; data: unknown }
      | { success: false; error: { issues: unknown[] } }
  }
}
const { transformCssVars } = (await import(
  shadcnReq.resolve("@shadcn/registry/internal/updaters/update-css-vars")
)) as {
  transformCssVars: (
    input: string,
    cssVars: Record<string, unknown>,
    config: Record<string, unknown>,
    options: { overwriteCssVars?: boolean; tailwindVersion?: "v3" | "v4" }
  ) => Promise<string>
}
const { transformCss } = (await import(
  shadcnReq.resolve("@shadcn/registry/internal/updaters/update-css")
)) as {
  transformCss: (input: string, css: Record<string, unknown>) => Promise<string>
}

const baseGlobalsCss = fs.readFileSync(
  path.resolve(pkgDir, "../ui/src/styles/globals.css"),
  "utf8"
)

const SHADCN_V4_CONFIG = {
  tailwind: {
    css: "app/globals.css",
    baseColor: "neutral",
    cssVariables: true,
  },
}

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

async function applyRegistryItemOnce(
  inputCss: string,
  item: ReturnType<typeof generateRegistryItem>["item"]
): Promise<string> {
  const afterVars = await transformCssVars(
    inputCss,
    item.cssVars,
    SHADCN_V4_CONFIG,
    { overwriteCssVars: true, tailwindVersion: "v4" }
  )
  return transformCss(afterVars, item.css)
}

describe("toThemeSlug and getRegistryInstallCommand", () => {
  it("builds safe filenames and universal CLI commands for all 4 package managers", () => {
    expect(toThemeSlug(defaultThemeState, false)).toBe("themer-default")
    expect(toThemeSlug(defaultThemeState, true)).toBe("themer-default-custom")
    expect(
      toThemeSlug({ ...defaultThemeState, presetId: "My Brand / v2!" }, false)
    ).toBe("themer-my-brand-v2")

    expect(getRegistryInstallCommand("npm", "themer-classic.json")).toBe(
      "npx shadcn@latest add ./themer-classic.json"
    )
    expect(getRegistryInstallCommand("pnpm", "themer-classic.json")).toBe(
      "pnpm dlx shadcn@latest add ./themer-classic.json"
    )
    expect(getRegistryInstallCommand("yarn", "themer-classic.json")).toBe(
      "yarn dlx shadcn@latest add ./themer-classic.json"
    )
    expect(getRegistryInstallCommand("bun", "themer-classic.json")).toBe(
      "bunx shadcn@latest add ./themer-classic.json"
    )
  })
})

describe("generateRegistryItem schema and contract invariants", () => {
  it("enforces type registry:theme, strict cssVars hygiene, companion properties file, and zero data-themer* / !important", () => {
    const customState = withState({
      presetId: "classic",
      framing: { recipe: "nested" },
      finish: {
        profile: "soft",
        shadows: {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          light: { ...DEFAULT_CUSTOM_SHADOW_SCALE.light, opacity: "0" },
          dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark, opacity: "0.35" },
        },
      },
      interaction: { motion: "fluid" },
      light: { primary: "oklch(0.54 0.22 260)" },
      dark: { primary: "oklch(0.72 0.19 260)" },
      familyOverrides: {
        cards: { bg: { light: "#fafafa", dark: "#16161a" }, radius: "18px" },
        buttons: { fontWeight: "600" },
      },
    })

    const result = generateRegistryItem(customState, {
      colorFormat: "oklch",
      isCustomized: true,
      extraColorKeys: ["signal"],
    })
    const parsed = registryItemSchema.safeParse(result.item)
    expect(parsed.success).toBe(true)

    expect(result.item.$schema).toBe(
      "https://ui.shadcn.com/schema/registry-item.json"
    )
    expect(result.item.type).toBe("registry:theme")
    expect(result.filename).toBe("themer-classic-custom.json")
    expect(result.json).not.toContain("data-themer")
    expect(result.json).not.toContain("!important")

    // cssVars.light/dark carry ONLY standard colors + radius (zero color-mix, zero shadows, zero spacing)
    for (const [k, v] of Object.entries(result.item.cssVars.light)) {
      expect(v, `cssVars.light.${k} must not contain color-mix`).not.toContain(
        "color-mix("
      )
      expect(k).not.toMatch(/^(spacing|tracking|shadow|font-|surface-)/)
    }
    for (const [k, v] of Object.entries(result.item.cssVars.dark)) {
      expect(v, `cssVars.dark.${k} must not contain color-mix`).not.toContain(
        "color-mix("
      )
      expect(k).not.toMatch(/^(spacing|tracking|shadow|font-|surface-)/)
    }
    // cssVars.theme never redeclares spacing or tracking-normal
    expect(result.item.cssVars.theme).not.toHaveProperty("spacing")
    expect(result.item.cssVars.theme).not.toHaveProperty("tracking-normal")
    expect(result.item.cssVars.theme).toHaveProperty(
      "inset-shadow-specular",
      "var(--inset-shadow-specular)"
    )
    expect(result.item.cssVars.theme).toHaveProperty(
      "radius-sm",
      "var(--_ui-r-sm, calc(var(--radius) * 0.6))"
    )
    expect(result.item.cssVars.theme).toHaveProperty(
      "radius-4xl",
      "var(--_ui-r-4xl, calc(var(--radius) * 2.6))"
    )

    // Derived, shadow sentinel, and family vars live in css[":root"] / css[".dark"]
    const rootCss = result.item.css[":root"] as Record<string, string>
    const darkCss = result.item.css[".dark"] as Record<string, string>
    expect(rootCss["--themer-tier-a-radii"]).toBe("1")
    expect(rootCss["--shadow-md"]).toBe("0 0 #0000")
    expect(rootCss["--surface-tray"]).toContain("color-mix(")
    expect(rootCss["--cards-radius"]).toBe("18px")
    expect(rootCss["--buttons-font-weight"]).toBe("600")
    expect(darkCss["--shadow-opacity"]).toBe("0.35")
    expect(darkCss["--cards-bg"]).toBeDefined()

    // Never places top-level @property inside css; imports companion themer-properties.css instead
    expect(
      Object.keys(result.item.css).some((k) => k.startsWith("@property"))
    ).toBe(false)
    expect(result.item.css['@import "./themer-properties.css"']).toEqual({})
    expect(result.needsPropertiesFile).toBe(true)

    // Companion file defaults to app/themer-properties.css
    const propFile = result.item.files?.find(
      (f) => f.path === "themer-properties.css"
    )
    expect(propFile?.type).toBe("registry:file")
    expect(propFile?.target).toBe("app/themer-properties.css")
    expect(propFile?.content).toContain("@property --_ui-bg")
  })

  it("supports cssTargetDir options ('app', '', 'styles') and auto-enables Local Primitives for detached/sleeve framings", () => {
    expect(shouldDefaultIncludePrimitives(defaultThemeState)).toBe(false)
    expect(
      shouldDefaultIncludePrimitives(
        withState({ framing: { recipe: "detached" } })
      )
    ).toBe(true)
    expect(
      shouldDefaultIncludePrimitives(
        withState({ familyOverrides: { cards: { framing: "sleeve" } } })
      )
    ).toBe(true)

    const viteItem = generateRegistryItem(defaultThemeState, {
      cssTargetDir: "",
    })
    expect(viteItem.item.files?.[0]?.target).toBe("themer-properties.css")
    expect(viteItem.item.files).toHaveLength(1)

    const stylesItem = generateRegistryItem(defaultThemeState, {
      cssTargetDir: "styles",
    })
    expect(stylesItem.item.files?.[0]?.target).toBe(
      "styles/themer-properties.css"
    )

    const detachedItem = generateRegistryItem(
      withState({ framing: { recipe: "detached" } })
    )
    expect(registryItemSchema.safeParse(detachedItem.item).success).toBe(true)
    const componentFiles = (detachedItem.item.files ?? []).filter(
      (f) => f.type === "registry:component"
    )
    expect(componentFiles.map((f) => f.target)).toEqual([
      "@components/themer/card-surface.tsx",
      "@components/themer/bento-grid.tsx",
      "@components/themer/well.tsx",
    ])
    for (const file of componentFiles) {
      expect(file.content).toContain('import { cn } from "@/lib/utils"')
      expect(file.content).not.toContain("data-themer")
    }
  })
})

describe("real @shadcn/registry PostCSS idempotency & Tailwind v4 compilation", () => {
  const cases: { name: string; state: ThemeState }[] = [
    { name: "default", state: defaultThemeState },
    {
      name: "flagship classic",
      state: {
        currentMode: "light",
        presetId: "classic",
        ...resolvePreset("classic"),
      },
    },
    {
      name: "flagship luminous",
      state: {
        currentMode: "light",
        presetId: "luminous",
        ...resolvePreset("luminous"),
      },
    },
    {
      name: "customized detached with family overrides & tracking",
      state: withState({
        presetId: "editorial",
        framing: {
          recipe: "detached",
          controlShape: "pill",
          radius: "0.75rem",
        },
        finish: { profile: "machined" },
        typography: { letterSpacing: "0.02em" },
        light: { primary: "oklch(0.48 0.21 255)" },
        dark: { primary: "oklch(0.75 0.17 255)" },
        familyOverrides: {
          cards: { borderWidth: "2px", pad: "8px" },
          overlays: { blur: "16px" },
        },
      }),
    },
  ]

  for (const { name, state } of cases) {
    it(`merges 100% idempotently (Run 1 === Run 2) and passes schema validation for ${name}`, async () => {
      const generated = generateRegistryItem(state, { colorFormat: "oklch" })
      expect(registryItemSchema.safeParse(generated.item).success).toBe(true)

      const run1 = await applyRegistryItemOnce(baseGlobalsCss, generated.item)
      const run2 = await applyRegistryItemOnce(run1, generated.item)
      expect(run2).toBe(run1)

      expect(run1).toContain('@import "./themer-properties.css";')
      expect(run1).toContain(
        "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"
      )
      expect(run1).toContain("@layer themer-bridge")
      expect(run1).toContain("(forced-colors: active)")
    })
  }

  it("compiles merged globals.css + themer-properties.css cleanly with tailwindcss@4.3.5", async () => {
    const generated = generateRegistryItem(
      withState({
        framing: { recipe: "nested" },
        finish: { profile: "glazed" },
      }),
      { colorFormat: "oklch" }
    )
    const merged = await applyRegistryItemOnce(baseGlobalsCss, generated.item)
    const propFile = generated.item.files?.find(
      (f) => f.path === "themer-properties.css"
    )
    // Strip external package imports & @source directives for in-memory Tailwind v4 compile check,
    // replacing `@import "./themer-properties.css";` with the companion file's exact CSS.
    const standalone = merged
      .replace(/^@import "(?:tw-animate-css|shadcn\/tailwind\.css)";\n?/gm, "")
      .replace(/^@source .*;\n?/gm, "")
      .replace('@import "./themer-properties.css";', propFile?.content ?? "")

    const compiled = await compileTailwind(standalone, {
      loadStylesheet: async (id, base) => {
        if (id === "tailwindcss") {
          const twCss = fs.readFileSync(
            path.join(pkgDir, "node_modules/tailwindcss/index.css"),
            "utf8"
          )
          return { path: "tailwindcss/index.css", base, content: twCss }
        }
        throw new Error(`Unexpected stylesheet import: ${id}`)
      },
    })
    const built = compiled.build([
      "bg-surface-tray",
      "rounded-inner",
      "inset-shadow-specular",
      "shadow-surface",
    ])
    expect(built).toContain("--surface-tray")
    expect(built).toContain("--radius-inner")
    expect(built).toContain("--inset-shadow-specular")
    expect(built).not.toContain("inset var(--inset-shadow-specular)")
  })

  it("classifies --overlays-blur, --buttons-pad-x, and --data-cell-pad-y as non-color dimensions", () => {
    const generated = generateRegistryItem(
      withState({
        familyOverrides: {
          cards: { bg: "red" },
          overlays: { blur: "red" },
          buttons: { padX: "red" },
          data: { cellPadY: "red" },
        },
      }),
      { colorFormat: "hex" }
    )
    const rootCss = generated.item.css[":root"] as Record<string, string>
    expect(rootCss["--cards-bg"]).toBe("#ff0000")
    expect(rootCss["--overlays-blur"]).toBe("red")
    expect(rootCss["--buttons-pad-x"]).toBe("red")
    expect(rootCss["--data-cell-pad-y"]).toBe("red")
  })
})
