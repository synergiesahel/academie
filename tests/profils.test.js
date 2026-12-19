/* Affichage selon le profil : config/roles.js est la seule source des conditions de rôle. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ACCUEIL, CAPACITES, COMPTEURS, ROLES, ROLE_VIEWS, VUES_CAPACITE } from "../src/config/roles.js";

const racine = new URL("../src/", import.meta.url);
const lire = (f) => readFileSync(new URL(f, racine), "utf8");
function fichiers(dossier) {
  return readdirSync(new URL(dossier, racine), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fichiers(dossier + e.name + "/") : e.name.endsWith(".js") ? [dossier + e.name] : [],
  );
}
const vues = [...fichiers("modules/"), ...fichiers("ui/")];
const nomsRoles = ROLES.map((r) => r[0]);

test("aucune vue ne teste le drapeau administrateur ou propriétaire", () => {
  for (const f of vues) assert.doesNotMatch(lire(f), /S\.(canAdmin|isOwner)\b/, f);
});

test("aucune vue ne compare un rôle à un nom de rôle", () => {
  const motif = new RegExp(
    `(role|Role\\(\\)|roleNow\\(\\))\\s*[!=]==\\s*"(${nomsRoles.join("|")})"|\\.includes\\((myRole|roleNow)\\(\\)\\)`,
  );
  for (const f of vues) assert.doesNotMatch(lire(f), motif, f);
});

test("chaque rôle a ses rubriques et sa page d'accueil", () => {
  for (const r of nomsRoles) {
    assert.ok(ROLE_VIEWS[r], `rubriques de ${r}`);
    assert.ok(ACCUEIL[r] && ACCUEIL[r].length, `accueil de ${r}`);
  }
});

test("chaque bloc d'accueil existe", () => {
  const blocs = lire("modules/accueil/blocs.js");
  for (const k of new Set(Object.values(ACCUEIL).flat())) assert.match(blocs, new RegExp(`^  ${k}\\(\\) \\{`, "m"), k);
});

test("capacités et compteurs ne nomment que des rôles et des capacités connus", () => {
  for (const [cap, roles] of Object.entries(CAPACITES))
    for (const r of roles) assert.ok(nomsRoles.includes(r), `${cap} : ${r}`);
  for (const cap of Object.values(VUES_CAPACITE)) assert.ok(CAPACITES[cap], cap);
  const nav = lire("ui/nav.js");
  for (const [k, c] of Object.entries(COMPTEURS)) {
    assert.ok(!c.capacite || CAPACITES[c.capacite], k);
    assert.match(nav, new RegExp(`^  ${c.compte}: `, "m"), c.compte);
  }
});

test("seule la gérante gère les accès, signe et voit le mode simulation", () => {
  for (const cap of ["acces.gerer", "signer", "journal", "simulation", "conges.sans-manager"])
    assert.deepEqual(CAPACITES[cap], ["Gérante"], cap);
});
