import js from "@eslint/js"
import eslintConfigPrettier from "eslint-config-prettier"
import turboPlugin from "eslint-plugin-turbo"
import globals from "globals"
import tseslint from "typescript-eslint"

/** Every source file ESLint checks: JS and TS, with or without JSX. */
export const sourceFiles = ["**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}"]

/**
 * Gives every config block that has no `files` of its own an explicit
 * `files`. Without one, ESLint only lints .js/.mjs/.cjs, so TS and TSX
 * would silently go unchecked. Blocks already scoped (typescript-eslint's
 * TS-only overrides, for one) keep their own `files`.
 *
 * @param {import("eslint").Linter.Config[]} configs
 * @param {string[]} files
 * @returns {import("eslint").Linter.Config[]}
 */
export const scoped = (configs, files = sourceFiles) =>
  configs.map((block) => ({ ...block, files: block.files ?? files }))

const importLayersPlugin = {
  rules: {
    "no-restricted-dynamic-import": {
      meta: {
        type: "problem",
        schema: [
          {
            type: "object",
            properties: {
              regex: { type: "string" },
              message: { type: "string" },
            },
            required: ["regex", "message"],
            additionalProperties: false,
          },
        ],
      },
      create(context) {
        const option = context.options[0]
        if (!option) return {}
        const pattern = new RegExp(option.regex)
        return {
          ImportExpression(node) {
            const { source } = node
            let specifier
            if (source.type === "Literal" && typeof source.value === "string") {
              specifier = source.value
            } else if (
              source.type === "TemplateLiteral" &&
              source.expressions.length === 0 &&
              source.quasis.length === 1
            ) {
              specifier = source.quasis[0]?.value.cooked ?? undefined
            }
            if (specifier !== undefined && pattern.test(specifier)) {
              context.report({ node: source, message: option.message })
            }
          },
        }
      },
    },
  },
}

/**
 * Config blocks that keep a source tree's import layers
 * (docs/adr/0003-import-layers.md): a file under a layer directory may
 * import, among the layers and entries, only the ones listed for its layer.
 * Imports are matched by specifier (`../<name>/…`, or `<alias>/<name>/…`),
 * not resolved; test files are exempt, since a test may mount any layer.
 *
 * @param {object} options
 * @param {string} options.root Directory holding the layer directories,
 *   relative to the ESLint config, with a trailing slash (`"src/"`, `""`).
 * @param {Record<string, string[]>} options.layers Each layer directory and
 *   the layers and entries it may import.
 * @param {string[]} [options.entries] Entry modules beside the layer
 *   directories (`"index"`): import targets no layer reaches unless listed.
 * @param {string} [options.alias] Path alias of `root` (`"@"`).
 * @returns {import("eslint").Linter.Config[]}
 */
export const importLayers = ({ root, layers, entries = [], alias }) =>
  Object.entries(layers).flatMap(([layer, allowed]) => {
    const forbidden = [...Object.keys(layers), ...entries].filter(
      (name) => name !== layer && !allowed.includes(name)
    )
    if (forbidden.length === 0) return []
    const prefix = alias ? `((\\.\\./)+|${alias}/)` : "(\\.\\./)+"
    const regex = `^${prefix}(${forbidden.join("|")})(/|$)`
    const message = `${root}${layer} imports only ${
      allowed.join(", ") || "its own modules"
    } (docs/adr/0003-import-layers.md).`
    return {
      files: [`${root}${layer}/**/*.{ts,tsx}`],
      ignores: ["**/*.test.{ts,tsx}", "**/*.test-helper.{ts,tsx}"],
      plugins: { "import-layers": importLayersPlugin },
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [{ regex, message }],
          },
        ],
        "import-layers/no-restricted-dynamic-import": [
          "error",
          { regex, message },
        ],
      },
    }
  })

/**
 * A shared ESLint configuration for the repository.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export const config = [
  { ignores: ["dist/**"] },
  ...scoped([
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      plugins: {
        turbo: turboPlugin,
      },
      rules: {
        "turbo/no-undeclared-env-vars": "error",
      },
    },
    eslintConfigPrettier,
  ]),
  {
    // Workspace build, packaging and verification scripts run in Node.
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
]
