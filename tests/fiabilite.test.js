/* Fiabilité des saisies : identifiants des nouveaux documents, chargement complet, règles de validation de la paie. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { lireDocuments } from "../src/auth/chargement.js";
import { estModifie, refusValidation, rouvrir } from "../src/modules/documents/regles-paie.js";

/* Faux client Supabase : store.js se charge hors de Vite et les écritures sont notées. */
const crochet = `export async function load(url, ctx, suite) {
  if (url.endsWith("/src/core/supabase.js"))
    return { format: "module", shortCircuit: true, source: "export const sb = () => globalThis.__client;" };
  return suite(url, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(crochet));
const ecrits = [];
globalThis.__client = {
  schema: () => ({ from: () => ({ upsert: async (d) => (ecrits.push(d.path), { error: null }) }) }),
};

test("chaque nouveau document reçoit son propre identifiant", async () => {
  const { markReady, use } = await import("../src/core/store.js");
  markReady();
  const db = await use("db");
  const a = db.collection("recrut").doc(),
    b = db.collection("recrut").doc();
  assert.match(a.id, /^[a-z0-9]{8,}$/);
  assert.notEqual(a.id, b.id);
  await a.set({ id: a.id });
  await b.set({ id: b.id });
  assert.deepEqual(ecrits, ["recrut/" + a.id, "recrut/" + b.id]);
  assert.equal(db.collection("recrut").doc("x1").id, "x1");
  assert.equal(db.doc("paie/C05_2026-12").id, "C05_2026-12");
});

test("l'enregistrement des paramètres conserve les réglages saisis ailleurs", () => {
  const src = readFileSync(new URL("../src/modules/administration/parametres.js", import.meta.url), "utf8");
  assert.match(src, /const st = \{[^}]*?\.\.\.S\.settings,/);
});

const page = (de, n) => Array.from({ length: n }, (_, i) => ({ path: `t/${de + i}`, data: { i } }));

test("chargement : toutes les pages, avec reprise d'une page refusée", async () => {
  let appels = 0;
  const docs = await lireDocuments(
    async (de) => {
      appels++;
      if (appels === 2) return { data: null, error: { message: "coupure" } };
      return { data: page(de, de === 0 ? 1000 : 5), error: null };
    },
    [0],
  );
  assert.equal(Object.keys(docs).length, 1005);
  assert.equal(appels, 3);
});

test("chargement : un échec répété n'ouvre pas sur des données partielles", async () => {
  await assert.rejects(
    lireDocuments(
      async (de) => (de ? { data: null, error: { message: "coupure" } } : { data: page(0, 1000), error: null }),
      [0, 0],
    ),
  );
});

const totals = { brut: 100, net: 90, ret: 10, pat: 5 };
const bulletin = { kind: "bulletin", mode: "Mensuel", base: 100, jours: "", gains: [], preparePar: "a", totals };

test("paie : une modification se voit au contenu ou aux totaux", () => {
  assert.equal(estModifie({ ...bulletin, jours: 0 }, totals, bulletin), false);
  assert.equal(estModifie({ ...bulletin, base: 200 }, totals, bulletin), true);
  assert.equal(estModifie(bulletin, { ...totals, net: 80 }, bulletin), true);
  assert.equal(estModifie(bulletin, totals, undefined), true);
});

test("paie : personne ne valide seul ce qu'il a préparé ou modifié, sauf la gérante", () => {
  const cas = { modifie: false, preparePar: "a", uid: "b", signataire: false };
  assert.equal(refusValidation(cas), "");
  assert.match(refusValidation({ ...cas, uid: "a" }), /Double validation/);
  assert.match(refusValidation({ ...cas, modifie: true }), /Enregistrez d'abord/);
  assert.match(refusValidation({ ...cas, preparePar: "" }), /Préparateur inconnu/);
  assert.equal(refusValidation({ ...cas, uid: "a", modifie: true, signataire: true }), "");
});

test("paie : un bulletin numéroté corrigé redevient un brouillon sans référence", () => {
  const x = rouvrir({ ...bulletin, statut: "Envoyé", ref: "R1", envoyeLe: "2026-12-20", validePar: "b" });
  assert.deepEqual([x.statut, x.ref, x.envoyeLe, x.validePar, x.refsRemplacees], ["Brouillon", "", "", "", ["R1"]]);
});
