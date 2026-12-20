/**
 * Interface · en-tête de page
 * Titre et groupe de la rubrique, illustration ou citation du jour, message
 * d'accès refusé.
 */
import { VIEWS } from "../config/navigation.js";
import { homeView, meCid, teamView } from "../core/permissions.js";
import { S } from "../core/state.js";
import { motion } from "./assets.js";
import { persoItems } from "./nav.js";

const QUOTES = ["c1-mandela", "c2-hampate-ba", "c3-ki-zerbo", "c4-seneque", "c5-ensemble", "c6-corde"];
const AMB_ST = {
  "3-arbre": "height:200px;object-fit:contain;background:#F3F1EC",
  "1-aube": "height:180px;object-position:50% 85%;background:#132230",
  "4-tissage": "height:120px",
  "5-lignes": "height:120px;background:#132230",
};
const AMB = {
  parcours: "3-arbre",
  toolkits: "3-arbre",
  outils: "3-arbre",
  catalogue: "3-arbre",
  programmes: "3-arbre",
  reglement: "4-tissage",
  guide: "1-aube",
  evaluation: "5-lignes",
};
function quoteOfDay() {
  const d = new Date(),
    n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  return QUOTES[n % QUOTES.length];
}
export function ambiance() {
  const home = S.view === homeView() && (S.view !== "fiche" || S.sel === meCid());
  if (home) {
    const q = quoteOfDay();
    return `<picture class="amb-q"><source media="(max-width:700px)" srcset="${motion(q + "-mobile")}"><img src="${motion(q)}" alt="" loading="lazy" decoding="async"></picture>`;
  }
  const a = AMB[S.view];
  return a
    ? `<img class="amb" src="${motion(a)}" style="${AMB_ST[a] || ""}" alt="" loading="lazy" decoding="async">`
    : "";
}
/** `sansIllustration` : la page place elle-même l'illustration (ambiance), comme l'accueil. */
export function head(t, sub, right = "", sansIllustration = false) {
  const g =
    !teamView("tableau") && (persoItems().some(([k]) => k === S.view) || S.view === "fiche")
      ? "Mon espace"
      : (VIEWS.find(([, it]) => it.some(([k]) => k === S.view)) || ["Académie"])[0];
  return (
    `<div class="top"><div><p class="eyebrow">${g}</p><h1>${t}</h1></div>${right}</div>` +
    (sansIllustration ? "" : ambiance())
  );
}
export function rhOnly(t) {
  return head(t, "") + `<div class="panel empty">Accès non autorisé pour votre profil.</div>`;
}
