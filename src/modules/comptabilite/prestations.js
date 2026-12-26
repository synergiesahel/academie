/**
 * Comptabilité · mois d'un prestataire
 * Fonctions pures : étape et échéance de chaque mois, délais, liste collée
 * depuis un tableur. La base contrôle le même enchaînement
 * (supabase/migrations/20261226090000_bailleurs_prestataires.sql).
 *
 * Un mois : prestations/<AAAA-MM>_<prestataire> ; sa facture : factures/p_<AAAA-MM>_<prestataire>.
 */
import { finDeMois, moisPlus, reste } from "./calculs.js";

/** Rapport au plus tard le 5 du mois suivant, validé sous 3 jours, payé sous 15 jours. */
const DELAIS = { rapport: 5, validation: 3, paiement: 15 };
/** Délais du bailleur, sinon du cabinet, sinon ceux par défaut. */
export function delaisDe(regles, bailleur) {
  const D = {};
  for (const k of Object.keys(DELAIS))
    D[k] =
      Number(((bailleur && bailleur.delais) || {})[k]) || Number(((regles && regles.delais) || {})[k]) || DELAIS[k];
  return D;
}
/** Délais saisis (champs jRapport, jValidation, jPaiement) ; un champ vide n'est pas enregistré. */
export const lireDelais = (v) =>
  Object.fromEntries(
    [
      ["rapport", v.jRapport],
      ["validation", v.jValidation],
      ["paiement", v.jPaiement],
    ]
      .map(([k, x]) => [k, Number(x) || 0])
      .filter((x) => x[1] > 0),
  );

export const idFacture = (pr) => "p_" + pr.id;
/** Le prestataire est-il en mission pendant ce mois (AAAA-MM) ? */
export const enMission = (p, mois) => p.du.slice(0, 7) <= mois && (!p.au || p.au.slice(0, 7) >= mois);

const plus = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
/** Décharge signée : pour un paiement en espèces ou par mobile money, ou si le bailleur la demande. L'ordre de virement fait preuve sinon. */
export const dechargeRequise = (pr, bailleur) =>
  !["Virement", "Chèque"].includes(pr.mode) || !!(bailleur && bailleur.decharge);
export const ETAPES = ["Rapport", "Validation", "Facture", "Paiement", "Décharge"];
/**
 * Étape d'un mois : { cle, rang, texte, pour }. `rang` : nombre d'étapes faites, sur 5 ; `decharge` : elle est demandée ;
 * `pour` : date limite de l'étape en cours, ou "".
 */
export function etape(pr, facture, ops, delais, decharge = true) {
  if (pr.statut === "À recevoir") {
    const m = moisPlus(pr.mois, 1),
      jour = m + "-" + String(delais.rapport).padStart(2, "0"),
      fin = finDeMois(m);
    return {
      cle: "rapport",
      rang: 0,
      texte: pr.renvoi ? "Rapport à corriger" : "Rapport attendu",
      pour: jour > fin ? fin : jour,
    };
  }
  if (pr.statut === "Reçu")
    return { cle: "valider", rang: 1, texte: "Rapport à valider", pour: plus(pr.rapport.le, delais.validation) };
  if (!facture) return { cle: "facturer", rang: 2, texte: "Facture à éditer", pour: "" };
  if (reste(facture, ops, true) > 0)
    return { cle: "payer", rang: 3, texte: "Paiement à saisir", pour: facture.echeance };
  if (reste(facture, ops) > 0) return { cle: "attente", rang: 3, texte: "Paiement à valider", pour: facture.echeance };
  if (decharge && !pr.decharge) return { cle: "decharge", rang: 4, texte: "Décharge à signer", pour: "" };
  return { cle: "fini", rang: 5, texte: "Terminé", pour: "" };
}

/** Initiales d'un nom, sans accent, six lettres au plus : « Aïcha Démo Exemple » donne ADE. */
export const initialesDe = (nom) =>
  String(nom || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter(Boolean)
    .map((x) => x[0])
    .join("")
    .slice(0, 6);

/**
 * Liste collée depuis un tableur : une personne par ligne, colonnes nom, fonction,
 * initiales, téléphone, adresse. La ligne d'en-tête est ignorée. Les initiales
 * manquantes ou illisibles sont recalculées.
 */
export function lireListe(t) {
  return String(t || "")
    .split(/\r?\n/)
    .map((l) => l.split(/\t|;/).map((x) => x.trim()))
    .filter((c) => c[0] && !/^(consultants?|noms?( et pr[ée]noms?)?|prestataires?)$/i.test(c[0]))
    .map(([nom, fonction = "", initiales = "", tel = "", adresse = ""]) => ({
      nom,
      fonction,
      initiales: /^[A-Za-z]{1,6}$/.test(initiales) ? initiales.toUpperCase() : initialesDe(nom),
      tel,
      adresse,
    }));
}
