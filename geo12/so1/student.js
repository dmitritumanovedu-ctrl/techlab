// Суммативное оценивание · География 12 · Единица обучения I «Географическая среда» · страница ученика
// Защита: вход по коду, одна попытка на код, одно устройство на код, полноэкранный режим,
// автосдача при уходе со вкладки / в другое окно / при разделении экрана, блок копирования и вставки,
// журнал нарушений, автосохранение каждые 2 с, таймер на 45 минут с автосдачей.
// Правильных ответов в этом файле нет — они лежат в защищённой базе (keys/geo12-so1).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, push, set, update, get, onValue, serverTimestamp }
  from "../../engine/rtdb.js?v=1";
import { firebaseConfig } from "../../firebase-config.js";
import { getSession } from "../../engine/people.js";
import { TEST, VARIANTS } from "./questions.js?v=1";

const $ = (s, el = document) => el.querySelector(s);
const app = $("#app");
const LS_KEY = "techlab_attempt_" + TEST.id;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const db = getDatabase(initializeApp(firebaseConfig));
const P = `results/${TEST.id}`;

// ---------- код ученика и устройство ----------
const SESSION = getSession();                                     // вошёл по коду на стартовой странице
const codeKey = SESSION?.code ? "c_" + String(SESSION.code).replace(/[.#$\[\]\/\s]/g, "_") : null;   // одна запись на код = одна попытка
const DEV = (() => {
  try {
    let d = localStorage.getItem("techlab_device_id");
    if (!d) { d = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("techlab_device_id", d); }
    return d;
  } catch (e) { return "nolocal"; }
})();

let S = null;            // { id, name, cls, variant, deadline, answers, viol }
let active = false, finishing = false;
let timerId = null, saveTimer = null, blurTimer = null, splitTimer = null;

init();
async function init() {
  try {
    for (const id of [codeKey, localStorage.getItem(LS_KEY)].filter(Boolean)) {
      const r = (await get(ref(db, `${P}/${id}`))).val();
      if (r) {
        S = { id, name: r.name, cls: r.cls, variant: r.variant, deadline: r.deadline, answers: r.answers || {}, viol: r.violations || 0 };
        // незаконченная работа со старого урока — сдаётся по времени
        if (r.status === "in_progress" && Date.now() > (r.deadline || 0) + 5 * 60000) {
          await update(ref(db, `${P}/${id}`), { status: "submitted", reason: "timeout", submittedAt: serverTimestamp() }).catch(() => {});
          return showDone("timeout");
        }
        if (r.status === "in_progress") return resume(r);
        return showDone(r.reason);          // одна попытка: работа уже сдана
      }
      if (id !== codeKey) localStorage.removeItem(LS_KEY);
    }
  } catch (e) { console.warn(e); }
  showLogin();
}

// ---------- вход ----------
function showLogin() {
  app.innerHTML = `
  <div class="card center">
    <div class="so-ribbon">📝 Суммативное оценивание</div>
    <h2>Вход в работу</h2>
    <p class="muted">${esc(TEST.subtitle)}<br><b>${esc(TEST.module)}</b></p>
    <label class="f" for="inName">Фамилия и имя</label>
    <input type="text" id="inName" autocomplete="off" maxlength="60" placeholder="Например: Попеску Андрей">
    <label class="f" for="inCls">Класс</label>
    <select id="inCls"><option value="">— выберите класс —</option>${TEST.classes.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
    <div class="err" id="err"></div>
    <button class="btn" id="btnNext" style="margin-top:8px">Далее →</button>
  </div>`;
  $("#btnNext").onclick = () => {
    const name = $("#inName").value.trim().replace(/\s+/g, " ");
    const cls = $("#inCls").value;
    if (name.split(" ").length < 2 || name.length < 5) return ($("#err").textContent = "Введите фамилию и имя полностью.");
    if (!cls) return ($("#err").textContent = "Выберите класс.");
    showRules(name, cls);
  };
}

function showRules(name, cls) {
  app.innerHTML = `
  <div class="card center" style="max-width:720px">
    <div class="so-ribbon">📝 Суммативное оценивание · география 12</div>
    <h2>Перед началом прочитайте правила</h2>
    <p><b>${esc(name)}</b>, ${esc(cls)}. На работу даётся <b>${TEST.minutes} минут</b>, максимум — <b>${TEST.max} баллов</b>.
      10 заданий: выбор ответа, верно/неверно, таблица, последовательность, карта, анализ данных, причины и следствия,
      объяснение, причинно-следственная цепочка и аргументированный текст. Каждый получает <b>свой вариант</b>.</p>
    <div class="plan">${TEST.plan.map(([a, b]) => `<span><b>${a}</b>${b}</span>`).join("")}</div>
    <ul class="rules">
      <li>Работа откроется во <b>весь экран</b>. Не выходите из полноэкранного режима.</li>
      <li>Если вы <b>перейдёте на другую вкладку, в другое окно или программу, свернёте браузер или разделите экран</b> — работа будет <b>сдана автоматически</b>. Продолжить можно только с разрешения учителя.</li>
      <li>Работу можно выполнить <b>один раз</b> и только на <b>одном устройстве</b>.</li>
      <li>Учебник, атлас, телефон и другие источники использовать нельзя. Считайте на <b>черновике</b>.</li>
      <li>Копирование, вставка текста и правая кнопка мыши заблокированы. <b>Все попытки фиксируются</b> и видны учителю.</li>
      <li>Развёрнутые ответы пишите своими словами, полными предложениями, с примерами. Их проверяет учитель с помощью ИИ.</li>
      <li>Ответы сохраняются автоматически. Когда время закончится, работа сдастся сама. Результат появится после проверки.</li>
    </ul>
    <label class="check"><input type="checkbox" id="agree"> <span>Я прочитал(а) правила и понимаю, что за их нарушение работа будет сдана автоматически.</span></label>
    <div class="err" id="err"></div>
    <button class="btn" id="btnStart" disabled>Начать работу</button>
    <button class="btn ghost" id="btnBack">Назад</button>
  </div>`;
  $("#agree").onchange = (e) => ($("#btnStart").disabled = !e.target.checked);
  $("#btnBack").onclick = showLogin;
  $("#btnStart").onclick = async () => {
    const b = $("#btnStart"); b.disabled = true; b.textContent = "Подключение…";
    try {
      const open = (await get(ref(db, `settings/${TEST.id}/open`))).val();
      if (!open) { $("#err").textContent = "Работа ещё не открыта учителем. Подождите и нажмите ещё раз."; b.disabled = false; b.textContent = "Начать работу"; return; }
      if (codeKey) {   // пока читали правила, работа могла начаться на другом устройстве
        const ex = (await get(ref(db, `${P}/${codeKey}`))).val();
        if (ex) { S = { id: codeKey, name: ex.name, cls: ex.cls, variant: ex.variant, deadline: ex.deadline, answers: ex.answers || {}, viol: ex.violations || 0 };
          return ex.status === "in_progress" ? resume(ex) : showDone(ex.reason); }
      }
      await enterFullscreen();
      const variant = await pickVariant(cls);
      const now = Date.now();
      const rec = { name, cls, variant, status: "in_progress", startedAt: now, deadline: now + TEST.minutes * 60000,
        updatedAt: serverTimestamp(), violations: 0, answers: {}, dev: DEV, ua: navigator.userAgent.slice(0, 120) };
      if (codeKey) rec.code = SESSION.code;
      let id = codeKey || push(ref(db, P)).key;
      try { await set(ref(db, `${P}/${id}`), rec); }
      catch (err) {
        if (!codeKey) throw err;
        // запасной путь (если правила базы не пускают запись по коду): обычная запись, как в других работах
        console.warn("запись по коду не прошла, обычный режим", err);
        delete rec.code; id = push(ref(db, P)).key;
        await set(ref(db, `${P}/${id}`), rec);
        localStorage.setItem(LS_KEY, id);
      }
      if (!codeKey) localStorage.setItem(LS_KEY, id);
      S = { id, name, cls, variant, deadline: rec.deadline, answers: {}, viol: 0 };
      startWork();
    } catch (e) {
      console.error(e);
      $("#err").textContent = "Ошибка подключения к серверу. Сообщите учителю.";
      b.disabled = false; b.textContent = "Начать работу";
    }
  };
}

// Варианты раздаются по очереди внутри класса (1, 2, 3, 1, 2, 3…), чтобы у соседей чаще были разные варианты.
async function pickVariant(cls) {
  try {
    const all = (await get(ref(db, P))).val() || {};
    const cnt = VARIANTS.map((v) => Object.values(all).filter((r) => r && r.cls === cls && r.variant === v.id).length);
    const min = Math.min(...cnt);
    const free = VARIANTS.filter((v, i) => cnt[i] === min);
    return free[Math.floor(Math.random() * free.length)].id;
  } catch (e) { return 1 + Math.floor(Math.random() * VARIANTS.length); }
}

function resume(r) {
  if (r.dev && r.dev !== DEV) {
    app.innerHTML = `<div class="card center"><h2>⛔ Работа открыта на другом устройстве</h2>
      <p>${esc(r.name)}, ${esc(r.cls)}. Эту работу уже начали на другом компьютере или телефоне. Одна работа — одно устройство.</p>
      <p class="muted">Если вы сменили компьютер по уважительной причине, попросите учителя нажать «🔓 Другое устройство», затем нажмите кнопку ниже.</p>
      <button class="btn" id="btnRe">Проверить ещё раз</button></div>`;
    $("#btnRe").onclick = () => location.reload();
    return;
  }
  if (Date.now() >= r.deadline) { S.answers = r.answers || {}; return finish("timeout"); }
  app.innerHTML = `<div class="card center"><h2>Продолжение работы</h2>
    <p>${esc(r.name)}, ${esc(r.cls)}. Ваши ответы сохранены. Нажмите кнопку, чтобы продолжить (откроется полноэкранный режим).</p>
    <button class="btn" id="btnCont">Продолжить</button></div>`;
  $("#btnCont").onclick = async () => {
    if (!r.dev) await update(ref(db, `${P}/${S.id}`), { dev: DEV }).catch(() => {});   // учитель разрешил другое устройство
    await enterFullscreen(); startWork();
  };
}

// =====================================================================
//  Отрисовка заданий
// =====================================================================
const LET = "абвгде";
function head(t) {
  return `<div class="task-head"><span class="task-num">Задание ${t.n}</span><span class="pts">${t.points} б.</span></div><p class="task-title">${esc(t.title)}</p>`;
}
const radio = (name, val, checked, text) =>
  `<label class="opt ${checked ? "on" : ""}"><input type="radio" name="${name}" value="${val}" ${checked ? "checked" : ""}> <span>${esc(text)}</span></label>`;
const sel = (attrs, options, cur, ph = "— выберите —") =>
  `<select ${attrs}><option value="">${ph}</option>${options.map((o, i) => `<option value="${i}" ${cur != null && String(cur) === String(i) ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;

function orderNow(t) {
  const a = S.answers["t" + t.n];
  const ids = t.items.map((x) => x.id);
  return Array.isArray(a) && a.length === ids.length && a.every((x) => ids.includes(x)) ? a : ids;
}

function render(t) {
  const K = "t" + t.n, A = S.answers[K];
  let b = "";
  if (t.type === "mcq") {
    b = t.items.map((it, i) => `<div class="sub"><div class="sub-q"><b>${LET[i]})</b> ${esc(it.q)}</div>
      <div class="opts">${it.options.map((o) => radio(`${K}|${it.id}`, o.id, A?.[it.id] === o.id, o.text)).join("")}</div></div>`).join("");
  } else if (t.type === "tf") {
    b = t.items.map((it) => { const a = A?.[it.id] || {};
      return `<div class="tf-item"><div><span class="concept">${it.id}) ${esc(it.concept)}</span> — ${esc(it.text)}</div>
        <div class="tf-row">
          <label class="pill ${a.v === "T" ? "on" : ""}"><input type="radio" name="${K}|${it.id}" value="T" ${a.v === "T" ? "checked" : ""}> Верно</label>
          <label class="pill ${a.v === "F" ? "on" : ""}"><input type="radio" name="${K}|${it.id}" value="F" ${a.v === "F" ? "checked" : ""}> Неверно</label></div>
        <div class="fix" ${a.v === "F" ? "" : "hidden"}><input type="text" data-fix="${K}|${it.id}" maxlength="400" placeholder="Напишите правильный вариант утверждения" value="${esc(a.fix || "")}"></div></div>`; }).join("");
  } else if (t.type === "table") {
    b = `<div class="tw"><table class="fill"><thead><tr><th>№</th><th>${t.cols.length > 1 ? "Компонент" : "Пример / функция"}</th>${t.cols.map((c) => `<th>${esc(c.name)}</th>`).join("")}</tr></thead><tbody>
      ${t.rows.map((r, i) => `<tr><td class="c">${i + 1}</td><td>${esc(r.text)}</td>${t.cols.map((c, ci) =>
        `<td>${sel(`data-tab="${K}|${r.id}|${ci}"`, c.options, A?.[r.id]?.[ci])}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div>`;
  } else if (t.type === "order") {
    const cur = orderNow(t);
    b = `<ol class="ord" data-ord="${K}">${cur.map((id, i) => { const it = t.items.find((x) => x.id === id);
      return `<li class="${Array.isArray(A) ? "moved" : ""}"><span>${esc(it.text)}</span><span class="mv">
        <button type="button" data-up="${i}" ${i === 0 ? "disabled" : ""} aria-label="Выше">▲</button>
        <button type="button" data-dn="${i}" ${i === cur.length - 1 ? "disabled" : ""} aria-label="Ниже">▼</button></span></li>`; }).join("")}</ol>
      <p class="muted small">${Array.isArray(A) ? "✓ Порядок сохранён." : "Сейчас строки стоят вразнобой — расставьте их стрелками."}</p>`;
  } else if (t.type === "map") {
    b = `<div class="map-box ${t.scope === "md" ? "md" : ""}" id="mapBox${t.n}"></div>
      <div class="map-ans">${t.markers.map((m) => `<label><b class="ml">${m.letter}</b>${sel(`data-map="${K}|${m.letter}"`, t.options, A?.[m.letter])}</label>`).join("")}</div>`;
  } else if (t.type === "data") {
    const a = A || {};
    const cell = (c) => typeof c === "object"
      ? `<td class="inp c"><input type="text" inputmode="decimal" maxlength="10" data-cell="${K}|${c.in}" value="${esc(a[c.in] || "")}" placeholder="?"> ${esc(c.unit || "")}</td>`
      : `<td class="c">${esc(c)}</td>`;
    b = `<div class="tw"><table class="fill"><caption>${esc(t.caption)}</caption><thead><tr>${t.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${t.rows.map((r) => `<tr><td>${esc(r[0])}</td>${r.slice(1).map(cell).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="sub"><div class="sub-q"><b>а)</b> ${esc(t.qa)}</div><span class="muted small">Впишите числа прямо в жёлтые ячейки таблицы.</span></div>
      <div class="sub"><div class="sub-q"><b>б)</b> ${esc(t.qb)}</div>
        <textarea data-text="${K}|ex" maxlength="2000" placeholder="Причина 1: … поэтому …&#10;Причина 2: …">${esc(a.ex || "")}</textarea></div>`;
  } else if (t.type === "cause") {
    b = t.causes.map((c) => `<div class="cz"><div><span class="cz-l">${c.id})</span> ${esc(c.text)}</div><span class="cz-arrow" aria-hidden="true">→</span>
      ${sel(`data-cause="${K}|${c.id}"`, t.options, A?.[c.id], "— последствие —")}</div>`).join("");
  } else if (t.type === "open") {
    b = `<textarea data-open="${K}" maxlength="3000" style="min-height:${t.kind === "argue" ? 190 : 150}px" placeholder="${esc(t.ph || "")}">${esc(typeof A === "string" ? A : "")}</textarea>
      <div class="muted small" data-wc="${K}"></div>`;
  }
  return `<section class="card task" id="task${t.n}">${head(t)}${b}</section>`;
}

// ---------- карты ----------
const atlas = {};
const loadAtlas = (res) => (atlas[res] = atlas[res] || fetch(`https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-${res}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }));
// Днестр и Прут — схематично (по основным населённым пунктам на берегах)
const NISTRU = [[26.95, 48.55], [27.3, 48.5], [27.58, 48.47], [27.8, 48.43], [28.05, 48.33], [28.3, 48.16], [28.55, 48.1], [28.7, 48.03], [28.88, 47.88], [29.0, 47.77],
  [29.05, 47.55], [29.17, 47.27], [29.08, 47.09], [29.2, 46.98], [29.48, 46.83], [29.63, 46.84], [29.7, 46.73], [29.9, 46.55], [30.1, 46.41], [30.25, 46.3], [30.35, 46.15]];
const PRUT = [[26.4, 48.32], [26.62, 48.27], [26.82, 48.25], [27.05, 48.05], [27.25, 47.87], [27.42, 47.62], [27.62, 47.33], [27.8, 47.2], [27.98, 46.98],
  [28.1, 46.75], [28.2, 46.5], [28.17, 46.2], [28.15, 45.9], [28.2, 45.6], [28.2, 45.47], [28.3, 45.35]];

function markerLayer(svg, proj, markers) {
  const g = svg.append("g");
  for (const m of markers) {
    const [x, y] = proj([m.lon, m.lat]);
    g.append("circle").attr("cx", x).attr("cy", y).attr("r", 14).attr("fill", "#fff").attr("stroke", "#c0262d").attr("stroke-width", 2.5);
    g.append("text").attr("x", x).attr("y", y + 5.5).attr("text-anchor", "middle").attr("font-size", 16).attr("font-weight", 800).attr("fill", "#c0262d").text(m.letter);
  }
}
async function drawMap(box, t) {
  box.innerHTML = '<div class="map-loading">Загрузка карты…</div>';
  const d3 = window.d3, topojson = window.topojson;
  try {
    if (!d3 || !topojson) throw new Error("no d3");
    if (t.scope === "md") {
      const world = await loadAtlas("50m");
      const all = topojson.feature(world, world.objects.countries).features;
      // если у полигона «вывернутый» обход (площадь больше полушария) — разворачиваем кольца
      const fix = (f) => { if (f && d3.geoArea(f) > 2 * Math.PI) { const rv = (p) => p.map((r) => r.slice().reverse());
        f = { ...f, geometry: { ...f.geometry, coordinates: f.geometry.type === "Polygon" ? rv(f.geometry.coordinates) : f.geometry.coordinates.map(rv) } }; } return f; };
      const md = fix(all.find((f) => String(f.id) === "498"));
      const W = 560, H = 640;
      const frame = { type: "MultiPoint", coordinates: [[26.55, 45.4], [30.2, 48.55], [26.55, 48.55], [30.2, 45.4]] };
      const proj = d3.geoMercator().fitExtent([[30, 24], [W - 30, H - 24]], frame), path = d3.geoPath(proj);
      const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("class", "density-map").attr("role", "img").attr("aria-label", "Схематическая карта Республики Молдова");
      svg.append("rect").attr("width", W).attr("height", H).attr("fill", "#F1EFE8");
      svg.append("g").selectAll("path").data(all.filter((f) => ["642", "804"].includes(String(f.id))).map(fix)).join("path").attr("d", path).attr("fill", "#ECEAE2").attr("stroke", "#b9b6ab").attr("stroke-width", 0.8);
      svg.append("path").attr("d", path(md)).attr("fill", "#FFF3CF").attr("stroke", "#7a6a3a").attr("stroke-width", 2);
      // Прут — это вся граница Молдовы с Румынией, поэтому рисуем его по самой границе (точно)
      const prut = topojson.mesh(world, world.objects.countries, (a, b) => { const x = String(a.id), y = String(b.id); return (x === "498" && y === "642") || (x === "642" && y === "498"); });
      const prutGeo = prut && prut.coordinates && prut.coordinates.length ? prut : { type: "LineString", coordinates: PRUT };
      for (const [line, name, at] of [[NISTRU, "Днестр", [29.3, 47.45]], [prutGeo, "Прут", [27.15, 47.45]]]) {
        svg.append("path").attr("d", path(line.type ? line : { type: "LineString", coordinates: line })).attr("fill", "none").attr("stroke", "#3b82c4").attr("stroke-width", 2.6).attr("stroke-linejoin", "round");
        const [x, y] = proj(at);
        svg.append("text").attr("x", x).attr("y", y).attr("font-size", 14).attr("font-style", "italic").attr("font-weight", 700).attr("fill", "#2563a6").attr("text-anchor", "middle").text(name);
      }
      const [cx, cy] = proj([28.86, 47.01]);
      svg.append("rect").attr("x", cx - 5).attr("y", cy - 5).attr("width", 10).attr("height", 10).attr("fill", "#0B1A3B");
      svg.append("text").attr("x", cx + 9).attr("y", cy + 4).attr("font-size", 13).attr("font-weight", 700).attr("fill", "#0B1A3B").text("Кишинёв");
      for (const [lab, lon, lat] of [["УКРАИНА", 29.6, 48.15], ["РУМЫНИЯ", 27.0, 46.6]]) {
        const [x, y] = proj([lon, lat]);
        svg.append("text").attr("x", x).attr("y", y).attr("font-size", 12).attr("letter-spacing", 2).attr("fill", "#8a867a").attr("text-anchor", "middle").text(lab);
      }
      markerLayer(svg, proj, t.markers);
      box.innerHTML = ""; box.appendChild(svg.node());
      const lg = document.createElement("div"); lg.className = "map-legend";
      lg.innerHTML = `<span><i style="background:#FFF3CF;border-color:#7a6a3a"></i>Республика Молдова</span><span><i style="background:none;border:0;border-top:3px solid #3b82c4;height:0"></i>реки</span><span><i style="background:#0B1A3B;width:10px;height:10px"></i>столица</span><small>Схема без масштаба. Ориентируйтесь по рекам и положению участков.</small>`;
      box.appendChild(lg);
    } else {
      const world = await loadAtlas("110m");
      const countries = topojson.feature(world, world.objects.countries).features.filter((f) => f.properties.name !== "Antarctica");
      const W = 960, H = 470, proj = d3.geoNaturalEarth1().fitExtent([[6, 6], [W - 6, H - 6]], { type: "Sphere" }), path = d3.geoPath(proj);
      const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("class", "density-map").attr("role", "img").attr("aria-label", "Карта мира с отмеченными территориями");
      svg.append("path").attr("d", path({ type: "Sphere" })).attr("fill", "#dcecf5").attr("stroke", "#9bb6c6");
      svg.append("path").attr("d", path(d3.geoGraticule10())).attr("fill", "none").attr("stroke", "#c3d8e4").attr("stroke-width", 0.5);
      svg.append("g").selectAll("path").data(countries).join("path").attr("d", path).attr("fill", "#F3F1EA").attr("stroke", "#8a8a8a").attr("stroke-width", 0.4);
      for (const lat of [66.56, 23.44, 0, -23.44]) svg.append("path").attr("d", path({ type: "LineString", coordinates: d3.range(-180, 181, 5).map((x) => [x, lat]) }))
        .attr("fill", "none").attr("stroke", lat ? (Math.abs(lat) > 60 ? "#5B8DEF" : "#E0A93B") : "#C0262D").attr("stroke-dasharray", "5 4").attr("stroke-width", 1);
      markerLayer(svg, proj, t.markers);
      box.innerHTML = ""; box.appendChild(svg.node());
      const lg = document.createElement("div"); lg.className = "map-legend";
      lg.innerHTML = `<span><i style="background:none;border:0;border-top:2px dashed #C0262D;height:0"></i>экватор</span><span><i style="background:none;border:0;border-top:2px dashed #E0A93B;height:0"></i>тропики</span><span><i style="background:none;border:0;border-top:2px dashed #5B8DEF;height:0"></i>Северный полярный круг</span>`;
      box.appendChild(lg);
    }
  } catch (e) { box.innerHTML = '<div class="map-loading">Не удалось загрузить карту. Проверьте интернет и обновите страницу (ответы сохранены).</div>'; }
}

function startWork() {
  const v = VARIANTS.find((x) => x.id === S.variant);
  $("#hWho").textContent = `${S.name} · ${S.cls} · вариант ${S.variant}`;
  app.innerHTML = `<section class="card so-intro">
      <div class="so-ribbon">📝 Суммативное оценивание · вариант ${S.variant}</div>
      <h2>${esc(TEST.module)}</h2>
      <p class="muted">${esc(TEST.subtitle)} · ${TEST.minutes} минут · максимум ${TEST.max} баллов</p>
      <div class="plan">${TEST.plan.map(([a, b]) => `<span><b>${a}</b>${b}</span>`).join("")}</div>
    </section>` + v.tasks.map(render).join("");
  bind(v);
  $("#bottomBar").hidden = false; $("#timer").hidden = false;
  $("#btnSubmit").onclick = askSubmit;
  active = true; finishing = false;
  tick(); clearInterval(timerId); timerId = setInterval(tick, 1000);
  updateProgress(); watchRecord();
  window.scrollTo(0, 0);
}

function bind(v) {
  const A = S.answers;
  const obj = (K) => (A[K] = A[K] && typeof A[K] === "object" && !Array.isArray(A[K]) ? A[K] : {});
  const setOn = (input) => input.closest(".opts, .tf-row")?.querySelectorAll(".opt, .pill").forEach((o) => o.classList.toggle("on", o.contains(input) && input.checked));
  app.querySelectorAll("input[type=radio]").forEach((r) => r.onchange = () => {
    const [K, id] = r.name.split("|"), t = v.tasks.find((x) => "t" + x.n === K);
    if (t.type === "mcq") obj(K)[id] = r.value;
    else { const o = obj(K); o[id] = o[id] || {}; o[id].v = r.value; r.closest(".tf-item").querySelector(".fix").hidden = r.value !== "F"; }
    setOn(r); changed();
  });
  app.querySelectorAll("[data-fix]").forEach((i) => i.oninput = () => { const [K, id] = i.dataset.fix.split("|"), o = obj(K); o[id] = o[id] || {}; o[id].fix = i.value; changed(); });
  app.querySelectorAll("[data-tab]").forEach((s) => s.onchange = () => {
    const [K, rid, ci] = s.dataset.tab.split("|"), o = obj(K);
    const t = v.tasks.find((x) => "t" + x.n === K);
    o[rid] = Array.isArray(o[rid]) ? o[rid] : t.cols.map(() => null);
    o[rid][Number(ci)] = s.value === "" ? null : Number(s.value); changed();
  });
  for (const [attr, fn] of [["data-map", (s) => s.dataset.map], ["data-cause", (s) => s.dataset.cause]])
    app.querySelectorAll(`[${attr}]`).forEach((s) => s.onchange = () => { const [K, id] = fn(s).split("|"); obj(K)[id] = s.value === "" ? null : Number(s.value); changed(); });
  app.querySelectorAll("[data-cell]").forEach((i) => i.oninput = () => { i.value = i.value.replace(/[^\d,.\-]/g, ""); const [K, id] = i.dataset.cell.split("|"); obj(K)[id] = i.value; changed(); });
  app.querySelectorAll("[data-text]").forEach((i) => i.oninput = () => { const [K, id] = i.dataset.text.split("|"); obj(K)[id] = i.value; changed(); });
  const wc = (K) => { const el = app.querySelector(`[data-wc="${K}"]`); if (el) { const n = String(A[K] || "").trim().split(/\s+/).filter(Boolean).length; el.textContent = n ? `Слов: ${n}` : ""; } };
  app.querySelectorAll("[data-open]").forEach((i) => { const K = i.dataset.open; wc(K); i.oninput = () => { A[K] = i.value; wc(K); changed(); }; });
  // последовательность ▲ ▼
  app.querySelectorAll("[data-ord]").forEach((ol) => ol.onclick = (e) => {
    const btn = e.target.closest("button"); if (!btn) return;
    const K = ol.dataset.ord, t = v.tasks.find((x) => "t" + x.n === K);
    const cur = orderNow(t).slice(), i = Number(btn.dataset.up ?? btn.dataset.dn), j = btn.dataset.up != null ? i - 1 : i + 1;
    if (j < 0 || j >= cur.length) return;
    [cur[i], cur[j]] = [cur[j], cur[i]];
    A[K] = cur;
    $("#task" + t.n).outerHTML = render(t);
    bind(v); changed();   // после перерисовки задания — заново навесить обработчики
  });
  for (const t of v.tasks.filter((x) => x.type === "map")) { const box = $("#mapBox" + t.n); if (box && !box.querySelector("svg")) drawMap(box, t); }
}

// ---------- сохранение ----------
function changed() {
  updateProgress();
  $("#savedState").textContent = "сохранение…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 2000);
}
async function saveNow() {
  if (!S || finishing) return;
  try {
    await update(ref(db, `${P}/${S.id}`), { answers: S.answers, updatedAt: serverTimestamp() });
    $("#savedState").textContent = "✓ сохранено";
  } catch (e) { $("#savedState").textContent = "⚠ нет связи, ответы сохранятся позже"; }
}
const filled = (x) => x !== undefined && x !== null && String(x).trim() !== "";
function countDone() {
  const v = VARIANTS.find((x) => x.id === S.variant), A = S.answers; let n = 0, all = 0;
  for (const t of v.tasks) {
    const a = A["t" + t.n];
    if (t.type === "mcq" || t.type === "tf") { all += t.items.length; for (const it of t.items) if (filled(t.type === "tf" ? a?.[it.id]?.v : a?.[it.id])) n++; }
    else if (t.type === "table") { all += t.rows.length * t.cols.length; for (const r of t.rows) n += (a?.[r.id] || []).filter(filled).length; }
    else if (t.type === "order") { all++; if (Array.isArray(a)) n++; }
    else if (t.type === "map") { all += t.markers.length; for (const m of t.markers) if (filled(a?.[m.letter])) n++; }
    else if (t.type === "cause") { all += t.causes.length; for (const c of t.causes) if (filled(a?.[c.id])) n++; }
    else if (t.type === "data") { const cells = t.rows.flat().filter((c) => typeof c === "object"); all += cells.length + 1; for (const c of cells) if (filled(a?.[c.in])) n++; if (filled(a?.ex)) n++; }
    else if (t.type === "open") { all++; if (filled(a)) n++; }
  }
  return [n, all];
}
function updateProgress() {
  const [n, all] = countDone();
  $("#progress").textContent = `Заполнено ответов: ${n} из ${all}`;
  return [n, all];
}

// ---------- таймер ----------
function tick() {
  const left = Math.max(0, S.deadline - Date.now());
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  const el = $("#timer");
  el.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  el.classList.toggle("low", left < 5 * 60000);
  if (left <= 0) finish("timeout");
}

// ---------- сдача ----------
function askSubmit() {
  const [n, all] = updateProgress();
  modal(`<h2>Сдать работу?</h2><p>Заполнено ответов: <b>${n} из ${all}</b>.${n < all ? " Некоторые ответы не заполнены." : ""}</p>
    <p class="muted">После сдачи изменить ответы будет нельзя.</p>
    <button class="btn" id="mYes">Да, сдать</button> <button class="btn ghost" id="mNo">Вернуться к работе</button>`);
  $("#mYes").onclick = () => finish("manual");
  $("#mNo").onclick = closeModal;
}

const REASONS = {
  manual: "Работа сдана.",
  timeout: "Время вышло — работа сдана автоматически.",
  tab: "Вы перешли на другую вкладку или свернули браузер — работа сдана автоматически.",
  blur: "Вы переключились на другое окно или программу — работа сдана автоматически.",
  split: "Экран был разделён или окно уменьшено — работа сдана автоматически.",
  close: "Страница была закрыта или обновлена — работа сдана автоматически.",
  device: "Работа продолжена на другом устройстве — здесь она закрыта.",
  teacher: "Работа завершена учителем.",
  blocked: "Работа остановлена учителем. Обратитесь к учителю.",
};

async function finish(reason, evType) {
  if (finishing || !S) return;
  const extra = {};
  if (evType && active) {
    S.viol = (S.viol || 0) + 1;
    extra.violations = S.viol;
    extra[`events/${push(ref(db, `${P}/${S.id}/events`)).key}`] = { type: evType, at: Date.now() };
  }
  finishing = true; active = false;
  clearInterval(timerId); clearTimeout(saveTimer); clearTimeout(blurTimer); clearTimeout(splitTimer);
  try {
    await update(ref(db, `${P}/${S.id}`), { answers: S.answers, status: "submitted", reason, submittedAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra });
  } catch (e) { console.error(e); }
  showDone(reason);
}

function showDone(reason) {
  active = false;
  closeModal();
  $("#bottomBar").hidden = true; $("#timer").hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  const auto = reason && reason !== "manual";
  app.innerHTML = `<div class="card center">
    <div class="so-ribbon">📝 Суммативное оценивание · география 12</div>
    <h2>${auto ? "⚠️ Работа сдана автоматически" : "✅ Работа сдана"}</h2>
    <p>${esc(REASONS[reason] || REASONS.manual)}</p>
    <p class="muted">${S ? esc(S.name) + ", " + esc(S.cls) + " · вариант " + S.variant : ""}</p>
    <p>Оценка и разбор появятся в вашей комнате TechLab после проверки. Эту вкладку можно закрыть.</p></div>`;
  watchRecord();
}

// учитель может разрешить продолжить, добавить время, завершить работу или «освободить» устройство
let unwatch = null;
function watchRecord() {
  if (!S || unwatch) return;
  unwatch = onValue(ref(db, `${P}/${S.id}`), (snap) => {
    const r = snap.val(); if (!r) return;
    if (r.dev && r.dev !== DEV && active) {   // работу забрали на другое устройство
      finishing = true; active = false; clearInterval(timerId); return showDone("device");
    }
    if (r.status === "in_progress" && !active) {
      if (r.dev && r.dev !== DEV) return;
      finishing = false; S.deadline = r.deadline; S.answers = r.answers || S.answers; S.viol = r.violations || S.viol; resume(r);
    } else if (r.status === "in_progress" && active && r.deadline && r.deadline !== S.deadline) {
      S.deadline = r.deadline;   // учитель добавил время — таймер сразу покажет новое
    } else if (r.status === "submitted" && active) {
      if (S?.answers) update(ref(db, `${P}/${S.id}`), { answers: S.answers }).catch(() => {});   // последние ответы — учителю
      finishing = true; active = false; clearInterval(timerId); showDone(r.reason || "teacher");
    }
  });
}

// =====================================================================
//  Защита
// =====================================================================
async function enterFullscreen() {
  try { if (document.documentElement.requestFullscreen && !document.fullscreenElement) await document.documentElement.requestFullscreen(); }
  catch (e) { /* браузер может не поддерживать */ }
}
function logViolation(type) {
  if (!S || !active) return;
  S.viol = (S.viol || 0) + 1;
  const evKey = push(ref(db, `${P}/${S.id}/events`)).key;
  update(ref(db, `${P}/${S.id}`), { violations: S.viol, [`events/${evKey}`]: { type, at: Date.now() } }).catch(() => {});
}
document.addEventListener("visibilitychange", () => { if (active && document.visibilityState === "hidden") finish("tab", "уход со вкладки / сворачивание"); });
window.addEventListener("blur", () => {
  if (!active) return;
  clearTimeout(blurTimer);
  blurTimer = setTimeout(() => { if (active && !document.hasFocus()) finish("blur", "переключение на другое окно"); }, 400);
});
window.addEventListener("focus", () => clearTimeout(blurTimer));
// разделённый экран: окно стало заметно уже экрана (Windows Snap, Android/iPad Split View)
window.addEventListener("resize", () => {
  if (!active) return;
  clearTimeout(splitTimer);
  splitTimer = setTimeout(() => {
    const sw = screen.availWidth || screen.width;
    if (active && sw > 0 && window.innerWidth < sw * 0.72) finish("split", "разделение экрана / уменьшение окна");
  }, 1500);
});
window.addEventListener("pagehide", () => { if (active) finish("close", "закрытие/обновление страницы"); });
window.addEventListener("beforeunload", (e) => { if (active) { e.preventDefault(); e.returnValue = ""; } });
document.addEventListener("fullscreenchange", () => {
  if (active && !document.fullscreenElement) {
    logViolation("выход из полноэкранного режима");
    modal(`<h2>Вернитесь в полноэкранный режим</h2>
      <p>Выход из полноэкранного режима зафиксирован. Помните: переход на другую вкладку, в другое окно или разделение экрана приведёт к автосдаче.</p>
      <button class="btn" id="mFs">Вернуться к работе</button>`);
    $("#mFs").onclick = async () => { closeModal(); await enterFullscreen(); };
  }
});
document.addEventListener("contextmenu", (e) => { if (active) e.preventDefault(); });
for (const ev of ["copy", "cut", "paste", "drop"]) {
  document.addEventListener(ev, (e) => {
    if (!active) return;
    e.preventDefault();
    if (ev !== "drop") logViolation(ev === "paste" ? "попытка вставки текста" : "попытка копирования");
  });
}
document.addEventListener("keydown", (e) => {
  if (!active) return;
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  const devtools = k === "f12" || (ctrl && e.shiftKey && ["i", "j", "c", "k"].includes(k)) || (ctrl && k === "u");
  const blocked = ctrl && ["c", "v", "x", "s", "p", "f", "g", "h", "o", "n", "t", "a"].includes(k);
  if (devtools || blocked) {
    if (k === "a" && e.target.matches("textarea, input")) return;   // выделить свой текст можно
    e.preventDefault(); e.stopPropagation();
    if (devtools) logViolation("попытка открыть инструменты разработчика");
  }
}, true);
document.addEventListener("keyup", (e) => { if (active && e.key === "PrintScreen") logViolation("снимок экрана (PrintScreen)"); });

// ---------- модальное окно ----------
function modal(html) {
  closeModal();
  const o = document.createElement("div"); o.className = "overlay"; o.id = "overlay";
  o.innerHTML = `<div class="card">${html}</div>`;
  document.body.appendChild(o);
}
function closeModal() { $("#overlay")?.remove(); }
