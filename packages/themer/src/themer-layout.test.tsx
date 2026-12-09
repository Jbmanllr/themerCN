// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "handleDisabledFileLoadingAsSuccess": true } }
// The Themer layout through the public <Themer>: the Host's default, the
// user's switch and its persistence, and what a switch keeps.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PREFERENCES_VERSION } from "./config/constants"
import { useEditorStore } from "./stores/editor-store"
import { useThemerUIStore } from "./stores/themer-ui-store"
import { usePreferencesStore } from "./stores/preferences-store"
import { createFrameQueue } from "./utils/frame-queue.test-helper"
import { Themer, type ThemerProps } from "./index"

// See themer.test.tsx: happy-dom overflows on the real sheet.
vi.mock("./generated/themer-css", () => ({
  THEMER_CSS: "@scope ([data-themer]) to ([data-themer-host]) {}",
}))

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
// <Themer> hydrates the stores once per namespace: a fresh namespace per test
// makes every mount read what the test stored.
let namespace = "layout-0"
let namespaceCount = 0

function setViewport(width: number) {
  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width, height: 900 })
}

/** The sidebar state saved in this test's namespace, read when it mounts. */
function saveSidebarCollapsed(collapsed: boolean) {
  localStorage.setItem(
    `${namespace}:preferences`,
    JSON.stringify({
      state: { sidebarCollapsed: collapsed },
      version: PREFERENCES_VERSION,
    })
  )
}

async function mount(props: ThemerProps = {}) {
  const container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root?.render(<Themer storageNamespace={namespace} {...props} />)
  )
}

/**
 * A page reload: fresh stores, then the preferences read back from storage.
 * Resetting the persisted store writes its defaults over the saved entry, so
 * the entry is put back first.
 */
async function reload(props: ThemerProps = {}) {
  await act(async () => root?.unmount())
  document.body.innerHTML = ""
  const saved = { ...localStorage }
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
  for (const [key, value] of Object.entries(saved)) {
    localStorage.setItem(key, value)
  }
  await usePreferencesStore.persist.rehydrate()
  await mount(props)
}

async function open() {
  await act(async () =>
    document
      .querySelector<HTMLElement>('[data-testid="themer-trigger"]')
      ?.click()
  )
}

async function click(element: Element | null | undefined) {
  if (!(element instanceof HTMLElement)) throw new Error("nothing to click")
  await act(async () => element.click())
}

/** Wait for a React.lazy dialog chunk to resolve and render its dialog content. */
async function waitForDialog(selector = '[role="dialog"]') {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await Promise.resolve()
      })
      expect(document.querySelector(selector)).not.toBeNull()
    },
    { timeout: 5000 }
  )
}

/** Dispatches a full pointer/focus/click sequence on a Host button outside the Themer. */
async function pressOutside() {
  const page = document.createElement("button")
  page.textContent = "A Host page button"
  document.body.append(page)
  await act(async () => {
    for (const type of ["pointerdown", "mousedown"]) {
      page.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0 }))
    }
    page.focus()
    for (const type of ["pointerup", "mouseup", "click"]) {
      page.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0 }))
    }
  })
}

const query = <E extends Element = Element>(selector: string) =>
  document.querySelector<E>(selector)
const preview = () => query('[data-testid="themer-preview"]')
const sidebar = () => query('[data-testid="themer-ui"] [data-slot="sidebar"]')
/** The Toolbar's bar: a region named with the glossary's words. */
const TOOLBAR = '[role="region"][aria-label="Themer toolbar"]'
const toolbar = () => query(`[data-testid="themer-ui"] ${TOOLBAR}`)

const menuItemLabel = (item: Element) => {
  const badgeText =
    item.querySelector('[data-testid="themer-contrast-warning-badge"]')
      ?.textContent ?? ""
  const text = item.textContent ?? ""
  return (badgeText ? text.replace(badgeText, "") : text).trim()
}

const layoutSwitcher = () => query<HTMLElement>('[aria-label^="Themer layout"]')

async function switchLayout(label: string) {
  await click(layoutSwitcher())
  const item = [...document.querySelectorAll('[role="menuitemradio"]')].find(
    (element) => element.textContent?.trim() === label
  )
  await click(item)
}

function layoutChoices() {
  return [...document.querySelectorAll('[role="menuitemradio"]')].map(
    (element) => element.textContent?.trim()
  )
}

beforeEach(() => {
  namespace = `layout-${++namespaceCount}`
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
  localStorage.clear()
  document.documentElement.className = ""
  document.documentElement.removeAttribute("style")
  setViewport(1440)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  document.body.innerHTML = ""
  vi.restoreAllMocks()
})

describe("Themer layout", () => {
  it("opens the Toolbar, a bar without sidebar or Preview, when the Host sets no layout", async () => {
    await mount()
    await open()

    expect(toolbar()).not.toBeNull()
    expect(sidebar()).toBeNull()
    expect(preview()).toBeNull()
  })

  it("opens the Workspace, sidebar beside the Preview, when the Host sets it", async () => {
    await mount({ layout: "workspace" })
    await open()

    expect(sidebar()).not.toBeNull()
    expect(preview()).not.toBeNull()
  })

  it("opens the Overlay, a sidebar without Preview, when the Host sets it", async () => {
    await mount({ layout: "overlay" })
    await open()

    expect(sidebar()).not.toBeNull()
    expect(preview()).toBeNull()
  })

  it("opens the Toolbar, a bar without sidebar or Preview, when the Host sets it", async () => {
    await mount({ layout: "toolbar" })
    await open()

    expect(toolbar()).not.toBeNull()
    expect(sidebar()).toBeNull()
    expect(preview()).toBeNull()
  })

  it("names itself Themer and its switcher Themer layout, as the glossary does", async () => {
    await mount({ layout: "workspace" })
    expect(
      query('[data-testid="themer-trigger"]')?.getAttribute("aria-label")
    ).toBe("Open Themer")
    await open()

    expect(sidebar()?.textContent).toContain("Themer")
    expect(sidebar()?.textContent).not.toContain("Theme Editor")
    expect(query('button[aria-label="Close Themer"]')).not.toBeNull()
    await click(layoutSwitcher())
    expect(
      query('[data-slot="dropdown-menu-label"]')?.textContent?.trim()
    ).toBe("Themer layout")
  })

  describe("the Toolbar's controls", () => {
    const inBar = (label: string) => query(`${TOOLBAR} [aria-label="${label}"]`)

    it("is a labelled region, not a toolbar: it has no arrow-key navigation", async () => {
      await mount({ layout: "toolbar" })
      await open()

      expect(toolbar()).not.toBeNull()
      expect(query('[role="toolbar"]')).toBeNull()
    })

    it("has the preset picker, undo/redo, the colour mode and Close in the bar", async () => {
      await mount({ layout: "toolbar" })
      await open()

      expect(
        query(`${TOOLBAR} [data-testid="themer-preset-trigger"]`)
      ).not.toBeNull()
      const actionGroup = query(
        `${TOOLBAR} [role="group"][aria-label="Themer actions"]`
      )
      const groupedSlotLabels = [
        ...(actionGroup?.querySelectorAll(":scope > [data-slot]") ?? []),
      ].map((el) => el.getAttribute("aria-label"))
      expect(groupedSlotLabels).toEqual([
        "Undo",
        "Redo",
        "Inspector",
        "Switch to dark mode",
        "Close Themer",
        "More actions",
      ])

      await click(inBar("Close Themer"))
      expect(toolbar()).toBeNull()
    })

    it("has the other actions, the override switch and the layouts in its overflow menu", async () => {
      await mount({ layout: "toolbar" })
      await open()

      await click(inBar("More actions"))
      const items = [...document.querySelectorAll('[role^="menuitem"]')]
      expect(items.map(menuItemLabel)).toEqual([
        "Component Families…",
        "Code",
        "Import CSS",
        "Guardrails",
        "Reset to Default",
        "Settings",
        "Theme override",
        "Themer layout: Toolbar",
      ])

      const override = items.find((item) =>
        item.textContent?.includes("Theme override")
      )
      expect(override?.getAttribute("aria-checked")).toBe("true")
      await click(override)
      expect(usePreferencesStore.getState().themeOverrideEnabled).toBe(false)

      // The menu stays open after a checkbox item.
      await click(
        [...document.querySelectorAll('[role="menuitem"]')].find(
          (item) => item.textContent?.trim() === "Import CSS"
        )
      )
      await waitForDialog()
      expect(query('[role="dialog"]')?.textContent).toContain("Import")
    })
  })

  describe.each(["overlay", "push"] as const)(
    "the %s layout's collapsed rail",
    (layout) => {
      const moreActions = () =>
        query('[data-testid="themer-ui"] button[aria-label="More actions"]')
      const menuItems = () => [
        ...document.querySelectorAll('[role^="menuitem"]'),
      ]

      it("offers the actions of the hidden footer in a menu", async () => {
        saveSidebarCollapsed(true)
        await mount({ layout })
        await open()

        await click(moreActions())
        expect(menuItems().map(menuItemLabel)).toEqual([
          "Undo",
          "Redo",
          "Switch to dark mode",
          "Code",
          "Import CSS",
          "Guardrails",
          "Reset to Default",
          "Settings",
          "Theme override",
        ])

        const override = menuItems().find((item) =>
          item.textContent?.includes("Theme override")
        )
        await click(override)
        expect(usePreferencesStore.getState().themeOverrideEnabled).toBe(false)

        await click(
          menuItems().find((item) => item.textContent?.trim() === "Import CSS")
        )
        await waitForDialog()
        expect(query('[role="dialog"]')?.textContent).toContain("Import")
      })

      it("has no such menu while the sidebar is expanded: the footer holds the actions", async () => {
        await mount({ layout })
        await open()

        expect(moreActions()).toBeNull()
        expect(
          query(
            '[data-testid="themer-ui"] [data-testid="themer-import-trigger"]'
          )
        ).not.toBeNull()
      })
    }
  )

  describe("dialogs", () => {
    const dialog = () => query('[data-slot="dialog-content"]')
    const menuItem = (label: string) =>
      [...document.querySelectorAll('[role="menuitem"]')].find(
        (item) => menuItemLabel(item) === label
      )

    /**
     * An action from the "More actions" menu where the layout shows one (the
     * Toolbar, the collapsed rail), else from the action bar.
     */
    async function runAction(label: string) {
      const menu = query(
        '[data-testid="themer-ui"] button[aria-label="More actions"]'
      )
      if (!menu) {
        if (label === "Guardrails") {
          return click(
            query(
              '[data-testid="themer-ui"] [data-testid="themer-guardrails-pill"]'
            )
          )
        }
        return click(
          query(`[data-testid="themer-ui"] button[aria-label="${label}"]`)
        )
      }
      await click(menu)
      await click(menuItem(label))
    }

    it.each([
      ["workspace", false],
      ["overlay", false],
      ["overlay", true],
      ["push", true],
      ["toolbar", false],
    ] as const)(
      "closes the Guardrails dialog on a colour row, then focuses and highlights its control (%s, collapsed: %s)",
      async (layout, collapsed) => {
        const frames = createFrameQueue()
        saveSidebarCollapsed(collapsed)
        await mount({ layout })
        await open()

        await runAction("Guardrails")
        await waitForDialog('[data-slot="dialog-content"]')
        expect(dialog()?.textContent).toContain("Guardrails")

        const row = [...(dialog()?.querySelectorAll("button") ?? [])].find(
          (button) => button.textContent?.trim() === "primary"
        )
        await click(row)

        // The jump waits for the picker over a few frames.
        const control = () => query('[data-color-picker="primary"]')
        await frames.flushUntil(
          () => control()?.contains(document.activeElement) ?? false
        )
        expect(control()?.contains(document.activeElement)).toBe(true)
        expect(useThemerUIStore.getState().highlightTarget).toBe("primary")
        expect(dialog()).toBeNull()
      }
    )

    it.each(["overlay", "push"] as const)(
      "keeps a dialog opened from the collapsed rail, and its draft, when the %s sidebar expands",
      async (layout) => {
        saveSidebarCollapsed(true)
        await mount({ layout })
        await open()

        await runAction("Import CSS")
        await waitForDialog('[data-slot="dialog-content"]')
        const input = () =>
          query<HTMLTextAreaElement>('[data-testid="themer-css-import-input"]')
        await act(async () => {
          Object.getOwnPropertyDescriptor(
            HTMLTextAreaElement.prototype,
            "value"
          )?.set?.call(input(), ":root { --primary: red; }")
          input()?.dispatchEvent(new Event("input", { bubbles: true }))
        })

        await act(async () =>
          usePreferencesStore.getState().setSidebarCollapsed(false)
        )

        expect(
          query(
            '[data-testid="themer-ui"] [data-slot="sidebar"]'
          )?.getAttribute("data-state")
        ).toBe("expanded")
        expect(dialog()?.textContent).toContain("Import")
        expect(input()?.value).toBe(":root { --primary: red; }")
      }
    )
  })

  describe("the Toolbar's panel groups", () => {
    const group = (label: string) =>
      query(`${TOOLBAR} button[aria-label="${label}"]`)
    const openPopups = () =>
      [...document.querySelectorAll('[data-slot="popover-content"]')].map(
        (popup) => popup.textContent ?? ""
      )

    it("opens a group's panel in a popup, and another group swaps it", async () => {
      await mount({ layout: "toolbar" })
      await open()

      await click(group("Type & Motion"))
      expect(openPopups()).toEqual([expect.stringContaining("Font Families")])

      await click(group("Framing"))
      expect(openPopups()).toEqual([expect.stringContaining("Border Radius")])
      expect(group("Framing")?.getAttribute("aria-pressed")).toBe("true")
      expect(group("Type & Motion")?.getAttribute("aria-pressed")).toBe("false")
    })

    it("swaps PopoverContent in-place for Contextual Drawer Family Overrides with zero nested popovers", async () => {
      await mount({ layout: "toolbar" })
      await open()

      await click(group("Framing"))
      expect(openPopups()).toHaveLength(1)

      await click(query('[data-testid="themer-family-chip-cards"]'))
      expect(openPopups()).toHaveLength(1)
      expect(openPopups()[0]).toContain("Cards & Containers")
      expect(
        query('[data-testid="themer-family-drawer-back"]')?.textContent
      ).toContain("Back")

      await click(query('[data-testid="themer-family-drawer-back"]'))
      expect(openPopups()).toHaveLength(1)
      expect(openPopups()[0]).toContain("Container Framing")

      // FamilyOverrideFooter inside PanelPopover opens all 10 families in-place with zero nested popovers.
      await click(query('[data-testid="themer-family-browse-trigger"]'))
      expect(openPopups()).toHaveLength(1)
      expect(openPopups()[0]).toContain("Component Families")
      expect(openPopups()[0]).toContain("Alerts & Loading")
      await click(query('[data-testid="themer-family-browse-feedback"]'))
      expect(openPopups()).toHaveLength(1)
      expect(openPopups()[0]).toContain("Alerts & Loading")
      await click(query('[data-testid="themer-family-drawer-back"]'))
      expect(openPopups()).toHaveLength(1)
      expect(openPopups()[0]).toContain("Container Framing")

      // Imperative requestFamilyFocus opens the matching PanelPopover directly on FamilyOverrideView.
      await act(async () => {
        useThemerUIStore.getState().requestFamilyFocus("overlays")
      })
      expect(openPopups()).toHaveLength(1)
      expect(openPopups()[0]).toContain("Dialogs, Popovers & Menus")
    })

    it("keeps a toggle inside a popup out of the groups' toggle group", async () => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => {})
      await mount({ layout: "toolbar" })
      await open()
      await click(group("Framing"))
      const radiusTrigger = [
        ...document.querySelectorAll<HTMLElement>("h3 button[aria-expanded]"),
      ].find((button) => button.textContent?.includes("Border Radius"))
      if (radiusTrigger?.getAttribute("aria-expanded") === "false") {
        await click(radiusTrigger)
      }
      const xlPreset = [
        ...document.querySelectorAll<HTMLElement>(
          '[aria-label="Radius presets"] button'
        ),
      ].find((button) => button.textContent?.trim() === "xl")

      await click(xlPreset ?? null)

      expect(useEditorStore.getState().themeState.framing.radius).toBe("1rem")
      expect(group("Framing")?.getAttribute("aria-pressed")).toBe("true")
      expect(openPopups()).toHaveLength(1)
      expect(errors.mock.calls.flat().join(" ")).not.toContain("<ToggleGroup>")
    })

    it("closes the popup when clicking outside on the page", async () => {
      await mount({ layout: "toolbar" })
      await open()
      await click(group("Colors"))
      expect(openPopups()).toHaveLength(1)

      await pressOutside()

      expect(openPopups()).toEqual([])
    })

    it("keeps the panel popup open when interacting with nested portalled popups", async () => {
      await mount({ layout: "toolbar" })
      await open()

      // Nested ColorSelectorPopover inside Colors panel popup.
      await click(group("Colors"))
      const colorsPopup = () =>
        query('[data-testid="themer-toolbar-panel-colors"]')
      await click(
        colorsPopup()?.querySelector("button[aria-expanded]") ??
          [...(colorsPopup()?.querySelectorAll("button") ?? [])].find((b) =>
            b.textContent?.includes("Primary & Secondary")
          )
      )
      const paletteTrigger = [
        ...(colorsPopup()?.querySelectorAll("button") ?? []),
      ].find((b) => b.textContent?.includes("Open Tailwind colors"))
      await click(paletteTrigger)
      const popupsAfterPaletteOpen = [
        ...document.querySelectorAll('[data-slot="popover-content"]'),
      ]
      expect(popupsAfterPaletteOpen).toHaveLength(2)

      // Move focus and click inside the nested palette popover (switch view + pick swatch).
      const palettePopup = popupsAfterPaletteOpen.at(-1)
      const paletteViewTab = [
        ...(palettePopup?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []),
      ].find((t) => t.textContent?.includes("Palette view"))
      await act(async () => paletteViewTab?.focus())
      await click(paletteViewTab)
      expect(colorsPopup()).not.toBeNull()

      const swatch = palettePopup?.querySelector<HTMLElement>(
        'button[aria-label^="Select color"]'
      )
      await act(async () => swatch?.focus())
      await click(swatch)
      // Nested color selector closes after selection, while parent panel popup stays open.
      expect(colorsPopup()).not.toBeNull()
      expect(openPopups()).toHaveLength(1)

      // Nested FontPicker + Select inside Type & Motion panel popup.
      await click(group("Type & Motion"))
      const typoPopup = () => query('[data-testid="themer-toolbar-panel-type"]')
      const fontFamiliesBtn = [
        ...(typoPopup()?.querySelectorAll("button") ?? []),
      ].find((b) => b.textContent?.includes("Font Families"))
      await click(fontFamiliesBtn)
      const sansCombo = typoPopup()?.querySelector('[role="combobox"]')
      await click(sansCombo)
      const fontPopups = [
        ...document.querySelectorAll('[data-slot="popover-content"]'),
      ]
      expect(fontPopups).toHaveLength(2)

      // Open the Select inside FontPicker, move focus into it, and pick a category.
      const fontPickerPopup = fontPopups.at(-1)
      const categoryTrigger = fontPickerPopup?.querySelector(
        '[data-slot="select-trigger"]'
      )
      await click(categoryTrigger)
      const serifOption = [
        ...document.querySelectorAll<HTMLElement>('[role="option"]'),
      ].find((o) => o.textContent?.includes("Serif Fonts"))
      await act(async () => serifOption?.focus())
      await click(serifOption)
      // Both Typography panel popup and FontPicker popup stay open.
      expect(typoPopup()).not.toBeNull()
      expect(
        document.querySelectorAll('[data-slot="popover-content"]')
      ).toHaveLength(2)
    })

    it("closes the popup on Escape, and on its trigger", async () => {
      await mount({ layout: "toolbar" })
      await open()

      await click(group("Colors"))
      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
        )
      })
      expect(openPopups()).toEqual([])

      await click(group("Colors"))
      await click(group("Colors"))
      expect(openPopups()).toEqual([])
    })
  })

  describe("the collapsed sidebar", () => {
    const railButton = (label: string) =>
      query(`[data-slot="sidebar"] button[aria-label="${label}"]`)
    const openPopups = () =>
      [...document.querySelectorAll('[data-slot="popover-content"]')].map(
        (popup) => popup.textContent ?? ""
      )

    it.each(["workspace", "overlay", "push"] as const)(
      "opens a panel's controls in a popup from the rail in %s, still collapsed",
      async (layout) => {
        saveSidebarCollapsed(true)
        await mount({ layout })
        await open()

        const railNames = [
          ...document.querySelectorAll(
            '[data-slot="sidebar"] [data-sidebar="menu-button"]'
          ),
        ].map((button) => button.getAttribute("aria-label"))
        expect(railNames).toEqual([
          "Colors",
          "Framing",
          "Finish & Depth",
          "Type & Motion",
        ])

        await click(railButton("Type & Motion"))

        expect(openPopups()).toEqual([expect.stringContaining("Font Families")])
        expect(useThemerUIStore.getState().activePanel).toBe("type")
        expect(usePreferencesStore.getState().sidebarCollapsed).toBe(true)

        // Swaps in-place for Contextual Drawer while rail stays collapsed.
        await click(query('[data-testid="themer-family-chip-buttons"]'))
        expect(openPopups()).toHaveLength(1)
        expect(openPopups()[0]).toContain("Buttons & Toggles")
        expect(usePreferencesStore.getState().sidebarCollapsed).toBe(true)

        // Returns to panel and opens 10-family browser via FamilyOverrideFooter in-place.
        await click(query('[data-testid="themer-family-drawer-back"]'))
        await click(query('[data-testid="themer-family-browse-trigger"]'))
        expect(openPopups()).toHaveLength(1)
        expect(openPopups()[0]).toContain("Component Families")
        expect(usePreferencesStore.getState().sidebarCollapsed).toBe(true)
      }
    )

    it("expands the collapsed sidebar when requestFamilyFocus arrives", async () => {
      saveSidebarCollapsed(true)
      await mount({ layout: "overlay" })
      await open()

      await act(async () => {
        useThemerUIStore.getState().requestFamilyFocus("cards")
      })

      expect(usePreferencesStore.getState().sidebarCollapsed).toBe(false)
      expect(query('[data-testid="themer-family-drawer-cards"]')).not.toBeNull()
    })

    it("swaps the popup for another panel, and closes it on its button", async () => {
      saveSidebarCollapsed(true)
      await mount({ layout: "overlay" })
      await open()

      await click(railButton("Type & Motion"))
      await click(railButton("Framing"))
      expect(openPopups()).toEqual([expect.stringContaining("Border Radius")])

      await click(railButton("Framing"))
      expect(openPopups()).toEqual([])
    })

    it("closes the rail popup when clicking outside on the page", async () => {
      saveSidebarCollapsed(true)
      await mount({ layout: "overlay" })
      await open()

      await click(railButton("Type & Motion"))
      expect(openPopups()).toHaveLength(1)

      await pressOutside()

      expect(openPopups()).toEqual([])
    })
  })

  describe("the user's choice", () => {
    function seedPreferences(state: object, version: number) {
      localStorage.setItem(
        `${namespace}:preferences`,
        JSON.stringify({ state, version })
      )
    }

    it("survives a reload and wins over the Host's default", async () => {
      await mount({ layout: "overlay" })
      await open()
      await switchLayout("Workspace")

      await reload({ layout: "overlay" })
      await open()

      expect(preview()).not.toBeNull()
    })

    it("is ignored when it names no layout, so the Host's default applies", async () => {
      seedPreferences({ layout: "sideways" }, PREFERENCES_VERSION)

      await mount({ layout: "overlay" })
      await open()

      expect(preview()).toBeNull()
      expect(sidebar()).not.toBeNull()
    })

    it("is dropped with preferences saved before layouts existed", async () => {
      seedPreferences({ layout: "overlay", sidebarCollapsed: true }, 0)

      await mount()
      await open()

      expect(toolbar()).not.toBeNull()
      expect(sidebar()).toBeNull()
    })
  })

  it("keeps the Theme, undo history and active panel across a switch", async () => {
    await mount({ layout: "workspace" })
    await open()
    await click(query('[role="tab"][aria-label="Type & Motion"]'))
    await click(query('[data-testid="themer-preset-trigger"]'))
    await click(query('[data-testid="themer-preset-random"]'))
    const editedPrimary =
      document.documentElement.style.getPropertyValue("--primary")

    await switchLayout("Overlay")

    expect(document.documentElement.style.getPropertyValue("--primary")).toBe(
      editedPrimary
    )
    expect(
      query('[role="tab"][aria-label="Type & Motion"]')?.getAttribute(
        "aria-selected"
      )
    ).toBe("true")
    const undo = query<HTMLButtonElement>('button[aria-label="Undo"]')
    expect(undo?.disabled).toBe(false)
  })

  it("opens the bottom drawer below 768 px (default md), whatever the layout", async () => {
    setViewport(767)
    await mount({ layout: "overlay" })
    await open()

    expect(query('[data-slot="drawer-content"]')).not.toBeNull()
    expect(sidebar()).toBeNull()
  })

  describe("the mobile drawer", () => {
    beforeEach(() => {
      setViewport(390)
    })

    it("renders a swipe handle, snap points, non-selectable title, header actions, and an explicit close button", async () => {
      await mount()
      await open()

      const popup = query('[data-slot="drawer-popup"]')
      expect(popup).not.toBeNull()
      expect(popup?.hasAttribute("data-snap-points")).toBe(true)
      expect(query('[data-slot="drawer-swipe-handle"]')).not.toBeNull()

      const title = query('[data-slot="drawer-title"]')
      expect(title?.textContent?.trim()).toBe("Themer")

      for (const label of [
        "Undo",
        "Redo",
        "Switch to dark mode",
        "Settings",
        "More actions",
        "Close Themer",
      ]) {
        expect(
          query(`[data-slot="drawer-header"] [aria-label="${label}"]`),
          label
        ).not.toBeNull()
      }

      // More actions menu exposes the remaining actions and Theme override.
      await click(
        query('[data-slot="drawer-header"] [aria-label="More actions"]')
      )
      const items = [...document.querySelectorAll('[role^="menuitem"]')].map(
        menuItemLabel
      )
      expect(items).toEqual([
        "Code",
        "Import CSS",
        "Guardrails",
        "Reset to Default",
        "Settings",
        "Theme override",
      ])
    })

    it("pushes Contextual Drawer in-sheet inside MobileDrawer without losing snap points", async () => {
      await mount()
      await open()

      await click(query('[data-testid="themer-family-browse-trigger"]'))
      expect(query('[data-testid="themer-family-browser"]')).not.toBeNull()
      await click(query('[data-testid="themer-family-browse-cards"]'))
      expect(query('[data-testid="themer-family-drawer-cards"]')).not.toBeNull()
      expect(
        query('[data-slot="drawer-popup"]')?.hasAttribute("data-snap-points")
      ).toBe(true)

      await click(query('[data-testid="themer-family-drawer-back"]'))
      expect(query('[data-testid="themer-family-drawer-cards"]')).toBeNull()
    })

    it("closes via its close button and via Escape", async () => {
      await mount()
      await open()
      expect(query('[data-slot="drawer-content"]')).not.toBeNull()

      await click(query('[data-slot="drawer-close"]'))
      expect(query('[data-slot="drawer-content"]')).toBeNull()
      expect(useThemerUIStore.getState().isOpen).toBe(false)

      await open()
      expect(query('[data-slot="drawer-content"]')).not.toBeNull()

      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
        )
      })
      expect(query('[data-slot="drawer-content"]')).toBeNull()
      expect(useThemerUIStore.getState().isOpen).toBe(false)
    })

    it("marks the drawer's scroll container with data-lenis-prevent", async () => {
      await mount()
      await open()

      const drawerContent = query('[data-slot="drawer-content"]')
      const scrollContainers = [
        ...(drawerContent?.querySelectorAll("[data-lenis-prevent]") ?? []),
      ]
      expect(scrollContainers).toHaveLength(1)
    })
  })

  it("keeps an open dialog showing when the window narrows into the drawer", async () => {
    await mount({ layout: "overlay" })
    await open()
    await act(async () => useThemerUIStore.getState().openDialog("importCss"))
    await waitForDialog()
    expect(query('[role="dialog"]')?.textContent).toContain("Import")

    await act(async () => setViewport(767))

    expect(query('[data-slot="drawer-content"]')).not.toBeNull()
    const dialogs = [...document.querySelectorAll('[role="dialog"]')]
    expect(dialogs.map((dialog) => dialog.textContent)).toContainEqual(
      expect.stringContaining("Import CSS")
    )
  })

  describe("the Host page", () => {
    function installLenis() {
      const lenis = { stop: vi.fn(), start: vi.fn() }
      ;(window as unknown as { lenis?: typeof lenis }).lenis = lenis
      return lenis
    }

    afterEach(() => {
      delete (window as unknown as { lenis?: unknown }).lenis
    })

    it("keeps scrolling while the Overlay is open", async () => {
      const lenis = installLenis()
      await mount({ layout: "overlay" })
      await open()

      expect(lenis.stop).not.toHaveBeenCalled()
    })

    it("keeps scrolling while the Toolbar is open", async () => {
      const lenis = installLenis()
      await mount({ layout: "toolbar" })
      await open()

      expect(lenis.stop).not.toHaveBeenCalled()
    })

    it("pauses under the Workspace, and resumes when the user switches to Overlay", async () => {
      const lenis = installLenis()
      await mount({ layout: "workspace" })
      await open()
      expect(lenis.stop).toHaveBeenCalledTimes(1)

      await switchLayout("Overlay")

      expect(lenis.start).toHaveBeenCalledTimes(1)
    })

    it("does not stop or restart Lenis when the Host already paused it (A-F22)", async () => {
      const lenis = { isStopped: true, stop: vi.fn(), start: vi.fn() }
      ;(window as unknown as { lenis?: typeof lenis }).lenis = lenis

      await mount({ layout: "workspace" })
      await open()
      expect(lenis.stop).not.toHaveBeenCalled()

      await switchLayout("Overlay")
      expect(lenis.start).not.toHaveBeenCalled()
    })
  })

  describe("inspector on the Host page", () => {
    let pageButton: HTMLButtonElement

    beforeEach(() => {
      // The Host's page, beside <Themer> (it never wraps the page).
      pageButton = document.createElement("button")
      pageButton.className = "bg-primary text-primary-foreground"
      pageButton.textContent = "Buy"
      document.body.append(pageButton)
    })

    const inspectorToggle = () =>
      query<HTMLElement>('[data-testid="themer-ui"] [aria-label="Inspector"]')
    const card = () => query('[data-testid="themer-inspector-overlay"]')

    /** Pointer events land after a frame: the inspector measures on one. */
    async function pointer(type: "mousemove" | "click", target: Element) {
      await act(async () => {
        target.dispatchEvent(
          new MouseEvent(type, { bubbles: true, cancelable: true })
        )
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
      })
    }

    it.each(["overlay", "push", "toolbar"] as const)(
      "shows the tokens of a hovered page element in the %s layout",
      async (layout) => {
        await mount({ layout })
        await open()

        await click(inspectorToggle())
        await pointer("mousemove", pageButton)

        expect(card()?.textContent).toContain("bg-primary")
        expect(card()?.textContent).toContain("text-primary-foreground")
      }
    )

    it("shows the Toolbar's card beside the bar, not inside it", async () => {
      await mount({ layout: "toolbar" })
      await open()

      await click(inspectorToggle())
      await pointer("mousemove", pageButton)

      expect(card()).not.toBeNull()
      expect(card()?.closest(TOOLBAR)).toBeNull()
    })

    it.each(["overlay", "push"] as const)(
      "pins a clicked page element and opens its colour control in the %s layout, without the page acting",
      async (layout) => {
        await mount({ layout })
        await open()
        await click(query('[role="tab"][aria-label="Type & Motion"]'))
        const pageHandler = vi.fn()
        pageButton.addEventListener("click", pageHandler)

        await click(inspectorToggle())
        await pointer("click", pageButton)

        expect(pageHandler).not.toHaveBeenCalled()
        expect(card()?.textContent).toContain("Pinned")
        expect(
          query('[role="tab"][aria-label="Colors"]')?.getAttribute(
            "aria-selected"
          )
        ).toBe("true")
      }
    )

    it.each(["overlay", "push"] as const)(
      "expands the collapsed sidebar on a pinned element's colour control in the %s layout",
      async (layout) => {
        saveSidebarCollapsed(true)
        await mount({ layout })
        await open()

        await click(inspectorToggle())
        await pointer("click", pageButton)

        expect(usePreferencesStore.getState().sidebarCollapsed).toBe(false)
        expect(
          query(
            '[data-testid="themer-ui"] [data-slot="sidebar"]'
          )?.getAttribute("data-state")
        ).toBe("expanded")
      }
    )

    it("pins a clicked page element in the Toolbar: the Colors popup opens on its control, the sidebar preference untouched", async () => {
      const frames = createFrameQueue()
      saveSidebarCollapsed(true)
      await mount({ layout: "toolbar" })
      await open()
      const pageHandler = vi.fn()
      pageButton.addEventListener("click", pageHandler)

      await click(inspectorToggle())
      await act(async () => {
        pageButton.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true })
        )
      })
      await frames.flushUntil(
        () => useThemerUIStore.getState().highlightTarget === "primary"
      )
      expect(useThemerUIStore.getState().highlightTarget).toBe("primary")

      expect(pageHandler).not.toHaveBeenCalled()
      expect(card()?.textContent).toContain("Pinned")
      const popup = query('[data-testid="themer-toolbar-panel-colors"]')
      expect(popup).not.toBeNull()
      expect(
        popup?.querySelector('[data-color-picker="primary"]')
      ).not.toBeNull()
      expect(usePreferencesStore.getState().sidebarCollapsed).toBe(true)
    })

    it.each(["overlay", "push", "toolbar"] as const)(
      "dual-jumps from InspectorOverlay to the hovered Component Family's Contextual Drawer in %s",
      async (layout) => {
        pageButton.setAttribute("data-slot", "button")

        await mount({ layout })
        await open()
        await act(async () => {
          useEditorStore
            .getState()
            .setFamilyOverride("buttons", "radius", "9999px")
        })
        await click(inspectorToggle())
        await pointer("click", pageButton)

        const compCta = card()?.querySelector<HTMLButtonElement>(
          '[data-testid="themer-inspector-component-button"]'
        )
        expect(compCta).not.toBeNull()
        expect(compCta?.textContent).toContain("Edit Button scope")

        const familyCta = card()?.querySelector<HTMLButtonElement>(
          '[data-testid="themer-inspector-family-buttons"]'
        )
        expect(familyCta).not.toBeNull()
        expect(familyCta?.textContent).toContain("All Buttons & Toggles")
        expect(familyCta?.textContent).toContain("1")

        // Clicking primary component CTA opens the Drawer directly on Tier 3 `button` scope with sampled telemetry.
        await click(compCta)
        expect(useThemerUIStore.getState().activeFamilyDrawer).toBe("buttons")
        expect(useThemerUIStore.getState().activeComponentScope).toBe("button")
        expect(useThemerUIStore.getState().inspectorSampled?.slot).toBe(
          "button"
        )
        expect(
          query('[data-testid="themer-family-drawer-buttons"]')
        ).not.toBeNull()

        // Clicking secondary family CTA switches directly to Tier 2 `all` scope.
        await click(familyCta)
        expect(useThemerUIStore.getState().activeFamilyDrawer).toBe("buttons")
        expect(useThemerUIStore.getState().activeComponentScope).toBe("all")

        // Clicking a colour token button clears the family drawer and returns to Colors.
        const colorTokenBtn = [
          ...(card()?.querySelectorAll<HTMLButtonElement>("button") ?? []),
        ].find((button) => button.textContent?.includes("bg-primary"))
        await click(colorTokenBtn)
        expect(useThemerUIStore.getState().activeFamilyDrawer).toBeNull()
        expect(useThemerUIStore.getState().activePanel).toBe("colors")
      }
    )

    it("expands a collapsed rail and lands on the family drawer when clicking Override <Family>", async () => {
      pageButton.setAttribute("data-slot", "button")
      saveSidebarCollapsed(true)
      await mount({ layout: "overlay" })
      await open()
      await click(inspectorToggle())
      await pointer("click", pageButton)

      const familyCta = card()?.querySelector<HTMLButtonElement>(
        '[data-testid="themer-inspector-family-buttons"]'
      )
      await click(familyCta)

      expect(usePreferencesStore.getState().sidebarCollapsed).toBe(false)
      expect(useThemerUIStore.getState().activeFamilyDrawer).toBe("buttons")
      expect(
        query('[data-testid="themer-family-drawer-buttons"]')
      ).not.toBeNull()
    })

    it("leaves the Themer UI alone: nothing shows on hover, and its clicks act", async () => {
      await mount({ layout: "overlay" })
      await open()
      const themerSurface = query(
        '[data-testid="themer-ui"] [data-slot="sidebar-inner"]'
      )
      expect(themerSurface?.className).toContain("bg-sidebar")

      await click(inspectorToggle())
      await pointer("mousemove", themerSurface!)
      expect(card()).toBeNull()

      await click(query('[role="tab"][aria-label="Type & Motion"]'))
      expect(
        query('[role="tab"][aria-label="Type & Motion"]')?.getAttribute(
          "aria-selected"
        )
      ).toBe("true")
      expect(card()).toBeNull()
    })

    const pressed = (toggle: Element | null) =>
      toggle?.getAttribute("aria-pressed")

    it("turns off when the user switches layout, both ways", async () => {
      await mount({ layout: "workspace" })
      await open()
      await click(query('[data-testid="themer-preview-inspector"]'))
      expect(pressed(query('[data-testid="themer-preview-inspector"]'))).toBe(
        "true"
      )

      await switchLayout("Overlay")
      expect(pressed(inspectorToggle())).toBe("false")
      await pointer("mousemove", pageButton)
      expect(card()).toBeNull()

      await click(inspectorToggle())
      await switchLayout("Workspace")
      expect(pressed(query('[data-testid="themer-preview-inspector"]'))).toBe(
        "false"
      )
    })

    /**
     * The capture listeners bound from now on on <html>, the surface the page
     * inspector intercepts the Host's clicks on. (Menus bind theirs on the
     * document, so it is left out.)
     */
    function watchCaptureListeners() {
      const bound: string[] = []
      const html = document.documentElement
      const add = html.addEventListener.bind(html)
      vi.spyOn(html, "addEventListener").mockImplementation(
        (type, listener, options) => {
          const capture =
            options === true ||
            (typeof options === "object" && options.capture === true)
          if (capture) bound.push(type)
          add(type, listener, options)
        }
      )
      return bound
    }

    it("turns on with Ctrl+I", async () => {
      await mount({ layout: "overlay" })
      await open()

      await act(async () =>
        window.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "i",
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
          })
        )
      )

      expect(pressed(inspectorToggle())).toBe("true")
    })

    it("binds no page listener when the user switches layout with it on", async () => {
      await mount({ layout: "overlay" })
      await open()
      await click(inspectorToggle())
      const bound = watchCaptureListeners()

      await switchLayout("Push")

      expect(pressed(inspectorToggle())).toBe("false")
      expect(bound).toEqual([])
    })

    it("binds no page listener when the Host switches layout with it on", async () => {
      await mount({ layout: "overlay" })
      await open()
      await click(inspectorToggle())
      const bound = watchCaptureListeners()

      await act(async () =>
        root?.render(<Themer storageNamespace={namespace} layout="push" />)
      )

      expect(pressed(inspectorToggle())).toBe("false")
      expect(bound).toEqual([])
      await pointer("mousemove", pageButton)
      expect(card()).toBeNull()
    })

    it("stays off when the Host switches layout away and back", async () => {
      await mount({ layout: "overlay" })
      await open()
      await click(inspectorToggle())
      await act(async () =>
        root?.render(<Themer storageNamespace={namespace} layout="push" />)
      )
      const bound = watchCaptureListeners()

      await act(async () =>
        root?.render(<Themer storageNamespace={namespace} layout="overlay" />)
      )

      expect(pressed(inspectorToggle())).toBe("false")
      expect(bound).toEqual([])
      await pointer("mousemove", pageButton)
      expect(card()).toBeNull()
    })

    it("turns off when the Themer UI closes", async () => {
      await mount({ layout: "overlay" })
      await open()
      await click(inspectorToggle())

      await click(query('[aria-label="Close Themer"]'))
      await pointer("mousemove", pageButton)
      expect(card()).toBeNull()
      await open()

      expect(pressed(inspectorToggle())).toBe("false")
    })
  })

  describe("Push", () => {
    const html = () => document.documentElement
    const inset = () => html().style.getPropertyValue("--themer-inset-left")
    const margin = () => html().style.getPropertyValue("margin-left")

    it("shifts the Host page aside by the expanded sidebar's width", async () => {
      await mount({ layout: "push" })
      await open()

      expect(sidebar()).not.toBeNull()
      expect(preview()).toBeNull()
      expect(inset()).toBe("20rem")
      expect(margin()).toBe("20rem")
    })

    it("follows the sidebar as it collapses and expands", async () => {
      await mount({ layout: "push" })
      await open()
      const toggle = () => query('[data-slot="sidebar-trigger"]')

      await click(toggle())
      expect(inset()).toBe("3rem")
      expect(margin()).toBe("3rem")

      await click(toggle())
      expect(inset()).toBe("20rem")
      expect(margin()).toBe("20rem")
    })

    describe("gives the Host page back its place", () => {
      it("on close", async () => {
        await mount({ layout: "push" })
        await open()

        await click(query('button[aria-label="Close Themer"]'))

        expect(inset()).toBe("")
        expect(margin()).toBe("")
      })

      it("on a switch to another layout", async () => {
        await mount({ layout: "push" })
        await open()

        await switchLayout("Overlay")

        expect(sidebar()).not.toBeNull()
        expect(inset()).toBe("")
        expect(margin()).toBe("")
      })

      it("when the Host unmounts the Themer", async () => {
        await mount({ layout: "push" })
        await open()

        await act(async () => root?.unmount())
        root = null

        expect(inset()).toBe("")
        expect(margin()).toBe("")
      })
    })

    it("puts back the Host's own inline styles on <html> when it gives the place back", async () => {
      html().style.setProperty("transition", "opacity 300ms ease")
      html().style.setProperty("margin-left", "4px", "important")
      await mount({ layout: "push" })
      await open()
      const toggle = () => query('[data-slot="sidebar-trigger"]')

      expect(margin()).toBe("20rem")
      await click(toggle())
      expect(margin()).toBe("3rem")
      await click(query('button[aria-label="Close Themer"]'))

      expect(html().style.getPropertyValue("transition")).toBe(
        "opacity 300ms ease"
      )
      expect(margin()).toBe("4px")
      expect(html().style.getPropertyPriority("margin-left")).toBe("important")
      expect(inset()).toBe("")
    })

    it("leaves the page alone below 768 px, where the drawer opens", async () => {
      setViewport(767)
      await mount({ layout: "push" })
      await open()

      expect(query('[data-slot="drawer-content"]')).not.toBeNull()
      expect(inset()).toBe("")
      expect(margin()).toBe("")
    })
  })

  describe("switcher", () => {
    it("offers the implemented layouts, the current one checked", async () => {
      await mount({ layout: "workspace" })
      await open()

      await click(layoutSwitcher())

      expect(layoutChoices()).toEqual([
        "Workspace",
        "Overlay",
        "Push",
        "Toolbar",
      ])
      const checked = query('[role="menuitemradio"][aria-checked="true"]')
      expect(checked?.textContent?.trim()).toBe("Workspace")
    })

    it("switches to Overlay from the Workspace header, and back from the Overlay's", async () => {
      await mount({ layout: "workspace" })
      await open()

      await switchLayout("Overlay")
      expect(preview()).toBeNull()
      expect(sidebar()).not.toBeNull()

      await switchLayout("Workspace")
      expect(preview()).not.toBeNull()
    })

    it("switches to the Toolbar, and back from its overflow menu, keeping the Theme, history and the panel opened there", async () => {
      await mount({ layout: "workspace" })
      await open()
      await click(query('[data-testid="themer-preset-trigger"]'))
      await click(query('[data-testid="themer-preset-random"]'))
      const editedPrimary =
        document.documentElement.style.getPropertyValue("--primary")

      await switchLayout("Toolbar")
      expect(toolbar()).not.toBeNull()
      expect(
        query<HTMLButtonElement>(`${TOOLBAR} button[aria-label="Undo"]`)
          ?.disabled
      ).toBe(false)
      await click(query(`${TOOLBAR} button[aria-label="Type & Motion"]`))

      await click(query(`${TOOLBAR} [aria-label="More actions"]`))
      await click(
        [...document.querySelectorAll('[role="menuitem"]')].find((item) =>
          item.textContent?.startsWith("Themer layout")
        )
      )
      await click(
        [...document.querySelectorAll('[role="menuitemradio"]')].find(
          (item) => item.textContent?.trim() === "Overlay"
        )
      )

      expect(toolbar()).toBeNull()
      expect(sidebar()).not.toBeNull()
      expect(document.documentElement.style.getPropertyValue("--primary")).toBe(
        editedPrimary
      )
      expect(
        query('[role="tab"][aria-label="Type & Motion"]')?.getAttribute(
          "aria-selected"
        )
      ).toBe("true")
    })
  })
})
