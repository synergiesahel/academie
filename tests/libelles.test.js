/* Accords, nombres et intitulés des champs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const racine = new URL("../src/", import.meta.url);
const lire = (f) => readFileSync(new URL(f, racine), "utf8");
const fichiers = (d) =>
  readdirSync(new URL(d, racine), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fichiers(d + e.name + "/") : e.name.endsWith(".js") ? [d + e.name] : [],
  );
/* format.js lit l'état de l'application : seules les deux fonctions sans dépendance sont évaluées. */
const source = lire("core/format.js");
const extrait = source
  .slice(source.indexOf("export const nombre"), source.indexOf("export const n0"))
  .replace(/export /g, "");
const { nombre, pluriel } = new Function(`${extrait}; return { nombre, pluriel };`)();

test("les nombres prennent la virgule et les noms s'accordent", () => {
  assert.equal(nombre(164.58), "164,58");
  assert.equal(nombre(10), "10");
  assert.equal(nombre(null), "–");
  assert.equal(pluriel(0, "jour"), "0 jour");
  assert.equal(pluriel(1, "jour"), "1 jour");
  assert.equal(pluriel(10, "jour"), "10 jours");
  assert.equal(pluriel(1.5, "jour"), "1,5 jour");
  assert.equal(pluriel(2, "jour pris", "jours pris"), "2 jours pris");
});

test("aucun « (s) » à l'écran, hors du texte des contrats", () => {
  for (const f of [...fichiers("modules/"), ...fichiers("ui/")]) {
    if (f === "modules/documents/generation.js" || f.includes("/data")) continue;
    assert.doesNotMatch(lire(f), /\} [a-zé]+\(s\)/, f);
  }
});

test("chaque rendu donne un intitulé aux champs, et une adresse inconnue a sa page", () => {
  const routeur = lire("core/router.js");
  assert.match(routeur, /intituler\(m\)/);
  assert.match(routeur, /adresseInconnue\(\)/);
  assert.match(lire("ui/page-header.js"), /Page introuvable/);
});
