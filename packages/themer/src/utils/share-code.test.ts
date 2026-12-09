// Contract tests for the 52-bit versioned Base62 share code codec (utils/share-code.ts):
// - Bit-width sum is strictly 52 (< 53 bits, < Number.MAX_SAFE_INTEGER).
// - C7 invariant: finish index 0 is "flat" and defaultThemeState encodes to "a0".
// - Covers all 58 built-in presets (default + 15 Flagship + 42 tweakcn).
// - Boundary, randomized property, and exact/extended/axes-only fidelity round-trips.
// - Strict validation: unknown versions, corrupted payloads, and invalid deltas fail
//   cleanly without throwing.
import { describe, expect, it, vi } from "vitest"

import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultThemeState,
} from "../config/defaults"
import {
  CORE_FLAGSHIP_PRESET_IDS,
  FLAGSHIP_PRESET_IDS,
  SHADCN_FLAGSHIP_PRESET_IDS,
} from "../config/flagship-presets"
import { configurePresets, resolvePreset } from "../config/presets"
import { tweakcnThemePresets } from "../config/tweakcn-presets"
import type { ThemePreset, ThemeState } from "../types"
import { FRAMING_RECIPES } from "../types/design-axes"
import {
  MAX_EXTENDED_SHARE_CODE_CHARS,
  SHARE_CODE_FIELDS,
  SHARE_CODE_PRESET_TABLE,
  SHARE_CODE_TOTAL_BITS,
  decodeShareCode,
  encodeShareCode,
  isShareCode,
} from "./share-code"

function presetState(presetId: string): ThemeState {
  const resolved = resolvePreset(presetId)
  return {
    currentMode: "light",
    presetId,
    ...resolved,
  }
}

describe("share-code bit layout invariants", () => {
  it("packs 18 fields into exactly 52 bits (< 53, safe JS integer) with finish[0] = flat (C7)", () => {
    expect(SHARE_CODE_FIELDS).toHaveLength(18)
    const totalBits = SHARE_CODE_FIELDS.reduce(
      (sum, field) => sum + field.bits,
      0
    )
    expect(totalBits).toBe(52)
    expect(SHARE_CODE_TOTAL_BITS).toBe(52)
    expect(2 ** totalBits - 1).toBeLessThan(Number.MAX_SAFE_INTEGER)

    // Verify contiguous non-overlapping bit offsets 0..51.
    let offset = 0
    for (const field of SHARE_CODE_FIELDS) {
      expect(field.offset).toBe(offset)
      expect(field.values.length).toBeLessThanOrEqual(2 ** field.bits)
      offset += field.bits
    }
    expect(offset).toBe(52)

    // C7: finish index 0 MUST be "flat" so neutral legacy themes encode cleanly.
    const finishField = SHARE_CODE_FIELDS.find((f) => f.key === "finish")
    expect(finishField?.values[0]).toBe("flat")
  })

  it("preserves append-only indices 0..49 (default, 7 core Flagships, 42 tweakcn) and appends the 8 shadcn Flagships at 50..57", () => {
    expect(SHARE_CODE_PRESET_TABLE[0]).toBe("default")
    expect(SHARE_CODE_PRESET_TABLE.slice(1, 8)).toEqual([
      ...CORE_FLAGSHIP_PRESET_IDS,
    ])
    const tweakcnIds = Object.keys(tweakcnThemePresets).sort()
    expect(SHARE_CODE_PRESET_TABLE.slice(8, 50)).toEqual(tweakcnIds)
    expect(SHARE_CODE_PRESET_TABLE.slice(50)).toEqual([
      ...SHADCN_FLAGSHIP_PRESET_IDS,
    ])
    expect(SHARE_CODE_PRESET_TABLE).toHaveLength(58)
  })
})

describe("encodeShareCode / decodeShareCode compact & extended round-trips", () => {
  it("encodes defaultThemeState as exact compact code a0 and round-trips", () => {
    const encoded = encodeShareCode(defaultThemeState)
    expect(encoded.compact).toBe("a0")
    expect(encoded.full).toBe("a0")
    expect(encoded.fidelity).toBe("exact")
    expect(encoded.excludedCount).toBe(0)
    expect(isShareCode(encoded.compact)).toBe(true)

    const decoded = decodeShareCode(encoded.compact)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.presetId).toBe("default")
    expect(decoded.color).toEqual(defaultThemeState.color)
    expect(decoded.typography).toEqual(defaultThemeState.typography)
    expect(decoded.framing).toEqual(defaultThemeState.framing)
    expect(decoded.finish).toEqual(defaultThemeState.finish)
    expect(decoded.interaction).toEqual(defaultThemeState.interaction)
    expect(decoded.familyOverrides).toEqual({})
    expect(decoded.fidelity).toBe("exact")
  })

  it("round-trips every Flagship Preset as an exact compact code (<= 10 chars)", () => {
    for (const id of FLAGSHIP_PRESET_IDS) {
      const state = presetState(id)
      const encoded = encodeShareCode(state)
      expect(encoded.compact.length, id).toBeLessThanOrEqual(10)
      expect(encoded.compact.startsWith("a"), id).toBe(true)
      expect(encoded.fidelity, id).toBe("exact")
      expect(encoded.full, id).toBe(encoded.compact)

      const decoded = decodeShareCode(encoded.compact)
      expect(decoded.ok, id).toBe(true)
      if (!decoded.ok) continue
      expect(decoded.presetId).toBe(id)
      expect(decoded.color).toEqual(state.color)
      expect(decoded.typography).toEqual(state.typography)
      expect(decoded.framing).toEqual(state.framing)
      expect(decoded.finish).toEqual(state.finish)
      expect(decoded.interaction).toEqual(state.interaction)
    }
  })

  it("round-trips all-max axis combinations across 52 bits without precision loss", () => {
    const base = presetState("vercel")
    const maxState: ThemeState = {
      ...base,
      color: {
        ...base.color,
        neutralTint: "mauve",
        contrastLevel: "high",
        accentChroma: "vivid",
        regionPolarity: "inverted-overlays",
      },
      typography: {
        ...base.typography,
        pairing: "rounded",
        opticalTracking: "wide",
      },
      framing: {
        ...base.framing,
        ...FRAMING_RECIPES.immersive,
        controlShape: "pill",
        cornerShape: "chamfer",
        density: "comfortable",
      },
      finish: {
        ...base.finish,
        profile: "graphic",
        fieldFill: "ghost",
        darkElevation: "shadow",
      },
      interaction: {
        ...base.interaction,
        motion: "bouncy",
        stateResponse: "invert",
        focusRing: "high-contrast",
      },
    }

    const encoded = encodeShareCode(maxState)
    expect(encoded.compact.length).toBeLessThanOrEqual(10)
    expect(isShareCode(encoded.compact)).toBe(true)
    const decoded = decodeShareCode(encoded.full ?? encoded.compact)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.color.neutralTint).toBe("mauve")
    expect(decoded.color.contrastLevel).toBe("high")
    expect(decoded.color.accentChroma).toBe("vivid")
    expect(decoded.color.regionPolarity).toBe("inverted-overlays")
    expect(decoded.framing.envelope).toBe(FRAMING_RECIPES.immersive.envelope)
    expect(decoded.framing.controlShape).toBe("pill")
    expect(decoded.framing.cornerShape).toBe("chamfer")
    expect(decoded.framing.density).toBe("comfortable")
    expect(decoded.finish.profile).toBe("graphic")
    expect(decoded.finish.fieldFill).toBe("ghost")
    expect(decoded.finish.darkElevation).toBe("shadow")
    expect(decoded.typography.pairing).toBe("rounded")
    expect(decoded.typography.opticalTracking).toBe("wide")
    expect(decoded.interaction.motion).toBe("bouncy")
    expect(decoded.interaction.stateResponse).toBe("invert")
    expect(decoded.interaction.focusRing).toBe("high-contrast")
  })

  it("produces lossless extended share codes for custom colors, Layer 3 overrides, HSL shifts, and Family Overrides", () => {
    const classic = presetState("classic")
    const custom: ThemeState = {
      ...classic,
      color: {
        ...classic.color,
        light: {
          ...classic.color.light,
          primary: "#1e40af",
        },
        dark: {
          ...classic.color.dark,
          primary: "#60a5fa",
        },
        hslAdjustments: {
          hueShift: 15,
          saturationScale: 1.1,
          lightnessScale: 0.95,
        },
      },
      typography: {
        ...classic.typography,
        pairing: "custom",
        fonts: {
          ...classic.typography.fonts,
          sans: "Lato, sans-serif",
        },
      },
      framing: {
        ...classic.framing,
        ...FRAMING_RECIPES.nested,
        framePad: "10px",
      },
      finish: {
        ...classic.finish,
        glassBlurPx: 18,
        shadows: {
          ...(classic.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE),
          light: {
            ...(classic.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE).light,
            opacity: "0.14",
          },
          dark: {
            ...(classic.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE).dark,
            opacity: "0.42",
          },
        },
      },
      familyOverrides: {
        cards: { radius: "1.25rem", bg: { light: "#fafafa", dark: "#18181b" } },
        buttons: { bevel: "machined", height: "2.5rem" },
      },
    }

    const encoded = encodeShareCode(custom)
    expect(encoded.fidelity).toBe("extended")
    expect(encoded.full).not.toBeNull()
    expect(encoded.full!.length).toBeLessThanOrEqual(
      MAX_EXTENDED_SHARE_CODE_CHARS
    )
    expect(encoded.excludedCount).toBe(0)
    expect(isShareCode(encoded.full!)).toBe(true)

    const decoded = decodeShareCode(encoded.full!)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.fidelity).toBe("extended")
    expect(decoded.presetId).toBe("classic")
    expect(decoded.color.light.primary).toBe("#1e40af")
    expect(decoded.color.dark.primary).toBe("#60a5fa")
    expect(decoded.finish.shadows?.light.opacity).toBe("0.14")
    expect(decoded.finish.shadows?.dark.opacity).toBe("0.42")
    expect(decoded.framing.envelope).toBe("nested")
    expect(decoded.framing.framePad).toBe("10px")
    expect(decoded.finish.glassBlurPx).toBe(18)
    expect(decoded.familyOverrides).toEqual(custom.familyOverrides)
    expect(decoded.color.hslAdjustments).toEqual(custom.color.hslAdjustments)
  })

  it("falls back honestly to axes-only with excludedCount when delta exceeds 2,000 chars", () => {
    const hugeLight = { ...defaultThemeState.color.light }
    const hugeDark = { ...defaultThemeState.color.dark }
    for (let i = 0; i < 40; i++) {
      hugeLight[`custom-token-${i}`] =
        `oklch(0.55 0.14 ${(i * 9) % 360} / 0.95)`
      hugeDark[`custom-token-${i}`] = `oklch(0.75 0.12 ${(i * 9) % 360} / 0.95)`
    }
    const huge: ThemeState = {
      ...defaultThemeState,
      color: { ...defaultThemeState.color, light: hugeLight, dark: hugeDark },
    }

    const encoded = encodeShareCode(huge)
    expect(encoded.fidelity).toBe("axes-only")
    expect(encoded.full).toBeNull()
    expect(encoded.excludedCount).toBeGreaterThanOrEqual(80)
    expect(encoded.byteLength).toBeGreaterThan(MAX_EXTENDED_SHARE_CODE_CHARS)
    expect(isShareCode(encoded.compact)).toBe(true)
  })

  it("handles unknown Host Presets gracefully on decode with a warning", () => {
    const hostPreset: ThemePreset = {
      id: "acme-brand",
      label: "Acme Brand",
      color: {
        light: { primary: "#0f766e" },
        dark: { primary: "#2dd4bf" },
      },
    }
    configurePresets({ presets: [hostPreset] })
    const encoded = encodeShareCode(presetState("acme-brand"))
    expect(encoded.fidelity).toBe("extended")

    // Decode in an app where acme-brand is not registered.
    configurePresets({})
    const decoded = decodeShareCode(encoded.full!)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.presetId).toBe("default")
    expect(decoded.color.light.primary).toBe("#0f766e")
    expect(decoded.color.dark.primary).toBe("#2dd4bf")
    expect(decoded.warnings.join(" ")).toContain("acme-brand")
  })

  it("rejects invalid, unknown-version, corrupted, or malformed codes without throwing", () => {
    expect(isShareCode("")).toBe(false)
    expect(isShareCode("b0")).toBe(false)
    expect(isShareCode(":root { --primary: red; }")).toBe(false)

    for (const bad of [
      "",
      "z0",
      "a",
      "a!!!",
      "a0.!!!not-base64!!!",
      "a0.e30=", // unstripped padding '='
      "a0.bm90LWpzb24", // "not-json"
      "a0.MTIz", // "123" (not an object)
    ]) {
      const res = decodeShareCode(bad)
      expect(res.ok, bad).toBe(false)
    }
  })

  it("never calls JSON.stringify during encodeShareCode (ADR 0002 store-action safety)", () => {
    const spy = vi.spyOn(JSON, "stringify")
    try {
      const classic = presetState("classic")
      const custom: ThemeState = {
        ...classic,
        color: {
          ...classic.color,
          light: { ...classic.color.light, primary: "#123456" },
          dark: { ...classic.color.dark, primary: "#abcdef" },
        },
        familyOverrides: { cards: { radius: "1rem" } },
      }
      const res = encodeShareCode(custom)
      expect(res.fidelity).toBe("extended")
      expect(spy).not.toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })

  it("rejects prototype-pollution and invalid fc entries without mutating Object.prototype", () => {
    const toBase64Url = (payload: object) =>
      Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
    const originalToString = Object.prototype.toString
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      Object.prototype,
      "toString"
    )!

    try {
      for (const badFc of [
        ["__proto__.toString"],
        ["constructor.prototype"],
        ["cards.__proto__"],
        ["unknownFamily.bg"],
        ["cards.unknownProp"],
        ["cards.bg.extra"],
      ]) {
        const code = `a0.${toBase64Url({ fc: badFc })}`
        const res = decodeShareCode(code)
        expect(res.ok, JSON.stringify(badFc)).toBe(false)
        expect(Object.prototype.toString).toBe(originalToString)
      }
    } finally {
      if (Object.prototype.toString !== originalToString) {
        Object.defineProperty(Object.prototype, "toString", originalDescriptor)
      }
    }
  })
})
