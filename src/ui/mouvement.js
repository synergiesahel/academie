/**
 * Interface · mouvement
 * Un mouvement ne part qu'à l'arrivée sur une page : première ouverture, clic
 * de navigation, Précédent ou Suivant. render() réécrit aussi #main à chaque
 * donnée reçue, à chaque recherche et à chaque filtre : ces rendus-là ne
 * relancent rien. Si une donnée arrive pendant le mouvement, il reprend là où
 * il en était (--ecoule, un délai d'animation négatif) au lieu de sauter.
 */

/** Durée du déplacement d'un point, en ms. Même valeur que --duree-point (styles/tokens.css). */
export const DUREE_POINT = 400;

let demandee = true, // la première ouverture est une arrivée
  debut = -Infinity,
  fin = null;

/** À appeler quand la personne change de page. Reste valable pendant le chargement du module. */
export function annoncerArrivee() {
  demandee = true;
}

/** À appeler une fois #main réécrit : pose .arrivee le temps du mouvement, puis l'enlève. */
export function marquerArrivee(main, maintenant = performance.now()) {
  if (demandee) {
    demandee = false;
    debut = maintenant;
  }
  const ecoule = maintenant - debut,
    enCours = ecoule < DUREE_POINT;
  clearTimeout(fin);
  main.classList.toggle("arrivee", enCours);
  if (!enCours) return;
  main.style.setProperty("--ecoule", `${-Math.round(ecoule)}ms`);
  fin = setTimeout(() => main.classList.remove("arrivee"), DUREE_POINT - ecoule + 50);
}
