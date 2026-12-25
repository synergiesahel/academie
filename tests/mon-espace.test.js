/* « Mon espace » : mêmes rubriques personnelles pour tous, filtrées pour qui voit toute l'équipe. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lire = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");

const nav = lire("config/navigation.js");
const VUES_MOI = JSON.parse(/VUES_MOI = (\[[^\]]*\])/.exec(nav)[1]);

test("les rubriques filtrées sur soi sont dans « Mon espace » et dans un espace d'équipe", () => {
  for (const k of VUES_MOI) assert.ok(nav.split(`["${k}", `).length - 1 >= 2, k);
});

test("chaque rubrique filtrée lit la règle vueMoi", () => {
  const modules = {
    actions: "modules/quotidien/actions.js",
    conges: "modules/quotidien/conges.js",
    presence: "modules/quotidien/presence.js",
    evaluation: "modules/performance/evaluation.js",
  };
  assert.deepEqual(Object.keys(modules).sort(), [...VUES_MOI].sort());
  for (const [k, f] of Object.entries(modules)) assert.match(lire(f), new RegExp(`vueMoi\\("${k}"\\)`), f);
});
