/* Flux de mise en production : déclenchement manuel, confirmation écrite, retour arrière vérifié. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const lire = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const production = lire(".github/workflows/production.yml");

test("la production ne se lance qu'à la main", () => {
  const declencheurs = production.slice(production.indexOf("\non:"), production.indexOf("\npermissions:"));
  assert.match(declencheurs, /workflow_dispatch:/);
  assert.doesNotMatch(declencheurs, /\n {2}(push|pull_request|schedule|workflow_run|release):/);
});

test("chaque publication exige main et PUBLIER", () => {
  for (const job of ["construire", "ancienne"]) {
    const bloc = production.slice(production.indexOf(`\n  ${job}:`)).split("\n    runs-on")[0];
    assert.match(bloc, /github\.ref == 'refs\/heads\/main'/, job);
    assert.match(bloc, /inputs\.confirmation == 'PUBLIER'/, job);
  }
  const publier = production.slice(production.indexOf("\n  publier:")).split("\n    runs-on")[0];
  assert.match(publier, /inputs\.action != 'essai'/);
});

test("le retour à l'ancienne page utilise l'archive vérifiée de la sauvegarde", () => {
  const archive = "backup/2026-12-19/version-en-ligne/academie-0a61b91.zip";
  const empreinte = createHash("sha256")
    .update(readFileSync(new URL("../" + archive, import.meta.url)))
    .digest("hex");
  assert.ok(production.includes(`${empreinte}  ${archive}`), "empreinte de l'archive absente du flux");
  assert.ok(lire("backup/2026-12-19/README.md").includes(empreinte));
});

test("la page publiée est contrôlée avant envoi", () => {
  assert.match(production, /node scripts\/verifier-publication\.mjs\n/);
  assert.match(lire(".github/workflows/recette.yml"), /verifier-publication\.mjs --recette/);
});

test("le contrôle de la page servie tourne après chaque publication", () => {
  const bloc = production.slice(production.indexOf("\n  controler:")).split("\n    runs-on")[0];
  assert.match(bloc, /if: always\(\) && needs\.publier\.result == 'success'/);
});
