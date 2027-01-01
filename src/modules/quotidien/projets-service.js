/**
 * Au quotidien · service des projets
 * Projets ouverts, qui les tient, choix du projet d'une action, et actions que
 * la personne connectée peut voir. Le responsable d'un projet lit toutes les
 * actions de ce projet par academie.actions_de_mes_projets()
 * (supabase/migrations/20270102090000_projets.sql) : le reste de ses droits ne
 * change pas.
 */
import { esc } from "../../core/format.js";
import { meCid, peut, scopeIds, teamView } from "../../core/permissions.js";
import { rerender } from "../../core/router.js";
import { S } from "../../core/state.js";
import { sb } from "../../core/supabase.js";
import { sansDoublon } from "./regroupement.js";

export const projetDe = (id) => S.projets.find((p) => p.id === id) || null;
export const nomProjet = (id) => (projetDe(id) || {}).nom || "Projet inconnu";
export const estClos = (p) => p.statut === "Clos";
const parNom = (a, b) => a.nom.localeCompare(b.nom, "fr");
export const projetsOuverts = () => S.projets.filter((p) => !estClos(p)).sort(parNom);
export const projetsClos = () => S.projets.filter(estClos).sort(parNom);
/** La personne peut-elle modifier et clore ce projet ? Même règle que academie_prive.tient_projet. */
export const tient = (p) =>
  peut("projets.tenir") || (!!S.uid && p.parUid === S.uid) || (!!meCid() && p.responsable === meCid());

/** Options d'une liste de projets : les projets ouverts, et celui déjà choisi même clos. */
export function optionsProjet(choisi = "") {
  const c = choisi && projetDe(choisi),
    L = projetsOuverts();
  return [...L, ...(c && estClos(c) ? [c] : [])]
    .map(
      (p) =>
        `<option value="${esc(p.id)}" ${p.id === choisi ? "selected" : ""}>${esc(p.nom)}${estClos(p) ? " (clos)" : ""}</option>`,
    )
    .join("");
}

/* ---------- Actions visibles ---------- */
const mesProjets = () => {
  const me = meCid();
  return new Set(me ? S.projets.filter((p) => p.responsable === me).map((p) => p.id) : []);
};
/** La personne voit-elle les actions de toute l'équipe ? */
export const voitTout = () => teamView("actions");
/** Ses actions, celles de ses encadrés, celles des projets dont elle est responsable, ou toutes. */
export function actionsVisibles() {
  const tout = voitTout(),
    sc = scopeIds(),
    miens = mesProjets(),
    lues = (S.projLu && S.projLu.actions) || [];
  return sansDoublon(
    S.actions.filter((a) => tout || sc.includes(a.cid) || miens.has(a.projet)),
    lues.filter((a) => miens.has(a.projet)),
  );
}
/** Nom d'une personne, même quand sa fiche n'est pas lisible : la base le joint à ses actions. */
export function nomPersonne(cid) {
  const t = S.team.find((x) => x.id === cid) || ((S.projLu && S.projLu.actions) || []).find((a) => a.cid === cid),
    p = t ? null : S.projets.find((x) => x.responsable === cid);
  return (t && t.nom) || (p && p.responsableNom) || cid || "–";
}

const FRAICHEUR = 60000;
let enCours = false;
/** Lit les actions des projets dont la personne est responsable. Une lecture par minute au plus. */
export async function lireMesProjets() {
  if (enCours || !S.live || voitTout() || !mesProjets().size) return;
  if (S.projLu && Date.now() - S.projLu.at < FRAICHEUR) return;
  enCours = true;
  let actions = null;
  try {
    const { data, error } = await sb().schema("academie").rpc("actions_de_mes_projets");
    if (!error && Array.isArray(data)) actions = data;
  } catch (e) {}
  enCours = false;
  S.projLu = { at: Date.now(), actions: actions || (S.projLu && S.projLu.actions) || [], erreur: !actions };
  if (S.view === "projets") rerender();
}
