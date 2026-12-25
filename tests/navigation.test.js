/* Cohérence du menu, des adresses et des modules (lecture des fichiers source). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const lire = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
const nav = lire("config/navigation.js");

const vues = [...nav.slice(0, nav.indexOf("export const PERSO")).matchAll(/\["(\w+)",\s*"[^"]+"\]/g)].map((m) => m[1]);
const chemins = Object.fromEntries(
  [...nav.slice(nav.indexOf("export const CHEMINS")).matchAll(/^\s+(\w+): "([^"]+)",$/gm)].map((m) => [m[1], m[2]]),
);

test("le menu compte 40 rubriques (accueil compris)", () => {
  assert.equal(vues.length, 40);
  assert.equal(new Set(vues).size, 40);
});

test("chaque rubrique a une adresse, toutes différentes", () => {
  assert.deepEqual(Object.keys(chemins).sort(), [...vues].sort());
  assert.equal(new Set(Object.values(chemins)).size, vues.length);
});

test("chaque rubrique est enregistrée par un seul module", () => {
  const vus = new Map();
  for (const g of readdirSync(new URL("../src/modules/", import.meta.url))) {
    const idx = lire(`modules/${g}/index.js`);
    const bloc = idx.match(/registerViews\(\{([^}]*)\}\)/)[1];
    for (const m of bloc.matchAll(/(\w+):/g)) {
      assert.ok(!vus.has(m[1]), `${m[1]} enregistrée deux fois`);
      vus.set(m[1], g);
    }
  }
  assert.deepEqual([...vus.keys()].sort(), [...vues].sort());
});
