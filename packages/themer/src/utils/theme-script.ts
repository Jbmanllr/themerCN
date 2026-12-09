// The body of the pre-paint <head> script, as a string. Public as
// getThemerHeadScript (../head-script.ts, the `themercn/head-script` entry).
//
// Contract (ADR 0006): schema-agnostic pre-paint restoration reading ONLY
// `pe.state.resolvedRestore` (`{ common, light, dark, attrs, fonts }`), guarded
// by `EDITOR_STATE_VERSION = 2` and `themeOverrideEnabled`. Drops embedded
// font-name lists, runtime family extraction, and 5-domain traversal to keep
// `dist/head-script.js` and `dist/next.js` permanently well under their 12 KB
// isolated entry caps, and emits matching `(0,2,0)` dual-mode blocks with
// island-only `color-scheme` and neutral `letter-spacing` omission.

import type { PreferencesState } from "../types"
import { KNOWN_DATA_UI_ATTRIBUTES } from "../types/design-axes"
import {
  COLOR_MODE_RECORD,
  EDITOR_STATE_VERSION,
  HEAD_FONT_LINK_ATTRIBUTE,
  PREFERENCES_VERSION,
  RESTORE_ATTRS_RECORD,
  RESTORE_STYLE_ID,
  getStorageKeys,
} from "../config/constants"
import { DEFAULT_FONT_WEIGHTS, GOOGLE_FONTS_CSS_URL } from "./font-names"
import { serializeJsStringForHtml } from "./css-value-safety"

const THEME_OVERRIDE_KEY =
  "themeOverrideEnabled" satisfies keyof PreferencesState

const KNOWN_ATTRS_JS = `[${KNOWN_DATA_UI_ATTRIBUTES.map(serializeJsStringForHtml).join(",")}]`

export function generateThemeScript({
  storageNamespace,
}: { storageNamespace?: string } = {}) {
  const storageKeys = getStorageKeys(storageNamespace)
  return `(function(){var sk=/^[a-zA-Z0-9-]+$/,uv=/[{};<>\\\\\\r\\n\\f]|\\/\\*|\\*\\/|url\\s*\\(|@import/i,nls=/^(?:0(?:em|px|rem)?|normal)$/i,aa=${KNOWN_ATTRS_JS},avp=/^[a-z0-9-]+(?: [a-z0-9-]+)*$/,r=document.documentElement,rs=null,oe=true,cm=null,sw=false;function sv(v){if(uv.test(v))return false;var q="",st=[],i,c;for(i=0;i < v.length;i++){c=v.charAt(i);if(q){if(c===q)q="";continue;}if(c==='"'||c==="'")q=c;else if(c==="("||c==="[")st.push(c);else if(c===")"){if(st.pop()!=="(")return false;}else if(c==="]"){if(st.pop()!=="[")return false;}}return !q&&!st.length;}function ws(e){if(!sw){sw=true;console.warn("[themercn] Failed to read localStorage:",e);}}function rj(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){ws(e);return null;}}function lf(f){var p=${serializeJsStringForHtml(`${GOOGLE_FONTS_CSS_URL}?family=`)}+encodeURIComponent(f),h=p+":wght@"+${serializeJsStringForHtml(DEFAULT_FONT_WEIGHTS.join(";"))}+"&display=swap",fb=p+"&display=swap";if(document.querySelector('link[href="'+h+'"]'))return;var lk=document.createElement("link");lk.setAttribute("rel","stylesheet");lk.setAttribute("href",h);lk.setAttribute(${serializeJsStringForHtml(HEAD_FONT_LINK_ATTRIBUTE)},f);lk.addEventListener("error",function(){lk.setAttribute("href",fb);},{once:true});document.head.appendChild(lk);}var pe=rj(${serializeJsStringForHtml(storageKeys.editor)});if(pe&&pe.version===${EDITOR_STATE_VERSION}&&pe.state&&pe.state.resolvedRestore&&typeof pe.state.resolvedRestore==="object"){rs=pe.state.resolvedRestore;}var pp=rj(${serializeJsStringForHtml(storageKeys.preferences)});if(pp&&pp.version===${PREFERENCES_VERSION}){oe=!pp.state||pp.state.${THEME_OVERRIDE_KEY}!==false;}try{var ck=${serializeJsStringForHtml(storageKeys.colorMode)};cm=localStorage.getItem(ck);(window[${serializeJsStringForHtml(COLOR_MODE_RECORD)}]=window[${serializeJsStringForHtml(COLOR_MODE_RECORD)}]||{})[ck]=cm;}catch(e){ws(e);}if(cm==="dark"||cm==="light"){r.classList.toggle("dark",cm==="dark");}if(!rs||!oe)return;var at=rs.attrs;if(at&&typeof at==="object"){var ra=null;for(var a in at){if(!Object.prototype.hasOwnProperty.call(at,a))continue;var av=at[a];if(typeof av!=="string"||aa.indexOf(a)===-1||!avp.test(av))continue;if(!ra){ra=window[${serializeJsStringForHtml(RESTORE_ATTRS_RECORD)}];if(!ra||typeof ra!=="object")ra=window[${serializeJsStringForHtml(RESTORE_ATTRS_RECORD)}]={};}if(!Object.prototype.hasOwnProperty.call(ra,a))ra[a]=r.getAttribute(a);r.setAttribute(a,av);}}function dec(o,bl,iv){if(!o||typeof o!=="object")return "";var s="";for(var k in o){if(!Object.prototype.hasOwnProperty.call(o,k))continue;var v=o[k];if(typeof v!=="string"&&typeof v!=="number"&&typeof v!=="boolean")continue;v=String(v);if(!sk.test(k)||!sv(v))continue;s+="  --"+k+": "+(iv?"initial":v)+";\\n";if(bl&&!iv&&k==="letter-spacing"&&!nls.test(v))s+="  letter-spacing: "+v+";\\n";}return s;}var st=document.getElementById(${serializeJsStringForHtml(RESTORE_STYLE_ID)});if(!st){st=document.createElement("style");st.id=${serializeJsStringForHtml(RESTORE_STYLE_ID)};document.head.appendChild(st);}var lo=dec(rs.lightOnly,false,false),dr=dec(rs.darkOnly,false,false),cs=':root:root {\\n'+dec(rs.common,true,false)+'}\\n:root:root, [data-ui-mode="light"][data-ui-mode="light"] {\\n'+dec(rs.light,false,false)+'}\\n.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {\\n'+dec(rs.dark,false,false)+dr+'}\\n';if(lo)cs+=':root:not(.dark), [data-ui-mode="light"][data-ui-mode="light"] {\\n'+lo+'}\\n:where([data-ui-mode="dark"]) {\\n'+dec(rs.lightOnly,false,true)+'}\\n';if(dr)cs+=':where([data-ui-mode="light"]) {\\n'+dec(rs.darkOnly,false,true)+'}\\n';cs+='[data-ui-mode="light"] { color-scheme: light; }\\n[data-ui-mode="dark"] { color-scheme: dark; }\\n';st.textContent=cs;try{var fm=rs.fonts&&rs.fonts[r.classList.contains("dark")?"dark":"light"];if(Array.isArray(fm)){for(var j=0;j < fm.length&&j < 4;j++){var fam=fm[j];if(typeof fam==="string"&&fam&&!uv.test(fam))lf(fam);}}}catch(e){console.warn("[themercn] Failed to load fonts:",e);}})();`
}
