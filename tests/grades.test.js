/* Grades Chef de projet et Responsable de programme : choix, parcours, priorité de livraison, sur données fictives. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { register } from "node:module";
import { GRADES, gradeSenior, parcoursDe } from "../src/config/constants.js";
import { ROLES } from "../src/config/roles.js";
import { clientSimule } from "./profils/client-simule.mjs";
import { jeuFictif } from "./profils/donnees-fictives.mjs";

const racine = new URL("../src/", import.meta.url);
const lire = (f) => readFileSync(new URL(f, racine), "utf8");
const NOUVEAUX = ["Chef de projet", "Responsable de programme"];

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
/* C06 et C11, associates sans priorité de livraison, prennent les deux nouveaux grades. */
D["team/C06"].grade = "Chef de projet";
D["team/C11"].grade = "Responsable de programme";
session.ME = { id: jeu.uid, email: jeu.email };
session.ROLE = "Gérante";
init();
markReady();
await new Promise((r) => setTimeout(r, 80));
const { PLAN } = await import("../src/core/plan.js");
const { applies, metrics, qc, theme } = await import("../src/modules/performance/service.js");
const { porteursLivraison } = await import("../src/modules/performance/livraison.js");
const { vTableau } = await import("../src/modules/quotidien/tableau.js");
const { vEquipe } = await import("../src/modules/administration/equipe.js");
const { vRecrutement } = await import("../src/modules/talents/recrutement.js");
const { vParcours } = await import("../src/modules/formation/vues.js");
const codes = (g) => PLAN.filter((e) => applies(e, g)).map((e) => e.code);

test("les deux grades suivent le parcours Senior Associate, les autres ne changent pas", () => {
  for (const g of NOUVEAUX) {
    assert.ok(GRADES.includes(g));
    assert.deepEqual(codes(g), codes("Senior Associate"));
    for (let m = 1; m <= 12; m++) assert.ok(theme(m, g) && theme(m, g) === theme(m, "Senior Associate"), `${g}, ${m}`);
  }
  for (const g of ["Implementation Associate", "Associate"]) {
    assert.equal(parcoursDe(g), g);
    assert.equal(gradeSenior(g), false);
    assert.ok(!codes(g).includes("S01"));
  }
  assert.equal(metrics(S.team.find((t) => t.id === "C06")).assigned, codes("Senior Associate").length);
});

test("la page Parcours dit, dans le bandeau visible, quel parcours suit le grade", () => {
  const moi = S.team.find((t) => t.id === "C01"),
    avant = moi.grade;
  assert.doesNotMatch(vParcours(), /Votre grade/);
  moi.grade = "Chef de projet";
  assert.match(
    vParcours(),
    /<p class="precision">Votre grade, Chef de projet, suit le parcours Senior Associate\.<\/p>/,
  );
  moi.grade = avant;
});

test("ils portent une priorité de livraison, sous leur propre grade", () => {
  const P = Object.fromEntries(porteursLivraison().map((p) => [p.t.id, p.fonction]));
  assert.equal(P.C06, "Chef de projet");
  assert.equal(P.C11, "Responsable de programme");
  assert.equal(P.C09, undefined);
  assert.equal(qc().find((x) => x.lab === "Consultants sans grade valide").n, 0);
});

test("ils se choisissent dans Personnes et à l'ouverture d'un poste, Associate restant proposé d'office", () => {
  S.eqEdit = "C06";
  const eq = vEquipe(),
    rec = vRecrutement();
  assert.match(eq, /data-f="grade">.*?<option value="Chef de projet" selected>/);
  for (const [html, id] of [
    [eq, "nGrade"],
    [rec, "npG"],
  ]) {
    const liste = new RegExp(`<select id="${id}">(.*?)</select>`).exec(html)[1];
    for (const g of GRADES) assert.ok(liste.includes(`>${g}</option>`), `${id}, ${g}`);
    assert.equal(/selected>([^<]+)</.exec(liste)[1], "Associate");
  }
});

test("le tableau « Par grade » les montre quand une personne les porte", () => {
  const lignes = () => vTableau().split("<h2>Par grade</h2>")[1].split("</table>")[0];
  for (const g of NOUVEAUX) assert.ok(lignes().includes(`>${g}</td>`), g);
  const c = S.team.find((t) => t.id === "C11");
  c.grade = "Associate";
  assert.ok(!lignes().includes("Responsable de programme"));
  c.grade = "Responsable de programme";
});

test("un grade n'ouvre aucun droit, et aucune page ne garde sa propre liste", () => {
  for (const g of NOUVEAUX) assert.ok(!ROLES.some((r) => r[0] === g), g);
  const fichiers = (d) =>
    readdirSync(new URL(d, racine), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? fichiers(d + e.name + "/") : e.name.endsWith(".js") ? [d + e.name] : [],
    );
  for (const f of fichiers("modules/")) {
    assert.doesNotMatch(lire(f), /grade === "Senior Associate"/, f);
    assert.doesNotMatch(lire(f), /<option[^>]*>Senior Associate<\/option>/, f);
  }
});
