/**
 * Configuration · constantes
 * Valeurs par défaut des paramètres, mois, statuts, grades, jours ouvrés,
 * permissions d'absence, identité de l'employeur, bureaux, routes et
 * compétences du recrutement.
 */
export const DEFAULTS = {
  start: "2026-11-01",
  situation: "",
  daysPerMonth: 2,
  hoursPerDay: 8,
  wAch: 0.4,
  wQual: 0.4,
  wPonc: 0.2,
  noteMax: 4,
  thr: { ach: [0.85, 0.65], pon: [0.8, 0.6], note: [3, 2.5], ret: [1, 3], score: [75, 50], mois: [0.85, 0.65] },
  simulation: false,
};
export const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
export const STATUTS = ["À faire", "En cours", "Terminé"];
export const GRADES = [
  "Implementation Associate",
  "Associate",
  "Senior Associate",
  "Chef de projet",
  "Responsable de programme",
];
/** Parcours de formation. Chacun porte le nom de son grade. */
export const PISTES = ["Associate", "Senior Associate", "Chef de projet", "Responsable de programme"];
/* Parcours qui reprennent les éléments d'un autre, avec des écarts notés dans plan.json (`aussi`, `sauf`). */
const PISTE_DE_BASE = { "Chef de projet": "Senior Associate", "Responsable de programme": "Senior Associate" };
export const baseDe = (grade) => PISTE_DE_BASE[grade] || grade;
/** Grades seniors : mêmes attentes (priorité de livraison, encadrement). */
export const gradeSenior = (grade) => baseDe(grade) === "Senior Associate";
/** Un élément du plan fait-il partie du parcours d'un grade ? */
export function dansParcours(e, grade) {
  if (e.p === "Commun") return true;
  if (e.sauf && e.sauf.includes(grade)) return false;
  return e.p === grade || e.p === baseDe(grade) || !!(e.aussi && e.aussi.includes(grade));
}
/** Grades qui ouvrent un projet, quel que soit le rôle (même liste dans academie_prive.cree_projet). */
export const GRADES_PROJET = ["Senior Associate", "Chef de projet", "Responsable de programme"];
/* ---------- Ressources humaines ---------- */
export const JOURS = ["lun", "mar", "mer", "jeu", "ven"],
  JLAB = { lun: "Lundi", mar: "Mardi", mer: "Mercredi", jeu: "Jeudi", ven: "Vendredi" };
export const PERMS = [
  ["Mariage du membre du personnel", 4],
  ["Mariage d’un descendant", 2],
  ["Décès du conjoint, d’un ascendant ou descendant en ligne directe", 5],
  ["Décès d’un autre membre de la famille proche", 2],
  ["Naissance d’un enfant (père)", 1],
  ["Déménagement", 1],
];
export const ORGF = [
  ["nom", "Raison sociale"],
  ["forme", "Forme et immatriculation"],
  ["adresse", "Adresse"],
  ["representant", "Représentant légal (avec civilité : Mme, M.)"],
  ["qualite", "Qualité du représentant"],
  ["ville", "Ville de signature"],
  ["email", "Courriel (pied de page)"],
  ["tel", "Téléphone (pied de page)"],
  ["siege", "Siège social (contrats et pied de page)"],
];
export const ROUTES = {
  "Processus normal": ["cv", "test", "rh", "ps", "tech", "dir", "ref"],
  "Recrutement direct": ["dir", "ref"],
};
export const COMPS = [
  "Résolution de problèmes",
  "Analyse quantitative",
  "Communication écrite",
  "Communication orale",
  "Connaissance du secteur",
  "Éthique et posture",
];
/* ---------- Bureaux et actions de la semaine ---------- */
export const BUREAUX = [
  "Bureau de la Gérante",
  "Responsable stratégie et partenariats",
  "Responsable des programmes",
  "Responsable des programmes numériques",
  "Responsable support",
];
