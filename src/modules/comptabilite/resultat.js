/**
 * Comptabilité · résultat
 * Produits, charges et résultat d'une période, par catégorie, par mois et par projet.
 */
import { moisLab } from "../../core/format.js";
import { S } from "../../core/state.js";
import { ecritures, parProjet, resultat } from "./calculs.js";
import { borne, choixPeriode } from "./ecritures.js";
import { dossierHtml } from "./dossier-bailleur.js";
import { actions, bouton, esc, fcfa, libelleDe, nu, num, page, table, telecharger, tuile, vide } from "./service.js";

const lignes = (T, total) =>
  Object.entries(T)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([n, v]) =>
        `<tr><td>${esc(libelleDe(n))}</td><td>${esc(n)}</td>${num(v)}<td class="num">${total ? Math.round((v / total) * 100) + " %" : ""}</td></tr>`,
    );

export function vResultat() {
  return page("Résultat", "", () => {
    const [du, au] = borne(),
      E = ecritures(S.compta, au),
      R = resultat(E, du, au),
      P = parProjet(E, du, au),
      barre = `<div class="toolbar">${choixPeriode()}${bouton("Exporter", "resExport", "", { ghost: true })}</div>`;
    let h = `<div class="tiles">${tuile("Produits", fcfa(R.produits), "", "facturés ou reçus")}${tuile("Charges", fcfa(R.charges), "", "amortissements compris")}${tuile("Résultat", fcfa(R.net), R.net < 0 ? "Rouge" : "Vert", R.produits ? `${Math.round((R.net / R.produits) * 100)} % des produits` : "provisoire")}</div>`;
    if (!R.produits && !R.charges)
      return `${h}${barre}${vide("Aucun produit ni charge sur cette période.")}<h2>Dossier du bailleur</h2>${dossierHtml()}`;
    h += `<h2>Par catégorie</h2>${barre}<h3>Produits</h3>${table(["Catégorie", "Compte", "#Montant", "#Part"], lignes(R.parProduit, R.produits))}<h3>Charges</h3>${table(["Catégorie", "Compte", "#Montant", "#Part"], lignes(R.parCharge, R.charges))}`;
    h += `<h2>Par mois</h2>${barre}${table(
      ["Mois", "#Produits", "#Charges", "#Résultat"],
      Object.entries(R.mois)
        .sort()
        .map(
          ([m, x]) =>
            `<tr><td>${moisLab(m)}</td>${num(x.produits)}${num(x.charges)}<td class="num nb${x.produits < x.charges ? " cell-Rouge" : ""}">${nu(x.produits - x.charges)}</td></tr>`,
        ),
    )}`;
    h += `<h2>Par projet</h2>${barre}${table(
      ["Projet", "#Produits", "#Charges", "#Marge"],
      P.map(
        (x) =>
          `<tr><td>${esc(x.projet || "Sans projet")}</td>${num(x.produits)}${num(x.charges)}<td class="num nb${x.marge < 0 ? " cell-Rouge" : ""}">${nu(x.marge)}</td></tr>`,
      ),
    )}`;
    return (
      h +
      `<p class="small muted">Résultat provisoire, tiré des écritures. L'expert-comptable arrête les comptes de fin d'année.</p><h2>Dossier du bailleur</h2>${dossierHtml()}`
    );
  });
}
actions({
  resExport: async () => {
    const [du, au] = borne(),
      E = ecritures(S.compta, au),
      R = resultat(E, du, au);
    await telecharger(`resultat_${du}_${au}.csv`, [
      ["Nature", "Compte", "Intitulé", "Montant"],
      ...Object.entries(R.parProduit).map(([n, v]) => ["Produit", n, libelleDe(n), v]),
      ...Object.entries(R.parCharge).map(([n, v]) => ["Charge", n, libelleDe(n), v]),
      ["Résultat", "", "", R.net],
      ...parProjet(E, du, au).map((x) => ["Projet", "", x.projet || "Sans projet", x.marge]),
    ]);
    return true;
  },
});
