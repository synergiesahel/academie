/**
 * Comptabilité · documents des prestataires
 * Facture, état de paiement du mois et décharge, avec mention électronique et
 * code (enregistrerDocument, documents-achat.js).
 */
import { S } from "../../core/state.js";
import { moisLab } from "../../core/format.js";
import { org } from "../talents/service.js";
import { enregistrerDocument, kv, signatures, somme as enLettres } from "./documents-achat.js";
import { somme } from "./calculs.js";
import { esc, fr, nomCompte, nu, parId } from "./service.js";

const bailleurDe = (pr) => parId((S.compta.cfg.regles || {}).bailleurs || [], pr.bailleur) || {};
const destinataire = (pr) => bailleurDe(pr).destinataire || org().nom;
const mois = (m) => moisLab(m);

/** Facture au nom du prestataire, pour un mois validé. */
export function editerFacture(pr, f) {
  const p = parId(S.compta.prestataires, pr.prestataire) || {};
  return enregistrerDocument(
    "Facture de prestation",
    f.numero,
    kv([
      ["Émetteur", pr.nom],
      ["Qualité", `Consultant individuel, ${pr.fonction}`],
      ["Adresse", p.adresse],
      ["Téléphone", p.tel],
      ["NIF", p.nif],
      ["Facture", f.numero],
      ["Date d'émission", fr(f.date)],
      ["Mois concerné", mois(pr.mois)],
      ["Destinataire", destinataire(pr)],
      ["Projet", pr.projet],
    ]) +
      `<table class="pt"><thead><tr><th>Désignation</th><th>Quantité</th><th>Prix unitaire</th><th>Montant</th></tr></thead><tbody><tr><td>Prestation de service, ${esc(pr.fonction)} (${mois(pr.mois)})</td><td class="r">1</td><td class="r">${nu(f.ht)}</td><td class="r">${nu(f.ht)}</td></tr><tr class="tot"><td colspan="3">Total hors taxe</td><td class="r">${nu(f.ht)}</td></tr><tr class="tot"><td colspan="3">TVA</td><td class="r">${nu(f.tva)}</td></tr><tr class="tot"><td colspan="3">Total à payer</td><td class="r">${nu(f.ht + f.tva)}</td></tr></tbody></table><p>Arrêté la présente facture à la somme de ${enLettres(f.ht + f.tva)}.</p><p>Paiement par ${esc(pr.mode.toLowerCase())}${p.coordonnees ? `, ${esc(p.coordonnees)}` : ""}, au plus tard le ${fr(f.echeance)}.</p>` +
      signatures([["Le prestataire", pr.nom]]),
    { prestation: pr.id },
  );
}

/** Décharge signée par le prestataire après paiement. */
export function editerDecharge(pr, f, ops) {
  const O = ops.filter((o) => o.facture === f.id && o.sens === "decaissement"),
    o = O[O.length - 1] || {};
  return enregistrerDocument(
    "Décharge",
    f.numero,
    kv([
      ["Projet", pr.projet],
      ["Mois", mois(pr.mois)],
      ["Facture", f.numero],
      ["Payé le", o.date && fr(o.date)],
      ["Mode", o.mode && `${o.mode}, ${nomCompte(o.compte)}`],
      ["Référence", o.piece],
    ]) +
      `<p>Je soussigné(e) <b>${esc(pr.nom)}</b>, ${esc(pr.fonction)}, reconnais avoir reçu de ${esc(destinataire(pr))} la somme de ${enLettres(f.ht + f.tva)}, en règlement de ma prestation (${mois(pr.mois)}).</p>` +
      signatures([
        ["Le prestataire", pr.nom],
        ["Pour le cabinet", ""],
      ]),
    { prestation: pr.id },
  );
}

/** État de paiement d'un mois : une ligne par personne, à émarger. L : [{ pr, f }]. */
export function editerEtat(m, L, titreProjet) {
  const total = somme(L, (x) => x.pr.montant);
  return enregistrerDocument(
    "État de paiement",
    m,
    kv([
      ["Mois", mois(m)],
      ["Projet", titreProjet],
      ["Payeur", destinataire(L[0].pr)],
    ]) +
      `<table class="pt"><thead><tr><th>N°</th><th>Nom et prénoms</th><th>Fonction</th><th>Facture</th><th>Montant</th><th>Émargement</th></tr></thead><tbody>${L.map(({ pr, f }, i) => `<tr><td>${i + 1}</td><td>${esc(pr.nom)}</td><td>${esc(pr.fonction)}</td><td>${esc(f.numero)}</td><td class="r">${nu(pr.montant)}</td><td style="min-width:30mm;height:11mm"></td></tr>`).join("")}<tr class="tot"><td colspan="4">Total, ${L.length} personne${L.length > 1 ? "s" : ""}</td><td class="r">${nu(total)}</td><td></td></tr></tbody></table><p>Arrêté le présent état à la somme de ${enLettres(total)}.</p>` +
      signatures([
        ["Préparé par", ""],
        ["Approuvé par", ""],
      ]),
    { mois: m },
  );
}
