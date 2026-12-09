// Checks the built entries a Host app imports where the Themer may be off
// (run after `build`, as part of `check:package`): `loader`, `head-script`
// and `next` must reach no Themer code. None shares a tsdown config with the
// core, and `loader` and `next` share one only because they share no module
// (tsdown.config.ts), so each must be a single file: it fails if one
// imports another file of `dist` (statically or dynamically), imports a
// package outside its allow-list (a self-reference to `themercn` included),
// or outgrows its size budget.
//
// The imports are read with a regex over these small files, comments
// removed; anything else that looks like an import counts, so a false match
// fails the check rather than hiding a leak.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

// Budgets are bytes of unminified output: today's size plus headroom.
// Hitting one means Themer code (or the font catalogue) leaked in; raise it
// only for a deliberate change to the entry itself.
const ISOLATED = {
  "dist/loader.js": { packages: ["react", "react/jsx-runtime"], budget: 3_000 },
  "dist/head-script.js": { packages: [], budget: 12_000 },
  "dist/next.js": { packages: ["react", "react/jsx-runtime"], budget: 12_000 },
}

const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])([^"']+)\1/g
const STATIC_IMPORT_RE = /(?:\bfrom\s*|\bimport\s+)(["'])(\.[^"']+)\1/g

// Export-only and lazy Workspace Preview bridge strings must stay strictly
// inside lazy chunks (never in the eager `dist/index.js` entry or its static
// chunk graph).
const FORBIDDEN_EAGER_MARKERS = [
  "BRIDGE_LAYERS_PRETTY_CSS",
  "BRIDGE_REGISTRY_CSS",
  "BRIDGE_PROPERTIES_PRETTY_CSS",
  "themer-properties.css",
  "WORKSPACE_PREVIEW_BRIDGE_CSS",
  "@scope ([data-themer-preview-canvas], [data-themer-preview-portals]) to ([data-themer-host], [data-ui-isolate])",
]

const errors = []

for (const [entry, { packages, budget }] of Object.entries(ISOLATED)) {
  const file = path.join(pkgDir, entry)
  if (!fs.existsSync(file)) {
    errors.push(`${entry} is missing (run the build first)`)
    continue
  }
  const code = fs.readFileSync(file, "utf8")
  // JSDoc examples (`import("themercn")`) are kept in the output.
  const statements = code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
  for (const [, , specifier] of statements.matchAll(IMPORT_RE)) {
    if (specifier.startsWith("."))
      errors.push(`${entry} imports ${specifier}: it must reach no other file`)
    else if (!packages.includes(specifier))
      errors.push(`${entry} imports ${specifier}`)
  }
  const size = Buffer.byteLength(code)
  if (size > budget)
    errors.push(`${entry} is ${size} bytes, over its ${budget} budget`)
}

// Inspect eager `dist/index.js` + any statically imported relative chunks.
const eagerEntry = path.join(pkgDir, "dist/index.js")
if (!fs.existsSync(eagerEntry)) {
  errors.push("dist/index.js is missing (run the build first)")
} else {
  const visited = new Set()
  const queue = [eagerEntry]
  while (queue.length > 0) {
    const file = queue.pop()
    if (!file || visited.has(file)) continue
    visited.add(file)
    const code = fs.readFileSync(file, "utf8")
    const rel = path.relative(pkgDir, file)
    for (const marker of FORBIDDEN_EAGER_MARKERS) {
      if (code.includes(marker)) {
        errors.push(
          `${rel} contains export-only marker "${marker}": keep export CSS in lazy chunks`
        )
      }
    }
    for (const [, , specifier] of code.matchAll(STATIC_IMPORT_RE)) {
      const resolved = path.resolve(path.dirname(file), specifier)
      if (fs.existsSync(resolved)) queue.push(resolved)
    }
  }
}

if (errors.length) {
  console.error(`check-entries:\n  ${errors.join("\n  ")}`)
  process.exit(1)
}
console.log(
  `check-entries: ${Object.keys(ISOLATED).join(", ")}, dist/index.js (eager) OK`
)
