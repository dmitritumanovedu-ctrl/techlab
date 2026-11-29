// =====================================================================
//  TechLab · верх комнаты ученика и кабинета родителя (новый вид)
//    • объявление класса (жёлтая полоса)
//    • 🏠 Домашнее задание (коралловая карточка) — с сервера «TechLab — Домашние задания»
//      (Apps Script, адрес в homework/config.js); «Отметить сделано» → Firebase hwDone/<id>/<код>
//    • 💬 Сообщения — учителя ученика, канал класса (engine/chat.js)
//    • кнопки уроков класса (если учитель их добавил)
//  Родитель видит то же самое, но только для просмотра: кто сделал, кто нет.
// =====================================================================
import { firebaseConfig } from "../firebase-config.js";
import { readDb, cacheGet, cachePut } from "./fbrest.js?v=1";
import { LANG } from "./i18n.js?v=1";
import { clsKey } from "./people.js?v=4";
import { SUBJECTS } from "../tests.js?v=9";
import { teachersFor, unreadCount, openChat, esc } from "./chat.js?v=2";
import { myGroups, GTYPES } from "./groups.js?v=1";

const BASE = String(firebaseConfig.databaseURL || "").replace(/\/+$/, "");
const L3 = (ru, ro, en) => ({ ru, ro, en })[LANG] || ru;
const LOC = LANG === "ro" ? "ro-RO" : LANG === "en" ? "en-GB" : "ru-RU";
const HW_FALLBACK = "https://script.google.com/macros/s/AKfycbxDF9SXPh_uNT5egXsMH3NIQc6XFQ3Eb6Hbm6OGONLnEvlfTdZypWRd73xNEmu3r6rJ/exec";
const hwApi = () => (window.TECHLAB_HW_API && String(window.TECHLAB_HW_API).indexOf("http") === 0 ? window.TECHLAB_HW_API : HW_FALLBACK);

// «11 «А»» → «11А» (так класс записан на сервере домашних заданий)
export const hwKlass = (cls) => String(cls || "").toUpperCase().replace(/[^0-9A-ZА-ЯЁ]/g, "").replace(/[ABVG]/g, (c) => ({ A: "А", B: "Б", V: "В", G: "Г" })[c] || c);
const idOf = (it) => String(it.id || ("h" + [...String(it.created || "") + String(it.title || "")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36))).replace(/[.#$/\[\]]/g, "_");
const day0 = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const fmtDay = (s) => { const d = new Date(s); return isNaN(d) ? String(s || "") : d.toLocaleDateString(LOC, { day: "numeric", month: "long" }); };
function dueBadge(due) {
  if (!due) return "";
  const diff = Math.round((day0(due) - day0(new Date())) / 864e5);
  if (diff < 0) return `<span class="t3-due late">${esc(L3("срок прошёл", "termen expirat", "past due"))} · ${esc(fmtDay(due))}</span>`;
  const txt = diff === 0 ? L3("сдать сегодня", "azi", "due today") : diff === 1 ? L3("сдать завтра", "mâine", "due tomorrow") : L3("до ", "până la ", "due ") + fmtDay(due);
  return `<span class="t3-due${diff <= 2 ? " soon" : ""}">${esc(txt)}</span>`;
}

// ---------- данные ----------
const MEM = {};               // кэш на время открытой страницы
async function loadHw(klass) {
  const k = "hw_" + klass;
  if (MEM[k] && Date.now() - MEM[k].at < 90e3) return MEM[k].items;
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(hwApi() + "?action=list&klass=" + encodeURIComponent(klass), { signal: ctrl.signal });
    const d = await r.json();
    if (!d || !d.ok) throw new Error(d && d.error || "hw");
    const items = (d.items || []).map((it) => ({ ...it, _id: idOf(it) }));
    MEM[k] = { at: Date.now(), items }; cachePut(k, items);
    return items;
  } finally { clearTimeout(tm); }
}
const doneKey = (code) => "techlab_hwdone_" + code;
const localDone = (code) => { try { return JSON.parse(localStorage.getItem(doneKey(code)) || "{}"); } catch (e) { return {}; } };
const saveLocalDone = (code, m) => { try { localStorage.setItem(doneKey(code), JSON.stringify(m)); } catch (e) {} };
async function loadDone(code, items) {
  const local = localDone(code);
  const res = await Promise.all(items.filter((i) => i.type === "homework").map((i) => readDb(`hwDone/${i._id}/${code}`, { tries: 1, timeout: 3500 }).then((v) => [i._id, v]).catch(() => [i._id, undefined])));
  const out = { ...local };
  for (const [id, v] of res) if (v !== undefined) { if (v) out[id] = v.at || Date.now(); else delete out[id]; }
  return out;
}

// ---------- разметка ----------
function hwCard(items, done, { kind, subjOf }) {
  const hw = items.filter((i) => i.type === "homework").sort((a, b) => String(a.due || "9").localeCompare(String(b.due || "9")));
  const fresh = Date.now() - 3 * 864e5;
  const open = hw.filter((h) => !done[h._id]).length;
  return `<div class="t3-card co" id="t3Hw"><div class="t3-ch"><span class="t3-ic">🏠</span><h2>${esc(L3("Домашнее задание", "Tema pentru acasă", "Homework"))}</h2>
      ${open ? `<span class="t3-badge">${open} ${esc(L3("не сделано", "nefăcute", "to do"))}</span>` : ""}<span style="flex:1"></span>
      <button type="button" class="t3-btn ghost sm" data-hw-reload>↻ ${esc(L3("Обновить", "Actualizează", "Refresh"))}</button></div>
    ${hw.length ? `<div class="t3-hw-list">${hw.map((h) => {
      const isDone = !!done[h._id];
      return `<article class="t3-hw${isDone ? " is-done" : ""}"><div><div class="meta">${h.subject ? `<span class="t3-tag">${esc(h.subject)}</span>` : ""}${new Date(h.created).getTime() > fresh ? `<span class="t3-tag new">${esc(L3("новое", "nou", "new"))}</span>` : ""}</div>
        <h4>${esc(h.title || L3("Задание", "Sarcină", "Task"))}</h4></div><div>${dueBadge(h.due)}</div>
        ${h.text ? `<div class="tx">${esc(h.text)}</div>` : ""}
        <div class="acts">${h.fileUrl ? `<a class="t3-link" href="${esc(h.fileUrl)}" target="_blank" rel="noopener">📎 ${esc(h.fileName || L3("Файл к заданию", "Fișierul temei", "Attached file"))}</a>` : ""}
          ${kind === "st" ? `<button type="button" class="t3-done${isDone ? " on" : ""}" data-done="${esc(h._id)}" aria-pressed="${isDone}">${isDone ? "✓ " + esc(L3("Сделано", "Făcut", "Done")) : esc(L3("Отметить «сделано»", "Marchează „făcut”", "Mark as done"))}</button>
            <button type="button" class="t3-link" data-ask="${esc(h._id)}">💬 ${esc(L3("Задать вопрос", "Pune o întrebare", "Ask a question"))}</button>`
          : `<span class="t3-tag" style="${isDone ? "background:var(--t3-green);color:#fff" : ""}">${isDone ? "✓ " + esc(L3("ребёнок отметил «сделано»", "copilul a marcat „făcut”", "marked done")) : esc(L3("ещё не отмечено", "încă nemarcat", "not marked yet"))}</span>`}</div></article>`;
    }).join("")}</div>` : `<div class="t3-empty">${esc(L3("Домашних заданий нет. Отдыхай! 🎉", "Nu sunt teme. Odihnește-te! 🎉", "No homework. Enjoy! 🎉"))}</div>`}
  </div>`;
}
function chatCard(teachers, unread, kind, groups = []) {
  return `<div class="t3-card" id="t3Msg"><div class="t3-ch"><span class="t3-ic">💬</span><h2>${esc(L3("Сообщения", "Mesaje", "Messages"))}</h2>${unread ? `<span class="t3-badge" style="background:var(--t3-coral)">${unread}</span>` : ""}</div>
    <div class="t3-teachers">${groups.slice(0, 3).map((g) => `<button type="button" class="t3-tch" data-grp="${esc(g.gid)}"><span class="t3-av" style="background:${(GTYPES[g.type] || GTYPES.st).color}">${(GTYPES[g.type] || GTYPES.st).icon}</span>
      <span><b>${esc(g.title)}</b><small>${esc(g.lastText || (GTYPES[g.type] || GTYPES.st).name)}</small></span>${g.unread ? `<span class="un">${esc(L3("новое", "nou", "new"))}</span>` : ""}</button>`).join("")}${teachers.slice(0, 4).map((t) => `<button type="button" class="t3-tch" data-tch="${esc(t.uid)}"><span class="t3-av">${esc(String(t.name || "?").split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase())}</span>
      <span><b>${esc(t.name)}</b><small>${esc(t.subjNames || L3("учитель", "profesor", "teacher"))}</small></span>${t.unread ? `<span class="un">${esc(L3("новое", "nou", "new"))}</span>` : ""}</button>`).join("")
      || `<div class="t3-empty">${esc(L3("Учителя ещё не включили сообщения.", "Profesorii nu au activat mesajele.", "Teachers haven't enabled messages yet."))}</div>`}</div>
    <button type="button" class="t3-btn" data-chat style="margin-top:10px;width:100%;justify-content:center">${esc(kind === "pa" ? L3("Написать учителю", "Scrie profesorului", "Write to the teacher") : L3("Открыть сообщения", "Deschide mesajele", "Open messages"))}</button></div>`;
}
function lessonsCard(items) {
  const ls = items.filter((i) => i.type === "lesson" && i.fileUrl);
  if (!ls.length) return "";
  return `<div class="t3-card sk"><div class="t3-ch"><span class="t3-ic">▶</span><h2>${esc(L3("Уроки класса", "Lecțiile clasei", "Class lessons"))}</h2></div>
    <div class="t3-lessons">${ls.slice(0, 6).map((l) => `<a class="t3-lesson" href="${esc(l.fileUrl)}"><small>${esc(l.subject || "")}</small>${esc(l.title)}</a>`).join("")}</div></div>`;
}
function annStrip(items) {
  const a = items.filter((i) => i.type === "announce").sort((x, y) => String(y.created).localeCompare(String(x.created)))[0];
  return a ? `<div class="t3-ann t3-full">📣 <b>${esc(L3("Объявление", "Anunț", "Announcement"))}${a.title ? ": " + esc(a.title) : ""}</b> ${esc(a.text || "")}</div>` : "";
}
const subjNameOf = (sid) => SUBJECTS.find((s) => s.id === sid)?.name || sid;

// ---------- общая отрисовка ----------
async function mountRoom(host, { kind, code, name, cls, child, readOnlyCode }) {
  const klass = hwKlass(cls);
  const ck = "hw_" + klass;
  let groups = [], items = cacheGet(ck, 2 * 864e5) || [], done = localDone(readOnlyCode || code), teachers = cacheGet("tch_" + clsKey(cls), 864e5) || [], unread = 0, err = "";
  const meCode = code;
  const draw = () => {
    if (!host.isConnected) return;
    host.innerHTML = annStrip(items) + hwCard(items, done, { kind }) + `<div style="display:flex;flex-direction:column;gap:14px">${chatCard(teachers, unread, kind, groups)}${lessonsCard(items)}</div>` +
      (err ? `<div class="t3-full t3-muted">⚠ ${esc(err)}</div>` : "");
    bind();
  };
  const ann = () => items.filter((i) => i.type === "announce");
  const meObj = { code: meCode, name, cls, kind, child };
  const chat = (opt = {}) => openChat({ me: meObj, teachers, groups, ann: ann(), ...opt, onClose: () => refreshUnread() });
  function bind() {
    host.querySelectorAll("[data-done]").forEach((b) => (b.onclick = () => toggleDone(b.dataset.done)));
    host.querySelectorAll("[data-ask]").forEach((b) => (b.onclick = () => {
      const h = items.find((i) => i._id === b.dataset.ask);
      const match = teachers.find((t) => (t.subj || []).some((sid) => h && h.subject && subjNameOf(sid).toLowerCase() === String(h.subject).toLowerCase()));
      chat({ ctx: { hw: { id: h?._id, title: h?.title, subject: h?.subject } }, pick: match?.uid || null });
    }));
    host.querySelectorAll("[data-tch]").forEach((b) => (b.onclick = () => chat({ pick: b.dataset.tch })));
    host.querySelectorAll("[data-grp]").forEach((b) => (b.onclick = () => chat({ pickGroup: b.dataset.grp })));
    const c = host.querySelector("[data-chat]"); if (c) c.onclick = () => chat();
    const r = host.querySelector("[data-hw-reload]"); if (r) r.onclick = () => { delete MEM[ck]; refresh(); };
  }
  async function toggleDone(id) {
    const on = !done[id];
    if (on) done[id] = Date.now(); else delete done[id];
    saveLocalDone(code, done); draw();
    try {
      await fetch(`${BASE}/hwDone/${encodeURIComponent(id)}/${encodeURIComponent(code)}.json`, { method: "PUT",
        body: JSON.stringify(on ? { at: { ".sv": "timestamp" }, name: name || "", cls: cls || "" } : null) });
    } catch (e) { /* отметка останется на этом устройстве */ }
  }
  async function refreshUnread() {
    try { unread = await unreadCount(meCode, teachers, groups); draw(); } catch (e) {}
  }
  async function refresh() {
    err = "";
    try { items = await loadHw(klass); } catch (e) { err = L3("Домашку не удалось обновить — показаны сохранённые данные.", "Temele nu s-au actualizat.", "Couldn't refresh homework — showing saved data."); }
    try { done = await loadDone(readOnlyCode || code, items); } catch (e) {}
    try {
      const fresh = await teachersFor(clsKey(cls));
      if (fresh.length || !teachers.length) teachers = fresh;      // нет связи — оставляем сохранённый список
      teachers.forEach((t) => (t.subjNames = (t.subj || []).map(subjNameOf).join(", ")));
      if (fresh.length) cachePut("tch_" + clsKey(cls), teachers);
    } catch (e) {}
    try { groups = await myGroups(meCode); } catch (e) {}
    try { unread = await unreadCount(meCode, teachers, groups); } catch (e) {}
    draw();
  }
  teachers.forEach((t) => (t.subjNames = (t.subj || []).map(subjNameOf).join(", ")));
  draw();
  refresh();
}

// ---------- ученик: вызывается в конце center() на стартовой ----------
let STUDENT_HOST = null;
export function studentRoom(S, box) {
  if (!S || !box) return;
  const gc = box.querySelector(".gc");
  // center() перерисовывает комнату часто — переносим уже готовый блок, а не грузим заново
  if (STUDENT_HOST && STUDENT_HOST.dataset.code === S.code) {
    if (gc) gc.insertBefore(STUDENT_HOST, gc.querySelector(".gc-grid")); else box.prepend(STUDENT_HOST);
    return;
  }
  STUDENT_HOST = document.createElement("section");
  STUDENT_HOST.className = "t3-room"; STUDENT_HOST.dataset.code = S.code;
  if (gc) gc.insertBefore(STUDENT_HOST, gc.querySelector(".gc-grid")); else box.prepend(STUDENT_HOST);
  mountRoom(STUDENT_HOST, { kind: "st", code: S.code, name: S.name, cls: S.cls });
}

// ---------- родитель: вызывается после отрисовки кабинета ----------
// pcode — код родителя (P…), scode — код ребёнка (S…), R — запись ученика {name, cls}
export function parentRoom({ pcode, scode, R }, app) {
  if (!app || !R) return;
  const host = document.createElement("section");
  host.className = "t3-room";
  const h1 = app.querySelector(".p-h1");
  if (h1 && h1.nextSibling) app.insertBefore(host, h1.nextSibling); else app.prepend(host);
  mountRoom(host, { kind: "pa", code: pcode, name: L3("Родитель", "Părinte", "Parent") + ": " + (R.name || ""), cls: R.cls, child: R.name || "", readOnlyCode: scode });
}
