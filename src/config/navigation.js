/**
 * Configuration · navigation
 * Groupes et rubriques du menu (VIEWS), entrées de « Mon espace » (PERSO),
 * adresse lisible de chaque rubrique et module chargé à la demande.
 */
/* ---------- Vues ---------- */
export const VIEWS = [
  ["Accueil", [["accueil", "Accueil"]]],
  [
    "Au quotidien",
    [
      ["tableau", "Tableau de bord"],
      ["actions", "Actions de la semaine"],
      ["presence", "Présence et télétravail"],
      ["conges", "Congés et absences"],
    ],
  ],
  [
    "Livraison et performance",
    [
      ["livraison", "Priorités de livraison"],
      ["fiche", "Fiche consultant"],
      ["feux", "Feux tricolores"],
      ["qualite", "Contrôle qualité"],
      ["evaluation", "Évaluation de la performance"],
    ],
  ],
  [
    "Formation",
    [
      ["parcours", "Parcours mois par mois"],
      ["toolkits", "Toolkits"],
      ["outils", "Bibliothèque d'outils"],
      ["catalogue", "Formations en ligne"],
      ["programmes", "Programmes externes"],
    ],
  ],
  [
    "Talents et contrats",
    [
      ["recrutement", "Recrutement"],
      ["contrats", "Contrats"],
      ["fins", "Fins de contrat"],
      ["renouvellement", "Renouvellements"],
    ],
  ],
  [
    "Documents et paie",
    [
      ["attestations", "Documents"],
      ["registre", "Registre"],
      ["signature", "Signature"],
      ["paie", "Paie"],
    ],
  ],
  [
    "Administration",
    [
      ["acces", "Accès et rôles"],
      ["validations", "Validations"],
      ["journal", "Journal des actions"],
      ["equipe", "Équipe"],
      ["parametres", "Paramètres"],
    ],
  ],
  [
    "Références",
    [
      ["reglement", "Règlement intérieur"],
      ["guide", "Mode d'emploi"],
    ],
  ],
];
export const PERSO = [
  ["fiche", "Ma fiche"],
  ["actions", "Mes actions"],
  ["conges", "Mes congés"],
  ["presence", "Présence et télétravail"],
  ["evaluation", "Mon évaluation"],
  ["livraison", "Ma priorité de livraison"],
];
/* ---------- Adresses lisibles et chargement différé ---------- */

/**
 * Groupe de rubriques : préfixe d'adresse et module chargé à la demande.
 * Chaque module s'enregistre lui-même (vues et liaisons) dans core/registry.js.
 */
export const GROUPES = {
  Accueil: { id: "accueil", charger: () => import("../modules/accueil/index.js") },
  "Au quotidien": { id: "quotidien", charger: () => import("../modules/quotidien/index.js") },
  "Livraison et performance": { id: "performance", charger: () => import("../modules/performance/index.js") },
  Formation: { id: "formation", charger: () => import("../modules/formation/index.js") },
  "Talents et contrats": { id: "talents", charger: () => import("../modules/talents/index.js") },
  "Documents et paie": { id: "documents", charger: () => import("../modules/documents/index.js") },
  Administration: { id: "administration", charger: () => import("../modules/administration/index.js") },
  Références: { id: "references", charger: () => import("../modules/references/index.js") },
};

/** Adresse de chaque rubrique, relative à la racine du site. */
export const CHEMINS = {
  accueil: "accueil",
  tableau: "tableau-de-bord",
  actions: "actions",
  presence: "presence",
  conges: "conges",
  livraison: "performance/livraison",
  fiche: "performance/fiche",
  feux: "performance/feux-tricolores",
  qualite: "performance/controle-qualite",
  evaluation: "performance/evaluation",
  parcours: "formation/parcours",
  toolkits: "formation/toolkits",
  outils: "formation/outils",
  catalogue: "formation/catalogue",
  programmes: "formation/programmes",
  recrutement: "talents/recrutement",
  contrats: "talents/contrats",
  fins: "talents/fins-de-contrat",
  renouvellement: "talents/renouvellements",
  attestations: "documents/attestations",
  registre: "documents/registre",
  signature: "documents/signature",
  paie: "documents/paie",
  acces: "administration/acces",
  validations: "administration/validations",
  journal: "administration/journal",
  equipe: "administration/equipe",
  parametres: "administration/parametres",
  reglement: "references/reglement-interieur",
  guide: "references/mode-d-emploi",
};

const BASE = import.meta.env.BASE_URL;
const VUE_DE_CHEMIN = Object.fromEntries(Object.entries(CHEMINS).map(([v, c]) => [c, v]));

/** Adresse complète d'une rubrique (avec la base de déploiement). */
export function pathOf(v) {
  return BASE + (CHEMINS[v] || "");
}

/** Rubrique désignée par l'adresse courante, ou null pour la racine. */
export function viewOfLocation(loc = location) {
  const p = loc.pathname.startsWith(BASE) ? loc.pathname.slice(BASE.length) : "";
  const v = VUE_DE_CHEMIN[p.replace(/\/+$/, "")];
  if (v) return v;
  /* Anciennes adresses en #rubrique : toujours reconnues */
  const h = (loc.hash || "").slice(1);
  return CHEMINS[h] ? h : null;
}

/** Groupe (libellé de VIEWS) auquel appartient une rubrique. */
export function groupOf(v) {
  const g = VIEWS.find(([, it]) => it.some(([k]) => k === v));
  return g ? GROUPES[g[0]] : null;
}
