// The body of the pre-paint <head> script, as a string. Public as
// getThemerHeadScript (../head-script.ts, the `themercn/head-script` entry).
//
// Contract: the string runs raw in the browser before React and cannot see
// this module's scope, so values from here (storage keys, font lists) are
// embedded with JSON.stringify. It reads what the editor persists
// (getStorageKeys), so a change to that persisted shape changes the script,
// and it ignores an entry saved at another version than the stores persist
// (EDITOR_STATE_VERSION, PREFERENCES_VERSION), as the stores drop it.
// Its imports are constants only, so the head-script entry stays small and
// reaches no Themer code (scripts/check-entries.mjs).
// Built once per run (the paths ADR's Page load contract): its font-name
// lists and declaration patterns sit at the top of the run, not per family or
// declaration. The string is the same for one namespace, so callers build it
// once and reuse it (head-script.ts).

import type {
  EditorStoreState,
  PreferencesState,
  ThemeEditorState,
} from "../types"
import { KNOWN_DATA_UI_ATTRIBUTES } from "../types/design-axes"
import { THEME_FONT_KEYS } from "../types/theme"
import {
  COLOR_MODE_RECORD,
  EDITOR_STATE_VERSION,
  HEAD_FONT_LINK_ATTRIBUTE,
  PREFERENCES_VERSION,
  RESTORE_STYLE_ID,
  getStorageKeys,
} from "../config/constants"
import {
  DEFAULT_FONT_WEIGHTS,
  GENERIC_FONT_FAMILIES,
  GOOGLE_FONTS_CSS_URL,
  LOCAL_FONT_FAMILY_NAMES,
} from "./font-names"

// Compile-time anchors to persisted store fields (0 runtime bytes).
const EDITOR_THEME_KEY = "themeState" satisfies keyof EditorStoreState
const THEME_STYLES_KEY = "styles" satisfies keyof ThemeEditorState
const THEME_OVERRIDE_KEY =
  "themeOverrideEnabled" satisfies keyof PreferencesState

// Pre-hydration script that paints the saved Theme in the right mode before
// React runs: restores `.dark` when `<ns>:color-mode` was saved (recording
// what it read on `window[COLOR_MODE_RECORD]`), writes both modes into
// `<style id="themercn-restore">` while skipping entries at other versions or
// unsafe declarations, and links each slot's Google font with once-only
// default-weight retry. Line comment, not TSDoc, so the size-budgeted
// head-script and next entries don't carry it.
export function generateThemeScript({
  storageNamespace,
}: { storageNamespace?: string } = {}) {
  const storageKeys = getStorageKeys(storageNamespace)
  // Embedded comments stay outside the template literal so dist/next.js and
  // inline <script> tags stay well within check-entries' byte budget.
  return `
    (function() {
      var genericFontNames = ${JSON.stringify([...GENERIC_FONT_FAMILIES])};
      var localFontNames = ${JSON.stringify(LOCAL_FONT_FAMILY_NAMES)};
      var safeKeyPattern = /^[a-zA-Z0-9-]+$/;
      var unsafeValuePattern = /[{};<>\\\\\\r\\n\\f]|\\/\\*|\\*\\//;
      var allowedAttrs = ${JSON.stringify(KNOWN_DATA_UI_ATTRIBUTES)};
      var safeAttrValuePattern = /^[a-z0-9-]+(?: [a-z0-9-]+)*$/;

      function extractFontFamily(fontFamilyValue) {
        if (!fontFamilyValue) return null;
        var firstFont = fontFamilyValue.split(",")[0].trim();
        if (firstFont.indexOf("var(") === 0) return null;
        var cleanFont = firstFont.replace(/['"]/g, "").trim();
        if (!cleanFont) return null;
        if (genericFontNames.indexOf(cleanFont.toLowerCase()) !== -1) return null;
        if (localFontNames.indexOf(cleanFont.toLowerCase()) !== -1) return null;
        return cleanFont;
      }

      function loadGoogleFont(family) {
        var familyParam = ${JSON.stringify(`${GOOGLE_FONTS_CSS_URL}?family=`)} + encodeURIComponent(family);
        var href = familyParam + ":wght@" + ${JSON.stringify(DEFAULT_FONT_WEIGHTS.join(";"))} + "&display=swap";
        var fallbackHref = familyParam + "&display=swap";
        if (document.querySelector('link[href="' + href + '"]')) return;
        var link = document.createElement("link");
        link.setAttribute("rel", "stylesheet");
        link.setAttribute("href", href);
        link.setAttribute(${JSON.stringify(HEAD_FONT_LINK_ATTRIBUTE)}, family);
        link.addEventListener("error", function() {
          link.setAttribute("href", fallbackHref);
        }, { once: true });
        document.head.appendChild(link);
      }

      var storageKey = ${JSON.stringify(storageKeys.editor)};
      var preferencesStorageKey = ${JSON.stringify(storageKeys.preferences)};
      var colorModeStorageKey = ${JSON.stringify(storageKeys.colorMode)};
      var colorModeRecord = ${JSON.stringify(COLOR_MODE_RECORD)};
      var editorVersion = ${JSON.stringify(EDITOR_STATE_VERSION)};
      var preferencesVersion = ${JSON.stringify(PREFERENCES_VERSION)};
      var styleId = ${JSON.stringify(RESTORE_STYLE_ID)};
      var root = document.documentElement;

      var themeState = null;
      var restore = null;
      var themeOverrideEnabled = true;
      var colorMode = null;
      var storageWarned = false;
      function warnStorage(e) {
        if (storageWarned) return;
        storageWarned = true;
        console.warn("[themercn] Failed to read localStorage:", e);
      }
      function readJson(key) {
        try {
          return JSON.parse(localStorage.getItem(key));
        } catch (e) {
          warnStorage(e);
          return null;
        }
      }

      var persisted = readJson(storageKey);
      if (persisted && persisted.version === editorVersion && persisted.state) {
        themeState = persisted.state.${EDITOR_THEME_KEY};
        restore = persisted.state.resolvedRestore;
      }

      var persistedPreferences = readJson(preferencesStorageKey);
      if (persistedPreferences && persistedPreferences.version === preferencesVersion) {
        themeOverrideEnabled = !persistedPreferences.state || persistedPreferences.state.${THEME_OVERRIDE_KEY} !== false;
      }

      try {
        colorMode = localStorage.getItem(colorModeStorageKey);
        (window[colorModeRecord] = window[colorModeRecord] || {})[colorModeStorageKey] = colorMode;
      } catch (e) {
        warnStorage(e);
      }

      if (colorMode === "dark" || colorMode === "light") {
        root.classList.toggle("dark", colorMode === "dark");
      }

      var styles = themeState && themeState.${THEME_STYLES_KEY};
      if (!styles || !themeOverrideEnabled) {
        return;
      }

      var light = Object.assign({}, styles.light);
      var dark = Object.assign({}, styles.dark);
      var fontKeys = ${JSON.stringify(THEME_FONT_KEYS)};
      fontKeys.forEach(function(key) {
        if (light[key] !== undefined) dark[key] = light[key];
      });
      if (restore && typeof restore === "object") {
        if (restore.common && typeof restore.common === "object") {
          Object.assign(light, restore.common);
          Object.assign(dark, restore.common);
        }
        if (restore.light && typeof restore.light === "object") {
          Object.assign(light, restore.light);
        }
        if (restore.dark && typeof restore.dark === "object") {
          Object.assign(dark, restore.dark);
        }
        var attrs = restore.attrs;
        if (attrs && typeof attrs === "object") {
          for (var attr in attrs) {
            if (!Object.prototype.hasOwnProperty.call(attrs, attr)) continue;
            var av = attrs[attr];
            if (typeof av !== "string") continue;
            if (allowedAttrs.indexOf(attr) === -1 || !safeAttrValuePattern.test(av)) continue;
            root.setAttribute(attr, av);
          }
        }
      }

      function declarations(values) {
        var css = "";
        for (var key in values) {
          if (!Object.prototype.hasOwnProperty.call(values, key)) continue;
          var value = values[key];
          if (value === undefined || value === null) continue;
          value = String(value);
          if (!safeKeyPattern.test(key)) continue;
          if (unsafeValuePattern.test(value)) continue;
          css += "  --" + key + ": " + value + ";\\n";
        }
        return css;
      }

      var shared = {};
      var lightOnly = {};
      var darkOnly = {};
      var allKeys = Object.assign({}, light, dark);
      for (var k in allKeys) {
        if (!Object.prototype.hasOwnProperty.call(allKeys, k)) continue;
        var lv = light[k];
        var dv = dark[k];
        if (lv !== undefined && lv === dv) {
          shared[k] = lv;
        } else {
          lightOnly[k] = lv !== undefined ? lv : "initial";
          darkOnly[k] = dv !== undefined ? dv : "initial";
        }
      }

      var style = document.getElementById(styleId);
      if (!style) {
        style = document.createElement("style");
        style.id = styleId;
        document.head.appendChild(style);
      }
      var sharedCss = declarations(shared);
      var lightCss = declarations(lightOnly);
      var darkCss = declarations(darkOnly);
      style.textContent =
        (sharedCss ? ":root:root {\\n" + sharedCss + "}\\n" : "") +
        (lightCss ? ':root:root, [data-ui-mode="light"][data-ui-mode="light"] {\\n' + lightCss + "}\\n" : "") +
        (darkCss ? '.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {\\n' + darkCss + "}\\n" : "") +
        '[data-ui-mode="light"] { color-scheme: light; }\\n' +
        '[data-ui-mode="dark"] { color-scheme: dark; }\\n';

      try {
        var activeFonts = colorMode === "dark" ? dark : light;
        fontKeys.forEach(function(key) {
          var family = extractFontFamily(activeFonts[key]);
          if (family) loadGoogleFont(family);
        });
      } catch (e) {
        console.warn("[themercn] Failed to load fonts:", e);
      }
    })();
  `
}
