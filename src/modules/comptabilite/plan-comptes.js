/**
 * Comptabilité · plan de comptes
 * Extrait du plan SYSCOHADA révisé, limité aux comptes utiles à un cabinet de
 * conseil. La direction le complète ou le corrige dans Réglages ; l'expert-comptable
 * le valide. Module sans état.
 *
 * Catégories proposées à la saisie : [compte, libellé].
 */
export const RECETTES = [
  ["706", "Prestations de services"],
  ["71", "Subventions d'exploitation"],
  ["758", "Autres produits"],
  ["77", "Intérêts et produits financiers"],
  ["822", "Cession d'un bien immobilisé"],
  ["421", "Remboursement d'avance au personnel"],
  ["462", "Apport d'un associé"],
  ["162", "Emprunt reçu"],
];
export const DEPENSES = [
  ["422", "Salaires nets (après paie)"],
  ["40111", "Honoraires nets des consultants (après paie)"],
  ["431", "Cotisations sociales (CNPS)"],
  ["447", "Impôts retenus à la source"],
  ["421", "Avance au personnel"],
  ["622", "Loyer"],
  ["6051", "Eau"],
  ["6052", "Électricité"],
  ["6053", "Carburant"],
  ["6054", "Fournitures d'entretien"],
  ["6055", "Fournitures de bureau"],
  ["6056", "Petit matériel"],
  ["614", "Transport du personnel"],
  ["638", "Missions et réceptions"],
  ["628", "Téléphone et internet"],
  ["621", "Sous-traitance"],
  ["632", "Honoraires et conseils"],
  ["624", "Entretien et réparations"],
  ["625", "Assurances"],
  ["627", "Publicité et communication"],
  ["633", "Formation du personnel"],
  ["634", "Logiciels et abonnements"],
  ["631", "Frais bancaires"],
  ["64", "Impôts et taxes"],
  ["441", "Impôt sur les bénéfices payé"],
  ["443", "TVA reversée à l'État"],
  ["67", "Intérêts d'emprunt"],
  ["658", "Autres charges"],
  ["2442", "Achat de matériel informatique"],
  ["2444", "Achat de mobilier de bureau"],
  ["245", "Achat de véhicule"],
  ["213", "Achat de logiciel immobilisé"],
  ["162", "Remboursement d'emprunt"],
  ["462", "Remboursement à un associé"],
];
/** Comptes mouvementés par les écritures automatiques. */
const AUTRES = [
  ["101", "Capital social"],
  ["12", "Report à nouveau"],
  ["13", "Résultat net de l'exercice"],
  ["213", "Logiciels"],
  ["2442", "Matériel informatique"],
  ["2444", "Mobilier de bureau"],
  ["245", "Matériel de transport"],
  ["40111", "Consultants, honoraires à payer"],
  ["401", "Fournisseurs"],
  ["411", "Clients"],
  ["421", "Personnel, avances et acomptes"],
  ["422", "Personnel, rémunérations dues"],
  ["423", "Personnel, autres retenues"],
  ["431", "Sécurité sociale (CNPS)"],
  ["441", "État, impôt sur les bénéfices"],
  ["443", "État, TVA facturée"],
  ["445", "État, TVA récupérable"],
  ["447", "État, impôts retenus à la source"],
  ["462", "Associés, comptes courants"],
  ["471", "Compte d'attente"],
  ["521", "Banque"],
  ["552", "Monnaie électronique, téléphone"],
  ["571", "Caisse"],
  ["661", "Rémunérations du personnel"],
  ["664", "Charges sociales"],
  ["681", "Dotations aux amortissements"],
  ["81", "Valeur comptable des biens cédés"],
  ["162", "Emprunts"],
];
/** Types de comptes de trésorerie : [libellé, numéro proposé]. */
export const TYPES_TRESORERIE = [
  ["Banque", "521"],
  ["Caisse", "571"],
  ["Mobile money", "552"],
];
/** Biens : [compte, libellé, durée d'usage proposée en années, compte d'amortissement]. */
export const TYPES_BIENS = [
  ["2442", "Matériel informatique", 3],
  ["2444", "Mobilier de bureau", 10],
  ["2441", "Matériel de bureau", 5],
  ["245", "Véhicule", 5],
  ["241", "Matériel et outillage", 5],
  ["23", "Agencements et installations", 10],
  ["213", "Logiciel", 3],
  ["22", "Terrain (non amorti)", 0],
];
/** Compte d'amortissement d'un compte d'immobilisation : 2442 donne 28442. */
export const compteAmortissement = (num) => "28" + String(num).slice(1);

/** Dépense soumise à la procédure d'achat : biens et consommables (même règle dans la base, academie_prive.achat_requis). */
export const achatRequis = (num) => /^(2[1-4]|60[1-4]|605[3-6])/.test(num || "");
/** Prestation de service, payée sur un achat ou sur le mois d'un prestataire (academie_prive.service_requis). */
export const serviceRequis = (num) => /^(621|624|627|632|633|634)/.test(num || "");
/** Versement de la paie : limité aux bulletins validés du mois. */
export const estPaie = (num) => /^(422|40111)/.test(num || "");

/** Numéro -> libellé : base, puis ajouts et corrections du cabinet. */
export function planDe(cfg) {
  const P = {};
  for (const [n, l] of [...DEPENSES, ...RECETTES, ...TYPES_BIENS, ...AUTRES]) P[n] = l;
  for (const [n, l] of TYPES_BIENS) if (n !== "22") P[compteAmortissement(n)] = "Amortissement : " + l.toLowerCase();
  for (const c of (cfg && cfg.comptes) || []) P[c.num] = P[c.num] || c.nom;
  for (const x of (cfg && cfg.plan) || []) P[x.num] = x.nom;
  return P;
}
/** Catégories de saisie : celles d'origine, puis les comptes ajoutés par le cabinet (6 : dépense, 7 : recette). */
export function categories(sens, cfg) {
  const base = sens === "encaissement" ? RECETTES : DEPENSES,
    P = planDe(cfg),
    vus = new Set(base.map((x) => x[0])),
    ajouts = ((cfg && cfg.plan) || [])
      .filter((x) => !vus.has(x.num) && (sens === "encaissement" ? /^7/ : /^[26]/).test(x.num) && !/^28/.test(x.num))
      .map((x) => [x.num, x.nom]);
  const corrige = new Set(((cfg && cfg.plan) || []).map((x) => x.num));
  return [...base.map(([n, l]) => [n, corrige.has(n) ? P[n] : l]), ...ajouts];
}
