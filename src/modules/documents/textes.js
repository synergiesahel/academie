/**
 * Documents et paie · texte des attestations et certificats
 * Une phrase par document : le cabinet atteste, le nom de la personne, ce
 * qu'elle a fait, son poste (une seule fois), la période et sa durée en mois.
 * Le nom et la fonction de la signataire figurent dans le bloc signature, pas
 * dans le texte. Module sans état (tests/documents.test.js).
 */
import { dureeEnMois, manque } from "../../core/cabinet.js";
import { dateDoc, esc } from "../../core/format.js";

/* Période « du 1er juillet au 31 décembre 2026 », l'année une seule fois quand elle ne change pas. */
function periode(debut, fin, libDebut, libFin) {
  const a = dateDoc(debut, libDebut),
    b = dateDoc(fin, libFin);
  if (debut && fin && debut.slice(0, 4) === fin.slice(0, 4)) return `du&nbsp;${a.replace(/ \d{4}$/, "")} au&nbsp;${b}`;
  return `du&nbsp;${a} au&nbsp;${b}`;
}
/* Un intitulé de poste qui ne dit rien de plus que « stagiaire » n'est pas répété dans une attestation de stage. */
const posteUtile = (f, type) => f && !(type === "stage" && /^stagiaire$/i.test(String(f).trim()));

/**
 * Titre et paragraphes d'une attestation ou d'un certificat.
 * a : saisie (type, civ, nom, fonction, dept, start, end, duree, contrat, parcours, bilan, appreciation).
 * cabinet : raison sociale.
 */
export function texteAttestation(a, cabinet) {
  const e = a.civ === "Mme" ? "e" : "",
    nom = `<b class="nom">${esc(`${a.civ} ${a.nom || ""}`.trim())}</b>`,
    cab = esc(cabinet),
    poste = posteUtile(a.fonction, a.type) ? ` en qualité de ${esc(a.fonction)}` : "",
    dept = a.dept ? ` au département ${esc(a.dept)}` : "",
    nomManquant = a.nom ? "" : manque("nom de la personne");
  let titre, phrase, fin;
  if (a.type === "stage") {
    titre = "Attestation de stage";
    const duree = a.duree ? esc(a.duree) : dureeEnMois(a.start, a.end) || manque("durée du stage");
    phrase = `a effectué un stage de ${duree}${poste}${dept}, ${periode(a.start, a.end, "date de début", "date de fin")}.`;
    fin = "Cette attestation est délivrée pour servir et valoir ce que de droit.";
  } else if (a.type === "travail") {
    titre = "Attestation de travail";
    phrase = `est employé${e} depuis le&nbsp;${dateDoc(a.start, "date d'entrée")}${poste}${dept}${a.contrat ? `, dans le cadre d'un ${esc(String(a.contrat).toLowerCase())}${a.end ? ` qui court jusqu'au&nbsp;${dateDoc(a.end)}` : ""}` : a.end ? `, jusqu'au&nbsp;${dateDoc(a.end)}` : ""}.`;
    fin = "Cette attestation est délivrée pour servir et valoir ce que de droit.";
  } else if (a.type === "certificat") {
    titre = "Certificat de travail";
    const duree = dureeEnMois(a.start, a.end);
    phrase = `a été employé${e}${poste} ${periode(a.start, a.end, "date d'entrée", "date de sortie")}${duree ? `, soit ${duree}` : ""}, et quitte le cabinet libre de tout engagement.`;
    fin = "Ce certificat est délivré pour servir et valoir ce que de droit.";
  } else {
    titre = "Attestation de formation";
    const duree = dureeEnMois(a.start, a.end);
    phrase = `a suivi le parcours de formation interne ${a.parcours ? esc(a.parcours) : manque("parcours")} de l'Académie ${cab}, ${periode(a.start, a.end, "date de début", "date de fin")}${duree ? `, soit ${duree}` : ""}, à raison de deux jours par mois.`;
    fin = "Cette attestation est délivrée pour servir et valoir ce que de droit.";
  }
  const verbe = a.type === "certificat" ? "certifie" : "atteste";
  const paragraphes = [`${cab} ${verbe} que ${nom}${nomManquant} ${phrase}`];
  if (a.type === "formation" && a.bilan) paragraphes.push(esc(a.bilan));
  if (a.appreciation) paragraphes.push(esc(a.appreciation));
  paragraphes.push(fin);
  return { titre, paragraphes };
}
