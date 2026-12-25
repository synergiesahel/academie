/**
 * Génère src/modules/formation/data/plan-index.json, l'extrait du catalogue
 * dont le noyau a besoin au démarrage (plan de 67 étapes, intitulés, pistes).
 * Le catalogue complet (101 formations, 29 modules) reste dans le module
 * Formation, chargé à la demande.
 *
 * Usage : node scripts/generer-index-plan.mjs          (écrit le fichier)
 *         node scripts/generer-index-plan.mjs --check  (échoue s'il est périmé)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../src/modules/formation/data/", import.meta.url));
const lire = (f) => JSON.parse(readFileSync(dir + f, "utf8"));

const plan = lire("plan.json");
const catalogue = lire("catalogue.json");
const toolkits = lire("toolkits.json");

const numeros = new Set(plan.map((e) => e.n).filter((n) => n != null));
const index = {
  plan,
  cat: catalogue.filter((c) => numeros.has(c.n)).map((c) => ({ n: c.n, t: c.t, h: c.h, u: c.u })),
  mods: Object.fromEntries(
    Object.entries(toolkits).map(([code, m]) => [code, { code: m.code, t: m.t, track: m.track, outils: m.outils }]),
  ),
};

const contenu = JSON.stringify(index, null, 1) + "\n";
const cible = dir + "plan-index.json";
if (process.argv.includes("--check")) {
  let actuel = "";
  try {
    actuel = readFileSync(cible, "utf8");
  } catch {
    /* fichier absent */
  }
  if (actuel !== contenu) {
    console.error("plan-index.json est périmé : lancez npm run data:plan");
    process.exit(1);
  }
  console.log("plan-index.json à jour");
} else {
  writeFileSync(cible, contenu);
  console.log("plan-index.json écrit");
}
