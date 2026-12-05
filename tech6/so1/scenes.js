// Рисованные «фотографии» для фоторедактора, альбома и коллажа (без внешних картинок).
// drawScene(ctx, name, w, h, stamp) — stamp: "bottom" | "top" | "left" — полоса с датой / надписью, которую нужно обрезать.

const R = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const C = (ctx, x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
const P = (ctx, pts, c) => { ctx.fillStyle = c; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); };
const E = (ctx, x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
function sky(ctx, w, h, top, bot, to = 1) { const g = ctx.createLinearGradient(0, 0, 0, h * to); g.addColorStop(0, top); g.addColorStop(1, bot); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
function tree(ctx, x, y, s, leaf = "#2F7D32") { R(ctx, x - s * .08, y - s * .35, s * .16, s * .35, "#6D4C2F"); P(ctx, [[x, y - s * 1.3], [x - s * .45, y - s * .3], [x + s * .45, y - s * .3]], leaf); P(ctx, [[x, y - s * 1.6], [x - s * .32, y - s * .85], [x + s * .32, y - s * .85]], leaf); }
function cloud(ctx, x, y, s) { E(ctx, x, y, s, s * .45, "#fff"); E(ctx, x + s * .7, y + s * .1, s * .7, s * .35, "#fff"); E(ctx, x - s * .7, y + s * .12, s * .6, s * .3, "#fff"); }

const S = {
  mountains(ctx, w, h) {
    sky(ctx, w, h, "#7EC8F5", "#D8F0FF", .7); C(ctx, w * .78, h * .2, h * .08, "#FFE27A"); cloud(ctx, w * .25, h * .18, w * .06);
    P(ctx, [[0, h * .75], [w * .22, h * .32], [w * .42, h * .7], [w * .6, h * .28], [w * .85, h * .66], [w, h * .45], [w, h], [0, h]], "#5A6B8C");
    P(ctx, [[w * .22, h * .32], [w * .17, h * .42], [w * .27, h * .42]], "#fff"); P(ctx, [[w * .6, h * .28], [w * .54, h * .38], [w * .66, h * .38]], "#fff");
    P(ctx, [[0, h * .82], [w * .3, h * .66], [w * .55, h * .8], [w * .8, h * .68], [w, h * .78], [w, h], [0, h]], "#4E8F45");
    R(ctx, 0, h * .86, w, h * .14, "#3F7A39"); for (let i = 0; i < 7; i++) tree(ctx, w * (.06 + i * .15), h * .9, h * .14, "#2E6B2A");
  },
  city(ctx, w, h) {
    sky(ctx, w, h, "#9AD0F0", "#F3E9D2", .8); C(ctx, w * .18, h * .2, h * .07, "#FFF1A8");
    const cols = ["#C9774D", "#E2B04A", "#8E9EB5", "#D46A6A", "#7BA383", "#B98AC9", "#D9A066"];
    for (let i = 0; i < 9; i++) { const bw = w * .1, bh = h * (.28 + ((i * 37) % 30) / 100), x = i * w * .11;
      R(ctx, x, h * .82 - bh, bw, bh, cols[i % cols.length]);
      for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) if ((r + c + i) % 3) R(ctx, x + bw * (.15 + c * .27), h * .82 - bh + bh * (.08 + r * .15), bw * .16, bh * .08, "#FFF6C8"); }
    R(ctx, 0, h * .82, w, h * .18, "#6B7280"); for (let i = 0; i < 10; i++) R(ctx, w * (.03 + i * .1), h * .9, w * .05, h * .015, "#F5F5F5");
    tree(ctx, w * .92, h * .84, h * .16); tree(ctx, w * .05, h * .84, h * .13);
  },
  sea(ctx, w, h) {
    sky(ctx, w, h, "#5FB4F0", "#CFEAFF", .55); C(ctx, w * .5, h * .5, h * .12, "#FFD76A"); cloud(ctx, w * .2, h * .2, w * .05); cloud(ctx, w * .75, h * .15, w * .04);
    R(ctx, 0, h * .5, w, h * .3, "#2D7FC1"); for (let i = 0; i < 12; i++) R(ctx, w * (i * .09), h * (.55 + (i % 3) * .07), w * .06, h * .008, "#9FD3FF");
    P(ctx, [[0, h * .8], [w * .4, h * .74], [w, h * .82], [w, h], [0, h]], "#F2D59A");
    P(ctx, [[w * .3, h * .64], [w * .38, h * .5], [w * .38, h * .64]], "#fff"); R(ctx, w * .28, h * .64, w * .14, h * .025, "#8B5A2B");
  },
  forest(ctx, w, h) {
    sky(ctx, w, h, "#F7C978", "#FBE7C3", .6); C(ctx, w * .8, h * .22, h * .08, "#FF9F43");
    R(ctx, 0, h * .7, w, h * .3, "#B86B2B");
    const leaf = ["#D9822B", "#C0392B", "#E2B13C", "#A04E1F"];
    for (let i = 0; i < 9; i++) { const x = w * (.05 + i * .11), y = h * (.72 + (i % 2) * .06), s = h * (.18 + (i % 3) * .05);
      R(ctx, x - s * .06, y - s * .6, s * .12, s * .6, "#5D3A1A"); C(ctx, x, y - s * .85, s * .38, leaf[i % 4]); C(ctx, x - s * .22, y - s * .65, s * .25, leaf[(i + 1) % 4]); C(ctx, x + s * .22, y - s * .65, s * .25, leaf[(i + 2) % 4]); }
    for (let i = 0; i < 40; i++) C(ctx, w * ((i * 53) % 100) / 100, h * (.8 + ((i * 29) % 18) / 100), h * .012, leaf[i % 4]);
  },
  school(ctx, w, h) {
    sky(ctx, w, h, "#8CCBF2", "#E2F3FF", .7); cloud(ctx, w * .7, h * .16, w * .05);
    R(ctx, 0, h * .78, w, h * .22, "#7FB069"); R(ctx, w * .18, h * .3, w * .64, h * .5, "#E8C39E"); P(ctx, [[w * .14, h * .32], [w * .5, h * .12], [w * .86, h * .32]], "#B5473A");
    for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) if (!(r === 1 && c === 2)) R(ctx, w * (.23 + c * .115), h * (.38 + r * .18), w * .07, h * .1, "#BDE3FF");
    R(ctx, w * .46, h * .58, w * .08, h * .22, "#7A4B2A"); R(ctx, w * .47, h * .2, w * .06, h * .05, "#fff"); C(ctx, w * .5, h * .225, h * .018, "#333");
    R(ctx, w * .1, h * .2, w * .006, h * .58, "#666"); R(ctx, w * .106, h * .2, w * .07, h * .05, "#2563EB"); R(ctx, w * .106, h * .25, w * .07, h * .05, "#FACC15");
    tree(ctx, w * .9, h * .82, h * .2);
  },
  flowers(ctx, w, h) {
    sky(ctx, w, h, "#A7DBF7", "#E9F7FF", .6); C(ctx, w * .15, h * .18, h * .07, "#FFE27A");
    R(ctx, 0, h * .6, w, h * .4, "#6DBE4B");
    const col = ["#E84A5F", "#FFB703", "#B5179E", "#F72585", "#FB8500", "#FFFFFF"];
    for (let i = 0; i < 26; i++) { const x = w * ((i * 37) % 100) / 100, y = h * (.66 + ((i * 17) % 30) / 100), s = h * .035;
      R(ctx, x - 1.5, y, 3, h * .08, "#2E7D32"); for (let k = 0; k < 5; k++) C(ctx, x + Math.cos(k * 1.26) * s, y + Math.sin(k * 1.26) * s, s * .7, col[i % col.length]); C(ctx, x, y, s * .5, "#FFD43B"); }
  },
  beach(ctx, w, h) { S.sea(ctx, w, h); R(ctx, w * .62, h * .7, w * .012, h * .2, "#8B5A2B"); P(ctx, [[w * .5, h * .72], [w * .625, h * .6], [w * .75, h * .72]], "#E63946"); },
  sun(ctx, w, h) { sky(ctx, w, h, "#FFB347", "#FFE8B0"); ctx.strokeStyle = "#FF8C00"; ctx.lineWidth = h * .03; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ctx.beginPath(); ctx.moveTo(w * .5 + Math.cos(a) * h * .25, h * .5 + Math.sin(a) * h * .25); ctx.lineTo(w * .5 + Math.cos(a) * h * .4, h * .5 + Math.sin(a) * h * .4); ctx.stroke(); } C(ctx, w * .5, h * .5, h * .2, "#FFD23F"); },
  watermelon(ctx, w, h) { R(ctx, 0, 0, w, h, "#FDF0D5"); ctx.fillStyle = "#2D6A4F"; ctx.beginPath(); ctx.arc(w * .5, h * .35, h * .5, 0, Math.PI); ctx.fill(); ctx.fillStyle = "#EF476F"; ctx.beginPath(); ctx.arc(w * .5, h * .35, h * .44, 0, Math.PI); ctx.fill(); for (let i = 0; i < 9; i++) E(ctx, w * (.3 + i * .05), h * (.5 + (i % 2) * .12), h * .015, h * .025, "#222"); },
  icecream(ctx, w, h) { R(ctx, 0, 0, w, h, "#CDEFFF"); P(ctx, [[w * .4, h * .45], [w * .6, h * .45], [w * .5, h * .92]], "#D9A066"); C(ctx, w * .44, h * .42, h * .12, "#FFB5C2"); C(ctx, w * .56, h * .42, h * .12, "#FFF3B0"); C(ctx, w * .5, h * .28, h * .12, "#8D5524"); C(ctx, w * .5, h * .15, h * .035, "#E63946"); },
  snowman(ctx, w, h) { sky(ctx, w, h, "#9DB7D5", "#E8F0FA"); R(ctx, 0, h * .78, w, h * .22, "#fff"); C(ctx, w * .5, h * .7, h * .17, "#fff"); C(ctx, w * .5, h * .45, h * .12, "#fff"); C(ctx, w * .5, h * .27, h * .09, "#fff"); P(ctx, [[w * .5, h * .27], [w * .58, h * .29], [w * .5, h * .3]], "#FF7F11"); C(ctx, w * .48, h * .25, h * .01, "#222"); C(ctx, w * .52, h * .25, h * .01, "#222"); R(ctx, w * .44, h * .13, w * .12, h * .07, "#222"); for (let i = 0; i < 30; i++) C(ctx, w * ((i * 41) % 100) / 100, h * ((i * 23) % 70) / 100, h * .008, "#fff"); },
  xmastree(ctx, w, h) { R(ctx, 0, 0, w, h, "#1D3557"); tree(ctx, w * .5, h * .92, h * .55, "#2A9D8F"); const c = ["#E63946", "#FFD166", "#F1FAEE", "#4CC9F0"]; for (let i = 0; i < 14; i++) C(ctx, w * (.4 + ((i * 13) % 20) / 100), h * (.4 + ((i * 7) % 45) / 100), h * .015, c[i % 4]); P(ctx, [[w * .5, h * .02], [w * .52, h * .07], [w * .5, h * .1], [w * .48, h * .07]], "#FFD166"); },
  autumn(ctx, w, h) { S.forest(ctx, w, h); },
  cake(ctx, w, h) { R(ctx, 0, 0, w, h, "#FCE4EC"); R(ctx, w * .25, h * .5, w * .5, h * .3, "#F4A261"); R(ctx, w * .25, h * .45, w * .5, h * .08, "#FFF"); R(ctx, w * .32, h * .3, w * .36, h * .17, "#E76F51"); for (let i = 0; i < 4; i++) { R(ctx, w * (.36 + i * .09), h * .18, w * .015, h * .12, "#4CC9F0"); E(ctx, w * (.367 + i * .09), h * .16, h * .015, h * .03, "#FFB703"); } },
  books(ctx, w, h) { R(ctx, 0, 0, w, h, "#F1E3D3"); R(ctx, 0, h * .78, w, h * .06, "#8B5A2B"); const c = ["#2563EB", "#E63946", "#2A9D8F", "#F4A261", "#7C3AED", "#FFB703"]; for (let i = 0; i < 9; i++) R(ctx, w * (.12 + i * .085), h * (.3 + (i % 3) * .05), w * .07, h * (.48 - (i % 3) * .05), c[i % c.length]); },
  rain(ctx, w, h) { sky(ctx, w, h, "#6C7A89", "#B8C2CC"); E(ctx, w * .35, h * .2, w * .18, h * .1, "#8D99AE"); E(ctx, w * .6, h * .18, w * .2, h * .11, "#8D99AE"); ctx.strokeStyle = "#DDE6F0"; ctx.lineWidth = 2; for (let i = 0; i < 50; i++) { const x = w * ((i * 37) % 100) / 100, y = h * (.3 + ((i * 19) % 60) / 100); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 16); ctx.stroke(); } R(ctx, 0, h * .88, w, h * .12, "#4A5568"); },
  globe(ctx, w, h) { R(ctx, 0, 0, w, h, "#EAF4FF"); R(ctx, w * .47, h * .75, w * .06, h * .1, "#8B5A2B"); R(ctx, w * .38, h * .85, w * .24, h * .04, "#8B5A2B"); C(ctx, w * .5, h * .42, h * .3, "#4CA3DD"); E(ctx, w * .44, h * .35, h * .1, h * .07, "#5DB55F"); E(ctx, w * .58, h * .5, h * .08, h * .12, "#5DB55F"); E(ctx, w * .5, h * .2, h * .06, h * .03, "#5DB55F"); },
  pencils(ctx, w, h) { R(ctx, 0, 0, w, h, "#FFF8E7"); const c = ["#E63946", "#FFB703", "#2A9D8F", "#2563EB", "#7C3AED", "#FB8500"]; for (let i = 0; i < 6; i++) { const x = w * (.2 + i * .11); R(ctx, x, h * .25, w * .07, h * .5, c[i]); P(ctx, [[x, h * .75], [x + w * .07, h * .75], [x + w * .035, h * .88]], "#F2D3A2"); P(ctx, [[x + w * .025, h * .845], [x + w * .045, h * .845], [x + w * .035, h * .88]], "#333"); } },
  butterfly(ctx, w, h) { sky(ctx, w, h, "#C9F2C7", "#F5FFF0"); E(ctx, w * .42, h * .4, h * .16, h * .2, "#F72585"); E(ctx, w * .58, h * .4, h * .16, h * .2, "#F72585"); E(ctx, w * .44, h * .62, h * .11, h * .13, "#7209B7"); E(ctx, w * .56, h * .62, h * .11, h * .13, "#7209B7"); E(ctx, w * .5, h * .5, h * .03, h * .22, "#333"); C(ctx, w * .42, h * .4, h * .05, "#FFD60A"); C(ctx, w * .58, h * .4, h * .05, "#FFD60A"); },
  balloons(ctx, w, h) { R(ctx, 0, 0, w, h, "#E0F7FA"); const c = ["#E63946", "#FFB703", "#2A9D8F", "#7C3AED", "#2563EB"]; ctx.strokeStyle = "#555"; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const x = w * (.2 + i * .15), y = h * (.3 + (i % 2) * .12); ctx.beginPath(); ctx.moveTo(x, y + h * .12); ctx.lineTo(w * .5, h * .92); ctx.stroke(); E(ctx, x, y, h * .09, h * .12, c[i]); } },
  river(ctx, w, h) { sky(ctx, w, h, "#9AD0F0", "#E6F6FF", .5); R(ctx, 0, h * .45, w, h * .55, "#7FB069"); P(ctx, [[w * .45, h * .45], [w * .55, h * .45], [w * .8, h], [w * .2, h]], "#3A86C8"); for (let i = 0; i < 5; i++) tree(ctx, w * (.08 + i * .05), h * (.55 + i * .06), h * .14); for (let i = 0; i < 4; i++) tree(ctx, w * (.75 + i * .06), h * (.55 + i * .07), h * .14); },
};
S.cat = S.butterfly;
export const SCENE_NAMES = Object.keys(S);

export function drawScene(ctx, name, w, h, stamp) {
  ctx.save(); (S[name] || S.mountains)(ctx, w, h); ctx.restore();
  if (!stamp) return;
  ctx.save();
  const fs = Math.round(h * .07);
  ctx.font = `700 ${fs}px "Courier New", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (stamp === "bottom") { R(ctx, 0, h * .86, w, h * .14, "#111"); ctx.fillStyle = "#FF8A00"; ctx.fillText("14.07.2019  12:35", w / 2, h * .93); }
  if (stamp === "top") { R(ctx, 0, 0, w, h * .14, "rgba(255,255,255,.92)"); ctx.fillStyle = "#C1121F"; ctx.fillText("ОБРАЗЕЦ · ОБРАЗЕЦ · ОБРАЗЕЦ", w / 2, h * .07); }
  if (stamp === "left") { R(ctx, 0, 0, w * .14, h, "#111"); ctx.fillStyle = "#FF8A00"; ctx.translate(w * .07, h / 2); ctx.rotate(-Math.PI / 2); ctx.fillText("03.09.2025", 0, 0); }
  ctx.restore();
}

// Картинка сцены нужного размера (кэш), повернутая на q четвертей по часовой стрелке
const cache = new Map();
export function sceneCanvas(name, w, h, stamp = null, q = 0) {
  const key = [name, w, h, stamp, q].join("|");
  if (cache.has(key)) return cache.get(key);
  const base = document.createElement("canvas"); base.width = w; base.height = h;
  drawScene(base.getContext("2d"), name, w, h, stamp);
  let out = base;
  q = ((q % 4) + 4) % 4;
  if (q) {
    out = document.createElement("canvas");
    out.width = q % 2 ? h : w; out.height = q % 2 ? w : h;
    const c = out.getContext("2d"); c.translate(out.width / 2, out.height / 2); c.rotate(q * Math.PI / 2); c.drawImage(base, -w / 2, -h / 2);
  }
  cache.set(key, out);
  return out;
}

export const SCENE_TITLE = { mountains: "горы", city: "город", sea: "море", forest: "осенний лес", school: "школа", flowers: "цветы", beach: "пляж", sun: "солнце",
  watermelon: "арбуз", icecream: "мороженое", snowman: "снеговик", xmastree: "ёлка", autumn: "листопад", cake: "торт", books: "книги", rain: "дождь",
  globe: "глобус", pencils: "карандаши", butterfly: "бабочка", balloons: "шарики", river: "река", cat: "кошка" };
