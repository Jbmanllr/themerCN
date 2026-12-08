import { importLayers } from "@workspace/eslint-config/base"
import { nextJsConfig } from "@workspace/eslint-config/next-js"
import { shadcnLint } from "@workspace/eslint-config/shadcn"

/** @type {import("eslint").Linter.Config} */
export default [
  ...nextJsConfig,
  ...shadcnLint({
    settings: {
      // navigationMenuTriggerStyle is shadcn's exported cva helper for links
      // styled as NavigationMenuTrigger in the Playground showcase.
      mergeFunctions: ["navigationMenuTriggerStyle"],
    },
  }),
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
    files: [
      "app/**/*.{ts,tsx}",
      "components/**/*.{ts,tsx}",
      "lib/**/*.{ts,tsx}",
    ],
    ignores: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}", "e2e/**"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "error",
    },
  },
  {
    ignores: ["playwright-report/**", "test-results/**"],
  },
]
