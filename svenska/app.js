{
// ---------- Grundlagen ----------
const KEY = "svenska-hub-v2", DAY = 864e5, INTERVALS = [0, 1, 3, 7, 14, 30];
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const norm = (t) => t.toLowerCase().replace(/[.,!?…:;"„“]/g, "").replace(/\s+/g, " ").trim();
const LEVELS = [
  { name: "Anfänger", tag: "Start", st: LEVEL0, can: "Grüßen, bestellen, nach dem Weg fragen, Zahlen und Preise verstehen. Deine ersten 145 Wörter." },
  { name: "Niveau A", tag: "A", st: LEVELA, can: "Von deinem Tag erzählen, von gestern und von Plänen. Fahrkarten kaufen, telefonieren, beim Arzt zurechtkommen." },
  { name: "Niveau B", tag: "B", st: LEVELB, can: "Deine Meinung sagen und begründen, Geschichten erzählen, über Arbeit, Wohnen und Nachrichten sprechen." },
  { name: "Wortschatz", tag: "Wortschatz", st: WORDPACKS, can: "", hidden: true }];
const ALLW = [];
LEVELS.forEach((lv, li) => lv.st.forEach((st) => st.words.forEach((w, wi) => ALLW.push({ key: st.id + ":" + wi, st, li, sv: w[0], de: w[1], tip: w[2] || "" }))));
const WBY = Object.fromEntries(ALLW.map((w) => [w.key, w]));
const ALLST = LEVELS.flatMap((lv) => lv.st);

function blank() { return { w: {}, done: {}, pos: {}, speed: 1, level: 0, upd: 0 }; }
function clean(s) {
  const b = blank();
  if (!s || typeof s !== "object") return b;
  for (const [k, v] of Object.entries(s.w || {})) if (WBY[k] && v && typeof v.b === "number") b.w[k] = { b: v.b, d: Number(v.d) || 0 };
  for (const st of ALLST) { if (s.done && s.done[st.id]) b.done[st.id] = true; if (s.pos && typeof s.pos[st.id] === "number") b.pos[st.id] = s.pos[st.id]; }
  b.speed = [0, 1, 2].includes(s.speed) ? s.speed : s.slow ? 0 : 1; b.level = [0, 1, 2].includes(s.level) ? s.level : 0; b.upd = Number(s.upd) || 0;
  return b;
}
let S = (() => { try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return blank(); } })();
let STATIONS = LEVELS[S.level].st;

let dbDoc = null, timer = null, writing = false, again = false;
function save() {
  S.upd = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  clearTimeout(timer); timer = setTimeout(push, 1000);
}
async function push() {
  if (!dbDoc) return;
  if (writing) { again = true; return; }
  writing = true;
  try { await dbDoc.set({ state: S }); } catch (e) {}
  writing = false;
  if (again) { again = false; push(); }
}

// ---------- Fähigkeiten der Seite ----------
let TT = null, DI = null, SM = null, micOff = false, micTarget = null, micState = "idle";
const use = (n) => (window.claude && window.claude.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null));
async function connect() {
  use("tts").then((t) => { if (t) { TT = t; speedLabel(); } });
  use("sample").then((s) => { if (s) { SM = s; if (needsSample()) render(false); } });
  use("dictation").then((d) => {
    if (!d) return;
    DI = d;
    d.onFinal(({ text }) => {
      const f = micTarget && document.getElementById(micTarget);
      if (!f) return;
      f.value = f.value ? f.value + text : text.trimStart();
      f.dispatchEvent(new Event("input", { bubbles: true }));
    });
    d.onPartial(({ text }) => { const p = $("#sayPartial"); if (p) p.textContent = text; });
    d.onState(({ state, reason }) => {
      micState = state;
      if (state === "idle" && (reason === "unavailable" || reason === "not_granted")) micOff = true;
      document.querySelectorAll("[data-mic]").forEach((b) => { b.classList.toggle("live", state !== "idle"); b.textContent = state === "idle" ? "Sprechen" : "Ich höre zu … fertig"; });
      if (state === "idle") { const p = $("#sayPartial"); if (p) p.textContent = ""; if (micOff) render(false); }
    });
    if (needsMic()) render(false);
  });
  try {
    const [db, user] = await Promise.all([use("db"), use("user")]);
    if (!db || !user) return;
    const id = await user.id();
    if (!id) return;
    dbDoc = db.collection("data/users/" + id).doc("hub-progress");
    const snap = await dbDoc.get();
    const remote = snap.exists ? clean((snap.data() || {}).state) : null;
    if (remote && remote.upd > S.upd) {
      S = remote; STATIONS = LEVELS[S.level].st;
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
      if (!location.hash.startsWith("#station-")) route();
      speedLabel();
    } else if (S.upd > 0) push();
    window.__synced = true;
  } catch (e) {}
}

function grade(key, right) {
  const cur = S.w[key];
  if (right) { const b = Math.min((cur ? cur.b : -1) + 1, INTERVALS.length - 1); S.w[key] = { b, d: Date.now() + INTERVALS[b] * DAY }; }
  else S.w[key] = { b: 0, d: Date.now() };
  save();
}
const due = () => ALLW.filter((w) => S.w[w.key] && S.w[w.key].d <= Date.now());
const sure = (st) => st.words.filter((w, wi) => { const s = S.w[st.id + ":" + wi]; return s && s.b >= 2; }).length;

// ---------- Sprechen lassen ----------
const hasSynth = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
const canSpeak = () => true;
let voices = [], gen = 0;
// Eine feste Stimme: einmal gewählt, wird sie gespeichert und immer wieder genommen.
const VKEY = "svenska-voice", EKEY = "svenska-engine";
let voiceName = null, engine = "device";
try { voiceName = localStorage.getItem(VKEY); engine = localStorage.getItem(EKEY) || "device"; } catch (e) {}
const RANK = ["alva", "klara", "oskar", "google", "microsoft"];
function rank(v) { const n = v.name.toLowerCase(), i = RANK.findIndex((r) => n.includes(r)); return (i < 0 ? 9 : i) * 10 + (v.localService ? 0 : 1) + (/enhanced|premium|erweitert/i.test(v.name) ? -5 : 0); }
function loadVoices() {
  try {
    voices = speechSynthesis.getVoices().filter((v) => /^sv/i.test(v.lang)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    if (voices.length && !voices.some((v) => v.name === voiceName)) { voiceName = voices[0].name; try { localStorage.setItem(VKEY, voiceName); } catch (e) {} }
  } catch (e) {}
}
if (hasSynth) { loadVoices(); try { speechSynthesis.addEventListener("voiceschanged", () => { loadVoices(); if (current() === "wissen" || current() === "start") render(false); }); } catch (e) {} }
const mainVoice = () => voices.find((v) => v.name === voiceName) || voices[0] || null;
const otherVoice = () => voices.find((v) => v !== mainVoice()) || mainVoice();
const useClaudeVoice = () => !!TT;

// ---------- Feste Aufnahmen: jeder Text klingt immer gleich ----------
let AIDX = null, actx = null, curSrc = null;
const ABUF = new Map(), SPK = ["s", "n", "f"];
const AIDXP = fetch("audio/index.json").then((r) => (r.ok ? r.json() : null)).then((j) => { AIDX = j; return j; }).catch(() => null);
const akey = (t) => String(t).replace(/…/g, "").replace(/\s+/g, " ").trim();
function actxGet() {
  if (!actx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    actx = new C();
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
  }
  if (actx.state === "suspended") actx.resume().catch(() => {});
  return actx;
}
function loadBuf(file) {
  if (ABUF.has(file)) return ABUF.get(file);
  const c = actxGet();
  const p = fetch("audio/" + file).then((r) => { if (!r.ok) throw new Error("fehlt"); return r.arrayBuffer(); })
    .then((b) => new Promise((res, rej) => c.decodeAudioData(b, res, rej)));
  ABUF.set(file, p); p.catch(() => ABUF.delete(file));
  if (ABUF.size > 14) ABUF.delete(ABUF.keys().next().value);
  return p;
}
function prefetchGroup(g) { if (AIDX && actxGet()) loadBuf(SPK[S.speed] + "-" + g + ".mp3").catch(() => {}); }
function playClip(t, done) {
  const e = AIDX && AIDX[akey(t)], sp = SPK[S.speed], seg = e && e[sp], c = seg && actxGet();
  if (!c) return false;
  const g = gen;
  loadBuf(sp + "-" + e.g + ".mp3").then((buf) => {
    if (g !== gen) return;
    const src = c.createBufferSource();
    src.buffer = buf; src.connect(c.destination);
    src.onended = () => { if (curSrc === src) curSrc = null; done(); };
    curSrc = src;
    src.start(0, Math.max(0, seg[0] - 0.04), seg[1] + 0.12);
  }).catch(() => liveSpeak(t, done));
  return true;
}
function speak(text, who, onend) {
  const g = gen, done = () => { if (g === gen && onend) onend(); };
  if (AIDX) { if (playClip(text, done)) return; }
  else { actxGet(); AIDXP.then(() => { if (g !== gen) return; if (!playClip(text, done)) liveSpeak(text, done); }); return; }
  liveSpeak(text, done);
}
// Nur für Texte ohne Aufnahme, etwa freie Antworten im Rollenspiel
function liveSpeak(text, done) {
  const t = String(text).replace(/…/g, "");
  if (useClaudeVoice()) { TT.speak(t, { language: "sv", voice: "rounded", rate: [0.75, 1, 1.3][S.speed] }).then(done, done); return; }
  if (!hasSynth) { done(); return; }
  try {
    if (!voices.length) loadVoices();
    const u = new SpeechSynthesisUtterance(t);
    const v = mainVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "sv-SE";
    u.pitch = 1;
    u.rate = [0.7, 0.95, 1.2][S.speed];
    u.onend = done; u.onerror = done;
    speechSynthesis.speak(u);
  } catch (e) { done(); }
}
function stopSpeak() {
  gen++;
  if (curSrc) { try { curSrc.onended = null; curSrc.stop(); } catch (e) {} curSrc = null; }
  if (TT && useClaudeVoice()) try { TT.stop(); } catch (e) {}
  if (hasSynth) try { speechSynthesis.cancel(); } catch (e) {}
}
function speakSeq(lines, onLine) {
  stopSpeak();
  let i = 0;
  const next = () => {
    if (i >= lines.length) { onLine && onLine(-1); return; }
    const idx = i++; onLine && onLine(idx);
    speak(lines[idx][1], lines[idx][0], () => setTimeout(next, 350));
  };
  next();
}
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" style="fill:none;stroke:var(--accent);stroke-width:2;stroke-linecap:round"/></svg>';
const playBtn = (text, who) => canSpeak() ? '<button class="play" type="button" data-say="' + esc(text) + '"' + (who ? ' data-who="' + who + '"' : "") + ' aria-label="Anhören">' + PLAY + "</button>" : "";
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-say]");
  if (!b) return;
  e.stopPropagation(); stopSpeak();
  b.classList.add("on"); speak(b.dataset.say, b.dataset.who || "A", () => b.classList.remove("on"));
});
const SPEEDS = ["langsam", "normal", "schnell"];
function speedLabel() { document.querySelectorAll("[data-speedcycle]").forEach((x) => { x.textContent = "Tempo: " + SPEEDS[S.speed]; }); }
speedLabel();

// ---------- Hell und Dunkel ----------
const THEMEKEY = "svenska-theme";
const sysDark = () => { try { return window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) { return false; } };
function applyTheme(t) {
  if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
  const dark = (document.documentElement.getAttribute("data-theme") || (sysDark() ? "dark" : "light")) === "dark";
  const b = $("#themeBtn");
  b.setAttribute("aria-label", dark ? "Zu hell wechseln" : "Zu dunkel wechseln");
  b.title = b.getAttribute("aria-label");
  b.innerHTML = dark
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
}
let savedTheme = null;
try { savedTheme = localStorage.getItem(THEMEKEY); } catch (e) {}
applyTheme(savedTheme);
$("#themeBtn").addEventListener("click", () => {
  const dark = (document.documentElement.getAttribute("data-theme") || (sysDark() ? "dark" : "light")) === "dark";
  const t = dark ? "light" : "dark";
  try { localStorage.setItem(THEMEKEY, t); } catch (e) {}
  applyTheme(t);
});
try { window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(null)); } catch (e) {}

// ---------- Vergleich: Gesagtes und Ziel ----------
const NUM = { "1": "ett", "2": "två", "3": "tre", "4": "fyra", "5": "fem", "6": "sex", "7": "sju", "8": "åtta", "9": "nio", "10": "tio", "20": "tjugo", "30": "trettio", "50": "femtio", "100": "hundra" };
const fold = (w) => w.replace(/å/g, "a").replace(/ä/g, "a").replace(/ö/g, "o").replace(/é/g, "e");
const toks = (t) => norm(t).replace(/(^| )i (dag|morgon|kväll|morse|går)(?= |$)/g, "$1i$2").split(" ").filter(Boolean).map((w) => fold(NUM[w] || w));
function lev(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: n + 1 }, (x, j) => j);
  for (let i = 1; i <= m; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= n; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return d[n];
}
function compare(target, said) {
  const raw = target.split(" ").filter((w) => norm(w)), tt = raw.map((w) => toks(w)[0] || ""), st = toks(said), used = new Set();
  const marks = raw.map((w, i) => {
    const t = tt[i], tol = t.length >= 6 ? 2 : t.length >= 3 ? 1 : 0;
    let hit = -1;
    st.forEach((s, j) => { if (hit < 0 && !used.has(j) && (s === t || lev(s, t) <= tol)) hit = j; });
    if (hit >= 0) used.add(hit);
    return { w, ok: hit >= 0 };
  });
  const ratio = marks.length ? marks.filter((m) => m.ok).length / marks.length : 0;
  return { marks, ratio, empty: !st.length };
}

// ---------- Aussprache: Regeln markieren, Ausnahmen zeigen ----------
const RULES = {
  sj: ["sj, stj, skj", "ein gehauchtes „sch“, weit hinten im Mund", "sju"],
  sk: ["sk vor e, i, y, ä, ö", "klingt wie sj, ein gehauchtes „sch“", "skön"],
  k: ["k vor e, i, y, ä, ö", "weich, wie „ch“ in „ich“", "köpa"],
  tj: ["tj und kj", "wie „ch“ in „ich“", "tjugo"],
  g: ["g vor e, i, y, ä, ö", "wie j", "göra"],
  j: ["hj, dj, lj, gj", "wie j, der erste Buchstabe bleibt stumm", "hjälp"],
  rs: ["rs", "wie „sch“", "mars"],
  aa: ["å", "wie o in „Ofen“", "två"]};
function mark(text) {
  const s = String(text), low = s.toLowerCase(), isL = (c) => !!c && /[a-zåäöéü]/.test(c), soft = (c) => !!c && "eiyäö".includes(c);
  let out = "", i = 0;
  while (i < s.length) {
    const start = !isL(low[i - 1]), r2 = low.substr(i, 2), r3 = low.substr(i, 3), c = low[i];
    let m = 0, id = "";
    if (r3 === "skj" || r3 === "stj") { m = 3; id = "sj"; }
    else if (r2 === "sj") { m = 2; id = "sj"; }
    else if (start && r2 === "sk" && soft(low[i + 2])) { m = 2; id = "sk"; }
    else if (start && (r2 === "tj" || r2 === "kj")) { m = 2; id = "tj"; }
    else if (start && ["hj", "dj", "lj", "gj"].includes(r2)) { m = 2; id = "j"; }
    else if (start && c === "k" && soft(low[i + 1])) { m = 1; id = "k"; }
    else if (start && c === "g" && soft(low[i + 1])) { m = 1; id = "g"; }
    else if (r2 === "rs") { m = 2; id = "rs"; }
    else if (c === "å") { m = 1; id = "aa"; }
    if (m) { out += '<span class="rule" role="button" tabindex="0" data-rule="' + id + '">' + esc(s.substr(i, m)) + '</span>'; i += m; }
    else { out += esc(s[i]); i++; }
  }
  return out;
}
const PRON = { och: "ock", jag: "ja", de: "dom", dem: "dom", mig: "mej", dig: "dej", sig: "sej", "är": "e", det: "de", vad: "va", med: "me",
  "någon": "nån", "något": "nåt", "några": "nåra", sedan: "sen", mycket: "mücke", kanske: "kansche", "också": "också", "göteborg": "jöteborj",
  morgon: "morron", morgonen: "morronen", fyrtio: "förti", roligt: "rulit" };
function pron(text) {
  const out = [], seen = new Set(), add = (a, b) => { if (!seen.has(a)) { seen.add(a); out.push([a, b]); } };
  let rest = " " + norm(String(text)) + " ";
  if (rest.includes(" god morgon ")) { add("god morgon", "gomorron"); rest = rest.replace(/ god morgon /g, " "); }
  if (rest.includes(" god kväll ")) { add("god kväll", "gokväll"); rest = rest.replace(/ god kväll /g, " "); }
  rest.split(" ").forEach((t) => {
    if (!t) return;
    if (PRON[t]) add(t, PRON[t]);
    else if (/ligt$/.test(t) && t.length > 5) add(t, t.replace(/ligt$/, "lit"));
    else if (/^(tret|fem|sex|sjut|åt|nit)tio/.test(t)) add(t, t.replace("tio", "ti"));
  });
  return out;
}
function pronLine(text) {
  const p = pron(text);
  return p.length ? '<p class="pron"><span class="pl">im Alltag</span> ' + p.map((x) => '<span class="pr"><b>' + esc(x[0]) + '</b> „' + esc(x[1]) + '“</span>').join(" ") + '</p>' : "";
}
let tipTimer = null;
function showRule(id) {
  const r = RULES[id], el = $("#ruleTip");
  if (!r || !el) return;
  el.innerHTML = '<b class="sv">' + esc(r[0]) + '</b> ' + esc(r[1]) + '. <span class="muted">Beispiel: ' + esc(r[2]) + '</span>';
  el.hidden = false; clearTimeout(tipTimer); tipTimer = setTimeout(() => { el.hidden = true; }, 5000);
}
document.addEventListener("click", (e) => { const r = e.target.closest("[data-rule]"); if (r) { e.stopPropagation(); showRule(r.dataset.rule); } }, true);
document.addEventListener("keydown", (e) => { const r = e.target.closest && e.target.closest("[data-rule]"); if (r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); showRule(r.dataset.rule); } });
// ---------- Bildchen für die Stationen ----------
const IC = {
  bubble: '<path d="M10 11h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H22l-8 7v-7h-4a4 4 0 0 1-4-4V15a4 4 0 0 1 4-4z" class="f-s"/><circle cx="17" cy="22" r="2" class="f-i"/><circle cx="24" cy="22" r="2" class="f-i"/><circle cx="31" cy="22" r="2" class="f-i"/>',
  person: '<circle cx="24" cy="16" r="7" class="f-s"/><path d="M11 40c1-8 6-12 13-12s12 4 13 12z" class="f-c"/>',
  coins: '<ellipse cx="19" cy="31" rx="11" ry="5" class="f-y"/><path d="M8 31v-5c0 3 5 5 11 5s11-2 11-5v5" class="f-y"/><ellipse cx="19" cy="26" rx="11" ry="5" class="f-y"/><circle cx="32" cy="17" r="9" class="f-y"/><path d="M30 13v8M30 17l4-4M30 17l4 4"/>',
  cup: '<path d="M11 19h21v9a9 9 0 0 1-9 9h-3a9 9 0 0 1-9-9z" class="f-c"/><path d="M32 22h3a4 4 0 0 1 0 8h-3"/><path d="M17 8c-2 3 2 4 0 7M24 8c-2 3 2 4 0 7" class="n"/><path d="M9 40h26"/>',
  bag: '<path d="M11 18h26l-2 22H13z" class="f-m"/><path d="M18 18v-3a6 6 0 0 1 12 0v3" class="n"/>',
  sign: '<path d="M24 8v32M18 40h12"/><path d="M11 11h20l5 5-5 5H11z" class="f-k"/><path d="M37 24H17l-5 5 5 5h20z" class="f-r"/>',
  tent: '<path d="M24 9 6 39h36z" class="f-y"/><path d="M24 21l-6 18h12z" class="f-s"/><path d="M2 39h44"/>',
  family: '<circle cx="17" cy="14" r="6" class="f-s"/><path d="M6 40c1-9 5-14 11-14s10 5 11 14z" class="f-c"/><circle cx="33" cy="22" r="5" class="f-s"/><path d="M25 40c1-7 4-10 8-10s7 3 8 10z" class="f-m"/>',
  weather: '<circle cx="18" cy="17" r="8" class="f-y"/><path d="M18 4v3M5 17h3M9 8l2 2M27 8l-2 2"/><path d="M16 38a7 7 0 0 1 1-14 9 9 0 0 1 17 2 6 6 0 0 1 0 12z" class="f-s"/>',
  aid: '<rect x="7" y="7" width="34" height="34" rx="9" class="f-s"/><path d="M20 13h8v7h7v8h-7v7h-8v-7h-7v-8h7z" class="f-r"/>',
  house: '<path d="M7 22 24 8l17 14v18H7z" class="f-c"/><path d="M20 40V29h8v11" class="f-s"/><rect x="11" y="25" width="6" height="6" class="f-s"/><path d="M4 24 24 7l20 17"/>',
  clock: '<circle cx="24" cy="24" r="16" class="f-s"/><path d="M24 14v10l7 5"/><circle cx="24" cy="24" r="2" class="f-i"/>',
  cal: '<rect x="8" y="11" width="32" height="29" rx="5" class="f-s"/><path d="M8 16a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v4H8z" class="f-r"/><path d="M16 7v8M32 7v8"/><circle cx="17" cy="28" r="2" class="f-i"/><circle cx="24" cy="28" r="2" class="f-i"/><circle cx="31" cy="28" r="2" class="f-i"/><circle cx="17" cy="34" r="2" class="f-i"/>',
  photo: '<rect x="6" y="11" width="36" height="28" rx="4" class="f-s"/><path d="M6 33l11-11 9 9 5-5 11 11v2a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" class="f-m"/><circle cx="33" cy="19" r="3" class="f-y"/>',
  map: '<path d="M7 12l11-4 12 4 11-4v28l-11 4-12-4-11 4z" class="f-m"/><path d="M18 8v28M30 12v28"/><path d="M36 15a4 4 0 0 0-8 0c0 4 4 8 4 8s4-4 4-8z" class="f-r"/>',
  train: '<rect x="11" y="7" width="26" height="28" rx="7" class="f-k"/><rect x="15" y="12" width="18" height="9" rx="2" class="f-s"/><circle cx="18" cy="28" r="2" class="f-i"/><circle cx="30" cy="28" r="2" class="f-i"/><path d="M16 35l-5 6M32 35l5 6"/>',
  sweater: '<path d="M17 9l-9 6 4 7 4-2v19h16V20l4 2 4-7-9-6c-2 3-4 4-7 4s-5-1-7-4z" class="f-r"/><path d="M16 33h16"/>',
  sofa: '<rect x="11" y="13" width="26" height="14" rx="4" class="f-k"/><rect x="6" y="20" width="36" height="13" rx="4" class="f-m"/><path d="M10 33v5M38 33v5"/>',
  pot: '<path d="M9 20h30v11a8 8 0 0 1-8 8H17a8 8 0 0 1-8-8z" class="f-c"/><path d="M6 20h36M17 15h14"/><path d="M19 8c-2 2 2 3 0 5M28 8c-2 2 2 3 0 5" class="n"/>',
  phone: '<rect x="14" y="5" width="20" height="38" rx="5" class="f-s"/><rect x="17" y="10" width="14" height="24" rx="2" class="f-k"/><circle cx="24" cy="38" r="1.6" class="f-i"/>',
  talk2: '<path d="M6 10h22a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H15l-6 5v-5H6a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3z" class="f-k"/><path d="M42 20H22a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h12l6 5v-5h2a3 3 0 0 0 3-3v-9a3 3 0 0 0-3-3z" class="f-r"/>',
  link: '<rect x="5" y="17" width="22" height="14" rx="7" class="n"/><rect x="21" y="17" width="22" height="14" rx="7" class="n"/><path d="M16 24h16"/>',
  case: '<rect x="6" y="15" width="36" height="24" rx="4" class="f-c"/><path d="M18 15v-4h12v4M6 25h36"/><rect x="21" y="23" width="6" height="5" class="f-y"/>',
  key: '<circle cx="15" cy="24" r="9" class="f-y"/><circle cx="15" cy="24" r="3" class="f-s"/><path d="M24 24h18M36 24v6M41 24v5"/>',
  book: '<path d="M24 12c-5-4-12-4-18-2v28c6-2 13-2 18 2z" class="f-s"/><path d="M24 12c5-4 12-4 18-2v28c-6-2-13-2-18 2z" class="f-k"/><path d="M24 12v28"/>',
  star: '<path d="M24 6l5 11 12 1-9 8 3 12-11-7-11 7 3-12-9-8 12-1z" class="f-y"/>',
  news: '<rect x="7" y="9" width="30" height="31" rx="3" class="f-s"/><path d="M37 16h4v20a4 4 0 0 1-8 0"/><rect x="12" y="14" width="10" height="9" class="f-k"/><path d="M26 15h6M26 21h6M12 29h20M12 34h16"/>',
  heart: '<path d="M24 40S7 29 7 18a9 9 0 0 1 17-4 9 9 0 0 1 17 4c0 11-17 22-17 22z" class="f-r"/>',
  leaf: '<path d="M10 38C10 20 22 10 40 9c0 18-10 30-28 30z" class="f-m"/><path d="M10 38 30 18"/>',
  ruler: '<rect x="5" y="16" width="38" height="16" rx="3" class="f-y"/><path d="M11 16v6M17 16v4M23 16v6M29 16v4M35 16v6"/>',
  check: '<circle cx="24" cy="24" r="17" class="f-m"/><path d="M16 24l6 6 11-12"/>',
  palette: '<path d="M24 7C14 7 6 14 6 23c0 8 7 12 12 10 3-1 5 1 4 4-1 3 1 5 4 5 10 0 16-8 16-17S34 7 24 7z" class="f-s"/><circle cx="15" cy="21" r="3" class="f-r"/><circle cx="22" cy="14" r="3" class="f-y"/><circle cx="31" cy="15" r="3" class="f-k"/><circle cx="35" cy="23" r="3" class="f-m"/>',
  car: '<path d="M6 31v-7l5-9h20l7 9h4v7z" class="f-k"/><rect x="14" y="17" width="14" height="7" rx="1" class="f-s"/><circle cx="14" cy="32" r="4" class="f-s"/><circle cx="34" cy="32" r="4" class="f-s"/>',
  bed: '<rect x="6" y="22" width="36" height="12" rx="2" class="f-k"/><rect x="9" y="16" width="12" height="7" rx="3" class="f-s"/><path d="M6 14v26M42 28v12"/>',
  fish: '<path d="M7 24c8-10 22-10 28 0-6 10-20 10-28 0z" class="f-k"/><path d="M35 24l7-6v12z" class="f-k"/><circle cx="15" cy="22" r="1.8" class="f-i"/>',
  plate: '<circle cx="26" cy="25" r="14" class="f-s"/><circle cx="26" cy="25" r="8" class="f-y"/><path d="M6 9v10M4 9v6a2 2 0 0 0 4 0M6 19v21"/>',
  question: '<circle cx="24" cy="24" r="17" class="f-r"/><path d="M19 19a5 5 0 1 1 7 5c-2 1-2 2-2 4"/><circle cx="24" cy="33" r="1.6" class="f-i"/>',
  stack: '<rect x="8" y="24" width="22" height="16" rx="3" class="f-y"/><rect x="13" y="17" width="22" height="16" rx="3" class="f-r"/><rect x="18" y="10" width="22" height="16" rx="3" class="f-k"/>',
  bottle: '<path d="M20 6h8v6l4 6v22a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3V18l4-6z" class="f-m"/><path d="M16 26h16"/>',
  pencil: '<path d="M9 39l4-12 20-20 8 8-20 20z" class="f-y"/><path d="M13 27l8 8M29 11l8 8"/>',
  pole: '<path d="M24 6v36M14 16h20"/><circle cx="15" cy="25" r="6" class="n"/><circle cx="33" cy="25" r="6" class="n"/><circle cx="24" cy="6" r="3" class="f-y"/><circle cx="14" cy="16" r="2.5" class="f-r"/><circle cx="34" cy="16" r="2.5" class="f-r"/>'
};
const ICON_OF = { hej: "bubble", jag: "person", siffror: "coins", fika: "cup", handla: "bag", vagen: "sign", natur: "tent", familj: "family", vader: "weather", hjalp: "aid", bo: "house",
  "a-dag": "clock", "a-vecka": "cal", "a-igar": "photo", "a-plan": "map", "a-resa": "train", "a-klader": "sweater", "a-hemma": "sofa", "a-halsa": "aid", "a-mat": "pot", "a-telefon": "phone",
  "b-jag": "person", "b-asikt": "talk2", "b-eftersom": "link", "b-jobb": "case", "b-bostad": "key", "b-historia": "book", "b-om": "star", "b-nyheter": "news", "b-kanslor": "heart", "b-vardag": "pole",
  "a-manad": "leaf", "a-tal": "ruler", "a-modal": "check", "a-familj": "family", "a-farg": "palette", "a-bil": "car", "a-boende": "bed", "a-fritid": "fish", "a-krog": "plate", "a-fraga": "question",
  "b-som": "family", "b-undra": "question", "b-plural": "stack", "b-adj": "house", "b-sin": "person", "b-miljo": "bottle", "b-vard": "aid", "b-skola": "pencil", "b-pengar": "coins", "b-samtal": "talk2",
  "w-verb": "check", "w-adj": "palette", "w-tid": "clock", "w-natur": "leaf", "w-arbete": "case", "w-rel": "heart", "w-hem": "house", "w-mening": "talk2" };
const icon = (st, cls) => '<svg class="ico ' + (cls || "") + '" viewBox="0 0 48 48" aria-hidden="true">' + (IC[ICON_OF[st.id]] || IC.bubble) + '</svg>';

// ---------- Tempo direkt am Ton ----------
const speedPill = () => canSpeak() ? '<button class="speedpill" type="button" data-speedcycle aria-label="Sprechtempo ändern">Tempo: ' + SPEEDS[S.speed] + '</button>' : "";
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-speedcycle]");
  if (!b) return;
  e.stopPropagation();
  S.speed = (S.speed + 1) % 3; save();
  document.querySelectorAll("[data-speedcycle]").forEach((x) => { x.textContent = "Tempo: " + SPEEDS[S.speed]; });
  stopSpeak(); speak(["Lite långsamt.", "Så här låter det.", "Nu går det fort!"][S.speed]);
});
// ---------- Bild ----------
function scene() {
  const birch = (x, h) => '<rect x="' + x + '" y="' + (128 - h) + '" width="4" height="' + h + '" rx="2" style="fill:var(--trim)"/>' +
    '<rect x="' + x + '" y="' + (128 - h * 0.7) + '" width="4" height="2" style="fill:var(--muted)"/><rect x="' + (x + 1) + '" y="' + (128 - h * 0.4) + '" width="3" height="2" style="fill:var(--muted)"/>' +
    '<ellipse cx="' + (x + 2) + '" cy="' + (128 - h) + '" rx="13" ry="17" style="fill:var(--hill2)"/><ellipse cx="' + (x - 4) + '" cy="' + (134 - h) + '" rx="9" ry="11" style="fill:var(--hill1)"/>';
  return '<svg class="scene" viewBox="0 0 360 170" role="img" aria-label="Sommerlandschaft mit See, Birken und rotem Häuschen">' +
    '<rect width="360" height="170" style="fill:var(--sky)"/>' +
    '<circle cx="292" cy="42" r="20" style="fill:var(--sun)"/><circle cx="292" cy="42" r="30" style="fill:var(--sun);opacity:.25"/>' +
    '<path d="M0 96 C60 70 110 74 160 88 S270 70 360 90 V170 H0Z" style="fill:var(--hill1)"/>' +
    '<path d="M0 112 C90 104 200 104 360 110 V150 H0Z" style="fill:var(--lake)"/>' +
    '<path d="M40 112 h60 M150 118 h70 M250 113 h50" style="stroke:var(--trim);stroke-width:2;stroke-linecap:round;opacity:.55"/>' +
    '<path d="M196 113 h26 l-5 6 h-16z" style="fill:var(--surface)"/><path d="M209 113 v-14 l8 12z" style="fill:var(--trim)"/>' +
    '<path d="M0 136 C80 126 170 128 240 134 S330 128 360 132 V170 H0Z" style="fill:var(--hill2)"/>' +
    birch(30, 58) + birch(52, 44) + birch(330, 50) +
    '<g transform="translate(250 92)"><path d="M0 18 L22 2 L44 18Z" style="fill:var(--muted)"/><rect x="4" y="18" width="36" height="26" style="fill:var(--cottage)"/>' +
    '<rect x="9" y="24" width="9" height="9" style="fill:var(--trim)"/><rect x="25" y="28" width="9" height="16" style="fill:var(--trim)"/><rect x="27" y="30" width="5" height="14" style="fill:var(--cottage)"/>' +
    '<path d="M4 18 h36" style="stroke:var(--trim);stroke-width:2"/></g></svg>';
}

// ---------- Start: Niveau und Weg ----------
function stationState(st) {
  if (S.done[st.id]) return { k: "done", t: "gegangen" };
  if (S.pos[st.id] !== undefined) return { k: "open", t: "angefangen" };
  return { k: "new", t: "noch offen" };
}
function levelDone(li) { return LEVELS[li].st.filter((st) => S.done[st.id]).length; }
function viewStart() {
  const lv = LEVELS[S.level];
  const nextI = STATIONS.findIndex((st) => !S.done[st.id]);
  const next = nextI >= 0 ? STATIONS[nextI] : null, d = due().length;
  const any = STATIONS.some((st) => S.done[st.id] || S.pos[st.id] !== undefined);
  return '<section class="start">' +
    '<div class="hello"><h1>Hej Robert!</h1><p class="muted">Jeden Tag ein kleines Stück Schwedisch. Ohne Eile, ohne Punkte.</p></div>' + scene() +
    '<div class="card levels"><p class="small muted">Dein Niveau</p><div class="seg" role="group" aria-label="Niveau wählen">' +
    LEVELS.slice(0, 3).map((l, i) => '<button type="button" data-level="' + i + '" aria-pressed="' + (i === S.level) + '"><b>' + l.tag + '</b><span>' + levelDone(i) + ' von ' + l.st.length + '</span></button>').join("") +
    '</div><p><b>' + esc(lv.name) + ':</b> ' + esc(lv.can) + '</p></div>' +
    (next ? '<div class="card next" style="background:var(--' + next.tint + ')"><p class="small muted">' + (any ? "Weiter auf deinem Weg" : "Hier fängt " + esc(lv.name) + " an") + ' · Station ' + (nextI + 1) + '</p>' +
      '<div class="nexthead"><div><h2 class="sv">' + esc(next.title) + '</h2><p>' + esc(next.de) + '</p></div>' + icon(next, "big") + '</div>' +
      '<a class="btn main wide" href="#station-' + next.id + '">' + (S.pos[next.id] !== undefined ? "Weitermachen" : "Station beginnen") + '</a></div>'
      : '<div class="card next" style="background:var(--mint)"><h2>' + esc(lv.name) + ' ist gegangen.</h2><p>' + (S.level < 2 ? "Wenn du magst, wechsle oben ins nächste Niveau. Wiederholen und Hören halten alles frisch." : "Jetzt trägt dich vor allem Hören, Lesen und Sprechen mit echten Menschen. Unter Wissen findest du gute Quellen.") + '</p></div>') +
    canCard() +
    (d ? '<a class="card quiet" href="#ueben"><span><b>' + d + (d === 1 ? " Wort möchte" : " Wörter möchten") + ' wiedergesehen werden.</b><br><span class="muted small">Ein paar Minuten reichen.</span></span><span class="arrow" aria-hidden="true">›</span></a>' : "") +
    '<button class="card quiet freecard" type="button" data-gofree><span><b>Lieber frei üben?</b><br><span class="muted small">Thema und Übung selbst wählen, auch Wortschatz für B.</span></span><span class="arrow" aria-hidden="true">›</span></button>' +
    '<div><h2 class="sect">Dein Weg · ' + esc(lv.name) + '</h2><p class="small muted">Alle Stationen sind offen. Steig ein, wo du magst.</p></div><ol class="path">' +
    STATIONS.map((st, si) => {
      const s = stationState(st), n = st.words.length, ok = sure(st);
      return '<li><a href="#station-' + st.id + '" class="stop ' + s.k + '"><span class="dot" style="background:var(--' + st.tint + ')">' + icon(st) + '<i>' + (si + 1) + '</i></span>' +
        '<span class="txt"><b class="sv">' + esc(st.title) + '</b><span>' + esc(st.de) + '</span>' +
        '<span class="small muted">' + s.t + (ok ? " · " + ok + " von " + n + " Wörtern sitzen" : "") + '</span>' +
        (ok ? '<span class="meter"><i style="width:' + Math.round(ok / n * 100) + '%"></i></span>' : "") + '</span></a></li>';
    }).join("") + '</ol>' +
    '<p class="small muted foot">' + (window.__synced ? "Dein Stand wird in deinem Konto gespeichert und ist auf jedem Gerät da." : "Dein Stand wird auf diesem Gerät gespeichert.") + '</p></section>';
}

// ---------- Station ----------
const STEPS = ["Entdecken", "Hören", "Verstehen", "Sätze bauen", "Schreiben", "Sprechen", "Gespräch"];
let L = null;
function openStation(id) {
  let li = LEVELS.findIndex((lv) => lv.st.some((s) => s.id === id));
  if (li < 0) return null;
  if (li !== S.level) { S.level = li; STATIONS = LEVELS[li].st; save(); }
  const si = STATIONS.findIndex((s) => s.id === id);
  prefetchGroup(id);
  if (!L || L.si !== si || L.li !== li) {
    const p = S.pos[id];
    L = { li, si, step: S.done[id] ? 0 : Math.min(p || 0, 6), q: null, cur: null, ans: null, built: [], pool: [], tr: false, fin: false, P: null, F: null, W: null };
  }
  return L;
}
function goStep(n, autoplay) {
  stopSpeak();
  Object.assign(L, { step: n, q: null, cur: null, ans: null, fin: false, P: null, F: null, W: null });
  const id = STATIONS[L.si].id;
  if (!S.done[id] && (S.pos[id] === undefined || S.pos[id] < n)) { S.pos[id] = n; save(); }
  render(autoplay); window.scrollTo(0, 0);
}
function viewStation(auto) {
  const st = STATIONS[L.si];
  let body;
  if (L.fin) body = finished(st);
  else if (L.step === 0) body = stepDiscover(st);
  else if (L.step === 1 || L.step === 2) body = stepQuiz(st, auto);
  else if (L.step === 3) body = stepBuild(st);
  else if (L.step === 4) body = stepWrite(st, auto);
  else if (L.step === 5) body = stepSpeak(st, auto);
  else body = stepTalk(st);
  return '<section class="station">' +
    '<a class="back" href="#start">‹ Zurück zum Weg</a>' +
    '<div class="shead" style="background:var(--' + st.tint + ')"><div><p class="small muted">' + esc(LEVELS[S.level].name) + ' · Station ' + (L.si + 1) + ' von ' + STATIONS.length + '</p><h1 class="sv">' + esc(st.title) + '</h1><p>' + esc(st.de) + '</p></div>' + icon(st, "big") + '</div>' +
    '<div class="steps" role="tablist" aria-label="Schritte">' + STEPS.map((s, i) => '<button type="button" role="tab" data-step="' + i + '" aria-selected="' + (i === L.step && !L.fin) + '"><span>' + (i + 1) + '</span>' + s + '</button>').join("") + '</div>' +
    body + '</section>';
}
function stepDiscover(st) {
  return '<div class="card note"><p>' + esc(st.intro) + '</p>' + (canSpeak() ? '<div class="row">' + speedPill() + '</div>' : "") + '</div>' +
    (st.focus ? '<div class="card focus"><p class="small muted">Fokus</p><h3>' + esc(st.focus[0]) + '</h3><p>' + esc(st.focus[1]) + '</p><div class="row">' + playBtn(st.focus[2]) + '<span class="sv">' + mark(st.focus[2]) + '</span></div></div>' : "") +
    '<ul class="words">' + st.words.map((w) => '<li>' + playBtn(w[0]) + '<div><p class="sv big2">' + mark(w[0]) + '</p>' + pronLine(w[0]) + '<p>' + esc(w[1]) + '</p>' + (w[2] ? '<p class="small muted">' + esc(w[2]) + '</p>' : "") + '</div></li>').join("") + '</ul>' +
    '<button class="btn main wide" type="button" data-go="1">Weiter zum Hören</button>';
}
function doneCard(msg, next, label) {
  return '<div class="card note done"><h2>' + msg + '</h2><p>Lass dir Zeit. Du kannst jeden Schritt jederzeit noch einmal machen.</p></div>' +
    '<button class="btn main wide" type="button" data-go="' + next + '">' + label + '</button>';
}
function stepQuiz(st, auto) {
  const hear = L.step === 1 && canSpeak();
  if (!L.q) L.q = shuffle(st.words.map((w, i) => i));
  if (!L.q.length) return doneCard(L.step === 1 ? "Gut zugehört." : "Das sitzt schon ganz ordentlich.", L.step + 1, L.step === 1 ? "Weiter zum Verstehen" : "Weiter zum Sätzebauen");
  const cur = L.q[0], w = st.words[cur];
  if (L.cur !== cur) {
    L.cur = cur; L.ans = null;
    L.opts = shuffle([cur].concat(shuffle(st.words.map((x, i) => i).filter((i) => i !== cur)).slice(0, 3)));
    if (auto && hear) speak(w[0]);
  }
  const label = (i) => (L.step === 1 ? st.words[i][1] : st.words[i][0]);
  const prompt = L.step === 1
    ? (hear ? '<p class="muted">Hör zu und wähle, was du gehört hast.</p><button class="btn soft bigplay" type="button" data-say="' + esc(w[0]) + '">' + PLAY + ' Anhören</button>' + speedPill()
            : '<p class="muted">Lies und wähle die Bedeutung.</p><p class="sv big1">' + mark(w[0]) + '</p>')
    : '<p class="muted">Wie sagt man das auf Schwedisch?</p><p class="big1">' + esc(w[1]) + '</p>';
  let fb = "";
  if (L.ans !== null) {
    const right = L.opts[L.ans] === cur;
    fb = '<div class="fb ' + (right ? "ok" : "no") + '"><p><b>' + (right ? "Stimmt." : "Fast.") + '</b> <span class="sv">' + mark(w[0]) + '</span> heißt „' + esc(w[1]) + '“.' + (right ? "" : " Das Wort kommt gleich noch einmal.") + '</p>' + playBtn(w[0]) + '</div>' +
      '<button class="btn main wide" type="button" data-qnext="' + (right ? 1 : 0) + '">Weiter</button>';
  }
  return '<div class="card quiz"><p class="small muted">Noch ' + L.q.length + '</p>' + prompt + '</div>' +
    '<div class="opts">' + L.opts.map((i, n) => {
      let c = "";
      if (L.ans !== null) { if (i === cur) c = " right"; else if (n === L.ans) c = " wrong"; }
      return '<button class="btn opt' + c + (L.step === 2 ? " svopt" : "") + '" type="button" data-opt="' + n + '"' + (L.ans !== null ? " disabled" : "") + '>' + esc(label(i)) + '</button>';
    }).join("") + '</div>' + fb;
}
const PROPER = ["Robert", "Berlin", "Sverige", "Göteborg", "Tyskland", "Stockholm", "Uppsala", "Småland", "Norrland", "Skatteverket", "Storgatan", "Anna", "Erik", "Lisa", "Lars", "Hamburg", "München", "Johan"];
function stepBuild(st) {
  if (!L.q) L.q = shuffle(st.sents.map((s, i) => i));
  if (!L.q.length) return doneCard("Diese Sätze hast du selbst gebaut.", 4, "Weiter zum Schreiben");
  const cur = L.q[0], s = st.sents[cur];
  if (L.cur !== cur) {
    L.cur = cur; L.ans = null; L.built = [];
    const tk = s[0].split(" ").map((t, i) => { t = t.replace(/[.,!?]/g, ""); if (i === 0 && !PROPER.includes(t)) t = t.charAt(0).toLowerCase() + t.slice(1); return t; });
    L.pool = shuffle(tk.map((t, i) => ({ t, i })));
  }
  const used = new Set(L.built);
  let fb = "";
  if (L.ans !== null) {
    fb = '<div class="fb ' + (L.ans ? "ok" : "no") + '"><p><b>' + (L.ans ? "Genau so." : "Fast. So heißt es:") + '</b> <span class="sv">' + mark(s[0]) + '</span></p>' + playBtn(s[0]) + '</div>' +
      '<button class="btn main wide" type="button" data-bnext="' + (L.ans ? 1 : 0) + '">Weiter</button>';
  }
  return '<div class="card quiz"><p class="small muted">Satz ' + (st.sents.length - L.q.length + 1) + ' von ' + st.sents.length + ' · Tippe die Wörter in die richtige Reihenfolge.</p><p class="big1">' + esc(s[1]) + '</p>' +
    '<div class="built" aria-label="Dein Satz">' + (L.built.length ? L.built.map((pi) => '<button class="chip on" type="button" data-unbuild="' + pi + '"' + (L.ans !== null ? " disabled" : "") + '>' + esc(L.pool[pi].t) + '</button>').join("") : '<span class="muted small">Dein Satz erscheint hier.</span>') + '</div></div>' +
    '<div class="pool">' + L.pool.map((p, pi) => used.has(pi) ? "" : '<button class="chip" type="button" data-build="' + pi + '"' + (L.ans !== null ? " disabled" : "") + '>' + esc(p.t) + '</button>').join("") + '</div>' +
    (L.ans === null ? '<div class="row">' + (canSpeak() ? '<button class="btn" type="button" data-say="' + esc(s[0]) + '">Vorsagen lassen</button>' : "") +
      '<button class="btn main" type="button" data-check' + (L.built.length === L.pool.length ? "" : " disabled") + '>Prüfen</button></div>' : fb);
}
// ---------- Sprechen: Abhören ----------
const needsMic = () => !!(document.getElementById("sayIn") || document.getElementById("freeIn") || document.getElementById("rpIn"));
const needsSample = () => !!document.getElementById("freeIn") || current() === "sprechen";
function micRow(target, extra) {
  const mic = DI && !micOff ? '<button class="btn soft mic' + (micState !== "idle" ? " live" : "") + '" type="button" data-mic="' + target + '">' + (micState !== "idle" ? "Ich höre zu … fertig" : "Sprechen") + '</button>' : "";
  return '<div class="row">' + mic + extra + '</div>' +
    (mic ? "" : '<p class="small muted">Auf dem iPhone: Tippe ins Feld, stell die Tastatur auf Svenska und tippe auf das Mikrofon der Tastatur. Unter Wissen steht, wie du die schwedische Tastatur einrichtest.</p>');
}
function speakCard(P, auto) {
  const it = P.items[P.i], mode = S.level;
  if (P.cur !== P.i) { P.cur = P.i; P.text = ""; P.res = null; P.show = false; if (auto && mode === 1) speak(it[0]); }
  const head = mode === 0 ? '<p class="muted">Lies den Satz laut und sprich ihn nach.</p><div class="row center">' + playBtn(it[0]) + '<p class="sv big1">' + mark(it[0]) + '</p></div>' + pronLine(it[0]) + '<p class="small muted">' + esc(it[1]) + '</p>'
    : mode === 1 ? '<p class="muted">Hör zu und sag den Satz nach.</p><p class="big2">' + esc(it[1]) + '</p>' + (canSpeak() ? '<button class="btn soft bigplay" type="button" data-say="' + esc(it[0]) + '">' + PLAY + ' Anhören</button>' + speedPill() : "") +
      (P.show || !canSpeak() ? '<p class="sv big2">' + mark(it[0]) + '</p>' : '<button class="linkish" type="button" data-shint>Text zeigen</button>')
    : '<p class="muted">Sag das auf Schwedisch.</p><p class="big1">' + esc(it[1]) + '</p>' + (P.show ? '<div class="row center">' + playBtn(it[0]) + '<p class="sv big2">' + mark(it[0]) + '</p></div>' : '<button class="linkish" type="button" data-shint>Hilfe zeigen</button>');
  let res = "";
  if (P.res) {
    const r = P.res, miss = r.marks.filter((m) => !m.ok).length;
    const k = miss === 0 || (r.marks.length >= 8 && miss === 1) ? "ok" : r.ratio >= 0.5 ? "mid" : "no";
    const verdict = k === "ok" ? "Stimmt, so sagt man das." : k === "mid" ? "Fast. Die hellen Wörter habe ich nicht erkannt." : "Noch nicht ganz. Hör es dir an und versuch es noch einmal.";
    res = '<div class="fb ' + k + '"><div><p><b>' + verdict + '</b></p><p class="said">' + r.marks.map((m) => '<span class="' + (m.ok ? "hit" : "miss") + '">' + esc(m.w) + '</span>').join(" ") + '</p>' +
      (k === "ok" ? "" : '<p class="small">So heißt es: <span class="sv">' + mark(it[0]) + '</span></p>') + '</div>' + playBtn(it[0]) + '</div>' +
      '<div class="opts two"><button class="btn" type="button" data-sagain>Nochmal</button><button class="btn main" type="button" data-snext>Weiter</button></div>';
  }
  return '<div class="card speak"><p class="small muted">Satz ' + (P.i + 1) + ' von ' + P.items.length + '</p>' + head + '</div>' +
    '<div class="card sayform"><label class="small muted" for="sayIn">Deine Antwort auf Schwedisch</label>' +
    '<textarea id="sayIn" rows="2" lang="sv" autocomplete="off" autocapitalize="sentences" spellcheck="false" placeholder="Sprich oder tippe hier">' + esc(P.text) + '</textarea>' +
    '<p id="sayPartial" class="small muted" aria-live="polite"></p>' +
    (P.res ? "" : micRow("sayIn", '<button class="btn main" type="button" data-scheck>Prüfen</button>')) + '</div>' + res;
}
function stepSpeak(st, auto) {
  if (!L.P) L.P = { items: shuffle(st.sents), i: 0, text: "", res: null, show: false, cur: -1 };
  if (L.P.i < L.P.items.length) { let first = false; try { first = !localStorage.getItem("svenska-speakintro"); localStorage.setItem("svenska-speakintro", "1"); } catch (e) {} return (first ? '<div class="card note"><p>Jetzt bist du dran. Sprich den Satz, und der Hub sagt dir, welche Wörter er erkannt hat. Leise murmeln gilt auch.</p></div>' : "") + speakCard(L.P, auto); }
  if (!st.free) return doneCard("Gut gesprochen.", 5, "Weiter zum Gespräch");
  if (!L.F) L.F = { text: "", res: null, busy: false, err: "" };
  const F = L.F;
  let out = "";
  if (F.busy) out = '<div class="card note"><p class="muted">Claude liest deine Antwort …</p></div>';
  else if (F.err) out = '<div class="card note"><p>' + esc(F.err) + '</p></div>';
  else if (F.res) out = '<div class="card answer"><p><b>' + esc(F.res.lob) + '</b></p><p class="small muted">So klingt es ganz natürlich:</p><div class="row">' + playBtn(F.res.korrektur) + '<p class="sv big2">' + mark(F.res.korrektur) + '</p></div>' +
    (F.res.hinweise.length ? '<ul class="tips">' + F.res.hinweise.map((h) => '<li>' + esc(h) + '</li>').join("") + '</ul>' : "") + '</div>';
  return '<div class="card free"><p class="small muted">Frei sprechen</p><h3>' + esc(st.free) + '</h3><p class="small muted">Sag es so, wie es dir einfällt. Fehler sind ausdrücklich erlaubt.</p></div>' +
    '<div class="card sayform"><label class="small muted" for="freeIn">Deine Antwort auf Schwedisch</label>' +
    '<textarea id="freeIn" rows="4" lang="sv" autocomplete="off" spellcheck="false" placeholder="Sprich oder tippe hier">' + esc(F.text) + '</textarea>' +
    '<p id="sayPartial" class="small muted" aria-live="polite"></p>' +
    micRow("freeIn", SM ? '<button class="btn main" type="button" data-fcheck' + (F.busy ? " disabled" : "") + '>Rückmeldung von Claude</button>' : "") +
    (SM ? "" : '<p class="small muted">Eine Rückmeldung von Claude gibt es nur im Hub auf claude.ai. Hier: Lies deine Antwort einfach laut vor.</p>') + '</div>' +
    out + '<button class="btn wide" type="button" data-go="6">Weiter zum Gespräch</button>';
}
async function askClaude(st) {
  const F = L.F, text = F.text.trim();
  if (!text || !SM) return;
  F.busy = true; F.err = ""; F.res = null; render(false);
  const prompt = "Du bist eine warmherzige Schwedischlehrerin. Ein deutschsprachiger Erwachsener lernt Schwedisch (" + LEVELS[S.level].name + "). Seine Aufgabe: \"" + st.free + "\". Seine Antwort auf Schwedisch, eventuell per Spracherkennung entstanden und dann mit Erkennungsfehlern: \"\"\"" + text + "\"\"\". " +
    "Gib eine kurze, freundliche Rückmeldung ohne Noten oder Punkte. Antworte ausschließlich mit JSON in dieser Form: {\"lob\":\"ein kurzer, ehrlicher Satz auf Deutsch, was gelungen ist\",\"korrektur\":\"seine Antwort als natürliches, korrektes Schwedisch, nah an seinen Worten\",\"hinweise\":[\"höchstens zwei kurze Hinweise auf Deutsch zu Grammatik oder Wortwahl\"]}. Ist die Antwort schon korrekt, wiederhole sie in korrektur und lass hinweise leer.";
  try {
    let r = await SM.json(prompt);
    if (typeof r === "string") r = JSON.parse(r);
    const s = (v) => (typeof v === "string" ? v : "");
    F.res = { lob: s(r && r.lob) || "Danke für deine Antwort.", korrektur: s(r && r.korrektur) || text, hinweise: Array.isArray(r && r.hinweise) ? r.hinweise.filter((h) => typeof h === "string").slice(0, 2) : [] };
  } catch (e) {
    F.err = e && e.code === "not_granted" ? "Du hast die Rückmeldung von Claude für diese Seite ausgeschaltet. Lies deine Antwort laut vor und mach einfach weiter." : e && e.code === "rate_limited" ? "Claude braucht eine kurze Pause. Versuch es gleich noch einmal." : "Das hat gerade nicht geklappt. Versuch es gleich noch einmal.";
  }
  F.busy = false;
  if (L && L.F === F) render(false);
}

// ---------- Gespräch und Abschluss ----------
function talkLines(lines, tr, key) {
  return '<ol class="talk">' + lines.map((l, i) => '<li class="' + (l[0] === "A" ? "a" : "b") + '" data-line="' + key + "-" + i + '">' + playBtn(l[1], l[0]) +
    '<div><p class="sv">' + mark(l[1]) + '</p>' + pronLine(l[1]) + (tr ? '<p class="small muted">' + esc(l[2]) + '</p>' : "") + '</div></li>').join("") + '</ol>';
}
function stepTalk(st) {
  return '<div class="card note"><p>Hör dir das Gespräch erst ganz an. Dann Zeile für Zeile, und sprich laut mit.</p></div>' +
    '<div class="row">' + (canSpeak() ? '<button class="btn main" type="button" data-talkall="' + st.id + '">Ganz anhören</button>' : "") + speedPill() +
    '<button class="btn" type="button" data-tr aria-pressed="' + L.tr + '">' + (L.tr ? "Übersetzung ausblenden" : "Übersetzung zeigen") + '</button></div>' +
    talkLines(st.talk, L.tr, st.id) +
    '<button class="btn main wide" type="button" data-finish>' + (S.done[st.id] ? "Station noch einmal abschließen" : "Station abschließen") + '</button>';
}
function finished(st) {
  const n = STATIONS[L.si + 1];
  return '<div class="card note done" style="background:var(--mint)"><h2>Station gegangen.</h2><p>Die Wörter von „' + esc(st.title) + '“ kommen unter Wiederholen in Abständen zurück, so bleiben sie hängen.</p></div>' +
    (n ? '<a class="btn main wide" href="#station-' + n.id + '">Weiter zu „' + esc(n.title) + '“</a>' : "") + '<a class="btn wide" href="#start">Zum Weg</a>';
}

// ---------- Wiederholen ----------
let R = null, UT = "wdh", FS = null, FZ = null;
function viewUeben(auto) {
  const tabs = '<section class="ueben"><h1>Üben</h1><div class="seg three" role="group" aria-label="Art des Übens">' +
    '<button type="button" data-utab="wdh" aria-pressed="' + (UT === "wdh") + '"><b>Wiederholen</b><span>was du kennst</span></button>' +
    '<button type="button" data-utab="frei" aria-pressed="' + (UT === "frei") + '"><b>Frei üben</b><span>ohne Pfad</span></button>' +
    '<button type="button" data-utab="gram" aria-pressed="' + (UT === "gram") + '"><b>Grammatik</b><span>Werkstatt</span></button></div>';
  return UT === "frei" ? tabs + (FZ ? freeSession(auto) : freeSetup()) + '</section>' : UT === "gram" ? tabs + gramView() + '</section>' : reviewBody(tabs);
}
function reviewBody(top) {
  const seen = ALLW.filter((w) => S.w[w.key]);
  const h = top + '<p class="muted">Wörter kommen zurück, kurz bevor sie verblassen. Sitzt eins, wartet es länger.</p>';
  if (!seen.length) return h + '<div class="card note"><p>Sobald du eine Station begonnen hast, findest du ihre Wörter hier wieder. Bis dahin kannst du frei üben.</p><button class="btn main" type="button" data-utab="frei">Frei üben</button></div></section>';
  if (!R) R = { q: shuffle(due().map((w) => w.key)).slice(0, 15), show: false, dir: null, cur: null };
  if (!R.q.length) return h + '<div class="card note done"><h2>Für jetzt ist alles wiedergesehen.</h2><p>' + seen.length + ' Wörter kennst du schon. Morgen kommen die nächsten zurück.</p><button class="btn main" type="button" data-more>Trotzdem ein paar Wörter</button></div></section>';
  const w = WBY[R.q[0]];
  if (R.cur !== w.key) { R.cur = w.key; R.show = false; R.dir = Math.random() < 0.5 ? "sv" : "de"; }
  const svSide = '<div class="row center">' + playBtn(w.sv) + '<p class="sv big1">' + mark(w.sv) + '</p></div>' + pronLine(w.sv);
  const deSide = '<p class="big1">' + esc(w.de) + '</p>';
  return h + '<div class="card flash" style="background:var(--' + w.st.tint + ')"><p class="small muted">' + esc(LEVELS[w.li].tag) + ' · ' + esc(w.st.title) + ' · noch ' + R.q.length + '</p>' +
    (R.dir === "sv" ? svSide : deSide) +
    (R.show ? '<hr>' + (R.dir === "sv" ? deSide : svSide) + (w.tip ? '<p class="small muted">' + esc(w.tip) + '</p>' : "") : '<p class="muted small">' + (R.dir === "sv" ? "Was heißt das?" : "Wie sagt man das? Sag es laut.") + '</p>') + '</div>' +
    (R.show ? '<div class="opts two"><button class="btn" type="button" data-rev="0">Noch unsicher</button><button class="btn main" type="button" data-rev="1">Sitzt</button></div>'
            : '<button class="btn main wide" type="button" data-reveal>Auflösen</button>') + '</section>';
}

// ---------- Hören ----------
let H = null;
function startedSt() { const s = STATIONS.filter((st) => S.done[st.id] || S.pos[st.id] !== undefined); return s.length ? s : STATIONS.slice(0, 3); }
function newHear() {
  const pool = [];
  startedSt().forEach((st) => { st.sents.forEach((s) => pool.push(s)); st.talk.forEach((t) => pool.push([t[1], t[2]])); });
  const cur = pool[Math.floor(Math.random() * pool.length)];
  H = { lv: S.level, cur, opts: shuffle([cur].concat(shuffle(pool.filter((p) => p[1] !== cur[1])).slice(0, 2))), ans: null, show: false };
}
function viewHoeren(auto) {
  if (!H || H.lv !== S.level) newHear();
  if (auto) speak(H.cur[0]);
  const c = H.cur;
  return '<section class="hoeren"><h1>Hörecke</h1><p class="muted">Ganze Sätze im Ohr, im eigenen Tempo. Oben stellst du auf langsam. Gerade: ' + esc(LEVELS[S.level].name) + '.</p>' +
    '<div class="card quiz" style="background:var(--lilac)"><h2>Was hast du gehört?</h2>' +
    (canSpeak() ? '<button class="btn soft bigplay" type="button" data-say="' + esc(c[0]) + '">' + PLAY + ' Satz anhören</button>' + speedPill() : '<p class="small muted">Auf diesem Gerät gibt es keine Sprachausgabe, darum steht der Satz hier zum Lesen.</p>') +
    ((H.show || !canSpeak() || H.ans !== null) ? '<p class="sv big2">' + mark(c[0]) + '</p>' : '<button class="linkish" type="button" data-hshow>Text zeigen</button>') + '</div>' +
    '<div class="opts">' + H.opts.map((o, n) => { let k = ""; if (H.ans !== null) { if (o === c) k = " right"; else if (n === H.ans) k = " wrong"; } return '<button class="btn opt' + k + '" type="button" data-hopt="' + n + '"' + (H.ans !== null ? " disabled" : "") + '>' + esc(o[1]) + '</button>'; }).join("") + '</div>' +
    (H.ans !== null ? '<button class="btn main wide" type="button" data-hnext>Nächster Satz</button>' : "") +
    storyList() + '<h2 class="sect">Alle Gespräche</h2>' +
    STATIONS.map((st) => '<details class="card dlg"><summary><b class="sv">' + esc(st.title) + '</b> <span class="muted">' + esc(st.de) + '</span></summary>' +
      (canSpeak() ? '<button class="btn" type="button" data-talkall="' + st.id + '">Ganz anhören</button>' : "") + talkLines(st.talk, true, st.id) + '</details>').join("") + '</section>';
}

// ---------- Sprechen (frei üben) ----------
let T = null;
function viewNach(auto) {
  if (!T || T.lv !== S.level) { const items = []; startedSt().forEach((st) => st.sents.forEach((s) => items.push(s))); T = { lv: S.level, items: shuffle(items), i: 0, text: "", res: null, show: false, cur: -1 }; }
  if (T.i >= T.items.length) { T.items = shuffle(T.items); T.i = 0; }
  return '<p class="muted">Sätze aus deinen Stationen, kreuz und quer. ' +
    (S.level === 0 ? "Du liest und sprichst nach." : S.level === 1 ? "Du hörst und sprichst nach." : "Du übersetzt frei aus dem Kopf.") + '</p>' + speakCard(T, auto);
}
// ---------- Frei üben ----------
const KINDS = [
  ["karten", "Karteikarten", "Wort sehen, erinnern, aufdecken"],
  ["hoeren", "Hören", "Hören und Bedeutung wählen"],
  ["verstehen", "Verstehen", "Deutsch sehen, Schwedisch wählen"],
  ["bauen", "Sätze bauen", "Wörter in die richtige Reihenfolge"],
  ["tippen", "Tippen", "Deutsch sehen, Schwedisch schreiben"],
  ["diktat", "Diktat", "Hören und aufschreiben"],
  ["sprechen", "Sprechen", "Sätze sagen, der Hub hört mit"]];
function freeStations() { const lv = FS.lv === "all" ? ALLST : LEVELS[FS.lv].st; return FS.st === "all" ? lv : lv.filter((s) => s.id === FS.st); }
const freeWords = () => freeStations().flatMap((st) => st.words.map((w, i) => ({ key: st.id + ":" + i, st, sv: w[0], de: w[1], tip: w[2] || "" })));
const freeSents = () => freeStations().flatMap((st) => st.sents);
function freeSetup() {
  if (!FS) FS = { lv: S.level, st: "all", kind: "karten" };
  const lvs = FS.lv === "all" ? [0, 1, 2, 3] : [FS.lv];
  const opts = lvs.map((li) => '<optgroup label="' + esc(LEVELS[li].name) + '">' + LEVELS[li].st.map((st) => '<option value="' + st.id + '"' + (FS.st === st.id ? " selected" : "") + '>' + esc(st.title) + ' · ' + esc(st.de) + '</option>').join("") + '</optgroup>').join("");
  return '<div class="card"><p class="muted">Such dir aus, was du üben willst. Ohne Reihenfolge, ohne Freischalten, so lange du magst.</p>' +
    '<p class="small muted">Niveau</p><div class="chips">' + [[0, "Start"], [1, "A"], [2, "B"], [3, "Wortschatz"], ["all", "Alle"]].map((x) => '<button type="button" class="pick" data-fl="' + x[0] + '" aria-pressed="' + (FS.lv === x[0]) + '">' + x[1] + '</button>').join("") + '</div>' +
    '<label class="small muted" for="fsSt">Thema</label><select id="fsSt"><option value="all"' + (FS.st === "all" ? " selected" : "") + '>Alle Themen</option>' + opts + '</select>' +
    '<p class="small muted">Übung</p><div class="kinds">' + KINDS.map((k) => '<button type="button" class="kind" data-fk="' + k[0] + '" aria-pressed="' + (FS.kind === k[0]) + '"><b>' + k[1] + '</b><span>' + k[2] + '</span></button>').join("") + '</div>' +
    '<button class="btn main wide" type="button" data-fstart>Los geht\'s</button></div>';
}
function freeStart() {
  const sentKind = FS.kind === "bauen" || FS.kind === "sprechen";
  const items = FS.kind === "tippen" ? shuffle(freeWords().filter((w) => typable(w.sv))).slice(0, 10).map((w) => ({ t: "w", sv: w.sv, de: w.de, key: w.key }))
    : FS.kind === "diktat" ? shuffle(freeSents()).slice(0, 8).map((s) => ({ t: "d", sv: s[0], de: s[1] }))
    : sentKind ? shuffle(freeSents()).slice(0, 8) : shuffle(freeWords()).slice(0, 10);
  FZ = { kind: FS.kind, items, i: 0, n: items.length, ans: null, show: false, dir: null, cur: -1, opts: null, built: [], pool: [], text: "", res: null };
}
function freeSession(auto) {
  const Z = FZ;
  const bar = '<div class="fprog"><span class="small muted">' + Math.min(Z.i + 1, Z.items.length) + ' von ' + Z.items.length + ' · ' + esc(KINDS.find((k) => k[0] === Z.kind)[1]) + '</span>' +
    '<span class="meter wide"><i style="width:' + Math.round(Math.min(Z.i, Z.items.length) / Z.items.length * 100) + '%"></i></span><button class="linkish" type="button" data-fend>Beenden</button></div>';
  if (Z.i >= Z.items.length) return '<div class="card note done" style="background:var(--mint)"><h2>Schön geübt.</h2><p>' + Z.n + ' Aufgaben, ganz in deinem Tempo. Was du bei Wörtern geübt hast, kommt beim Wiederholen wieder.</p></div>' +
    '<div class="opts two"><button class="btn" type="button" data-fend>Andere Übung</button><button class="btn main" type="button" data-fagain>Noch eine Runde</button></div>';
  if (Z.kind === "sprechen") return bar + speakCard(Z, auto);
  if (Z.kind === "bauen") return bar + freeBuild(Z);
  if (Z.kind === "tippen" || Z.kind === "diktat") return bar + writeCard(Z, auto);
  const w = Z.items[Z.i];
  if (Z.kind === "karten") {
    if (Z.cur !== Z.i) { Z.cur = Z.i; Z.show = false; Z.dir = Math.random() < 0.5 ? "sv" : "de"; }
    const svSide = '<div class="row center">' + playBtn(w.sv) + '<p class="sv big1">' + mark(w.sv) + '</p></div>' + pronLine(w.sv), deSide = '<p class="big1">' + esc(w.de) + '</p>';
    return bar + '<div class="card flash" style="background:var(--' + w.st.tint + ')"><p class="small muted">' + esc(w.st.title) + '</p>' + (Z.dir === "sv" ? svSide : deSide) +
      (Z.show ? '<hr>' + (Z.dir === "sv" ? deSide : svSide) + (w.tip ? '<p class="small muted">' + esc(w.tip) + '</p>' : "") : '<p class="muted small">' + (Z.dir === "sv" ? "Was heißt das?" : "Wie sagt man das? Sag es laut.") + '</p>') + '</div>' +
      (Z.show ? '<div class="opts two"><button class="btn" type="button" data-frev="0">Noch unsicher</button><button class="btn main" type="button" data-frev="1">Sitzt</button></div>' : '<button class="btn main wide" type="button" data-freveal>Auflösen</button>');
  }
  const hear = Z.kind === "hoeren" && canSpeak();
  if (Z.cur !== Z.i) {
    Z.cur = Z.i; Z.ans = null;
    const pool = freeWords().filter((x) => x.key !== w.key && x.de !== w.de && x.sv !== w.sv);
    const near = shuffle(pool.filter((x) => x.st === w.st)), far = shuffle(pool.filter((x) => x.st !== w.st));
    Z.opts = shuffle([w].concat(near.concat(far).slice(0, 3)));
    if (auto && hear) speak(w.sv);
  }
  const label = (o) => (Z.kind === "hoeren" ? o.de : o.sv);
  const prompt = Z.kind === "hoeren"
    ? (hear ? '<p class="muted">Hör zu und wähle, was du gehört hast.</p><button class="btn soft bigplay" type="button" data-say="' + esc(w.sv) + '">' + PLAY + ' Anhören</button>' + speedPill() : '<p class="muted">Lies und wähle die Bedeutung.</p><p class="sv big1">' + mark(w.sv) + '</p>')
    : '<p class="muted">Wie sagt man das auf Schwedisch?</p><p class="big1">' + esc(w.de) + '</p>';
  let fb = "";
  if (Z.ans !== null) {
    const right = Z.opts[Z.ans] === w;
    fb = '<div class="fb ' + (right ? "ok" : "no") + '"><p><b>' + (right ? "Stimmt." : "Fast.") + '</b> <span class="sv">' + mark(w.sv) + '</span> heißt „' + esc(w.de) + '“.</p>' + playBtn(w.sv) + '</div><button class="btn main wide" type="button" data-fnext>Weiter</button>';
  }
  return bar + '<div class="card quiz">' + prompt + '</div><div class="opts">' + Z.opts.map((o, n) => {
    let c = ""; if (Z.ans !== null) { if (o === w) c = " right"; else if (n === Z.ans) c = " wrong"; }
    return '<button class="btn opt' + c + (Z.kind === "verstehen" ? " svopt" : "") + '" type="button" data-fopt="' + n + '"' + (Z.ans !== null ? " disabled" : "") + '>' + esc(label(o)) + '</button>';
  }).join("") + '</div>' + fb;
}
function freeBuild(Z) {
  const s = Z.items[Z.i];
  if (Z.cur !== Z.i) {
    Z.cur = Z.i; Z.ans = null; Z.built = [];
    const tk = s[0].split(" ").map((t, i) => { t = t.replace(/[.,!?]/g, ""); if (i === 0 && !PROPER.includes(t)) t = t.charAt(0).toLowerCase() + t.slice(1); return t; });
    Z.pool = shuffle(tk.map((t) => ({ t })));
  }
  const used = new Set(Z.built), dis = Z.ans !== null ? " disabled" : "";
  return '<div class="card quiz"><p class="small muted">Tippe die Wörter in die richtige Reihenfolge.</p><p class="big1">' + esc(s[1]) + '</p>' +
    '<div class="built">' + (Z.built.length ? Z.built.map((pi) => '<button class="chip on" type="button" data-funbuild="' + pi + '"' + dis + '>' + esc(Z.pool[pi].t) + '</button>').join("") : '<span class="muted small">Dein Satz erscheint hier.</span>') + '</div></div>' +
    '<div class="pool">' + Z.pool.map((p, pi) => used.has(pi) ? "" : '<button class="chip" type="button" data-fbuild="' + pi + '"' + dis + '>' + esc(p.t) + '</button>').join("") + '</div>' +
    (Z.ans === null ? '<div class="row">' + (canSpeak() ? '<button class="btn" type="button" data-say="' + esc(s[0]) + '">Vorsagen lassen</button>' : "") + '<button class="btn main" type="button" data-fcheckb' + (Z.built.length === Z.pool.length ? "" : " disabled") + '>Prüfen</button></div>'
      : '<div class="fb ' + (Z.ans ? "ok" : "no") + '"><p><b>' + (Z.ans ? "Genau so." : "Fast. So heißt es:") + '</b> <span class="sv">' + mark(s[0]) + '</span></p>' + playBtn(s[0]) + '</div><button class="btn main wide" type="button" data-fnext>Weiter</button>');
}
// ---------- Grammatik-Werkstatt ----------
let GZ = null, GLV = null;
function gramView() {
  if (GLV === null) GLV = S.level === 2 ? 2 : 1;
  if (GZ) return gramSession();
  const list = GRAMMAR_DRILLS.filter((g) => g.lv === GLV);
  return '<p class="muted">Kurze Lückensätze zu je einem Muster. Nach jeder Antwort siehst und hörst du den ganzen Satz.</p>' +
    '<div class="chips">' + [[1, "Niveau A"], [2, "Niveau B"]].map((x) => '<button type="button" class="pick" data-glv="' + x[0] + '" aria-pressed="' + (GLV === x[0]) + '">' + x[1] + '</button>').join("") + '</div>' +
    '<div class="gramlist">' + list.map((g) => '<button type="button" class="card gtopic" data-gstart="' + g.id + '"><b>' + esc(g.title) + '</b><span class="small muted">' + esc(g.rule) + '</span></button>').join("") + '</div>';
}
function gFull(it, opt) {
  const s = (it[0] + " " + opt + " " + it[1]).replace(/\s*\([^)]*\)/g, "").replace(/\s+([?!.,])/g, "$1").replace(/\s+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function gramSession() {
  const Z = GZ, g = Z.g;
  const head = '<div class="fprog"><span class="small muted">' + esc(g.title) + ' · Satz ' + Math.min(Z.i + 1, Z.items.length) + ' von ' + Z.items.length + '</span>' +
    '<span class="meter wide"><i style="width:' + Math.round(Math.min(Z.i, Z.items.length) / Z.items.length * 100) + '%"></i></span><button class="linkish" type="button" data-gback>Beenden</button></div>';
  if (Z.i >= Z.items.length) return '<div class="card note done" style="background:var(--mint)"><h2>' + esc(g.title) + ': geschafft.</h2><p>Komm ruhig öfter wieder. Muster sitzen durch Wiederholung, nicht durch Pauken.</p></div>' +
    '<div class="opts two"><button class="btn" type="button" data-gback>Andere Themen</button><button class="btn main" type="button" data-gstart="' + g.id + '">Noch einmal</button></div>';
  const it = Z.items[Z.i];
  if (Z.cur !== Z.i) { Z.cur = Z.i; Z.ans = null; Z.order = shuffle(it[2].map((o, k) => k)); }
  const gap = Z.ans === null ? '<span class="gap">?</span>' : '<span class="gap filled">' + esc(it[2][it[3]]) + '</span>';
  let fb = "";
  if (Z.ans !== null) {
    const ok = Z.ans === it[3], full = gFull(it, it[2][it[3]]);
    fb = '<div class="fb ' + (ok ? "ok" : "no") + '"><div><p><b>' + (ok ? "Stimmt." : "Fast. Richtig ist „" + esc(it[2][it[3]]) + "“.") + '</b></p>' +
      '<p class="sv big2">' + mark(full) + '</p><p class="small">' + esc(it[4]) + '</p>' + (ok ? "" : '<p class="small muted">' + esc(g.rule) + '</p>') + '</div>' + playBtn(full) + '</div>' +
      '<button class="btn main wide" type="button" data-gnext>Weiter</button>';
  }
  return head + '<div class="card quiz"><p class="muted small">Was gehört in die Lücke?</p><p class="big2 gsent">' + esc(it[0]) + ' ' + gap + ' ' + esc(it[1]) + '</p></div>' +
    '<div class="opts">' + Z.order.map((k) => {
      let c = ""; if (Z.ans !== null) { if (k === it[3]) c = " right"; else if (k === Z.ans) c = " wrong"; }
      return '<button class="btn opt svopt' + c + '" type="button" data-gopt="' + k + '"' + (Z.ans !== null ? " disabled" : "") + '>' + esc(it[2][k]) + '</button>';
    }).join("") + '</div>' + fb;
}

// ---------- Geschichten ----------
const QA = {};
let storyTr = false;
function storyList() {
  const lv = S.level === 2 ? 2 : 1, list = STORIES.filter((s) => s.lv === lv);
  return '<h2 class="sect">Geschichten</h2><p class="small muted">Kurze Texte zum Lesen und Hören, mit Fragen zum Verständnis.</p><div class="storylist">' +
    list.map((s) => '<a class="card storycard" href="#story-' + s.id + '"><b class="sv">' + esc(s.title) + '</b><span>' + esc(s.de) + '</span><span class="small muted">' + s.text.join(" ").split(/\s+/).length + ' Wörter · ' + (QA[s.id] && Object.keys(QA[s.id]).length === s.qs.length ? "gelesen" : "neu") + '</span></a>').join("") + '</div>';
}
function viewStory(id) {
  const s = STORIES.find((x) => x.id === id);
  if (!s) return viewHoeren(false);
  const qa = QA[id] || (QA[id] = {});
  return '<section class="story"><a class="back" href="#hoeren">‹ Zurück zur Hörecke</a>' +
    '<div class="shead" style="background:var(--lilac)"><div><p class="small muted">Geschichte · Niveau ' + (s.lv === 1 ? "A" : "B") + '</p><h1 class="sv">' + esc(s.title) + '</h1><p>' + esc(s.de) + '</p></div>' + icon({ id: "b-historia" }, "big") + '</div>' +
    '<div class="row">' + (canSpeak() ? '<button class="btn main" type="button" data-storyall="' + id + '">Ganz vorlesen</button>' + speedPill() : "") +
    '<button class="btn" type="button" data-storytr aria-pressed="' + storyTr + '">' + (storyTr ? "Wörter ausblenden" : "Wichtige Wörter") + '</button></div>' +
    (storyTr ? '<div class="card gloss">' + s.gloss.map((g) => '<span><b class="sv">' + esc(g[0]) + '</b> ' + esc(g[1]) + '</span>').join("") + '</div>' : "") +
    '<div class="card storytext">' + s.text.map((p, i) => '<div class="para" data-line="' + id + "-" + i + '">' + playBtn(p) + '<p>' + mark(p) + '</p></div>').join("") + '</div>' +
    '<h2 class="sect">Hast du es verstanden?</h2>' +
    s.qs.map((q, qi) => {
      const a = qa[qi];
      if (!q.order) q.order = shuffle(q[1].map((x, k) => k));
      return '<div class="card"><p><b>' + esc(q[0]) + '</b></p><div class="opts">' + q.order.map((k) => {
        let c = ""; if (a !== undefined) { if (k === q[2]) c = " right"; else if (k === a) c = " wrong"; }
        return '<button class="btn opt' + c + '" type="button" data-sq="' + id + '|' + qi + '|' + k + '"' + (a !== undefined ? " disabled" : "") + '>' + esc(q[1][k]) + '</button>';
      }).join("") + '</div>' + (a !== undefined ? '<p class="small">' + (a === q[2] ? "Stimmt." : "Fast. Richtig ist: " + esc(q[1][q[2]]) + ".") + '</p>' : "") + '</div>';
    }).join("") + '</section>';
}

$("#view").addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.glv !== undefined) { GLV = Number(d.glv); render(false); }
  else if (d.gstart !== undefined) { const g = GRAMMAR_DRILLS.find((x) => x.id === d.gstart); GZ = { g, items: shuffle(g.items), i: 0, cur: -1, ans: null }; render(false); window.scrollTo(0, 0); }
  else if (d.gopt !== undefined) { const it = GZ.items[GZ.i]; GZ.ans = Number(d.gopt); stopSpeak(); if (GZ.ans === it[3]) speak(gFull(it, it[2][it[3]])); render(false); }
  else if (d.gnext !== undefined) { const it = GZ.items[GZ.i]; if (GZ.ans !== it[3]) GZ.items.push(it); GZ.i++; render(false); }
  else if (d.gback !== undefined) { GZ = null; stopSpeak(); render(false); }
  else if (d.storyall !== undefined) {
    const id = d.storyall, s = STORIES.find((x) => x.id === id);
    speakSeq(s.text.map((p) => ["A", p]), (i) => document.querySelectorAll('[data-line^="' + id + '-"]').forEach((el) => el.classList.toggle("now", el.dataset.line === id + "-" + i)));
  }
  else if (d.storytr !== undefined) { storyTr = !storyTr; render(false); }
  else if (d.sq !== undefined) { const [id, qi, k] = d.sq.split("|"); QA[id][Number(qi)] = Number(k); render(false); }
});

// ---------- Eine feste Stimme wählen ----------
function voiceCard() {
  return '<div class="card" style="background:var(--mint)"><h2>Die Stimme</h2><p>Alle Wörter, Sätze, Gespräche, Geschichten und Werkstatt-Sätze sind fest aufgenommen, mit derselben schwedischen Stimme und in drei Tempi. Darum klingt jedes Wort bei jedem Antippen gleich, auf jedem Gerät.</p><p class="small muted">Nur die frei formulierten Antworten im Rollenspiel werden live vorgelesen, weil es sie vorher noch nicht gibt. Sie klingen deshalb anders.</p><div class="row">' + playBtn("Hej! Välkommen till Sverige.") + '<span class="sv">Hej! Välkommen till Sverige.</span></div></div>';
}
$("#view").addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  const d = t.dataset;
  if (d.voice !== undefined) {
    voiceName = d.voice; try { localStorage.setItem(VKEY, voiceName); } catch (x) {}
    render(false); stopSpeak(); speak("Hej! Välkommen till Sverige.");
  } else if (d.engine !== undefined) {
    engine = d.engine; try { localStorage.setItem(EKEY, engine); } catch (x) {}
    render(false); stopSpeak(); speak("Hej! Välkommen till Sverige.");
  }
});
// ---------- Sprechen: Rollenspiele mit Claude ----------
const SCEN = [
  { id: "cafe", lv: 0, title: "Im Café bestellen", role: "Barista in einem Café in Stockholm", goal: "Bestell etwas zu trinken und etwas Süßes, und bezahle.", open: ["Hej! Vad får det vara?", "Hallo! Was darf es sein?"] },
  { id: "vag", lv: 0, title: "Nach dem Weg fragen", role: "freundliche Passantin in Göteborg", goal: "Frag, wie du zum Bahnhof kommst, und bedank dich.", open: ["Hej! Kan jag hjälpa dig med något?", "Hallo! Kann ich dir mit etwas helfen?"] },
  { id: "camp", lv: 0, title: "Auf dem Campingplatz", role: "Mitarbeiter an der Rezeption eines Campingplatzes", goal: "Frag nach einem Platz für das Wohnmobil, zwei Nächte, mit Strom.", open: ["Hej och välkomna! Hur kan jag hjälpa er?", "Hallo und willkommen! Wie kann ich euch helfen?"] },
  { id: "hotell", lv: 1, title: "Check-in im Hotel", role: "Rezeptionistin in einem Hotel", goal: "Check ein und frag nach der Frühstückszeit und dem WLAN-Passwort.", open: ["God kväll och välkommen! Har du bokat?", "Guten Abend und willkommen! Hast du gebucht?"] },
  { id: "lakare", lv: 1, title: "Termin beim Arzt", role: "Mitarbeiterin am Telefon einer vårdcentral", goal: "Beschreib, was dir wehtut und seit wann, und vereinbare einen Termin.", open: ["Vårdcentralen, hej. Vad gäller det?", "Gesundheitszentrum, hallo. Worum geht es?"] },
  { id: "granne", lv: 1, title: "Die Nachbarin am Ferienhaus", role: "freundliche, neugierige Nachbarin in einem Ferienhausgebiet", goal: "Stell dich vor, erzähl, woher ihr kommt und was ihr vorhabt.", open: ["Hej! Är det ni som har hyrt det gula huset?", "Hallo! Seid ihr die, die das gelbe Haus gemietet haben?"] },
  { id: "visning", lv: 2, title: "Wohnungsbesichtigung", role: "Vermieter bei einer Wohnungsbesichtigung", goal: "Frag nach Miete, Einzug und was enthalten ist, und sag, warum du die Wohnung möchtest.", open: ["Välkommen in! Det här är alltså lägenheten. Vad vill du veta?", "Komm herein! Das ist also die Wohnung. Was möchtest du wissen?"] },
  { id: "fika", lv: 2, title: "Diskussion beim Fika", role: "Kollege beim Fika, der gern diskutiert", goal: "Sag deine Meinung zu Homeoffice und begründe sie.", open: ["Vad tycker du egentligen om att jobba hemifrån?", "Was hältst du eigentlich davon, von zu Hause zu arbeiten?"] },
  { id: "semester", lv: 2, title: "Vom Urlaub erzählen", role: "Freundin, die nach deinem letzten Urlaub fragt", goal: "Erzähl in der Vergangenheit, was ihr erlebt habt und was das Schönste war.", open: ["Hej! Hur var semestern? Berätta allt!", "Hallo! Wie war der Urlaub? Erzähl alles!"] }];
let SPM = "rolle", RP = null;
function viewSprechen(auto) {
  const tabs = '<div class="seg two" role="group" aria-label="Art des Sprechens">' +
    '<button type="button" data-spm="rolle" aria-pressed="' + (SPM === "rolle") + '"><b>Rollenspiel</b><span>mit Claude reden</span></button>' +
    '<button type="button" data-spm="nach" aria-pressed="' + (SPM === "nach") + '"><b>Nachsprechen</b><span>Sätze üben</span></button></div>';
  return '<section class="sprechen"><h1>Sprechen</h1>' + tabs + (SPM === "nach" ? viewNach(auto) : rpView()) + '</section>';
}
function rpView() {
  if (!RP) {
    const list = SCEN.filter((s) => s.lv === S.level), rest = SCEN.filter((s) => s.lv !== S.level);
    const card = (s) => '<button type="button" class="card gtopic" data-rpstart="' + s.id + '"><b>' + esc(s.title) + '</b><span class="small muted">' + esc(s.goal) + '</span><span class="small">' + ["Start", "Niveau A", "Niveau B"][s.lv] + '</span></button>';
    return '<p class="muted">Claude spielt die andere Person, du antwortest auf Schwedisch, gesprochen oder getippt. Nach jeder Antwort siehst du, wie es natürlich klingt.</p>' +
      (SM ? "" : '<div class="card note"><p>Rollenspiele brauchen Claude als Gesprächspartner. Das gibt es nur im Hub auf claude.ai, nicht in der App. Nachsprechen geht hier trotzdem.</p></div>') +
      '<div class="gramlist">' + list.map(card).join("") + '</div><h2 class="sect">Andere Niveaus</h2><div class="gramlist">' + rest.map(card).join("") + '</div>';
  }
  const s = RP.sc;
  const bubbles = RP.msgs.map((m) => m.who === "p"
    ? '<li class="a">' + playBtn(m.sv, "A") + '<div><p class="sv">' + mark(m.sv) + '</p>' + (RP.tr ? '<p class="small muted">' + esc(m.de) + '</p>' : "") + '</div></li>'
    : '<li class="b"><div><p>' + esc(m.sv) + '</p>' + (m.korr ? '<p class="small rpfix">Natürlicher: <span class="sv">' + mark(m.korr) + '</span></p>' : (m.checked ? '<p class="small rpok">Passt so.</p>' : "")) + (m.tipp ? '<p class="small muted">' + esc(m.tipp) + '</p>' : "") + '</div></li>').join("");
  return '<div class="card rphead"><div class="fprog"><b>' + esc(s.title) + '</b><button class="linkish" type="button" data-rpend>Beenden</button></div><p class="small muted">Dein Ziel: ' + esc(s.goal) + '</p></div>' +
    '<ol class="talk rp">' + bubbles + (RP.busy ? '<li class="a"><div><p class="muted">… schreibt</p></div></li>' : "") + '</ol>' +
    (RP.err ? '<div class="card note"><p>' + esc(RP.err) + '</p></div>' : "") +
    (RP.done ? '<div class="card note done" style="background:var(--mint)"><h2>Ziel erreicht.</h2><p>Du hast das Gespräch auf Schwedisch geführt. Spiel es ruhig noch einmal, mit anderen Worten.</p><div class="row"><button class="btn main" type="button" data-rpstart="' + s.id + '">Noch einmal</button><button class="btn" type="button" data-rpend>Andere Situation</button></div></div>'
      : '<div class="card sayform"><label class="small muted" for="rpIn">Deine Antwort auf Schwedisch</label><textarea id="rpIn" rows="2" lang="sv" autocomplete="off" spellcheck="false" placeholder="Sprich oder tippe hier">' + esc(RP.text) + '</textarea><p id="sayPartial" class="small muted" aria-live="polite"></p>' +
        micRow("rpIn", '<button class="btn main" type="button" data-rpsend' + (RP.busy ? " disabled" : "") + '>Senden</button>') +
        '<div class="row"><button class="btn" type="button" data-rptr aria-pressed="' + RP.tr + '">' + (RP.tr ? "Übersetzung aus" : "Übersetzung an") + '</button>' +
        (RP.idea ? (RP.showIdea ? '<p class="small">Idee: <span class="sv">' + mark(RP.idea) + '</span></p>' : '<button class="btn" type="button" data-rpidea>Idee zeigen</button>') : "") + '</div></div>');
}
function rpStart(id) {
  const sc = SCEN.find((x) => x.id === id);
  RP = { sc, msgs: [{ who: "p", sv: sc.open[0], de: sc.open[1] }], text: "", busy: false, err: "", done: false, tr: false, idea: "", showIdea: false };
  render(false); window.scrollTo(0, 0); stopSpeak(); speak(sc.open[0]);
}
async function rpSend() {
  const R = RP, text = R.text.trim();
  if (!text || R.busy) return;
  if (!SM) { R.err = "Das Rollenspiel gibt es nur im Hub auf claude.ai. In der App kannst du Nachsprechen üben."; render(false); return; }
  if (DI && DI.active()) DI.stop().catch(() => {});
  const mine = { who: "u", sv: text };
  R.msgs.push(mine); R.text = ""; R.busy = true; R.err = ""; R.idea = ""; R.showIdea = false; render(false);
  const lvn = ["Anfänger, ganz einfach", "Niveau A, einfache Alltagssätze", "Niveau B, natürliche Alltagssprache"][R.sc.lv];
  const log = R.msgs.map((m) => (m.who === "p" ? "Partner: " : "Lernender: ") + m.sv).join("\n");
  const prompt = "Du bist Gesprächspartner in einem Schwedisch-Rollenspiel für einen deutschsprachigen Erwachsenen (" + lvn + "). Deine Rolle: " + R.sc.role + ". Ziel des Lernenden: " + R.sc.goal +
    "\nBisheriges Gespräch:\n" + log +
    "\nAntworte als Partner in korrektem, natürlichem Schwedisch passend zum Niveau, höchstens zwei kurze Sätze, freundlich, und bring das Gespräch zum Ziel. Prüfe dabei die letzte Nachricht des Lernenden, sie kann per Spracherkennung entstanden sein. Antworte ausschließlich mit JSON in dieser Form: " +
    "{\"reply\":\"deine schwedische Antwort\",\"de\":\"deutsche Übersetzung deiner Antwort\",\"korrektur\":\"die letzte Nachricht des Lernenden als korrektes, natürliches Schwedisch, oder leer, wenn sie schon gut war\",\"tipp\":\"höchstens ein kurzer Hinweis auf Deutsch, oder leer\",\"vorschlag\":\"ein einfacher schwedischer Satz, den der Lernende als Nächstes sagen könnte\",\"fertig\":false}. Setze fertig auf true, sobald das Ziel erreicht ist und dein reply das Gespräch freundlich abschließt.";
  try {
    let r = await SM.json(prompt);
    if (typeof r === "string") r = JSON.parse(r);
    const s = (v) => (typeof v === "string" ? v.trim() : "");
    mine.checked = true; mine.korr = s(r && r.korrektur); mine.tipp = s(r && r.tipp);
    if (mine.korr && norm(mine.korr) === norm(text)) mine.korr = "";
    const reply = s(r && r.reply);
    if (reply) { R.msgs.push({ who: "p", sv: reply, de: s(r && r.de) }); }
    R.idea = s(r && r.vorschlag); R.done = !!(r && r.fertig === true);
    R.busy = false;
    if (RP === R) { render(false); if (reply) { stopSpeak(); speak(reply); } }
  } catch (e) {
    R.busy = false;
    R.err = e && e.code === "not_granted" ? "Du hast Claude für diese Seite ausgeschaltet. Im Menü der Seite unter Berechtigungen kannst du es wieder erlauben." : e && e.code === "rate_limited" ? "Claude braucht eine kurze Pause. Versuch es gleich noch einmal." : "Das hat gerade nicht geklappt. Versuch es noch einmal.";
    if (RP === R) render(false);
  }
}
$("#view").addEventListener("input", (e) => { if (e.target.id === "rpIn" && RP) RP.text = e.target.value; });
$("#view").addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.spm !== undefined) { SPM = d.spm; stopSpeak(); render(true); }
  else if (d.rpstart !== undefined) rpStart(d.rpstart);
  else if (d.rpend !== undefined) { RP = null; stopSpeak(); render(false); }
  else if (d.rpsend !== undefined) { const f = $("#rpIn"); if (f) RP.text = f.value; rpSend(); }
  else if (d.rptr !== undefined) { RP.tr = !RP.tr; render(false); }
  else if (d.rpidea !== undefined) { RP.showIdea = true; render(false); }
});
// ---------- Schreiben: Tippen und Diktat ----------
const LETTERS = ["å", "ä", "ö", "Å", "Ä", "Ö"];
const typable = (sv) => !/[…,]/.test(sv);
const wNorm = (s) => String(s).toLowerCase().replace(/[.,!?…:;"„“”'’]/g, " ").replace(/(^| )i (dag|morgon|kväll|morse|går)(?= |$)/g, "$1i$2").replace(/\s+/g, " ").trim();
function wCheck(target, typed) {
  const a = wNorm(target), b = wNorm(typed);
  if (!b) return null;
  if (a === b) return { v: "ok" };
  const strip = (s) => s.replace(/^(en|ett|att) /, "");
  if (strip(a) === b) return { v: "article" };
  const fa = fold(a), fb = fold(b);
  if (fa === fb || fold(strip(a)) === fb) return { v: "accent" };
  const tol = fa.length >= 24 ? 3 : fa.length >= 10 ? 2 : fa.length >= 4 ? 1 : 0;
  if (lev(fa, fb) <= tol) return { v: "typo" };
  return { v: "no" };
}
function markMiss(target, typed) {
  const have = new Set(wNorm(typed).split(" "));
  return target.split(" ").map((w) => { const n = wNorm(w); return n && !have.has(n) ? '<mark>' + esc(w) + '</mark>' : esc(w); }).join(" ");
}
const WMSG = { ok: "Richtig.", article: "Richtig. Mit Artikel heißt es:", accent: "Fast. Achte auf å, ä und ö:", typo: "Fast, nur ein kleiner Unterschied:", no: "So heißt es:" };
function writeCard(P, auto) {
  const it = P.items[P.i];
  if (P.cur !== P.i) { P.cur = P.i; P.text = ""; P.res = null; if (auto && it.t === "d") speak(it.sv); }
  const prompt = it.t === "d"
    ? '<p class="muted">Hör zu und schreib, was du hörst.</p><button class="btn soft bigplay" type="button" data-say="' + esc(it.sv) + '">' + PLAY + ' Anhören</button>' + speedPill()
    : '<p class="muted">Schreib es auf Schwedisch.</p><p class="big1">' + esc(it.de) + '</p>';
  const head = '<div class="card quiz"><p class="small muted">' + (P.i + 1) + ' von ' + P.items.length + (it.t === "d" ? " · Diktat" : " · Tippen") + '</p>' + prompt;
  const input = '<input id="wIn" class="win" type="text" lang="sv" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="Hier schreiben …" value="' + esc(P.text) + '"' + (P.res ? " disabled" : "") + '>';
  if (!P.res) return head + input + '<div class="letters" aria-label="Sonderzeichen">' + LETTERS.slice(0, 3).map((l) => '<button class="chip" type="button" data-wl="' + l + '">' + l + '</button>').join("") + '</div></div>' +
    '<div class="row"><button class="btn" type="button" data-wskip>Weiß ich nicht</button><button class="btn main" type="button" data-wcheck>Prüfen</button></div>';
  const v = P.res.v, good = v !== "no";
  const shown = v === "ok" ? mark(it.sv) : markMiss(it.sv, P.text);
  return head + input + '</div><div class="fb ' + (v === "ok" ? "ok" : good ? "mid" : "no") + '"><p><b>' + (P.res.skip ? "Kein Problem. So heißt es:" : WMSG[v]) + '</b> <span class="sv">' + shown + '</span>' +
    (it.t === "d" ? '<br><span class="small muted">' + esc(it.de) + '</span>' : "") + (good ? "" : '<br><span class="small">Das kommt gleich noch einmal.</span>') + '</p>' + playBtn(it.sv) + '</div>' +
    '<button class="btn main wide" type="button" data-wnext>Weiter</button>';
}
function stepWrite(st, auto) {
  if (!L.W) {
    const words = st.words.map((w, i) => ({ t: "w", sv: w[0], de: w[1], key: st.id + ":" + i })).filter((x) => typable(x.sv));
    const items = shuffle(words).slice(0, 6).concat(shuffle(st.sents).slice(0, 2).map((s) => ({ t: "d", sv: s[0], de: s[1] })));
    L.W = { items, i: 0, text: "", res: null, cur: -1 };
  }
  if (L.W.i >= L.W.items.length) return doneCard("Das hast du selbst geschrieben.", 5, "Weiter zum Sprechen");
  return writeCard(L.W, auto);
}
const curW = () => (current() === "ueben" && UT === "frei" && FZ && (FZ.kind === "tippen" || FZ.kind === "diktat") ? FZ
  : current().startsWith("station-") && L && L.step === 4 && !L.fin ? L.W : null);
function wFocus() { const i = $("#wIn"); if (i && !i.disabled) { i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch (e) {} } }
function wDo(skip) {
  const P = curW(); if (!P || P.res) return;
  const it = P.items[P.i], inp = $("#wIn");
  if (inp) P.text = inp.value;
  let r = skip ? { v: "no", skip: true } : wCheck(it.sv, P.text);
  if (!r) { wFocus(); return; }
  P.res = r;
  if (it.key) grade(it.key, r.v !== "no");
  stopSpeak(); speak(it.sv);
  render(false);
}
$("#view").addEventListener("pointerdown", (e) => {
  const b = e.target.closest("[data-wl]"); if (!b) return;
  e.preventDefault();
  const i = $("#wIn"), P = curW(); if (!i || !P || P.res) return;
  const s = i.selectionStart ?? i.value.length, en = i.selectionEnd ?? s;
  i.value = i.value.slice(0, s) + b.dataset.wl + i.value.slice(en); P.text = i.value;
  i.focus(); try { i.setSelectionRange(s + 1, s + 1); } catch (er) {}
});
$("#view").addEventListener("input", (e) => { if (e.target.id === "wIn") { const P = curW(); if (P) P.text = e.target.value; } });
$("#view").addEventListener("keydown", (e) => { if (e.target.id === "wIn" && e.key === "Enter") { e.preventDefault(); wDo(false); } });
$("#view").addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.wcheck !== undefined) wDo(false);
  else if (d.wskip !== undefined) wDo(true);
  else if (d.wnext !== undefined) {
    const P = curW(); if (!P) return;
    const it = P.items[P.i];
    if (P.res && P.res.v === "no" && !it.again) P.items.push(Object.assign({}, it, { again: true }));
    P.i++; P.cur = -1; render(true); wFocus();
  }
});

// ---------- Das kann ich schon ----------
const CANDO = {
  hej: "Ich kann grüßen, mich bedanken und mich verabschieden.",
  jag: "Ich kann sagen, wer ich bin und woher ich komme.",
  siffror: "Ich kann Zahlen verstehen und nach Preisen fragen.",
  fika: "Ich kann im Café bestellen und bezahlen.",
  handla: "Ich kann einkaufen und nach etwas fragen.",
  vagen: "Ich kann nach dem Weg fragen und die Antwort verstehen.",
  natur: "Ich komme auf dem Campingplatz und in der Natur zurecht.",
  familj: "Ich kann von meiner Familie erzählen.",
  vader: "Ich kann über das Wetter plaudern.",
  hjalp: "Ich kann um Hilfe bitten, wenn etwas schiefgeht.",
  bo: "Ich kann über Wohnen und Alltag sprechen.",
  "a-dag": "Ich kann meinen Tagesablauf beschreiben.",
  "a-vecka": "Ich kann mich für einen Tag und eine Uhrzeit verabreden.",
  "a-igar": "Ich kann erzählen, was gestern war.",
  "a-plan": "Ich kann sagen, was ich vorhabe.",
  "a-resa": "Ich kann Fahrkarten kaufen und mich im Verkehr zurechtfinden.",
  "a-klader": "Ich kann Kleidung kaufen und beschreiben.",
  "a-hemma": "Ich kann über Wohnung und Haushalt sprechen.",
  "a-halsa": "Ich kann beim Arzt sagen, was mir fehlt.",
  "a-mat": "Ich kann übers Kochen reden und sagen, wie etwas schmeckt.",
  "a-telefon": "Ich kann telefonieren und etwas buchen.",
  "a-manad": "Ich kann Monate, Jahreszeiten und ein Datum nennen.",
  "a-tal": "Ich verstehe große Zahlen, Preise und Entfernungen.",
  "a-modal": "Ich kann sagen, was ich kann, will, muss und darf.",
  "a-familj": "Ich kann sagen, wem etwas gehört.",
  "a-farg": "Ich kann Farben nennen und Dinge vergleichen.",
  "a-bil": "Ich komme mit Auto und Fähre zurecht.",
  "a-boende": "Ich kann einchecken und nach dem Nötigen fragen.",
  "a-fritid": "Ich kann über Freizeit reden und sagen, wie oft ich etwas mache.",
  "a-krog": "Ich kann im Restaurant bestellen, auch mit Sonderwünschen.",
  "a-fraga": "Ich kann mit wer, was, wo und warum nachfragen.",
  "b-jag": "Ich kann ausführlicher von mir erzählen.",
  "b-asikt": "Ich kann meine Meinung sagen.",
  "b-eftersom": "Ich kann begründen und Gedanken verbinden.",
  "b-jobb": "Ich komme in Arbeit und Besprechungen zurecht.",
  "b-bostad": "Ich kann eine Wohnung suchen und mit Behörden umgehen.",
  "b-historia": "Ich kann eine kleine Geschichte erzählen.",
  "b-om": "Ich kann Wünsche und Möglichkeiten ausdrücken.",
  "b-nyheter": "Ich kann einfache Nachrichten verstehen und darüber reden.",
  "b-kanslor": "Ich kann über Gefühle und Beziehungen sprechen.",
  "b-vardag": "Ich kenne schwedische Feste, Bräuche und Redewendungen.",
  "b-som": "Ich kann Sätze mit som verbinden.",
  "b-undra": "Ich kann höflich und indirekt fragen.",
  "b-plural": "Ich kann die Mehrzahl bilden.",
  "b-adj": "Ich kann Adjektive in der bestimmten Form verwenden.",
  "b-sin": "Ich weiß, wann sin und wann hans passt.",
  "b-miljo": "Ich kann über Umwelt und Alltag sprechen.",
  "b-vard": "Ich komme im Gesundheitswesen zurecht und kann Rat geben.",
  "b-skola": "Ich kann über Kita, Schule und Ferien sprechen.",
  "b-pengar": "Ich kann über Geld und Bezahlen im Alltag reden.",
  "b-samtal": "Ich kann ein Gespräch mit kleinen Wörtern lebendig halten."
};
function canCard() {
  const all = LEVELS.slice(0, 3).flatMap((l) => l.st).filter((st) => CANDO[st.id]);
  const done = all.filter((st) => S.done[st.id]);
  const next = STATIONS.find((st) => !S.done[st.id]);
  const li = (st) => '<li><span class="tick" aria-hidden="true">✓</span>' + esc(CANDO[st.id]) + '</li>';
  return '<div class="card can"><p class="small muted">Das kann ich schon' + (done.length ? " · " + done.length + " von " + all.length : "") + '</p>' +
    (done.length ? '<ul class="canl">' + done.slice(-3).map(li).join("") + '</ul>' +
      (done.length > 3 ? '<details><summary class="small">Alle ' + done.length + ' anzeigen</summary><ul class="canl">' + done.map(li).join("") + '</ul></details>' : "")
      : '<p>Nach deiner ersten Station steht hier, was du schon kannst.</p>') +
    (next && CANDO[next.id] ? '<p class="small muted">Als Nächstes: ' + esc(CANDO[next.id]) + '</p>' : "") + '</div>';
}
new MutationObserver(() => {
  const s = document.querySelector('.steps [aria-selected="true"]');
  if (s && s.parentNode) s.parentNode.scrollLeft = Math.max(0, s.offsetLeft - s.parentNode.offsetLeft - 24);
}).observe($("#view"), { childList: true });
// ---------- Wissen ----------
const SOUNDS = [
  ["å", "wie o in „Ofen“", "två", "zwei"],
  ["ä und ö", "fast wie im Deutschen", "smörgås", "belegtes Brot"],
  ["o", "oft wie ein u", "god morgon", "Guten Morgen"],
  ["u", "zwischen ü und u, mit runden Lippen", "hus", "Haus"],
  ["k vor e, i, y, ä, ö", "weich, wie „ch“ in „ich“", "köpa", "kaufen"],
  ["tj und kj", "auch wie „ch“ in „ich“", "tjugo", "zwanzig"],
  ["sj, stj, skj", "ein gehauchtes „sch“, weit hinten", "sju", "sieben"],
  ["sk vor e, i, y, ä, ö", "ebenso gehaucht", "skön", "angenehm"],
  ["g vor e, i, y, ä, ö", "wie j", "göra", "machen"],
  ["hj, dj, lj, gj", "wie j, der erste Buchstabe bleibt stumm", "hjälp", "Hilfe"],
  ["rs", "wie „sch“", "mars", "März"],
  ["rt, rd, rn", "das r verschmilzt mit dem Laut danach", "barn", "Kind"]];
const GRAMMAR = [
  ["Verben bleiben gleich", "Egal wer: jag är, du är, vi är. In der Gegenwart enden Verben fast immer auf -r: pratar, bor, kommer.", "Vi bor i Berlin."],
  ["en und ett", "Es gibt zwei Geschlechter: en bil (ein Auto), ett hus (ein Haus). Der bestimmte Artikel wandert ans Ende: bilen, huset.", "Huset är rött."],
  ["Das Verb steht an zweiter Stelle", "Fängt der Satz mit etwas anderem an, rückt das Verb trotzdem auf Platz zwei. Wie im Deutschen.", "Idag regnar det."],
  ["Fragen: das Verb nach vorn", "Für Ja-Nein-Fragen stellst du das Verb an den Anfang.", "Pratar du engelska?"],
  ["Nein sagen mit inte", "Inte steht direkt hinter dem Verb, im Nebensatz davor.", "Jag förstår inte."]];
const CULTURE = [
  ["Alle duzen sich", "Im Laden, beim Arzt, mit der Chefin. Du machst nie etwas falsch, wenn du du sagst."],
  ["Tack an jeder Ecke", "Tack för maten nach dem Essen, tack för senast beim Wiedersehen. Danke sagen ist fast ein Rhythmus."],
  ["Fika und lagom", "Eine Pause mit Kaffee und Gebäck ist heilig. Lagom heißt: genau richtig, nicht zu viel."],
  ["Allemansrätten", "Du darfst in der Natur wandern, baden und Beeren pflücken. Die Regel dahinter: inte störa, inte förstöra. Nicht stören, nichts zerstören."],
  ["Karte statt Bargeld", "Fast überall zahlst du mit Karte, manchmal geht gar kein Bargeld."]];
const EXC = [["jag", "ja"], ["och", "ock"], ["det", "de"], ["är", "e"], ["de, dem", "dom"], ["mig, dig, sig", "mej, dej, sej"], ["vad", "va"], ["med", "me"], ["sedan", "sen"], ["någon, något", "nån, nåt"], ["mycket", "mücke"], ["kanske", "kansche"], ["god morgon", "gomorron"], ["trevligt, roligt", "trevlit, rulit"], ["femtio, trettio", "femti, tretti"], ["Göteborg", "Jöteborj"]];
const SOURCES = [
  ["8 Sidor", "Nachrichten in leichtem Schwedisch zum Lesen, mit Vorlesefunktion.", "https://8sidor.se"],
  ["Radio Sweden på lätt svenska", "Kurze Radionachrichten, langsam gesprochen. Gut für den Weg zur Arbeit.", "https://www.sverigesradio.se/lattsvenska"],
  ["Nyheter på lätt svenska", "Fernsehnachrichten von SVT in einfacher Sprache, mit Bildern.", "https://www.svtplay.se/nyheter-pa-latt-svenska"]];
function offlineCard() {
  if (window.claude) return "";
  const sa = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone;
  return '<div class="card" style="background:var(--mint)"><h2>App und offline</h2>' +
    (sa ? "" : '<p>Auf dem iPhone in Safari unten auf Teilen tippen, dann „Zum Home-Bildschirm“. Danach startet Svenska wie eine App, auch ohne Netz.</p>') +
    '<p class="small muted" id="offNote">' + esc(window.OFFNOTE || "") + '</p>' +
    '<p class="small muted">Dein Fortschritt liegt auf diesem Gerät. Er wandert nicht zu anderen Geräten oder zum Hub auf claude.ai.</p></div>';
}
function viewWissen() {
  const g = (rows) => rows.map((x) => '<div class="gram"><h3>' + esc(x[0]) + '</h3><p>' + esc(x[1]) + '</p>' + (x[2] ? '<div class="row">' + playBtn(x[2]) + '<span class="sv">' + mark(x[2]) + '</span></div>' : "") + '</div>').join("");
  return '<section class="wissen"><h1>Wissen</h1><p class="muted">Kleine Happen zum Nachlesen. Nichts davon musst du auswendig können.</p>' +
    offlineCard() +
    voiceCard() +
    '<div class="card" style="background:var(--sky)"><h2>Sprechen auf dem iPhone</h2><p>Der Hub kann auf dem iPhone nicht selbst zuhören. Die Tastatur kann es aber, und zwar gut.</p>' +
    '<ol class="howto"><li>Einstellungen, Allgemein, Tastatur, Tastaturen, Tastatur hinzufügen: Schwedisch.</li><li>Unter Einstellungen, Allgemein, Tastatur die Diktierfunktion einschalten.</li><li>Im Hub ins Antwortfeld tippen, mit der Globus-Taste auf Svenska wechseln und auf das Mikrofon tippen.</li></ol>' +
    '<p class="small muted">Am Rechner in Chrome oder in der Claude-App zeigt der Hub einen eigenen Knopf zum Sprechen. Rückmeldungen von Claude zu freien Antworten kommen auf allen Geräten, auf denen die Seite das anbietet.</p></div>' +
    '<div class="card"><h2>So klingt Schwedisch</h2><p class="muted small">Schwedisch singt ein bisschen. Die Melodie kommt vom Zuhören.</p><ul class="sounds">' +
    SOUNDS.map((s) => '<li><b class="sv">' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span><span class="ex">' + playBtn(s[2]) + '<span><span class="sv">' + mark(s[2]) + '</span> <span class="muted small">' + esc(s[3]) + '</span></span></span></li>').join("") + '</ul></div>' +
    '<div class="card"><h2>Anders gesprochen als geschrieben</h2><p class="small muted">Diese Wörter sprechen Schweden im Alltag kürzer, als sie geschrieben werden. Die Stimme im Hub liest sie oft vollständig vor. Beides ist richtig, die kurze Form hörst du auf der Straße.</p><ul class="exc">' + EXC.map((x) => '<li>' + playBtn(x[0].split(",")[0]) + '<span class="sv">' + esc(x[0]) + '</span><span>„' + esc(x[1]) + '“</span></li>').join("") + '</ul><p class="small muted">Im Hub stehen diese Formen unter den Wörtern und Sätzen. Unterstrichene Buchstaben folgen einer Ausspracheregel: tippe darauf.</p></div>' + '<div class="card" style="background:var(--mint)"><h2>Grammatik in kleinen Happen</h2>' + g(GRAMMAR) +
    '<p class="small muted">Mehr Grammatik findest du in jeder Station von A und B unter Fokus.</p></div>' +
    '<div class="card" style="background:var(--rose)"><h2>Wie man in Schweden tickt</h2>' + g(CULTURE) + '</div>' +
    '<div class="card" style="background:var(--lilac)"><h2>Der Weg zu B</h2><p>Der Hub gibt dir den Weg, den Grundwortschatz und die wichtigsten Muster. Für B braucht es dazu vor allem eins: viel echtes Schwedisch im Ohr. Diese drei Angebote sind genau dafür gemacht.</p>' +
    SOURCES.map((s) => '<div class="gram"><h3><a href="' + s[2] + '" target="_blank" rel="noopener">' + esc(s[0]) + '</a></h3><p>' + esc(s[1]) + '</p><p class="small muted">' + esc(s[2].replace("https://", "")) + '</p></div>').join("") + '</div>' +
    '<div class="card" style="background:var(--sun)"><h2>Als App auf dem iPhone</h2><p>Öffne diese Seite in Safari, tippe auf Teilen und dann auf „Zum Home-Bildschirm“. Hörst du nichts, prüfe die Lautstärke.</p></div></section>';
}

// ---------- Ansicht und Navigation ----------
function current() { return location.hash.slice(1) || "start"; }
function render(auto) {
  const h = current();
  let html, nav = h;
  if (h.startsWith("station-") && openStation(h.slice(8))) { html = viewStation(auto); nav = "start"; }
  else if (h.startsWith("story-")) { html = viewStory(h.slice(6)); nav = "hoeren"; }
  else if (h === "ueben") html = viewUeben(auto);
  else if (h === "hoeren") html = viewHoeren(auto);
  else if (h === "sprechen") html = viewSprechen(auto);
  else if (h === "wissen") html = viewWissen();
  else { html = viewStart(); nav = "start"; }
  $("#view").innerHTML = html;
  document.querySelectorAll("nav.tabs a").forEach((a) => a.setAttribute("aria-current", a.dataset.nav === nav ? "page" : "false"));
}
function route() {
  stopSpeak();
  const tip = $("#ruleTip"); if (tip) tip.hidden = true;
  if (DI && DI.active()) DI.stop().catch(() => {});
  const h = current();
  if (h === "ueben" && R && !R.q.length) R = null;
  if (!h.startsWith("station-")) L = null;
  render(false); window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
const curP = () => (current() === "sprechen" && SPM === "nach" ? T : current() === "ueben" && UT === "frei" && FZ && FZ.kind === "sprechen" ? FZ : L && L.step === 5 ? L.P : null);

$("#view").addEventListener("change", (e) => { if (e.target.id === "fsSt" && FS) FS.st = e.target.value; });
$("#view").addEventListener("input", (e) => {
  if (e.target.id === "sayIn") { const P = curP(); if (P) P.text = e.target.value; }
  if (e.target.id === "freeIn" && L && L.F) L.F.text = e.target.value;
});
$("#view").addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.mic !== undefined) {
    micTarget = d.mic;
    if (DI.active()) { DI.stop().catch(() => {}); return; }
    stopSpeak();
    DI.start({ language: "sv" }).catch((err) => { if (err && (err.code === "unavailable" || err.code === "not_granted")) { micOff = true; render(false); } });
    return;
  }
  if (d.level !== undefined) { S.level = Number(d.level); STATIONS = LEVELS[S.level].st; L = null; save(); render(false); return; }
  if (d.gofree !== undefined) { UT = "frei"; FZ = null; if (current() === "ueben") render(false); else location.hash = "ueben"; return; }
  if (d.utab !== undefined) { UT = d.utab; stopSpeak(); render(false); return; }
  if (d.fl !== undefined) { FS.lv = d.fl === "all" ? "all" : Number(d.fl); FS.st = "all"; render(false); return; }
  if (d.fk !== undefined) { FS.kind = d.fk; render(false); return; }
  if (d.fstart !== undefined || d.fagain !== undefined) { freeStart(); render(true); window.scrollTo(0, 0); return; }
  if (d.fend !== undefined) { stopSpeak(); FZ = null; render(false); return; }
  if (d.freveal !== undefined) { FZ.show = true; const w = FZ.items[FZ.i]; if (FZ.dir === "de") speak(w.sv); render(false); return; }
  if (d.frev !== undefined) { const w = FZ.items[FZ.i], ok = d.frev === "1"; grade(w.key, ok); if (!ok) FZ.items.push(w); FZ.i++; render(false); return; }
  if (d.fopt !== undefined) {
    FZ.ans = Number(d.fopt); const w = FZ.items[FZ.i];
    grade(w.key, FZ.opts[FZ.ans] === w);
    if (FZ.kind === "verstehen") { stopSpeak(); speak(w.sv); }
    render(false); return;
  }
  if (d.fnext !== undefined) { FZ.i++; render(true); return; }
  if (d.fbuild !== undefined) { FZ.built.push(Number(d.fbuild)); render(false); return; }
  if (d.funbuild !== undefined) { FZ.built = FZ.built.filter((x) => x !== Number(d.funbuild)); render(false); return; }
  if (d.fcheckb !== undefined) {
    const s = FZ.items[FZ.i];
    FZ.ans = norm(FZ.built.map((pi) => FZ.pool[pi].t).join(" ")) === norm(s[0]);
    stopSpeak(); if (FZ.ans) speak(s[0]);
    render(false); return;
  }
  if (d.step !== undefined) { L.fin = false; goStep(Number(d.step), false); }
  else if (d.go !== undefined) goStep(Number(d.go), true);
  else if (d.opt !== undefined) {
    L.ans = Number(d.opt);
    const st = STATIONS[L.si], cur = L.q[0];
    grade(st.id + ":" + cur, L.opts[L.ans] === cur);
    if (L.step === 2) { stopSpeak(); speak(st.words[cur][0]); }
    render(false);
  }
  else if (d.qnext !== undefined) { const x = L.q.shift(); if (d.qnext === "0") L.q.push(x); L.cur = null; render(true); }
  else if (d.build !== undefined) { L.built.push(Number(d.build)); render(false); }
  else if (d.unbuild !== undefined) { L.built = L.built.filter((x) => x !== Number(d.unbuild)); render(false); }
  else if (d.check !== undefined) {
    const s = STATIONS[L.si].sents[L.q[0]];
    L.ans = norm(L.built.map((pi) => L.pool[pi].t).join(" ")) === norm(s[0]);
    stopSpeak(); if (L.ans) speak(s[0]);
    render(false);
  }
  else if (d.bnext !== undefined) { const x = L.q.shift(); if (d.bnext === "0") L.q.push(x); L.cur = null; render(false); }
  else if (d.scheck !== undefined) {
    const P = curP(); if (!P) return;
    if (DI && DI.active()) DI.stop().catch(() => {});
    P.text = ($("#sayIn") || {}).value || P.text;
    const r = compare(P.items[P.i][0], P.text);
    if (r.empty) { const p = $("#sayPartial"); if (p) p.textContent = "Ich habe noch nichts. Sprich oder tippe deine Antwort."; return; }
    P.res = r; render(false);
  }
  else if (d.sagain !== undefined) { const P = curP(); P.res = null; P.text = ""; render(false); }
  else if (d.snext !== undefined) { const P = curP(); P.i++; P.cur = -1; render(true); }
  else if (d.shint !== undefined) { const P = curP(); P.show = true; render(false); }
  else if (d.fcheck !== undefined) { L.F.text = ($("#freeIn") || {}).value || L.F.text; if (DI && DI.active()) DI.stop().catch(() => {}); askClaude(STATIONS[L.si]); }
  else if (d.tr !== undefined) { L.tr = !L.tr; render(false); }
  else if (d.talkall !== undefined) {
    const id = d.talkall, st = ALLST.find((x) => x.id === id);
    speakSeq(st.talk, (i) => document.querySelectorAll('[data-line^="' + id + '-"]').forEach((el) => el.classList.toggle("now", el.dataset.line === id + "-" + i)));
  }
  else if (d.finish !== undefined) {
    stopSpeak();
    const st = STATIONS[L.si];
    st.words.forEach((w, i) => { const k = st.id + ":" + i; if (!S.w[k]) S.w[k] = { b: 0, d: Date.now() + DAY }; });
    S.done[st.id] = true; save(); L.fin = true; render(false); window.scrollTo(0, 0);
  }
  else if (d.reveal !== undefined) { R.show = true; if (R.dir === "de") speak(WBY[R.q[0]].sv); render(false); }
  else if (d.rev !== undefined) { const k = R.q.shift(), ok = d.rev === "1"; grade(k, ok); if (!ok) R.q.push(k); R.cur = null; render(false); }
  else if (d.more !== undefined) { R = { q: shuffle(ALLW.filter((w) => S.w[w.key]).map((w) => w.key)).slice(0, 8), show: false, cur: null }; render(false); }
  else if (d.hopt !== undefined) { H.ans = Number(d.hopt); render(false); }
  else if (d.hnext !== undefined) { newHear(); render(true); }
  else if (d.hshow !== undefined) { H.show = true; render(false); }
});

render(false);
connect().then(() => { if (window.__synced && current() === "start") render(false); });
}
