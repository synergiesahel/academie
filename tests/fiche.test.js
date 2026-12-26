/* Tête de la fiche : un point par élément du parcours, un score qui ne dit rien de faux, quelle que soit la date de départ. */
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
const { stations } = await import("../src/modules/formation/stations.js");
const { ech, fr } = await import("../src/core/format.js");
const { annee, sansSuivi, teteFiche } = await import("../src/modules/performance/progression.js");
const { allMetrics } = await import("../src/modules/performance/service.js");

const DEPART = S.settings.start,
  points = (h) => [...h.matchAll(/<i class="(\w+)" title/g)].map((x) => x[1]),
  nombre = (L, e) => L.filter((x) => x === e).length,
  personne = (id) => S.team.find((t) => t.id === id);
/** Rejoue un contrôle avec une date de départ et une date de situation, puis remet les réglages. */
function avec({ start = DEPART, situation = "" }, faire) {
  const avant = [S.settings.start, S.settings.situation];
  Object.assign(S.settings, { start, situation });
  try {
    faire();
  } finally {
    [S.settings.start, S.settings.situation] = avant;
  }
}
const tete = (c) => {
  const r = allMetrics().find((x) => x.c.id === c.id);
  return teteFiche(c, r.m, r.feu);
};

test("pour chaque personne, autant de points que d'éléments prévus, pleins s'ils sont terminés", () => {
  for (const reglage of [{}, { start: "2027-01-01" }, { start: "2027-01-01", situation: "2027-04-15" }])
    avec(reglage, () => {
      for (const c of S.team) {
        const m = metrics(c),
          P = points(tete(c));
        assert.equal(P.length, m.assigned, c.id);
        assert.equal(nombre(P, "fait"), m.done, c.id);
        assert.equal(nombre(P, "retard"), m.late, c.id);
        assert.equal(annee(c).length, 12);
      }
    });
});

test("départ en janvier 2027 : pas de score avant la première échéance, une phrase avec sa date", () => {
  avec({ start: "2027-01-01", situation: "2026-12-26" }, () => {
    const h = tete(personne("C06"));
    assert.equal(ech(1), "2027-01-31");
    assert.match(h, /Pas encore de score/);
    assert.ok(h.includes(fr("2027-01-31")));
    assert.doesNotMatch(h, /sur 100/);
    assert.match(h, /aucune échéance passée/);
    assert.equal(annee(personne("C06"))[0].libelle, "janvier 2027");
  });
  avec({ start: "2027-01-01", situation: "2027-01-31" }, () => assert.match(tete(personne("C06")), /sur 100/));
});

test("avant le départ, aucun mois n'est en cours ni passé", () => {
  avec({ start: "2099-01-01" }, () => {
    const L = stations("Associate", personne("C06"));
    assert.ok(L.every((x) => !x.passe && x.etat !== "cours" && x.etat !== "retard"));
  });
});

test("une fiche sans donnée le dit, au lieu d'afficher un zéro", () => {
  const c = personne("C06"),
    avant = S.prog[c.id];
  for (const P of [undefined, {}, { [annee(c)[0].points[0].code]: { s: "À faire" } }]) {
    S.prog[c.id] = P;
    assert.ok(sansSuivi(c));
    const h = tete(c);
    assert.match(h, /Suivi à remplir/);
    assert.match(h, /sont arrivés à échéance/);
    assert.doesNotMatch(h, /sur 100|class="criteres"/);
    assert.equal(points(h).length, metrics(c).assigned);
    S.sel = c.id;
    assert.match(vFiche(), /<td>Score<\/td><td class="num">–<\/td>/);
  }
  S.prog[c.id] = avant;
  assert.ok(!sansSuivi(c));
});

test("le score affiché est celui du calcul, avec les pondérations des réglages", () => {
  for (const c of S.team) {
    const h = tete(c),
      m = metrics(c);
    assert.ok(h.includes(`<p class="v">${m.score}<small> sur 100</small></p>`), c.id);
    assert.match(
      h.replaceAll("&nbsp;", " "),
      /l'achèvement pour 40 %, la note des livrables pour 40 % et la ponctualité pour 20 %/,
    );
  }
});
