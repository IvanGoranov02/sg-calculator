import { DEFAULT_APPEARANCE, FONT_SCALES, SYSTEM_FONT_STACK } from "@/lib/appearance/appearance";
import {
  ACCENT_SWATCHES,
  COLORBLIND_VARS,
  CURATED_THEMES,
  MANAGED_STYLE_VARS,
  THEME_IDS,
  THEME_SCHEME,
} from "@/lib/appearance/themes";

const BOOT_DATA = {
  themes: CURATED_THEMES,
  schemes: THEME_SCHEME,
  accents: Object.fromEntries(ACCENT_SWATCHES.map((swatch) => [swatch.id, { light: swatch.light, dark: swatch.dark }])),
  colorblind: COLORBLIND_VARS,
  managed: MANAGED_STYLE_VARS,
  themeIds: THEME_IDS,
  fontScales: FONT_SCALES,
  defaults: DEFAULT_APPEARANCE,
  systemFont: SYSTEM_FONT_STACK,
  storageKey: "sg-appearance-v1",
  legacyKey: "sg-theme-v1",
};

/**
 * Blocking pre-hydration script. Sets the dark class, tokens, and root font-size
 * before first paint so a saved theme does not flash the default.
 */
export function buildAppearanceBootScript(): string {
  const payload = JSON.stringify(BOOT_DATA).replace(/</g, "\\u003c");
  return `(function(){
var D=${payload};
function lin(c){c/=255;return c<=0.04045?c/12.92:Math.pow((c+0.055)/1.055,2.4)}
function lum(hex){var h=String(hex||"").replace("#","");if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];if(h.length!==6)return 0;var r=parseInt(h.slice(0,2),16),g=parseInt(h.slice(2,4),16),b=parseInt(h.slice(4,6),16);return 0.2126*lin(r)+0.7152*lin(g)+0.0722*lin(b)}
function contrast(a,b){var L1=lum(a),L2=lum(b);var hi=Math.max(L1,L2),lo=Math.min(L1,L2);return (hi+0.05)/(lo+0.05)}
function pickFg(hex){return contrast("#ffffff",hex)>=contrast("#0b1020",hex)?"#ffffff":"#0b1020"}
function prefersDark(){try{return window.matchMedia("(prefers-color-scheme: dark)").matches}catch(e){return true}}
function oneOf(v, list){return typeof v==="string"&&list.indexOf(v)>=0}
function snap(v){var n=typeof v==="number"?v:Number(v);if(!isFinite(n))return D.defaults.fontScale;var s=n>3?n/100:n;var best=D.fontScales[0],dist=1e9,i;for(i=0;i<D.fontScales.length;i++){var d=Math.abs(D.fontScales[i]-s);if(d<dist){dist=d;best=D.fontScales[i]}}return best}
function hexOf(v){var m=/^#?([0-9a-fA-F]{6})$/.exec(String(v||"").trim());return m?"#"+m[1].toLowerCase():null}
function read(){
  var raw=null,legacy=null;
  try{raw=localStorage.getItem(D.storageKey);legacy=localStorage.getItem(D.legacyKey)}catch(e){}
  var src=null;
  if(raw){try{src=JSON.parse(raw)}catch(e){src=null}}
  var a={};
  var keys=["theme","accent","customAccent","fontScale","density","background","backgroundIntensity","reduceMotion","fontFamily","gainPalette"];
  for(var i=0;i<keys.length;i++) a[keys[i]]=D.defaults[keys[i]];
  if(src&&typeof src==="object"){
    if(oneOf(src.theme,D.themeIds)) a.theme=src.theme;
    else if(legacy==="light"||legacy==="dark") a.theme=legacy;
    if(oneOf(src.accent,["default","blue","indigo","violet","teal","green","amber","rose","orange","custom"])) a.accent=src.accent;
    var custom=hexOf(src.customAccent); if(custom) a.customAccent=custom;
    a.fontScale=snap(src.fontScale);
    if(oneOf(src.density,["comfortable","compact"])) a.density=src.density;
    if(oneOf(src.background,["solid","gradient","pattern"])) a.background=src.background;
    var intense=Number(src.backgroundIntensity); if(isFinite(intense)) a.backgroundIntensity=Math.min(100,Math.max(0,Math.round(intense)));
    if(oneOf(src.reduceMotion,["system","on","off"])) a.reduceMotion=src.reduceMotion;
    if(oneOf(src.fontFamily,["inter","system"])) a.fontFamily=src.fontFamily;
    if(oneOf(src.gainPalette,["semantic","colorblind"])) a.gainPalette=src.gainPalette;
  } else if(legacy==="light"||legacy==="dark") a.theme=legacy;
  return a;
}
try{
  var root=document.documentElement;
  var a=read();
  var scheme=a.theme==="system"?(prefersDark()?"dark":"light"):(D.schemes[a.theme]||"dark");
  root.classList.toggle("dark", scheme==="dark");
  root.setAttribute("data-theme", a.theme);
  root.setAttribute("data-bg", a.background);
  root.setAttribute("data-density", a.density);
  root.setAttribute("data-font", a.fontFamily);
  root.setAttribute("data-gain", a.gainPalette);
  if(a.reduceMotion==="system") root.removeAttribute("data-reduce-motion");
  else root.setAttribute("data-reduce-motion", a.reduceMotion);
  root.style.fontSize=(a.fontScale*100)+"%";
  root.style.setProperty("--bg-intensity", String(a.backgroundIntensity));
  root.style.fontFamily=a.fontFamily==="system"?D.systemFont:"";
  var vars={};
  if(D.themes[a.theme]){var t=D.themes[a.theme]; for(var k in t) if(Object.prototype.hasOwnProperty.call(t,k)) vars[k]=t[k];}
  if(a.gainPalette==="colorblind"&&D.colorblind[scheme]){var cb=D.colorblind[scheme]; for(var c in cb) if(Object.prototype.hasOwnProperty.call(cb,c)) vars[c]=cb[c];}
  if(a.accent&&a.accent!=="default"){
    var hex=a.accent==="custom"?hexOf(a.customAccent):(D.accents[a.accent]?D.accents[a.accent][scheme]:null);
    if(hex){
      var fg=pickFg(hex);
      vars["--primary"]=hex; vars["--primary-foreground"]=fg; vars["--ring"]=hex; vars["--chart-1"]=hex;
      vars["--sidebar-primary"]=hex; vars["--sidebar-primary-foreground"]=fg; vars["--sidebar-ring"]=hex;
      vars["--accent"]="color-mix(in oklab, "+hex+" 16%, var(--card))";
      vars["--accent-foreground"]="var(--foreground)";
      vars["--sidebar-accent"]="color-mix(in oklab, "+hex+" 20%, var(--sidebar))";
      vars["--sidebar-accent-foreground"]="var(--foreground)";
    }
  }
  for(var m=0;m<D.managed.length;m++){
    var name=D.managed[m];
    if(vars[name]) root.style.setProperty(name, vars[name]);
    else root.style.removeProperty(name);
  }
}catch(e){try{document.documentElement.classList.add("dark")}catch(e2){}}
})();`;
}
