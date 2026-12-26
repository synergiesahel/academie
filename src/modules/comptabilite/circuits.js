/**
 * Comptabilité · circuits de validation
 * Fonctions pures : signatures d'un paiement, séparation des étapes d'un achat,
 * achats semblables, honoraires en attente. La base applique les mêmes règles
 * (supabase/migrations/20261227090000_circuits_validation.sql et 20261228090000_preuves_et_allegements.sql).
 */
import { enAttente, somme } from "./calculs.js";
import { exigences } from "./regles-achats.js";

/** Délai de contestation : du lundi au vendredi. */
export { joursTravailles as joursOuvrables } from "../../core/format.js";

/** Quand la personne payée dirige, c'est l'autre rôle de direction qui signe. */
const AUTRE = { Gérante: "Direction", Direction: "Gérante" };
/**
 * Signatures attendues sur une opération : ["Gérante"], ["Direction"], les deux, ou aucune.
 * La gérante signe chaque paiement ; le sien est signé par la direction ; au-dessus de
 * « seuil », il faut les deux. La personne qui a saisi compte pour son rôle. Quand la
 * personne payée dirige (« payee » : { cid, role }), l'autre signe seule.
 */
export function signaturesAttendues(o, roleDe, seuil, payee) {
  const autre = payee && AUTRE[payee.role];
  if (autre) return (o.signatures || []).some((x) => x.role === autre) ? [] : [autre];
  const S = o.signatures || [],
    roles = [...S.map((x) => x.role), roleDe(o.saisiPar)],
    L = [];
  if (!roles.includes("Gérante")) L.push("Gérante");
  if (!roles.includes("Direction") && ((seuil != null && o.montant > seuil) || (!L.length && !S.length)))
    L.push("Direction");
  return L;
}
/** La personne connectée peut-elle signer cette opération, et sa signature est-elle attendue ? */
export const peutSigner = (o, { uid, cid, role, roleDe, seuil, payeeDe = () => null }) =>
  enAttente(o) &&
  o.saisiPar !== uid &&
  !(o.signatures || []).some((x) => x.par === uid) &&
  !(cid && (payeeDe(o) || {}).cid === cid) &&
  signaturesAttendues(o, roleDe, seuil, payeeDe(o)).includes(role);

/**
 * Délai de contestation à respecter avant la commande, en jours ouvrables ; 0 si l'achat n'en demande pas.
 * Une dérogation en dispense quand il manque des offres, pas quand elles sont réunies.
 */
export function delaiContestation(regles, a) {
  const { offres } = exigences(regles, a),
    dispense = String(a.derogation || "").trim() && (a.offres || []).length < offres;
  return offres > 0 && !dispense ? Number((regles || {}).contestation) || 0 : 0;
}
/** Contestations reçues, sans réponse : la commande attend. */
export const contestationsOuvertes = (a) => (a.contestations || []).filter((x) => !x.reponse);
/** Réception : ni la personne qui a autorisé, ni celle qui a commandé. La gérante peut y déroger par écrit. */
export const aEngage = (a, uid) => a.autorisePar === uid || (a.commande || {}).parUid === uid;

const trimestre = (d) => String(d || "").slice(0, 4) + "-" + Math.ceil(Number(String(d || "").slice(5, 7)) / 3);
/**
 * Achats de même catégorie et du même trimestre, refus exceptés : { liste, total, seuil }.
 * « seuil » dit ce que le total aurait demandé de plus que l'achat seul, ou "".
 */
export function semblables(regles, a, achats) {
  const q = trimestre(a.saisiLe),
    liste = achats.filter(
      (x) => x.id !== a.id && x.categorie === a.categorie && x.statut !== "Refusée" && trimestre(x.saisiLe) === q,
    ),
    total = somme([a, ...liste], (x) => x.montant),
    E = exigences(regles, a),
    T = exigences(regles, { ...a, montant: total });
  return {
    liste,
    total,
    seuil: T.offres > E.offres ? `${T.offres} offres` : T.qui !== E.qui ? "une autorisation plus élevée" : "",
  };
}

/** Honoraires en vigueur d'un prestataire : ceux que la gérante a validés, ou null. */
export const honoraires = (p) => (p.accord ? p.accord.montant : null);
export const honorairesEnAttente = (p) => honoraires(p) !== p.montant && !p.refusHonoraires;
