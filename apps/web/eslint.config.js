import { importLayers } from "@workspace/eslint-config/base"
import { nextJsConfig } from "@workspace/eslint-config/next-js"
import { shadcnLint } from "@workspace/eslint-config/shadcn"

/** @type {import("eslint").Linter.Config} */
export default [
  ...nextJsConfig,
  ...shadcnLint({
    settings: {
      // navigationMenuTriggerStyle is shadcn's exported cva helper for links
      // styled as NavigationMenuTrigger in the design-system showcase.
      mergeFunctions: ["navigationMenuTriggerStyle"],
    },
  }),
  {
    // React 19 hoisted <style href="design-system-mode-scope"> injects
    // Nightjar's light/dark CSS variable overrides for specimen halves.
    files: ["app/design-system/layout.tsx"],
    rules: {
      "shadcn/no-inline-styles": "off",
    },
  },
  // The Playground's import layers: routes over components over lib.
  ...importLayers({
    root: "",
    alias: "@",
    layers: {
      lib: [],
      components: ["lib"],
      app: ["components", "lib"],
    },
  }),
  {
    ignores: ["playwright-report/**", "test-results/**"],
  },
]
