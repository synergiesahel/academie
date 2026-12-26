/**
 * Comptabilité · budget et dépenses d'un projet
 * Fonctions pures : budget collé depuis un tableur, ligne de chaque dépense,
 * décompte d'une période. Rien n'est lu dans l'état (tests/preuves.test.js).
 *
 * Budget : { projet, lignes: [{ code, lib, montant }] }, dans compta/main (budgets).
 * D : { ops, factures, achats, prestations, prestataires }.
 */
import { somme, validee } from "./calculs.js";
import { cleProjet as cle } from "./regles-achats.js";

const parId = (L, id) => (id && (L || []).find((x) => x.id === id)) || null;
export const memeProjet = (a, b) => !!cle(a) && cle(a) === cle(b);

/** « 1 200 000 » ou « 1200000,00 » donne 1200000 ; un texte donne null. */
const montantDe = (t) => {
  const s = String(t || "")
    .replace(/[\s\u00a0\u202f]|FCFA|XAF/gi, "")
    .replace(/[,.]0{1,2}$/, "");
  return /^\d+$/.test(s) ? Number(s) : null;
};
/**
 * Budget collé : une ligne par poste, colonnes code, intitulé, montant (tabulations, sinon points-virgules).
 * Une ligne sans montant (titre, total vide) est ignorée ; elle est rendue dans « ignorees ».
 */
export function lireBudget(t) {
  const lignes = [],
    ignorees = [];
  for (const brut of String(t || "").split(/\r?\n/)) {
    const c = brut
      .split(brut.includes("\t") ? "\t" : ";")
      .map((x) => x.trim())
      .filter(Boolean);
    if (!c.length) continue;
    const montant = montantDe(c[c.length - 1]);
    if (c.length < 3 || montant == null || /^(sous-)?total/i.test(c[0]) || /^(sous-)?total/i.test(c[1])) {
      ignorees.push(brut.trim());
      continue;
    }
    lignes.push({ code: c[0], lib: c[1], montant });
  }
  return { lignes, ignorees };
}

/** Dossier d'une opération : facture, achat, mois de prestataire, prestataire. */
export function origine(o, D) {
  const facture = parId(D.factures, o.facture),
    prestation = parId(D.prestations, facture && facture.prestation);
  return {
    facture,
    achat: parId(D.achats, o.achat || (facture && facture.achat)),
    prestation,
    prestataire: parId(D.prestataires, prestation && prestation.prestataire),
  };
}
/** Ligne du budget : celle de l'opération, sinon celle de l'achat ou du prestataire. */
export function ligneDe(o, D) {
  const { achat, prestataire } = origine(o, D);
  return o.ligne || (achat && achat.ligne) || (prestataire && prestataire.ligne) || "";
}
/** Preuves d'une dépense : [intitulé, code ou référence]. */
export function preuves(o, D) {
  const { facture, achat, prestation } = origine(o, D),
    P = [];
  if (facture) {
    const ou = prestation ? "" : facture.piece;
    P.push(ou && ou !== facture.numero ? [`Facture ${facture.numero}`, ou] : ["Facture", facture.numero]);
  }
  if (o.piece) P.push([o.menue ? "Reçu" : "Paiement", o.piece]);
  for (const [k, x] of Object.entries((achat && achat.pieces) || {}))
    if (k !== "Facture" && x && (x.ref || x.code)) P.push([k, x.ref || x.code]);
  if (prestation) {
    if (prestation.rapport) P.push(["Rapport", prestation.rapport.ref]);
    for (const [k, x] of Object.entries(prestation.pieces || {})) if (x && x.ref) P.push([k, x.ref]);
    if (prestation.decharge) P.push(["Décharge", prestation.decharge.ref]);
  }
  return P;
}
/**
 * Dépenses payées d'un projet, de la plus ancienne à la plus récente, jusqu'à « au ».
 * L'annulation d'une dépense et le remboursement d'un fournisseur comptent en moins. Virements internes et
 * recettes : exclus.
 */
const estDepense = (o, D) => {
  if (o.sens === "virement") return false;
  const { facture, achat } = origine(o, D);
  if (facture) return facture.type !== "client";
  return !!achat || (o.sens === "encaissement") === !!o.annule;
};
export function depenses(D, projet, au) {
  return D.ops
    .filter((o) => validee(o) && o.date <= au && estDepense(o, D) && memeProjet(projetDe(o, D), projet))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.saisiLe).localeCompare(String(b.saisiLe)))
    .map((o) => {
      const { facture } = origine(o, D),
        P = preuves(o, D);
      return {
        o,
        date: o.date,
        montant: o.sens === "encaissement" ? -o.montant : o.montant,
        ligne: ligneDe(o, D),
        tiers: (facture && facture.tiers) || "",
        libelle: (facture && facture.libelle) || o.libelle || "",
        preuves: P,
        manque: !o.annule && !P.length,
      };
    });
}
export function projetDe(o, D) {
  const { facture, achat } = origine(o, D);
  return o.projet || (facture && facture.projet) || (achat && achat.projet) || "";
}
/** Décompte par ligne : budget, dépensé avant la période, pendant, cumul, solde. Une ligne inconnue du budget est à part. */
export function decompte(budget, X, du) {
  const codes = new Set(budget.lignes.map((l) => l.code)),
    de = (f) => {
      const L = X.filter(f),
        avant = somme(
          L.filter((x) => x.date < du),
          (x) => x.montant,
        ),
        periode = somme(
          L.filter((x) => x.date >= du),
          (x) => x.montant,
        );
      return { avant, periode, cumul: avant + periode };
    },
    lignes = budget.lignes.map((l) => {
      const s = de((x) => x.ligne === l.code);
      return { ...l, ...s, solde: l.montant - s.cumul };
    }),
    hors = de((x) => !codes.has(x.ligne)),
    tout = de(() => true),
    montant = somme(budget.lignes, (l) => l.montant);
  return { lignes, hors, total: { montant, ...tout, solde: montant - tout.cumul } };
}
/** Trimestre civil terminé avant une date : [du, au]. */
export function trimestrePrecedent(t) {
  const [y, m] = t.split("-").map(Number),
    q = Math.floor((m - 1) / 3),
    an = q ? y : y - 1,
    d = q ? (q - 1) * 3 : 9,
    iso = (x) => new Date(x).toISOString().slice(0, 10);
  return [iso(Date.UTC(an, d, 1)), iso(Date.UTC(an, d + 3, 0))];
}
