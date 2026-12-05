// =====================================================================
//  Суммативная работа «Цифровое воспитание» · Технологическое воспитание · 6 класс
//  Страница ученика: вход по коду TechLab (фамилия и класс подставляются сами),
//  5 станций + «Мастерская», таймер 45 минут, автосдача при уходе со страницы.
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, update, get, onValue, push, serverTimestamp } from "../../engine/rtdb.js?v=1";
import { firebaseConfig } from "../../firebase-config.js";
import { getSession, signOutStudent } from "../../engine/people.js";
import { TEST, VARIANTS } from "./variants.js?v=1";
import { norm, bonusScore } from "./checks.js?v=1";
import { sceneCanvas } from "./scenes.js?v=1";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const app = $("#app");
const ME = getSession();
const PREVIEW = !ME;                       // учитель без кода ученика — режим просмотра, ничего не сохраняется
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
  $("#who").innerHTML = `<b>${esc(ME.name)}</b><br>${esc(ME.cls || "")}`;
  if (!/^6/.test(String(ME.cls || ""))) {
    app.innerHTML = `<div class="card center"><h2>Эта работа — для 6 класса</h2><p>Ты вошёл(вошла) как <b>${esc(ME.name)}</b>, ${esc(ME.cls)}. Эта суммативная работа предназначена для 6 классов.</p>
      <p class="muted">Если это ошибка, позови учителя.</p><button class="btn ghost" data-tl-switch>Выйти из аккаунта</button></div>`;
    return;
  }
  RID = "u" + (await sha(ME.code));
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
  const o = (x) => (x && typeof x === "object" ? x : {});
  return { st: a.st || 0, sel: o(a.sel), mcq: o(a.mcq), sort: o(a.sort), ord: o(a.ord), num: o(a.num), srch: o(a.srch), img: o(a.img), find: o(a.find), fsr: o(a.fsr),
    prn: o(a.prn), chat: o(a.chat), inbox: o(a.inbox), mis: o(a.mis), msg: o(a.msg) };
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
        <div><b>Ты вошёл(вошла) как ${esc(ME.name)}, ${esc(ME.cls)}.</b> Имя и класс взяты из твоего кода — вводить их не нужно. Если это не ты — подними руку.</div></div>
      <ul class="rules">
        <li><b class="n">1</b><span>Таймер один на всю работу. Когда время закончится, работа сдастся сама.</span></li>
        <li><b class="n">2</b><span>Работа откроется на весь экран. <b>Не переходи на другие вкладки, окна и программы</b> — работа сразу сдастся автоматически.</span></li>
        <li><b class="n">3</b><span>Все инструменты уже внутри: поисковик, проводник, окно печати, чат и почта.</span></li>
        <li><b class="n">4</b><span>Станции идут по порядку. Закончил станцию — вернуться к ней нельзя.</span></li>
        <li><b class="n">5</b><span>Ответы сохраняются сами. Подсказок «верно / неверно» нет — это контрольная.</span></li>
        <li><b class="n">6</b><span>После 5 станций откроется «Мастерская» — работай в ней до конца урока.</span></li>
      </ul>
      <label class="agree"><input type="checkbox" id="agree"> Я прочитал(а) правила</label>
      <div class="err" id="err"></div>
      <button class="btn orange" id="go" disabled style="font-size:20px">Начать работу →</button>
    </div></div>
    <div class="r"><div class="card"><h3>Карта станций</h3>${stationMap()}</div></div></div>`;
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
      await set(ref(db, `${P}/${RID}`), { name: ME.name, cls: ME.cls, variant, status: "in_progress", startedAt: now, deadline: S.deadline,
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
    if (b.type === "num") n += b.rows.filter((r) => !String(A.num[b.id]?.[r.id] ?? "").trim()).length;
    if (b.type === "search") n += b.tasks.filter((t) => !A.srch[b.id]?.[t.id]?.need).length;
    if (b.type === "img") n += A.img[b.id]?.a === undefined ? 1 : 0;
    if (b.type === "find") n += b.qs.filter((q) => !String(A.find[b.id]?.[q.id] ?? "").trim()).length;
    if (b.type === "fsearch") n += b.qs.filter((q) => !String(A.fsr[b.id]?.ans?.[q.id] ?? "").trim()).length;
    if (b.type === "print") n += A.prn[b.id]?.p ? 0 : 1;
    if (b.type === "chat") n += b.dialogs.filter((d) => !Object.keys(A.chat[b.id]?.[d.id] || {}).length).length;
    if (b.type === "mission") n += (A.mis?.saved ? 0 : 1) + (A.mis?.mail?.sent ? 0 : 1);
  }
  return n;
}

function rBlock(b) {
  switch (b.type) {
    case "select": return rSelect(b); case "mcq": return rMcq(b); case "sort": return rSort(b); case "order": return rOrder(b); case "num": return rNum(b);
    case "search": return rSearch(b); case "img": return rImg(b); case "find": return rFind(b); case "fsearch": return rFsearch(b);
    case "print": return rPrint(b); case "chat": return rChat(b); case "inbox": return rInbox(b); case "mission": return rMission(b);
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


const PC = {};
const UI = { fs: {}, inb: {}, find: {} };

// ---------- числа ----------
function rNum(b) {
  const a = (A.num[b.id] ||= {});
  later(() => $$(`#b_${b.id} input[data-n]`).forEach((i) => i.oninput = () => { i.value = i.value.replace(/[^\d\s]/g, ""); a[i.dataset.n] = i.value; changed(); }));
  return `<p class="hint">${esc(b.hint)}</p><div class="selrows">${b.rows.map((r) => `<div class="selrow"><div class="q"><b>${esc(r.q)}</b></div>
    <input type="text" inputmode="numeric" class="numin" data-n="${r.id}" value="${esc(a[r.id] || "")}" maxlength="10" placeholder="число" aria-label="${esc(r.q)}"></div>`).join("")}</div>`;
}

// =====================================================================
//  Станция 2: поисковик TechFind
// =====================================================================
function rSearch(b) {
  A.srch[b.id] ||= {};
  later(() => b.tasks.forEach((t, i) => drawSearch(b, t, i)));
  return `<p class="hint">${esc(b.hint)}</p>${b.tasks.map((t) => `<div class="stask" id="st_${b.id}_${t.id}"></div>`).join("")}`;
}
function drawSearch(b, t, i) {
  const box = $(`#st_${b.id}_${t.id}`); if (!box) return;
  const s = (A.srch[b.id][t.id] ||= { q: "", go: 0 }); s.bad ||= {};
  const res = shuf(t.res, RID + b.id + t.id);
  box.innerHTML = `<div class="stt"><span class="no2">Поиск ${i + 1}</span> ${esc(t.t)}</div>
    <div class="sbar"><span class="tf">Tech<b>Find</b></span><input type="text" data-q value="${esc(s.q)}" maxlength="120" placeholder="Напиши запрос" aria-label="Поисковый запрос"><button type="button" class="btn small" data-go>🔍 Найти</button></div>
    ${s.go ? `<div class="sres"><div class="muted" style="font-size:13px">Результаты по запросу «${esc(s.gq || s.q)}»</div>${res.map((r) => `<div class="sr">
        <div class="u ${r.lock ? "" : "unsafe"}">${r.lock ? "🔒 https://" : "⚠ http://"}${esc(r.url)}</div><div class="tt">${esc(r.title)}</div><div class="sn">${esc(r.snip)}</div>
        <div class="sbtn"><label class="pillb ${s.need === r.id ? "on" : ""}"><input type="radio" name="need_${b.id}_${t.id}" value="${r.id}" ${s.need === r.id ? "checked" : ""}> ✓ Это то, что нужно</label>
        <label class="pillb warn ${s.bad[r.id] ? "on" : ""}"><input type="checkbox" data-bad="${r.id}" ${s.bad[r.id] ? "checked" : ""}> ⚠ Опасная ссылка</label></div></div>`).join("")}</div>`
      : `<div class="muted" style="padding:6px 2px">Напиши запрос и нажми «Найти».</div>`}`;
  const q = $("[data-q]", box);
  const go = () => { if (!String(s.q).trim()) return toast("Сначала напиши запрос."); s.go = 1; s.gq = s.q; changed(); drawSearch(b, t, i); };
  q.oninput = () => { s.q = q.value; changed(); };
  q.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
  $("[data-go]", box).onclick = go;
  $$("input[type=radio]", box).forEach((r) => r.onchange = () => { s.need = r.value; changed(); drawSearch(b, t, i); });
  $$("[data-bad]", box).forEach((c) => c.onchange = () => { if (c.checked) s.bad[c.dataset.bad] = true; else delete s.bad[c.dataset.bad]; changed(); c.closest(".pillb").classList.toggle("on", c.checked); });
}

function thumb(cv, scene, w = 232, h = 174) { cv.width = w; cv.height = h; cv.getContext("2d").drawImage(sceneCanvas(scene, 400, 300), 0, 0, w, h); }
function rImg(b) { A.img[b.id] ||= {}; later(() => drawImg(b)); return `<div id="img_${b.id}"></div>`; }
function drawImg(b) {
  const box = $(`#img_${b.id}`), s = A.img[b.id]; if (!box) return;
  const ord = shuf(b.opts.map((_, i) => i), RID + b.id);
  box.innerHTML = `<p class="hint">${esc(b.q)}</p><div class="row" style="align-items:flex-start">
    <div style="flex:0 0 260px"><canvas data-sc style="width:260px;height:195px;border-radius:12px;display:block"></canvas>
      <button type="button" class="btn small" data-go style="margin-top:8px;width:100%">📷 Искать по этой картинке</button></div>
    <div style="flex:1 1 360px;min-width:0">${s.go ? `<div class="muted" style="font-size:13px;margin-bottom:6px">Похожие изображения найдены на страницах:</div>${b.res.map((r) => `<div class="sr"><div class="u">🔒 https://${esc(r.url)}</div><div class="tt">${esc(r.title)}</div><div class="sn">${esc(r.snip)}</div></div>`).join("")}` : `<div class="muted">Нажми «Искать по этой картинке» — поисковик найдёт похожие фото.</div>`}
      <div class="selrow" style="margin-top:10px"><div class="q"><b>Ответ:</b></div><select data-a><option value="">— выбери —</option>${ord.map((i) => `<option value="${i}" ${Number(s.a) === i && s.a !== undefined ? "selected" : ""}>${esc(b.opts[i])}</option>`).join("")}</select></div></div></div>`;
  thumb($("[data-sc]", box), b.scene, 520, 390);
  $("[data-go]", box).onclick = () => { s.go = 1; changed(); drawImg(b); };
  $("[data-a]", box).onchange = (e) => { if (e.target.value === "") delete s.a; else s.a = Number(e.target.value); changed(); };
}

// ---------- Ctrl+F на странице ----------
function rFind(b) {
  const a = (A.find[b.id] ||= {});
  later(() => { drawFindText(b, ""); bindFind(b);
    $$(`#b_${b.id} input[data-fq]`).forEach((i) => i.oninput = () => { a[i.dataset.fq] = i.value; changed(); }); });
  return `<p class="hint">Открой страницу и найди ответы с помощью поиска на странице: кнопка «🔎 Найти на странице» или клавиши <b>Ctrl + F</b>.</p>
    <div class="page" id="pg_${b.id}"><div class="pgbar"><span>🔒 https://enciclopedie.md/${esc(b.page.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, "-"))}</span><button type="button" class="tb" data-fopen>🔎 Найти на странице</button></div>
      <div class="findbar" hidden><input type="text" data-ft placeholder="Что найти на странице?" aria-label="Найти на странице"><span data-fc class="muted"></span>
        <button type="button" class="tb" data-fn aria-label="Следующее совпадение">↓</button><button type="button" class="tb" data-fx aria-label="Закрыть поиск">✕</button></div>
      <div class="pgtext"><h3>${esc(b.page)}</h3><div data-txt></div></div></div>
    <div class="selrows" style="margin-top:12px">${b.qs.map((q) => `<div class="selrow"><div class="q"><b>${esc(q.q)}</b></div><input type="text" class="numin" style="width:200px" data-fq="${q.id}" value="${esc(a[q.id] || "")}" maxlength="40" aria-label="${esc(q.q)}"></div>`).join("")}</div>`;
}
function drawFindText(b, term) {
  const box = $(`#pg_${b.id} [data-txt]`); if (!box) return 0;
  let n = 0; const t = String(term || "").trim();
  const re = t.length >= 2 ? new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi") : null;
  box.innerHTML = b.text.map((p) => `<p>${re ? esc(p).replace(re, (m) => `<mark data-m="${n++}">${m}</mark>`) : esc(p)}</p>`).join("");
  return n;
}
function bindFind(b) {
  const pg = $(`#pg_${b.id}`), bar = $(".findbar", pg), inp = $("[data-ft]", pg), cnt = $("[data-fc]", pg);
  const st = (UI.find[b.id] ||= { cur: 0, n: 0 });
  const show = () => { $$("mark", pg).forEach((m) => m.classList.toggle("cur", Number(m.dataset.m) === st.cur));
    const m = $(`mark[data-m="${st.cur}"]`, pg); if (m) { const box = $(".pgtext", pg); box.scrollTop = m.offsetTop - box.offsetTop - 60; } };
  inp.oninput = () => { st.n = drawFindText(b, inp.value); st.cur = 0; cnt.textContent = inp.value.trim().length < 2 ? "" : st.n ? `${st.cur + 1} из ${st.n}` : "не найдено"; show(); };
  inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("[data-fn]", pg).click(); } if (e.key === "Escape") $("[data-fx]", pg).click(); };
  $("[data-fn]", pg).onclick = () => { if (!st.n) return; st.cur = (st.cur + 1) % st.n; cnt.textContent = `${st.cur + 1} из ${st.n}`; show(); };
  $("[data-fx]", pg).onclick = () => { bar.hidden = true; inp.value = ""; drawFindText(b, ""); cnt.textContent = ""; };
  $("[data-fopen]", pg).onclick = () => { bar.hidden = false; inp.focus(); };
}
function findKey(e) {
  const k = e.key.toLowerCase();
  if (!((e.ctrlKey || e.metaKey) && (k === "f" || k === "а"))) return false;
  const pg = $(".page"); if (!pg) return true;            // Ctrl+F на других станциях просто ничего не делает
  $(".findbar", pg).hidden = false; $("[data-ft]", pg).focus(); pg.scrollIntoView({ block: "center" });
  return true;
}

// ---------- поиск файлов в Windows ----------
function rFsearch(b) {
  const s = (A.fsr[b.id] ||= {}); s.ans ||= {};
  UI.fs[b.id] ||= { q: "", sort: "", dir: 1 };
  later(() => { drawFs(b);
    $$(`#b_${b.id} [data-fa]`).forEach((x) => (x[x.tagName === "SELECT" ? "onchange" : "oninput"] = () => {
      if (x.value === "") delete s.ans[x.dataset.fa]; else s.ans[x.dataset.fa] = x.tagName === "SELECT" ? x.value : x.value.replace(/[^\d]/g, ""); changed(); })); });
  return `<p class="hint">В проводнике открыта папка «${esc(b.folder)}». Используй поле поиска справа вверху (например, <b>*.png</b> найдёт все файлы PNG) и сортировку по столбцам.</p>
    <div class="xp" id="fs_${b.id}"></div>
    <div class="selrows" style="margin-top:12px">${b.qs.map((q) => `<div class="selrow"><div class="q"><b>${esc(q.q)}</b></div>${q.type === "sel"
      ? `<select data-fa="${q.id}"><option value="">— выбери —</option>${q.opts.map((o) => `<option ${s.ans[q.id] === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
      : `<input type="text" inputmode="numeric" class="numin" data-fa="${q.id}" value="${esc(s.ans[q.id] || "")}" maxlength="4" aria-label="${esc(q.q)}">`}</div>`).join("")}</div>`;
}
function drawFs(b) {
  const box = $(`#fs_${b.id}`), u = UI.fs[b.id]; if (!box) return;
  const ext = (n) => n.split(".").pop().toUpperCase();
  let files = shuf(b.files, RID + b.id);
  const q = u.q.trim().toLowerCase();
  if (q) { const re = q.includes("*") || q.includes("?") ? new RegExp("^" + q.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i") : null;
    files = files.filter((f) => (re ? re.test(f.n) : f.n.toLowerCase().includes(q))); }
  if (u.sort) files = [...files].sort((a, c) => (u.sort === "kb" ? a.kb - c.kb : u.sort === "t" ? ext(a.n).localeCompare(ext(c.n)) : a.n.localeCompare(c.n, "ru")) * u.dir);
  const ar = (k) => (u.sort === k ? (u.dir > 0 ? " ▲" : " ▼") : "");
  box.innerHTML = `<div class="xp-addr"><div class="path">Этот компьютер › Документы › ${esc(b.folder)}</div>
      <input type="text" data-fq value="${esc(u.q)}" placeholder="🔍 Поиск: ${esc(b.folder)}" style="width:230px;border:1px solid #D1D5DB;border-radius:8px;padding:5px 10px" aria-label="Поиск в папке"></div>
    <div class="table-x"><table class="ftab"><thead><tr><th><button type="button" data-s="n">Имя${ar("n")}</button></th><th><button type="button" data-s="t">Тип${ar("t")}</button></th><th><button type="button" data-s="kb">Размер${ar("kb")}</button></th></tr></thead>
      <tbody>${files.length ? files.map((f) => `<tr><td>${esc(f.n)}</td><td>Файл ${ext(f.n)}</td><td style="text-align:right">${f.kb.toLocaleString("ru-RU")} КБ</td></tr>`).join("") : `<tr><td colspan="3" class="muted">Ничего не найдено</td></tr>`}</tbody></table></div>
    <div class="xp-stat">Элементов: ${files.length}${q ? " (результаты поиска)" : ""}</div>`;
  const inp = $("[data-fq]", box);
  inp.oninput = () => { u.q = inp.value; const p = inp.selectionStart; drawFs(b); const ni = $(`#fs_${b.id} [data-fq]`); ni.focus(); ni.setSelectionRange(p, p); };
  $$("[data-s]", box).forEach((x) => x.onclick = () => { if (u.sort === x.dataset.s) u.dir = -u.dir; else { u.sort = x.dataset.s; u.dir = 1; } drawFs(b); });
}

// =====================================================================
//  Станция 3: окно печати
// =====================================================================
function rPrint(b) {
  const s = (A.prn[b.id] ||= {}); s.f ||= { printer: "", pages: "все", copies: 1, orient: "Книжная", color: "Цветная", duplex: false };
  later(() => drawPrint(b));
  return `<div class="warnbox" style="margin-bottom:12px;font-size:15px"><b>Заказ:</b> ${esc(b.order)}</div><div id="pr_${b.id}"></div>`;
}
function drawPrint(b) {
  const box = $(`#pr_${b.id}`), s = A.prn[b.id], f = s.f; if (!box) return;
  const land = f.orient === "Альбомная";
  const opt = (arr, v) => arr.map((x) => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("");
  box.innerHTML = `<div class="row" style="align-items:flex-start">
    <div class="pprev"><div class="sheet" style="width:${land ? 170 : 120}px;height:${land ? 120 : 170}px;filter:${f.color === "Чёрно-белая" ? "grayscale(1)" : "none"}">
      <div style="height:16px;background:#2563EB;margin-bottom:8px;border-radius:3px"></div><div style="height:30px;background:#F59E0B;border-radius:3px;margin-bottom:6px"></div>
      <div style="height:5px;background:#CBD5E1;margin:4px 0"></div><div style="height:5px;background:#CBD5E1;margin:4px 0"></div><div style="height:5px;background:#CBD5E1;margin:4px 0;width:70%"></div></div>
      <div class="muted" style="font-size:12px;text-align:center;margin-top:6px">Предпросмотр · Доклад (6 страниц)</div></div>
    <div class="pform">
      <label>Принтер <select data-k="printer"><option value="">— выбери принтер —</option>${opt(b.printers, f.printer)}</select></label>
      <label>Страницы <input type="text" data-k="pages" value="${esc(f.pages)}" maxlength="12" placeholder="все или 1-3"></label>
      <label>Копии <input type="number" data-k="copies" min="1" max="50" value="${esc(f.copies)}"></label>
      <label>Ориентация <select data-k="orient">${opt(["Книжная", "Альбомная"], f.orient)}</select></label>
      <label>Цвет <select data-k="color">${opt(["Цветная", "Чёрно-белая"], f.color)}</select></label>
      <label>Печать на обеих сторонах листа <input type="checkbox" data-k="duplex" ${f.duplex ? "checked" : ""} style="width:22px;height:22px"></label>
      <div class="btnrow" style="justify-content:flex-end"><button type="button" class="btn small" data-print>🖨 Печать</button></div>
      <div>${s.p ? `<div class="okbox">✓ Отправлено на печать${JSON.stringify(s.p) !== JSON.stringify(f) ? " — <b>но после этого ты изменил(а) настройки. Нажми «Печать» ещё раз.</b>" : ""}</div>` : `<div class="warnbox">Ещё не напечатано</div>`}</div>
    </div></div>`;
  $$("[data-k]", box).forEach((x) => x[x.type === "checkbox" || x.tagName === "SELECT" ? "onchange" : "oninput"] = () => {
    f[x.dataset.k] = x.type === "checkbox" ? x.checked : x.type === "number" ? Math.max(1, Math.min(50, Number(x.value) || 1)) : x.value; changed();
    if (x.tagName === "SELECT" || x.type === "checkbox") drawPrint(b); else { const n = $(".pform > div:last-child", box); if (n) n.innerHTML = s.p ? `<div class="okbox">✓ Отправлено на печать — <b>но после этого ты изменил(а) настройки. Нажми «Печать» ещё раз.</b></div>` : `<div class="warnbox">Ещё не напечатано</div>`; }
  });
  $("[data-print]", box).onclick = () => { if (!f.printer) return toast("Выбери принтер."); s.p = { ...f }; changed(); drawPrint(b); toast("Документ отправлен на печать 🖨"); };
}

// =====================================================================
//  Станция 4: чат и почта
// =====================================================================
function rChat(b) {
  const s = (A.chat[b.id] ||= {});
  later(() => $$(`#b_${b.id} input[data-d]`).forEach((c) => c.onchange = () => { const d = (s[c.dataset.d] ||= {});
    if (c.checked) d[c.value] = true; else delete d[c.value]; c.closest(".opt").classList.toggle("on", c.checked); changed(); }));
  return `<p class="hint">${esc(b.hint)}</p><div class="chats">${shuf(b.dialogs, RID + b.id).map((d) => { const ch = s[d.id] || {}, ord = shuf(d.opts.map((_, i) => i), RID + b.id + d.id);
    return `<div class="chatc"><div class="chh"><span class="av">${esc(d.who[0])}</span><div><b>${esc(d.who)}</b><div style="font-size:12px;opacity:.85">${esc(d.sub)}</div></div></div>
      <div class="chb">${d.msgs.map((m) => `<div class="bub">${esc(m)}</div>`).join("")}</div>
      <div class="cho"><div style="font-weight:800;font-size:14px;margin-bottom:6px">Что ты сделаешь? (отметь все правильные)</div>${ord.map((i) => `<label class="opt ${ch[i] ? "on" : ""}"><input type="checkbox" data-d="${d.id}" value="${i}" ${ch[i] ? "checked" : ""}><span>${esc(d.opts[i])}</span></label>`).join("")}</div></div>`; }).join("")}</div>`;
}
function rInbox(b) {
  const s = (A.inbox[b.id] ||= {}), open = (UI.inb[b.id] ||= {});
  const draw = () => { const box = $(`#ib_${b.id}`); if (!box) return;
    box.innerHTML = shuf(b.letters, RID + b.id).map((l) => `<div class="mail ${open[l.id] ? "open" : ""}"><div class="mrow">
      <label class="ph"><input type="checkbox" data-ph="${l.id}" ${s[l.id] ? "checked" : ""}> фишинг</label>
      <button type="button" class="mbtn" data-op="${l.id}"><b>${esc(l.from)}</b> <span class="addr">&lt;${esc(l.addr)}&gt;</span> — ${esc(l.subj)}</button></div>
      ${open[l.id] ? `<div class="mtext">${esc(l.text)}</div>` : ""}</div>`).join("");
    $$("[data-op]", box).forEach((x) => x.onclick = () => { open[x.dataset.op] = !open[x.dataset.op]; draw(); });
    $$("[data-ph]", box).forEach((c) => c.onchange = () => { if (c.checked) s[c.dataset.ph] = true; else delete s[c.dataset.ph]; changed(); });
  };
  later(draw);
  return `<p class="hint">${esc(b.hint)}</p><div class="inbox" id="ib_${b.id}"></div>`;
}

// =====================================================================
//  Станция 5: итоговая миссия
// =====================================================================
function rMission(b) { A.mis ||= {}; A.mis.mail ||= {}; later(() => drawMission(b)); return `<div id="ms_${b.id}"></div>`; }
function drawMission(b) {
  const box = $(`#ms_${b.id}`), m = A.mis, ml = m.mail; if (!box) return;
  const path = m.saved ? `${m.folder}/${m.name}.${String(m.fmt).toLowerCase()}` : "";
  const gal = shuf(b.gallery, RID + b.id);
  box.innerHTML = `<div class="warnbox" style="font-size:15px;margin-bottom:12px"><b>Задание:</b> ${esc(b.task)}<br>
      1) Найди в TechFind картинку: <b>${esc(b.want)}</b>. 2) Сохрани её в папку <b>«${esc(b.save.folder)}»</b> с именем <b>«${esc(b.save.name)}»</b> в формате <b>${esc(b.save.fmt)}</b>.
      3) Отправь письмо на адрес <b>${esc(b.mail.to)}</b> с темой <b>«${esc(b.mail.subj)}»</b>: поздоровайся, напиши, что прикрепил(а) картинку, и прикрепи сохранённый файл.</div>
    <div class="ms"><h4>Шаг 1. Найди и сохрани картинку</h4>
      <div class="sbar"><span class="tf">Tech<b>Find</b> · Картинки</span><input type="text" data-mq value="${esc(m.q || "")}" maxlength="60" placeholder="Что ищем?" aria-label="Запрос картинок"><button type="button" class="btn small" data-mgo>🔍 Найти</button></div>
      ${m.go ? `<div class="gal" style="margin-top:10px">${gal.map((g) => `<div class="g ${m.saved && m.pick === g ? "in" : ""}"><canvas data-th="${g}"></canvas><button type="button" data-sv="${g}">💾 Сохранить как…</button></div>`).join("")}</div>` : ""}
      <div style="margin-top:8px">${m.saved ? `<div class="okbox">✓ Сохранено: <b>${esc(path)}</b></div>` : `<div class="muted">Картинка ещё не сохранена.</div>`}</div></div>
    <div class="ms"><h4>Шаг 2. Отправь письмо</h4>
      <div class="mailf"><label>Кому <input type="text" data-ml="to" value="${esc(ml.to || "")}" maxlength="60" placeholder="адрес@liceu.md"></label>
        <label>Тема <input type="text" data-ml="subj" value="${esc(ml.subj || "")}" maxlength="80"></label>
        <label style="align-items:flex-start">Текст <textarea data-ml="body" rows="4" maxlength="600">${esc(ml.body || "")}</textarea></label>
        <div class="btnrow" style="align-items:center"><button type="button" class="tb" data-att>📎 Прикрепить файл</button><span>${ml.att ? `Вложение: <b>${esc(ml.att)}</b>` : `<span class="muted">Вложений нет</span>`}</span>
          <button type="button" class="btn small" data-send style="margin-left:auto">➤ Отправить</button></div>
        <div>${ml.sent ? `<div class="okbox">✓ Письмо отправлено. Если ты что-то изменил(а) — нажми «Отправить» ещё раз.</div>` : ""}</div></div></div>`;
  $$("canvas[data-th]", box).forEach((cv) => thumb(cv, cv.dataset.th));
  const mq = $("[data-mq]", box);
  const go = () => { if (!mq.value.trim()) return toast("Напиши, что искать."); m.q = mq.value; m.go = 1; changed(); drawMission(b); };
  mq.oninput = () => { m.q = mq.value; changed(); }; mq.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
  $("[data-mgo]", box).onclick = go;
  $$("[data-sv]", box).forEach((x) => x.onclick = () => saveDialog(b, x.dataset.sv));
  $$("[data-ml]", box).forEach((x) => x.oninput = () => { ml[x.dataset.ml] = x.value; if (ml.sent) ml.sent = 0; changed(); });
  $("[data-att]", box).onclick = () => {
    const files = [...(path ? [path] : []), "Документы/доклад.docx", "Загрузки/игра.exe", "Изображения/фото_класса.jpg"];
    modal(`<h3>Прикрепить файл</h3><div class="selrows">${files.map((f) => `<button type="button" class="tb" data-f="${esc(f)}" style="text-align:left">📄 ${esc(f)}</button>`).join("")}</div>
      <div class="row" style="margin-top:10px"><button class="btn ghost" id="mN">Отмена</button></div>`);
    $$("#overlay [data-f]").forEach((y) => y.onclick = () => { ml.att = y.dataset.f; ml.sent = 0; closeModal(); changed(); drawMission(b); });
    $("#mN").onclick = closeModal;
  };
  $("[data-send]", box).onclick = () => { if (!String(ml.to || "").trim()) return toast("Укажи адрес получателя."); ml.sent = 1; changed(); drawMission(b); toast("Письмо отправлено ✉"); };
}
function saveDialog(b, scene) {
  const m = A.mis;
  modal(`<h3>Сохранить картинку как…</h3><label class="f">Папка<select id="sF" style="width:100%;margin:6px 0 10px;min-height:42px;border:2px solid #C7D2FE;border-radius:10px;padding:6px">
      ${b.folders.map((f) => `<option ${m.folder === f ? "selected" : ""}>${esc(f)}</option>`).join("")}</select></label>
    <label class="f">Имя файла<input type="text" id="sN" maxlength="40" value="${esc(m.name || "")}"></label>
    <div class="btnrow" style="margin:6px 0 12px">Тип файла: ${["JPG", "PNG", "GIF", "BMP"].map((f) => `<button type="button" class="tb ${m.fmt === f ? "on" : ""}" data-fm="${f}">${f}</button>`).join("")}</div>
    <div class="err" id="sE"></div><div class="row"><button class="btn" id="mY">Сохранить</button><button class="btn ghost" id="mN">Отмена</button></div>`);
  let fmt = m.fmt || "";
  $$("#overlay [data-fm]").forEach((x) => x.onclick = () => { fmt = x.dataset.fm; $$("#overlay [data-fm]").forEach((y) => y.classList.toggle("on", y === x)); });
  $("#mN").onclick = closeModal;
  $("#mY").onclick = () => { const name = $("#sN").value.trim().replace(/\.(jpe?g|png|gif|bmp)$/i, "");
    if (!name) return ($("#sE").textContent = "Напиши имя файла."); if (!fmt) return ($("#sE").textContent = "Выбери тип файла.");
    if (/[\\/:*?"<>|]/.test(name)) return ($("#sE").textContent = "В имени нельзя использовать \\ / : * ? \" < > |");
    Object.assign(m, { pick: scene, folder: $("#sF").value, name, fmt, saved: 1 }); if (m.mail) m.mail.sent = 0;
    closeModal(); changed(); drawMission(b); toast("Картинка сохранена"); };
}

// =====================================================================
//  Мастерская: макет мессенджера (бонус)
// =====================================================================
const THEMES = [["#2563EB", "синий"], ["#16A34A", "зелёный"], ["#7C3AED", "фиолетовый"], ["#EA580C", "оранжевый"], ["#DB2777", "розовый"], ["#0F172A", "тёмный"]];
function rBonus(v) {
  later(() => drawBonus(v));
  return `<div class="card shead" style="--c:${TEST.bonus.color}"><div class="k">★</div><div style="flex:1"><div class="muted" style="font-weight:800">Все 5 станций пройдены!</div>
      <h2>Мастерская: «${esc(v.bonus.theme)}»</h2><div class="muted">Придумай свой мессенджер для класса: название, цвет, контакты и 3 правила безопасного общения. До +${TEST.bonusMax} бонусных баллов. Работай до конца урока.</div></div></div>
    <section class="card blk" style="--c:${TEST.bonus.color}"><div id="msgb"></div></section>
    <div class="bottom"><div class="info">Мастерская · <span class="saved" id="savedState"></span> · <span id="subInfo"></span></div><button class="btn" id="submit">Сдать работу</button></div>`;
}
function phoneInner(m) {
  const col = m.color || "#94A3B8";
  return `<div class="ph-top" style="background:${col}">${esc(m.name || "Мой мессенджер")}</div>
    ${[0, 1, 2].map((i) => `<div class="ph-c"><span class="av" style="background:${col}">${esc((m.contacts[i] || "?")[0])}</span><div><b>${esc(m.contacts[i] || "Контакт " + (i + 1))}</b><div class="muted" style="font-size:12px">Привет! 👋</div></div></div>`).join("")}
    <div class="ph-rules" style="border-color:${col}"><b>Правила чата</b>${[0, 1, 2].map((i) => `<div>${i + 1}. ${esc(m.rules[i] || "…")}</div>`).join("")}</div>`;
}
function drawBonus(v) {
  const box = $("#msgb"); if (!box) return;
  const m = (A.msg ||= {}); m.contacts ||= ["", "", ""]; m.rules ||= ["", "", ""];
  const col = m.color || "#94A3B8", bs = bonusScore(m);
  box.innerHTML = `<div class="row" style="align-items:flex-start">
    <div style="flex:1 1 440px;min-width:0;display:flex;flex-direction:column;gap:10px">
      <div class="ed-panel"><div class="ttl">1. Название мессенджера</div><input type="text" data-m="name" value="${esc(m.name || "")}" maxlength="24" placeholder="Например: КлассЧат 6"></div>
      <div class="ed-panel"><div class="ttl">2. Цвет оформления</div><div class="btnrow">${THEMES.map(([c, n]) => `<button type="button" class="tb ${m.color === c ? "on" : ""}" data-c="${c}"><span style="display:inline-block;width:16px;height:16px;border-radius:50%;background:${c};vertical-align:-3px"></span> ${n}</button>`).join("")}</div></div>
      <div class="ed-panel"><div class="ttl">3. Три контакта (имена или группы)</div>${[0, 1, 2].map((i) => `<input type="text" data-ct="${i}" value="${esc(m.contacts[i] || "")}" maxlength="24" placeholder="Контакт ${i + 1}">`).join("")}</div>
      <div class="ed-panel"><div class="ttl">4. Три правила безопасного чата</div>${[0, 1, 2].map((i) => `<input type="text" data-rl="${i}" value="${esc(m.rules[i] || "")}" maxlength="80" placeholder="Правило ${i + 1}">`).join("")}</div>
      <div class="btnrow" style="align-items:center"><button type="button" class="btn small" data-msave>💾 Сохранить проект</button><span>${m.saved ? `<span class="okbox" style="padding:4px 10px">✓ Сохранено</span>` : `<span class="muted">не сохранено</span>`}</span>
        <span class="muted" style="margin-left:auto">Сейчас: <b>${bs.total} из ${TEST.bonusMax}</b> бонусных баллов</span></div></div>
    <div class="phone">${phoneInner(m)}</div></div>`;
  const upd = (fn, redraw) => { const was = m.saved; fn(); m.saved = 0; changed(); if (redraw || was) drawBonus(v); else { const p = $(".phone", box); if (p) p.innerHTML = phoneInner(m); } };
  $("[data-m]", box).oninput = (e) => upd(() => { m.name = e.target.value; }, false);
  $$("[data-ct]", box).forEach((x) => x.oninput = () => upd(() => { m.contacts[Number(x.dataset.ct)] = x.value; }, false));
  $$("[data-rl]", box).forEach((x) => x.oninput = () => upd(() => { m.rules[Number(x.dataset.rl)] = x.value; }, false));
  $$("[data-c]", box).forEach((x) => x.onclick = () => upd(() => { m.color = x.dataset.c; }, true));
  $("[data-msave]", box).onclick = () => { if (!String(m.name || "").trim()) return toast("Сначала придумай название."); m.saved = 1; changed(); drawBonus(v); toast("Проект сохранён"); };
  $("#submit").onclick = async () => {
    if (!canSubmit()) return toast(`Сдать работу можно после ${EARLY_SUBMIT_MIN}-й минуты. Пока улучшай свой мессенджер!`);
    if (await confirmBox("Сдать работу?", "После сдачи изменить ничего будет нельзя.", "Да, сдать", "Ещё поработаю")) finish("manual");
  };
  subInfo();
}

function canSubmit() { return Date.now() - S.startedAt >= EARLY_SUBMIT_MIN * MIN || S.deadline - Date.now() < 3 * MIN; }
function subInfo() { const el = $("#subInfo"); if (!el) return; const b = $("#submit");
  if (canSubmit()) { el.textContent = "Можно сдавать работу"; b.disabled = false; }
  else { const m = Math.ceil((S.startedAt + EARLY_SUBMIT_MIN * MIN - Date.now()) / MIN); el.textContent = `Сдать можно через ${m} мин — улучшай свой проект`; b.disabled = true; } }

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
  clearInterval(timerId); clearTimeout(saveTimer); clearTimeout(blurTimer); clearInterval(hbTimer);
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
    <div class="row" style="justify-content:center;margin-top:14px">${PREVIEW ? `<button class="btn" onclick="location.reload()">Начать заново</button>` : `<button class="btn orange" data-tl-switch style="font-size:20px">🚪 Выйти из аккаунта</button>`}</div>
    <p class="muted" style="font-size:14px;margin-top:12px">Нажми «Выйти», чтобы следующий ученик мог войти по своему коду.</p></div>`;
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
      if (r.variant && r.variant !== S.variant) { S.variant = r.variant; A = normA(r.answers); UI.fs = {}; UI.inb = {}; UI.find = {};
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
  if (findKey(e)) { e.preventDefault(); e.stopPropagation(); return; }
  const devtools = k === "f12" || (ctrl && e.shiftKey && ["i", "j", "c", "k"].includes(k)) || (ctrl && k === "u");
  const blocked = ctrl && ["c", "v", "x", "s", "p", "f", "g", "h", "o", "n", "t", "r", "w"].includes(k) || k === "f5";
  if (devtools || blocked) { e.preventDefault(); e.stopPropagation(); if (devtools) logViolation("попытка открыть инструменты разработчика"); }
}, true);
document.addEventListener("keyup", (e) => { if (active && e.key === "PrintScreen") logViolation("снимок экрана (PrintScreen)"); });
// «Выйти из аккаунта» после сдачи: guard.js перехватывает [data-tl-switch]; на всякий случай чистим кэш ученика
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-tl-switch]")) { try { signOutStudent(); } catch (er) {} } }, true);

