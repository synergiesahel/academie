/* Ouverture de l'Académie : aucune demande de connexion pour une personne déjà inscrite.
 *
 * Le test fait tourner le vrai démarrage (core/app.js init, core/store.js) dans Node.
 * Les variables de Vite (import.meta.env) sont fournies par le crochet de chargement.
 * Seuls deux modules sont remplacés : le client Supabase (faux client qui note les
 * écritures) et le rendu (router.js, qui a besoin d'une page). L'état de départ est
 * celui que laisse la fonction rattacher() à chaque ouverture : la fiche d'accès est
 * reliée, l'annuaire contient la personne et sa demande de connexion a été effacée.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

const crochet = `
const remplace = {
  "/src/core/supabase.js": "export const SB_URL = ''; export const SB_KEY = ''; export const FN = ''; export const HERE = '/';" +
    "export const sb = () => globalThis.__fauxClient; export const createSupabase = async () => globalThis.__fauxClient;",
  "/src/core/router.js": "export const render = () => {}; export const rerender = () => {}; export const enterFx = () => {};",
};
export async function resolve(spec, ctx, suite) {
  const r = await suite(spec, ctx);
  for (const [fin, source] of Object.entries(remplace))
    if (r.url.endsWith(fin)) return { url: "data:text/javascript," + encodeURIComponent(source), shortCircuit: true };
  return r;
}
export async function load(url, ctx, suite) {
  const r = await suite(url, ctx);
  if (url.startsWith("file:") && url.includes("/src/") && r.format === "module")
    return { ...r, source: "import.meta.env = { BASE_URL: '/', MODE: 'test' };" + String(r.source) };
  return r;
}`;
register("data:text/javascript," + encodeURIComponent(crochet));

globalThis.location = { pathname: "/", hash: "", search: "", origin: "http://localhost" };
globalThis.history = { replaceState() {} };

const ecrits = [];
globalThis.__fauxClient = {
  schema: () => ({
    from: () => ({
      upsert: async (ligne) => {
        ecrits.push(ligne.path);
        return { error: null };
      },
    }),
  }),
};

const { D, session, markReady } = await import("../src/core/store.js");
const { S } = await import("../src/core/state.js");
const { init } = await import("../src/core/app.js");
const { announce } = await import("../src/core/data.js");

const attendre = () => new Promise((r) => setTimeout(r, 30));
const UID = "00000000-0000-4000-8000-000000000005";

test("ouvrir l'Académie déjà inscrit ne crée aucune demande de connexion", async () => {
  D["acces/a5"] = { email: "associate@exemple.org", nom: "Personne fictive", role: "Associate", cid: "C05", uid: UID };
  D["annuaire/main"] = { map: { [UID]: { cid: "C05", role: "Associate", actif: true } } };
  D["team/C05"] = { id: "C05", nom: "Personne fictive" };
  session.ME = { id: UID, email: "associate@exemple.org" };
  session.ROLE = "Associate";
  session.NOM = "Personne fictive";

  init();
  markReady();
  await attendre();

  assert.deepEqual(
    ecrits.filter((p) => p.startsWith("demandes/")),
    [],
    "aucune demande de connexion écrite pour une personne inscrite",
  );
  assert.ok(!("demandes/" + UID in D), "pas de demande dans la base simulée");
  assert.deepEqual(
    ecrits.filter((p) => p.startsWith("suivi/")),
    ["suivi/" + UID],
    "la dernière visite du consultant est notée une fois",
  );
  assert.ok(S.annuLu, "l'annuaire a été reçu");
});

test("une personne absente de l'annuaire laisse toujours sa demande", async () => {
  const autre = "00000000-0000-4000-8000-000000000009";
  ecrits.length = 0;
  S.announced = false;
  session.ME = { id: autre, email: "nouvelle@exemple.org" };
  session.NOM = "Nouvelle personne";

  await announce();
  await attendre();

  assert.deepEqual(ecrits, ["demandes/" + autre]);
  assert.equal(D["demandes/" + autre].email, "nouvelle@exemple.org");
});

test("avant l'arrivée de l'annuaire, l'annonce attend sans rien écrire", async () => {
  ecrits.length = 0;
  S.announced = false;
  S.annuLu = false;
  S.annu = {};
  session.ME = { id: UID, email: "associate@exemple.org" };

  await announce();

  assert.deepEqual(ecrits, []);
  assert.equal(S.announced, false, "l'annonce reste à faire quand l'annuaire arrivera");
});
