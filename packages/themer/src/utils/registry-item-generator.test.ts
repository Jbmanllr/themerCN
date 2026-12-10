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
import { parseImportInput } from "./parse-css"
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
  componentOverrides?: ThemeState["componentOverrides"]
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
    componentOverrides:
      patch.componentOverrides ?? defaultThemeState.componentOverrides,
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

    // meta carries Share Code v"b", fidelity, and canonical v2 htmlAttributes.
    expect(result.item.meta.shareCode.startsWith("b")).toBe(true)
    expect(result.item.meta.shareCodeCompact.startsWith("b")).toBe(true)
    expect(result.item.meta.shareCodeFidelity).toBe("extended")
    expect(result.item.meta.htmlAttributes["data-ui-framing"]).toBe(
      "e-nested h-nested f-nested"
    )
    expect(result.item.meta.htmlAttributes).not.toHaveProperty("data-ui-mode")

    // Localized [data-ui-mode] island blocks live in css alongside :root / .dark.
    const lightIsland = result.item.css['[data-ui-mode="light"]'] as Record<
      string,
      string
    >
    const darkIsland = result.item.css['[data-ui-mode="dark"]'] as Record<
      string,
      string
    >
    expect(lightIsland["color-scheme"]).toBe("light")
    expect(darkIsland["color-scheme"]).toBe("dark")
    expect(lightIsland["--primary"]).toBeDefined()
    expect(darkIsland["--primary"]).toBeDefined()

    // Companion file defaults to app/themer-properties.css
    const propFile = result.item.files?.find(
      (f) => f.path === "themer-properties.css"
    )
    expect(propFile?.type).toBe("registry:file")
    expect(propFile?.target).toBe("app/themer-properties.css")
    expect(propFile?.content).toContain("@property --_ui-bg")
  })

  it("supports cssTargetDir options ('app', '', 'styles') and auto-enables all 10 Local Primitives for asymmetric framing, non-auto App Shell, non-open Page Sections, or panel overrides (while staying false on symmetric Classic)", () => {
    expect(shouldDefaultIncludePrimitives(defaultThemeState)).toBe(false)
    // Classic symmetric nested + shell: auto -> false!
    expect(
      shouldDefaultIncludePrimitives({
        currentMode: "light",
        presetId: "classic",
        ...resolvePreset("classic"),
      })
    ).toBe(false)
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
    // Asymmetric split / asymmetric nested -> true
    expect(
      shouldDefaultIncludePrimitives(
        withState({
          framing: {
            envelope: "split",
            header: "segmented",
            footer: "integrated",
          },
        })
      )
    ).toBe(true)
    expect(
      shouldDefaultIncludePrimitives(
        withState({
          framing: {
            envelope: "nested",
            header: "integrated",
            footer: "nested",
          },
        })
      )
    ).toBe(true)
    // Non-auto App Shell -> true
    expect(
      shouldDefaultIncludePrimitives(
        withState({ framing: { shell: "floating" } })
      )
    ).toBe(true)
    // Active Tier 3 panel overrides -> true
    expect(
      shouldDefaultIncludePrimitives(
        withState({ componentOverrides: { panel: { pad: "16px" } } })
      )
    ).toBe(true)

    const viteItem = generateRegistryItem(defaultThemeState, {
      cssTargetDir: "",
    })
    expect(viteItem.item.files?.[0]?.target).toBe("themer-properties.css")
    expect(viteItem.item.files).toHaveLength(1)
    // Default theme without custom shadows omits raw --shadow-opacity / --shadow-md.
    expect(
      (viteItem.item.css[":root"] as Record<string, string>)["--shadow-opacity"]
    ).toBeUndefined()
    expect(viteItem.item.cssVars.theme).not.toHaveProperty("shadow-md")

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
    const primitiveFiles = (detachedItem.item.files ?? []).filter(
      (f) => f.type === "registry:lib" || f.type === "registry:component"
    )
    expect(
      primitiveFiles.map((f) => ({ type: f.type, target: f.target }))
    ).toEqual([
      { type: "registry:lib", target: "@lib/frame-props.ts" },
      { type: "registry:component", target: "@components/themer/section.tsx" },
      { type: "registry:component", target: "@components/themer/panel.tsx" },
      {
        type: "registry:component",
        target: "@components/themer/card-surface.tsx",
      },
      {
        type: "registry:component",
        target: "@components/themer/app-sidebar.tsx",
      },
      {
        type: "registry:component",
        target: "@components/themer/item-body.tsx",
      },
      { type: "registry:component", target: "@components/themer/grid.tsx" },
      {
        type: "registry:component",
        target: "@components/themer/grid-vertices.tsx",
      },
      { type: "registry:component", target: "@components/themer/marks.tsx" },
      { type: "registry:component", target: "@components/themer/well.tsx" },
    ])
    for (const file of primitiveFiles) {
      expect(file.content).not.toContain("data-themer")
      expect(file.content).not.toContain("!important")
      expect(file.content).not.toContain("@workspace/ui")
    }
    const sectionFile = primitiveFiles.find((f) =>
      f.path.endsWith("section.tsx")
    )
    expect(sectionFile?.content).toContain('from "@/lib/utils"')
    expect(sectionFile?.content).not.toContain('"use client"')
    const panelFile = primitiveFiles.find((f) => f.path.endsWith("panel.tsx"))
    expect(panelFile?.content).toContain('from "@/lib/frame-props"')
    expect(panelFile?.content).toContain('from "@/lib/utils"')
    const sidebarFile = primitiveFiles.find((f) =>
      f.path.endsWith("app-sidebar.tsx")
    )
    expect(sidebarFile?.content).toContain('from "@/components/ui/sidebar"')
    const gridFile = primitiveFiles.find((f) => f.path.endsWith("grid.tsx"))
    expect(gridFile?.content).toContain('from "@/lib/utils"')
    expect(gridFile?.content).toContain('from "./section"')
    expect(gridFile?.content).not.toContain('"use client"')
    const gridVerticesFile = primitiveFiles.find((f) =>
      f.path.endsWith("grid-vertices.tsx")
    )
    expect(gridVerticesFile?.content).toContain('"use client"')
    const marksFile = primitiveFiles.find((f) => f.path.endsWith("marks.tsx"))
    expect(marksFile?.content).toContain('from "@/lib/utils"')
    expect(marksFile?.content).toContain('from "./section"')
    expect(marksFile?.content).not.toContain('"use client"')
  })

  it("round-trips losslessly through parseImportInput with zero warnings and zero ignored tokens", () => {
    const complexState = withState({
      presetId: "luminous",
      framing: {
        envelope: "split",
        header: "outboard",
        footer: "detached",
        shell: "inset",
      },
      finish: { profile: "glazed" },
      typography: { darkFonts: { mono: '"Fira Code", monospace' } },
      familyOverrides: {
        cards: { bg: { light: "#fafafa" }, framing: "sleeve" },
        buttons: { bevel: "machined" },
      },
      componentOverrides: {
        panel: { pad: "20px" },
        card: { bg: { dark: "#111116" } },
      },
    })
    const generated = generateRegistryItem(complexState, {
      colorFormat: "hex",
      isCustomized: true,
    })
    const parsed = parseImportInput(generated.json)
    expect(parsed.source).toBe("registry-json")
    expect(parsed.warnings).toEqual([])
    expect(parsed.ignored).toEqual([])
    expect(parsed.framing.shell).toBe("inset")
    expect(parsed.framing.envelope).toBe("split")
    expect(parsed.framing.header).toBe("outboard")
    expect(parsed.framing.footer).toBe("detached")
    expect(parsed.typography.darkFonts?.mono).toBe('"Fira Code", monospace')
    expect(parsed.familyOverrides.cards?.framing).toBe("sleeve")
    expect(parsed.familyOverrides.cards?.bg).toEqual({ light: "#fafafa" })
    expect(parsed.familyOverrides.buttons?.bevel).toBe("machined")
    expect(parsed.componentOverrides.panel?.pad).toBe("20px")
    expect(parsed.componentOverrides.card?.bg).toEqual({ dark: "#111116" })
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
      "dark:bg-accent",
    ])
    expect(built).toContain("--surface-tray")
    expect(built).toContain("--radius-inner")
    expect(built).toContain("--inset-shadow-specular")
    expect(built).not.toContain("inset var(--inset-shadow-specular)")
    // S2-P2#6: Nested dark-in-light `@scope`-based `@custom-variant dark` compiles cleanly!
    expect(built).toContain(
      '@scope (.dark, [data-ui-mode="dark"]) to ([data-ui-mode="light"])'
    )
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

  it("emits registryDependencies ['sidebar'] when includePrimitives is true, resets one-mode extra colors, and keeps all 10 Local Primitives in normalized full-source parity with apps/web (S3-15, S3-19, S3-20, S3-22)", () => {
    // S3-15: registryDependencies emitted iff includePrimitives is true, covering every @/components/ui/* import
    const withoutPrimitives = generateRegistryItem(defaultThemeState, {
      includePrimitives: false,
    })
    expect(withoutPrimitives.item.registryDependencies).toBeUndefined()

    const withPrimitives = generateRegistryItem(defaultThemeState, {
      includePrimitives: true,
    })
    expect(registryItemSchema.safeParse(withPrimitives.item).success).toBe(true)
    expect(withPrimitives.item.registryDependencies).toEqual(["sidebar"])
    const uiDeps = new Set<string>()
    for (const file of withPrimitives.item.files ?? []) {
      for (const match of file.content.matchAll(
        /from ["']@\/components\/ui\/([a-z0-9-]+)["']/g
      )) {
        if (match[1]) uiDeps.add(match[1])
      }
    }
    for (const dep of uiDeps) {
      expect(withPrimitives.item.registryDependencies).toContain(dep)
    }

    // S3-19 & S3-20: One-mode Host extra color resets opposing mode in css & islands without prototype crashes
    const oneModeExtra = generateRegistryItem(
      withState({
        light: { brand: "#2563eb" } as Partial<ThemeState["color"]["light"]>,
      }),
      { extraColorKeys: ["brand", "constructor"], colorFormat: "hex" }
    )
    expect(oneModeExtra.item.cssVars.light.brand).toBe("#2563eb")
    expect(oneModeExtra.item.cssVars.dark.brand).toBeUndefined()
    expect(
      (oneModeExtra.item.css[".dark"] as Record<string, string>)["--brand"]
    ).toBe("initial")
    expect(
      (
        oneModeExtra.item.css['[data-ui-mode="dark"]'] as Record<string, string>
      )["--brand"]
    ).toBe("initial")
    expect(oneModeExtra.json).not.toContain("--constructor")

    // S3-22 / Neon #8: All 10 Local Primitives in local-primitives-export.ts match apps/web/components/primitives/ verbatim after import-path normalization
    const primitivesDir = path.resolve(
      pkgDir,
      "../../apps/web/components/primitives"
    )
    const expectedFiles = [
      { web: "frame-props.ts", exported: "frame-props.ts" },
      { web: "section.tsx", exported: "section.tsx" },
      { web: "panel.tsx", exported: "panel.tsx" },
      { web: "card-surface.tsx", exported: "card-surface.tsx" },
      { web: "app-sidebar.tsx", exported: "app-sidebar.tsx" },
      { web: "item-body.tsx", exported: "item-body.tsx" },
      { web: "grid.tsx", exported: "grid.tsx" },
      { web: "grid-vertices.tsx", exported: "grid-vertices.tsx" },
      { web: "marks.tsx", exported: "marks.tsx" },
      { web: "well.tsx", exported: "well.tsx" },
    ] as const
    const exportedMap = new Map(
      (withPrimitives.item.files ?? []).map((f) => [
        path.basename(f.path),
        f.content,
      ])
    )
    for (const { web, exported } of expectedFiles) {
      const normalizedWeb = fs
        .readFileSync(path.join(primitivesDir, web), "utf8")
        .replaceAll("@workspace/ui/lib/utils", "@/lib/utils")
        .replaceAll("@workspace/ui/components/", "@/components/ui/")
        .replaceAll("./frame-props", "@/lib/frame-props")
      expect(exportedMap.get(exported), `parity mismatch for ${web}`).toBe(
        normalizedWeb
      )
    }
  })

  it("emits non-cyclic prefers-contrast: more --border-width and dark mode-bound tokens for dark Theme Islands (P3, P4)", () => {
    const theme = withState({
      familyOverrides: {
        cards: { bg: "color-mix(in oklab, var(--card) 90%, var(--primary))" },
      },
    })
    const { item } = generateRegistryItem(theme)

    const contrastMore = item.css["@media (prefers-contrast: more)"] as Record<
      string,
      Record<string, string>
    >
    expect(
      contrastMore[
        ':root, .dark, [data-ui-mode="light"], [data-ui-mode="dark"]'
      ]?.["--border-width"]
    ).toBe("max(1.5px, var(--ui-border-width-base, 1px))")

    for (const darkKey of [".dark", '[data-ui-mode="dark"]'] as const) {
      const darkBlock = item.css[darkKey] as Record<string, string>
      expect(darkBlock["--surface-floating"]).toBe("var(--popover)")
      expect(darkBlock["--border-subtle"]).toBeTruthy()
      expect(darkBlock["--ui-surface-current"]).toBe("var(--background)")
      expect(darkBlock["--ui-state-hover"]).toBeTruthy()
      expect(darkBlock["--ui-state-active"]).toBeTruthy()
      expect(darkBlock["--cards-bg"]).toBe(
        "color-mix(in oklab, var(--card) 90%, var(--primary))"
      )
    }

    // BR-3: Registry CSS includes `--themer-static-bridge: 1` inside `@layer themer-bridge`
    // so registry-installed Hosts mounting `<Themer>` skip redundant runtime bridge injection.
    const bridgeLayer = item.css["@layer themer-bridge"] as Record<
      string,
      Record<string, string>
    >
    expect(bridgeLayer[":root"]?.["--themer-static-bridge"]).toBe("1")
  })
})
