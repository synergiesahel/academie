/**
 * Configuration · rôles
 * Seule source de l'affichage selon le profil : liste des 8 rôles, droits
 * d'affichage (capacités), rubriques par rôle, sections attribuables personne
 * par personne, blocs de la page d'accueil et compteurs du menu.
 * Les vues ne testent jamais un nom de rôle : elles appellent peut(),
 * viewAllowed() ou teamView() (core/permissions.js), qui lisent ce fichier.
 * Ce filtrage ne concerne que l'affichage : les droits réels sont dans les
 * politiques RLS de Supabase (docs/DROITS.md).
 */
/* ---------- Accès, rôles et sécurité ---------- */
export const ROLES = [
  [
    "Gérante",
    "Propriétaire",
    "Valide et signe les documents, peut déléguer sa signature, gère les accès et les rôles, lit le journal, sauvegarde la base",
  ],
  ["Direction", "Éditeur", "Toutes les pages, documents, paie, administration"],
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
const BASE_VIEWS = [
  "projets",
  "presence",
  "conges",
  "evaluation",
  "parcours",
  "toolkits",
  "outils",
  "catalogue",
  "programmes",
  "reglement",
  "procedures",
  "fichesPoste",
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
  ["comptabilite", "Comptabilité"],
  ["acces", "Accès et rôles"],
];

/* ---------- Droits d'affichage (capacités) ---------- */
const ADMIN = ["Gérante", "Direction", "RH et support"],
  DIRIGEANTS = ["Gérante", "Direction"],
  GERANTE = ["Gérante"];

/**
 * Chaque capacité et les rôles qui la détiennent. Les noms suivent docs/DROITS.md :
 * « admin » regroupe Gérante, Direction et RH et support, « dirigeants » Gérante et Direction.
 */
export const CAPACITES = {
  /* Saisir pour toute l'équipe : actions, présence, congés, fiches, évaluations, équipe, paramètres */
  "equipe.ecrire": ADMIN,
  /* Créer un projet ; certains grades l'ouvrent aussi (GRADES_PROJET, ajouté par peut(), core/permissions.js) */
  "projets.creer": ["Gérante", "Direction", "Responsable de bureau", "Senior Associate"],
  /* Modifier ou clore tous les projets, pas seulement les siens */
  "projets.tenir": DIRIGEANTS,
  /* Contrats, fins de contrat, renouvellements, documents, registre, paie, validations */
  rh: ADMIN,
  /* Recrutement (ouvert aussi par la section du même nom) */
  recrutement: ADMIN,
  /* Cas de problem solving et leurs corrigés : lire, ajouter, modifier (la section Recrutement ne les ouvre pas) */
  cas: ADMIN,
  /* Liste « À traiter » des administrateurs : contrats, fins, paie, recrutement */
  "taches.admin": ADMIN,
  /* Décider d'un renouvellement de contrat */
  "renouvellements.decider": DIRIGEANTS,
  /* Comptabilité, achats et immobilisations : lire et saisir (ouvert aussi par la section du même nom) */
  compta: DIRIGEANTS,
  /* Signer un paiement saisi par une autre personne, gérer les comptes, sortir un bien */
  "compta.valider": DIRIGEANTS,
  /* Fixer les règles d'achat, valider les honoraires, clore et rouvrir une période */
  "compta.seul": GERANTE,
  /* Lire la page Accès et rôles */
  "acces.lire": DIRIGEANTS,
  /* Inscrire, changer un rôle ou une section, désactiver un accès, répondre aux demandes de rôle temporaire
     (ouvert aussi par la section Accès et rôles ; personne ne change son propre accès) */
  "acces.gerer": GERANTE,
  /* Importer l'image de sa signature, déléguer sa signature, valider sa propre préparation de paie */
  signer: GERANTE,
  /* Valider et signer les documents numérotés : la gérante, et la personne à qui elle a délégué
     sa signature tant que la délégation est en cours (ajoutée par peut(), core/permissions.js) */
  "documents.valider": GERANTE,
  /* Lire le journal des actions */
  journal: GERANTE,
  /* Voir le bandeau « Mode simulation » */
  simulation: GERANTE,
  /* Décider du congé d'une personne sans manager actif, ou dont le manager n'a pas répondu dans le délai */
  "conges.sans-manager": GERANTE,
  /* Décider du congé de la gérante */
  "conges.gerante": DIRIGEANTS,
};

/** Capacités ouvertes par une section supplémentaire (en plus des rubriques du même nom). */
export const CAPACITES_SECTIONS = {
  recrutement: ["recrutement"],
  comptabilite: ["compta"],
  acces: ["acces.lire", "acces.gerer"],
};
const VUES_COMPTA = [
  "tresorerie",
  "achats",
  "factures",
  "prestataires",
  "immobilisations",
  "ecritures",
  "resultat",
  "comptes",
];

/** Rubriques visibles par toute personne reliée à une fiche consultant (sa fiche, ses actions). */
export const VUES_PERSONNELLES = ["fiche", "actions"];

/**
 * Rubriques qui demandent une capacité en plus de figurer dans ROLE_VIEWS
 * (ou dans les sections de la personne).
 */
export const VUES_CAPACITE = {
  journal: "journal",
  acces: "acces.lire",
  recrutement: "recrutement",
  renouvellement: "rh",
  validations: "rh",
  contrats: "rh",
  fins: "rh",
  attestations: "rh",
  registre: "rh",
  paie: "rh",
  signature: "documents.valider",
  qualite: "equipe.ecrire",
  equipe: "equipe.ecrire",
  parametres: "equipe.ecrire",
  ...Object.fromEntries(VUES_COMPTA.map((v) => [v, "compta"])),
};

/**
 * Rubriques ouvertes par leur seule capacité, quel que soit le rôle : la personne déléguée
 * pour signer peut avoir un rôle qui ne voit pas les documents (Associate, par exemple) ;
 * la section Comptabilité ouvre ses huit rubriques.
 */
export const VUES_CAPACITE_SEULE = ["signature", ...VUES_COMPTA];

/** Rubriques ouvertes à tous, sauf à qui détient la capacité : la gérante n'a pas de rôle plus élevé à demander. */
export const VUES_SAUF = { monrole: "signer" };

/** Rôle supposé d'un compte administrateur dont la fiche d'accès n'est pas lisible. */
export const ROLE_PAR_DEFAUT_ADMIN = "Direction";
/** Rôle de la personne qui signe les documents édités par défaut (core/cabinet.js). */
export const ROLE_SIGNATAIRE = "Gérante";

/** Le rôle détient-il la capacité ? */
export function roleA(role, cap) {
  return (CAPACITES[cap] || []).includes(role);
}

/* ---------- Page d'accueil ---------- */

/**
 * Blocs de la page d'accueil, dans l'ordre d'affichage. Les blocs « mes… » ne
 * s'affichent que pour une personne reliée à une fiche consultant.
 * Choix provisoires : le cahier des charges ne fixe pas l'accueil du Senior
 * Associate (accueil d'un Associate, plus les priorités de livraison qu'il lit
 * pour l'équipe) ni celui de RH et support (ses rubriques : fins de contrat,
 * paie). La liste « À traiter » de l'administration n'est plus un bloc : elle
 * alimente la liste « À traiter en priorité » en tête de page
 * (modules/accueil/pilotage.js), commune à tous les rôles.
 */
const MON_SUIVI = ["mesActions", "mesConges", "mesLivrables", "monParcours"];
export const ACCUEIL = {
  Gérante: [
    "congesAValider",
    "presences",
    "livraisonEquipe",
    "feux",
    "qualite",
    "evaluation",
    "fins",
    "acces",
    "validations",
    "paie",
  ],
  Direction: ["feux", "qualite", "evaluation", "fins"],
  "RH et support": ["fins", "paie"],
  "Responsable de bureau": ["presences", "congesAValider", "livraisonEquipe"],
  "Senior Associate": [...MON_SUIVI, "livraisonEquipe"],
  Associate: MON_SUIVI,
  "Implementation Associate": MON_SUIVI,
  Stagiaire: MON_SUIVI,
};
/** Bloc ajouté à l'accueil de toute personne qui encadre quelqu'un, quel que soit son rôle. */
export const BLOCS_ENCADRANT = ["congesAValider"];
/** Accueil d'un compte sans rôle reconnu. */
export const ACCUEIL_PAR_DEFAUT = MON_SUIVI;

/* ---------- Compteurs du menu ---------- */

/**
 * Compteur de chaque rubrique du menu et capacité requise (null : tout le
 * monde). Chaque compteur ne compte que ce que la personne connectée a à faire.
 */
export const COMPTEURS = {
  accueil: { compte: "aFaire", capacite: null },
  conges: { compte: "congesADecider", capacite: null },
  actions: { compte: "mesActionsEnRetard", capacite: null },
  acces: { compte: "accesATraiter", capacite: "acces.gerer" },
  paie: { compte: "paieDue", capacite: "rh" },
  signature: { compte: "documentsAValider", capacite: "documents.valider" },
  tresorerie: { compte: "decaissementsAValider", capacite: "compta.valider" },
  achats: { compte: "achatsAAutoriser", capacite: "compta" },
  prestataires: { compte: "prestationsAValider", capacite: "compta.valider" },
  comptes: { compte: "propositionsAValider", capacite: "compta.seul" },
};
