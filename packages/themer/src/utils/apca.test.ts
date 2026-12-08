// Clean-room APCA 0.0.98G-4g tests (ADR 0005): pins our gamma-2.4 math against
// all 6 published reference vectors, verifies signed polarity formatting and
// advisory band classification, and enforces the zero-dependency license guard.
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import type { SrgbTuple } from "../types"
import { classifyApcaBand, computeApcaLc, formatApcaLc } from "./apca"

const here = dirname(fileURLToPath(import.meta.url))

function hexToSrgb(hex: string): SrgbTuple {
  const clean = hex.replace(/^#/, "")
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean
  return {
    r: Number.parseInt(full.slice(0, 2), 16) / 255,
    g: Number.parseInt(full.slice(2, 4), 16) / 255,
    b: Number.parseInt(full.slice(4, 6), 16) / 255,
  }
}

describe("clean-room APCA 0.0.98G-4g (ADR 0005)", () => {
  it.each([
    ["#000000", "#ffffff", 106.04],
    ["#ffffff", "#000000", -107.88],
    ["#888888", "#ffffff", 63.06],
    ["#ffffff", "#888888", -68.54],
    ["#112233", "#ddeeff", 91.67],
    ["#ddeeff", "#112233", -93.07],
  ] as const)(
    "matches published 0.0.98G-4g vector %s on %s -> Lc %d",
    (txtHex, bgHex, expectedLc) => {
      const lc = computeApcaLc(hexToSrgb(txtHex), hexToSrgb(bgHex))
      expect(lc).toBeCloseTo(expectedLc, 2)
    }
  )

  it("returns 0 below minimum luminance delta and low-contrast clip thresholds", () => {
    expect(computeApcaLc(hexToSrgb("#777777"), hexToSrgb("#777777"))).toBe(0)
    expect(computeApcaLc(hexToSrgb("#f8f8f8"), hexToSrgb("#ffffff"))).toBe(0)
    expect(computeApcaLc(hexToSrgb("#ffffff"), hexToSrgb("#f8f8f8"))).toBe(0)
  })

  it("clamps out-of-range channel inputs safely without NaN", () => {
    const lc = computeApcaLc({ r: -0.1, g: 0, b: 0 }, { r: 1.2, g: 1, b: 1 })
    expect(lc).toBeCloseTo(106.04, 2)
  })

  it("formats signed Lc polarity without stripping signs or emitting -0", () => {
    expect(formatApcaLc(72.4)).toBe("Lc +72")
    expect(formatApcaLc(-64.2)).toBe("Lc -64")
    expect(formatApcaLc(0)).toBe("Lc 0")
    expect(formatApcaLc(-0.2)).toBe("Lc 0")
  })

  it("classifies advisory readability bands from |Lc| symmetrically across polarity", () => {
    expect(classifyApcaBand(91.67)).toBe("preferred-body")
    expect(classifyApcaBand(-93.07)).toBe("preferred-body")
    expect(classifyApcaBand(75)).toBe("body")
    expect(classifyApcaBand(-68.54)).toBe("content")
    expect(classifyApcaBand(45)).toBe("large")
    expect(classifyApcaBand(-30)).toBe("spot")
    expect(classifyApcaBand(15)).toBe("invisible")
    expect(classifyApcaBand(-14.9)).toBe("none")
    expect(classifyApcaBand(0)).toBe("none")
  })

  it("adds zero third-party APCA dependencies and never uses culori.wcagLuminance", () => {
    const pkg = JSON.parse(
      readFileSync(join(here, "../../package.json"), "utf8")
    ) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies }
    expect(allDeps["apca-w3"]).toBeUndefined()
    expect(allDeps["colorparsley"]).toBeUndefined()

    const source = readFileSync(join(here, "apca.ts"), "utf8")
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "")
    expect(codeOnly).not.toMatch(/wcagLuminance/)
    expect(codeOnly).not.toMatch(/apca-w3|colorparsley/)
  })
})
