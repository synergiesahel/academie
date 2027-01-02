/**
 * Documents et paie · modèles de contrat
 * Le texte des contrats n'est pas dans ce dépôt public : il est lu dans la base
 * (collection « modeles », réservée à l'administration). Ce module le remplit avec la
 * fiche contractuelle, l'identité de l'employeur et la saisie propre au contrat.
 *
 * Écriture d'un modèle, ligne par ligne :
 *   # annexe   ## article   - puce   |= en-têtes | …   | case | …   |: libellé | valeur
 *   {{champ}}  valeur, ou marque « À compléter » qui bloque la production ; {{_}} : à écrire à la main
 *   **gras**   [[champ:texte]]  [[!champ:texte]]  [[champ=valeur:texte]]  [[champ!=valeur:texte]] : texte sous condition
 *   @page  @signatures Partie ; Tiers  @zones Gauche ; Droite  @clauses  @livrables  @bordereau  @echeancier  @inclure modèle
 * Module sans état (tests/contrat-modele.test.js).
 */
import { dureeEnMois, manque } from "../../core/cabinet.js";
import { addDays, dateDoc, esc, fcfa } from "../../core/format.js";
import { montantEnLettres } from "../../core/montant.js";
import { blocSignature } from "../../core/signature.js";

export const CONSULTANT = "Contrat de consultant",
  PRESTATION = "Contrat de prestation de services",
  CDD = "Contrat à durée déterminée",
  CDI = "Contrat à durée indéterminée";
/** Modèle de chaque type de contrat. */
export const MODELE_DE = { [CDD]: "cdd", [CDI]: "cdi", [CONSULTANT]: "consultant", [PRESTATION]: "prestation" };

const LIGNE = `<span class="ligne"></span>`;
const plein = (v) => v != null && String(v).trim() !== "";
const nombre = (v) => Number(String(v ?? "").replace(/[\s\u00a0\u202f]/g, "")) || 0;
/** « deux cent mille francs CFA (200 000 FCFA) » */
const somme = (n) => `${montantEnLettres(Math.round(n))} francs CFA (${fcfa(n)})`;

/* Dernier jour possible d'une durée de n mois : du 15 janvier, six mois finissent le 14 juillet. */
function termeMaximal(debut, n) {
  const [y, m, j] = debut.split("-").map(Number),
    dernier = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate(),
    d = new Date(Date.UTC(y, m - 1 + n, Math.min(j, dernier)));
  return j > dernier ? d.toISOString().slice(0, 10) : addDays(d.toISOString().slice(0, 10), -1);
}
/** La période dépasse-t-elle n mois ? */
export const depasse = (debut, fin, n) => !!debut && !!fin && fin > termeMaximal(debut, n);

/** Lignes d'une saisie en colonnes séparées par des points-virgules. */
export const lignes = (t) =>
  String(t || "")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => l.split(";").map((x) => x.trim()));
const jourIso = (s) => {
  const f = String(s || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = f ? `${f[3]}-${f[2].padStart(2, "0")}-${f[1].padStart(2, "0")}` : String(s || "");
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : "";
};
const totalBordereau = (t) => lignes(t).reduce((s, [, , q, pu]) => s + nombre(q) * nombre(pu), 0);

/** Période que décrit un avenant : elle suit le terme en cours. */
const suite = (k) => ({ debut: k.end ? addDays(k.end, 1) : "", fin: k.renewedTo || "" });
const debutDe = (k) => k.debutPeriode || k.start || "";

/* Forme des honoraires d'un consultant : au forfait ou au temps passé, jamais au mois. */
const honorairesDe = (k) =>
  k.modePaie === "Par livrable" || k.periode === "mission" ? "forfait" : k.periode === "jour" ? "temps" : "";

/** Valeurs proposées, tant que la personne n'a rien saisi : elles viennent de la fiche, de l'identité ou du modèle. */
function proposees(cle, ctx) {
  const { k, o, contratInitial } = ctx,
    fin = cle === "avenant" ? suite(k).fin : k.end,
    etranger = plein(ctx.saisie.nationalite) && !/^tchadien/i.test(ctx.saisie.nationalite.trim());
  return {
    ...Object.fromEntries(
      ["decision", "donnees", "vRI", "vCode", "vPseas", "vPahs", "vNote"].map((x) => [x, o.contrats[x]]),
    ),
    visa: k.start && fin ? (depasse(k.start, fin, 6) || etranger ? "Obligatoire" : "Dispensé") : "",
    anciennete: k.start,
    mission: k.poste,
    debut: debutDe(k),
    fin: k.end,
    contratRef: contratInitial && contratInitial.ref,
    contratDate: contratInitial && contratInitial.date,
    livrables: (k.livrables || []).map((l) => [l.lib, "", l.echeance || "", l.montant].join(" ; ")).join("\n"),
  };
}

/**
 * Valeurs d'un contrat. ctx : k (fiche), c (personne), o (identité), ref, aujourdhui, saisie, contratInitial.
 * Rend { v } (valeurs brutes, pour le formulaire et les conditions) et { h } (texte du document).
 */
export function valeurs(cle, modele, ctx) {
  const { k, c, o } = ctx,
    P = proposees(cle, ctx),
    v = {
      teletravail: k.regime && k.regime !== "Présentiel" ? "Oui" : "",
      honoraires: honorairesDe(k),
      teleJours: k.teleJours,
    };
  for (const f of modele.champs) {
    const s = ctx.saisie[f.id];
    v[f.id] = plein(s) ? s : plein(P[f.id]) ? P[f.id] : (f.d ?? "");
  }
  const fiche = (x, lib) => (plein(x) ? esc(x) : manque(`${lib} (fiche contractuelle)`)),
    jour = (x, lib) => (x ? dateDoc(x) : manque(`${lib} (fiche contractuelle)`)),
    ident = (x, lib) => (plein(x) ? esc(x) : manque(`${lib} (identité de l'employeur)`)),
    rem = Number(k.remuneration) || 0,
    argent = (n) => (n > 0 ? somme(n) : manque("rémunération (fiche contractuelle)")),
    forfait = lignes(v.livrables).reduce((t, l) => t + nombre(l[3]), 0),
    mme = c.civ === "Mme",
    av = suite(k);
  const h = {
    _: LIGNE,
    numero: ctx.ref ? esc(ctx.ref) : "(donné à la numérotation)",
    autorisation: ident(o.contrats.autorisation, "autorisation de l'association"),
    siege: ident(o.siege, "siège"),
    nif: ident(o.contrats.nif, "NIF de l'association"),
    cnps: ident(o.contrats.cnps, "numéro CNPS de l'association"),
    representant: esc(o.representant),
    qualite: esc(o.qualiteContrat),
    qualiteAv: `sa ${esc(o.qualiteContrat)}`,
    ville: esc(o.ville),
    aujourdhui: dateDoc(ctx.aujourdhui),
    nom: esc(c.nom || ""),
    e: c.civ ? (mme ? "e" : "") : "(e)",
    eRep: "(e)",
    poste: fiche(k.poste, "poste"),
    lieu: fiche(k.lieu, "lieu de travail"),
    immat: plein(k.immat) ? esc(k.immat) : "en cours d'attribution",
    nifPersonne: plein(k.immat) ? esc(k.immat) : "en cours d'attribution",
    essai: fiche(k.essai, "période d'essai"),
    preavis: fiche(k.preavis, "préavis"),
    teleJours: fiche(k.teleJours, "jours de télétravail"),
    debut: jour(debutDe(k), "date de début"),
    fin: jour(k.end, "date de fin"),
    dureeMois: esc(dureeEnMois(debutDe(k), k.end)) || manque("dates du contrat (fiche contractuelle)"),
    salaire: argent(rem),
    tarifJour: argent(rem),
    plafond: nombre(v.nbJours) ? argent(rem * nombre(v.nbJours)) : manque("nombre de jours au plus"),
    montantForfait: forfait ? somme(forfait) : manque("montant des livrables"),
    prixHT: totalBordereau(v.bordereau) ? somme(totalBordereau(v.bordereau)) : manque("bordereau des prix"),
    ancienTerme: jour(k.end, "date de fin"),
    debutAv: jour(av.debut, "date de fin"),
    finAv: jour(av.fin, "fin du renouvellement"),
    mois: esc(dureeEnMois(av.debut, av.fin)) || manque("durée du renouvellement"),
    total: esc(dureeEnMois(k.start, av.fin)) || manque("durée totale"),
  };
  for (const f of modele.champs) {
    const x = v[f.id];
    if (f.si && !condition(f.si, v)) continue;
    h[f.id] = !plein(x)
      ? manque(f.lib.charAt(0).toLowerCase() + f.lib.slice(1))
      : f.t === "date"
        ? dateDoc(x)
        : esc(String(x).trim()).replace(/\n+/g, "<br>");
  }
  return { v, h };
}

/** Condition « champ », « !champ », « champ=valeur » ou « champ!=valeur ». */
export function condition(t, v) {
  const m = t.match(/^(!?)(\w+)(?:(!?=)(.*))?$/);
  if (!m) return false;
  const x = v[m[2]];
  if (!m[3]) return plein(x) !== !!m[1];
  return (String(x ?? "") === m[4]) === (m[3] === "=");
}

/** Texte d'une ligne : conditions, gras et champs. Le texte du modèle est toujours échappé. */
function texte(t, { v, h }, vierge) {
  const utile = (vierge ? t.replace(/\]\]\[\[/g, "]] ou [[") : t).replace(
    /\[\[(!?\w+(?:!?=[^:\]]*)?):((?:(?!\]\]).)*)\]\]/g,
    (_, c, x) => (vierge || condition(c, v) ? x : ""),
  );
  return esc(utile.replace(/ {2,}/g, " ").trim())
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\{\{(\w+)\}\}(\.?)/g, (_, id, point) => {
      if (vierge) return LIGNE + point;
      const x = id in h ? h[id] : manque(id);
      /* Une saisie terminée par un point, suivie du point de la phrase : un seul. */
      return (point ? x.replace(/\.$/, "") : x) + point;
    });
}

const tableau = (tete, L, classes = []) =>
  `<table class="pt"><tr>${tete.map((x, i) => `<th${classes[i] ? ` class="${classes[i]}"` : ""}>${esc(x)}</th>`).join("")}</tr>${L.map((l) => `<tr${l.tot ? ' class="tot"' : ""}>${(l.tot || l).map((x, i) => `<td${classes[i] ? ` class="${classes[i]}"` : ""}>${x}</td>`).join("")}</tr>`).join("")}</table>`;
const ou = (x, lib) => (plein(x) ? esc(x) : manque(lib)),
  ouDate = (x, lib) => (jourIso(x) ? dateDoc(jourIso(x)) : manque(lib)),
  ouMontant = (x, lib) => (nombre(x) ? fcfa(nombre(x)) : manque(lib));

const TABLES = {
  livrables({ v }) {
    const L = lignes(v.livrables),
      temps = v.honoraires === "temps",
      T = L.map(([lib, crit, date, mt], i) => {
        const n = `livrable ${i + 1}`;
        return [
          ou(lib, `${n} : intitulé`),
          ou(crit, `${n} : critères de validation`),
          ouDate(date, `${n} : date de remise`),
          temps ? "au temps passé" : ouMontant(mt, `${n} : montant`),
        ];
      });
    if (!L.length) return `<p>${manque("livrables")}</p>`;
    if (!temps) T.push({ tot: ["Total", "", "", fcfa(L.reduce((t, l) => t + nombre(l[3]), 0))] });
    return tableau(["Livrable", "Critères de validation", "Remise", "Montant brut"], T, ["", "", "", "r"]);
  },
  bordereau({ v }) {
    const L = lignes(v.bordereau),
      ht = totalBordereau(v.bordereau),
      T = L.map(([lib, unite, q, pu, date], i) => {
        const n = `prestation ${i + 1}`;
        return [
          ou(lib, `${n} : intitulé`),
          ou(unite, `${n} : unité`),
          ou(q, `${n} : quantité`),
          ouMontant(pu, `${n} : prix unitaire`),
          fcfa(nombre(q) * nombre(pu)),
          ouDate(date, `${n} : date de livraison`),
        ];
      });
    if (!L.length) return `<p>${manque("bordereau des prix")}</p>`;
    for (const [l, m] of [
      ["Total hors taxes", ht],
      ["Taxes applicables", nombre(v.montantTaxes)],
      ["Total à payer", ht + nombre(v.montantTaxes)],
    ])
      T.push({ tot: [l, "", "", "", fcfa(m), ""] });
    return tableau(["Prestation", "Unité", "Quantité", "Prix unitaire HT", "Total HT", "Livraison"], T, [
      "",
      "",
      "r",
      "r",
      "r",
      "",
    ]);
  },
  echeancier({ v }) {
    const L = lignes(v.echeancier);
    if (!L.length) return `<p>${manque("échéancier de paiement")}</p>`;
    return tableau(
      ["Échéance", "Condition", "Montant"],
      L.map(([e, c, m], i) => [
        ou(e, `échéance ${i + 1}`),
        ou(c, `échéance ${i + 1} : condition`),
        ouMontant(m, `échéance ${i + 1} : montant`),
      ]),
      ["", "", "r"],
    );
  },
};

const espace = (titre, nom) => `${titre}<span class="zone"></span><span class="sl"></span><b>${nom || "&nbsp;"}</b>`;

/**
 * Corps du document. options : inclus (modèles cités par @inclure), vierge (formulaire à remplir à la main).
 * entreprise : la partie est représentée par une personne.
 */
export function corps(modele, V, ctx, { inclus = {}, vierge = false } = {}) {
  const H = [],
    { v, h } = V,
    tx = (t) => texte(t, V, vierge),
    partie = h.representantEntreprise || h.nom;
  let liste = false,
    table = null;
  const clore = () => {
    if (liste) H.push("</ul>");
    if (table) H.push("</table>");
    liste = false;
    table = null;
  };
  /* Le lieu, la date et le paragraphe qui précède restent sur la même page que les signatures :
     une page de signature ne se détache pas du texte signé. */
  const signatures = (t) => {
    const avant = [];
    while (avant.length < 2 && H.length && H.at(-1).startsWith("<p>")) avant.unshift(H.pop());
    H.push(`<div class="signatures">${avant.join("")}${t}</div>`);
  };
  for (const brute of modele.texte.split("\n")) {
    /* Espaces insécables : ni « : » ni guillemet seul en début de ligne. */
    const l = brute
        .trim()
        .replace(/ (?=[:;!?»])/g, "\u00a0")
        .replace(/« /g, "«\u00a0"),
      cases = (s) => s.split("|").map((x) => x.trim());
    if (!l) continue;
    if (!/^\|/.test(l) || (table && /^\|[=:]/.test(l) && !l.startsWith(table))) if (table) clore();
    if (!l.startsWith("- ") && liste) clore();
    if (l.startsWith("|=")) {
      H.push(
        `<table class="pt"><tr>${cases(l.slice(2))
          .map((x) => `<th>${tx(x)}</th>`)
          .join("")}</tr>`,
      );
      table = "|";
    } else if (l.startsWith("|:")) {
      if (!table) H.push(`<table class="pt fiche">`);
      table = "|:";
      const [a, b] = cases(l.slice(2));
      H.push(`<tr><th>${tx(a)}</th><td>${tx(b)}</td></tr>`);
    } else if (l.startsWith("|"))
      H.push(
        `<tr>${cases(l.slice(1))
          .map((x) => `<td>${x ? tx(x) : "&nbsp;"}</td>`)
          .join("")}</tr>`,
      );
    else if (l.startsWith("# ")) H.push(`<h1>${tx(l.slice(2))}</h1>`);
    else if (l.startsWith("## ")) H.push(`<h2>${tx(l.slice(3))}</h2>`);
    else if (l.startsWith("- ")) {
      if (!liste) H.push("<ul>");
      liste = true;
      H.push(`<li>${tx(l.slice(2))}</li>`);
    } else if (l === "@page") H.push(`<div class="pb"></div>`);
    else if (l.startsWith("@signatures ")) {
      const [p, tiers] = l
        .slice(12)
        .split(";")
        .map((x) => x.trim());
      if (vierge) {
        signatures(
          `<table class="sig"><tr><td>${espace("Pour Synergie Sahel")}</td><td>${espace(esc(p))}</td></tr></table>`,
        );
        continue;
      }
      signatures(
        `<table class="sig${tiers ? " trois" : ""}"><tr><td>${blocSignature(ctx.o, "contrat")}</td><td>${esc(p)}<br><i>« Lu et approuvé »</i>${espace("", partie)}</td>${tiers ? `<td>${esc(tiers)}<br>&nbsp;${espace("", h.assistant)}</td>` : ""}</tr></table><p class="mention">Visa financier : ${h.visaFinancier || manque("visa financier")}</p>`,
      );
    } else if (l.startsWith("@zones ")) {
      const [a, b] = l
        .slice(7)
        .split(";")
        .map((x) => x.trim());
      const qui = (t) => (/pour Synergie Sahel/i.test(t) ? "" : partie);
      signatures(
        `<table class="sig"><tr><td>${espace(tx(a), qui(a))}</td><td>${espace(tx(b), qui(b))}</td></tr></table>`,
      );
    } else if (l === "@clauses") {
      if (plein(ctx.k.clauses))
        H.push(`<h2>Clauses particulières</h2><p>${esc(ctx.k.clauses.trim()).replace(/\n/g, "<br>")}</p>`);
    } else if (l.startsWith("@inclure ")) {
      const m = inclus[l.slice(9).trim()];
      if (m) H.push(corps(m, { v, h }, ctx, { vierge: true }));
    } else if (l.startsWith("@")) H.push(TABLES[l.slice(1)] ? TABLES[l.slice(1)](V) : `<p>${manque(l)}</p>`);
    else {
      const t = tx(l);
      if (t) H.push(`<p>${t}</p>`);
    }
  }
  clore();
  return H.join("\n");
}

/** Règles qui empêchent de produire le contrat (Code du travail et modèles du cabinet). */
export function blocages(cle, V, ctx) {
  const { k } = ctx,
    { v } = V,
    E = [],
    debut = debutDe(k),
    essai = Number(k.essai) || 0;
  if (ctx.estSignataire)
    E.push(
      "Le contrat de la personne qui signe pour Synergie Sahel est signé par la vice-présidente : partez du modèle Word.",
    );
  if (cle === "cdd" || cle === "cdi") {
    if (k.modePaie === "Par livrable")
      E.push("Un contrat de travail se paie au mois : changez le mode de paiement dans la fiche.");
    else if (k.periode && k.periode !== "mois")
      E.push("Le salaire d'un contrat de travail se fixe au mois : changez la période dans la fiche.");
  }
  if (cle === "cdd" && debut && k.end) {
    const remplace = v.remplacement === "Oui",
      semaines = Math.ceil((Date.parse(k.end) - Date.parse(debut) + 864e5) / 6048e5);
    if (depasse(debut, k.end, 24)) E.push("Un CDD dure vingt-quatre mois au plus, renouvellement compris.");
    if (v.terme === "Imprécis" && !remplace && depasse(debut, k.end, 6))
      E.push("Un CDD à terme imprécis dure six mois au plus, sauf remplacement.");
    const max = Math.min(remplace ? 8 : 15, semaines);
    if (essai > max) E.push(`La période d'essai est de ${max} jours ouvrables au plus pour ce contrat.`);
  }
  if (cle === "cdi" && v.essaiCdi === "trois mois" && v.essaiPlafond === "un mois")
    E.push("La période d'essai dépasse le plafond de la catégorie.");
  if (["cdd", "avenant"].includes(cle) && v.visa === "Dispensé") {
    if (depasse(k.start, cle === "avenant" ? k.renewedTo : k.end, 6))
      E.push("Au-delà de six mois, renouvellement compris, le visa de l'ONAPE est obligatoire.");
    if (plein(ctx.saisie.nationalite) && !/^tchadien/i.test(ctx.saisie.nationalite.trim()))
      E.push("Le visa de l'ONAPE est obligatoire pour une personne de nationalité étrangère.");
  }
  if (cle === "avenant") {
    if (k.end && ctx.aujourdhui > k.end) E.push("Le terme du contrat est passé : un avenant se signe avant le terme.");
    if ((k.historique || []).some((p) => p.type === k.type))
      E.push("Ce contrat a déjà été renouvelé : un CDD se renouvelle une seule fois.");
    if (depasse(k.start, k.renewedTo, 24)) E.push("La durée totale dépasse vingt-quatre mois, renouvellement compris.");
  }
  if (cle === "consultant") {
    if (!v.honoraires)
      E.push(
        "Un consultant est payé au forfait ou au temps passé, pas au mois : choisissez « Par livrable », « mission » ou « jour » dans la fiche.",
      );
    const total = lignes(v.livrables).reduce((t, l) => t + nombre(l[3]), 0),
      prevu =
        k.modePaie === "Par livrable"
          ? (k.livrables || []).reduce((t, l) => t + (Number(l.montant) || 0), 0)
          : Number(k.remuneration) || 0;
    if (v.honoraires === "forfait" && total && total !== prevu)
      E.push(`Les livrables totalisent ${fcfa(total)}, la fiche ${fcfa(prevu)}.`);
  }
  if (cle === "prestation") {
    const total = totalBordereau(v.bordereau) + nombre(v.montantTaxes),
      paye = lignes(v.echeancier).reduce((t, l) => t + nombre(l[2]), 0);
    if (total && paye && total !== paye)
      E.push(`L'échéancier totalise ${fcfa(paye)}, le bordereau ${fcfa(total)} taxes comprises.`);
    if (v.debut && v.fin && v.fin < v.debut) E.push("La fin précède le début.");
  }
  return E;
}
