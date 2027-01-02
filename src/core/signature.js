/**
 * Noyau · signature de la gérante
 * Image de la signature (secure/signature), délégations (collection
 * delegation), documents numérotés et leur validation (collection edites).
 * La base décide de ce que chacun lit et écrit (docs/DROITS.md) : l'image
 * n'arrive qu'à la gérante, et à la personne déléguée si la délégation le permet.
 *
 * Un document produit porte un bloc signature entre deux repères
 * « <!--sig:style--> » et « <!--/sig--> ». Tant qu'il attend sa validation,
 * le bloc montre le nom et la fonction de la gérante, sans image. À la
 * validation, le bloc est remplacé par celui de la personne qui valide :
 * la gérante (avec l'image si elle l'a importée), ou la personne déléguée
 * (« Pour la gérante et par délégation », avec l'image si la gérante l'a permis).
 */
import { esc, todayIso } from "./format.js";
import { S } from "./state.js";

export let SIGIMG = null; /* lisible par la gérante, et par la personne déléguée si permis */

/** Met à jour l'image (abonnement au document secure/signature). */
export function setSigImg(v) {
  SIGIMG = v;
}

/** Chemin du document édité d'une référence : edites/SS-RH-2026-001. */
export const idEdite = (ref) => String(ref || "").replace(/\//g, "-");
/** Document édité d'une référence, ou null. */
export const edite = (ref) => (ref && (S.edites || {})[idEdite(ref)]) || null;

const enCours = (d, t = todayIso()) => d && !d.revoqueLe && d.debut <= t && d.fin >= t;
/** Délégation en cours ou prévue (non révoquée, pas encore terminée), la plus récente. */
export function delegationActive() {
  const t = todayIso();
  return (
    Object.entries(S.delegations || {})
      .map(([id, d]) => ({ id, ...d }))
      .filter((d) => !d.revoqueLe && d.fin >= t)
      .sort((a, b) => String(b.creeLe).localeCompare(String(a.creeLe)))[0] || null
  );
}
/** Délégation en cours de la personne connectée, ou null. */
export function maDelegation() {
  const d = delegationActive();
  return d && d.uid === S.uid && enCours(d) ? d : null;
}
export const estEnCours = enCours;

/** Documents qui attendent la validation, du plus ancien au plus récent. */
export function documentsEnAttente() {
  return Object.values(S.edites || {})
    .filter((e) => e.statut === "attente")
    .sort((a, b) => String((a.prepare || {}).at).localeCompare(String((b.prepare || {}).at)));
}

/**
 * La personne connectée peut-elle valider ce document ? La gérante, tous. La personne déléguée,
 * ni ceux qu'elle a préparés, ni ceux qui la concernent (même règle dans la base).
 */
export const peutValiderDocument = (e, gerante) =>
  gerante || ((e.prepare || {}).uid !== S.uid && !(e.cid && S.me && e.cid === S.me.cid));

/** Documents en attente que la personne connectée peut valider, comme gérante ou par délégation. */
export const documentsAValider = () => documentsEnAttente().filter((e) => peutValiderDocument(e, !maDelegation()));

/* ---------- Blocs signature ---------- */
const MENTION = "Pour la gérante et par délégation";

/**
 * Contenu du bloc signature. o : identité de l'employeur (org()).
 * v : null (en attente) ou { delegation, nom, fonction, image } (validé).
 * style : « attestation » (bloc à droite), « contrat » (colonne du Cabinet), « lettre ».
 */
export function contenuSignature(o, v, style) {
  const deleg = !!(v && v.delegation),
    img = v && v.image ? `<img class="sg" src="${v.image}" alt="Signature">` : "",
    nom = deleg ? v.nom : o.representant,
    fonction = deleg ? v.fonction : o.qualite,
    mention = deleg ? `<span class="pd">${MENTION}</span>` : "";
  if (style === "contrat") {
    /* Par délégation, la base compare le bloc au caractère près (academie_prive.bloc_delegation). */
    if (deleg)
      return `Pour le Cabinet<br><br><i>« Lu et approuvé »</i><br>${mention}<br>${img || "<br><br>"}<span class="sl"></span><b>${esc(nom)}</b><br>${esc(fonction)}`;
    /* Zone de signature de hauteur fixe, la même que celle de l'autre partie : les deux lignes de signature
       s'alignent. Sans classe : la base n'admet que « pd » et « sl » dans un bloc (docShell met la zone en page). */
    return `Pour Synergie Sahel<br><i>« Lu et approuvé »</i><span>${img}</span><span class="sl"></span><b>${esc(nom)}</b><br>${esc(o.qualiteContrat || fonction)}`;
  }
  if (style === "lettre")
    return `${mention ? `${mention}<br>` : ""}${img ? `${img}<br>` : ""}${esc(nom)}<br>${esc(fonction)}${deleg ? "" : `, ${esc(o.nom)}`}`;
  /* Attestations, certificats et bulletins : la raison sociale figure déjà dans le texte et le cachet. */
  return `${mention}${img}<b>${esc(nom)}</b>${esc(fonction)}`;
}
/** Bloc signature d'un document produit, avec ses repères. */
export function blocSignature(o, style = "attestation", v = null) {
  return `<!--sig:${style}-->${contenuSignature(o, v, style)}<!--/sig-->`;
}
const REPERES = /<!--sig:(attestation|contrat|lettre)-->[\s\S]*?<!--\/sig-->/g;
/** Le document contient-il au moins un bloc signature ? */
export const aUnBloc = (html) => new RegExp(REPERES.source).test(String(html || ""));
/** Remplace chaque bloc signature du document par celui de la personne qui valide. */
export function apposer(html, o, v) {
  return String(html).replace(REPERES, (_, style) => blocSignature(o, style, v));
}

/**
 * Ce que la personne connectée apposerait en validant : null si elle ne peut
 * pas valider. gerante : vrai pour la gérante (peut("signer")).
 */
export function maValidation(gerante) {
  if (gerante) return { delegation: false, image: SIGIMG || null };
  const d = maDelegation();
  if (!d) return null;
  return { delegation: true, nom: d.nom, fonction: d.fonction, image: d.image && SIGIMG ? SIGIMG : null };
}
