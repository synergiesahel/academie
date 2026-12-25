/* Procédures (src/modules/references/data/procedures.json) : complètes, courtes, sans contenu réservé. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const texte = readFileSync(new URL("../src/modules/references/data/procedures.json", import.meta.url), "utf8");
const PROCEDURES = JSON.parse(texte);

test("cinq procédures, chacune avec ses gestes", () => {
  assert.deepEqual(
    PROCEDURES.map((p) => p.onglet),
    ["Achats", "Missions", "Courrier", "Biens et stocks", "Formations"],
  );
  for (const p of PROCEDURES) {
    assert.ok(p.titre, p.onglet);
    assert.ok(p.gestes.length >= 2, `${p.onglet} : gestes`);
    for (const [quoi, geste] of p.gestes) assert.ok(quoi && /\.$/.test(geste), `${p.onglet} : ${quoi}`);
  }
});

test("chaque procédure se lit en moins d'une minute", () => {
  for (const p of PROCEDURES) {
    const mots = [p.accroche, ...p.gestes.flat()].join(" ").split(/\s+/).length;
    assert.ok(mots <= 120, `${p.onglet} : ${mots} mots`);
  }
});

test("rien de réservé : le dépôt est public", () => {
  assert.doesNotMatch(texte, /\d|FCFA|seuil|plafond|procuration|décaissement|virement|bancaire|salaire|honoraire|—/i);
});
