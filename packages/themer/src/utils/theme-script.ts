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

/**
 * The script that runs before hydration so the first paint already shows the saved Theme
 * in the right mode.
 * - Mode: when an uncontrolled Themer saved its mode (`<ns>:color-mode`), it sets the `.dark`
 *   class on <html> to match. Otherwise the Host app owns the class (next-themes or its
 *   own script, which may run after this one) and the class is left alone. It records
 *   what it read per key on `window[COLOR_MODE_RECORD]`.
 * - Theme: with nothing saved (or the Theme override off) it writes nothing and the Host's
 *   CSS shows. A stored entry saved at another version counts as nothing saved, and
 *   stored preferences of another version leave the override on. Otherwise it writes both modes of the saved Theme into one
 *   `<style id="themercn-restore">`, keyed on whether <html> has `.dark`, so the page shows
 *   the tokens of whichever mode it is in, whenever the class is set. The rules outrank the
 *   Host's `:root` and `.dark` rules; ThemerProvider removes the sheet once it applies the
 *   Theme. A saved value that could end its declaration is dropped.
 * It writes every saved variable but not the shadow override sheet or the tracking
 * variables, and links the Google family of each font slot (sans, heading, serif,
 * mono), as the Theme fonts module (font-names.ts) names them. Its font links use the
 * font link registry's URLs (weights and CSS API embedded from the Theme fonts module)
 * and once-only default-weight retry, so the registry adopts them: one link per family.
 */
export function generateThemeScript({
  storageNamespace,
}: { storageNamespace?: string } = {}) {
  const storageKeys = getStorageKeys(storageNamespace)
  return `
    // ----- CONSTANTS, built once per run -----
    var genericFontNames = ${JSON.stringify([...GENERIC_FONT_FAMILIES])};
    var localFontNames = ${JSON.stringify(LOCAL_FONT_FAMILY_NAMES)};
    var safeKeyPattern = /^[a-zA-Z0-9-]+$/;
    var unsafeValuePattern = /[{};<>\\\\\\r\\n\\f]|\\/\\*|\\*\\//;

    // ----- FONT LOADING UTILITIES -----
    // The Google family a value starts with, or null (host var, generic or
    // OS font). Mirrors font-names' getGoogleFontFamily.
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

    // font-links' URLs and once-only retry, marked: the registry adopts it.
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

    // ----- THEME INITIALIZATION -----
    (function() {
      var storageKey = ${JSON.stringify(storageKeys.editor)};
      var preferencesStorageKey = ${JSON.stringify(storageKeys.preferences)};
      var colorModeStorageKey = ${JSON.stringify(storageKeys.colorMode)};
      var colorModeRecord = ${JSON.stringify(COLOR_MODE_RECORD)};
      var editorVersion = ${JSON.stringify(EDITOR_STATE_VERSION)};
      var preferencesVersion = ${JSON.stringify(PREFERENCES_VERSION)};
      var styleId = ${JSON.stringify(RESTORE_STYLE_ID)};
      var root = document.documentElement;

      var themeState = null;
      var themeOverrideEnabled = true;
      var colorMode = null;
      try {
        // An entry saved at another version is ignored: the store drops it.
        var persisted = JSON.parse(localStorage.getItem(storageKey));
        if (persisted && persisted.version === editorVersion) {
          themeState = persisted.state && persisted.state.${EDITOR_THEME_KEY};
        }

        var persistedPreferences = JSON.parse(localStorage.getItem(preferencesStorageKey));
        if (persistedPreferences && persistedPreferences.version === preferencesVersion) {
          themeOverrideEnabled = !persistedPreferences.state || persistedPreferences.state.${THEME_OVERRIDE_KEY} !== false;
        }

        colorMode = localStorage.getItem(colorModeStorageKey);
        (window[colorModeRecord] = window[colorModeRecord] || {})[colorModeStorageKey] = colorMode;
      } catch (e) {
        console.warn("[themercn] Failed to read localStorage:", e);
      }

      // Only an uncontrolled Themer saves its mode.
      if (colorMode === "dark" || colorMode === "light") {
        root.classList.toggle("dark", colorMode === "dark");
      }

      var styles = themeState && themeState.${THEME_STYLES_KEY};
      if (!styles || !themeOverrideEnabled) {
        return;
      }

      // Typography is shared: both modes take the light fonts.
      var light = Object.assign({}, styles.light);
      var dark = Object.assign({}, styles.dark);
      var fontKeys = ${JSON.stringify(THEME_FONT_KEYS)};
      fontKeys.forEach(function(key) {
        if (light[key] !== undefined) dark[key] = light[key];
      });

      // One declaration per line; a key or value that could leave it is dropped.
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

      var style = document.getElementById(styleId);
      if (!style) {
        style = document.createElement("style");
        style.id = styleId;
        document.head.appendChild(style);
      }
      style.textContent =
        "html:root:not(.dark) {\\n" + declarations(light) + "}\\n" +
        "html:root.dark {\\n" + declarations(dark) + "}\\n";

      // Every font slot's Google family, before first paint.
      try {
        fontKeys.forEach(function(key) {
          var family = extractFontFamily(light[key]);
          if (family) loadGoogleFont(family);
        });
      } catch (e) {
        console.warn("[themercn] Failed to load fonts:", e);
      }
    })();
  `
}
