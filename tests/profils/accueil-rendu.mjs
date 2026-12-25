/**
 * Écrit sur la sortie le HTML de l'accueil d'un rôle, sans navigateur : vrai
 * démarrage (core/app.js) sur les données fictives, client Supabase et routeur
 * remplacés comme dans tests/connexion.test.js. Un processus par rôle, car
 * l'état S est unique. Usage : node tests/profils/accueil-rendu.mjs "Gérante"
 */
import { register } from "node:module";
import { clientSimule } from "./client-simule.mjs";
import { jeuFictif } from "./donnees-fictives.mjs";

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
  const r = await suite(url, ctx);
  if (url.startsWith("file:") && url.includes("/src/") && r.format === "module")
    return { ...r, source: "import.meta.env = { BASE_URL: '/', MODE: 'test' }; import.meta.glob = () => ({});" + String(r.source) };
  return r;
}`;
register("data:text/javascript," + encodeURIComponent(crochet));
globalThis.location = { pathname: "/", hash: "", search: "", origin: "http://localhost" };
globalThis.history = { replaceState() {} };
globalThis.__fauxClient = clientSimule();

const { D, session, markReady } = await import("../../src/core/store.js");
const { init } = await import("../../src/core/app.js");
const { S } = await import("../../src/core/state.js");
const { viewAllowed } = await import("../../src/core/permissions.js");
const role = process.argv[2],
  jeu = jeuFictif(role);
for (const d of jeu.docs) D[d.path] = d.data;
session.ME = { id: jeu.uid, email: jeu.email };
session.ROLE = role;
session.NOM = "Personne fictive";
init();
markReady();
await new Promise((r) => setTimeout(r, 80));
const { rendrePilotage } = await import("../../src/modules/accueil/pilotage.js");
const { haut, echeances, priorites } = rendrePilotage(viewAllowed);
process.stdout.write(JSON.stringify({ equipe: S.team.length, haut, echeances, priorites }), () => process.exit(0));
