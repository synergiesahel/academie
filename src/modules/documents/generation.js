/**
 * Documents et paie · génération des documents
 * Gabarit HTML des attestations, contrats et bulletins, numérotation au
 * registre, aperçu, copie et téléchargement.
 */
import { $ } from "../../core/dom.js";
import { champsManquants, cssTexte, manque } from "../../core/cabinet.js";
import { ouvrirRetouche, retoucher, retouchable } from "./retouche.js";
import { texteAttestation, texteRecommandation } from "./textes.js";
import { documentAutonome, ecranTactile, imprimer, nomFichier } from "./export.js";
import { dateDoc, esc, pluriel, todayIso } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { ORDRE_LIAISONS, registerBinder } from "../../core/registry.js";
import { aUnBloc, blocSignature, edite, idEdite } from "../../core/signature.js";
import { S } from "../../core/state.js";
import { use } from "../../core/store.js";
import { org } from "../talents/service.js";
import LOGO from "../../assets/logo-documents.png?inline"; /* logo des documents produits, intégré au fichier téléchargé */
import { peut } from "../../core/permissions.js";
import { pathOf } from "../../config/navigation.js";
import { messageErreur } from "../../core/errors.js";

/* ---------- Documents ---------- */
/*
 * Charte des documents édités : celle de www.synergiesahel.org. Une seule famille,
 * Plus Jakarta Sans (licence SIL Open Font License), encre brune pour le texte, gris
 * chaud pour les mentions, filets très clairs, et un seul accent : le point orange.
 * Les polices sont servies depuis public/polices sous des noms fixes. Les documents
 * déjà validés gardent l'adresse de leurs polices (Source Serif 4 jusqu'en décembre
 * 2026), avec l'origine où ils ont été produits : ne renommer ni retirer aucun fichier.
 */
const ENCRE = "#1e1916",
  GRIS = "#6a615b",
  FILET = "#e2dad4",
  CREME = "#f6eee8",
  ORANGE = "#b5541f",
  POLICE = `"Plus Jakarta Sans","Segoe UI",system-ui,sans-serif`;
/* Adresse absolue des polices : le fichier téléchargé, ouvert hors de l'Académie, les charge aussi. */
const POLICES = (() => {
  const base = (import.meta.env && import.meta.env.BASE_URL) || "/";
  return typeof location === "undefined" ? base + "polices/" : new URL(base + "polices/", location.origin).href;
})();
/* Lettres du latin étendu (noms propres) dans un second fichier, chargé seulement s'il sert. */
const ETENDU =
  "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";
const FACES = [
  ["romain-ext", "normal", ETENDU],
  ["romain", "normal", ""],
  ["italique-ext", "italic", ETENDU],
  ["italique", "italic", ""],
]
  .map(
    ([f, st, plage]) =>
      `@font-face{font-family:"Plus Jakarta Sans";font-style:${st};font-weight:200 800;font-display:swap;src:url("${POLICES}plus-jakarta-sans-${f}.woff2") format("woff2")${plage ? `;unicode-range:${plage}` : ""}}`,
  )
  .join("\n");
/* Valeur saisie de l'identité, ou vide si elle manque : l'en-tête et le pied de page n'affichent jamais de marque « À compléter ». */
const saisi = (v) => (v && !champsManquants(v).length ? String(v).trim() : "");
/* Documents de plusieurs pages (contrats et avenants) : à l'impression, numéro de page dans la marge du bas, à côté de l'adresse. */
const plusieursPages = (body) => /class="pb"|<h2>Article /.test(body);
/**
 * Page A4 des documents édités. Marges de 2,5 cm, petit logo en haut à gauche et
 * coordonnées à droite, référence, grand titre aligné à gauche, corps du document,
 * adresse en pied de page. À l'écran, le document se lit comme une feuille A4 posée sur un fond
 * neutre, l'adresse en bas de la feuille. À l'impression (Chrome, Edge), l'adresse
 * s'imprime dans la marge du bas de chaque page, sans prendre de place au texte.
 * Les classes du corps (.who, .fait, .signer, table.pt, .kv, .note…) sont
 * conservées pour les documents déjà validés et pour les tâches suivantes.
 */
export function docShell(title, body, land = false) {
  const o = org(),
    coord = [saisi(o.email), saisi(o.tel)].filter(Boolean),
    pied = [saisi(o.nom), saisi(o.forme), saisi(o.siege) || saisi(o.adresse)].filter(Boolean),
    long = plusieursPages(body),
    W = land ? 297 : 210,
    H = land ? 210 : 297;
  return `\x3c!doctype html>\x3chtml lang="fr">\x3chead><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>
${FACES}
@page{size:A4 ${land ? "landscape" : "portrait"};margin:25mm}
${pied.length || long ? `@page{${pied.length ? `@bottom-left{content:"${cssTexte(pied.join("  ·  "))}";font:7pt/1.5 ${POLICE};color:${GRIS};vertical-align:middle}` : ""}${long ? `@bottom-right{content:counter(page) " / " counter(pages);font:7pt/1.5 ${POLICE};font-variant-numeric:tabular-nums;color:${GRIS};vertical-align:middle}` : ""}}` : ""}
*{box-sizing:border-box}
html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:${POLICE};font-size:10pt;line-height:1.65;color:${ENCRE};margin:0;font-kerning:normal;text-rendering:optimizeLegibility}
@media screen{body{background:${CREME};padding:24px 0}.page{width:${W}mm;max-width:100%;min-height:${H}mm;margin:0 auto;padding:25mm;background:#fff;display:flex;flex-direction:column}.corps{flex:1 0 auto}}
p{margin:0 0 3.6mm;text-align:left;orphans:3;widows:3}
b,strong{font-weight:600}
.tete{display:flex;justify-content:space-between;align-items:flex-start;gap:12mm;margin:0 0 16mm}
.tete img{display:block;height:14mm;width:auto}
.coord{font-size:7.5pt;line-height:1.7;color:${GRIS};text-align:right}
.ref{font-size:8pt;color:${GRIS};margin:0 0 3mm;font-variant-numeric:tabular-nums}
.pied{font-size:7pt;line-height:1.5;color:${GRIS};margin-top:12mm}
h1{font-size:23pt;line-height:1.12;font-weight:700;letter-spacing:-.035em;word-spacing:.05em;color:${ENCRE};margin:0 0 10mm;text-wrap:balance;break-after:avoid}
h1::after{content:"";display:inline-block;width:.17em;height:.17em;margin-left:.1em;border-radius:50%;background:${ORANGE}}
h2{font-size:11pt;line-height:1.4;font-weight:700;letter-spacing:-.01em;color:${ENCRE};margin:7mm 0 1.6mm;break-after:avoid}
h2.titre-ri{font-size:13pt;letter-spacing:-.02em;margin:10mm 0 2mm}
h3{font-size:10pt;line-height:1.4;font-weight:600;color:${ENCRE};margin:4.5mm 0 1mm;break-after:avoid}
ul,ol{margin:0 0 3.6mm;padding-left:5mm}li{margin:0 0 1.2mm}li::marker{color:${GRIS}}
sup{font-size:.62em;line-height:0;vertical-align:.55em}
.c,p.c{text-align:left;color:${GRIS}}.nom{white-space:normal}.n{font-weight:inherit;color:inherit}
.who{margin:7mm 0 6mm}.who b{display:block;font-size:14pt;line-height:1.3;font-weight:700;letter-spacing:-.02em;color:${ENCRE}}.who i{display:block;font-style:normal;font-size:9.5pt;line-height:1.45;color:${GRIS};margin-top:1mm}
.visa{display:flex;justify-content:space-between;align-items:flex-end;gap:10mm;margin:12mm 0 0;break-inside:avoid}
.cachet{order:2;flex:0 0 29mm;height:29mm;border:.5pt solid ${FILET};border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:7.5pt;color:#8a807a}
.visa-sig{flex:0 1 90mm}
.fait{margin:0 0 3mm}
.signer{display:flex;flex-direction:column;justify-content:flex-end;min-height:30mm;font-size:9pt;line-height:1.5;color:${GRIS}}
.signer b{display:block;font-size:10.5pt;font-weight:600;color:${ENCRE}}
.signer img.sg{display:block;height:19mm;width:auto;max-width:100%;object-fit:contain;object-position:left bottom;margin:0 0 1.5mm}
.signer .pd{margin-bottom:1.5mm}
img.sg{display:block;height:80px;margin:6px 0}.pd{display:block;color:${GRIS};margin-bottom:4px}
.pb+h1{font-size:17pt;margin-bottom:6mm}.pb~table.pt th,.pb~table.pt td{padding-top:1.4mm;padding-bottom:1.4mm}.signatures{break-inside:avoid;margin-top:5mm}table.sig{width:100%;margin-top:5mm;border-collapse:collapse;break-inside:avoid}table.sig.trois td{width:33%}table.sig td{width:50%;vertical-align:top;padding-right:8mm;font-size:9pt;line-height:1.5;color:${GRIS}}table.sig b{font-size:10pt;color:${ENCRE}}table.sig .zone,table.sig td>span:not([class]){display:flex;flex-direction:column;justify-content:flex-end;height:22mm}table.sig .pd{margin:1mm 0 0}table.sig img.sg{height:17mm;width:auto;max-width:100%;object-fit:contain;object-position:left bottom;margin:1mm 0 0}
.sl{display:block;width:85%;border-top:.5pt solid ${GRIS};margin:1mm 0 1.5mm}
.droite{text-align:left;color:${GRIS}}.sous-titre{margin:-7mm 0 9mm;color:${GRIS}}
.small,.mention{font-size:8.5pt;line-height:1.55;color:${GRIS}}
.nb{white-space:nowrap}.ligne{display:inline-block;min-width:38mm;border-bottom:.5pt solid ${GRIS};height:1em;vertical-align:baseline}
.lettre-sig{margin:9mm 0 6mm;padding-top:20mm;line-height:1.5;font-weight:600;break-inside:avoid}.lettre-sig:has(img){padding-top:0}.lettre-sig .pd{font-weight:400;margin:0}.lettre-sig img.sg{height:19mm;width:auto;max-width:100%;margin:0 0 1.5mm}.lettre-sig img.sg+br,.lettre-sig .pd+br{display:none}
.objet{font-weight:600;margin:9mm 0 7mm}
.accord{margin-top:10mm}
table.pt{width:100%;border-collapse:collapse;margin:3mm 0 5mm;font-size:9pt;line-height:1.5;font-variant-numeric:tabular-nums}table.pt th,table.pt td{border:0;border-bottom:.5pt solid ${FILET};padding:2mm 3mm 2mm 0;text-align:left;vertical-align:top}table.pt th:last-child,table.pt td:last-child{padding-right:0}table.pt th{color:${GRIS};font-size:8pt;font-weight:500;border-bottom-color:${ENCRE}}table.pt .r{text-align:right;white-space:nowrap}table.pt tr.tot td{font-weight:600}table.fiche th{width:32%}table.fiche tr:first-child th,table.fiche tr:first-child td{border-top:.5pt solid ${FILET}}table.pt.fiche th{border-bottom-color:${FILET}}
.net{border-bottom:.8pt solid ${ENCRE};padding:3mm 0;margin:4mm 0 6mm;display:flex;justify-content:space-between;align-items:baseline;font-size:10pt;font-weight:600;font-variant-numeric:tabular-nums}.net span:last-child{font-size:16pt;font-weight:700;letter-spacing:-.03em}
.kv{width:100%;border-collapse:collapse;font-size:9pt;line-height:1.55;margin:2mm 0 5mm;font-variant-numeric:tabular-nums}.kv td{padding:1.2mm 4mm 1.2mm 0;vertical-align:top}.kv td.k{color:${GRIS};width:20%}
.note{font-size:8pt;line-height:1.55;color:${GRIS};margin:0 0 7mm}
${land ? ".tete{margin-bottom:12mm}.corps>p:not(.ref){font-size:11.5pt;line-height:1.7;max-width:205mm}h1{font-size:30pt;margin-bottom:9mm}.visa{margin-top:9mm}" : ""}
.fait{break-after:avoid}.fait,.signer,.visa{break-inside:avoid}
@media screen and (max-width:640px){body{padding:0;background:#fff}.page{padding:10mm 7mm;min-height:0}.tete{margin-bottom:10mm}.corps{overflow-x:auto}.visa{gap:4mm}.cachet{flex-basis:22mm;height:22mm}.visa-sig{flex:0 1 60mm}}
@media print{.pied{display:none}.pb{page-break-before:always}}
</style>\x3c/head>\x3cbody><div class="page">
<header class="tete"><img src="${LOGO}" alt="Synergie Sahel">${coord.length ? `<div class="coord">${coord.map(esc).join("<br>")}</div>` : ""}</header>
<div class="corps">${S.docRef ? `<p class="ref">Réf.&nbsp;: ${esc(S.docRef)}</p>` : ""}${body}</div>
${pied.length ? `<footer class="pied">${pied.map(esc).join(" &nbsp;·&nbsp; ")}</footer>` : ""}</div>\x3c/body>\x3c/html>`;
}
export const titre = (t) => `<h1>${esc(t)}</h1>`;
/**
 * Lieu, date et visa : bloc signature à gauche, place du cachet à droite (nom et fonction de la
 * signataire ; l'image de sa signature s'y ajoute à la validation, core/signature.js).
 */
export function signBlock(o, date = todayIso()) {
  return `<div class="visa"><div class="cachet" aria-hidden="true">Cachet</div><div class="visa-sig"><p class="fait">Fait à ${esc(o.ville)}, le ${dateDoc(date)}</p><div class="signer">${blocSignature(o)}</div></div></div>`;
}
/* Attestations et certificats (A4 paysage) */
export function genAttest(a) {
  const o = org(),
    { titre: title, paragraphes } = texteAttestation(a, o.nom);
  const ref = S.docRef;
  const body = `${titre(title)}${paragraphes.map((p) => `<p>${p}</p>`).join("")}${signBlock(o, S.attDate || todayIso())}`;
  return {
    title: `${title} – ${a.nom || ""}${ref ? " – " + ref.replace(/\//g, "-") : ""}`,
    html: docShell(title, body, true),
    body,
    hint: "",
  };
}
/* Lettre de recommandation (A4 portrait, présentation d'une lettre) */
export function genRecommandation(a) {
  const o = org(),
    { objet, destinataire, paragraphes } = texteRecommandation(a, o.nom),
    ref = S.docRef,
    body = `<p class="droite">${esc(o.ville)}, le ${dateDoc(S.attDate || todayIso())}</p>${destinataire ? `<p>${destinataire}</p>` : ""}<p class="objet">${objet}</p>${paragraphes.map((p) => `<p>${p}</p>`).join("")}<div class="lettre-sig">${blocSignature(o, "lettre")}</div>`,
    title = `Lettre de recommandation – ${a.nom || ""}${ref ? " – " + ref.replace(/\//g, "-") : ""}`;
  return { title, html: docShell(title, body), body, hint: "" };
}
/* Champ d'une fiche : sa valeur, ou une marque « À compléter » qui bloque la production du document. */
const blankDate = (v, lib) => (v ? dateDoc(v) : manque(lib));
function genDoc(kind, cid) {
  const c = S.team.find((t) => t.id === cid),
    k = S.rh[cid] || {},
    o = org();
  if (kind !== "notification")
    return genAttest({
      type: "certificat",
      civ: c.civ || "M.",
      nom: c.nom,
      fonction: k.poste || c.grade,
      start: k.start,
      end: k.end,
    });
  const ville = o.ville,
    today = dateDoc(todayIso());
  const note = `<p class="note">Modèle généré par l'Académie Synergie Sahel. À faire valider par un conseil juridique avant signature : il ne remplace pas l'examen de la réglementation applicable.</p>`;
  const title = `Notification de fin de contrat – ${c.nom}`,
    body = `${note}<p class="droite">${esc(ville)}, le ${today}</p><p><b>${esc(c.nom)}</b></p><p><b>Objet : arrivée à terme de votre contrat</b></p><p>Madame, Monsieur,</p><p>Nous vous informons que votre ${esc((k.type || "contrat").toLowerCase())}, conclu le ${blankDate(k.start, "date de début (fiche contractuelle)")}, prendra fin le <b>${blankDate(k.end, "date de fin (fiche contractuelle)")}</b> et ne sera pas renouvelé.</p><p>D'ici cette date, nous vous remercions d'assurer la passation de vos dossiers, de remettre votre fiche de capitalisation et de restituer le matériel et les accès du Cabinet. Un entretien de sortie vous sera proposé. Votre certificat de travail et votre solde de tout compte vous seront remis à la date de fin.</p><p>Nous vous remercions pour votre contribution aux missions du Cabinet.</p><p>Veuillez agréer, Madame, Monsieur, l'expression de nos salutations distinguées.</p><div class="lettre-sig">${blocSignature(o, "lettre")}</div><p class="mention">Reçu en main propre <span class="nb">le <span class="ligne"></span>,</span> <span class="nb">signature : <span class="ligne"></span></span></p>`;
  return { title, html: docShell(title, body), body };
}
export const REGT = {
  contrat: "Contrat",
  avenant: "Avenant de renouvellement",
  notification: "Lettre de fin de contrat",
  certificat: "Certificat de travail",
  stage: "Attestation de stage",
  travail: "Attestation de travail",
  formation: "Attestation de formation",
  recommandation: "Lettre de recommandation",
  offre: "Lettre d'offre",
  bulletin: "Bulletin de paie",
  honoraires: "État d'honoraires",
};
export function withRef(ref, fn) {
  S.docRef = ref;
  try {
    return fn();
  } finally {
    S.docRef = null;
  }
}
function nextRef(date) {
  const yr = (date || todayIso()).slice(0, 4),
    /* Registre et documents soumis : un numéro déjà donné ne resert jamais, même si son entrée au registre a disparu. */
    n = [...S.registre, ...Object.values(S.edites || {})]
      .filter((r) => String(r.ref).includes("/" + yr + "/"))
      .map((r) => Number(String(r.ref).split("/").pop()) || 0);
  return `SS/RH/${yr}/${String((n.length ? Math.max(...n) : 0) + 1).padStart(3, "0")}`;
}
/* Le numéro est pris par une création : si une autre personne l'a pris entre-temps, la base refuse,
   le registre est relu et le numéro suivant est essayé. */
async function registerDoc(meta) {
  let ref;
  for (let essai = 0; ; essai++) {
    const snap = await S.db.collection("registre").get();
    S.registre = snap.docs.map((d) => d.data());
    ref = nextRef(meta.date);
    try {
      await S.db.doc("registre/" + ref.replace(/\//g, "-")).create({
        ref,
        type: meta.type,
        cid: meta.cid || "",
        civ: meta.civ || "",
        nom: meta.nom || "",
        date: meta.date || todayIso(),
        objet: meta.objet || "",
        signe: false /* la signature vient de la validation (collection edites) */,
        par: S.uid || "",
        createdAt: new Date().toISOString(),
      });
      break;
    } catch (e) {
      if (e.code !== "exists" || essai === 9) throw e;
    }
  }
  logAct("registre", `${ref} · ${REGT[meta.type] || meta.type} · ${meta.nom || ""} · soumis à la validation`, meta.cid);
  return ref;
}
/**
 * Produit l'aperçu d'un document. Tant qu'une information obligatoire manque,
 * aucun aperçu n'est affiché : la liste des champs à compléter le remplace.
 */
export function produce(meta, build, after) {
  const d = build(),
    manquent = champsManquants(d.body);
  if (manquent.length) return showManques(d, manquent);
  showDocObj(d, { meta, build, after });
}
/** Remplace l'aperçu par la liste des informations manquantes (document non produit). */
export function showManques(d, manquent) {
  const out = $("#docOut");
  if (!out) return;
  S.lastDoc = null;
  const ident = !!document.getElementById("orgIdent"),
    cabinet = manquent.some((l) => /cabinet|signataire|ville de signature/.test(l));
  out.innerHTML = `<h2>${esc(d.title)}</h2><div class="banner" role="alert"><div><p style="margin:0 0 6px"><b>Document non produit : ${manquent.length === 1 ? "une information manque" : `${manquent.length} informations manquent`}.</b></p><ul style="margin:0 0 6px 18px;padding:0">${manquent.map((l) => `<li>${esc(l.charAt(0).toUpperCase() + l.slice(1))}</li>`).join("")}</ul><p style="margin:0">${cabinet ? `Les informations du cabinet se saisissent dans « Identité de l'employeur dans les documents »${ident ? ", plus bas sur cette page" : ", sur la page Documents ou Contrats"}. ` : ""}Les autres se complètent dans le formulaire ci-dessus ou dans la fiche de la personne (Équipe, Contrats).</p></div></div>${cabinet && ident ? `<div class="row" style="margin-bottom:10px"><button type="button" class="btn ghost" id="dIdent">Compléter l'identité</button></div>` : ""}`;
  const b = $("#dIdent");
  if (b)
    b.onclick = () => {
      const det = document.getElementById("orgIdent");
      det.open = true;
      det.scrollIntoView();
      const champ = det.querySelector("input");
      if (champ) champ.focus();
    };
  out.scrollIntoView();
}
/** Produit un document à partir de la fiche d'une personne. Contrats et avenants ont leur propre écran, lu à la demande. */
export function showDoc(kind, cid) {
  if (kind === "contrat" || kind === "avenant")
    return import("./contrat-ecran.js").then((m) => m.showContrat(kind, cid));
  const c = S.team.find((t) => t.id === cid) || {};
  produce({ type: kind, cid, nom: c.nom, civ: c.civ }, () => genDoc(kind, cid));
}
function holes(d) {
  return ((d && d.body) || "").match(/\[(À compléter|NOM|durée)[^\]]*\]/g)?.length || 0;
}
/** Soumet un document numéroté à la validation : il entre dans la collection edites, en attente. */
async function soumettre(ref, d, meta) {
  if (!aUnBloc(d.html)) throw { code: "sans-bloc" };
  await S.db.doc("edites/" + idEdite(ref)).set({
    ref,
    type: meta.type,
    cid: meta.cid || "",
    nom: meta.nom || "",
    titre: d.title,
    html: d.html,
    statut: "attente",
  });
}
const corpsDe = (html) => (String(html).match(/<div class="corps">([\s\S]*)<\/div>/) || ["", ""])[1];
/**
 * Enregistre le texte corrigé d'un document qui attend sa signature (ou renvoyé : il est alors soumis
 * de nouveau). E : le document tel qu'il a été ouvert. Si quelqu'un l'a changé ou signé depuis, rien
 * n'est écrit ; la base refuse de son côté toute modification d'un document signé.
 */
export async function corriger(ref, E, html) {
  const actuel = edite(ref);
  if (!actuel || actuel.html !== E.html || actuel.statut === "valide") throw { code: "change" };
  await S.db.doc("edites/" + idEdite(ref)).set({
    ref,
    type: E.type,
    cid: E.cid || "",
    nom: E.nom || "",
    titre: E.titre || "",
    html,
    statut: "attente",
  });
  logAct("registre", `${ref} · texte modifié avant signature`, E.cid);
}
/**
 * Remplace l'aperçu par le document modifiable. options : libelle du bouton, aide, fermer(), garder(retouches).
 * Tant qu'une saisie n'est pas gardée, une donnée reçue ne recharge pas la rubrique (S.dirty).
 */
export function modifier(zone, d, { libelle, aide, fermer, garder }) {
  zone.innerHTML = `<h2>${esc(d.title)}</h2><div class="banner info"><span>Cliquez dans un passage pour le corriger. Une ligne vide crée un paragraphe ; un passage vidé disparaît. ${esc(aide)}</span></div><div class="row" style="margin-bottom:10px"><button type="button" class="btn" id="rOk">${esc(libelle)}</button><button type="button" class="btn ghost" id="rNon">Annuler</button><span class="small" id="rMsg" role="status"></span></div><iframe id="rCadre" title="Document à modifier" sandbox="allow-same-origin" style="width:100%;max-width:1100px;height:640px;border:1px solid var(--line);background:#fff"></iframe>`;
  const cadre = $("#rCadre"),
    m = $("#rMsg"),
    ok = $("#rOk");
  let relever = () => [];
  S.docOuvert = null;
  S.dirty = true;
  const ajuster = () => (cadre.style.height = cadre.contentDocument.body.offsetHeight + 4 + "px");
  cadre.onload = () => {
    ajuster();
    relever = ouvrirRetouche(cadre, ajuster);
  };
  cadre.srcdoc = d.html;
  $("#rNon").onclick = () => {
    if (relever().length && !confirm("Abandonner vos corrections ?")) return;
    S.dirty = false;
    fermer();
  };
  ok.onclick = async () => {
    const R = relever();
    if (!R.length) {
      m.className = "small";
      m.textContent = "Aucune correction à enregistrer.";
      return;
    }
    const manquent = champsManquants(retoucher(d.html, R));
    if (manquent.length) {
      m.className = "err";
      m.textContent = `À compléter dans le texte : ${manquent.join(", ")}.`;
      return;
    }
    ok.disabled = true;
    try {
      await garder(R);
      S.dirty = false;
    } catch (e) {
      ok.disabled = false;
      m.className = "err";
      m.textContent =
        e && e.code === "change"
          ? "Ce document a été modifié ou signé entre-temps : copiez vos corrections, puis rouvrez-le."
          : messageErreur(e, "Modification refusée : réservée à l'administration.");
    }
  };
  zone.scrollIntoView();
}
const quand = (iso) => (iso ? dateDoc(String(iso).slice(0, 10)) : "");
/** Phrase sur l'état d'un document numéroté. */
function etatDocument(ref, E) {
  if (!E) return `Document numéroté sous la référence ${ref}, pas encore soumis à la validation de la gérante.`;
  if (E.statut === "valide") {
    const v = E.validation || {};
    return `Document validé le ${quand(v.at)} par ${v.nom || "la gérante"}${v.delegation ? ", pour la gérante et par délégation" : ""}. Référence ${ref}.`;
  }
  if (E.statut === "renvoye") {
    const r = E.renvoi || {};
    return `Document renvoyé le ${quand(r.at)} par ${r.nom || "la gérante"}${r.motif ? ` : ${r.motif}` : ""}. Corrigez la fiche puis soumettez-le de nouveau.`;
  }
  return `Document numéroté sous la référence ${ref}, en attente de la validation de la gérante. Il pourra être téléchargé une fois validé.`;
}
/**
 * Affiche un document dans #docOut. Sans référence : aperçu, puis numérotation et soumission.
 * Avec une référence : état de sa validation ; téléchargement et copie seulement une fois validé.
 */
export function showDocObj(d, job, ref, sansDefiler) {
  const out = $("#docOut");
  if (!out) return;
  S.docOuvert = { vue: S.view, d, job, ref, at: Date.now() };
  const draft = !!job && !ref,
    E = ref ? edite(ref) : null,
    valide = !!(E && E.statut === "valide"),
    vu = E ? { ...d, html: E.html, title: E.titre || d.title } : d;
  S.lastDoc = vu;
  const type = (E && E.type) || (job && job.meta.type) || "",
    modifiable = !valide && !!(draft || E) && peut("rh") && retouchable(type);
  let barre;
  if (draft)
    barre = `${holes(d) ? `<div class="banner">Document incomplet : ${pluriel(holes(d), "champ")} « [À compléter] ». Complétez l'identité de l'employeur et la fiche concernée avant de numéroter.</div>` : ""}<button type="button" class="btn" id="dReg" ${holes(d) ? "disabled" : ""} title="Numéroter et soumettre à la validation">Numéroter</button>`;
  else if (valide)
    barre = `<button type="button" class="btn" id="dPdf">Enregistrer PDF</button><button type="button" class="btn ghost" id="dSave" title="Télécharger le fichier .html">Télécharger</button><button type="button" class="btn ghost" id="dCopy">Copier</button>`;
  else if (ref && job && (!E || E.statut === "renvoye"))
    barre = `<button type="button" class="btn" id="dResub" title="Soumettre à la validation">Soumettre</button>`;
  else if (E && E.statut === "attente" && peut("documents.valider"))
    barre = `<a class="btn" href="${pathOf("signature")}" data-go="signature">Valider</a>`;
  else barre = "";
  if (draft && job.completer) barre += `<button type="button" class="btn ghost" id="dInfos">Informations</button>`;
  if (modifiable) barre += `<button type="button" class="btn ghost" id="dEdit">Modifier</button>`;
  const info = draft
    ? `Aperçu non numéroté. Vérifiez le contenu, puis numérotez : le document reçoit sa référence, s'inscrit au registre de ${esc(job.meta.nom || "la personne")} et attend la validation de la gérante, ou de la personne à qui elle a délégué sa signature.`
    : ref
      ? esc(etatDocument(ref, E))
      : "Aperçu.";
  out.innerHTML = `<h2>${esc(vu.title)}</h2><div class="banner ${valide ? "info" : ""}">${info}</div>${d.hint && (valide || draft) ? `<div class="banner info">${esc(d.hint)}</div>` : ""}<div class="row" style="margin-bottom:10px">${barre}<span class="small" id="dMsg"></span></div>${valide ? `<p class="small muted" style="margin:0 0 8px">« Enregistrer PDF » ouvre la fenêtre d'impression : choisissez « Enregistrer au format PDF » comme destination, format A4, sans réduire l'échelle. Le PDF reprend la mise en page de l'aperçu, découpée en pages A4. Dans Chrome et Edge, décochez « En-têtes et pieds de page » : l'adresse du cabinet et les numéros de page s'impriment alors dans la marge du bas. Sur téléphone, le document s'ouvre dans un nouvel onglet : Partager, puis Imprimer. Le fichier .html contient ses polices : il s'ouvre et s'imprime de la même façon sans connexion.</p>` : ""}<iframe id="dFrame" title="Aperçu du document" sandbox="allow-same-origin" style="width:100%;max-width:1100px;height:640px;border:1px solid var(--line);border-radius:8px;background:#fff"></iframe>${job && job.controles ? job.controles.html() : ""}`;
  if (job && job.controles) job.controles.lier();
  if (draft && job.completer) $("#dInfos").onclick = job.completer;
  const fr_ = $("#dFrame");
  fr_.srcdoc = vu.html;
  fr_.onload = () => {
    try {
      fr_.style.height = fr_.contentDocument.documentElement.scrollHeight + 20 + "px";
    } catch (e) {}
  };
  if (modifiable)
    $("#dEdit").onclick = () =>
      modifier(out, vu, {
        libelle: E && E.statut === "renvoye" ? "Soumettre" : "Enregistrer",
        aide: ref
          ? "Le document garde son numéro et reste en attente de signature."
          : "Le document n'est pas encore numéroté : vos corrections sont gardées à la numérotation.",
        fermer: () => showDocObj(d, job, ref, true),
        garder: async (retouches) => {
          const nd = { ...vu, html: retoucher(vu.html, retouches) };
          nd.body = corpsDe(nd.html);
          if (!ref) {
            const produire = job.build;
            const build = () => {
              const x = produire(),
                html = retoucher(x.html, retouches);
              return { ...x, html, body: corpsDe(html) };
            };
            return showDocObj(nd, { ...job, build }, null, true);
          }
          await corriger(ref, E, nd.html);
          showDocObj(nd, job && { ...job, build: () => nd }, ref, true);
        },
      });
  const echec = (m, e) => {
    m.className = "err";
    m.textContent =
      e && e.code === "sans-bloc"
        ? "Ce document n'a pas de bloc signature : il ne peut pas être soumis."
        : messageErreur(e, "Soumission refusée : réservée à l'administration.");
  };
  if (draft) {
    $("#dReg").onclick = async () => {
      const m = $("#dMsg");
      $("#dReg").disabled = true;
      let r;
      try {
        r = await registerDoc(job.meta);
      } catch (e) {
        m.className = "err";
        m.textContent = messageErreur(e, "Inscription refusée : réservé à la direction.");
        $("#dReg").disabled = false;
        return;
      }
      try {
        if (job.after) await job.after(r);
      } catch (e) {
        /* Numéro pris, mais la fiche liée (bulletin) ne le porte pas : le dire au lieu de continuer en silence. */
        m.className = "err";
        m.textContent = `Document numéroté ${r}, mais la fiche n'a pas été mise à jour. ${messageErreur(e, "Droits insuffisants.")}`;
        return;
      }
      try {
        await soumettre(r, withRef(r, job.build), job.meta);
      } catch (e) {
        showDocObj(withRef(r, job.build), job, r);
        echec($("#dMsg"), e);
        return;
      }
      showDocObj(withRef(r, job.build), job, r);
    };
    if (!sansDefiler) out.scrollIntoView();
    return;
  }
  const rs = $("#dResub");
  if (rs)
    rs.onclick = async () => {
      const m = $("#dMsg");
      rs.disabled = true;
      try {
        await soumettre(ref, withRef(ref, job.build), job.meta);
        showDocObj(withRef(ref, job.build), job, ref, true);
      } catch (e) {
        echec(m, e);
        rs.disabled = false;
      }
    };
  if (!valide) {
    if (!sansDefiler) out.scrollIntoView();
    return;
  }
  d = vu;
  $("#dPdf").onclick = async () => {
    const m = $("#dMsg"),
      b = $("#dPdf");
    /* Sur téléphone, l'onglet s'ouvre pendant le clic (sinon le navigateur le bloque), puis reçoit le document. */
    const onglet = ecranTactile() ? window.open("", "_blank") : null;
    b.disabled = true;
    m.className = "small";
    m.textContent = "Préparation de l'impression…";
    try {
      const mode = await imprimer(d, onglet);
      m.textContent =
        mode === "onglet"
          ? "Document ouvert dans un nouvel onglet : Partager, puis Imprimer ou Enregistrer en PDF."
          : "";
    } catch (e) {
      if (onglet) onglet.close();
      m.className = "err";
      m.textContent =
        "Impression impossible dans ce navigateur : téléchargez le fichier .html, ouvrez-le, puis Imprimer.";
    } finally {
      b.disabled = false;
    }
  };
  $("#dSave").onclick = async () => {
    const m = $("#dMsg");
    const dl = await use("downloads");
    if (!dl) {
      m.className = "err";
      m.textContent = "Téléchargement indisponible ici : utilisez Copier.";
      return;
    }
    try {
      await dl.save({
        filename: nomFichier(d.title, "html"),
        data: await documentAutonome(d.html),
      });
      m.className = "saved";
      m.textContent = "Fichier enregistré.";
    } catch (e) {
      m.className = "err";
      m.textContent =
        e && e.code === "declined" ? "Téléchargement annulé." : "Téléchargement impossible : utilisez Copier.";
    }
  };
  $("#dCopy").onclick = async () => {
    const m = $("#dMsg");
    let txt;
    try {
      txt = fr_.contentDocument.body.innerText;
    } catch (e) {
      const x = document.createElement("div");
      x.innerHTML = d.body;
      txt = x.textContent;
    }
    try {
      await navigator.clipboard.writeText(txt);
      m.className = "saved";
      m.textContent = "Texte copié.";
    } catch (e) {
      m.className = "err";
      m.textContent = "Copie refusée par le navigateur : utilisez le téléchargement.";
    }
  };
  if (!sansDefiler) out.scrollIntoView();
}
/* Après un nouveau rendu de la rubrique, le document ouvert reste affiché avec son état à jour. */
registerBinder(ORDRE_LIAISONS.documentOuvert, function bindDocumentOuvert() {
  const o = S.docOuvert,
    out = $("#docOut");
  if (!o || o.vue !== S.view || !out || out.innerHTML) return;
  /* Formulaire d'un contrat : il revient, sauf si une autre personne a été choisie entre-temps. */
  if (o.rouvrir) return o.vue === "contrats" && S.csel !== o.cid ? undefined : o.rouvrir();
  /* Un aperçu non numéroté ne revient que dans les deux minutes (nouveau rendu pendant la lecture). */
  if (!o.ref && Date.now() - o.at > 120000) return;
  showDocObj(o.d, o.job, o.ref, true);
});

/** Bouton « document suivant » sous un document produit. */
export function bindDocumentSuivant() {
  document.querySelectorAll("[data-nextdoc]").forEach(
    (el) =>
      (el.onclick = () => {
        const [kind, cid] = el.dataset.nextdoc.split("|");
        S.next = null;
        showDoc(kind, cid);
        const o = $("#docOut");
        if (o) window.scrollTo(0, o.getBoundingClientRect().top + window.scrollY - 20);
      }),
  );
}
