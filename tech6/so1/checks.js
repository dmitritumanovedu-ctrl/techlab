// СО «Цифровое воспитание» · 6 класс — автоматическая проверка (панель учителя; ключи — из базы).
export const norm = (s) => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[«»“”„]/g, '"').replace(/\s+/g, " ").trim();
const nWord = (s) => norm(s).replace(/[.,!?;:()]/g, " ").replace(/\s+/g, " ").trim();
const nNum = (s) => String(s ?? "").replace(/[\s ]/g, "").replace(",", ".");
const nPages = (s) => String(s ?? "").replace(/[\s]/g, "").replace(/[–—−]/g, "-");

// запрос: каждая группа правил должна найти хотя бы одно своё слово
export function queryOk(q, rules) {
  const t = norm(q), words = t.split(" "), neg = words.filter((w) => w.startsWith("-") && w.length > 1), pos = words.filter((w) => !w.startsWith("-")).join(" ");
  return rules.every((g) => g.some((tok) => {
    if (tok.startsWith("-")) return neg.some((w) => w.startsWith(tok) || tok.startsWith(w) && w.length >= 4);
    if (tok.includes('"') || tok.includes(":")) return t.includes(tok);
    return pos.includes(tok);
  }));
}

export function bonusScore(m) {
  m = m || {}; const c = m.contacts || [], r = m.rules || [];
  const parts = [
    ["Название мессенджера", norm(m.name).length >= 3 ? 2 : 0, 2],
    ["Выбран цвет оформления", m.color ? 1 : 0, 1],
    ["Три контакта", [0, 1, 2].every((i) => norm(c[i]).length >= 2) ? 2 : 0, 2],
    ["Правила безопасного чата", [0, 1, 2].filter((i) => norm(r[i]).length >= 10).length, 3],
    ["Проект сохранён", m.saved ? 2 : 0, 2],
  ];
  return { total: parts.reduce((s, p) => s + p[1], 0), parts };
}

const QUAL0 = [[75, "ОХ", "очень хорошо"], [50, "Х", "хорошо"], [25, "У", "удовлетворительно"], [0, "Н", "неудовлетворительно"]];
export const qualOf = (p, Q = QUAL0) => Q.find(([m]) => p >= m - 1e-9) || Q[Q.length - 1];

export function evaluate(TEST, V, A, K, QUAL = QUAL0) {
  A = A || {};
  const stations = V.stations.map((S, si) => {
    const meta = TEST.stations[si], blocks = [];
    for (const b of S.blocks) {
      const items = [];
      const it = (label, ok, answer, key, max = 1, pts) => items.push({ label, ok: !!ok, pts: pts ?? (ok ? max : 0), max, answer: answer ?? "", key: key ?? "" });
      if (b.type === "select") { const a = A.sel?.[b.id] || {}, k = K.sel[b.id] || {};
        for (const r of b.rows) it(r.text, a[r.id] !== undefined && Number(a[r.id]) === k[r.id], b.options[a[r.id]] ?? "", b.options[k[r.id]]); }
      else if (b.type === "mcq") { const a = A.mcq?.[b.id] || {}, k = K.mcq[b.id] || {};
        for (const q of b.items) it(q.q, a[q.id] !== undefined && Number(a[q.id]) === k[q.id], q.options[a[q.id]] ?? "", q.options[k[q.id]]); }
      else if (b.type === "sort") { const a = A.sort?.[b.id] || {}, k = K.sort[b.id] || {};
        for (const c of b.chips) it(c.text, a[c.id] !== undefined && a[c.id] !== null && Number(a[c.id]) === k[c.id], b.bins[a[c.id]] ?? "", b.bins[k[c.id]]); }
      else if (b.type === "order") { const a = A.ord?.[b.id] || [], k = K.ord[b.id] || [], txt = (id) => b.cards.find((c) => c.id === id)?.text || "";
        const ok = Array.isArray(a) && a.length === k.length; k.forEach((id, i) => it(`${i + 1}. ${txt(id)}`, ok && a[i] === id, ok ? txt(a[i]) : "не расставлено", txt(id))); }
      else if (b.type === "num") { const a = A.num?.[b.id] || {}, k = K.num[b.id] || {};
        for (const r of b.rows) it(r.q, a[r.id] !== undefined && nNum(a[r.id]) === nNum(k[r.id]), a[r.id] ?? "", k[r.id]); }
      else if (b.type === "search") { const st = A.srch?.[b.id] || {}, k = K.srch[b.id] || {};
        b.tasks.forEach((t, i) => { const s = st[t.id] || {}, kk = k[t.id], title = (id) => t.res.find((r) => r.id === id)?.title || "—";
          const bad = Object.keys(s.bad || {}).filter((x) => s.bad[x]).sort();
          it(`Поиск ${i + 1}: запрос`, s.q && queryOk(s.q, kk.rules), s.q || "—", kk.rules.map((g) => g[0]).join(" "));
          it(`Поиск ${i + 1}: нужный результат`, s.need === kk.need, title(s.need), title(kk.need));
          it(`Поиск ${i + 1}: опасные ссылки`, s.go && bad.join() === [...kk.bad].sort().join(), bad.map(title).join("; ") || "не отмечено", kk.bad.map(title).join("; ")); }); }
      else if (b.type === "img") { const s = A.img?.[b.id] || {};
        it("Выполнен поиск по картинке", !!s.go, s.go ? "да" : "нет", "да");
        it(b.q, s.a !== undefined && Number(s.a) === K.img[b.id], b.opts[s.a] ?? "", b.opts[K.img[b.id]]); }
      else if (b.type === "find") { const a = A.find?.[b.id] || {}, k = K.find[b.id] || {};
        for (const q of b.qs) { const x = nWord(a[q.id]), y = nWord(k[q.id]); it(q.q, x && (x === y || x.split(" ").some((w) => w.startsWith(y))), a[q.id] ?? "", k[q.id]); } }
      else if (b.type === "fsearch") { const a = A.fsr?.[b.id]?.ans || {}, k = K.fsr[b.id] || {};
        for (const q of b.qs) it(q.q, a[q.id] !== undefined && (q.type === "num" ? nNum(a[q.id]) === nNum(k[q.id]) : a[q.id] === k[q.id]), a[q.id] ?? "", k[q.id]); }
      else if (b.type === "print") { const p = A.prn?.[b.id]?.p, w = b.want, f = p || {};
        const row = (label, ok, ans, key) => it(`Печать: ${label}`, !!p && ok, p ? ans : "не напечатано", key);
        row("принтер", f.printer === w.printer, f.printer, w.printer); row("страницы", nPages(f.pages) === nPages(w.pages), f.pages, w.pages);
        row("копии", Number(f.copies) === w.copies, f.copies, w.copies); row("ориентация", f.orient === w.orient, f.orient, w.orient);
        row("цвет", f.color === w.color, f.color, w.color); row("двусторонняя", !!f.duplex === w.duplex, f.duplex ? "да" : "нет", w.duplex ? "да" : "нет"); }
      else if (b.type === "chat") { const s = A.chat?.[b.id] || {}, k = K.chat[b.id] || {};
        b.dialogs.forEach((d, i) => { const ch = Object.keys(s[d.id] || {}).filter((x) => s[d.id][x]).map(Number), good = k[d.id] || [];
          const right = ch.filter((x) => good.includes(x)).length, wrong = ch.length - right, pts = Math.max(0, (right - wrong) / good.length);
          it(`Диалог ${i + 1}: ${d.who}`, pts === 1, ch.map((x) => d.opts[x]).join("; ") || "ничего не выбрано", good.map((x) => d.opts[x]).join("; "), 1, Math.round(pts * 100) / 100); }); }
      else if (b.type === "inbox") { const s = A.inbox?.[b.id] || {}, k = K.inbox[b.id] || [];
        const touched = Object.keys(s).some((x) => s[x]);   // ничего не отмечено — задание не выполнено
        for (const l of b.letters) { const ph = k.includes(l.id), mk = !!s[l.id]; it(`${l.from}: «${l.subj}»`, touched && ph === mk, mk ? "отмечено как фишинг" : "не отмечено", ph ? "фишинг" : "настоящее письмо"); } }
      else if (b.type === "mission") { const m = A.mis || {}, k = K.mis[b.id] || {}, ml = m.mail || {};
        const path = m.saved ? `${m.folder}/${m.name}.${String(m.fmt || "").toLowerCase()}` : "";
        const want = `${b.save.folder}/${b.save.name}.${b.save.fmt.toLowerCase()}`;
        it("Запрос для поиска картинки", m.q && k.stems.some((s) => norm(m.q).includes(s)), m.q || "—", b.want);
        it("Выбрана нужная картинка", m.saved && m.pick === k.target, m.pick || "—", k.target);
        it("Папка для сохранения", m.saved && m.folder === b.save.folder, m.folder || "—", b.save.folder);
        it("Имя файла", m.saved && norm(m.name) === norm(b.save.name), m.name || "—", b.save.name);
        it("Формат файла", m.saved && m.fmt === b.save.fmt, m.fmt || "—", b.save.fmt);
        it("Адрес получателя", norm(ml.to) === norm(b.mail.to), ml.to || "—", b.mail.to);
        it("Тема письма", nWord(ml.subj) === nWord(b.mail.subj), ml.subj || "—", b.mail.subj);
        it("Текст письма: приветствие и не меньше 20 знаков", /здравств|добрый|привет/.test(norm(ml.body)) && norm(ml.body).length >= 20, (ml.body || "—").slice(0, 120), "Здравствуйте! …");
        it("Вложение — сохранённая картинка", !!path && ml.att === path && path === want, ml.att || "—", want);
        it("Письмо отправлено", !!ml.sent, ml.sent ? "да" : "нет", "да"); }
      blocks.push({ id: b.id, title: b.title, items });
    }
    const raw = blocks.reduce((s, b) => s + b.items.reduce((t, i) => t + i.pts, 0), 0);
    const rawMax = blocks.reduce((s, b) => s + b.items.reduce((t, i) => t + i.max, 0), 0);
    const score = rawMax ? Math.round((raw / rawMax) * meta.max * 10) / 10 : 0;
    return { n: si + 1, title: meta.title, raw: Math.round(raw * 100) / 100, rawMax, score, max: meta.max, blocks };
  });
  const bonus = bonusScore(A.msg);
  const main = Math.round(stations.reduce((s, x) => s + x.score, 0) * 10) / 10;
  const total = Math.min(TEST.max, Math.round((main + bonus.total) * 10) / 10);
  const pct = (total / TEST.max) * 100;
  return { stations, bonus, main, total, max: TEST.max, pct, qual: qualOf(pct, QUAL) };
}
