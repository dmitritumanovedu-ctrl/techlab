// =====================================================================
//  TechLab · стол учителя: 🏠 Домашнее задание + 💬 Сообщения
//  • ДЗ, объявления и кнопки уроков публикуются на сервер «TechLab — Домашние задания»
//    (Apps Script, адрес в homework/config.js, пароль ADMIN_KEY — тот же, что раньше).
//  • Кто отметил «сделано» — Firebase hwDone/<id>/<код ученика>.
//  • Сообщения — Firebase chat/… (правила — firebase-rules-chat.json).
//  Открывается сам по себе (teacher/desk.html) и внутри панели администратора (#homework, #messages).
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, get, set, update, push, remove, onValue, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "../firebase-config.js";
import { roleOf } from "../engine/staff.js?v=3";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const app = $("#app");
const fb = initializeApp(firebaseConfig);
const db = getDatabase(fb), auth = getAuth(fb);
const API = () => String(window.TECHLAB_HW_API || "");
const GRADES = window.TECHLAB_GRADES || ["5", "6", "7", "11", "12"], LETTERS = window.TECHLAB_LETTERS || ["А", "Б", "В", "Г"];
const SUBJ = window.TECHLAB_SUBJECTS || ["Другое"];
const KEY_STORE = "techlab_hw_key";
const idOf = (it) => String(it.id || ("h" + [...String(it.created || "") + String(it.title || "")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36))).replace(/[.#$/\[\]]/g, "_");
const nice = (c) => c === "ALL" ? "все классы" : /^\d+$/.test(c) ? "все " + c + "-е" : String(c).replace(/^(\d+)(.*)$/, "$1 «$2»");
const fmtDay = (s) => { const d = new Date(s); return isNaN(d) ? String(s || "") : d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }); };
const fmtT = (ms) => ms ? new Date(ms).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase();

// ---------- файлы в сообщениях: загружаются на Google Диск через сервер «TechLab Файлы» (keys/_files) ----------
const FILE_MAX_MB = 20;
const FILE_OK = /\.(pptx?|ppsx?|pdf|docx?|xlsx?|odp|odt|ods|txt|png|jpe?g|gif|webp|mp3|mp4|zip)$/i;
const FILE_ACCEPT = ".pdf,.doc,.docx,.ppt,.pptx,.pps,.ppsx,.xls,.xlsx,.odt,.odp,.ods,.txt,.png,.jpg,.jpeg,.gif,.webp,.mp3,.mp4,.zip";
let FILESCFG;
const fmtSize = (b) => !b ? "" : b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " КБ" : (b / 1048576).toFixed(1).replace(".", ",") + " МБ";
const safeUrl = (u) => /^https:\/\/(drive|docs)\.google\.com\//.test(String(u || "")) ? String(u) : "";
const linkify = (t) => esc(t).replace(/https:\/\/(?:drive|docs)\.google\.com\/[^\s<"']+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
// текст сообщения + карточка файла (если текст — только «📎 имя», показываем одну карточку)
const msgBody = (m) => {
  const f = m.file && safeUrl(m.file.url) ? m.file : null;
  const onlyFile = f && String(m.text || "").trim() === "📎 " + (f.name || "");
  return (onlyFile ? "" : linkify(m.text || "")) +
    (f ? `<a class="t3-file" href="${esc(f.url)}" target="_blank" rel="noopener"><span aria-hidden="true">📎</span><span><b>${esc(f.name || "Файл")}</b><small>${esc(fmtSize(f.size))} · открыть</small></span></a>` : "");
};
async function uploadChatFile(file) {
  if (FILESCFG === undefined) { try { FILESCFG = (await get(ref(db, "keys/_files"))).val(); } catch (e) { FILESCFG = null; } }
  if (!FILESCFG?.url) throw new Error("загрузка файлов не настроена: Центр управления → «📎 Материалы на стартовой» → «⚙ Настроить загрузку файлов»");
  if (!FILE_OK.test(file.name)) throw new Error("этот тип файла нельзя отправить (можно PDF, Word, PowerPoint, Excel, картинки, mp3/mp4, zip)");
  if (file.size > FILE_MAX_MB * 1048576) throw new Error(`файл больше ${FILE_MAX_MB} МБ`);
  const data = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => bad(new Error("не удалось прочитать файл")); r.readAsDataURL(file); });
  const res = await fetch(FILESCFG.url, { method: "POST", body: JSON.stringify({ secret: FILESCFG.secret, action: "upload", name: file.name, mime: file.type, data, subject: "Сообщения", title: "Файл из сообщений" }) });
  let j; try { j = JSON.parse(await res.text()); } catch (e) { throw new Error("сервер файлов ответил непонятно — проверьте его адрес"); }
  if (j.error || !j.ok) throw new Error(j.error || "сервер не принял файл");
  return { url: j.url, name: String(j.name || file.name).slice(0, 120), size: j.size || file.size };
}
// записать сообщение; если правила Firebase не знают поле file — отправляем ссылку прямо в тексте
async function pushMsg(path, msg) {
  try { await push(ref(db, path), msg); }
  catch (e) {
    if (!msg.file || !/permission/i.test(String(e.code || e.message))) throw e;
    const { file, ...rest } = msg;
    await push(ref(db, path), { ...rest, text: (String(rest.text || "") + "\n" + file.url).slice(0, 1500) });
  }
}
// скрепка в форме отправки: возвращает () => выбранный файл | null
function attachUI(form, tx) {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = FILE_ACCEPT; inp.hidden = true;
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "t3-attach"; btn.title = "Прикрепить файл"; btn.setAttribute("aria-label", "Прикрепить файл"); btn.textContent = "📎";
  const chip = document.createElement("div"); chip.className = "t3-chip"; chip.hidden = true;
  form.insertBefore(btn, tx); form.appendChild(inp); form.parentNode.insertBefore(chip, form);
  let picked = null;
  const draw = () => { chip.hidden = !picked; chip.innerHTML = picked ? `📎 <b>${esc(picked.name)}</b> · ${esc(fmtSize(picked.size))} <button type="button" aria-label="Убрать файл">✕</button>` : ""; if (picked) chip.querySelector("button").onclick = () => { picked = null; inp.value = ""; draw(); }; };
  btn.onclick = () => inp.click();
  inp.onchange = () => { picked = inp.files[0] || null; draw(); tx.focus(); };
  return { get: () => picked, clear: () => { picked = null; inp.value = ""; draw(); } };
}

let USER = null, ROLE = "none", key = "", unsub = [];
const tab = () => (location.hash.replace("#", "").split("/")[0] === "chat" ? "chat" : "hw");
addEventListener("hashchange", () => USER && render());
try { key = localStorage.getItem(KEY_STORE) || sessionStorage.getItem("techlab_admin_key") || ""; } catch (e) {}

onAuthStateChanged(auth, async (user) => {
  unsub.forEach((u) => u()); unsub = []; USER = user;
  if (!user) return showLogin();
  ROLE = await roleOf(db, user);
  if (ROLE === "pending" || ROLE === "none") {
    app.innerHTML = `<div class="ad-card ad-center"><h2>⏳ Заявка отправлена</h2><p class="muted">Администратор TechLab должен подтвердить ваш доступ. После этого страница откроется сама.</p></div>`;
    return;
  }
  $("#sideWho").innerHTML = `${esc(user.displayName || user.email)} · <a href="#" id="out" style="color:#fff">выйти</a>`;
  $("#out").onclick = (e) => { e.preventDefault(); signOut(auth); };
  // учитель «открыт» для сообщений: имя и часы ответа видят ученики
  try {
    const me = (await get(ref(db, `chat/teachers/${user.uid}`))).val() || {};
    await update(ref(db, `chat/teachers/${user.uid}`), { name: me.name || shortName(user.displayName || user.email), hours: me.hours || "будни 8:00–18:00", at: Date.now() });
  } catch (e) { console.warn("chat/teachers", e.code || e); }
  unsub.push(onValue(ref(db, `chat/inbox/${user.uid}`), (s) => { INBOX = s.val() || {}; badge(); if (tab() === "chat") drawInbox(); }, (e) => { CHAT_ERR = e.code || "denied"; if (tab() === "chat") render(); }));
  unsub.push(onValue(ref(db, "chat/groups"), (s) => { GROUPS = s.val() || {}; badge(); if (tab() === "chat") drawInbox(); }, () => {}));
  if (!location.hash) history.replaceState(null, "", "#hw");
  render();
});
const shortName = (n) => { const p = String(n || "").trim().split(/\s+/); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(" ")}` : (p[0] || "Учитель"); };

function showLogin() {
  app.innerHTML = `<div class="ad-card ad-center"><h2>Вход учителя</h2><p class="muted">Войдите своим Google-аккаунтом.</p><p class="bad-t" id="err"></p>
    <button class="btn" id="go">Войти через Google</button></div>`;
  $("#go").onclick = async () => { try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch (e) { $("#err").textContent = e.code || e.message; } };
}

function render() {
  document.querySelectorAll(".ad-nav a[data-tab]").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab()));
  return tab() === "chat" ? renderChat() : renderHw();
}

// =====================================================================
//  🏠 Домашнее задание
// =====================================================================
let MODE = "homework", CHOSEN = {}, FILE = null, LIST = null, DONE = {};
function post(body) {
  if (API().indexOf("http") !== 0) return Promise.reject(new Error("В homework/config.js нет адреса сервера домашних заданий."));
  return fetch(API(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
    .then((r) => r.json()).then((d) => { if (!d.ok) throw new Error(d.error || "Ошибка сервера"); return d; });
}

function renderHw() {
  if (!key) {
    app.innerHTML = `<section class="dk"><div class="t3-card co dk-key"><div class="t3-ch"><span class="t3-ic">🏠</span><h2>Домашнее задание</h2></div>
      <p>Введите пароль сервера домашних заданий (<b>ADMIN_KEY</b> из Apps Script «TechLab — Домашние задания»). Его нужно ввести один раз на этом компьютере.</p>
      <div class="dk-row"><input id="pwd" type="password" autocomplete="current-password" placeholder="Пароль ADMIN_KEY"><button class="t3-btn" id="pwdGo" style="--c:var(--t3-coral)">Войти</button></div>
      <div class="dk-msg" id="pwdMsg"></div></div></section>`;
    const go = async () => {
      const k = $("#pwd").value.trim(); if (!k) return;
      $("#pwdGo").disabled = true;
      try { await post({ action: "login", key: k }); key = k; try { localStorage.setItem(KEY_STORE, k); } catch (e) {} renderHw(); }
      catch (e) { $("#pwdMsg").className = "dk-msg err"; $("#pwdMsg").textContent = e.message; }
      finally { const b = $("#pwdGo"); if (b) b.disabled = false; }
    };
    $("#pwdGo").onclick = go; $("#pwd").onkeydown = (e) => { if (e.key === "Enter") go(); };
    return;
  }
  const isHw = MODE === "homework", isLs = MODE === "lesson";
  app.innerHTML = `<section class="dk">
    <div class="dk-top"><h1>🏠 Домашнее задание</h1><span class="sp"></span>
      <button class="t3-btn ghost sm" id="keyOut" title="Забыть пароль на этом компьютере">🔑 Сменить пароль</button></div>
    <div class="t3-card co">
      <div class="dk-tabs">${[["homework", "🏠 Домашнее задание"], ["announce", "📣 Объявление"], ["lesson", "▶ Кнопка урока"]].map(([m, n]) => `<button type="button" data-mode="${m}" class="${MODE === m ? "on" : ""}">${n}</button>`).join("")}</div>
      <div class="dk-grid">
        ${MODE !== "announce" ? `<label class="dk-f">Предмет<select id="fSubj">${SUBJ.map((s) => `<option>${esc(s)}</option>`).join("")}</select></label>` : ""}
        ${isHw ? `<label class="dk-f">Срок сдачи<input id="fDue" type="date"></label>` : ""}
        <label class="dk-f dk-wide">${isHw ? "Тема задания" : isLs ? "Название кнопки (тема урока)" : "Заголовок объявления"}<input id="fTitle" maxlength="200" placeholder="${isHw ? "§16, вопросы 1–3" : isLs ? "Графические форматы" : "В среду — тест"}"></label>
        ${isLs ? `<label class="dk-f dk-wide">Ссылка на урок<input id="fUrl" maxlength="500" placeholder="https://dmitritumanovedu-ctrl.github.io/techlab/…"></label>` : ""}
        <label class="dk-f dk-wide">${isHw ? "Что нужно сделать" : isLs ? "Короткое описание (по желанию)" : "Текст объявления"}<textarea id="fText" rows="3" maxlength="3000"></textarea></label>
      </div>
      <div class="dk-f">Кому</div>
      <div class="dk-targets" id="targets">
        <div class="dk-trow">${chip("ALL", "Все классы", true)}</div>
        ${GRADES.map((g) => `<div class="dk-trow">${chip(g, "Все " + g, true)}${LETTERS.map((l) => chip(g + l, `${g} «${l}»`)).join("")}</div>`).join("")}
      </div>
      <div class="t3-muted" id="tHint" style="margin:6px 0 10px"></div>
      ${!isLs ? `<div class="dk-file" id="drop" tabindex="0" role="button">📎 <span id="fName">${FILE ? esc(FILE.name) : "Прикрепить файл (PDF, Word, картинка, презентация · до 10 МБ)"}</span>
        ${FILE ? `<button type="button" class="t3-link" id="fClear">Убрать</button>` : ""}<input type="file" id="fFile" hidden></div>` : ""}
      <div class="dk-send"><button class="t3-btn" id="send" style="--c:var(--t3-coral)">${isHw ? "Опубликовать задание" : isLs ? "Добавить кнопку урока" : "Опубликовать объявление"}</button>
        <span class="dk-msg" id="sendMsg" role="status"></span></div>
    </div>
    <div class="dk-top" style="margin-top:22px"><h2>Выданные задания</h2><span class="sp"></span><button class="t3-btn ghost sm" id="reload">↻ Обновить</button></div>
    <div id="list"><div class="t3-muted">Загружаю…</div></div>
  </section>`;
  paintTargets();
  $("#keyOut").onclick = () => { if (!confirm("Забыть пароль сервера ДЗ на этом компьютере?")) return; key = ""; try { localStorage.removeItem(KEY_STORE); } catch (e) {} renderHw(); };
  app.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { MODE = b.dataset.mode; renderHw(); }));
  app.querySelectorAll("[data-code]").forEach((b) => (b.onclick = () => { const c = b.dataset.code; if (CHOSEN[c]) delete CHOSEN[c]; else CHOSEN[c] = true; paintTargets(); }));
  const drop = $("#drop");
  if (drop) {
    drop.onclick = (e) => { if (!e.target.closest("#fClear")) $("#fFile").click(); };
    drop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#fFile").click(); } };
    drop.ondragover = (e) => e.preventDefault();
    drop.ondrop = (e) => { e.preventDefault(); takeFile(e.dataTransfer.files[0]); };
    $("#fFile").onchange = function () { takeFile(this.files[0]); };
    const fc = $("#fClear"); if (fc) fc.onclick = () => { FILE = null; renderHw(); };
  }
  $("#send").onclick = publish;
  $("#reload").onclick = () => { LIST = null; loadList(); };
  if (LIST) drawList(); else loadList();
}
function chip(code, label, big) { return `<button type="button" class="dk-chip${big ? " big" : ""}" data-code="${esc(code)}" aria-pressed="false">${esc(label)}</button>`; }
function paintTargets() {
  app.querySelectorAll("[data-code]").forEach((b) => b.setAttribute("aria-pressed", CHOSEN[b.dataset.code] ? "true" : "false"));
  const l = Object.keys(CHOSEN); const h = $("#tHint"); if (h) h.textContent = l.length ? "Увидят: " + l.map(nice).join(", ") : "Выберите класс или параллель.";
}
function takeFile(f) {
  if (!f) return;
  const msg = $("#sendMsg");
  if (f.size > 10 * 1024 * 1024) { msg.className = "dk-msg err"; msg.textContent = "Файл больше 10 МБ — уменьшите его или дайте ссылку в тексте."; return; }
  const rd = new FileReader();
  rd.onload = () => { FILE = { name: f.name, mime: f.type || "application/octet-stream", data: String(rd.result).split(",")[1] }; const keep = keepForm(); renderHw(); keep(); };
  rd.readAsDataURL(f);
}
// при перерисовке формы (файл, вкладка) не теряем то, что учитель уже написал
function keepForm() {
  const v = {}; ["fSubj", "fDue", "fTitle", "fUrl", "fText"].forEach((id) => { const el = $("#" + id); if (el) v[id] = el.value; });
  return () => Object.entries(v).forEach(([id, x]) => { const el = $("#" + id); if (el) el.value = x; });
}
async function publish() {
  const msg = $("#sendMsg"), btn = $("#send"), targets = Object.keys(CHOSEN);
  const title = ($("#fTitle")?.value || "").trim(), text = ($("#fText")?.value || "").trim(), url = ($("#fUrl")?.value || "").trim();
  msg.className = "dk-msg err";
  if (!targets.length) return (msg.textContent = "Выберите, кому отправить.");
  if (!title && !text) return (msg.textContent = "Напишите тему или текст.");
  if (MODE === "lesson" && (url.indexOf("http") !== 0 || !title)) return (msg.textContent = "Для кнопки урока нужны название и ссылка (https://…).");
  btn.disabled = true; msg.className = "dk-msg"; msg.textContent = FILE ? "Загружаю файл на Google Диск…" : "Публикую…";
  try {
    await post({ action: "addItem", key, type: MODE, subject: MODE !== "announce" ? ($("#fSubj")?.value || "") : "", url: MODE === "lesson" ? url : "",
      title, text, due: MODE === "homework" ? ($("#fDue")?.value || "") : "", targets, file: MODE === "lesson" ? null : FILE });
    FILE = null; CHOSEN = {}; LIST = null;
    renderHw();
    const m = $("#sendMsg"); m.className = "dk-msg ok"; m.textContent = "Готово! Ученики увидят это в своей комнате: " + targets.map(nice).join(", ") + ".";
  } catch (e) {
    if (/парол|key|ключ/i.test(e.message)) { key = ""; try { localStorage.removeItem(KEY_STORE); } catch (x) {} }
    msg.className = "dk-msg err"; msg.textContent = e.message;
  } finally { const b = $("#send"); if (b) b.disabled = false; }
}
async function loadList() {
  const box = $("#list"); if (!box) return;
  box.innerHTML = `<div class="t3-muted">Загружаю…</div>`;
  try {
    const d = await post({ action: "adminList", key });
    LIST = (d.items || []).map((it) => ({ ...it, _id: idOf(it) }));
    const hw = LIST.filter((i) => i.type === "homework");
    const res = await Promise.all(hw.map((i) => get(ref(db, `hwDone/${i._id}`)).then((s) => [i._id, s.val() || {}]).catch(() => [i._id, null])));
    DONE = Object.fromEntries(res);
    drawList();
  } catch (e) { box.innerHTML = `<div class="dk-msg err">${esc(e.message)}</div>`; }
}
function drawList() {
  const box = $("#list"); if (!box || !LIST) return;
  if (!LIST.length) { box.innerHTML = `<div class="t3-empty">Пока ничего не опубликовано.</div>`; return; }
  box.innerHTML = `<div class="dk-list">${LIST.map((it) => {
    const hw = it.type === "homework", ls = it.type === "lesson";
    const d = DONE[it._id], names = d ? Object.values(d).filter(Boolean) : [];
    const cls = hw ? "co" : ls ? "sk" : "am";
    return `<div class="t3-card ${cls} dk-item"><div class="dk-ih"><span class="t3-badge">${ls ? "▶ Кнопка урока" : hw ? "🏠 ДЗ" : "📣 Объявление"}</span>
        ${it.subject ? `<span class="t3-tag">${esc(it.subject)}</span>` : ""}<span class="t3-muted">→ ${esc((it.targets || []).map(nice).join(", "))}</span><span class="sp"></span>
        <button class="t3-btn ghost sm" data-del="${esc(it.id || "")}" ${it.id ? "" : "disabled"}>Удалить</button></div>
      <h3>${esc(it.title || "")}</h3>${it.text ? `<p>${esc(it.text)}</p>` : ""}
      <div class="t3-muted">опубликовано ${esc(fmtDay(it.created))}${it.due ? " · сдать до " + esc(fmtDay(it.due)) : ""}${it.fileUrl ? ` · <a href="${esc(it.fileUrl)}" target="_blank" rel="noopener">${ls ? "открыть урок" : "📎 " + esc(it.fileName || "файл")}</a>` : ""}</div>
      ${hw ? `<details class="dk-done"><summary>✓ Отметили «сделано»: <b>${names.length}</b>${d === null ? " <span class='t3-muted'>(нет доступа к hwDone — проверьте правила)</span>" : ""}</summary>
        ${names.length ? `<div class="dk-names">${names.sort((a, b) => String(a.cls + a.name).localeCompare(String(b.cls + b.name))).map((n) => `<span>${esc(n.name || "?")} <small>${esc(n.cls || "")}</small></span>`).join("")}</div>` : `<div class="t3-muted">Пока никто.</div>`}</details>` : ""}
    </div>`;
  }).join("")}</div>`;
  box.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    if (!confirm("Удалить запись? Ученики её больше не увидят, файл уйдёт в корзину Диска.")) return;
    b.disabled = true;
    try { await post({ action: "deleteItem", key, id: b.dataset.del }); LIST = null; loadList(); } catch (e) { b.disabled = false; alert(e.message); }
  }));
}

// =====================================================================
//  💬 Сообщения
// =====================================================================
let GROUPS = {}, GSEEN = {}, INBOX = {}, CUR = null, MSG_UNSUB = null, FILTER = "all", CHAT_ERR = "", ALL_VIEW = false, ALL = {}, REPORTS = {};
function badge() { const n = Object.values(INBOX).filter((x) => x && x.unread).length + myGroupList().filter(gUnread).length; const i = $("#nMsg"); if (i) i.textContent = n || ""; }
const QUICK = [["Молодец!", "gr"], ["Посмотри параграф ещё раз.", "sk"], ["Обсудим на уроке.", "am"], ["Спасибо, получил(а).", "bl"]];

function renderChat() {
  if (CHAT_ERR) {
    app.innerHTML = `<section class="dk"><div class="t3-card am"><div class="t3-ch"><span class="t3-ic">⚠</span><h2>Сообщения ещё не включены</h2></div>
      <p>База Firebase не пускает к разделу <code>chat</code> (${esc(CHAT_ERR)}). Добавьте правила из файла <b>firebase-rules-chat.json</b> в Firebase → Realtime Database → Правила и обновите страницу.</p></div></section>`;
    return;
  }
  app.innerHTML = `<section class="dk dk-chat">
    <div class="dk-top"><h1>💬 Сообщения</h1><span class="sp"></span>
      <label class="dk-hours">Отвечаю: <input id="hours" maxlength="60" placeholder="будни 8:00–18:00"></label>
      ${ROLE === "admin" ? `<button class="t3-btn ghost sm" id="allView">${ALL_VIEW ? "← Мои входящие" : "🛡 Все переписки и жалобы"}</button>` : ""}</div>
    <div class="dk-chatbox">
      <div class="dk-inbox"><button type="button" class="t3-btn dk-newg" id="newG">＋ Новая группа</button>
        <div class="dk-threads dk-gl" id="glist"></div><div class="dk-sec">Личные</div>
        <div class="dk-fil" id="fil"></div><div class="dk-threads" id="threads"></div></div>
      <div class="dk-conv" id="conv"><div class="t3-empty" style="margin:20px">Выберите переписку или группу слева.</div></div>
      <div class="dk-gset" id="gset" hidden></div>
    </div>
    <p class="t3-muted">Ученики пишут только учителям, друг другу — нет. Все переписки сохраняются, администратор видит жалобы.</p>
  </section>`;
  get(ref(db, `chat/teachers/${USER.uid}/hours`)).then((s) => { const h = $("#hours"); if (h) h.value = s.val() || ""; }).catch(() => {});
  $("#hours").onchange = (e) => set(ref(db, `chat/teachers/${USER.uid}/hours`), e.target.value.trim().slice(0, 60)).catch(() => {});
  const av = $("#allView");
  if (av) av.onclick = async () => {
    ALL_VIEW = !ALL_VIEW;
    if (ALL_VIEW) { try { ALL = (await get(ref(db, "chat/inbox"))).val() || {}; REPORTS = (await get(ref(db, "chat/reports"))).val() || {}; } catch (e) { alert("Нет доступа: добавьте правила для администратора (firebase-rules-chat.json)."); ALL_VIEW = false; } }
    renderChat();
  };
  $("#newG").onclick = () => newGroupDlg();
  drawInbox();
  if (CUR && CUR.gid) openGroup(CUR.gid); else if (CUR) openThread(CUR.tid, CUR.uid);
}
function threadsList() {
  if (ALL_VIEW) {
    const out = [];
    for (const [uid, list] of Object.entries(ALL)) for (const [tid, x] of Object.entries(list || {})) out.push({ tid, uid, ...x, reported: Object.values(REPORTS).some((r) => r && r.tid === tid) });
    return out;
  }
  return Object.entries(INBOX).map(([tid, x]) => ({ tid, uid: USER.uid, ...x }));
}
function drawInbox() {
  drawGroups();
  const th = $("#threads"); if (!th) return;
  let L = threadsList().sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
  const classes = [...new Set(L.map((x) => x.cls).filter(Boolean))].sort();
  $("#fil").innerHTML = [["all", `Все ${L.length}`], ["st", "Ученики"], ["pa", "Родители"], ...(ALL_VIEW ? [["rep", "Жалобы"]] : []), ...classes.map((c) => ["c:" + c, c])]
    .map(([k, n]) => `<button type="button" data-f="${esc(k)}" class="${FILTER === k ? "on" : ""}">${esc(n)}</button>`).join("");
  $("#fil").querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { FILTER = b.dataset.f; drawInbox(); }));
  L = L.filter((x) => FILTER === "all" || (FILTER === "rep" ? x.reported : FILTER.startsWith("c:") ? x.cls === FILTER.slice(2) : x.kind === FILTER));
  th.innerHTML = L.length ? L.map((x) => `<button type="button" class="t3-th${CUR && CUR.tid === x.tid ? " on" : ""}" data-tid="${esc(x.tid)}" data-uid="${esc(x.uid)}">
      <span class="t3-av" style="background:${x.kind === "pa" ? "#22B573" : "#FF6B4A"}">${esc(initials(x.kind === "pa" ? x.child || x.name : x.name))}</span>
      <span style="min-width:0"><b>${esc(x.kind === "pa" ? "👪 " + (x.child ? "Родитель · " + x.child : x.name) : x.name)}${x.cls ? ` <small style="display:inline">· ${esc(x.cls)}</small>` : ""}</b><small>${esc(x.lastText || "")}</small></span>
      ${x.reported ? `<span class="un" style="background:#C2253B">!</span>` : x.unread && !ALL_VIEW ? `<span class="un">•</span>` : ""}</button>`).join("")
    : `<div class="t3-empty" style="margin:8px">${FILTER === "all" ? "Сообщений пока нет. Ученики могут написать вам из своей комнаты — кнопка «Сообщения»." : "Здесь пусто."}</div>`;
  th.querySelectorAll("[data-tid]").forEach((b) => (b.onclick = () => openThread(b.dataset.tid, b.dataset.uid)));
}
function openThread(tid, uid) {
  const x = (ALL_VIEW ? (ALL[uid] || {})[tid] : INBOX[tid]) || {};
  CUR = { tid, uid }; gsetClose();
  drawInbox();
  if (MSG_UNSUB) MSG_UNSUB();
  const conv = $("#conv"); if (!conv) return;
  const mine = uid === USER.uid;
  conv.innerHTML = `<div class="hd"><span class="t3-av" style="background:${x.kind === "pa" ? "#22B573" : "#FF6B4A"}">${esc(initials(x.kind === "pa" ? x.child || x.name : x.name))}</span>
      <div class="who"><b>${esc(x.kind === "pa" ? (x.child ? "Родитель · " + x.child : x.name) : x.name || "")}</b><small style="color:var(--t3-muted)">${esc(x.cls || "")}${!mine ? " · переписка коллеги (только чтение)" : ""}</small></div></div>
    <div class="t3-msgs" id="msgs"><div class="t3-muted">Загружаю…</div></div>
    ${mine ? `<div class="t3-quick">${QUICK.map(([q, c]) => `<button type="button" class="t3-card ${c}" style="padding:4px 11px;border-width:1.5px" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>
    <div class="t3-err" id="cErr"></div>
    <form class="t3-send" id="cSend"><textarea id="cTx" rows="1" maxlength="1500" placeholder="Ответить…" aria-label="Ответ"></textarea><button class="t3-btn" id="cGo">Отправить</button></form>` : ""}`;
  MSG_UNSUB = onValue(ref(db, `chat/msgs/${tid}`), (s) => {
    const items = Object.values(s.val() || {}).filter((m) => m && m.text).sort((a, b) => (a.at || 0) - (b.at || 0));
    const w = $("#msgs"); if (!w) return;
    w.innerHTML = items.length ? items.map((m) => `<div class="t3-m ${m.from === "t" ? "me" : "them"}">${m.hw ? `<span class="hwref">🏠 ${esc(m.hw.title || "")}</span>` : ""}${msgBody(m)}<small>${esc(fmtT(m.at))}</small></div>`).join("") : `<div class="t3-muted">Нет сообщений.</div>`;
    w.scrollTop = w.scrollHeight;
  }, (e) => { const w = $("#msgs"); if (w) w.innerHTML = `<div class="dk-msg err">Нет доступа (${esc(e.code || "")}).</div>`; });
  if (mine && x.unread) update(ref(db, `chat/inbox/${uid}/${tid}`), { unread: false }).catch(() => {});
  if (!mine) return;
  const tx = $("#cTx");
  conv.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { tx.value = (tx.value ? tx.value + " " : "") + b.dataset.q; tx.focus(); }));
  tx.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#cSend").requestSubmit(); } });
  const att = attachUI($("#cSend"), tx);
  $("#cSend").onsubmit = async (e) => {
    e.preventDefault();
    const f = att.get(); let text = tx.value.trim(); if (!text && !f) return;
    const go = $("#cGo"); go.disabled = true;
    try {
      let file = null;
      if (f) { go.textContent = "Загружаю…"; file = await uploadChatFile(f); }
      if (!text) text = "📎 " + file.name;
      await pushMsg(`chat/msgs/${tid}`, { from: "t", text: text.slice(0, 1500), at: serverTimestamp(), by: USER.email || "", ...(file ? { file } : {}) });
      await Promise.all([
        update(ref(db, `chat/meta/${tid}`), { lastAt: serverTimestamp(), lastFrom: "t", lastText: text.slice(0, 80) }),
        update(ref(db, `chat/inbox/${uid}/${tid}`), { lastAt: serverTimestamp(), lastText: "Вы: " + text.slice(0, 76), unread: false }),
      ]);
      tx.value = ""; att.clear(); $("#cErr").textContent = "";
    } catch (x2) { $("#cErr").textContent = "Не отправилось: " + (x2.code || x2.message) + "."; }
    finally { const g = $("#cGo"); if (g) { g.disabled = false; g.textContent = "Отправить"; } tx.focus(); }
  };
  tx.focus();
}


// =====================================================================
//  👥 Групповые чаты (создаёт и ведёт учитель)
//  chat/groups/<gid>, chat/gmem/<gid>/<ключ>, chat/mygroups/<код>/<gid>, chat/gmsg/<gid>/<id>
// =====================================================================
const GT = {
  pa: { icon: "👪", name: "Родители класса", note: "все родители класса", color: "#22B573", light: "#E4F7EE", write: "all" },
  st: { icon: "📣", name: "Класс (ученики)", note: "по умолчанию пишет только учитель", color: "#FFB31F", light: "#FFF4DC", write: "teacher" },
  pr: { icon: "🛠", name: "Проектная группа", note: "несколько учеников и учитель", color: "#8E5CF7", light: "#F0E9FE", write: "all" },
  te: { icon: "👩‍🏫", name: "Коллеги", note: "учителя TechLab", color: "#1FA8F0", light: "#E3F4FD", write: "all" },
};
const WRITE = [["all", "Все участники"], ["teacher", "Только учитель"], ["some", "Учитель + выбранные"]];
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
const myName = () => shortName(USER.displayName || USER.email);
try { GSEEN = JSON.parse(localStorage.getItem("techlab_gseen") || "{}"); } catch (e) {}
const gSeen = (gid) => { GSEEN[gid] = Date.now(); try { localStorage.setItem("techlab_gseen", JSON.stringify(GSEEN)); } catch (e) {} };
function myGroupList() {
  if (!USER) return [];
  return Object.entries(GROUPS).filter(([, g]) => g && (ALL_VIEW || g.owner === USER.uid || (g.tmem && g.tmem[USER.uid])))
    .map(([gid, g]) => ({ gid, ...g })).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
}
const gUnread = (g) => g.lastAt && g.lastAt > (GSEEN[g.gid] || 0) && !String(g.lastText || "").startsWith(myName() + ":");
function drawGroups() {
  const el = $("#glist"); if (!el) return;
  const L = myGroupList();
  el.innerHTML = L.length ? `<div class="dk-sec">Группы · ${L.length}</div>` + L.map((g) => { const T = GT[g.type] || GT.st; return `<button type="button" class="t3-th${CUR && CUR.gid === g.gid ? " on" : ""}" data-gid="${esc(g.gid)}">
      <span class="t3-av" style="background:${T.color}">${T.icon}</span><span style="min-width:0"><b>${esc(g.title)}${g.closed ? " 🔒" : ""}</b><small>${esc(g.lastText || T.name)}</small></span>${gUnread(g) ? `<span class="un">•</span>` : ""}</button>`; }).join("")
    : `<div class="dk-sec">Группы</div><div class="t3-muted" style="padding:4px 8px 8px">Создайте группу родителей или класса — кнопка выше.</div>`;
  el.querySelectorAll("[data-gid]").forEach((b) => (b.onclick = () => openGroup(b.dataset.gid)));
}
let GMSG_UNSUB = null, GMEM_UNSUB = null, GMEM = {};
function gsetClose() { const p = $("#gset"); if (p) { p.hidden = true; p.innerHTML = ""; } const cb = document.querySelector(".dk-chatbox"); if (cb) cb.classList.remove("with-set"); if (GMEM_UNSUB) { GMEM_UNSUB(); GMEM_UNSUB = null; } if (GMSG_UNSUB) { GMSG_UNSUB(); GMSG_UNSUB = null; } }

function openGroup(gid) {
  const g = GROUPS[gid]; if (!g) return;
  if (MSG_UNSUB) { MSG_UNSUB(); MSG_UNSUB = null; }
  gsetClose();
  CUR = { gid }; drawInbox(); gSeen(gid); badge();
  const T = GT[g.type] || GT.st, mine = g.owner === USER.uid || ROLE === "admin";
  const conv = $("#conv");
  conv.innerHTML = `<div class="hd"><span class="t3-av" style="background:${T.color}">${T.icon}</span>
      <div class="who"><b>${esc(g.title)}</b><small style="color:var(--t3-muted)">${esc(T.name)} · ${g.count || 0} участн. · пишут: ${esc((WRITE.find((w) => w[0] === g.write) || WRITE[0])[1].toLowerCase())}${g.quiet ? " · тихие часы 21:00–7:00" : ""}${g.closed ? " · 🔒 закрыта" : ""}</small></div>
      ${mine ? `<button type="button" class="t3-btn ghost sm" id="gSetBtn">⚙ Настройки</button>` : ""}</div>
    <div class="t3-msgs" id="gmsgs"><div class="t3-muted">Загружаю…</div></div>
    <div class="t3-err" id="gErr"></div>
    <form class="t3-send" id="gSend"><textarea id="gTx" rows="1" maxlength="1500" placeholder="Сообщение группе…" aria-label="Сообщение группе"></textarea><button class="t3-btn" id="gGo">Отправить</button></form>`;
  GMSG_UNSUB = onValue(ref(db, `chat/gmsg/${gid}`), (sn) => {
    const v = sn.val() || {};
    const items = Object.entries(v).filter(([, m]) => m && m.text).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
    const w = $("#gmsgs"); if (!w) return;
    const gg = GROUPS[gid] || g;
    w.innerHTML = (gg.pin && gg.pin.text ? `<div class="t3-m ann">📌 <b>Закреплено:</b> ${esc(gg.pin.text)}</div>` : "") + (items.length ? items.map(([mid, m]) => {
      const me = m.k === USER.uid;
      return `<div class="t3-m ${me ? "me" : "them"}">${me ? "" : `<span class="hwref">${m.r === "te" ? "👩‍🏫 " : ""}${esc(m.n || "")}</span>`}${msgBody(m)}<small>${esc(fmtT(m.at))}${mine && !me ? ` · <a href="#" data-delm="${esc(mid)}">🗑 удалить</a>${m.r !== "te" ? ` · <a href="#" data-mute="${esc(m.k)}">🔇 запретить писать</a>` : ""}` : mine ? ` · <a href="#" data-delm="${esc(mid)}" style="color:#fff">🗑</a>` : ""}</small></div>`;
    }).join("") : `<div class="t3-muted">В группе пока нет сообщений. Напишите первым — например, правила группы.</div>`);
    w.scrollTop = w.scrollHeight;
    w.querySelectorAll("[data-delm]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); if (confirm("Удалить сообщение для всех?")) remove(ref(db, `chat/gmsg/${gid}/${a.dataset.delm}`)).catch((x) => alert(x.message)); }));
    w.querySelectorAll("[data-mute]").forEach((a) => (a.onclick = async (e) => { e.preventDefault(); const k = a.dataset.mute; const mm = (await get(ref(db, `chat/gmem/${gid}/${k}`))).val(); if (!mm) return alert("Этот участник уже не в группе.");
      if (confirm(`Запретить писать: ${mm.name}? Разрешить снова можно в «⚙ Настройки».`)) update(ref(db, `chat/gmem/${gid}/${k}`), { muted: true }).catch((x) => alert(x.message)); }));
    gSeen(gid);
  }, (e) => { const w = $("#gmsgs"); if (w) w.innerHTML = `<div class="dk-msg err">Нет доступа (${esc(e.code || "")}). Проверьте правила Firebase.</div>`; });
  const sb = $("#gSetBtn"); if (sb) sb.onclick = () => groupSettings(gid);
  const tx = $("#gTx");
  tx.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#gSend").requestSubmit(); } });
  const att = attachUI($("#gSend"), tx);
  $("#gSend").onsubmit = async (e) => {
    e.preventDefault();
    const f = att.get(); let text = tx.value.trim(); if (!text && !f) return;
    const go = $("#gGo"); go.disabled = true;
    try {
      let file = null;
      if (f) { go.textContent = "Загружаю…"; file = await uploadChatFile(f); }
      if (!text) text = "📎 " + file.name;
      await pushMsg(`chat/gmsg/${gid}`, { k: USER.uid, n: myName(), r: "te", text: text.slice(0, 1500), at: serverTimestamp(), ...(file ? { file } : {}) });
      await update(ref(db, `chat/groups/${gid}`), { lastAt: serverTimestamp(), lastText: (myName() + ": " + text).slice(0, 80) });
      tx.value = ""; att.clear(); $("#gErr").textContent = "";
    } catch (x) { $("#gErr").textContent = "Не отправилось: " + (x.code || x.message) + "."; }
    finally { const b = $("#gGo"); if (b) { b.disabled = false; b.textContent = "Отправить"; } tx.focus(); }
  };
}

function groupSettings(gid) {
  const p = $("#gset"); if (!p) return;
  if (!p.hidden) { gsetClose(); openGroup(gid); return; }
  p.hidden = false; document.querySelector(".dk-chatbox").classList.add("with-set");
  if (GMEM_UNSUB) GMEM_UNSUB();
  GMEM_UNSUB = onValue(ref(db, `chat/gmem/${gid}`), (sn) => { GMEM = sn.val() || {}; drawSet(gid); }, (e) => { p.innerHTML = `<div class="dk-msg err">Нет доступа к участникам (${esc(e.code || "")}).</div>`; });
}
function drawSet(gid) {
  const p = $("#gset"), g = GROUPS[gid]; if (!p || !g) return;
  const mem = Object.entries(GMEM).filter(([k]) => k !== g.owner).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name)));
  p.innerHTML = `<div class="dk-gh"><b>⚙ Группа</b><button type="button" class="t3-x" id="gsX" aria-label="Закрыть">✕</button></div>
    <label class="dk-f">Название<input id="gsT" value="${esc(g.title)}" maxlength="80"></label>
    <div class="dk-f">Кто может писать</div>
    ${WRITE.map(([v, n]) => `<label class="dk-rad"><input type="radio" name="gsW" value="${v}"${g.write === v ? " checked" : ""}> ${n}</label>`).join("")}
    <div class="dk-f" style="margin-top:6px">Правила</div>
    <label class="dk-rad"><input type="checkbox" id="gsQ"${g.quiet ? " checked" : ""}> Тихие часы 21:00–7:00</label>
    <label class="dk-rad"><input type="checkbox" id="gsC"${g.closed ? " checked" : ""}> Группа закрыта (каникулы)</label>
    <button type="button" class="t3-btn ghost sm" id="gsPin" style="margin:6px 0">📌 ${g.pin && g.pin.text ? "Изменить закреплённое" : "Закрепить сообщение"}</button>
    <div class="dk-f" style="display:flex;justify-content:space-between;align-items:center">Участники · ${mem.length}<button type="button" class="t3-link" id="gsAdd" style="min-height:28px;padding:3px 9px">＋ Добавить</button></div>
    <div class="dk-mem">${mem.map(([k, m]) => `<div class="dk-mr"><span class="t3-av" style="width:28px;height:28px;font-size:11px;background:${m.role === "pa" ? "#22B573" : m.role === "te" ? "#1FA8F0" : "#FF6B4A"}">${esc(String(m.name || "?").replace(/^Родитель · /, "").slice(0, 2).toUpperCase())}</span>
        <span class="nm">${esc(m.name)}${m.muted ? ` <small class="mut">🔇 не пишет</small>` : ""}</span>
        ${g.write === "some" ? `<label title="Может писать" class="dk-sw"><input type="checkbox" data-wr="${esc(k)}"${m.writer ? " checked" : ""}>✍</label>` : ""}
        ${m.muted ? `<button type="button" class="t3-link" data-unmute="${esc(k)}" title="Разрешить писать">🔊</button>` : ""}
        <button type="button" class="dk-del" data-rm="${esc(k)}" title="Удалить из группы">✕</button></div>`).join("") || `<div class="t3-muted">Пока никого.</div>`}</div>
    <div class="dk-gfoot"><button type="button" class="t3-btn ghost sm" id="gsDel" style="--c:#C2253B">🗑 Удалить группу</button></div>`;
  $("#gsX").onclick = () => { gsetClose(); openGroup(gid); };
  $("#gsT").onchange = async (e) => { const t = e.target.value.trim(); if (!t) return; const up = { [`chat/groups/${gid}/title`]: t }; for (const [, m] of Object.entries(GMEM)) if (m.c) up[`chat/mygroups/${m.c}/${gid}/title`] = t; await update(ref(db), up).catch((x) => alert(x.message)); };
  p.querySelectorAll("[name=gsW]").forEach((r) => (r.onchange = () => update(ref(db, `chat/groups/${gid}`), { write: r.value }).then(() => drawSet(gid)).catch((x) => alert(x.message))));
  $("#gsQ").onchange = (e) => update(ref(db, `chat/groups/${gid}`), { quiet: e.target.checked }).catch((x) => alert(x.message));
  $("#gsC").onchange = (e) => update(ref(db, `chat/groups/${gid}`), { closed: e.target.checked }).catch((x) => alert(x.message));
  $("#gsPin").onclick = () => { const t = prompt("Текст закреплённого сообщения (пусто — открепить):", g.pin?.text || ""); if (t === null) return;
    update(ref(db, `chat/groups/${gid}`), { pin: t.trim() ? { text: t.trim().slice(0, 300), at: Date.now() } : null }).catch((x) => alert(x.message)); };
  p.querySelectorAll("[data-wr]").forEach((c) => (c.onchange = () => { const k = c.dataset.wr, m = GMEM[k] || {}; const up = { [`chat/gmem/${gid}/${k}/writer`]: c.checked }; if (m.c) up[`chat/mygroups/${m.c}/${gid}/w`] = c.checked; update(ref(db), up).catch((x) => alert(x.message)); }));
  p.querySelectorAll("[data-unmute]").forEach((b) => (b.onclick = () => update(ref(db, `chat/gmem/${gid}/${b.dataset.unmute}`), { muted: false }).catch((x) => alert(x.message))));
  p.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = async () => {
    const k = b.dataset.rm, m = GMEM[k]; if (!m || !confirm(`Удалить из группы: ${m.name}?`)) return;
    const up = { [`chat/gmem/${gid}/${k}`]: null, [`chat/groups/${gid}/count`]: Math.max(0, (g.count || 1) - 1) };
    if (m.c && m.role !== "te") up[`chat/mygroups/${m.c}/${gid}`] = null;
    if (m.role === "te") up[`chat/groups/${gid}/tmem/${k}`] = null;
    await update(ref(db), up).catch((x) => alert(x.message));
  }));
  $("#gsAdd").onclick = () => addMembersDlg(gid);
  $("#gsDel").onclick = async () => {
    if (!confirm(`Удалить группу «${g.title}» вместе со всей перепиской? Это нельзя отменить.`)) return;
    const up = { [`chat/groups/${gid}`]: null, [`chat/gmsg/${gid}`]: null, [`chat/gmem/${gid}`]: null };
    for (const [, m] of Object.entries(GMEM)) if (m.c && m.role !== "te") up[`chat/mygroups/${m.c}/${gid}`] = null;
    try { await update(ref(db), up); gsetClose(); CUR = null; renderChat(); } catch (x) { alert(x.message); }
  };
}

// ---------- кандидаты в участники ----------
let ROSTER = null;
async function candidates(type, cls) {
  if (type === "te") {
    const t = (await get(ref(db, "chat/teachers"))).val() || {};
    return Object.entries(t).filter(([uid]) => uid !== USER.uid).map(([uid, x]) => ({ key: uid, c: uid, name: x.name || "Учитель", role: "te" }));
  }
  if (!ROSTER) ROSTER = (await get(ref(db, "roster"))).val() || {};
  const list = Object.entries(ROSTER).filter(([, r]) => r && r.cls === cls).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name)));
  if (type === "pa") return list.filter(([, r]) => r.pcode).map(([code, r]) => ({ c: r.pcode, name: "Родитель · " + (r.name || code), role: "pa" }));
  return list.map(([code, r]) => ({ c: code, name: r.name || code, role: "st" }));
}
async function classesList() {
  if (!ROSTER) ROSTER = (await get(ref(db, "roster"))).val() || {};
  return [...new Set(Object.values(ROSTER).map((r) => r && r.cls).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), "ru", { numeric: true }));
}
function memberWrites(gid, title, type, people, writer) {
  const up = {};
  for (const m of people) {
    if (m.role === "te") { up[`chat/gmem/${gid}/${m.c}`] = { name: m.name, role: "te", writer: true }; up[`chat/groups/${gid}/tmem/${m.c}`] = true; continue; }
    const k = rnd();
    up[`chat/gmem/${gid}/${k}`] = { name: m.name, role: m.role, c: m.c, writer: !!writer, muted: false };
    up[`chat/mygroups/${m.c}/${gid}`] = { g: k, title, type, n: m.name, w: !!writer };
  }
  return up;
}

function modal(html) {
  const ov = document.createElement("div"); ov.className = "t3-chat-ov"; ov.innerHTML = `<div class="dk-modal" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.addEventListener("click", (e) => { if (e.target === ov || e.target.closest("[data-mx]")) close(); });
  return { ov, close, $: (q) => ov.querySelector(q) };
}

async function newGroupDlg() {
  let type = "pa", cls = "", people = [], picked = new Set(), write = GT.pa.write;
  const M = modal(`<div class="dk-gh"><b style="font-size:18px">＋ Новая группа</b><button type="button" class="t3-x" data-mx aria-label="Закрыть">✕</button></div>
    <div class="dk-f">1 · Тип группы</div><div class="dk-types" id="nTypes"></div>
    <div class="dk-f" id="nClsL">2 · Класс</div><div class="dk-trow" id="nCls"><span class="t3-muted">Загружаю классы…</span></div>
    <label class="dk-f">Название<input id="nTitle" maxlength="80"></label>
    <div class="dk-f" style="display:flex;justify-content:space-between">3 · Участники <span><a href="#" id="nAll">все</a> · <a href="#" id="nNone">никого</a></span></div>
    <div class="dk-pick" id="nPeople"><span class="t3-muted">Выберите класс.</span></div>
    <div class="dk-f">4 · Кто пишет</div><div class="dk-trow" id="nWrite"></div>
    <label class="dk-rad"><input type="checkbox" id="nQuiet" checked> Тихие часы 21:00–7:00 (ночью писать нельзя)</label>
    <div class="dk-info" id="nInfo"></div>
    <div class="dk-msg err" id="nErr"></div>
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="t3-btn ghost" data-mx>Отмена</button><button type="button" class="t3-btn" id="nGo" style="--c:#22B573">Создать группу</button></div>`);
  const classes = await classesList().catch(() => []);
  const autoTitle = () => type === "te" ? "Коллеги" : type === "pa" ? `Родители ${cls}` : type === "st" ? `${cls} · класс` : `Проект · ${cls}`;
  async function loadPeople() {
    const box = M.$("#nPeople");
    if (type !== "te" && !cls) { people = []; box.innerHTML = `<span class="t3-muted">Выберите класс.</span>`; return; }
    box.innerHTML = `<span class="t3-muted">Загружаю…</span>`;
    try { people = await candidates(type, cls); } catch (e) { box.innerHTML = `<span class="dk-msg err">Не удалось загрузить список (${esc(e.code || e.message)}).</span>`; return; }
    picked = new Set(type === "pr" ? [] : people.map((x) => x.c));
    drawPeople();
  }
  function drawPeople() {
    const box = M.$("#nPeople");
    box.innerHTML = people.length ? people.map((x) => `<label class="dk-pp${picked.has(x.c) ? " on" : ""}"><input type="checkbox" data-pc="${esc(x.c)}"${picked.has(x.c) ? " checked" : ""}> ${esc(x.name)}</label>`).join("")
      : `<span class="t3-muted">${type === "pa" ? "У учеников этого класса ещё нет кодов родителей (раздел «Ученики и родители»)." : "Никого не найдено."}</span>`;
    box.querySelectorAll("[data-pc]").forEach((c) => (c.onchange = () => { if (c.checked) picked.add(c.dataset.pc); else picked.delete(c.dataset.pc); c.parentElement.classList.toggle("on", c.checked); info(); }));
    info();
  }
  function info() { M.$("#nInfo").textContent = `В группе будет: ${picked.size + 1} (вы + ${picked.size}).` + (type === "pa" ? " Каждый родитель увидит группу в своём кабинете в разделе «Сообщения»." : type === "te" ? "" : " Ученики увидят группу в своей комнате."); }
  function drawTop() {
    M.$("#nTypes").innerHTML = Object.entries(GT).map(([k, t]) => `<button type="button" class="dk-type${k === type ? " on" : ""}" data-ty="${k}" style="--c:${t.color};--cl:${t.light}"><span>${t.icon}</span><b>${t.name}</b><small>${t.note}</small></button>`).join("");
    M.$("#nTypes").querySelectorAll("[data-ty]").forEach((b) => (b.onclick = () => { type = b.dataset.ty; write = GT[type].write; drawTop(); M.$("#nTitle").value = autoTitle(); loadPeople(); }));
    const showCls = type !== "te";
    M.$("#nClsL").hidden = !showCls; M.$("#nCls").hidden = !showCls;
    M.$("#nCls").innerHTML = classes.length ? classes.map((c) => `<button type="button" class="dk-chip${c === cls ? " on" : ""}" aria-pressed="${c === cls}" data-cl="${esc(c)}">${esc(c)}</button>`).join("") : `<span class="t3-muted">Классов пока нет — сначала добавьте учеников.</span>`;
    M.$("#nCls").querySelectorAll("[data-cl]").forEach((b) => (b.onclick = () => { cls = b.dataset.cl; drawTop(); M.$("#nTitle").value = autoTitle(); loadPeople(); }));
    M.$("#nWrite").innerHTML = WRITE.map(([v, n]) => `<button type="button" class="dk-chip${v === write ? " on" : ""}" aria-pressed="${v === write}" data-w="${v}">${n}</button>`).join("");
    M.$("#nWrite").querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { write = b.dataset.w; drawTop(); }));
  }
  drawTop(); M.$("#nTitle").value = autoTitle(); if (type === "te") loadPeople();
  M.$("#nAll").onclick = (e) => { e.preventDefault(); picked = new Set(people.map((x) => x.c)); drawPeople(); };
  M.$("#nNone").onclick = (e) => { e.preventDefault(); picked = new Set(); drawPeople(); };
  M.$("#nGo").onclick = async () => {
    const err = M.$("#nErr"), title = M.$("#nTitle").value.trim();
    if (type !== "te" && !cls) return (err.textContent = "Выберите класс.");
    if (!title) return (err.textContent = "Напишите название группы.");
    const chosen = people.filter((x) => picked.has(x.c));
    M.$("#nGo").disabled = true; err.textContent = "";
    try {
      const gid = push(ref(db, "chat/groups")).key;
      const up = {
        [`chat/groups/${gid}`]: { title, type, cls: type === "te" ? "" : cls, owner: USER.uid, ownerName: myName(), write, quiet: M.$("#nQuiet").checked, closed: false,
          at: Date.now(), lastAt: Date.now(), lastText: "Группа создана", count: chosen.length + 1 },
        [`chat/gmem/${gid}/${USER.uid}`]: { name: myName(), role: "te", writer: true },
        ...memberWrites(gid, title, type, chosen, false),
      };
      await update(ref(db), up);
      M.close(); CUR = { gid }; renderChat();
    } catch (x) { err.textContent = "Не удалось создать (" + (x.code || x.message) + "). Проверьте, что правила Firebase для групп добавлены."; M.$("#nGo").disabled = false; }
  };
}

async function addMembersDlg(gid) {
  const g = GROUPS[gid]; if (!g) return;
  const have = new Set(Object.values(GMEM).map((m) => m.c).concat(Object.keys(GMEM)));
  let type = g.type === "pr" ? "st" : g.type, cls = g.cls;
  const M = modal(`<div class="dk-gh"><b style="font-size:17px">＋ Добавить в «${esc(g.title)}»</b><button type="button" class="t3-x" data-mx>✕</button></div>
    ${g.type !== "te" ? `<div class="dk-trow" id="aCls"></div>` : ""}<div class="dk-pick" id="aList"><span class="t3-muted">Загружаю…</span></div>
    <div class="dk-msg err" id="aErr"></div><div style="display:flex;justify-content:flex-end;gap:8px"><button class="t3-btn ghost" data-mx>Отмена</button><button class="t3-btn" id="aGo" style="--c:#22B573">Добавить</button></div>`);
  let list = [], picked = new Set();
  async function load() {
    if (g.type !== "te") {
      const classes = await classesList().catch(() => []);
      M.$("#aCls").innerHTML = classes.map((c) => `<button type="button" class="dk-chip${c === cls ? " on" : ""}" aria-pressed="${c === cls}" data-cl="${esc(c)}">${esc(c)}</button>`).join("");
      M.$("#aCls").querySelectorAll("[data-cl]").forEach((b) => (b.onclick = () => { cls = b.dataset.cl; load(); }));
    }
    list = (await candidates(type, cls).catch(() => [])).filter((x) => !have.has(x.c));
    picked = new Set();
    M.$("#aList").innerHTML = list.length ? list.map((x) => `<label class="dk-pp"><input type="checkbox" data-pc="${esc(x.c)}"> ${esc(x.name)}</label>`).join("") : `<span class="t3-muted">Все уже в группе.</span>`;
    M.$("#aList").querySelectorAll("[data-pc]").forEach((c) => (c.onchange = () => { if (c.checked) picked.add(c.dataset.pc); else picked.delete(c.dataset.pc); c.parentElement.classList.toggle("on", c.checked); }));
  }
  load();
  M.$("#aGo").onclick = async () => {
    const chosen = list.filter((x) => picked.has(x.c)); if (!chosen.length) return (M.$("#aErr").textContent = "Отметьте, кого добавить.");
    try { await update(ref(db), { ...memberWrites(gid, g.title, g.type, chosen, false), [`chat/groups/${gid}/count`]: (g.count || 1) + chosen.length }); M.close(); }
    catch (x) { M.$("#aErr").textContent = x.code || x.message; }
  };
}
