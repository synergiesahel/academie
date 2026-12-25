/**
 * Noyau · données partagées
 * Écriture partielle d'un document (patchDoc, selfPatch), fusion des données
 * de suivi personnelles et des notes des managers dans l'état (remerge)
 * et annonce de connexion
 * (announce, collections demandes et suivi).
 */
import { nowIso, todayIso } from "./format.js";
import { fusionnerNotes, fusionnerPropositions } from "./notes.js";
import { meCid, peut } from "./permissions.js";
import { S } from "./state.js";

const stripNull = (o) => {
  if (!o || typeof o !== "object") return o;
  const r = {};
  for (const [k, v] of Object.entries(o)) if (v !== null && v !== undefined) r[k] = v;
  return r;
};
export async function patchDoc(path, patch, base) {
  const ref = S.db.doc(path);
  try {
    await ref.update(patch);
  } catch (e) {
    if (e && e.code === "invalid_argument") {
      const s = await ref.get();
      if (s.exists) throw e;
      try {
        await ref.create({ ...(base || {}), ...patch });
      } catch (x) {
        /* Créé entre-temps, ou lors d'un premier essai resté sans réponse : le changement s'y ajoute. */
        if (!x || x.code !== "exists") throw x;
        await ref.update(patch);
      }
    } else throw e;
  }
}
export const selfPatch = (col, patch) => patchDoc(col + "/" + S.uid, patch, { uid: S.uid, cid: meCid() });
/* Fusion des données partagées (saisies par la direction) et des espaces personnels (saisis par chaque consultant) */
export function remerge() {
  const R = S.raw,
    M = S.annu || {},
    cidOf = (u) => (M[u] && M[u].actif !== false ? M[u].cid : null),
    newer = (a, b) => String((a && a.at) || "") >= String((b && b.at) || "");
  const prog = JSON.parse(JSON.stringify(R.prog || {}));
  for (const [u, d] of Object.entries(S.sv)) {
    const cid = cidOf(u);
    if (!cid) continue;
    const P = (prog[cid] = prog[cid] || {});
    for (const [code, it0] of Object.entries(d.prog || {})) {
      const it = stripNull(it0),
        base = P[code] || {};
      delete it.n;
      if (!base.at || newer(it, base)) {
        const n = base.n,
          nat = base.nat || base.at;
        P[code] = { ...it };
        if (n != null) {
          P[code].n = n;
          P[code].nat = nat;
        }
      }
    }
  }
  /* Notes du manager : collection notes, et anciennes notes rangées dans son suivi. */
  const sources = Object.values(R.notes || {});
  for (const [u, d] of Object.entries(S.sv)) {
    const me = cidOf(u);
    if (!me) continue;
    for (const [tc, codes] of Object.entries(d.notes || {})) sources.push({ cid: tc, coach: me, items: codes });
  }
  S.prog = fusionnerNotes(prog, S.team, sources);
  const pres = { ...(R.presence || {}) };
  for (const [u, d] of Object.entries(S.sv)) {
    const cid = cidOf(u);
    if (!cid) continue;
    for (const [w, v] of Object.entries(d.presence || {}))
      pres[cid + "_" + w] = { cid, week: w, days: stripNull(v && v.days) };
  }
  S.presence = pres;
  const acts = [...(R.actions || [])];
  for (const [u, d] of Object.entries(S.sv)) {
    const cid = cidOf(u);
    if (!cid) continue;
    for (const [id, a] of Object.entries(d.actions || {})) if (a) acts.push({ ...a, id, cid, _self: u });
  }
  /* Une action partagée, reprise ensuite dans l'espace de la personne, garde son identifiant : la version
     de l'espace personnel, plus récente, remplace la première au lieu de s'ajouter. */
  S.actions = fusionnerPropositions(
    [...new Map(acts.map((a) => [a.id, a])).values()],
    S.team,
    Object.values(R.notes || {}),
  );
  const livr = { ...(R.livr || {}) };
  for (const [u, d] of Object.entries(S.sv)) {
    const cid = cidOf(u);
    if (cid && d.livr) livr[cid] = { ...d.livr, cid, traj: stripNull(d.livr.traj), reel: stripNull(d.livr.reel) };
  }
  S.livr = livr;
  const leaves = [...(R.leaves || [])],
    dec = { ...(R.decisions || {}) };
  for (const [u, d] of Object.entries(S.ps)) {
    const cid = cidOf(u);
    if (!cid) continue;
    for (const [id, l] of Object.entries(d.leaves || {}))
      if (l) leaves.push({ ...l, id: "p-" + u + "-" + id, cid, _self: u, _lid: id });
  }
  for (const [u, d] of Object.entries(S.av))
    for (const [id, x] of Object.entries(d.decisions || {})) if (x) dec["p-" + u + "-" + id] = x;
  S.leaves = leaves;
  S.decisions = dec;
}
export async function announce() {
  /* Chaque visiteur reconnu est relié à son rôle ; un visiteur inconnu laisse une demande que la direction traite.
     On attend l'annuaire : avant son arrivée, S.annu est vide et toute personne inscrite passerait pour inconnue. */
  if (!S.db || !S.user || !S.annuLu || S.announced) return;
  S.announced = true;
  try {
    const me = await S.user.me();
    S.uid = (me && me.id) || null;
    if (!S.uid) return;
    S.myEmail = me.email || "";
    S.myName = me.name || "";
    if (S.annu[S.uid]) {
      if (S.annu[S.uid].cid && !peut("equipe.ecrire")) {
        const d = S.sv[S.uid];
        if (!d || d.vu !== todayIso()) await selfPatch("suivi", { vu: todayIso() });
      }
      return;
    }
    const ref = S.db.doc("demandes/" + S.uid),
      s = await ref.get();
    if (!s.exists) await ref.set({ uid: S.uid, email: S.myEmail, name: S.myName, at: nowIso() });
  } catch (e) {}
}
