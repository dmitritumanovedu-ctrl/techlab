// Суммативная «Цифровое воспитание» · 6 класс · панель учителя:
// открыть работу, наблюдение в реальном времени, автопроверка, ОХ / Х / У / Н, смена варианта, PDF, CSV.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, get, set, update, remove, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "../../firebase-config.js";
import { enhanceResults } from "../../engine/restable.js?v=1";
import { QUAL, toGrade } from "../../engine/grading.js?v=5";
import { TEST, VARIANTS } from "./variants.js?v=2";
import { evaluate } from "./checks.js?v=1";

const ENTRY = { id: TEST.id, title: "Суммативное оценивание · Цифровое воспитание · 6 класс", path: "tech6/so1/", subject: "tech", grade: "6" };
const TEACHER_SIGN = "Т. Д.";
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => String(Math.round((Number(n) || 0) * 10) / 10).replace(".", ",");
const fmtTime = (ms) => ms ? new Date(ms).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : "—";
const fmtDay = (ms) => ms ? new Date(ms).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";
const app = $("#app"), dlg = $("#dlg");
const fb = initializeApp(firebaseConfig), db = getDatabase(fb), auth = getAuth(fb);
const P = `results/${TEST.id}`;
let RESULTS = {}, KEYS = null, filterCls = "", search = "", openId = null, unsub = [];
enhanceResults({ db, ref, update, path: P, records: () => RESULTS });

const qTag = (q) => `<span class="q q-${q[1]}" title="${esc(q[2])}">${q[1]}</span>`;
function ev(r) {
  const v = VARIANTS.find((x) => x.id === r.variant), k = KEYS?.variants?.[String(r.variant)];
  if (!v || !k) return null;
  return evaluate(TEST, v, r.answers || {}, k, QUAL);
}

// ---------- вход ----------
onAuthStateChanged(auth, async (user) => {
  unsub.forEach((u) => u()); unsub = [];
  if (!user) return showLogin();
  $("#who").innerHTML = `${esc(user.email)} · <a href="#" id="logout" style="color:#fff">выйти</a>`;
  $("#logout").onclick = (e) => { e.preventDefault(); signOut(auth); };
  try { KEYS = (await get(ref(db, `keys/${TEST.id}`))).val(); }
  catch (e) { app.innerHTML = `<div class="card center"><h2>Нет доступа</h2><p>Этот аккаунт не имеет прав учителя. Войдите тем же Google-аккаунтом, что и в Центре управления.</p></div>`; return; }
  if (!KEYS) return showKeysUpload();
  showDashboard();
});
function showLogin() {
  $("#who").textContent = "";
  app.innerHTML = `<div class="card center"><h2>Вход для учителя</h2><p class="muted">Войдите через свой Google-аккаунт учителя.</p><div class="err" id="err"></div>
    <button class="btn" id="go">Войти через Google</button></div>`;
  $("#go").onclick = async () => { try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch (e) { $("#err").textContent = "Не удалось войти: " + (e.code || e.message); } };
}
function showKeysUpload() {
  app.innerHTML = `<a class="backlink" href="../../teacher/">← Центр управления</a><div class="card center" style="max-width:640px"><h2>🔑 Загрузите ключи ответов</h2>
    <p>Для этой работы в базе ещё нет ключей. Выберите файл <code>keys-tech6-so1.json</code>, который прислал Claude.
      Файл хранится только у вас и в защищённой базе — на GitHub его загружать <b>нельзя</b>.</p>
    <input type="file" id="kf" accept=".json,application/json" style="margin:10px 0"><div class="err" id="kerr"></div></div>`;
  $("#kf").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return; $("#kerr").textContent = "Загружаю…";
    try {
      const j = JSON.parse(await f.text()), k = j.keys?.[TEST.id];
      if (!k?.variants) throw new Error("в файле нет ключей для этой работы.");
      if (Object.keys(k.variants).length !== VARIANTS.length) throw new Error(`в файле ${Object.keys(k.variants).length} вариантов, а в работе ${VARIANTS.length}.`);
      await set(ref(db, `keys/${TEST.id}`), k);
      $("#kerr").style.color = "#0B8A5A"; $("#kerr").textContent = "✓ Ключи загружены. Открываю…"; setTimeout(() => location.reload(), 800);
    } catch (err) { $("#kerr").textContent = "Ошибка: " + err.message; }
  };
}

// ---------- панель ----------
function showDashboard() {
  app.innerHTML = `<a class="backlink noprint" href="../../teacher/">← Центр управления</a>
  <div class="card pr-head"><h2 style="margin-bottom:4px">${esc(TEST.module)}</h2>
    <div class="muted">${esc(TEST.subtitle)} · ${VARIANTS.length} варианта · ${TEST.minutes} минут · ${TEST.dates} · 5 станций (${TEST.stations.map((s) => s.max).join(" + ")} = ${TEST.max} б.) + Мастерская (до +${TEST.bonusMax} бонус) · всё проверяется автоматически</div>
    <div class="muted" id="pinInfo" style="font-size:14px;margin-top:8px"></div>
    <div class="muted" style="font-size:14px;margin-top:6px">👁 <a href="index.html" target="_blank">Открыть работу в режиме просмотра</a> (на компьютере, где вы вошли как учитель) — можно пройти любой вариант, ничего не сохраняется.</div></div>
  <div class="toolbar" style="margin-bottom:14px">
    <label class="switch"><input type="checkbox" id="swOpen"> <span id="swText">Работа закрыта</span></label>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <select id="fCls" style="width:auto"><option value="">Все классы</option>${TEST.classes.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
      <input type="text" id="fSearch" placeholder="Поиск по фамилии" style="width:180px">
      <button class="btn small ghost" id="bPdf">📄 PDF класса</button><button class="btn small ghost" id="bCsv">Скачать CSV</button><button class="btn small ghost" id="bKeys" title="Загрузить файл ключей заново (если Claude прислал новый)">🔑 Ключи</button>
      <button class="btn small ghost" id="bStopAll" title="Звонок: сдать работы всех, кто ещё пишет (в выбранном классе)">⏹ Завершить у всех, кто пишет</button>
      <button class="btn small red" id="bClear">Очистить результаты</button></div></div>
  <div class="stats" id="stats" style="margin-bottom:14px"></div>
  <div class="table-wrap"><table class="res"><thead><tr><th>№</th><th>Ученик</th><th>Класс</th><th>Вар.</th><th>Станция</th><th>Статус</th><th>Нарушения</th><th>Дата · начало / сдано</th>
    ${TEST.stations.map((s) => `<th title="${esc(s.title)}">С${s.n}<br><small>/${s.max}</small></th>`).join("")}<th>★<br><small>/${TEST.bonusMax}</small></th><th>Итог</th><th>Квалификатив</th><th></th></tr></thead>
    <tbody id="tb"><tr><td colspan="18" class="muted">Ожидание работ…</td></tr></tbody></table></div>
  <p class="muted" style="font-size:14px">Квалификативы (общая шкала сайта, % от ${TEST.max} б.): ${QUAL.map(([p, c, n]) => `<b>${c}</b> (${n}) — от ${p}%`).join(" · ")}.
    Баллы станции = доля верно выполненных пунктов × максимум станции. «Вариант ↻» — сменить вариант ученику, пока он ничего не ответил.</p>`;
  const sw = $("#swOpen");
  unsub.push(onValue(ref(db, `settings/${TEST.id}/open`), (s) => { sw.checked = !!s.val();
    $("#swText").textContent = sw.checked ? "🟢 Работа открыта — ученики могут начинать" : "🔴 Работа закрыта — новые ученики не могут начать"; }));
  sw.onchange = async () => {
    await set(ref(db, `settings/${TEST.id}/open`), sw.checked);
    const cur = (await get(ref(db, "settings/current"))).val();
    if (sw.checked) await set(ref(db, "settings/current"), { ...ENTRY, at: Date.now() });
    else if (cur?.id === ENTRY.id) await remove(ref(db, "settings/current"));
  };
  unsub.push(onValue(ref(db, "settings/current"), (s) => { const c = s.val();
    $("#pinInfo").innerHTML = c ? (c.id === ENTRY.id ? "📌 Работа показана ученикам на стартовой странице в блоке «Сейчас на уроке» — после входа по коду они сразу видят её."
      : `📌 Сейчас на стартовой: <b>${esc(c.title)}</b>. Включите «Работа открыта», чтобы показать эту работу.`) : "Блок «Сейчас на уроке» пуст. Включите «Работа открыта» — работа появится у учеников на стартовой."; }));
  $("#fCls").onchange = (e) => { filterCls = e.target.value; renderTable(); };
  $("#fSearch").oninput = (e) => { search = e.target.value.toLowerCase(); renderTable(); };
  $("#bCsv").onclick = exportCsv;
  $("#bStopAll").onclick = async () => {
    const ids = rows().filter(([, r]) => r.status === "in_progress").map(([id]) => id);
    if (!ids.length) return alert("Сейчас никто не пишет.");
    if (!confirm(`Завершить работу у ${ids.length} учеников${filterCls ? " (" + filterCls + ")" : ""}? Их ответы сохранятся и будут проверены.`)) return;
    await Promise.all(ids.map((id) => update(ref(db, `${P}/${id}`), { status: "submitted", reason: "teacher", submittedAt: Date.now() }).catch(() => {})));
  };
  $("#bKeys").onclick = () => { if (!confirm("Загрузить файл ключей ответов заново? Нужен, только если Claude прислал новый файл ключей.")) return; unsub.forEach((u) => u()); unsub = []; showKeysUpload(); };
  $("#bPdf").onclick = () => { const ids = rows().filter(([, r]) => r.status === "submitted").map(([id]) => id).reverse(); if (!ids.length) return alert("Нет сданных работ."); printReports(ids); };
  $("#bClear").onclick = async () => { const n = Object.keys(RESULTS).length; if (!n) return;
    if (!confirm(`Удалить ВСЕ результаты (${n} шт.)? Сначала скачайте CSV и PDF. Это действие нельзя отменить.`)) return;
    if (prompt("Для подтверждения напишите слово УДАЛИТЬ") !== "УДАЛИТЬ") return; await remove(ref(db, P)); };
  unsub.push(onValue(ref(db, P), (snap) => {
    RESULTS = snap.val() || {}; for (const [id, r] of Object.entries(RESULTS)) r._id = id;
    renderTable(); syncResults(); if (openId && dlg.open) { if (!RESULTS[openId]) dlg.close(); else showCheck(openId); }
  }));
}

// итог — в базу: его видят Центр управления и комната ученика (квалификатив считается по %)
const lastSync = {};
function syncResults() {
  for (const [id, r] of Object.entries(RESULTS)) {
    if (r.status !== "submitted") continue;
    const e = ev(r); if (!e) continue;
    const items = [];
    e.stations.forEach((s) => s.blocks.forEach((b) => b.items.forEach((x) => { if (x.max) items.push({ l: `С${s.n}. ${x.label}`.slice(0, 300), s: x.pts, m: x.max, a: String(x.answer).slice(0, 300), k: String(x.key).slice(0, 300), c: "" }); })));
    const res = { total: e.total, max: e.max, grade: toGrade(e.total, e.max), qual: e.qual[1], complete: true, items: items.slice(0, 80) };
    res.sig = JSON.stringify([res.total, res.qual, items.length]);
    if (lastSync[id] === res.sig || r.result?.sig === res.sig) { lastSync[id] = res.sig; continue; }
    lastSync[id] = res.sig; update(ref(db, `${P}/${id}`), { result: res }).catch(() => {});
  }
}
function rows() {
  return Object.entries(RESULTS).filter(([, r]) => (!filterCls || r.cls === filterCls) && (!search || String(r.name).toLowerCase().includes(search)))
    .sort((a, b) => (b[1].startedAt || 0) - (a[1].startedAt || 0));
}
function statusTag(r) {
  if (r.status === "in_progress") return `<span class="tag run">⏳ пишет</span>`;
  const map = { manual: ["done", "✅ сдано"], timeout: ["warn", "⏰ время вышло"], tab: ["auto", "⚠ автосдача: вкладка"], blur: ["auto", "⚠ автосдача: другое окно"],
    close: ["auto", "⚠ автосдача: закрыл страницу"], teacher: ["warn", "завершено учителем"], blocked: ["auto", "⛔ заблокирован"] };
  const [c, t] = map[r.reason] || ["done", "сдано"]; return `<span class="tag ${c}">${t}</span>`;
}
const stName = (r) => { const n = Number(r.station ?? r.answers?.st ?? 0); return n >= 5 ? "★ Мастерская" : `${n + 1} · ${TEST.stations[n]?.title || ""}`; };
const fresh = (r) => r.status === "in_progress" && !(r.answers && Object.keys(r.answers).some((k) => k !== "st" && r.answers[k] && Object.keys(r.answers[k]).length)) && !(r.station > 0);

function renderTable() {
  const list = rows(), all = Object.values(RESULTS), sub = all.filter((r) => r.status === "submitted"), evs = sub.map(ev).filter(Boolean);
  const qd = QUAL.map(([, c]) => `${c} ${evs.filter((e) => e.qual[1] === c).length}`).join(" · ");
  $("#stats").innerHTML = [["Всего", all.length], ["Пишут", all.filter((r) => r.status === "in_progress").length], ["Сдали", sub.length],
    ["Автосдача", sub.filter((r) => ["tab", "blur", "close"].includes(r.reason)).length], ["ОХ · Х · У · Н", qd || "—"]].map(([l, n]) => `<div class="stat"><b>${n}</b>${l}</div>`).join("");
  const tb = $("#tb");
  if (!list.length) { tb.innerHTML = `<tr><td colspan="18" class="muted">Работ пока нет.</td></tr>`; return; }
  tb.innerHTML = list.map(([id, r], i) => {
    const e = ev(r), fin = r.status === "submitted";
    return `<tr><td>${list.length - i}</td><td><b>${esc(r.name)}</b></td><td>${esc(r.cls)}</td>
      <td>${r.variant}${fresh(r) ? ` <button class="btn small ghost" data-var="${id}" title="Сменить вариант (ученик ещё ничего не ответил)">↻</button>` : ""}</td>
      <td class="stn">${fin ? "—" : esc(stName(r))}</td><td>${statusTag(r)}</td><td>${r.violations ? `<span class="tag auto">${r.violations}</span>` : "0"}</td>
      <td data-sort="${r.submittedAt || r.startedAt || 0}" style="white-space:nowrap"><b>${fmtDay(r.startedAt)}</b><br><small>${fmtTime(r.startedAt)} / ${r.submittedAt ? fmtTime(r.submittedAt) : "…"}</small></td>
      ${e ? e.stations.map((s) => `<td>${fmt(s.score)}</td>`).join("") + `<td>${e.bonus.total}</td><td><b>${fmt(e.total)}</b></td><td>${qTag(e.qual)}${fin ? "" : `<br><small class="muted">сейчас</small>`}</td>`
        : `<td colspan="8" class="muted">нет ключей</td>`}
      <td style="white-space:nowrap"><button class="btn small" data-open="${id}">Открыть</button>${fin ? ` <button class="btn small ghost" data-pdf="${id}">📄 PDF</button>` : ""}
        ${fin && r.reason !== "manual" ? ` <button class="btn small" data-cont="${id}" title="Разрешить продолжить с сохранёнными ответами">↩ Продолжить</button>` : ""}
        ${!fin ? ` <button class="btn small ghost" data-add="${id}" title="Добавить 5 минут">+5 мин</button> <button class="btn small ghost" data-stop="${id}" title="Завершить работу сейчас">⏹</button>` : ""}
        <button class="btn small red" data-del="${id}" title="Удалить">✕</button></td></tr>`;
  }).join("");
  tb.querySelectorAll("[data-open]").forEach((b) => b.onclick = () => showCheck(b.dataset.open));
  tb.querySelectorAll("[data-pdf]").forEach((b) => b.onclick = () => printReports([b.dataset.pdf]));
  // ↩ Продолжить: ученик возвращается к своим ответам (страница ученика откроется сама); если время вышло — +5 минут
  tb.querySelectorAll("[data-cont]").forEach((b) => b.onclick = async () => { const r = RESULTS[b.dataset.cont]; if (!r) return;
    if (!confirm(`Разрешить ${r.name} продолжить работу? Ответы сохранятся. Если время вышло, будет добавлено 5 минут.`)) return;
    delete lastSync[b.dataset.cont];
    await update(ref(db, `${P}/${b.dataset.cont}`), { status: "in_progress", reason: null, submittedAt: null, result: null, deadline: Math.max(r.deadline || 0, Date.now() + 5 * 60000) }); });
  tb.querySelectorAll("[data-add]").forEach((b) => b.onclick = async () => { const r = RESULTS[b.dataset.add]; if (!r) return;
    await update(ref(db, `${P}/${b.dataset.add}`), { deadline: Math.max(r.deadline || 0, Date.now()) + 5 * 60000 }); });
  tb.querySelectorAll("[data-stop]").forEach((b) => b.onclick = async () => { const r = RESULTS[b.dataset.stop]; if (!r) return;
    if (!confirm(`Завершить работу ${r.name} сейчас? Ответы сохранятся и будут проверены.`)) return;
    await update(ref(db, `${P}/${b.dataset.stop}`), { status: "submitted", reason: "teacher", submittedAt: Date.now() }); });
  tb.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => { const r = RESULTS[b.dataset.del];
    if (confirm(`Удалить работу «${r?.name}»? Ученик сможет начать заново.`)) await remove(ref(db, `${P}/${b.dataset.del}`)); });
  tb.querySelectorAll("[data-var]").forEach((b) => b.onclick = async (ev0) => { ev0.stopPropagation();
    const r = RESULTS[b.dataset.var]; const nv = (r.variant % VARIANTS.length) + 1;
    if (confirm(`Выдать ученику ${r.name} вариант ${nv} вместо ${r.variant}?`)) await update(ref(db, `${P}/${b.dataset.var}`), { variant: nv, answers: { st: 0 }, station: 0 }); });
}

// ---------- одна работа ----------
function detailHtml(r, e) {
  return e.stations.map((s) => `<div class="st-h"><b>Станция ${s.n}. ${esc(s.title)}</b><span>${fmt(s.score)} / ${s.max} б. <small class="muted">(${fmt(s.raw)} из ${s.rawMax} пунктов)</small></span></div>
    ${s.blocks.map((b) => `<div class="table-wrap"><table class="res calc-t"><thead><tr><th>${esc(b.title)}</th><th>Ответ ученика</th><th>Верно</th><th></th></tr></thead><tbody>
      ${b.items.map((x) => `<tr><td>${esc(x.label)}</td><td>${esc(x.answer) || '<span class="muted">—</span>'}</td><td>${esc(x.key)}</td><td class="${x.ok ? "ok" : "bad"}">${x.max ? (x.ok ? "✓" : "✗") : "—"}</td></tr>`).join("")}
      </tbody></table></div>`).join("")}`).join("")
    + `<div class="st-h"><b>★ Мастерская (бонус)</b><span>${e.bonus.total} / ${TEST.bonusMax} б.</span></div>
    <div class="table-wrap"><table class="res calc-t"><tbody>${e.bonus.parts.map(([l, p, m]) => `<tr><td>${esc(l)}</td><td class="${p ? "ok" : "bad"}">${p} / ${m}</td></tr>`).join("")}</tbody></table></div>`;
}
function showCheck(id) {
  const r = RESULTS[id]; if (!r) return; openId = id;
  const e = ev(r); if (!e) return alert("Нет ключей для этого варианта.");
  const fin = r.status === "submitted", evs = Object.values(r.events || {}).sort((a, b) => a.at - b.at), top = dlg.open ? dlg.scrollTop : 0;
  dlg.innerHTML = `<div class="dlg-head"><b>${esc(r.name)} · ${esc(r.cls)} · вариант ${r.variant}</b><span style="display:flex;gap:6px;flex-wrap:wrap">
      ${fin ? `<button class="btn small ghost" id="dPdf">📄 PDF</button>` : ""}<button class="btn small ghost" id="dClose">Закрыть ✕</button></span></div>
    <div class="dlg-body"><div class="sum-line">${statusTag(r)} · ${fmtDay(r.startedAt)} · начало ${fmtTime(r.startedAt)} · сдано ${fmtTime(r.submittedAt)} · нарушений: ${r.violations || 0}
      · <b>Итог: ${fmt(e.total)} / ${e.max}</b> (${Math.round(e.pct)}%) · ${qTag(e.qual)}${fin ? "" : " <span class='tag run'>работа ещё идёт</span>"}</div>
      ${evs.length ? `<div class="events">⚠ ${evs.map((x) => `${fmtTime(x.at)} — ${esc(x.type)}`).join("; ")}</div>` : ""}${detailHtml(r, e)}</div>`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = top;
  $("#dClose").onclick = () => { openId = null; dlg.close(); };
  $("#dPdf")?.addEventListener("click", () => printReports([id]));
}

// ---------- PDF и CSV ----------
function reportOf(r) {
  const e = ev(r); if (!e) return "";
  const auto = { tab: "переход на другую вкладку", blur: "переход в другое окно", close: "закрытие страницы", timeout: "время вышло", teacher: "завершено учителем", blocked: "остановлено учителем" }[r.reason];
  return `<section><div class="top"><div><div class="rib">🏁 Суммативное оценивание · Технологическое воспитание · 6 класс</div><h1>${esc(TEST.module)}</h1>
      <div class="meta"><b>${esc(r.name)}</b> · ${esc(r.cls)} · вариант ${r.variant} · ${fmtDay(r.submittedAt || r.startedAt)}</div>${auto ? `<div class="warn">⚠ Работа завершена: ${auto}.</div>` : ""}</div>
      <div class="gr"><b>${e.qual[1]}</b><span>${fmt(e.total)} / ${e.max} б.</span></div></div>
    <table class="sum"><tr>${e.stations.map((s) => `<td><b>${s.n}. ${esc(s.title)}</b><br>${fmt(s.score)} / ${s.max}</td>`).join("")}<td><b>★ Мастерская</b><br>+${e.bonus.total} / ${TEST.bonusMax}</td></tr></table>
    ${e.stations.map((s) => `<div class="qa"><div class="qh"><span class="qn">${s.n}</span><span class="qt">${esc(s.title)}</span><span class="qp">${fmt(s.score)} / ${s.max}</span></div>
      <table class="d">${s.blocks.flatMap((b) => b.items).map((x) => `<tr><td class="l">${esc(x.label)}</td><td class="${x.ok ? "g" : "b"}">${esc(x.answer) || "—"}</td><td>${x.ok || !x.max ? "" : "верно: " + esc(x.key)}</td><td class="p">${x.max ? (x.ok ? "✓" : "✗") : ""}</td></tr>`).join("")}</table></div>`).join("")}
    <div class="foot"><span>Квалификативы: ${QUAL.map(([p, c]) => `${c} — от ${p}%`).join(" · ")}</span><span>Проверил: ${esc(TEACHER_SIGN)}</span></div></section>`;
}
function printReports(ids) {
  const w = window.open("", "_blank"); if (!w) return alert("Браузер заблокировал новое окно. Разрешите всплывающие окна для этого сайта.");
  w.document.write(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>СО · Цифровое воспитание · 6 класс</title>
  <style>@page{size:A4;margin:11mm}body{margin:0;font-family:Arial,sans-serif;color:#0B1A3B;font-size:10.5px;line-height:1.3}section{page-break-after:always}
  .top{display:flex;gap:14px;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #3730A3;padding-bottom:8px;margin-bottom:8px}
  .rib{display:inline-block;background:#FDECEE;color:#C2253B;font-weight:800;font-size:10px;text-transform:uppercase;padding:3px 10px;border-radius:999px}
  h1{font-size:15px;margin:5px 0 3px}.meta{font-size:12px}.warn{color:#C2253B;font-weight:700;margin-top:3px}
  .gr{flex:none;width:84px;height:84px;border-radius:50%;border:4px solid #3730A3;display:flex;flex-direction:column;align-items:center;justify-content:center}
  .gr b{font-size:30px;line-height:1;color:#3730A3}.gr span{font-size:10px;color:#556A92;font-weight:700}
  table.sum{width:100%;border-collapse:collapse;margin-bottom:6px}table.sum td{border:1px solid #DCE4F2;padding:4px;text-align:center;font-size:10px}
  .qa{border:1px solid #DCE4F2;border-radius:8px;padding:5px 8px;margin:5px 0;break-inside:avoid}.qh{display:flex;gap:7px;align-items:baseline;margin-bottom:3px}
  .qn{background:#3730A3;color:#fff;border-radius:6px;padding:0 6px;font-weight:800}.qt{flex:1;font-weight:800}.qp{font-weight:800;color:#3730A3}
  table.d{width:100%;border-collapse:collapse;font-size:9.6px}table.d td{border-top:1px solid #EEF2F8;padding:2px 4px;vertical-align:top}
  td.l{width:50%}td.p{text-align:right;font-weight:800}td.g{color:#0B8A5A;font-weight:700}td.b{color:#C2253B;font-weight:700}
  .foot{display:flex;justify-content:space-between;gap:10px;margin-top:8px;color:#556A92;font-size:9.5px}
  .hint{background:#E8EDFF;color:#1B3F9E;padding:10px 14px;border-radius:8px;margin-bottom:12px;font-size:13px}@media print{.hint{display:none}}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head>
  <body><div class="hint">Чтобы сохранить PDF: в окне печати выберите «Сохранить как PDF».</div>${ids.map((id) => reportOf(RESULTS[id])).join("")}</body></html>`);
  w.document.close(); setTimeout(() => w.print(), 600);
}
function exportCsv() {
  const lines = [["Ученик", "Класс", "Вариант", "Статус", "Нарушения", ...TEST.stations.map((s) => `С${s.n} ${s.title} (/${s.max})`), "Мастерская (/10)", "Итог", "Макс.", "%", "Квалификатив"]];
  for (const [, r] of rows().reverse()) { if (r.status !== "submitted") continue; const e = ev(r); if (!e) continue;
    lines.push([r.name, r.cls, r.variant, r.reason || "", r.violations || 0, ...e.stations.map((s) => fmt(s.score)), e.bonus.total, fmt(e.total), e.max, Math.round(e.pct), e.qual[1]]); }
  const csv = "﻿" + lines.map((l) => l.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `so-tech6-cifrovoe-vospitanie-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
}
