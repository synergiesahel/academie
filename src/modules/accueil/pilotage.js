/**
 * Accueil · pilotage
 * Partie haute de la page d'accueil, inspirée d'un tableau de bord d'équipe :
 * salutation, trois compteurs, échelle de la quinzaine (quinzaine.js), échéances
 * des 14 prochains jours, liste « À traiter en priorité », dernière activité et
 * « En attente d'une autre personne ».
 * Tout est calculé à partir de l'état S, c'est-à-dire des seules données que
 * la base renvoie à la personne connectée (RLS, docs/DROITS.md) ; les éléments
 * réservés à une capacité (peut) le restent ici. Aucune donnée n'est écrite.
 */
import { addDays, ech, esc, fcfa, lastDay, moisLab, monday, pluriel as pl, todayIso } from "../../core/format.js";
import { adresseDe, pathOf } from "../../config/navigation.js";
import { meCid, myNom, peut } from "../../core/permissions.js";
import { PLAN, planLabel } from "../../core/plan.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { documentsAValider } from "../../core/signature.js";
import { quinzaine, rendreQuinzaine } from "./quinzaine.js";
import { emplacementPage, suivre } from "../../ui/retour.js";
import { deciderConge } from "../quotidien/decision-conge.js";
import {
  achatsAAutoriser,
  decaissementsAValider,
  honorairesAValider,
  facturesAPayer,
  facturesEnRetard,
  prestationsAValider,
  propositionsAValider,
} from "../comptabilite/attente.js";
import { reste, somme } from "../comptabilite/calculs.js";
import { pset } from "../documents/service.js";
import { ECYCLES } from "../performance/evaluation.js";
import { applies, coachName, metrics } from "../performance/service.js";
import {
  activeManagerOf,
  canDecideLeave,
  seuleADiriger,
  congesADecider,
  effEnd,
  leaveStatus,
  mesActionsEnRetard,
  mesPropositions,
  rhs,
  todo,
  roleDuCid,
} from "../quotidien/service.js";

/** Cycle d'évaluation en cours : le premier dont la dernière étape n'est pas passée, sinon le dernier daté. */
function cycleEnCours(t = todayIso()) {
  const C = Object.entries(ECYCLES).filter(([, c]) => c.steps.length),
    fin = ([, c]) => c.steps[c.steps.length - 1].slice(1).pop();
  return (C.find((x) => fin(x) >= t) || C[C.length - 1] || ["2026-12", { steps: [] }])[0];
}
/** Date d'une étape du cycle (dernier jour si l'étape dure plusieurs jours). */
function etape(cy, i) {
  const s = (ECYCLES[cy] || { steps: [] }).steps[i];
  return s ? s[2] || s[1] : null;
}
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS_COURTS = ["D", "L", "M", "M", "J", "V", "S"];
const JOURS_LONGS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const dateDe = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
/** « 26 déc. » */
export function dateCourte(s) {
  const d = dateDe(s);
  return `${d.getDate()} ${MOIS_COURTS[d.getMonth()]}`;
}
/** « dimanche 20 décembre » */
function jourEtMois(s) {
  const d = dateDe(s);
  return `${JOURS_LONGS[d.getDay()]} ${d.getDate()} ${moisLab(s.slice(0, 7)).split(" ")[0].toLowerCase()}`;
}
/** « dimanche 20 décembre 2026 » */
const dateLongue = (s) => `${jourEtMois(s)} ${s.slice(0, 4)}`;
function prenom() {
  const c = meCid() ? S.team.find((t) => t.id === meCid()) : null,
    nom = (c && c.nom) || myNom() || "";
  return nom.split(/\s+/)[0] || "";
}
/** Le premier mois du parcours dont l'échéance n'est pas passée (même règle que blocs.js). */
function moisCourant(ref) {
  for (let m = 1; m <= 12; m++) if (ech(m) >= ref) return m;
  return 12;
}

/* ---------- Éléments à traiter ---------- */

/** Titres des deux premiers livrables, avec leur code, puis le nombre des autres. */
function titres(L) {
  return (
    L.slice(0, 2)
      .map((e) => planLabel(e.code))
      .join(" ; ") + (L.length > 2 ? ` ; ${L.length - 2} de plus` : "")
  );
}

/**
 * Chaque élément : titre, détail, date limite (ISO ou null), nature
 * (« decision » : la personne décide ; « action » : la personne fait), et la
 * rubrique à ouvrir (vue, plus jump ou fiche ; de : personne inscrite dans l'adresse).
 */
export function elementsATraiter(t = todayIso()) {
  const E = [],
    me = meCid(),
    admin = !!S.live && peut("taches.admin");

  /* Congés que la personne décide (manager direct, ou gérante sans manager) */
  for (const l of congesADecider())
    E.push({
      cle: "conge-" + l.id,
      titre: `Décider du congé de ${coachName(l.cid)}`,
      detail:
        l.from === l.to
          ? `${l.type}, le ${dateCourte(l.from)}`
          : `${l.type}, du ${dateCourte(l.from)} au ${dateCourte(l.to)}`,
      date: addDays(l.from, -1),
      nature: "decision",
      vue: "conges",
      /* Un arrêt maladie se décide dans la rubrique, où l'on coche le certificat reçu. */
      conge: l.type === "Arrêt maladie" ? null : l.id,
    });

  /* Documents numérotés qui attendent la validation de la gérante ou de la personne déléguée */
  const aValider = S.live && peut("documents.valider") ? documentsAValider() : [];
  if (aValider.length)
    E.push({
      cle: "signature",
      titre: aValider.length > 1 ? `Valider ${aValider.length} documents` : "Valider un document",
      detail: aValider
        .slice(0, 2)
        .map((e) => `${e.titre || e.type} de ${e.nom || "?"}`)
        .join(" ; "),
      nombre: aValider.length,
      date: null,
      nature: "decision",
      vue: "signature",
    });

  /* Comptabilité : une ligne par sorte de travail, avec son total */
  const compta = (cle, L, un, plusieurs, montant, plus) =>
    L.length &&
    E.push({
      cle: "compta-" + cle,
      titre: L.length > 1 ? `${plusieurs[0]} ${L.length} ${plusieurs[1]}` : un,
      detail: fcfa(somme(L, montant)),
      nombre: L.length,
      date: null,
      nature: "action",
      ...plus,
    });
  const du = (f) => reste(f, S.compta.ops),
    decision = { nature: "decision" };
  compta("decaissements", decaissementsAValider(), "Signer un paiement", ["Signer", "paiements"], (o) => o.montant, {
    ...decision,
    vue: "tresorerie",
  });
  compta("achats", achatsAAutoriser(), "Autoriser un achat", ["Autoriser", "achats"], (a) => a.montant, {
    ...decision,
    vue: "achats",
  });
  compta("rapports", prestationsAValider(), "Valider un rapport", ["Valider", "rapports"], (x) => x.montant, {
    ...decision,
    vue: "prestataires",
  });
  compta("honoraires", honorairesAValider(), "Valider des honoraires", ["Valider", "honoraires"], (x) => x.montant, {
    ...decision,
    vue: "prestataires",
  });
  const regles = propositionsAValider();
  if (regles.length)
    E.push({
      cle: "compta-regles",
      titre: regles.length > 1 ? `Valider ${regles.length} changements de règles` : "Valider un changement de règles",
      detail: regles.map((p) => p.nom).join(", "),
      nombre: regles.length,
      date: null,
      nature: "decision",
      vue: "comptes",
    });
  compta("relances", facturesEnRetard(t), "Relancer un client", ["Relancer", "factures clients"], du, {
    vue: "factures",
  });
  compta("payer", facturesAPayer(addDays(t, 7)), "Payer une facture", ["Payer", "factures"], du, { vue: "factures" });

  if (me) {
    /* Sous-actions que l'on me propose, sans réponse de ma part */
    const props = mesPropositions();
    if (props.length)
      E.push({
        cle: "sous-actions",
        titre:
          props.length > 1
            ? `Répondre à ${props.length} sous-actions proposées`
            : "Répondre à une sous-action proposée",
        detail: props
          .slice(0, 2)
          .map(({ x }) => x.titre)
          .join(" ; "),
        nombre: props.length,
        date: null,
        nature: "decision",
        vue: "actions",
        jump: `actions|afC|${me}`,
      });
    /* Mes actions de la semaine, non terminées, avec une échéance, et celles que le menu compte en retard */
    const wk = monday(t),
      retards = mesActionsEnRetard();
    for (const a of S.actions.filter(
      (a) =>
        retards.includes(a) ||
        (a.cid === me && a.week === wk && a.echeance && a.statut !== "Terminé" && a.statut !== "Reporté"),
    ))
      E.push({
        cle: "action-" + a.id,
        titre: a.titre || "Action sans titre",
        detail: `Action de la semaine${a.week === wk ? "" : " du " + dateCourte(a.week)}, ${String(a.statut || "À faire").toLowerCase()}`,
        date: a.echeance || addDays(a.week, 4),
        nature: "action",
        vue: "actions",
        jump: `actions|afC|${me}`,
      });
    /* Mes livrables : ceux des mois passés non terminés, puis ceux du mois */
    const c = S.team.find((x) => x.id === me);
    if (c) {
      const P = S.prog[c.id] || {},
        m = moisCourant(t),
        retard = metrics(c).lateList;
      if (retard.length) {
        const premier = [...retard].sort((a, b) => a.m - b.m)[0];
        E.push({
          cle: "livrables-retard",
          titre:
            retard.length > 1
              ? `${retard.length} livrables des mois précédents à terminer`
              : `Livrable ${premier.code} : ${premier.title}`,
          detail: retard.length > 1 ? titres(retard) : `Mois ${premier.m} du parcours`,
          date: ech(premier.m),
          nature: "action",
          vue: "fiche",
          fiche: c.id,
        });
      }
      const ouverts = PLAN.filter(
        (e) =>
          e.m === m &&
          applies(e, c.grade) &&
          (P[e.code] || {}).s !== "Terminé" &&
          !retard.some((r) => r.code === e.code),
      );
      if (ouverts.length)
        E.push({
          cle: "livrables-mois",
          titre: `${pl(ouverts.length, "livrable", "livrables")} du mois ${m} à terminer`,
          detail: titres(ouverts),
          date: ech(m),
          nature: "action",
          vue: "fiche",
          fiche: c.id,
        });
    }
    /* Évaluation : ma fiche à remettre, les 1x1 que je mène */
    const cy = cycleEnCours(t);
    for (const e of Object.values(S.evals || {}).filter((e) => e.cycle === cy)) {
      const st = e.statut || "Fiche à remplir";
      if (e.cid === me && st === "Fiche à remplir")
        E.push({
          cle: "eval-fiche",
          titre: "Remettre ma fiche d'évaluation",
          detail: `Cycle ${(ECYCLES[cy].lab || cy).toLowerCase()}`,
          date: etape(cy, 1),
          nature: "action",
          vue: "evaluation",
        });
      if (e.reviewer === me && e.cid !== me && st === "Fiche remise")
        E.push({
          cle: "eval-1x1-" + e.cid,
          titre: `Mener le 1x1 d'évaluation de ${coachName(e.cid)}`,
          detail: "Sa fiche est remise",
          date: etape(cy, 2),
          nature: "action",
          vue: "evaluation",
        });
    }
  }

  if (admin) {
    const r = rhs(),
      decide = peut("renouvellements.decider");
    /* Fins de contrat et préavis, une ligne par personne, datées. La décision se prend dans
       Renouvellements ; qui ne décide pas (RH et support) suit l'échéance dans Fins de contrat. */
    const decideDe = (cid) => decide && (cid !== me || seuleADiriger());
    for (const p of S.team) {
      const k = S.rh[p.id],
        fin = effEnd(k);
      if (!k || !fin) continue;
      const preavis = addDays(fin, -(Number(k.preavis) || 0)),
        discussion = k.decision === "En discussion";
      if (discussion ? addDays(t, 7) >= preavis : !k.decision && addDays(t, r.alertOrange) >= fin)
        E.push({
          cle: "fin-" + p.id,
          titre: decideDe(p.id) ? `Décider de la fin de contrat de ${p.nom}` : `Suivre la fin de contrat de ${p.nom}`,
          detail: discussion ? "Discussion en cours" : "Aucune décision de renouvellement",
          date: fin,
          ...(decideDe(p.id)
            ? { nature: "decision", vue: "renouvellement", jump: `renouvellement|rnPers|${p.id}`, de: p.id }
            : { nature: "action", vue: "fins" }),
        });
      if (k.decision === "Ne pas renouveler" && !k.notifiedAt && addDays(t, 7) >= preavis)
        E.push({
          cle: "preavis-" + p.id,
          titre: `Notifier le préavis de ${p.nom}`,
          detail: `Fin le ${dateCourte(fin)}`,
          date: preavis,
          nature: "action",
          vue: "fins",
        });
    }
    /* Le reste de la liste « À traiter » des administrateurs, sans date */
    for (const x of todo().filter((x) => x.view !== "conges" && x.view !== "fins"))
      E.push({
        cle: "todo-" + x.lab,
        titre: x.lab,
        detail: `${x.n} ${x.hint ? "· " + x.hint : ""}`.trim(),
        nombre: x.n,
        date: null,
        nature: x.view === "acces" || x.view === "recrutement" ? "decision" : "action",
        vue: x.view,
        jump: `${x.view}|${x.key || ""}|${x.val || ""}`,
      });
  }
  return E;
}

/** Tri : en retard d'abord, puis par date limite, puis sans date ; les décisions avant à égalité. */
export function trier(E, t = todayIso()) {
  const rang = (e) => (e.date && e.date < t ? 0 : e.date ? 1 : 2);
  return [...E].sort(
    (a, b) =>
      rang(a) - rang(b) ||
      String(a.date || "").localeCompare(String(b.date || "")) ||
      (a.nature === "decision" ? 0 : 1) - (b.nature === "decision" ? 0 : 1) ||
      a.titre.localeCompare(b.titre),
  );
}

/* ---------- Compteurs ---------- */

/** Ce que la personne a terminé ou décidé depuis lundi : ses actions, ses livrables, ses validations. */
export function faitesCetteSemaine(t = todayIso()) {
  const me = meCid(),
    wk = monday(t);
  let n = 0;
  if (me) {
    n += S.actions.filter((a) => a.cid === me && a.week === wk && a.statut === "Terminé").length;
    n += Object.values(S.prog[me] || {}).filter((r) => r && r.s === "Terminé" && r.d && r.d >= wk && r.d <= t).length;
  }
  const v = (S.valids || {})[S.uid];
  if (v) n += Object.values(v.e || {}).filter((e) => e && String(e.at).slice(0, 10) >= wk).length;
  return n;
}
/** « À traiter » compte tous les éléments, retards compris : c'est le nombre affiché par le menu (ui/nav.js). */
export function compteurs(E, t = todayIso()) {
  return {
    aTraiter: E.length,
    decisions: E.filter((e) => e.nature === "decision").length,
    enRetard: E.filter((e) => e.date && e.date < t).length,
    faites: faitesCetteSemaine(t),
  };
}

/* ---------- Échéances des 14 prochains jours ---------- */

/**
 * Repères datés des 14 prochains jours, en plus des éléments à traiter :
 * étapes de l'évaluation, échéance mensuelle du parcours, congés approuvés
 * qui commencent (équipe visible), fins de contrat (si la personne lit les
 * contrats), rappel de paie (capacité rh).
 */
export function reperes(t = todayIso()) {
  const fin = addDays(t, 13),
    R = [],
    dans = (d) => d && d >= t && d <= fin;
  for (const [lab, d1, d2] of ECYCLES[cycleEnCours(t)].steps) {
    if (dans(d1)) R.push({ date: d1, titre: `Évaluation : ${lab.charAt(0).toLowerCase() + lab.slice(1)}` });
    else if (d2 && d1 < t && dans(d2)) R.push({ date: d2, titre: `Évaluation : ${lab}, dernier jour` });
  }
  if (meCid()) {
    const m = moisCourant(t);
    if (dans(ech(m))) R.push({ date: ech(m), titre: `Échéance des livrables du mois ${m}` });
  }
  for (const l of S.leaves)
    if (leaveStatus(l) === "Approuvée" && dans(l.from))
      R.push({
        date: l.from,
        titre: `${l.cid === meCid() ? "Début de votre congé" : "Début du congé de " + coachName(l.cid)}`,
      });
  if (S.live && peut("rh")) {
    for (const p of S.team) {
      const f = effEnd(S.rh[p.id]);
      if (dans(f)) R.push({ date: f, titre: `Fin du contrat de ${p.nom}` });
    }
    const jour = String(Number(pset().rappel) || 25).padStart(2, "0");
    for (const m of [t.slice(0, 7), addDays(lastDay(t.slice(0, 7)), 1).slice(0, 7)]) {
      const d = `${m}-${jour}`;
      if (dans(d)) R.push({ date: d, titre: `Rappel de paie de ${moisLab(m).toLowerCase()}` });
    }
  }
  return R;
}
/** 14 jours à partir d'aujourd'hui, avec ce qui tombe chaque jour, et la case « en retard ». */
export function bande(E, t = todayIso()) {
  const R = reperes(t),
    jours = [];
  for (let i = 0; i < 14; i++) {
    const d = addDays(t, i),
      j = dateDe(d);
    jours.push({
      date: d,
      etiquette: i === 0 ? "Auj." : `${JOURS_COURTS[j.getDay()]}${j.getDate()}`,
      weekend: j.getDay() === 0 || j.getDay() === 6,
      aTraiter: E.filter((e) => e.date === d),
      reperes: R.filter((r) => r.date === d),
    });
  }
  return { retard: E.filter((e) => e.date && e.date < t), jours };
}

/* ---------- En attente d'une autre personne ---------- */

/** Ce qui attend une autre personne que celle connectée, parmi ce qu'elle a le droit de voir. */
export function attentes(t = todayIso()) {
  const me = meCid(),
    cy = cycleEnCours(t),
    A = [];
  for (const l of S.leaves) {
    if (leaveStatus(l) !== "En attente" || canDecideLeave(l)) continue;
    const mg = activeManagerOf(l.cid),
      qui = mg ? (mg.id === me ? "Vous" : mg.nom) : roleDuCid(l.cid) === "Gérante" ? "La direction" : "La gérante";
    A.push({
      qui,
      quoi:
        l.cid === me
          ? `décision sur votre ${l.type.toLowerCase()} du ${dateCourte(l.from)}`
          : `décision sur le congé de ${coachName(l.cid)} du ${dateCourte(l.from)}`,
      date: l.from,
    });
  }
  for (const e of Object.values(S.evals || {}).filter((e) => e.cycle === cy)) {
    const st = e.statut || "Fiche à remplir";
    if (st === "Fiche remise" && e.reviewer !== me)
      A.push({
        qui: coachName(e.reviewer),
        quoi: e.cid === me ? "votre 1x1 d'évaluation" : `1x1 d'évaluation de ${coachName(e.cid)}`,
        date: etape(cy, 2),
      });
    else if (st === "Fiche à remplir" && e.cid !== me)
      A.push({ qui: coachName(e.cid), quoi: "sa fiche d'évaluation à remettre", date: etape(cy, 1) });
  }
  return A.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

/* ---------- Dernière activité ---------- */

const TYPES_VALIDATION = {
  conge: "décision de congé",
  formation: "livrable",
  evaluation: "évaluation",
  renouvellement: "renouvellement",
  fin: "fin de contrat",
  contrat: "contrat",
  paie: "paie",
  reglage: "réglage comptable",
  paiement: "paiement",
  achat: "achat",
  prestataire: "prestataire",
  document: "document numéroté",
};
/* Décisions déjà lues dans le journal des actions, avec leur montant, par qui peut le lire. */
const AUSSI_AU_JOURNAL = ["paiement", "achat", "prestataire", "paie", "document", "reglage"];
const TYPES_JOURNAL = {
  paie: "paie",
  registre: "document numéroté",
  contrat: "contrat",
  acces: "accès",
  param: "paramètres",
  identite: "identité de l'employeur",
  export: "export de la base",
  recrutement: "recrutement",
};
/**
 * Dernières entrées lisibles : validations (les siennes ; toutes pour
 * l'administration), journal des actions (le sien ; tout pour la gérante),
 * livrables terminés de la personne et de celles qu'elle encadre. Les
 * décisions de congé, écrites dans les deux journaux, ne sont lues que dans
 * les validations. Les montants de paie ne sont pas repris.
 */
export function activite(t = todayIso(), n = 6) {
  const me = meCid(),
    depuis = addDays(t, -30),
    L = [],
    nomDe = (u) => {
      const a = Object.values(S.acces || {}).find((x) => x.uid === u);
      return u === S.uid ? "Vous" : (a && a.nom) || "Une personne de l'équipe";
    };
  for (const [u, d] of Object.entries(S.valids || {}))
    for (const e of Object.values((d && d.e) || {}))
      if (
        e &&
        String(e.at).slice(0, 10) >= depuis &&
        !(AUSSI_AU_JOURNAL.includes(e.type) && (u === S.uid || peut("journal")))
      )
        L.push({
          at: String(e.at),
          qui: u === S.uid ? "Vous" : e.par || nomDe(u),
          texte: `${TYPES_VALIDATION[e.type] || "validation"}${e.cid ? " de " + coachName(e.cid) : ""} : ${e.objet || ""}${e.detail ? ", " + String(e.detail).split(" · ")[0].toLowerCase() : ""}`,
        });
  for (const [u, d] of Object.entries(S.journal || {}))
    for (const e of Object.values((d && d.e) || {}))
      if (e && e.type !== "conge" && String(e.at).slice(0, 10) >= depuis)
        L.push({
          at: String(e.at),
          qui: nomDe(u),
          texte: `${TYPES_JOURNAL[e.type] || e.type} : ${datesFr(String(e.detail || "").replace(/ · net .*$/, ""))}`,
        });
  if (me)
    for (const c of S.team.filter((x) => x.id === me || x.coach === me))
      for (const [code, r] of Object.entries(S.prog[c.id] || {}))
        if (r && r.s === "Terminé" && r.d && r.d >= depuis && r.d <= t)
          L.push({
            at: r.at || r.d,
            qui: c.id === me ? "Vous" : c.nom,
            texte: `livrable terminé, ${planLabel(code)}`,
          });
  return L.sort((a, b) => b.at.localeCompare(a.at)).slice(0, n);
}

/* ---------- Décider depuis l'accueil ---------- */

/** Boutons Approuver et Refuser d'une demande de congé. Le refus demande un motif avant d'écrire. */
export function bindDecisions() {
  document.querySelectorAll(".decider").forEach((d) => {
    const li = d.closest("li"),
      id = d.dataset.conge;
    const cle = `.decider[data-conge="${CSS.escape(id)}"]`,
      demande = S.leaves.find((l) => l.id === id),
      ecrire = (statut, comment) =>
        suivre(() => deciderConge(id, statut, { comment }), {
          zone: `${cle} + [data-decmsg]`,
          ligne: `.priorites li:has(> ${cle})`,
          eclairer: "",
          liste: d.closest(".autres") ? ".priorites .autres > .liste-priorites" : ".priorites > .liste-priorites",
          fait: statut,
          secours: (h) => `Demande de ${coachName(demande ? demande.cid : "")} ${statut.toLowerCase()} à ${h}`,
          refus: "validation réservée au manager direct",
        });
    d.querySelector('[data-dec="Approuvée"]').onclick = () => ecrire("Approuvée", "");
    d.querySelector('[data-dec="Refusée"]').onclick = () => {
      li.classList.add("refus");
      d.innerHTML = `<input aria-label="Motif du refus" placeholder="Motif du refus"><button type="button" class="btn">Refuser</button><button type="button" class="btn ghost">Annuler</button>`;
      const champ = d.querySelector("input"),
        [ok, non] = d.querySelectorAll("button");
      champ.focus();
      ok.onclick = () => (champ.value.trim() ? ecrire("Refusée", champ.value.trim()) : champ.focus());
      non.onclick = () => {
        S.dirty = false;
        render();
      };
    };
  });
}

/* ---------- Rendu ---------- */

function lien(e) {
  const attr = e.fiche
    ? `data-fiche="${esc(e.fiche)}"`
    : e.jump
      ? `data-jump="${esc(e.jump)}"`
      : `data-go="${esc(e.vue)}"`;
  const verbe = e.vue === "signature" ? "Valider" : e.nature === "decision" ? "Décider" : "Ouvrir";
  if (e.conge)
    return `<div class="decider" data-conge="${esc(e.conge)}"><button type="button" class="btn" data-dec="Approuvée" aria-label="Approuver : ${esc(e.titre)}">Approuver</button><button type="button" class="btn ghost" data-dec="Refusée" aria-label="Refuser : ${esc(e.titre)}">Refuser</button></div><span class="small" data-decmsg></span>`;
  return `<a href="${e.de ? adresseDe(e.vue, e.de) : pathOf(e.vue)}" ${attr} aria-label="${verbe} : ${esc(e.titre)}">${verbe}</a>`;
}
function quand(e, t) {
  if (!e.date) return "";
  if (e.date < t) return `<span class="echeance retard">en retard, prévu le ${dateCourte(e.date)}</span>`;
  if (e.date === t) return `<span class="echeance proche">aujourd'hui</span>`;
  return `<span class="echeance${e.date <= addDays(t, 7) ? " proche" : ""}">pour le ${dateCourte(e.date)}</span>`;
}
/** « 19 déc. · 16 h 40 », à l'heure locale ; la date seule quand l'heure n'est pas connue. */
function horodatage(at) {
  if (at.length <= 10) return dateCourte(at);
  const d = new Date(at);
  if (isNaN(d)) return dateCourte(at.slice(0, 10));
  const j = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return `${dateCourte(j)} · ${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
}
/** Les dates ISO écrites dans le journal (2026-07-01) sont rendues au format 01/07/2026. */
const datesFr = (x) => String(x || "").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1");

/**
 * Partie haute de l'accueil. `peutOuvrir(vue)` filtre les liens vers les
 * rubriques que la personne ne peut pas ouvrir.
 */
export function rendrePilotage(peutOuvrir) {
  const t = todayIso(),
    E = trier(
      elementsATraiter(t).filter((e) => peutOuvrir(e.vue)),
      t,
    ),
    C = compteurs(E, t),
    B = bande(E, t),
    A = attentes(t),
    J = activite(t),
    heure = new Date().getHours(),
    salut = heure >= 18 || heure < 4 ? "Bonsoir" : "Bonjour",
    p = prenom();

  const parts = {};
  let h = "";

  /* Compteurs */
  const tuile = (k, v, sous, cls = "") =>
    `<div class="compteur${cls}"><p class="k">${k}</p><p class="v">${v}</p>${sous ? `<p class="h">${sous}</p>` : ""}</div>`;
  h += `<section class="compteurs" aria-label="Situation en chiffres">
    ${tuile("À traiter", C.aTraiter, C.enRetard ? `dont ${C.enRetard} en retard` : C.decisions ? `dont ${pl(C.decisions, "décision", "décisions")} à prendre` : C.aTraiter ? "votre action est attendue" : "rien d'autre en attente")}
    ${tuile("En retard", C.enRetard, "", C.enRetard ? " alerte" : "")}
    ${tuile("Faites", C.faites, "depuis lundi")}
  </section>${rendreQuinzaine(quinzaine(t, B.jours), jourEtMois)}`;
  parts.haut = h;
  h = "";

  /* Échéances des 14 prochains jours */
  const nb = (j) => j.aTraiter.length + j.reperes.length;
  const listeJours = [
    ...(B.retard.length ? [{ date: null, etiquette: "Retard", items: B.retard.map((e) => e.titre) }] : []),
    ...B.jours
      .filter((j) => nb(j))
      .map((j) => ({ date: j.date, items: [...j.aTraiter.map((e) => e.titre), ...j.reperes.map((r) => r.titre)] })),
  ];
  h += `<section class="panel bande-echeances" aria-labelledby="titre-echeances">
    <div class="titre-ligne"><h2 id="titre-echeances">Échéances : 14 prochains jours</h2><p class="small muted legende"><span class="pastille plein" aria-hidden="true"></span>à traiter <span class="pastille repere" aria-hidden="true"></span>repère du calendrier</p></div>
    <div class="bande" role="list" aria-label="Nombre d'échéances par jour">
      <div role="listitem" class="jour retard${B.retard.length ? " plein" : ""}"><span class="j">Ret.</span><span class="n">${B.retard.length || ""}</span></div>
      ${B.jours
        .map(
          (j) =>
            `<div role="listitem" class="jour${j.weekend ? " weekend" : ""}${j.aTraiter.length ? " plein" : j.reperes.length ? " repere" : ""}${j.date === t ? " auj" : ""}" title="${esc(dateCourte(j.date))}"><span class="j">${j.etiquette}</span><span class="n">${nb(j) || ""}</span></div>`,
        )
        .join("")}
    </div>
    ${
      listeJours.length
        ? `<ul class="liste-echeances">${listeJours
            .map(
              (x) =>
                `<li${x.date ? ` data-jour="${x.date}" tabindex="-1"` : ""}><span class="date${x.date ? "" : " retard"}">${x.date ? (x.date === t ? "Aujourd'hui" : esc(dateCourte(x.date))) : "En retard"}</span><span>${x.items.slice(0, 3).map(esc).join(" ; ")}${x.items.length > 3 ? ` ; ${x.items.length - 3} de plus` : ""}</span></li>`,
            )
            .join("")}</ul>`
        : `<p class="small muted">Aucune échéance dans les 14 prochains jours.</p>`
    }
  </section>`;
  parts.echeances = h;
  h = "";

  /* À traiter en priorité */
  const PRIO = 8,
    ligne = (e) =>
      `<li class="${[e.date && e.date < t && "en-retard", e === E[0] && "premiere"].filter(Boolean).join(" ")}"><div class="quoi"><p class="titre">${esc(e.titre)}</p><p class="small muted">${esc(e.detail || "")}${e.detail && e.date ? " · " : ""}${quand(e, t)}</p></div>${lien(e)}</li>`,
    liste = (L) => `<ol class="liste-priorites">${L.map(ligne).join("")}</ol>`;
  h += `<section class="panel priorites" aria-label="À traiter en priorité">${emplacementPage()}${
    E.length
      ? liste(E.slice(0, PRIO)) +
        (E.length > PRIO
          ? `<details class="autres" data-garder="autres"><summary>Voir ${pl(E.length - PRIO, "autre élément", "autres éléments")}</summary>${liste(E.slice(PRIO))}</details>`
          : "")
      : `<p class="muted">Rien n'attend votre décision ou votre action.</p>`
  }</section>`;
  parts.priorites = h;
  h = "";

  /* Dernière activité et ce qui est en attente d'une autre personne */
  h += `<div class="pilotage-bas">
    <section class="panel activite" aria-labelledby="titre-activite">
      <h2 id="titre-activite">Dernière activité</h2>
      ${
        J.length
          ? `<ul class="liste-activite">${J.map((x) => `<li><span class="quand">${esc(horodatage(x.at))}</span><span><b>${esc(x.qui)}</b> · ${esc(x.texte)}</span></li>`).join("")}</ul>`
          : `<p class="small muted">Aucune activité enregistrée ces 30 derniers jours dans ce que vous pouvez lire.</p>`
      }
    </section>
    <section class="panel attentes" aria-labelledby="titre-attentes">
      <h2 id="titre-attentes">En attente d'une autre personne</h2>
      ${
        A.length
          ? `<ul class="liste-attentes">${A.slice(0, 5)
              .map((x) => `<li><b>${esc(x.qui)}</b> : ${esc(x.quoi)}</li>`)
              .join("")}</ul>${A.length > 5 ? `<p class="small muted">Et ${A.length - 5} de plus.</p>` : ""}`
          : `<p class="small muted">Personne n'attend de décision sur ce que vous suivez.</p>`
      }
    </section>
  </div>`;
  parts.activite = h;
  const enveloppe = (x) => `<div class="pilotage">${x}</div>`;
  return {
    html: enveloppe(parts.haut + parts.echeances + parts.priorites + parts.activite),
    haut: enveloppe(parts.haut),
    echeances: enveloppe(parts.echeances),
    priorites: enveloppe(parts.priorites),
    activite: enveloppe(parts.activite),
    date: dateLongue(t).charAt(0).toUpperCase() + dateLongue(t).slice(1),
    salut: p ? `${salut}, ${p}` : salut,
  };
}
