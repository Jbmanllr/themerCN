import { importLayers } from "@workspace/eslint-config/base"
import { config } from "@workspace/eslint-config/react-internal"
import { shadcnLint } from "@workspace/eslint-config/shadcn"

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
  {
    selector:
      "JSXOpeningElement[name.property.name=/(?:Content|Positioner)$/] > JSXAttribute[name.name=/^(collisionBoundary|positionMethod|container)$/]",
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
  ...shadcnLint({
    // Vendored shadcn example pages stay as upstream wrote them.
    ignores: ["src/components/preview/examples/**"],
    settings: {
      css: "src/styles/themer.css",
    },
    restyleContracts: [
      // Compact/code editor inputs (CSS import, shortcut recorder, sliders, URL bar)
      // need monospace or compact text sizing on stock @workspace/ui Input/Textarea.
      { pattern: "^(Input|Textarea)$", allow: ["layout", "typography"] },
      // Collapsible section trigger/content add Base UI height animation and focus underline.
      {
        pattern: "^CollapsibleTrigger$",
        allow: ["layout", "spacing", "outline-none", "underline"],
      },
      {
        pattern: "^CollapsibleContent$",
        allow: ["layout", "spacing", "motion"],
      },
      // Workspace preview split-pane handle.
      {
        pattern: "^ResizableHandle$",
        allow: ["layout", "shape", "color", "motion"],
      },
      // Disable SidebarProvider slide animation on initial mount.
      {
        pattern: "^SidebarProvider$",
        allow: [
          "layout",
          "[&_[data-slot=sidebar-container]]:transition-none",
          "[&_[data-slot=sidebar-gap]]:transition-none",
        ],
      },
    ],
    allowArbitraryValues: [
      // Official Tailwind CSS brand mark color on TailwindIcon.
      "text-[#38bdf8]",
      // No Tailwind scale token exists for height-only transition or dynamic
      // drawer/safe-area CSS calc() expressions.
      "transition-[height]",
      "pb-[max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))]",
      "pb-[calc(1rem+env(safe-area-inset-bottom,0px))]",
    ],
    // Host-configurable zIndex layer (config.zIndex) is asserted on .style.zIndex.
    allowInlineStyles: ["z-index"],
  }),
  {
    // Compact uppercase 11px label on the pixel-baselined Sidebar Sync Toggle.
    files: ["src/components/editor/color-controls.tsx"],
    rules: {
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            { pattern: "^Toggle$", allow: ["layout", "spacing", "typography"] },
          ],
        },
      ],
    },
  },
  {
    // ColorPicker's unit test asserts swatch.style.backgroundColor directly, and
    // its compact square-cornered Input matches the pixel-baselined colour row.
    files: ["src/components/editor/color-picker.tsx"],
    rules: {
      "shadcn/no-inline-styles": ["error", { allow: ["background-color"] }],
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            { pattern: "^Label$", allow: ["layout", "typography"] },
            { pattern: "^Input$", allow: ["layout", "typography", "rounded"] },
          ],
        },
      ],
    },
  },
  {
    // Square-cornered Tailwind palette swatch trigger button (pixel-baselined).
    files: ["src/components/editor/color-selector-popover.tsx"],
    rules: {
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout", "spacing"],
          contracts: [{ pattern: "^Button$", allow: ["layout", "rounded"] }],
        },
      ],
    },
  },
  {
    // Dual-colour swatch tiles rendered as ToggleGroup items for HSL presets.
    files: ["src/components/editor/hsl-adjustments.tsx"],
    rules: {
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            {
              pattern: "^ToggleGroup$",
              allow: ["layout", "spacing", "rounded-none", "motion"],
            },
            {
              pattern: "^ToggleGroupItem$",
              allow: [
                "layout",
                "spacing",
                "shape",
                "color",
                "effects",
                "motion",
              ],
            },
          ],
        },
      ],
    },
  },
  {
    // Floating glass-pill FAB for opening the Themer.
    files: ["src/components/themer-trigger.tsx"],
    rules: {
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            {
              pattern: "^ActionButton$",
              allow: [
                "layout",
                "rounded-full",
                "shadow-lg",
                "bg-background/80",
                "backdrop-blur-sm",
                "transition-transform",
              ],
            },
          ],
        },
      ],
    },
  },
  {
    // Live preview URL bar Input sits on a muted toolbar, so it sets bg-background.
    files: ["src/components/preview/live-preview.tsx"],
    rules: {
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            {
              pattern: "^Input$",
              allow: ["layout", "typography", "bg-background"],
            },
            { pattern: "^ToggleGroup$", allow: ["layout", "spacing"] },
            {
              pattern: "^ResizableHandle$",
              allow: ["layout", "shape", "color", "motion"],
            },
          ],
        },
      ],
    },
  },
  {
    // [data-themer-host] is the lower boundary of the Themer's @scope, so
    // scoped Tailwind utilities cannot style it; display: contents must stay inline.
    // Fullscreen Tabs backdrop and pill TabsList are pixel-baselined in Workspace.
    files: ["src/components/preview/preview-tabs.tsx"],
    rules: {
      "shadcn/no-inline-styles": ["error", { allow: ["display"] }],
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            { pattern: "^Tabs$", allow: ["layout", "bg-background"] },
            {
              pattern: "^TabsList$",
              allow: [
                "layout",
                "spacing",
                "rounded-full",
                "bg-background",
                "text-muted-foreground",
              ],
            },
          ],
        },
      ],
    },
  },
  {
    // Dedicated pill-tab wrapper around stock @workspace/ui TabsTrigger.
    files: ["src/components/preview/theme-preview/tabs-trigger-pill.tsx"],
    rules: {
      "shadcn/no-restyle": "off",
    },
  },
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
