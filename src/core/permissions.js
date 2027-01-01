/**
 * Noyau · permissions d'affichage
 * Rôle courant, capacités (peut), sections déléguées, rubriques visibles,
 * page d'accueil, personnes encadrées, droit d'écrire pour une personne.
 * Toutes les règles viennent de config/roles.js : aucune vue ne teste un rôle.
 */
import { GRADES_PROJET } from "../config/constants.js";
import {
  CAPACITES_SECTIONS,
  ROLE_PAR_DEFAUT_ADMIN,
  ROLE_VIEWS,
  VUES_CAPACITE,
  VUES_CAPACITE_SEULE,
  VUES_PERSONNELLES,
  VUES_SAUF,
  roleA,
} from "../config/roles.js";
import { maDelegation } from "./signature.js";
import { S } from "./state.js";
import { session } from "./store.js";

export function meCid() {
  return S.me && S.me.actif !== false ? S.me.cid || null : null;
}
export function canEditFor(cid) {
  return !!S.live && (peut("equipe.ecrire") || (!!meCid() && meCid() === cid));
}
export function isCoachOf(cid) {
  const t = S.team.find((x) => x.id === cid);
  return !!(meCid() && t && t.coach === meCid());
}
export function canNote(cid) {
  return !!S.live && (peut("equipe.ecrire") || isCoachOf(cid));
}
export function uidOf(cid) {
  for (const [u, x] of Object.entries(S.annu || {})) if (x.cid === cid && x.actif !== false) return u;
  return null;
}
export function roleNow() {
  if (session.ROLE) return session.ROLE;
  const a = (S.annu || {})[S.uid];
  if (a && a.role) return a.role;
  const x = Object.values(S.acces || {}).find((y) => y.uid && y.uid === S.uid);
  return (x && x.role) || (S.canAdmin ? ROLE_PAR_DEFAUT_ADMIN : "");
}
function mySections() {
  const a = (S.annu || {})[S.uid];
  if (a && Array.isArray(a.sections)) return a.sections;
  const x = Object.values(S.acces || {}).find((y) => y.uid && y.uid === S.uid);
  return (x && x.sections) || [];
}
export function teamView(k) {
  const r = ROLE_VIEWS[roleNow()];
  return r === "*" || (r || []).includes(k) || mySections().includes(k);
}
const monGrade = () => (S.team.find((x) => x.id === meCid()) || {}).grade;
/** La personne connectée détient-elle la capacité (par son rôle, son grade ou une section) ? */
export function peut(cap) {
  if (roleA(roleNow(), cap)) return true;
  if (cap === "documents.valider" && maDelegation()) return true;
  if (cap === "projets.creer" && GRADES_PROJET.includes(monGrade())) return true;
  return mySections().some((s) => (CAPACITES_SECTIONS[s] || []).includes(cap));
}
export function viewAllowed(k) {
  if (k === "accueil") return !!roleNow() || !!meCid();
  if (VUES_SAUF[k]) return !!roleNow() && !peut(VUES_SAUF[k]);
  if (VUES_CAPACITE_SEULE.includes(k)) return peut(VUES_CAPACITE[k]);
  if (VUES_CAPACITE[k]) return peut(VUES_CAPACITE[k]) && teamView(k);
  if (VUES_PERSONNELLES.includes(k) && meCid()) return true;
  return teamView(k);
}
/** La rubrique est ouverte depuis « Mon espace » par une personne qui voit toute l'équipe. */
export function vueMoi(v) {
  return S.moi === v && teamView("tableau") && !!meCid();
}
export function myReports() {
  const me = meCid();
  return me ? S.team.filter((x) => x.coach === me && x.id !== me) : [];
}
export function scopeIds() {
  const me = meCid();
  return me ? [me, ...myReports().map((x) => x.id)] : [];
}
export function homeView() {
  return viewAllowed("accueil") ? "accueil" : "reglement";
}
function myAcces() {
  return Object.values(S.acces || {}).find((x) => x.uid && x.uid === S.uid) || null;
}
export function myRole() {
  const a = myAcces();
  return ((S.annu || {})[S.uid] || {}).role || (a && a.role) || "";
}
export function myNom() {
  const a = myAcces();
  return (a && a.nom) || S.myName || S.myEmail || ROLE_PAR_DEFAUT_ADMIN;
}
export function myCid() {
  return meCid() || (myAcces() || {}).cid || null;
}
