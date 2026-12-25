/**
 * Livraison et performance · service
 * Indicateurs de progression (metrics, allMetrics), feux, contrôle qualité
 * (qc), charge mensuelle et coach de chaque personne.
 */
import { BUREAUX, COMPS, GRADES, gradeSenior, parcoursDe, STATUTS } from "../../config/constants.js";
import { ROLE_LVL } from "../../config/roles.js";
import { addDays, cap, daysTo, ech, moisLab, prevMonth, sit, todayIso, workDays } from "../../core/format.js";
import { champsManquants } from "../../core/cabinet.js";
import { PLAN, PLANBY } from "../../core/plan.js";
import { S } from "../../core/state.js";
import { dupLiv, kindOf, payables, pset } from "../documents/service.js";
import { actionEnRetard } from "../quotidien/retards.js";
import { lateRequest, permMax } from "../quotidien/service.js";
import { candStages, org } from "../talents/service.js";
import { okUrl } from "../../ui/mail-links.js";
import { peut } from "../../core/permissions.js";

export function applies(e, grade) {
  return e.p === "Commun" || e.p === parcoursDe(grade);
}
export function feu(x, key, low = false) {
  if (x == null || isNaN(x)) return "";
  const [v, o] = S.settings.thr[key];
  return low ? (x <= v ? "Vert" : x <= o ? "Orange" : "Rouge") : x >= v ? "Vert" : x >= o ? "Orange" : "Rouge";
}
/** Thème du mois : l'atelier du parcours, à défaut celui du tronc commun. */
export function theme(m, grade) {
  const L = PLAN.filter((x) => x.m === m && x.type === "Module toolkit" && applies(x, grade)),
    e = L.find((x) => x.p !== "Commun") || L[0];
  return e ? e.title : "";
}
export function metrics(c) {
  const items = PLAN.filter((e) => applies(e, c.grade)),
    P = S.prog[c.id] || {},
    s = sit();
  let due = 0,
    doneDue = 0,
    done = 0,
    ontime = 0,
    late = 0,
    hours = 0,
    notes = [];
  const months = Array.from({ length: 12 }, () => ({ a: 0, d: 0, due: false, notes: [] }));
  const lateList = [],
    weak = [];
  for (const e of items) {
    const r = P[e.code] || {},
      E = ech(e.m),
      isDue = E <= s,
      isDone = r.s === "Terminé",
      mo = months[e.m - 1];
    mo.a++;
    mo.due = E <= s;
    if (isDone) mo.d++;
    if (isDue) {
      due++;
      if (isDone) doneDue++;
    }
    if (isDone) {
      done++;
      if (r.d && r.d <= E) ontime++;
      if (typeof e.h === "number") hours += e.h;
    }
    if (E < s && !isDone) {
      late++;
      lateList.push({ ...e, E, r });
    }
    if (typeof r.n === "number") {
      notes.push(r.n);
      mo.notes.push(r.n);
      if (r.n <= 2) weak.push({ ...e, r });
    }
  }
  const ach = due ? doneDue / due : null,
    ponc = done ? ontime / done : null;
  const note = notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null;
  const st = S.settings;
  const score = due
    ? Math.round(
        100 *
          (st.wAch * ach +
            st.wQual * (note == null ? 0 : Math.min(note, st.noteMax) / st.noteMax) +
            st.wPonc * (ponc == null ? 0 : ponc)),
      )
    : null;
  return {
    assigned: items.length,
    due,
    doneDue,
    ach,
    done,
    ontime,
    ponc,
    note,
    late,
    hours,
    score,
    months,
    lateList,
    weak,
  };
}
export function allMetrics() {
  const rows = S.team.map((c) => ({ c, m: metrics(c) }));
  const scored = rows
    .filter((r) => r.m.score != null)
    .map((r) => r.m.score)
    .sort((a, b) => b - a);
  rows.forEach((r) => {
    r.rank = r.m.score == null ? null : scored.indexOf(r.m.score) + 1;
    r.feu = feu(r.m.score, "score");
  });
  return rows;
}
export function coachName(id) {
  const c = S.team.find((t) => t.id === id);
  return c ? c.nom : id || "–";
}
/* ---------- Contrôle qualité ---------- */
export function qc() {
  const st = S.settings,
    ids = S.team.map((t) => t.id),
    s = sit(),
    out = [];
  const push = (lab, n, where) => out.push({ lab, n, where });
  push("Identifiants de consultants en double", ids.length - new Set(ids).size, "Équipe");
  push("Consultants sans grade valide", S.team.filter((t) => !GRADES.includes(t.grade)).length, "Équipe");
  push(
    "Coachs inconnus",
    S.team.filter((t) => t.coach && t.coach !== "Direction des programmes" && !ids.includes(t.coach)).length,
    "Équipe, colonne Coach",
  );
  push(
    "Consultants sans bureau de rattachement",
    S.team.filter((t) => !BUREAUX.includes(t.bureau)).length,
    "Équipe, colonne Bureau",
  );
  push(
    "Actions en retard (échéance dépassée, non terminées)",
    S.actions.filter((a) => actionEnRetard(a)).length,
    "Actions de la semaine",
  );
  push(
    "Actions avec un lien non sécurisé ou invalide",
    S.actions.filter((a) => (a.liens || []).some((l) => !okUrl(l.url))).length,
    "Actions de la semaine",
  );
  {
    const pm = prevMonth(todayIso().slice(0, 7));
    push(
      `Paie de ${moisLab(pm)} : consultants à payer sans document envoyé`,
      Object.keys(S.paie).length
        ? payables(pm).filter((c) => {
            const x = S.paie[c.id + "_" + pm];
            return !(x && x.envoyeLe);
          }).length
        : 0,
      "Paie",
    );
  }
  push("Livrables payés sur plusieurs mois", dupLiv(), "Paie");
  if (sit() >= S.settings.start) {
    const sen = S.team.filter((t) => gradeSenior(t.grade));
    push(
      "Grades seniors sans priorité de livraison",
      sen.filter((t) => !(S.livr[t.id] && S.livr[t.id].priorite)).length,
      "Priorités de livraison",
    );
    const pm = prevMonth(sit().slice(0, 7));
    if (pm >= S.settings.start.slice(0, 7))
      push(
        `Priorités sans réalisé saisi pour ${moisLab(pm)}`,
        sen.filter(
          (t) => S.livr[t.id] && S.livr[t.id].priorite && !(S.livr[t.id].reel && S.livr[t.id].reel[pm] != null),
        ).length,
        "Priorités de livraison",
      );
    push(
      "Probabilité de livraison sans justification",
      sen.filter((t) => S.livr[t.id] && S.livr[t.id].proba && !S.livr[t.id].justif).length,
      "Priorités de livraison",
    );
  }
  if (peut("acces.lire")) {
    const A = Object.values(S.acces);
    push(
      "Consultants sans accès inscrit (adresse et rôle)",
      S.team.filter((t) => !t.fictif && !A.some((a) => a.cid === t.id && a.actif !== false)).length,
      "Accès et rôles",
    );
    push(
      "Demandes de connexion non traitées",
      Object.values(S.demandes).filter((d) => !S.annu[d.uid]).length,
      "Accès et rôles",
    );
    push(
      "Rôles de niveau Éditeur (à garder au minimum)",
      A.filter((a) => a.actif !== false && ROLE_LVL[a.role] === "Éditeur").length > 3 ? 1 : 0,
      "Accès et rôles",
    );
  }
  push(
    "Suivis rattachés à un consultant inconnu",
    Object.keys(S.prog).filter((k) => !ids.includes(k)).length,
    "Base de suivi",
  );
  let unknown = 0,
    badSt = 0,
    noDate = 0,
    future = 0,
    dateNoDone = 0,
    badNote = 0,
    noteNoLiv = 0,
    noAtt = 0,
    noNote = 0,
    offTrack = 0;
  for (const c of S.team) {
    const P = S.prog[c.id] || {};
    for (const [code, r] of Object.entries(P)) {
      const e = PLANBY[code];
      if (!e) {
        unknown++;
        continue;
      }
      if (r.s && !STATUTS.includes(r.s)) badSt++;
      if (r.s === "Terminé" && !r.d) noDate++;
      if (r.d && r.d > s) future++;
      if (r.d && r.s !== "Terminé") dateNoDone++;
      if (r.n != null && (r.n < 1 || r.n > st.noteMax)) badNote++;
      if (r.n != null && r.l !== "Oui") noteNoLiv++;
      if (e.type === "Formation en ligne" && r.s === "Terminé" && r.a !== "Oui") noAtt++;
      if (e.type === "Module toolkit" && r.s === "Terminé" && r.n == null) noNote++;
      if (!applies(e, c.grade) && r.s && r.s !== "À faire") offTrack++;
    }
  }
  push("Éléments inconnus dans le suivi", unknown, "Base de suivi");
  push("Statuts hors liste", badSt, "Fiche consultant");
  push("Éléments terminés sans date d'achèvement", noDate, "Fiche consultant");
  push("Dates d'achèvement postérieures à la date de situation", future, "Fiche consultant ou Paramètres");
  push("Date d'achèvement sans statut Terminé", dateNoDone, "Fiche consultant");
  push("Notes hors de l'échelle 1 à " + st.noteMax, badNote, "Fiche consultant");
  push("Note saisie sans livrable rendu", noteNoLiv, "Fiche consultant");
  push("Formations en ligne terminées sans attestation", noAtt, "Fiche consultant");
  push("Modules terminés sans note", noNote, "Fiche consultant");
  push("Saisies sur des éléments hors parcours", offTrack, "Fiche consultant");
  push(
    "Pondérations du score différentes de 100 %",
    Math.abs(st.wAch + st.wQual + st.wPonc - 1) > 0.001 ? 1 : 0,
    "Paramètres",
  );
  push(
    "Seuils de feux incohérents",
    Object.entries(st.thr).filter(([k, [v, o]]) => (k === "ret" ? v > o : v < o)).length,
    "Paramètres",
  );
  push("Date de situation antérieure au démarrage", st.situation && st.situation < st.start ? 1 : 0, "Paramètres");
  let over = 0;
  for (let m = 1; m <= 12; m++) for (const g of ["Associate", "Senior Associate"]) if (load(m, g).total > cap()) over++;
  push("Mois dont la charge dépasse la capacité", over, "Parcours");
  push(
    "Demandes d'absence déposées moins de 48 h avant (RI, art. 11)",
    S.leaves.filter(lateRequest).length,
    "Congés et absences",
  );
  push(
    "Arrêts maladie sans certificat enregistré (RI, art. 11)",
    S.leaves.filter((l) => l.type === "Arrêt maladie" && !(S.decisions[l.id] && S.decisions[l.id].justificatif)).length,
    "Congés et absences",
  );
  push(
    "Permissions exceptionnelles au-delà de la durée prévue (RI, art. 17)",
    S.leaves.filter((l) => permMax(l) && workDays(l.from, l.to) > permMax(l)).length,
    "Congés et absences",
  );
  if (peut("rh")) {
    push(
      "Contrats échus sans décision",
      Object.values(S.rh).filter((k) => k.end && daysTo(k.end) < 0 && !k.decision).length,
      "Fins de contrat",
    );
    push(
      "Notifications de fin hors délai de préavis",
      Object.values(S.rh).filter(
        (k) =>
          k.end &&
          k.decision === "Ne pas renouveler" &&
          !k.notifiedAt &&
          daysTo(addDays(k.end, -(Number(k.preavis) || 0))) < 0,
      ).length,
      "Fins de contrat",
    );
    const CS = Object.values(S.cands);
    push(
      "Recrutements directs sans justification écrite",
      CS.filter((c) => c.voie === "Recrutement direct" && !String(c.motifDirect || "").trim()).length,
      "Recrutement",
    );
    push(
      "Candidats retenus sans références validées",
      CS.filter(
        (c) =>
          c.decision === "Retenu" && candStages(c).includes("ref") && ((c.res || {}).ref || {}).resultat !== "Validé",
      ).length,
      "Recrutement",
    );
    push(
      "Candidats retenus sans grille de compétences complète",
      CS.filter((c) => c.decision === "Retenu" && COMPS.some((k) => typeof (c.score || {})[k] !== "number")).length,
      "Recrutement",
    );
    push(
      "Processus normal retenu sans séance de problem solving",
      CS.filter((c) => c.decision === "Retenu" && c.voie === "Processus normal" && !((c.res || {}).ps || {}).resultat)
        .length,
      "Recrutement",
    );
    push(
      "Fiches contractuelles incomplètes (type, rémunération ou N° CNPS / NIF)",
      Object.values(S.rh).filter(
        (k) => !k.type || (k.modePaie !== "Par livrable" && !(Number(k.remuneration) > 0)) || !k.immat,
      ).length,
      "Contrats",
    );
    push(
      "Contrats de prestation en régime hybride ou télétravail (risque de requalification)",
      Object.values(S.rh).filter(
        (k) => k.type === "Contrat de prestation de services" && k.regime && k.regime !== "Présentiel",
      ).length,
      "Contrats",
    );
    push(
      "Identité de l'employeur incomplète dans les documents",
      champsManquants(Object.values(org()).join(" ")).length ? 1 : 0,
      "Contrats, identité de l'employeur",
    );
    push(
      "Consultants sans civilité (Mme ou M.) pour les documents",
      S.team.filter((t) => !t.fictif && !t.civ).length,
      "Équipe",
    );
    push(
      "Paie : cotisations sociales non paramétrées",
      S.team.some((t) => S.rh[t.id] && kindOf(S.rh[t.id]) === "bulletin") && !pset().cotisations.length ? 1 : 0,
      "Paie, paramètres",
    );
    push(
      "Contrats sans accusé de réception du règlement intérieur",
      Object.values(S.rh).filter((k) => !k.riRemis).length,
      "Contrats",
    );
  }
  return out;
}
export function load(m, g) {
  let on = 0,
    at = 0,
    ni = 0;
  for (const e of PLAN)
    if (e.m === m && applies(e, g)) {
      if (typeof e.h !== "number") ni++;
      else if (e.type === "Module toolkit") at += e.h;
      else on += e.h;
    }
  return { on, at, ni, total: on + at };
}
