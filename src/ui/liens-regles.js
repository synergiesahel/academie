/**
 * Interface · confidentialité et conditions
 * Lien vers la page publique confidentialite.html, lisible sans connexion. Elle s'ouvre
 * dans un autre onglet pour ne pas perdre une saisie en cours.
 */
const BASE = (import.meta.env && import.meta.env.BASE_URL) || "/";

export const lienRegles = () =>
  `<a href="${BASE}confidentialite.html" target="_blank" rel="noopener">Confidentialité</a>`;
