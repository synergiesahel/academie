/* Boutons, liens d'action et entrées du menu : deux mots au plus, sauf exceptions listées. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const racine = new URL("../src/", import.meta.url);
const lire = (f) => readFileSync(new URL(f, racine), "utf8");
const nav = lire("config/navigation.js");
/** Libellés du menu (VIEWS et PERSO), lus dans le fichier comme le fait navigation.test.js. */
const menu = [...nav.slice(0, nav.indexOf("/* ---------- Adresses")).matchAll(/\["(\w+)",\s*"([^"]+)"\]/g)].map(
  (m) => m[2],
);
function fichiers(dossier) {
  return readdirSync(new URL(dossier, racine), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fichiers(dossier + e.name + "/") : e.name.endsWith(".js") ? [dossier + e.name] : [],
  );
}

/**
 * Libellés de plus de deux mots gardés volontairement (raison dans la PR) :
 * action à conséquence ou nom figé qu'un mot seul rendrait ambigu.
 */
const EXCEPTIONS = new Set([
  "Valider et signer",
  "Valider les montants",
  "Clore et signer",
  "Tableau de bord",
  "Formations en ligne",
  "Fins de contrat",
  "Fiches de poste",
]);

/** Un mot = un groupe séparé par une espace ; « l'offre » compte pour un, un nombre ou un symbole ne compte pas. */
const mots = (l) =>
  l
    .replace(/\$\{[^}]*\}/g, " ")
    .replace(/\(\s*\)/g, " ")
    .split(/\s+/)
    .filter((m) => /\p{L}/u.test(m)).length;

/**
 * Libellés écrits en dur dans les boutons et les liens d'action (<a> ou class="btn").
 * Un libellé tiré des données (titre de ressource, de section, saisie) n'est pas vérifié :
 * seules les chaînes écrites dans le code le sont, y compris dans une condition.
 */
function libelles(src) {
  const L = [];
  for (const m of src.matchAll(/<(button|a)\b([^>]*)>([^<]*)<\/\1>/g)) {
    const texte = m[3].trim();
    if (!texte || /esc\(|\.t\b|\.title|\.label|\$\{l\}|\$\{p\./.test(texte)) continue;
    if (/^\$\{[^}]*\}$/.test(texte) || texte.startsWith("${")) {
      for (const q of texte.matchAll(/"([^"]+)"/g)) if (/\p{L}/u.test(q[1]) && /\s|^[A-ZÀ-Ý]/u.test(q[1])) L.push(q[1]);
      continue;
    }
    L.push(texte.replace(/\$\{navBadge\([^)]*\)\}/g, ""));
  }
  return L;
}

test("chaque bouton et lien d'action a deux mots au plus, sauf exception listée", () => {
  const trop = [];
  for (const f of [...fichiers("modules/"), ...fichiers("ui/"), ...fichiers("auth/"), ...fichiers("core/")])
    for (const l of libelles(lire(f))) if (mots(l) > 2 && !EXCEPTIONS.has(l)) trop.push(`${f} : ${l}`);
  assert.deepEqual(trop, []);
});

test("chaque entrée du menu a deux mots au plus, sauf exception listée", () => {
  const trop = menu.filter((l) => mots(l) > 2 && !EXCEPTIONS.has(l));
  assert.deepEqual(trop, []);
});

test("chaque exception est encore utilisée", () => {
  const tout = [
    ...[...fichiers("modules/"), ...fichiers("ui/"), ...fichiers("auth/"), ...fichiers("core/")].flatMap((f) =>
      libelles(lire(f)),
    ),
    ...menu,
  ];
  for (const e of EXCEPTIONS) assert.ok(tout.includes(e), e);
});
