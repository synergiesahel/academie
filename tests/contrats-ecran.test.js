/* Contrat sans modèle en base : un message, ni aperçu ni numéro. Avec son modèle : formulaire, puis aperçu. */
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
const { showDoc } = await import("../src/modules/documents/generation.js");

/** Zone #docOut réduite au nécessaire ; #dFrame et les boutons de l'aperçu acceptent tout. */
function zone() {
  const out = { innerHTML: "", scrollIntoView() {} };
  globalThis.document = { querySelector: (s) => (s === "#docOut" ? out : {}), getElementById: () => null };
  return out;
}

test("modèle absent de la base : un message, aucun document prêt à numéroter", async () => {
  const garde = D["modeles/cdd"];
  delete D["modeles/cdd"];
  const out = zone();
  S.lastDoc = { title: "document précédent" };
  await showDoc("contrat", "C06");
  assert.match(out.innerHTML, /pas encore installé/);
  assert.doesNotMatch(out.innerHTML, /dReg|<iframe/);
  assert.equal(S.lastDoc, null);
  D["modeles/cdd"] = garde;
});

test("information manquante : formulaire ; tout est là : aperçu et contrôles avant signature", async () => {
  S.settings.org = { forme: "Association fictive", adresse: "Rue fictive" };
  const out = zone();
  await showDoc("contrat", "C06");
  assert.match(out.innerHTML, /id="ctOk"/);
  assert.match(out.innerHTML, /Catégorie et échelon/);
  assert.doesNotMatch(out.innerHTML, /dReg/);
  const avant = S.rh.C06;
  S.rh.C06 = { ...avant, essai: "5", contrat: { categorie: "Catégorie fictive", nationalite: "tchadienne" } };
  await showDoc("contrat", "C06");
  assert.match(out.innerHTML, /id="dReg"/);
  assert.match(out.innerHTML, /Contrôles avant signature/);
  assert.match(S.lastDoc.html, /Catégorie fictive/);
  S.rh.C06 = avant;
});

test("lettre de fin de contrat et certificat : produits comme avant", () => {
  S.settings.org = {
    forme: "Association fictive",
    adresse: "Rue fictive",
    representant: "Mme Fictive",
    qualite: "Gérante",
  };
  for (const kind of ["notification", "certificat"]) {
    const out = zone();
    showDoc(kind, "C06");
    assert.match(out.innerHTML, /id="dReg"/, kind);
    assert.ok(S.lastDoc, kind);
  }
});
