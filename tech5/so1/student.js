// =====================================================================
//  Суммативная работа «Цифровое воспитание» · Технологическое воспитание · 5 класс
//  Страница ученика: вход по коду TechLab (фамилия и класс подставляются сами),
//  5 станций + «Мастерская», таймер 45 минут, автосдача при уходе со страницы.
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, update, get, onValue, push, serverTimestamp } from "../../engine/rtdb.js?v=1";
import { firebaseConfig } from "../../firebase-config.js";
import { getSession, signInStudent, signOutStudent, cleanCode, plusOf } from "../../engine/people.js";
import { TEST, VARIANTS } from "./variants.js?v=1";
import { fsState, folderAt, norm, ED0, bonusScore } from "./checks.js?v=1";
import { sceneCanvas } from "./scenes.js?v=1";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const app = $("#app");
// Кто работает: ученик по коду TechLab или гость (фамилия, имя, класс — без кода).
// Гость хранится только на этом компьютере и только 60 минут (следующий урок — чистый лист).
const GKEY = "tl5so1_guest";
function getGuest() { try { const g = JSON.parse(localStorage.getItem(GKEY) || "null"); return g && Date.now() - g.at < 60 * MIN0 ? g : null; } catch (e) { return null; } }
function clearGuest() { try { localStorage.removeItem(GKEY); } catch (e) {} }
const MIN0 = 60000;
const CLS5 = ["5 «А»", "5 «Б»", "5 «В»", "5 «Г»"];
const cap = (x) => String(x || "").trim().replace(/\s+/g, " ").toLowerCase().replace(/(^|[\s-])(\S)/g, (m, a, b) => a + b.toUpperCase());
const gkey = (x) => String(x).toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-яăâîșşțţ]+/gi, "");
let ME = getSession() || getGuest();
const PREVIEW = /[?&]preview(=|&|$)/.test(location.search);   // «просмотр учителя» (?preview) — ничего не сохраняется
const db = getDatabase(initializeApp(firebaseConfig));
const P = `results/${TEST.id}`;
const DEV = (() => { try { let d = localStorage.getItem("tl_dev_id"); if (!d) { d = Math.random().toString(36).slice(2, 12); localStorage.setItem("tl_dev_id", d); } return d; } catch (e) { return "x"; } })();
const MIN = 60000, EARLY_SUBMIT_MIN = 35;
const COLORS = [...TEST.stations.map((s) => s.color), TEST.bonus.color];

let RID = null;           // ключ записи в базе (хэш кода ученика)
let S = null;             // { variant, deadline, startedAt, viol }
let A = null;             // ответы
let active = false, finishing = false, timerId = null, saveTimer = null, blurTimer = null, hbTimer = null, unwatch = null;
let suspendUntil = 0;     // на время запроса микрофона не считаем «уход в другое окно»
let warned = {};
const V = () => VARIANTS.find((v) => v.id === S.variant);

// ---------- мелочи ----------
function rng(seed) { let h = 2166136261 >>> 0; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuf(a, seed) { const r = rng(seed), x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
function toast(t, ms = 3200) { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), ms); }
function modal(html) { closeModal(); const o = document.createElement("div"); o.className = "overlay"; o.id = "overlay"; o.innerHTML = `<div class="card">${html}</div>`; document.body.appendChild(o); return o; }
function closeModal() { $("#overlay")?.remove(); }
function confirmBox(title, text, yes, no = "Отмена") {
  return new Promise((res) => { modal(`<h2>${title}</h2><p>${text}</p><div class="row"><button class="btn" id="mY">${yes}</button><button class="btn ghost" id="mN">${no}</button></div>`);
    $("#mY").onclick = () => { closeModal(); res(true); }; $("#mN").onclick = () => { closeModal(); res(false); }; });
}
function promptBox(title, value, hint = "") {
  return new Promise((res) => {
    modal(`<h3>${title}</h3>${hint ? `<p class="muted" style="margin:0">${hint}</p>` : ""}<input type="text" id="mIn" maxlength="60" value="${esc(value)}"><div class="err" id="mErr"></div>
      <div class="row"><button class="btn" id="mY">OK</button><button class="btn ghost" id="mN">Отмена</button></div>`);
    const i = $("#mIn"); i.focus(); const dot = value.lastIndexOf("."); i.setSelectionRange(0, dot > 0 ? dot : value.length);
    const ok = () => { closeModal(); res(i.value.trim()); };
    $("#mY").onclick = ok; $("#mN").onclick = () => { closeModal(); res(null); };
    i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ok(); } if (e.key === "Escape") { e.preventDefault(); closeModal(); res(null); } });
  });
}
async function sha(s) {
  try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("tl5so1:" + s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 24); }
  catch (e) { let h = 0; for (const c of s) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h.toString(16); }
}
const clean = (x) => JSON.parse(JSON.stringify(x ?? null));

// =====================================================================
//  Вход
// =====================================================================
init();
async function init() {
  renderSteps(-1);
  if (PREVIEW) return showPreviewPick();
  if (!ME) return showLogin();
  $("#who").innerHTML = `<b>${esc(ME.name)}</b><br>${esc(ME.cls || "")}`;
  if (!/^5/.test(String(ME.cls || ""))) {
    app.innerHTML = `<div class="card center"><h2>Эта работа — для 5 класса</h2><p>Ты вошёл(вошла) как <b>${esc(ME.name)}</b>, ${esc(ME.cls)}. Эта суммативная работа предназначена для 5 классов.</p>
      <p class="muted">Если это ошибка, позови учителя.</p><button class="btn ghost" data-next>Войти по-другому</button></div>`;
    bindNext();
    return;
  }
  RID = ME.guest ? "g" + (await sha("guest|" + ME.cls + "|" + ME.key)) : "u" + (await sha(ME.code));
  let r = null;
  try { r = (await get(ref(db, `${P}/${RID}`))).val(); } catch (e) { console.warn(e); }
  if (!r) return showRules();
  S = { variant: r.variant, deadline: r.deadline, startedAt: r.startedAt, viol: r.violations || 0 };
  A = normA(r.answers);
  if (r.status === "submitted") return showDone(r.reason);
  if (Date.now() > r.deadline + 2 * MIN) { await finish("timeout"); return; }
  if (r.dev && r.dev !== DEV && Date.now() - (r.hb || 0) < 90000) return showOtherDevice();
  showResume();
}
function normA(a) {
  a = a || {};
  return { st: a.st || 0, sel: a.sel || {}, mcq: a.mcq || {}, sort: a.sort || {}, ord: a.ord || {}, fs: a.fs || "", mk: a.mk || {},
    ed: a.ed || {}, rec: a.rec || {}, alb: { name: a.alb?.name || "", items: a.alb?.items || [] },
    col: { layout: a.col?.layout || 0, cells: a.col?.cells || ["", "", "", ""], fx: a.col?.fx || ["none", "none", "none", "none"], title: a.col?.title || "", bg: a.col?.bg || "#ffffff", frame: !!a.col?.frame, saved: a.col?.saved || null } };
}

// ---------- вход: по коду ученика или как гость ----------
function showLogin() {
  $("#who").innerHTML = "";
  app.innerHTML = `<div class="card center" style="max-width:980px">
    <span class="pill" style="background:#FEE2E2;color:#991B1B">СО · Суммативное оценивание</span>
    <h2 style="margin:10px 0 4px;font-size:30px">${esc(TEST.title)}</h2><p class="muted" style="margin:0 0 6px">${esc(TEST.subtitle)}</p>
    <div class="login2">
      <form class="card lbox" id="fCode" autocomplete="off"><h3>🔑 У меня есть код</h3>
        <p class="muted">Код ученика TechLab с карточки (начинается на S). Фамилия и класс подставятся сами.</p>
        <input type="text" id="iCode" placeholder="SXXX-XXXX" autocapitalize="characters" spellcheck="false" maxlength="14">
        <div class="err" id="eCode"></div><button class="btn" id="bCode">Войти по коду →</button></form>
      <form class="card lbox" id="fGuest" autocomplete="off"><h3>🎫 Войти как гость</h3>
        <p class="muted">Если кода нет или он не работает. Пиши настоящие фамилию и имя — по ним учитель поставит квалификатив.</p>
        <input type="text" id="iSur" placeholder="Фамилия" maxlength="40"><input type="text" id="iName" placeholder="Имя" maxlength="40">
        <select id="iCls"><option value="">— выбери класс —</option>${CLS5.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
        <div class="err" id="eGuest"></div><button class="btn orange" id="bGuest">Войти как гость →</button></form>
    </div>
    <p class="muted" style="font-size:14px;margin:14px 0 0;text-align:center">Учитель: <a href="?preview">режим просмотра</a> (без сохранения) · <a href="teacher.html">панель учителя</a></p></div>`;
  $("#fCode").onsubmit = async (e) => {
    e.preventDefault(); const err = $("#eCode"), b = $("#bCode");
    let code = cleanCode($("#iCode").value); if (code.length === 7 && code[0] !== "S" && code[0] !== "P") code = "S" + code;
    if (code[0] === "P") { err.textContent = "Это код родителя. Нужен код ученика (на S)."; return; }
    if (code.length < 6 || code[0] !== "S") { err.textContent = "Введи код ученика — он начинается на S."; return; }
    b.disabled = true; err.style.color = "var(--muted, #667)"; err.textContent = "Проверяю код…";
    let s; try { s = (await get(ref(db, `roster/${code}`))).val(); } catch (x) { s = undefined; }
    b.disabled = false; err.style.color = "";
    if (s === undefined) { err.textContent = "Нет связи с сервером. Попробуй ещё раз или войди как гость."; return; }
    if (!s) { err.textContent = "Такого кода нет. Проверь его или войди как гость."; return; }
    clearGuest(); signInStudent({ code, name: s.name, cls: s.cls, plus: plusOf(s) }); ME = getSession(); init();
  };
  $("#fGuest").onsubmit = (e) => {
    e.preventDefault(); const sur = cap($("#iSur").value), nm = cap($("#iName").value), cls = $("#iCls").value;
    if (gkey(sur).length < 2 || gkey(nm).length < 2) { $("#eGuest").textContent = "Впиши фамилию и имя (буквами)."; return; }
    if (!cls) { $("#eGuest").textContent = "Выбери свой класс."; return; }
    try { signOutStudent(); } catch (x) {}
    const g = { guest: true, name: `${sur} ${nm}`, cls, key: gkey(sur) + "_" + gkey(nm), at: Date.now() };
    try { localStorage.setItem(GKEY, JSON.stringify(g)); } catch (x) {}
    ME = g; init();
  };
}

function showPreviewPick() {
  $("#who").innerHTML = `<b>Просмотр учителя</b><br>ответы не сохраняются`;
  app.innerHTML = `<div class="card center"><h2>Режим просмотра</h2><p>Вы открыли работу без кода ученика. Можно пройти любой вариант — ничего не сохраняется, защита от выхода выключена.</p>
    <div class="row">${VARIANTS.map((v) => `<button class="btn" data-v="${v.id}">Вариант ${v.id}</button>`).join("")}</div></div>`;
  $$("[data-v]").forEach((b) => b.onclick = () => {
    RID = "preview"; S = { variant: Number(b.dataset.v), startedAt: Date.now() - 36 * MIN, deadline: Date.now() + TEST.minutes * MIN, viol: 0 }; A = normA({});
    document.body.insertAdjacentHTML("afterbegin", `<div class="prev">Режим просмотра учителя · вариант ${S.variant} · ответы не сохраняются</div>`);
    startWork();
  });
}

function stationMap() {
  return `<div class="smap">${TEST.stations.map((s) => `<div class="s" style="--c:${s.color}"><div class="k">${s.n}</div>
      <div class="t"><b>${esc(s.title)}</b><span>${esc(s.about)}</span></div><div class="m"><b>≈ ${s.minutes} мин</b><br>${s.max} баллов</div></div>`).join("")}
    <div class="s" style="--c:${TEST.bonus.color}"><div class="k">★</div><div class="t"><b>${esc(TEST.bonus.title)}</b><span>${esc(TEST.bonus.about)}</span></div><div class="m"><b>до конца урока</b><br>+${TEST.bonusMax} бонус</div></div></div>`;
}

function showRules() {
  app.innerHTML = `<div class="start">
    <div class="l"><div class="card" style="border:2px solid var(--ind)">
      <span class="pill" style="background:#FEE2E2;color:#991B1B">СО · Суммативное оценивание</span>
      <h2 style="margin-top:10px;font-size:32px">${esc(TEST.title)}</h2>
      <p class="muted" style="margin:0">${esc(TEST.subtitle)}</p>
      <div class="nums"><div><b>${TEST.minutes}:00</b><span>минут на работу</span></div><div><b>1</b><span>попытка</span></div><div><b>ОХ</b><span>ОХ · Х · У · Н</span></div></div>
      <div class="idbox"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#16A34A" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
        <div><b>Ты вошёл(вошла) как ${esc(ME.name)}, ${esc(ME.cls)}${ME.guest ? " (гость)" : ""}.</b> ${ME.guest ? "Проверь фамилию, имя и класс — по ним учитель поставит квалификатив." : "Имя и класс взяты из твоего кода — вводить их не нужно."} Если это не ты — <a href="#" data-next>войди заново</a>.</div></div>
      <ul class="rules">
        <li><b class="n">1</b><span>Таймер один на всю работу. Когда время закончится, работа сдастся сама.</span></li>
        <li><b class="n">2</b><span>Работа откроется на весь экран. <b>Не переходи на другие вкладки, окна и программы</b> — работа сразу сдастся автоматически.</span></li>
        <li><b class="n">3</b><span>Все инструменты уже внутри: проводник, фоторедактор, запись звука, альбом.</span></li>
        <li><b class="n">4</b><span>Станции идут по порядку. Закончил станцию — вернуться к ней нельзя.</span></li>
        <li><b class="n">5</b><span>Ответы сохраняются сами. Подсказок «верно / неверно» нет — это контрольная.</span></li>
        <li><b class="n">6</b><span>После 5 станций откроется «Мастерская» — работай в ней до конца урока.</span></li>
      </ul>
      <label class="agree"><input type="checkbox" id="agree"> Я прочитал(а) правила</label>
      <div class="err" id="err"></div>
      <button class="btn orange" id="go" disabled style="font-size:20px">Начать работу →</button>
    </div></div>
    <div class="r"><div class="card"><h3>Карта станций</h3>${stationMap()}</div></div></div>`;
  bindNext();
  $("#agree").onchange = (e) => ($("#go").disabled = !e.target.checked);
  $("#go").onclick = async () => {
    const b = $("#go"); b.disabled = true; b.textContent = "Подключение…";
    try {
      const open = (await get(ref(db, `settings/${TEST.id}/open`))).val();
      if (!open) { $("#err").textContent = "Работа ещё не открыта учителем. Подожди и нажми ещё раз."; b.disabled = false; b.textContent = "Начать работу →"; return; }
      const again = (await get(ref(db, `${P}/${RID}`))).val();
      if (again) return init();
      await enterFullscreen();
      const now = Date.now(), variant = 1 + Math.floor(Math.random() * VARIANTS.length);
      S = { variant, startedAt: now, deadline: now + TEST.minutes * MIN, viol: 0 }; A = normA({});
      await set(ref(db, `${P}/${RID}`), { name: ME.name, cls: ME.cls, guest: !!ME.guest, variant, status: "in_progress", startedAt: now, deadline: S.deadline,
        updatedAt: serverTimestamp(), violations: 0, answers: { st: 0 }, dev: DEV, hb: now, ua: navigator.userAgent.slice(0, 120) });
      startWork();
    } catch (e) {
      console.error(e); $("#err").textContent = "Ошибка связи с сервером. Сообщи учителю."; b.disabled = false; b.textContent = "Начать работу →";
    }
  };
}

function showResume() {
  app.innerHTML = `<div class="card center"><h2>Продолжение работы</h2><p><b>${esc(ME.name)}</b>, ${esc(ME.cls)} · вариант ${S.variant}.</p>
    <p>Твои ответы сохранены. Нажми кнопку — работа откроется на весь экран.</p><button class="btn" id="cont">Продолжить →</button></div>`;
  $("#cont").onclick = async () => { await enterFullscreen(); if (!PREVIEW) update(ref(db, `${P}/${RID}`), { dev: DEV, hb: Date.now() }).catch(() => {}); startWork(); };
  watchRecord();
}
function showOtherDevice() {
  app.innerHTML = `<div class="card center"><h2>Работа открыта на другом компьютере</h2>
    <p>Твоя работа сейчас идёт на другом устройстве. Работать можно только на одном компьютере.</p>
    <p class="muted">Если ты пересел(а) за другой компьютер — подожди 1–2 минуты и нажми «Проверить ещё раз» или позови учителя.</p>
    <button class="btn" id="again">Проверить ещё раз</button></div>`;
  $("#again").onclick = () => init();
}

// =====================================================================
//  Работа
// =====================================================================
function renderSteps(cur) {
  const html = [];
  for (let i = 0; i < 6; i++) {
    if (i) html.push(`<span class="ln"></span>`);
    const cls = cur < 0 ? "" : i < cur ? "done" : i === cur ? "now" : "";
    html.push(`<span class="st ${cls}" style="--c:${COLORS[i]}" title="${i < 5 ? esc(TEST.stations[i].title) : "Мастерская"}">${i < 5 ? (i < cur ? "✓" : i + 1) : "★"}</span>`);
  }
  $("#steps").innerHTML = html.join("");
}

function startWork() {
  active = true; finishing = false; warned = {};
  if (ME?.guest) { ME.at = Date.now(); try { localStorage.setItem(GKEY, JSON.stringify(ME)); } catch (e) {} }
  $("#who").innerHTML = `<b>${esc(PREVIEW ? "Просмотр" : ME.name)}</b><br>${esc(PREVIEW ? "учитель" : ME.cls)} · вариант ${S.variant}`;
  $("#timer").hidden = false;
  clearInterval(timerId); timerId = setInterval(tick, 1000); tick();
  clearInterval(hbTimer); if (!PREVIEW) hbTimer = setInterval(() => { if (active) update(ref(db, `${P}/${RID}`), { hb: Date.now() }).catch(() => {}); }, 30000);
  renderStation(); watchRecord();
}

let BINDS = [];
const later = (fn) => { BINDS.push(fn); return ""; };

function renderStation() {
  const st = Math.min(A.st, 5); renderSteps(st);
  BINDS = [];
  const v = V();
  document.documentElement.style.setProperty("--c", COLORS[st]);
  if (st === 5) { app.innerHTML = rBonus(v); }
  else {
    const meta = TEST.stations[st], blocks = v.stations[st].blocks;
    app.innerHTML = `<div class="card shead"><div class="k">${meta.n}</div><div style="flex:1"><div class="muted" style="font-weight:800">Станция ${meta.n} из 5</div><h2>${esc(meta.title)}</h2><div class="muted">${esc(meta.about)}</div></div>
        <div style="text-align:right"><b style="font-size:20px">≈ ${meta.minutes} мин</b><br><span class="muted">${meta.max} баллов</span></div></div>`
      + blocks.map((b, i) => `<section class="card blk" id="b_${b.id}"><div class="bh"><span class="no">${meta.n}.${i + 1}</span><h3>${esc(b.title)}</h3></div>${rBlock(b)}</section>`).join("")
      + `<div class="bottom"><div class="info">Станция ${meta.n} из 5 · <span class="saved" id="savedState"></span></div>
          <button class="btn" id="next">${st < 4 ? "Завершить станцию →" : "Завершить станцию 5 → Мастерская"}</button></div>`;
    $("#next").onclick = nextStation;
  }
  BINDS.forEach((f) => f()); BINDS = [];
  window.scrollTo(0, 0);
}

async function nextStation() {
  const left = unanswered();
  const ok = await confirmBox(`Завершить станцию ${A.st + 1}?`,
    `${left ? `<b style="color:#B91C1C">Не выполнено заданий: ${left}.</b> ` : ""}После перехода вернуться к этой станции будет <b>нельзя</b>.`, "Да, дальше →", "Остаться");
  if (!ok) return;
  A.st += 1; saveNow(true); renderStation();
  toast(A.st < 5 ? `Станция ${A.st + 1}: ${TEST.stations[A.st].title}` : "Мастерская открыта! Работай до конца урока.");
}
function unanswered() {
  const blocks = V().stations[A.st].blocks; let n = 0;
  for (const b of blocks) {
    if (b.type === "select") n += b.rows.filter((r) => A.sel[b.id]?.[r.id] === undefined).length;
    if (b.type === "mcq") n += b.items.filter((q) => A.mcq[b.id]?.[q.id] === undefined).length;
    if (b.type === "sort") n += b.chips.filter((c) => A.sort[b.id]?.[c.id] === undefined || A.sort[b.id]?.[c.id] < 0).length;
    if (b.type === "photo") n += A.ed[b.id]?.saved ? 0 : 1;
    if (b.type === "album") n += (A.alb.items || []).length ? 0 : 1;
  }
  return n;
}

function rBlock(b) {
  switch (b.type) {
    case "select": return rSelect(b); case "mcq": return rMcq(b); case "sort": return rSort(b); case "order": return rOrder(b);
    case "fs": return rFs(b); case "photo": return rPhoto(b); case "rec": return rRec(b); case "album": return rAlbum(b);
  }
  return "";
}

// ---------- выбор из списка ----------
function rSelect(b) {
  const a = (A.sel[b.id] ||= {});
  const rows = b.keepRows ? b.rows : shuf(b.rows, RID + b.id + "r");
  const order = shuf(b.options.map((_, i) => i), RID + b.id + "o");
  later(() => $$(`#b_${b.id} select`).forEach((s) => s.onchange = () => {
    if (s.value === "") delete a[s.dataset.r]; else a[s.dataset.r] = Number(s.value);
    s.classList.toggle("on", s.value !== ""); changed();
  }));
  return `<p class="hint">${esc(b.hint)}</p>${b.pic ? `<div class="pcpic">${PC[b.pic]}</div>` : ""}<div class="selrows">${rows.map((r) => `<div class="selrow"><div class="q">${esc(r.text)}</div>
    <select data-r="${r.id}" class="${a[r.id] !== undefined ? "on" : ""}" aria-label="${esc(r.text)}"><option value="">— выбери —</option>
    ${order.map((i) => `<option value="${i}" ${a[r.id] === i ? "selected" : ""}>${esc(b.options[i])}</option>`).join("")}</select></div>`).join("")}</div>`;
}

// ---------- тест ----------
function rMcq(b) {
  const a = (A.mcq[b.id] ||= {});
  later(() => $$(`#b_${b.id} input[type=radio]`).forEach((r) => r.onchange = () => {
    a[r.dataset.q] = Number(r.value);
    $$(`#b_${b.id} input[name="${r.name}"]`).forEach((x) => x.closest(".opt").classList.toggle("on", x.checked)); changed();
  }));
  return b.items.map((q, qi) => { const ord = shuf(q.options.map((_, i) => i), RID + b.id + q.id);
    return `<div class="mq"><div class="q">${qi + 1}. ${esc(q.q)}</div><div class="opts">${ord.map((i) => `<label class="opt ${a[q.id] === i ? "on" : ""}">
      <input type="radio" name="${b.id}_${q.id}" data-q="${q.id}" value="${i}" ${a[q.id] === i ? "checked" : ""}><span>${esc(q.options[i])}</span></label>`).join("")}</div></div>`; }).join("");
}

// ---------- сортировка ----------
function rSort(b) {
  const a = (A.sort[b.id] ||= {});
  const chips = shuf(b.chips, RID + b.id);
  const chip = (c) => `<button type="button" class="chip" draggable="true" data-chip="${c.id}">${esc(c.text)}</button>`;
  later(() => {
    const sec = $(`#b_${b.id}`); let sel = null;
    const place = (el, bin) => {
      (bin < 0 ? $(".bank", sec) : $(`.bin[data-bin="${bin}"] .drop`, sec)).appendChild(el);
      a[el.dataset.chip] = bin; el.classList.remove("sel"); sel = null; $$(".target", sec).forEach((x) => x.classList.remove("target")); changed();
    };
    sec.addEventListener("click", (e) => {
      const c = e.target.closest(".chip");
      if (c) { e.stopPropagation(); if (sel === c) { c.classList.remove("sel"); sel = null; $$(".target", sec).forEach((x) => x.classList.remove("target")); return; }
        $$(".chip.sel", sec).forEach((x) => x.classList.remove("sel")); c.classList.add("sel"); sel = c; $$(".bin,.bank", sec).forEach((x) => x.classList.add("target")); return; }
      const z = e.target.closest("[data-bin]"); if (z && sel) place(sel, Number(z.dataset.bin));
    });
    sec.addEventListener("dragstart", (e) => { const c = e.target.closest(".chip"); if (c) e.dataTransfer.setData("text/plain", "chip:" + c.dataset.chip); });
    $$("[data-bin]", sec).forEach((z) => {
      z.addEventListener("dragover", (e) => { e.preventDefault(); z.classList.add("over"); });
      z.addEventListener("dragleave", () => z.classList.remove("over"));
      z.addEventListener("drop", (e) => { e.preventDefault(); z.classList.remove("over"); const id = String(e.dataTransfer.getData("text/plain")).replace("chip:", "");
        const c = $(`[data-chip="${id}"]`, sec); if (c) place(c, Number(z.dataset.bin)); });
    });
  });
  const inBin = (i) => chips.filter((c) => a[c.id] === i);
  return `<p class="hint">${esc(b.hint)}</p>
    <div class="bank" data-bin="-1">${chips.filter((c) => a[c.id] === undefined || a[c.id] < 0).map(chip).join("")}</div>
    <div class="bins">${b.bins.map((n, i) => `<div class="bin" data-bin="${i}"><h4>${esc(n)}</h4><div class="drop">${inBin(i).map(chip).join("")}</div></div>`).join("")}</div>`;
}

// ---------- порядок ----------
function rOrder(b) {
  if (!Array.isArray(A.ord[b.id]) || A.ord[b.id].length !== b.cards.length) A.ord[b.id] = shuf(b.cards.map((c) => c.id), RID + b.id);
  const draw = () => {
    const cur = A.ord[b.id];
    $(`#ord_${b.id}`).innerHTML = cur.map((id, i) => `<div class="it"><span class="n">${i + 1}</span><span class="t">${esc(b.cards.find((c) => c.id === id)?.text)}</span>
      <button type="button" data-mv="-1" data-i="${i}" ${i ? "" : "disabled"} aria-label="Выше">↑</button><button type="button" data-mv="1" data-i="${i}" ${i < cur.length - 1 ? "" : "disabled"} aria-label="Ниже">↓</button></div>`).join("");
    $$(`#ord_${b.id} [data-mv]`).forEach((x) => x.onclick = () => { const i = Number(x.dataset.i), j = i + Number(x.dataset.mv);
      [cur[i], cur[j]] = [cur[j], cur[i]]; changed(); draw(); });
  };
  later(draw);
  return `<p class="hint">${esc(b.hint)}</p><div class="ord" id="ord_${b.id}"></div>`;
}

// =====================================================================
//  Станция 2: учебный проводник
// =====================================================================
const XP = {};
const ROOTS = ["Рабочий стол", "Документы", "Изображения", "Музыка", "Загрузки"];
function ico(n) {
  if (n.d) return "📁";
  const e = String(n.n).split(".").pop().toLowerCase();
  return { jpg: "🖼️", jpeg: "🖼️", png: "🖼️", mp3: "🎵", docx: "📄", xlsx: "📊", pptx: "📽️", mp4: "🎬", exe: "🎮", tmp: "🧾", pdf: "📕" }[e] || "📄";
}
function rFs(b) {
  const X = (XP[b.id] ||= { cwd: ["Загрузки"], sel: new Set(), clip: null });
  X.st = fsState(b, A);
  const mk = (A.mk[b.id] ||= {});
  later(() => {
    drawXp(b);
    $$(`#b_${b.id} .tasks input`).forEach((c) => c.onchange = () => { if (c.checked) mk[c.dataset.i] = true; else delete mk[c.dataset.i]; changed(); });
  });
  return `<p class="hint">Работай в учебном проводнике, как в Windows: выделяй файлы щелчком (несколько — с Ctrl), открывай папки двойным щелчком.
    Можно перетаскивать файлы мышью на папки и использовать клавиши Ctrl+C, Ctrl+X, Ctrl+V, Delete, F2.</p>
    <div class="xpwrap"><div class="xp" id="xp_${b.id}" tabindex="0"></div>
    <div class="tasks"><h4>Задания (${b.tasks.length})</h4>${b.tasks.map((t, i) => `<label class="tk"><input type="checkbox" data-i="${i}" ${mk[i] ? "checked" : ""}><span><b>${i + 1}.</b> ${esc(t.t)}</span></label>`).join("")}
      <div class="note">Галочки ставишь ты сам(а) — для себя. Проверка будет по тому, что получилось в папках.</div></div></div>`;
}
function listAt(st, cwd) { if (!cwd.length) return st.tree; const f = folderAt(st.tree, cwd.join("/")); return f ? (f.c ||= []) : null; }
function uniq(list, name, isDir) {
  if (!list.some((x) => norm(x.n) === norm(name))) return name;
  const dot = isDir ? -1 : name.lastIndexOf("."), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
  for (let k = 2; ; k++) { const n = `${base} (${k})${ext}`; if (!list.some((x) => norm(x.n) === norm(n))) return n; }
}
function xpCommit(b) { const X = XP[b.id]; A.fs = JSON.stringify(X.st); changed(); drawXp(b); }
function xpIsTrash(X) { return X.cwd[0] === "#trash"; }

function drawXp(b) {
  const X = XP[b.id], box = $(`#xp_${b.id}`); if (!box) return;
  const inTrash = xpIsTrash(X);
  if (!inTrash && !listAt(X.st, X.cwd)) X.cwd = [];
  const items = inTrash ? X.st.trash.map((t) => t.node) : listAt(X.st, X.cwd);
  const navItem = (path, label, depth) => `<div class="ni ${!inTrash && X.cwd.join("/") === path ? "on" : ""}" data-path="${esc(path)}" style="padding-left:${8 + depth * 14}px">${depth ? "└ " : ""}📁 ${esc(label)}</div>`;
  const nav = [];
  const walk = (list, base, depth) => list.filter((x) => x.d).forEach((f) => { const p = base ? base + "/" + f.n : f.n; nav.push(navItem(p, f.n, depth)); if (depth < 2) walk(f.c || [], p, depth + 1); });
  walk(X.st.tree, "", 0);
  const clipTxt = X.clip ? ` · В буфере: ${X.clip.nodes.length} шт. (${X.clip.mode === "cut" ? "вырезано" : "скопировано"})` : "";
  box.innerHTML = `<div class="xp-tool">
      ${inTrash ? `<button type="button" data-a="restore">♻ Восстановить</button>` : `
      <button type="button" data-a="newdir">＋ Новая папка</button><button type="button" data-a="rename">✎ Переименовать</button>
      <button type="button" data-a="copy">⧉ Копировать</button><button type="button" data-a="cut">✂ Вырезать</button><button type="button" data-a="paste">📋 Вставить</button>
      <button type="button" class="del" data-a="del">🗑 Удалить</button>`}</div>
    <div class="xp-addr"><button type="button" data-a="up" title="Вверх" aria-label="Вверх">↑</button><div class="path">${inTrash ? "🗑 Корзина" : "Этот компьютер" + (X.cwd.length ? " › " + X.cwd.map(esc).join(" › ") : "")}</div></div>
    <div class="xp-body"><nav class="xp-nav"><div class="ni ${!inTrash && !X.cwd.length ? "on" : ""}" data-path="">💻 Этот компьютер</div>${nav.join("")}
      <div class="ni trash ${inTrash ? "on" : ""}" data-path="#trash">🗑 Корзина (${X.st.trash.length})</div></nav>
      <div class="xp-grid">${items.length ? items.map((n, i) => `<div class="fi ${X.sel.has(i) ? "sel" : ""} ${X.clip?.mode === "cut" && X.clip.nodes.includes(n) ? "cut" : ""}" data-i="${i}" draggable="${inTrash ? "false" : "true"}" ${n.d ? `data-dir="1"` : ""}>
        <span class="ic">${ico(n)}</span><span>${esc(n.n)}</span></div>`).join("") : `<div class="empty">${inTrash ? "Корзина пуста" : "Папка пуста"}</div>`}</div></div>
    <div class="xp-stat">Элементов: ${items.length} · Выделено: ${X.sel.size}${clipTxt}</div>`;

  box.onclick = (e) => {
    const btn = e.target.closest("[data-a]"); if (btn) return xpAct(b, btn.dataset.a);
    const ni = e.target.closest(".ni"); if (ni) { X.cwd = ni.dataset.path === "#trash" ? ["#trash"] : ni.dataset.path ? ni.dataset.path.split("/") : []; X.sel.clear(); return drawXp(b); }
    const fi = e.target.closest(".fi");
    if (fi) { const i = Number(fi.dataset.i);
      if (e.ctrlKey || e.metaKey) { X.sel.has(i) ? X.sel.delete(i) : X.sel.add(i); } else { X.sel.clear(); X.sel.add(i); }
      box.focus(); return drawXp(b); }
    if (e.target.closest(".xp-grid")) { X.sel.clear(); drawXp(b); }
  };
  box.ondblclick = (e) => { const fi = e.target.closest(".fi"); if (!fi || inTrash) return; const n = items[Number(fi.dataset.i)];
    if (n?.d) { X.cwd = [...X.cwd, n.n]; X.sel.clear(); drawXp(b); } else if (n) toast("Это учебный проводник: файлы здесь не открываются."); };
  // перетаскивание
  $$(".fi[draggable=true]", box).forEach((el) => el.addEventListener("dragstart", (e) => {
    const i = Number(el.dataset.i); if (!X.sel.has(i)) { X.sel.clear(); X.sel.add(i); }
    e.dataTransfer.setData("text/plain", "xp:" + b.id); e.dataTransfer.effectAllowed = "move";
  }));
  const dropTo = (el, path) => {
    el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("over"); });
    el.addEventListener("dragleave", () => el.classList.remove("over"));
    el.addEventListener("drop", (e) => { e.preventDefault(); el.classList.remove("over");
      if (!String(e.dataTransfer.getData("text/plain")).startsWith("xp:")) return;
      if (path === "#trash") return xpAct(b, "del");
      xpMove(b, path ? path.split("/") : null); });
  };
  $$(".ni", box).forEach((n) => { if (n.dataset.path !== "") dropTo(n, n.dataset.path); });
  if (!inTrash) $$(".fi[data-dir]", box).forEach((f) => dropTo(f, [...X.cwd, items[Number(f.dataset.i)].n].join("/")));
}
function xpSelected(b) { const X = XP[b.id], list = xpIsTrash(X) ? X.st.trash.map((t) => t.node) : listAt(X.st, X.cwd); return [...X.sel].sort((a, c) => a - c).map((i) => list[i]).filter(Boolean); }
function xpMove(b, toPath) {
  const X = XP[b.id]; if (!toPath) return;
  const from = listAt(X.st, X.cwd), to = listAt(X.st, toPath); if (!from || !to) return;
  const nodes = xpSelected(b); if (!nodes.length) return;
  const here = X.cwd.join("/");
  for (const n of nodes) {
    const p = here ? here + "/" + n.n : n.n;
    if (n.d && (toPath.join("/") === p || toPath.join("/").startsWith(p + "/"))) { toast("Нельзя переместить папку саму в себя."); continue; }
    if (to === from) continue;
    from.splice(from.indexOf(n), 1); n.n = uniq(to, n.n, n.d); to.push(n);
  }
  X.sel.clear(); xpCommit(b);
}
async function xpAct(b, a) {
  const X = XP[b.id], inTrash = xpIsTrash(X);
  const list = inTrash ? null : listAt(X.st, X.cwd);
  const sel = xpSelected(b);
  if (a === "up") { if (inTrash) X.cwd = []; else X.cwd.pop(); X.sel.clear(); return drawXp(b); }
  if (a === "restore") {
    if (!sel.length) return toast("Выдели файл в Корзине.");
    for (const n of sel) { const t = X.st.trash.find((x) => x.node === n); const target = listAt(X.st, t.from) || listAt(X.st, ["Рабочий стол"]);
      X.st.trash.splice(X.st.trash.indexOf(t), 1); n.n = uniq(target, n.n, n.d); target.push(n); }
    X.sel.clear(); toast("Восстановлено на прежнее место"); return xpCommit(b);
  }
  if (inTrash) return;
  if (!X.cwd.length && ["newdir", "paste", "rename", "del", "cut", "copy"].includes(a) && (a === "newdir" || a === "paste" || sel.some((n) => ROOTS.includes(n.n))))
    return toast("Здесь только главные папки. Открой нужную папку.");
  if (a === "newdir") {
    const n = { n: uniq(list, "Новая папка", true), d: 1, o: "u" + Date.now().toString(36), c: [] }; list.push(n);
    X.sel = new Set([list.length - 1]); xpCommit(b);
    const name = await promptBox("Имя новой папки", n.n);
    if (name && name !== n.n) renameNode(b, n, name, list); return;
  }
  if (a === "rename") { if (sel.length !== 1) return toast("Выдели один файл или папку."); const name = await promptBox("Новое имя", sel[0].n, sel[0].d ? "" : "Расширение (.jpg, .mp3…) сохранится, даже если его не писать.");
    if (name) renameNode(b, sel[0], name, list); return; }
  if (a === "copy" || a === "cut") { if (!sel.length) return toast("Сначала выдели файл."); X.clip = { mode: a, nodes: sel, from: [...X.cwd] }; toast(a === "copy" ? "Скопировано" : "Вырезано"); return drawXp(b); }
  if (a === "paste") {
    if (!X.clip) return toast("Буфер пуст. Сначала «Копировать» или «Вырезать».");
    if (X.clip.mode === "copy") { for (const n of X.clip.nodes) { const c = JSON.parse(JSON.stringify(n)); c.n = uniq(list, c.n, c.d); list.push(c); } }
    else { const src = listAt(X.st, X.clip.from);
      for (const n of X.clip.nodes) {
        const p = [...X.clip.from, n.n].join("/");
        if (n.d && (X.cwd.join("/") === p || X.cwd.join("/").startsWith(p + "/"))) { toast("Нельзя вставить папку саму в себя."); continue; }
        if (src === list) continue; const k = src ? src.indexOf(n) : -1; if (k < 0) continue; src.splice(k, 1); n.n = uniq(list, n.n, n.d); list.push(n); }
      X.clip = null; }
    X.sel.clear(); return xpCommit(b);
  }
  if (a === "del") {
    if (!sel.length) return toast("Сначала выдели файл.");
    for (const n of sel) { list.splice(list.indexOf(n), 1); X.st.trash.push({ node: n, from: [...X.cwd] }); }
    X.sel.clear(); toast("Перемещено в Корзину"); return xpCommit(b);
  }
}
function renameNode(b, n, name, list) {
  if (/[\\/:*?"<>|]/.test(name)) return toast("В имени нельзя использовать символы \\ / : * ? \" < > |");
  if (!n.d) { const oldDot = n.n.lastIndexOf("."); if (oldDot > 0 && name.lastIndexOf(".") <= 0) name += n.n.slice(oldDot); }
  if (list.some((x) => x !== n && norm(x.n) === norm(name))) return toast("Здесь уже есть элемент с таким именем.");
  n.n = name; xpCommit(b);
}
function xpKey(e) {
  const box = e.target.closest?.(".xp"); if (!box || $("#overlay")) return false;
  const id = box.id.replace("xp_", ""), b = V().stations[1].blocks.find((x) => x.id === id); if (!b) return false;
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, X = XP[id];
  const map = ctrl ? { c: "copy", x: "cut", v: "paste", "с": "copy", "ч": "cut", "м": "paste" } : { delete: "del", f2: "rename", backspace: "up" };
  if (ctrl && (k === "a" || k === "ф")) { const list = xpIsTrash(X) ? X.st.trash : listAt(X.st, X.cwd); X.sel = new Set(list.map((_, i) => i)); drawXp(b); return true; }
  if (k === "enter" && X.sel.size === 1) { const list = listAt(X.st, X.cwd); const n = list?.[[...X.sel][0]]; if (n?.d) { X.cwd.push(n.n); X.sel.clear(); drawXp(b); } return true; }
  if (map[k]) { xpAct(b, map[k]); return true; }
  return false;
}

// =====================================================================
//  Станция 4: фоторедактор
// =====================================================================
const FX = [["none", "Без эффекта"], ["gray", "Чёрно-белый"], ["sepia", "Сепия"], ["neg", "Негатив"], ["blur", "Размытие"], ["vivid", "Яркие цвета"]];
const FR = [["none", "Без рамки"], ["white", "Белая"], ["black", "Чёрная"], ["color", "Цветная"]];
const TXC = [["#FFFFFF", "белый"], ["#111111", "чёрный"], ["#FACC15", "жёлтый"]];
const TOOLS = [["rot", "⟳ Поворот"], ["crop", "✂ Обрезка"], ["size", "↔ Размер"], ["light", "☀ Яркость и контраст"], ["fx", "✨ Эффекты"], ["frame", "▭ Рамка"], ["text", "T Текст"], ["save", "💾 Сохранить"]];
const EDUI = {};
function edDims(b, e) {
  const q = (((b.srcRot || 0) + (e.rot || 0)) % 4 + 4) % 4, LW = q % 2 ? 1200 : 1600, LH = q % 2 ? 1600 : 1200;
  return { q, LW, LH, wc: Math.round(LW * (100 - e.cl - e.cr) / 100), hc: Math.round(LH * (100 - e.ct - e.cb) / 100) };
}
function filterOf(e, scale = 1) {
  const f = [`brightness(${1 + (e.br || 0) / 100})`, `contrast(${1 + (e.co || 0) / 100})`];
  if (e.fx === "gray") f.push("grayscale(1)"); if (e.fx === "sepia") f.push("sepia(1)"); if (e.fx === "neg") f.push("invert(1)");
  if (e.fx === "vivid") f.push("saturate(2.2)"); if (e.fx === "blur") f.push(`blur(${Math.max(1, 4 * scale)}px)`);
  return f.join(" ");
}
export function renderEd(cv, b, e, boxW, boxH) {
  e = { ...ED0, ...e }; const d = edDims(b, e); const W = e.w || d.wc, H = e.h || d.hc;
  const k = Math.min(boxW / W, boxH / H), pw = Math.max(2, Math.round(W * k)), ph = Math.max(2, Math.round(H * k));
  cv.width = pw; cv.height = ph; const ctx = cv.getContext("2d");
  const src = sceneCanvas(b.scene, 800, 600, b.stamp, d.q), sw = src.width, sh = src.height;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, pw, ph);
  ctx.filter = filterOf(e, pw / 520);
  ctx.drawImage(src, sw * e.cl / 100, sh * e.ct / 100, Math.max(1, sw * (100 - e.cl - e.cr) / 100), Math.max(1, sh * (100 - e.ct - e.cb) / 100), 0, 0, pw, ph);
  ctx.filter = "none";
  if (e.fr !== "none") { const lw = Math.max(3, Math.min(pw, ph) * .05); ctx.lineWidth = lw;
    ctx.strokeStyle = e.fr === "white" ? "#FFFFFF" : e.fr === "black" ? "#111111" : "#E11D48"; ctx.strokeRect(lw / 2, lw / 2, pw - lw, ph - lw);
    if (e.fr === "color") { ctx.lineWidth = lw / 3; ctx.strokeStyle = "#FACC15"; ctx.strokeRect(lw, lw, pw - 2 * lw, ph - 2 * lw); } }
  if (e.tx) { const fs = Math.max(10, Math.round(ph * .085)); ctx.font = `900 ${fs}px Nunito, Arial, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const y = e.tp === "top" ? ph * .12 : ph * .87; ctx.lineWidth = Math.max(2, fs / 7); ctx.strokeStyle = e.tc === "#111111" ? "#fff" : "rgba(0,0,0,.65)";
    ctx.strokeText(e.tx, pw / 2, y, pw * .92); ctx.fillStyle = e.tc || "#FFFFFF"; ctx.fillText(e.tx, pw / 2, y, pw * .92); }
  return { W, H };
}
function rPhoto(b) {
  if (!A.ed[b.id]) { const e0 = { ...ED0, tc: "#FFFFFF", tp: "bottom" }; const d = edDims(b, e0); A.ed[b.id] = { ...e0, w: d.wc, h: d.hc }; }
  const mk = (A.mk[b.id] ||= {});
  EDUI[b.id] ||= { tool: "rot" };
  later(() => {
    edDraw(b); edPanel(b);
    $$(`#b_${b.id} .ed-rail button`).forEach((x) => x.onclick = () => { EDUI[b.id].tool = x.dataset.t; $$(`#b_${b.id} .ed-rail button`).forEach((y) => y.classList.toggle("on", y === x)); edPanel(b); });
    $$(`#b_${b.id} .tasks input`).forEach((c) => c.onchange = () => { if (c.checked) mk[c.dataset.i] = true; else delete mk[c.dataset.i]; changed(); });
  });
  const no = b.id === "s4p1" ? 1 : 2;
  return `<p class="hint">Фото № ${no}. Выполни шаги справа с помощью инструментов редактора. В конце обязательно нажми «💾 Сохранить».</p>
    <div class="ed"><div class="ed-rail">${TOOLS.map(([t, n]) => `<button type="button" data-t="${t}" class="${EDUI[b.id].tool === t ? "on" : ""}">${n}</button>`).join("")}</div>
      <div class="ed-mid"><div class="ed-stage"><canvas id="cv_${b.id}" aria-label="Редактируемое фото"></canvas></div><div class="ed-info" id="inf_${b.id}"></div><div class="ed-panel" id="pn_${b.id}"></div></div>
      <div class="tasks ed-steps"><h4>Шаги</h4>${b.steps.map((s, i) => `<label class="tk"><input type="checkbox" data-i="${i}" ${mk[i] ? "checked" : ""}><span><b>${i + 1}.</b> ${esc(s.t)}</span></label>`).join("")}
        <div class="note">Отмечай галочкой то, что сделал(а). Правильность проверит учитель.</div></div></div>`;
}
function edDraw(b) {
  const e = A.ed[b.id], cv = $(`#cv_${b.id}`); if (!cv) return;
  const { W, H } = renderEd(cv, b, e, 560, 400);
  const d = edDims(b, e);
  $(`#inf_${b.id}`).innerHTML = `<span>Размер изображения: <b>${W} × ${H}</b> пикс.</span><span>Формат при сохранении: <b>${e.saved ? e.saved.fmt : "—"}</b></span>
    <span>${e.saved ? `<span style="color:#15803D;font-weight:800">✓ Сохранено: ${esc(e.saved.name)}.${e.saved.fmt.toLowerCase()}</span>` : `<span style="color:#B45309;font-weight:800">Не сохранено</span>`}</span>`;
  void d;
}
function edChange(b, fn, panel = false) {
  const e = A.ed[b.id]; const before = e.saved; fn(e); if (before && !e._keepSaved) e.saved = null; delete e._keepSaved;
  changed(); edDraw(b); if (panel) edPanel(b); else edSavedNote(b);
}
function edSavedNote(b) { const n = $(`#pn_${b.id} .savenote`); if (n) n.innerHTML = savedNote(A.ed[b.id]); }
function savedNote(e) { return e.saved ? `<div class="okbox">✓ Сохранено как <b>${esc(e.saved.name)}.${e.saved.fmt.toLowerCase()}</b></div>` : `<div class="warnbox">Изменения не сохранены. Не забудь «💾 Сохранить».</div>`; }
function edPanel(b) {
  const e = A.ed[b.id], t = EDUI[b.id].tool, pn = $(`#pn_${b.id}`); if (!pn) return;
  const d = edDims(b, e);
  const rng = (key, label, min, max, step, unit = "") => `<label class="f">${label}<input type="range" min="${min}" max="${max}" step="${step}" value="${e[key]}" data-k="${key}"><span class="val" id="v_${b.id}_${key}">${e[key] > 0 && unit !== "%" ? "+" : ""}${e[key]}${unit}</span></label>`;
  let h = "";
  if (t === "rot") h = `<div class="ttl">Поворот</div><div class="btnrow"><button type="button" class="tb" data-rot="-1">⟲ Повернуть влево на 90°</button><button type="button" class="tb" data-rot="1">⟳ Повернуть вправо на 90°</button></div>`;
  if (t === "crop") h = `<div class="ttl">Обрезка (сколько отрезать от каждого края, в %)</div>${rng("ct", "Сверху", 0, 40, 1, "%")}${rng("cb", "Снизу", 0, 40, 1, "%")}${rng("cl", "Слева", 0, 40, 1, "%")}${rng("cr", "Справа", 0, 40, 1, "%")}
    <div class="btnrow"><button type="button" class="tb" data-reset="crop">Сбросить обрезку</button></div>`;
  if (t === "size") h = `<div class="ttl">Размер изображения (в пикселях)</div><div class="btnrow" style="align-items:center">
      <label class="f">Ширина <input type="number" min="16" max="4000" value="${e.w}" data-sz="w"></label><label class="f">Высота <input type="number" min="16" max="4000" value="${e.h}" data-sz="h"></label></div>
    <label class="f"><input type="checkbox" data-lock ${e.lock ? "checked" : ""} style="width:20px;height:20px"> Сохранять пропорции</label>
    <div class="muted" style="font-size:14px">Сейчас после обрезки картинка ${d.wc} × ${d.hc} пикс. Новый размер применяется сразу.</div>`;
  if (t === "light") h = `<div class="ttl">Яркость и контраст</div>${rng("br", "Яркость", -50, 50, 5)}${rng("co", "Контраст", -50, 50, 5)}<div class="btnrow"><button type="button" class="tb" data-reset="light">Сбросить</button></div>`;
  if (t === "fx") h = `<div class="ttl">Художественные эффекты</div><div class="btnrow">${FX.map(([k, n]) => `<button type="button" class="tb ${e.fx === k ? "on" : ""}" data-fx="${k}">${n}</button>`).join("")}</div>`;
  if (t === "frame") h = `<div class="ttl">Рамка</div><div class="btnrow">${FR.map(([k, n]) => `<button type="button" class="tb ${e.fr === k ? "on" : ""}" data-fr="${k}">${n}</button>`).join("")}</div>`;
  if (t === "text") h = `<div class="ttl">Подпись на фото</div><label class="f">Текст <input type="text" maxlength="40" value="${esc(e.tx)}" data-tx style="flex:1;min-width:220px"></label>
    <div class="btnrow">${[["bottom", "Внизу"], ["top", "Вверху"]].map(([k, n]) => `<button type="button" class="tb ${(e.tp || "bottom") === k ? "on" : ""}" data-tp="${k}">${n}</button>`).join("")}
    ${TXC.map(([c, n]) => `<button type="button" class="tb ${(e.tc || "#FFFFFF") === c ? "on" : ""}" data-tc="${c}"><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${c};border:1px solid #999;vertical-align:-2px"></span> ${n}</button>`).join("")}</div>`;
  if (t === "save") h = `<div class="ttl">Сохранить как…</div><label class="f">Имя файла <input type="text" maxlength="40" value="${esc(e.saved?.name || EDUI[b.id].nm || "")}" data-nm style="flex:1;min-width:200px" placeholder="например: фото"></label>
    <div class="btnrow">Тип файла: ${["JPG", "PNG", "GIF", "BMP"].map((f) => `<button type="button" class="tb ${(EDUI[b.id].fmt || e.saved?.fmt) === f ? "on" : ""}" data-fmt="${f}">${f}</button>`).join("")}</div>
    <div class="btnrow"><button type="button" class="btn small" data-save>💾 Сохранить</button></div>`;
  pn.innerHTML = h + `<div class="savenote">${savedNote(e)}</div>`;

  $$("[data-rot]", pn).forEach((x) => x.onclick = () => edChange(b, (e) => {
    const r = Number(x.dataset.rot); const { ct, cb, cl, cr } = e;
    if (r > 0) Object.assign(e, { ct: cl, cr: ct, cb: cr, cl: cb }); else Object.assign(e, { ct: cr, cl: ct, cb: cl, cr: cb });
    e.rot = ((e.rot || 0) + r + 4) % 4; if (e.sz) [e.w, e.h] = [e.h, e.w]; else { const d = edDims(b, e); e.w = d.wc; e.h = d.hc; }
  }));
  $$("input[type=range]", pn).forEach((x) => x.oninput = () => edChange(b, (e) => {
    e[x.dataset.k] = Number(x.value);
    const v = $(`#v_${b.id}_${x.dataset.k}`); if (v) v.textContent = (["br", "co"].includes(x.dataset.k) && e[x.dataset.k] > 0 ? "+" : "") + e[x.dataset.k] + (["ct", "cb", "cl", "cr"].includes(x.dataset.k) ? "%" : "");
    if (["ct", "cb", "cl", "cr"].includes(x.dataset.k) && !e.sz) { const d = edDims(b, e); e.w = d.wc; e.h = d.hc; }
  }));
  $$("[data-reset]", pn).forEach((x) => x.onclick = () => edChange(b, (e) => {
    if (x.dataset.reset === "crop") { Object.assign(e, { ct: 0, cb: 0, cl: 0, cr: 0 }); if (!e.sz) { const d = edDims(b, e); e.w = d.wc; e.h = d.hc; } }
    else Object.assign(e, { br: 0, co: 0 });
  }, true));
  $$("[data-sz]", pn).forEach((x) => x.onchange = () => edChange(b, (e) => {
    let v = Math.round(Number(x.value)); if (!Number.isFinite(v) || v < 16) v = 16; if (v > 4000) v = 4000;
    const ratio = e.h / e.w;
    if (x.dataset.sz === "w") { e.w = v; if (e.lock) e.h = Math.max(16, Math.round(v * ratio)); } else { e.h = v; if (e.lock) e.w = Math.max(16, Math.round(v / ratio)); }
    e.sz = true;
  }, true));
  const lk = $("[data-lock]", pn); if (lk) lk.onchange = () => edChange(b, (e) => { e.lock = lk.checked; e._keepSaved = true; });
  $$("[data-fx]", pn).forEach((x) => x.onclick = () => edChange(b, (e) => { e.fx = x.dataset.fx; }, true));
  $$("[data-fr]", pn).forEach((x) => x.onclick = () => edChange(b, (e) => { e.fr = x.dataset.fr; }, true));
  const tx = $("[data-tx]", pn); if (tx) tx.oninput = () => edChange(b, (e) => { e.tx = tx.value; });
  $$("[data-tp]", pn).forEach((x) => x.onclick = () => edChange(b, (e) => { e.tp = x.dataset.tp; }, true));
  $$("[data-tc]", pn).forEach((x) => x.onclick = () => edChange(b, (e) => { e.tc = x.dataset.tc; }, true));
  const nm = $("[data-nm]", pn); if (nm) nm.oninput = () => { EDUI[b.id].nm = nm.value; };
  $$("[data-fmt]", pn).forEach((x) => x.onclick = () => { EDUI[b.id].fmt = x.dataset.fmt; $$("[data-fmt]", pn).forEach((y) => y.classList.toggle("on", y === x)); });
  const sv = $("[data-save]", pn); if (sv) sv.onclick = () => {
    const name = String(nm.value || "").trim().replace(/\.(jpe?g|png|gif|bmp)$/i, ""), fmt = EDUI[b.id].fmt || e.saved?.fmt;
    if (!name) return toast("Напиши имя файла."); if (!fmt) return toast("Выбери тип файла: JPG, PNG, GIF или BMP.");
    edChange(b, (e) => { e.saved = { name, fmt }; e._keepSaved = true; }, true); toast(`Сохранено: ${name}.${fmt.toLowerCase()}`);
  };
}

// =====================================================================
//  Станция 3: студия звукозаписи
// =====================================================================
let MIC = null; const RECUI = { blobs: {}, mr: null, live: null };
function rRec(b) {
  const r = A.rec;
  later(() => drawRec(b));
  return `<p class="hint">Прочитай фразу вслух и запиши её: <b>● Запись</b> → говори → <b>■ Стоп</b> → <b>▶ Слушать</b>. Говори чётко, не тише обычного. Запись — от 2 до 15 секунд.</p>
    <div class="recs" id="recs_${b.id}"></div>${r.mic === false ? "" : ""}`;
}
function drawRec(b) {
  const box = $(`#recs_${b.id}`); if (!box) return; const r = A.rec;
  if (r.mic === false) { box.innerHTML = `<div class="warnbox">Микрофон на этом компьютере не найден или доступ к нему запрещён. Это задание не учитывается — переходи к следующему.</div>`; return; }
  box.innerHTML = b.phrases.map((p, i) => { const x = r["p" + i]; const live = RECUI.live === i;
    return `<div class="rec ${live ? "live" : ""}"><div class="ph"><b>Фраза ${i + 1}</b>«${esc(p)}»</div>
      <button type="button" class="rb r" data-rec="${i}" ${RECUI.live !== null ? "disabled" : ""}>● Запись</button>
      <button type="button" class="rb s" data-stop="${i}" ${live ? "" : "disabled"}>■ Стоп</button>
      <button type="button" class="rb p" data-play="${i}" ${RECUI.blobs[i] ? "" : "disabled"}>▶ Слушать</button>
      <span class="stt">${live ? "🔴 идёт запись…" : x ? `✓ записано ${x.sec} с${x.played ? " · прослушано" : ""}` : "нет записи"}</span></div>`; }).join("");
  $$("[data-rec]", box).forEach((x) => x.onclick = () => recStart(b, Number(x.dataset.rec)));
  $$("[data-stop]", box).forEach((x) => x.onclick = () => recStop());
  $$("[data-play]", box).forEach((x) => x.onclick = () => { const i = Number(x.dataset.play), u = RECUI.blobs[i]; if (!u) return;
    const au = new Audio(u); au.play().catch(() => {}); A.rec["p" + i] = { ...(A.rec["p" + i] || {}), played: true }; changed(); drawRec(b); });
}
async function recStart(b, i) {
  if (!MIC) {
    suspendUntil = Date.now() + 25000;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("no api");
      MIC = await navigator.mediaDevices.getUserMedia({ audio: true }); A.rec.mic = true;
    } catch (e) { A.rec.mic = false; changed(); drawRec(b); suspendUntil = Date.now() + 1500; return; }
    suspendUntil = Date.now() + 1500; changed();
  }
  const chunks = []; const mr = new MediaRecorder(MIC); const t0 = Date.now();
  mr.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
  mr.onstop = () => { const sec = Math.round((Date.now() - t0) / 100) / 10;
    RECUI.blobs[i] = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || "audio/webm" }));
    A.rec["p" + i] = { sec, played: false }; RECUI.live = null; RECUI.mr = null; changed(); drawRec(b); };
  RECUI.mr = mr; RECUI.live = i; mr.start(); drawRec(b);
  setTimeout(() => { if (RECUI.mr === mr && mr.state === "recording") mr.stop(); }, 15000);
}
function recStop() { if (RECUI.mr && RECUI.mr.state === "recording") RECUI.mr.stop(); }

// =====================================================================
//  Станция 5: альбом
// =====================================================================
function ownBlock(n) { return V().stations[3].blocks.find((x) => x.id === "s4p" + n); }
function drawThumb(cv, ref) {
  if (ref === "own1" || ref === "own2") { const b = ownBlock(ref.slice(3)); renderEd(cv, b, A.ed[b.id] || {}, 232, 174); return; }
  cv.width = 232; cv.height = 174; cv.getContext("2d").drawImage(sceneCanvas(ref, 400, 300), 0, 0, 232, 174);
}
function rAlbum(b) {
  later(() => drawAlbum(b));
  return `<p class="hint">Собери коллекцию — альбом. Назови его, добавь <b>обе свои фотографии со станции 4</b> и картинки из галереи, которые подходят к теме альбома.
    Своё фото № 1 поставь первым. Подпиши каждую картинку.</p><div id="alb_${b.id}"></div>`;
}
function drawAlbum(b) {
  const box = $(`#alb_${b.id}`); if (!box) return;
  const al = A.alb, refs = al.items.map((x) => x.r);
  const gal = ["own1", "own2", ...b.gallery];
  box.innerHTML = `<div class="albname">Название альбома: <input type="text" maxlength="30" id="albName" value="${esc(al.name)}" placeholder="Напиши название"></div>
    <div class="row" style="align-items:flex-start">
      <div style="flex:1 1 420px;min-width:0"><h4 style="margin:0 0 8px">Галерея</h4><div class="gal">${gal.map((r) => `<div class="g ${refs.includes(r) ? "in" : ""}">
        <canvas data-th="${r}"></canvas>${r.startsWith("own") ? `<span>Моё фото № ${r.slice(3)}</span>` : ""}<button type="button" data-add="${r}" ${refs.includes(r) ? "disabled" : ""}>${refs.includes(r) ? "в альбоме" : "＋ Добавить"}</button></div>`).join("")}</div></div>
      <div style="flex:1 1 380px;min-width:0"><h4 style="margin:0 0 8px">Мой альбом «${esc(al.name || "…")}» · ${al.items.length} шт.</h4>
        <div class="alb">${al.items.length ? al.items.map((x, i) => `<div class="ai"><span class="n">${i + 1}</span><canvas data-th="${x.r}"></canvas>
          <input type="text" maxlength="40" data-cap="${i}" value="${esc(x.cap || "")}" placeholder="Подпись к картинке">
          <button type="button" data-up="${i}" ${i ? "" : "disabled"} aria-label="Выше">↑</button><button type="button" data-dn="${i}" ${i < al.items.length - 1 ? "" : "disabled"} aria-label="Ниже">↓</button>
          <button type="button" data-rm="${i}" aria-label="Убрать" style="color:#B91C1C">✕</button></div>`).join("") : `<div class="muted">Альбом пока пуст — добавь картинки из галереи.</div>`}</div></div></div>`;
  $$("canvas[data-th]", box).forEach((cv) => drawThumb(cv, cv.dataset.th));
  $("#albName").oninput = (e) => { al.name = e.target.value; changed(); };
  $$("[data-add]", box).forEach((x) => x.onclick = () => { al.items.push({ r: x.dataset.add, cap: "" }); changed(); drawAlbum(b); });
  $$("[data-rm]", box).forEach((x) => x.onclick = () => { al.items.splice(Number(x.dataset.rm), 1); changed(); drawAlbum(b); });
  $$("[data-up],[data-dn]", box).forEach((x) => x.onclick = () => { const i = Number(x.dataset.up ?? x.dataset.dn), j = x.dataset.up !== undefined ? i - 1 : i + 1;
    [al.items[i], al.items[j]] = [al.items[j], al.items[i]]; changed(); drawAlbum(b); });
  $$("[data-cap]", box).forEach((x) => x.oninput = () => { al.items[Number(x.dataset.cap)].cap = x.value; changed(); });
}

// =====================================================================
//  Мастерская (бонус)
// =====================================================================
const LAYOUTS = { 2: [[0, 0, .5, 1], [.5, 0, .5, 1]], 3: [[0, 0, .6, 1], [.6, 0, .4, .5], [.6, .5, .4, .5]], 4: [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]] };
const BGS = ["#ffffff", "#FEF3C7", "#DBEAFE", "#DCFCE7", "#FCE7F3", "#1E1B4B"];
let colSel = 0;
function cellRects(c, W, H) { const top = norm(c.title) ? H * .16 : 0, pad = 14; return (LAYOUTS[c.layout] || []).map(([x, y, w, h]) => [x * W + pad, top + y * (H - top) + pad, w * W - pad * 2, h * (H - top) - pad * 2]); }
function drawCollage(cv, c, withSel) {
  const W = 800, H = 600; cv.width = W; cv.height = H; const ctx = cv.getContext("2d");
  ctx.fillStyle = c.bg || "#fff"; ctx.fillRect(0, 0, W, H);
  if (!c.layout) { ctx.fillStyle = "#6B7280"; ctx.font = "800 28px Nunito, Arial"; ctx.textAlign = "center"; ctx.fillText("Выбери макет коллажа справа", W / 2, H / 2); return; }
  cellRects(c, W, H).forEach(([x, y, w, h], i) => {
    const ref = c.cells[i];
    if (ref) { const src = document.createElement("canvas");
      if (ref.startsWith("own")) { const b = ownBlock(ref.slice(3)); renderEd(src, b, A.ed[b.id] || {}, 600, 450); } else { src.width = 400; src.height = 300; src.getContext("2d").drawImage(sceneCanvas(ref, 400, 300), 0, 0); }
      const k = Math.max(w / src.width, h / src.height), sw = w / k, sh = h / k;
      ctx.save(); ctx.filter = filterOf({ fx: c.fx[i] || "none" }, 1.5); ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, x, y, w, h); ctx.restore(); }
    else { ctx.fillStyle = "rgba(0,0,0,.06)"; ctx.fillRect(x, y, w, h); ctx.fillStyle = "#6B7280"; ctx.font = "800 22px Nunito, Arial"; ctx.textAlign = "center"; ctx.fillText(`Окошко ${i + 1}`, x + w / 2, y + h / 2); }
    if (c.frame) { ctx.lineWidth = 8; ctx.strokeStyle = c.bg === "#1E1B4B" ? "#FACC15" : "#ffffff"; ctx.strokeRect(x + 4, y + 4, w - 8, h - 8); }
    if (withSel && i === colSel) { ctx.lineWidth = 5; ctx.setLineDash([12, 8]); ctx.strokeStyle = "#EA580C"; ctx.strokeRect(x, y, w, h); ctx.setLineDash([]); }
  });
  if (norm(c.title)) { ctx.font = "900 44px Nunito, Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = c.bg === "#1E1B4B" ? "#fff" : "#1E1B4B"; ctx.fillText(c.title, W / 2, H * .08, W * .94); }
}
function rBonus(v) {
  later(() => drawBonus(v));
  return `<div class="card shead" style="--c:${TEST.bonus.color}"><div class="k">★</div><div style="flex:1"><div class="muted" style="font-weight:800">Все 5 станций пройдены!</div>
      <h2>Мастерская: коллаж «${esc(v.bonus.theme)}»</h2><div class="muted">Сделай коллаж из своих фото и картинок галереи. За коллаж — до +${TEST.bonusMax} бонусных баллов. Работай до конца урока.</div></div></div>
    <section class="card blk" style="--c:${TEST.bonus.color}"><div id="col"></div></section>
    <div class="bottom"><div class="info">Мастерская · <span class="saved" id="savedState"></span> · <span id="subInfo"></span></div><button class="btn" id="submit">Сдать работу</button></div>`;
}
function drawBonus(v) {
  const c = A.col, box = $("#col"); if (!box) return;
  const gal = ["own1", "own2", ...v.stations[4].blocks.find((x) => x.type === "album").gallery];
  const n = Number(c.layout) || 0; if (colSel >= n) colSel = 0;
  const bs = bonusScore(c);
  box.innerHTML = `<div class="col"><div class="stage"><canvas class="main" id="colCv" aria-label="Коллаж"></canvas>
      <div class="muted" style="font-size:14px">Нажми на окошко коллажа, чтобы выбрать его, потом — на картинку в галерее.</div>
      <h4 style="margin:6px 0 0">Галерея</h4><div class="gal">${gal.map((r) => `<div class="g"><canvas data-th="${r}"></canvas>${r.startsWith("own") ? `<span>Моё фото № ${r.slice(3)}</span>` : ""}<button type="button" data-put="${r}" ${n ? "" : "disabled"}>В окошко ${n ? colSel + 1 : ""}</button></div>`).join("")}</div></div>
    <div class="side"><div class="ed-panel"><div class="ttl">1. Макет</div><div class="btnrow">${[2, 3, 4].map((k) => `<button type="button" class="tb ${n === k ? "on" : ""}" data-lay="${k}">${k} картинки</button>`).join("")}</div></div>
      <div class="ed-panel"><div class="ttl">2. Эффект для окошка ${n ? colSel + 1 : "—"}</div><div class="btnrow">${FX.filter(([k]) => k !== "blur").map(([k, t]) => `<button type="button" class="tb ${(c.fx[colSel] || "none") === k ? "on" : ""}" data-cfx="${k}" ${n ? "" : "disabled"}>${t}</button>`).join("")}</div></div>
      <div class="ed-panel"><div class="ttl">3. Заголовок, фон, рамки</div><label class="f">Заголовок <input type="text" maxlength="30" id="colTitle" value="${esc(c.title)}" placeholder="${esc(v.bonus.theme)}" style="flex:1"></label>
        <div class="btnrow">${BGS.map((g) => `<button type="button" class="tb ${c.bg === g ? "on" : ""}" data-bg="${g}" aria-label="Фон ${g}"><span style="display:inline-block;width:22px;height:22px;border-radius:6px;background:${g};border:1px solid #999;vertical-align:middle"></span></button>`).join("")}</div>
        <label class="f"><input type="checkbox" id="colFrame" ${c.frame ? "checked" : ""} style="width:20px;height:20px"> Рамки вокруг картинок</label></div>
      <div class="ed-panel"><div class="ttl">4. Сохранить коллаж</div><label class="f">Имя файла <input type="text" maxlength="30" id="colName" value="${esc(c.saved?.name || "")}" style="flex:1"></label>
        <div class="btnrow">${["JPG", "PNG", "GIF", "BMP"].map((f) => `<button type="button" class="tb ${c.saved?.fmt === f ? "on" : ""}" data-cfmt="${f}">${f}</button>`).join("")}</div>
        <div>${c.saved ? `<div class="okbox">✓ Сохранено: ${esc(c.saved.name)}.${c.saved.fmt.toLowerCase()}</div>` : `<div class="warnbox">Ещё не сохранено</div>`}</div></div>
      <div class="muted" style="font-size:14px">Сейчас за коллаж: <b>${bs.total} из ${TEST.bonusMax}</b> бонусных баллов.</div></div></div>`;
  drawCollage($("#colCv"), c, true);
  $$("canvas[data-th]", box).forEach((cv) => drawThumb(cv, cv.dataset.th));
  const upd = (fn, redraw = true) => { const wasSaved = c.saved; fn(); if (wasSaved && !fn._keep) c.saved = null; changed(); if (redraw) drawBonus(v); else drawCollage($("#colCv"), c, true); };
  $("#colCv").onclick = (e) => { if (!n) return; const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 800, y = (e.clientY - r.top) / r.height * 600;
    const i = cellRects(c, 800, 600).findIndex(([a, bb, w, h]) => x >= a && x <= a + w && y >= bb && y <= bb + h); if (i >= 0) { colSel = i; drawBonus(v); } };
  $$("[data-lay]", box).forEach((x) => x.onclick = () => upd(() => { c.layout = Number(x.dataset.lay); colSel = 0; }));
  $$("[data-put]", box).forEach((x) => x.onclick = () => upd(() => { c.cells[colSel] = x.dataset.put; const nx = c.cells.slice(0, n).findIndex((z, i) => !z && i !== colSel); if (nx >= 0) colSel = nx; }));
  $$("[data-cfx]", box).forEach((x) => x.onclick = () => upd(() => { c.fx[colSel] = x.dataset.cfx; }));
  $("#colTitle").oninput = (e) => upd(() => { c.title = e.target.value; }, false);
  $$("[data-bg]", box).forEach((x) => x.onclick = () => upd(() => { c.bg = x.dataset.bg; }));
  $("#colFrame").onchange = (e) => upd(() => { c.frame = e.target.checked; });
  $$("[data-cfmt]", box).forEach((x) => x.onclick = () => {
    const name = $("#colName").value.trim().replace(/\.(jpe?g|png|gif|bmp)$/i, ""); if (!name) return toast("Сначала напиши имя файла.");
    c.saved = { name, fmt: x.dataset.cfmt }; changed(); drawBonus(v); toast(`Коллаж сохранён: ${name}.${x.dataset.cfmt.toLowerCase()}`);
  });
  $("#submit").onclick = async () => {
    if (!canSubmit()) return toast(`Сдать работу можно после ${EARLY_SUBMIT_MIN}-й минуты. Пока улучшай коллаж!`);
    if (await confirmBox("Сдать работу?", "После сдачи изменить ничего будет нельзя.", "Да, сдать", "Ещё поработаю")) finish("manual");
  };
  subInfo();
}
function canSubmit() { return Date.now() - S.startedAt >= EARLY_SUBMIT_MIN * MIN || S.deadline - Date.now() < 3 * MIN; }
function subInfo() { const el = $("#subInfo"); if (!el) return; const b = $("#submit");
  if (canSubmit()) { el.textContent = "Можно сдавать работу"; b.disabled = false; }
  else { const m = Math.ceil((S.startedAt + EARLY_SUBMIT_MIN * MIN - Date.now()) / MIN); el.textContent = `Сдать можно через ${m} мин — улучшай коллаж`; b.disabled = true; } }

// =====================================================================
//  Сохранение, таймер, сдача
// =====================================================================
function changed() {
  const s = $("#savedState"); if (s) s.textContent = PREVIEW ? "просмотр — не сохраняется" : "сохранение…";
  clearTimeout(saveTimer); saveTimer = setTimeout(() => saveNow(), 1500);
}
async function saveNow(now) {
  if (now) clearTimeout(saveTimer);
  if (PREVIEW || !RID || finishing) return;
  try { await update(ref(db, `${P}/${RID}`), { answers: clean(A), station: A.st, updatedAt: serverTimestamp(), hb: Date.now() });
    const s = $("#savedState"); if (s) s.textContent = "✓ сохранено"; }
  catch (e) { const s = $("#savedState"); if (s) s.textContent = "⚠ нет связи — ответы сохранятся позже"; }
}
function tick() {
  if (!S) return;
  const left = Math.max(0, S.deadline - Date.now()), m = Math.floor(left / MIN), s = Math.floor((left % MIN) / 1000), el = $("#timer");
  el.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  el.classList.toggle("low", left < 10 * MIN && left >= 3 * MIN); el.classList.toggle("crit", left < 3 * MIN);
  if (active && left < 10 * MIN && !warned.w10) { warned.w10 = 1; toast("Осталось 10 минут!"); }
  if (active && left < 3 * MIN && !warned.w3) { warned.w3 = 1; toast("Осталось 3 минуты! Работа сдастся сама."); }
  if (A?.st === 5) subInfo();
  if (active && left <= 0) finish("timeout");
}
const REASONS = { manual: "Работа сдана.", timeout: "Время вышло — работа сдана автоматически.", tab: "Ты перешёл(перешла) на другую вкладку — работа сдана автоматически.",
  blur: "Ты переключился(переключилась) на другое окно или программу — работа сдана автоматически.", close: "Страница была закрыта или обновлена — работа сдана автоматически.",
  teacher: "Работа завершена учителем.", blocked: "Работа остановлена учителем. Обратись к учителю." };
async function finish(reason, evType) {
  if (finishing || !S) return;
  finishing = true; const wasActive = active; active = false;
  clearInterval(timerId); clearTimeout(saveTimer); clearTimeout(blurTimer); clearInterval(hbTimer); recStop();
  if (!PREVIEW) {
    const extra = {};
    if (evType && wasActive) { S.viol = (S.viol || 0) + 1; extra.violations = S.viol; extra[`events/${push(ref(db, `${P}/${RID}/events`)).key}`] = { type: evType, at: Date.now() }; }
    try { await update(ref(db, `${P}/${RID}`), { answers: clean(A), station: A?.st || 0, status: "submitted", reason, submittedAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra }); } catch (e) { console.error(e); }
  }
  showDone(reason);
}
function showDone(reason) {
  active = false; finishing = true; closeModal(); $("#timer").hidden = true; $(".bottom")?.remove();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  renderSteps(Math.min(A?.st ?? 0, 6));
  const auto = reason && reason !== "manual";
  const passed = Math.min(A?.st ?? 0, 5);
  app.innerHTML = `<div class="card center" style="text-align:center">
    <div style="font-size:56px;line-height:1">${auto ? "⚠️" : "✅"}</div>
    <h2>${auto ? "Работа сдана автоматически" : "Работа сдана!"}</h2>
    <p>${esc(REASONS[reason] || REASONS.manual)}</p>
    <p class="muted">${PREVIEW ? "Режим просмотра" : `${esc(ME.name)}, ${esc(ME.cls)}`} · вариант ${S?.variant ?? "—"} · пройдено станций: ${passed} из 5</p>
    <p>Результат (ОХ, Х, У или Н) сообщит учитель.</p>
    <div class="row" style="justify-content:center;margin-top:14px">${PREVIEW ? `<button class="btn" onclick="location.reload()">Начать заново</button>` : `<button class="btn orange" data-next style="font-size:20px">🚪 Выйти — следующий ученик</button>`}</div>
    <p class="muted" style="font-size:14px;margin-top:12px">${PREVIEW ? "" : "Если работа сдалась случайно — подними руку. Учитель может нажать «Продолжить», и эта страница сама откроет работу дальше."}</p></div>`;
  bindNext();
  watchRecord();
}
function watchRecord() {
  if (PREVIEW || !RID || unwatch) return;
  unwatch = onValue(ref(db, `${P}/${RID}`), (snap) => {
    const r = snap.val(); if (!r || !S) return;
    if (r.status === "in_progress" && !active && finishing) {          // учитель разрешил продолжить
      finishing = false; S.deadline = r.deadline; S.viol = r.violations || S.viol; A = normA(r.answers || A); showResume();
    } else if (r.status === "in_progress" && active) {
      if (r.deadline && r.deadline !== S.deadline) { S.deadline = r.deadline; toast("Учитель добавил время."); }
      if (r.variant && r.variant !== S.variant) { S.variant = r.variant; A = normA(r.answers); Object.keys(XP).forEach((k) => delete XP[k]); Object.keys(EDUI).forEach((k) => delete EDUI[k]);
        $("#who").innerHTML = `<b>${esc(ME.name)}</b><br>${esc(ME.cls)} · вариант ${S.variant}`; renderStation(); toast(`Учитель выдал тебе вариант ${S.variant}.`); }
    } else if (r.status === "submitted" && active) {
      update(ref(db, `${P}/${RID}`), { answers: clean(A) }).catch(() => {});
      finishing = true; active = false; clearInterval(timerId); showDone(r.reason || "teacher");
    }
  });
}

// =====================================================================
//  Защита
// =====================================================================
async function enterFullscreen() { try { if (document.documentElement.requestFullscreen && !document.fullscreenElement) await document.documentElement.requestFullscreen(); } catch (e) {} }
function logViolation(type) {
  if (PREVIEW || !active) return;
  S.viol = (S.viol || 0) + 1; const k = push(ref(db, `${P}/${RID}/events`)).key;
  update(ref(db, `${P}/${RID}`), { violations: S.viol, [`events/${k}`]: { type, at: Date.now() } }).catch(() => {});
}
const guardOn = () => active && !PREVIEW && Date.now() > suspendUntil;
document.addEventListener("visibilitychange", () => { if (guardOn() && document.visibilityState === "hidden") finish("tab", "уход со вкладки"); });
window.addEventListener("blur", () => { if (!guardOn()) return; clearTimeout(blurTimer);
  blurTimer = setTimeout(() => { if (guardOn() && !document.hasFocus()) finish("blur", "переключение на другое окно"); }, 500); });
window.addEventListener("focus", () => clearTimeout(blurTimer));
window.addEventListener("pagehide", () => { if (active && !PREVIEW) finish("close", "закрытие/обновление страницы"); });
window.addEventListener("beforeunload", (e) => { if (active && !PREVIEW) { e.preventDefault(); e.returnValue = ""; } });
document.addEventListener("fullscreenchange", () => {
  if (active && !PREVIEW && !document.fullscreenElement && Date.now() > suspendUntil) {
    logViolation("выход из полноэкранного режима");
    modal(`<h2>Вернись в полноэкранный режим</h2><p>Выход из полноэкранного режима записан. Помни: переход на другую вкладку или окно — автоматическая сдача работы.</p><button class="btn" id="mFs">Вернуться к работе</button>`);
    $("#mFs").onclick = async () => { closeModal(); await enterFullscreen(); };
  }
});
document.addEventListener("contextmenu", (e) => { if (active) e.preventDefault(); });
for (const ev of ["copy", "cut", "paste"]) document.addEventListener(ev, (e) => { if (!active) return; e.preventDefault(); if (ev === "paste") logViolation("попытка вставки текста"); });
document.addEventListener("keydown", (e) => {
  if (!active) return;
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (xpKey(e)) { e.preventDefault(); e.stopPropagation(); return; }
  const devtools = k === "f12" || (ctrl && e.shiftKey && ["i", "j", "c", "k"].includes(k)) || (ctrl && k === "u");
  const blocked = ctrl && ["c", "v", "x", "s", "p", "f", "g", "h", "o", "n", "t", "r", "w"].includes(k) || k === "f5";
  if (devtools || blocked) { e.preventDefault(); e.stopPropagation(); if (devtools) logViolation("попытка открыть инструменты разработчика"); }
}, true);
document.addEventListener("keyup", (e) => { if (active && e.key === "PrintScreen") logViolation("снимок экрана (PrintScreen)"); });
// «Выйти — следующий ученик»: стираем вход (код или гость) и возвращаемся к экрану входа этой же работы
function bindNext() { $$("[data-next]").forEach((b) => b.onclick = (e) => { e.preventDefault(); if (active) return;
  try { signOutStudent(); } catch (er) {} clearGuest(); try { unwatch?.(); } catch (er) {} location.replace(location.pathname); }); }

// =====================================================================
//  Рисунки для задания «Подпиши части»
// =====================================================================
const mk = (x, y, n, x2, y2) => `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="#EA580C" stroke-width="3"/><circle cx="${x}" cy="${y}" r="17" fill="#FACC15" stroke="#1E1B4B" stroke-width="2"/><text x="${x}" y="${y + 6}" text-anchor="middle" font-size="18" font-weight="900" fill="#1E1B4B">${n}</text>`;
const PC = {
  desktop: `<svg width="640" height="340" viewBox="0 0 640 340" role="img" aria-label="Рисунок: настольный компьютер, детали отмечены номерами от 1 до 6">
    <rect x="90" y="30" width="300" height="190" rx="12" fill="#1E1B4B"/><rect x="104" y="44" width="272" height="160" rx="6" fill="#93C5FD"/>
    <rect x="225" y="16" width="30" height="16" rx="5" fill="#374151"/><circle cx="240" cy="24" r="4" fill="#22C55E"/>
    <rect x="220" y="220" width="40" height="28" fill="#374151"/><rect x="180" y="248" width="120" height="10" rx="4" fill="#374151"/>
    <rect x="440" y="40" width="110" height="220" rx="10" fill="#374151"/><circle cx="495" cy="80" r="9" fill="#22C55E"/><rect x="458" y="110" width="74" height="8" rx="3" fill="#6B7280"/><rect x="458" y="126" width="74" height="8" rx="3" fill="#6B7280"/>
    <rect x="30" y="140" width="40" height="90" rx="8" fill="#4B5563"/><circle cx="50" cy="170" r="11" fill="#9CA3AF"/><circle cx="50" cy="205" r="8" fill="#9CA3AF"/>
    <rect x="100" y="272" width="290" height="44" rx="8" fill="#4B5563"/><rect x="112" y="282" width="266" height="24" rx="4" fill="#9CA3AF"/>
    <ellipse cx="440" cy="296" rx="18" ry="26" fill="#4B5563"/><line x1="440" y1="273" x2="440" y2="287" stroke="#9CA3AF" stroke-width="3"/>
    ${mk(330, 120, 1, 300, 120)}${mk(590, 150, 2, 550, 150)}${mk(245, 300, 3, 245, 300)}${mk(490, 300, 4, 458, 298)}${mk(50, 110, 5, 50, 140)}${mk(300, 14, 6, 256, 22)}</svg>`,
  laptop: `<svg width="640" height="340" viewBox="0 0 640 340" role="img" aria-label="Рисунок: ноутбук и наушники, детали отмечены номерами от 1 до 6">
    <rect x="150" y="20" width="320" height="200" rx="12" fill="#1E1B4B"/><rect x="166" y="38" width="288" height="168" rx="6" fill="#93C5FD"/><circle cx="310" cy="29" r="5" fill="#22C55E"/>
    <path d="M120 230 L500 230 L540 300 L80 300 Z" fill="#4B5563"/><rect x="150" y="238" width="320" height="34" rx="4" fill="#9CA3AF"/><rect x="275" y="276" width="70" height="20" rx="4" fill="#D1D5DB"/>
    <rect x="512" y="258" width="14" height="10" rx="2" fill="#111827"/>
    <path d="M560 120 Q600 60 640 120" stroke="#374151" stroke-width="10" fill="none"/><rect x="548" y="118" width="22" height="44" rx="8" fill="#374151"/><rect x="618" y="118" width="22" height="44" rx="8" fill="#374151" transform="translate(-10 0)"/>
    ${mk(230, 120, 1, 260, 120)}${mk(110, 255, 2, 150, 255)}${mk(310, 325, 3, 310, 296)}${mk(380, 18, 4, 316, 28)}${mk(580, 290, 5, 526, 264)}${mk(600, 200, 6, 590, 162)}</svg>`,
  aio: `<svg width="640" height="340" viewBox="0 0 640 340" role="img" aria-label="Рисунок: моноблок, принтер, сканер, клавиатура, мышь и колонки, отмечены номерами от 1 до 6">
    <rect x="170" y="20" width="270" height="180" rx="12" fill="#E5E7EB" stroke="#374151" stroke-width="4"/><rect x="184" y="34" width="242" height="140" rx="6" fill="#93C5FD"/><rect x="290" y="200" width="30" height="30" fill="#9CA3AF"/><rect x="255" y="228" width="100" height="10" rx="4" fill="#9CA3AF"/>
    <rect x="480" y="160" width="140" height="90" rx="10" fill="#6B7280"/><rect x="500" y="140" width="100" height="24" rx="4" fill="#F3F4F6"/><rect x="500" y="226" width="100" height="10" rx="3" fill="#111827"/>
    <rect x="10" y="250" width="140" height="44" rx="8" fill="#374151"/><rect x="20" y="258" width="120" height="10" rx="3" fill="#93C5FD"/>
    <rect x="170" y="260" width="230" height="40" rx="8" fill="#4B5563"/><rect x="180" y="268" width="210" height="24" rx="4" fill="#9CA3AF"/>
    <ellipse cx="440" cy="285" rx="16" ry="23" fill="#4B5563"/>
    <rect x="40" y="80" width="44" height="96" rx="8" fill="#4B5563"/><circle cx="62" cy="112" r="12" fill="#9CA3AF"/><circle cx="62" cy="150" r="9" fill="#9CA3AF"/>
    ${mk(305, 105, 1, 305, 105)}${mk(550, 110, 2, 550, 142)}${mk(80, 320, 3, 80, 294)}${mk(285, 325, 4, 285, 300)}${mk(470, 325, 5, 446, 302)}${mk(130, 60, 6, 84, 90)}</svg>`,
};
