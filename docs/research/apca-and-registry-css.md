# APCA-W3 Licensing & Math + `shadcn` CLI `registry-item.json` CSS Merger

Primary-source investigation for [issue #213](https://github.com/Jbmanllr/themerCN/issues/213).

## Executive Summary

1. **APCA-W3 in Apache-2.0 `themercn`:**
   - **Do NOT depend on `apca-w3` on npm.** Despite referencing the W3C Software and Document License (which in unmodified form is ASF Category A), `Myndex/apca-w3/LICENSE.md` **rewrites** the W3C license text and overlays custom field-of-use exclusions, a no-modification rule, a forced-upgrade duty, a right-to-audit clause, revocability on file withdrawal, an AGPL-3.0 fallback, and a runtime dependency on `colorparsley@0.1.8` (`AGPL v3`, 1.32 MB unpacked). That places `apca-w3` squarely in **ASF Category X** and makes it incompatible with `themercn`'s `Apache-2.0` license.
   - **Clean-room math vs. pending patent:** Implementing the frozen `0.0.98G-4g-base-W3` equation clean-room in TypeScript (reusing `culori@4.0.2`, already a `themercn` dependency) eliminates copyright and AGPL-3.0 exposure and costs **476 B minified / 328 B gzip** (vs. **10,203 B min / 4,391 B gzip** for `calcAPCA` + `colorparsley`, or **3,232 B min / 1,442 B gzip** for `APCAcontrast` + `sRGBtoY`). Major MIT/BSD projects (`color.js`, Chrome DevTools) ship clean-room `0.0.98G-4g` implementations. However, clean-room code does **not** clear patent claims: Andrew Somers filed **W3C Patent Disclosure #174** (`essential`, `pending`, web-content-only scope) and **US Patent Application `2023/0316596 A1`** (filed 2023-03-22, published 2023-10-05, no grant listed as of investigation), and W3C's 2026-09-10 WCAG 3.0 Working Draft still lists the contrast algorithm as undecided. If `themercn` ships APCA, treat it as an **advisory perceptual metric alongside normative WCAG 2.2**, always display signed polarity (`Lc -60` / `Lc 60`), never claim "WCAG 3 Compliant", do not use Myndex logos, and record the pending-patent risk (or request a written Apache-2.0 waiver from `legal@myndex.com`).
2. **`shadcn@latest add` (`shadcn@4.24.1`, `shadcn-ui/ui@c666d3cf`) PostCSS CSS merger:**
   - Local one-command installs (`npx shadcn@latest add ./theme.json`) work natively (`fetchRegistryLocal`). A theme export **must** declare `"type": "registry:theme"` (or `"registry:style"`) so `shouldOverwriteCssVars` sets `overwriteCssVars: true`; otherwise existing `:root`/`.dark`/`@theme inline` variables in `globals.css` are never updated.
   - Execution order is `updateFiles` (optional wrapper TSX) → `updateCss` (`transformCssVars` first, `transformCss` second).
   - **Verified merger bugs & strict generator rules** (confirmed by source inspection and empirical PostCSS runs against upstream `update-css.ts` and `update-css-vars.ts`):
     - **Never nest `&` selectors inside `:where(...)` or any selector starting with `:`** — `update-css.ts:590` uses `selector.replace(/^([^:]+)/, ...)` which fails to match leading `:` and silently overwrites the base rule.
     - **Never nest non-`&` child selectors or `@media` inside a selector object** — both are hoisted to the parent container as detached/corrupted sibling `Rule`s (`update-css.ts:587-593`).
     - **Always emit flat, single-line, double-quoted selectors** directly under `@layer components` or `@media (...)` (exact raw-string `node.selector === selector` matching).
     - **`@media` queries (`forced-colors`, `prefers-reduced-transparency`, `prefers-contrast`, `prefers-reduced-motion`, `hover: none`)** merge **cleanly and idempotently** both directly under `@layer components` (respects `@layer utilities` precedence) and at top level (unlayered; overrides utilities).
     - **`@property` at top level duplicates on every re-run** (`update-css.ts:443` creates a `Rule`, but PostCSS re-parses it as an `AtRule`, so Run 2 misses and appends a duplicate); nesting `@property` inside `@layer` throws `CssSyntaxError`. For idempotent `@property` declarations, emit a companion `registry:file` CSS asset imported via `'@import "./<name>.css"': {}`.
     - **Keep `cssVars.light`/`dark` to standard colors (`oklch`/`hsl`/`rgb`/`#`) and `radius` only** — `updateThemePlugin` (`update-css-vars.ts:454-485`) does not recognize `color-mix(...)`, `oklab(...)`, `light-dark(...)`, or non-color custom properties and emits self-referential `--var: var(--var);` cycles in `@theme inline`. Place `color-mix(...)` and non-color custom properties in `css[":root"]` / `css[".dark"]`, which merges idempotently after `transformCssVars`.
     - **Never emit raw CSS strings, arrays, or `@theme inline` inside `css`** (strings duplicate declarations on re-run; arrays emit numeric `0:`/`1` selectors; `@theme inline` throws `CssSyntaxError`).
     - **Optional wrapper TSX `files`** should use `"type": "registry:component"` with `"target": "@components/..."` so `update-files.ts` runs import/RSC/TSX transformers; reserve `"type": "registry:file"` for raw non-transformed assets (such as a companion `@property` stylesheet).

---

## Part 1: APCA-W3 Licensing, Exact Math, and Footprint in an Apache-2.0 Package

### 1.1 `themercn`'s License Posture

Verified directly in this repository:
- `packages/themer/LICENSE`: **Apache License, Version 2.0** (January 2004). Grants every downstream recipient a perpetual, worldwide, irrevocable copyright (§2) and patent (§3) license to modify, sublicense, and distribute for any purpose, commercial or non-commercial.
- `packages/themer/package.json`: `"license": "Apache-2.0"`, `"sideEffects": false`, runtime dependency `"culori": "4.0.2"` (MIT).
- `packages/themer/NOTICE` and `packages/themer/LICENSES/`: currently attribute only ASF Category A permissive sources (`tweakcn` under Apache-2.0; `shadcn/ui` examples under MIT).
- `packages/themer/src/utils/contrast-checker.ts`: currently implements WCAG 2.x relative luminance contrast via `culori.wcagLuminance()`.

### 1.2 Why `apca-w3` Cannot Be Included as an Apache-2.0 Dependency

Primary sources inspected:
- `Myndex/apca-w3` @ [`6c5c066cf0c853507930a4239b129283b8e05353`](https://github.com/Myndex/apca-w3/tree/6c5c066cf0c853507930a4239b129283b8e05353) (`LICENSE.md`, `package.json`, `src/apca-w3.js`, `docs/minimum_compliance.md`) — npm `apca-w3@0.1.9` (published `2022-07-04`).
- `Myndex/SAPC-APCA` @ [`cbd08bf26b792438a6b45bde217fb03f55d2f8ff`](https://github.com/Myndex/SAPC-APCA/tree/cbd08bf26b792438a6b45bde217fb03f55d2f8ff) (`LICENSE.md`, `documentation/ImportantChangeNotices.md`).
- `Myndex/colorparsley` — npm `colorparsley@0.1.8` (`LICENSE.md`, npm metadata).
- W3C Software and Document License: [2015 version (`W3C-20150513`)](https://www.w3.org/copyright/software-license-2015/) and [2023 version](https://www.w3.org/copyright/software-license-2023/).
- Apache Software Foundation 3rd Party License Policy: [`https://www.apache.org/legal/resolved`](https://www.apache.org/legal/resolved).
- Open Source Initiative Open Source Definition: [`https://opensource.org/osd`](https://opensource.org/osd).

#### Standard W3C Software and Document License vs. `Myndex/apca-w3/LICENSE.md`

The **unmodified** W3C Software and Document License (`W3C-20150513` / 2023) is a permissive license listed in **ASF Category A** ("Apache-like", compatible with Apache-2.0 provided the notice and modification copyright statement are retained). Its operative grant states:

> "Permission to copy, **modify**, and distribute this work, **with or without modification, for any purpose** and without fee or royalty is hereby granted..." ([w3.org/copyright/software-license-2015](https://www.w3.org/copyright/software-license-2015/))

However, **`apca-w3` is NOT licensed under the unmodified W3C Software and Document License.** In `Myndex/apca-w3`:
- `package.json:65` declares `"license": "Limited W3 License"` (non-SPDX; GitHub reports `NOASSERTION`).
- `LICENSE.md:138-145` prefixes the W3C text with *"THE FOLLOWING LIMITED LICENSE IS SUBJECT TO THE ABOVE LISTED LIMITATIONS AND EXCLUSIONS"* and **rewrites the W3C grant clause itself** to:
  > "Permission to copy this work **without modification**, except as needed for integration to a specific language or environment, for any purpose **other than those specifically excluded**, and thereafter without fee or royalty is hereby granted..."

Every restriction overlaid by `Myndex/apca-w3/LICENSE.md` conflicts directly with Apache-2.0, the Open Source Definition (OSD), and ASF Category A/B policy:

| Clause in `Myndex/apca-w3/LICENSE.md` | Exact Restriction | Conflict with Apache-2.0 / OSD / ASF |
|---|---|---|
| Field-of-use & commercial restriction (lines 10, 41-54, 86-111) | Web-content WCAG guidelines only; prohibits medical, clinical, human safety, aerospace, transportation, military, and non-web uses; prohibits commercial use outside the W3 cooperative agreement without a signed commercial license. | Violates **OSD #6** (No Discrimination Against Fields of Endeavor) and Apache-2.0 §2 ("any purpose"); explicitly **ASF Category X** ("Field of use restrictions" & "Non-commercial licenses"). |
| Right to audit code (lines 56-57) | Commercial or paywalled apps integrating APCA must grant Myndex Research free access on request to verify operations. | Imposes downstream obligations forbidden by Apache-2.0 and unacceptable to open-source library consumers (cf. [`Myndex/apca-w3` Discussion #12](https://github.com/Myndex/apca-w3/discussions/12)). |
| No alteration; keep current (lines 59-69) | Forbids modifying essential code or constants; requires shipping the latest stable `apca-w3` on major releases and latest non-breaking branch on minor/patch releases. | Violates **OSD #3** (Derived Works) and Apache-2.0 §2. |
| Withdrawn assets / revocability (lines 117-132) | *"license for use is revoked when any such asset is removed from this repository."* | Contradicts Apache-2.0 §2 (*irrevocable* license grant). |
| Non-W3 fallback license (line 36) | *"Any files, or use cases of files, not under the W3 cooperative agreement are licensed under the AGPU v3 License"* (typo for **AGPL v3**, confirmed in `SAPC-APCA/documentation/ImportantChangeNotices.md:117` and [`Myndex/apca-w3` Discussion #12](https://github.com/Myndex/apca-w3/discussions/12)). | **AGPL-3.0 is ASF Category X** ("Places restrictions on larger works") and incompatible with distributing inside an Apache-2.0 library. |
| Transitive dependency `colorparsley@^0.1.8` (`package.json:88`) | `colorparsley@0.1.8` declares `"license": "AGPL v3"` and ships full GNU AGPL v3 text in `LICENSE.md`. (`apca-w3/LICENSE.md:19` asserts it is folded into the Limited W3 License when used with APCA-W3, which is itself non-OSD Category X.) | Automatically trips SPDX / OSS compliance scanners as AGPL-3.0 + non-SPDX `"Limited W3 License"`. |
| Main repo `Myndex/SAPC-APCA/LICENSE.md` (lines 10-11) | *"Registered Beta Testers OR Personal use only is permitted unless authorized in writing."* | Non-open-source; unusable in any redistributed package. |
| Trademark & UI compliance rules (`LICENSE.md:12, 71-77`, `docs/minimum_compliance.md`) | Asserts trademarks over "APCA", "SAPC", "SACAM", "Advanced/Accessible Perceptual Contrast Algorithm", "Readability Contrast", and logos; requires polarity indication, disclaimers, "Why APCA" links, and forbids claiming "WCAG 3 Compliant". | Trademarks are separate from copyright licenses (Apache-2.0 §6 also excludes trademark grants), but claiming "APCA Compliant"/"Certified" or using logos without permission creates trademark exposure. |

### 1.3 Clean-Room Implementation: Copyright vs. Patent vs. Trademark Analysis

When evaluating a **clean-room TypeScript implementation** of the `0.0.98G-4g-base-W3` equation (reusing `culori` already in `themercn`), three separate legal regimes apply:

1. **Copyright — Clear with clean-room code:**
   - Copying `Myndex/apca-w3/src/apca-w3.js` (or its font lookup tables) is subject to `Myndex/apca-w3/LICENSE.md`.
   - Independently implementing the 15-constant mathematical equation `0.0.98G-4g-base-W3` does not copy Myndex's copyrighted source expression or pull in AGPL-3.0 `colorparsley`.
   - Precedent in major permissively licensed OSS projects:
     - **`color.js`** ([`src/contrast/APCA.js`](https://github.com/color-js/color.js/blob/main/src/contrast/APCA.js), **MIT**, authored by Lea Verou & W3C Technical Director Chris Lilley) ships a 112-line clean-room implementation of `0.0.98G-4g`.
     - **Chrome DevTools** ([`front_end/core/common/ColorUtils.ts`](https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/core/common/ColorUtils.ts), **BSD-3-Clause**) ships a clean-room `contrastRatioAPCA` + `luminanceAPCA`; in commit [`ceafbbe`](https://github.com/ChromeDevTools/devtools-frontend/commit/ceafbbec06458526a327c1ed676de3668b364e3a) (2026-04-15), Chrome moved APCA from an experiment to an opt-in setting while keeping WCAG 2 as default because *"WCAG 3 has not decided on a contrast algorithm yet."*
     - By contrast, **`culori`** ([`Evercoder/culori#177`](https://github.com/Evercoder/culori/issues/177)) declined to bundle APCA due to Myndex's license obligations and W3C draft instability.

2. **Patents — Residual Pending-Patent Risk (NOT cleared by clean-rooming):**
   - **W3C Patent Disclosure #174** ([`w3.org/standards/licensing/patents/174/`](https://www.w3.org/standards/licensing/patents/174/), disclosed 2021-05-05 by Andrew Somers, Type/State: `pending`, Scope: `essential`, Specification: WCAG 3.0 Visual contrast):
     > *"Final wording of claims pending. Use for any application or use case other than web based content shall be excluded from any licensing. The licensing to W3 shall be narrow in scope to web based content only."*
   - **US Patent Application `US 2023/0316596 A1`** (*"Spatially Aware System and Method to Determine Perception of Supra-Threshold Visual Lightness Contrast with Adjustable Adapting Field, Associated Systems and Methods for Perceptually Uniform Calculation of Visual Contrast of Text and Non-Text Content, with Accommodation for Color Vision Deficiency"*, filed 2023-03-22, published 2023-10-05, inventor Andrew Michael Somers — publicly cited by Somers in [`w3c/wcag3#10`](https://github.com/w3c/wcag3/issues/10) on 2025-03-09; [Justia listing](https://patents.justia.com/inventor/andrew-michael-somers)). As of this investigation, public USPTO/Justia inventor listings show `20230316596` as a pending **Application** (not a granted patent).
   - **W3C WCAG 3.0 status (2026-09-10 Working Draft):** [`w3.org/TR/wcag-3.0/`](https://www.w3.org/TR/wcag-3.0/) explicitly states in Editor's Notes under *Text contrast sufficient (minimum)* and *(enhanced)*: *"The contrast algorithm used in WCAG 3 is yet to be determined."* Furthermore, [`w3c/wcag3/LICENSE.md`](https://github.com/w3c/wcag3/blob/main/LICENSE.md) licenses WCAG 3 drafts under the **W3C Document License** (not the W3C Software and Document License), and APCA itself was removed from WCAG 3 Working Drafts after the 2021-12-07 draft (tracked under [`w3c/wcag3#158`](https://github.com/w3c/wcag3/issues/158) and [`w3c/wcag3#10`](https://github.com/w3c/wcag3/issues/10)).
   - **Author's stated intent vs. binding grant:** Somers has stated publicly in [`w3c/silver#266`](https://github.com/w3c/silver/issues/266) (2023-11-05, 2025-03-10), [`w3c/wcag3#10`](https://github.com/w3c/wcag3/issues/10) (2025-03-09), and [`WICG/proposals#55`](https://github.com/WICG/proposals/issues/55) (2024-05-29) that the patent application is defensive against patent trolls, that the APCA Readability Criterion is intended to remain free to use for web content, and that *"we have been issuing more permissive licenses on request as needed."* However, GitHub comments are not an irrevocable Apache-2.0 patent grant, and Apache-2.0 §3 only licenses patents licensable by contributors — not third-party patent applicants.

3. **Trademarks & UI presentation:**
   - Do **not** use Myndex logos (`APCA` / `Powered by APCA`) or claim `"WCAG 3 Compliant"` or `"APCA Certified"`.
   - Always render signed polarity (`Lc -60` for light-on-dark, `Lc 60` for dark-on-light — or explicit `WoB`/`BoW`), identify the version (`0.0.98G-4g`), and position it as an **advisory perceptual contrast preview** alongside normative **WCAG 2.2** contrast ratios.

**Decision implication for `themercn`:**
- **Never** install `apca-w3` or `colorparsley` as dependencies of `themercn`.
- **Two viable paths for the contrast engine:**
  - **Path A (Recommended for `pre-release`):** Ship a clean-room `0.0.98G-4g` TypeScript implementation (~476 B min / 328 B gzip, reusing `culori`) labeled as an advisory beta metric alongside normative WCAG 2.2, matching the precedent of MIT `color.js` and BSD Chrome DevTools, while documenting the pending-patent status (`US 2023/0316596 A1` / W3C Disclosure #174) in an ADR. Optionally email `legal@myndex.com` for an explicit written permissive grant if strict enterprise patent-clearance is desired before `1.0`.
  - **Path B (Zero patent risk):** Ship WCAG 2.2 + a purely patent-unencumbered perceptual lightness delta (e.g. OKLab `ΔL` via `culori`), deferring APCA until W3C finalizes a royalty-free WCAG 3 contrast method.

### 1.4 Exact Verified Math (`APCA-W3 0.0.98G-4g-base-W3`)

Verified directly against [`Myndex/apca-w3/src/apca-w3.js`](https://github.com/Myndex/apca-w3/blob/6c5c066cf0c853507930a4239b129283b8e05353/src/apca-w3.js) (lines 146-269, 623-650, 729-740), [`docs/APCA-W3-LaTeX.md`](https://github.com/Myndex/apca-w3/blob/6c5c066cf0c853507930a4239b129283b8e05353/docs/APCA-W3-LaTeX.md), and [`Myndex/SAPC-APCA/documentation/simplified_apca_formula.md`](https://github.com/Myndex/SAPC-APCA/blob/cbd08bf26b792438a6b45bde217fb03f55d2f8ff/documentation/simplified_apca_formula.md) (constants frozen `2021-02-15`).

#### Constants (`SA98G`)

| Constant | Value | Meaning |
|---|---:|---|
| `mainTRC` ($S_{trc}$) | `2.4` | Simple monitor power-curve exponent (**NOT** the piecewise IEC 61966-2-1 sRGB EOTF used by WCAG 2.x!) |
| `sRco` | `0.2126729` | sRGB red luminance coefficient |
| `sGco` | `0.7151522` | sRGB green luminance coefficient |
| `sBco` | `0.0721750` | sRGB blue luminance coefficient |
| `normBG` ($N_{bg}$) | `0.56` | Background exponent, normal polarity (dark text on light bg, `BoW`) |
| `normTXT` ($N_{tx}$) | `0.57` | Text exponent, normal polarity (`BoW`) |
| `revTXT` ($R_{tx}$) | `0.62` | Text exponent, reverse polarity (light text on dark bg, `WoB`) |
| `revBG` ($R_{bg}$) | `0.65` | Background exponent, reverse polarity (`WoB`) |
| `blkThrs` ($B_{thrsh}$) | `0.022` | Black soft-clamp threshold |
| `blkClmp` ($B_{clip}$) | `1.414` | Black soft-clamp exponent |
| `scaleBoW`, `scaleWoB` ($W_{scale}$) | `1.14` | Polarity scale factor (identical in `0.0.98G-4g`) |
| `loBoWoffset`, `loWoBoffset` ($W_{offset}$) | `0.027` | Low-contrast offset subtracted from magnitude |
| `deltaYmin` | `0.0005` | Minimum luminance difference noise gate |
| `loClip` ($W_{clamp}$) | `0.1` | Minimum raw `|SAPC|` clip threshold (minimum nonzero `|Lc|` is `(0.1 - 0.027) * 100 = 7.3`) |

> **Critical implementation warning (`culori` integration):** Do **not** feed `culori.wcagLuminance()` into `APCAcontrast()`. `wcagLuminance()` uses the piecewise WCAG 2.x transfer function (`c <= 0.03928` or `0.04045` linear toe) and rounded coefficients (`0.2126 / 0.7152 / 0.0722`), which produces divergent dark-mode values. Convert parsed colors to `culori.converter("rgb")` (`r, g, b ∈ [0, 1]`, clamped to sRGB gamut) and compute $Y_s$ with `2.4` and `0.2126729 / 0.7151522 / 0.0721750`.

#### Exact 4-Step Algorithm

1. **Optional foreground alpha compositing** (`src/apca-w3.js:729-740`): if text/foreground has $\alpha \in [0, 1)$, composite over opaque background in gamma-encoded sRGB:
   $$C_{\text{out}} = C_{\text{bg}}(1 - \alpha) + C_{\text{fg}}\alpha$$
   (`calcAPCA` rounds each 8-bit channel with `Math.min(Math.round(...), 255)` by default).
2. **Screen luminance $Y_s$** (`src/apca-w3.js:623-650`), for normalized sRGB channels $r, g, b \in [0, 1]$ (equivalently $R'/255, G'/255, B'/255$):
   $$Y_s = 0.2126729\,r^{2.4} + 0.7151522\,g^{2.4} + 0.0721750\,b^{2.4}$$
   Guard (`src/apca-w3.js:196-202`): if either $Y$ is `NaN`, $< 0.0$, or $> 1.1$, return `0.0`.
3. **Black soft-clamp and noise gate** (`src/apca-w3.js:224-230`):
   $$f_{sc}(Y) = \begin{cases} Y & \text{if } Y > 0.022 \\ Y + (0.022 - Y)^{1.414} & \text{otherwise} \end{cases}$$
   Let $Y_{\text{txt}} = f_{sc}(Y_{s,\text{txt}})$ and $Y_{\text{bg}} = f_{sc}(Y_{s,\text{bg}})$. If $|Y_{\text{bg}} - Y_{\text{txt}}| < 0.0005$, return `0.0`.
4. **Polarity-dependent contrast, low-clip, offset, and scaling** (`src/apca-w3.js:235-262`):
   - **Normal polarity (`BoW`, dark text on light bg: $Y_{\text{bg}} > Y_{\text{txt}}$):**
     $$S_{\text{apc}} = \bigl(Y_{\text{bg}}^{0.56} - Y_{\text{txt}}^{0.57}\bigr) \times 1.14$$
     $$L^c = \begin{cases} 0 & \text{if } S_{\text{apc}} < 0.1 \\ (S_{\text{apc}} - 0.027) \times 100 & \text{otherwise} \end{cases}$$
   - **Reverse polarity (`WoB`, light text on dark bg: $Y_{\text{bg}} \le Y_{\text{txt}}$):**
     $$S_{\text{apc}} = \bigl(Y_{\text{bg}}^{0.65} - Y_{\text{txt}}^{0.62}\bigr) \times 1.14$$
     $$L^c = \begin{cases} 0 & \text{if } S_{\text{apc}} > -0.1 \\ (S_{\text{apc}} + 0.027) \times 100 & \text{otherwise} \end{cases}$$

**Output range:** `+106.04067321268862` (`#000` on `#fff`) to `-107.88473318309848` (`#fff` on `#000`). Polarity is asymmetric and order-sensitive (`txt` first, `bg` second).

#### Verified Reference Test Vectors (`Myndex/apca-w3/test/index.js`)

All 9 vectors below were verified to bit-for-bit IEEE-754 equality against the clean-room implementation:

| Text | Background | Exact `Lc` (`0.0.98G-4g`) |
|---|---|---:|
| `#888` | `#fff` | `63.056469930209424` |
| `#fff` | `#888` | `-68.54146436644962` |
| `#000` | `#aaa` | `58.146262578561334` |
| `#aaa` | `#000` | `-56.24113336839742` |
| `#123` | `#def` | `91.66830811481631` |
| `#def` | `#123` | `-93.06770049484275` |
| `#123` | `#444` | `8.32326136957393` |
| `#444` | `#123` | `-7.526878460278154` |
| `#0006` | `#fff` | `54.62184067441377` |

#### Verified Thresholds (`Lc` Levels)

From [`docs/APCA_in_a_Nutshell.md`](https://github.com/Myndex/apca-w3/blob/6c5c066cf0c853507930a4239b129283b8e05353/docs/APCA_in_a_Nutshell.md) (lines 25-34) and [`docs/minimum_compliance.md`](https://github.com/Myndex/apca-w3/blob/6c5c066cf0c853507930a4239b129283b8e05353/docs/minimum_compliance.md) (lines 84-109), evaluated on `|Lc|`:

| Threshold (`|Lc|`) | Designation | Reference Font Minimums (Arial/Helvetica, x-height 0.5) & Scope |
|---|---|---|
| **90** | Preferred body text | Fluent body columns (`14px/400`, `18px/300`), small non-body (`12px/400`); suggested *maximum* for very large bold text (>36px bold). |
| **75** | Minimum body text | Minimum for columns of body text (`18px/400`, `16px/500`, `14px/700`, `24px/300`); non-body text `15px/400`. |
| **60** | Minimum fluent / content text | Readable non-body content text (`24px/400`, `21px/500`, `18px/600`, `16px/700`). Add `Lc 15` if used as body text. |
| **45** | Minimum large text & detailed icons | Headlines (`36px/400`, `24px/700`), detailed pictograms, outline icons. |
| **30** | Absolute minimum any text / solid icons | Spot-readable text only (placeholders, disabled text, copyright) and solid semantic icons (≥ 4px). |
| **15** | Non-text discernibility floor | Thick dividers / focus outlines (≥ 6px solid); below `Lc 15` treated as invisible. |

*AAA-equivalent heuristic:* add `+15 Lc` to the minimum level (`docs/APCA_in_a_Nutshell.md:34`).

### 1.5 Bundle & Install Footprint Comparison

Measured using `npm view` metadata (`apca-w3@0.1.9`, `colorparsley@0.1.8`) and `esbuild` (`bundle: true, minify: true, treeShaking: true, format: "esm"`) + `gzip -9`:

| Option | Unpacked npm Size | Minified (ESM) | Gzip (`-9`) | Extra Runtime Deps |
|---|---:|---:|---:|---|
| `apca-w3` full (`import *`) | 1,503,728 B (179 KB + 1.32 MB) | 13,836 B | 5,702 B | `apca-w3`, `colorparsley` (AGPL-3.0) |
| `apca-w3` `calcAPCA` (pulls `colorparsley`) | 1,503,728 B | 10,203 B | 4,391 B | `apca-w3`, `colorparsley` (AGPL-3.0) |
| `apca-w3` `APCAcontrast` + `sRGBtoY` only* | 1,503,728 B | 3,232 B | 1,442 B | `apca-w3`, `colorparsley` (AGPL-3.0) |
| `apca-w3` `fontLookupAPCA` only | 1,503,728 B | 4,261 B | 1,629 B | `apca-w3`, `colorparsley` (AGPL-3.0) |
| **Clean-room TS `0.0.98G-4g` (reusing `culori`)** | **0 B** | **476 B** | **328 B** | **0** |

*\*`apca-w3/package.json` omits `"sideEffects": false` and retains a `/** @preserve */` license/doc banner in `src/apca-w3.js:2-27`.*

---

## Part 2: `shadcn@latest add` `registry-item.json` PostCSS Merger Behavior

Primary sources inspected at `shadcn-ui/ui` @ [`c666d3cf934de461faf5ebfb24717cf06ab3bbd5`](https://github.com/shadcn-ui/ui/tree/c666d3cf934de461faf5ebfb24717cf06ab3bbd5) (`shadcn@4.24.1`, the latest npm release):
- [`packages/registry/src/updaters/update-css.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/updaters/update-css.ts) (614 lines)
- [`packages/registry/src/updaters/update-css-vars.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/updaters/update-css-vars.ts) (792 lines)
- [`packages/registry/src/updaters/update-css.test.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/updaters/update-css.test.ts) (1,200 lines)
- [`packages/registry/src/updaters/update-files.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/updaters/update-files.ts) & [`resolve-file-path.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/resolve-file-path.ts)
- [`packages/registry/src/add-components.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/add-components.ts), [`packages/registry/src/registry/resolver.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/registry/resolver.ts), [`fetcher.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/registry/fetcher.ts), [`utils.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/registry/utils.ts)
- [`packages/registry/src/registry/schema.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/registry/src/registry/schema.ts) & [`apps/v4/public/schema/registry-item.json`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/public/schema/registry-item.json)
- [`packages/shadcn/src/commands/add.ts`](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/packages/shadcn/src/commands/add.ts)

All edge cases below were additionally **empirically executed** against the compiled upstream `transformCss` and `transformCssVars` functions using `postcss` + `cn`.

### 2.1 End-to-End Execution Pipeline for `npx shadcn@latest add ./theme.json`

1. **Local file detection & validation:** `isLocalFile(item)` (`utils.ts:24-26`) matches any non-URL string ending in `.json`. `fetchRegistryLocal()` (`fetcher.ts:133-163`) resolves relative/tilde paths, parses JSON, and validates against `registryItemSchema`.
2. **Item `type` gates `overwriteCssVars` and prompts:**
   - `shouldOverwriteCssVars()` (`add-components.ts:439-453`) returns `true` **only** if at least one item has `type` in `["registry:theme", "registry:style", "registry:font", "registry:base"]`.
   - If you use `type: "registry:item"` or `"registry:component"`, `overwriteCssVars` is `false`, so `updateCssVarsPluginV4` **skips overwriting any existing `:root`, `.dark`, or `@theme inline` variable** (`update-css-vars.ts:326-330, 381-385`)!
   - Therefore, a custom theme export **must** use `"type": "registry:theme"` (or `"registry:style"`). Note that `cli-add.ts:145-164` displays a confirmation prompt (*"Existing CSS variables and components will be overwritten. Continue?"*) for `registry:theme`/`registry:style` unless `-y` is passed, and requires an existing `components.json` (otherwise prompts to run `shadcn init`, `cli-add.ts:182-233`).
3. **Tree merge across dependencies (`resolver.ts:310-355`):** Topological sort (`registry:theme` items first), then `deepmerge` of `tailwind`, `cssVars`, `css`, `envVars`, and target-path deduplication of `files` (last wins).
4. **Updater execution order (`add-components.ts:98-145`):**
   1. `updateDependencies` (`dependencies` / `devDependencies`)
   2. `updateTailwindConfig` (no-op for v4 unless `tailwind.config` exists)
   3. `updateEnvVars`
   4. `updateFonts` (for `registry:font` items)
   5. `updateFiles` (writes wrapper TSX / companion files **before** CSS)
   6. `updateCss` (reads `config.resolvedPaths.tailwindCss` once, runs **`transformCssVars` first**, then **`transformCss` second**, writes `globals.css` once so the bundler/watcher rebuilds after all files are in place).
   - In monorepo workspaces (`addWorkspaceComponents`, `add-components.ts:168, 314`), CSS updates target `workspaceConfig.ui.resolvedPaths.tailwindCss` while `files` are routed by `file.type` / `@ui/`, `@components/`, `@lib/`, `@hooks/` alias targets.

### 2.2 `cssVars` Behavior in Tailwind v4 (`update-css-vars.ts`)

When `tailwindVersion === "v4"`, `transformCssVars` runs three PostCSS plugins in order (`update-css-vars.ts:91-112`):

1. **`addCustomVariant({ params: "dark (&:is(.dark *))" })` (lines 513-545):** Inserts `@custom-variant dark (&:is(.dark *));` after the last `@import` **only if no `@custom-variant` node exists anywhere in `root`**. (Quirk: it checks `node.name === "custom-variant"` without checking `params`, so if a file already has another `@custom-variant` without `dark`, `dark` is not inserted.)
2. **`updateCssVarsPluginV4` (lines 288-390):**
   - `cssVars.theme` → upserts `@theme inline` (`upsertThemeNode`, lines 491-511), writes `--<key>: <value>` (replaces when `overwriteCssVars: true`).
   - `cssVars.light` → upserts top-level `:root`, writes `--<key>: <value>`.
   - `cssVars.dark` → upserts top-level `.dark`, writes `--<key>: <value>`.
   - Automatic normalizations: `sidebar-background` is renamed to `--sidebar` (lines 353-355); bare 3-token HSL values (`H S% L%`) are wrapped in `hsl(...)` (lines 357-359).
3. **`updateThemePlugin` (lines 392-489) — CRITICAL `isColorValue` QUIRK:**
   - Iterates every unique key across `theme`, `light`, and `dark`.
   - `radius` automatically generates `--radius-sm` through `--radius-4xl` (`calc(var(--radius) * 0.6)` ... `2.6`) in `@theme inline` if absent (lines 425-452).
   - For every other key, it classifies color vs. non-color using `isLocalHSLValue(v) || isColorValue(v)` (`lines 766-792`):
     ```ts
     value.startsWith("hsl") || value.startsWith("rgb") ||
     value.startsWith("#") || value.startsWith("oklch") ||
     value.includes("--color-")
     ```
   - **Verified bug / hazard (Tests 10 & 13):** Any key in `cssVars.light`/`dark` whose value starts with `color-mix(...)`, `oklab(...)`, `lab(...)`, `lch(...)`, `color(display-p3 ...)`, `light-dark(...)`, or is a non-color token (`spacing: "0.25rem"`, `glass-blur: "12px"`, `shadow-sm: "..."`) returns `false` from `isColorValue()`. `updateThemePlugin` then computes `prop = "--<key>"` and `propValue = "var(--<key>)"` and **appends `--<key>: var(--<key>);` inside `@theme inline`** — a **self-referential custom property cycle**! Even if `cssVars.theme` explicitly maps `"color-surface-glass": "var(--surface-glass)"`, `updateThemePlugin` still checks for `--surface-glass` and emits the cycle `--surface-glass: var(--surface-glass);` unless `cssVars.theme` defines the exact same key `"surface-glass"`.
   - **Verified clean workaround (Test 14):** Put **only** standard color tokens (`oklch`/`hsl`/`rgb`/`#`) and `radius` in `cssVars.light`/`dark`, put `@theme inline` tokens (`font-sans`, `font-mono`, `color-*` mappings, etc.) in `cssVars.theme`, and put `color-mix(...)` / `oklab(...)` / non-color custom properties (`--surface-glass`, `--glass-blur`, `--shadow-*`, `--spacing`) inside **`css[":root"]` and `css[".dark"]`**. Because `transformCss` runs immediately after `transformCssVars`, `processRule` merges those declarations cleanly into the existing `:root` and `.dark` blocks without touching `@theme inline` (verified 100% idempotent on re-run).

### 2.3 `css` PostCSS Merger Behavior by Construct (`update-css.ts`)

| Construct in `registry-item.json` `css` | Exact Code Path in `update-css.ts` | Works? | Idempotent on Re-run? | Key Constraints / Bugs |
|---|---|---|---|---|
| **`@layer components`** (with rules / nested `@media` / `@supports`) | `processAtRule` (lines 446, 456-488) | **Yes** | **Yes** (Test 6) | Matches the **first** existing `@layer components` in `root.nodes` or appends at EOF. Never emit empty `"@layer components": {}` (appends bodiless `@layer components;` at EOF; only non-Tailwind custom layer names are prepended before `@import`, lines 157-184). |
| **Flat `:where(...)` selectors** (e.g. `:where([data-slot="card"])`, `:where([data-slot="card"]):hover`) | `processRule` (lines 486, 519-594) | **Yes** | **Yes** (Test 6) | Matches by exact raw string `node.selector === selector` (line 521). Formatter rewrites (single vs. double quotes, wrapped multi-line comma lists) break matching and duplicate rules (Test 9). Always emit single-line, double-quoted flat selectors. |
| **Nested `&` selectors inside `:where(...)` / `:is(...)` / `:root`** | `processRule` (lines 587-593) | **BROKEN** | N/A | **Bug (Test 3):** `selector.replace(/^([^:]+)/, \`$1${prop.substring(1)}\`)` fails whenever `selector` starts with `:` because `^([^:]+)` matches nothing. `"&:hover"` inside `':where([data-slot="button"])'` evaluates back to `':where([data-slot="button"])'` and **silently overwrites the base rule's declarations**. Also misplaces suffixes before the first `:` in `.foo:where(...)` and only affects the last selector in comma lists. **Never use `&` nesting.** |
| **Nested non-`&` child selectors** (e.g. `{ ".card": { ".title": { ... } } }`) | `processRule` (lines 591-592) | **BROKEN** | N/A | **Bug (Test 4):** Calls `processRule(parent, prop, value)` — hoists `.title` as a detached sibling rule at `@layer` level instead of nesting or prefixing `.card .title`. **Never nest child selector objects.** |
| **`@media` (`forced-colors`, `prefers-reduced-transparency`, `prefers-contrast`, `prefers-reduced-motion`, `hover: none`)** inside `@layer components` OR at top-level | `processAtRule` (lines 446, 479-484) | **Yes** | **Yes** (Tests 6, 7) | Inside `@layer components`, Tailwind `@layer utilities` can still override; at top level (unlayered), `@media` overrides beat utilities (often desirable for `forced-colors: active` / `prefers-reduced-motion: reduce`). Keep `@media` prelude single-line (`atRuleMatch` regex `/@([a-zA-Z-]+)\s*(.*)/` truncates at newlines) and canonical single-spaced (`node.params === params` exact match). |
| **`@media` nested inside a selector object** | `processRule` (lines 587-593) | **BROKEN** | **No** | **Bug (Test 5):** Non-empty `@media` object inside a selector falls through to `processRule(parent, "@media ...", value)`, hoisting `@media` as a `Rule` sibling containing bare declarations with **no inner selector** (invalid CSS) and duplicating on re-run. **Always wrap selector inside `@media`, never `@media` inside selector.** |
| **`@supports (...)`** inside `@layer components` or top level | `processAtRule` (lines 446, 479-484) | **Yes** | **Yes** (Test 12) | Recommended way to express progressive enhancement / duplicate-property fallbacks (since JSON object keys are unique and `processRule` replaces duplicate property names). |
| **`@property --foo`** at top level | `processRule` (lines 442-444) | **Run 1 only** | **NO — DUPLICATES** (Test 1) | **Bug (Test 1):** Line 443 routes `@property` to `processRule(root, selector, properties)`, creating a PostCSS `Rule` (`type: "rule"`). On Run 2, PostCSS parses the existing `@property` as `type: "atrule"`, so `processRule` misses and **appends a duplicate `@property` block on every install**. (Browser behavior: per [CSS Properties & Values API §2.1](https://www.w3.org/TR/css-properties-values-api-1/#determining-registration), last valid `@property` wins, so runtime does not crash, but `globals.css` grows on every run.) Also, `syntax` MUST be CSS-quoted inside JSON (e.g. `"syntax": "\"<length>\""`), and `inherits` + `initial-value` (when `syntax !== "*"`) are mandatory (§3). |
| **`@property --foo`** nested inside `@layer` | `processAtRule` → `processRule` | **CRASHES** | N/A | **Bug (Test 2):** `processAtRule` treats `syntax`/`inherits`/`initial-value` as selectors with string bodies and calls `postcss.parse('.temp{"<length>"}')`, throwing `CssSyntaxError`. |
| **`@theme` / `@theme inline` / `@font-face`** inside `css` | `processAtRule` → `processRule` | **CRASHES** | N/A | **Bug (Test 15):** `processAtRule` expects child selectors, not direct declarations — throws `CssSyntaxError`. Put `@theme inline` variables in `cssVars.theme` instead. |
| **`@keyframes <name>`** at top level | Special case (lines 280-330) | **Yes** | **Yes** | Automatically moved inside `@theme inline { @keyframes <name> { ... } }` and cleanly replaced on re-run (`existingKeyframesRule.replaceWith(...)`). |
| **`@custom-variant <name> (...)`: `{}`** | Bodiless at-rule (lines 254-278) | **Yes** | **Yes** | Appended at EOF with trailing `;` (lines 92-102), deduped by exact `node.name === "custom-variant" && node.params === params`. |
| **`@import "./file.css"`: `{}`** | Special case (lines 124-153) | **Yes** | **Yes** (Test 16) | Inserted right after the last existing `@import` (or prepended if none). Deduped by **exact** `node.params === params` including quote style (always use double quotes `"..."`). Ideal idempotent carrier for companion `@property` CSS files! |
| **`@apply ...`: `{}`** inside a rule vs. inside `@utility` | `processRule` (552-565) / `@utility` (362-434) | **Yes** | **Yes** | Inside regular rules, multiple `@apply` directives merge via `twMerge` (from `cn`). Inside `@utility`, distinct `@apply` keys are preserved separately and only exact-string duplicates are skipped. |
| **Raw CSS string value** (e.g. `body: "color: red;"`) | `processRule` (595-613) / `processAtRule` (489-516) | **HAZARDOUS** | **NO — DUPLICATES** (Test 8) | In `processRule`, string values unconditionally `append()` declarations on every run (duplicating them) and drop `@apply` nodes. In `processAtRule`, string values wrap declarations inside a hardcoded `temp { ... }` selector! **Always use object maps `{ prop: value }`.** |
| **Array value** in `css` | Schema drift (`schema.ts:157` vs `registry-item.json:302`) | **BROKEN** | N/A | **Bug (Test 11):** Zod `schema.ts:157` accepts arrays (while JSON Schema `registry-item.json` rejects them), and `update-css.ts` iterates array indices as CSS properties/selectors (`0: ...; 1 { ... }`). **Never emit arrays.** |

### 2.4 Optional Wrapper TSX `files` Behavior (`update-files.ts`, `resolve-file-path.ts`)

Verified from `packages/registry/src/updaters/update-files.ts`, `resolve-file-path.ts`, and `schema.ts:119-133`:

1. **Schema requirements:**
   - `"registry:file"` and `"registry:page"` **require** `target` (`schema.ts:121-126`).
   - `"registry:component"`, `"registry:ui"`, `"registry:lib"`, `"registry:hook"`, `"registry:block"` have optional `target`; without `target`, they resolve under `config.resolvedPaths[components|ui|lib|hooks]` via `resolveNestedFilePath` (`resolve-file-path.ts:112-133, 161-181`).
   - Explicit `target` supports `@components/`, `@ui/`, `@lib/`, `@hooks/` alias placeholders (`resolve-file-path.ts:80-110`) and `~/` project-root paths (`resolve-file-path.ts:47-49`), validated by `isSafeTarget(target, cwd)` (`add-components.ts:455-474`).
2. **AST transformers vs. raw copy (`update-files.ts:168-198`):**
   - `registry:file` and `registry:item` **skip ALL transformers** (content written verbatim). Use `"registry:file"` for companion raw CSS files (e.g., an `@property` stylesheet imported via `@import` in `css`).
   - `registry:component` / `registry:ui` / `registry:lib` run the full transformer pipeline (`transformImport`, `transformRsc`, `transformCssVars`, `transformTwPrefixes`, `transformIcons`, `transformMenu`, `transformAsChild`, `transformRtl`, `transformFont`, `transformCleanup`) and rewrite local/alias imports (`resolveImports`, `update-files.ts:300`) so imports like `@/lib/utils` automatically adapt to the host project's `components.json` aliases and `tsx: false` (JSX) settings.
   - Therefore, optional consumer wrappers (`<CardSurface>`, `<BentoGrid>`, `<Well>`) **should use `"type": "registry:component"`** with an explicit `@components/...` target (e.g., `"target": "@components/themer/card-surface.tsx"`), **not** `"registry:file"`.
3. **Overwrite & idempotency (`update-files.ts:200-256`):**
   - If the target file already exists and `isContentSame(existing, resolved)` is `true`, it is silently skipped.
   - If content differs and `--overwrite` is not passed, interactive CLI prompts per file; non-interactive mode skips silently.

### 2.5 Concrete Generator Rules for `themercn` `registry-item.json` Exports

To guarantee clean, single-command, idempotent installs (`npx shadcn@latest add ./theme.json`) on Tailwind v4 projects:

1. **Set `"type": "registry:theme"`** (and `"$schema": "https://ui.shadcn.com/schema/registry-item.json"`) so `overwriteCssVars` is `true` and existing theme tokens are actually replaced.
2. **Split tokens cleanly between `cssVars` and `css`:**
   - `cssVars.theme`: `@theme inline` tokens (`font-sans`, `font-serif`, `font-mono`, `font-heading`, explicit `--color-*` mappings if needed).
   - `cssVars.light` / `cssVars.dark`: standard color values (`oklch(...)` / `hsl(...)` / `rgb(...)` / `#hex`) and `radius` only.
   - `css[":root"]` / `css[".dark"]`: all `color-mix(...)`, `oklab(...)`, `light-dark(...)`, shadow, blur, opacity, spacing, tracking, and component-family custom properties (avoids `updateThemePlugin`'s `--foo: var(--foo);` self-reference cycle in `@theme inline`).
3. **Emit strictly flat, single-line, double-quoted selectors inside `css["@layer components"]`:**
   - Never use `&` nesting, nested child selector objects, raw CSS strings, or arrays.
   - Example: `":where([data-slot=\"card\"])"` and `":where([data-slot=\"card\"]):hover"` as sibling keys under `"@layer components"`.
4. **Place `@media` and `@supports` directly under `"@layer components"` (for utility-overridable rules) or at top-level of `css` (for utility-beating A11y overrides like `forced-colors: active` and `prefers-reduced-motion: reduce`), never inside a selector object.** Use canonical single-spaced, single-line preludes:
   - `"@media (forced-colors: active)"`
   - `"@media (prefers-reduced-transparency: reduce)"`
   - `"@media (prefers-contrast: more)"`
   - `"@media (prefers-reduced-motion: reduce)"`
   - `"@media (hover: none)"`
5. **Handle `@property` cleanly:**
   - Avoid putting `@property` directly in `css` if re-run idempotency matters (due to the `Rule` vs. `AtRule` duplication bug in `update-css.ts:443`).
   - If `@property` registrations are required, bundle them in a companion CSS `"type": "registry:file"` (with properly CSS-quoted `syntax: "\"<...>\""`, `inherits`, and `initial-value`) and reference it via `'@import "./<file>.css"': {}` in `css` (100% idempotent on re-runs).
6. **Ship optional wrapper TSX (`<CardSurface>`, `<BentoGrid>`, `<Well>`) as `"type": "registry:component"`** with `"target": "@components/..."` so shadcn's import/RSC/TSX transformers adapt them to each host project's `components.json`.

---

## Primary Sources Index

- `packages/themer/LICENSE`, `packages/themer/NOTICE`, `packages/themer/package.json`, `packages/themer/src/utils/contrast-checker.ts` (this repository)
- [`Myndex/apca-w3`](https://github.com/Myndex/apca-w3/tree/6c5c066cf0c853507930a4239b129283b8e05353) (`LICENSE.md`, `package.json`, `src/apca-w3.js`, `test/index.js`, `docs/APCA-W3-LaTeX.md`, `docs/APCA_in_a_Nutshell.md`, `docs/minimum_compliance.md`)
- [`Myndex/SAPC-APCA`](https://github.com/Myndex/SAPC-APCA/tree/cbd08bf26b792438a6b45bde217fb03f55d2f8ff) (`LICENSE.md`, `documentation/ImportantChangeNotices.md`, `documentation/simplified_apca_formula.md`)
- [`Myndex/colorparsley`](https://github.com/Myndex/colorparsley) (`LICENSE.md`, `src/colorparsley.js`, npm `colorparsley@0.1.8`)
- [W3C Software and Document License (2015 `W3C-20150513`)](https://www.w3.org/copyright/software-license-2015/) & [2023 version](https://www.w3.org/copyright/software-license-2023/)
- [ASF 3rd Party License Policy (`apache.org/legal/resolved`)](https://www.apache.org/legal/resolved)
- [Open Source Definition (`opensource.org/osd`)](https://opensource.org/osd)
- [W3C Patent Disclosure #174](https://www.w3.org/standards/licensing/patents/174/)
- [US Patent Application `2023/0316596 A1` — Andrew Michael Somers (Justia)](https://patents.justia.com/inventor/andrew-michael-somers)
- [W3C WCAG 3.0 Working Draft (2026-09-10)](https://www.w3.org/TR/wcag-3.0/), [`w3c/wcag3/LICENSE.md`](https://github.com/w3c/wcag3/blob/main/LICENSE.md), [`w3c/silver#266`](https://github.com/w3c/silver/issues/266), [`w3c/wcag3#10`](https://github.com/w3c/wcag3/issues/10), [`w3c/wcag3#158`](https://github.com/w3c/wcag3/issues/158), [`Myndex/apca-w3` Discussion #12](https://github.com/Myndex/apca-w3/discussions/12), [`Evercoder/culori#177`](https://github.com/Evercoder/culori/issues/177)
- [`color-js/color.js/src/contrast/APCA.js`](https://github.com/color-js/color.js/blob/main/src/contrast/APCA.js) (MIT)
- [`ChromeDevTools/devtools-frontend/front_end/core/common/ColorUtils.ts`](https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/core/common/ColorUtils.ts) (BSD-3-Clause) & commit [`ceafbbe`](https://github.com/ChromeDevTools/devtools-frontend/commit/ceafbbec06458526a327c1ed676de3668b364e3a)
- [`shadcn-ui/ui` @ `c666d3cf`](https://github.com/shadcn-ui/ui/tree/c666d3cf934de461faf5ebfb24717cf06ab3bbd5) (`packages/registry/src/updaters/update-css.ts`, `update-css-vars.ts`, `update-css.test.ts`, `update-files.ts`, `resolve-file-path.ts`, `add-components.ts`, `registry/schema.ts`, `registry/resolver.ts`, `registry/fetcher.ts`, `registry/utils.ts`, `packages/shadcn/src/commands/add.ts`, `apps/v4/public/schema/registry-item.json`)
- [W3C CSS Properties and Values API Level 1](https://www.w3.org/TR/css-properties-values-api-1/)
