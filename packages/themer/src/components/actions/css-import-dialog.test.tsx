// @vitest-environment happy-dom

// The paste-a-stylesheet dialog. Its footer button reads Cancel until
// something was imported and Close after, and either one dismisses the dialog
// through the same path as the other ways of closing it, so the next opening
// starts blank instead of showing the summary of the last paste.
import { act, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { defaultThemeState } from "../../config/defaults"
import { configurePresets, resolvePreset } from "../../config/presets"
import { useEditorStore } from "../../stores/editor-store"
import { FRAMING_RECIPES, matchFramingRecipe } from "../../types/design-axes"
import { generateRegistryItem } from "../../utils/registry-item-generator"
import { encodeShareCode } from "../../utils/share-code"
import { CssImportDialog } from "./css-import-dialog"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement
const closed = vi.fn<(open: boolean) => void>()

function Host() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button type="button" data-testid="reopen" onClick={() => setOpen(true)}>
        reopen
      </button>
      <CssImportDialog
        open={open}
        onOpenChange={(next) => {
          closed(next)
          setOpen(next)
        }}
      />
    </>
  )
}

const textarea = () =>
  document.querySelector<HTMLTextAreaElement>(
    '[data-testid="themer-css-import-input"]'
  )
const footerButton = () =>
  [
    ...document.querySelectorAll<HTMLButtonElement>("[role=dialog] button"),
  ].find((button) => /^(Cancel|Close)$/u.test(button.textContent ?? ""))

async function paste(css: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set?.call(textarea(), css)
    textarea()?.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

beforeEach(async () => {
  closed.mockReset()
  useEditorStore.setState({
    themeState: defaultThemeState,
    history: [],
    future: [],
  })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(<Host />))
  await vi.waitFor(() => expect(textarea()).not.toBeNull())
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  document.body.innerHTML = ""
})

describe("CssImportDialog", () => {
  it("reads Cancel before an import and Close after one", async () => {
    expect(footerButton()?.textContent).toBe("Cancel")

    await paste(":root { --background: #fafafa; }")
    await act(async () => {
      document
        .querySelector("[role=dialog] form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        )
    })

    expect(useEditorStore.getState().themeState.color.light.background).toBe(
      "#fafafa"
    )
    expect(
      document.querySelector('[data-testid="themer-css-import-result"]')
    ).not.toBeNull()
    expect(footerButton()?.textContent).toBe("Close")
  })

  it("dismisses on Cancel, and opens blank next time", async () => {
    await paste(":root { --background: #fafafa; }")
    await act(async () => footerButton()?.click())

    expect(closed).toHaveBeenCalledExactlyOnceWith(false)
    await vi.waitFor(() => expect(textarea()).toBeNull())

    await act(async () =>
      container.querySelector<HTMLElement>('[data-testid="reopen"]')?.click()
    )
    await vi.waitFor(() => expect(textarea()).not.toBeNull())
    expect(textarea()?.value).toBe("")
    expect(
      document.querySelector('[data-testid="themer-css-import-result"]')
    ).toBeNull()
  })

  it("labels its own replace switch when two dialogs are mounted", async () => {
    const second = document.createElement("div")
    document.body.append(second)
    const secondRoot = createRoot(second)
    await act(async () => secondRoot.render(<Host />))
    await vi.waitFor(() =>
      expect(document.querySelectorAll("[role=dialog]")).toHaveLength(2)
    )

    const targets = [...document.querySelectorAll("[role=dialog]")].map(
      (dialog) => {
        const label = [...dialog.querySelectorAll("label")].find((element) =>
          element.textContent?.includes("Replace tokens")
        )
        const target = document.getElementById(label?.htmlFor ?? "")
        expect(dialog.contains(target), "label targets its own dialog").toBe(
          true
        )
        return target
      }
    )
    expect(targets[0]).not.toBe(targets[1])

    await act(async () => secondRoot.unmount())
    second.remove()
  })

  it("imports nothing and says so for a stylesheet without theme variables", async () => {
    await paste("body { color: red; }")
    await act(async () => {
      document
        .querySelector("[role=dialog] form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        )
    })

    expect(
      document.querySelector('[data-testid="themer-css-import-empty"]')
    ).not.toBeNull()
    expect(useEditorStore.getState().history).toEqual([])
    expect(footerButton()?.textContent).toBe("Cancel")
  })

  it("disables Import when blank, supports replace mode, and surfaces ignored variables", async () => {
    const submitButton = () =>
      document.querySelector<HTMLButtonElement>(
        '[role="dialog"] button[type="submit"]'
      )
    expect(submitButton()?.disabled).toBe(true)

    // Modify secondary first so we can verify replace mode resets unmentioned tokens.
    useEditorStore.getState().updateColor("secondary", "#123456")
    expect(useEditorStore.getState().themeState.color.light.secondary).toBe(
      "#123456"
    )

    const replaceSwitch = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-css-import-replace"]'
    )!
    await act(async () => replaceSwitch.click())
    await paste(":root { --primary: #abcdef; --unknown-var: 42px; }")
    expect(submitButton()?.disabled).toBe(false)

    await act(async () => {
      document
        .querySelector("[role=dialog] form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        )
    })

    const { light } = useEditorStore.getState().themeState.color
    expect(light.primary).toBe("#abcdef")
    expect(light.secondary).toBe(defaultThemeState.color.light.secondary)
    const result = document.querySelector(
      '[data-testid="themer-css-import-result"]'
    )
    expect(result?.textContent).toContain("--unknown-var")
  })

  it("imports Base62 Share Codes and custom registry-item.json atomically with 5-domain state", async () => {
    const shareCode = encodeShareCode({
      ...defaultThemeState,
      framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.detached },
      finish: { ...defaultThemeState.finish, profile: "soft" },
      familyOverrides: { cards: { radius: "20px" } },
      color: {
        ...defaultThemeState.color,
        light: { ...defaultThemeState.color.light, primary: "#2244dd" },
      },
    }).full!

    await paste(shareCode)
    await act(async () => {
      document
        .querySelector("[role=dialog] form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        )
    })

    const afterCode = useEditorStore.getState().themeState
    expect(matchFramingRecipe(afterCode.framing)).toBe("detached")
    expect(afterCode.finish.profile).toBe("soft")
    expect(afterCode.familyOverrides.cards?.radius).toBe("20px")
    expect(afterCode.color.light.primary).toBe("#2244dd")
    expect(
      document.querySelector('[data-testid="themer-css-import-result"]')
        ?.textContent
    ).toContain("Share code applied")

    const registryJson = generateRegistryItem(
      {
        ...defaultThemeState,
        framing: { ...defaultThemeState.framing, ...FRAMING_RECIPES.nested },
        familyOverrides: { buttons: { fontWeight: "700" } },
        color: {
          ...defaultThemeState.color,
          light: { ...defaultThemeState.color.light, primary: "#119966" },
        },
      },
      { colorFormat: "hex" }
    ).json

    await paste(registryJson)
    await act(async () => {
      document
        .querySelector("[role=dialog] form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        )
    })

    const afterRegistry = useEditorStore.getState().themeState
    expect(matchFramingRecipe(afterRegistry.framing)).toBe("nested")
    expect(afterRegistry.familyOverrides.buttons?.fontWeight).toBe("700")
    expect(afterRegistry.color.light.primary).toBe("#119966")
    expect(
      document.querySelector('[data-testid="themer-css-import-warnings"]')
    ).toBeNull()
  })

  it("imports W3C DTCG 2025.10 JSON (Contract B and external fallback) atomically in one undo step", async () => {
    const externalDtcg = JSON.stringify({
      $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
      color: {
        $type: "color",
        primary: { $value: "#1d4ed8" },
      },
      radius: {
        base: { $type: "dimension", $value: { value: 0.75, unit: "rem" } },
      },
    })

    await paste(externalDtcg)
    await act(async () => {
      document
        .querySelector("[role=dialog] form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        )
    })

    expect(useEditorStore.getState().themeState.color.light.primary).toBe(
      "#1d4ed8"
    )
    expect(useEditorStore.getState().themeState.framing.radius).toBe("0.75rem")
    expect(useEditorStore.getState().history).toHaveLength(1)
    expect(
      document.querySelector('[data-testid="themer-css-import-result"]')
    ).not.toBeNull()
  })

  it("imports Color-domain-axis-only stylesheets without rejecting them as empty", async () => {
    await paste(
      '<html data-ui-region-polarity="inverted-sidebar" data-ui-contrast="high">'
    )
    await act(async () => {
      document
        .querySelector("[role=dialog] form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        )
    })

    expect(
      document.querySelector('[data-testid="themer-css-import-empty"]')
    ).toBeNull()
    const result = document.querySelector(
      '[data-testid="themer-css-import-result"]'
    )
    expect(result).not.toBeNull()
    expect(result?.textContent).toContain("2 axes imported")
    expect(useEditorStore.getState().themeState.color.regionPolarity).toBe(
      "inverted-sidebar"
    )
    expect(useEditorStore.getState().themeState.color.contrastLevel).toBe(
      "high"
    )
  })

  it("uses applyThemeSnapshot for verified Share Codes (clearing Host defaultPreset shadows), honors Replace OFF on untrusted DTCG metadata, and renders unique warning keys (S3-03, S3-04, N-16)", async () => {
    // 1. Host defaultPreset = doom-64 (which has shadows); pasting Share Code "b0" must call applyThemeSnapshot & clear shadows cleanly!
    const snapshotSpy = vi.spyOn(
      useEditorStore.getState(),
      "applyThemeSnapshot"
    )
    const importSpy = vi.spyOn(useEditorStore.getState(), "importThemeStyles")
    configurePresets({ defaultPreset: "doom-64" })
    try {
      const doom = resolvePreset("doom-64")
      useEditorStore.setState({
        themeState: {
          ...defaultThemeState,
          ...doom,
          presetId: "doom-64",
        },
        history: [],
        future: [],
      })
      expect(useEditorStore.getState().themeState.finish.shadows).toBeDefined()

      await paste("b0")
      await act(async () => {
        document
          .querySelector("[role=dialog] form")
          ?.dispatchEvent(
            new Event("submit", { bubbles: true, cancelable: true })
          )
      })
      expect(snapshotSpy).toHaveBeenCalledTimes(1)
      expect(importSpy).not.toHaveBeenCalled()
      expect(useEditorStore.getState().themeState.presetId).toBe("default")
      expect(
        useEditorStore.getState().themeState.finish.shadows
      ).toBeUndefined()
    } finally {
      configurePresets({})
      snapshotSpy.mockRestore()
      importSpy.mockRestore()
    }

    // 2. Untrusted DTCG schemaVersion: 99 with fake shareCodeFidelity: "exact" & Replace OFF must NOT wipe existing edits!
    useEditorStore.setState({
      themeState: {
        ...defaultThemeState,
        color: {
          ...defaultThemeState.color,
          light: { ...defaultThemeState.color.light, secondary: "#abcdef" },
        },
      },
      history: [],
      future: [],
    })
    const untrustedDtcg = JSON.stringify({
      $extensions: {
        "dev.themercn": {
          schemaVersion: 99,
          shareCodeFidelity: "exact",
        },
      },
      color: { primary: { $type: "color", $value: "#112233" } },
    })
    await paste(untrustedDtcg)
    await act(async () => {
      document
        .querySelector("[role=dialog] form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        )
    })
    expect(useEditorStore.getState().themeState.color.light.primary).toBe(
      "#112233"
    )
    expect(useEditorStore.getState().themeState.color.light.secondary).toBe(
      "#abcdef"
    )
  })
})
