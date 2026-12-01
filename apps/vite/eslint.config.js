import { config } from "@workspace/eslint-config/react-internal"
import { shadcnLint } from "@workspace/eslint-config/shadcn"

/** @type {import("eslint").Linter.Config} */
export default [
  ...config,
  ...shadcnLint(),
  { ignores: ["dist-e2e/**", "playwright-report/**", "test-results/**"] },
]
