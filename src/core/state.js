/**
 * Noyau · état
 * État unique de l'application (S) : données reçues de la base, compte
 * connecté, rubrique affichée, filtres et brouillons en cours.
 */
import { DEFAULTS } from "../config/constants.js";

export const S = {
  settings: { ...DEFAULTS },
  team: [],
  prog: {},
  db: null,
  user: null,
  canWrite: null,
  canAdmin: false,
  live: false,
  view: "accueil",
  sel: null,
  mod: "A06",
  track: "",
  presence: {},
  leaves: [],
  decisions: {},
  rh: {},
  week: null,
  /** L'adresse ouverte ne correspond à aucune rubrique (core/router.js). */
  introuvable: false,
  /** Personne ouverte dans le panneau de la rubrique Personnes. */
  eqEdit: null,
  csel: null,
  /** Rubrique d'équipe ouverte depuis « Mon espace », filtrée sur soi-même (vueMoi). */
  moi: "",
  /** Filtre par statut de la liste des congés. */
  lfS: "",
  /** Personne ouverte dans Renouvellements, liste « Tout appliquer » à confirmer. */
  rnPers: null,
  rnConf: false,
  cands: {},
  postes: [],
  /** Cas de problem solving par code, cas ouvert, et formulaire ouvert (sur ce cas, ou pour un nouveau). */
  cas: {},
  casSel: "",
  casEdit: false,
  candSel: null,
  actions: [],
  aweek: null,
  /** Projets (collection projets), projet ou personne ouvert dans la rubrique Projets, filtres et formulaire. */
  projets: [],
  projSel: "",
  projTout: false,
  projEdit: false,
  /** Actions des projets dont la personne est responsable, lues par la base : null tant qu'elles ne le sont pas. */
  projLu: null,
  /** Projet choisi dans la liste des actions (« sans » : sans projet) et dans « Nouvelle action ». */
  afP: "",
  naP: "",
  /** Action dont l'ajout de sous-action est ouvert, et élément à reprendre après l'enregistrement. */
  saOuvert: "",
  saFocus: "",
  /** Contrat d'entreprise en cours de saisie, et liste des contrôles avant signature dépliée. */
  contratEntreprise: {},
  controlesOuverts: false,
  registre: [],
  /** Documents numérotés (collection edites) et délégations de signature (collection delegation). */
  edites: {},
  delegations: {},
  /** Document ouvert dans la rubrique Signature. */
  sigSel: null,
  paie: {},
  pmois: null,
  psel: null,
  rfil: { cid: "", type: "", an: "" },
  livr: {},
  lsel: null,
  raw: {},
  sv: {},
  ps: {},
  av: {},
  annu: {},
  /** Vrai dès que le document annuaire/main a été reçu (même absent). */
  annuLu: false,
  acces: {},
  /** Comptabilité : réglages (compta/main), puis une liste par collection. */
  compta: {
    cfg: {},
    ops: [],
    factures: [],
    manuelles: [],
    biens: [],
    previsions: [],
    achats: [],
    pieces: [],
    prestataires: [],
    prestations: [],
  },
  achSel: null,
  prSel: null,
  facSel: null,
  immoSel: null,
  demandes: {},
  /** Demandes de rôle temporaire : toutes pour qui gère les accès, les siennes sinon. */
  demandesRoles: {},
  me: null,
  uid: null,
  isOwner: false,
  journal: {},
  dirty: false,
  stale: false,
};
