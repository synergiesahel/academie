/**
 * Comptabilité · documents d'achat
 * Expression de besoins, PV comparatif, bon de commande, autocertification,
 * PV de réception, ordre de paiement. Chaque document porte la mention
 * « document électronique » et un code tiré au hasard ; la base garde le texte
 * sous ce code, avec son auteur, sa date et son empreinte, et refuse qu'on le
 * modifie. La mise en page (docShell) s'ajoute à l'affichage.
 */
import { S } from "../../core/state.js";
import { docShell, titre } from "../documents/generation.js";
import { org } from "../talents/service.js";
import { delaiContestation } from "./circuits.js";
import { ACCORD, codeAuHasard, exigences, montantEnLettres, offreRetenue, totalLignes } from "./regles-achats.js";
import { esc, fcfa, fr, libelleDe, nomCompte, nomDe, nu, todayIso } from "./service.js";

export const kv = (L) =>
  `<table class="kv"><tbody>${L.filter((x) => x[1])
    .map(([k, v]) => `<tr><td class="k">${k}</td><td>${esc(v)}</td></tr>`)
    .join("")}</tbody></table>`;
const nb = (n) => nu(n);
export const somme = (m) => `${montantEnLettres(m)} francs CFA (${fcfa(m)})`;
const lignes = (a, retenue = false) => {
  const o = retenue && offreRetenue(a),
    t = totalLignes(a.lignes);
  return `<table class="pt"><thead><tr><th>N°</th><th>Désignation</th><th>Quantité</th><th>Prix unitaire</th><th>Total</th></tr></thead><tbody>${a.lignes
    .map(
      (l, i) =>
        `<tr><td>${i + 1}</td><td>${esc(l.lib)}</td><td class="r">${String(l.qte).replace(".", ",")}</td><td class="r">${nb(l.pu)}</td><td class="r">${nb(Math.round(l.qte * l.pu))}</td></tr>`,
    )
    .join(
      "",
    )}<tr class="tot"><td colspan="4">Total estimé</td><td class="r">${nb(t)}</td></tr>${o ? `<tr class="tot"><td colspan="4">Montant de l'offre retenue</td><td class="r">${nb(o.montant)}</td></tr>` : ""}</tbody></table>`;
};
/** Zones de signature à la main : [fonction, nom]. */
export const signatures = (L) =>
  `<div class="signatures"><p>Fait à ${esc(org().ville)}, le ${fr(todayIso())}</p>${[0, 2, 4]
    .filter((i) => L[i])
    .map(
      (i) =>
        `<table class="sig"><tr>${[L[i], L[i + 1]].map((x) => `<td>${x ? `${esc(x[0])}<span class="zone"></span><span class="sl"></span><b>${esc(x[1] || "")}</b>` : ""}</td>`).join("")}</tr></table>`,
    )
    .join("")}</div>`;
const ref = (a) => [
  ["Dossier", a.numero],
  ["Objet", a.objet],
  ["Projet", a.projet],
  ["Bailleur", (exigences(S.compta.cfg.regles, a).bailleur || {}).nom],
  ["Accord du bailleur", ((a.pieces || {})[ACCORD] || {}).ref],
];
const autorise = (a) =>
  a.autorisePar
    ? `<p>Achat autorisé dans l'Académie par ${esc(nomDe(a.autorisePar))}, le ${fr(a.autoriseLe.slice(0, 10))}.</p>`
    : "";

export const MODELES = {
  "Expression de besoins": (a) =>
    kv([...ref(a), ["Imputation", libelleDe(a.categorie)], ["Date souhaitée", a.pourLe && fr(a.pourLe)]]) +
    `<h2>Besoin</h2><p>${esc(a.motif)}</p>` +
    lignes(a) +
    `<p>Montant estimé : ${somme(totalLignes(a.lignes))}.</p>` +
    signatures([
      ["Demande", a.demandeur],
      ["Vérification", ""],
    ]),
  "PV comparatif": (a) => {
    const o = offreRetenue(a),
      E = exigences(S.compta.cfg.regles, a);
    return (
      kv(ref(a)) +
      `<h2>Indépendance</h2><p>Chaque membre de la commission déclare, avant la comparaison, n'avoir aucun intérêt personnel, familial ou financier chez un soumissionnaire, et garder les offres confidentielles. Un membre qui a un lien le déclare ci-dessous et se retire.</p><p>Liens déclarés : <span class="ligne"></span></p><h2>Comparaison</h2><table class="pt"><thead><tr><th>N°</th><th>Fournisseur</th><th>Détails</th><th>Prix total</th><th>Observations</th></tr></thead><tbody>${(
        a.offres || []
      )
        .map(
          (x, i) =>
            `<tr><td>${i + 1}</td><td>${esc(x.fournisseur)}</td><td>${esc(x.details || "")}</td><td class="r">${nb(x.montant)}</td><td>${x === o ? "Offre retenue" : ""}</td></tr>`,
        )
        .join(
          "",
        )}</tbody></table><h2>Conclusion</h2><p>Après comparaison des offres, la commission retient ${o ? `l'offre de ${esc(o.fournisseur)}, pour ${somme(o.montant)}` : "[À compléter : offre retenue]"}.${a.justification ? ` Raison du choix : ${esc(a.justification)}` : ""}</p>${E.derogation ? `<p>Dérogation au nombre d'offres (${E.offres}) : ${esc(a.derogation)}</p>` : ""}` +
      signatures([
        ["Membre de la commission", ""],
        ["Membre de la commission", ""],
        ["Membre de la commission", ""],
      ])
    );
  },
  "Avis aux candidats": (a) => {
    const o = offreRetenue(a),
      n = delaiContestation(S.compta.cfg.regles, a);
    return (
      kv([...ref(a).slice(0, 3), ["Destinataires", (a.offres || []).map((x) => x.fournisseur).join(", ")]]) +
      `<p>${esc(org().nom)} a comparé les ${(a.offres || []).length} offres reçues pour cet achat. L'offre retenue est celle de ${o ? `${esc(o.fournisseur)}, pour ${somme(o.montant)}` : "[À compléter : offre retenue]"}.</p><p>Un candidat peut demander par écrit les raisons du rejet de son offre${n ? `, ou contester ce choix dans les ${n} jours ouvrables, du lundi au vendredi, qui suivent l'envoi de cet avis. La commande n'est signée qu'après ce délai et une réponse écrite à chaque contestation` : ""}.</p><p>Le même avis est envoyé le même jour à tous les candidats.</p>` +
      signatures([["Pour le cabinet", ""]])
    );
  },
  "Bon de commande": (a) => {
    const o = offreRetenue(a) || { fournisseur: a.fournisseur || "[À compléter : fournisseur]" },
      c = a.commande || {},
      E = exigences(S.compta.cfg.regles, a);
    return (
      kv([
        ...ref(a),
        ["Fournisseur", o.fournisseur],
        ["Livraison", [c.lieu, c.livraison && `au plus tard le ${fr(c.livraison)}`].filter(Boolean).join(", ")],
      ]) +
      lignes(a, true) +
      `<p>Le présent bon de commande est arrêté à la somme de ${somme(a.montant)}.</p><h2>Conditions</h2><ul><li>Paiement par ${a.mode.toLowerCase()}, ${a.avance ? "avec l'avance convenue" : "après réception conforme"}, sur facture originale portant le numéro ${esc(a.numero)} et bon de livraison signé.</li>${c.garantie ? `<li>Garantie : ${esc(c.garantie)}.</li>` : ""}<li>Les articles non conformes à la commande sont refusés et remplacés aux frais du fournisseur.</li><li>Le fournisseur s'interdit toute fraude, corruption, entente et tout harcèlement, et déclare tout conflit d'intérêts. Un manquement annule la commande.</li>${E.conservation ? `<li>Les pièces de cette commande sont conservées ${E.conservation} ans et présentées en cas d'audit.</li>` : ""}${(
        (E.bailleur && E.bailleur.clauses) ||
        ""
      )
        .split("\n")
        .filter((x) => x.trim())
        .map((x) => `<li>${esc(x.trim())}</li>`)
        .join("")}</ul>` +
      autorise(a) +
      signatures([
        ["Pour le cabinet", ""],
        ["Pour le fournisseur, bon reçu et accepté", o.fournisseur],
      ])
    );
  },
  Autocertification: (a) =>
    kv([...ref(a), ["Fournisseur", (offreRetenue(a) || {}).fournisseur || a.fournisseur]]) +
    `<p>Le fournisseur soussigné certifie que, pour ce marché :</p><ul><li>ni lui, ni ses dirigeants, ni ses sous-traitants ne font l'objet d'une exclusion ou d'une suspension par un bailleur ou une autorité publique ;</li><li>aucune condamnation pour fraude, corruption, blanchiment ou exploitation sexuelle ne les concerne ;</li><li>il n'a ni versé ni promis d'avantage pour obtenir ce marché ;</li><li>il n'a pas de conflit d'intérêts, ou l'a déclaré ci-dessous ;</li><li>il garde ses pièces et accepte un contrôle du cabinet ou du bailleur.</li></ul><p>Déclarations éventuelles : <span class="ligne"></span></p>` +
    signatures([["Pour le fournisseur, nom, fonction et cachet", ""]]),
  "PV de réception": (a) => {
    const r = a.reception || {};
    return (
      kv([
        ...ref(a),
        ["Fournisseur", (offreRetenue(a) || {}).fournisseur || a.fournisseur],
        ["Reçu le", fr(r.date)],
        ["Bon de livraison", r.bl],
      ]) +
      lignes(a, true) +
      `<p>Contrôle fait à la réception : quantités, qualité et conformité à la commande du ${fr((a.commande || {}).date)}. Résultat : conforme.</p>${r.observations ? `<p>Observations : ${esc(r.observations)}</p>` : ""}` +
      signatures([
        ["Réception", r.par],
        ["Contrôle", ""],
      ])
    );
  },
  "Ordre de paiement": (a) => {
    const E = exigences(S.compta.cfg.regles, a),
      O = S.compta.ops.filter((x) => x.achat === a.id || (x.facture && (facture(x.facture) || {}).achat === a.id)),
      F = S.compta.factures.filter((f) => f.achat === a.id);
    return (
      kv([
        ...ref(a),
        ["Bénéficiaire", (offreRetenue(a) || {}).fournisseur || a.fournisseur],
        ["Factures", F.map((f) => f.numero).join(", ")],
        ["Mode", a.mode],
        ["Compte", O.length ? nomCompte(O[O.length - 1].compte) : ""],
      ]) +
      `<div class="net"><span>Montant autorisé</span><span>${fcfa(a.montant)}</span></div><p>Soit ${somme(a.montant)}.</p>` +
      autorise(a) +
      (E.pieces.length
        ? `<h2>Pièces du dossier</h2><ul>${E.pieces.map((p) => `<li>${esc(p)} : ${(a.pieces || {})[p] ? "au dossier" : "manquante"}</li>`).join("")}</ul>`
        : "") +
      signatures([
        ["Établi par", ""],
        ["Ordonnancement", ""],
      ])
    );
  },
};
const facture = (id) => S.compta.factures.find((f) => f.id === id);

/** Documents possibles à chaque étape du dossier. */
export function documentsDe(a) {
  const L = ["Expression de besoins"],
    apres = ["Autorisée", "Commandée", "Reçue"].includes(a.statut);
  if ((a.offres || []).length > 1) L.push("PV comparatif");
  if (apres && (a.offres || []).length > 1) L.push("Avis aux candidats");
  if (a.statut === "Commandée" || a.statut === "Reçue") L.push("Bon de commande");
  if (apres) L.push("Autocertification");
  if (a.statut === "Reçue") L.push("PV de réception");
  if (apres) L.push("Ordre de paiement");
  return L;
}

export const mention = (code) =>
  `<p class="note"><b>Document électronique</b> édité dans l'Académie de Synergie Sahel. Code de vérification : <b class="nb">${code}</b>. Le texte enregistré sous ce code fait foi ; le cabinet le vérifie sur demande.</p>`;
/** Enregistre un texte sous un nouveau code ; rend ce code. `liens` : dossier auquel le document appartient. */
export async function enregistrerDocument(modele, dossier, corps, liens) {
  const code = codeAuHasard(),
    html = titre(modele) + corps + mention(code);
  await S.db.doc("pieces/" + code).create({ titre: `${modele} ${dossier}`, modele, dossier, html, ...liens });
  return code;
}
/** Produit et enregistre un document d'achat ; rend son code. */
export const editer = (a, modele) => enregistrerDocument(modele, a.numero, MODELES[modele](a), { achat: a.id });
/** Document affichable et imprimable à partir du texte enregistré. */
export const affichage = (p) => ({ title: `${p.titre} ${p.id}`, html: docShell(p.titre, p.html) });
