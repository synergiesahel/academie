/**
 * Au quotidien · regroupement des actions
 * Bilan d'une liste d'actions, et répartition par projet, par personne et
 * croisée. Une action reportée ne compte pas : sa copie, dans une autre
 * semaine, la remplace. Module sans dépendance d'affichage, testé par
 * tests/projets.test.js.
 */
import { actionEnRetard } from "./retards.js";

/** Clé des actions qui n'ont pas encore de projet. */
export const SANS = "sans";
export const cleProjet = (a) => a.projet || SANS;
/** Actions qui comptent dans un bilan. */
export const comptees = (A) => A.filter((a) => a.statut !== "Reporté");
export const ouvertes = (A) => comptees(A).filter((a) => a.statut !== "Terminé");

/** { total, faites, ouvertes, enCours, bloquees, retard, part, personnes } d'une liste d'actions. */
export function bilan(A, t) {
  const L = comptees(A),
    n = (s) => L.filter((a) => a.statut === s).length,
    faites = n("Terminé");
  return {
    total: L.length,
    faites,
    ouvertes: L.length - faites,
    enCours: n("En cours"),
    bloquees: n("Bloqué"),
    retard: L.filter((a) => actionEnRetard(a, t)).length,
    part: L.length ? faites / L.length : null,
    personnes: [...new Set(L.map((a) => a.cid))],
  };
}

/** Map clé -> actions, dans l'ordre de première apparition. */
export function grouper(A, cle) {
  const G = new Map();
  for (const a of A) {
    const k = cle(a);
    if (!G.has(k)) G.set(k, []);
    G.get(k).push(a);
  }
  return G;
}

/** Les retards d'abord, puis par échéance ; les terminées à la fin. */
export const parUrgence = (t) => (x, y) => {
  const rang = (a) => (a.statut === "Terminé" ? 2 : actionEnRetard(a, t) ? 0 : 1),
    limite = (a) => a.echeance || a.week || "";
  return rang(x) - rang(y) || limite(x).localeCompare(limite(y));
};

/** Actions reçues de plusieurs lectures : une seule par identifiant, la première gagne. */
export const sansDoublon = (...listes) => [
  ...new Map(
    listes
      .flat()
      .reverse()
      .map((a) => [a.id, a]),
  ).values(),
];

const V = "aeiouyàâéèêëîïôûùœ",
  C = "bcdfghjklmnpqrstvwxzç",
  /* Après une voyelle suivie d'une consonne et d'une voyelle (ma-raîchère), ou entre deux consonnes doubles (program-me). */
  SYLLABE = new RegExp(
    `(?<=[${V}${C}]{2}[${V}])(?=(?:[${C}]|[bcdfgptv][rl]|[cp]h)[${V}])|(?<=[${V}]([${C}]))(?=\\1[${V}])`,
    "gi",
  );
/** Coupures possibles dans les mots de neuf lettres et plus, invisibles tant que la colonne est assez large. */
export const cesures = (nom) =>
  nom.replace(/\p{L}{9,}/gu, (m) => m.replace(SYLLABE, (x, d, i) => (i >= 3 && m.length - i >= 2 ? "\u00AD" : "")));
