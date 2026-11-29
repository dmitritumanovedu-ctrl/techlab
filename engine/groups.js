// =====================================================================
//  TechLab · групповые чаты — сторона ученика и родителя
//
//  Данные в Firebase (правила — firebase-rules-chat.json):
//    chat/groups/<gid>          = { title, type: "pa"|"st"|"pr"|"te", cls, owner, ownerName, write: "all"|"teacher"|"some",
//                                   quiet, closed, pin: {text, at}, lastAt, lastText, count }
//    chat/gmem/<gid>/<ключ>     = { name, role, c (код), writer, muted }   — видит только учитель
//    chat/mygroups/<код>/<gid>  = { g: <ключ участника>, title, type }       — «мои группы» ученика/родителя
//    chat/gmsg/<gid>/<id>       = { k: <ключ>, n: имя, r: роль, text, at }
//  Ключ участника — случайная строка только для этой группы: личный код ученика в сообщениях не виден.
//  Создаёт группы, добавляет и удаляет участников только учитель (стол учителя → «Сообщения»).
// =====================================================================
import { firebaseConfig } from "../firebase-config.js";
import { readDb } from "./fbrest.js?v=1";

const BASE = String(firebaseConfig.databaseURL || "").replace(/\/+$/, "");
const enc = (p) => String(p).split("/").filter(Boolean).map(encodeURIComponent).join("/");
export const GTYPES = {
  pa: { icon: "👪", name: "Родители класса", color: "#22B573" },
  st: { icon: "📣", name: "Класс", color: "#FFB31F" },
  pr: { icon: "🛠", name: "Проектная группа", color: "#8E5CF7" },
  te: { icon: "👩‍🏫", name: "Коллеги", color: "#1FA8F0" },
};

async function rest(method, path, body) {
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(`${BASE}/${enc(path)}.json`, { method, body: JSON.stringify(body), signal: ctrl.signal });
    if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
    return await r.json();
  } finally { clearTimeout(tm); }
}

// Группы, в которых состоит ученик или родитель (по своему коду)
export async function myGroups(code) {
  const mine = await readDb(`chat/mygroups/${code}`, { tries: 2 }).catch(() => null);
  const list = Object.entries(mine || {}).filter(([, x]) => x && x.g);
  const metas = await Promise.all(list.map(([gid]) => readDb(`chat/groups/${gid}`, { tries: 1 }).catch(() => null)));
  return list.map(([gid, x], i) => ({ ...(metas[i] || { title: x.title, type: x.type }), gid, g: x.g, myName: x.n || "", writer: !!x.w })).filter((x) => x.title && !x.deleted);
}

// Тихие часы: 21:00–7:00 по времени устройства
export const isQuiet = (gr) => { if (!gr || !gr.quiet) return false; const h = new Date().getHours(); return h >= 21 || h < 7; };
export const canWrite = (gr) => !gr.closed && (gr.write === "all" || (gr.write === "some" && gr.writer));

export async function loadGroupMsgs(gid) {
  const m = await readDb(`chat/gmsg/${gid}`, { tries: 2 });
  return Object.values(m || {}).filter((x) => x && x.text).sort((a, b) => (a.at || 0) - (b.at || 0));
}

export async function sendGroupMsg(gr, role, text) {
  const name = gr.myName;
  const t = String(text).trim().slice(0, 1500);
  await rest("POST", `chat/gmsg/${gr.gid}`, { k: gr.g, n: name, r: role, text: t, at: { ".sv": "timestamp" } });
  await rest("PATCH", `chat/groups/${gr.gid}`, { lastAt: { ".sv": "timestamp" }, lastText: (name + ": " + t).slice(0, 80) }).catch(() => {});
}
