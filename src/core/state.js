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
  track: "Associate",
  presence: {},
  leaves: [],
  decisions: {},
  rh: {},
  week: null,
  csel: null,
  cands: {},
  postes: [],
  candSel: null,
  actions: [],
  aweek: null,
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
  demandes: {},
  me: null,
  uid: null,
  isOwner: false,
  journal: {},
  dirty: false,
  stale: false,
};
