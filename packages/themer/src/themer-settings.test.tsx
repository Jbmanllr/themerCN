// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "handleDisabledFileLoadingAsSuccess": true } }
// Settings dialog, entry points, and preferences through the public <Themer>.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PREFERENCES_VERSION } from "./config/constants"
import { useEditorStore } from "./stores/editor-store"
import { useThemerUIStore } from "./stores/themer-ui-store"
import { usePreferencesStore } from "./stores/preferences-store"
import { formatShortcut } from "./utils/shortcuts"
import { Themer, type ThemerProps } from "./index"

vi.mock("./generated/themer-css", () => ({
  THEMER_CSS: "@scope ([data-themer]) to ([data-themer-host]) {}",
}))

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let namespace = "settings-0"
let namespaceCount = 0

function setViewport(width: number) {
  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width, height: 900 })
}

async function mount(props: ThemerProps = {}) {
  const container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root?.render(<Themer storageNamespace={namespace} {...props} />)
  )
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

const query = <E extends Element = Element>(selector: string) =>
  document.querySelector<E>(selector)

const queryAll = <E extends Element = Element>(selector: string) => [
  ...document.querySelectorAll<E>(selector),
]

function settingsDialog() {
  return query<HTMLElement>('[data-testid="themer-settings-dialog"]')
}

function findMenuItem(label: string) {
  return queryAll<HTMLElement>('[role^="menuitem"]').find(
    (item) => item.textContent?.trim() === label
  )
}

function findTab(label: string) {
  return queryAll<HTMLElement>(
    '[data-testid="themer-settings-dialog"] [role="tab"]'
  ).find((tab) => tab.textContent?.trim() === label)
}

async function openTooltipFor(
  trigger: HTMLElement | null,
  expectedText: string
) {
  if (!trigger) throw new Error("missing tooltip trigger")
  await act(async () => {
    trigger.focus()
    trigger.dispatchEvent(new FocusEvent("focus"))
    trigger.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
  })
  await vi.waitFor(
    () =>
      expect(
        queryAll('[data-slot="tooltip-content"]').some((popup) =>
          popup.textContent?.includes(expectedText)
        )
      ).toBe(true),
    { timeout: 3000 }
  )
  return queryAll<HTMLElement>('[data-slot="tooltip-content"]').find((popup) =>
    popup.textContent?.includes(expectedText)
  )!
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = ""
  document.documentElement.removeAttribute("style")
  setViewport(1440)
  namespace = `settings-${++namespaceCount}`
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  document.body.innerHTML = ""
  localStorage.clear()
})

describe("Settings dialog shell and entry points (#189)", () => {
  it.each(["workspace", "overlay", "push"] as const)(
    "opens Settings from the ActionBar in expanded %s layout",
    async (layout) => {
      await mount({ layout })
      await open()

      const trigger = query<HTMLButtonElement>(
        '[data-testid="themer-settings-trigger"]'
      )
      expect(trigger?.getAttribute("aria-label")).toBe("Settings")

      await click(trigger)
      const dialog = settingsDialog()
      expect(dialog).not.toBeNull()
      expect(
        queryAll('[data-testid="themer-settings-dialog"] [role="tab"]').map(
          (tab) => tab.textContent?.trim()
        )
      ).toEqual([
        "Layout & Display",
        "Floating Button",
        "Editor & Export",
        "Shortcuts & Reset",
      ])
    }
  )

  it.each(["overlay", "push"] as const)(
    "opens Settings from the overflow menu in collapsed %s rail",
    async (layout) => {
      localStorage.setItem(
        `${namespace}:preferences`,
        JSON.stringify({
          state: { sidebarCollapsed: true },
          version: PREFERENCES_VERSION,
        })
      )
      await mount({ layout })
      await open()

      await click(
        query('[data-testid="themer-ui"] button[aria-label="More actions"]')
      )
      await click(findMenuItem("Settings"))
      expect(settingsDialog()).not.toBeNull()
    }
  )

  it("opens Settings from the overflow menu in Toolbar layout", async () => {
    await mount({ layout: "toolbar" })
    await open()

    await click(
      query(
        '[role="region"][aria-label="Themer toolbar"] button[aria-label="More actions"]'
      )
    )
    await click(findMenuItem("Settings"))
    expect(settingsDialog()).not.toBeNull()
  })

  it("opens Settings from the MobileDrawer header button", async () => {
    setViewport(390)
    await mount()
    await open()

    const trigger = query<HTMLButtonElement>(
      '[data-slot="drawer-header"] [data-testid="themer-settings-trigger"]'
    )
    expect(trigger?.getAttribute("aria-label")).toBe("Settings")
    await click(trigger)
    expect(settingsDialog()).not.toBeNull()
  })

  it("keeps Settings open (and preserves active tab) across layout switches, sidebar collapse, and mobile drawer transitions", async () => {
    await mount({ layout: "overlay" })
    await open()
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Editor & Export"))
    expect(findTab("Editor & Export")?.getAttribute("aria-selected")).toBe(
      "true"
    )

    // Switch layout from Settings (or store) and collapse sidebar.
    await act(async () => useThemerUIStore.getState().setThemerLayout("push"))
    await act(async () =>
      usePreferencesStore.getState().setSidebarCollapsed(true)
    )
    expect(settingsDialog()).not.toBeNull()
    expect(findTab("Editor & Export")?.getAttribute("aria-selected")).toBe(
      "true"
    )

    // Narrow into mobile drawer.
    await act(async () => setViewport(390))
    expect(query('[data-slot="drawer-content"]')).not.toBeNull()
    expect(settingsDialog()).not.toBeNull()
    expect(findTab("Editor & Export")?.getAttribute("aria-selected")).toBe(
      "true"
    )
  })

  it("edits centralized existing preferences immediately from Settings", async () => {
    await mount({ layout: "workspace" })
    await open()
    await click(query('[data-testid="themer-settings-trigger"]'))

    // Layout & Display: layout and themeOverrideEnabled
    await click(query('[data-testid="themer-settings-layout-option-overlay"]'))
    expect(usePreferencesStore.getState().layout).toBe("overlay")

    await click(query('[data-testid="themer-settings-override-switch"]'))
    expect(usePreferencesStore.getState().themeOverrideEnabled).toBe(false)

    // Editor & Export: colorFormat, packageManager, contrast warnings, transitions
    await click(findTab("Editor & Export"))

    expect(query('[data-testid="themer-settings-tailwind-3"]')).toBeNull()
    expect(
      query('[data-testid="themer-settings-sidebar-sync-switch"]')
    ).toBeNull()
    expect(
      query('[data-testid="themer-settings-color-format-oklch"]')
    ).not.toBeNull()

    await click(query('[data-testid="themer-settings-color-format-hex"]'))
    expect(usePreferencesStore.getState().colorFormat).toBe("hex")

    await click(query('[data-testid="themer-settings-color-format-hsl"]'))
    expect(usePreferencesStore.getState().colorFormat).toBe("hsl")

    await click(query('[data-testid="themer-settings-color-format-oklch"]'))
    expect(usePreferencesStore.getState().colorFormat).toBe("oklch")

    await click(query('[data-testid="themer-settings-package-manager-bun"]'))
    expect(usePreferencesStore.getState().packageManager).toBe("bun")

    await click(
      query('[data-testid="themer-settings-contrast-warnings-switch"]')
    )
    expect(usePreferencesStore.getState().showContrastWarnings).toBe(false)

    await click(
      query('[data-testid="themer-settings-theme-transitions-switch"]')
    )
    expect(usePreferencesStore.getState().themeTransitions).toBe(false)
  })
})

describe("Mobile drawer breakpoint and compact narrow Toolbar (#190)", () => {
  it("defaults to md (768px): desktop at 768px and mobile drawer at 767px", async () => {
    setViewport(768)
    await mount({ layout: "toolbar" })
    await open()
    expect(query('[role="region"][aria-label="Themer toolbar"]')).not.toBeNull()
    expect(query('[data-slot="drawer-content"]')).toBeNull()

    await act(async () => setViewport(767))
    expect(query('[data-slot="drawer-content"]')).not.toBeNull()
    expect(query('[role="region"][aria-label="Themer toolbar"]')).toBeNull()
  })

  it("follows Host mobileBreakpoint prop until user overrides, and falls back to md on invalid values", async () => {
    setViewport(1000)
    await mount({ layout: "overlay", mobileBreakpoint: "lg" })
    await open()
    expect(query('[data-slot="drawer-content"]')).not.toBeNull()

    // User override wins over Host prop.
    await act(async () =>
      usePreferencesStore.getState().setMobileBreakpoint("md")
    )
    expect(query('[data-slot="drawer-content"]')).toBeNull()
    expect(
      query('[data-testid="themer-ui"] [data-slot="sidebar"]')
    ).not.toBeNull()

    // Invalid runtime Host prop falls back to md (768px).
    await act(async () => root?.unmount())
    usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
    setViewport(800)
    await mount({
      layout: "toolbar",
      mobileBreakpoint: "bogus" as unknown as ThemerProps["mobileBreakpoint"],
    })
    await open()
    expect(query('[role="region"][aria-label="Themer toolbar"]')).not.toBeNull()
  })

  it("allows Toolbar below 768px with compact bar when set to sm or never, and clamps sidebar layouts to 768px with an inline Settings explanation", async () => {
    setViewport(640)
    await mount({ layout: "toolbar", mobileBreakpoint: "sm" })
    await open()

    const bar = query<HTMLElement>(
      '[role="region"][aria-label="Themer toolbar"]'
    )
    expect(bar).not.toBeNull()

    await click(bar?.querySelector('button[aria-label="Colors"]'))
    expect(
      query<HTMLElement>('[data-testid="themer-toolbar-panel-colors"]')
    ).not.toBeNull()

    await click(bar?.querySelector('button[aria-label="More actions"]'))
    await click(findMenuItem("Settings"))
    expect(settingsDialog()).not.toBeNull()
    expect(
      query('[data-testid="themer-settings-sidebar-floor-notice"]')
    ).toBeNull()

    await click(query('[data-testid="themer-settings-layout-option-overlay"]'))
    // Contextual 768px floor kicks in: drawer opens, Settings stays open, notice explains floor.
    expect(query('[data-slot="drawer-content"]')).not.toBeNull()
    expect(settingsDialog()).not.toBeNull()
    expect(
      query('[data-testid="themer-settings-sidebar-floor-notice"]')
    ).not.toBeNull()
  })

  it("changes mobileBreakpoint live from Settings while keeping Settings open across desktop/mobile switch", async () => {
    setViewport(900)
    await mount({ layout: "overlay" })
    await open()
    await click(query('[data-testid="themer-settings-trigger"]'))

    // Switch mobileBreakpoint to lg (1024px) via Settings control -> transitions into mobile drawer.
    await click(
      query('[data-testid="themer-settings-mobile-breakpoint-select"]')
    )
    await click(query('[data-testid="themer-settings-mobile-breakpoint-lg"]'))
    expect(usePreferencesStore.getState().mobileBreakpoint).toBe("lg")
    expect(query('[data-slot="drawer-content"]')).not.toBeNull()
    expect(settingsDialog()).not.toBeNull()
  })
})

describe("Floating trigger visibility and corner placement (#191)", () => {
  it("defaults to all six breakpoint slices and bottom-right corner", async () => {
    await mount()
    const trigger = query<HTMLElement>('[data-testid="themer-trigger"]')
    expect(trigger).not.toBeNull()
    expect(trigger?.className).toContain("inline-flex")
    expect(trigger?.className).not.toContain("hidden")
    expect(trigger?.getAttribute("data-corner")).toBe("bottom-right")
  })

  it("distinguishes showTrigger={false} hard lock from triggerBreakpoints={[]} soft default", async () => {
    // Hard lock: trigger never renders and Settings shows Host-disabled notice.
    await mount({ showTrigger: false })
    expect(query('[data-testid="themer-trigger"]')).toBeNull()

    await act(async () => useThemerUIStore.getState().open())
    await act(async () => useThemerUIStore.getState().openDialog("settings"))
    await click(findTab("Floating Button"))
    const notice = query(
      '[data-testid="themer-settings-trigger-host-disabled"]'
    )
    expect(notice).not.toBeNull()
    expect(notice?.textContent).toContain("showTrigger={false}")
    expect(query('[data-testid="themer-settings-trigger-bp-xs"]')).toBeNull()

    // Even if user preferences had breakpoints stored, showTrigger={false} still suppresses trigger.
    await act(async () => {
      usePreferencesStore.getState().setTriggerBreakpoints(["xs", "md"])
      useThemerUIStore.getState().close()
    })
    expect(query('[data-testid="themer-trigger"]')).toBeNull()

    // Soft default: triggerBreakpoints={[]} hides trigger initially, but user can enable it in Settings.
    await act(async () => root?.unmount())
    namespace = `settings-${++namespaceCount}`
    usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
    await mount({ triggerBreakpoints: [] })
    expect(query('[data-testid="themer-trigger"]')).toBeNull()

    await act(async () => {
      useThemerUIStore.getState().open()
      useThemerUIStore.getState().openDialog("settings")
    })
    await click(findTab("Floating Button"))
    expect(
      query('[data-testid="themer-settings-trigger-host-disabled"]')
    ).toBeNull()
    await click(query('[data-testid="themer-settings-trigger-preset-all"]'))
    await act(async () => useThemerUIStore.getState().close())
    expect(query('[data-testid="themer-trigger"]')).not.toBeNull()
  })

  it("toggles breakpoint slices, applies quick presets, highlights active viewport slice, and switches all four corners", async () => {
    setViewport(800) // md slice (768-1023px)
    await mount({
      layout: "overlay",
      triggerBreakpoints: ["md", "lg"],
      triggerCorner: "top-left",
    })

    // Host defaults apply initially.
    let trigger = query<HTMLElement>('[data-testid="themer-trigger"]')
    expect(trigger?.getAttribute("data-corner")).toBe("top-left")
    expect(trigger?.className).toContain("hidden")
    expect(trigger?.className).toContain("md:inline-flex")
    expect(trigger?.className).toContain("xl:hidden")

    await open()
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Floating Button"))

    // Active viewport slice (md at 800px) is highlighted.
    expect(
      query('[data-testid="themer-settings-trigger-bp-md"]')?.getAttribute(
        "data-current-viewport"
      )
    ).toBe("true")
    expect(
      query('[data-testid="themer-settings-trigger-bp-xs"]')?.getAttribute(
        "data-current-viewport"
      )
    ).toBeNull()

    // Toggle individual slices: add xs, remove md -> ["xs", "lg"].
    await click(query('[data-testid="themer-settings-trigger-bp-xs"]'))
    await click(query('[data-testid="themer-settings-trigger-bp-md"]'))
    expect(usePreferencesStore.getState().triggerBreakpoints).toEqual([
      "xs",
      "lg",
    ])

    // Quick preset: Desktop (>= lg) -> ["lg", "xl", "2xl"].
    await click(query('[data-testid="themer-settings-trigger-preset-desktop"]'))
    expect(usePreferencesStore.getState().triggerBreakpoints).toEqual([
      "lg",
      "xl",
      "2xl",
    ])

    // Visual 2x2 corner picker: top-right, bottom-left, bottom-right, top-left.
    for (const corner of [
      "top-right",
      "bottom-left",
      "bottom-right",
      "top-left",
    ] as const) {
      await click(
        query(`[data-testid="themer-settings-trigger-corner-${corner}"]`)
      )
      expect(usePreferencesStore.getState().triggerCorner).toBe(corner)
      await act(async () => useThemerUIStore.getState().close())
      trigger = query<HTMLElement>('[data-testid="themer-trigger"]')
      expect(trigger?.getAttribute("data-corner")).toBe(corner)
      await act(async () => {
        useThemerUIStore.getState().open()
        useThemerUIStore.getState().openDialog("settings")
      })
      await click(findTab("Floating Button"))
    }
  })
})

describe("Sidebar docking and Toolbar anchoring (#192)", () => {
  it("docks Workspace sidebar right after main preview pane with side=right and follows Host/user precedence", async () => {
    await mount({ layout: "workspace", sidebarSide: "right" })
    await open()

    const provider = query('[data-slot="sidebar-wrapper"]')
    const children = [...(provider?.children ?? [])]
    const insetIndex = children.findIndex((el) =>
      el.matches("[data-themer-workspace-main]")
    )
    const sidebarIndex = children.findIndex((el) =>
      el.matches('[data-slot="sidebar"]')
    )
    expect(insetIndex).toBeGreaterThanOrEqual(0)
    expect(sidebarIndex).toBeGreaterThan(insetIndex)
    expect(children[sidebarIndex]?.getAttribute("data-side")).toBe("right")

    // Switch back to Left in Settings -> user override wins over Host prop.
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(query('[data-testid="themer-settings-sidebar-side-left"]'))
    expect(usePreferencesStore.getState().sidebarSide).toBe("left")

    const nextChildren = [
      ...(query('[data-slot="sidebar-wrapper"]')?.children ?? []),
    ]
    expect(
      nextChildren.findIndex((el) => el.matches('[data-slot="sidebar"]'))
    ).toBeLessThan(
      nextChildren.findIndex((el) => el.matches("[data-themer-workspace-main]"))
    )
  })

  it("anchors Overlay right-0 and flips collapsed rail popups and menu to side=left", async () => {
    localStorage.setItem(
      `${namespace}:preferences`,
      JSON.stringify({
        state: { sidebarCollapsed: true },
        version: PREFERENCES_VERSION,
      })
    )
    await mount({ layout: "overlay", sidebarSide: "right" })
    await open()

    const ui = query<HTMLElement>('[data-testid="themer-ui"]')
    expect(ui?.getAttribute("data-sidebar-side")).toBe("right")
    expect(query('[data-slot="sidebar"]')?.getAttribute("data-side")).toBe(
      "right"
    )

    // Collapsed rail panel popover opens on left side.
    await click(query('[data-slot="sidebar"] button[aria-label="Colors"]'))
    const panelPopover = query('[data-testid="themer-rail-panel-colors"]')
    expect(panelPopover?.getAttribute("data-side")).toBe("left")

    // Collapsed rail overflow menu opens on left side.
    await click(
      query('[data-testid="themer-ui"] button[aria-label="More actions"]')
    )
    const menuContent = query('[data-slot="dropdown-menu-content"]')
    expect(menuContent?.getAttribute("data-side")).toBe("left")

    // PageInspectorToggle tooltip also flips to left side on right-docked rail.
    const inspectorTooltip = await openTooltipFor(
      query<HTMLElement>('[data-testid="themer-page-inspector-toggle"]'),
      "Inspector"
    )
    expect(inspectorTooltip.getAttribute("data-side")).toBe("left")
  })

  it("applies physical margin-right and --themer-inset-right for right-docked Push and restores Host inline styles cleanly", async () => {
    document.documentElement.style.setProperty(
      "margin-right",
      "12px",
      "important"
    )
    document.documentElement.style.setProperty(
      "margin-left",
      "6px",
      "important"
    )

    await mount({ layout: "push", sidebarSide: "right" })
    await open()

    expect(
      document.documentElement.style.getPropertyValue("margin-right")
    ).toBe("20rem")
    expect(
      document.documentElement.style.getPropertyValue("--themer-inset-right")
    ).toBe("20rem")
    expect(document.documentElement.style.getPropertyValue("margin-left")).toBe(
      "6px"
    )
    expect(
      document.documentElement.style.getPropertyValue("--themer-inset-left")
    ).toBe("")

    // Toggle to Left via Settings -> restores margin-right & removes --themer-inset-right, applies margin-left & --themer-inset-left.
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(query('[data-testid="themer-settings-sidebar-side-left"]'))

    expect(
      document.documentElement.style.getPropertyValue("margin-right")
    ).toBe("12px")
    expect(
      document.documentElement.style.getPropertyPriority("margin-right")
    ).toBe("important")
    expect(
      document.documentElement.style.getPropertyValue("--themer-inset-right")
    ).toBe("")
    expect(document.documentElement.style.getPropertyValue("margin-left")).toBe(
      "20rem"
    )
    expect(
      document.documentElement.style.getPropertyValue("--themer-inset-left")
    ).toBe("20rem")

    // Close Themer -> restores margin-left priority and removes --themer-inset-left.
    await act(async () => useThemerUIStore.getState().close())
    expect(document.documentElement.style.getPropertyValue("margin-left")).toBe(
      "6px"
    )
    expect(
      document.documentElement.style.getPropertyPriority("margin-left")
    ).toBe("important")
    expect(
      document.documentElement.style.getPropertyValue("--themer-inset-left")
    ).toBe("")
  })

  it("anchors Toolbar at bottom and opens panel popovers, Preset picker, and overflow menu upward (side=top)", async () => {
    await mount({ layout: "toolbar", toolbarPosition: "bottom" })
    await open()

    const ui = query<HTMLElement>('[data-testid="themer-ui"]')
    const bar = query<HTMLElement>(
      '[role="region"][aria-label="Themer toolbar"]'
    )
    expect(ui?.getAttribute("data-toolbar-position")).toBe("bottom")

    // Panel popover opens upward.
    await click(bar?.querySelector('button[aria-label="Colors"]'))
    expect(
      query('[data-testid="themer-toolbar-panel-colors"]')?.getAttribute(
        "data-side"
      )
    ).toBe("top")

    // Preset picker opens upward.
    await click(bar?.querySelector('[data-testid="themer-preset-trigger"]'))
    expect(
      query('[data-slot="popover-content"]')?.getAttribute("data-side")
    ).toBe("top")

    // More actions menu opens upward.
    await click(bar?.querySelector('button[aria-label="More actions"]'))
    expect(
      query('[data-slot="dropdown-menu-content"]')?.getAttribute("data-side")
    ).toBe("top")

    // Switch back to Top via Settings.
    await click(findMenuItem("Settings"))
    await click(query('[data-testid="themer-settings-toolbar-position-top"]'))
    expect(usePreferencesStore.getState().toolbarPosition).toBe("top")
    expect(
      query<HTMLElement>('[data-testid="themer-ui"]')?.getAttribute(
        "data-toolbar-position"
      )
    ).toBe("top")
  })
})

describe("Mobile drawer modal mode and reopen-on-reload (#193)", () => {
  afterEach(() => {
    delete (window as unknown as { lenis?: unknown }).lenis
    document.body.style.overflow = ""
  })

  it("defaults mobile drawer to non-modal (no overlay, no body scroll lock, no Lenis pause) and engages them when switched to modal", async () => {
    const lenis = { stop: vi.fn(), start: vi.fn() }
    ;(window as unknown as { lenis?: typeof lenis }).lenis = lenis
    document.body.style.overflow = "auto"
    setViewport(390)

    await mount()
    await open()

    expect(query('[data-slot="drawer-overlay"]')).toBeNull()
    expect(
      query('[data-slot="drawer-viewport"]')?.getAttribute("data-modal")
    ).toBe("false")
    expect(document.body.style.overflow).toBe("auto")
    expect(lenis.stop).not.toHaveBeenCalled()

    // Switch to Modal in Settings -> body scroll locks & Lenis pauses immediately,
    // and closing Settings activates the drawer's modal overlay without marking Settings inert.
    await click(
      query(
        '[data-slot="drawer-header"] [data-testid="themer-settings-trigger"]'
      )
    )
    await click(query('[data-testid="themer-settings-drawer-mode-modal"]'))
    expect(usePreferencesStore.getState().mobileDrawerModal).toBe(true)
    expect(document.body.style.overflow).toBe("hidden")
    expect(lenis.stop).toHaveBeenCalledTimes(1)

    await act(async () => useThemerUIStore.getState().closeDialog())
    expect(query('[data-slot="drawer-overlay"]')).not.toBeNull()
    expect(
      query('[data-slot="drawer-viewport"]')?.getAttribute("data-modal")
    ).toBe("true")

    // Switch back to Non-modal -> overlay disappears, original overflow restored, Lenis resumes.
    await click(
      query(
        '[data-slot="drawer-header"] [data-testid="themer-settings-trigger"]'
      )
    )
    await click(query('[data-testid="themer-settings-drawer-mode-non-modal"]'))
    expect(usePreferencesStore.getState().mobileDrawerModal).toBe(false)
    expect(query('[data-slot="drawer-overlay"]')).toBeNull()
    expect(document.body.style.overflow).toBe("auto")
    expect(lenis.start).toHaveBeenCalledTimes(1)
  })

  it("reopens on reload and namespace switch only when reopenOnLoad && lastOpen are true", async () => {
    const nsEnabled = `reopen-on-${++namespaceCount}`
    const nsDisabled = `reopen-off-${++namespaceCount}`
    namespace = nsEnabled

    await mount()
    await open()
    await click(
      query(
        '[role="region"][aria-label="Themer toolbar"] button[aria-label="More actions"]'
      )
    )
    await click(findMenuItem("Settings"))
    await click(query('[data-testid="themer-settings-reopen-on-load-switch"]'))

    expect(usePreferencesStore.getState().reopenOnLoad).toBe(true)
    expect(usePreferencesStore.getState().lastOpen).toBe(true)

    // Simulate reload: unmount, reset transient UI store, mount on another namespace then switch back.
    await act(async () => root?.unmount())
    root = null
    document.body.innerHTML = ""
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)

    // Disabled namespace starts closed.
    namespace = nsDisabled
    await mount()
    expect(useThemerUIStore.getState().isOpen).toBe(false)

    // Switching into the enabled namespace reopens automatically inside hydration.
    await act(async () => root?.render(<Themer storageNamespace={nsEnabled} />))
    expect(useThemerUIStore.getState().isOpen).toBe(true)

    // Closing updates lastOpen=false so a subsequent reload starts closed.
    await act(async () => useThemerUIStore.getState().close())
    expect(usePreferencesStore.getState().lastOpen).toBe(false)

    await act(async () => root?.unmount())
    root = null
    document.body.innerHTML = ""
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
    await mount()
    // Re-switch into nsEnabled (now lastOpen=false) -> stays closed.
    await act(async () => root?.render(<Themer storageNamespace={nsEnabled} />))
    expect(useThemerUIStore.getState().isOpen).toBe(false)
  })
})

describe("Guardrails status pill, OS simulator chip, theme transitions, and undo tuning (#194 / #234)", () => {
  it("shows debounced Guardrails status pill with failing count badge, dismissible Sim chip, and hides live badge when showContrastWarnings is off", async () => {
    vi.useFakeTimers()
    try {
      await mount({ layout: "overlay", defaultPreset: "clean" })
      await open()

      // Flagship Clean preset has 0 blocking Guardrails issues.
      await act(async () => {
        vi.advanceTimersByTime(300)
      })
      const pill = query('[data-testid="themer-guardrails-pill"]')
      expect(pill).not.toBeNull()
      expect(pill?.textContent).toContain("W ")
      expect(query('[data-testid="themer-contrast-warning-badge"]')).toBeNull()

      // Toggling an OS A11y simulator renders the dismissible Sim: 1 chip; clicking resets it.
      await act(async () => {
        useThemerUIStore.getState().toggleA11ySimulator("forcedColors")
      })
      const simChip = query('[data-testid="themer-sim-active-chip"]')
      expect(simChip).not.toBeNull()
      expect(simChip?.textContent).toContain("Sim: 1")
      await click(simChip)
      expect(query('[data-testid="themer-sim-active-chip"]')).toBeNull()
      expect(useThemerUIStore.getState().a11ySimulators.forcedColors).toBe(
        false
      )

      // Create a failing contrast pair (white text on white background for primary).
      await act(async () => {
        useEditorStore.getState().updateColor("primary", "#ffffff")
        useEditorStore.getState().updateColor("primary-foreground", "#ffffff")
      })

      // Not computed synchronously — appears after debounce window.
      await act(async () => {
        vi.advanceTimersByTime(300)
      })
      const badge = query('[data-testid="themer-contrast-warning-badge"]')
      expect(badge).not.toBeNull()
      expect(Number(badge?.textContent?.trim())).toBeGreaterThanOrEqual(1)
      // Guardrails pill uses sr-only prefix + visible text (no mismatching aria-label) for WCAG 2.5.3.
      expect(pill?.getAttribute("aria-label")).toBeNull()

      // Turn showContrastWarnings off via Settings -> live badge hides immediately.
      await click(query('[data-testid="themer-settings-trigger"]'))
      await click(findTab("Editor & Export"))
      await click(
        query('[data-testid="themer-settings-contrast-warnings-switch"]')
      )
      expect(usePreferencesStore.getState().showContrastWarnings).toBe(false)
      expect(query('[data-testid="themer-contrast-warning-badge"]')).toBeNull()

      // Fix the failing pair while warnings are off, then re-enable:
      // must NOT flash the stale count before the debounce timer runs.
      await act(async () => {
        useEditorStore.getState().resetToCurrentPreset()
      })
      await click(
        query('[data-testid="themer-settings-contrast-warnings-switch"]')
      )
      expect(usePreferencesStore.getState().showContrastWarnings).toBe(true)
      expect(query('[data-testid="themer-contrast-warning-badge"]')).toBeNull()

      // Create a failing pair again and switch to Toolbar: opening the overflow
      // menu shows the badge immediately without a 200 ms blank flash.
      await act(async () => {
        useThemerUIStore.getState().closeDialog()
        useThemerUIStore.getState().setThemerLayout("toolbar")
        useEditorStore.getState().updateColor("primary", "#ffffff")
        useEditorStore.getState().updateColor("primary-foreground", "#ffffff")
      })
      await click(
        query(
          '[role="region"][aria-label="Themer toolbar"] button[aria-label="More actions"]'
        )
      )
      const menuBadge = query(
        '[role="menu"] [data-testid="themer-contrast-warning-badge"]'
      )
      expect(menuBadge).not.toBeNull()
      expect(Number(menuBadge?.textContent?.trim())).toBeGreaterThanOrEqual(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("suppresses document.startViewTransition when themeTransitions is toggled off in Settings", async () => {
    const startViewTransition = vi.fn((cb: () => void) => {
      cb()
      return { finished: Promise.resolve() }
    })
    const doc = document as unknown as {
      startViewTransition?: typeof startViewTransition
    }
    const previous = doc.startViewTransition
    doc.startViewTransition = startViewTransition

    try {
      await mount({ layout: "overlay" })
      await open()

      // Enabled by default -> calls startViewTransition.
      await click(query('[data-testid="themer-mode-toggle"]'))
      expect(startViewTransition).toHaveBeenCalledTimes(1)

      // Turn themeTransitions off in Settings -> commits synchronously without startViewTransition.
      await click(query('[data-testid="themer-settings-trigger"]'))
      await click(findTab("Editor & Export"))
      await click(
        query('[data-testid="themer-settings-theme-transitions-switch"]')
      )
      expect(usePreferencesStore.getState().themeTransitions).toBe(false)

      await click(query('[data-testid="themer-mode-toggle"]'))
      expect(startViewTransition).toHaveBeenCalledTimes(1)
      expect(document.documentElement.classList.contains("dark")).toBe(false)
    } finally {
      doc.startViewTransition = previous
    }
  })

  it("exposes historyLimit and historyDebounceMs in Settings -> Editor & Export", async () => {
    await mount({ layout: "overlay" })
    await open()
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Editor & Export"))

    await click(query('[data-testid="themer-settings-history-limit-select"]'))
    await click(query('[data-testid="themer-settings-history-limit-10"]'))
    expect(usePreferencesStore.getState().historyLimit).toBe(10)

    await click(
      query('[data-testid="themer-settings-history-debounce-select"]')
    )
    await click(query('[data-testid="themer-settings-history-debounce-0"]'))
    expect(usePreferencesStore.getState().historyDebounceMs).toBe(0)
  })
})

describe("Keyboard shortcuts, anti-lockout warning, and two-level Reset (#195)", () => {
  it("disables toggle, undo, redo, and inspector shortcuts when shortcutsEnabled is false", async () => {
    await mount({ layout: "overlay" })
    await open()
    await act(async () => {
      usePreferencesStore.getState().setHistoryDebounceMs(0)
      useEditorStore.getState().updateColor("primary", "#112233")
      useEditorStore.getState().updateColor("primary", "#445566")
      // Undo once so both history (canUndo) and future (canRedo) are non-empty.
      useEditorStore.getState().undo()
    })
    expect(useEditorStore.getState().history.length).toBeGreaterThan(0)
    expect(useEditorStore.getState().future.length).toBeGreaterThan(0)

    // Turn global shortcuts off via Settings.
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Shortcuts & Reset"))
    await click(
      query('[data-testid="themer-settings-shortcuts-enabled-switch"]')
    )
    expect(usePreferencesStore.getState().shortcutsEnabled).toBe(false)

    // Close Settings dialog so window keydown targets document.body.
    await act(async () => useThemerUIStore.getState().closeDialog())

    // Toggle shortcut does not close Themer.
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "e",
          ctrlKey: true,
          shiftKey: true,
          bubbles: true,
        })
      )
    })
    expect(useThemerUIStore.getState().isOpen).toBe(true)

    // Undo shortcut does not undo.
    const primaryBefore =
      useEditorStore.getState().themeState.color.light.primary
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true })
      )
    })
    expect(useEditorStore.getState().themeState.color.light.primary).toBe(
      primaryBefore
    )

    // Redo shortcut does not redo.
    const futureBeforeRedo = useEditorStore.getState().future.length
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "z",
          ctrlKey: true,
          shiftKey: true,
          bubbles: true,
        })
      )
    })
    expect(useEditorStore.getState().themeState.color.light.primary).toBe(
      primaryBefore
    )
    expect(useEditorStore.getState().future).toHaveLength(futureBeforeRedo)

    // Inspector shortcut does not turn on inspector.
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "i", ctrlKey: true, bubbles: true })
      )
    })
    expect(useThemerUIStore.getState().inspectorLayout).toBeNull()
  })

  it("records a custom toggle shortcut (rejects bare keys, Escape cancels without closing Settings, Reset restores Host default) and fires it", async () => {
    await mount({ layout: "overlay", shortcut: "ctrl+shift+y" })
    await open()
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Shortcuts & Reset"))

    // Start recording.
    await click(query('[data-testid="themer-settings-shortcut-record"]'))
    const input = query<HTMLInputElement>(
      '[data-testid="themer-settings-shortcut-input"]'
    )
    expect(input).not.toBeNull()

    // Bare key without modifier is rejected with an inline error.
    await act(async () => {
      input?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          bubbles: true,
          cancelable: true,
        })
      )
    })
    expect(
      query('[data-testid="themer-settings-shortcut-error"]')
    ).not.toBeNull()
    expect(usePreferencesStore.getState().toggleShortcut).toBeNull()

    // Built-in action shortcut (Ctrl+Z for Undo) is rejected with a conflict error (A-F18).
    await act(async () => {
      input?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "z",
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        })
      )
    })
    const conflictError = query(
      '[data-testid="themer-settings-shortcut-error"]'
    )
    expect(conflictError).not.toBeNull()
    expect(conflictError?.textContent?.toLowerCase()).toContain("undo")
    expect(usePreferencesStore.getState().toggleShortcut).toBeNull()

    // Escape cancels recording without closing SettingsDialog.
    await act(async () => {
      input?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        })
      )
    })
    expect(query('[data-testid="themer-settings-shortcut-input"]')).toBeNull()
    expect(settingsDialog()).not.toBeNull()

    // Record a valid shortcut: alt+shift+k.
    await click(query('[data-testid="themer-settings-shortcut-record"]'))
    const recorder = query<HTMLInputElement>(
      '[data-testid="themer-settings-shortcut-input"]'
    )
    await act(async () => {
      recorder?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          altKey: true,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        })
      )
    })
    expect(usePreferencesStore.getState().toggleShortcut).toBe("alt+shift+k")

    // Pressing alt+shift+k toggles the Themer closed and open, and
    // ThemerTrigger's tooltip reflects the custom toggle shortcut.
    await act(async () => useThemerUIStore.getState().closeDialog())
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          altKey: true,
          shiftKey: true,
          bubbles: true,
        })
      )
    })
    expect(useThemerUIStore.getState().isOpen).toBe(false)

    const triggerTooltip = await openTooltipFor(
      query<HTMLElement>('[data-testid="themer-trigger"]'),
      "Open Themer"
    )
    expect(triggerTooltip.textContent).toContain(formatShortcut("alt+shift+k"))

    // Disabling shortcuts omits the shortcut keycap from ThemerTrigger's tooltip.
    await act(async () =>
      usePreferencesStore.getState().setShortcutsEnabled(false)
    )
    expect(triggerTooltip.querySelector("kbd")).toBeNull()
    await act(async () =>
      usePreferencesStore.getState().setShortcutsEnabled(true)
    )

    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          altKey: true,
          shiftKey: true,
          bubbles: true,
        })
      )
    })
    expect(useThemerUIStore.getState().isOpen).toBe(true)

    // Reset back to Host default clears toggleShortcut to null.
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Shortcuts & Reset"))
    await click(query('[data-testid="themer-settings-shortcut-reset"]'))
    expect(usePreferencesStore.getState().toggleShortcut).toBeNull()
  })

  it("shows a non-blocking anti-lockout warning when trigger is hidden at current viewport and shortcuts are off", async () => {
    setViewport(1024) // lg slice
    await mount({ layout: "overlay", triggerBreakpoints: ["xs", "sm"] })
    await open()
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Shortcuts & Reset"))

    // Shortcuts still on -> no lockout warning.
    expect(query('[data-testid="themer-settings-lockout-warning"]')).toBeNull()

    // Turn shortcuts off -> trigger is hidden at lg and shortcuts are off -> warning appears!
    await click(
      query('[data-testid="themer-settings-shortcuts-enabled-switch"]')
    )
    expect(
      query('[data-testid="themer-settings-lockout-warning"]')
    ).not.toBeNull()

    // Re-enable trigger on lg -> warning disappears.
    await act(async () =>
      usePreferencesStore.getState().setTriggerBreakpoints(["lg"])
    )
    expect(query('[data-testid="themer-settings-lockout-warning"]')).toBeNull()

    // Also warns when the Host hard-locks showTrigger={false} and shortcuts are disabled.
    await act(async () => root?.unmount())
    root = null
    document.body.innerHTML = ""
    namespace = `settings-${++namespaceCount}`
    usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)

    await mount({ layout: "overlay", showTrigger: false })
    await act(async () => {
      useThemerUIStore.getState().open()
      useThemerUIStore.getState().openDialog("settings")
    })
    await click(findTab("Shortcuts & Reset"))
    expect(query('[data-testid="themer-settings-lockout-warning"]')).toBeNull()

    await click(
      query('[data-testid="themer-settings-shortcuts-enabled-switch"]')
    )
    expect(
      query('[data-testid="themer-settings-lockout-warning"]')
    ).not.toBeNull()
  })

  it("resets only settings back to Host defaults without altering the Theme or undo history", async () => {
    await mount({ layout: "overlay", sidebarSide: "left" })
    await open()
    await act(async () => {
      usePreferencesStore.getState().setSidebarSide("right")
      useEditorStore.getState().setHistoryLimit(50)
      usePreferencesStore.getState().setHistoryDebounceMs(0)
      for (let i = 0; i < 35; i++) {
        useEditorStore
          .getState()
          .updateColor("primary", `#ab00${String(i).padStart(2, "0")}`)
      }
    })
    expect(useEditorStore.getState().history).toHaveLength(35)

    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Shortcuts & Reset"))
    await click(query('[data-testid="themer-settings-reset-preferences"]'))

    // Preferences reset back to initial defaults (null follows Host prop).
    expect(usePreferencesStore.getState().sidebarSide).toBeNull()
    expect(usePreferencesStore.getState().historyLimit).toBe(30)
    // Edited Theme and all 35 in-memory undo entries (> default 30) are untouched.
    expect(useEditorStore.getState().themeState.color.light.primary).toBe(
      "#ab0034"
    )
    expect(useEditorStore.getState().history).toHaveLength(35)
  })

  it("resets all Themer data after confirmation, removing storage keys and skipping color-mode when Host-controlled", async () => {
    // 1. Uncontrolled colour mode: removes editor, preferences, AND color-mode.
    await mount({ defaultPreset: "violet-bloom", layout: "overlay" })
    await open()
    await act(async () => {
      useEditorStore.getState().updateColor("primary", "#123456")
      usePreferencesStore.getState().setSidebarSide("right")
    })
    expect(localStorage.getItem(`${namespace}:editor`)).not.toBeNull()
    expect(localStorage.getItem(`${namespace}:preferences`)).not.toBeNull()
    expect(localStorage.getItem(`${namespace}:color-mode`)).not.toBeNull()

    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Shortcuts & Reset"))
    await click(query('[data-testid="themer-settings-reset-all"]'))
    // Confirmation dialog appears; data is not wiped until confirmed.
    expect(
      query('[data-testid="themer-settings-reset-all-confirm"]')
    ).not.toBeNull()
    expect(useEditorStore.getState().themeState.color.light.primary).toBe(
      "#123456"
    )

    await click(query('[data-testid="themer-settings-reset-all-confirm"]'))
    expect(useEditorStore.getState().themeState.presetId).toBe("violet-bloom")
    expect(useEditorStore.getState().history).toEqual([])
    expect(useEditorStore.getState().future).toEqual([])
    expect(usePreferencesStore.getState().sidebarSide).toBeNull()
    expect(localStorage.getItem(`${namespace}:editor`)).toBeNull()
    expect(localStorage.getItem(`${namespace}:preferences`)).toBeNull()
    expect(localStorage.getItem(`${namespace}:color-mode`)).toBeNull()

    // 2. Controlled colour mode: does NOT remove or touch color-mode key.
    await act(async () => root?.unmount())
    root = null
    document.body.innerHTML = ""
    namespace = `settings-${++namespaceCount}`
    useEditorStore.setState(useEditorStore.getInitialState(), true)
    usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)

    await mount({
      layout: "overlay",
      colorMode: "light",
      onColorModeChange: () => {},
    })
    // Simulate an external entry under color-mode key after mount to verify full reset skips it.
    localStorage.setItem(`${namespace}:color-mode`, "sentinel")
    await open()
    await act(async () => {
      useEditorStore.getState().updateColor("primary", "#654321")
    })
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(findTab("Shortcuts & Reset"))
    await click(query('[data-testid="themer-settings-reset-all"]'))
    await click(query('[data-testid="themer-settings-reset-all-confirm"]'))

    expect(localStorage.getItem(`${namespace}:editor`)).toBeNull()
    expect(localStorage.getItem(`${namespace}:preferences`)).toBeNull()
    expect(localStorage.getItem(`${namespace}:color-mode`)).toBe("sentinel")
  })
})

describe("Themer UI theme option", () => {
  it("defaults to default neutral theme, follows Host prop precedence, switches live in Settings, and resets back to Host default", async () => {
    await mount({ layout: "overlay" })
    expect(query("[data-themer]")?.getAttribute("data-themer-theme")).toBe(
      "default"
    )
    expect(usePreferencesStore.getState().themerTheme).toBeNull()

    await open()
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(query('[data-testid="themer-settings-themer-theme-active"]'))

    expect(usePreferencesStore.getState().themerTheme).toBe("active")
    expect(query("[data-themer]")?.getAttribute("data-themer-theme")).toBe(
      "active"
    )

    // Switch back to default.
    await click(query('[data-testid="themer-settings-themer-theme-default"]'))
    expect(usePreferencesStore.getState().themerTheme).toBe("default")
    expect(query("[data-themer]")?.getAttribute("data-themer-theme")).toBe(
      "default"
    )

    // Unmount and mount with Host prop themerTheme="active" on a fresh namespace.
    await act(async () => root?.unmount())
    root = null
    document.body.innerHTML = ""
    namespace = `settings-${++namespaceCount}`
    usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)

    await mount({ layout: "overlay", themerTheme: "active" })
    expect(query("[data-themer]")?.getAttribute("data-themer-theme")).toBe(
      "active"
    )

    // User override wins over Host prop.
    await open()
    await click(query('[data-testid="themer-settings-trigger"]'))
    await click(query('[data-testid="themer-settings-themer-theme-default"]'))
    expect(query("[data-themer]")?.getAttribute("data-themer-theme")).toBe(
      "default"
    )

    // Resetting preferences restores Host prop.
    await click(findTab("Shortcuts & Reset"))
    await click(query('[data-testid="themer-settings-reset-preferences"]'))
    expect(usePreferencesStore.getState().themerTheme).toBeNull()
    expect(query("[data-themer]")?.getAttribute("data-themer-theme")).toBe(
      "active"
    )
  })

  it("safely defaults missing or invalid stored themerTheme preferences to default", async () => {
    // Existing stored preferences without themerTheme field keep other settings and default to "default".
    localStorage.setItem(
      `${namespace}:preferences`,
      JSON.stringify({
        state: { sidebarSide: "right" },
        version: PREFERENCES_VERSION,
      })
    )
    await mount({ layout: "overlay" })
    expect(usePreferencesStore.getState().sidebarSide).toBe("right")
    expect(usePreferencesStore.getState().themerTheme).toBeNull()
    expect(query("[data-themer]")?.getAttribute("data-themer-theme")).toBe(
      "default"
    )

    // Invalid stored value falls back to null ("default").
    await act(async () => root?.unmount())
    root = null
    document.body.innerHTML = ""
    namespace = `settings-${++namespaceCount}`
    localStorage.setItem(
      `${namespace}:preferences`,
      JSON.stringify({
        state: { themerTheme: "bogus" },
        version: PREFERENCES_VERSION,
      })
    )
    await mount({
      layout: "overlay",
      themerTheme: "invalid" as unknown as ThemerProps["themerTheme"],
    })
    expect(usePreferencesStore.getState().themerTheme).toBeNull()
    expect(query("[data-themer]")?.getAttribute("data-themer-theme")).toBe(
      "default"
    )
  })

  it("marks only Themer UI surfaces with data-themer-surface and keeps Workspace Preview and Host preview tabs outside it", async () => {
    function HostTab() {
      return <div data-testid="host-preview-tab-body">Host preview</div>
    }

    await mount({
      layout: "workspace",
      previewTabs: [{ id: "host-tab", label: "Host Tab", component: HostTab }],
    })

    // Closed: floating trigger and Themer portal container are Themer UI surfaces; preview portals are not.
    expect(
      query('[data-testid="themer-trigger"]')?.closest("[data-themer-surface]")
    ).not.toBeNull()
    expect(
      query("[data-themer-portals]")?.hasAttribute("data-themer-surface")
    ).toBe(true)
    expect(
      query("[data-themer-preview-portals]")?.closest("[data-themer-surface]")
    ).toBeNull()

    // Open Workspace: sidebar, top bar, ActionBar, and Preview tab strip are Themer UI surfaces.
    await open()
    expect(
      query('[data-slot="sidebar-container"]')?.closest("[data-themer-surface]")
    ).not.toBeNull()
    expect(
      query('[data-testid="themer-settings-trigger"]')?.closest(
        "[data-themer-surface]"
      )
    ).not.toBeNull()
    expect(
      query('[data-testid="themer-preview-tabs"]')?.closest(
        "[data-themer-surface]"
      )
    ).not.toBeNull()

    // Live Preview's URL bar is a Themer UI surface and its tooltips portal into [data-themer-portals], not [data-themer-preview-portals].
    await act(async () => usePreferencesStore.getState().setPreviewTab("live"))
    const refreshButton = query<HTMLButtonElement>(
      'button[aria-label="Refresh"]'
    )
    expect(refreshButton?.closest("[data-themer-surface]")).not.toBeNull()
    const refreshTooltip = await openTooltipFor(refreshButton, "Refresh")
    expect(refreshTooltip.closest("[data-themer-portals]")).not.toBeNull()
    expect(refreshTooltip.closest("[data-themer-preview-portals]")).toBeNull()

    // Built-in preview canvas stays outside data-themer-surface so it inherits from <html>.
    await act(async () =>
      usePreferencesStore.getState().setPreviewTab("colors")
    )
    const previewBody = query('[data-testid="themer-preview"] section > div')
    expect(previewBody).not.toBeNull()
    expect(previewBody?.closest("[data-themer-surface]")).toBeNull()

    // Host preview tab stays outside data-themer-surface too.
    await act(async () =>
      usePreferencesStore.getState().setPreviewTab("host-tab")
    )
    const hostTabBody = query('[data-testid="host-preview-tab-body"]')
    expect(hostTabBody).not.toBeNull()
    expect(hostTabBody?.closest("[data-themer-surface]")).toBeNull()
    expect(hostTabBody?.closest("[data-themer-host]")).not.toBeNull()

    // Toolbar layout: bar itself is a Themer UI surface.
    await act(async () =>
      useThemerUIStore.getState().setThemerLayout("toolbar")
    )
    expect(
      query('[role="region"][aria-label="Themer toolbar"]')?.closest(
        "[data-themer-surface]"
      )
    ).not.toBeNull()
  })

  it("stamps data-ui-isolate on every [data-themer-surface] root in both default and active modes while keeping Workspace Preview outside isolation", async () => {
    function HostTab() {
      return <div data-testid="host-preview-tab-body">Host preview</div>
    }

    await mount({
      layout: "workspace",
      themerTheme: "default",
      previewTabs: [{ id: "host-tab", label: "Host Tab", component: HostTab }],
    })

    // Bridge sheet is mounted while themeOverrideEnabled is true.
    expect(
      document.head.querySelectorAll("style[data-themer-bridge]")
    ).toHaveLength(1)

    for (const themerTheme of ["default", "active"] as const) {
      await act(async () => {
        usePreferencesStore.getState().setThemerTheme(themerTheme)
        useThemerUIStore.getState().close()
      })
      expect(query("[data-themer]")?.getAttribute("data-themer-theme")).toBe(
        themerTheme
      )

      // Trigger & Themer portals carry data-ui-isolate; preview portals do not.
      expect(
        query('[data-testid="themer-trigger"]')?.hasAttribute("data-ui-isolate")
      ).toBe(true)
      expect(
        query("[data-themer-portals]")?.hasAttribute("data-ui-isolate")
      ).toBe(true)
      expect(
        query("[data-themer-preview-portals]")?.closest("[data-ui-isolate]")
      ).toBeNull()

      // Open Workspace and verify every [data-themer-surface] root carries data-ui-isolate.
      await open()
      await act(async () =>
        useThemerUIStore.getState().setThemerLayout("workspace")
      )
      const workspaceSurfaces = queryAll("[data-themer-surface]")
      expect(workspaceSurfaces.length).toBeGreaterThanOrEqual(5)
      for (const surface of workspaceSurfaces) {
        expect(surface.hasAttribute("data-ui-isolate")).toBe(true)
      }

      // Live preview URL bar carries data-ui-isolate.
      await act(async () =>
        usePreferencesStore.getState().setPreviewTab("live")
      )
      expect(
        query('button[aria-label="Refresh"]')?.closest("[data-ui-isolate]")
      ).not.toBeNull()

      // Built-in preview canvas is marked [data-themer-preview-canvas] and stays outside data-ui-isolate.
      await act(async () =>
        usePreferencesStore.getState().setPreviewTab("colors")
      )
      const canvas = query("[data-themer-preview-canvas]")
      expect(canvas).not.toBeNull()
      expect(canvas?.closest("[data-ui-isolate]")).toBeNull()

      // Host preview tab stays outside data-ui-isolate too.
      await act(async () =>
        usePreferencesStore.getState().setPreviewTab("host-tab")
      )
      expect(
        query('[data-testid="host-preview-tab-body"]')?.closest(
          "[data-ui-isolate]"
        )
      ).toBeNull()

      // Toolbar bar carries data-ui-isolate.
      await act(async () =>
        useThemerUIStore.getState().setThemerLayout("toolbar")
      )
      expect(
        query('[role="region"][aria-label="Themer toolbar"]')?.hasAttribute(
          "data-ui-isolate"
        )
      ).toBe(true)
    }

    // Mobile drawer carries data-ui-isolate inside [data-themer-portals].
    await act(async () => {
      setViewport(375)
      window.dispatchEvent(new Event("resize"))
    })
    await vi.waitFor(() => {
      const popup = query('[data-slot="drawer-popup"]')
      expect(popup).not.toBeNull()
      expect(popup?.closest("[data-ui-isolate]")).not.toBeNull()
    })

    // Disabling Theme override removes the runtime bridge sheet cleanly.
    await act(async () => {
      usePreferencesStore.getState().setThemeOverrideEnabled(false)
    })
    expect(
      document.head.querySelectorAll("style[data-themer-bridge]")
    ).toHaveLength(0)
  })

  it("renders Inspector swatches from the active Theme (and Host <html> when override is off) rather than frozen default surfaces", async () => {
    const hostSheet = document.createElement("style")
    hostSheet.textContent = ":root { --primary: #abcdef; }"
    document.head.append(hostSheet)

    try {
      const inspected = document.createElement("button")
      inspected.className = "bg-primary text-primary-foreground"
      document.body.append(inspected)

      await mount({ layout: "overlay" })
      await open()
      await act(async () => {
        useEditorStore.getState().updateColor("primary", "#123456")
        useThemerUIStore.getState().toggleInspector("overlay")
      })

      // Hover the Host element so PageInspector opens its card.
      await act(async () => {
        inspected.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }))
        await new Promise((resolve) => requestAnimationFrame(resolve))
      })

      const overlay = query('[data-testid="themer-inspector-overlay"]')
      expect(overlay).not.toBeNull()
      expect(overlay?.closest("[data-themer-surface]")).not.toBeNull()

      const primaryButton = query<HTMLButtonElement>(
        'button[aria-label="Edit primary (bg-primary)"]'
      )
      const swatch = primaryButton?.querySelector<HTMLElement>(
        'span[aria-hidden="true"]'
      )
      expect(swatch?.style.getPropertyValue("--swatch")).toBe("#123456")

      // With Theme override OFF, ThemerProvider strips inline overrides from <html>
      // in useLayoutEffect; the swatch reacts via the shared <html> observer and
      // reads the Host stylesheet's --primary rather than frozen default surfaces.
      await act(async () => {
        usePreferencesStore.getState().setThemeOverrideEnabled(false)
      })
      await vi.waitFor(() =>
        expect(swatch?.style.getPropertyValue("--swatch")).toBe("#abcdef")
      )
    } finally {
      hostSheet.remove()
    }
  })
})
