import { importLayers } from "@workspace/eslint-config/base"
import { config } from "@workspace/eslint-config/react-internal"

const NO_MODULE_SUBSCRIBE_MESSAGE =
  'No module-level .subscribe() calls: package declares "sideEffects": false and stores must not subscribe at import time (ARCHITECTURE.md).'

const noModuleSubscribe = [
  {
    selector:
      'Program > ExpressionStatement CallExpression[callee.property.name="subscribe"]',
    message: NO_MODULE_SUBSCRIBE_MESSAGE,
  },
  {
    selector:
      'Program > VariableDeclaration > VariableDeclarator > CallExpression[callee.property.name="subscribe"]',
    message: NO_MODULE_SUBSCRIBE_MESSAGE,
  },
  {
    selector:
      'Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator > CallExpression[callee.property.name="subscribe"]',
    message: NO_MODULE_SUBSCRIBE_MESSAGE,
  },
]

const WIDGET_ROLE_PATTERN =
  "/^(radiogroup|radio|tablist|tab|tabpanel|listbox|option|toolbar|menu|menubar|menuitem|dialog|alertdialog|tooltip|switch|slider|checkbox|spinbutton)$/"

const HAND_ROLLED_ROLE_MESSAGE =
  "Avoid hand-rolled ARIA widget roles; use the matching @workspace/ui primitive (RadioGroup, ToggleGroup, Tabs, Select, DropdownMenu, Dialog, etc.)."

const DIALOG_MAX_W_PATTERN =
  "/(?:^|\\s)max-w-(?!(?:none|full|screen|\\[\\S*(?:calc|vw|%|min\\()))/"

const DIALOG_MAX_W_MESSAGE =
  "Prefix max-w-* on DialogContent/AlertDialogContent with a breakpoint (e.g. sm:max-w-lg) so it does not override the stock mobile max-w-[calc(100%-2rem)] limit."

const POSITIONER_INVARIANT_MESSAGE =
  "Do not set collisionBoundary, positionMethod, or container on popup Content/Positioner elements: popups inherit viewport positioning and [data-themer-portals] via PortalContainerContext (ARCHITECTURE.md)."

const positionerGuardrails = [
  {
    selector:
      "JSXOpeningElement[name.name=/(?:Content|Positioner)$/] > JSXAttribute[name.name=/^(collisionBoundary|positionMethod|container)$/]",
    message: POSITIONER_INVARIANT_MESSAGE,
  },
]

const shadcnGuardrails = [
  {
    selector: `JSXAttribute[name.name="role"][value.type="Literal"][value.value=${WIDGET_ROLE_PATTERN}]`,
    message: HAND_ROLLED_ROLE_MESSAGE,
  },
  {
    selector: `JSXAttribute[name.name="role"][value.type="JSXExpressionContainer"][value.expression.type="Literal"][value.expression.value=${WIDGET_ROLE_PATTERN}]`,
    message: HAND_ROLLED_ROLE_MESSAGE,
  },
  {
    selector: `JSXOpeningElement[name.name=/^(DialogContent|AlertDialogContent)$/] > JSXAttribute[name.name="className"] Literal[value=${DIALOG_MAX_W_PATTERN}]`,
    message: DIALOG_MAX_W_MESSAGE,
  },
  {
    selector: `JSXOpeningElement[name.name=/^(DialogContent|AlertDialogContent)$/] > JSXAttribute[name.name="className"] TemplateElement[value.raw=${DIALOG_MAX_W_PATTERN}]`,
    message: DIALOG_MAX_W_MESSAGE,
  },
]

/** @type {import("eslint").Linter.Config} */
export default [
  ...config,
  // The import layers of src/ (ARCHITECTURE.md, "File Structure"): imports
  // point down, and only the Next Adapter reaches an entry (the head script).
  ...importLayers({
    root: "src/",
    entries: ["index", "loader", "head-script"],
    layers: {
      types: [],
      config: ["types"],
      utils: ["config", "types"],
      selectors: ["config", "types", "utils"],
      stores: ["config", "selectors", "types", "utils"],
      hooks: ["config", "selectors", "stores", "types", "utils"],
      api: ["types", "utils"],
      components: ["config", "hooks", "selectors", "stores", "types", "utils"],
      next: ["api", "config", "hooks", "head-script"],
    },
  }),
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}", "**/*.test-helper.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error", ...noModuleSubscribe],
    },
  },
  {
    // Mechanical shadcn-guardrails checks on Themer UI components (vendored
    // preview examples are exempt). Includes noModuleSubscribe so flat config
    // rule replacement does not drop it on non-example TSX files.
    files: ["src/**/*.tsx"],
    ignores: [
      "**/*.test.tsx",
      "**/*.test-helper.tsx",
      "src/components/preview/examples/**",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...noModuleSubscribe,
        ...shadcnGuardrails,
        ...positionerGuardrails,
      ],
    },
  },
  {
    // release.yml runs this script directly, never through a turbo task, so
    // no turbo.json can declare the variable it reads.
    files: ["scripts/publish-packed.mjs"],
    rules: {
      "turbo/no-undeclared-env-vars": ["error", { allowList: ["^PACK_DIR$"] }],
    },
  },
  {
    // The Host's bundler replaces NODE_ENV when it builds the Host app; no
    // turbo task of this package reads it.
    files: ["src/utils/is-production.ts"],
    rules: {
      "turbo/no-undeclared-env-vars": ["error", { allowList: ["^NODE_ENV$"] }],
    },
  },
]
