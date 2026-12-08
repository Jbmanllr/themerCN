# Architecture

How `themercn` works inside, for contributors. How a Host app uses it is the
[README](README.md); the words (Themer, Theme, Preset, Host app, Adapter,
Themer UI, Preview) are defined in the repository's
[GLOSSARY.md](../../GLOSSARY.md), with Themer layout, Workspace, Overlay, Push
and Toolbar. This file is not published: `files` in
`package.json` ships only `dist/`, the README, the licences and the changelog.

Origin: adapted from [tweakcn](https://github.com/jnsahaj/tweakcn) @
`a3b47b37` (Apache-2.0; see [NOTICE](NOTICE)). Ported files open with
`Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.`
Most files open with a header comment that states their contract; this page
links them together.

## Section Map

| Section                                                                                                           | Covers                                                                                            | Lines   |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------- |
| [Package shape](#package-shape)                                                                                   | Five public entries, four tsdown configs, `sideEffects: false`, `check:package`                   | 47–114  |
| [Mounting](#mounting)                                                                                             | Mount tree from `<ThemerLoader>` through `ThemerScope` portal                                     | 115–133 |
| [Core Entry Points](#core-entry-points)                                                                           | `loader`, `themer`, `color-mode`, `themer-provider`, `themer-root`, `themer-ui`, `themer-trigger` | 134–145 |
| [Themer layouts](#themer-layouts)                                                                                 | Registry, shared sidebar, popups, actions, Workspace/Overlay/Push/Toolbar, Host page inspector    | 146–230 |
| [Decision: a usable collapsed rail, and instant collapse](#decision-a-usable-collapsed-rail-and-instant-collapse) | Rail icon popups and instant sidebar/Push collapse rationale                                      | 231–264 |
| [Runtime CSS and `@scope`](#runtime-css-and-scope)                                                                | Tailwind v4 `@scope` isolation, `build-css.mjs`, `themerTheme`, runtime CSS Bridge                | 265–333 |
| [Popup layering](#popup-layering)                                                                                 | `PortalContainerContext`, `[data-themer-portals]`, Positioner invariant                           | 334–365 |
| [Colour mode](#colour-mode)                                                                                       | Controlled vs uncontrolled `.dark` ownership, shared `<html>` observer, View Transitions          | 366–418 |
| [Persistence and the head script](#persistence-and-the-head-script)                                               | `skipHydration`, namespaces, versioned validation, pre-paint `<ThemerHeadScript>`                 | 419–513 |
| [State Management](#state-management)                                                                             | Zustand stores overview (two persisted, one transient)                                            | 514–517 |
| [EditorStore](#editorstore)                                                                                       | `themeState`, Design Axes, Layer 3 & Family Overrides, checkpoint, history, `isOnPreset`          | 518–597 |
| [Preset registry](#preset-registry)                                                                               | 50 built-in Presets, Host overrides, `getPresetGroups`, single `resolvePreset` rule               | 598–601 |
| [PreferencesStore](#preferencesstore)                                                                             | Persisted user preferences (`<ns>:preferences`)                                                   | 602–616 |
| [ThemerUIStore](#themeruistore)                                                                                   | Transient open/panel/drawer/dialog/simulator/focus state and `close()`                            | 617–644 |
| [Data Flow](#data-flow)                                                                                           | Runtime apply, export/import, and font catalog pipelines                                          | 645–646 |
| [Applying a theme](#applying-a-theme)                                                                             | `startThemedDocument`, shadows, CSS Bridge, `derive-surface`, diffed writes, memos                | 647–707 |
| [Export and import](#export-and-import)                                                                           | `globals.css`, `layout.tsx`, `registry-item.json`, DTCG 2025.10, Share Codes, 3-stage importer    | 708–746 |
| [Font Catalog Flow](#font-catalog-flow)                                                                           | `useFontSearch`, `createFontCatalog`, link registry, font picker scroll ownership                 | 747–811 |
| [Preview System](#preview-system)                                                                                 | Built-in + Host preview tabs, `LivePreview`, `InspectorOverlay`, fullscreen sync                  | 812–831 |
| [Color System](#color-system)                                                                                     | 32 shadcn colour tokens + Host extra colours, `culori` conversion                                 | 832–839 |
| [HSL Adjustments](#hsl-adjustments)                                                                               | Checkpoint-based hue/saturation/lightness transforms and presets                                  | 840–847 |
| [Guardrails, Contrast & Simulators](#guardrails-contrast--simulators)                                             | WCAG 2.2, SC 1.4.11, APCA, physics checks, Harmonize, OS simulators                               | 848–866 |
| [Keyboard Shortcuts](#keyboard-shortcuts)                                                                         | `SHORTCUTS`, `useKeyboardShortcut`, role bindings, `Esc` precedence                               | 867–892 |
| [Console messages](#console-messages)                                                                             | `[themercn]` prefix, dev-only once warnings, unparseable CSS colour warnings                      | 893–905 |
| [Testing](#testing)                                                                                               | Vitest, happy-dom, TSDoc/README recipe checks, app Playwright suites                              | 906–923 |
| [File Structure](#file-structure)                                                                                 | `packages/themer/` directory layout and ADR 0003 import layers                                    | 924–954 |

## Package shape

Five public entries, built by four tsdown configs
([tsdown.config.ts](tsdown.config.ts)). Rolldown splits a module that two
entries of one config both import into a shared chunk, so entries that must
stay single files with no Themer code get configs of their own:

| Config       | Entries          | Directive                                                  | Import allow-list (`onlyImport`) |
| ------------ | ---------------- | ---------------------------------------------------------- | -------------------------------- |
| `core`       | `index`          | `'use client'` added by `outputOptions.intro` on the entry | the dependencies, React          |
| `adapters`   | `loader`, `next` | kept from the source (`"use client"` on each entry module) | `react`                          |
| `headScript` | `head-script`    | none                                                       | none                             |
| `nextServer` | `next/server`    | none                                                       | none                             |

`core` cleans `dist` before a build. The `dev` script passes `--no-clean`:
in watch mode tsdown would delete the previous build's files at the start of
every rebuild, and the apps' dev servers would briefly fail to resolve
`themercn`.

This differs from the two-config plan of Jbmanllr/themerCN#15 and
Jbmanllr/themerCN#20 (a client config giving every entry `'use client'`
through `outputOptions.intro`, and a server config with no directive):

- **Split by chunk sharing, not by directive.** In one client config, a module
  the core and `loader` or `next` both reach would become a chunk those
  entries import. `head-script` sits apart from `next`, which imports it, so
  `next` inlines the script instead of importing `dist/head-script.js`.
  `next/server`'s lazy catalog code shares `utils/font-names.ts` with the
  head script and the font data with the core, so it sits apart from both.
- **`loader` and `next` share one config** because they share no module:
  `loader` imports only types from the package, `next` only the head script
  and `useHydrated`. `check-entries` (below) fails if a later change makes
  them share a chunk.
- **The intro is only on the core.** Rolldown keeps a top-level directive on
  an entry module, so `loader` and `next` keep their source `"use client"`;
  the core's entry (`src/index.ts`) has none, so its config adds one.
  Rolldown drops the per-file directives inside the core (kept in the source
  for tests and editors); every config silences that warning.

What each entry ships:

| Subpath                | Source                                   | Output                                              | Reaches Themer code?                   |
| ---------------------- | ---------------------------------------- | --------------------------------------------------- | -------------------------------------- |
| `themercn`             | [src/index.ts](src/index.ts)             | `dist/index.js` + lazy chunks, `'use client'` intro | Yes (it is the Themer)                 |
| `themercn/loader`      | [src/loader.tsx](src/loader.tsx)         | `dist/loader.js`, `'use client'`                    | No: types only                         |
| `themercn/head-script` | [src/head-script.ts](src/head-script.ts) | `dist/head-script.js`, no directive, no imports     | No                                     |
| `themercn/next`        | [src/next/index.tsx](src/next/index.tsx) | `dist/next.js`, `'use client'`                      | No: React and the head-script string   |
| `themercn/next/server` | [src/next/server.ts](src/next/server.ts) | `dist/next/server.js` + the lazy catalog chunk      | Only the font catalog, after `enabled` |

- `@workspace/ui` (the repo's shadcn components) is bundled into `dist`;
  nothing from `node_modules` is (`deps.onlyBundle: []`), and each config has
  an import allow-list (`onlyImport`). The core's list leaves out `next`, so
  the Themer runs in any React app. `next` is an optional peer.
- `"sideEffects": false`: no module runs anything on import beyond
  creating its stores and constants (the ThemerUIStore's close actions clear
  the colour focus, so no store subscribes to another at import). The CSS
  is injected on mount (`useThemerStyle`); the package ships no CSS file.
- `check:package` runs after `build`: `publint --strict`, `attw` (ESM only),
  [scripts/check-pack.mjs](scripts/check-pack.mjs) (the tarball's file
  allow-list, required files, `'use client'` only on client entries, LICENSE
  equal to the root one, CHANGELOG once released) and
  [scripts/check-entries.mjs](scripts/check-entries.mjs) (`loader`,
  `head-script` and `next` are single files with allowed imports and under a
  byte budget).
- The head script imports only the pure family-name helpers
  (`utils/font-names.ts`), so it carries neither the bundled 130-family list
  (`FALLBACK_FONTS`, `utils/font-catalog-data.ts`) nor the link registry.

## Mounting

```
Host tree                         <ThemerLoader {...props} />   (themercn/loader)
                                     │ after hydration, top window only: import("themercn")
                                     ▼
                                  <Themer>                       components/themer.tsx
                                     │ null on the server, during hydration, in an iframe
                                     ▼
                                  ThemerApp: hydrateThemerStores(ns, mode) in a layout effect, useThemerStyle()
                                  QueryClientProvider (its own client)
                                  └─ ColorModeProvider (colorMode / onColorModeChange), keyed by ns
                                     └─ ThemerProvider (config: presets, shortcut, …)
                                        └─ ThemerRoot ── portal to <body> ──► ThemerScope [data-themer]
                                                                               ├─ ThemerTrigger
                                                                               ├─ ThemerUI ─► the layout in force, or the mobile drawer
                                                                               └─ [data-themer-portals]
```

### Core Entry Points

| Module                                                            | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [loader.tsx](src/loader.tsx)                                      | `createThemerLoader(load \| null)`: a component that loads the Themer once in an effect after hydration and renders it beside the Host tree. Never loads inside a frame (the same `window.self !== window.top` test as `<Themer>`, which works across origins), so a Live frame navigation imports no Themer chunk. Never `lazy()` + Suspense (server rendering streamed the page twice); never around the Host tree (the page would remount when the Themer arrives). A rejected load logs one `[themercn]` console error and renders nothing; there is no retry.                                       |
| [themer.tsx](src/components/themer.tsx)                           | `<Themer>`: flat props, no children. Skips the server, hydration and frames (`window.self !== window.top`: the Live preview frames the Host page, whose own Themer must not stack). Hydrates the stores, injects the CSS, owns a QueryClient separate from the Host's.                                                                                                                                                                                                                                                                                                                                   |
| [color-mode.tsx](src/components/color-mode.tsx)                   | Who owns light/dark (see [Colour mode](#colour-mode)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| [themer-provider.tsx](src/components/themer-provider.tsx)         | Registers Host Presets and extra colours during render, applies the Theme to `<html>`, binds the shortcuts, removes everything when the override goes off or it unmounts.                                                                                                                                                                                                                                                                                                                                                                                                                                |
| [themer-root.tsx](src/components/themer-root.tsx)                 | Portals the trigger and the Themer UI into `ThemerScope` on `<body>`; the mobile scroll lock (engaged when `mobileDrawerModal` is on, via [utils/inline-style.ts](src/utils/inline-style.ts)), and the Lenis pause ([hooks/use-lenis-pause.ts](src/hooks/use-lenis-pause.ts)) while the open Themer UI hides the page (modal mobile drawer, or a desktop layout with `coversPage`).                                                                                                                                                                                                                      |
| [themer-ui/themer-ui.tsx](src/components/themer-ui/themer-ui.tsx) | The Themer UI: on desktop the component of the [Themer layout](#themer-layouts) in force (`LAYOUT_COMPONENTS`); below the effective `mobileBreakpoint` (default `md` / 768 px; sidebar layouts enforce a 768 px floor via `THEMER_LAYOUTS[layout].minDesktopPx` while Toolbar honours `sm` and `never` in a compact bar; [use-mobile-drawer.ts](src/hooks/use-mobile-drawer.ts)) a resizable bottom drawer (`MobileDrawer`, non-modal by default, with swipe handle, peek/mid/expanded snap points, header actions including Settings, explicit close, and a single native scroll body) without preview. |
| [themer-trigger.tsx](src/components/themer-trigger.tsx)           | The floating button (`showTrigger` hard lock; configurable `triggerBreakpoints` and `triggerCorner` resolved by [hooks/use-themer-settings.ts](src/hooks/use-themer-settings.ts) and rendered with static Tailwind literals).                                                                                                                                                                                                                                                                                                                                                                            |

## Themer layouts

How the Themer UI sits on screen while open. In-place layouts follow
[ADR 0001](../../docs/adr/0001-in-place-themer-layouts.md): they render in
the Themer's portal beside the Host tree and never wrap it.

| Piece           | Where                                                                                                                                                  | Role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ThemerLayout`  | [types/editor.ts](src/types/editor.ts)                                                                                                                 | Derived from `THEMER_LAYOUT_IDS`; `ThemerProps.layout` takes it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Registry        | [config/themer-layouts.ts](src/config/themer-layouts.ts)                                                                                               | `THEMER_LAYOUTS`: label, icon, `coversPage`, `minDesktopPx` per layout; `getEffectiveMobileBreakpointPx` / `isSidebarBreakpointClamped` (layout preference resolution lives in `PREFERENCE_SCHEMA` / `resolveSetting` in [config/settings.ts](src/config/settings.ts)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Components      | `LAYOUT_COMPONENTS` in [themer-ui.tsx](src/components/themer-ui/themer-ui.tsx)                                                                         | The one map from layout to component (`ThemerLayoutProps`: `onClose`, `zIndex`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Layout in force | [hooks/use-themer-settings.ts](src/hooks/use-themer-settings.ts)                                                                                       | `useThemerSetting("layout")`: the `layout` preference over `config.layout` (and every other Host-overridable setting from `PREFERENCE_SCHEMA`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Switcher        | [themer-ui/layout-switcher.tsx](src/components/themer-ui/layout-switcher.tsx)                                                                          | `DropdownMenu` of `THEMER_LAYOUTS` in every layout's header; writes the `layout` preference. Its `LayoutRadioGroup` also fills the submenu of Toolbar's "More actions" menu.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Shared sidebar  | [themer-ui/themer-sidebar-provider.tsx](src/components/themer-ui/themer-sidebar-provider.tsx), [themer-sidebar.tsx](src/components/themer-sidebar.tsx) | The SidebarProvider bound to `sidebarCollapsed` (collapse is shared and instant: the stock width transition is off; the stock `sidebar_state` cookie and Ctrl/Cmd+B are off, as the Host owns them), and the sidebar with `headerActions`/`footer` slots for a layout without its own header or action bar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Panel popups    | [sidebar/panel-popover.tsx](src/components/sidebar/panel-popover.tsx)                                                                                  | A panel in a popup, shared by the Toolbar's panel groups and the collapsed rail's icons: one open at a time, it sets the active panel, closes on outside click, Escape, its trigger or another group, and stays open while interacting with nested portalled popups.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Actions         | [actions/themer-actions.tsx](src/components/actions/themer-actions.tsx)                                                                                | `THEMER_ACTIONS` metadata plus narrowly subscribed per-action components (`ThemerActionButton`, `ThemerCodeButton`, `GuardrailsStatusPill`, `ActiveSimulatorsChip`, `ThemeOverrideSwitch`, `ThemerHistoryMenuGroup`, `ThemerMenuActions`) so each control subscribes only to its own slice. `ActionBar` lays them out as buttons; `ThemerActionsMenu` is the "More actions" menu (the Toolbar's adds its layout submenu, the collapsed rail's leads with undo/redo and mode). A dialog action only sets the ThemerUIStore's `dialog`; `ThemerDialogs` ([themer-dialogs.tsx](src/components/actions/themer-dialogs.tsx)), rendered once by `ThemerUI`, owns the dialogs (`CodePanelDialog`, `CssImportDialog`, `GuardrailsDialog`, and the modular `actions/settings/` `SettingsDialog`), each mounting its body only while open. |

- **Workspace** ([workspace-layout.tsx](src/components/themer-ui/layouts/workspace-layout.tsx)):
  `fixed inset-0`, the sidebar beside `SidebarInset` with the top header strip
  (sidebar trigger, switcher, close), `ActionBar`, and `PreviewTabs`. The only
  layout with Preview tabs and fullscreen preview; its inspector works on
  the Preview tabs.
- **Overlay** (`OverlayLayout` in [in-place-sidebar-layout.tsx](src/components/themer-ui/layouts/in-place-sidebar-layout.tsx)):
  the in-place sidebar layout,
  shared with Push: a `fixed inset-y-0 left-0` (or `right-0` when
  `sidebarSide: "right"`) container that shrinks to the
  sidebar's gap, so the page beside it takes clicks and wheel events. The
  sidebar header holds the collapse toggle, the inspector toggle and the
  switcher; `ActionBar variant="stacked"` sits in its footer. The collapsed
  rail hides the footer, so its header adds a `ThemerActionsMenu`
  (undo/redo, mode, then the footer's other actions and the override, opening
  inward away from the docked edge). A
  dialog opened from it stays open when the sidebar expands and the menu
  unmounts. No page pause, no scroll lock.
- **Push** ([push-layout.tsx](src/components/themer-ui/layouts/push-layout.tsx)):
  the in-place sidebar layout, plus a layout effect (using shared
  [utils/inline-style.ts](src/utils/inline-style.ts)) that sets
  `margin-left` + `--themer-inset-left` (when left-docked) or
  `margin-right` + `--themer-inset-right` (when right-docked) to the sidebar's
  width (from `useThemerSidebarWidth`, the mapping `ThemerSidebarProvider`
  lays the sidebar out with) as inline styles on `<html>`, with no transition
  (the sidebar does not animate either), and on side switch or unmount (close,
  switch, drawer, Themer unmounted) puts back the Host's own inline values and
  priorities of those properties, or removes them.
  The properties are physical, like the docked sidebar, so a
  right-to-left page shifts on the same edge. Fixed Host elements opt in
  through the matching variable; the viewport does not shrink (ADR 0001).
- **Toolbar** ([toolbar-layout.tsx](src/components/themer-ui/layouts/toolbar-layout.tsx)):
  no sidebar; a `fixed` bar centred at the top or bottom (`toolbarPosition`)
  of the page with auto margins, adapting into a compact scrollable bar below
  768 px. The bar is a region labelled "Themer toolbar", not a
  `role="toolbar"`: it has no arrow-key navigation to announce. The page
  inspector mounts beside the bar in the layout's root, so its card is not
  read as part of the bar. Colors, Framing, Finish & Depth, and Type & Motion
  are `Popover` triggers drawn as a `ToggleGroup`; each popup holds
  the panel's `Component` from `PANELS` ([panels-config.ts](src/components/sidebar/panels-config.ts)) in a `ScrollArea` capped to Base UI's `--available-height`
  (opening upward when bottom-anchored), and swaps in-place to the Contextual
  Drawer (`FamilyOverrideView` / `FamilyBrowserView`) without nested popovers
  when editing a Component Family; opening a panel sets the active panel, a
  colour focus jump (`focusRequest`, e.g. a pinned inspector element) opens
  Colors, and a family focus jump (`familyFocusRequest`) opens the family's
  default panel (`FAMILY_DEFAULT_PANEL` in [config/themer-panels.ts](src/config/themer-panels.ts))
  with its drawer active. Standard Base UI Popover
  dismissal applies: clicking outside, Escape, the trigger or another group
  closes it, while nested popups (colour, font pickers and selects) portal
  into the same layer and keep the parent popup open. Undo/redo, the inspector
  toggle, mode, Close and `ThemerActionsMenu` (holding the rest of the
  actions, the override switch and the Themer layouts via `LayoutRadioGroup` in
  a submenu) share a `ButtonGroup`. No page pause.
- **Inspector on the Host page** ([page-inspector.tsx](src/components/themer-ui/page-inspector.tsx)):
  every in-place layout (`coversPage: false`: Overlay, Push, Toolbar) mounts
  `<PageInspector />` in its root (beside the Toolbar's bar) and `<PageInspectorToggle />` in its
  sidebar header (Overlay, Push) or its bar (Toolbar, `size="default"` to
  match the `ButtonGroup`).
  It passes the Host document to `useInspectorSession`
  (components/preview/inspector/use-inspector-session.ts) with
  `ignore: "[data-themer]"`, so the Themer's own tree is never inspected and its clicks still act; the
  card renders in a fixed, pointer-transparent layer. The ThemerUIStore
  keeps `inspectorLayout`, the layout the inspector was turned on in;
  `useInspectorMode` (hooks/use-themer-layout.ts) derives "active" from it
  during render. The user's switch (`useThemerUIStore`'s `setThemerLayout`) turns it off in
  the same action, and a Host-driven switch leaves it inactive, so no
  listener binds in between; `ThemerUI` then clears it as the old layout
  unmounts, so switching back does not turn it on again.

### Decision: a usable collapsed rail, and instant collapse

Recorded after the fact for PR #41 (549c54a), which changed every sidebar
layout (Workspace, Overlay, Push) without a ticket; #15 had put a redesign of
the Themer UI out of scope.

- **The rail's icons open their panel in a popup.** They used to set only the
  active panel, which a collapsed sidebar does not show. Each icon
  ([collapsed-navigation.tsx](src/components/sidebar/collapsed-navigation.tsx))
  is now the trigger of a [`PanelPopover`](src/components/sidebar/panel-popover.tsx)
  beside the rail (`side="right"`, `align="start"`), the same popup and rules
  as the Toolbar's panel groups: one open at a time, it sets the active panel,
  and the sidebar stays collapsed. Each button keeps its `aria-label`.
- **Expanding and collapsing is instant.** The stock Sidebar's 200 ms width
  transition squeezed the panel content mid-way, and Push's `<html>` margin
  followed it. `ThemerSidebarProvider` turns the transition off on the
  sidebar's gap and container, and Push sets its margin with no transition.
  Popups keep their own animations. The README's Push opt-in example dropped
  its `transition: left 200ms`: a Host element still animating would now
  trail the page.
- Covered by [themer-layout.test.tsx](src/themer-layout.test.tsx) ("the
  collapsed sidebar": a rail icon opens its panel's controls in a popup in
  each sidebar layout, still collapsed) and `apps/web/e2e/themer-layout.spec.ts`
  (the sidebar is at its new width one frame after the press; a rail popup
  leaves the sidebar collapsed).

Every editing state (Theme, history, active panel, collapse) lives in the
stores, so a switch keeps it (the inspector is turned off: each layout
inspects its own surface); the layout components hold none (Toolbar keeps
only which popup is open). Adding a
layout: add it to `ThemerLayout`, `THEMER_LAYOUTS` (the compiler then asks
for `LAYOUT_COMPONENTS` too), write its component under `layouts/`, and add
e2e and visual screens in `apps/web/e2e`.

## Runtime CSS and `@scope`

The Themer UI is styled by its own Tailwind v4 build, not by the Host's:

1. [src/styles/themer.css](src/styles/themer.css) is the entry: Tailwind's
   theme (inlined, `theme(inline)`), Preflight, utilities with
   `source(none)` + `@source` for this package and `packages/ui`, plus
   `tw-animate-css` and `shadcn/tailwind.css`. Utilities read CSS variables
   (`var(--primary)`), so Workspace Preview surfaces (and the Themer UI when
   `themerTheme` is `"active"`) inherit directly from `<html>`. When
   `themerTheme` is `"default"` (the default), zero-specificity `:where(...)`
   rules on `[data-themer][data-themer-theme="default"] [data-themer-surface]`
   (and `.dark ...`) declare canonical neutral light/dark defaults (synced with
   `packages/ui/src/styles/globals.css`, plus redeclared `:scope`-derived
   variables and neutral inherited motion/heading/icon resets) on Themer UI
   surfaces only — never on `[data-themer]` itself, so Workspace previews and
   `[data-themer-host]` always inherit `<html>`. Every `[data-themer-surface]`
   root also carries `data-ui-isolate=""` so Host/Preview `data-ui-*` axes and
   Family Overrides never distort the Themer UI in either `"default"` or
   `"active"` mode (while `"active"` still inherits colour, mode, and font
   tokens).
2. [scripts/build-css.mjs](scripts/build-css.mjs) (`build:css`, a turbo
   dependency of `typecheck`, `test` and `build`) compiles `themer.css`, strips
   self-referencing custom properties (`--spacing: var(--spacing, …)` would
   be a cycle on the page), unwraps every `@layer`, and moves Preflight, base
   rules and utilities into one unlayered
   `@scope ([data-themer]) to ([data-themer-host])`, with `html`/`:root`/`:host`
   rewritten to `:scope`. Every `@keyframes` is renamed `themer-<name>`, and
   the `animation`/`animation-name` declarations follow, so the Host's own
   `spin` or `enter` keeps its keyframes. `@property`, `@keyframes` and
   `@font-face` stay at the top level; `view-transition.css` is appended
   outside the scope (it targets `<html>`). The result is written to the gitignored
   `src/generated/themer-css.ts` (`THEMER_CSS`). Separately, `build-css.mjs`
   compiles [src/styles/css-bridge.css](src/styles/css-bridge.css) into the
   gitignored `src/generated/bridge-css.ts` (re-exported via
   [utils/css-bridge.ts](src/utils/css-bridge.ts)), keeping `themer.css` free of
   `@layer themer-bridge` and `--_ui-*` while supplying both the portable
   `HOST_BRIDGE_CSS` (zero `data-themer*` selectors per ADR 0004) and the
   `RUNTIME_BRIDGE_CSS` (which adds an unlayered Workspace Preview mirror scoped
   strictly to `[data-themer-preview-canvas]` / `[data-themer-preview-portals]`
   excluding `[data-themer-host]` and `[data-ui-isolate]`).
3. `useThemerStyle()` ([themer-scope.tsx](src/components/themer-scope.tsx))
   injects `THEMER_CSS` as `<style data-themer-style>` in `<head>` with
   `useInsertionEffect`, and removes it on unmount. The runtime CSS Bridge
   (`<style data-themer-bridge>`) is mounted once per themed document by
   `startThemedDocument` in [utils/apply-theme.ts](src/utils/apply-theme.ts)
   before `ensureOverrideStyle` caches stylesheet counts, and removed cleanly
   when theming stops.

Why: unlayered rules beat the Host's layered Tailwind inside the Themer root
and reach nothing outside it; the Host compiles nothing of the Themer's. A
Tailwind `prefix()` and a shadow root were the rejected alternatives (CSS
isolation prototype, Jbmanllr/themerCN#11). `[data-themer]` is a bare wrapper because `@scope` matches the
root's descendants; it sets `dir="ltr"` (keeping the Themer UI and its popups
left-to-right in a right-to-left Host) and `data-themer-theme` (`"default"` or
`"active"`). Host preview tabs
render inside `<div data-themer-host style="display:contents">`, the lower
boundary, so they keep the Host's styles, and take `<html>`'s `dir` back,
following it as it changes (`useHostDirection` in [html-attribute-observer.ts](src/hooks/html-attribute-observer.ts)). Accepted leak: Host unlayered element rules on
properties Preflight does not reset. Required browsers: `@scope` with a lower
boundary (Chrome 118, Safari 17.4, Firefox 146).

`build-css` output covers every class of the Themer UI and the preview
examples (about 180 kB minified). The scan leaves out the UI components no
Themer module reaches (the Playground's own): `themer.css` lists them, and
[themer-css.test.ts](src/styles/themer-css.test.ts) holds the list to the
Themer's imports. DOM tests that mount `<Themer>` mock `./generated/themer-css`:
happy-dom's `getComputedStyle` overflows on the real sheet.

### Popup layering

Base UI popups would portal to `<body>`, outside the scope. Instead Themer UI
popups portal into `[data-themer-portals]` (marked `data-themer-surface`), while
popups opened inside non-frame Workspace Preview tabs portal into a sibling
`[data-themer-preview-portals]` (outside `data-themer-surface`, so they render
in the active Theme), both inside `ThemerScope` through `@workspace/ui`'s
`PortalContainerContext`
([packages/ui/src/lib/portal-container.ts](../ui/src/lib/portal-container.ts)):
every portalling component (Popover, Select, DropdownMenu, Tooltip, Dialog,
Sheet, Drawer, Combobox, …) passes `container={usePortalContainer()}`, and
without a provider they portal to `<body>` as stock shadcn does.
[portal-container.test.tsx](src/components/portal-container.test.tsx) fails if
a `shadcn add -o` reinstall drops it. The container is a sibling of the
Themer UI (it also serves the mobile drawer and the closed state), fixed at the
viewport origin with no size and no clipping, at `(zIndex ?? 10000) + 1`.
Every popup shares that layer; one opened from inside another is portalled
later, so it paints on top.

Positioner invariant (enforced by ESLint `no-restricted-syntax` in [eslint.config.js](eslint.config.js)): the Themer UI sets placement props only (`side`,
`align`, offsets, `alignItemWithTrigger`; the collapsed rail's popups need
`side="right"`), never a `collisionBoundary`, `positionMethod` or
`container` of its own. The defaults are what keep a popup usable: the
default `absolute` positioning inside a container fixed at the viewport
origin gives viewport coordinates, and the default collision boundary (the
clipping ancestors) is the viewport, since the container does not clip. So a
popup flips and shifts to stay on screen, and `--available-height`, which the
panel popups cap their scroll area to, is the room left in the viewport. A
boundary such as the sidebar would push the rail's popups back over the rail
or cut their height; a `container` would portal outside the scope, unstyled
and below the Themer UI.

## Colour mode

[color-mode.tsx](src/components/color-mode.tsx) decides who owns `.dark` on
`<html>`:

- **Controlled** (`colorMode` or `onColorModeChange` set): the mode is
  `colorMode`; the toggle calls `onColorModeChange`; the Host (for example
  `next-themes`) sets the class. No mode is saved (a saved one is removed).
- **Uncontrolled**: the class is the mode. The toggle flips it and
  re-renders the provider at once, and the shared `<html>` observer follows
  changes made by anyone else. The mode is saved
  under `<ns>:color-mode` so the head script restores the class on reload.

The Themer's readers of `<html>` (the `.dark` class, the Host's `dir` for
Host preview tabs, and computed root styles for font labels, inspector swatches,
and unset Host extra colours through `class` and `style`) share one
`MutationObserver` and one cached `getComputedStyle(<html>)` read per document
and mutation batch ([html-attribute-observer.ts](src/hooks/html-attribute-observer.ts)):
built on the first subscriber, disconnected after the last, with `useHtmlAttribute`,
`useHostDirection`, and `useRootComputedStyle` waking only subscribers whose
attribute or derived value changed.

The key is written only when the mode differs from what is stored, and
removed (controlled) only when an entry exists. The provider learns what is
stored from the head script's record, `window[COLOR_MODE_RECORD]` keyed by
storage key (the value read, or `null`), and updates it on each write, so a
load adds no storage read; with no record (no head script, or a namespace it
never saw) it writes or removes once.

The mode controls (the toggle, its menu item, the contrast panel's starting
mode) read `useColorMode()` directly, so a Host `.dark` flip updates them in
the commit that themes the page. The store's `themeState.currentMode` (which
the style controls read) mirrors the colour mode: hydration puts the colour
mode the mount renders with on the hydrated Theme, and after that only
`ThemerProvider`'s mode sync (a layout effect after the Preset adopt and
refresh) writes it, when the colour mode differs from it. The toggle only
switches the colour mode, so a switch a controlling Host declines changes
nothing, and one it commits later themes the page when it commits. The
mode sync never applies: `ThemerProvider`'s Theme-apply layout effect,
keyed on the Theme override only, runs `startThemedDocument` on the Host
page, which applies the Theme in the store's mode once, then from a store
subscription on each Theme state change, a mode change included (an edit
never re-renders the provider). It writes variables, never the class.
`useToggleMode` ([hooks/use-toggle-mode.ts](src/hooks/use-toggle-mode.ts)) runs
the switch inside a View Transition
([theme-transition.ts](src/utils/theme-transition.ts)) with a circular reveal where supported;
an uncontrolled switch, the mode sync and the one apply land in the
transition's synchronous commit, so the reveal shows the new mode's Theme.
Without a View Transition (unsupported, or reduced motion) the switch is
still committed synchronously, so the `.dark` class switch and the apply's
style writes reach the shared `<html>` observer in one batch, and a font
label reads `<html>` once per toggle.

## Persistence and the head script

- Stores use `skipHydration: true`; `hydrateThemerStores(ns, mode)`
  ([stores/hydrate.ts](src/stores/hydrate.ts)) points them at
  `getStorageKeys(ns)` (`<ns>:editor`, `<ns>:preferences`, plus
  `<ns>:color-mode` written by an uncontrolled `ColorModeProvider`;
  `DEFAULT_STORAGE_NAMESPACE` is `"themercn"`) and hydrates them in a
  layout effect of `<Themer>`, which renders its tree only once the stores
  hold that namespace, so nothing is read from a key the Host did not
  choose. The stores are module singletons, so a page mounts one
  `<Themer>`: a second one on another namespace takes the stores and the
  first renders nothing (a development warning says so).
- Switching `storageNamespace` at runtime only repoints the keys and
  rehydrates. Both stores' `merge` starts from the store's initial state,
  never the current one, so an empty namespace starts fresh and nothing (no
  Theme, preference or undo history) carries over; the switch writes to
  neither namespace. Never reset the stores before rehydrating: a
  `setState` persists at once (zustand 5), overwriting the new namespace's
  entry or wiping the old one. The tree from `ColorModeProvider` down is
  keyed by namespace, so ThemerProvider's mount-time default-Preset adoption
  runs again and the colour mode is read from the new key. The outgoing
  tree's apply subscription ends in the commit that unmounts it, before the
  stores rehydrate, so the switch's only first apply is the incoming tree's.
- The `<ns>:color-mode` key amends Jbmanllr/themerCN#15 and
  Jbmanllr/themerCN#18, which named only `<ns>:editor` and
  `<ns>:preferences`: an uncontrolled Themer must restore `.dark` before
  first paint, and the head script can only read it from storage. The
  `storageNamespace` TSDoc and the README list all three keys.
- Each persisted entry carries its store's version, `EDITOR_STATE_VERSION`
  or `PREFERENCES_VERSION`, both in
  [config/constants.ts](src/config/constants.ts) so the head script can
  embed them without reaching store code. There are no migrations
  (pre-release): both stores wire their persistence through
  `createPersistOptions` ([stores/persisted-state.ts](src/stores/persisted-state.ts)),
  whose `dropOtherVersion` drops an entry of another version without logging
  so zustand rewrites the key at the current version. `stores/persisted-state.ts`
  also owns the complete editor persistence codec (`toPersistedEditorState`,
  `mergeEditorState` driven declaratively via `withHydrationMode`) and
  schema-driven preference restoration (`PREFERENCE_SCHEMA` in
  [config/settings.ts](src/config/settings.ts)), while `resetAllThemerData`
  ([stores/hydrate.ts](src/stores/hydrate.ts)) suppresses persist writes
  (`withoutPersisting`), clears keys, and flushes dedupe caches with zero
  wasted storage writes.
- A stored entry is outside data, so its shape is checked too
  ([stores/persisted-state.ts](src/stores/persisted-state.ts)), after the
  version. An editor entry whose Theme, checkpoint or baseline has a shape
  the code cannot read (styles that are not objects, a style that is not a
  string, no Preset id, HSL adjustments that are not numbers) is ignored
  whole: the store
  starts fresh, as with nothing stored, and says so once in development. A
  built-in style left out is not a wrong shape: a Preset may unset one.
  Nothing is written, so the entry stays until the next store set replaces
  it; the head script reads storage on its own and may still paint such an
  entry for that load, before the first apply puts the fresh Theme on.
  Preferences are checked field by field: a valid one is restored, any
  other takes its default, and a key that is no preference is left out.
- Both stores read and write through `guardedLocalStorage` (same module),
  sharing one per-page development warning (`warnLocalStorageOnce` in
  [utils/storage.ts](src/utils/storage.ts)) with `syncStoredColorMode`.
  Every localStorage access is wrapped in try/catch, so a full or blocked
  storage never throws from a store action: the edit applies but isn't
  saved, with one development warning per page. A write is skipped when the
  persisted slice is shallow-equal to the last one written to that key (an
  undo-history change, a preference set to its current value). The last
  write is forgotten when the key is read, so the first write after a
  hydration (a namespace switch, a stale entry rewritten) always lands.
- [utils/theme-script.ts](src/utils/theme-script.ts) generates the head
  script string. It sets `.dark` from `<ns>:color-mode` when an uncontrolled
  Themer saved one (otherwise the Host owns the class, and its script may
  run later), and records the value it read on `window[COLOR_MODE_RECORD]`
  for the colour-mode provider (no DOM write). It writes both modes of the saved Theme into one
  `<style id="themercn-restore">` (`RESTORE_STYLE_ID`) as
  `html:root:not(.dark)` and `html:root.dark` rules (including the `WeakMap`-memoized
  `resolvedRestore` derived properties embedded alongside `themeState`), which outrank the Host's
  `:root` and `.dark`, so the first paint has the right tokens whichever mode
  the page ends up in; it also restores validated `/^data-ui-[a-z0-9-]+$/`
  attributes onto `<html>` and adds the font links. It writes nothing when
  nothing is saved or `themeOverrideEnabled` is false, ignores an entry
  saved at another version (as the store drops it), and drops a saved
  value that could end its declaration. `startThemedDocument` (on the Host
  page and in the Live frame) removes the sheet and reconciles attributes once it applies the Theme
  itself; with the Theme override off, `ThemerProvider` removes the restore sheet and clears restored `data-ui-*` attributes at once. It embeds what it needs with `JSON.stringify` and
  imports constants only. A change to the persisted shape is a change to this
  script.
- `getThemerHeadScript` (`themercn/head-script`) returns that string,
  uncached; its callers build it once per `storageNamespace` and reuse it.
  `<ThemerHeadScript>` (`themercn/next`) keeps one string per namespace at
  module level, so its server, hydration and post-hydration renders build it
  once, and renders it as a raw `<script>` (not
  `next/script`, whose inline `beforeInteractive` need not run before first
  paint) and, once hydrated, as `type="application/json"` so a client
  re-render of the document (Next's not-found under `next dev`) neither warns
  nor runs it again. The string never contains `data-themer` (the Vite app's
  off-build check greps for it).

## State Management

Zustand stores. Two persist; one is transient.

### EditorStore

[stores/editor-store.ts](src/stores/editor-store.ts). Persisted under
`<ns>:editor`, `version: EDITOR_STATE_VERSION` (1). Only `themeState`,
`themeCheckpoint`, `presetBaseline`, and a write-only `WeakMap`-memoized
`resolvedRestore` cache persist; `history`, `future` and
`restoredFromStorage` do not. `themeCheckpoint` and `presetBaseline` are
stored only when they are not the Theme's own objects (an absent key reads
back as the Theme, `null` as none), so an entry on its Preset holds one copy
of the styles, not three. Persistence decides by identity, never by a deep
compare: the checkpoint is omitted when it is `themeState` itself, the
baseline when it names the Theme's Preset on the Theme's own `styles`, `axes`,
`overrides`, and `familyOverrides` objects, which every Preset action builds it on.
A `setThemeState` whose updater returns the stored Theme keeps that object
(and the same `resolvedRestore` reference), so it records its undo entry and
writes nothing. The head script reads `themeState` and `resolvedRestore` only. The package is
pre-release: there are no
migrations, and a stored state of another version is dropped (the store
starts fresh, see Persistence and the head script).

```typescript
{
  themeState: {
    styles: { light: ThemeModeStyles, dark: ThemeModeStyles }, // shadcn keys + Host extra colours
    currentMode: 'light' | 'dark',
    preset: string, // every Theme is on a Preset id; a fresh one on "default"
    axes: ThemeDesignAxes, // 10 orthogonal Layer 2 Design Axes (types/design-axes.ts)
    overrides: ThemeExpertOverrides, // sparse Layer 3 discrete + optional continuous physics overrides
    familyOverrides: ThemeFamilyOverrides, // sparse overrides across 10 Component Families (types/families.ts)
    hslAdjustments?: { hueShift, saturationScale, lightnessScale }
  },
  themeCheckpoint: ThemeEditorState | null, // base the HSL & colour-axis controls recompute from
  presetBaseline: { preset, styles, axes, overrides, familyOverrides } | null, // the Preset as last put on the Theme
  history: HistoryEntry[],                   // undo (configurable historyLimit, default 30, not persisted)
  future: HistoryEntry[],                    // redo
  restoredFromStorage: boolean
}
```

- `setThemeState` batches changes within `historyDebounceMs` (default 500 ms;
  `0` records every edit separately) into one undo entry, keeps at most
  `historyLimit` (default 30; lowering trims existing history immediately),
  records nothing for a mode-only change, and clears redo.
- `setDesignAxis` updates one Layer 2 Design Axis, auto-clearing dependent
  child Layer 3 overrides (`EXPERT_OVERRIDE_DEPS`) in the same store commit,
  and applies colour transforms ([utils/color-transforms.ts](src/utils/color-transforms.ts))
  for `neutralTint` and `contrastLevel` or curated stacks for `typographyPairing`.
  `setExpertOverride` / `resetExpertOverride` / `resetOverridesForAxis` manage
  Layer 3 overrides; `setFamilyOverride` / `resetFamilyOverride` /
  `resetFamilyOverrides` / `resetAllFamilyOverrides` manage sparse Component
  Family overrides; `applyHarmonizePatch` applies multi-layer patches as one
  atomic, non-debounced undo step.
- Applying a Preset and importing CSS start a new entry and move the
  checkpoint; resetting to the Preset clears history.
- `updateCommonStyle` writes mode-shared keys (fonts, radius, spacing, letter
  spacing, shadow lengths) to both modes (editing a font slot flips
  `axes.typographyPairing` to `"custom"`); `updateModeStyle` writes a
  per-mode key (a colour, the shadow colour, shadow opacity, a Host extra
  colour) to the mode the editor shows (retinting neutrals when `neutralTint === "auto"`
  and `primary` changes, and syncing sidebar tokens when `overrides.regionPolarity === "synced-sidebar"`).
- A fresh store (nothing saved, or an entry at another version or of the
  wrong shape) starts with
  its default Theme's own Preset baseline, so the refresh sets nothing.
  `adoptDefaultPreset` moves a fresh store to `defaultPreset` without
  history. `refreshUntouchedPreset` (run by `ThemerProvider` after Host
  Presets are registered) makes a restored Theme that still equals its
  `presetBaseline` follow the Preset's current source, so a Host token change
  reaches the page; an edited, imported or undone Theme is kept.
- One "on Preset" rule (`isOnPreset` in
  [editor-selectors.ts](src/selectors/editor-selectors.ts)) drives both the
  unsaved mark and Reset: `{ styles, axes, overrides, familyOverrides }` equal
  the resolved Preset in a single `isDeepEqual` call and the HSL
  adjustment is neutral (missing or the identity). It never looks at the
  checkpoint.
- Host extra colours (`extraColors`, registered by `configureExtraColors` in
  [config/extra-colors.ts](src/config/extra-colors.ts) during render) live in
  the same per-mode `styles`, so persistence, undo and "unsaved" need no extra
  code. An extra a Theme does not set is absent: nothing is written and the
  Host's value shows. Pure helpers take the keys as an argument.

### Preset registry

[config/presets.ts](src/config/presets.ts) encapsulates the 50-preset built-in registry and its one resolution rule (its header is the contract). Built-ins comprise the 7 calibrated Flagship Presets ([flagship-presets.ts](src/config/flagship-presets.ts): `clean`, `classic`, `editorial`, `cockpit`, `luminous`, `tactile`, `ink`), `"default"`, and tweakcn's 42-preset catalogue ([tweakcn-presets.ts](src/config/tweakcn-presets.ts)), plus Host Presets from `ThemerConfig.presets` which win on an id clash (replacing a built-in in its existing group slot and restoring it when removed). `getPresetGroups()` partitions presets into up to three sections—`App Presets` (Host-only, omitted when empty, promoting configured `defaultPreset` to index 0), `Flagship` (7 in curated order), and `Classic Catalog` (`default` followed by 42 tweakcn presets sorted by label)—and `getPresetIds()` returns their exact concatenation; both are cached at module scope and invalidated by `configurePresets` whenever either `presets` or `defaultPreset` changes. `isFlagshipPreset` and `isTweakcnPreset` stay strictly scoped to their respective built-in catalogs. Every reader goes through `resolvePreset`, `resolvePresetStyles`, and `getPresetMeta` (defaults, then light, then dark over light with Law 4 dark `shadow-opacity` derivation; `font-heading` falls back to the mode's `font-serif`; legacy presets omitting `axes` resolve to `DEFAULT_DESIGN_AXES`); never read `preset.styles` directly.

### PreferencesStore

[stores/preferences-store.ts](src/stores/preferences-store.ts). Persisted
whole under `<ns>:preferences`, `version: PREFERENCES_VERSION` (3; no
migrations, another version is dropped):
`colorFormat` (`oklch` default), `packageManager`, `showContrastWarnings`,
`previewTab`, `sidebarCollapsed`
(shared by every sidebar layout), `layout` (the user's Themer layout, `null`
follows the Host's), `mobileBreakpoint`, `triggerBreakpoints`, `triggerCorner`,
`sidebarSide`, `toolbarPosition`, `themerTheme`, `mobileDrawerModal`, `reopenOnLoad`,
`lastOpen`, `themeTransitions`, `historyLimit`, `historyDebounceMs`,
`shortcutsEnabled`, `toggleShortcut`,
`themeOverrideEnabled` (read by the head script),
`colorSelectorTab`, `sectionStates`.

### ThemerUIStore

[stores/themer-ui-store.ts](src/stores/themer-ui-store.ts), transient: `isOpen`
(restored inside `hydrateThemerStores` when `reopenOnLoad && lastOpen`, with
`setReopenOnLoad` keeping `lastOpen` aligned with `isOpen`), `activePanel`
(`colors` | `framing` | `finish` | `type`), Contextual Drawer state
(`activeFamilyDrawer`, `familyBrowserOpen`, `familyFocusRequest`),
`guardrailsTab` (`contrast` | `physics` | `simulators`), transient
`a11ySimulators` (OS simulator flags applied by `<style data-themer-sim>` and
cleared on close/unmount), `inspectorLayout`, `fullscreenPreview`,
`dialog` (the open action dialog: `code` | `importCss` | `guardrails` |
`settings`, or none), and the colour-focus state (`highlightTarget`,
`colorSearch`, `focusRequest`). `close()` atomically cancels any pending
`focusColor` animation frame (via `registerPendingFocusStop`), clears focus,
search, family drawer, and simulator state, exits native fullscreen through
`exitFullscreen`, turns off the inspector, and closes any open dialog.
`setThemerLayout` persists the chosen Themer layout and clears `inspectorLayout`
in one action. `focusColor` posts the token via `requestColorFocus` (clearing
any open family drawer and exiting fullscreen) until its picker is highlighted
or the jump gives up; `requestFamilyFocus` switches `activePanel` via
`FAMILY_DEFAULT_PANEL` and opens `activeFamilyDrawer` in-place. Each layout
answers both requests via `useColorFocusRequest` and `useFamilyFocusRequest`
([use-color-focus.ts](src/hooks/use-color-focus.ts)): `ThemerSidebarProvider`
expands the sidebar (Workspace, Overlay, Push), and the Toolbar opens the target
panel popup. DOM elements live in a module-level `Map` in
[use-color-focus.ts](src/hooks/use-color-focus.ts), so registering one picker
per token re-renders nobody.

## Data Flow

### Applying a theme

[utils/apply-theme.ts](src/utils/apply-theme.ts) writes the Theme on a
document (the Host's `<html>` and the Live frame's, through the same code).
`startThemedDocument(doc, store)` themes one whole document for as long as it
runs: it applies the store's Theme with its fonts, removes the restore sheet,
follows every Theme state change, and its stop removes everything it wrote.
`ThemerProvider` runs one on the Host page while the Theme override is on;
the Live view runs one per Live frame document and restarts it when the
frame loads a new document.

- **Verbatim values.** Colours and common keys are written as stored; Hosts
  map `--color-x: var(--x)` in `@theme inline`, so any CSS colour works.
- **Letter spacing** is written as `letter-spacing` on the root plus
  `--tracking-*` derived from it, which Tailwind's tracking utilities read.
- **Shadows and runtime CSS Bridge.** Tailwind compiles `.shadow-*` with literal
  values, so the Themer writes `--shadow-*` (from `getShadowMap`,
  [utils/shadows.ts](src/utils/shadows.ts)) and one
  `<style data-themer-overrides>` per document pointing each utility's
  `--tw-shadow` at `var(--_ui-shadow, var(--<size>))` (`!important`, with the
  Host's state variants mirrored; the walk skips the Themer's own sheets,
  including `data-themer-style`, `data-themer-bridge`, and `data-themer-sim`).
  Written only when the shadow inputs differ from the defaults, so a Preset
  without shadows keeps the Host's scale. Separately, `startThemedDocument`
  mounts one `<style data-themer-bridge>` (`THEMER_BRIDGE_ATTRIBUTE`) per
  document before `ensureOverrideStyle` caches stylesheet counts, delivering the
  non-inheritable `@property --_ui-*` declarations, all 8 Container Framings,
  all 10 Component Family hooks, and class-guarded `@layer themer-bridge` rules
  with zero `!important`, and removes it on teardown.
- **Derived surface properties and `data-ui-*` attributes.** [utils/derive-surface.ts](src/utils/derive-surface.ts)
  computes the derived global surface, concentric-radius, elevation, specular,
  motion, focus-ring, state-layer, and active Component Family CSS custom
  properties plus up to 20 `data-ui-*` attributes (`16` always + up to `4`
  conditional per [ADR 0004](../../docs/adr/0004-dom-attribute-namespaces.md)).
  It is pure, `WeakMap`-memoized on `ThemeEditorState`, uses CSS `color-mix()`
  and `calc()` with zero `culori` parses and zero `JSON.stringify` calls, and
  emits zero scoped variables for untouched Component Families.
- **Diffed write.** `WeakMap` records per element track the last written CSS
  property values and `data-ui-*` attribute values, so an apply calls
  `setProperty`/`setAttribute` only for changed values and
  `removeProperty`/`removeAttribute` only for dropped keys (reconciling
  pre-paint `data-ui-*` attributes on first apply), and removal takes away
  everything set. Because the shared `<html>` observer watches only
  `["class", "style", "dir"]`, `data-ui-*` attribute writes trigger zero
  observer wakes. An element without a record (a
  first apply, a new Live frame document after navigation, a record lost to
  a hot reload) gets the whole Theme. Accepted trade-off: an outside write to
  a Theme property on `<html>` persists until that value changes, the Theme
  is removed, or the document is new, since an unchanged value is never
  written again.
- **Shared map and shadow memo.** Both the property map (`computeThemeProperties`)
  and attribute map (`computeThemeAttributes`) are built once per
  `ThemeEditorState` (and mode for properties) and shared, read-only, by the Host page and the
  Live frame. The shadow scale, the only step that parses a colour, is memoised
  per mode on its shadow inputs (keyed without `JSON.stringify`), so an edit that touches no shadow input parses
  none.
- **Fonts.** Each apply of a themed document loads the Theme's Google
  families with `setThemeFonts` (see
  [Font link registry](#font-link-registry-utilsfont-linksts)), in the same
  step on the Host page and in the Live frame.

### Export and import

- [utils/theme-generator.ts](src/utils/theme-generator.ts) builds the Tailwind
  v4-only `globals.css` (Full standalone and alpha-preserving `formatHex8`
  Minimal Diff against `STOCK_SHADCN_V4_BASELINE` pinned to
  `packages/ui/src/styles/globals.css`, with `/* themercn-code: ... */`,
  5-layer `@layer` order, top-level `@property --_ui-*`, per-mode shadows with
  `0 0 #0000` sentinels, derived Layer 2/3 vars, sparse Component Family
  overrides, `@layer components` + `@layer themer-bridge`, and 6 top-level
  unlayered A11y/input `@media` guardrails) and Next.js `layout.tsx`
  (auto-emitting `weight` for non-variable Google fonts, binding font variables
  on `<body>`, and stamping `suppressHydrationWarning` plus only non-default
  `data-ui-*` attributes on `<html>`).
- [utils/registry-item-generator.ts](src/utils/registry-item-generator.ts)
  builds a universal, PostCSS-idempotent shadcn `registry-item.json`
  (`"type": "registry:theme"`) for every Theme (including customized Themes and
  Flagship Presets), splitting standard colors + `radius` into `cssVars`,
  derived/`color-mix()`/family vars + flat bridge rules + A11y `@media` into
  `css`, companion `themer-properties.css` (`registry:file`) with selectable
  `cssTargetDir`, and optional `<CardSurface>`/`<BentoGrid>`/`<Well>`
  (`registry:component`) TSX files.
- [utils/dtcg-generator.ts](src/utils/dtcg-generator.ts) builds W3C DTCG
  2025.10 `tokens.json` (structured OKLCH + gamut-clamped `#hex`, `px`/`rem`
  dimensions, `ms`/`s` durations, composite shadows/borders/transitions, zero
  raw `color-mix()`) and self-contained `themer.resolver.json` (orthogonal
  modifiers, zero cross-modifier `$ref`s, `#/modifiers/contrast` strictly last,
  Figma `<= 4` modes/collection metadata).
- [utils/share-code.ts](src/utils/share-code.ts) encodes and decodes a
  versioned 52-bit Base62 share code (`"a"` prefix, `< 53` bits, lossless JSON
  delta up to 2,000 chars, honest `"axes-only"` fidelity beyond) with zero
  `JSON.stringify` or `isDeepEqual` calls so `CodePanelDialog` adds zero work
  to `Store action`.
- [utils/parse-css.ts](src/utils/parse-css.ts) (`parseThemeCss` and
  `parseImportInput`) runs a 3-stage importer accepting `globals.css` (Tailwind
  v4 or legacy v3 bare HSL), Base62 Share Codes, and `registry-item.json`,
  recovering Layer 1 per-mode tokens, Layer 2 Design Axes, Layer 3 Expert
  Overrides, and all 10 Component Families while silently skipping bridge and
  A11y `@media` blocks (one undo entry, new checkpoint, HSL reset).

### Font Catalog Flow

```
FontPicker opens ─► useFontSearch (TanStack infinite query, own QueryClient)
   ├─ fontCatalogEndpoint set: GET ?q=&category=&limit=&offset=
   │     └─ Host route, e.g. createFontCatalogRoute (src/next/server.ts)
   │          ├─ enabled: false → 404, no catalog code loaded
   │          └─ fontCatalogResponse (src/api/font-catalog.ts)
   │               ├─ googleFontsApiKey: Fonts Developer API (memory, 1 day)
   │               ├─ no key: fonts.google.com/metadata/fonts (memory, 1 day)
   │               └─ Google fails or takes > 5 s: FALLBACK_CATALOG (60 s back-off)
   └─ no endpoint: filterAndPaginateFonts(FALLBACK_CATALOG) in the browser
User picks a family ─► acquireGoogleFont + waitForFont ─► font-* written as a full stack
```

The response is `{ fonts, total, offset, limit, hasMore }`; paging is clamped
by `filterAndPaginateFonts` (limit 1–100, default 50). `api/font-catalog.ts`
owns the Google Fonts fetch, transform, cache, and failure back-off behind
`createFontCatalog({ fetch, now })` (with a default instance backing
`fontCatalogResponse`). It searches a prepared
catalog: the fonts and their lower-cased family names, built once per catalog
load (in Google's transform, and at module load for the bundled
`FALLBACK_CATALOG`), so a search lower-cases only its query. The package reads no
environment. The picker also asks the catalog whether a Theme's family is a
Google font (its "Custom font" badge): `useCatalogLacksFamily`
([hooks/use-font-search.ts](src/hooks/use-font-search.ts)) asks `useFontSearch` and matches the
family, ignoring case, once per response (in its `select`). Font selection
loading, last-pick-wins cancellation, and stylesheet ref-count handoff live in
`createFontSelectionController` ([utils/font-links.ts](src/utils/font-links.ts)).

#### Font link registry (`utils/font-links.ts`)

Fonts are per document (Host page, Live frame) and several holders ask for
the same family. Each document has a reference-counted entry per family and
per preview subset: `acquireGoogleFont` / `acquireFontPreview` return a
release function; the first acquire appends
`<link rel="stylesheet" data-themer-font>`, the last release removes it, and a
link removed by someone else is recreated. `setThemeFonts(doc, families)`
diffs against what the Theme holds; `clearThemeFonts` releases all. A failed
link retries once with the default weight. A stack starting with a system
family or `var(...)` names no Google family.

The head script links the saved Theme's families for all four font slots
(sans, heading, serif, mono) before first paint, with the same URLs (the
weights and CSS API embedded from the Theme fonts module,
`utils/font-names.ts`; its ES5 extractor is checked against the module by
one table-driven parity test) and the same once-only retry, and marks each with
`data-tcn-head-font`. A family's first acquire in a document adopts a marked
link (matched by its full or its default-weight href) instead of adding a
second one; a Host's own link with the same href is unmarked and stays the
Host's, beside the registry's link. The adopted link gets
`data-themer-font`, is held and released like the registry's own, and goes
with the last release or when the Theme override goes off. Its readiness
settles at once when its stylesheet already loaded, else at its next load or
error; a link that already failed both URLs leaves `waitForFont` to its own
timeout. So each Google family has one `<link>` per document.

#### Font Picker Positioning and Scroll Ownership

The picker is `Popover + Command` with a Base UI `Select` for the category;
its width follows the trigger through `--anchor-width`. It passes only
`side="bottom"` and `align="start"`. `useScrollBoundary`
([scroll-boundary.ts](src/components/editor/scroll-boundary.ts)) clamps wheel
events at the list's ends so scrolling does not chain into the preview.

## Preview System

The tab list is data: `BUILTIN_TABS`
([builtin-tabs.tsx](src/components/preview/builtin-tabs.tsx): Live 0, Cards
10, Dashboard 20, Mail 30, Pricing 40, Color Palette 50, Typography 60)
merged with the Host's `previewTabs` by `mergePreviewTabs`
([preview-tab-registry.ts](src/components/preview/preview-tab-registry.ts):
sorted by `order`, a Host id replaces a built-in, Host tabs without `order`
go last). Only the active tab mounts; Host tabs render inside
`previewWrapper` and `[data-themer-host]`.

| Module                              | Purpose                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PreviewTabs`                       | Tab bar, inspector toggle (`Ctrl+I`), fullscreen.                                                                                                                                                                                                                                                                                                                                                                |
| `LivePreview`                       | Same-origin iframe of the Host page; the Theme is applied to its document after each load. The Host must allow same-origin framing.                                                                                                                                                                                                                                                                              |
| `InspectorOverlay` + `useInspector` | Hover shows an element's token classes and Component Family (resolved in `findThemeClasses`'s single ancestor walk via static `DATA_SLOT_TO_FAMILY` with zero extra DOM queries); click pins it and offers both colour-token jumps (`focusColor`) and an `"Override <Family>"` CTA (`requestFamilyFocus`). Off for a cross-origin frame. `ignore` leaves a subtree alone (the page inspector's `[data-themer]`). |
| `InspectorToggle`                   | The toggle, shared by `PreviewTabs` and `PageInspectorToggle`.                                                                                                                                                                                                                                                                                                                                                   |
| `useInspectorSession`               | Session rules for both entry points (`PreviewTabs`, `PageInspector`), in `inspector/`: mode for the layout in force, toggle, the colour and family picks, `Ctrl+I` while available.                                                                                                                                                                                                                              |
| `useFullscreenSync`                 | Keeps `fullscreenPreview` in step with the Fullscreen API; CSS fallback; `Esc` exits.                                                                                                                                                                                                                                                                                                                            |

## Color System

32 shadcn colour tokens (base, semantic, border/input/ring, 5 chart, 8
sidebar) plus Host extra colours, grouped by
[color-groups.ts](src/utils/color-groups.ts). Values are stored as written
(oklch by default); [color-converter.ts](src/utils/color-converter.ts)
converts with `culori` for display and export formats.

### HSL Adjustments

`{ hueShift (-180..180), saturationScale (0..2), lightnessScale (0.2..2) }`
recomputed from `themeCheckpoint` by the editor store's `setHslAdjustments`,
which moves the checkpoint to the Theme when an adjustment leaves neutral
([hsl-adjust.ts](src/utils/hsl-adjust.ts) holds the maths); 15 presets in
`hslPresets`.

### Guardrails, Contrast & Simulators

[contrast-checker.ts](src/utils/contrast-checker.ts) and
[guardrails.ts](src/utils/guardrails.ts) rate standard text foreground/background
pairs (WCAG 2.2 AAA ≥ 7, AA ≥ 4.5, AA Large ≥ 3), SC 1.4.11 non-text UI
boundaries (≥ 3:1), APCA Lc advisory telemetry, and Layer 2/3 physics checks
(concentric radius, focus ring contrast, shadow/finish coherence), backed by
Auto-Fix / Harmonize patches applied as one atomic undo step via
`applyHarmonizePatch`.
[guardrails-dialog.tsx](src/components/editor/guardrails-dialog.tsx) exposes all
three tabs (`Contrast`, `Physics & W`, `OS Simulators`) in a dialog owned by
`ThemerDialogs` and summarized live in `GuardrailsStatusPill`. A row's colour
button closes the dialog first, then `focusColor` shows the token's control,
moves keyboard focus to its input and highlights it; the dialog returns focus to
its opener only when the user dismisses it. Non-destructive OS simulators
(`Reduced Motion`, `Forced Colors`, `Reduced Transparency`, `Color Vision
Deficiency`) inject a dedicated `<style data-themer-sim>` sheet and clear
automatically on dismiss or Themer close.

## Keyboard Shortcuts

Pure parsing, matching, formatting, and recording live in
[utils/shortcuts.ts](src/utils/shortcuts.ts); global listeners are bound by role
(`toggle`, `undo`, `redo`, `inspector`) through `useKeyboardShortcut`
([use-keyboard-shortcut.ts](src/hooks/use-keyboard-shortcut.ts)). `ctrl`
matches Cmd on macOS, an extra modifier rejects, editable targets are
ignored, and `useKeyboardShortcut` gates all four roles on `shortcutsEnabled`
internally. Every shortcut is defined once in `SHORTCUTS`;
`useKeyboardShortcut` keeps the parsed definitions private and tooltips format
`SHORTCUTS` (or `useThemerSetting("toggleShortcut")` in
[hooks/use-themer-settings.ts](src/hooks/use-themer-settings.ts) for UI
display). Toggle resolves user `toggleShortcut` over Host `shortcut` over
`SHORTCUTS.toggle` (`ctrl+shift+e`) inside `useKeyboardShortcut`, bound
alongside undo and redo in `ThemerProvider` (undo and
redo only while the Themer UI is open); `Ctrl+I` (`inspector`) is bound in
`useInspectorSession`, for `PreviewTabs` (Workspace: not on a cross-origin
Live frame) and `PageInspector` (in-place layouts). Outside `SHORTCUTS`, `Esc`
exits the fallback fullscreen preview (`subscribeFullscreen`) and hides the
inspector card (`useInspector`; a pinned card takes the key first). The Themer
binds no sidebar shortcut: the stock Ctrl/Cmd+B is off in
`ThemerSidebarProvider`. A shortcut string accepts `cmd`/`command` (meta),
`control` (ctrl) and `option` (alt); any other unknown part makes it invalid,
and an invalid `shortcut` warns once in development inside `useKeyboardShortcut`
and falls back to the default toggle.

## Console messages

Every message the package logs starts with `[themercn] `, in every entry (the
Themer, the loader, the head script, the font catalog on the server), so a
Host developer can filter the console on one word. A warning about how the
Host uses the Themer (a second `<Themer>`, an invalid `shortcut`, storage
that cannot be written) is development-only, behind `isProduction()`
([utils/is-production.ts](src/utils/is-production.ts)), and logged once.
The warning for a colour `culori` cannot parse (`var(--brand)`,
`color-mix(…)`) is development-only too, but logged each time the colour is
formatted or rated: any CSS colour is a valid token value, kept as written
on export and rated as black by the contrast checker.

## Testing

- Vitest, Node by default; DOM files opt in with
  `// @vitest-environment happy-dom`. Run `pnpm --filter themercn build:css`
  once before running `vitest` directly (turbo does it for you).
- [src/themer.test.tsx](src/themer.test.tsx) covers the public component
  (frames, namespaces, controlled/uncontrolled mode, props); entry tests sit
  beside each entry (`loader.test.tsx`, `head-script.test.ts`, `next/*.test.*`).
- [scripts/public-api-docs.test.ts](scripts/public-api-docs.test.ts) fails
  when a public export, or a member of an exported interface, has no TSDoc.
- [scripts/readme-recipes.test.ts](scripts/readme-recipes.test.ts) fails
  when a README recipe (a block after `<!-- recipe: <path> -->`) is no longer
  an excerpt of the app file it names.
- The apps add end-to-end checks: `apps/vite` (Playwright smoke and an
  off-build check that no `data-themer` ships) and `apps/web` (Playwright
  suites covering Themer journeys, controls, workflows, accessibility and
  visual baselines, plus `@playground`-tagged Playground screens).

## File Structure

```
packages/themer/
├── src/
│   ├── index.ts, loader.tsx, head-script.ts   # public entries
│   ├── next/                      # Next Adapter: index.tsx (client), server.ts (route)
│   ├── components/
│   │   ├── themer.tsx             # <Themer>
│   │   ├── themer-scope.tsx       # [data-themer] root, style injection, portal container
│   │   ├── color-mode.tsx         # light/dark ownership
│   │   ├── themer-provider.tsx, themer-root.tsx, …
│   │   ├── editor/ panels/ sidebar/ actions/ ui/
│   │   ├── themer-ui/             # ThemerUI, layout switcher, mobile drawer, page inspector
│   │   │   └── layouts/           # one component per Themer layout
│   │   └── preview/               # tabs, registry, Live, inspector, example pages
│   ├── stores/                    # editor, preferences, themer-ui; persisted-state.ts, hydrate.ts
│   ├── selectors/ hooks/ utils/ config/ types/   # imports point down: types ← config ← utils ← selectors ← stores ← hooks ← components
│   ├── api/font-catalog.ts        # server catalog fetch, transform, cache, and response (no gating)
│   ├── styles/                    # themer.css, view-transition.css (CSS build input)
│   └── generated/                 # themer-css.ts (gitignored build output)
├── scripts/                       # build-css, check-pack, check-entries, publish-packed, doc tests
├── LICENSES/, LICENSE, NOTICE
├── README.md                      # npm-facing docs
└── ARCHITECTURE.md                # this file (not published)
```

The layers are a lint rule: [eslint.config.js](eslint.config.js) lists what
each directory of `src/` may import, and an import that points up fails
`lint` ([ADR 0003](../../docs/adr/0003-import-layers.md)). Test files are
exempt.
