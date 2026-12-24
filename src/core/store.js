/**
 * Noyau · magasin de documents
 * Copie en mémoire de la table academie.docs (chemin « collection/id » et
 * contenu JSON), avec l'interface doc()/collection() utilisée par les
 * rubriques : lecture, écriture, abonnements. L'écriture passe par
 * Supabase ; les politiques RLS décident de ce qui est accepté.
 *
 * use("db" | "user" | "downloads") se résout une fois la session ouverte.
 */
import { roleA } from "../config/roles.js";
import { invalidArgument, permissionDenied } from "./errors.js";
import { sb } from "./supabase.js";

export const D = {};
const L = { doc: {}, col: {} };
/** Compte connecté, rôle renvoyé par rattacher(), nom lu dans l'annuaire. */
export const session = { ME: null, ROLE: null, NOM: "" };
let ready;
const READY = new Promise((r) => {
  ready = r;
});
/** Signale que la session est ouverte et les documents chargés. */
export const markReady = () => ready();

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const merge = (a, b) => {
  const o = { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) o[k] = isObj(v) && isObj(o[k]) ? merge(o[k], v) : v;
  return o;
};
const colOf = (p) => p.split("/")[0];
const docSnap = (p) => ({ id: p.split("/").slice(1).join("/"), exists: p in D, data: () => clone(D[p]) });
const colSnap = (c) => ({
  docs: Object.keys(D)
    .filter((p) => colOf(p) === c && p.indexOf("/") > 0)
    .map((p) => ({ id: p.slice(c.length + 1), data: () => clone(D[p]) })),
});
/** Prévient les abonnés d'un document et de sa collection. */
export const fire = (p) =>
  setTimeout(() => {
    (L.doc[p] || []).forEach((cb) => cb(docSnap(p)));
    const c = colOf(p);
    (L.col[c] || []).forEach((cb) => cb(colSnap(c)));
  }, 0);
const sub = (map, k, cb, snap) => {
  (map[k] = map[k] || []).push(cb);
  setTimeout(() => cb(snap()), 0);
  return () => {
    map[k] = map[k].filter((x) => x !== cb);
  };
};
const put = async (p, v) => {
  const { error } = await sb().schema("academie").from("docs").upsert({ path: p, data: v });
  if (error) throw permissionDenied(error.message);
  D[p] = clone(v);
  fire(p);
};
/* Même format que les identifiants déjà en base. */
const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const doc = (p) => ({
  id: p.split("/").slice(1).join("/"),
  get: async () => docSnap(p),
  set: async (v) => put(p, clone(v)),
  update: async (v) => {
    if (!(p in D)) throw invalidArgument();
    await put(p, merge(D[p], clone(v)));
  },
  onSnapshot: (cb) => sub(L.doc, p, cb, () => docSnap(p)),
  acquire: async () => ({ acquired: true }),
});
const db = {
  doc,
  collection: (c) => ({
    get: async () => colSnap(c),
    add: async (v) => {
      const id = nouvelId();
      await doc(c + "/" + id).set(v);
      return { id };
    },
    onSnapshot: (cb) => sub(L.col, c, cb, () => colSnap(c)),
    /* Sans identifiant : nouveau document, comme dans Firestore. */
    doc: (id = nouvelId()) => doc(c + "/" + id),
  }),
};
const user = {
  canEdit: async () => roleA(session.ROLE, "equipe.ecrire"),
  isOwner: async () => roleA(session.ROLE, "signer"),
  can: async () => !!session.ROLE,
  me: async () => ({ id: session.ME.id, email: session.ME.email || "", name: session.NOM || session.ME.email || "" }),
};
const downloads = {
  save: async ({ filename, data }) => {
    const b = new Blob([data], { type: "text/html;charset=utf-8" }),
      a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
};

/** Accès aux services une fois la session ouverte. */
export const use = async (k) => {
  await READY;
  return k === "db" ? db : k === "user" ? user : k === "downloads" ? downloads : null;
};
