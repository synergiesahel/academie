/* La suite d'un contrat ne se décide que dans Renouvellements (lecture des fichiers source). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lire = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
const fins = lire("modules/talents/fins.js"),
  rh = lire("modules/talents/rh.js"),
  renouvellements = lire("modules/talents/renouvellements.js"),
  pilotage = lire("modules/accueil/pilotage.js");

test("Fins de contrat ne saisit ni décision ni nouvelle date de fin", () => {
  assert.doesNotMatch(fins, /data-fdec|data-fnew/);
  const saveFin = rh.slice(rh.indexOf("async function saveFin"), rh.indexOf("export function bindRH"));
  assert.doesNotMatch(saveFin, /decision|renewedTo|decidePar/);
});

test("la procédure de sortie suit un non-renouvellement", () => {
  assert.match(fins, /sortie = k\.decision === "Ne pas renouveler"/);
  assert.match(fins, /sortie\s*\?\s*`[^`]*Procédure de sortie/);
});

test("« Décider » ouvre Renouvellements sur la personne, avec son code dans l'adresse", () => {
  assert.match(lire("config/navigation.js"), /^ {2}renouvellement: "rnPers",$/m);
  assert.match(pilotage, /jump: `renouvellement\|rnPers\|\$\{p\.id\}`/);
});

test("« Tout appliquer » demande une confirmation avant toute écriture", () => {
  const clic = renouvellements.slice(renouvellements.indexOf('$("#rnAll")'), renouvellements.indexOf('$("#rnOui")'));
  assert.match(clic, /S\.rnConf = true/);
  assert.doesNotMatch(clic, /renew\(/);
  assert.match(renouvellements, /data-rnliste=/);
});
