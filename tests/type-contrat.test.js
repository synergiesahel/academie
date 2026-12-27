/* Fiche contractuelle vide : le type n'est pas choisi à la place de la personne. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { clientSimule } from "./profils/client-simule.mjs";
import { jeuFictif } from "./profils/donnees-fictives.mjs";

const crochet = `
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const remplace = {
  "/src/core/supabase.js": "export const SB_URL = ''; export const SB_KEY = ''; export const FN_MDP = ''; export const HERE = '/';" +
    "export const sb = () => globalThis.__fauxClient; export const createSupabase = async () => globalThis.__fauxClient;",
  "/src/core/router.js": "export const go = () => {}; export const render = () => {}; export const lireAdresse = () => {}; export const rerender = () => {};",
};
export async function resolve(spec, ctx, suite) {
  const r = await suite(spec, ctx);
  for (const [fin, source] of Object.entries(remplace))
    if (r.url.endsWith(fin)) return { url: "data:text/javascript," + encodeURIComponent(source), shortCircuit: true };
  return r;
}
export async function load(url, ctx, suite) {
  if (url.endsWith(".json"))
    return { format: "module", shortCircuit: true, source: "export default " + readFileSync(fileURLToPath(url), "utf8") };
  if (/\\.(png|webp|svg|css)(\\?|$)/.test(url)) return { format: "module", shortCircuit: true, source: "export default ''" };
  const r = await suite(url, ctx);
  if (url.startsWith("file:") && url.includes("/src/") && r.format === "module")
    return { ...r, source: "import.meta.env = { BASE_URL: '/', MODE: 'test' }; import.meta.glob = () => ({});" + String(r.source) };
  return r;
}`;
register("data:text/javascript," + encodeURIComponent(crochet));
globalThis.location = { pathname: "/", hash: "", search: "", origin: "http://localhost" };
globalThis.history = { replaceState() {} };
globalThis.__fauxClient = clientSimule();
const { D, session, markReady } = await import("../src/core/store.js");
const { init } = await import("../src/core/app.js");
const { S } = await import("../src/core/state.js");
const jeu = jeuFictif("Gérante");
for (const d of jeu.docs) D[d.path] = structuredClone(d.data);
session.ME = { id: jeu.uid, email: jeu.email };
session.ROLE = "Gérante";
init();
markReady();
await new Promise((r) => setTimeout(r, 80));
const { vContrats } = await import("../src/modules/talents/contrats.js");
const { bindRH } = await import("../src/modules/talents/rh.js");

const typeAffiche = () => vContrats().match(/<select id="kType"[^>]*>(.*?)<\/select>/)[1];

test("fiche vide : « choisir » en premier ; fiche remplie : son type, sans choix vide", () => {
  S.csel = "C06";
  assert.match(typeAffiche(), /<option value="Contrat à durée déterminée" selected>/);
  assert.doesNotMatch(typeAffiche(), /<option value="">/);
  S.rh = {};
  assert.match(typeAffiche(), /^<option value="">choisir<\/option>/);
  assert.doesNotMatch(typeAffiche(), /selected/);
});

test("sans type, l'enregistrement s'arrête et le dit", async () => {
  const champs = {},
    ecrits = globalThis.__fauxClient.ecrits.length;
  globalThis.document = {
    querySelector: (s) => (champs[s] ??= { value: "", dataset: {} }),
    querySelectorAll: () => [],
    getElementById: () => null,
  };
  champs["#kStart"] = { value: "2027-01-01" };
  bindRH();
  await champs["#kSave"].onclick();
  assert.equal(champs["#kMsg"].textContent, "Choisissez le type de contrat.");
  assert.equal(globalThis.__fauxClient.ecrits.length, ecrits);
});
