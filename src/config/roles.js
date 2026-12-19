/**
 * Configuration · rôles
 * Liste des 8 rôles, niveaux, rubriques réservées aux administrateurs ou à la
 * gérante, rubriques par rôle et sections attribuables personne par personne.
 * Ce filtrage ne concerne que l'affichage : les droits réels sont dans les
 * politiques RLS de Supabase.
 */
/* ---------- Accès, rôles et sécurité ---------- */
export const ROLES = [
  [
    "Gérante",
    "Propriétaire",
    "Seule à signer et cacheter, gère les accès et les rôles, lit le journal, sauvegarde la base",
  ],
  ["Direction", "Éditeur", "Toutes les pages, documents signés, paie, administration"],
  ["RH et support", "Éditeur", "Ressources humaines, documents, paie, registre"],
  ["Responsable de bureau", "Contributeur", "Son propre suivi ; vue sur les actions et priorités de son bureau"],
  [
    "Senior Associate",
    "Contributeur",
    "Son propre suivi, ses priorités de livraison ; note les livrables des associates qu'il coache",
  ],
  [
    "Associate",
    "Contributeur",
    "Son propre suivi, ses actions, ses demandes de congé ; encadre les implementation associates qui lui sont rattachés",
  ],
  [
    "Implementation Associate",
    "Contributeur",
    "Son propre suivi, ses actions, ses demandes de congé ; encadré par un associate",
  ],
  ["Stagiaire", "Contributeur", "Son propre suivi et ses actions"],
];
export const ROLE_LVL = Object.fromEntries(ROLES.map((r) => [r[0], r[1]]));
export const ADMIN_ONLY_VIEWS = [
    "renouvellement",
    "validations",
    "qualite",
    "equipe",
    "parametres",
    "acces",
    "recrutement",
    "contrats",
    "fins",
    "attestations",
    "registre",
    "paie",
  ],
  OWNER_ONLY_VIEWS = ["journal"];
const BASE_VIEWS = [
  "presence",
  "conges",
  "evaluation",
  "parcours",
  "toolkits",
  "outils",
  "catalogue",
  "programmes",
  "reglement",
  "guide",
];
export const ROLE_VIEWS = {
  Gérante: "*",
  Direction: "*",
  "RH et support": [
    "tableau",
    "actions",
    "fiche",
    "feux",
    "qualite",
    "recrutement",
    "contrats",
    "fins",
    "attestations",
    "registre",
    "paie",
    "equipe",
    ...BASE_VIEWS,
  ],
  "Responsable de bureau": ["tableau", "actions", "fiche", "feux", "livraison", ...BASE_VIEWS],
  "Senior Associate": ["livraison", ...BASE_VIEWS],
  Associate: BASE_VIEWS,
  "Implementation Associate": BASE_VIEWS,
  Stagiaire: BASE_VIEWS,
};
export const SECTIONS_DELEG = [
  ["recrutement", "Recrutement"],
  ["tableau", "Tableau de bord"],
  ["actions", "Actions de l'équipe"],
  ["fiche", "Fiches de l'équipe"],
  ["feux", "Feux tricolores"],
  ["livraison", "Priorités de livraison"],
];
