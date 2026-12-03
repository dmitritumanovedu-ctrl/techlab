// =====================================================================
//  TechLab · Доступ к работам (страница учителя)
//   • 🙋 просьбы учеников «пройти заново» → «Разрешить» / «Отклонить»;
//   • 📱 попытки открыть работу с другого устройства → «Разрешить на новом устройстве»;
//   • список: кто открыл / пишет / сдал каждую работу; «Разрешить заново», «Сбросить устройство».
//  Данные: access/<работа>/<код>, accessGrant/<работа>/<код>, accessMsg/<работа>/<код>.
//  Правила базы — файл firebase-rules-dostup.txt в корне сайта.
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, update, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "../firebase-config.js";
import { roleOf, pendingHtml } from "../engine/staff.js?v=3";

const $ = (s, el = document) => el.querySelector(s);
const app = $("#app");
const fb = initializeApp(firebaseConfig);
const db = getDatabase(fb), auth = getAuth(fb);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const when = (t) => t ? new Date(t).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
const devName = (ua) => { ua = String(ua || ""); return /iPhone|iPad/.test(ua) ? "iPhone / iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "компьютер Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "компьютер Linux" : "устройство"; };
const STATE = { open: ["open", "открыл"], active: ["active", "пишет"], done: ["done", "сдал"] };

let ACC = {}, GRANT = {}, MSG = {}, USER = null, F = { cls: localStorage.getItem("tl_acc_cls") || "", q: "", st: "" };
const unsub = [];

onAuthStateChanged(auth, async (user) => {
  unsub.splice(0).forEach((u) => u());
  if (!user) return showLogin();
  USER = user;
  $("#who").innerHTML = `${esc(user.email)} · <a href="#" id="logout" style="color:inherit">выйти</a>`;
  $("#logout").onclick = (e) => { e.preventDefault(); signOut(auth); };
  const role = await roleOf(db, user);
  if (role === "pending") { app.innerHTML = pendingHtml(user, esc); return; }
  const fail = (e) => {
    console.error(e);
    app.innerHTML = `<a class="backlink" href="./">← Центр управления</a><div class="card center" style="max-width:720px"><h2>Нет доступа к разделу</h2>
      <p>В правилах базы Firebase ещё нет разделов <code>access</code>, <code>accessGrant</code>, <code>accessMsg</code>.
      Добавьте их по инструкции из файла <b>firebase-rules-dostup.txt</b> и обновите страницу.</p><p class="muted">${esc(e.code || e.message)}</p></div>`;
  };
  unsub.push(onValue(ref(db, "access"), (s) => { ACC = s.val() || {}; render(); }, fail));
  unsub.push(onValue(ref(db, "accessGrant"), (s) => { GRANT = s.val() || {}; render(); }, fail));
  unsub.push(onValue(ref(db, "accessMsg"), (s) => { MSG = s.val() || {}; render(); }, fail));
});

function showLogin() {
  $("#who").textContent = "";
  app.innerHTML = `<div class="card center"><h2>Вход для учителя</h2><p class="muted">Войдите через свой Google-аккаунт учителя.</p>
    <div class="err" id="err"></div><button class="btn" id="go">Войти через Google</button></div>`;
  $("#go").onclick = async () => { try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch (e) { $("#err").textContent = "Не удалось войти: " + (e.code || e.message); } };
}

// все записи одним списком
function rows() {
  const out = [];
  for (const [page, codes] of Object.entries(ACC)) for (const [code, a] of Object.entries(codes || {})) {
    out.push({ page, code, a: a || {}, g: GRANT[page]?.[code] || null, m: MSG[page]?.[code] || null });
  }
  for (const [page, codes] of Object.entries(MSG)) for (const [code, m] of Object.entries(codes || {})) {
    if (!ACC[page]?.[code]) out.push({ page, code, a: { name: m?.name, cls: m?.cls, title: m?.title }, g: GRANT[page]?.[code] || null, m });
  }
  return out;
}
const reqOpen = (x) => x.m?.req?.kind === "retake" && !(x.g?.at > x.m.req.at);
const alertOpen = (x) => !!x.m?.alert;

function render() {
  const all = rows();
  const reqs = all.filter(reqOpen).sort((a, b) => b.m.req.at - a.m.req.at);
  const alerts = all.filter(alertOpen).sort((a, b) => b.m.alert.at - a.m.alert.at);
  const classes = [...new Set(all.map((x) => x.a.cls).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
  const q = F.q.toLowerCase();
  const list = all.filter((x) => x.a.state && (!F.cls || x.a.cls === F.cls) && (!F.st || x.a.state === F.st)
    && (!q || `${x.a.name} ${x.a.title}`.toLowerCase().includes(q)))
    .sort((a, b) => (b.a.doneAt || b.a.activeAt || b.a.openedAt || 0) - (a.a.doneAt || a.a.activeAt || a.a.openedAt || 0)).slice(0, 400);
  const who = (x) => `<div class="who"><b>${esc(x.a.name || x.code)}</b>${x.a.cls ? `, ${esc(x.a.cls)}` : ""}<div class="meta">${esc(x.a.title || x.page)}</div></div>`;
  app.innerHTML = `<a class="backlink" href="./">← Центр управления</a>
  <div class="card">
    <h2>🙋 Просьбы пройти заново ${reqs.length ? `<span class="badge">${reqs.length}</span>` : ""}</h2>
    <p class="muted">Каждую работу ученик выполняет один раз. Сдал — открыть её снова не может, пока вы не разрешите.</p>
    <div class="acc-list">${reqs.length ? reqs.map((x) => `<div class="acc-row">${who(x)}
      <span class="meta">сдал: ${when(x.a.doneAt)} · просьба: ${when(x.m.req.at)}${x.a.retakes ? ` · уже пересдавал: ${x.a.retakes}` : ""}</span>
      <span class="btns"><button class="btn small" data-grant="${esc(x.page)}|${esc(x.code)}">✅ Разрешить</button>
      <button class="btn small ghost" data-deny="${esc(x.page)}|${esc(x.code)}">✕ Отклонить</button></span></div>`).join("") : `<div class="empty">Просьб нет.</div>`}</div>
  </div>
  <div class="card">
    <h2>📱 Вход с другого устройства ${alerts.length ? `<span class="badge">${alerts.length}</span>` : ""}</h2>
    <p class="muted">Ученик уже выполняет работу на одном устройстве и попытался открыть её с тем же кодом на другом. Если первое устройство сломалось или разрядилось — разрешите продолжить на новом.</p>
    <div class="acc-list">${alerts.length ? alerts.map((x) => `<div class="acc-row">${who(x)}
      <span class="meta">${when(x.m.alert.at)} · попытка с: ${esc(devName(x.m.alert.ua))}${x.a.ua ? ` · работает на: ${esc(devName(x.a.ua))}` : ""}</span>
      <span class="btns"><button class="btn small" data-dev="${esc(x.page)}|${esc(x.code)}">🔄 Разрешить на новом устройстве</button>
      <button class="btn small ghost" data-hide="${esc(x.page)}|${esc(x.code)}">✕ Скрыть</button></span></div>`).join("") : `<div class="empty">Попыток не было.</div>`}</div>
  </div>
  <div class="card">
    <h2>Все работы учеников</h2>
    <div class="tbar">
      <select id="fCls"><option value="">Все классы</option>${classes.map((c) => `<option ${c === F.cls ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <select id="fSt"><option value="">Любое состояние</option>${Object.entries(STATE).map(([k, v]) => `<option value="${k}" ${k === F.st ? "selected" : ""}>${v[1]}</option>`).join("")}</select>
      <input id="fQ" type="search" placeholder="Фамилия или работа" value="${esc(F.q)}">
    </div>
    <div style="overflow-x:auto"><table class="acc"><thead><tr><th>Ученик</th><th>Класс</th><th>Работа</th><th>Состояние</th><th>Когда</th><th>Устройство</th><th></th></tr></thead><tbody>
    ${list.length ? list.map((x) => { const s = STATE[x.a.state] || STATE.open; const k = `${esc(x.page)}|${esc(x.code)}`;
      return `<tr><td><b>${esc(x.a.name || x.code)}</b></td><td>${esc(x.a.cls || "")}</td><td>${esc(x.a.title || x.page)}</td>
        <td><span class="pill ${s[0]}">${s[1]}</span>${x.a.retakes ? ` <span class="meta">пересдача ×${x.a.retakes}</span>` : ""}</td>
        <td>${when(x.a.doneAt || x.a.activeAt || x.a.openedAt)}</td><td class="meta">${esc(devName(x.a.ua))}</td>
        <td style="white-space:nowrap">${x.a.state === "done" ? `<button class="btn small ghost" data-grant="${k}" title="Ученик сможет пройти работу ещё раз">↻ Разрешить заново</button>` : ""}
          ${x.a.state === "active" ? `<button class="btn small ghost" data-dev="${k}" title="Работу можно будет открыть на другом устройстве">🔄 Сбросить устройство</button>` : ""}</td></tr>`; }).join("")
      : `<tr><td colspan="7" class="muted">Пока пусто. Записи появятся, когда ученики откроют работы по своему коду.</td></tr>`}
    </tbody></table></div>
  </div>`;
  $("#fCls").onchange = (e) => { F.cls = e.target.value; localStorage.setItem("tl_acc_cls", F.cls); render(); };
  $("#fSt").onchange = (e) => { F.st = e.target.value; render(); };
  $("#fQ").oninput = (e) => { F.q = e.target.value; clearTimeout(render._t); render._t = setTimeout(() => { render(); const i = $("#fQ"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  const act = (sel, fn) => app.querySelectorAll(sel).forEach((b) => b.onclick = async () => {
    const [page, code] = b.getAttribute(sel.slice(1, -1)).split("|"); b.disabled = true;
    try { await fn(page, code); } catch (e) { alert("Не получилось: " + (e.code || e.message) + "\nПроверьте правила базы (firebase-rules-dostup.txt)."); b.disabled = false; }
  });
  act("[data-grant]", async (p, c) => {
    const a = ACC[p]?.[c] || {};
    if (!confirm(`Разрешить пройти заново: ${a.name || c}?\n«${a.title || p}»\nНовая попытка будет отдельной записью в результатах.`)) { render(); return; }
    await set(ref(db, `accessGrant/${p}/${c}`), { at: Date.now(), by: USER?.email || "" });
    await update(ref(db, `accessMsg/${p}/${c}`), { req: null });
  });
  act("[data-deny]", (p, c) => update(ref(db, `accessMsg/${p}/${c}`), { req: null }));
  act("[data-hide]", (p, c) => update(ref(db, `accessMsg/${p}/${c}`), { alert: null }));
  act("[data-dev]", async (p, c) => {
    await update(ref(db, `access/${p}/${c}`), { device: null, state: "open" });
    await update(ref(db, `accessMsg/${p}/${c}`), { alert: null });
  });
}
