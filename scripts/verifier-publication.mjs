/**
 * Contrôle du dossier dist avant toute publication (production ou recette).
 * Vérifie que la page construite contient ce qu'il faut et rien de plus :
 *  - index.html et 404.html identiques (adresses de rubrique ouvertes directement) ;
 *  - icône, image de partage et page de confidentialité présentes ;
 *  - chemins des fichiers conformes à la base attendue (« / » ou « /academie-recette/ ») ;
 *  - adresse Supabase identique à celle du fichier .env du mode ;
 *  - CNAME présent en production seulement (en recette, il réclamerait le domaine
 *    academie.synergiesahel.org pour le dépôt de recette) ;
 *  - aucun fichier source, d'audit, de sauvegarde, de variables ni de clé secrète.
 *
 * Usage : npm run build && node scripts/verifier-publication.mjs
 *         npm run build:test && node scripts/verifier-publication.mjs --recette
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const recette = process.argv.includes("--recette");
const racine = new URL("..", import.meta.url).pathname;
const dist = join(racine, "dist");
const env = Object.fromEntries(
  readFileSync(join(racine, recette ? ".env.test" : ".env"), "utf8")
    .split("\n")
    .filter((l) => /^VITE_\w+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const base = env.VITE_BASE || "/";
const erreurs = [];
const ko = (m) => erreurs.push(m);

if (!existsSync(dist)) {
  console.error("dist absent : lancer la construction d'abord.");
  process.exit(1);
}
const fichiers = [];
(function parcourir(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) parcourir(p);
    else fichiers.push(relative(dist, p));
  }
})(dist);

const index = existsSync(join(dist, "index.html")) ? readFileSync(join(dist, "index.html"), "utf8") : "";
if (!index) ko("index.html absent");
const page404 = existsSync(join(dist, "404.html")) ? readFileSync(join(dist, "404.html"), "utf8") : "";
if (index && page404 !== index) ko("404.html absent ou différent de index.html");

const refs = [...index.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((u) => !/^(https?:|data:|#)/.test(u));
if (!refs.length) ko("index.html ne charge aucun fichier");
for (const u of refs)
  if (u !== base && !(u.startsWith(base) && fichiers.includes(u.slice(base.length))))
    ko(`fichier absent ou hors de ${base} : ${u}`);
for (const f of ["favicon.ico", "partage.jpg", "confidentialite.html"]) if (!fichiers.includes(f)) ko(`${f} absent`);

const cname = fichiers.includes("CNAME") ? readFileSync(join(dist, "CNAME"), "utf8").trim() : null;
if (recette && cname !== null) ko("CNAME présent dans la recette");
if (!recette && cname !== "academie.synergiesahel.org") ko(`CNAME attendu academie.synergiesahel.org, trouvé ${cname}`);
if (!fichiers.includes("robots.txt")) ko("robots.txt absent");

const interdits = [
  /^AUDIT/i,
  /^backup\//,
  /^src\//,
  /^supabase\//,
  /^docs\//,
  /^\.env/,
  /\.(md|sql|zip|jsonl|map)$/i,
  /^package/,
];
for (const f of fichiers) if (interdits.some((m) => m.test(f))) ko(`fichier qui ne doit pas être publié : ${f}`);

const textes = fichiers
  .filter((f) => /\.(js|css|html|json|txt)$/.test(f))
  .map((f) => readFileSync(join(dist, f), "utf8"));
const tout = textes.join("\n");
if (!env.VITE_SUPABASE_URL || !tout.includes(env.VITE_SUPABASE_URL)) ko("adresse Supabase du mode absente de la page");
/* Motifs construits par morceaux : le test des secrets refuse leur forme littérale dans le dépôt. */
const motifsSecrets = [
  ["sb_", "secret_[A-Za-z0-9_-]{16}"],
  ["xkey", "sib-[0-9a-f]{16}"],
  ["xsmtp", "sib-[0-9a-f]{16}"],
  ["service_", 'role"?\\s*[:=]\\s*"?eyJ'],
].map((p) => new RegExp(p.join("")));
for (const m of motifsSecrets) if (m.test(tout)) ko(`motif de clé secrète trouvé : ${m}`);
const autreBase = recette ? '"/assets/' : "/academie-recette/";
if (index.includes(autreBase)) ko(`index.html contient ${autreBase}`);

if (erreurs.length) {
  console.error(`Publication refusée (${recette ? "recette" : "production"}) :\n- ` + erreurs.join("\n- "));
  process.exit(1);
}
console.log(
  `Contrôle de publication ${recette ? "recette" : "production"} : ${fichiers.length} fichiers, base ${base}, aucun écart.`,
);
