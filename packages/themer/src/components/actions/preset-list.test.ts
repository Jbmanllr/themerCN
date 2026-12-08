// The picker's list rules: search, prev/next cycling and shuffle all act on
// the filtered list; the "New" badge window is five days; the trigger label
// carries `*` only while edits are unsaved.
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  cyclePresetId,
  filterPresetGroups,
  filterPresetIds,
  formatPresetTriggerLabel,
  isPresetNew,
  pickRandomPresetId,
} from "./preset-list"

const labels: Record<string, string> = {
  default: "Default",
  "ocean-breeze": "Ocean Breeze",
  "themer-ocean-breeze": "Ocean Breeze (Themer)",
  nature: "Nature",
  brand: "Brand",
}
const ids = Object.keys(labels)
const getLabel = (id: string) => labels[id] ?? id

describe("preset list filtering and cycling", () => {
  it("filters by id or label, case-insensitively", () => {
    expect(filterPresetIds(ids, "  OCEAN ", getLabel)).toEqual([
      "ocean-breeze",
      "themer-ocean-breeze",
    ])
    expect(filterPresetIds(ids, "", getLabel)).toEqual(ids)
  })

  it("filters preset groups in order and omits empty groups", () => {
    const groups = [
      { id: "host", label: "App Presets", presetIds: ["brand"] },
      { id: "flagship", label: "Flagship", presetIds: ["ocean-breeze"] },
      {
        id: "catalog",
        label: "Classic Catalog",
        presetIds: ["default", "nature", "themer-ocean-breeze"],
      },
    ] as const

    expect(filterPresetGroups(groups, "", getLabel)).toBe(groups)
    expect(filterPresetGroups(groups, "ocean", getLabel)).toEqual([
      { id: "flagship", label: "Flagship", presetIds: ["ocean-breeze"] },
      {
        id: "catalog",
        label: "Classic Catalog",
        presetIds: ["themer-ocean-breeze"],
      },
    ])
    expect(filterPresetGroups(groups, "no-match", getLabel)).toEqual([])
  })

  it("cycles within the filtered list and wraps around", () => {
    const filtered = filterPresetIds(ids, "ocean", getLabel)
    expect(cyclePresetId(filtered, "ocean-breeze", "next")).toBe(
      "themer-ocean-breeze"
    )
    expect(cyclePresetId(filtered, "themer-ocean-breeze", "next")).toBe(
      "ocean-breeze"
    )
    expect(cyclePresetId(filtered, "ocean-breeze", "prev")).toBe(
      "themer-ocean-breeze"
    )
  })

  it("enters the filtered list at its ends when the current preset is filtered out", () => {
    const filtered = filterPresetIds(ids, "ocean", getLabel)
    expect(cyclePresetId(filtered, "brand", "next")).toBe("ocean-breeze")
    expect(cyclePresetId(filtered, "brand", "prev")).toBe("themer-ocean-breeze")
    expect(cyclePresetId([], "brand", "next")).toBeUndefined()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("shuffles to another preset of the filtered list", () => {
    const filtered = filterPresetIds(ids, "ocean", getLabel)
    for (const r of [0, 0.5, 0.999]) {
      vi.spyOn(Math, "random").mockReturnValue(r)
      expect(pickRandomPresetId(filtered, "ocean-breeze")).toBe(
        "themer-ocean-breeze"
      )
    }
    vi.spyOn(Math, "random").mockReturnValue(0.7)
    expect(pickRandomPresetId(["brand"], "brand")).toBe("brand")
    expect(pickRandomPresetId([], "brand")).toBeUndefined()
  })
})

describe("preset badges and markers", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("marks presets created within five days as new", () => {
    vi.useFakeTimers()
    vi.setSystemTime(Date.parse("2026-10-03T12:00:00Z"))
    expect(isPresetNew("2026-10-01")).toBe(true)
    expect(isPresetNew("2026-09-27")).toBe(false)
    expect(isPresetNew(undefined)).toBe(false)
    expect(isPresetNew("not a date")).toBe(false)
  })

  it("adds * to the label only while edits are unsaved", () => {
    expect(formatPresetTriggerLabel("Brand", true)).toBe("Brand*")
    expect(formatPresetTriggerLabel("Brand", false)).toBe("Brand")
  })
})
