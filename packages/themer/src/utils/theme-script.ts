// The body of the pre-paint <head> script, as a string. Public as
// getThemerHeadScript (../head-script.ts, the `themercn/head-script` entry).
//
// Contract: reads the persisted v2 5-domain editor state (`EDITOR_STATE_VERSION = 2`)
// and `resolvedRestore` cache. Upgraded in Ticket #265 to read ONLY the
// schema-agnostic pre-assembled `resolvedRestore` payload.

import type { EditorStoreState, PreferencesState, ThemeState } from "../types"
import { KNOWN_DATA_UI_ATTRIBUTES } from "../types/design-axes"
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

const EDITOR_THEME_KEY = "themeState" satisfies keyof EditorStoreState
const THEME_COLOR_KEY = "color" satisfies keyof ThemeState
const THEME_TYPO_KEY = "typography" satisfies keyof ThemeState
const THEME_FRAMING_KEY = "framing" satisfies keyof ThemeState
const THEME_FINISH_KEY = "finish" satisfies keyof ThemeState
const THEME_OVERRIDE_KEY =
  "themeOverrideEnabled" satisfies keyof PreferencesState

export function generateThemeScript({
  storageNamespace,
}: { storageNamespace?: string } = {}) {
  const storageKeys = getStorageKeys(storageNamespace)
  return `(function(){var g=${JSON.stringify([...GENERIC_FONT_FAMILIES])},l=${JSON.stringify(LOCAL_FONT_FAMILY_NAMES)},sk=/^[a-zA-Z0-9-]+$/,uv=/[{};<>\\\\\\r\\n\\f]|\\/\\*|\\*\\//,aa=${JSON.stringify(KNOWN_DATA_UI_ATTRIBUTES)},avp=/^[a-z0-9-]+(?: [a-z0-9-]+)*$/,r=document.documentElement,ts=null,rs=null,oe=true,cm=null,sw=false;function ws(e){if(!sw){sw=true;console.warn("[themercn] Failed to read localStorage:",e);}}function rj(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){ws(e);return null;}}function ef(v){if(!v)return null;var f=v.split(",")[0].trim();if(f.indexOf("var(")===0)return null;var c=f.replace(/['"]/g,"").trim();if(!c||g.indexOf(c.toLowerCase())!==-1||l.indexOf(c.toLowerCase())!==-1)return null;return c;}function lf(f){var p=${JSON.stringify(`${GOOGLE_FONTS_CSS_URL}?family=`)}+encodeURIComponent(f),h=p+":wght@"+${JSON.stringify(DEFAULT_FONT_WEIGHTS.join(";"))}+"&display=swap",fb=p+"&display=swap";if(document.querySelector('link[href="'+h+'"]'))return;var lk=document.createElement("link");lk.setAttribute("rel","stylesheet");lk.setAttribute("href",h);lk.setAttribute(${JSON.stringify(HEAD_FONT_LINK_ATTRIBUTE)},f);lk.addEventListener("error",function(){lk.setAttribute("href",fb);},{once:true});document.head.appendChild(lk);}var pe=rj(${JSON.stringify(storageKeys.editor)});if(pe&&pe.version===${JSON.stringify(EDITOR_STATE_VERSION)}&&pe.state){ts=pe.state.${EDITOR_THEME_KEY};rs=pe.state.resolvedRestore;}var pp=rj(${JSON.stringify(storageKeys.preferences)});if(pp&&pp.version===${JSON.stringify(PREFERENCES_VERSION)}){oe=!pp.state||pp.state.${THEME_OVERRIDE_KEY}!==false;}try{var ck=${JSON.stringify(storageKeys.colorMode)};cm=localStorage.getItem(ck);(window[${JSON.stringify(COLOR_MODE_RECORD)}]=window[${JSON.stringify(COLOR_MODE_RECORD)}]||{})[ck]=cm;}catch(e){ws(e);}if(cm==="dark"||cm==="light"){r.classList.toggle("dark",cm==="dark");}var cd=ts&&ts.${THEME_COLOR_KEY};if(!cd||!oe)return;var lt=Object.assign({},cd.light),dk=Object.assign({},cd.dark),ty=ts.${THEME_TYPO_KEY},fr=ts.${THEME_FRAMING_KEY},fn=ts.${THEME_FINISH_KEY};if(ty&&ty.fonts){var fm=[["sans","font-sans"],["heading","font-heading"],["serif","font-serif"],["mono","font-mono"]];for(var i=0;i < fm.length;i++){var k=fm[i][0],v=fm[i][1];if(ty.fonts[k]!==undefined){lt[v]=ty.fonts[k];dk[v]=ty.fonts[k];}if(ty.darkFonts&&ty.darkFonts[k]!==undefined){dk[v]=ty.darkFonts[k];}}if(ty.letterSpacing!==undefined){lt["letter-spacing"]=ty.letterSpacing;dk["letter-spacing"]=ty.letterSpacing;}}if(fr){if(fr.radius!==undefined){lt.radius=fr.radius;dk.radius=fr.radius;}if(fr.spacing!==undefined){lt.spacing=fr.spacing;dk.spacing=fr.spacing;}}if(fn&&fn.shadows){var sh=fn.shadows,sm=[["blur","shadow-blur"],["spread","shadow-spread"],["offsetX","shadow-offset-x"],["offsetY","shadow-offset-y"]];for(var si=0;si < sm.length;si++){var skk=sm[si][0],sv=sm[si][1];if(sh[skk]!==undefined){lt[sv]=sh[skk];dk[sv]=sh[skk];}}if(sh.light){if(sh.light.color!==undefined)lt["shadow-color"]=sh.light.color;if(sh.light.opacity!==undefined)lt["shadow-opacity"]=sh.light.opacity;for(var sl=0;sl < sm.length;sl++){if(sh.light[sm[sl][0]]!==undefined)lt[sm[sl][1]]=sh.light[sm[sl][0]];}}if(sh.dark){if(sh.dark.color!==undefined)dk["shadow-color"]=sh.dark.color;if(sh.dark.opacity!==undefined)dk["shadow-opacity"]=sh.dark.opacity;for(var sd=0;sd < sm.length;sd++){if(sh.dark[sm[sd][0]]!==undefined)dk[sm[sd][1]]=sh.dark[sm[sd][0]];}}}if(rs&&typeof rs==="object"){if(rs.common&&typeof rs.common==="object"){Object.assign(lt,rs.common);Object.assign(dk,rs.common);}if(rs.light&&typeof rs.light==="object"){Object.assign(lt,rs.light);}if(rs.dark&&typeof rs.dark==="object"){Object.assign(dk,rs.dark);}var at=rs.attrs;if(at&&typeof at==="object"){for(var a in at){if(!Object.prototype.hasOwnProperty.call(at,a))continue;var av=at[a];if(typeof av!=="string"||aa.indexOf(a)===-1||!avp.test(av))continue;r.setAttribute(a,av);}}}function dec(o){var s="";for(var k in o){if(!Object.prototype.hasOwnProperty.call(o,k))continue;var v=o[k];if(v===undefined||v===null)continue;v=String(v);if(!sk.test(k)||uv.test(v))continue;s+="  --"+k+": "+v+";\\n";}return s;}var st=document.getElementById(${JSON.stringify(RESTORE_STYLE_ID)});if(!st){st=document.createElement("style");st.id=${JSON.stringify(RESTORE_STYLE_ID)};document.head.appendChild(st);}st.textContent="html:root:not(.dark) {\\n"+dec(lt)+"}\\nhtml:root.dark {\\n"+dec(dk)+"}\\n";try{var am=r.classList.contains("dark")?dk:lt,fks=["font-sans","font-heading","font-serif","font-mono"];for(var j=0;j < fks.length;j++){var fam=ef(am[fks[j]]);if(fam)lf(fam);}}catch(e){console.warn("[themercn] Failed to load fonts:",e);}})();`
}
