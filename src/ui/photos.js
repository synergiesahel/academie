/**
 * Interface · photos
 * Photos de terrain reprises de www.synergiesahel.org (dépôt synergiesahel/site,
 * assets/photos), recadrées et allégées en WebP. Une par espace du menu ; l'accueil
 * en change chaque jour. Le navigateur ne télécharge que celle de la page ouverte.
 */
const FICHIERS = import.meta.glob("../assets/photos/*.webp", { eager: true, query: "?url", import: "default" });
const url = (nom) => FICHIERS[`../assets/photos/${nom}.webp`] || "";

/* Espace : [fichier, largeur, hauteur, texte de remplacement] */
const ESPACES = {
  "Mon espace": ["mon-espace-800", 800, 400, "Un éleveur debout dans son enclos, entouré de chèvres et de moutons"],
  Pilotage: ["pilotage-800", 800, 400, "Des coachs de dos, face à une table de participants"],
  Équipe: [
    "equipe-800",
    800,
    400,
    "Une centaine de bénéficiaires et d'encadrants, beaucoup en gilet orange ou jaune, posent en groupe",
  ],
  Contrats: [
    "contrats-800",
    800,
    400,
    "Des femmes et des hommes en tenue de ville et traditionnelle posent dans une salle",
  ],
  "Documents et paie": ["documents-800", 800, 400, "Une main tient un rhizome fraîchement déterré"],
  Comptabilité: [
    "comptabilite-800",
    800,
    400,
    "Des enquêteurs autour d'une balance posée sur un étal, sous un marché couvert",
  ],
  Formation: ["formation-800", 800, 400, "Un formateur debout dans une salle de classe, devant des participants assis"],
  Réglages: ["reglages-800", 800, 400, "Un formateur dans une salle de réunion, à côté d'un écran"],
  Aide: ["aide-800", 800, 360, "Un formateur écrit au tableau devant des participants"],
};
/* Fichier, largeur, cadrage, légende */
const ACCUEIL = [
  ["accueil-1", 960, "50% 60%", "Travail en groupe pendant une session de formation."],
  ["accueil-2", 960, "50% 40%", "Visite de Darna Food, entreprise agroalimentaire accompagnée à N'Djaména."],
  ["accueil-3", 750, "50% 60%", "Coaching de proximité : le conseiller relève les pratiques sur la parcelle."],
  ["accueil-4", 960, "50% 12%", "Une entrepreneure accompagnée devant son troupeau d'ovins."],
];

/** Photo du bandeau de titre, propre à l'espace. */
export function photoEspace(g) {
  const p = ESPACES[g];
  return p
    ? `<figure class="top-photo"><img src="${url(p[0])}" width="${p[1]}" height="${p[2]}" alt="${p[3]}" loading="lazy"></figure>`
    : "";
}

/** Photo de l'accueil, avec sa légende : une différente chaque jour. */
export function photoAccueil(jour = new Date()) {
  const n = Math.floor((jour - new Date(jour.getFullYear(), 0, 0)) / 864e5),
    [nom, l, cadrage, legende] = ACCUEIL[n % ACCUEIL.length];
  return `<figure class="top-photo"><img src="${url(`${nom}-${l}`)}" srcset="${url(`${nom}-640`)} 640w, ${url(`${nom}-${l}`)} ${l}w" sizes="(max-width: 860px) 100vw, 40vw" alt="${legende}" style="object-position:${cadrage}"><figcaption aria-hidden="true">${legende}</figcaption></figure>`;
}

/** Photo de l'écran de connexion. */
export const photoConnexion = () =>
  `<img src="${url("connexion-1400")}" srcset="${url("connexion-800")} 800w, ${url("connexion-1400")} 1400w" sizes="(max-width: 860px) 100vw, 60vw" alt="Des bénéficiaires assis sur des nattes sous un arbre suivent une formation en aviculture" loading="lazy">`;
