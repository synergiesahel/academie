/**
 * Configuration · navigation
 * Espaces et rubriques du menu (VIEWS), entrées de « Mon espace » (PERSO),
 * adresse lisible de chaque rubrique et module chargé à la demande.
 */
/* ---------- Espaces ----------
 * Le menu montre un bouton par espace ; les rubriques d'un espace sont des
 * onglets sous le titre de la page. */
export const VIEWS = [
  ["Accueil", [["accueil", "Accueil"]]],
  [
    "Pilotage",
    [
      ["tableau", "Tableau de bord"],
      ["actions", "Actions"],
      ["projets", "Projets"],
      ["livraison", "Livraison"],
      ["feux", "Feux tricolores"],
      ["qualite", "Contrôle qualité"],
    ],
  ],
  [
    "Équipe",
    [
      ["fiche", "Fiches"],
      ["conges", "Congés"],
      ["presence", "Présence"],
      ["evaluation", "Évaluations"],
    ],
  ],
  [
    "Contrats",
    [
      ["contrats", "Contrats"],
      ["renouvellement", "Renouvellements"],
      ["fins", "Fins de contrat"],
      ["recrutement", "Recrutement"],
    ],
  ],
  [
    "Documents et paie",
    [
      ["paie", "Paie"],
      ["attestations", "Documents"],
      ["signature", "Signature"],
      ["registre", "Registre"],
    ],
  ],
  [
    "Comptabilité",
    [
      ["tresorerie", "Trésorerie"],
      ["achats", "Achats"],
      ["factures", "Factures"],
      ["prestataires", "Prestataires"],
      ["immobilisations", "Immobilisations"],
      ["ecritures", "Écritures"],
      ["resultat", "Résultat"],
      ["comptes", "Comptes"],
    ],
  ],
  [
    "Formation",
    [
      ["parcours", "Parcours"],
      ["toolkits", "Toolkits"],
      ["outils", "Bibliothèque d'outils"],
      ["catalogue", "Formations en ligne"],
      ["programmes", "Programmes externes"],
    ],
  ],
  [
    "Réglages",
    [
      ["equipe", "Personnes"],
      ["acces", "Accès"],
      ["parametres", "Paramètres"],
      ["validations", "Validations"],
      ["journal", "Journal"],
      ["monrole", "Mon rôle"],
    ],
  ],
  [
    "Aide",
    [
      ["reglement", "Règlement intérieur"],
      ["procedures", "Procédures"],
      ["fichesPoste", "Fiches de poste"],
      ["guide", "Mode d'emploi"],
    ],
  ],
];
export const PERSO = [
  ["fiche", "Ma fiche"],
  ["actions", "Mes actions"],
  ["projets", "Projets"],
  ["conges", "Mes congés"],
  ["presence", "Ma présence"],
  ["evaluation", "Mon évaluation"],
  ["livraison", "Ma livraison"],
  ["monrole", "Mon rôle"],
];
/* ---------- Adresses lisibles et chargement différé ---------- */

/**
 * Module chargé à la demande pour chaque rubrique. Le découpage du code reste
 * celui des dossiers de src/modules ; il ne suit pas les espaces du menu.
 * lot : collections lues seulement à l'ouverture de ce module (core/lots.js).
 * Chaque module s'enregistre lui-même (vues et liaisons) dans core/registry.js.
 */
const MODULES = [
  { id: "accueil", vues: "accueil", charger: () => import("../modules/accueil/index.js") },
  {
    id: "quotidien",
    vues: "tableau actions projets presence conges",
    charger: () => import("../modules/quotidien/index.js"),
  },
  {
    id: "performance",
    vues: "livraison fiche feux qualite evaluation",
    charger: () => import("../modules/performance/index.js"),
  },
  {
    id: "formation",
    vues: "parcours toolkits outils catalogue programmes",
    charger: () => import("../modules/formation/index.js"),
  },
  {
    id: "talents",
    vues: "recrutement contrats fins renouvellement",
    lot: ["edites", "modeles"],
    charger: () => import("../modules/talents/index.js"),
  },
  {
    id: "documents",
    vues: "attestations registre signature paie",
    lot: ["edites", "modeles"],
    charger: () => import("../modules/documents/index.js"),
  },
  {
    id: "comptabilite",
    vues: "tresorerie achats factures prestataires immobilisations ecritures resultat comptes",
    lot: ["pieces", "ecritures", "immobilisations", "previsions"],
    charger: () => import("../modules/comptabilite/index.js"),
  },
  {
    id: "administration",
    vues: "acces validations journal equipe parametres monrole",
    charger: () => import("../modules/administration/index.js"),
  },
  {
    id: "references",
    vues: "reglement procedures fichesPoste guide",
    charger: () => import("../modules/references/index.js"),
  },
];

/** Adresse de chaque rubrique, relative à la racine du site. */
export const CHEMINS = {
  accueil: "accueil",
  tableau: "tableau-de-bord",
  actions: "actions",
  projets: "projets",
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
  tresorerie: "comptabilite/tresorerie",
  achats: "comptabilite/achats",
  factures: "comptabilite/factures",
  prestataires: "comptabilite/prestataires",
  immobilisations: "comptabilite/immobilisations",
  ecritures: "comptabilite/ecritures",
  resultat: "comptabilite/resultat",
  comptes: "comptabilite/comptes",
  acces: "administration/acces",
  validations: "administration/validations",
  journal: "administration/journal",
  equipe: "administration/equipe",
  parametres: "administration/parametres",
  monrole: "mon-role",
  reglement: "references/reglement-interieur",
  procedures: "references/procedures",
  fichesPoste: "references/fiches-de-poste",
  guide: "references/mode-d-emploi",
};

const BASE = import.meta.env.BASE_URL;
const VUE_DE_CHEMIN = Object.fromEntries(Object.entries(CHEMINS).map(([v, c]) => [c, v]));

/** Adresse complète d'une rubrique (avec la base de déploiement). */
export function pathOf(v) {
  return BASE + (CHEMINS[v] || "");
}

/** L'adresse courante n'est ni la racine ni une rubrique. */
export function adresseInconnue(loc = location) {
  const p = loc.pathname.startsWith(BASE) ? loc.pathname.slice(BASE.length).replace(/\/+$/, "") : "";
  return !!p && p !== "index.html" && !viewOfLocation(loc);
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

/** Module qui contient une rubrique. */
export function groupOf(v) {
  return MODULES.find((m) => m.vues.split(" ").includes(v)) || null;
}

/* ---------- Élément ouvert dans une rubrique ----------
 * La personne, le dossier ou le document ouvert figure dans l'adresse
 * (?de=C05) : elle se partage, et le bouton Précédent y revient.
 * Champ de l'état S lu par chaque rubrique. */
export const SELECTION = {
  fiche: "sel",
  projets: "projSel",
  contrats: "csel",
  renouvellement: "rnPers",
  livraison: "lsel",
  recrutement: "candSel",
  evaluation: "esel",
  paie: "psel",
  signature: "sigSel",
  achats: "achSel",
  factures: "facSel",
  prestataires: "prSel",
  immobilisations: "immoSel",
};

/**
 * Rubriques ouvertes aussi dans « Mon espace » par qui voit toute l'équipe, filtrées sur
 * soi-même : l'adresse porte alors ?de=moi au lieu d'un code.
 */
export const VUES_MOI = ["actions", "conges", "presence", "evaluation"];

/** Élément désigné par l'adresse courante, ou "". */
export function selectionOfLocation(loc = location) {
  return new URLSearchParams(loc.search).get("de") || "";
}

/** Adresse d'une rubrique avec l'élément ouvert. */
export function adresseDe(v, sel) {
  return pathOf(v) + (SELECTION[v] && sel ? "?de=" + encodeURIComponent(sel) : "");
}
