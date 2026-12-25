/**
 * Interface · en-tête de page
 * Titre et espace de la rubrique, photo de terrain propre à l'espace, message
 * d'accès refusé.
 */
import { pathOf } from "../config/navigation.js";
import { espaceCourant } from "./nav.js";
import { photoAccueil, photoEspace } from "./photos.js";

/** Bandeau de titre. `accueil` : bandeau haut, photo du jour. `right` : commandes de la page. */
export function head(t, sub, right = "", accueil = false, precision = "") {
  const e = espaceCourant(),
    g = e ? e.g : "Académie";
  return `<div class="top${accueil ? " top-accueil" : ""}"><div>${g === t || accueil ? "" : `<p class="eyebrow">${g}</p>`}<h1>${t}</h1>${precision ? `<p class="precision">${precision}</p>` : ""}</div>${right}${accueil ? photoAccueil() : photoEspace(g)}</div>`;
}
/** Adresse qui ne correspond à aucune rubrique. */
export function pageIntrouvable() {
  return (
    head("Page introuvable") +
    `<div class="panel"><p style="margin-top:0">Cette adresse ne correspond à aucune rubrique de l'Académie. Elle a pu changer, ou être mal recopiée.</p><p style="margin-bottom:0"><a href="${pathOf("accueil")}" data-go="accueil">Ouvrir l'accueil</a></p></div>`
  );
}
export function rhOnly(t) {
  return head(t, "") + `<div class="panel empty">Accès non autorisé pour votre profil.</div>`;
}
