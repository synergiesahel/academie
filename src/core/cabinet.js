/**
 * Noyau · identité du cabinet dans les documents édités
 * Les documents (attestations, contrats, avenants, lettres, bulletins) lisent
 * l'identité enregistrée dans « Identité de l'employeur ». Un champ laissé vide
 * est repris de l'Académie quand elle le connaît : raison sociale et ville du
 * cabinet, signataire (la personne au rôle de gérante, avec sa civilité et son
 * nom de la fiche Équipe). Un champ qu'aucune source ne donne devient une marque
 * « [À compléter : libellé] », et un document qui en contient une ne peut pas
 * être produit (champsManquants).
 * Module sans état : les données sont passées en paramètre, ce qui permet de le
 * tester hors du navigateur (tests/documents.test.js).
 */
import { ROLE_SIGNATAIRE } from "../config/roles.js";

/** Valeurs connues du cabinet, utilisées quand l'identité enregistrée ne les donne pas. */
export const CABINET = { nom: "Synergie Sahel", ville: "N'Djamena", qualiteContrat: "Présidente" };

/** Identité propre aux contrats : mentions de l'association et versions des textes remis. */
export const CHAMPS_CONTRATS = [
  ["autorisation", "Autorisation (numéro, autorité, date)"],
  ["nif", "NIF de l'association"],
  ["cnps", "N° CNPS de l'association"],
  ["qualiteContrat", "Qualité du signataire dans les contrats"],
  ["decision", "Décision du Bureau exécutif (AAAA-MM-JJ)"],
  ["donnees", "Fonction à contacter pour les données personnelles"],
  ["vRI", "Règlement intérieur : version et date"],
  ["vCode", "Code de bonne conduite : version et date"],
  ["vPseas", "Protocole de sauvegarde : version et date"],
  ["vPahs", "Politique anti-harcèlement : version et date"],
  ["vNote", "Note sur la Cellule de sauvegarde : version et date"],
];

/** Libellés des champs, tels qu'ils apparaissent dans le message de blocage. */
export const LIBELLES_ORG = {
  nom: "raison sociale du cabinet",
  forme: "forme et immatriculation du cabinet",
  adresse: "adresse du cabinet",
  representant: "nom du signataire",
  qualite: "fonction du signataire",
  ville: "ville de signature",
};

const MARQUE = "À compléter";
/** Marque d'un champ manquant, avec son libellé. */
export const manque = (libelle) => `[${MARQUE} : ${libelle}]`;
const rempli = (v) => v != null && String(v).trim() !== "";

/**
 * Signataire par défaut : la personne active au rôle de gérante, lue dans
 * l'annuaire ou dans la liste des accès, avec sa civilité et son nom de la fiche Équipe.
 */
export function signataireParDefaut({ annu = {}, acces = {}, team = [] } = {}) {
  const actif = (x) => x && ![false, "false", 0, "0"].includes(x.actif);
  const entree = [...Object.values(annu || {}), ...Object.values(acces || {})].find(
    (x) => actif(x) && x.role === ROLE_SIGNATAIRE && x.cid,
  );
  if (!entree) return null;
  const t = (team || []).find((x) => x.id === entree.cid);
  const nom = t && rempli(t.nom) ? t.nom : entree.nom;
  if (!rempli(nom)) return null;
  const civ = (t && t.civ) || "";
  return { cid: entree.cid, representant: `${civ ? civ + " " : ""}${String(nom).trim()}`, qualite: ROLE_SIGNATAIRE };
}

/**
 * Identité du cabinet pour les documents. L'identité enregistrée prime ; le
 * signataire enregistré n'est complété par celui de l'Académie que si son nom
 * et sa fonction sont vides tous les deux, pour ne jamais mélanger deux personnes.
 */
export function identiteCabinet(enregistree, contexte) {
  const o = enregistree || {},
    v = (k) => (rempli(o[k]) ? String(o[k]).trim() : "");
  const sig = !v("representant") && !v("qualite") ? signataireParDefaut(contexte) : null;
  const val = {
    nom: v("nom") || CABINET.nom,
    forme: v("forme"),
    adresse: v("adresse"),
    representant: v("representant") || (sig ? sig.representant : ""),
    qualite: v("qualite") || (sig ? sig.qualite : ""),
    ville: v("ville") || CABINET.ville,
  };
  const r = {};
  for (const k of Object.keys(LIBELLES_ORG)) r[k] = val[k] || manque(LIBELLES_ORG[k]);
  r.email = v("email");
  r.tel = v("tel");
  r.siege = v("siege");
  r.contrats = Object.fromEntries(CHAMPS_CONTRATS.map(([k]) => [k, v(k)]));
  r.qualiteContrat = r.contrats.qualiteContrat || CABINET.qualiteContrat;
  return r;
}

/**
 * Département d'une personne pour les documents. Les bureaux de l'Académie
 * portent le titre de leur responsable (« Responsable des programmes ») : le
 * document cite le domaine du bureau (« Programmes »), pas l'intitulé d'un poste.
 */
export function departementDe(bureau) {
  const b = String(bureau || "").trim();
  if (!b) return "";
  if (b === "Bureau de la Gérante") return "Gérance";
  const m = b.match(/^Responsable\s+(?:de l['’]\s*|(?:des|du|de la|de)\s+)?(.+)$/i);
  if (!m) return b;
  const s = m[1].trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Libellés des champs manquants d'un document produit (sans doublon, dans l'ordre). */
export function champsManquants(html) {
  const re = new RegExp(`\\[${MARQUE}(?: : ([^\\]]+))?\\]`, "g");
  const vus = [];
  for (const m of String(html || "").matchAll(re)) {
    const lib = (m[1] || "champ sans libellé").replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
    if (!vus.includes(lib)) vus.push(lib);
  }
  return vus;
}

/** Nombre de mois entiers entre deux dates ISO incluses (1er juillet au 31 décembre : 6), sinon null. */
export function moisEntiers(debut, fin) {
  if (!debut || !fin || fin < debut) return null;
  const [y1, m1, d1] = debut.split("-").map(Number),
    [y2, m2, d2] = fin.split("-").map(Number);
  const lendemain = new Date(Date.UTC(y2, m2 - 1, d2 + 1));
  for (const n of [(y2 - y1) * 12 + (m2 - m1), (y2 - y1) * 12 + (m2 - m1) + 1]) {
    if (n < 1) continue;
    const borne = new Date(Date.UTC(y1, m1 - 1 + n, d1));
    /* Le jour de départ n'existe pas dans le mois d'arrivée (31 janvier + 1 mois) : on n'arrondit pas. */
    if (borne.getUTCDate() !== d1) continue;
    if (borne.getTime() === lendemain.getTime()) return n;
  }
  return null;
}

/**
 * Texte placé dans une chaîne CSS (pied de page imprimé dans la marge, docShell).
 * Tout caractère autre qu'une lettre, un chiffre ou une espace est écrit en échappement
 * hexadécimal : une valeur saisie ne peut ni fermer la chaîne ni sortir de la feuille de style.
 */
export const cssTexte = (t) =>
  String(t ?? "").replace(/[^\p{L}\p{N} ]/gu, (c) => `\\${c.codePointAt(0).toString(16)} `);

const UNITES = [
  "zéro",
  "un",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
  "onze",
  "douze",
  "treize",
  "quatorze",
  "quinze",
  "seize",
];
const DIZAINES = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante"];
/** Nombre de 0 à 99 en toutes lettres (« vingt et un », « quatre-vingts ») ; au-delà, en chiffres. */
export function enLettres(n) {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n);
  if (n <= 16) return UNITES[n];
  if (n < 20) return "dix-" + UNITES[n - 10];
  if (n >= 80) {
    const r = n - 80;
    return r === 0 ? "quatre-vingts" : "quatre-vingt-" + enLettres(r);
  }
  if (n >= 60) {
    const r = n - 60;
    return r === 0 ? "soixante" : r === 1 || r === 11 ? "soixante et " + enLettres(r) : "soixante-" + enLettres(r);
  }
  const d = Math.floor(n / 10),
    u = n % 10;
  return u === 0 ? DIZAINES[d] : u === 1 ? `${DIZAINES[d]} et un` : `${DIZAINES[d]}-${UNITES[u]}`;
}

/**
 * Durée entre deux dates ISO incluses, en mois : « six mois », « cinq mois et quinze jours »,
 * « vingt jours » sous un mois, « deux ans et trois mois » à partir de vingt-quatre mois. Le mois
 * court d'une date au même quantième du mois suivant (31 janvier : dernier jour de février) ;
 * d'une fin de mois à une fin de mois, la durée est en mois entiers (31 mars au 30 avril : un mois).
 * Chaîne vide si les dates manquent ou se suivent mal.
 */
export function dureeEnMois(debut, fin) {
  if (!debut || !fin || fin < debut) return "";
  const [y1, m1, d1] = debut.split("-").map(Number),
    [y2, m2, d2] = fin.split("-").map(Number);
  const dernierJour = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  let mois, jours;
  if (d1 === dernierJour(y1, m1) && d2 === dernierJour(y2, m2) && fin > debut) {
    mois = (y2 - y1) * 12 + (m2 - m1);
    jours = 0;
  } else {
    const lendemain = Date.UTC(y2, m2 - 1, d2 + 1);
    const borne = (n) => Date.UTC(y1, m1 - 1 + n, Math.min(d1, dernierJour(y1, m1 + n)));
    mois = Math.max(0, (y2 - y1) * 12 + (m2 - m1) - 1);
    while (borne(mois + 1) <= lendemain) mois++;
    jours = Math.round((lendemain - borne(mois)) / 864e5);
  }
  const ans = mois >= 24 ? Math.floor(mois / 12) : 0;
  if (ans) mois -= ans * 12;
  const parties = [
    ans ? `${enLettres(ans)} ans` : "",
    mois ? `${enLettres(mois)} mois` : "",
    jours ? `${enLettres(jours)} jour${jours > 1 ? "s" : ""}` : "",
  ].filter(Boolean);
  return parties.length > 1 ? `${parties.slice(0, -1).join(", ")} et ${parties.at(-1)}` : parties[0] || "";
}
