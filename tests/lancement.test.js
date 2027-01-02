/* Ce que tout site doit avoir à son lancement : description, icône, image de partage, page de confidentialité, aucune mesure d'audience. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { liens } from "../scripts/verifier-liens.mjs";

const lire = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const index = lire("index.html"),
  regles = lire("public/confidentialite.html");

test("la page a une description, une icône et une image de partage", () => {
  for (const m of [/name="description"/, /rel="icon"/, /rel="apple-touch-icon"/, /property="og:title"/])
    assert.match(index, m);
  for (const [, f] of index.matchAll(/(?:href="\/|academie\.synergiesahel\.org\/)([\w-]+\.(?:png|jpg|ico))"/g))
    assert.ok(existsSync(new URL("../public/" + f, import.meta.url)), f);
});

test("la confidentialité et les conditions se lisent sans connexion, sans nommer personne", () => {
  assert.match(regles, /id="confidentialite"/);
  assert.match(regles, /id="conditions"/);
  assert.doesNotMatch(regles, /@[\w-]+\.\w|<script/);
  assert.match(regles, /L'association Synergie Sahel/);
  assert.doesNotMatch(regles, /cabinet|RCCM|\bNIF\b/i);
  assert.match(lire("src/auth/gate.js"), /lienRegles\(\)/);
  assert.match(lire("src/core/router.js"), /lienRegles\(\)/);
});

test("le site reste hors des moteurs de recherche", () => {
  assert.match(lire("public/robots.txt"), /Disallow: \/\s*$/);
});

test("contrôle des liens : adresses relevées sans ponctuation ni adresses construites", () => {
  assert.deepEqual(
    liens('a "https://a.org/x?b=1&amp;c=2". https://b.org/y, https://w.co/${id} http://www.w3.org/2000/svg'),
    ["https://a.org/x?b=1&c=2", "https://b.org/y"],
  );
});
