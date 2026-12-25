/* L'index chargé au démarrage donne le même plan que le catalogue complet. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const json = (f) => JSON.parse(readFileSync(new URL("../src/modules/formation/data/" + f, import.meta.url), "utf8"));
const planDe = (plan, cat, mods) => {
  const CAT = Object.fromEntries(cat.map((c) => [c.n, c]));
  return plan.map((e) => ({
    ...e,
    title: e.type === "Module toolkit" ? mods[e.code].t : CAT[e.n].t,
    h: e.type === "Module toolkit" ? e.h : CAT[e.n].h,
    u: e.n ? CAT[e.n].u : null,
  }));
};

test("plan identique depuis l'index et depuis le catalogue", () => {
  const index = json("plan-index.json");
  assert.deepEqual(
    planDe(index.plan, index.cat, index.mods),
    planDe(json("plan.json"), json("catalogue.json"), json("toolkits.json")),
  );
});

test("l'index garde l'ordre, l'intitulé, la piste et les outils des 25 modules", () => {
  const index = json("plan-index.json"),
    toolkits = json("toolkits.json");
  assert.deepEqual(Object.keys(index.mods), Object.keys(toolkits));
  for (const [code, m] of Object.entries(toolkits))
    assert.deepEqual(index.mods[code], { code: m.code, t: m.t, track: m.track, outils: m.outils });
});
