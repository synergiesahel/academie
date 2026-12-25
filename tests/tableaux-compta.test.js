/* Comptabilité : sur téléphone, une liste qui porte des boutons se lit en cartes, avec ses intitulés. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lire = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
/* service.js dépend de la page : seule la partie « tableau » est évaluée ici. */
const source = lire("modules/comptabilite/service.js"),
  debut = source.indexOf("/** Ajoute à chaque cellule"),
  partie = source.slice(debut, source.indexOf("export const num")).replace(/export /g, "");
const table = new Function("esc", partie + "; return table;")((x) => x);
const ligne = `<tr><td><b>Nom</b></td><td>Projet<div>Bailleur</div></td><td class="num nb">250 000</td><td></td><td><button>Ouvrir</button></td></tr>`;

test("chaque cellule porte l'intitulé de sa colonne, sauf le nom et les boutons", () => {
  const h = table(["Prestataire", "Projet", "#Montant", "Étape", ""], [ligne, ligne]);
  assert.match(h, /^<div class="tw cartes liste">/);
  assert.deepEqual(
    [...h.matchAll(/<td data-label="([^"]+)"/g)].map((m) => m[1]),
    ["Projet", "Montant", "Étape", "Projet", "Montant", "Étape"],
  );
  assert.match(h, /<td data-label="Montant" class="num nb">250 000/);
});

test("un état chiffré sans bouton reste un tableau", () => {
  const h = table(["Compte", "#Débit", "#Crédit", "#Solde"], ["<tr><td>521</td><td>1</td><td>2</td><td>3</td></tr>"]);
  assert.match(h, /^<div class="tw"><table>/);
  assert.doesNotMatch(h, /data-label/);
});

test("une ligne de saisie masquée le reste en carte", () => {
  assert.match(lire("styles/cartes.css"), /\.cartes tr\[hidden\] \{\s*display: none;/);
});
