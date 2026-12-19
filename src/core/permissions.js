/**
 * Noyau · permissions d'affichage
 * Rôle courant, sections déléguées, rubriques visibles, page d'accueil,
 * personnes encadrées, droit d'écrire pour une personne.
 */
import { ADMIN_ONLY_VIEWS, OWNER_ONLY_VIEWS, ROLE_VIEWS } from "../config/roles.js";
import { S } from "./state.js";

export function meCid() {
  return S.me && S.me.actif !== false ? S.me.cid || null : null;
}
export function canEditFor(cid) {
  return !!S.live && (S.canAdmin || (!!meCid() && meCid() === cid));
}
export function isCoachOf(cid) {
  const t = S.team.find((x) => x.id === cid);
  return !!(meCid() && t && t.coach === meCid());
}
export function canNote(cid) {
  return !!S.live && (S.canAdmin || isCoachOf(cid));
}
export function uidOf(cid) {
  for (const [u, x] of Object.entries(S.annu || {})) if (x.cid === cid && x.actif !== false) return u;
  return null;
}
export function roleNow() {
  const a = (S.annu || {})[S.uid];
  if (a && a.role) return a.role;
  const x = Object.values(S.acces || {}).find((y) => y.uid && y.uid === S.uid);
  return (x && x.role) || (S.canAdmin ? "Direction" : "");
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
export function viewAllowed(k) {
  if (OWNER_ONLY_VIEWS.includes(k)) return !!S.isOwner;
  if (k === "recrutement") return !!S.canAdmin || mySections().includes(k);
  if (ADMIN_ONLY_VIEWS.includes(k)) return !!S.canAdmin && teamView(k);
  if ((k === "fiche" || k === "actions") && meCid()) return true;
  return teamView(k);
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
  return viewAllowed("tableau") ? "tableau" : meCid() ? "fiche" : viewAllowed("conges") ? "conges" : "reglement";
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
  return (a && a.nom) || S.myName || S.myEmail || "Direction";
}
export function myCid() {
  return meCid() || (myAcces() || {}).cid || null;
}
