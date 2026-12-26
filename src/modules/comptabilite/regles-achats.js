/**
 * Comptabilité · règles d'achat
 * Fonctions pures : qui autorise, combien d'offres, quels modes de paiement et
 * quelles pièces, selon les règles du cabinet et celles du bailleur (la plus
 * exigeante l'emporte). La base applique les mêmes règles
 * (supabase/migrations/20261225090000_comptabilite.sql) ; ici, elles guident la saisie.
 *
 * Règles : { paliers: [{ jusqua, qui }], especesMax, offresDes, offresNb, pieces,
 *   bailleurs: [{ id, nom, programme, source, verifieLe, suspendu, bareme, modes, especesMax, pieces,
 *     conservation, clauses, destinataire, prefixe, piecesPrestation, delais }] }
 * Un bailleur s'ajoute par ses données, sans changer le code : son barème liste autant de seuils que
 * nécessaire, [{ nature, des, offres, accord, procedure, pieces }]. Les seuils atteints se cumulent
 * (supabase/migrations/20261226090000_bailleurs_prestataires.sql applique le même calcul).
 */
import { achatRequis } from "./plan-comptes.js";

export const MODES = ["Virement", "Chèque", "Mobile money", "Espèces"];
/** Racine du compte de trésorerie qui va avec chaque mode de paiement. */
const RACINE = { Virement: "52", Chèque: "52", "Mobile money": "55", Espèces: "57" };
export const modeVaAvec = (mode, num) => String(num || "").startsWith(RACINE[mode] || "?");

/** Pièces produites par l'Académie : elles entrent seules au dossier. */
export const PIECES_INTERNES = ["Expression de besoins", "PV comparatif", "Bon de commande", "PV de réception"];
/** Pièces reçues du fournisseur ou faites à la main : on indique où elles sont classées. */
export const PIECES_EXTERNES = [
  "Facture",
  "Facture proforma",
  "Bon de livraison",
  "Autocertification",
  "Vérification d'exclusion",
  "Attestation fiscale",
];
export const PIECES = [...PIECES_INTERNES, ...PIECES_EXTERNES];
/** Natures de marché distinguées par les règles des bailleurs. */
export const NATURES = ["Fournitures", "Services", "Travaux", "Consultant individuel", "Bureau d'études"];
/** Accord écrit préalable (avis de non-objection) : une pièce du dossier, exigée avant la commande. */
export const ACCORD = "Accord du bailleur";
/** Lien déclaré avec le fournisseur sur les fonds d'un bailleur : il en est informé avant la commande. */
export const INFORMATION = "Information du bailleur";
/** Signé par la commission, avec sa déclaration d'indépendance, avant une commande à plusieurs offres. */
export const PV = "PV comparatif";
/** Lien déclaré avec le fournisseur : le cabinet lui-même, ou la personne liée (son identifiant). */
export const CABINET = "cabinet";
/** Nom de projet comparable : espaces en trop retirées, insécables comprises, casse ignorée (nom_net dans la base). */
export const cleProjet = (t) =>
  String(t || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
/** Nature d'un achat : celle de la demande, sinon déduite de la catégorie. */
export const natureDe = (a) => a.nature || (achatRequis(a.categorie) ? "Fournitures" : "Services");
/** Seuils d'un bailleur atteints par une nature et un montant, du plus bas au plus haut. */
export const seuilsAtteints = (b, nature, montant) =>
  ((b && b.bareme) || [])
    .filter((s) => (!s.nature || s.nature === nature) && montant >= (Number(s.des) || 0))
    .sort((x, y) => x.des - y.des);
/** Projets d'un bailleur : son champ « programme », séparés par des virgules. */
export const projetsDe = (b) =>
  String(b.programme || "")
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean);
/** Bailleurs dont un projet suit les règles : le choix est alors imposé (même règle que la base). */
export const bailleursDuProjet = (regles, projet) => {
  const p = cleProjet(projet);
  return ((regles && regles.bailleurs) || []).filter(
    (b) => p && !b.suspendu && projetsDe(b).some((x) => cleProjet(x) === p),
  );
};
/** Barème à afficher : les anciens champs « plusieurs offres à partir de » en forment la première ligne. */
export const baremeDe = (b) => [
  ...(b.offresDes != null ? [{ nature: "", des: b.offresDes, offres: b.offresNb || 0 }] : []),
  ...(b.bareme || []),
];

export const NIVEAUX = {
  comptable: "la comptabilité",
  direction: "la direction ou la gérante",
  gerante: "la gérante",
};

/**
 * Montant jusqu'auquel un reçu et une signature suffisent, ou null : celui du cabinet et, sur le projet
 * d'un bailleur, celui de sa fiche (le plus bas ; sans montant, la règle ne vaut pas pour ce projet).
 */
export function plafondMenues(regles, projet = "") {
  const r = regles || {},
    p = cleProjet(projet),
    B = (r.bailleurs || []).filter((b) => p && projetsDe(b).some((x) => cleProjet(x) === p));
  if (r.menues == null || B.some((b) => b.suspendu || b.menues == null)) return null;
  return Math.min(r.menues, ...B.map((b) => b.menues)) || null;
}
const seuil = (r, montant) => (r && r.offresDes != null && montant >= r.offresDes ? Number(r.offresNb) || 0 : 0);
const plafond = (...L) => {
  const v = L.filter((x) => x != null && x !== "").map(Number);
  return v.length ? Math.min(...v) : null;
};
export const totalLignes = (L) => (L || []).reduce((s, l) => s + Math.round((Number(l.qte) || 0) * (l.pu || 0)), 0);
export const offreRetenue = (a) => (a.offres || [])[a.retenue ?? -1] || null;

/** Ce que les règles demandent pour un achat, et ce qui manque encore. */
export function exigences(regles, a) {
  const r = regles || {},
    m = Number(a.montant) || 0,
    b = (r.bailleurs || []).find((x) => x.id === a.bailleur) || null,
    palier = [...(r.paliers || [])]
      .sort((x, y) => (x.jusqua ?? Infinity) - (y.jusqua ?? Infinity))
      .find((x) => x.jusqua == null || m <= x.jusqua),
    seuils = seuilsAtteints(b, natureDe(a), m),
    accord = seuils.some((s) => s.accord),
    offres = Math.max(seuil(r, m), seuil(b, m), ...seuils.map((s) => Number(s.offres) || 0)),
    especesMax = plafond(r.especesMax, b && b.especesMax);
  let modes = b && b.modes && b.modes.length ? MODES.filter((x) => b.modes.includes(x)) : MODES;
  if (especesMax != null && m > especesMax) modes = modes.filter((x) => x !== "Espèces");
  const commission = offres > 1 && (a.offres || []).length > 1,
    informer = !!(a.lien && b),
    demandees = [
      ...(commission ? [PV] : []),
      ...(informer ? [INFORMATION] : []),
      ...(r.pieces || []),
      ...((b && b.pieces) || []),
      ...seuils.flatMap((s) => s.pieces || []),
      ...(accord ? [ACCORD] : []),
    ],
    pieces = [...new Set([...PIECES.filter((p) => demandees.includes(p)), ...demandees])];
  const E = {
    qui: palier ? palier.qui : "gerante",
    offres,
    modes,
    especesMax,
    pieces,
    bailleur: b,
    nature: natureDe(a),
    accord,
    accordManque: accord && !((a.pieces || {})[ACCORD] || {}).ref,
    commission,
    pvManque: commission && !((a.pieces || {})[PV] || {}).ref,
    informationManque: informer && !((a.pieces || {})[INFORMATION] || {}).ref,
    procedures: [...new Set(seuils.map((s) => s.procedure).filter(Boolean))].slice(-1),
    conservation: Number((b && b.conservation) || r.conservation) || 0,
    piecesManquantes: pieces.filter((p) => !(a.pieces || {})[p]),
    blocages: [],
    derogation: false,
  };
  const L = a.offres || [];
  if (a.lien && !String(a.lienDetail || "").trim()) E.blocages.push("Décrivez le lien avec le fournisseur.");
  if (a.bailleur && !b) E.blocages.push("Le bailleur n'a pas de règles enregistrées.");
  const attendus = bailleursDuProjet(r, a.projet);
  if (attendus.length && !attendus.includes(b))
    E.blocages.push(`Le projet suit les règles de « ${attendus[0].nom} » : choisissez ce bailleur.`);
  if (b && b.suspendu) E.blocages.push("Ce bailleur est suspendu : il ne sert plus aux nouveaux achats.");
  if (!modes.includes(a.mode))
    E.blocages.push(
      `Mode de paiement « ${a.mode || "non choisi"} » refusé. Accepté${modes.length > 1 ? "s" : ""} : ${modes.join(", ").toLowerCase() || "aucun"}.`,
    );
  if (L.length < offres) {
    if (String(a.derogation || "").trim()) E.derogation = true;
    else E.blocages.push(`${offres} offres demandées, ${L.length} enregistrée${L.length > 1 ? "s" : ""}.`);
  }
  if (offres && !offreRetenue(a)) E.blocages.push("L'offre retenue n'est pas choisie.");
  if (L.some((o) => o.montant < m) && !String(a.justification || "").trim())
    E.blocages.push("L'offre retenue n'est pas la moins chère : la raison manque.");
  return E;
}

/** Personnes qui ont préparé ou modifié la demande : aucune ne l'autorise. */
const auteurs = (a) => [...(a.auteurs || []), a.saisiPar];
const deLaGerante = (a, roleDe) =>
  (a.lien && roleDe(a.lien) === "Gérante") || auteurs(a).some((u) => roleDe(u) === "Gérante");
/** Qui autorise cet achat, en clair. La demande de la gérante, ou celle où elle a un lien, revient à la direction, dérogation comprise. */
export const quiAutorise = (E, a, roleDe = () => "") =>
  deLaGerante(a, roleDe) ? "la direction" : NIVEAUX[E.derogation || a.lien ? "gerante" : E.qui];
/** La personne peut-elle autoriser ce montant ? Même règle que la base : jamais sa propre demande. */
export function peutAutoriser(E, a, { uid, cid, dirigeant, gerante, roleDe = () => "" }) {
  if (auteurs(a).includes(uid) || (a.lien && (a.lien === cid || (gerante && roleDe(a.lien) === "Gérante"))))
    return false;
  if (gerante || (dirigeant && deLaGerante(a, roleDe))) return true;
  if (E.derogation || a.lien || E.qui === "gerante") return false;
  return E.qui !== "direction" || !!dirigeant;
}

/** Biens à inscrire au registre après réception : un par unité, au prix payé (offre retenue comprise). */
export function biensDe(a, valeur = a.montant) {
  const U = (a.lignes || []).flatMap((l) => {
    const n = Number(l.qte);
    return Number.isInteger(n) && n <= 50
      ? Array.from({ length: n }, () => ({ nom: l.lib, prix: l.pu }))
      : [{ nom: `${l.lib} (${n})`, prix: Math.round(n * l.pu) }];
  });
  const total = U.reduce((s, u) => s + u.prix, 0);
  let pris = 0;
  return U.map((u, i) => {
    const v = i === U.length - 1 ? valeur - pris : Math.round(total ? (valeur * u.prix) / total : valeur / U.length);
    pris += v;
    return { nom: u.nom, valeur: v };
  }).filter((b) => b.valeur > 0);
}

/* ---------- Code des documents électroniques ---------- */
/* Sans 0, O, 1, I ni L : le code se lit et se dicte sans erreur. 31 signes, 12 positions. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/** Code au hasard, par le générateur sûr du navigateur : SS-7K4Q-M2XR-9ABC. */
export function codeAuHasard(source = (t) => crypto.getRandomValues(t)) {
  let s = "";
  while (s.length < 12)
    /* Les octets au-delà du dernier multiple de 31 sont écartés : chaque signe a la même chance. */
    for (const o of source(new Uint8Array(24))) if (o < 248 && s.length < 12) s += ALPHABET[o % 31];
  return "SS-" + s.match(/.{4}/g).join("-");
}
/** Code saisi à la main : majuscules et tirets remis en place ; "" s'il est illisible. */
export function lireCode(t) {
  const s = String(t || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^SS(?=.{12}$)/, "");
  return s.length === 12 && [...s].every((c) => ALPHABET.includes(c)) ? "SS-" + s.match(/.{4}/g).join("-") : "";
}
/** Empreinte SHA-256 d'un texte, en hexadécimal : la même que celle calculée par la base. */
export async function empreinte(t) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

/* ---------- Montant en lettres ---------- */
const U =
  "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf".split(
    " ",
  );
const DZ = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
function centaine(n, final) {
  const c = Math.floor(n / 100),
    r = n % 100,
    L = [];
  if (c) L.push(c === 1 ? "cent" : `${U[c]} cent${!r && final ? "s" : ""}`);
  if (r && r < 20) L.push(U[r]);
  else if (r) {
    const d = Math.floor(r / 10),
      base = d === 7 || d === 9 ? r - (d - 1) * 10 : r % 10;
    if (!base) L.push(DZ[d] + (d === 8 && final ? "s" : ""));
    else L.push(DZ[d] + ((base === 1 || base === 11) && d < 8 ? " et " : "-") + U[base]);
  }
  return L.join(" ");
}
/** 1 250 300 : « un million deux cent cinquante mille trois cents ». */
export function montantEnLettres(n) {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) return String(n);
  if (!n) return U[0];
  const L = [],
    bloc = (x) => Math.floor(n / x) % 1000;
  for (const [x, nom] of [
    [1e9, "milliard"],
    [1e6, "million"],
  ])
    if (bloc(x)) L.push(`${centaine(bloc(x), true)} ${nom}${bloc(x) > 1 ? "s" : ""}`);
  if (bloc(1e3)) L.push(bloc(1e3) === 1 ? "mille" : `${centaine(bloc(1e3), false)} mille`);
  if (n % 1000) L.push(centaine(n % 1000, true));
  return L.join(" ");
}
