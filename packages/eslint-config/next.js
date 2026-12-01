import { globalIgnores } from "eslint/config"
import pluginNext from "@next/eslint-plugin-next"

import { scoped } from "./base.js"
import { config as reactInternalConfig } from "./react-internal.js"

/**
 * A custom ESLint configuration for libraries that use Next.js.
 * Composes `react-internal` (browser/serviceworker globals + React Hooks)
 * and layers Next.js ignores and rules on top.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export const nextJsConfig = [
  ...reactInternalConfig,
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  ...scoped([
    {
      plugins: {
        "@next/next": pluginNext,
      },
      rules: {
        ...pluginNext.configs.recommended.rules,
        ...pluginNext.configs["core-web-vitals"].rules,
      },
    },
  ]),
]
