import { readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
  ARCHITECTURE_SECTIONS,
  CONTAINER_FRAMINGS,
  filterPlaygroundCatalog,
  playgroundComponents,
  playgroundSections,
  visualPlaygroundComponents,
} from "./design-system"

describe("Playground Curated Canvas catalog", () => {
  // Enforced completeness guard: fails CI if a future `shadcn add` puts a
  // component in packages/ui/src/components without adding it to the Playground.
  it("matches all 63 files in packages/ui/src/components (62 visual + direction)", () => {
    const dir = fileURLToPath(
      new URL("../../../packages/ui/src/components", import.meta.url)
    )
    const onDisk = readdirSync(dir)
      .filter((file) => file.endsWith(".tsx"))
      .map((file) => file.replace(/\.tsx$/, ""))
      .sort()

    expect(playgroundComponents.map((c) => c.slug).sort()).toEqual(onDisk)
    expect(visualPlaygroundComponents).toHaveLength(62)
    expect(visualPlaygroundComponents.map((c) => c.slug)).not.toContain(
      "direction"
    )
  })

  it("organizes all 62 visual components across 9 thematic sections with zero duplicates", () => {
    expect(playgroundSections).toHaveLength(9)
    expect(playgroundSections.map((s) => s.count)).toEqual([
      6, 8, 5, 13, 8, 3, 11, 2, 6,
    ])

    const seen = new Set<string>()
    for (const section of playgroundSections) {
      for (const component of section.components) {
        expect(seen.has(component.slug), `duplicate ${component.slug}`).toBe(
          false
        )
        seen.add(component.slug)
      }
    }
    expect(seen.size).toBe(62)
  })

  it("lists all 8 Container Framings with CardSurface metadata", () => {
    expect(CONTAINER_FRAMINGS.map((item) => item.id)).toEqual([
      "unified",
      "nested",
      "segmented",
      "outboard",
      "detached",
      "open",
      "sleeve",
      "immersive",
    ])
    expect(
      CONTAINER_FRAMINGS.filter((item) => item.usesCardSurface).map(
        (item) => item.id
      )
    ).toEqual(["nested", "detached", "sleeve"])
  })

  it("exposes the 4 Architecture sidebar sections with plain-English metadata", () => {
    expect(ARCHITECTURE_SECTIONS.map((item) => item.id)).toEqual([
      "overview",
      "sec-layout-atlas",
      "sec-layers",
      "sec-scopes",
    ])
    for (const item of ARCHITECTURE_SECTIONS) {
      expect(item.title.length).toBeGreaterThan(0)
      expect(item.shortLabel.length).toBeGreaterThan(0)
      expect(item.description.length).toBeGreaterThan(10)
    }
  })

  it("keeps showcase section descriptions free of raw internal jargon", () => {
    for (const section of playgroundSections) {
      expect(section.description).not.toMatch(
        /Law \d|Z = \+2|--surface-floating|ADR \d{4}/
      )
    }
  })

  it("filters components by slug, label, family, and description (ancestor-safe)", () => {
    const all = filterPlaygroundCatalog("")
    expect(all.isFiltering).toBe(false)
    expect(all.matchedSlugs.size).toBe(62)
    expect(all.matchedSectionIds.size).toBe(9)

    const codeMatch = filterPlaygroundCatalog("code-block")
    expect(codeMatch.isFiltering).toBe(true)
    expect(codeMatch.matchedSlugs.has("code-block")).toBe(true)
    expect(codeMatch.matchedSectionIds.has("sec-ai")).toBe(true)
    expect(codeMatch.matchedSectionIds.size).toBe(1)

    const fieldsMatch = filterPlaygroundCatalog("fields")
    expect(fieldsMatch.matchedSlugs.size).toBeGreaterThanOrEqual(13)
    expect(fieldsMatch.matchedSectionIds.has("sec-forms")).toBe(true)

    // Filtering "email" / "single-line" matches `input` without matching `label`,
    // proving `<ComponentSlot slug="label" descendantSlugs={["input"]}>` is required.
    for (const term of ["email", "single-line"]) {
      const inputMatch = filterPlaygroundCatalog(term)
      expect(inputMatch.matchedSlugs.has("input"), term).toBe(true)
      expect(inputMatch.matchedSlugs.has("label"), term).toBe(false)
      expect(inputMatch.matchedSectionIds.has("sec-forms"), term).toBe(true)
    }

    const emptyMatch = filterPlaygroundCatalog("zzz-nonexistent-widget")
    expect(emptyMatch.matchedSlugs.size).toBe(0)
    expect(emptyMatch.matchedSectionIds.size).toBe(0)
  })
})
