// =====================================================================
//  TechLab · сообщения ученик/родитель ↔ учитель (сторона ученика и родителя)
//
//  Данные в Firebase (правила — в файле firebase-rules-chat.json):
//    chat/teachers/<uid>        = { name, hours }            — учитель (пишет стол учителя)
//    chat/msgs/<tid>/<id>       = { from: "u"|"t", text, at, hw? }
//    chat/meta/<tid>            = { lastAt, lastFrom, lastText }
//    chat/inbox/<uid>/<tid>     = { name, cls, kind, lastAt, lastText, unread }  — входящие учителя
//    chat/reports/<id>          = { tid, at, who }            — «Пожаловаться»
//  tid = <код ученика или родителя>~<uid учителя>. Код известен только самому ученику
//  (родителю) и учителю, поэтому чужую переписку не открыть.
//  Ученики друг другу не пишут. «Канал класса» — объявления учителя (только чтение).
// =====================================================================
import { firebaseConfig } from "../firebase-config.js";
import { readDb } from "./fbrest.js?v=1";
import { LANG } from "./i18n.js?v=1";

const BASE = String(firebaseConfig.databaseURL || "").replace(/\/+$/, "");
const L3 = (ru, ro, en) => ({ ru, ro, en })[LANG] || ru;
const LOC = LANG === "ro" ? "ro-RO" : LANG === "en" ? "en-GB" : "ru-RU";
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const tidOf = (code, uid) => `${code}~${uid}`;
const enc = (p) => String(p).split("/").filter(Boolean).map(encodeURIComponent).join("/");
const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
const COLORS = ["#2B4BEE", "#22B573", "#8E5CF7", "#FF6B4A", "#1FA8F0", "#E0A100"];
const colorOf = (s) => COLORS[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

async function rest(method, path, body) {
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(`${BASE}/${enc(path)}.json`, { method, body: JSON.stringify(body), signal: ctrl.signal });
    if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
    return await r.json();
  } finally { clearTimeout(tm); }
}

// ---------- прочитано / не прочитано (хранится на этом устройстве) ----------
const SEEN = "techlab_chat_seen";
const seenMap = () => { try { return JSON.parse(localStorage.getItem(SEEN) || "{}"); } catch (e) { return {}; } };
const markSeen = (tid, at) => { try { const m = seenMap(); m[tid] = Math.max(m[tid] || 0, at || Date.now()); localStorage.setItem(SEEN, JSON.stringify(m)); } catch (e) {} };

// ---------- учителя ученика ----------
// settings/classTeachers/<класс>/<предмет>/<uid> = {name}; если пусто — все учителя, открывшие сообщения
export async function teachersFor(clsK) {
  const [ct, all] = await Promise.all([readDb(`settings/classTeachers/${clsK}`, { tries: 2 }).catch(() => null), readDb("chat/teachers", { tries: 2 }).catch(() => null)]);
  const map = {};
  for (const [sid, list] of Object.entries(ct || {})) for (const [uid, x] of Object.entries(list || {})) {
    if (!x) continue;
    (map[uid] = map[uid] || { uid, name: x.name || "", subj: [] }).subj.push(sid);
  }
  for (const [uid, x] of Object.entries(all || {})) {
    if (map[uid]) { map[uid].hours = x?.hours || ""; map[uid].name = map[uid].name || x?.name || ""; map[uid].open = true; }
  }
  let list = Object.values(map);
  if (!list.length) list = Object.entries(all || {}).map(([uid, x]) => ({ uid, name: x?.name || L3("Учитель", "Profesor", "Teacher"), subj: [], hours: x?.hours || "", open: true }));
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

// Сколько непрочитанных ответов учителей (для значка)
export async function unreadCount(code, teachers) {
  const seen = seenMap(); let n = 0;
  const metas = await Promise.all(teachers.map((t) => readDb(`chat/meta/${tidOf(code, t.uid)}`, { tries: 1 }).catch(() => null)));
  metas.forEach((m, i) => { const tid = tidOf(code, teachers[i].uid); teachers[i].unread = !!(m && m.lastFrom === "t" && m.lastAt > (seen[tid] || 0)); if (teachers[i].unread) n++; });
  return n;
}

// ---------- окно сообщений ----------
// me = { code, name, cls, kind: "st"|"pa", child? }; teachers = teachersFor(); ann = объявления класса; ctx = { hw: {id,title,subject} }
export function openChat({ me, teachers, ann = [], ctx = null, pick = null, onClose = null }) {
  if (document.querySelector(".t3-chat-ov")) return;
  const ov = document.createElement("div");
  ov.className = "t3-chat-ov";
  ov.innerHTML = `<div class="t3-chat" role="dialog" aria-modal="true" aria-label="${esc(L3("Сообщения", "Mesaje", "Messages"))}">
    <div class="t3-chat-l"><div class="hd"><b>${esc(L3("Сообщения", "Mesaje", "Messages"))}</b><button type="button" class="t3-x" data-x>✕</button></div>
      <div class="ls" id="t3Ls"></div>
      <div class="note">${esc(me.kind === "pa" ? L3("Вы пишете учителям вашего ребёнка. Переписка видна учителю и администратору.", "Scrieți profesorilor copilului.", "You're writing to your child's teachers.")
        : L3("Писать можно только учителям. Будь вежлив — переписку видит учитель и администратор.", "Poți scrie doar profesorilor.", "You can only write to teachers."))}</div></div>
    <div class="t3-chat-r" id="t3R"><div class="t3-msgs"><div class="t3-empty">${esc(L3("Выберите учителя слева.", "Alegeți profesorul din stânga.", "Choose a teacher on the left."))}</div></div></div></div>`;
  document.body.appendChild(ov);
  const box = ov.querySelector(".t3-chat");
  let cur = null, timer = null, hw = ctx?.hw || null;
  const close = () => { clearInterval(timer); ov.remove(); document.removeEventListener("keydown", onKey); if (onClose) onClose(); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  ov.addEventListener("click", (e) => { if (e.target === ov || e.target.closest("[data-x]")) close(); });

  const list = () => {
    ov.querySelector("#t3Ls").innerHTML =
      (ann.length ? `<button type="button" class="t3-th${cur === "ann" ? " on" : ""}" data-t="ann"><span class="t3-av" style="background:#FFB31F">📣</span><span><b>${esc(L3("Канал класса", "Canalul clasei", "Class channel"))}</b><small>${esc(L3("пишет только учитель", "scrie doar profesorul", "teacher posts only"))}</small></span></button>` : "") +
      (teachers.length ? teachers.map((t) => `<button type="button" class="t3-th${cur && cur.uid === t.uid ? " on" : ""}" data-t="${esc(t.uid)}">
        <span class="t3-av" style="background:${colorOf(t.uid)}">${esc(initials(t.name))}</span>
        <span><b>${esc(t.name)}</b><small>${esc(t.subjNames || (t.hours ? t.hours : L3("учитель", "profesor", "teacher")))}</small></span>${t.unread ? `<span class="un">•</span>` : ""}</button>`).join("")
        : `<div class="t3-empty" style="margin:8px">${esc(L3("Учителя ещё не подключили сообщения.", "Profesorii nu au activat încă mesajele.", "Teachers haven't turned on messages yet."))}</div>`);
    ov.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => (b.dataset.t === "ann" ? showAnn() : show(teachers.find((t) => t.uid === b.dataset.t)))));
  };

  const dayLabel = (ms) => new Date(ms).toLocaleDateString(LOC, { day: "numeric", month: "long" });
  const timeLabel = (ms) => new Date(ms).toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit" });

  function showAnn() {
    cur = "ann"; clearInterval(timer); box.classList.add("open"); list();
    ov.querySelector("#t3R").innerHTML = `<div class="hd"><button type="button" class="t3-x back" data-back>←</button><span class="t3-av" style="background:#FFB31F">📣</span>
      <div class="who"><b>${esc(L3("Канал класса", "Canalul clasei", "Class channel"))}</b><small style="color:var(--t3-muted)">${esc(L3("объявления учителей", "anunțurile profesorilor", "teacher announcements"))}</small></div><button type="button" class="t3-x" data-x>✕</button></div>
      <div class="t3-msgs">${ann.map((a) => `<div class="t3-m ann">${a.title ? `<b>${esc(a.title)}</b>\n` : ""}${esc(a.text || "")}${a.fileUrl ? `\n<a href="${esc(a.fileUrl)}" target="_blank" rel="noopener">📎 ${esc(a.fileName || L3("Файл", "Fișier", "File"))}</a>` : ""}<small>${a.created ? esc(dayLabel(a.created)) : ""}</small></div>`).join("")}</div>`;
    ov.querySelector("[data-back]").onclick = () => box.classList.remove("open");
  }

  async function load(t, keepScroll) {
    const tid = tidOf(me.code, t.uid);
    let m = null; try { m = await readDb(`chat/msgs/${tid}`, { tries: 2 }); } catch (e) { if (!keepScroll) ov.querySelector(".t3-msgs").innerHTML = `<div class="t3-empty">${esc(L3("Нет связи. Попробуйте позже.", "Fără conexiune.", "No connection."))}</div>`; return; }
    if (!cur || cur.uid !== t.uid) return;
    const items = Object.values(m || {}).filter((x) => x && x.text).sort((a, b) => (a.at || 0) - (b.at || 0));
    const wrap = ov.querySelector(".t3-msgs"); if (!wrap) return;
    const atBottom = wrap.scrollHeight - wrap.scrollTop - wrap.clientHeight < 60;
    let lastDay = "";
    wrap.innerHTML = items.length ? items.map((x) => {
      const d = dayLabel(x.at || Date.now()), sep = d !== lastDay ? `<div class="t3-day">${esc(d)}</div>` : ""; lastDay = d;
      return `${sep}<div class="t3-m ${x.from === "u" ? "me" : "them"}">${x.hw ? `<span class="hwref">🏠 ${esc(x.hw.title || "")}</span>` : ""}${esc(x.text)}<small>${esc(timeLabel(x.at || Date.now()))}</small></div>`;
    }).join("") : `<div class="t3-empty">${esc(L3("Напишите первое сообщение — учитель ответит здесь.", "Scrieți primul mesaj.", "Write the first message — the teacher will reply here."))}</div>`;
    if (!keepScroll || atBottom) wrap.scrollTop = wrap.scrollHeight;
    const lastT = items.filter((x) => x.from === "t").pop();
    markSeen(tid, lastT?.at || 0); t.unread = false;
  }

  function show(t) {
    if (!t) return;
    cur = t; box.classList.add("open"); list(); clearInterval(timer);
    const tid = tidOf(me.code, t.uid);
    ov.querySelector("#t3R").innerHTML = `<div class="hd"><button type="button" class="t3-x back" data-back>←</button>
      <span class="t3-av" style="background:${colorOf(t.uid)}">${esc(initials(t.name))}</span>
      <div class="who"><b>${esc(t.name)}</b><small>${esc(t.hours ? L3("отвечает: ", "răspunde: ", "replies: ") + t.hours : L3("ответит, как только сможет", "va răspunde cât de curând", "will reply as soon as possible"))}</small></div>
      <button type="button" class="t3-report" data-rep>${esc(L3("Пожаловаться", "Raportează", "Report"))}</button><button type="button" class="t3-x" data-x>✕</button></div>
      ${hw ? `<div class="t3-ctx">🏠 ${esc(L3("Вопрос по ДЗ:", "Întrebare despre temă:", "About homework:"))} <b>${esc(hw.title || "")}</b><button type="button" data-noctx aria-label="${esc(L3("Убрать", "Elimină", "Remove"))}">✕</button></div>` : ""}
      <div class="t3-msgs"><div class="t3-empty">${esc(L3("Загружаю…", "Se încarcă…", "Loading…"))}</div></div>
      <div class="t3-err" id="t3Err" aria-live="polite"></div>
      <form class="t3-send" id="t3Send"><label for="t3Tx" class="sr" style="position:absolute;left:-9999px">${esc(L3("Сообщение", "Mesaj", "Message"))}</label>
        <textarea id="t3Tx" rows="1" maxlength="1500" placeholder="${esc(L3("Написать сообщение…", "Scrie un mesaj…", "Write a message…"))}"></textarea>
        <button type="submit" class="t3-btn" id="t3Go">${esc(L3("Отправить", "Trimite", "Send"))}</button></form>`;
    ov.querySelector("[data-back]").onclick = () => box.classList.remove("open");
    const nc = ov.querySelector("[data-noctx]"); if (nc) nc.onclick = () => { hw = null; nc.parentElement.remove(); };
    ov.querySelector("[data-rep]").onclick = async () => {
      if (!confirm(L3("Сообщить администратору о неподобающей переписке?", "Raportați administratorului?", "Report this conversation to the administrator?"))) return;
      try { await rest("POST", "chat/reports", { tid, who: me.kind, at: { ".sv": "timestamp" } }); alert(L3("Администратор получил сообщение.", "Administratorul a fost anunțat.", "The administrator has been notified.")); } catch (e) { alert(L3("Не удалось отправить.", "Nu s-a putut trimite.", "Couldn't send.")); }
    };
    const tx = ov.querySelector("#t3Tx"), err = ov.querySelector("#t3Err");
    tx.addEventListener("input", () => { err.textContent = ""; tx.style.height = "auto"; tx.style.height = Math.min(120, tx.scrollHeight) + "px"; });
    tx.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ov.querySelector("#t3Send").requestSubmit(); } });
    ov.querySelector("#t3Send").onsubmit = async (e) => {
      e.preventDefault();
      const text = tx.value.trim();
      if (!text) { err.textContent = L3("Напишите текст сообщения.", "Scrieți textul mesajului.", "Type a message first."); return; }
      const go = ov.querySelector("#t3Go"); go.disabled = true;
      const msg = { from: "u", text: text.slice(0, 1500), at: { ".sv": "timestamp" }, ...(hw ? { hw: { id: String(hw.id || ""), title: String(hw.title || "").slice(0, 120) } } : {}) };
      try {
        await rest("POST", `chat/msgs/${tid}`, msg);
        const short = text.slice(0, 80);
        await Promise.all([
          rest("PATCH", `chat/meta/${tid}`, { lastAt: { ".sv": "timestamp" }, lastFrom: "u", lastText: short }),
          rest("PUT", `chat/inbox/${t.uid}/${tid}`, { name: me.name || "", cls: me.cls || "", kind: me.kind, child: me.child || "", lastAt: { ".sv": "timestamp" }, lastText: short, unread: true }),
        ]).catch(() => {});
        tx.value = ""; tx.style.height = "auto";
        if (hw) { hw = null; const c = ov.querySelector(".t3-ctx"); if (c) c.remove(); }
        await load(t);
      } catch (x) {
        err.textContent = x.status === 401 || x.status === 403
          ? L3("Сообщения ещё не включены на сервере. Скажите учителю.", "Mesajele nu sunt încă activate.", "Messages aren't enabled on the server yet. Tell your teacher.")
          : L3("Не отправилось — проверьте интернет и попробуйте ещё раз.", "Nu s-a trimis — verificați internetul.", "Not sent — check your connection and try again.");
      } finally { go.disabled = false; tx.focus(); }
    };
    load(t);
    timer = setInterval(() => { if (!document.hidden) load(t, true); }, 8000);
    tx.focus();
  }

  list();
  const first = pick ? teachers.find((t) => t.uid === pick) : (teachers.length === 1 ? teachers[0] : null);
  if (first) show(first); else if (!teachers.length && ann.length) showAnn();
}
