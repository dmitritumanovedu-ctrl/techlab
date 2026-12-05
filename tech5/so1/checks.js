// Суммативная «Цифровое воспитание» · 5 класс — автоматическая проверка.
// Общий модуль: страница ученика использует только проверки практических заданий,
// панель учителя — всё целиком (вместе с ключами из базы).

export const norm = (s) => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[«»"'.,!?:;()\-–—]/g, " ").replace(/\s+/g, " ").trim();
const baseName = (s) => norm(String(s ?? "").replace(/\.(jpe?g|png|gif|bmp)$/i, ""));

// ---------- Проводник ----------
export function cloneTree(t) { return JSON.parse(JSON.stringify(t)); }
export function fsState(block, A) {
  if (A && A.fs) { try { const s = JSON.parse(A.fs); if (s && s.tree) return s; } catch (e) {} }
  return { tree: cloneTree(block.tree), trash: cloneTree(block.trash) };
}
export function folderAt(tree, path) {
  let list = tree, node = null;
  for (const part of String(path).split("/").filter(Boolean)) {
    node = (list || []).find((x) => x.d && norm(x.n) === norm(part));
    if (!node) return null;
    list = node.c;
  }
  return node;
}
export function fsCheck(c, st) {
  if (c.k === "dir") return !!folderAt(st.tree, c.p);
  if (c.k === "empty") { const f = folderAt(st.tree, c.p); return !!f && !(f.c || []).length; }
  if (c.k === "trash") return (st.trash || []).some((x) => x.node.o === c.id);
  if (c.k === "obj") {
    const f = folderAt(st.tree, c.p); if (!f) return false;
    return (f.c || []).some((x) => x.o === c.id && (!c.n || norm(x.n) === norm(c.n)));
  }
  return false;
}
export const fsTaskOk = (task, st) => task.c.every((c) => fsCheck(c, st));

// ---------- Фоторедактор ----------
export const ED0 = { rot: 0, ct: 0, cb: 0, cl: 0, cr: 0, w: 0, h: 0, lock: true, br: 0, co: 0, fx: "none", fr: "none", tx: "", saved: null };
export function photoStepOk(c, e, block) {
  e = { ...ED0, ...(e || {}) };
  switch (c.k) {
    case "rot": return ((block.srcRot || 0) + (e.rot || 0)) % 4 === 0;
    case "crop": { const v = { t: e.ct, b: e.cb, l: e.cl, r: e.cr };
      return v[c.side] >= c.min && v[c.side] <= c.max && Object.entries(v).every(([s, x]) => s === c.side || x <= 5); }
    case "effect": return e.fx === c.v;
    case "bright": return e.br >= c.min && e.br <= c.max;
    case "contrast": return e.co >= c.min && e.co <= c.max;
    case "size": return Number(e.w) === c.w && Number(e.h) === c.h;
    case "frame": return e.fr === c.v;
    case "text": return norm(e.tx) === norm(c.v);
    case "save": return !!e.saved && baseName(e.saved.name) === norm(c.name) && e.saved.fmt === c.fmt;
  }
  return false;
}

// ---------- Студия звукозаписи ----------
export function recScore(rec) {
  rec = rec || {};
  if (rec.mic === false) return { raw: 0, max: 0, nomic: true };
  const ok = (p) => p && Number(p.sec) >= 2;
  const raw = (ok(rec.p0) ? 1 : 0) + (ok(rec.p1) ? 1 : 0) + ((rec.p0?.played || rec.p1?.played) ? 1 : 0);
  return { raw, max: 3 };
}

// ---------- Мастерская (бонус) ----------
export function bonusScore(col) {
  col = col || {};
  const cells = col.cells || [], need = Number(col.layout) || 0;
  const parts = [
    ["Все окошки коллажа заполнены", need > 0 && cells.length >= need && cells.slice(0, need).every(Boolean) ? 3 : 0, 3],
    ["Есть заголовок", norm(col.title).length >= 3 ? 2 : 0, 2],
    ["Применён эффект", (col.fx || []).slice(0, need).some((x) => x && x !== "none") ? 2 : 0, 2],
    ["Фон или рамка", (col.bg && col.bg !== "#ffffff") || col.frame ? 1 : 0, 1],
    ["Коллаж сохранён", col.saved && norm(col.saved.name).length >= 2 && col.saved.fmt ? 2 : 0, 2],
  ];
  return { total: parts.reduce((s, p) => s + p[1], 0), parts };
}

// =====================================================================
//  Полная проверка (панель учителя). keys — ключи этого варианта.
// =====================================================================
// Шкала квалификативов передаётся из engine/grading.js (общая для всего сайта TechLab)
const QUAL0 = [[75, "ОХ", "очень хорошо"], [50, "Х", "хорошо"], [25, "У", "удовлетворительно"], [0, "Н", "неудовлетворительно"]];
export const qualOf = (p, Q = QUAL0) => Q.find(([m]) => p >= m - 1e-9) || Q[Q.length - 1];

export function evaluate(TEST, V, A, K, QUAL = QUAL0) {
  A = A || {};
  const stations = V.stations.map((S, si) => {
    const meta = TEST.stations[si], blocks = [];
    for (const b of S.blocks) {
      const items = [];
      const it = (label, ok, answer, key, max = 1, pts) => items.push({ label, ok: !!ok, pts: pts ?? (ok ? max : 0), max, answer: answer ?? "", key: key ?? "" });
      if (b.type === "select") {
        const a = A.sel?.[b.id] || {}, k = K.sel[b.id] || {};
        for (const r of b.rows) it(r.text, a[r.id] !== undefined && Number(a[r.id]) === k[r.id], b.options[a[r.id]] ?? "", b.options[k[r.id]]);
      } else if (b.type === "mcq") {
        const a = A.mcq?.[b.id] || {}, k = K.mcq[b.id] || {};
        for (const q of b.items) it(q.q, a[q.id] !== undefined && Number(a[q.id]) === k[q.id], q.options[a[q.id]] ?? "", q.options[k[q.id]]);
      } else if (b.type === "sort") {
        const a = A.sort?.[b.id] || {}, k = K.sort[b.id] || {};
        for (const c of b.chips) it(c.text, a[c.id] !== undefined && a[c.id] !== null && Number(a[c.id]) === k[c.id], b.bins[a[c.id]] ?? "", b.bins[k[c.id]]);
      } else if (b.type === "order") {
        const a = A.ord?.[b.id] || [], k = K.ord[b.id] || [], txt = (id) => b.cards.find((c) => c.id === id)?.text || "";
        const moved = Array.isArray(a) && a.length === k.length;
        k.forEach((id, i) => it(`${i + 1}. ${txt(id)}`, moved && a[i] === id, moved ? txt(a[i]) : "не расставлено", txt(id)));
      } else if (b.type === "fs") {
        const st = fsState(b, A);
        b.tasks.forEach((t, i) => it(`${i + 1}) ${t.t}`, fsTaskOk(t, st), fsTaskOk(t, st) ? "выполнено" : "не выполнено", "выполнено"));
      } else if (b.type === "photo") {
        const e = A.ed?.[b.id];
        b.steps.forEach((s, i) => { const ok = photoStepOk(s.c, e, b); it(`${b.title}: ${s.t}`, ok, ok ? "выполнено" : describeEd(s.c, e, b), "выполнено"); });
      } else if (b.type === "rec") {
        const r = recScore(A.rec);
        if (r.nomic) it("Запись голоса (микрофон недоступен — не учитывается)", false, "нет микрофона", "", 0, 0);
        else {
          b.phrases.forEach((p, i) => { const x = A.rec?.["p" + i]; it(`Запись фразы ${i + 1}`, x && x.sec >= 2, x ? `${Math.round(x.sec)} с` : "нет записи", "≥ 2 с"); });
          it("Запись прослушана", A.rec?.p0?.played || A.rec?.p1?.played, A.rec?.p0?.played || A.rec?.p1?.played ? "да" : "нет", "да");
        }
      } else if (b.type === "album") {
        const al = A.alb || {}, items = al.items || [], refs = items.map((x) => x.r), good = K.album?.[b.id] || [];
        const own = ["own1", "own2"];
        it(`Название альбома «${b.name}»`, norm(al.name) === norm(b.name), al.name || "—", b.name);
        it("Обе свои фотографии со станции 4 в альбоме", own.every((o) => refs.includes(o)), refs.filter((r) => own.includes(r)).length + " из 2", "2 из 2");
        it("Все картинки на тему альбома", good.every((g) => refs.includes(g)), refs.filter((r) => good.includes(r)).length + " из " + good.length, good.length + " из " + good.length);
        it("Нет лишних картинок", refs.length > 0 && refs.every((r) => good.includes(r) || own.includes(r)), refs.filter((r) => !good.includes(r) && !own.includes(r)).length + " лишних", "0 лишних");
        it("Первой стоит фото со станции 4 (№ 1)", refs[0] === "own1", refs[0] || "—", "own1");
        it("У каждой картинки есть подпись", items.length > 0 && items.every((x) => norm(x.cap).length >= 3), items.filter((x) => norm(x.cap).length >= 3).length + " из " + items.length, "все");
      }
      blocks.push({ id: b.id, title: b.title, items });
    }
    const raw = blocks.reduce((s, b) => s + b.items.reduce((t, i) => t + i.pts, 0), 0);
    const rawMax = blocks.reduce((s, b) => s + b.items.reduce((t, i) => t + i.max, 0), 0);
    const score = rawMax ? Math.round((raw / rawMax) * meta.max * 10) / 10 : 0;
    return { n: si + 1, title: meta.title, raw, rawMax, score, max: meta.max, blocks };
  });
  const bonus = bonusScore(A.col);
  const main = Math.round(stations.reduce((s, x) => s + x.score, 0) * 10) / 10;
  const total = Math.min(TEST.max, Math.round((main + bonus.total) * 10) / 10);
  const pct = (total / TEST.max) * 100;
  return { stations, bonus, main, total, max: TEST.max, pct, qual: qualOf(pct, QUAL) };
}

function describeEd(c, e, b) {
  e = { ...ED0, ...(e || {}) };
  switch (c.k) {
    case "rot": return "поворот неверный";
    case "crop": return `обрезано: сверху ${e.ct}%, снизу ${e.cb}%, слева ${e.cl}%, справа ${e.cr}%`;
    case "effect": return "эффект: " + ({ none: "нет", gray: "чёрно-белый", sepia: "сепия", neg: "негатив", blur: "размытие", vivid: "яркие цвета" }[e.fx] || e.fx);
    case "bright": return "яркость " + e.br;
    case "contrast": return "контраст " + e.co;
    case "size": return `${e.w || "?"} × ${e.h || "?"}`;
    case "frame": return "рамка: " + ({ none: "нет", white: "белая", black: "чёрная", color: "цветная" }[e.fr] || e.fr);
    case "text": return e.tx ? `«${e.tx}»` : "нет подписи";
    case "save": return e.saved ? `${e.saved.name}.${String(e.saved.fmt).toLowerCase()}` : "не сохранено";
  }
  return "";
}
