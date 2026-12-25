/* Actions en retard et report : mêmes règles partout, sur toutes les semaines. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { actionEnRetard, report } from "../src/modules/quotidien/retards.js";

const lire = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
const T = "2026-12-23"; /* mercredi */
const action = (x) => ({ week: "2026-12-14", statut: "À faire", echeance: "2026-12-18", ...x });

test("une action d'une semaine passée, non terminée, est en retard", () => {
  assert.equal(actionEnRetard(action(), T), true);
  assert.equal(actionEnRetard(action({ echeance: "" }), T), true);
  assert.equal(actionEnRetard(action({ statut: "Bloqué" }), T), true);
});

test("terminée, reportée ou encore dans les temps : pas de retard", () => {
  assert.equal(actionEnRetard(action({ statut: "Terminé" }), T), false);
  assert.equal(actionEnRetard(action({ statut: "Reporté" }), T), false);
  assert.equal(actionEnRetard(action({ echeance: T }), T), false);
  assert.equal(actionEnRetard(action({ week: "2026-12-21", echeance: "" }), T), false);
});

test("un report ne tombe jamais dans une semaine finie ni sur une date passée", () => {
  assert.deepEqual(report(action({ week: "2026-12-21", echeance: "2026-12-24" }), T), {
    week: "2026-12-28",
    echeance: "2026-12-31",
  });
  assert.deepEqual(report(action({ week: "2026-11-30", echeance: "2026-12-04" }), T), {
    week: "2026-12-21",
    echeance: "2026-12-25",
  });
  assert.deepEqual(report(action({ week: "2026-11-30", echeance: "2026-11-30" }), T), {
    week: "2026-12-21",
    echeance: "2026-12-25",
  });
  assert.deepEqual(report(action({ echeance: "" }), T), { week: "2026-12-21", echeance: "" });
});

test("Actions, menu et Contrôle qualité comptent les retards avec la même fonction", () => {
  assert.match(lire("modules/quotidien/actions.js"), /actionEnRetard\(a, t\)/);
  assert.match(lire("modules/performance/service.js"), /S\.actions\.filter\(\(a\) => actionEnRetard\(a\)\)/);
  assert.match(lire("modules/quotidien/service.js"), /a\.cid === me && actionEnRetard\(a\)/);
});

test("la page Actions s'ouvre sur la liste", () => {
  const src = lire("modules/quotidien/actions.js");
  assert.match(src, /h \+= `<h2>Liste<\/h2>/);
  assert.doesNotMatch(src, /h \+= `<h2>(Par bureau|Nouvelle action)/);
});
