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
  {
    // Section 01 "Utility & Token Escape Hatches" proof card intentionally
    // demonstrates inline CSS custom-property overrides (Lane 1) and native
    // Tailwind v4 utility overrides on stock <Card> (Lane 3).
    files: ["components/playground/escape-hatches-card.tsx"],
    rules: {
      "shadcn/no-inline-styles": [
        "error",
        { allow: ["--card-radius", "--button-bg", "--button-fg"] },
      ],
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            {
              pattern: "^Card$",
              allow: [
                "layout",
                "spacing",
                "md:shadow-xl",
                "rounded-t-none",
                "border-b-2",
              ],
            },
          ],
        },
      ],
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
