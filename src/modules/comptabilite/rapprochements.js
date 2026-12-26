/**
 * Comptabilité · rapprochements gardés
 * Le rapprochement d'un compte se garde comme document édité (pieces) : relevé,
 * solde pointé, écart expliqué, opérations pas encore sur le relevé. La base
 * recalcule le solde pointé et ne laisse plus rien changer.
 */
import { S } from "../../core/state.js";
import { pointeeAu, solde, validee } from "./calculs.js";
import { enregistrerDocument, kv } from "./documents-achat.js";
import { esc, fcfa, fr, libelleDe, nu } from "./service.js";

/** Rapprochements d'un compte, du plus récent au plus ancien. */
export const rapprochements = (compte) =>
  S.compta.pieces
    .filter((p) => p.rapprochement && p.rapprochement.compte === compte)
    .sort((a, b) => b.le.localeCompare(a.le));
/** Dernier rapprochement gardé d'un compte à une date précise, ou undefined. */
export const rapprochementGarde = (compte, au) => rapprochements(compte).find((p) => p.rapprochement.au === au);

/** Enregistre le rapprochement d'un compte ; rend le code du document. */
export function editerRapprochement(c, au, releve, { ref, explication = "" }) {
  const pointe = solde(c, S.compta.ops, au, true),
    comptable = solde(c, S.compta.ops, au),
    ecart = releve - pointe,
    L = S.compta.ops
      .filter(
        (o) =>
          validee(o) && o.date >= c.du && o.date <= au && [o.compte, o.vers].includes(c.id) && !pointeeAu(o, c.id, au),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  return enregistrerDocument(
    "État de rapprochement",
    `${c.nom} au ${fr(au)}`,
    kv([
      ["Compte", `${c.nom} (${c.num})`],
      ["Projet", c.projet],
      ["Date", fr(au)],
      ["Relevé", ref],
      ["Solde du relevé", fcfa(releve)],
      ["Solde des opérations pointées", fcfa(pointe)],
      ["Écart", fcfa(ecart)],
      ["Explication", explication],
      ["Solde comptable", fcfa(comptable)],
    ]) +
      (L.length
        ? `<h2>Opérations pas encore sur le relevé</h2><table class="pt"><thead><tr><th>Date</th><th>Opération</th><th>Montant</th></tr></thead><tbody>${L.map((o) => `<tr><td>${fr(o.date)}</td><td>${esc(o.libelle || libelleDe(o.categorie))}</td><td class="r">${o.sens === "encaissement" || o.vers === c.id ? "" : "-"}${nu(o.montant)}</td></tr>`).join("")}</tbody></table>`
        : "<p>Toutes les opérations du compte sont sur le relevé.</p>") +
      "<p>La clôture du mois par la gérante, inscrite dans l'Académie, vaut signature de cet état.</p>",
    { rapprochement: { compte: c.id, au, releve, pointe, ref, explication } },
  );
}
