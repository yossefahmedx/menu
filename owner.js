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
  if(LANG === "en") startTranslating();
}
export async function setLang(next){
  LANG = next === "en" ? "en" : "ar";
  applyLang();
  try{
    if(SHOP && FS && setDocFn) await setDocFn(SHOP, {lang: LANG}, {merge:true});
  }catch(e){}
  setTimeout(function(){ location.reload(); }, 150);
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

/* ---------- the words ----------
   One dictionary for the three owner screens, keyed by the Arabic the pages are
   written in, so a term reads the same on every screen. The English is written as
   a shop would say it, not as a literal gloss. */
const EN = {
  "لوحة المطعم":"Restaurant dashboard",
  "لوحة الإدارة":"Admin",
  "المطاعم · التجربة والاشتراك":"Restaurants · Trial & billing",
  "امسح الباقي":"Clear the rest",
  "واتساب":"WhatsApp",
  "شاشة المطبخ":"Kitchen screen",
  "شاشة المطبخ · النخلة":"Kitchen · Al Nakhla",
  "الطلبات":"Orders",
  "المنيو والأسعار":"Menu & prices",
  "التقييمات":"Ratings",
  "الإدارة":"Admin",
  "متصل":"Connected",
  "مش متصل":"Offline",
  "خروج":"Sign out",
  "الدخول بحساب Google":"Sign in with Google",
  "ادخل بحساب المطعم مرة واحدة على الجهاز ده، وبعد كده هتفضل مفتوحة لوحدها.":"Sign in with the restaurant account once on this device. It stays signed in after that.",
  "الدخول ما تمّش — جرّب تاني":"Sign-in didn't go through - try again",
  "الحساب ده مش على مطعم":"This account isn't on this restaurant",
  "الحساب ده مش أدمن.":"This account isn't an admin.",

  "مفيش طلبات مفتوحة دلوقتي. أول ما حد يطلب هتلاقيه هنا على طول.":"No open orders right now. A new one lands here the moment it's placed.",
  "مفيش طلبات مفتوحة دلوقتي · أول ما طلب يوصل هيظهر هنا بصوت":"No open orders. A new one appears here with a sound.",
  "الطلبات بتوصل هنا لحظة ما تتطلب. دوس «بدأت» لما تبدأ تحضرها، و«تم التسليم» لما تخرج.":"Orders land here the moment they're placed. Tap Started when you begin, Served when it leaves the pass.",
  "بدأت":"Started",
  "في الطريق":"On the way",
  "خلصت":"Done",
  "تم التسليم":"Served",
  "بدأت التحضير":"Started",
  "ترابيزة":"Table",
  "دليفري":"Delivery",
  "استلام":"Pickup",
  "حساب":"Bill",
  "ويتر":"Waiter",
  "ويتر · من غير ترابيزة":"Waiter · no table",
  "حساب · من غير ترابيزة":"Bill · no table",
  "تم":"Done",
  "الاسم":"Name",
  "ملاحظات":"Notes",
  "من":"waiting",
  "لسه واصل":"just in",
  "من دقيقة":"waiting 1 min",
  "من دقيقتين":"waiting 2 min",
  "دقايق":"min",
  "دقيقة":"min",
  "د":"min",
  "آخر طلب وصل قبل":"Last order arrived",
  "النت وقع — الشاشة مش بتستقبل طلبات":"Connection lost - the screen is not receiving orders",
  "بنجرّب نوصل تاني لوحدنا":"Reconnecting on our own",
  "طلب جديد":"New order",

  "صنف واحد":"1 item",
  "صنفين":"2 items",
  "أصناف":"items",
  "صنف":"items",
  "طلب واحد مفتوح":"1 open order",
  "طلبين مفتوحين":"2 open orders",
  "طلبات مفتوحة":"open orders",
  "طلب مفتوح":"open order",
  "يوم":"day",
  "يومين":"2 days",
  "أيام":"days",

  "الأصناف":"Items",
  "صنف جديد":"New item",
  "تعديل الصنف":"Edit item",
  "الاسم بالعربي":"Name (Arabic)",
  "السعر":"Price",
  "الوحدة":"Unit",
  "الوحدة (لو مخصص)":"Unit (if custom)",
  "أقل كمية":"Minimum quantity",
  "الزيادة كل":"Increment",
  "الوصف بالعربي":"Description (Arabic)",
  "صورة (لينك)":"Image (link)",
  "أحجام أو أوزان":"Sizes or weights",
  "إضافات":"Extras",
  "السعر اتغير":"Price updated",
  "الصنف اتقفل":"Item marked sold out",
  "الصنف رجع":"Item back on",
  "الصنف اتمسح":"Item deleted",
  "الصنف اتضاف":"Item added",
  "الصنف اتعدل":"Item updated",
  "الاسم والسعر مطلوبين":"Name and price are required",
  "الترتيب اتغير":"Order updated",
  "اتحفظ":"Saved",
  "مش عارف أحفظ — جرّب تاني":"Couldn't save - try again",
  "خلص":"Sold out",
  "تعديل":"Edit",
  "فوق":"Up",
  "تحت":"Down",
  "مسح":"Delete",
  "قطعة":"piece",
  "كيلو":"kg",
  "نص كيلو":"½ kg",
  "ربع كيلو":"¼ kg",
  "علبة":"box",
  "كوب":"cup",
  "صحن":"plate",
  "مخصص…":"Custom…",
  "بدون وحدة":"No unit",
  "صغير":"Small",
  "الحجم ده خلص":"This size is sold out",
  "لبن زيادة":"Extra milk",

  "السطر تحت الاسم (عربي)":"Line under the name (Arabic)",
  "رقم الواتساب (بدون +)":"WhatsApp number (no +)",
  "عدد الترابيزات (0 = استلام فقط)":"Number of tables (0 = pickup only)",
  "العملة":"Currency",
  "وقت التحضير (دقايق)":"Prep time (minutes)",
  "صورة الغلاف (لينك)":"Cover image (link)",
  "العنوان":"Address",
  "لون البراند":"Brand colour",
  "المارك":"Mark",
  "إعدادات المطعم اتحفظت":"Restaurant settings saved",

  "الاشتراك شغال لحد":"Active until",
  "التجربة فاضل فيها":"Trial left",
  "الاشتراك وقف — الطلبات الجديدة مش بتوصل، والمنيو لسه ظاهر للزبون. كلّم":"Subscription paused - new orders aren't arriving, the menu is still live for guests. Message",
  "وهنفعّله في نفس اليوم.":"and we'll switch it back on the same day.",
  "واتساب":"WhatsApp",

  "دوّر بالاسم أو اللينك أو الرقم…":"Search by name, link or number…",
  "اكتب اللينك وسبب الباقي":"Enter the link and why it's left over",
  "اكتب لينك المطعم الأول":"Enter the restaurant link first",
  "مسح الناتج":"Clear the leftovers",
  "شغال":"Active",
  "موقوف":"Paused",
  "بيخلص في 7 أيام":"Renews within 7 days",
  "مدفوع":"Paid",
  "تجربة":"Trial",
  "من غير تواريخ":"No dates",
  "فاضل":"left:",
  "شغال لحد":"Active until",
  "وقف من":"Paused since",
  "لسه محدش كتب تواريخ":"No dates entered yet",
  "الإنشاء:":"Created:",
  "آخر التجربة:":"Last trial:",
  "مدفوع لحد:":"Paid until:",
  "+30 يوم":"+30 days",
  "+14 يوم تجربة":"+14 trial days",
  "تعديل التواريخ":"Edit dates",
  "حفظ التواريخ":"Save dates",
  "تاريخ الإنشاء":"Created on",
  "حذف المطعم":"Delete restaurant",
  "متأكد؟ دوس تاني":"Sure? Tap again",
  "دوس تاني عشان تحذف":"Tap again to delete",
  "المطعم اتحذف":"Restaurant deleted",
  "مش عارف أحذف —":"Couldn't delete -",
  "التواريخ اتحفظت":"Dates saved",
  "رجعت زي ما كانت":"Put back as it was",
  "مش عارف أرجّع —":"Couldn't undo -",
  "اتزادت 14 يوم تجربة":"14 trial days added",
  "اتسجل شهر مدفوع":"One month recorded as paid",
  "رجّع":"Undo",
  "إزاي بيشتغل؟":"How it works",
  "اقفل الشرح":"Close",
  "التجربة 14 يوم من يوم الإنشاء، والتحصيل يدوي — مفيش حاجة هنا بتلمس فلوس.":"The trial is 14 days from creation and billing is manual - nothing here touches money.",
  "التجربة بتبدأ من يوم إنشاء المطعم، وبتخلص بعد":"The trial starts the day the restaurant is created and runs",
  "من غير أي أيام سماح.":"with no grace days.",
  "لو مطعم صرف تجربته وهو لسه بيجهّز، دوس":"If a restaurant used up its trial while still setting up, tap",
  "— الزر ده معمول للحالة دي بالظبط.":"- that button exists for exactly this case.",
  "فضل:":"Left over:",
  "اتنضف":"Cleared",
  "مش عارف أقرا المطاعم —":"Couldn't read the restaurants -",
  "مش عارف أحفظ —":"Couldn't save -",
  "خطأ":"Error",
  "الكود":"Code",
  "الكود الأول.":"the code first.",
  "مش عارف أفتح جوجل:":"Couldn't open Google:",
  "الكود مش موجود.":"That code doesn't exist.",
  "الكود ده لمطعم تاني.":"That code belongs to another restaurant.",
  "الكود ده اتستخدم قبل كده.":"That code has already been used.",
  "الكود انتهت صلاحيته.":"That code has expired.",
  "مش عارف أربط:":"Couldn't connect:",
  "مش عارف أحدّث الطلب":"Couldn't update the order"
};

/* sentences that carry a number inside one text node */
const MONTHS = {"يناير":"January","فبراير":"February","مارس":"March","أبريل":"April","مايو":"May","يونيو":"June",
  "يوليو":"July","أغسطس":"August","سبتمبر":"September","أكتوبر":"October","نوفمبر":"November","ديسمبر":"December"};

/* composed sentences: the number or the date sits inside the same text node */
const PATTERNS = [
  [/^من (\d+) دقايق$/, "waiting $1 min"],
  [/^من (\d+) دقيقة$/, "waiting $1 min"],
  [/^آخر طلب وصل قبل (\d+) دقيقة$/, "Last order arrived $1 min ago"],
  [/^(ويتر|حساب) · ترابيزة (.*) · (\d+) د$/, "CALL"],
  [/^(ويتر|حساب) · ترابيزة ?(.*)$/, "CALL2"],
  [/^(\d+) د$/, "$1 min"],
  [/^التجربة فاضل فيها (\d+) يوم — لحد (\d+) (\S+)\.?$/, "Trial: $1 days left - until $2 $3"],
  [/^الاشتراك شغال لحد (\d+) (\S+)$/, "Active until $1 $2"],
  [/^فاضل (\d+) يوم$/, "$1 days left"],
  [/^بيخلص في 7 أيام (\d+)$/, "Renews within 7 days ($1)"],
  [/^شغال (\d+)$/, "Active ($1)"],
  [/^موقوف (\d+)$/, "Paused ($1)"]
];
function months(str){ return str.replace(/[\u0600-\u06FF]+/g, function(w){ return MONTHS[w] || w; }); }

function en(text){
  const raw = text;
  const trimmed = String(text).trim();
  if(!trimmed) return raw;
  let out = null;
  for(const p of PATTERNS){
    const m = trimmed.match(p[0]);
    if(!m) continue;
    if(p[1] === "CALL"){
      out = (m[1] === "حساب" ? "Bill" : "Waiter") + " · Table " + m[2] + " · " + m[3] + " min";
    }else if(p[1] === "CALL2"){
      out = (m[1] === "حساب" ? "Bill" : "Waiter") + " · Table " + (m[2] || "—");
    }else{
      out = months(p[1].replace(/\$(\d)/g, function(_, i){ return m[+i]; }));
    }
    break;
  }
  if(out == null && Object.prototype.hasOwnProperty.call(EN, trimmed)) out = EN[trimmed];
  if(out == null) return raw;
  return raw.replace(trimmed, out);
}

const ATTRS = ["placeholder", "aria-label", "title"];
function translateTree(root){
  if(LANG !== "en" || !root) return;
  const doc = root.ownerDocument || document;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  const nodes = [];
  while(walker.nextNode()) nodes.push(walker.currentNode);
  for(const n of nodes){
    const parent = n.parentElement;
    if(!parent || /^(SCRIPT|STYLE)$/.test(parent.tagName)) continue;
    const next = en(n.nodeValue);
    if(next !== n.nodeValue) n.nodeValue = next;
  }
  if(root.querySelectorAll){
    for(const el of root.querySelectorAll("*")){
      for(const a of ATTRS){
        const v = el.getAttribute(a);
        if(v){ const nv = en(v); if(nv !== v) el.setAttribute(a, nv); }
      }
    }
  }
}

let observer = null;
function startTranslating(){
  if(LANG !== "en" || observer || !document.body) return;
  translateTree(document.body);
  observer = new MutationObserver(function(muts){
    for(const m of muts){
      if(m.type === "childList"){
        m.addedNodes.forEach(function(n){
          if(n.nodeType === 1) translateTree(n);
          else if(n.nodeType === 3){ const v = en(n.nodeValue); if(v !== n.nodeValue) n.nodeValue = v; }
        });
      } else if(m.type === "characterData"){
        const v = en(m.target.nodeValue); if(v !== m.target.nodeValue) m.target.nodeValue = v;
      }
    }
  });
  observer.observe(document.body, {childList:true, subtree:true, characterData:true});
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
