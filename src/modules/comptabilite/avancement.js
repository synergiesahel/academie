/**
 * Comptabilité · avancement d'un dossier
 * Étape en cours d'un achat ou du mois d'un prestataire, fonction qui doit
 * agir et date depuis laquelle elle est attendue. Lecture seule : les circuits,
 * les seuils et les droits sont dans circuits.js, regles-achats.js et la base.
 */
import { fr } from "../../core/format.js";
import { S } from "../../core/state.js";
import { payeeDe, roleDe, seuilDouble } from "./attente.js";
import { enAttente, reste, somme, validee } from "./calculs.js";
import { contestationsOuvertes, signaturesAttendues } from "./circuits.js";
import { ETAPES, dechargeRequise, delaisDe, etape, idFacture } from "./prestations.js";
import { NIVEAUX, exigences, quiAutorise } from "./regles-achats.js";

export const regles = () => S.compta.cfg.regles || {};
const COMPTA = NIVEAUX.comptable;
const FONCTIONS = { Gérante: "la gérante", Direction: "la direction" };

/** Paiement saisi qui attend une signature sur une de ces factures : { qui, depuis }, ou null. */
function aSigner(F) {
  const o = S.compta.ops.find((x) => enAttente(x) && !x.annule && F.some((f) => f.id === x.facture));
  if (!o) return null;
  const R = signaturesAttendues(o, roleDe, seuilDouble(), payeeDe(o));
  return { qui: R.map((r) => FONCTIONS[r]).join(" et "), depuis: o.saisiLe || "" };
}
/** Date du dernier paiement signé sur ces factures, ou "". */
const payeLe = (F) =>
  S.compta.ops
    .filter((o) => validee(o) && F.some((f) => f.id === o.facture))
    .map((o) => o.date)
    .sort()
    .pop() || "";

/* ---------- Achats ---------- */
export const facturesDe = (a) => S.compta.factures.filter((f) => f.achat === a.id);
export const biensInscrits = (a) => S.compta.biens.filter((b) => b.achat === a.id);
export const paye = (a) => {
  const F = facturesDe(a);
  return F.length > 0 && !F.some((f) => reste(f, S.compta.ops)) && somme(F, (f) => f.ht + f.tva) >= a.montant;
};
export const estBien = (a) => /^2/.test(a.categorie);
/** Statuts d'un achat dans l'ordre ; le paiement se lit sur les factures. */
export const AVANCEMENT = ["Demande", "Autorisée", "Commandée", "Reçue"];

/** Étapes qui restent avant la commande, de la plus longue à la plus courte. Même règle que la base. */
export function avantCommande(a) {
  const E = exigences(regles(), a);
  return [
    E.accordManque && "Obtenir l'accord du bailleur",
    E.informationManque && "Informer le bailleur du lien déclaré",
    E.pvManque && "Faire signer et classer le PV comparatif",
    contestationsOuvertes(a).length && "Répondre à la contestation",
  ].filter(Boolean);
}

/** Étape en cours : { texte, qui, depuis, pour }. `texte` est vide quand le nom de l'étape suffit. */
function enCours(a) {
  if (a.statut === "Demande") {
    const E = exigences(regles(), a);
    return E.blocages.length
      ? { texte: "Demande à compléter", qui: COMPTA, depuis: a.saisiLe }
      : { texte: "", qui: quiAutorise(E, a, roleDe), depuis: a.saisiLe };
  }
  if (a.statut === "Autorisée") {
    const [texte] = avantCommande(a),
      C = contestationsOuvertes(a);
    return texte === "Répondre à la contestation"
      ? { texte, qui: NIVEAUX.direction, depuis: C[0].le }
      : { texte: texte || "Passer la commande", qui: COMPTA, depuis: a.autoriseLe };
  }
  if (a.statut === "Commandée")
    return {
      texte: "",
      qui: "une personne qui n'a ni autorisé ni commandé",
      depuis: a.commande.date,
      pour: a.commande.livraison,
    };
  const F = facturesDe(a),
    recue = (a.reception || {}).date;
  if (!F.length) return { texte: "Enregistrer la facture", qui: COMPTA, depuis: recue };
  if (estBien(a) && !biensInscrits(a).length) return { texte: "Inscrire les biens", qui: COMPTA, depuis: recue };
  if (paye(a)) return { texte: "" };
  const s = aSigner(F);
  return s ? { texte: "Paiement à signer", ...s } : { texte: "Payer la facture", qui: COMPTA, depuis: F[0].date };
}
/** Ce qui reste à faire sur un achat, en une ligne. */
export function suite(a) {
  if (a.statut === "Refusée") return "Refusé : " + (a.motifRefus || "");
  const e = enCours(a);
  if (e.texte) return e.texte;
  if (a.statut === "Demande") return `Autorisation par ${e.qui}`;
  if (a.statut === "Commandée") return `Réception${e.pour ? " avant le " + fr(e.pour) : ""}`;
  return "Terminé";
}
/** Les cinq étapes d'un achat, pour l'échelle (ui/etapes.js). */
export function etatAchat(a) {
  const refus = a.statut === "Refusée",
    etapes = [
      ["Demande", a.saisiLe],
      ["Autorisation", a.autoriseLe],
      ["Commande", (a.commande || {}).date],
      ["Réception", (a.reception || {}).date],
      ["Paiement", payeLe(facturesDe(a))],
    ].map(([nom, le]) => ({ nom, le }));
  if (refus) return { etapes, cours: 1, arret: "Refusée" };
  return { etapes, cours: paye(a) ? 5 : AVANCEMENT.indexOf(a.statut) + 1, ...enCours(a) };
}

/* ---------- Mois d'un prestataire ---------- */
export const bailleurDe = (x) => (regles().bailleurs || []).find((b) => b.id === x.bailleur) || null;
export const factureDe = (pr) => S.compta.factures.find((f) => f.id === idFacture(pr)) || null;
export const etapeDe = (pr) =>
  etape(pr, factureDe(pr), S.compta.ops, delaisDe(regles(), bailleurDe(pr)), dechargeRequise(pr, bailleurDe(pr)));
/** Les étapes du mois, pour l'échelle (ui/etapes.js) ; la décharge seulement si elle est demandée. */
export function etatMois(pr) {
  const e = etapeDe(pr),
    f = factureDe(pr),
    F = f ? [f] : [],
    dates = [(pr.rapport || {}).le, (pr.validation || {}).le, f && f.date, payeLe(F), (pr.decharge || {}).le],
    N = dechargeRequise(pr, bailleurDe(pr)) ? ETAPES : ETAPES.slice(0, 4),
    acteur = {
      rapport: { qui: "le prestataire", depuis: (pr.renvoi || {}).le },
      valider: { qui: NIVEAUX.direction, depuis: dates[0] },
      facturer: { qui: COMPTA, depuis: dates[1] },
      payer: { qui: COMPTA, depuis: dates[2] },
      attente: aSigner(F),
      decharge: { qui: "le prestataire", depuis: dates[3] },
    }[e.cle];
  return {
    etapes: N.map((nom, i) => ({ nom, le: dates[i] })),
    cours: Math.min(e.rang, N.length),
    texte: e.cle === "fini" ? "" : e.cle === "attente" ? "Paiement à signer" : e.texte,
    ...acteur,
    pour: e.pour,
  };
}
