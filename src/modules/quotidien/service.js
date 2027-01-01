/**
 * Au quotidien · service
 * Demandes à traiter (todo), statut et règles des congés, manager direct,
 * fin de contrat effective, bureau d'une personne.
 */
import { PERMS } from "../../config/constants.js";
import { addDays, daysTo, joursTravailles, moisLab, todayIso } from "../../core/format.js";
import { meCid, peut, uidOf } from "../../core/permissions.js";
import { demandesRoleADecider } from "../../core/role-du-jour.js";
import { S } from "../../core/state.js";
import { payables } from "../documents/service.js";
import { qc } from "../performance/service.js";
import { actionEnRetard } from "./retards.js";
import { proposees } from "./sous-actions.js";
import { candCurrent, candFeu } from "../talents/service.js";

export function todo() {
  if (!(S.live && peut("taches.admin"))) return [];
  const r = rhs(),
    m = todayIso().slice(0, 7),
    T = [],
    add = (lab, n, view, key, val, hint) => {
      if (n > 0) T.push({ lab, n, view, key, val, hint });
    };
  add("Demandes de congé à décider", congesADecider().length, "conges");
  const noK = S.team.filter((t) => !t.fictif && (!S.rh[t.id] || !S.rh[t.id].type));
  add(
    "Consultants sans fiche contractuelle",
    noK.length,
    "contrats",
    "csel",
    (noK[0] || {}).id,
    noK
      .map((t) => t.nom)
      .slice(0, 3)
      .join(", "),
  );
  const inc = S.team.filter((t) => {
    const k = S.rh[t.id];
    return k && k.type && ((k.modePaie !== "Par livrable" && !(Number(k.remuneration) > 0)) || !k.immat);
  });
  add(
    "Fiches contractuelles incomplètes (rémunération, CNPS / NIF)",
    inc.length,
    "contrats",
    "csel",
    (inc[0] || {}).id,
    inc
      .map((t) => t.nom)
      .slice(0, 3)
      .join(", "),
  );
  const fin = S.team.filter((t) => {
    const k = S.rh[t.id];
    return k && effEnd(k) && daysTo(effEnd(k)) <= r.alertOrange && !k.decision;
  });
  add(
    "Fins de contrat sans décision",
    fin.length,
    "fins",
    "",
    "",
    fin
      .map((t) => t.nom)
      .slice(0, 3)
      .join(", "),
  );
  const notif = S.team.filter((t) => {
    const k = S.rh[t.id];
    return (
      k &&
      effEnd(k) &&
      !k.notifiedAt &&
      k.decision &&
      k.decision !== "Renouveler" &&
      daysTo(addDays(effEnd(k), -(Number(k.preavis) || 0))) <= 7
    );
  });
  add("Préavis à notifier sous 7 jours", notif.length, "fins");
  const P = payables(m),
    toPrep = P.filter((t) => !S.paie[t.id + "_" + m]),
    toVal = P.filter((t) => (S.paie[t.id + "_" + m] || {}).statut === "Brouillon"),
    toSend = P.filter((t) => {
      const x = S.paie[t.id + "_" + m];
      return x && x.statut === "Validé" && !x.envoyeLe;
    });
  add("Bulletins de " + moisLab(m) + " à préparer", toPrep.length, "paie", "psel", (toPrep[0] || {}).id);
  add("Bulletins de " + moisLab(m) + " à valider", toVal.length, "paie", "psel", (toVal[0] || {}).id);
  add("Bulletins validés à envoyer", toSend.length, "paie", "psel", (toSend[0] || {}).id);
  const hire = Object.values(S.cands || {}).filter(
    (c) => candCurrent(c) === "fin" && !c.consultantId && candFeu(c) !== "Rouge",
  );
  add(
    "Candidats retenus à intégrer",
    hire.length,
    "recrutement",
    "candSel",
    (hire[0] || {}).id,
    hire
      .map((c) => c.nom)
      .slice(0, 3)
      .join(", "),
  );
  if (peut("acces.gerer")) {
    add("Demandes d'accès en attente", connexionsARelier().length, "acces");
    const R = demandesRoleADecider();
    add(
      "Demandes de rôle temporaire à décider",
      R.length,
      "acces",
      "",
      "",
      R.map((d) => d.nom)
        .slice(0, 3)
        .join(", "),
    );
  }
  const q = qc().filter((x) => x.n > 0);
  add(
    "Anomalies au contrôle qualité",
    q.length,
    "qualite",
    "",
    "",
    q
      .slice(0, 2)
      .map((x) => x.lab)
      .join(" ; "),
  );
  return T;
}
/** Demandes de congé en attente que la personne connectée peut décider. */
export function congesADecider() {
  return S.leaves.filter((l) => leaveStatus(l) === "En attente" && canDecideLeave(l));
}
/** Connexions de comptes qui ne sont reliés à aucune fiche d'accès active. */
export function connexionsARelier() {
  return Object.values(S.demandes || {}).filter((d) => !(S.annu[d.uid] && S.annu[d.uid].actif !== false));
}
/** Actions en retard de la personne connectée. */
export function mesActionsEnRetard() {
  const me = meCid();
  return me ? S.actions.filter((a) => a.cid === me && actionEnRetard(a)) : [];
}
/** Sous-actions proposées à la personne connectée, sans réponse : [{ a, x }]. */
export function mesPropositions() {
  const me = meCid();
  return me ? S.actions.filter((a) => a.cid === me).flatMap((a) => proposees(a).map((x) => ({ a, x }))) : [];
}
export function lateRequest(l) {
  return (
    ["Permission exceptionnelle", "Autorisation d'absence"].includes(l.type) &&
    !l.urgence &&
    l.createdAt &&
    l.createdAt.slice(0, 10) > addDays(l.from, -2)
  );
}
export function permMax(l) {
  const p = PERMS.find((x) => x[0] === l.permission);
  return p ? p[1] : null;
}
export function rhs() {
  return {
    maxTele: 2,
    teamDay: "mar",
    alertRouge: 30,
    alertOrange: 90,
    congeAnnuel: 24,
    relaisConge: 3,
    ...(S.settings.rh || {}),
  };
}
export function managerOf(cid) {
  const t = S.team.find((x) => x.id === cid);
  return t ? S.team.find((x) => x.id === t.coach && x.id !== cid) || null : null;
}
/** Manager direct qui a un accès actif : lui seul décide des congés (docs/DROITS.md). */
export function activeManagerOf(cid) {
  const mg = managerOf(cid);
  if (!mg) return null;
  const inscrit = Object.values(S.acces || {}).some((a) => a.cid === mg.id && a.actif !== false);
  return inscrit || uidOf(mg.id) ? mg : null;
}
/** Rôle d'une personne, d'après l'annuaire des comptes actifs. */
export const roleDuCid = (cid) =>
  (Object.values(S.annu || {}).find((x) => x.cid === cid && x.actif !== false) || {}).role || "";
/** Jours travaillés écoulés depuis le dépôt d'une demande. */
export const joursDAttente = (l) => (l.createdAt ? joursTravailles(l.createdAt.slice(0, 10), todayIso()) : 0);
/** La personne connectée est la gérante, et aucun autre compte n'a un rôle de direction. */
export const seuleADiriger = () =>
  peut("signer") &&
  !Object.entries(S.annu || {}).some(
    ([u, x]) => u !== S.uid && x.actif !== false && ["Gérante", "Direction"].includes(x.role),
  );
/** Qui décide d'un congé, même règle que la base (peut_valider_conge et controler_circuits). */
export function canDecideLeave(l) {
  if (!S.live || S.canWrite === false) return false;
  if (l.cid === meCid()) return seuleADiriger();
  const mg = activeManagerOf(l.cid);
  if (mg && mg.id === meCid()) return true;
  if (peut("conges.sans-manager")) return !mg || joursDAttente(l) > rhs().relaisConge;
  return !mg && peut("conges.gerante") && roleDuCid(l.cid) === "Gérante";
}
export function leaveStatus(l) {
  const d = S.decisions[l.id];
  return d ? d.status : "En attente";
}
export function approvedLeaveOn(cid, day) {
  return S.leaves.find((l) => l.cid === cid && leaveStatus(l) === "Approuvée" && l.from <= day && day <= l.to);
}
export function effEnd(k) {
  if (!k) return "";
  if (k.decision === "Renouveler" && k.renewForme === "CDI") return "";
  return k.decision === "Renouveler" && k.renewedTo ? k.renewedTo : k.end || "";
}
export function bureauOf(cid) {
  const t = S.team.find((x) => x.id === cid);
  return (t && t.bureau) || "Non rattaché";
}
