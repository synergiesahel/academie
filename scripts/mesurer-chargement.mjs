/**
 * Poids chargé à l'ouverture, d'après la construction (dist/.vite/manifest.json).
 * Ensemble mesuré : index.html, point d'entrée et ses imports statiques, feuille
 * de styles, supabase-js (chargé dès l'écran de connexion) et le module de la
 * page d'accueil (« Au quotidien »). Les polices et illustrations, chargées à la
 * demande par le navigateur, sont comptées à part.
 *
 * Usage : npm run build && npm run mesure
 */
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const dist = new URL("../dist/", import.meta.url);
const manifeste = JSON.parse(readFileSync(new URL(".vite/manifest.json", dist), "utf8"));
const fichiers = new Set(["index.html"]);
const ajouter = (cle) => {
  const e = manifeste[cle];
  if (!e || fichiers.has(e.file)) return;
  fichiers.add(e.file);
  (e.css || []).forEach((c) => fichiers.add(c));
  (e.imports || []).forEach(ajouter);
};
ajouter("src/main.js");
const supabase = Object.keys(manifeste).find((k) => k.includes("@supabase/supabase-js"));
if (supabase) ajouter(supabase);
ajouter("src/modules/quotidien/index.js");

let brut = 0,
  gz = 0;
const lignes = [...fichiers].map((f) => {
  const b = readFileSync(new URL(f, dist));
  const z = gzipSync(b, { level: 9 }).length;
  brut += b.length;
  gz += z;
  return [f, b.length, z];
});
const ko = (n) => (n / 1024).toFixed(1).replace(".", ",") + " Ko";
for (const [f, b, z] of lignes.sort((a, c) => c[1] - a[1]))
  console.log(`${f.padEnd(48)} ${ko(b).padStart(10)} ${ko(z).padStart(10)}`);
console.log(
  `${"Total à l'ouverture (HTML, JS, CSS)".padEnd(48)} ${ko(brut).padStart(10)} ${ko(gz).padStart(10)} compressé`,
);
const cible = 300 * 1024;
console.log(
  gz <= cible ? "Cible respectée : moins de 300 Ko transférés." : "Cible dépassée : plus de 300 Ko transférés.",
);
