"use client"

import { Info } from "lucide-react"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Switch } from "@workspace/ui/components/switch"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { useShallow } from "zustand/react/shallow"
import { singleToggleProps } from "../../../utils/single-toggle"
import {
  MOBILE_BREAKPOINT_LABELS,
  MOBILE_BREAKPOINT_OPTIONS,
  SIDEBAR_MIN_DESKTOP_PX,
  isOneOf,
  isThemerMobileBreakpoint,
  isThemerSidebarSide,
  isThemerTheme,
  isThemerToolbarPosition,
} from "../../../config/settings"
import {
  isSidebarBreakpointClamped,
  isThemerLayout,
  THEMER_LAYOUTS,
} from "../../../config/themer-layouts"
import { useMobileBreakpoint } from "../../../hooks/use-mobile-drawer"
import {
  useSetThemerLayout,
  useSidebarSide,
  useThemerLayout,
  useToolbarPosition,
} from "../../../hooks/use-themer-layout"
import { useThemerTheme } from "../../../hooks/use-themer-settings"
import { usePreferencesStore } from "../../../stores/preferences-store"
import { useThemerUIStore } from "../../../stores/themer-ui-store"
import type {
  ThemerSidebarSide,
  ThemerTheme,
  ThemerToolbarPosition,
} from "../../../types"
import { THEMER_LAYOUT_IDS } from "../../../types/editor"
import {
  SegmentedControl,
  SettingsRow,
  type SegmentedOption,
} from "./settings-controls"

const THEMER_THEME_OPTIONS: readonly SegmentedOption<ThemerTheme>[] = [
  {
    value: "default",
    label: "Default",
    testId: "themer-settings-themer-theme-default",
  },
  {
    value: "active",
    label: "Active theme",
    testId: "themer-settings-themer-theme-active",
  },
]

const SIDEBAR_SIDE_OPTIONS: readonly SegmentedOption<ThemerSidebarSide>[] = [
  { value: "left", label: "Left", testId: "themer-settings-sidebar-side-left" },
  {
    value: "right",
    label: "Right",
    testId: "themer-settings-sidebar-side-right",
  },
]

const TOOLBAR_POSITION_OPTIONS: readonly SegmentedOption<ThemerToolbarPosition>[] =
  [
    {
      value: "top",
      label: "Top",
      testId: "themer-settings-toolbar-position-top",
    },
    {
      value: "bottom",
      label: "Bottom",
      testId: "themer-settings-toolbar-position-bottom",
    },
  ]

const DRAWER_MODES = ["non-modal", "modal"] as const
type DrawerMode = (typeof DRAWER_MODES)[number]
const isDrawerMode = isOneOf(DRAWER_MODES)

const DRAWER_MODE_OPTIONS: readonly SegmentedOption<DrawerMode>[] = [
  {
    value: "non-modal",
    label: "Non-modal",
    testId: "themer-settings-drawer-mode-non-modal",
  },
  {
    value: "modal",
    label: "Modal",
    testId: "themer-settings-drawer-mode-modal",
  },
]

export function LayoutDisplayTab() {
  const layout = useThemerLayout()
  const setLayout = useSetThemerLayout()
  const mobileBreakpoint = useMobileBreakpoint()
  const sidebarSide = useSidebarSide()
  const toolbarPosition = useToolbarPosition()
  const themerTheme = useThemerTheme()
  const setReopenOnLoad = useThemerUIStore((state) => state.setReopenOnLoad)
  const {
    mobileDrawerModal,
    reopenOnLoad,
    themeOverrideEnabled,
    setMobileBreakpoint,
    setSidebarSide,
    setToolbarPosition,
    setThemerTheme,
    setMobileDrawerModal,
    setThemeOverrideEnabled,
  } = usePreferencesStore(
    useShallow((state) => ({
      mobileDrawerModal: state.mobileDrawerModal,
      reopenOnLoad: state.reopenOnLoad,
      themeOverrideEnabled: state.themeOverrideEnabled,
      setMobileBreakpoint: state.setMobileBreakpoint,
      setSidebarSide: state.setSidebarSide,
      setToolbarPosition: state.setToolbarPosition,
      setThemerTheme: state.setThemerTheme,
      setMobileDrawerModal: state.setMobileDrawerModal,
      setThemeOverrideEnabled: state.setThemeOverrideEnabled,
    }))
  )
  const clamped = isSidebarBreakpointClamped(mobileBreakpoint, layout)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col gap-0.5">
          <div className="text-sm font-medium">Themer layout</div>
          <p className="text-xs text-muted-foreground">
            Choose how the Themer UI sits alongside the Host page.
          </p>
        </div>
        <ToggleGroup
          aria-label="Themer layout"
          variant="outline"
          size="lg"
          {...singleToggleProps({
            value: layout,
            guard: isThemerLayout,
            onValueChange: setLayout,
          })}
          className="grid w-full grid-cols-2 gap-2"
        >
          {THEMER_LAYOUT_IDS.map((id) => {
            const { label, icon: Icon } = THEMER_LAYOUTS[id]
            return (
              <ToggleGroupItem
                key={id}
                value={id}
                data-testid={`themer-settings-layout-option-${id}`}
                className="flex justify-start gap-2 px-3"
              >
                <Icon />
                <span>{label}</span>
              </ToggleGroupItem>
            )
          })}
        </ToggleGroup>
      </div>

      <SettingsRow
        title="Themer UI theme"
        description="Keep the Themer UI in its default neutral theme or follow the active Theme being edited."
      >
        <SegmentedControl
          ariaLabel="Themer UI theme"
          value={themerTheme}
          options={THEMER_THEME_OPTIONS}
          guard={isThemerTheme}
          onChange={setThemerTheme}
        />
      </SettingsRow>

      <div className="flex flex-col gap-2.5">
        <SettingsRow
          title="Mobile drawer breakpoint"
          description="Viewport width below which the Themer switches to the mobile bottom drawer."
          htmlFor="themer-settings-mobile-breakpoint"
        >
          <Select
            items={MOBILE_BREAKPOINT_LABELS}
            value={mobileBreakpoint}
            onValueChange={(value) => {
              if (isThemerMobileBreakpoint(value)) setMobileBreakpoint(value)
            }}
          >
            <SelectTrigger
              id="themer-settings-mobile-breakpoint"
              size="sm"
              className="min-w-40"
              data-testid="themer-settings-mobile-breakpoint-select"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {MOBILE_BREAKPOINT_OPTIONS.map((option) => (
                  <SelectItem
                    key={option.value}
                    value={option.value}
                    data-testid={`themer-settings-mobile-breakpoint-${option.value}`}
                  >
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </SettingsRow>

        {clamped ? (
          <Alert data-testid="themer-settings-sidebar-floor-notice">
            <Info />
            <AlertDescription>
              Sidebar layouts ({THEMER_LAYOUTS[layout].label}) require at least{" "}
              {SIDEBAR_MIN_DESKTOP_PX} px and automatically switch to the mobile
              drawer below {SIDEBAR_MIN_DESKTOP_PX} px. Switch to Toolbar to use
              narrower breakpoints.
            </AlertDescription>
          </Alert>
        ) : null}
      </div>

      <SettingsRow
        title="Sidebar side"
        description="Edge where Workspace, Overlay, and Push dock their sidebar."
      >
        <SegmentedControl
          ariaLabel="Sidebar side"
          value={sidebarSide}
          options={SIDEBAR_SIDE_OPTIONS}
          guard={isThemerSidebarSide}
          onChange={setSidebarSide}
        />
      </SettingsRow>

      <SettingsRow
        title="Toolbar position"
        description="Edge where the floating Toolbar anchors on screen."
      >
        <SegmentedControl
          ariaLabel="Toolbar position"
          value={toolbarPosition}
          options={TOOLBAR_POSITION_OPTIONS}
          guard={isThemerToolbarPosition}
          onChange={setToolbarPosition}
        />
      </SettingsRow>

      <SettingsRow
        title="Mobile drawer interaction"
        description="Non-modal leaves the Host page scrollable and interactive; Modal adds a backdrop and locks page scroll."
      >
        <SegmentedControl
          ariaLabel="Mobile drawer interaction"
          value={mobileDrawerModal ? "modal" : "non-modal"}
          options={DRAWER_MODE_OPTIONS}
          guard={isDrawerMode}
          onChange={(next) => setMobileDrawerModal(next === "modal")}
        />
      </SettingsRow>

      <SettingsRow
        title="Reopen on page reload"
        description="Restore the Themer open state automatically when reloading the page."
        htmlFor="themer-settings-reopen-on-load"
      >
        <Switch
          id="themer-settings-reopen-on-load"
          checked={reopenOnLoad}
          onCheckedChange={setReopenOnLoad}
          data-testid="themer-settings-reopen-on-load-switch"
        />
      </SettingsRow>

      <SettingsRow
        title="Theme override"
        description="Apply the edited Theme live to the Host page."
        htmlFor="themer-settings-override"
      >
        <Switch
          id="themer-settings-override"
          checked={themeOverrideEnabled}
          onCheckedChange={setThemeOverrideEnabled}
          data-testid="themer-settings-override-switch"
        />
      </SettingsRow>
    </div>
  )
}
