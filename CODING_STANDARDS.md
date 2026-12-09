# Coding Standards

Review checklist for `code-review`. Skip anything already enforced mechanically
by ESLint, TypeScript, `floor-guard`, `register-check`, or `test:repo`. Every
standard below is a judgement call grounded in [`GLOSSARY.md`](GLOSSARY.md),
[`AGENTS.md`](AGENTS.md), [`TESTING.md`](TESTING.md),
[`packages/themer/ARCHITECTURE.md`](packages/themer/ARCHITECTURE.md), and
[`docs/adr/`](docs/adr/).

## 1. Trust-boundary validation & type narrowing

- **Validate at the boundary.** Parse untrusted JSON, `localStorage`, URL,
  share-code, CSS import, and fetch payloads before trusting their shape. Guard
  dynamic keys against prototype pollution with `Object.create(null)`,
  `Object.hasOwn`, and explicit allowlists; parse into domain types instead of
  casting raw inputs with `as T`.
- **Narrow instead of asserting.** Use `satisfies`, verifying `isX` type
  guards, and narrowed local bindings over `as` or `!`.
- **Narrowly permitted exceptions:** CSS custom-property
  `style as CSSProperties`, typed `Object.keys`/`Object.entries` over closed
  record maps, and bounds-proven reads required by `noUncheckedIndexedAccess`.
  Flag every other cast or non-null assertion in production code.

## 2. Single canonical rule & orthogonal transforms

- **Keep one owner per rule.** Route consumers through the canonical function,
  schema, registry, or regex rather than copying logic across modules (for
  example `resolvePreset` in `config/presets.ts`, `isOnPreset`,
  `PREFERENCE_SCHEMA`, and shared token allowlists).
- **Keep transforms orthogonal and baseline-relative.** Derive **Design Axis**,
  **Color mode**, and W3C DTCG resolver outputs relative to the active
  **Preset** baseline and active **Color mode** — resolve against the active
  mode and baseline instead of hardcoding `"light"` or assuming `"standard"` or
  `"balanced"`.
- **Avoid cross-axis leakage.** Ordinary **Design Axis** switches never erase
  **Explicit Pins**, **Family Overrides**, **Component Overrides**, or unrelated
  **Color mode** tokens (unpinned fields fall back read-only from active
  **Finish**/axis defaults, and incompatible states such as `motion: "instant"`
  clamp non-destructively); pin clearing happens only through explicit
  single-undo reset actions.

## 3. React state purity, UI/filter coherence & CSS cascade

- **Pure React state updaters.** Keep `setState` updaters pure; trigger Zustand
  store writes and DOM side effects in event handlers or committed effects,
  never inside a `setState` callback.
- **Minimal effects and narrow selectors.** Derive state during render and
  handle user actions in event handlers rather than chaining `useEffect`.
  Subscribe to Zustand stores with narrow per-field selectors so unrelated edits
  skip re-renders.
- **Coherent badges and filters.** Drive summary indicators (such as
  `GuardrailsStatusPill` counts and warning dots) and their dialog list/filter
  predicates from the same rule so counts always match visible rows.
- **CSS cascade and font binding.** Place **CSS Bridge** rules in the intended
  `@layer` (`themer-bridge` vs `components`), preserve
  `@scope ([data-themer]) to ([data-themer-host])` isolation, and bind font CSS
  variables on the element where `:root` and downstream consumers resolve them.

## 4. Domain language, `pre-release` simplicity & boundaries

- **Use domain language.** Match [`GLOSSARY.md`](GLOSSARY.md) terms in APIs, UI
  copy, comments, and docs (**Themer**, **Theme**, **Preset**, **Host app**,
  **Playground**, **Themer layout**, **Design Axis**, **Component Family**,
  **Family Override**, **CSS Bridge**, **Guardrails**).
- **Replace in place while `pre-release`.** Per [`AGENTS.md`](AGENTS.md),
  replace interfaces and persisted shapes in place and update every caller; omit
  legacy aliases, migration shims, dual reads/writes, and old-format fallbacks.
- **Respect repository boundaries.** Keep `packages/ui` and vendored
  `packages/themer/src/components/preview/examples/` untouched (fix from the
  consuming side); preserve `"sideEffects": false`, isolated package entries
  ([`packages/themer/ARCHITECTURE.md`](packages/themer/ARCHITECTURE.md)), the
  four DOM attribute namespaces
  ([`ADR 0004`](docs/adr/0004-dom-attribute-namespaces.md)), and synchronized
  README recipes and `Clean` **Flagship Preset** snapshots.
- **Verify shared-path cost.** Any edit touching a path in
  [`ADR 0002`](docs/adr/0002-shared-paths-and-cost-contracts.md) stays within
  [`TESTING.md`](TESTING.md)'s Quality register caps and updates affected count
  tests in the same change.
