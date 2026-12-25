/* Grades Chef de projet et Responsable de programme : choix, parcours, priorité de livraison, sur données fictives. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { register } from "node:module";
import { baseDe, GRADES, gradeSenior, PISTES } from "../src/config/constants.js";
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
const { applies, load, metrics, qc, theme } = await import("../src/modules/performance/service.js");
const { porteursLivraison } = await import("../src/modules/performance/livraison.js");
const { vTableau } = await import("../src/modules/quotidien/tableau.js");
const { vEquipe } = await import("../src/modules/administration/equipe.js");
const { vRecrutement } = await import("../src/modules/talents/recrutement.js");
const { vParcours, vToolkits } = await import("../src/modules/formation/vues.js");
const codes = (g) => PLAN.filter((e) => applies(e, g)).map((e) => e.code);

const mois = (g, m) =>
  PLAN.filter((e) => e.m === m && applies(e, g))
    .map((e) => e.code)
    .sort();

test("chaque nouveau grade suit son parcours, bâti sur Senior Associate ; les autres ne changent pas", () => {
  const senior = codes("Senior Associate"),
    ecart = (g) => ({
      plus: codes(g)
        .filter((c) => !senior.includes(c))
        .sort(),
      moins: senior.filter((c) => !codes(g).includes(c)),
    });
  assert.deepEqual(ecart("Chef de projet"), { plus: ["C01", "C02", "F046"], moins: ["F055", "F039"] });
  assert.deepEqual(ecart("Responsable de programme"), {
    plus: ["A12", "C01", "F048", "R01", "R02"],
    moins: ["F055", "F039", "S09", "F090"],
  });
  for (const g of ["Implementation Associate", "Associate"]) {
    assert.equal(baseDe(g), g);
    assert.equal(gradeSenior(g), false);
    assert.ok(!codes(g).includes("S01"));
  }
  for (const c of ["C01", "C02", "R01", "R02"])
    for (const g of ["Associate", "Senior Associate"]) assert.ok(!codes(g).includes(c), `${g}, ${c}`);
  for (const g of NOUVEAUX) assert.ok(GRADES.includes(g) && PISTES.includes(g) && gradeSenior(g));
  assert.equal(metrics(S.team.find((t) => t.id === "C06")).assigned, codes("Chef de projet").length);
});

test("la charge tient dans la capacité du mois, et chaque mois a son thème", () => {
  for (const g of PISTES)
    for (let m = 1; m <= 12; m++) {
      assert.ok(load(m, g).total <= 16, `${g}, mois ${m} : ${load(m, g).total} h`);
      assert.ok(theme(m, g), `${g}, mois ${m}`);
    }
  for (let m = 1; m <= 12; m++) {
    assert.equal(theme(m, "Chef de projet"), theme(m, "Senior Associate"));
    if (m !== 9) assert.equal(theme(m, "Responsable de programme"), theme(m, "Senior Associate"));
  }
  assert.deepEqual(
    mois("Responsable de programme", 9).filter((c) => /^[A-Z]\d\d$/.test(c)),
    ["R02"],
  );
});

test("Parcours montre celui du grade ; Toolkits s'ouvre dessus, avec un bouton par parcours", () => {
  const moi = S.team.find((t) => t.id === "C01"),
    avant = moi.grade;
  for (const g of NOUVEAUX) {
    moi.grade = g;
    S.track = "";
    const h = vToolkits(),
      ateliers = PLAN.filter((e) => e.type === "Module toolkit" && applies(e, g)).sort((a, b) => a.m - b.m);
    assert.deepEqual(
      [...h.matchAll(/id="m-([A-Z]\d\d)"/g)].map((x) => x[1]),
      ateliers.map((e) => e.code),
    );
    assert.match(h, new RegExp(`data-track="${g}" aria-pressed="true"`));
    assert.equal([...h.matchAll(/data-track=/g)].length, 4);
    assert.match(h, /Déroulé de la demi-journée/);
  }
  assert.equal([...vParcours().matchAll(/data-piste=/g)].length, 4);
  assert.match(vParcours(), /Votre avancement dans le parcours Responsable de programme/);
  assert.doesNotMatch(vParcours(), /suit le parcours/);
  moi.grade = avant;
});

test("les quatre fiches citent des outils et des formations qui existent, sans montant, nom ni corrigé", () => {
  const json = (f) => JSON.parse(lire("modules/formation/data/" + f)),
    fiches = json("toolkits.json"),
    outils = json("outils.json"),
    numeros = new Set(json("catalogue.json").map((c) => c.n));
  for (const c of ["C01", "C02", "R01", "R02"]) {
    const f = fiches[c],
      texte = JSON.stringify(f);
    assert.deepEqual(Object.keys(f), Object.keys(fiches.S05), c);
    for (const [k, v] of Object.entries(f)) assert.ok(v, `${c}, ${k} vide`);
    assert.doesNotMatch(texte, /FCFA|€|\$|corrigé|@|https?:|[–—]|\d[\s\u00a0\u202f]\d{3}/i, c);
    for (const t of f.outils.match(/T\d\d/g)) {
      const o = outils.find((x) => x.code === t);
      assert.ok(o && o.modules.includes(c) && o.parcours.includes(f.track), `${c}, ${t}`);
    }
    for (const n of texte.matchAll(/(?:formation|cours) (?:en ligne )?n° ?(\d+)/gi))
      assert.ok(numeros.has(+n[1]), n[0]);
    assert.equal(f.mois, PLAN.find((e) => e.code === c).m);
  }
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
