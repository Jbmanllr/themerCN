# themerCN

A live theme editor for shadcn design tokens, plus the demo site used to exercise it.

## Language

**Themer**:
The theme editor package: it edits a shadcn theme's design tokens and applies them live to the page it is mounted on.
_Avoid_: theme editor package, themer package, tweakcn

**Theme**:
A complete set of selections across five orthogonal domains (**Color**, **Typography**, **Framing & Geometry**, **Finish & Depth**, and **Motion & Interaction**), their derived design tokens, and optional **Family Overrides** and **Component Overrides** for light and dark **Color modes**.
_Avoid_: palette, style, skin

**Playground**:
The demo site in this repo, with fictional content, whose screens exist to show every component and **Surface** a **Theme** affects.
_Avoid_: fake website, demo app, sandbox

**Host app**:
Any application that mounts the **Themer**.
_Avoid_: consumer, client app

**Adapter**:
The framework-specific glue that lets a **Host app** built on a given framework mount the React-only **Themer**.
_Avoid_: integration, plugin

**Preset**:
A named **Theme** offered as a starting point, either built into the **Themer** or supplied by a **Host app**.
_Avoid_: template, default theme, shadcn preset (that is a **shadcn style**)

**shadcn style**:
The look baked into the repo's vendored components at install time (Nova, Luma, …); the **Themer** cannot rewrite its markup, only restyle it through tokens and the **CSS Bridge**.
_Avoid_: shadcn preset, Preset

**Themer UI**:
The **Themer**'s own interface in any **Themer layout**: its sidebar or toolbar, header, controls and the popups they open. By default it keeps its own neutral light/dark theme, and can be switched to follow the **Theme** being edited.
_Avoid_: chrome, editor UI, panel

**Preview**:
Any viewport or frame that exists to display the **Theme**: a built-in preview page or the Live view of the **Host app**'s page.
_Avoid_: demo, sample page, surface

**Themed document**:
A page the **Themer** writes the **Theme** onto while the Theme override is on: the **Host app**'s page, or the page loaded in the Live view's frame. It gets the **Theme**'s variables, shadow overrides and fonts, follows every edit, and loses all of them when theming stops; a frame page left behind by navigation is no longer themed.
_Avoid_: injected iframe, target element

**Themer layout**:
How the **Themer UI** is arranged on screen while it is open: **Workspace**, **Overlay**, **Push** or **Toolbar**. The **Host app** sets the default; the user can switch, and the choice is remembered. Small screens always get the same bottom drawer, whatever the **Themer layout**.
_Avoid_: layout (alone; a Host app has its own layouts), mode (that is **Color mode**), view

**Workspace**:
The **Themer layout** that covers the whole page: the sidebar beside the **Preview**. The only **Themer layout** with **Preview** tabs.
_Avoid_: full-screen mode, studio, overlay

**Overlay**:
The **Themer layout** where the sidebar floats over the **Host app**'s real page, which stays usable beside it.
_Avoid_: floating mode; overlay for the whole Themer UI or for **Container Framing** (`immersive`)

**Push**:
The **Themer layout** where the sidebar sits beside the **Host app**'s real page and shifts it aside instead of covering it.
_Avoid_: inset, docked

**Toolbar**:
The **Themer layout** with no sidebar: every control sits in a bar over the **Host app**'s real page, each group of controls opening in its own popup.
_Avoid_: header mode, top bar

## Design token & surface language

### 3-layer model & architecture

**Color mode**:
The light or dark appearance active on a **Themed document**.
_Avoid_: theme, mode (alone when ambiguous), view

**Design Axis**:
A high-level, orthogonal Layer 2 control (such as **Finish**, **Container Framing**, or **Contrast Level**) from which lower-level design tokens are derived automatically.
_Avoid_: preset, mode, setting

**Visual Identity**:
A composable Plane 2 apply scope combining **Color** and **Typography** (labeled `Colors & Type` in the **Themer UI**) without fusing them into a single storage domain.
_Avoid_: skin, look, expression

**Surface Architecture**:
A composable Plane 2 apply scope combining **Framing & Geometry** and **Finish & Depth** (labeled `Framing & Finish` in the **Themer UI**).
_Avoid_: layout theme, skin, shell

**Custom Mix**:
The state produced when a **Theme** combines domains from more than one **Preset** or **Color Palette** via a partial apply scope, keeping per-scope provenance and the last full **Preset** as its reset baseline.
_Avoid_: detached theme, dirty preset, hybrid preset

**Explicit Pin**:
A user- or **Preset**-chosen precision override that survives ordinary **Design Axis** changes until explicitly reset to recipe defaults.
_Avoid_: lock (alone), hard override

**Component Family**:
One of the grouped families covering all vendored UI components, inheriting global **Theme** tokens by default.
_Avoid_: component group, per-component panel

**Family Override**:
A scoped Layer 3 override that customizes tokens for one **Component Family** without changing the rest of the **Theme**, distinct from a narrower **Component Override**.
_Avoid_: component theme, local variant

**Component Override**:
A curated Tier 3 scoped override that customizes tokens for a single component beneath its **Component Family**, inheriting from its **Family Override** and global **Theme**.
_Avoid_: Family Override, instance class, per-component panel

**CSS Bridge**:
The consuming-side stylesheet layer that maps a **Theme**'s global and scoped tokens onto untouched vendored components.
_Avoid_: override sheet (the Themer's internal shadow sheet), style patch

**Local Primitive**:
An opt-in consumer wrapper outside the vendored component set (`frameProps`, `<Container>`/`<Section>`, `<Panel>`/`<PanelSurface>`, `<CardSurface>`, `<AppSidebar>`, `<ItemBody>`, `<Grid>`/`<Cell>`/`<GridMark>`, `<GridVertices>`, `<Marks>`, `<Well>`) used when an **App Shell**, **Page Sections**, partitioned grids or corner marks, **Container Framing**, or a sunken cavity requires structure stock components do not carry.
_Avoid_: vendored component, widget

**Guardrails**:
The live quality checker inside the **Themer UI** that monitors accessibility contrast, physical-law contradictions (with one-click Harmonize), and the **Visual Weight Budget**.
_Avoid_: Health, linter, validator

**Visual Weight Budget**:
The non-blocking cumulative relief score (`W`) across borders, **Elevation**, **Surface Contour**, **Control Bevel**, **Specular Rim**, and **Material**, signalling when stacked effects exceed visual restraint.
_Avoid_: Emphasis Budget, budget `E`, complexity score

### Color & contrast

**Color**:
The atomic **Theme** domain governing palette tokens, **Neutral Tint**, **Accent Chroma**, **Contrast Level**, and **Region Polarity**.
_Avoid_: skin, theme

**Color Palette**:
A reusable light/dark color token set (_Palette chromatique_) applied independently of **Typography**, **Framing & Geometry**, **Finish & Depth**, and **Motion & Interaction**.
_Avoid_: Preset, skin, theme

**Neutral Tint**:
The subtle chromatic cast applied across a **Theme**'s neutral ramp (automatic from the primary accent, achromatic neutral, warm, cool, sage, or mauve).
_Avoid_: Neutral Hue, Base Color (for this axis), Gray Tone

**Accent Chroma**:
The perceptual colorfulness of accent tokens along the OKLCH chroma axis (`monochrome`, `muted`, `balanced`, or `vivid`).
_Avoid_: Accent Vibrancy, Accent Saturation

**Contrast Level**:
The target foreground-to-surface contrast tier (`soft`, `standard`, or `high`) that governs text contrast, non-text UI separation, and high-contrast focus defaults.
_Avoid_: Contrast Step, Contrast Scale

**Region Polarity**:
Whether secondary regions of a **Themed document** (such as the sidebar or floating overlays) match the canvas **Color mode**, invert against it, or derive non-destructive aliases via `synced-sidebar`.
_Avoid_: Region Mode, Chrome Polarity, Section Theme

### Typography

**Typography**:
The atomic **Theme** domain governing font slots, pairings, optical tracking, type scale, weights, and icon stroke (compact `Type`).
_Avoid_: skin, text theme

### Framing & geometry

**Framing & Geometry**:
The atomic **Theme** domain governing three-scale spatial architecture across **App Shell**, **Container Framing**, **Control Shape**, **Corner Shape**, radius, spacing, and density (compact `Framing`).
_Avoid_: layout, shell

**App Shell**:
The Macro chrome scale of **Framing & Geometry** (`auto`, `docked`, `floating`, or `inset`) governing the **Host app**'s viewport-level sidebar chrome, independent of **Themer layout** and **Container Framing**.
_Avoid_: framing, Themer layout, shell (alone when ambiguous)

**Page Sections**:
Style-agnostic, consumer-composed editorial `<Section>` (background tone, vertical padding, and optional full-width horizontal band rules via `ruled`) and `<Container>` (max-width + side gutter) layout primitives (ADR 0004 Namespace 4: `data-section`, `data-section-ruled`, `data-container`) paired with a single architectural line & marks engine — pure-CSS `<Grid>`/`<Cell pattern>`/`<GridMark>` (supporting clip-owned `edges="inline"` vertical rails for ruled bands and Geist-style vertical seam collapse across stacked square and inline grids), standalone `<Marks>`, opt-in `<GridVertices>`, and transversal `data-rules`/`data-edges`/`data-cols` on `ItemGroup`/`Table`/`Accordion` — that read Theme color and border tokens without coupling page layout to the global **Theme** (`data-ui-*`) or Meso **Container Framing**.
_Avoid_: Card framing, section card, box framing

**Component Anatomy**:
The fixed semantic slot inventory inside a component (such as a card's header, content, and footer), unchanged across **Container Framings**.
_Avoid_: framing, shell, layout

**Container Framing**:
The Meso spatial partition of a container's **Component Anatomy** into `(Envelope × Header Cap × Footer Cap)` over five envelopes (`unified`, `nested`, `split`, `immersive`, `open`) and seven compatible caps (`integrated`, `nested`, `segmented`, `outboard`, `detached`, `sleeve`, `immersive`), with eight named one-click recipes (`unified`, `nested`, `segmented`, `outboard`, `detached`, `open`, `sleeve`, `immersive`).
_Avoid_: framing mode, shell, layout, anatomy; `floating` (for Cap #7; use `immersive`), `sheet` (use `unified`), `tray` (use `nested`), `overlay` (use `immersive`)

**Control Shape**:
The silhouette proportion of interactive controls: `matched` to the container radius scale or `pill` (capsule).
_Avoid_: Corner Shape, radius style

**Corner Shape**:
The geometric curvature of corners (`round` circular arc, `squircle` continuous superellipse, or `chamfer` 45-degree cut), distinct from **Control Bevel** and **Control Shape**.
_Avoid_: corner bevel, Control Shape

### Finish, surface & depth

**Finish & Depth**:
The atomic **Theme** domain and **Themer UI** panel grouping **Finish**, **Field Fill**, strokes/borders, mode-aware shadows, and surface physics (may shorten to `Finish` only in space-constrained bars).
_Avoid_: Surface (as a panel name), skin

**Surface**:
A background plane that carries content or controls, such as the page canvas, a card, a popover, or a sunken well.
_Avoid_: panel, layer (alone), Preview

**Finish**:
A Layer 2 coupled surface-physics profile (`flat`, `minimal`, `soft`, `machined`, `glazed`, `molded`, or `graphic`) that sets coordinated defaults for **Material**, **Elevation**, **Dark Elevation**, **Surface Contour**, **Control Bevel**, and **Specular Rim**.
_Avoid_: style, material (alone), or **Preset** names (`classic`, `luminous`, `tactile`, `ink`)

**Material**:
The Layer 3 optical transmission medium of a **Surface**: `opaque`, `frosted`, or `liquid-glass`.
_Avoid_: Finish, translucency, glassmorphism

**Surface Depth**:
The signed macro Z-plane of a **Surface** relative to the canvas: `sunken` (local cavities only, never on floating portals), `flush`, `raised`, or `floating`.
_Avoid_: Elevation (for negative depth), emboss

**Elevation**:
The unsigned separation mechanism (`none`, `subtle`, `soft`, `diffused`, `stepped`, or `hard`) used to lift a `raised` or `floating` **Surface** above its parent plane.
_Avoid_: Surface Depth, shadow (alone)

**Dark Elevation**:
The separation strategy applied to raised **Surfaces** in dark **Color mode**: `luminance-step`, `border-rim`, or `shadow`.
_Avoid_: dark shadow, dark mode elevation

**Surface Contour**:
The micro-curvature across a raised **Surface**'s face (`flat` or convex `pillow`); never concave.
_Avoid_: emboss, Surface Depth

**Control Bevel**:
The directional edge lighting and tactile press travel on interactive controls (`none`, `subtle`, `machined`, or `press`).
_Avoid_: corner bevel, chamfer, affordance

**Specular Rim**:
The directional light-catching highlight along a **Surface**'s or control's exposed edge (`off`, `subtle`, or `crisp`).
_Avoid_: glare, border (alone)

**Field Fill**:
The visual treatment of data-entry fields (`outlined`, `filled`, `underlined`, or `ghost`), scoped strictly to form fields rather than buttons or toggles.
_Avoid_: Control Fill, input style

### Motion & interaction

**Motion & Interaction**:
The atomic **Theme** domain governing motion tempo, **State Response**, and focus-ring treatment.
_Avoid_: animation preset

**State Response**:
The visual reaction of an interactive element to pointer and keyboard states (`surface-tint`, `border-brighten`, `press-depress`, `lift`, or `invert`).
_Avoid_: Interaction Feedback, hover style
