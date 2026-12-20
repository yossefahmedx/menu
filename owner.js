/* owner.js - the one place for what every owner screen needs.
   Today: the palette (light + a dark derived from the shop's own colours).
   Next: the shop-level language. Nothing else belongs here. */

const KEY = "nk_owner_theme";

/* ---------- colour ---------- */
function toRgb(v){
  const m = String(v).match(/rgba?\(([^)]+)\)/);
  if(!m) return null;
  const p = m[1].split(",").map(x => parseFloat(x));
  return {r:p[0], g:p[1], b:p[2], a:p.length > 3 ? p[3] : 1};
}
function rgbToHsl({r,g,b}){
  r/=255; g/=255; b/=255;
  const mx = Math.max(r,g,b), mn = Math.min(r,g,b), d = mx - mn;
  let h = 0, s = 0;
  const l = (mx + mn) / 2;
  if(d){
    s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    if(mx === r) h = ((g - b) / d + (g < b ? 6 : 0));
    else if(mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return {h, s, l};
}
function hsl(h, s, l){
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  return `hsl(${Math.round(h)} ${Math.round(s*100)}% ${Math.round(l*100)}%)`;
}
function readVar(name){
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const rgb = toRgb(v);
  if(rgb) return rgbToHsl(rgb);
  /* the page may declare hex in the stylesheet; let the browser resolve it */
  const probe = document.createElement("span");
  probe.style.color = v || "transparent";
  probe.style.display = "none";
  document.body.appendChild(probe);
  const got = toRgb(getComputedStyle(probe).color);
  probe.remove();
  return got ? rgbToHsl(got) : null;
}

/* the dark theme is derived from the shop's own paper, ink and accent, so a shop
   with a different accent gets a dark that belongs to it - never a fixed black */
function darkPalette(){
  const paper = readVar("--paper"), ink = readVar("--ink"), accent = readVar("--accent");
  const p = paper || {h:34, s:.42, l:.93};
  const i = ink || {h:30, s:.18, l:.08};
  const a = accent || {h:9, s:.63, l:.43};
  const out = {
    "--paper":  hsl(p.h, Math.min(p.s, .18), .07),
    "--paper2": hsl(p.h, Math.min(p.s, .18), .10),
    "--card":   hsl(p.h, Math.min(p.s, .16), .11),
    "--ink":    hsl(p.h, Math.min(p.s, .12), .96),
    "--ink2":   hsl(p.h, Math.min(p.s, .10), .80),
    "--ink3":   hsl(p.h, Math.min(p.s, .08), .62),
    "--line":   hsl(p.h, Math.min(p.s, .14), .15),
    /* the accent is lifted for dark only: on dark paper the shop's own accent goes muddy */
    "--accent": hsl(a.h, Math.max(a.s, .42), Math.max(a.l, .54)),
    "--accent-soft": hsl(a.h, Math.max(a.s, .35), .18),
    "--ok":     hsl(140, .40, .52),
    "--warn":   hsl(38, .62, .55)
  };
  return out;
}

let dark = null;
function paint(){
  const root = document.documentElement;
  if(document.documentElement.dataset.theme === "dark"){
    if(!dark) dark = darkPalette();
    for(const k in dark) root.style.setProperty(k, dark[k]);
    root.style.colorScheme = "dark";
  }else{
    for(const k in dark || {}) root.style.removeProperty(k);
    root.style.colorScheme = "light";
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if(meta) meta.setAttribute("content", document.documentElement.dataset.theme === "dark" ? "#141110" : meta.dataset.light || "#F7F1E6");
}

export function setTheme(mode){
  document.documentElement.dataset.theme = mode === "dark" ? "dark" : "light";
  try{ localStorage.setItem(KEY, mode === "dark" ? "dark" : "light"); }catch(e){}
  paint();
  document.dispatchEvent(new CustomEvent("owner:theme", {detail: mode}));
}
export function theme(){ return document.documentElement.dataset.theme === "dark" ? "dark" : "light"; }

/* ---------- the button ---------- */
const SUN = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4L17 7M7 17l-1.6 1.6"/></svg>';
const MOON = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M20 14.4A8.4 8.4 0 1 1 9.6 4a6.7 6.7 0 0 0 10.4 10.4Z"/></svg>';

function mount(){
  const host = document.querySelector("header .right") || document.querySelector("header") || document.body;
  if(!host || document.getElementById("themeBtn")) return;
  const b = document.createElement("button");
  b.id = "themeBtn";
  b.type = "button";
  b.setAttribute("aria-label", "الوضع الليلي");
  b.style.cssText = "display:inline-grid;place-items:center;width:34px;height:34px;border-radius:999px;" +
    "border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;flex:none";
  const draw = () => { b.innerHTML = theme() === "dark" ? SUN : MOON; };
  b.addEventListener("click", () => { setTheme(theme() === "dark" ? "light" : "dark"); draw(); });
  host.appendChild(b);
  document.addEventListener("owner:theme", draw);
  draw();
}


/* ---------- language: the shop's, not this browser's ---------- */
let LANG = "ar", DICT = null, SHOP = null, FS = null, getDocFn = null, setDocFn = null;
export function lang(){ return LANG; }
export function t(key){
  if(!DICT) return key;
  const row = DICT[key];
  if(!row) return key;
  return row[LANG] != null ? row[LANG] : (row.ar != null ? row.ar : key);
}
function applyLang(){
  document.documentElement.lang = LANG;
  document.documentElement.dir = LANG === "ar" ? "rtl" : "ltr";
  document.body.classList.toggle("lang-en", LANG === "en");
  document.dispatchEvent(new CustomEvent("owner:lang", {detail: LANG}));
}
export async function setLang(next){
  LANG = next === "en" ? "en" : "ar";
  applyLang();
  try{
    if(SHOP && FS && setDocFn) await setDocFn(SHOP, {lang: LANG}, {merge:true});
  }catch(e){}
}
/* pages call this once they have firestore ready and a shop document */
export async function initLang({shop, getDoc, setDoc, dict}){
  SHOP = shop; FS = true; getDocFn = getDoc; setDocFn = setDoc; DICT = dict;
  try{
    const snap = await getDoc(shop);
    if(snap && snap.exists && snap.exists() && snap.data().lang) LANG = snap.data().lang === "en" ? "en" : "ar";
  }catch(e){}
  applyLang();
  mountLang();
  return LANG;
}
function mountLang(){
  if(document.body.dataset.langControl !== "on") return;   /* dashboard only */
  const host = document.querySelector("header .right") || document.querySelector("header");
  if(!host || document.getElementById("langBtn")) return;
  const b = document.createElement("button");
  b.id = "langBtn"; b.type = "button";
  b.style.cssText = "display:inline-grid;place-items:center;height:34px;padding:0 12px;border-radius:999px;" +
    "border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;flex:none;" +
    "font:inherit;font-size:12.5px;font-weight:700;letter-spacing:.04em";
  const draw = () => { b.textContent = LANG === "ar" ? "EN" : "ع"; };
  b.addEventListener("click", () => { setLang(LANG === "ar" ? "en" : "ar"); draw(); });
  host.appendChild(b);
  document.addEventListener("owner:lang", draw);
  draw();
}

function start(){
  let saved = null;
  try{ saved = localStorage.getItem(KEY); }catch(e){}
  if(saved === "dark") document.documentElement.dataset.theme = "dark";
  else if(!saved) document.documentElement.dataset.theme = "light";
  else document.documentElement.dataset.theme = saved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if(meta) meta.dataset.light = meta.getAttribute("content") || "#F7F1E6";
  paint();
  if(document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
}

start();
