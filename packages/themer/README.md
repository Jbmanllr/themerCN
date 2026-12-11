# themercn

A live editor for a shadcn Theme's design tokens and visual architecture. Mount
one `<Themer>` next to your app, open it with the floating button or
`Ctrl+Shift+E`, and edit five orthogonal Theme domains (Colors, Typography,
Framing & Geometry, Finish & Depth, and Interaction), 3-scale Framing (App
Shell, `Envelope × Compatible Caps`, and Density), 10 plural Component Families
and 17 curated Tier 3 Component Overrides, and split Normative/Advisory
Guardrails on the page you are looking at. When you like the result, export
7-layer Tailwind v4 `globals.css`, shadcn `registry-item.json` (with optional
10 Local Primitives), dual W3C DTCG 2025.10 JSON, `layout.tsx`, or a Base62
Share Code (`b...`) from the Code dialog.

- **React only, self-contained.** The Themer brings its own precompiled CSS,
  scoped to its own root, and its own providers. Your app compiles nothing of
  the Themer's.
- **Out of your bundle when off.** A loader keeps every byte of the Themer out
  of builds where you turn it off.
- **Next Adapter.** `themercn/next` paints a saved Theme before React runs;
  `themercn/next/server` serves the font catalog.

Adapted from [tweakcn](https://github.com/jnsahaj/tweakcn) (Apache-2.0); see
[Credits and licences](#credits-and-licences).

## Requirements

- React and React DOM `^19.2.0`. Next `>=16` only for the Next Adapter.
- A shadcn setup on Tailwind v4: the Theme's tokens are CSS variables on
  `:root` and `.dark` (`--background`, `--primary`, `--radius`, …), mapped to
  utilities with `@theme inline { --color-primary: var(--primary); … }`. The
  Themer emits those variables into one managed dual-mode
  `<style data-themer-tokens>` sheet (zero inline Theme writes on `<html>`),
  powering both the document root and localized `[data-ui-mode="light" | "dark"]`
  theme islands simultaneously. Font edits reach the page through `--font-sans`,
  `--font-heading`, `--font-serif` and `--font-mono`, so map the font utilities
  you use to them. For Tier A native partial-radius utilities (`rounded-t-none`,
  etc.), map all seven `--radius-sm` through `--radius-4xl` tokens in `@theme
inline` and set `--themer-tier-a-radii: 1` on `:root` (unpatched Hosts receive
  an automatic runtime fallback).
- A browser with [`@scope`](#styles-and-browser-support) (Chrome 118, Safari 17.4,
  Firefox 146).
- Light/dark is the `.dark` class on `<html>`.

## Install

```sh
pnpm add themercn
```

## Next quick start

Three pieces, all from the [Playground](https://github.com/Jbmanllr/themerCN/tree/main/apps/web), the Next app in this
repository that runs them.

**1. A client component that loads the Themer.** Create the loader once, at
module level. Pass `null` instead of the import to keep the Themer out of a
build (for example
`createThemerLoader(process.env.NEXT_PUBLIC_THEMER === "1" ? () => import("themercn") : null)`).
The Playground ships it everywhere, boots on the built-in `Clean` Flagship
Preset (`defaultPreset="clean"`), and uses `next-themes` for
light/dark (so it passes `colorMode` and `onColorModeChange`):

<!-- recipe: apps/web/components/themer/playground-themer.tsx -->

```tsx
import { useTheme } from "next-themes"
import { createThemerLoader } from "themercn/loader"

import { FONT_CATALOG_ENDPOINT } from "@/lib/themer"

// Unconditional: the Playground always ships the Themer. A Host app that
// wants it off in some builds passes `null` here instead.
const ThemerLoader = createThemerLoader(() => import("themercn"))

export function PlaygroundThemer() {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <ThemerLoader
      defaultPreset="clean"
      colorMode={resolvedTheme === "dark" ? "dark" : "light"}
      onColorModeChange={setTheme}
      fontCatalogEndpoint={FONT_CATALOG_ENDPOINT}
    />
  )
}
```

The file starts with `"use client"`. Without a theme library, render
`<ThemerLoader />` with no props: the Themer toggles `.dark` on `<html>`
itself. If you skip the optional Step 3 font catalog route below, omit `fontCatalogEndpoint` so the font picker uses its bundled list instead of requesting a missing route.

The font route's path lives in a plain module (`lib/themer.ts`, no
`"use client"`), so a Server Component that imports it gets the string rather
than a client reference:

<!-- recipe: apps/web/lib/themer.ts -->

```ts
/** The route `createFontCatalogRoute` answers on (app/api/themer/fonts/route.ts). */
export const FONT_CATALOG_ENDPOINT = "/api/themer/fonts"
```

**2. The root layout.** `<ThemerHeadScript>` (from `themercn/next`) goes in
`<head>`; the loader goes beside the page, never around it:

<!-- recipe: apps/web/app/layout.tsx -->

```tsx
<head>
  {/* Restores the saved Theme before first paint (README, Next quick
      start). Without a saved Theme, app/clean.css is the first paint. */}
  <ThemerHeadScript />
</head>
<body className="font-sans antialiased">
  <ThemeProvider>
    {children}
    {/* A sibling of the page, never around it. */}
    <PlaygroundThemer />
  </ThemeProvider>
</body>
```

If you set `storageNamespace` on the Themer, pass the same value to
`<ThemerHeadScript storageNamespace="…">`. When using `next-themes`, configure
`<ThemeProvider attribute="class">` so it toggles `.dark` on `<html>` (instead
of `next-themes`'s default `data-theme` attribute).

**3. The font catalog route** (optional; without it the font picker searches
the bundled list of 130 families). `app/api/themer/fonts/route.ts`:

<!-- recipe: apps/web/app/api/themer/fonts/route.ts -->

```ts
import { createFontCatalogRoute } from "themercn/next/server"

export const { GET } = createFontCatalogRoute({
  enabled: true,
  googleFontsApiKey: process.env.GOOGLE_FONTS_API_KEY,
})
```

Set `enabled` to the same switch as the loader: disabled, the route answers
`404` without loading any catalog code. The key is optional and stays on the
server; the package reads no environment variables.

## Vite quick start

From the [Vite smoke app](https://github.com/Jbmanllr/themerCN/tree/main/apps/vite), which turns the Themer on with
`VITE_THEMER=1`. In `src/main.tsx`, render the loader beside your app:

<!-- recipe: apps/vite/src/main.tsx -->

```tsx
const ThemerLoader = createThemerLoader(
  import.meta.env.VITE_THEMER === "1" ? () => import("themercn") : null
)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <ThemerLoader />
  </StrictMode>
)
```

The condition is static, so a build with `VITE_THEMER` unset drops the import
and ships no Themer code. In `vite.config.ts`, a `transformIndexHtml` plugin
inlines the head script under the same condition
(`import { getThemerHeadScript } from "themercn/head-script"`). It builds the
string once, when the plugin is created, and returns it on every request:

<!-- recipe: apps/vite/vite.config.ts -->

```ts
function themerHeadScript(): Plugin {
  // Built once, with the plugin, not on every request.
  const script = getThemerHeadScript()
  return {
    name: "themer-head-script",
    transformIndexHtml: () => [
      { tag: "script", children: script, injectTo: "head-prepend" },
    ],
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_")
  const themer = env.VITE_THEMER === "1"

  return {
    plugins: [react(), tailwindcss(), themer && themerHeadScript()],
  }
})
```

Any other React setup works the same way: render the loader (or `<Themer>`
itself) beside your tree, and put `getThemerHeadScript()` in an inline
`<script>` at the top of `<head>`. The string depends only on
`storageNamespace`: build it once and reuse it rather than on every request.

## Entry points

| Import                 | Exports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Notes                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `themercn`             | `Themer`; types `ThemerProps`, `ThemePreset`, `ThemeDomain`, `ThemeColorTokens`, `PartialThemeColorTokens`, `PartialThemeColorDomain`, `PartialThemeTypographyDomain`, `PartialThemeFramingDomain`, `PartialThemeFinishDomain`, `PartialThemeInteractionDomain`, `ThemeFontSlots`, `CustomShadowModeSpec`, `CustomShadowScale`, `PartialCustomShadowScale`, `AppShellMode`, `FrameEnvelope`, `FrameCap`, `FrameComposition`, `ComponentFamilyId`, `ComponentOverrideId`, `ThemeFamilyOverrides`, `ThemeComponentOverrides`, `ModeScopedValue`, `ThemerExtraColorGroup`, `ThemerExtraColor`, `ThemerLayout`, `ThemerMobileBreakpoint`, `ThemerBreakpoint`, `ThemerTriggerCorner`, `ThemerSidebarSide`, `ThemerToolbarPosition`, `ThemerTheme`, `ThemerColorMode`, `ThemerPreviewTab` | The Themer itself (client only). Usually loaded through the loader.                                                           |
| `themercn/loader`      | `createThemerLoader`, type `ThemerModule`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | About 1 kB. Reaches no Themer code; with `null` nothing of the Themer ships. Inside a frame it loads nothing.                 |
| `themercn/head-script` | `getThemerHeadScript`, type `ThemerHeadScriptOptions`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | A string generator with no imports: safe in a build config or on a server. Build it once per `storageNamespace` and reuse it. |
| `themercn/next`        | `ThemerHeadScript`, type `ThemerHeadScriptProps`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Client component for the root layout's `<head>`.                                                                              |
| `themercn/next/server` | `createFontCatalogRoute`, type `FontCatalogRouteOptions`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Route handler for an App Router `route.ts`.                                                                                   |

ESM only. Every export carries TSDoc, so your editor shows these docs on
hover.

## `<Themer>` props

`createThemerLoader`'s component takes the same props. Every prop is optional.
Pass `presets`, `extraColors`, `previewTabs` and `previewWrapper` as stable,
module-level values: a new identity re-registers or rebuilds them.

| Prop                  | Type                                                           | Default          | Description                                                                                                                                                                                                                                                                                    |
| --------------------- | -------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `defaultPreset`       | `string`                                                       | `"default"`      | The Preset a fresh Themer starts on (nothing saved yet). An unknown id falls back to `"default"`.                                                                                                                                                                                              |
| `presets`             | `readonly ThemePreset[]`                                       | none             | Your Presets, added to the built-in ones. On an id clash yours wins.                                                                                                                                                                                                                           |
| `extraColors`         | `readonly ThemerExtraColorGroup[]`                             | none             | Colour tokens beyond shadcn's: `{ title, description?, colors: [{ key, label }] }`, `key` a kebab-case custom property name without `--`. Edited, exported and imported like the built-in ones.                                                                                                |
| `previewTabs`         | `readonly ThemerPreviewTab[]`                                  | none             | Preview tabs of your own: `{ id, label, component, scroll?, order? }`. Use `React.lazy` components. A built-in id replaces that tab.                                                                                                                                                           |
| `previewWrapper`      | `ComponentType<{ children: ReactNode }>`                       | none             | Wraps your preview tabs (not the built-in ones) with the providers your components need: the Themer renders outside your tree.                                                                                                                                                                 |
| `shortcut`            | `string`                                                       | `"ctrl+shift+e"` | Toggles the Themer. Modifiers `ctrl` (or `control`), `alt` (or `option`), `shift`, `meta` (or `cmd`, `command`), joined with `+`; `ctrl` also matches Cmd on macOS. An unrecognisable shortcut warns in development and keeps the default.                                                     |
| `layout`              | `"workspace" \| "overlay" \| "push" \| "toolbar"`              | `"toolbar"`      | The [Themer layout](#themer-layouts) the Themer opens in. The user's own choice, made in the Themer or Settings, wins over it.                                                                                                                                                                 |
| `mobileBreakpoint`    | `"never" \| "sm" \| "md" \| "lg" \| "xl" \| "2xl" \| "always"` | `"md"`           | Viewport width below which the Themer switches to the mobile drawer (768 px by default). Sidebar layouts enforce a 768 px floor; Toolbar honours `"sm"` and `"never"` in a compact responsive bar. User choice in Settings wins over this default.                                             |
| `showTrigger`         | `boolean`                                                      | `true`           | Shows the floating button. Setting `false` is a strict Host lock that prevents users from re-enabling the button in Settings (pass `triggerBreakpoints={[]}` for a soft default instead).                                                                                                      |
| `triggerBreakpoints`  | `readonly ("xs" \| "sm" \| "md" \| "lg" \| "xl" \| "2xl")[]`   | all six slices   | Viewport slices on which the floating trigger button appears by default. Pass `[]` to hide it by default while letting users re-enable it in Settings. Ignored when `showTrigger={false}`.                                                                                                     |
| `triggerCorner`       | `"top-left" \| "top-right" \| "bottom-left" \| "bottom-right"` | `"bottom-right"` | Physical screen corner for the floating trigger button at a 16 px inset. User choice in Settings wins over this default.                                                                                                                                                                       |
| `sidebarSide`         | `"left" \| "right"`                                            | `"left"`         | Physical edge where sidebar Themer layouts (`workspace`, `overlay`, `push`) dock by default. User choice in Settings wins over this default.                                                                                                                                                   |
| `toolbarPosition`     | `"top" \| "bottom"`                                            | `"top"`          | Viewport edge where the `toolbar` layout anchors by default (`bottom` opens popups upward). User choice in Settings wins over this default.                                                                                                                                                    |
| `themerTheme`         | `"default" \| "active"`                                        | `"default"`      | Appearance of the Themer UI itself: `"default"` keeps its own neutral light/dark theme isolated from the active Theme (while Preview surfaces and the Host page show the active Theme); `"active"` styles the Themer UI with the active Theme. User choice in Settings wins over this default. |
| `zIndex`              | `number`                                                       | `9990` / `10000` | Layer of the trigger and the Themer UI (by default 9990 and 10000). Popups sit one layer above the Themer UI.                                                                                                                                                                                  |
| `storageNamespace`    | `string`                                                       | `"themercn"`     | Prefix of the localStorage keys `<ns>:editor`, `<ns>:preferences` and `<ns>:color-mode`. Give the head script the same value.                                                                                                                                                                  |
| `colorMode`           | `"light" \| "dark"`                                            | none             | Controlled light/dark, for an app with its own mode state. Pass it with `onColorModeChange`; your app keeps the `.dark` class. Unset, the Themer toggles `.dark` on `<html>`, follows changes made by others, and the head script restores the mode on reload.                                 |
| `onColorModeChange`   | `(mode: "light" \| "dark") => void`                            | none             | Called with the mode the user switched to, in controlled mode.                                                                                                                                                                                                                                 |
| `fontCatalogEndpoint` | `string`                                                       | none             | URL of a [font catalog](#font-catalog). Unset, the font picker searches the bundled list in the browser.                                                                                                                                                                                       |

`<Themer>` takes no children and renders nothing on the server, during
hydration and inside an iframe (its own Live preview frames your page).

A `ThemePreset` is `{ id, label, description?, source?, createdAt?, color, typography?, framing?, finish?, interaction?, familyOverrides?, componentOverrides? }`.
`color` holds `{ light, dark, neutralTint?, contrastLevel?, accentChroma?, regionPolarity? }`
where `light` and `dark` map token values by custom property name without `--`
(`primary`, `background`, your extra colours) and need only the keys the Preset
changes: light is laid over the defaults, dark over the Preset's light values.
Optional `typography`, `framing`, `finish`, `interaction`, `familyOverrides`,
and `componentOverrides` layer cleanly on top of the five-domain v2 defaults.

## Saved Themes and the head script

The edited Theme and the Themer's preferences persist in the browser's
localStorage under `<storageNamespace>:editor` and
`<storageNamespace>:preferences` (and, when the Themer owns light/dark,
its mode under `<storageNamespace>:color-mode`); nothing is sent anywhere. The Themer never
writes your source files: copy the Code dialog's CSS into your project to keep
a Theme.

Mount one `<Themer>` per page: two on different namespaces share one set of
stores, so the first renders nothing (a development warning says so).

Without the head script, a reload paints your own Theme first and switches to
the saved edit once the Themer loads after hydration. The head script applies
the saved Theme while the HTML is parsed (and requests its Google Fonts), in
whichever mode the page is in: when your app owns the `.dark` class
(`colorMode`), its own script may set the class before or after this one.
When the Themer owns light/dark, the head script also restores the mode it
saved. With nothing saved, or the Theme override switched off in the Themer,
it changes nothing, so it is safe to render even in builds where the Themer is
off.

## Font catalog

The font picker pages through `fontCatalogEndpoint` with:

```
GET <endpoint>?q=<search>&limit=<n>&offset=<n>[&category=<category>]
```

`category` is one of `sans-serif`, `serif`, `display`, `handwriting`,
`monospace` (left out for all). The answer is:

```ts
{
  fonts: { family: string; category: string; variants: string[]; variable: boolean }[]
  total: number
  offset: number
  limit: number
  hasMore: boolean
}
```

`createFontCatalogRoute` implements it: with `googleFontsApiKey`, the Google
Fonts Developer API list; without one, Google's public catalog. Either is held
in memory a day. If Google fails or takes over 5 seconds, the bundled list
answers, and keeps answering for 60 seconds before Google is asked again. It clamps `limit` to
1–100 (default 50) and `offset` to 0 or more. Any endpoint that answers this
contract works, in any framework.

## Content Security Policy

CSP is your app's job; the package adds no headers. With a CSP, allow:

| Directive         | Source                                       | Why                                                                                       |
| ----------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `style-src`       | `https://fonts.googleapis.com`               | Font stylesheets for the fonts a Theme picks (Themer and head script).                    |
| `font-src`        | `https://fonts.gstatic.com`                  | The font files those stylesheets load.                                                    |
| `style-src`       | `'unsafe-inline'`                            | The Themer injects its CSS as a `<style>` element.                                        |
| `script-src`      | `'unsafe-inline'` or the head script's hash  | The head script is an inline `<script>`.                                                  |
| `frame-ancestors` | `'self'` (and `X-Frame-Options: SAMEORIGIN`) | The Live preview tab frames your own page; a page that refuses framing shows empty there. |

The font catalog route calls Google from your server, not from the browser.

## Keyboard shortcuts

`Ctrl` also matches `Cmd` on macOS. Shortcuts are ignored while focus is in an
input, a textarea or a contenteditable element, and an extra modifier rejects a
match. Users can disable all global shortcuts or customize the open/close
shortcut in **Settings → Shortcuts & Reset**.

| Shortcut       | Action                   | When                                                                |
| -------------- | ------------------------ | ------------------------------------------------------------------- |
| `Ctrl+Shift+E` | Open or close the Themer | Always (change default with `shortcut` or customize in Settings)    |
| `Ctrl+Z`       | Undo                     | Themer open                                                         |
| `Ctrl+Shift+Z` | Redo                     | Themer open                                                         |
| `Ctrl+I`       | Toggle the inspector     | Desktop; in Workspace, a Preview shown and a same-origin Live frame |
| `Esc`          | Exit fullscreen preview  | Fullscreen preview on                                               |

## Styles and browser support

The Themer injects one `<style data-themer-style>` while it is mounted. All of
its CSS (Tailwind's Preflight, shadcn's base rules, the utilities it uses)
sits inside `@scope ([data-themer]) to ([data-themer-host])`: it styles the
Themer UI and nothing else, and your preview tabs render inside
`[data-themer-host]` with your own styles. Its popups render in its own
container, not in `<body>`. By default (`themerTheme: "default"`), the Themer UI
stays in its own neutral light/dark theme while your page and Preview
tabs show the active Theme; switch **Settings → Layout & Display → Themer UI
theme** (or pass `themerTheme="active"`) to have the Themer UI follow the Theme
being edited.

`@scope` with a lower boundary needs Chrome 118, Safari 17.4 or Firefox 146.

Its `@keyframes` are all named `themer-…`, so your own `spin`, `pulse`,
`enter`, `exit` or `accordion-*` animations keep their keyframes while the
Themer is mounted.

Known leaks:

- Your unlayered element rules (for example
  `button { border: 3px dashed red }`) still reach the Themer's elements on
  properties Preflight does not reset, because they win on specificity.
  Layered CSS, which is what Tailwind emits, does not leak.
- Tailwind v4's `@property` registrations (`--tw-shadow`, `--tw-ring-color`,
  …) are document-wide: while the Themer is mounted, those properties are
  registered on your page too, with Tailwind's own syntax and initial values.
  A Tailwind v4 page registers the same ones; on another page, an unset
  `--tw-*` property reads its initial value instead of nothing.

## Themer layouts

How the Themer UI sits on screen while it is open:

- **Workspace**: covers the whole page, the sidebar beside the
  Preview tabs.
- **Overlay**: the sidebar floats over your real page, on the left, with the
  actions at its foot (collapsed to its icon rail, they are in the rail's
  `…` menu). Your page stays usable beside it: it scrolls (Lenis
  included) and takes clicks. The inspector (its toggle is in the sidebar's
  header) works on your real page instead of a Preview.
- **Push**: the sidebar sits beside your real page and shifts it aside
  instead of covering it. See [Push and your page](#push-and-your-page).
  The inspector works on your real page here too.
- **Toolbar** (default): no sidebar; a bar centred at the top of your real
  page holds every control. Colors, Framing, Finish & Depth, and Type & Motion
  each open in their own popup (clicking outside, Escape, its button or another
  group closes it); Code, Import, reset, Guardrails, the Theme override and the
  layout menu are in its `…` menu. The inspector (its toggle is in the bar)
  works on your real page too.

`layout` sets the default. The user switches from the layout menu in the
Themer UI's header (Toolbar: its `…` menu); the choice is saved in `<storageNamespace>:preferences`
and wins over `layout` on the next visit. Switching keeps the Theme, undo
history and open panel (it turns the inspector off), and the sidebar stays
collapsed or expanded across layouts. Expanding or collapsing it is instant.
Collapsed to its icon rail, the sidebar stays usable: each icon opens its
panel in a popup beside the rail, which behaves like the Toolbar's. Sidebar
layouts can dock on either edge (`sidebarSide`), Toolbar can anchor top or
bottom (`toolbarPosition`), and below the effective `mobileBreakpoint`
(default `md` / 768 px; sidebar layouts enforce a 768 px floor while Toolbar
adapts into a compact bar below 768 px) the Themer opens as the bottom drawer.

### Push and your page

The Themer never wraps your app, so Push moves your page with a physical margin
on `<html>`, set to the sidebar's width (320 px expanded, 48 px collapsed).
Like the sidebar, it moves at once, with no animation:

- Docked left (`sidebarSide: "left"`, default): sets `margin-left` and
  `--themer-inset-left` on `<html>`.
- Docked right (`sidebarSide: "right"`): sets `margin-right` and
  `--themer-inset-right` on `<html>`.

The margin and the variable are inline styles on `<html>`. When the Themer
switches sidebar side, closes, switches to another layout, opens as the drawer,
or unmounts, any inline values your app had set for them come back as they were
(including `!important` priority), and the rest are removed.

The Themer UI is laid out left-to-right in every Host direction, with its
sidebar pinned to the chosen physical edge (`left` or `right`). That is why the
margin and the variable are physical, not logical: in a right-to-left page
(`<html dir="rtl">`) Push still shifts the page on the exact side the sidebar
occupies. Host preview tabs keep your page's `dir`.

Two limits, by design:

- **`position: fixed` elements stay on the viewport**, so they sit under the
  sidebar (sticky ones follow the page). Opt one in by offsetting it with the
  matching variable, with a fallback for when the Themer is not in Push:

  ```css
  .my-fixed-left-sidebar {
    left: var(--themer-inset-left, 0px);
  }

  .my-fixed-right-panel {
    right: var(--themer-inset-right, 0px);
  }
  ```

  In Tailwind: `left-[var(--themer-inset-left,0px)]` and
  `right-[var(--themer-inset-right,0px)]`.

- **The viewport does not shrink**, so your breakpoints, media queries and
  viewport units (`100vw`, `w-screen`) do not react to Push. To see the Theme
  at other widths, use the Workspace's Live preview.

## What you can edit

- **Presets & Composable `ApplyScope`**: a searchable, grouped picker (`App
Presets` when Host presets are configured, 15 calibrated `Flagship` Presets
  led by `Clean` including all 8 official shadcn/ui styles, and the 42-preset
  `Classic Catalog` + `default`), previous/next/shuffle, live Hover Preview
  (zero undo-history pollution on dismiss), three 1-click scope shortcuts
  (`Full theme`, `Colors & type`, `Framing & finish`) plus folded per-domain
  locks and a closed-popover partial-scope strip, `Custom mix` provenance
  tooltips, `*` while customized, and single-undo `Reset to <Preset>`.
- **Colors**: 53-entry mood-tabbed visual **Color Palette** swatch grid
  (D1-only apply with Hover Preview), 1-click **Brand Accent** OKLCH seed row
  deriving WCAG AA (`>= 4.5:1`) light and dark `primary`/`primary-foreground`,
  Neutral Tint, Contrast Level, Accent Chroma, Region Polarity (`matched`,
  `synced-sidebar`, `inverted-sidebar`, `inverted-overlays`), whole-palette
  HSL adjustments, and searchable token pickers with Tailwind palette picks.
- **Framing**: 8 canonical 3-token **Container Framing** recipes
  (`e-<envelope> h-<header> f-<footer>`), Macro **App Shell** (`Auto | Docked |
Floating | Inset`), Meso `Envelope × Compatible Caps` composer (50 legal
  compositions with automatic coercion), Control Shape, Density, Border Radius,
  Geometry Precision, and Base Spacing.
- **Finish & Depth**: 7 coupled CMF Finishes, Field Fill, **Borders & Strokes**
  (with pin preservation across Finish switches), Surface Physics Precision,
  and per-mode Shadows.
- **Type & Motion**: Typography Pairing, sans, heading, serif and mono Google
  Fonts (with per-slot dark-mode sync), Optical Tracking, Letter Spacing,
  Motion feel, State Response, Focus Ring, Type Scale, Heading Weight, and
  Icon Stroke.
- **Component Families & Tier 3 Overrides**: a 320 px Contextual Scope Drawer
  covering all 10 plural Component Families (`cards`, `buttons`, `fields`,
  `overlays`, `navigation`, `shell`, `data`, `badges`, `feedback`,
  `conversation`) and 17 curated Tier 3 primitives (`card`, `panel`,
  `button`, `input`, `badge`, `dialog`, `alert`, …) with an inline 3-node
  `Global → Family → Component` Cascade Trace, `"Family-level"` pointers,
  strictly separated 1-undo resets, and 1-click `Copy CSS`.
- **Guardrails**: a persistent split status pill and 3-tab dialog separating
  normative WCAG 2.2 AA/AAA + SC 1.4.11 contrast (`Auto-Fix` / `Fix All`) from
  advisory 4 Physical Laws, Visual Weight Budget (`W`), and APCA beta telemetry
  (`Preview Harmonize` → `Commit Harmonize (1 undo)`), plus 4 non-destructive
  OS A11y simulators (`Reduced Motion`, `Reduced Transparency`, `More Contrast`,
  `Forced Colors`).
- **Actions & Export**: light/dark toggle, undo/redo, universal Import
  (Tailwind v4/v3 CSS, Base62 Share Codes `b...`, shadcn `registry-item.json`,
  or W3C DTCG 2025.10 JSON), the lazy-loaded Code dialog (7-layer Tier A
  Tailwind v4 `globals.css` Full or Minimal Diff with the portable CSS Bridge,
  universal `registry-item.json` with optional 10 Local Primitives —
  `frameProps`, `Container`/`Section`, `Panel`, `CardSurface`, `AppSidebar`,
  `ItemBody`, `Grid`/`Cell`/`GridMark`, `GridVertices`, `Marks`, `Well` — `layout.tsx`,
  dual W3C DTCG 2025.10
  `tokens.json` +
  `themer.resolver.json`, and Base62 Share Codes `b...`), and a switch that
  turns the edited Theme off to compare.
- **Preview & Inspector**: Live (your page in a same-origin frame, at several
  device widths), Cards, Dashboard, Mail, Pricing, Color Palette and Typography
  pages, plus your own tabs; an inspector (`Ctrl+I`) showing configured source
  provenance, pick-only rendered telemetry, primary `"Edit <Component> scope"`
  and secondary `"All <Family>"` jump CTAs alongside colour-token jumps;
  fullscreen.

Below the effective `mobileBreakpoint` (default `md` / 768 px) the Themer opens
as a resizable bottom drawer (non-modal by default, with drag handle, snap
points, actions, Settings, and close button) without the preview.

## Credits and licences

themercn is licensed under the [Apache License 2.0](LICENSE).

Adapted from [tweakcn](https://github.com/jnsahaj/tweakcn) by
[@jnsahaj](https://github.com/jnsahaj), **Apache License 2.0**, commit
`a3b47b37`; modified for themercn. The full licence is in
[LICENSES/tweakcn-Apache-2.0.txt](LICENSES/tweakcn-Apache-2.0.txt) and the
attribution in [NOTICE](NOTICE). The preview pages derive from the
[shadcn/ui](https://github.com/shadcn-ui/ui) examples, MIT
([LICENSES/shadcn-ui-MIT.txt](LICENSES/shadcn-ui-MIT.txt)).

Contributing: see the [repository](https://github.com/Jbmanllr/themerCN/) and the package's
[ARCHITECTURE.md](https://github.com/Jbmanllr/themerCN/blob/main/packages/themer/ARCHITECTURE.md).
