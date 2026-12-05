// =====================================================================
//  Урок «Посвящение в робототехнику» · 7 класс · ПУЛЬТ УЧИТЕЛЯ и ЭКРАН ПРОЕКТОРА
//  pult.html          — пульт (вход через Google-аккаунт учителя)
//  pult.html?board=1  — чистый экран для проектора (открывается кнопкой «📺 Проектор»)
//  Учитель переключает кадры → экраны учеников меняются вместе с ним (settings/<id>/live).
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, get, set, update, remove, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "../../../firebase-config.js";
import { LESSON, MODES, STAGES, TASKS, FRAMES, PLAN_AT, MAX, slideHtml, SVG, esc, mistakes, scoreTask, taskMax } from "./lesson.js?v=1";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $("#app");
const BOARD = /[?&]board(=|&|$)/.test(location.search);
const fb = initializeApp(firebaseConfig), db = getDatabase(fb), auth = getAuth(fb);
const ID = LESSON.id, P = `results/${ID}`, SP = `settings/${ID}`;
const ENTRY = { id: ID, title: `${LESSON.title} · урок робототехники`, path: LESSON.path, subject: "tech", grade: LESSON.grade };
let LIVE = null, OPEN = false, RECS = {}, CAN_READ = false, pickCls = "", unsub = [], drawn = "";

const fmtMS = (ms) => { ms = Math.max(0, ms); const m = Math.floor(ms / 60000), s = Math.floor(ms % 60000 / 1000); return `${m}:${String(s).padStart(2, "0")}`; };
function toast(t, ms = 2600) { document.querySelectorAll(".toast").forEach((x) => x.remove()); const d = document.createElement("div"); d.className = "toast"; d.setAttribute("role", "status"); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), ms); }
function ask(title, text, yes) {
  return new Promise((res) => {
    const o = document.createElement("div"); o.className = "hold"; o.style.background = "rgba(15,23,42,.85)";
    o.innerHTML = `<div class="p-start" role="alertdialog" aria-labelledby="askH" style="margin:0;text-align:left"><h2 id="askH">${title}</h2><p>${text}</p>
      <div class="row"><button class="btn green" id="aY">${yes}</button><button class="btn dark" id="aN" style="background:#334155">Отмена</button></div></div>`;
    document.body.appendChild(o); $("#aY", o).focus();
    $("#aY", o).onclick = () => { o.remove(); res(true); }; $("#aN", o).onclick = () => { o.remove(); res(false); };
  });
}

// ---------- подписки ----------
function listen() {
  unsub.forEach((u) => u()); unsub = [];
  unsub.push(onValue(ref(db, SP), (s) => { const v = s.val() || {}; LIVE = v.live || null; OPEN = !!v.open; draw(); }));
  unsub.push(onValue(ref(db, P), (s) => { RECS = s.val() || {}; CAN_READ = true; draw(); }, () => { CAN_READ = false; }));
}
const classRecs = () => Object.entries(RECS).map(([k, r]) => ({ k, ...r })).filter((r) => LIVE && r.cls === LIVE.cls && r.run === LIVE.run)
  .sort((a, b) => String(a.name).localeCompare(String(b.name), "ru"));
const state = (r) => !r.hb || Date.now() - r.hb > 60000 || r.status === "submitted" ? "off" : r.away ? "away" : "on";

// =====================================================================
//  Экран проектора
// =====================================================================
if (BOARD) {
  document.body.className = "board";
  $("#top").remove();
  app.outerHTML = `<div class="stage-box" id="sb"><div class="scale" id="sc"></div></div><div class="board-hint">Клик — во весь экран · F11</div>`;
  document.addEventListener("click", () => document.documentElement.requestFullscreen?.().catch(() => {}));
  onAuthStateChanged(auth, () => listen());
  window.addEventListener("resize", () => { drawn = ""; draw(); });
  setInterval(() => { if (FRAMES[LIVE?.f]?.mode === "do" || FRAMES[LIVE?.f]?.mode === "write") { drawn = ""; draw(); } }, 5000);
} else {
  onAuthStateChanged(auth, async (user) => {
    unsub.forEach((u) => u()); unsub = [];
    if (!user) return showLogin();
    $("#who").innerHTML = `${esc(user.email)} · <a href="#" id="logout">выйти</a>`;
    $("#logout").onclick = (e) => { e.preventDefault(); signOut(auth); };
    try { await get(ref(db, P)); }
    catch (e) { app.innerHTML = `<div class="p-start"><h2>Нет доступа</h2><p>Этот аккаунт не имеет прав учителя. Войдите тем же Google-аккаунтом, что и в Центре управления.</p></div>`; return; }
    listen();
  });
  setInterval(clock, 1000);
  document.addEventListener("keydown", keys);
}
function showLogin() {
  $("#who").textContent = "";
  app.innerHTML = `<div class="p-start"><h2>Вход для учителя</h2><p class="muted">Войдите через свой Google-аккаунт учителя — тот же, что в Центре управления.</p><p id="err" style="color:#FCA5A5"></p>
    <button class="btn" id="go">Войти через Google</button></div>`;
  $("#go").onclick = async () => { try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch (e) { $("#err").textContent = "Не удалось войти: " + (e.code || e.message); } };
}

// что показывает проектор для кадра
function boardHtml(f) {
  if (!LIVE || !OPEN) return `<div class="sl sl-title"><div class="sl-big">🤖</div><div class="sl-kick">${esc(LESSON.subtitle)}</div><h1>${esc(LESSON.title)}</h1><p>Входите на TechLab по своему коду и открывайте урок в блоке «Сейчас на уроке».</p></div>`;
  if (LIVE.done) return `<div class="sl sl-end"><div style="font-size:120px">🏅</div><h1>Посвящение пройдено!</h1><div class="sl-q">Следующий урок — 21.12 «Типы роботов». Не забудьте тетрадь!</div></div>`;
  const fr = FRAMES[f], S = STAGES[fr.si], recs = classRecs();
  if (fr.mode === "listen") return slideHtml(S.listen.slides[fr.slide]);
  if (fr.mode === "write") {
    const W = S.write, rdy = recs.filter((r) => r.ready?.[S.key]).length;
    return `<div class="sl sl-nb"><div class="lbl">📓 Пишем в тетрадь · Этап ${S.n} · ${esc(S.title)}</div>
      <div class="lines">${W.nb.map((l) => `<div>${l}</div>`).join("")}</div>
      ${W.draw ? `<div class="drw">${SVG[W.draw.svg] || ""}<div><b>🎨 Нарисуйте:</b> ${esc(W.draw.t)}</div></div>` : ""}
      ${recs.length ? `<div class="rdy">✋ Готовы: ${rdy} из ${recs.length}</div>` : ""}</div>`;
  }
  const D = S.do, left = (LIVE.stepAt || Date.now()) + D.min * 60000 - Date.now();
  const tot = recs.length * D.tasks.filter((id) => TASKS[id].type !== "mood").length;
  const dn = recs.reduce((s, r) => s + D.tasks.filter((id) => TASKS[id].type !== "mood" && r.chk?.[id]).length, 0);
  return `<div class="sl sl-do"><div class="lbl">💻 Задания на компьютере · Этап ${S.n} · ${esc(S.title)}</div>
    <div class="tasks">${D.tasks.map((id) => `<div>${esc(TASKS[id].title)}</div>`).join("")}</div>
    <div class="big">${left > 0 ? "⏱ " + Math.ceil(left / 60000) + " мин" : "⏱ время!"}</div>
    ${tot ? `<div class="bar"><i style="width:${Math.round(dn / tot * 100)}%"></i></div><div style="font-size:24px;font-weight:800">Класс выполнил ${Math.round(dn / tot * 100)} % заданий</div>` : ""}</div>`;
}
function fitBox(box) { const s = box?.querySelector(".scale"); if (!s) return;
  if (BOARD) { const k = Math.min(innerWidth / 1280, innerHeight / 720); s.style.transform = `translate(${(innerWidth - 1280 * k) / 2}px,${(innerHeight - 720 * k) / 2}px) scale(${k})`; }
  else s.style.transform = `scale(${box.clientWidth / 1280})`; }

// =====================================================================
//  Пульт
// =====================================================================
function draw() {
  if (BOARD) { const h = boardHtml(LIVE?.f || 0); if (h !== drawn) { drawn = h; $("#sc").innerHTML = h; } fitBox($("#sb")); return; }
  if (!LIVE || LIVE.done || !OPEN) return startScreen();
  pultScreen();
}

function startScreen() {
  $("#cls").classList.add("hidden");
  if (drawn === "start" && $("#startBox")) return refreshStart();
  drawn = "start";
  app.innerHTML = `<div class="p-start" id="startBox">
    <h2>🤖 ${esc(LESSON.title)}</h2>
    <p class="muted">${esc(LESSON.subtitle)} · ${LESSON.minutes} минут · 5 этапов · в каждом: 👀 Слушай → 📓 Пиши и рисуй → 💻 Делай</p>
    <ol style="line-height:1.7;padding-left:20px;margin:14px 0">
      <li>Выберите класс и нажмите <b>«Начать урок»</b> — у учеников на TechLab появится урок в блоке «Сейчас на уроке».</li>
      <li>Нажмите <b>«📺 Проектор»</b>, перетащите окно на проектор и нажмите в нём F11 (или кликните по нему).</li>
      <li>Ведите урок кнопкой <b>«Дальше»</b> (или клавишей → / пробелом / кликером для презентаций).</li></ol>
    <div class="p-cls" role="group" aria-label="Класс">${LESSON.classes.map((c) => `<button type="button" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <div id="startInfo" class="muted" style="min-height:24px"></div>
    <div class="row" style="margin-top:12px"><button class="btn green" id="go" disabled>▶ Начать урок</button><button class="btn ghost" id="brd">📺 Проектор</button></div>
    <p style="margin-top:18px;font-size:15px"><a href="index.html?preview=1" target="_blank" rel="noopener">👁 Посмотреть урок глазами ученика</a> &nbsp;·&nbsp;
      <a href="../../../teacher/?test=${ID}">📊 Таблица результатов (оценки, CSV)</a> &nbsp;·&nbsp; <a href="../../../teacher/">← Центр управления</a></p></div>`;
  $$(".p-cls button").forEach((b) => b.onclick = () => { pickCls = b.dataset.c; refreshStart(); });
  $("#brd").onclick = openBoard;
  $("#go").onclick = startLesson;
  refreshStart();
}
function refreshStart() {
  $$(".p-cls button").forEach((b) => b.classList.toggle("sel", b.dataset.c === pickCls));
  const go = $("#go"); go.disabled = !pickCls;
  const was = Object.values(RECS).filter((r) => r.cls === pickCls);
  $("#startInfo").innerHTML = !pickCls ? "Выберите класс." : was.length
    ? `В ${esc(pickCls)} урок уже проводился (${was.length} уч.). Новый запуск: ученики увидят урок с начала, их ответы сохранятся.` : `Урок для ${esc(pickCls)}.`;
}
async function startLesson() {
  const run = Date.now();
  try {
    await set(ref(db, `${SP}/live`), { cls: pickCls, f: 0, hold: false, free: false, done: false, run, at: run, stepAt: run });
    await set(ref(db, `${SP}/open`), true);
    await set(ref(db, "settings/current"), { ...ENTRY, at: run });
  } catch (e) { toast("Не удалось начать: " + (e.code || e.message)); }
}
function openBoard() { window.open("pult.html?board=1", "robolab-board", "popup,width=1280,height=760"); }

function pultScreen() {
  const f = LIVE.f || 0, fr = FRAMES[f], S = STAGES[fr.si], M = MODES[fr.mode], step = S[fr.mode];
  const say = fr.mode === "listen" ? step.slides[fr.slide].say : step.say;
  const c = $("#cls"); c.classList.remove("hidden"); c.textContent = LIVE.cls;
  const key = `p|${f}|${!!LIVE.hold}|${!!LIVE.free}`;
  if (drawn !== key || !$("#pv")) {
    drawn = key;
    app.innerHTML = `<div class="p-grid">
      <nav class="p-box p-nav" aria-label="Этапы урока">${STAGES.map((st, si) => {
        const fs = FRAMES.map((x, i) => ({ x, i })).filter((o) => o.x.si === si);
        return `<div class="p-st" style="--c:${st.color}"><div class="t">${st.icon} ${st.n}. ${esc(st.title)}<span>${PLAN_AT[st.key + "listen"]}–${PLAN_AT[st.key + "do"] + st.do.min} мин</span></div>
          <div class="steps">${fs.map((o) => `<button type="button" data-f="${o.i}" class="${o.i === f ? "on" : o.i < f ? "past" : ""}" title="${MODES[o.x.mode].name}">${MODES[o.x.mode].icon}${o.x.mode === "listen" ? o.x.slide + 1 : ""}</button>`).join("")}</div></div>`; }).join("")}
        <a href="../../../teacher/?test=${ID}" style="font-size:14px;margin-top:6px">📊 Таблица результатов</a></nav>
      <section>
        <div class="p-head"><span class="p-mode" style="background:${M.soft};color:#1E1B4B">${M.icon} ${M.name}</span>
          <b style="font-size:18px">Этап ${S.n} · ${esc(S.title)}</b><span class="muted">${fr.mode === "listen" ? `слайд ${fr.slide + 1} из ${step.slides.length} · ` : ""}по плану ${step.min} мин</span>
          <span class="p-clock" id="stepClock" style="margin-left:auto"></span></div>
        <div class="stage-box" id="pv"><div class="scale" id="pvs"></div></div>
        ${say ? `<div class="p-say"><b>🗣 Что сказать / спросить</b>${esc(say)}</div>` : ""}
        <div class="p-ctrl">
          <button class="btn dark" id="back" ${f === 0 ? "disabled" : ""}>◀ Назад</button>
          <button class="btn next" id="next">${f >= FRAMES.length - 1 ? "🏁 Завершить урок" : "Дальше ▶ " + nextName(f)}</button></div>
        <div class="p-ctrl">
          <button class="btn dark ${LIVE.hold ? "on" : ""}" id="hold" aria-pressed="${!!LIVE.hold}">${LIVE.hold ? "▶ Вернуть экраны" : "⏸ Всем: смотрим на доску"}</button>
          <button class="btn dark ${LIVE.free ? "on" : ""}" id="free" aria-pressed="${!!LIVE.free}" title="Если пропал интернет или пульт завис: ученики переходят дальше сами">${LIVE.free ? "🔒 Выключить свободный режим" : "🔓 Свободный режим"}</button>
          <button class="btn dark" id="brd">📺 Проектор</button>
          <button class="btn dark" id="end" style="margin-left:auto">🏁 Завершить урок</button></div>
        <p class="muted" style="font-size:13px;margin-top:8px">Клавиши: → или пробел — дальше · ← — назад · B — «смотрим на доску». Работает и кликер для презентаций.</p>
      </section>
      <aside class="p-box p-stat" id="stat" aria-live="polite"></aside></div>`;
    $$("[data-f]").forEach((b) => b.onclick = () => goFrame(Number(b.dataset.f)));
    $("#back").onclick = () => goFrame(f - 1);
    $("#next").onclick = () => f >= FRAMES.length - 1 ? endLesson() : goFrame(f + 1);
    $("#hold").onclick = () => update(ref(db, `${SP}/live`), { hold: !LIVE.hold });
    $("#free").onclick = () => update(ref(db, `${SP}/live`), { free: !LIVE.free });
    $("#brd").onclick = openBoard;
    $("#end").onclick = endLesson;
  }
  $("#pvs").innerHTML = boardHtml(f); fitBox($("#pv"));
  stats(fr, S);
  clock();
}
function nextName(f) { const n = FRAMES[f + 1]; if (!n) return ""; const S = STAGES[n.si];
  return n.mode === "listen" ? (n.si !== FRAMES[f].si ? `· этап ${S.n}` : "· слайд " + (n.slide + 1)) : "· " + MODES[n.mode].name; }
async function goFrame(n) {
  if (!LIVE || n < 0 || n >= FRAMES.length) return;
  const a = FRAMES[LIVE.f || 0], b = FRAMES[n];
  const o = { f: n, hold: false };
  if (a.si !== b.si || a.mode !== b.mode) o.stepAt = Date.now();
  try { await update(ref(db, `${SP}/live`), o); } catch (e) { toast("Нет связи с базой: " + (e.code || e.message)); }
}
async function endLesson() {
  if (!(await ask("Завершить урок?", `Ученики ${esc(LIVE.cls)} увидят итог и разбор, урок закроется. Всё, что они успели заполнить, засчитается.`, "🏁 Завершить"))) return;
  try {
    await update(ref(db, `${SP}/live`), { done: true, hold: false, endAt: Date.now() });
    await set(ref(db, `${SP}/open`), false);
    const cur = (await get(ref(db, "settings/current"))).val();
    if (cur?.id === ID) await remove(ref(db, "settings/current"));
    toast("Урок завершён. Результаты — в таблице результатов.", 4000);
  } catch (e) { toast("Ошибка: " + (e.code || e.message)); }
}
function keys(e) {
  if (!LIVE || LIVE.done || e.target.closest("input,textarea,select") || $(".hold")) return;
  const f = LIVE.f || 0;
  if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); if (f < FRAMES.length - 1) goFrame(f + 1); }
  else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); goFrame(f - 1); }
  else if (e.key === "b" || e.key === "B" || e.key === "и" || e.key === "И") update(ref(db, `${SP}/live`), { hold: !LIVE.hold });
}
function clock() {
  if (BOARD || !LIVE || LIVE.done) { $("#clock").textContent = ""; return; }
  const el = Date.now() - (LIVE.at || Date.now()), fr = FRAMES[LIVE.f || 0], S = STAGES[fr.si];
  const planNow = PLAN_AT[S.key + fr.mode], late = el / 60000 > planNow + S[fr.mode].min + 1;
  const c = $("#clock"); c.textContent = `⏱ ${fmtMS(el)} от начала · по плану сейчас ${planNow}–${planNow + S[fr.mode].min} мин`; c.classList.toggle("late", late);
  const sc = $("#stepClock"); if (sc) { const t = Date.now() - (LIVE.stepAt || LIVE.at), over = t > S[fr.mode].min * 60000;
    sc.textContent = `шаг идёт ${fmtMS(t)}${over ? " — пора дальше" : ""}`; sc.classList.toggle("late", over); }
  if (Math.floor(Date.now() / 1000) % 10 === 0) stats(fr, S);
  if (fr.mode === "do" && Math.floor(Date.now() / 1000) % 15 === 0) { $("#pvs") && ($("#pvs").innerHTML = boardHtml(LIVE.f)); }
}

function stats(fr, S) {
  const box = $("#stat"); if (!box) return;
  if (!CAN_READ) { box.innerHTML = `<p class="muted">Нет доступа к результатам — войдите аккаунтом учителя.</p>`; return; }
  const recs = classRecs(), n = recs.length, on = recs.filter((r) => state(r) === "on").length, away = recs.filter((r) => state(r) === "away");
  let main = "";
  if (fr.mode === "listen") main = `<div class="p-big">${on}<small> из ${n} смотрят урок</small></div>
    ${away.length ? `<div class="p-err">💤 <b>Свернули окно:</b> ${away.map((r) => esc(short(r.name))).join(", ")}</div>` : ""}`;
  if (fr.mode === "write") { const rd = recs.filter((r) => r.ready?.[S.key]);
    main = `<div class="p-big">${rd.length}<small> из ${n} записали</small></div><div class="p-bar"><i style="width:${n ? rd.length / n * 100 : 0}%"></i></div>
      ${n && rd.length < n ? `<div class="muted" style="font-size:14px">Ещё пишут: ${recs.filter((r) => !r.ready?.[S.key]).map((r) => esc(short(r.name))).join(", ")}</div>` : ""}`; }
  if (fr.mode === "do") {
    const ids = S.do.tasks;
    main = ids.map((id) => { const t = TASKS[id], d = recs.filter((r) => r.chk?.[id]);
      const avg = t.type === "mood" ? "" : d.length ? ` · в среднем ${Math.round(d.reduce((s, r) => s + scoreTask(t, r.ans?.[id]), 0) / d.length / taskMax(t) * 100)} %` : "";
      return `<div><b>${esc(t.title)}</b><div class="muted" style="font-size:13.5px">сделали ${d.length} из ${n}${avg}</div><div class="p-bar"><i style="width:${n ? d.length / n * 100 : 0}%"></i></div></div>`; }).join("");
    if (S.do.finale) { const moods = {}; recs.forEach((r) => { if (r.mood) moods[r.mood] = (moods[r.mood] || 0) + 1; });
      if (Object.keys(moods).length) main += `<div style="font-size:14px">${Object.entries(moods).map(([m, k]) => `${esc(m)} — <b>${k}</b>`).join("<br>")}</div>`; }
    const err = mistakes(ids, recs).filter((x) => x.n >= 2 || x.n / Math.max(1, x.tot) >= .3).slice(0, 3);
    if (err.length) main += `<div class="p-err"><b>⚠ Частые ошибки — разберите вслух:</b>${err.map((x) => `<div style="margin-top:4px">${esc(x.text)} — <b>${x.n} уч.</b><br><span class="muted">верно: ${esc(x.right)}</span></div>`).join("")}</div>`;
  }
  const tag = (r) => {
    if (fr.mode === "write") return r.ready?.[S.key] ? `<span class="p-tag ok">✋ готов</span>` : `<span class="p-tag">пишет</span>`;
    if (fr.mode === "do") { const ids = S.do.tasks.filter((id) => TASKS[id].type !== "mood"), d = ids.filter((id) => r.chk?.[id]).length; return `<span class="p-tag ${d === ids.length ? "ok" : ""}">${d}/${ids.length}</span>`; }
    return "";
  };
  const pts = (r) => Object.entries(r.score || {}).filter(([k]) => k !== "b1").reduce((s, [, v]) => s + (Number(v) || 0), 0);
  box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:17px">Класс ${esc(LIVE.cls)}</b><span class="muted">в уроке: ${n}</span></div>
    ${main}
    <div class="p-list">${n ? recs.map((r) => `<div><span class="p-dot ${state(r)}" title="${{ on: "на уроке", away: "свернул(а) окно", off: "не в сети" }[state(r)]}"></span><span class="nm">${esc(r.name)}</span>${tag(r)}<span class="muted" style="font-size:12.5px">${pts(r)}/${MAX}</span></div>`).join("")
      : `<p class="muted">Пока никого. Ученики входят на TechLab по своему коду и открывают урок в блоке «Сейчас на уроке».</p>`}</div>
    <div class="muted" style="font-size:12.5px">🟢 на уроке · 🟠 свернул(а) окно · ⚪ не в сети</div>`;
}
const short = (s) => { const p = String(s || "").trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0]; };
