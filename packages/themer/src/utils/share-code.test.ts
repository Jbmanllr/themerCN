// Contract tests for the 64-bit versioned Base62 share code v"b" codec (utils/share-code.ts):
// - 20 global fields packed into 62 active bits + 2 reserved global headroom bits (= 64 bits)
//   using BigInt strictly internal to share-code.ts.
// - C7 invariant: finish index 0 is "flat" and defaultThemeState encodes to "b0".
// - Covers all 58 built-in presets, all 53 built-in palettes, and all 50 legal framing tuples.
// - Strict validation: rejects v"a", values > 2^64 - 1, non-zero reserved bits 62..63,
//   out-of-range enum/table indices (zero silent clamping), and prototype-pollution keys.
// - Authored-base .delta diffing preserves appliedMix, reconstructs live color.checkpoint on
//   transformed presets, preserves mode-aware shadows, darkFonts, pins, Tier 2/Tier 3 overrides,
//   and reports axes-only overflow with excludedBreakdown and explicit warning.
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
import { BUILT_IN_PALETTE_IDS, resolveColorPalette } from "../config/palettes"
import { configurePresets, resolvePreset } from "../config/presets"
import { tweakcnThemePresets } from "../config/tweakcn-presets"
import type { ThemePreset, ThemeState } from "../types"
import { applyColorTransforms } from "./color-transforms"
import {
  FRAMING_RECIPES,
  LEGAL_FRAME_COMPOSITIONS,
  formatFramingAttr,
} from "../types/design-axes"
import {
  MAX_EXTENDED_SHARE_CODE_CHARS,
  SHARE_CODE_FIELDS,
  SHARE_CODE_PALETTE_TABLE,
  SHARE_CODE_PRESET_TABLE,
  SHARE_CODE_TOTAL_BITS,
  SHARE_CODE_VERSION,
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

const BASE62_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

function bigIntToBase62(value: bigint): string {
  if (value === 0n) return "0"
  let rem = value
  let out = ""
  while (rem > 0n) {
    out = BASE62_ALPHABET[Number(rem % 62n)]! + out
    rem /= 62n
  }
  return out
}

function toBase64Url(payload: object): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
}

describe('share-code v"b" 64-bit layout invariants', () => {
  it("packs 20 global fields into 62 active bits + 2 reserved global bits (= 64 bits) with finish[0] = flat (C7)", () => {
    expect(SHARE_CODE_VERSION).toBe("b")
    expect(SHARE_CODE_FIELDS).toHaveLength(20)
    const activeBits = SHARE_CODE_FIELDS.reduce(
      (sum, field) => sum + field.bits,
      0
    )
    expect(activeBits).toBe(62)
    expect(SHARE_CODE_TOTAL_BITS).toBe(62)

    // Contiguous non-overlapping bit offsets 0..61 (bits 62..63 reserved).
    let offset = 0
    for (const field of SHARE_CODE_FIELDS) {
      expect(field.offset, field.key).toBe(offset)
      expect(field.values.length, field.key).toBeLessThanOrEqual(
        2 ** field.bits
      )
      offset += field.bits
    }
    expect(offset).toBe(62)

    // C7: finish index 0 MUST be "flat".
    const finishField = SHARE_CODE_FIELDS.find((f) => f.key === "finish")
    expect(finishField?.values[0]).toBe("flat")

    // cornerShape has "auto" at index 0.
    const cornerField = SHARE_CODE_FIELDS.find((f) => f.key === "cornerShape")
    expect(cornerField?.values).toEqual([
      "auto",
      "round",
      "squircle",
      "chamfer",
    ])

    // framing covers all 50 canonical legal compositions in 6 bits (50..63 reserved).
    const framingField = SHARE_CODE_FIELDS.find((f) => f.key === "framing")
    expect(framingField?.bits).toBe(6)
    expect(framingField?.values).toHaveLength(50)
    expect(framingField?.values).toEqual(
      LEGAL_FRAME_COMPOSITIONS.map(formatFramingAttr)
    )
  })

  it("preserves append-only preset table (58) and immutable 53-entry palette table", () => {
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

    expect(SHARE_CODE_PALETTE_TABLE).toEqual(BUILT_IN_PALETTE_IDS)
    expect(SHARE_CODE_PALETTE_TABLE).toHaveLength(53)
    expect(SHARE_CODE_PALETTE_TABLE[0]).toBe("default")
    expect(SHARE_CODE_PALETTE_TABLE[50]).toBe("shadcn-neutral")
    expect(SHARE_CODE_PALETTE_TABLE[51]).toBe("shadcn-elevated")
    expect(SHARE_CODE_PALETTE_TABLE[52]).toBe("sera")
  })
})

describe('encodeShareCode / decodeShareCode v"b" compact & extended round-trips', () => {
  it("encodes defaultThemeState as exact compact code b0 and round-trips", () => {
    const encoded = encodeShareCode(defaultThemeState)
    expect(encoded.compact).toBe("b0")
    expect(encoded.full).toBe("b0")
    expect(encoded.fidelity).toBe("exact")
    expect(encoded.excludedCount).toBe(0)
    expect(encoded.warning).toBeUndefined()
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
    expect(decoded.componentOverrides).toEqual({})
    expect(decoded.appliedMix).toBeUndefined()
    expect(decoded.fidelity).toBe("exact")
  })

  it("round-trips all 58 built-in presets (including doom-64 dark blur and 4 darkFonts presets) as exact compact <= 12-char codes", () => {
    for (const id of SHARE_CODE_PRESET_TABLE) {
      const state = presetState(id)
      const encoded = encodeShareCode(state)
      expect(encoded.compact.length, id).toBeLessThanOrEqual(12)
      expect(encoded.compact.startsWith("b"), id).toBe(true)
      expect(encoded.fidelity, id).toBe("exact")
      expect(encoded.full, id).toBe(encoded.compact)

      const decoded = decodeShareCode(encoded.compact)
      expect(decoded.ok, id).toBe(true)
      if (!decoded.ok) continue
      expect(decoded.presetId, id).toBe(id)
      expect(decoded.color, id).toEqual(state.color)
      expect(decoded.typography, id).toEqual(state.typography)
      expect(decoded.framing, id).toEqual(state.framing)
      expect(decoded.finish, id).toEqual(state.finish)
      expect(decoded.interaction, id).toEqual(state.interaction)
      expect(decoded.familyOverrides, id).toEqual(state.familyOverrides)
      expect(decoded.componentOverrides, id).toEqual(state.componentOverrides)
    }

    // Spot-check doom-64 per-mode shadow blur & mode-divergent darkFonts presets explicitly.
    const doomDecoded = decodeShareCode(
      encodeShareCode(presetState("doom-64")).compact
    )
    expect(doomDecoded.ok).toBe(true)
    if (doomDecoded.ok) {
      expect(doomDecoded.finish.shadows?.blur).toBe("4px")
      expect(doomDecoded.finish.shadows?.dark.blur).toBe("5px")
    }
    for (const fontPreset of [
      "graphite",
      "notebook",
      "perpetuity",
      "quantum-rose",
    ]) {
      const state = presetState(fontPreset)
      const decoded = decodeShareCode(encodeShareCode(state).compact)
      expect(decoded.ok, fontPreset).toBe(true)
      if (decoded.ok) {
        expect(decoded.typography.darkFonts, fontPreset).toEqual(
          state.typography.darkFonts
        )
      }
    }
  })

  it("round-trips all 50 legal framing tuples (including asymmetric tuples) and all 4 App Shell modes without delta", () => {
    for (const tuple of LEGAL_FRAME_COMPOSITIONS) {
      const state: ThemeState = {
        ...defaultThemeState,
        framing: {
          ...defaultThemeState.framing,
          shell: "inset",
          envelope: tuple.envelope,
          header: tuple.header,
          footer: tuple.footer,
        },
      }
      const encoded = encodeShareCode(state)
      expect(encoded.fidelity, formatFramingAttr(tuple)).toBe("exact")
      expect(encoded.compact.length).toBeLessThanOrEqual(12)
      const decoded = decodeShareCode(encoded.compact)
      expect(decoded.ok, formatFramingAttr(tuple)).toBe(true)
      if (!decoded.ok) continue
      expect(decoded.framing.shell).toBe("inset")
      expect(decoded.framing.envelope).toBe(tuple.envelope)
      expect(decoded.framing.header).toBe(tuple.header)
      expect(decoded.framing.footer).toBe(tuple.footer)
    }
  })

  it("round-trips all-max axis combinations across 62 active bits without precision loss", () => {
    const base = presetState("vercel")
    const lastTuple = LEGAL_FRAME_COMPOSITIONS[49]!
    const maxState: ThemeState = {
      ...base,
      color: {
        ...base.color,
        paletteId: "sera",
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
        shell: "inset",
        envelope: lastTuple.envelope,
        header: lastTuple.header,
        footer: lastTuple.footer,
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
    expect(encoded.compact.length).toBeLessThanOrEqual(12)
    expect(isShareCode(encoded.compact)).toBe(true)
    const decoded = decodeShareCode(encoded.full ?? encoded.compact)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.color.paletteId).toBe("sera")
    expect(decoded.color.neutralTint).toBe("mauve")
    expect(decoded.color.contrastLevel).toBe("high")
    expect(decoded.color.accentChroma).toBe("vivid")
    expect(decoded.color.regionPolarity).toBe("inverted-overlays")
    expect(decoded.framing.shell).toBe("inset")
    expect(decoded.framing.envelope).toBe(lastTuple.envelope)
    expect(decoded.framing.header).toBe(lastTuple.header)
    expect(decoded.framing.footer).toBe(lastTuple.footer)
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

  it("diffs transformed colors against authored pre-transform base (color.checkpoint) so HSL/tint presets stay compact and reconstruct live checkpoint", () => {
    const clean = presetState("clean")
    const hslAdjustments = {
      hueShift: 35,
      saturationScale: 1.15,
      lightnessScale: 0.96,
    }
    const transformed = applyColorTransforms(
      { light: clean.color.light, dark: clean.color.dark },
      {
        neutralTint: "warm",
        baseNeutralTint: clean.color.neutralTint,
        contrastLevel: clean.color.contrastLevel,
        baseContrastLevel: clean.color.contrastLevel,
        accentChroma: clean.color.accentChroma,
        baseAccentChroma: clean.color.accentChroma,
        hslAdjustments,
      }
    )
    const live: ThemeState = {
      ...clean,
      color: {
        ...clean.color,
        light: transformed.light,
        dark: transformed.dark,
        neutralTint: "warm",
        hslAdjustments,
        checkpoint: {
          light: clean.color.light,
          dark: clean.color.dark,
          baseNeutralTint: clean.color.neutralTint,
          baseContrastLevel: clean.color.contrastLevel,
          baseAccentChroma: clean.color.accentChroma,
        },
      },
    }

    const encoded = encodeShareCode(live)
    expect(encoded.fidelity).toBe("extended")
    expect(encoded.full).not.toBeNull()
    // Authored-base diff omits all 64 transformed colors, staying tiny (< 200 chars vs > 2,000).
    expect(encoded.full!.length).toBeLessThan(200)

    const decoded = decodeShareCode(encoded.full!)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.color.light).toEqual(live.color.light)
    expect(decoded.color.dark).toEqual(live.color.dark)
    expect(decoded.color.hslAdjustments).toEqual(live.color.hslAdjustments)
    expect(decoded.color.checkpoint).toEqual(live.color.checkpoint)
  })

  it("preserves per-domain appliedMix provenance, collapses on convergence, and round-trips Tier 2 (cards.framing index 0..49), Tier 3 overrides, darkFonts, and mode-aware shadows", () => {
    const classic = presetState("classic")
    const amethyst = resolveColorPalette("amethyst-haze")
    const custom: ThemeState = {
      ...classic,
      appliedMix: {
        color: "amethyst-haze",
        typography: "editorial",
      },
      color: {
        ...classic.color,
        paletteId: "amethyst-haze",
        light: {
          ...amethyst.light,
          primary: "#1e40af",
        },
        dark: {
          ...amethyst.dark,
          primary: "#60a5fa",
        },
      },
      typography: {
        ...classic.typography,
        pairing: "custom",
        fonts: {
          ...classic.typography.fonts,
          sans: "Lato, sans-serif",
        },
        darkFonts: {
          mono: '"JetBrains Mono", monospace',
        },
        letterSpacing: "0.02em",
      },
      framing: {
        ...classic.framing,
        ...FRAMING_RECIPES.nested,
        radius: "0.6875rem",
        spacing: "0.28rem",
        framePad: "10px",
        radiusInnerPx: 6,
      },
      finish: {
        ...classic.finish,
        glassBlurPx: 18,
        shadows: {
          ...(classic.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE),
          blur: "6px",
          light: {
            ...(classic.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE).light,
            opacity: "0.14",
          },
          dark: {
            ...(classic.finish.shadows ?? DEFAULT_CUSTOM_SHADOW_SCALE).dark,
            opacity: "0.42",
            blur: "11px",
          },
        },
      },
      familyOverrides: {
        cards: {
          radius: "1.25rem",
          bg: { light: "#fafafa", dark: "#18181b" },
          framing: "sleeve",
        },
        buttons: { bevel: "machined", height: "2.5rem" },
      },
      componentOverrides: {
        card: { radius: "1.5rem", bg: { dark: "#111116" } },
        panel: { pad: "14px", borderWidth: "2px" },
        button: { height: "2.75rem" },
      },
    }

    const encoded = encodeShareCode(custom)
    expect(encoded.fidelity).toBe("extended")
    expect(encoded.full).not.toBeNull()
    expect(encoded.full!.length).toBeLessThanOrEqual(
      MAX_EXTENDED_SHARE_CODE_CHARS
    )
    expect(encoded.excludedCount).toBe(0)

    const decoded = decodeShareCode(encoded.full!)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.fidelity).toBe("extended")
    expect(decoded.presetId).toBe("classic")
    expect(decoded.appliedMix).toEqual({
      color: "amethyst-haze",
      typography: "editorial",
    })
    expect(decoded.color.paletteId).toBe("amethyst-haze")
    expect(decoded.color.light.primary).toBe("#1e40af")
    expect(decoded.color.dark.primary).toBe("#60a5fa")
    expect(decoded.typography.fonts.sans).toBe("Lato, sans-serif")
    expect(decoded.typography.darkFonts).toEqual({
      mono: '"JetBrains Mono", monospace',
    })
    expect(decoded.typography.letterSpacing).toBe("0.02em")
    expect(decoded.framing.radius).toBe("0.6875rem")
    expect(decoded.framing.spacing).toBe("0.28rem")
    expect(decoded.framing.framePad).toBe("10px")
    expect(decoded.framing.radiusInnerPx).toBe(6)
    expect(decoded.finish.shadows?.blur).toBe("6px")
    expect(decoded.finish.shadows?.dark.blur).toBe("11px")
    expect(decoded.finish.shadows?.light.opacity).toBe("0.14")
    expect(decoded.finish.shadows?.dark.opacity).toBe("0.42")
    expect(decoded.finish.glassBlurPx).toBe(18)
    expect(decoded.familyOverrides).toEqual(custom.familyOverrides)
    expect(decoded.componentOverrides).toEqual(custom.componentOverrides)
  })

  it("round-trips non-default framing.page via extended delta while keeping open exact b0", () => {
    const defaultEncoded = encodeShareCode(defaultThemeState)
    expect(defaultEncoded.compact).toBe("b0")
    expect(defaultEncoded.fidelity).toBe("exact")

    const railsState: ThemeState = {
      ...defaultThemeState,
      framing: { ...defaultThemeState.framing, page: "crosshairs" },
    }
    const encoded = encodeShareCode(railsState)
    expect(encoded.fidelity).toBe("extended")
    expect(encoded.full).not.toBeNull()
    const decoded = decodeShareCode(encoded.full!)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.framing.page).toBe("crosshairs")
  })

  it("supports clearing preset shadows (sh: null) and clearing preset darkFonts (tdfc)", () => {
    const doom = presetState("doom-64")
    const finishWithoutShadows = { ...doom.finish }
    delete finishWithoutShadows.shadows
    const noShadows: ThemeState = { ...doom, finish: finishWithoutShadows }
    const encodedNoShadows = encodeShareCode(noShadows)
    const decodedNoShadows = decodeShareCode(encodedNoShadows.full!)
    expect(decodedNoShadows.ok).toBe(true)
    if (decodedNoShadows.ok) {
      expect(decodedNoShadows.finish.shadows).toBeUndefined()
    }

    const graphite = presetState("graphite")
    const typoWithoutDarkFonts = { ...graphite.typography }
    delete typoWithoutDarkFonts.darkFonts
    const noDarkFonts: ThemeState = {
      ...graphite,
      typography: typoWithoutDarkFonts,
    }
    const encodedNoDark = encodeShareCode(noDarkFonts)
    const decodedNoDark = decodeShareCode(encodedNoDark.full!)
    expect(decodedNoDark.ok).toBe(true)
    if (decodedNoDark.ok) {
      expect(decodedNoDark.typography.darkFonts).toBeUndefined()
    }
  })

  it("falls back honestly to axes-only with excludedCount, excludedBreakdown, and explicit warning when delta exceeds 2,000 chars", () => {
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
      componentOverrides: { card: { radius: "24px" } },
    }

    const encoded = encodeShareCode(huge)
    expect(encoded.fidelity).toBe("axes-only")
    expect(encoded.full).toBeNull()
    expect(encoded.excludedCount).toBeGreaterThanOrEqual(81)
    expect(encoded.excludedBreakdown.colors).toBeGreaterThanOrEqual(80)
    expect(encoded.excludedBreakdown.components).toBe(1)
    expect(encoded.byteLength).toBeGreaterThan(MAX_EXTENDED_SHARE_CODE_CHARS)
    expect(encoded.warning).toContain("globals.css")
    expect(encoded.warning).toContain("registry-item.json")
    expect(encoded.warning).toContain("DTCG")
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

  it('strictly rejects v"a" codes, > 64-bit overflow, non-zero reserved bits 62..63, and out-of-range enum indices with zero silent clamping', () => {
    expect(isShareCode("")).toBe(false)
    expect(isShareCode("a0")).toBe(false)
    expect(isShareCode(":root { --primary: red; }")).toBe(false)

    // > 2^64 - 1 (11-char Base62 max exceeds 64 bits)
    const overflow64 = `b${bigIntToBase62(1n << 64n)}`
    // Non-zero global reserved bits 62..63
    const reservedBit62 = `b${bigIntToBase62(1n << 62n)}`
    const reservedBit63 = `b${bigIntToBase62(1n << 63n)}`
    // Out-of-range field indices: preset=58, palette=53, framing=50, finish=7, neutralTint=6, contrast=3
    const badPreset = `b${bigIntToBase62(58n)}`
    const badPalette = `b${bigIntToBase62(53n << 7n)}`
    const badNeutralTint = `b${bigIntToBase62(6n << 14n)}`
    const badContrast = `b${bigIntToBase62(3n << 17n)}`
    const badFraming = `b${bigIntToBase62(50n << 25n)}`
    const badFinish = `b${bigIntToBase62(7n << 39n)}`

    for (const bad of [
      "",
      "a0",
      "z0",
      "b",
      "b!!!",
      overflow64,
      "bzzzzzzzzzzz",
      reservedBit62,
      reservedBit63,
      badPreset,
      badPalette,
      badNeutralTint,
      badContrast,
      badFraming,
      badFinish,
      "b0.!!!not-base64!!!",
      "b0.e30=", // unstripped padding '='
      "b0.bm90LWpzb24", // "not-json"
      "b0.MTIz", // "123" (not an object)
      `b0.${toBase64Url({ f: { cards: { framing: 50 } } })}`, // out-of-range cards.framing index
      `b0.${toBase64Url({ f: { cards: { framing: -1 } } })}`,
      `b0.${toBase64Url({ f: { cards: { framing: "nested" } } })}`, // non-integer cards.framing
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
        componentOverrides: { button: { radius: "9999px" } },
      }
      const res = encodeShareCode(custom)
      expect(res.fidelity).toBe("extended")
      expect(spy).not.toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })

  it("rejects prototype-pollution and invalid fc/cc entries without mutating Object.prototype", () => {
    const originalToString = Object.prototype.toString
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      Object.prototype,
      "toString"
    )!

    try {
      for (const badJson of [
        JSON.stringify({ fc: ["__proto__.toString"] }),
        JSON.stringify({ fc: ["constructor.prototype"] }),
        JSON.stringify({ fc: ["cards.__proto__"] }),
        JSON.stringify({ fc: ["unknownFamily.bg"] }),
        JSON.stringify({ fc: ["cards.unknownProp"] }),
        JSON.stringify({ fc: ["cards.bg.extra"] }),
        JSON.stringify({ cc: ["__proto__.toString"] }),
        JSON.stringify({ cc: ["card.__proto__"] }),
        JSON.stringify({ cc: ["unknownComp.bg"] }),
        JSON.stringify({ cc: ["card.unknownProp"] }),
        '{"c":{"__proto__":{"bg":"#000"}}}',
        '{"m":{"__proto__":"clean"}}',
        JSON.stringify({ m: { unknownDomain: "clean" } }),
        // S3 / P23: xc allowlist, accentChroma/regionPolarity rejection, recursive unsafe keys
        JSON.stringify({ xc: ["profile"] }),
        JSON.stringify({ xc: ["fieldFill"] }),
        JSON.stringify({ xc: ["shadows"] }),
        JSON.stringify({ xc: ["accentChroma"] }),
        JSON.stringify({ xc: ["regionPolarity"] }),
        JSON.stringify({ xc: ["unknownPin"] }),
        JSON.stringify({ x: { accentChroma: "vivid" } }),
        JSON.stringify({ x: { regionPolarity: "synced-sidebar" } }),
        '{"h":{"hueShift":0,"saturationScale":1,"lightnessScale":1,"__proto__":{"polluted":true}}}',
        '{"cb":{"t":"neutral","constructor":{"polluted":true}}}',
        '{"s":{"light":{"color":"#000","prototype":{"polluted":true}}}}',
      ]) {
        const code = `b0.${Buffer.from(badJson, "utf8").toString("base64url")}`
        const res = decodeShareCode(code)
        expect(res.ok, badJson).toBe(false)
        expect(Object.prototype.toString).toBe(originalToString)
      }
    } finally {
      if (Object.prototype.toString !== originalToString) {
        Object.defineProperty(Object.prototype, "toString", originalDescriptor)
      }
    }
  })

  it("round-trips every Flagship Preset cleanly", () => {
    for (const id of FLAGSHIP_PRESET_IDS) {
      const state = presetState(id)
      const encoded = encodeShareCode(state)
      expect(encoded.compact.length, id).toBeLessThanOrEqual(12)
      expect(encoded.fidelity, id).toBe("exact")
      const decoded = decodeShareCode(encoded.compact)
      expect(decoded.ok, id).toBe(true)
    }
  })

  it("round-trips every discrete and continuous precision pin and supports clearing pins, family overrides, and component overrides via delta", () => {
    const pinned: ThemeState = {
      ...defaultThemeState,
      typography: {
        ...defaultThemeState.typography,
        typeScale: "expressive",
        headingWeight: "700",
        iconStroke: "2",
      },
      framing: {
        ...defaultThemeState.framing,
        cornerShape: "squircle",
        radiusMode: "uniform",
        framePad: "12px",
        radiusOuterPx: 16,
        radiusInnerPx: 8,
        segmentedGapPx: 4,
      },
      finish: {
        ...defaultThemeState.finish,
        borderWidth: "2px",
        borderStyle: "hairline-ring",
        material: "frosted",
        elevation: "diffused",
        darkElevation: "border-rim",
        surfaceContour: "pillow",
        controlBevel: "press",
        specularRim: "crisp",
        lightAngle: "top-left",
        shadowTint: "surface-tinted",
        borderOpacityPct: 55,
        elevationStrengthPct: 110,
        elevationDepthPx: 8,
        contourStrengthPct: 60,
        bevelDepthPct: 70,
        specularIntensityPct: 80,
        glassBlurPx: 16,
        lightAngleDeg: 35,
      },
      interaction: {
        ...defaultThemeState.interaction,
        stateResponse: "lift",
        focusRing: "high-contrast",
      },
    }

    const encoded = encodeShareCode(pinned)
    expect(encoded.fidelity).toBe("extended")
    expect(encoded.full).not.toBeNull()
    const decoded = decodeShareCode(encoded.full!)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.typography.typeScale).toBe("expressive")
    expect(decoded.typography.headingWeight).toBe("700")
    expect(decoded.typography.iconStroke).toBe("2")
    expect(decoded.framing.cornerShape).toBe("squircle")
    expect(decoded.framing.radiusMode).toBe("uniform")
    expect(decoded.framing.framePad).toBe("12px")
    expect(decoded.framing.radiusOuterPx).toBe(16)
    expect(decoded.framing.radiusInnerPx).toBe(8)
    expect(decoded.framing.segmentedGapPx).toBe(4)
    expect(decoded.finish.borderWidth).toBe("2px")
    expect(decoded.finish.borderStyle).toBe("hairline-ring")
    expect(decoded.finish.material).toBe("frosted")
    expect(decoded.finish.elevation).toBe("diffused")
    expect(decoded.finish.darkElevation).toBe("border-rim")
    expect(decoded.finish.surfaceContour).toBe("pillow")
    expect(decoded.finish.controlBevel).toBe("press")
    expect(decoded.finish.specularRim).toBe("crisp")
    expect(decoded.finish.lightAngle).toBe("top-left")
    expect(decoded.finish.shadowTint).toBe("surface-tinted")
    expect(decoded.finish.borderOpacityPct).toBe(55)
    expect(decoded.finish.elevationStrengthPct).toBe(110)
    expect(decoded.finish.elevationDepthPx).toBe(8)
    expect(decoded.finish.contourStrengthPct).toBe(60)
    expect(decoded.finish.bevelDepthPct).toBe(70)
    expect(decoded.finish.specularIntensityPct).toBe(80)
    expect(decoded.finish.glassBlurPx).toBe(16)
    expect(decoded.finish.lightAngleDeg).toBe(35)
    expect(decoded.interaction.stateResponse).toBe("lift")
    expect(decoded.interaction.focusRing).toBe("high-contrast")

    // Clearing every clearable pin via `xc` + clearing Host preset family/component overrides via `fc`/`cc`.
    const allPinKeys = [
      "typeScale",
      "headingWeight",
      "iconStroke",
      "cornerShape",
      "radiusMode",
      "framePad",
      "radiusOuterPx",
      "radiusInnerPx",
      "segmentedGapPx",
      "borderWidth",
      "borderStyle",
      "material",
      "elevation",
      "darkElevation",
      "surfaceContour",
      "controlBevel",
      "specularRim",
      "lightAngle",
      "shadowTint",
      "borderOpacityPct",
      "elevationStrengthPct",
      "elevationDepthPx",
      "contourStrengthPct",
      "bevelDepthPct",
      "specularIntensityPct",
      "glassBlurPx",
      "lightAngleDeg",
      "stateResponse",
      "focusRing",
    ]
    // S1-F12: Share Code wire baselines resolve immutable built-in presets/palettes,
    // so Host overrides on built-in IDs emit portable deltas instead of Host-local "exact".
    const hostPreset: ThemePreset = {
      id: "default",
      label: "Custom Default",
      familyOverrides: {
        cards: { radius: "18px", bg: { light: "#fafafa", dark: "#18181b" } },
      },
      componentOverrides: {
        card: { radius: "20px", bg: { light: "#ffffff", dark: "#09090b" } },
      },
    }
    configurePresets({ presets: [hostPreset] })
    let portableCode: string
    try {
      const baseWithOverrides = presetState("default")
      const encodedHost = encodeShareCode(baseWithOverrides)
      expect(encodedHost.fidelity).toBe("extended")
      expect(encodedHost.full).not.toBeNull()
      portableCode = encodedHost.full!

      // Direct delta with `xc` clearing all 29 clearable pins, `x` applying compact-slot discrete pins,
      // and `fc`/`cc` clearing overrides cleanly.
      const clearedPins = decodeShareCode(
        `b0.${toBase64Url({
          x: {
            cornerShape: "chamfer",
            darkElevation: "shadow",
            stateResponse: "invert",
            focusRing: "soft-glow",
          },
          xc: allPinKeys,
          fc: ["cards.radius"],
          cc: ["card.radius"],
        })}`
      )
      expect(clearedPins.ok).toBe(true)
      if (clearedPins.ok) {
        expect(clearedPins.framing.cornerShape).toBe("chamfer")
        expect(clearedPins.finish.darkElevation).toBe("shadow")
        expect(clearedPins.interaction.stateResponse).toBe("invert")
        expect(clearedPins.interaction.focusRing).toBe("soft-glow")
        expect(clearedPins.framing.radiusMode).toBe("concentric")
      }
    } finally {
      configurePresets({})
    }

    // Decoding on a clean Host (without the "default" override) still restores the overrides losslessly!
    const decodedOnOtherHost = decodeShareCode(portableCode)
    expect(decodedOnOtherHost.ok).toBe(true)
    if (decodedOnOtherHost.ok) {
      expect(decodedOnOtherHost.familyOverrides.cards?.radius).toBe("18px")
      expect(decodedOnOtherHost.componentOverrides.card?.radius).toBe("20px")
    }
  })

  it("round-trips null preset/palette, custom checkpoint bases, default shadows on shadowless presets, cleared dark shadow overrides, unit-equivalent radius, and warns on unknown palette or non-recipe cards.framing", () => {
    const base = defaultThemeState
    const transformed = applyColorTransforms(
      {
        light: { ...base.color.light, primary: "#224466" },
        dark: { ...base.color.dark, primary: "#88aacc" },
      },
      {
        neutralTint: "cool",
        baseNeutralTint: "warm",
        contrastLevel: "high",
        baseContrastLevel: "soft",
        accentChroma: "vivid",
        baseAccentChroma: "muted",
        hslAdjustments: defaultThemeState.color.hslAdjustments,
      }
    )
    const nullIdsWithCheckpoint: ThemeState = {
      ...base,
      presetId: null,
      color: {
        ...base.color,
        paletteId: null,
        light: transformed.light,
        dark: transformed.dark,
        neutralTint: "cool",
        contrastLevel: "high",
        accentChroma: "vivid",
        checkpoint: {
          light: { ...base.color.light, primary: "#224466" },
          dark: { ...base.color.dark, primary: "#88aacc" },
          baseNeutralTint: "warm",
          baseContrastLevel: "soft",
          baseAccentChroma: "muted",
        },
      },
      // 16px equals 1rem ("xl" radius step).
      framing: { ...base.framing, radius: "16px" },
    }
    const encNull = encodeShareCode(nullIdsWithCheckpoint)
    expect(encNull.fidelity).toBe("extended")
    const decNull = decodeShareCode(encNull.full!)
    expect(decNull.ok).toBe(true)
    if (decNull.ok) {
      expect(decNull.presetId).toBeNull()
      expect(decNull.color.paletteId).toBeNull()
      expect(decNull.color.checkpoint?.baseNeutralTint).toBe("warm")
      expect(decNull.color.checkpoint?.baseContrastLevel).toBe("soft")
      expect(decNull.color.checkpoint?.baseAccentChroma).toBe("muted")
      expect(decNull.color.light.primary).toBe(transformed.light.primary)
      expect(decNull.color.dark.primary).toBe(transformed.dark.primary)
      expect(decNull.framing.radius).toBe("16px")
    }

    // Adding DEFAULT_CUSTOM_SHADOW_SCALE to shadowless base (`default`) emits `sh: {}` and restores it.
    expect(defaultThemeState.finish.shadows).toBeUndefined()
    const defaultWithShadows: ThemeState = {
      ...defaultThemeState,
      finish: {
        ...defaultThemeState.finish,
        shadows: {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          light: { ...DEFAULT_CUSTOM_SHADOW_SCALE.light },
          dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark },
        },
      },
    }
    const encDef = encodeShareCode(defaultWithShadows)
    expect(encDef.fidelity).toBe("extended")
    const decDef = decodeShareCode(encDef.full!)
    expect(decDef.ok).toBe(true)
    if (decDef.ok) {
      expect(decDef.finish.shadows).toEqual(DEFAULT_CUSTOM_SHADOW_SCALE)
    }

    // Clearing doom-64's dark-only blur override (`blur: null`) round-trips cleanly.
    const doom = presetState("doom-64")
    const syncedDoomDark = { ...doom.finish.shadows!.dark }
    delete syncedDoomDark.blur
    const doomSynced: ThemeState = {
      ...doom,
      finish: {
        ...doom.finish,
        shadows: { ...doom.finish.shadows!, dark: syncedDoomDark },
      },
    }
    const decDoom = decodeShareCode(encodeShareCode(doomSynced).full!)
    expect(decDoom.ok).toBe(true)
    if (decDoom.ok) {
      expect(decDoom.finish.shadows?.dark.blur).toBeUndefined()
    }

    // Registered Host preset restores presetId without warning; unknown palette & non-recipe cards.framing warn.
    const hostPreset: ThemePreset = {
      id: "acme-studio",
      label: "Acme Studio",
      color: { light: { primary: "#0f766e" } },
    }
    configurePresets({ presets: [hostPreset] })
    try {
      const decRegistered = decodeShareCode(
        `b0.${toBase64Url({
          p: "acme-studio",
          pal: "unregistered-palette",
          f: { cards: { framing: 8 }, overlays: { material: "frosted" } },
        })}`
      )
      expect(decRegistered.ok).toBe(true)
      if (decRegistered.ok) {
        expect(decRegistered.presetId).toBe("acme-studio")
        expect(decRegistered.color.paletteId).toBe("unregistered-palette")
        expect(decRegistered.familyOverrides.overlays?.material).toBe("frosted")
        expect(decRegistered.warnings.join(" ")).toContain(
          "unregistered-palette"
        )
        expect(decRegistered.warnings.join(" ")).toContain("Coerced non-recipe")
      }
    } finally {
      configurePresets({})
    }
  })

  it("rejects malformed delta fields, invalid pin values, invalid shadows, and corrupted UTF-8 payloads cleanly", () => {
    // Non-UTF8 base64url bytes (`0xff, 0xfe`) trigger TextDecoder fatal rejection.
    expect(decodeShareCode("b0.__4").ok).toBe(false)

    const malformedPayloads: object[] = [
      { p: 123 },
      { pal: 123 },
      { m: "not-a-map" },
      { h: { hueShift: "bad", saturationScale: 1, lightnessScale: 1 } },
      { bk: 2 },
      { cb: "not-an-object" },
      { cb: { t: "neon" } },
      { cb: { c: "ultra" } },
      { cb: { a: "blinding" } },
      { l: "not-a-map" },
      { l: { primary: 42 } },
      { d: "not-a-map" },
      { tf: "not-a-map" },
      { tf: { bogus: "Inter" } },
      { tdfc: ["bogus"] },
      { tdf: "not-a-map" },
      { tdf: { sans: 99 } },
      { tl: 42 },
      { gr: 12 },
      { gs: 12 },
      { sh: "not-an-object" },
      { sh: { bogusKey: "1px" } },
      { sh: { blur: 4 } },
      { sh: { light: "not-an-object" } },
      { sh: { light: { bogus: "1px" } } },
      { sh: { light: { color: 123 } } },
      { sh: { dark: { blur: 123 } } },
      { xc: "not-an-array" },
      { x: "not-a-map" },
      { x: { typeScale: "giant" } },
      { x: { headingWeight: "999" } },
      { x: { iconStroke: "huge" } },
      { x: { cornerShape: "octagon" } },
      { x: { radiusMode: "random" } },
      { x: { framePad: "-4px" } },
      { x: { borderWidth: "-2px" } },
      { x: { borderStyle: "zigzag" } },
      { x: { material: "wood" } },
      { x: { elevation: "floating" } },
      { x: { darkElevation: "neon" } },
      { x: { surfaceContour: "bumpy" } },
      { x: { controlBevel: "spiky" } },
      { x: { specularRim: "blinding" } },
      { x: { lightAngle: "bottom" } },
      { x: { shadowTint: "rainbow" } },
      { x: { stateResponse: "explode" } },
      { x: { focusRing: "invisible" } },
      { x: { glassBlurPx: 999 } },
      { fc: "not-an-array" },
      { f: "not-a-map" },
      { f: { unknownFam: { radius: "8px" } } },
      { f: { cards: { unknownProp: "8px" } } },
      { f: { buttons: { bevel: "invalid" } } },
      { f: { overlays: { material: "invalid" } } },
      { f: { cards: { bg: { light: 123 } } } },
      { f: { cards: { radius: 12 } } },
      { cc: "not-an-array" },
      { cc: ["card.bg.extra"] },
      { c: "not-a-map" },
      { c: { unknownComp: { radius: "8px" } } },
      { c: { card: { unknownProp: "8px" } } },
      { c: { card: { bg: { dark: 123 } } } },
      { c: { card: { radius: 12 } } },
    ]

    for (const payload of malformedPayloads) {
      const code = `b0.${toBase64Url(payload)}`
      const res = decodeShareCode(code)
      expect(res.ok, JSON.stringify(payload)).toBe(false)
    }
  })

  it("enforces oversized code cap, Host extraColorKeys allowlist + HSL transform, CSS value safety, HSL bounds clamping, and safe non-throwing diagnostics (S3-02/08/11/21, Neon #2)", () => {
    // S3-08: Reject oversized codes (> 2,000 chars) BEFORE base64 decoding.
    const oversized = `b0.${"A".repeat(MAX_EXTENDED_SHARE_CODE_CHARS + 50)}`
    const oversizedRes = decodeShareCode(oversized)
    expect(oversizedRes.ok).toBe(false)

    // S3-21: Malformed delta objects with `{ toString: 1 }` never throw TypeError.
    expect(() =>
      decodeShareCode(`b0.${toBase64Url({ xc: [{ toString: 1 }] })}`)
    ).not.toThrow()
    expect(
      decodeShareCode(`b0.${toBase64Url({ xc: [{ toString: 1 }] })}`).ok
    ).toBe(false)
    expect(() =>
      decodeShareCode(
        `b0.${toBase64Url({ f: { cards: { framing: { toString: 1 } } } })}`
      )
    ).not.toThrow()
    expect(
      decodeShareCode(
        `b0.${toBase64Url({ f: { cards: { framing: { toString: 1 } } } })}`
      ).ok
    ).toBe(false)

    // S3-11: Unregistered extra color keys are dropped with warning; registered extraColorKeys transform under HSL.
    const rogueRes = decodeShareCode(
      `b0.${toBase64Url({ l: { "rogue-var": "#ff0000", primary: "#2563eb" } })}`
    )
    expect(rogueRes.ok).toBe(true)
    if (rogueRes.ok) {
      expect(rogueRes.color.light["rogue-var"]).toBeUndefined()
      expect(rogueRes.color.light.primary).toBe("#2563eb")
      expect(rogueRes.warnings.join(" ")).toContain("rogue-var")
    }

    const withExtraHsl = decodeShareCode(
      `b0.${toBase64Url({
        l: { "brand-accent": "#2563eb", primary: "#2563eb" },
        d: { "brand-accent": "#2563eb", primary: "#2563eb" },
        h: { hueShift: 60, saturationScale: 1, lightnessScale: 1 },
      })}`,
      { extraColorKeys: ["brand-accent"] }
    )
    expect(withExtraHsl.ok).toBe(true)
    if (withExtraHsl.ok) {
      expect(withExtraHsl.color.light["brand-accent"]).toBe(
        withExtraHsl.color.light.primary
      )
      expect(withExtraHsl.color.light["brand-accent"]).not.toBe("#2563eb")
    }

    // Neon #2: Clamp out-of-range hslAdjustments to documented bounds.
    const clampedHsl = decodeShareCode(
      `b0.${toBase64Url({
        h: { hueShift: 999, saturationScale: 9, lightnessScale: 0.01 },
      })}`
    )
    expect(clampedHsl.ok).toBe(true)
    if (clampedHsl.ok) {
      expect(clampedHsl.color.hslAdjustments).toEqual({
        hueShift: 180,
        saturationScale: 2,
        lightnessScale: 0.2,
      })
    }

    // S3-02: Reject CSS-breaking / url() / unbalanced-delimiter payloads across delta fields.
    for (const unsafePayload of [
      { l: { primary: "red; } body { display: none" } },
      { gp: "bogus" },
      { tf: { sans: "Inter; } body { color: red" } },
      { tdf: { mono: 'Fira Code", url(https://evil.test)' } },
      { gr: "1rem; } body { display: none" },
      { gs: "0.25rem /* comment */" },
      { tl: "0.02em; @import url(evil)" },
      { sh: { blur: "4px; }" } },
      { sh: { light: { color: "red; }" } } },
      { f: { cards: { radius: "12px; } body { color: red" } } },
      { c: { card: { bg: { light: "url(javascript:alert(1))" } } } },
    ]) {
      const res = decodeShareCode(`b0.${toBase64Url(unsafePayload)}`)
      expect(res.ok, JSON.stringify(unsafePayload)).toBe(false)
    }
  })
})
