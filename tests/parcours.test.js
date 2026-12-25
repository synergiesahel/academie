/* Parcours : douze stations dont les nombres sont ceux de la fiche, sur données fictives. */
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
const { metrics } = await import("../src/modules/performance/service.js");
const { vFiche } = await import("../src/modules/performance/fiche.js");
const { pisteDe, stations } = await import("../src/modules/formation/stations.js");
const { vParcours } = await import("../src/modules/formation/vues.js");
const { ech, todayIso } = await import("../src/core/format.js");

const somme = (L, k) => L.reduce((n, x) => n + x[k], 0);
/** La page Parcours telle que la voit une personne, avec son rôle. */
function vue(cid, role, piste = "") {
  const avant = [S.me, session.ROLE];
  S.me = { cid, actif: true };
  session.ROLE = role;
  S.piste = piste;
  const h = vParcours();
  [S.me, session.ROLE] = avant;
  S.piste = "";
  return h;
}
const comptes = (h) => [...h.matchAll(/data-compte="([^"]+)"/g)].map((x) => x[1]);

test("pour chaque personne, les stations portent les nombres de la fiche", () => {
  for (const c of S.team) {
    const m = metrics(c),
      L = stations(pisteDe(c), c);
    assert.equal(L.length, 12);
    assert.equal(somme(L, "a"), m.assigned, c.id);
    assert.equal(somme(L, "d"), m.done, c.id);
    assert.equal(
      L.filter((x) => x.retard).reduce((n, x) => n + x.a - x.d, 0),
      m.late,
      c.id,
    );
    for (const x of L) {
      const suivis = x.elements.filter((e) => e.suivi);
      assert.equal(suivis.length, x.a, `${c.id}, mois ${x.m}`);
      assert.equal(suivis.filter((e) => e.fait).length, x.d, `${c.id}, mois ${x.m}`);
    }
    S.sel = c.id;
    assert.ok(vFiche().includes(`sur ${m.done} terminés`), c.id);
  }
});

test("un seul mois en cours ; un mois passé et incomplet porte un mot", () => {
  for (const c of S.team) {
    const L = stations(pisteDe(c), c),
      cours = L.filter((x) => x.etat === "cours");
    assert.deepEqual(
      cours.map((x) => x.m),
      [L.find((x) => ech(x.m) >= todayIso()).m],
    );
    for (const x of L.filter((x) => x.etat === "fait")) assert.equal(x.a, x.d);
    for (const x of L.filter((x) => x.etat === "retard")) assert.equal(x.mot, "en retard");
  }
  const h = vue("C06", "Associate"),
    retards = stations(
      "Associate",
      S.team.find((t) => t.id === "C06"),
    ).filter((x) => x.retard).length;
  assert.ok(retards > 0);
  assert.equal([...h.matchAll(/data-mot="en retard"/g)].length, retards);
  assert.equal([...h.matchAll(/ data-defaut/g)].length, 1);
});

test("un consultant voit son seul parcours, sans choix", () => {
  const h = vue("C06", "Associate", "Senior Associate"),
    c = S.team.find((t) => t.id === "C06");
  assert.doesNotMatch(h, /data-piste/);
  assert.deepEqual(
    comptes(h),
    metrics(c).months.map((x) => `${x.d} sur ${x.a}`),
  );
  assert.ok(comptes(vue("C05", "Senior Associate")).every((x) => / sur /.test(x)));
});

test("l'encadrement choisit le parcours ; celui qu'il ne suit pas n'affiche aucun avancement", () => {
  const sien = vue("C02", "Direction"),
    autre = vue("C02", "Direction", "Associate");
  assert.match(sien, /data-piste="Senior Associate" aria-pressed="true"/);
  assert.match(sien, /Votre avancement dans le parcours Senior Associate/);
  assert.match(autre, /data-piste="Associate" aria-pressed="true"/);
  assert.ok(comptes(autre).every((x) => /^\d+ éléments?$/.test(x)));
  assert.doesNotMatch(autre, /En retard|en retard"|class="rond"/);
});

test("la charge du mois s'écrit en toutes lettres et ne ressemble plus à un avancement", () => {
  const h = vue("C06", "Associate");
  assert.doesNotMatch(h, /class="bar/);
  assert.equal([...h.matchAll(/ h de travail (sur|pour) \d+ h disponibles/g)].length, 12);
});

test("grade sans parcours propre : seuls les éléments comptés dans sa fiche ont un état", () => {
  const c = S.team.find((t) => t.grade === "Implementation Associate"),
    L = stations(pisteDe(c), c),
    h = vue(c.id, "Implementation Associate");
  assert.match(h, /Votre fiche ne compte que les éléments du tronc commun/);
  assert.equal(L[2].a, 0);
  assert.match(L[2].compte, /^\d+ éléments?$/);
  assert.equal([...h.matchAll(/<span class="rond"/g)].length, metrics(c).assigned);
});
