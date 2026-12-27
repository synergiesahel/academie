/**
 * Documents et paie · texte des attestations et certificats
 * Une phrase par document : le cabinet atteste, le nom de la personne, ce
 * qu'elle a fait, son poste (une seule fois), la période et sa durée en mois.
 * Le nom et la fonction de la signataire figurent dans le bloc signature, pas
 * dans le texte. La lettre de recommandation est écrite à part, en fin de fichier.
 * Module sans état (tests/textes.test.js).
 */
import { dureeEnMois, manque } from "../../core/cabinet.js";
import { dateDoc, esc } from "../../core/format.js";

/* Période « du 1er juillet au 31 décembre 2026 », l'année une seule fois quand elle ne change pas. */
function periode(debut, fin, libDebut, libFin) {
  const a = dateDoc(debut, libDebut),
    b = dateDoc(fin, libFin);
  if (debut && debut === fin) return `le&nbsp;${a}`;
  if (debut && fin && debut.slice(0, 4) === fin.slice(0, 4)) return `du&nbsp;${a.replace(/ \d{4}$/, "")} au&nbsp;${b}`;
  return `du&nbsp;${a} au&nbsp;${b}`;
}
/* Intitulé du poste, sans le mot « stagiaire » dans une attestation de stage (le texte dit déjà « un stage »). */
function intitule(f, type) {
  let t = String(f || "").trim();
  if (type === "stage") t = t.replace(/^stagiaire(\s*[-–—,:]\s*|\s+|$)/i, "").trim();
  return t;
}
/* « de » ou « d' » devant un mot (« d'Associate », « d'un mois ») ; le h n'est pas élidé (h aspiré possible), ni « onze ». */
const de = (mot) => (/^[aeiouyàâäéèêëîïôöûüœ]/i.test(String(mot)) && !/^onze\b/i.test(String(mot)) ? "d'" : "de ");
/* Type de contrat dans la phrase : minuscule initiale, sauf pour un sigle (« CDD »). */
const typeContrat = (c) => {
  const t = String(c).trim();
  return /^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
};

/**
 * Titre et paragraphes d'une attestation ou d'un certificat.
 * a : saisie (type, civ, nom, fonction, dept, start, end, duree, contrat, parcours, bilan, appreciation).
 * cabinet : raison sociale.
 */
export function texteAttestation(a, cabinet) {
  const e = a.civ === "Mme" ? "e" : "",
    nom = `<b class="nom">${esc(`${a.civ} ${a.nom || ""}`.trim())}</b>`,
    cab = esc(cabinet),
    f = intitule(a.fonction, a.type),
    poste = f ? ` en qualité ${de(f)}${esc(f)}` : "",
    dept = a.dept ? ` au département ${esc(a.dept)}` : "",
    nomManquant = a.nom ? "" : manque("nom de la personne");
  let titre, phrase, fin;
  if (a.type === "stage") {
    titre = "Attestation de stage";
    const duree = a.duree ? esc(a.duree) : dureeEnMois(a.start, a.end) || manque("durée du stage");
    phrase = `a effectué un stage ${de(duree)}${duree}${poste}${dept}, ${periode(a.start, a.end, "date de début", "date de fin")}.`;
    fin = "Cette attestation est délivrée pour servir et valoir ce que de droit.";
  } else if (a.type === "travail") {
    titre = "Attestation de travail";
    phrase = `est employé${e} depuis le&nbsp;${dateDoc(a.start, "date d'entrée")}${poste}${dept}${a.contrat ? `, dans le cadre d'un ${esc(typeContrat(a.contrat))}${a.end ? ` qui court jusqu'au&nbsp;${dateDoc(a.end)}` : ""}` : a.end ? `, et ce jusqu'au&nbsp;${dateDoc(a.end)}` : ""}.`;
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

/**
 * Lettre de recommandation : objet, destinataire et paragraphes.
 * a : civ, nom, fonction, start, end, cadre (« du projet Hub Jeune »), motif (« le Grand Prix… »),
 * destinataire, appel (« Mesdames et Messieurs les membres du jury »), appreciation.
 * L'appréciation est obligatoire : elle porte les faits constatés, que l'Académie ne peut pas écrire.
 */
export function texteRecommandation(a, cabinet) {
  const cab = esc(cabinet),
    nom = a.nom ? `<b class="nom">${esc(`${a.civ} ${a.nom}`)}</b>` : manque("nom de la personne"),
    f = String(a.fonction || "").trim(),
    motif = String(a.motif || "").trim(),
    appel = esc(
      String(a.appel || "")
        .trim()
        .replace(/,$/, "") || "Madame, Monsieur",
    ),
    quand = a.end ? periode(a.start, a.end, "date de début") : `depuis le&nbsp;${dateDoc(a.start, "date de début")}`,
    faits = String(a.appreciation || "")
      .split(/\n+/)
      .map((x) => x.trim())
      .filter(Boolean);
  return {
    objet: `Objet : recommandation de ${nom}${motif ? ` pour ${esc(motif)}` : ""}`,
    destinataire: esc(String(a.destinataire || "").trim()).replace(/\n/g, "<br>"),
    paragraphes: [
      `${appel},`,
      `${nom} ${a.end ? "a travaillé" : "travaille"} avec ${cab}${f ? ` en qualité ${de(f)}${esc(f)}` : ""}${a.cadre ? `, dans le cadre ${esc(String(a.cadre).trim())}` : ""}, ${quand}.`,
      ...(faits.length ? faits.map(esc) : [manque("faits constatés (appréciation)")]),
      `Nous recommandons sa candidature${motif ? ` pour ${esc(motif)}` : ""} et restons à votre disposition pour tout complément.`,
      `Veuillez agréer, ${appel}, l'expression de nos salutations distinguées.`,
    ],
  };
}
