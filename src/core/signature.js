/**
 * Noyau · signature et cachet
 * Image chargée depuis le document secure/signature, lisible par les
 * éditeurs seulement ; utilisée par les documents signés et la page Accès.
 */
export let SIGIMG = null; /* chargée depuis secure/signature, lisible par les éditeurs seulement */

/** Met à jour l'image (abonnement au document secure/signature). */
export function setSigImg(v) {
  SIGIMG = v;
}
