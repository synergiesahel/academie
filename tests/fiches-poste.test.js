/* Fiches de poste (src/modules/references/data/postes.json) : fiches complètes, courtes, sans contenu réservé. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const texte = readFileSync(new URL("../src/modules/references/data/postes.json", import.meta.url), "utf8");
const POSTES = JSON.parse(texte);
const mots = (x) => Object.values(x).flat().join(" ").split(/\s+/).length;

test("cinq postes de direction, tous complets", () => {
  assert.equal(POSTES.length, 5);
  for (const p of POSTES)
    for (const k of ["onglet", "titre", "lien", "mission", "seul", "taches", "decide", "accords", "resultats"])
      assert.ok(p[k] && p[k].length, `${p.titre} : ${k}`);
});

test("chaque fiche se lit en moins d'une minute", () => {
  for (const p of POSTES) assert.ok(mots(p) <= 180, `${p.titre} : ${mots(p)} mots`);
});

test("rien de réservé : le dépôt est public", () => {
  assert.doesNotMatch(texte, /\d|FCFA|seuil|procuration|décaissement|sanction|blâme|salaire|honoraire|bancaire|—/i);
});
