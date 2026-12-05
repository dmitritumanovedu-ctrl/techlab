// =====================================================================
//  Урок по пульту учителя · страница ученика (содержание — в lesson.js).
//  Экран ученика идёт за пультом учителя: Слушай → Пиши и рисуй → Делай.
//  Вход по коду TechLab (фамилия и класс подставляются сами).
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, update, get, onValue, serverTimestamp } from "../../../engine/rtdb.js?v=1";
import { firebaseConfig } from "../../../firebase-config.js";
import { getSession } from "../../../engine/people.js";
import { LESSON, MODES, STAGES, TASKS, BONUS, PARTS, MAX, FRAMES, frameStep, firstFrameOf,
  slideHtml, SVG, esc, scoreTask, complete, itemOk, slotOk, partScores, taskMax, deskState, formVal, formOk, goalText } from "./lesson.js?v=1";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $("#app");
const ME = getSession();
const PREVIEW = !ME;
const db = PREVIEW ? null : getDatabase(initializeApp(firebaseConfig));
const P = `results/${LESSON.id}`;

let RID = null, REC = null;           // запись ученика в базе
let SET = {};                          // settings/<id>: { open, live }
let myF = 0;                           // свой кадр в «свободном режиме»
let shownKey = "";                     // что сейчас нарисовано
let saveT = null, pending = {};

// ---------- мелочи ----------
function rng(seed) { let h = 2166136261 >>> 0; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuf(a, seed) { const r = rng(seed), x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
function toast(t, ms = 2600) { document.querySelectorAll(".toast").forEach((x) => x.remove()); const d = document.createElement("div"); d.className = "toast"; d.setAttribute("role", "status"); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), ms); }
async function sha(s) {
  try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(LESSON.salt + ":" + s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 24); }
  catch (e) { let h = 0; for (const c of s) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h.toString(16); }
}
const clean = (x) => JSON.parse(JSON.stringify(x ?? null));
const A = () => (REC.ans = REC.ans || {});
const CHK = () => (REC.chk = REC.chk || {});
const reveal = () => LESSON.instant || !!SET.live?.done || REC?.status === "submitted";

// запись в базу (черновики — пачкой раз в 1,2 с)
function save(obj, now = false) {
  if (PREVIEW) return;
  Object.assign(pending, obj);
  clearTimeout(saveT);
  const go = () => { const o = pending; pending = {}; if (!Object.keys(o).length) return;
    update(ref(db, `${P}/${RID}`), { ...clean(o), updatedAt: serverTimestamp() }).catch((e) => console.warn(e)); };
  if (now) go(); else saveT = setTimeout(go, 1200);
}
window.addEventListener("pagehide", () => { clearTimeout(saveT); if (Object.keys(pending).length) save({}, true); });

// =====================================================================
//  Вход
// =====================================================================
init();
async function init() {
  if (PREVIEW) { REC = { ans: {}, chk: {}, ready: {} }; SET = { open: true, live: { f: 0 } }; return render(); }
  $("#who").innerHTML = `<b>${esc(ME.name)}</b><br>${esc(ME.cls || "")}`;
  if (!new RegExp("^" + LESSON.grade + "\\D").test(String(ME.cls || ""))) {
    app.innerHTML = `<main><div class="card center"><h2>Этот урок — для ${LESSON.grade} класса</h2><p>Ты вошёл(вошла) как <b>${esc(ME.name)}</b>, ${esc(ME.cls)}.</p>
      <p class="muted">Если это ошибка, позови учителя.</p><button class="btn ghost" data-tl-switch>Выйти из аккаунта</button></div></main>`;
    return;
  }
  RID = "u" + (await sha(ME.code));
  try { REC = (await get(ref(db, `${P}/${RID}`))).val(); } catch (e) { console.warn(e); }
  myF = Number(REC?.fr) || 0;
  onValue(ref(db, `settings/${LESSON.id}`), (s) => { SET = s.val() || {}; tick(); });
  setInterval(heartbeat, 20000);
  document.addEventListener("visibilitychange", heartbeat);
}
function heartbeat() { if (REC && RID && REC.status !== "submitted") save({ hb: Date.now(), away: document.hidden }, true); }

const liveMine = () => { const L = SET.live; return !!(SET.open && L && L.cls === ME.cls); };

async function tick() {
  const L = SET.live;
  // урок завершён учителем → сдаём и показываем итог
  if (REC && L && L.cls === ME.cls && L.done && L.run === REC.run) { await finish(); return showDone(); }
  if (REC?.status === "submitted" && !(liveMine() && !L.done && L.run !== REC.run)) return showDone();
  if (!liveMine() || L.done) return showWait();
  if (!REC || REC.status === "submitted") await join();
  render();
}
async function join() {
  const base = REC || { name: ME.name, cls: ME.cls, startedAt: Date.now(), ans: {}, chk: {}, ready: {}, score: {} };
  REC = { ...base, name: ME.name, cls: ME.cls, status: "in_progress", run: SET.live.run, hb: Date.now() };
  try { await set(ref(db, `${P}/${RID}`), { ...clean(REC), updatedAt: serverTimestamp() }); } catch (e) { console.warn(e); }
}
function showWait() {
  shownKey = "wait"; setMode(null);
  app.innerHTML = `<main><div class="card center"><div style="font-size:72px" aria-hidden="true">${LESSON.icon}</div><h2>Ждём учителя</h2>
    <p>Урок «${esc(LESSON.title)}» начнётся, когда учитель включит его на своём пульте. Экран откроется сам — ничего нажимать не нужно.</p>
    <p class="muted">Приготовь тетрадь и ручку. Если ждёшь долго — подними руку.</p></div></main>`;
}

// =====================================================================
//  Кадр: что показывать сейчас
// =====================================================================
function curF() {
  if (PREVIEW) return myF;
  const L = SET.live || {};
  return Math.min(FRAMES.length - 1, L.free ? Math.max(myF, L.f || 0) : (L.f || 0));
}
function render() {
  const f = curF(), fr = FRAMES[f];
  $("#hold").classList.toggle("hidden", !(SET.live?.hold && !PREVIEW));
  const key = `${f}|${reveal()}|${!!SET.live?.free}`;
  if (key === shownKey) return;
  shownKey = key;
  if (!PREVIEW && Number(REC.fr) !== f) { REC.fr = f; save({ fr: f, frk: fr.key }); }
  setMode(fr);
  if (fr.mode === "listen") renderListen(fr);
  else if (fr.mode === "write") renderWrite(fr);
  else renderDo(fr);
  if (PREVIEW || SET.live?.free) navBar(f);
  window.scrollTo(0, 0);
}
function setMode(fr) {
  const m = $("#mode"), st = $("#stages");
  document.body.className = fr ? "m-" + fr.mode : "";
  if (!fr) { m.classList.add("hidden"); st.innerHTML = ""; $("#ttl").textContent = `${LESSON.icon} ${LESSON.brand}`; return; }
  const S = STAGES[fr.si], M = MODES[fr.mode];
  $("#ttl").textContent = `${LESSON.brand} · Этап ${S.n} · ${S.title}`;
  m.classList.remove("hidden"); m.textContent = `${M.icon} ${M.long.toUpperCase()}`; m.style.background = M.soft;
  st.innerHTML = STAGES.map((x, i) => `<i class="${i < fr.si ? "done" : i === fr.si ? "on" : ""}"></i>`).join("");
}
function navBar(f) {
  const d = document.createElement("div"); d.className = "pvbar";
  d.innerHTML = `${PREVIEW ? "👁 Просмотр учителя — в базу ничего не пишется." : "🔓 Свободный режим: переходи сам(а)."}
    <button class="btn ghost" id="nvB" ${f <= (PREVIEW ? 0 : SET.live?.f || 0) ? "disabled" : ""}>◀ Назад</button>
    <button class="btn" id="nvN" ${f >= FRAMES.length - 1 ? "disabled" : ""}>Дальше ▶</button>
    ${PREVIEW ? `<select id="nvS" aria-label="Перейти к шагу">${FRAMES.map((x, i) => `<option value="${i}" ${i === f ? "selected" : ""}>Этап ${STAGES[x.si].n} · ${MODES[x.mode].name}${x.mode === "listen" ? " · слайд " + (x.slide + 1) : ""}</option>`).join("")}</select>` : ""}`;
  app.appendChild(d);
  const go = (n) => { myF = Math.max(0, Math.min(FRAMES.length - 1, n)); render(); };
  $("#nvB").onclick = () => go(f - 1); $("#nvN").onclick = () => go(f + 1);
  if ($("#nvS")) $("#nvS").onchange = (e) => go(Number(e.target.value));
}

// ---------- Слушай ----------
function renderListen(fr) {
  const sl = STAGES[fr.si].listen.slides[fr.slide];
  app.innerHTML = `<div class="listen-wrap"><div class="stage-box" id="sb"><div class="scale">${slideHtml(sl, { hyp: REC.hyp || "" })}</div></div>
    <div class="listen-note"><span class="dot" aria-hidden="true"></span>Смотри на доску и слушай учителя. Задания откроются, когда учитель нажмёт «Дальше».</div></div>`;
  fit();
}
function fit() { $$(".stage-box").forEach((b) => { const s = b.querySelector(".scale"); if (s) s.style.transform = `scale(${b.clientWidth / 1280})`; }); }
window.addEventListener("resize", fit);

// ---------- Пиши и рисуй ----------
function renderWrite(fr) {
  const S = STAGES[fr.si], W = S.write, nbk = "nb_" + S.key;
  const marks = A()[nbk] || [];
  const ready = !!REC.ready?.[S.key];
  app.innerHTML = `<main><div class="write-grid">
    <section class="nb" aria-label="Что записать в тетрадь">
      <div class="h">✍ Перепиши в тетрадь</div>
      ${W.nb.map((l) => `<div class="copy">${l}</div>`).join("")}
      ${W.input ? `<label class="inp" for="inp">${esc(W.input.label)}</label><textarea id="inp" maxlength="300" placeholder="${esc(W.input.ph)}">${esc(REC[W.input.key] || "")}</textarea>` : ""}
      ${W.draw ? `<div class="h">🎨 Нарисуй</div><div class="draw"><div>${esc(W.draw.t)}</div>${SVG[W.draw.svg] || ""}</div>` : ""}
    </section>
    <aside class="side">
      <div class="card" style="padding:14px 16px">
        <div style="font-weight:900;font-size:17px;margin-bottom:4px">Мой чек-лист</div>
        ${W.checks.map((c, i) => `<label class="chk"><input type="checkbox" data-i="${i}" ${marks[i] ? "checked" : ""}>${esc(c)}</label>`).join("")}
        <button class="btn green" id="rdy" style="width:100%;margin-top:8px" ${ready ? "disabled" : ""}>${ready ? "✓ Учитель видит: ты готов(а)" : "✋ Я готов(а)"}</button>
        <div class="muted" style="font-size:13px;margin-top:6px">Учитель на пульте видит, кто уже записал.</div>
      </div>
      ${W.extra ? `<div class="tip"><b>Успел(а) раньше?</b><br>${esc(W.extra.replace(/^Успел\(а\) раньше\?\s*/, ""))}</div>` : ""}
      <div class="plan-min">⏱ на этот шаг ≈ ${W.min} мин</div>
    </aside></div></main>`;
  $$(".chk input").forEach((c) => c.onchange = () => { const m = [...(A()[nbk] || [])]; m[c.dataset.i] = c.checked; A()[nbk] = m.map(Boolean); save({ [`ans/${nbk}`]: A()[nbk] }); });
  const inp = $("#inp");
  if (inp) inp.oninput = () => { REC[W.input.key] = inp.value.slice(0, 300); save({ [W.input.key]: REC[W.input.key] }); };
  $("#rdy").onclick = () => {
    if (inp && W.input && !inp.value.trim()) { toast("Сначала напиши свою гипотезу 🙂"); inp.focus(); return; }
    REC.ready = { ...(REC.ready || {}), [S.key]: Date.now() };
    save({ [`ready/${S.key}`]: Date.now(), ...(inp ? { [W.input.key]: inp.value.slice(0, 300) } : {}) }, true);
    const b = $("#rdy"); b.disabled = true; b.textContent = "✓ Учитель видит: ты готов(а)";
  };
}

// ---------- Делай ----------
function renderDo(fr) {
  const S = STAGES[fr.si], D = S.do;
  const mine = D.tasks.map((id) => TASKS[id]);
  let left = [];
  if (D.finale) for (const st of STAGES.slice(0, fr.si)) for (const id of st.do.tasks) if (!CHK()[id]) left.push(TASKS[id]);
  app.innerHTML = `<main>
    <div id="tasks">${mine.map(taskCard).join("")}</div>
    ${left.length ? `<div class="sec-h">⏪ Не успел(а) раньше — доделай</div>${left.map(taskCard).join("")}` : ""}
    <div id="after"></div>
    <p class="muted" style="text-align:center;font-size:14px">⏱ на задания ≈ ${D.min} мин · ответы сохраняются сами</p></main>`;
  [...mine, ...left].forEach(bindTask);
  after(fr);
}
function after(fr) {
  const box = $("#after"); if (!box) return;
  const D = STAGES[fr.si].do;
  const all = D.tasks.every((id) => CHK()[id] || TASKS[id].type === "mood" && complete(TASKS[id], A()[id]));
  if (!all) { box.innerHTML = ""; return; }
  const bonusOpen = BONUS;
  box.innerHTML = `<div class="wait-next">🎉 Задания этапа готовы! ${D.finale ? "Жди: учитель завершит урок и покажет итог." : "Жди — учитель скоро продолжит."} А пока — бонус:</div>
    ${bonusOpen.map(taskCard).join("")}`;
  bonusOpen.forEach(bindTask);
}

function itemsOf(t) { return t.type === "pick" ? shuf(t.items, (ME?.code || "pv") + t.id) : []; }
function taskCard(t) {
  if (typeof t === "string") t = TASKS[t];
  const a = A()[t.id] || {}, done = !!CHK()[t.id], rv = done && reveal();
  const sc = done ? scoreTask(t, a) : null, mx = taskMax(t);
  let body = "";
  if (t.type === "pick") body = itemsOf(t).map((it) => {
    const opts = it.opts || t.opts, v = a[it.id], ok = itemOk(t, it, v);
    return `<div class="it" data-it="${it.id}"><div class="q"><span class="e" aria-hidden="true">${it.e}</span><span>${esc(it.t)}${rv ? `<span class="mark ${ok ? "ok" : "no"}">${ok ? "✓" : "✗"}</span>` : ""}</span></div>
      <div class="opts" role="group" aria-label="${esc(it.t)}">${opts.map((o, k) => {
        const cls = rv ? (k === it.a ? "right" : k === Number(v) && v !== undefined ? "wrong" : "") : Number(v) === k && v !== undefined && v !== null ? "sel" : "";
        return `<button type="button" class="opt ${cls}" data-k="${k}" aria-pressed="${Number(v) === k}" ${done ? "disabled" : ""}>${esc(o)}</button>`; }).join("")}</div></div>`;
  }).join("");
  if (t.type === "blanks") { let i = 0;
    body = `<div class="blanks">${esc(t.text).replace(/\{(\d)\}/g, (_, n) => { const sl = t.slots[n], v = a["s" + n] || "", ok = slotOk(sl, v);
      return `<input type="text" data-s="${n}" maxlength="30" aria-label="Пропуск ${Number(n) + 1}" value="${esc(v)}" class="${rv ? (ok ? "ok" : "no") : ""}" ${done ? "disabled" : ""}>${rv && !ok ? ` <b style="color:var(--green)">(${esc(sl.show)})</b>` : ""}`; })}</div>`; }
  if (t.type === "free") body = `<div class="free">${[...Array(t.rows).keys()].map((i) => { const r = a["r" + i] || {};
    return `<div class="fr"><b>${i + 1})</b><input type="text" data-r="${i}" maxlength="60" placeholder="${esc(t.ph || "")}" aria-label="${esc(t.rowLabel || "Ответ")} ${i + 1}" value="${esc(r.t || "")}" ${done ? "disabled" : ""}>
      <select data-ty="${i}" aria-label="${esc(t.tyLabel || "Вид")} ${i + 1}" ${done ? "disabled" : ""}><option value="">— ${esc(t.tyName || "вид")} —</option>${t.types.map((x, k) => `<option value="${k}" ${String(r.ty) === String(k) ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></div>`; }).join("")}</div>`;
  if (t.type === "form") body = formHtml(t, a, done, rv);
  if (t.type === "desk") body = deskHtml(t, a, done, rv);
  if (t.type === "mood") body = `<div class="opts">${t.opts.map((o, k) => `<button type="button" class="opt ${String(a.v) === String(k) ? "sel" : ""}" data-k="${k}" aria-pressed="${String(a.v) === String(k)}">${esc(o)}</button>`).join("")}</div>`;
  const foot = t.type === "mood" ? `<div class="task-foot muted" style="font-size:14px">Это не оценка — так учитель узнает, кому помочь.</div>`
    : `<div class="task-foot">${done ? `<span class="res">${rv ? `✓ Проверено: ${sc} из ${mx}` : "✓ Ответ принят — разбор после урока"}</span>`
      : `<button class="btn" data-check="${t.id}" ${complete(t, a) ? "" : "disabled"}>Проверить ✓</button><span class="muted" style="font-size:14px">Одна попытка — проверь всё перед нажатием.</span>`}</div>`;
  return `<section class="task ${done ? "checked" : ""}" id="T_${t.id}" aria-labelledby="H_${t.id}">
    <h2 id="H_${t.id}">${esc(t.title)}${mx ? `<span class="pts">${mx} ${mx < 5 ? "балла" : "баллов"}</span>` : ""}</h2>${t.hint ? `<p class="hint">${esc(t.hint)}</p>` : ""}${body}${foot}</section>`;
}
function bindTask(t) {
  if (typeof t === "string") t = TASKS[t];
  const card = $("#T_" + t.id); if (!card) return;
  const a = () => (A()[t.id] = A()[t.id] || {});
  const btn = () => card.querySelector("[data-check]");
  const changed = () => { save({ [`ans/${t.id}`]: a() }); const b = btn(); if (b) b.disabled = !complete(t, a()); };
  if (CHK()[t.id] && t.type !== "mood") return;
  if (t.type === "pick") card.querySelectorAll(".it").forEach((row) => row.querySelectorAll(".opt").forEach((o) => o.onclick = () => {
    a()[row.dataset.it] = Number(o.dataset.k);
    row.querySelectorAll(".opt").forEach((x) => { const on = x === o; x.classList.toggle("sel", on); x.setAttribute("aria-pressed", on); });
    changed(); }));
  if (t.type === "blanks") card.querySelectorAll("input[data-s]").forEach((i) => i.oninput = () => { a()["s" + i.dataset.s] = i.value.slice(0, 30); changed(); });
  if (t.type === "free") {
    card.querySelectorAll("input[data-r]").forEach((i) => i.oninput = () => { const k = "r" + i.dataset.r; a()[k] = { ...(a()[k] || {}), t: i.value.slice(0, 60) }; changed(); });
    card.querySelectorAll("select[data-ty]").forEach((s) => s.onchange = () => { const k = "r" + s.dataset.ty; a()[k] = { ...(a()[k] || {}), ty: s.value }; changed(); });
  }
  if (t.type === "form") bindForm(t, card, a, changed);
  if (t.type === "desk") bindDesk(t, card, a, changed);
  if (t.type === "mood") card.querySelectorAll(".opt").forEach((o) => o.onclick = () => {
    a().v = Number(o.dataset.k); CHK()[t.id] = true; REC.mood = t.opts[a().v];
    card.querySelectorAll(".opt").forEach((x) => { const on = x === o; x.classList.toggle("sel", on); x.setAttribute("aria-pressed", on); });
    save({ [`ans/${t.id}`]: a(), [`chk/${t.id}`]: true, mood: REC.mood }, true);
    toast("Спасибо! Учитель увидит твою самооценку."); refreshAfter(); });
  const b = btn();
  if (b) b.onclick = () => {
    if (!complete(t, a())) return;
    CHK()[t.id] = true;
    REC.score = partScores(REC);
    save({ [`ans/${t.id}`]: a(), [`chk/${t.id}`]: true, score: REC.score }, true);
    card.outerHTML = taskCard(t);
    const sc = scoreTask(t, a()), mx = taskMax(t);
    toast(!reveal() ? "Ответ принят ✓" : sc === mx ? "Отлично! Всё верно 🎉" : `Верно ${sc} из ${mx}. Посмотри, где ошибка.`);
    refreshAfter();
  };
}
// ---------------------------------------------------------------------
//  Диалоговое окно с элементами управления (тип form)
// ---------------------------------------------------------------------
function formHtml(t, a, done, rv) {
  const dis = done ? "disabled" : "";
  const fields = t.fields.map((f) => {
    const v = formVal(f, a), ok = formOk(f, a);
    const mk = rv ? `<span class="mark ${ok ? "ok" : "no"}">${ok ? "✓" : "✗ нужно: " + esc(goalText(f))}</span>` : "";
    const nm = `${t.id}_${f.id}`;
    if (f.kind === "select") return `<label class="fl"><span class="fl-l">${esc(f.label)}</span><select data-f="${f.id}" ${dis}>${f.opts.map((o, k) => `<option value="${k}" ${Number(v) === k ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>${mk}</label>`;
    if (f.kind === "number") return `<label class="fl"><span class="fl-l">${esc(f.label)}</span><input type="number" data-f="${f.id}" min="${f.min}" max="${f.max}" value="${esc(v)}" ${dis}>${mk}</label>`;
    if (f.kind === "radio") return `<fieldset class="fl"><legend class="fl-l">${esc(f.label)}</legend><div class="fl-r">${f.opts.map((o, k) => `<label class="rd"><input type="radio" name="${nm}" data-f="${f.id}" value="${k}" ${Number(v) === k ? "checked" : ""} ${dis}> ${esc(o)}</label>`).join("")}</div>${mk}</fieldset>`;
    if (f.kind === "check") return `<label class="fl ck"><input type="checkbox" data-f="${f.id}" ${v ? "checked" : ""} ${dis}><span>${esc(f.label)}</span>${mk}</label>`;
    if (f.kind === "range") return `<label class="fl"><span class="fl-l">${esc(f.label)}: <b data-rv="${f.id}">${esc(f.names ? f.names[v - f.min] : v)}</b></span><input type="range" data-f="${f.id}" min="${f.min}" max="${f.max}" step="1" value="${esc(v)}" ${dis}>${mk}</label>`;
    return "";
  }).join("");
  return `<div class="brief">📋 <b>Задание:</b> ${esc(t.brief)}</div>
    <div class="dlg" role="group" aria-label="${esc(t.dtitle)}"><div class="dlg-t"><span>${t.dicon || "🪟"} ${esc(t.dtitle)}</span><span class="x" aria-hidden="true">✕</span></div>
    <div class="dlg-b">${fields}</div><div class="dlg-f"><span class="fake-btn main">${esc(t.okText || "ОК")}</span><span class="fake-btn">Отмена</span></div></div>`;
}
function bindForm(t, card, a, changed) {
  card.querySelectorAll("[data-f]").forEach((el) => {
    const f = t.fields.find((x) => x.id === el.dataset.f);
    const h = () => {
      if (f.kind === "check") a()[f.id] = el.checked;
      else if (f.kind === "radio") { if (el.checked) a()[f.id] = Number(el.value); }
      else if (f.kind === "number") a()[f.id] = Math.max(f.min, Math.min(f.max, Math.round(Number(el.value) || f.min)));
      else a()[f.id] = Number(el.value);
      const lb = card.querySelector(`[data-rv="${f.id}"]`); if (lb) lb.textContent = f.names ? f.names[a()[f.id] - f.min] : a()[f.id];
      changed();
    };
    el.addEventListener("change", h); if (f.kind === "range") el.addEventListener("input", h);
  });
}

// ---------------------------------------------------------------------
//  Симулятор рабочего стола (тип desk): окна можно свернуть, развернуть, двигать, растягивать, закрыть
// ---------------------------------------------------------------------
function deskGoals(t, s, rv, done) {
  return `<ol class="goals">${t.goals.map((g, i) => { const ok = g.ok(s, t);
    return `<li class="${ok ? "ok" : ""}" data-g="${i}"><span class="gm" aria-hidden="true">${ok ? "✅" : rv && done ? "❌" : "⬜"}</span>${esc(g.t)}</li>`; }).join("")}</ol>`;
}
function winRect(t, w) { return w.st === "max" ? { x: 0, y: 0, w: t.W, h: t.H - 40 } : { x: w.x, y: w.y, w: w.w, h: w.h }; }
function deskInner(t, s, done) {
  const wins = s.order.map((id) => s.win[id]).filter((w) => w.st !== "closed" && w.st !== "min");
  return `<div class="dsk-icons" aria-hidden="true">${(t.icons || []).map((x) => `<div><span>${x.e}</span>${esc(x.t)}</div>`).join("")}</div>
    ${wins.map((w) => { const r = winRect(t, w), act = s.act === w.id;
      return `<div class="win ${act ? "act" : ""} ${w.st === "max" ? "max" : ""}" data-w="${w.id}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px">
        <div class="win-t" data-drag="${w.id}"><span class="win-n">${w.e} ${esc(w.t)}</span>
          <span class="win-b">${done ? "" : `<button type="button" data-act="min" aria-label="Свернуть ${esc(w.t)}" title="Свернуть">─</button><button type="button" data-act="max" aria-label="${w.st === "max" ? "Восстановить" : "Развернуть"} ${esc(w.t)}" title="${w.st === "max" ? "Восстановить" : "Развернуть"}">${w.st === "max" ? "❐" : "□"}</button><button type="button" data-act="close" class="cl" aria-label="Закрыть ${esc(w.t)}" title="Закрыть">✕</button>`}</span></div>
        <div class="win-c">${w.body || ""}</div>${w.st === "max" || done ? "" : `<div class="rz" data-rz="${w.id}" title="Потяни, чтобы изменить размер" aria-hidden="true"></div>`}</div>`; }).join("")}
    <div class="tbar"><span class="start" aria-hidden="true">⊞</span>${s.order.map((id) => s.win[id]).filter((w) => w.st !== "closed").map((w) =>
      `<button type="button" class="tb ${s.act === w.id && w.st !== "min" ? "on" : ""} ${w.st === "min" ? "mn" : ""}" data-tb="${w.id}" ${done ? "disabled" : ""} aria-label="${esc(w.t)} на панели задач">${w.e} ${esc(w.t)}</button>`).join("")}<span class="clk">10:12</span></div>`;
}
function deskHtml(t, a, done, rv) {
  const s = deskState(t, a);
  return `<div class="dsk-wrap"><div class="dsk-g"><b>Миссии (отмечаются сами):</b>${deskGoals(t, s, rv, done)}
      <p class="muted" style="font-size:13.5px;margin:6px 0 0">Подсказки: окно двигают, держа за строку заголовка. Размер меняют, потянув за правый нижний угол. Свёрнутое окно — на панели задач внизу.</p></div>
    ${done ? "" : `<div class="dsk-scroll"><div class="dsk" id="D_${t.id}" style="width:${t.W}px;height:${t.H}px">${deskInner(t, s, done)}</div></div>`}</div>`;
}
function bindDesk(t, card, a, changed) {
  const box = card.querySelector(".dsk"); if (!box) return;
  const st = () => deskState(t, a());
  const put = (s) => { a().win = {}; for (const [id, w] of Object.entries(s.win)) a().win[id] = { x: w.x, y: w.y, w: w.w, h: w.h, st: w.st, prev: w.prev || "normal" }; a().act = s.act; a().order = s.order; };
  const top = (s, id) => { s.order = [...s.order.filter((x) => x !== id), id]; s.act = id; };
  const redraw = () => { const s = st(); box.innerHTML = deskInner(t, s, false); card.querySelector(".goals").outerHTML = deskGoals(t, s, false, false); changed(); };
  const nextAct = (s) => { const vis = s.order.filter((id) => !["min", "closed"].includes(s.win[id].st)); s.act = vis.at(-1) || null; };
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]"), tb = e.target.closest("[data-tb]");
    const s = st();
    if (b) { const id = b.closest("[data-w]").dataset.w, w = s.win[id];
      if (b.dataset.act === "min") { w.prev = w.st; w.st = "min"; nextAct(s); }
      if (b.dataset.act === "max") { w.st = w.st === "max" ? "normal" : "max"; top(s, id); }
      if (b.dataset.act === "close") { w.st = "closed"; nextAct(s); }
      put(s); redraw(); return; }
    if (tb) { const id = tb.dataset.tb, w = s.win[id];
      if (w.st === "min") { w.st = w.prev === "max" ? "max" : "normal"; top(s, id); }
      else if (s.act === id) { w.prev = w.st; w.st = "min"; nextAct(s); } else top(s, id);
      put(s); redraw(); }
  });
  box.addEventListener("dblclick", (e) => { const d = e.target.closest("[data-drag]"); if (!d || e.target.closest("button")) return;
    const s = st(), w = s.win[d.dataset.drag]; w.st = w.st === "max" ? "normal" : "max"; top(s, w.id); put(s); redraw(); });
  box.addEventListener("pointerdown", (e) => {
    const wEl = e.target.closest("[data-w]"); if (!wEl || e.target.closest("button")) return;
    const id = wEl.dataset.w, s = st(), w = s.win[id];
    if (s.act !== id) { top(s, id); put(s); box.querySelectorAll(".win").forEach((x) => x.classList.toggle("act", x === wEl)); box.appendChild(wEl); box.appendChild(box.querySelector(".tbar"));
      box.querySelectorAll(".tb").forEach((x) => x.classList.toggle("on", x.dataset.tb === id)); }
    const drag = e.target.closest("[data-drag]"), rz = e.target.closest("[data-rz]");
    if (w.st === "max" || (!drag && !rz)) { if (!drag && !rz) changed(); return; }
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY, r0 = { x: w.x, y: w.y, w: w.w, h: w.h };
    const move = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (drag) { w.x = Math.max(-r0.w + 60, Math.min(t.W - 60, r0.x + dx)); w.y = Math.max(0, Math.min(t.H - 70, r0.y + dy)); }
      else { w.w = Math.max(140, Math.min(t.W - w.x, r0.w + dx)); w.h = Math.max(90, Math.min(t.H - 40 - w.y, r0.h + dy)); }
      Object.assign(wEl.style, { left: w.x + "px", top: w.y + "px", width: w.w + "px", height: w.h + "px" });
    };
    const up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up);
      put(s); card.querySelector(".goals").outerHTML = deskGoals(t, st(), false, false); changed(); };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
  });
}

function refreshAfter() { const fr = FRAMES[curF()]; if (fr.mode === "do") after(fr); }

// =====================================================================
//  Конец урока
// =====================================================================
async function finish() {
  if (!REC || REC.status === "submitted" && REC.run === SET.live?.run && REC.submittedAt) return;
  // всё, что ученик успел заполнить, засчитываем как проверенное
  for (const t of Object.values(TASKS)) if (t.part && !CHK()[t.id] && A()[t.id] && Object.keys(A()[t.id]).length) CHK()[t.id] = true;
  REC.score = partScores(REC);
  REC.status = "submitted"; REC.submittedAt = Date.now();
  REC.minutes = Math.max(1, Math.round((Date.now() - (REC.startedAt || Date.now())) / 60000));
  clearTimeout(saveT); pending = {};
  try { await update(ref(db, `${P}/${RID}`), clean({ ans: REC.ans, chk: REC.chk, score: REC.score, status: "submitted", submittedAt: REC.submittedAt, minutes: REC.minutes, hb: Date.now(), updatedAt: Date.now() })); }
  catch (e) { console.warn(e); }
}
function showDone() {
  if (shownKey === "done") return; shownKey = "done";
  setMode(null); $("#hold").classList.add("hidden");
  const sc = REC.score || partScores(REC), got = PARTS.filter((p) => !p.bonus).reduce((s, p) => s + (sc[p.k] || 0), 0);
  const stars = (p) => { const x = (sc[p.k] || 0) / (p.max || 1); return x >= .85 ? "⭐⭐⭐" : x >= .6 ? "⭐⭐" : x > 0 ? "⭐" : "—"; };
  const all = STAGES.flatMap((s) => s.do.tasks).concat(BONUS).map((id) => TASKS[id]).filter((t) => t.part && CHK()[t.id]);
  app.innerHTML = `<main><div class="card" style="max-width:900px;margin:0 auto">
    <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div style="font-size:64px" aria-hidden="true">🏅</div>
      <div><h2 style="margin:0">${esc(LESSON.doneTitle)}</h2><p class="muted" style="margin:4px 0 0">${esc(ME.name)} · ${esc(ME.cls)} · ${esc(LESSON.title)}</p></div>
      <div style="margin-left:auto;font-size:30px;font-weight:900">${got} <span class="muted" style="font-size:18px">из ${MAX}</span>${sc.b1 ? `<div style="font-size:15px;color:#A16207">+${sc.b1} бонус</div>` : ""}</div></div>
    <div class="stars">${PARTS.filter((p) => !p.bonus || sc[p.k]).map((p) => `<div>${esc(p.name)}<b>${stars(p)}</b><span class="muted">${sc[p.k] || 0} из ${p.max}</span></div>`).join("")}</div>
    <p>${LESSON.next}</p>
    <div class="row"><button class="btn ghost" id="rvB">🔍 Посмотреть разбор</button><button class="btn" data-tl-switch>Выйти</button></div>
    <div id="rv" class="review hidden" style="margin-top:16px">${all.map((t) => taskCard(t)).join("")}</div></div></main>`;
  $("#rvB").onclick = () => $("#rv").classList.toggle("hidden");
}
