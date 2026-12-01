import { plugin as shadcnPlugin } from "@shadcn/lint"

import { sourceFiles } from "./base.js"

/**
 * Shared `shadcn/no-restyle` contracts for consumers of the read-only stock
 * `@workspace/ui` (Base UI Luma) primitives.
 *
 * Containers whose internal padding or gap belong to the caller allow
 * `spacing`; text and table slots whose typography belongs to the caller allow
 * `typography`; structural header/footer/group dividers allow `border-t` /
 * `border-b`. Interactive controls (`Button`, `Input`, `SelectTrigger`,
 * `Badge`, `Switch`, `Checkbox`, etc.) stay on `allow: ["layout"]`.
 */
const sharedRestyleContracts = [
  {
    pattern:
      "^(Card|Dialog|Drawer|Popover|Collapsible|Message|MessageScroller|Item|Field|Radio|Command|Sidebar|Tabs|Toggle|ToggleGroup)(Content|Header|Footer|Group|List|Item|Trigger|Empty|Input)?$|^Empty$",
    allow: ["layout", "spacing"],
  },
  {
    pattern: "^(Dialog|Drawer|Sidebar)(Header|Footer|Group)$",
    allow: ["layout", "spacing", "border-t", "border-b"],
  },
  {
    pattern:
      "^(CardTitle|DialogTitle|TableCell|Label|FieldError|ItemDescription)$",
    allow: ["layout", "spacing", "typography"],
  },
]

const defaultIgnores = [
  "**/*.test.{ts,tsx}",
  "**/*.spec.{ts,tsx}",
  "**/*.test-helper.{ts,tsx}",
  "e2e/**",
]

/**
 * Shared `@shadcn/lint` flat-config blocks for workspaces that consume
 * `@workspace/ui`. Enforces all six `@shadcn/lint` rules as errors:
 * `no-restyle`, `no-raw-colors`, `no-arbitrary-values`, `no-inline-styles`,
 * `no-unknown-classes`, and `require-static-classes`.
 *
 * @param {object} [options]
 * @param {string[]} [options.ignores] Additional glob patterns to exempt
 *   (e.g. vendored shadcn example pages).
 * @param {Array<Record<string, unknown>>} [options.restyleContracts] Extra
 *   `shadcn/no-restyle` contracts appended after the shared contracts.
 * @param {string[]} [options.allowArbitraryValues] Extra entries added to
 *   `shadcn/no-arbitrary-values` `allow` (on top of `"layout"`).
 * @param {string[]} [options.allowInlineStyles] CSS property patterns added to
 *   `shadcn/no-inline-styles` `allow`.
 * @param {Record<string, unknown>} [options.settings] Extra `settings.shadcn`
 *   entries merged on top of `{ ui: "@workspace/ui/components" }`.
 * @returns {import("eslint").Linter.Config[]}
 */
export const shadcnLint = ({
  ignores = [],
  restyleContracts = [],
  allowArbitraryValues = [],
  allowInlineStyles = [],
  settings = {},
} = {}) => [
  {
    files: sourceFiles,
    ignores: [...defaultIgnores, ...ignores],
    plugins: {
      shadcn: shadcnPlugin,
    },
    settings: {
      shadcn: {
        ui: "@workspace/ui/components",
        ...settings,
      },
    },
    rules: {
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [...sharedRestyleContracts, ...restyleContracts],
        },
      ],
      "shadcn/no-raw-colors": "error",
      "shadcn/no-arbitrary-values": [
        "error",
        { allow: ["layout", ...allowArbitraryValues] },
      ],
      "shadcn/no-inline-styles":
        allowInlineStyles.length > 0
          ? ["error", { allow: allowInlineStyles }]
          : "error",
      "shadcn/no-unknown-classes": "error",
      "shadcn/require-static-classes": "error",
    },
  },
]
