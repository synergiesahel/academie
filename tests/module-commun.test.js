/* Atelier P01 (achats, pièces, missions) : commun à tous les grades, au mois 4, sur données fictives. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { GRADES } from "../src/config/constants.js";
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
const { PLAN } = await import("../src/core/plan.js");
const { applies, load, theme } = await import("../src/modules/performance/service.js");
const { vParcours, vToolkits } = await import("../src/modules/formation/vues.js");
const P01 = JSON.parse(
  readFileSync(new URL("../src/modules/formation/data/toolkits.json", import.meta.url), "utf8"),
).P01;

test("P01 est une étape du mois 4 pour chaque grade, dans la capacité du mois", () => {
  const e = PLAN.find((x) => x.code === "P01");
  assert.deepEqual([e.m, e.h, e.p], [P01.mois, P01.h, "Commun"]);
  for (const g of GRADES) {
    assert.ok(applies(e, g), g);
    assert.ok(load(4, g).total <= 16, `${g} : ${load(4, g).total} h`);
  }
});

test("le thème du mois reste celui de l'atelier du grade", () => {
  assert.equal(theme(4, "Associate"), PLAN.find((x) => x.code === "A04").title);
  assert.equal(theme(4, "Responsable de programme"), PLAN.find((x) => x.code === "S04").title);
  assert.equal(theme(4, "Implementation Associate"), P01.t);
});

test("la fiche se lit dans les quatre parcours, à son mois", () => {
  for (const [piste, avant, apres] of [
    ["Associate", "A04", "A05"],
    ["Senior Associate", "S04", "S05"],
    ["Chef de projet", "S04", "S05"],
    ["Responsable de programme", "S04", "S05"],
  ]) {
    S.track = piste;
    const h = vToolkits(),
      rang = (c) => h.indexOf(`id="m-${c}"`);
    assert.ok(rang(avant) > 0 && rang(avant) < rang("P01") && rang("P01") < rang(apres), piste);
    assert.match(h, /mois 4 · tronc commun, atelier 4 h/);
    assert.match(h, /Déroulé de la demi-journée/);
  }
  assert.match(vParcours(), /data-mod="P01"/);
});

test("rien de réservé dans la fiche : ni montant, ni corrigé, ni tiret long", () => {
  const t = JSON.stringify(P01);
  assert.doesNotMatch(t, /FCFA|XAF|\d{3} ?000|corrigé|@|[\u2013\u2014]/i);
});
