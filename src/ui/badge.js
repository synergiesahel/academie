/**
 * Interface · badge
 * Pastille colorée : le feu est écrit en clair (« à surveiller »), pas par sa couleur.
 */
const SENS = { Vert: "bon", Orange: "à surveiller", Rouge: "alerte" };
export const pill = (f, texte = SENS[f] || f) =>
  f ? `<span class="pill ${f}">${texte}</span>` : `<span class="muted">–</span>`;
/** Point de couleur placé devant une légende ; le sens est lu par les lecteurs d'écran et en infobulle. */
export const point = (f) =>
  SENS[f]
    ? `<span class="point ${f}" role="img" title="${SENS[f]}" aria-label="${SENS[f]}"></span>`
    : f
      ? pill(f) + " "
      : "";
