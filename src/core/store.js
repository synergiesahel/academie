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
import { annoncerConflit } from "../ui/etat-connexion.js";
import { CONFLIT, conflit, dejaPris, erreurBase, invalidArgument, permissionDenied } from "./errors.js";
import { sb } from "./supabase.js";

export const D = {};
/* Date de dernière modification (updated_at) de chaque document, telle que la base la donne. */
const V = {};
const L = { doc: {}, col: {} };
/** Compte connecté, rôle renvoyé par rattacher(), nom lu dans l'annuaire. */
export const session = { ME: null, ROLE: null, NOM: "" };
let ready;
const READY = new Promise((r) => {
  ready = r;
});
/** Signale que la session est ouverte et les documents chargés. */
export const markReady = () => ready();

/* Même résultat que JSON.parse(JSON.stringify(v)), mais les textes ne sont pas recopiés : un document
   de plusieurs pages n'occupe la mémoire qu'une fois. */
export const clone = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (!v || typeof v !== "object") return v;
  if (typeof v.toJSON === "function") return clone(v.toJSON());
  if (Array.isArray(v)) return v.map((x) => (x === undefined || typeof x === "function" ? null : clone(x)));
  const o = {};
  for (const [k, x] of Object.entries(v)) if (x !== undefined && typeof x !== "function") o[k] = clone(x);
  return o;
};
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
    .filter((p) => p.startsWith(c + "/"))
    .map((p) => ({ id: p.slice(c.length + 1), data: () => clone(D[p]) })),
});
/* Tout ce qui arrive au même moment est annoncé ensemble : une collection dont dix documents changent n'est
   relue qu'une fois, et l'ouverture de l'Académie ne donne qu'un seul rendu complet. */
let aPrevenir = new Set(),
  premiers = [],
  prevu = false;
const annoncer = () => {
  prevu = false;
  const P = aPrevenir,
    N = premiers;
  aPrevenir = new Set();
  premiers = [];
  const appels = N.map(
    ({ map, k, cb, snap }) =>
      () =>
        (map[k] || []).includes(cb) && cb(snap()),
  );
  for (const p of P) for (const cb of L.doc[p] || []) appels.push(() => cb(docSnap(p)));
  for (const c of new Set([...P].map(colOf))) appels.push(() => prevenir(c));
  /* Un abonné en erreur n'empêche pas les autres d'être prévenus. */
  for (const f of appels)
    try {
      f();
    } catch (e) {
      console.error(e);
    }
};
const prevoir = () => {
  if (!prevu) setTimeout(annoncer, 0);
  prevu = true;
};
/** Prévient les abonnés d'un document et de sa collection. */
export const fire = (p) => {
  aPrevenir.add(p);
  prevoir();
};
/** Prévient les abonnés d'une collection tout de suite, après la lecture d'un lot. */
export const prevenir = (c) => (L.col[c] || []).forEach((cb) => cb(colSnap(c)));
const sub = (map, k, cb, snap) => {
  (map[k] = map[k] || []).push(cb);
  premiers.push({ map, k, cb, snap });
  prevoir();
  return () => {
    map[k] = map[k].filter((x) => x !== cb);
  };
};
const table = () => sb().schema("academie").from("docs");
const LIGNE = "path,data,updated_at";
/** Range une ligne lue ou reçue de la base ; faux si elle n'est pas plus récente que celle déjà connue. */
export function recevoir(r) {
  if (V[r.path] && r.updated_at && r.updated_at <= V[r.path]) return false;
  D[r.path] = r.data;
  if (r.updated_at) V[r.path] = r.updated_at;
  return true;
}
/** Oublie un document supprimé. */
export function oublier(p) {
  delete D[p];
  delete V[p];
}
const relire = async (p) => {
  const { data, error } = await table().select(LIGNE).eq("path", p);
  if (error) throw erreurBase(error);
  const r = data && data[0];
  if (r) recevoir(r);
  else oublier(p);
  fire(p);
  return r;
};
/* Une écriture ne passe que si le document est encore celui qui a servi à la préparer (updated_at) :
   sinon il est relu et l'écriture échoue avec le code « conflict », au lieu d'effacer la saisie d'une autre personne. */
const put = async (p, v, { creation = false, sansVersion = false } = {}) => {
  const connu = p in D && !creation,
    version = V[p];
  let q;
  if (connu) {
    q = table().update({ data: v }).eq("path", p);
    if (version && !sansVersion) q = q.eq("updated_at", version);
  } else q = table().insert({ path: p, data: v });
  const { data, error } = await q.select(LIGNE);
  if (error && error.code === "23505") {
    if (await relire(p)) throw creation ? dejaPris() : conflit();
    throw permissionDenied(error.message);
  }
  if (error) throw erreurBase(error);
  if (data && data.length) recevoir(data[0]);
  else {
    const r = await relire(p);
    throw r && r.updated_at === version ? permissionDenied("écriture refusée") : conflit();
  }
  fire(p);
};
/* Une connexion perdue après l'envoi laisse un doute : la base a pu enregistrer sans que la réponse arrive. Au
   second essai, si le document porte déjà ce contenu, l'écriture est faite : ni conflit, ni doublon. Les champs
   que la base inscrit elle-même ne comptent pas ; un auteur différent, si. */
const sansReponse = new Map();
const INSCRITS = ["createdAt", "date", "par", "parUid", "role"];
const pareil = (a, b) => {
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return a === b;
  const A = Object.keys(a),
    B = Object.keys(b);
  return Array.isArray(a) === Array.isArray(b) && A.length === B.length && A.every((k) => k in b && pareil(a[k], b[k]));
};
const sansInscrits = (v) => Object.fromEntries(Object.entries(v).filter(([k]) => !INSCRITS.includes(k)));
const dejaEcrit = (p, v) =>
  p in D &&
  pareil(sansReponse.get(p), v) &&
  pareil(sansInscrits(D[p]), sansInscrits(v)) &&
  (!D[p].parUid || !session.ME || D[p].parUid === session.ME.id);
/* Même format que les identifiants déjà en base. */
const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const doc = (p) => ({
  id: p.split("/").slice(1).join("/"),
  get: async () => docSnap(p),
  set: async (v, options) => {
    const envoi = clone(v);
    if (dejaEcrit(p, envoi)) return void sansReponse.delete(p);
    try {
      await put(p, envoi, options);
      sansReponse.delete(p);
    } catch (e) {
      if (e.code === "conflict" && dejaEcrit(p, envoi)) return void sansReponse.delete(p);
      if (e.code === "reseau") sansReponse.set(p, envoi);
      else sansReponse.delete(p);
      /* La page se réaffiche avec la version relue : le message doit lui survivre. */
      if (e.code === "conflict") annoncerConflit(CONFLIT);
      throw e;
    }
  },
  /** Création seulement : code « exists » si le chemin est déjà pris. */
  create: async (v) => put(p, clone(v), { creation: true }),
  /* Seuls les champs donnés changent : en cas de conflit, ils sont reposés sur la version relue. */
  update: async (v) => {
    for (let essai = 0; ; essai++) {
      if (!(p in D)) throw invalidArgument();
      try {
        return await put(p, merge(D[p], clone(v)));
      } catch (e) {
        if (e.code !== "conflict" || essai === 3) throw e;
      }
    }
  },
  delete: async () => {
    const { data, error } = await table().delete().eq("path", p).select("path");
    if (error) throw erreurBase(error);
    if (!data || !data.length) {
      if (await relire(p)) throw permissionDenied("suppression refusée");
      return;
    }
    oublier(p);
    fire(p);
  },
  onSnapshot: (cb) => sub(L.doc, p, cb, () => docSnap(p)),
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
  save: async ({ filename, data, type = "text/html;charset=utf-8" }) => {
    const b = new Blob([data], { type }),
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
