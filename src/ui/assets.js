/**
 * Interface · adresses des illustrations
 * Les animations SVG de src/assets/motions sont publiées avec une empreinte
 * dans leur nom (mise en cache longue) ; motion("3-arbre") renvoie l'adresse
 * publiée. Les adresses sont absolues, donc valables sur toutes les rubriques.
 */
const FICHIERS = import.meta.glob("../assets/motions/*.svg", { eager: true, query: "?url", import: "default" });
const PAR_NOM = Object.fromEntries(
  Object.entries(FICHIERS).map(([chemin, url]) => [chemin.replace(/^.*\/(.*)\.svg$/, "$1"), url]),
);

export function motion(nom) {
  return PAR_NOM[nom] || "";
}
