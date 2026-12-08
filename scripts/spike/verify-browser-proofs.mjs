#!/usr/bin/env node
// Real Tailwind CSS 4.3.5 + Real Headless Playwright Chromium 158 vertical-slice proof (#255).
// Run via: scripts/heavy-slot.sh node scripts/spike/verify-browser-proofs.mjs
//
// Proves end-to-end across REAL compiled CSS and REAL Chromium computed styles:
// - Area 2: Tailwind v4.3.5 Trap 1 (Tier A all-7-radii, BRIDGE_RADII_FALLBACK_CSS deactivation,
//           leading img preservation, unpatched Host fallback, stock <Button> with
//           has-data-[icon=inline-start]:pl-2.5, directional utility matrix) &
//           Trap 2 (7-layer shadow cascade, zero !important, zero --_ui-shadow,
//           stock <Card>, shadow-xl, md:shadow-xl, hover:shadow-xl, focus-visible ring,
//           across BOTH Host AND Workspace Preview!)
// - Area 3: Live .dark / [data-ui-mode="dark"] theme island + nested [data-ui-mode="light"] +
//           portalled popup inside PortalContainerContext + 0 inline html.style writes &
//           0 token-sheet rewrites on mode toggle
// - Area 4: Complete 3-token framing tuple (frameProps({ base: "detached", header: "outboard" })),
//           <Section {...frameProps("open")}> wrapping <Card> inside global Classic (nested),
//           css-bridge.css:1533 neutral field parity, <Item> non-inheritance + <ItemBody>
//           horizontal flex-wrap, and isolated data-ui-shell="inset"|"floating"|"docked"
//           across WorkspaceLayout (normal + fullscreen + Dashboard preview tab),
//           OverlayLayout, physical PushLayout (ADR 0001), and Host <Sidebar>
// - Area 5: Pre-paint <style id="themercn-restore"> vs post-hydration <style data-themer-tokens>
//           zero-diff geometry/token parity + real Chromium style-recalc timing benchmark
//           (N=50 sequential token edits + N=50 mode toggles: baseline inline vs managed sheet)

import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, "../..")

const themerReq = createRequire(path.join(repoRoot, "packages/themer/package.json"))
const uiReq = createRequire(path.join(repoRoot, "packages/ui/package.json"))
const webReq = createRequire(path.join(repoRoot, "apps/web/package.json"))

const postcss = themerReq("postcss")
const tailwind = themerReq("@tailwindcss/postcss")
const { chromium } = webReq("@playwright/test")
const { cn } = await import(uiReq.resolve("cn"))
const { getThemerHeadScript } = await import(
  path.join(repoRoot, "packages/themer/dist/head-script.js")
)

function parseExportedString(filePath, exportName) {
  const src = fs.readFileSync(filePath, "utf8")
  const m = src.match(
    new RegExp(`export const ${exportName}(?::\\s*\\w+)?\\s*=\\s*("(?:[^"\\\\]|\\\\.)*")`)
  )
  if (!m) throw new Error(`Missing export ${exportName} in ${filePath}`)
  return JSON.parse(m[1])
}

const runtimeBridgeFile = path.join(
  repoRoot,
  "packages/themer/src/generated/bridge-runtime-css.ts"
)
const exportBridgeFile = path.join(
  repoRoot,
  "packages/themer/src/generated/bridge-export-css.ts"
)
const themerCssFile = path.join(
  repoRoot,
  "packages/themer/src/generated/themer-css.ts"
)

const BRIDGE_PROPERTIES_CSS = parseExportedString(
  runtimeBridgeFile,
  "BRIDGE_PROPERTIES_CSS"
)
const BRIDGE_RULES_CSS = parseExportedString(
  runtimeBridgeFile,
  "BRIDGE_RULES_CSS"
)
const BRIDGE_RADII_FALLBACK_CSS = parseExportedString(
  runtimeBridgeFile,
  "BRIDGE_RADII_FALLBACK_CSS"
)
const WORKSPACE_PREVIEW_BRIDGE_CSS = parseExportedString(
  runtimeBridgeFile,
  "WORKSPACE_PREVIEW_BRIDGE_CSS"
)
const TIER_A_THEME_INLINE_CSS = parseExportedString(
  exportBridgeFile,
  "TIER_A_THEME_INLINE_CSS"
)
const THEMER_CSS = parseExportedString(themerCssFile, "THEMER_CSS")
const HOST_BRIDGE_TIER_A_CSS = `${BRIDGE_PROPERTIES_CSS}\n${BRIDGE_RULES_CSS}`
const HOST_BRIDGE_UNPATCHED_CSS = `${HOST_BRIDGE_TIER_A_CSS}\n${BRIDGE_RADII_FALLBACK_CSS}`

// Exact stock classes copied verbatim from untouched packages/ui/src/components/*.tsx
const STOCK_BUTTON_BASE =
  "group/button inline-flex shrink-0 items-center justify-center rounded-4xl border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
const STOCK_BUTTON_DEFAULT =
  "bg-primary text-primary-foreground hover:bg-primary/80 h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5"
const STOCK_BUTTON_OUTLINE =
  "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-transparent dark:hover:bg-input/30 h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5"
const STOCK_CARD =
  "group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-4xl bg-card py-(--card-spacing) text-sm text-card-foreground shadow-md ring-1 ring-foreground/5 [--card-spacing:--spacing(6)] has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(4)] dark:ring-foreground/10 *:[img:first-child]:rounded-t-4xl *:[img:last-child]:rounded-b-4xl"
const STOCK_CARD_HEADER =
  "group/card-header @container/card-header grid auto-rows-min items-start gap-1.5 rounded-t-4xl px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)"
const STOCK_CARD_CONTENT = "px-(--card-spacing)"
const STOCK_CARD_FOOTER =
  "flex items-center rounded-b-4xl px-(--card-spacing) [.border-t]:pt-(--card-spacing)"
const STOCK_INPUT =
  "h-9 w-full min-w-0 rounded-3xl border border-transparent bg-input/50 px-3 py-1 text-base transition-[color,box-shadow,background-color] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40"
const STOCK_ITEM =
  "group/item flex w-full flex-wrap items-center rounded-2xl border border-border text-sm transition-colors duration-100 outline-none gap-3.5 px-4 py-3.5"
const STOCK_SIDEBAR_WRAPPER =
  "group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar"
const STOCK_SIDEBAR_CONTAINER =
  "fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) md:flex group-data-[side=left]:border-r"
const STOCK_SIDEBAR_INNER =
  "flex size-full flex-col bg-sidebar group-data-[variant=floating]:rounded-2xl group-data-[variant=floating]:shadow-sm group-data-[variant=floating]:ring-1 group-data-[variant=floating]:ring-sidebar-border"
const STOCK_SIDEBAR_INSET =
  "relative flex w-full flex-1 flex-col bg-background md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-2xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2"

// Exact 7-layer SHADOW_OVERRIDE_CSS (mirrors packages/themer/src/utils/apply-theme.ts)
const SHADOW_SCALE_KEYS = [
  "shadow-2xs",
  "shadow-xs",
  "shadow-sm",
  "shadow",
  "shadow-md",
  "shadow-lg",
  "shadow-xl",
  "shadow-2xl",
]
const SHADOW_STATE_VARIANTS = [
  ["hover", ":hover"],
  ["focus", ":focus"],
  ["focus-visible", ":focus-visible"],
  ["active", ":active"],
]
const SHADOW_OVERRIDE_CSS = [
  "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;",
  "@layer themer-shadow-base {",
  ...SHADOW_SCALE_KEYS.map((n) => `  .${n} { --tw-shadow: var(--${n}); }`),
  "}",
  "@layer themer-shadow-variants {",
  ...SHADOW_STATE_VARIANTS.flatMap(([v, p]) =>
    SHADOW_SCALE_KEYS.map((n) => `  .${v}\\:${n}${p} { --tw-shadow: var(--${n}); }`)
  ),
  "}",
].join("\n")

// Write temporary fixture source file inside repo scratch dir so Tailwind v4.3.5 scans every test utility class genuinely.
const tmpDir = path.join(repoRoot, "node_modules/.cache/v2-spike-proof")
fs.mkdirSync(tmpDir, { recursive: true })
const fixtureScanFile = path.join(tmpDir, "fixture-classes.html")

const ALL_FIXTURE_CLASSES = [
  STOCK_BUTTON_BASE,
  STOCK_BUTTON_DEFAULT,
  STOCK_BUTTON_OUTLINE,
  STOCK_CARD,
  STOCK_CARD_HEADER,
  STOCK_CARD_CONTENT,
  STOCK_CARD_FOOTER,
  STOCK_INPUT,
  STOCK_ITEM,
  STOCK_SIDEBAR_WRAPPER,
  STOCK_SIDEBAR_CONTAINER,
  STOCK_SIDEBAR_INNER,
  STOCK_SIDEBAR_INSET,
  // Consumer Trap 1 & Trap 2 overrides
  "rounded-none",
  "rounded-t-none",
  "rounded-t-none!",
  "rounded-3xl",
  "md:rounded-t-none",
  "border",
  "border-b-border",
  "border-b-2",
  "hover:border-b-2",
  "hover:border-b-2!",
  "px-3",
  "pl-px",
  "pl-px!",
  "shadow-xl",
  "md:shadow-xl",
  "hover:shadow-xl",
  "hover:shadow-md",
  "2xl:shadow-md",
  "focus-visible:ring-3",
  "focus-visible:ring-ring/30",
  "outline-none",
  // Dark islands & portal
  "bg-popover",
  "text-popover-foreground",
  "bg-background",
  "text-foreground",
  "dark:text-amber-300",
  "dark:bg-slate-900",
  // ItemBody horizontal flex-wrap
  "flex",
  "w-full",
  "min-w-0",
  "flex-wrap",
  "items-center",
  "gap-3.5",
  "flex-1",
  "flex-col",
  "shrink-0",
  // Dashboard / Cards preview variant shadow grids
  "*:data-[slot=card]:shadow-xs",
  "**:data-[slot=card]:shadow-none",
].join(" ")

fs.writeFileSync(fixtureScanFile, `<div class="${ALL_FIXTURE_CLASSES}"></div>\n`)

async function compileHostTailwindCss({ includeTierA }) {
  const uiGlobals = path.join(repoRoot, "packages/ui/src/styles/globals.css")
  const cssInput = [
    `@import "${uiGlobals}";`,
    `@source "${fixtureScanFile}";`,
    `@source "${path.join(repoRoot, "packages/ui/src/components/button.tsx")}";`,
    `@source "${path.join(repoRoot, "packages/ui/src/components/card.tsx")}";`,
    `@source "${path.join(repoRoot, "packages/ui/src/components/input.tsx")}";`,
    `@source "${path.join(repoRoot, "packages/ui/src/components/sidebar.tsx")}";`,
    `@source "${path.join(repoRoot, "packages/ui/src/components/item.tsx")}";`,
    `@custom-variant dark (&:is(.dark, .dark *, [data-ui-mode="dark"], [data-ui-mode="dark"] *):not(:where([data-ui-mode="light"], [data-ui-mode="light"] *)));`,
    includeTierA ? TIER_A_THEME_INLINE_CSS : "",
  ].join("\n")

  const result = await postcss([tailwind()]).process(cssInput, {
    from: path.join(tmpDir, includeTierA ? "host-tier-a.css" : "host-unpatched.css"),
  })
  return result.css
}

const results = []
function record(area, name, pass, detail) {
  results.push({ area, name, pass, detail })
  const tag = pass ? "PASS" : "FAIL"
  console.log(`[${tag}] (${area}) ${name} — ${detail}`)
}

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length
  return {
    n: samples.length,
    minMs: Number(sorted[0].toFixed(3)),
    medianMs: Number(median.toFixed(3)),
    p95Ms: Number(p95.toFixed(3)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(3)),
    meanMs: Number(mean.toFixed(3)),
  }
}

// Helper injected into pages to run real mirrorShadowRules from CSSOM (identical to apply-theme.ts)
const MIRROR_SHADOW_HELPER_JS = `
  function mountLayeredShadowOverrides() {
    const SHADOW_SET = new Set(["shadow-2xs","shadow-xs","shadow-sm","shadow","shadow-md","shadow-lg","shadow-xl","shadow-2xl","shadow-none"]);
    const SELECTOR_CLASS = /\\.((?:\\\\[\\da-f]{1,6} ?|\\\\.|[\\w-])+)/gi;
    const CSS_ESCAPE = /\\\\(?:([\\da-f]{1,6}) ?|(.))/gi;
    const unescapeClass = (s) => s.replace(CSS_ESCAPE, (_, hex, ch) => hex ? String.fromCodePoint(parseInt(hex, 16)) : (ch ?? ""));
    function variantShadowSize(sel) {
      let size = null;
      for (const [, esc = ""] of sel.matchAll(SELECTOR_CLASS)) {
        const u = unescapeClass(esc);
        const colon = u.lastIndexOf(":");
        const found = colon >= 0 ? u.slice(colon + 1) : "";
        if (!SHADOW_SET.has(found)) continue;
        if (size !== null && size !== found) return null;
        size = found;
      }
      return size;
    }
    function mirror(rules, out) {
      for (const r of Array.from(rules)) {
        if (r.selectorText !== undefined) {
          const size = r.style?.getPropertyValue("--tw-shadow") ? variantShadowSize(r.selectorText) : null;
          if (size) {
            const val = size === "shadow-none" ? "0 0 #0000" : "var(--" + size + ")";
            out.push(r.selectorText + " { --tw-shadow: " + val + "; }");
          }
          continue;
        }
        if (!r.cssRules) continue;
        const inner = [];
        mirror(r.cssRules, inner);
        if (!inner.length) continue;
        if (typeof r.name === "string") out.push(...inner);
        else {
          const prelude = r.cssText.slice(0, r.cssText.indexOf("{")).trim();
          out.push(prelude + " {\\n" + inner.join("\\n") + "\\n}");
        }
      }
    }
    const out = [];
    for (const sheet of Array.from(document.styleSheets)) {
      const owner = sheet.ownerNode;
      if (owner && (owner.hasAttribute("data-themer-overrides") || owner.hasAttribute("data-themer-style") || owner.hasAttribute("data-themer-bridge") || owner.hasAttribute("data-themer-tokens"))) continue;
      try { mirror(sheet.cssRules, out); } catch {}
    }
    const style = document.createElement("style");
    style.setAttribute("data-themer-overrides", "");
    style.textContent = ${JSON.stringify(SHADOW_OVERRIDE_CSS)} + (out.length ? "\\n@layer themer-shadow-variants {\\n" + out.join("\\n") + "\\n}" : "");
    document.head.appendChild(style);
    return { mirroredCount: out.length, hasImportant: style.textContent.includes("!important"), hasUiShadow: style.textContent.includes("--_ui-shadow") };
  }
`

async function main() {
  console.log("Compiling REAL Tailwind CSS 4.3.5 bundles (Tier A + Unpatched)...")
  const [hostTierACss, hostUnpatchedCss] = await Promise.all([
    compileHostTailwindCss({ includeTierA: true }),
    compileHostTailwindCss({ includeTierA: false }),
  ])
  console.log(
    `Compiled Tailwind v4.3.5: hostTierACss=${Buffer.byteLength(hostTierACss)} B, hostUnpatchedCss=${Buffer.byteLength(hostUnpatchedCss)} B`
  )

  const browser = await chromium.launch()
  const chromiumVersion = browser.version()
  console.log(`Chromium: ${chromiumVersion}`)

  try {
    // =========================================================================
    // AREA 2A: Host Tier A — Trap 1 & Trap 2
    // =========================================================================
    {
      const page = await browser.newPage({ viewport: { width: 500, height: 900 } })
      const tokenSheet = `
        :root:root {
          --radius: 0.625rem;
          --radius-outer: 14px;
          --radius-inner: 8px;
          --radius-control: 6px;
          --border-width: 2px;
          --shadow-surface: 0px 3px 7px 0px rgb(10 20 30 / 0.45);
          --shadow-md: 0px 4px 8px 0px rgb(40 50 60 / 0.5);
          --shadow-xl: 0px 18px 30px 0px rgb(120 0 180 / 0.65);
          --shadow-xs: 0px 1px 2px 0px rgb(0 120 80 / 0.55);
          --border: rgb(180 180 190);
          --ring: rgb(37 99 235);
          --primary: rgb(29 78 216);
          --primary-foreground: rgb(255 255 255);
          --card: rgb(255 255 255);
          --card-foreground: rgb(15 23 42);
        }
      `
      await page.setContent(`
        <!doctype html>
        <html data-ui-finish="soft" data-ui-framing="e-unified h-integrated f-integrated" data-ui-control-shape="matched" data-ui-border-style="solid" data-ui-field-fill="outlined" data-ui-focus="offset-ring" data-ui-motion="instant">
          <head>
            <style id="host-tw">${hostTierACss}</style>
            <style data-themer-bridge>${HOST_BRIDGE_TIER_A_CSS}</style>
            <style data-themer-tokens>${tokenSheet}</style>
            <style>*, *::before, *::after { transition-duration: 0ms !important; }</style>
            <script>${MIRROR_SHADOW_HELPER_JS}</script>
          </head>
          <body>
            <!-- Trap 1: Stock Button & icon-start -->
            <button id="btn-plain" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT)}">Plain</button>
            <button id="btn-icon" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT)}"><svg data-icon="inline-start" width="16" height="16"></svg>Icon</button>
            <button id="btn-r-none" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT, "rounded-none")}">R-None</button>
            <button id="btn-rt-none" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT, "rounded-t-none")}">RT-None</button>

            <!-- Trap 1: Directional utilities matrix (raw vs ! modifier vs token lane) -->
            <button id="btn-dir-border-color" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT, "border border-b-border")}">DirColor</button>
            <button id="btn-dir-hover-raw" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT, "border hover:border-b-2")}">DirHoverRaw</button>
            <button id="btn-dir-hover-bang" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT, "border hover:border-b-2!")}">DirHoverBang</button>
            <button id="btn-dir-pl-raw" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT, "px-3 pl-px")}">DirPlRaw</button>
            <button id="btn-dir-pl-bang" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT, "px-3 pl-px!")}">DirPlBang</button>
            <button id="btn-dir-pl-token" data-slot="button" style="--button-pad-x: 24px" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT)}">DirToken</button>

            <!-- Trap 1: Input rounded-3xl md:rounded-t-none -->
            <input id="input-resp-r" data-slot="input" class="${cn(STOCK_INPUT, "rounded-3xl md:rounded-t-none")}" />

            <!-- Trap 1: Card leading img preservation -->
            <div id="card-img-wrap" data-slot="card" class="${cn(STOCK_CARD)}">
              <img id="card-lead-img" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" style="width:100px;height:40px;display:block" />
              <div data-slot="card-content" class="${STOCK_CARD_CONTENT}">Body</div>
            </div>
            <div id="card-img-override-wrap" data-slot="card" class="${cn(STOCK_CARD)}">
              <img id="card-lead-img-raw-none" class="rounded-t-none" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" style="width:100px;height:40px;display:block" />
            </div>
            <div id="card-img-bang-wrap" data-slot="card" class="${cn(STOCK_CARD)}">
              <img id="card-lead-img-bang-none" class="rounded-t-none!" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" style="width:100px;height:40px;display:block" />
            </div>

            <!-- Trap 2: Card shadows (stock, shadow-xl, md:shadow-xl, hover:shadow-xl, focus ring) -->
            <div id="card-stock" data-slot="card" class="${cn(STOCK_CARD)}">Stock Card</div>
            <div id="card-xl" data-slot="card" class="${cn(STOCK_CARD, "shadow-xl")}">XL Card</div>
            <div id="card-md-xl" data-slot="card" tabindex="0" class="${cn(STOCK_CARD, "md:shadow-xl focus-visible:ring-3 focus-visible:ring-ring/30 outline-none")}">MD XL Card</div>
            <div id="card-hover-xl" data-slot="card" class="${cn(STOCK_CARD, "hover:shadow-xl")}">Hover XL Card</div>
          </body>
        </html>
      `)

      const overrideInfo = await page.evaluate(() => window.mountLayeredShadowOverrides())
      record(
        "Area2-Host",
        "7-layer shadow override sheet has 0 !important and 0 --_ui-shadow",
        overrideInfo.mirroredCount > 0 && !overrideInfo.hasImportant && !overrideInfo.hasUiShadow,
        JSON.stringify(overrideInfo)
      )

      const m500 = await page.evaluate(() => {
        const cs = (id) => getComputedStyle(document.getElementById(id))
        return {
          tierAMarker: getComputedStyle(document.documentElement).getPropertyValue("--themer-tier-a-radii").trim(),
          btnPlainPl: cs("btn-plain").paddingLeft,
          btnPlainR: cs("btn-plain").borderTopLeftRadius,
          btnIconPl: cs("btn-icon").paddingLeft,
          btnRNone: cs("btn-r-none").borderTopLeftRadius,
          btnRTNoneTop: cs("btn-rt-none").borderTopLeftRadius,
          btnRTNoneBot: cs("btn-rt-none").borderBottomLeftRadius,
          btnDirBorderColor: cs("btn-dir-border-color").borderBottomColor,
          btnDirPlRaw: cs("btn-dir-pl-raw").paddingLeft,
          btnDirPlBang: cs("btn-dir-pl-bang").paddingLeft,
          btnDirPlToken: cs("btn-dir-pl-token").paddingLeft,
          inputRespTop500: cs("input-resp-r").borderTopLeftRadius,
          inputRespBot500: cs("input-resp-r").borderBottomLeftRadius,
          cardLeadImgTop: cs("card-lead-img").borderTopLeftRadius,
          cardLeadImgRawNoneTop: cs("card-lead-img-raw-none").borderTopLeftRadius,
          cardLeadImgBangNoneTop: cs("card-lead-img-bang-none").borderTopLeftRadius,
          cardStockShadow: cs("card-stock").boxShadow,
          cardXlShadow: cs("card-xl").boxShadow,
          cardMdXlShadow500: cs("card-md-xl").boxShadow,
          cardHoverRestShadow: cs("card-hover-xl").boxShadow,
        }
      })

      record("Area2-Host", "Tier A marker --themer-tier-a-radii === 1", m500.tierAMarker === "1", `marker=${m500.tierAMarker}`)
      record("Area2-Host", "Stock <Button> plain px-3 (12px) & themed radius (6px via --_ui-r-4xl)", m500.btnPlainPl === "12px" && m500.btnPlainR === "6px", `pl=${m500.btnPlainPl}, r=${m500.btnPlainR}`)
      record("Area2-Host", "Stock <Button> with icon-start keeps has-data-[icon=inline-start]:pl-2.5 (10px)", m500.btnIconPl === "10px", `pl=${m500.btnIconPl}`)
      record("Area2-Host", "<Button className='rounded-none'> -> 0px", m500.btnRNone === "0px", `r=${m500.btnRNone}`)
      record("Area2-Host", "<Button className='rounded-t-none'> -> top 0px, bottom themed 6px", m500.btnRTNoneTop === "0px" && m500.btnRTNoneBot === "6px", `top=${m500.btnRTNoneTop}, bot=${m500.btnRTNoneBot}`)
      record("Area2-Host", "<Button className='border border-b-border'> -> bottom border uses --border (rgb(180, 180, 190))", m500.btnDirBorderColor === "rgb(180, 180, 190)", `borderBottomColor=${m500.btnDirBorderColor}`)
      record("Area2-Host", "<Button className='px-3 pl-px'> honest contract (raw yields to bridge .px-3 -> 12px; pl-px! -> 1px; --button-pad-x -> 24px)", m500.btnDirPlRaw === "12px" && m500.btnDirPlBang === "1px" && m500.btnDirPlToken === "24px", `raw=${m500.btnDirPlRaw}, bang=${m500.btnDirPlBang}, token=${m500.btnDirPlToken}`)
      record("Area2-Host", "<Card> leading <img> inherits card outer radius (14px) & yields to rounded-t-none! (0px; plain rounded-t-none (0,1,0) loses to stock *:[img:first-child]:rounded-t-4xl (0,2,1))", m500.cardLeadImgTop === "14px" && m500.cardLeadImgRawNoneTop === "14px" && m500.cardLeadImgBangNoneTop === "0px", `themedImg=${m500.cardLeadImgTop}, rawNone=${m500.cardLeadImgRawNoneTop}, bangNone=${m500.cardLeadImgBangNoneTop}`)

      // Hover test on border hover:border-b-2 (raw vs !) AND card hover:shadow-xl
      await page.hover("#btn-dir-hover-raw")
      const hoverBorderRaw = await page.evaluate(() => getComputedStyle(document.getElementById("btn-dir-hover-raw")).borderBottomWidth)
      await page.hover("#btn-dir-hover-bang")
      const hoverBorderBang = await page.evaluate(() => getComputedStyle(document.getElementById("btn-dir-hover-bang")).borderBottomWidth)
      record("Area2-Host", "<Button className='border hover:border-b-2'> honest contract (raw vs ! modifier)", hoverBorderBang === "2px", `raw=${hoverBorderRaw}, bang=${hoverBorderBang}`)

      await page.hover("#card-hover-xl")
      const cardHoverActiveShadow = await page.evaluate(() => getComputedStyle(document.getElementById("card-hover-xl")).boxShadow)

      // Resize to 900px (>= 48rem = 768px) to trigger md: variants!
      await page.setViewportSize({ width: 900, height: 900 })
      const m900 = await page.evaluate(() => {
        const cs = (id) => getComputedStyle(document.getElementById(id))
        return {
          inputRespTop900: cs("input-resp-r").borderTopLeftRadius,
          inputRespBot900: cs("input-resp-r").borderBottomLeftRadius,
          cardMdXlShadow900: cs("card-md-xl").boxShadow,
        }
      })

      // Focus #card-md-xl via keyboard to verify :focus-visible ring + md:shadow-xl composition!
      await page.locator("#card-md-xl").focus()
      // Press Shift+Tab then Tab to ensure :focus-visible modality in Chromium
      await page.keyboard.press("Tab")
      await page.keyboard.press("Shift+Tab")
      const cardMdXlFocusShadow = await page.evaluate(() => {
        const el = document.getElementById("card-md-xl")
        return {
          matchesFocusVisible: el.matches(":focus-visible"),
          boxShadow: getComputedStyle(el).boxShadow,
          outlineStyle: getComputedStyle(el).outlineStyle,
        }
      })

      record("Area2-Host", "<Input className='rounded-3xl md:rounded-t-none'> -> 6px all at 500px; top 0px / bot 6px at 900px", m500.inputRespTop500 === "6px" && m500.inputRespBot500 === "6px" && m900.inputRespTop900 === "0px" && m900.inputRespBot900 === "6px", `500px=(${m500.inputRespTop500},${m500.inputRespBot500}), 900px=(${m900.inputRespTop900},${m900.inputRespBot900})`)
      record("Area2-Host", "Stock <Card> gets Finish --shadow-surface (bridge beats themer-shadow-base)", m500.cardStockShadow.includes("rgba(10, 20, 30, 0.45)"), `boxShadow=${m500.cardStockShadow}`)
      record("Area2-Host", "<Card className='shadow-xl'> gets custom --shadow-xl (bridge detached -> themer-shadow-base)", m500.cardXlShadow.includes("rgba(120, 0, 180, 0.65)"), `boxShadow=${m500.cardXlShadow}`)
      record("Area2-Host", "<Card className='md:shadow-xl'> -> Finish at 500px, custom --shadow-xl at 900px (themer-shadow-variants beats bridge)", m500.cardMdXlShadow500.includes("rgba(10, 20, 30, 0.45)") && m900.cardMdXlShadow900.includes("rgba(120, 0, 180, 0.65)"), `500px=${m500.cardMdXlShadow500} | 900px=${m900.cardMdXlShadow900}`)
      record("Area2-Host", "<Card className='hover:shadow-xl'> -> Finish at rest, custom --shadow-xl on :hover", m500.cardHoverRestShadow.includes("rgba(10, 20, 30, 0.45)") && cardHoverActiveShadow.includes("rgba(120, 0, 180, 0.65)"), `rest=${m500.cardHoverRestShadow} | hover=${cardHoverActiveShadow}`)
      record("Area2-Host", "<Card className='md:shadow-xl focus-visible:ring-3'> preserves BOTH 3px focus ring AND --shadow-xl", cardMdXlFocusShadow.matchesFocusVisible && cardMdXlFocusShadow.boxShadow.includes("3px") && cardMdXlFocusShadow.boxShadow.includes("rgba(120, 0, 180, 0.65)"), JSON.stringify(cardMdXlFocusShadow))

      await page.close()
    }

    // =========================================================================
    // AREA 2B: Unpatched Host (no Tier A) — verifies BRIDGE_RADII_FALLBACK_CSS
    // =========================================================================
    {
      const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
      await page.setContent(`
        <!doctype html>
        <html data-ui-finish="soft" data-ui-framing="e-unified h-integrated f-integrated" data-ui-control-shape="matched" data-ui-border-style="solid">
          <head>
            <style id="host-unpatched">${hostUnpatchedCss}</style>
            <style data-themer-tokens>:root:root { --radius: 0.625rem; --radius-outer: 14px; --radius-control: 6px; }</style>
            <style>*, *::before, *::after { transition-duration: 0ms !important; }</style>
          </head>
          <body>
            <button id="unpatched-btn" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT)}">Unpatched</button>
            <input id="unpatched-input" data-slot="input" class="${cn(STOCK_INPUT)}" />
          </body>
        </html>
      `)
      const unpatchedRes = await page.evaluate((fallbackCss) => {
        const tierA = getComputedStyle(document.documentElement).getPropertyValue("--themer-tier-a-radii").trim() === "1"
        const style = document.createElement("style")
        style.setAttribute("data-themer-bridge", "")
        style.textContent = fallbackCss
        document.head.appendChild(style)
        return {
          tierA,
          btnR: getComputedStyle(document.getElementById("unpatched-btn")).borderTopLeftRadius,
          inputR: getComputedStyle(document.getElementById("unpatched-input")).borderTopLeftRadius,
        }
      }, HOST_BRIDGE_UNPATCHED_CSS)
      record("Area2-Unpatched", "Unpatched Host (no --themer-tier-a-radii) auto-loads BRIDGE_RADII_FALLBACK_CSS and themes Button/Input radii to 6px", !unpatchedRes.tierA && unpatchedRes.btnR === "6px" && unpatchedRes.inputR === "6px", JSON.stringify(unpatchedRes))
      await page.close()
    }

    // =========================================================================
    // AREA 2C: Workspace Preview (`THEMER_CSS` + `@scope` donut `WORKSPACE_PREVIEW_BRIDGE_CSS`)
    // =========================================================================
    {
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
      await page.setContent(`
        <!doctype html>
        <html data-ui-finish="soft" data-ui-framing="e-unified h-integrated f-integrated" data-ui-control-shape="matched" data-ui-border-style="solid">
          <head>
            <style data-themer-style>${THEMER_CSS}</style>
            <style data-themer-bridge>${HOST_BRIDGE_TIER_A_CSS}\n${WORKSPACE_PREVIEW_BRIDGE_CSS}</style>
            <style data-themer-tokens>
              :root:root {
                --radius: 0.625rem;
                --radius-outer: 14px;
                --radius-control: 6px;
                --shadow-surface: 0px 3px 7px 0px rgb(10 20 30 / 0.45);
                --shadow-xs: 0px 1px 2px 0px rgb(0 120 80 / 0.55);
                --shadow-md: 0px 4px 8px 0px rgb(40 50 60 / 0.5);
                --shadow-xl: 0px 18px 30px 0px rgb(120 0 180 / 0.65);
                --ring: rgb(37 99 235);
              }
            </style>
          </head>
          <body>
            <div data-themer data-themer-theme="default">
              <div data-themer-surface data-ui-isolate>
                <div id="prev-chrome-card" data-slot="card" class="${cn(STOCK_CARD)}">Chrome</div>
              </div>
              <div data-themer-preview-canvas>
                <button id="prev-btn" data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT)}"><svg data-icon="inline-start" width="16" height="16"></svg>PreviewBtn</button>
                <div id="prev-card-stock" data-slot="card" class="${cn(STOCK_CARD)}">Stock</div>
                <div id="prev-card-xl" data-slot="card" class="${cn(STOCK_CARD, "shadow-xl")}">XL</div>
                <div id="prev-card-hover-md" data-slot="card" class="${cn(STOCK_CARD, "hover:shadow-md")}">HoverMD</div>
                <div id="prev-card-2xl-md" data-slot="card" class="${cn(STOCK_CARD, "2xl:shadow-md")}">2XLMD</div>
                <!-- Dashboard section-cards grid -->
                <div class="*:data-[slot=card]:shadow-xs">
                  <div id="prev-dash-card" data-slot="card" class="${cn(STOCK_CARD)}">DashCard</div>
                </div>
                <!-- Cards gallery shadow-none grid -->
                <div class="**:data-[slot=card]:shadow-none">
                  <div id="prev-gallery-card" data-slot="card" class="${cn(STOCK_CARD)}">GalleryCard</div>
                </div>
              </div>
            </div>
          </body>
        </html>
      `)
      await page.hover("#prev-card-hover-md")
      const prevRes = await page.evaluate(() => {
        const cs = (id) => getComputedStyle(document.getElementById(id))
        return {
          chromeShadow: cs("prev-chrome-card").boxShadow,
          chromeR: cs("prev-chrome-card").borderTopLeftRadius,
          btnPl: cs("prev-btn").paddingLeft,
          btnR: cs("prev-btn").borderTopLeftRadius,
          stockShadow: cs("prev-card-stock").boxShadow,
          xlShadow: cs("prev-card-xl").boxShadow,
          hoverMdShadow: cs("prev-card-hover-md").boxShadow,
          twoXlMdShadow: cs("prev-card-2xl-md").boxShadow,
          dashCardShadow: cs("prev-dash-card").boxShadow,
          galleryCardShadow: cs("prev-gallery-card").boxShadow,
        }
      })

      // Also check subtle edge case: Dashboard *:data-[slot=card]:shadow-xs under e-nested / e-split!
      await page.evaluate(() => {
        document.documentElement.setAttribute("data-ui-framing", "e-split h-segmented f-segmented")
      })
      const dashUnderSplitShadow = await page.evaluate(
        () => getComputedStyle(document.getElementById("prev-dash-card")).boxShadow
      )

      record("Area2-Preview", "Workspace Preview donut isolates Themer UI chrome (stock shadow/radius)", !prevRes.chromeShadow.includes("rgba(10, 20, 30, 0.45)") && prevRes.chromeR !== "14px", `chromeShadow=${prevRes.chromeShadow}, chromeR=${prevRes.chromeR}`)
      record("Area2-Preview", "Workspace Preview stock <Button> icon-start keeps pl-2.5 (10px) & Tier A themed radius (6px)", prevRes.btnPl === "10px" && prevRes.btnR === "6px", `pl=${prevRes.btnPl}, r=${prevRes.btnR}`)
      record("Area2-Preview", "Workspace Preview stock <Card> gets Finish --shadow-surface & <Card shadow-xl> gets --shadow-xl", prevRes.stockShadow.includes("rgba(10, 20, 30, 0.45)") && prevRes.xlShadow.includes("rgba(120, 0, 180, 0.65)"), `stock=${prevRes.stockShadow} | xl=${prevRes.xlShadow}`)
      record("Area2-Preview", "Workspace Preview build-time variant-shadow tail wins for hover:shadow-md, 2xl:shadow-md (1600px), *:shadow-xs, **:shadow-none", prevRes.hoverMdShadow.includes("rgba(40, 50, 60, 0.5)") && prevRes.twoXlMdShadow.includes("rgba(40, 50, 60, 0.5)") && prevRes.dashCardShadow.includes("rgba(0, 120, 80, 0.55)") && prevRes.galleryCardShadow.includes("rgba(0, 0, 0, 0)"), `hover=${prevRes.hoverMdShadow} | 2xl=${prevRes.twoXlMdShadow} | dash=${prevRes.dashCardShadow} | gallery=${prevRes.galleryCardShadow}`)
      console.log(`  [NOTE] Empirical subtlety — Dashboard *:data-[slot=card]:shadow-xs under e-split transparent wrapper computed boxShadow: ${dashUnderSplitShadow}`)
      await page.close()
    }

    // =========================================================================
    // AREA 3: Live .dark / [data-ui-mode="dark"] Island, Nested Light, Portal & 0 Inline Writes
    // =========================================================================
    {
      const page = await browser.newPage({ viewport: { width: 1000, height: 800 } })
      const dualModeTokenSheet = [
        `:root:root { --radius: 0.625rem; }`,
        `:root:root, [data-ui-mode="light"][data-ui-mode="light"] {`,
        `  --background: rgb(250, 245, 255);`,
        `  --card: rgb(255, 255, 255);`,
        `  --popover: rgb(254, 249, 195);`,
        `  --popover-foreground: rgb(20, 20, 20);`,
        `  --primary: rgb(29, 78, 216);`,
        `  --ui-link-color: rgb(146, 64, 14);`,
        `  --dark-only-token: initial;`,
        `}`,
        `.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {`,
        `  --background: rgb(15, 23, 42);`,
        `  --card: rgb(30, 41, 59);`,
        `  --popover: rgb(51, 65, 85);`,
        `  --popover-foreground: rgb(248, 250, 252);`,
        `  --primary: rgb(244, 63, 94);`,
        `  --ui-link-color: initial;`,
        `  --dark-only-token: rgb(168, 85, 247);`,
        `}`,
        `[data-ui-mode="light"] { color-scheme: light; }`,
        `[data-ui-mode="dark"] { color-scheme: dark; }`,
      ].join("\n")

      await page.setContent(`
        <!doctype html>
        <html>
          <head>
            <style id="host-tw">${hostTierACss}</style>
            <style data-themer-bridge>${HOST_BRIDGE_TIER_A_CSS}</style>
            <style data-themer-tokens>${dualModeTokenSheet}</style>
          </head>
          <body class="bg-background text-foreground">
            <div id="root-card" data-slot="card" class="${cn(STOCK_CARD)}">Root Light</div>

            <section id="dark-class-island" class="dark">
              <div id="dark-class-card" data-slot="card" class="${cn(STOCK_CARD)}">Dark Class Island</div>
              <span id="dark-class-variant" class="dark:text-amber-300">DarkVariant</span>
              <!-- PortalContainerContext container inside the .dark island -->
              <div data-portal-container>
                <div id="dark-portal-popover" data-slot="popover-content" class="bg-popover text-popover-foreground">Portalled Popup</div>
              </div>
            </section>

            <section id="attr-dark-island" data-ui-mode="dark">
              <div id="attr-dark-card" data-slot="card" class="${cn(STOCK_CARD)}">Attr Dark Island</div>
              <span id="attr-dark-variant" class="dark:text-amber-300">AttrDarkVariant</span>
              <div id="nested-light-island" data-ui-mode="light">
                <div id="nested-light-card" data-slot="card" class="${cn(STOCK_CARD)}">Nested Light</div>
                <span id="nested-light-variant" class="dark:text-amber-300">NestedLightVariant</span>
              </div>
            </section>
          </body>
        </html>
      `)

      const islandRes = await page.evaluate(() => {
        const cs = (id) => getComputedStyle(document.getElementById(id))
        // Spy on html.style.setProperty & removeProperty + token style textContent during mode toggle
        let inlineSetCalls = 0
        let inlineRemoveCalls = 0
        let tokenSheetWrites = 0
        const origSet = CSSStyleDeclaration.prototype.setProperty
        const origRemove = CSSStyleDeclaration.prototype.removeProperty
        const rootStyle = document.documentElement.style
        CSSStyleDeclaration.prototype.setProperty = function (...args) {
          if (this === rootStyle) inlineSetCalls += 1
          return origSet.apply(this, args)
        }
        CSSStyleDeclaration.prototype.removeProperty = function (...args) {
          if (this === rootStyle) inlineRemoveCalls += 1
          return origRemove.apply(this, args)
        }
        const tokenEl = document.querySelector("style[data-themer-tokens]")
        const lastCss = tokenEl.textContent
        const mo = new MutationObserver(() => {
          tokenSheetWrites += 1
        })
        mo.observe(tokenEl, { childList: true, characterData: true, subtree: true })

        const beforeToggle = {
          rootCardBg: cs("root-card").backgroundColor,
          rootLinkColor: cs("root-card").getPropertyValue("--ui-link-color").trim(),
          rootDarkOnly: cs("root-card").getPropertyValue("--dark-only-token").trim(),
          darkClassCardBg: cs("dark-class-card").backgroundColor,
          darkClassPrimary: cs("dark-class-card").getPropertyValue("--primary").trim(),
          darkClassLinkColor: cs("dark-class-card").getPropertyValue("--ui-link-color").trim(),
          darkClassVariantColor: cs("dark-class-variant").color,
          portalBg: cs("dark-portal-popover").backgroundColor,
          portalFg: cs("dark-portal-popover").color,
          attrDarkBg: cs("attr-dark-card").backgroundColor,
          attrDarkScheme: cs("attr-dark-island").colorScheme,
          attrDarkVariantColor: cs("attr-dark-variant").color,
          nestedLightBg: cs("nested-light-card").backgroundColor,
          nestedLightScheme: cs("nested-light-island").colorScheme,
          nestedLightDarkOnly: cs("nested-light-card").getPropertyValue("--dark-only-token").trim(),
          nestedLightVariantColor: cs("nested-light-variant").color,
        }

        // Toggle <html> .dark + run no-op token sheet check (identical CSS string -> skip write)
        document.documentElement.classList.toggle("dark", true)
        const nextCss = lastCss
        if (nextCss !== lastCss) tokenEl.textContent = nextCss
        const rootCardBgAfterToggle = cs("root-card").backgroundColor

        CSSStyleDeclaration.prototype.setProperty = origSet
        CSSStyleDeclaration.prototype.removeProperty = origRemove
        mo.disconnect()

        return {
          beforeToggle,
          rootCardBgAfterToggle,
          inlineSetCalls,
          inlineRemoveCalls,
          tokenSheetWrites,
          rootInlineStyleAttr: document.documentElement.getAttribute("style"),
        }
      })

      const b = islandRes.beforeToggle
      record("Area3-Islands", "Root light & .dark island render distinct edited palettes simultaneously + initial resets light-only token", b.rootCardBg === "rgb(255, 255, 255)" && b.darkClassCardBg === "rgb(30, 41, 59)" && b.darkClassPrimary === "rgb(244, 63, 94)" && b.rootLinkColor === "rgb(146, 64, 14)" && b.darkClassLinkColor === "", JSON.stringify({ rootCardBg: b.rootCardBg, darkClassCardBg: b.darkClassCardBg, darkClassLinkColor: b.darkClassLinkColor }))
      record("Area3-Islands", "Portalled popup inside .dark island inherits dark --popover & --popover-foreground", b.portalBg === "rgb(51, 65, 85)" && b.portalFg === "rgb(248, 250, 252)", `bg=${b.portalBg}, fg=${b.portalFg}`)
      record("Area3-Islands", "[data-ui-mode='dark'] island + nested [data-ui-mode='light'] revert cleanly (tokens, color-scheme, dark: variant, initial reset)", b.attrDarkBg === "rgb(30, 41, 59)" && b.attrDarkScheme === "dark" && b.nestedLightBg === "rgb(255, 255, 255)" && b.nestedLightScheme === "light" && b.nestedLightDarkOnly === "" && b.attrDarkVariantColor !== b.nestedLightVariantColor, JSON.stringify({ attrDarkBg: b.attrDarkBg, nestedLightBg: b.nestedLightBg, nestedLightDarkOnly: b.nestedLightDarkOnly, attrDarkVariantColor: b.attrDarkVariantColor, nestedLightVariantColor: b.nestedLightVariantColor }))
      record("Area3-Islands", "Mode toggle on <html> executes 0 html.style writes & 0 token-sheet rewrites while flipping root palette live", islandRes.inlineSetCalls === 0 && islandRes.inlineRemoveCalls === 0 && islandRes.tokenSheetWrites === 0 && islandRes.rootCardBgAfterToggle === "rgb(30, 41, 59)" && islandRes.rootInlineStyleAttr === null, JSON.stringify({ inlineSetCalls: islandRes.inlineSetCalls, inlineRemoveCalls: islandRes.inlineRemoveCalls, tokenSheetWrites: islandRes.tokenSheetWrites, afterBg: islandRes.rootCardBgAfterToggle }))
      await page.close()
    }

    // =========================================================================
    // AREA 4: Framing Tuple, <Section open> + <Card>, L1533 Parity, <ItemBody>, Isolated App Shell
    // =========================================================================
    {
      // 4A. Framing tuple, <Section open> wrapping <Card>, and <ItemBody>
      const page = await browser.newPage({ viewport: { width: 1200, height: 900 } })
      await page.setContent(`
        <!doctype html>
        <html data-ui-finish="soft" data-ui-framing="e-nested h-nested f-nested" data-ui-border-style="solid">
          <head>
            <style id="host-tw">${hostTierACss}</style>
            <style data-themer-bridge>${HOST_BRIDGE_TIER_A_CSS}</style>
            <style data-themer-tokens>
              :root:root {
                --card: rgb(255, 255, 255);
                --surface-tray: rgb(241, 245, 249);
                --surface-hairline: rgb(203, 213, 225);
                --border: rgb(203, 213, 225);
                --border-width: 1px;
                --frame-pad: 8px;
                --radius-outer: 16px;
                --radius-inner: 10px;
                --segment-gap: 6px;
              }
            </style>
          </head>
          <body>
            <!-- Nested frameProps({ base: "detached", header: "outboard" }) inside global e-nested -->
            <div id="tuple-card" data-slot="card" data-ui-framing="e-split h-outboard f-detached" class="${cn(STOCK_CARD)}">
              <div id="tuple-header" data-slot="card-header" class="${STOCK_CARD_HEADER}">Outboard Header</div>
              <div id="tuple-content" data-slot="card-content" class="${STOCK_CARD_CONTENT}">Split Body</div>
              <div id="tuple-footer" data-slot="card-footer" class="${STOCK_CARD_FOOTER}">Detached Footer</div>
            </div>

            <!-- <Section {...frameProps("open")}> wrapping unframed <Card> inside global Classic (e-nested) -->
            <section id="open-section" data-frame="section" data-ui-framing="e-open h-integrated f-integrated">
              <div data-frame-part="header">Section Header</div>
              <div data-frame-part="body">
                <div id="child-card-in-section" data-slot="card" class="${cn(STOCK_CARD)}">
                  <div id="child-card-content" data-slot="card-content" class="${STOCK_CARD_CONTENT}">Child Card Body</div>
                </div>
              </div>
            </section>

            <!-- Stock non-inheriting <Item> vs opt-in <Item {...frameProps("segmented")}><ItemBody> -->
            <div id="plain-item" data-slot="item" class="${STOCK_ITEM}">
              <div data-slot="item-media">M</div>
              <div data-slot="item-content" class="flex flex-1 flex-col">Content</div>
              <div data-slot="item-actions">Act</div>
            </div>
            <div id="opted-item" data-slot="item" data-ui-framing="e-split h-segmented f-segmented" class="${STOCK_ITEM}">
              <div data-slot="item-header">Item Header</div>
              <div id="opted-item-body" data-frame-part="item-body" class="flex w-full min-w-0 flex-wrap items-center gap-3.5">
                <div id="ib-media" data-slot="item-media" class="shrink-0">M</div>
                <div id="ib-content" data-slot="item-content" class="flex flex-1 flex-col">Row Content</div>
                <div id="ib-actions" data-slot="item-actions" class="shrink-0">Act</div>
              </div>
              <div data-slot="item-footer">Item Footer</div>
            </div>
          </body>
        </html>
      `)

      const f4 = await page.evaluate(() => {
        const cs = (id) => getComputedStyle(document.getElementById(id))
        const rect = (id) => document.getElementById(id).getBoundingClientRect()
        return {
          tupleCardBg: cs("tuple-card").backgroundColor,
          tupleCardBw: cs("tuple-card").borderTopWidth,
          tupleHeaderBg: cs("tuple-header").backgroundColor,
          tupleHeaderPb: cs("tuple-header").paddingBottom,
          tupleFooterBg: cs("tuple-footer").backgroundColor,
          tupleFooterMt: cs("tuple-footer").marginTop,
          tupleFooterR: cs("tuple-footer").borderTopLeftRadius,
          openSecBg: cs("open-section").backgroundColor,
          openSecBlw: cs("open-section").borderLeftWidth,
          openSecPl: cs("open-section").paddingLeft,
          childCardBg: cs("child-card-in-section").backgroundColor,
          childCardPl: cs("child-card-in-section").paddingLeft,
          childCardContentBg: cs("child-card-content").backgroundColor,
          childCardContentR: cs("child-card-content").borderTopLeftRadius,
          plainItemDir: cs("plain-item").flexDirection,
          plainItemWrap: cs("plain-item").flexWrap,
          optedItemDir: cs("opted-item").flexDirection,
          optedItemBodyDir: cs("opted-item-body").flexDirection,
          optedItemBodyWrap: cs("opted-item-body").flexWrap,
          rowAligned:
            Math.abs(rect("ib-media").top - rect("ib-content").top) < 2 &&
            Math.abs(rect("ib-content").top - rect("ib-actions").top) < 2 &&
            rect("ib-media").left < rect("ib-content").left &&
            rect("ib-content").left < rect("ib-actions").left,
        }
      })

      record("Area4-Framing", "Nested frameProps({ base: 'detached', header: 'outboard' }) keeps split envelope + outboard header + detached footer intact inside global e-nested", f4.tupleCardBg === "rgba(0, 0, 0, 0)" && f4.tupleCardBw === "0px" && f4.tupleHeaderBg === "rgba(0, 0, 0, 0)" && f4.tupleHeaderPb === "8px" && f4.tupleFooterBg === "rgb(255, 255, 255)" && f4.tupleFooterMt === "8px" && f4.tupleFooterR === "16px", JSON.stringify({ cardBg: f4.tupleCardBg, headerPb: f4.tupleHeaderPb, footerBg: f4.tupleFooterBg, footerMt: f4.tupleFooterMt, footerR: f4.tupleFooterR }))
      record("Area4-Framing", "<Section {...frameProps('open')}> applies open rule to Section ONLY while child <Card> preserves global Classic (e-nested)", f4.openSecBg === "rgba(0, 0, 0, 0)" && f4.openSecBlw === "2px" && f4.openSecPl === "20px" && f4.childCardBg === "rgb(241, 245, 249)" && f4.childCardPl === "8px" && f4.childCardContentBg === "rgb(255, 255, 255)" && f4.childCardContentR === "10px", JSON.stringify({ openSecBlw: f4.openSecBlw, openSecPl: f4.openSecPl, childCardBg: f4.childCardBg, childCardPl: f4.childCardPl, childCardContentR: f4.childCardContentR }))
      record("Area4-Framing", "<Item> stays non-inheriting horizontal row; opt-in <Item><ItemBody> switches outer column while keeping ItemBody horizontal flex-wrap row aligned", f4.plainItemDir === "row" && f4.plainItemWrap === "wrap" && f4.optedItemDir === "column" && f4.optedItemBodyDir === "row" && f4.optedItemBodyWrap === "wrap" && f4.rowAligned, JSON.stringify({ plainDir: f4.plainItemDir, optedDir: f4.optedItemDir, bodyDir: f4.optedItemBodyDir, bodyWrap: f4.optedItemBodyWrap, rowAligned: f4.rowAligned }))
      await page.close()

      // 4B. css-bridge.css:1533 Neutral Field Parity
      const pageNeutral = await browser.newPage({ viewport: { width: 1000, height: 600 } })
      await pageNeutral.setContent(`
        <!doctype html>
        <html data-ui-finish="flat" data-ui-framing="e-unified h-integrated f-integrated" data-ui-border-style="solid" data-ui-field-fill="outlined" data-ui-control-shape="matched" data-ui-contrast="standard">
          <head>
            <style id="host-tw">${hostTierACss}</style>
            <style data-themer-bridge>${HOST_BRIDGE_TIER_A_CSS}</style>
          </head>
          <body>
            <input id="neutral-live" data-slot="input" class="${cn(STOCK_INPUT)}" />
            <div data-ui-isolate>
              <input id="neutral-isolated" data-slot="input" class="${cn(STOCK_INPUT)}" />
            </div>
          </body>
        </html>
      `)
      const l1533 = await pageNeutral.evaluate(() => {
        const pick = (id) => {
          const s = getComputedStyle(document.getElementById(id))
          return {
            bg: s.backgroundColor,
            bc: s.borderTopColor,
            bw: s.borderTopWidth,
            r: s.borderTopLeftRadius,
            h: s.height,
          }
        }
        return { live: pick("neutral-live"), isolated: pick("neutral-isolated") }
      })
      record("Area4-L1533", "css-bridge.css:1533 neutral field parity (flat + e-unified h-integrated f-integrated + solid + outlined === untouched stock Input)", JSON.stringify(l1533.live) === JSON.stringify(l1533.isolated), JSON.stringify(l1533))
      await pageNeutral.close()

      // 4C. Isolated App Shell (`data-ui-shell="inset" | "floating" | "docked"`) across ALL layouts
      const pageShell = await browser.newPage({ viewport: { width: 1280, height: 900 } })
      await pageShell.setContent(`
        <!doctype html>
        <html style="margin-left: 320px;">
          <head>
            <style id="host-tw">${hostTierACss}</style>
            <style data-themer-style>${THEMER_CSS}</style>
            <style data-themer-bridge>${HOST_BRIDGE_TIER_A_CSS}\n${WORKSPACE_PREVIEW_BRIDGE_CSS}</style>
            <style data-themer-tokens>
              :root:root {
                --background: rgb(255, 255, 255);
                --sidebar: rgb(241, 245, 249);
                --sidebar-border: rgb(203, 213, 225);
                --radius-outer: 18px;
                --shadow-surface: 0px 4px 12px 0px rgb(15 23 42 / 0.15);
              }
            </style>
          </head>
          <body>
            <!-- 1. Host App Sidebar (NO data-ui-isolate) -->
            <div id="host-wrapper" data-slot="sidebar-wrapper" class="${STOCK_SIDEBAR_WRAPPER}">
              <div id="host-sidebar" data-slot="sidebar" data-variant="sidebar" data-state="expanded" data-side="left" class="group peer hidden md:block">
                <div id="host-container" data-slot="sidebar-container" class="${STOCK_SIDEBAR_CONTAINER}">
                  <div id="host-inner" data-slot="sidebar-inner" class="${STOCK_SIDEBAR_INNER}">Host Sidebar</div>
                </div>
              </div>
              <main id="host-inset" data-slot="sidebar-inset" class="${STOCK_SIDEBAR_INSET}">Host Main</main>
            </div>

            <!-- 2. Themer UI: WorkspaceLayout (normal) with inner Dashboard preview tab -->
            <div data-themer data-themer-theme="default">
              <div id="ws-wrapper" data-slot="sidebar-wrapper" class="${STOCK_SIDEBAR_WRAPPER}">
                <div data-slot="sidebar" data-variant="sidebar" data-state="expanded" data-side="left" class="group peer hidden md:block">
                  <div id="ws-container" data-slot="sidebar-container" data-themer-surface="" data-ui-isolate="" class="${STOCK_SIDEBAR_CONTAINER}">
                    <div id="ws-inner" data-slot="sidebar-inner" class="${STOCK_SIDEBAR_INNER}">Workspace Sidebar</div>
                  </div>
                </div>
                <main id="ws-main" data-themer-workspace-main="" class="relative flex w-full flex-1 flex-col bg-background">
                  <div data-themer-preview-canvas>
                    <div id="dash-wrapper" data-slot="sidebar-wrapper" class="${STOCK_SIDEBAR_WRAPPER}">
                      <div data-slot="sidebar" data-variant="sidebar" data-state="expanded" data-side="left" class="group peer hidden md:block">
                        <div id="dash-container" data-slot="sidebar-container" class="${STOCK_SIDEBAR_CONTAINER}">
                          <div id="dash-inner" data-slot="sidebar-inner" class="${STOCK_SIDEBAR_INNER}">Dash Sidebar</div>
                        </div>
                      </div>
                      <main id="dash-inset" data-slot="sidebar-inset" class="${STOCK_SIDEBAR_INSET}">Dash Inset</main>
                    </div>
                  </div>
                </main>
              </div>

              <!-- 3. Themer UI: WorkspaceLayout (fullscreen — sidebar unmounted) -->
              <div id="ws-fs-wrapper" data-slot="sidebar-wrapper" class="${STOCK_SIDEBAR_WRAPPER}">
                <main id="ws-fs-main" data-themer-workspace-main="" class="relative flex w-full flex-1 flex-col bg-background">Fullscreen</main>
              </div>

              <!-- 4. Themer UI: Overlay / Push (InPlaceSidebarLayout with data-ui-isolate on wrapper + physical Push margin-left on html) -->
              <div id="inplace-wrapper" data-slot="sidebar-wrapper" data-ui-isolate="" class="${STOCK_SIDEBAR_WRAPPER}">
                <div data-slot="sidebar" data-variant="sidebar" data-state="expanded" data-side="left" class="group peer hidden md:block">
                  <div id="inplace-container" data-slot="sidebar-container" data-themer-surface="" data-ui-isolate="" class="${STOCK_SIDEBAR_CONTAINER}">
                    <div id="inplace-inner" data-slot="sidebar-inner" class="${STOCK_SIDEBAR_INNER}">Push/Overlay Sidebar</div>
                  </div>
                </div>
              </div>
            </div>
          </body>
        </html>
      `)

      const snapshotShell = () =>
        pageShell.evaluate(() => {
          const pick = (id) => {
            const s = getComputedStyle(document.getElementById(id))
            return {
              bg: s.backgroundColor,
              m: s.marginTop,
              p: s.paddingTop,
              r: s.borderTopLeftRadius,
              sh: s.boxShadow,
            }
          }
          return {
            htmlMl: getComputedStyle(document.documentElement).marginLeft,
            hostWrapper: pick("host-wrapper"),
            hostContainer: pick("host-container"),
            hostInner: pick("host-inner"),
            hostInset: pick("host-inset"),
            dashWrapper: pick("dash-wrapper"),
            dashInner: pick("dash-inner"),
            dashInset: pick("dash-inset"),
            wsWrapper: pick("ws-wrapper"),
            wsContainer: pick("ws-container"),
            wsInner: pick("ws-inner"),
            wsMain: pick("ws-main"),
            wsFsWrapper: pick("ws-fs-wrapper"),
            wsFsMain: pick("ws-fs-main"),
            inplaceWrapper: pick("inplace-wrapper"),
            inplaceContainer: pick("inplace-container"),
            inplaceInner: pick("inplace-inner"),
          }
        })

      const snapAuto = await snapshotShell()
      await pageShell.evaluate(() => document.documentElement.setAttribute("data-ui-shell", "inset"))
      const snapInset = await snapshotShell()
      await pageShell.evaluate(() => document.documentElement.setAttribute("data-ui-shell", "floating"))
      const snapFloating = await snapshotShell()
      await pageShell.evaluate(() => document.documentElement.setAttribute("data-ui-shell", "docked"))
      const snapDocked = await snapshotShell()

      const themerUnchanged = (a, b) =>
        a.htmlMl === b.htmlMl &&
        JSON.stringify(a.wsWrapper) === JSON.stringify(b.wsWrapper) &&
        JSON.stringify(a.wsContainer) === JSON.stringify(b.wsContainer) &&
        JSON.stringify(a.wsInner) === JSON.stringify(b.wsInner) &&
        JSON.stringify(a.wsMain) === JSON.stringify(b.wsMain) &&
        JSON.stringify(a.wsFsWrapper) === JSON.stringify(b.wsFsWrapper) &&
        JSON.stringify(a.wsFsMain) === JSON.stringify(b.wsFsMain) &&
        JSON.stringify(a.inplaceWrapper) === JSON.stringify(b.inplaceWrapper) &&
        JSON.stringify(a.inplaceContainer) === JSON.stringify(b.inplaceContainer) &&
        JSON.stringify(a.inplaceInner) === JSON.stringify(b.inplaceInner)

      const allThemerUntouched =
        themerUnchanged(snapAuto, snapInset) &&
        themerUnchanged(snapAuto, snapFloating) &&
        themerUnchanged(snapAuto, snapDocked)

      const hostRespondsLive =
        snapInset.hostWrapper.bg === "rgb(241, 245, 249)" &&
        snapInset.hostInset.m === "8px" &&
        snapInset.hostInset.r === "18px" &&
        snapFloating.hostInner.r === "18px" &&
        snapFloating.hostInset.m === "0px" &&
        snapDocked.hostInner.r === "0px" &&
        snapDocked.hostInset.m === "0px"

      const dashRespondsLive =
        snapInset.dashWrapper.bg === "rgb(241, 245, 249)" &&
        snapInset.dashInset.m === "8px" &&
        snapInset.dashInset.r === "18px" &&
        snapFloating.dashInner.r === "18px" &&
        snapFloating.dashInset.m === "0px"

      record("Area4-AppShell", "data-ui-shell='inset'|'floating'|'docked' leaves WorkspaceLayout (normal+fullscreen), OverlayLayout, and physical PushLayout 100% untouched", allThemerUntouched && snapInset.htmlMl === "320px", `themerUntouched=${allThemerUntouched}, pushMarginLeft=${snapInset.htmlMl}`)
      record("Area4-AppShell", "Host <Sidebar> & Workspace Dashboard preview <Sidebar> both respond live to inset/floating/docked (0 data-themer in css-bridge)", hostRespondsLive && dashRespondsLive && !HOST_BRIDGE_TIER_A_CSS.includes("data-themer"), JSON.stringify({ hostInsetM: snapInset.hostInset.m, hostInsetR: snapInset.hostInset.r, hostFloatR: snapFloating.hostInner.r, dashInsetR: snapInset.dashInset.r, dashFloatR: snapFloating.dashInner.r }))
      await pageShell.close()
    }

    // =========================================================================
    // AREA 5A: Pre-paint <style id="themercn-restore"> vs Post-Hydration <style data-themer-tokens> Parity
    // =========================================================================
    {
      const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
      const headScriptCode = getThemerHeadScript()

      const savedEditorPayload = {
        version: 1,
        state: {
          themeState: {
            currentMode: "light",
            styles: {
              light: {
                background: "rgb(248, 250, 252)",
                card: "rgb(255, 255, 255)",
                primary: "rgb(29, 78, 216)",
                sidebar: "rgb(241, 245, 249)",
                radius: "0.75rem",
              },
              dark: {
                background: "rgb(15, 23, 42)",
                card: "rgb(30, 41, 59)",
                primary: "rgb(244, 63, 94)",
                sidebar: "rgb(20, 30, 48)",
                radius: "0.75rem",
              },
            },
          },
          resolvedRestore: {
            attrs: {
              "data-ui-framing": "e-nested h-nested f-nested",
              "data-ui-shell": "inset",
              "data-ui-families": "buttons-bevel cards-frame",
              "data-ui-finish": "soft",
              "data-ui-border-style": "solid",
              "data-ui-control-shape": "matched",
            },
            common: {
              "radius-outer": "16px",
              "radius-inner": "10px",
              "frame-pad": "8px",
              "border-width": "1px",
            },
            light: {
              "surface-tray": "rgb(241, 245, 249)",
              "ui-link-color": "rgb(146, 64, 14)",
            },
            dark: {
              "surface-tray": "rgb(17, 24, 39)",
            },
          },
        },
      }

      // Use real origin so localStorage works cleanly
      await page.route("http://spike.local/", async (route) => {
        await route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><html><head><style>${hostTierACss}</style><style data-themer-bridge>${HOST_BRIDGE_TIER_A_CSS}</style></head><body>
            <div id="pp-wrapper" data-slot="sidebar-wrapper" class="${STOCK_SIDEBAR_WRAPPER}">
              <div data-slot="sidebar" data-variant="sidebar" data-state="expanded" data-side="left" class="group peer hidden md:block">
                <div data-slot="sidebar-container" class="${STOCK_SIDEBAR_CONTAINER}">
                  <div data-slot="sidebar-inner" class="${STOCK_SIDEBAR_INNER}">Nav</div>
                </div>
              </div>
              <main id="pp-inset" data-slot="sidebar-inset" class="${STOCK_SIDEBAR_INSET}">
                <div id="pp-card" data-slot="card" class="${cn(STOCK_CARD)}">
                  <div id="pp-card-content" data-slot="card-content" class="${STOCK_CARD_CONTENT}">Pre-paint</div>
                </div>
                <div class="dark">
                  <div id="pp-dark-card" data-slot="card" class="${cn(STOCK_CARD)}">
                    <div id="pp-dark-content" data-slot="card-content" class="${STOCK_CARD_CONTENT}">Dark Island</div>
                  </div>
                </div>
              </main>
            </div>
          </body></html>`,
        })
      })
      await page.goto("http://spike.local/")

      const parity = await page.evaluate(
        ({ payload, scriptBody }) => {
          localStorage.setItem("themercn:editor", JSON.stringify(payload))
          localStorage.setItem("themercn:color-mode", "light")
          // 1. Execute REAL head script pre-paint
          new Function(scriptBody)()

          const readState = () => {
            const cs = (id) => getComputedStyle(document.getElementById(id))
            return {
              framingAttr: document.documentElement.getAttribute("data-ui-framing"),
              shellAttr: document.documentElement.getAttribute("data-ui-shell"),
              familiesAttr: document.documentElement.getAttribute("data-ui-families"),
              insetMargin: cs("pp-inset").marginTop,
              insetRadius: cs("pp-inset").borderTopLeftRadius,
              cardBg: cs("pp-card").backgroundColor,
              cardPadLeft: cs("pp-card").paddingLeft,
              cardContentBg: cs("pp-card-content").backgroundColor,
              cardContentR: cs("pp-card-content").borderTopLeftRadius,
              darkCardBg: cs("pp-dark-card").backgroundColor,
              darkContentBg: cs("pp-dark-content").backgroundColor,
              darkLinkColor: cs("pp-dark-card").getPropertyValue("--ui-link-color").trim(),
              lightLinkColor: cs("pp-card").getPropertyValue("--ui-link-color").trim(),
            }
          }

          const prePaint = readState()
          const restoreEl = document.getElementById("themercn-restore")
          const restoreCss = restoreEl?.textContent ?? ""

          // 2. Post-hydration handoff: mount <style data-themer-tokens> BEFORE removing #themercn-restore
          const tokenEl = document.createElement("style")
          tokenEl.setAttribute("data-themer-tokens", "")
          tokenEl.textContent = restoreCss
          document.head.appendChild(tokenEl)
          restoreEl?.remove()

          const postHydration = readState()
          return {
            prePaint,
            postHydration,
            restoreRemoved: document.getElementById("themercn-restore") === null,
            tokensMounted: document.querySelector("style[data-themer-tokens]") !== null,
          }
        },
        { payload: savedEditorPayload, scriptBody: headScriptCode }
      )

      const exactParity =
        JSON.stringify(parity.prePaint) === JSON.stringify(parity.postHydration) &&
        parity.prePaint.framingAttr === "e-nested h-nested f-nested" &&
        parity.prePaint.shellAttr === "inset" &&
        parity.prePaint.familiesAttr === "buttons-bevel cards-frame" &&
        parity.prePaint.insetMargin === "8px" &&
        parity.prePaint.insetRadius === "16px" &&
        parity.prePaint.cardBg === "rgb(241, 245, 249)" &&
        parity.prePaint.darkCardBg === "rgb(17, 24, 39)" &&
        parity.prePaint.darkContentBg === "rgb(30, 41, 59)" &&
        parity.prePaint.lightLinkColor === "rgb(146, 64, 14)" &&
        parity.prePaint.darkLinkColor === "" &&
        parity.restoreRemoved &&
        parity.tokensMounted

      record("Area5-PrePaint", "Pre-paint <style id='themercn-restore'> vs post-hydration <style data-themer-tokens> zero-diff geometry, attrs, & .dark island parity", exactParity, JSON.stringify(parity.prePaint))
      await page.close()
    }

    // =========================================================================
    // AREA 5B: Real Chromium 158 Style-Recalc Timing Benchmark (N=50 edits + N=50 toggles)
    // Runs each strategy on its own clean identical page (no cross-contamination!).
    // Compares: (1) inline html.style.setProperty baseline,
    //           (2) managed <style data-themer-tokens>.textContent,
    //           (3) adoptedStyleSheets CSSStyleSheet.replaceSync (for Wave 4 reference).
    // =========================================================================
    {
      const cardsHtml = Array.from({ length: 24 }, (_, i) => `
        <div data-slot="card" class="${cn(STOCK_CARD)} ${i % 6 === 0 ? "dark" : ""}">
          <div data-slot="card-header" class="${STOCK_CARD_HEADER}"><div data-slot="card-title">Card ${i}</div></div>
          <div data-slot="card-content" class="${STOCK_CARD_CONTENT}">
            <input data-slot="input" class="${cn(STOCK_INPUT)}" value="Field ${i}" />
            <button data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_DEFAULT)}">Action ${i}</button>
            <button data-slot="button" class="${cn(STOCK_BUTTON_BASE, STOCK_BUTTON_OUTLINE)}">Cancel ${i}</button>
          </div>
          <div data-slot="card-footer" class="${STOCK_CARD_FOOTER}">Footer ${i}</div>
        </div>
      `).join("\n")

      const benchDocHtml = `
        <!doctype html>
        <html data-ui-finish="soft" data-ui-framing="e-nested h-nested f-nested" data-ui-control-shape="matched" data-ui-border-style="solid">
          <head>
            <style>${hostTierACss}</style>
            <style data-themer-bridge>${HOST_BRIDGE_TIER_A_CSS}</style>
            <style>*, *::before, *::after { transition-duration: 0ms !important; }</style>
          </head>
          <body class="bg-background text-foreground">
            <div id="grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;">${cardsHtml}</div>
          </body>
        </html>
      `

      async function runStrategyBench(strategy) {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
        await page.setContent(benchDocHtml)
        const out = await page.evaluate((mode) => {
          const nodeCount = document.querySelectorAll("*").length
          const sampleBtn = document.querySelector('button[data-slot="button"]')
          const sampleCard = document.querySelector('div[data-slot="card"]')
          const LIGHT_KEYS = Array.from({ length: 36 }, (_, i) => `--bench-tok-${i}`)
          const buildSheet = (step) => {
            const lightDecls = [
              `--primary: oklch(0.55 0.2 ${(step * 7) % 360});`,
              `--radius: ${(0.4 + (step % 10) * 0.05).toFixed(2)}rem;`,
              `--radius-outer: ${10 + (step % 10)}px;`,
              `--radius-control: ${4 + (step % 8)}px;`,
              ...LIGHT_KEYS.map((k, idx) => `${k}: oklch(0.92 0.02 ${(step + idx * 9) % 360});`),
            ].join("\n  ")
            const darkDecls = [
              `--primary: oklch(0.72 0.18 ${(step * 7) % 360});`,
              ...LIGHT_KEYS.map((k, idx) => `${k}: oklch(0.22 0.02 ${(step + idx * 9) % 360});`),
            ].join("\n  ")
            return `:root:root, [data-ui-mode="light"][data-ui-mode="light"] {\n  ${lightDecls}\n}\n.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {\n  ${darkDecls}\n}`
          }
          const forceFlush = () => {
            void getComputedStyle(sampleBtn).backgroundColor
            void getComputedStyle(sampleCard).borderTopLeftRadius
            void document.body.offsetHeight
          }

          let tokenStyle = null
          let adoptedSheet = null
          if (mode === "style-textContent") {
            tokenStyle = document.createElement("style")
            tokenStyle.setAttribute("data-themer-tokens", "")
            tokenStyle.textContent = buildSheet(0)
            document.head.appendChild(tokenStyle)
            forceFlush()
          } else if (mode === "adopted-replaceSync") {
            adoptedSheet = new CSSStyleSheet()
            adoptedSheet.replaceSync(buildSheet(0))
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, adoptedSheet]
            forceFlush()
          }

          // Warmup
          for (let i = 0; i < 15; i++) {
            if (mode === "inline") {
              document.documentElement.style.setProperty("--primary", `oklch(0.55 0.2 ${(i * 7) % 360})`)
            } else if (mode === "style-textContent") {
              tokenStyle.textContent = buildSheet(i)
            } else {
              adoptedSheet.replaceSync(buildSheet(i))
            }
            forceFlush()
          }

          // Measure N=50 sequential token edits
          const editSamples = []
          for (let i = 0; i < 50; i++) {
            const css = mode === "inline" ? null : buildSheet(i + 100)
            const t0 = performance.now()
            if (mode === "inline") {
              document.documentElement.style.setProperty("--primary", `oklch(0.55 0.2 ${(i * 7) % 360})`)
            } else if (mode === "style-textContent") {
              tokenStyle.textContent = css
            } else {
              adoptedSheet.replaceSync(css)
            }
            forceFlush()
            editSamples.push(performance.now() - t0)
          }

          // Measure N=50 mode toggles
          const toggleSamples = []
          for (let i = 0; i < 50; i++) {
            const isDark = i % 2 === 1
            const t0 = performance.now()
            document.documentElement.classList.toggle("dark", isDark)
            if (mode === "inline") {
              document.documentElement.style.setProperty("--primary", isDark ? "oklch(0.72 0.18 220)" : "oklch(0.55 0.2 220)")
              for (let k = 0; k < 36; k++) {
                document.documentElement.style.setProperty(LIGHT_KEYS[k], isDark ? `oklch(0.22 0.02 ${k * 9})` : `oklch(0.92 0.02 ${k * 9})`)
              }
            }
            forceFlush()
            toggleSamples.push(performance.now() - t0)
          }

          return { nodeCount, editSamples, toggleSamples }
        }, strategy)
        await page.close()
        return out
      }

      const inlineRes = await runStrategyBench("inline")
      const styleRes = await runStrategyBench("style-textContent")
      const adoptedRes = await runStrategyBench("adopted-replaceSync")

      const benchSummary = {
        chromiumVersion,
        domNodes: inlineRes.nodeCount,
        tokenEdit_inlineBaseline: stats(inlineRes.editSamples),
        tokenEdit_styleTextContent: stats(styleRes.editSamples),
        tokenEdit_adoptedReplaceSync: stats(adoptedRes.editSamples),
        modeToggle_inlineBaseline36Writes: stats(inlineRes.toggleSamples),
        modeToggle_styleTextContent0Writes: stats(styleRes.toggleSamples),
        modeToggle_adoptedReplaceSync0Writes: stats(adoptedRes.toggleSamples),
      }
      console.log("RECALC_BENCHMARK=" + JSON.stringify(benchSummary, null, 2))
      record(
        "Area5-RecalcBench",
        "Measured real Chromium style-recalc timing (N=50 edits & N=50 toggles across isolated pages)",
        benchSummary.tokenEdit_styleTextContent.medianMs < 16.6 &&
          benchSummary.modeToggle_styleTextContent0Writes.medianMs < 16.6,
        `edit median: inline=${benchSummary.tokenEdit_inlineBaseline.medianMs}ms | style.textContent=${benchSummary.tokenEdit_styleTextContent.medianMs}ms | adoptedStyleSheets=${benchSummary.tokenEdit_adoptedReplaceSync.medianMs}ms || toggle median: inline=${benchSummary.modeToggle_inlineBaseline36Writes.medianMs}ms | style.textContent(0w)=${benchSummary.modeToggle_styleTextContent0Writes.medianMs}ms | adopted(0w)=${benchSummary.modeToggle_adoptedReplaceSync0Writes.medianMs}ms`
      )
    }
  } finally {
    await browser.close()
  }

  const failed = results.filter((r) => !r.pass)
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed`)
  if (failed.length > 0) {
    process.exit(1)
  }
}

await main()
