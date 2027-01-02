/**
 * Rapidité et mémoire : lots lus à la demande, annonces groupées, copies,
 * anticipation, fichiers gardés sur le disque.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { test } from "node:test";
import vm from "node:vm";

const crochet = `export async function load(url, ctx, suite) {
  if (url.endsWith("/src/core/supabase.js"))
    return { format: "module", shortCircuit: true, source: "export const sb = () => globalThis.__client;" };
  const r = await suite(url, ctx);
  if (url.startsWith("file:") && url.includes("/src/") && r.format === "module")
    return { ...r, source: "import.meta.env = { BASE_URL: '/', MODE: 'test' };" + String(r.source) };
  return r;
}`;
register("data:text/javascript," + encodeURIComponent(crochet));

/* Base simulée : applique les filtres employés par core/lots.js. */
const base = [
  { path: "team/C01", data: { nom: "Personne fictive" } },
  { path: "edites/A", data: { statut: "attente", html: "a" } },
  { path: "edites/B", data: { statut: "valide", html: "b" } },
  { path: "pieces/P", data: { html: "p" } },
].map((l) => ({ ...l, updated_at: "2026-12-01T00:00:00Z" }));
let lectures = [],
  panne = false;
globalThis.__client = {
  schema: () => ({
    from: () => ({
      select: () => {
        let L = base;
        const col = (l) => l.path.split("/")[0],
          r = {
            eq: (c, v) => ((L = L.filter((l) => (c === "col" ? col(l) : l.data.statut) === v)), lectures.push(v), r),
            not: (c, op, v) => ((L = L.filter((l) => !v.slice(1, -1).split(",").includes(col(l)))), r),
            order: () => r,
            range: async (de, a) =>
              panne ? { data: null, error: { message: "coupure" } } : { data: L.slice(de, a + 1), error: null },
          };
        return r;
      },
    }),
  }),
};

const { D, clone, fire, markReady, recevoir, use } = await import("../src/core/store.js");
const { chargerLot, lireTout, lotPret, suivie, viderLot } = await import("../src/core/lots.js");
const { groupOf } = await import("../src/config/navigation.js");
const souffle = () => new Promise((r) => setTimeout(r, 10));

test("copie : même résultat que le passage par JSON, sans partager les objets", () => {
  const v = { a: 1, n: null, u: undefined, i: Infinity, d: new Date(0), t: [1, undefined, { x: "é" }], o: { f() {} } };
  assert.deepEqual(clone(v), JSON.parse(JSON.stringify(v)));
  assert.notEqual(clone(v).t[2], v.t[2]);
  assert.equal(clone(undefined), undefined);
});

test("ouverture : seuls les documents en attente sont lus parmi les documents édités", async () => {
  const L = await lireTout();
  assert.deepEqual(L.map((l) => l.path).sort(), ["edites/A", "team/C01"]);
  L.forEach(recevoir);
  assert.equal(lotPret(["edites"]), false);
});

test("temps réel : une ligne d'un lot non ouvert n'entre pas en mémoire, sauf en attente", () => {
  assert.equal(suivie("team/C02", {}), true);
  assert.equal(suivie("edites/Z", { statut: "valide" }), false);
  assert.equal(suivie("edites/Z", { statut: "attente" }), true);
  assert.equal(suivie("edites/A", { statut: "valide" }), true, "déjà en mémoire : la mise à jour compte");
  assert.equal(suivie("pieces/Z", {}), false);
});

test("lot : lu une seule fois, réessayé après une panne, abandonné si le droit est retiré", async () => {
  lectures = [];
  await Promise.all([chargerLot(["edites"]), chargerLot(["edites"])]);
  assert.deepEqual(lectures, ["edites"]);
  assert.equal(lotPret(["edites"]), true);
  assert.equal(D["edites/B"].html, "b");
  viderLot("edites");
  assert.equal(lotPret(["edites"]), false);
  assert.equal("edites/B" in D, false);
  const enCours = chargerLot(["edites"]);
  viderLot("edites");
  await enCours;
  assert.equal("edites/B" in D, false, "vidé pendant la lecture : rien n'est gardé");
  assert.equal(lotPret(["edites"]), false);
});

test("lot : une panne laisse un nouvel essai possible", { timeout: 20000 }, async () => {
  panne = true;
  await assert.rejects(chargerLot(["pieces"]));
  panne = false;
  await chargerLot(["pieces"]);
  assert.equal(lotPret(["pieces"]), true);
});

test("annonces : dix changements d'une collection ne donnent qu'une relecture", async () => {
  markReady();
  const db = await use("db");
  let n = 0,
    vus = 0;
  db.collection("actions").onSnapshot((s) => {
    n++;
    vus = s.docs.length;
  });
  await souffle();
  assert.equal(n, 1);
  for (let i = 0; i < 10; i++) {
    recevoir({ path: "actions/" + i, data: { i } });
    fire("actions/" + i);
  }
  await souffle();
  assert.equal(n, 2);
  assert.equal(vus, 10);
});

test("rubriques : celles qui lisent un lot le déclarent", () => {
  for (const v of ["registre", "signature", "attestations", "paie", "contrats", "recrutement"])
    assert.deepEqual(groupOf(v).lot, ["edites", "modeles"], v);
  assert.ok(groupOf("achats").lot.includes("pieces"));
  assert.equal(groupOf("accueil").lot, undefined);
});

test("anticipation : l'espace habituel, permis, autre que celui qui est ouvert", async () => {
  globalThis.document ??= { addEventListener() {} };
  const { habituelles, reseauCompte } = await import("../src/core/anticipation.js");
  const h = {
    comptabilite: { n: 9, v: "achats" },
    quotidien: { n: 5, v: "actions" },
    formation: { n: 2, v: "parcours" },
  };
  assert.deepEqual(
    habituelles(h, "", () => true),
    ["achats"],
  );
  assert.deepEqual(
    habituelles(h, "comptabilite", () => true),
    ["actions"],
  );
  assert.deepEqual(
    habituelles(h, "", (v) => v !== "achats"),
    ["actions"],
  );
  assert.equal(reseauCompte({ saveData: true }), true);
  assert.equal(reseauCompte({ effectiveType: "slow-2g" }), true);
  assert.equal(reseauCompte({ effectiveType: "4g" }), false);
  assert.equal(reseauCompte(null), false);
});

/* ---------- Fichiers gardés sur le disque ---------- */
function travailleur(reseau) {
  const E = {},
    boites = new Map();
  const cle = (r) => new URL(typeof r === "string" ? r : r.url, "https://exemple.org").pathname;
  const boite = (n) => {
    if (!boites.has(n)) boites.set(n, new Map());
    const m = boites.get(n);
    return {
      match: async (r) => (m.get(cle(r)) || { clone() {} }).clone(),
      put: async (r, v) => void m.set(cle(r), v),
    };
  };
  const source = readFileSync(new URL("../scripts/sw-modele.js", import.meta.url), "utf8")
    .replace("__VERSION__", "v2")
    .replace("__BASE__", "/")
    .replace("__FICHIERS__", '["/assets/a-1.js","/assets/b-1.css"]')
    .replace("ATTENTE = 1500", "ATTENTE = 20");
  vm.runInNewContext(source, {
    self: {
      addEventListener: (n, f) => (E[n] = f),
      skipWaiting() {},
      clients: { claim: async () => {} },
      location: { origin: "https://exemple.org" },
    },
    caches: {
      open: async (n) => boite(n),
      keys: async () => [...boites.keys()],
      delete: async (n) => boites.delete(n),
      match: async (r) => {
        for (const n of boites.keys()) {
          const x = await boite(n).match(r);
          if (x) return x;
        }
      },
    },
    fetch: (r) => reseau(cle(r)),
    URL,
    Promise,
    setTimeout,
  });
  const attendre = async (n, e = {}) => {
    let p;
    E[n]({ ...e, waitUntil: (x) => (p = x) });
    await p;
  };
  const demander = (chemin, mode = "no-cors", method = "GET") => {
    let p = null;
    const url = chemin.startsWith("https:") ? chemin : "https://exemple.org" + chemin;
    E.fetch({ request: { url, mode, method }, respondWith: (x) => (p = x) });
    return p;
  };
  return { attendre, demander, boites, boite };
}
const PAGE = '<script src="/assets/a-1.js"></script><link href="/assets/b-1.css">';

test("disque : un fichier déjà gardé ne repasse pas par le réseau, la base n'est jamais interceptée", async () => {
  const vus = [];
  const t = travailleur(async (f) => (vus.push(f), new Response(f === "/" ? PAGE : f)));
  await t.attendre("message", { data: "precharger" });
  assert.deepEqual(vus, ["/assets/a-1.js", "/assets/b-1.css", "/"]);
  assert.equal(await (await t.demander("/assets/a-1.js")).text(), "/assets/a-1.js");
  assert.equal(vus.length, 3);
  assert.equal(t.demander("https://base.exemple.com/rest/v1/docs"), null);
  assert.equal(t.demander("/sw.js"), null);
  assert.equal(t.demander("/assets/a-1.js", "no-cors", "POST"), null);
});

test("disque : la copie de la page ne sert que si le réseau tarde et que sa version est complète", async () => {
  let lent = false,
    page = PAGE;
  const reseau = async (f) => {
    if (lent) await new Promise((r) => setTimeout(r, 120));
    return new Response(f === "/" ? page : "réseau " + f);
  };
  const t = travailleur(reseau);
  lent = true;
  assert.equal(await (await t.demander("/actions", "navigate")).text(), "réseau /actions", "sans copie, on attend");
  lent = false;
  await t.attendre("message", { data: "precharger" });
  assert.equal(await (await t.demander("/actions", "navigate")).text(), "réseau /actions", "le réseau passe d'abord");
  lent = true;
  assert.equal(await (await t.demander("/actions", "navigate")).text(), PAGE);
  /* Page déjà remplacée par la version suivante : elle n'est pas gardée. */
  lent = false;
  page = '<script src="/assets/a-2.js"></script>';
  const u = travailleur(reseau);
  await u.attendre("message", { data: "precharger" });
  assert.equal(await u.boite("academie|/|v2").match("/"), undefined);
});

test("disque : seule la version précédente reste, les autres adresses ne sont pas touchées", async () => {
  const t = travailleur(async () => new Response(""));
  ["academie|/|v0", "academie|/|v1", "academie|/recette/|v9", "autre"].forEach(t.boite);
  await t.attendre("activate");
  assert.deepEqual([...t.boites.keys()], ["academie|/|v1", "academie|/recette/|v9", "autre"]);
});
