/**
 * Comptabilité · bailleurs
 * Une fiche de règles par bailleur ou par projet : seuils selon la nature et le
 * montant, accord préalable, pièces, paiement, prestataires, clauses. Tout est
 * dans les données (compta/main, regles.bailleurs) : ajouter un bailleur ne
 * demande aucun changement du code. La comptabilité et la direction proposent un
 * changement (regles.propositions[]) ; il s'applique quand la gérante le valide.
 * La base inscrit qui propose, qui valide et quand.
 */
import { addDays } from "../../core/format.js";
import { peut } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { pill } from "../../ui/badge.js";
import { propositionsAValider } from "./attente.js";
import { delaisDe, lireDelais } from "./prestations.js";
import { MODES, NATURES, NIVEAUX, PIECES, baremeDe, exigences } from "./regles-achats.js";
import {
  actions,
  argent,
  bouton,
  cases,
  champ,
  choix,
  coche,
  cochees,
  date,
  enregistrerReglages,
  esc,
  exiger,
  fcfa,
  form,
  fr,
  lien,
  lierLignes,
  lire,
  nu,
  optionsDe,
  nomDe,
  ou,
  parId,
  table,
  texte,
  todayIso,
  vide,
} from "./service.js";

const NB_SEUILS = 12;
const liste = () => (S.compta.cfg.regles || {}).bailleurs || [];
const propositions = () => (S.compta.cfg.regles || {}).propositions || [];
const libres = (L) => (L || []).filter((p) => !PIECES.includes(p));
/** « a, b ; c » donne ["a", "b", "c"], sans doublon. */
const separer = (t) => [
  ...new Set(
    String(t || "")
      .split(/[,;\n]/)
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
/** Règles confirmées depuis moins d'un an. */
const aJour = (b) => b.verifieLe && b.verifieLe >= addDays(todayIso(), -365);
const phrase = (s) =>
  `${esc(s.nature || "Toutes natures")} dès ${fcfa(s.des)} : ${
    [
      s.offres > 1 ? `${s.offres} offres` : "",
      esc(s.procedure || ""),
      s.accord ? "accord écrit" : "",
      (s.pieces || []).map(esc).join(", "),
    ]
      .filter(Boolean)
      .join(", ") || "rappel"
  }`;

function tableau() {
  const B = liste();
  return B.length
    ? table(
        ["Bailleur", "Seuils", "Paiement", "Pièces", "Vérifié", ""],
        B.map((b) => {
          const L = baremeDe(b),
            P = [...(b.pieces || []), ...(b.piecesPrestation || [])];
          return `<tr><td><b>${esc(b.nom)}</b><div class="small muted">${esc(b.programme || "")}</div>${b.suspendu ? pill("Rouge", "suspendu") : ""}</td><td class="small entier">${L.length ? L.map(phrase).join("<br>") : "–"}</td><td class="small">${esc((b.modes || []).join(", ") || "Tous les modes")}<br>Espèces : ${ou(b.especesMax, fcfa)}</td><td class="small entier">${esc(P.join(", ") || "–")}</td><td>${aJour(b) ? pill("Vert", fr(b.verifieLe)) : pill("Orange", "à confirmer")}${b.source ? `<div class="small">${lien(b.source)}</div>` : ""}${b.modifieLe ? `<div class="small muted">modifié le ${fr(b.modifieLe.slice(0, 10))} par ${esc(nomDe(b.modifiePar))}${b.proposePar ? `, proposé par ${esc(nomDe(b.proposePar))}` : ""}</div>` : ""}</td><td><div class="row">${bouton("Modifier", "baiChoisir", b.id, { ghost: true, titre: "Modifier " + b.nom })}${bouton("Dupliquer", "baiDupliquer", b.id, { ghost: true, titre: "Dupliquer " + b.nom })}</div></td></tr>`;
        }),
      )
    : vide("Aucun bailleur enregistré.");
}

function seuils(b) {
  const L = baremeDe(b);
  return `<h4>Seuils</h4><div class="tw cartes"><table class="saisie"><thead><tr><th>Nature</th><th class="num">À partir de (FCFA)</th><th class="num">Offres</th><th>Procédure</th><th>Accord écrit</th><th>Pièces en plus</th></tr></thead><tbody>${Array.from(
    { length: NB_SEUILS },
    (_, i) => {
      const s = L[i] || {},
        n = i + 1;
      return `<tr data-rang="s"${i <= Math.max(L.length, 2) ? "" : " hidden"}><td data-label="Nature"><select name="n${i}" aria-label="Nature, seuil ${n}">${optionsDe([["", "Toutes"], ...NATURES], s.nature)}</select></td><td data-label="À partir de (FCFA)" class="num"><input name="d${i}" inputmode="numeric" data-type="argent" value="${s.des == null ? "" : nu(s.des)}" aria-label="Montant, seuil ${n}" style="width:120px;min-width:0"></td><td data-label="Offres" class="num"><input name="o${i}" type="number" min="0" max="20" value="${s.offres || ""}" aria-label="Nombre d'offres, seuil ${n}" style="width:70px;min-width:0"></td><td data-label="Procédure"><input name="p${i}" value="${esc(s.procedure || "")}" aria-label="Procédure, seuil ${n}" placeholder="Appel d'offres national" style="width:165px"></td><td data-label="Accord écrit"><input type="checkbox" name="a${i}" aria-label="Accord écrit exigé, seuil ${n}" ${s.accord ? "checked" : ""}></td><td data-label="Pièces en plus"><input name="x${i}" value="${esc((s.pieces || []).join(", "))}" aria-label="Pièces, seuil ${n}" placeholder="Séparées par des virgules" style="width:165px"></td></tr>`;
    },
  ).join(
    "",
  )}</tbody></table></div><div class="row" style="margin:8px 0 18px"><button type="button" class="btn ghost" data-plus="s">Ajouter seuil</button><span class="small muted">Les seuils atteints se cumulent ; le plus exigeant l'emporte. Un accord exigé bloque la commande et le paiement.</span></div>`;
}

function fiche(b) {
  const D = b.delais || {},
    d = delaisDe(S.compta.cfg.regles),
    nb = (libelle, nom, v, max, defaut) =>
      texte(libelle, nom, v || "", { type: "number", plus: `min="1" max="${max}" placeholder="${defaut}"` });
  return `<h3>${b.id ? "Modifier " + esc(b.nom) : b.nom ? "Nouvelle fiche, d'après " + esc(b.nom) : "Ajouter un bailleur"}</h3><div class="panel" id="cxBail"><div class="champs">${[
    texte("Bailleur", "nom", b.id ? b.nom : "", { plus: 'placeholder="Un nom par projet si les règles changent"' }),
    texte("Projets, séparés par des virgules", "programme", b.id ? b.programme : ""),
    texte("Texte des règles", "source", b.source, { plus: 'placeholder="Lien https:// ou référence"' }),
    date("Règles vérifiées le", "verifieLe", (b.id && b.verifieLe) || ""),
    coche("Suspendu : plus de nouvel achat", "suspendu", b.id && b.suspendu),
  ].join("")}</div>${seuils(b)}<h4>Paiement et pièces</h4><div class="champs">${[
    argent("Espèces, au plus", "especesMax", b.especesMax),
    argent("Menues dépenses, au plus (vide : non admises)", "menues", b.menues),
    nb("Conservation (années)", "conservation", b.conservation, 30, "celle de Synergie Sahel"),
    cases("Modes de paiement acceptés (aucun coché : tous)", "mode", MODES, b.modes),
    cases("Pièces exigées en plus de celles de Synergie Sahel", "piece", PIECES, b.pieces),
    texte("Autres pièces, séparées par des virgules", "autres", libres(b.pieces).join(", "), { large: true }),
  ].join("")}</div><h4>Prestataires payés au mois</h4><div class="champs">${[
    coche("Décharge signée demandée, même pour un virement", "decharge", b.decharge),
    texte("Factures adressées à", "destinataire", b.destinataire, { plus: 'placeholder="Synergie Sahel"' }),
    texte("Préfixe des factures", "prefixe", b.prefixe, { plus: 'placeholder="SS-FAC" maxlength="12"' }),
    nb("Rapport, au plus tard le", "jRapport", D.rapport, 28, d.rapport),
    nb("Validation (jours)", "jValidation", D.validation, 60, d.validation),
    nb("Paiement (jours)", "jPaiement", D.paiement, 90, d.paiement),
    texte(
      "Pièces à joindre au rapport, séparées par des virgules",
      "piecesPrestation",
      (b.piecesPrestation || []).join(", "),
      {
        large: true,
        plus: 'placeholder="Listes de présence, feuille de temps"',
      },
    ),
    champ(
      "Clauses ajoutées au bon de commande, une par ligne",
      `<textarea name="clauses" rows="4">${esc(b.clauses || "")}</textarea>`,
      true,
    ),
  ].join(
    "",
  )}</div><div class="row" style="margin-top:16px">${bouton(peut("compta.seul") ? "Enregistrer" : "Proposer", "baiEnregistrer", b.id || "")}${b.nom ? bouton("Nouveau", "baiChoisir", "", { ghost: true }) : ""}<span class="small" data-msg role="status"></span></div></div>`;
}

/** Essai des règles sur un montant, sans créer de demande. */
function essai() {
  const e = S.baiEssai || {};
  let h = `<h3>Essayer les règles</h3>${form("cxEssai", [choix("Bailleur", "bailleur", [["", "Fonds propres"], ...liste().map((b) => [b.id, b.nom])], e.bailleur), choix("Nature", "nature", NATURES, e.nature), argent("Montant", "montant", e.montant)], bouton("Essayer", "baiEssayer"))}`;
  if (e.montant) {
    const E = exigences(S.compta.cfg.regles, { ...e, offres: [] });
    h += table(
      ["Règle", "Pour ce montant"],
      [
        ["Autorisé par", NIVEAUX[E.qui]],
        ["Offres", E.offres > 1 ? `${E.offres} au moins` : "une suffit"],
        ["Procédure", E.procedures.map(esc).join(", ") || "–"],
        ["Accord écrit du bailleur", E.accord ? "avant la commande" : "non demandé"],
        ["Modes de paiement", E.modes.join(", ")],
        ["Pièces avant paiement", E.pieces.map(esc).join(", ") || "–"],
      ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`),
    );
  }
  return h;
}

/** Ce qu'une proposition change dans la fiche en vigueur : [intitulé, avant, après], déjà échappés. */
const CHAMPS = [
  ["Nom", (b) => esc(b.nom)],
  ["Projets", (b) => esc(b.programme)],
  ["Texte des règles", (b) => esc(b.source)],
  ["Règles vérifiées le", (b) => (b.verifieLe ? fr(b.verifieLe) : "")],
  ["Suspendu", (b) => (b.suspendu ? "oui" : "non")],
  ["Seuils", (b) => baremeDe(b).map(phrase).join("<br>")],
  ["Espèces, au plus", (b) => (b.especesMax == null ? "" : fcfa(b.especesMax))],
  ["Menues dépenses, au plus", (b) => (b.menues == null ? "" : fcfa(b.menues))],
  ["Décharge pour un virement", (b) => (b.decharge ? "oui" : "")],
  ["Conservation (années)", (b) => esc(b.conservation || "")],
  ["Modes de paiement", (b) => esc((b.modes || []).join(", ") || "tous")],
  ["Pièces", (b) => esc((b.pieces || []).join(", "))],
  ["Factures adressées à", (b) => esc(b.destinataire)],
  ["Préfixe des factures", (b) => esc(b.prefixe)],
  [
    "Délais (rapport, validation, paiement)",
    (b) => esc(["rapport", "validation", "paiement"].map((k) => (b.delais || {})[k] || "–").join(", ")),
  ],
  ["Pièces du rapport", (b) => esc((b.piecesPrestation || []).join(", "))],
  ["Clauses", (b) => esc(b.clauses).replace(/\n/g, "<br>")],
];
const changements = (avant, apres) =>
  CHAMPS.map(([k, f]) => [k, avant ? f(avant) : "", f(apres)]).filter(([, x, y]) => x !== y);

function attente() {
  const P = propositions(),
    aValider = propositionsAValider();
  if (!P.length) return "";
  return `<h3>Changements proposés</h3>${P.map((p) => {
    const avant = parId(liste(), p.id),
      C = changements(avant, p);
    const boutons = aValider.includes(p)
      ? bouton("Valider", "baiValider", p.id, { titre: "Valider les règles de " + p.nom }) +
        bouton("Refuser", "baiRefuser", p.id, { ghost: true, titre: "Refuser les règles de " + p.nom })
      : p.proposePar === S.uid
        ? bouton("Reprendre", "baiReprendre", p.id, { ghost: true, titre: "Reprendre la proposition " + p.nom }) +
          bouton("Retirer", "baiRetirer", p.id, { ghost: true, titre: "Retirer la proposition " + p.nom })
        : "";
    return `<div class="panel" style="margin-bottom:14px"><p><b>${esc(p.nom)}</b>${avant ? "" : " (nouveau bailleur)"} ${p.refus ? pill("Rouge", "refusé") : pill("Orange", "à valider")}</p><p class="small muted">Proposé le ${fr((p.proposeLe || "").slice(0, 10))} par ${esc(nomDe(p.proposePar))}. ${p.refus ? `Motif du refus : ${esc(p.refus.motif)}` : "Les règles en vigueur ne changent pas avant la validation de la gérante."}</p>${
      C.length
        ? table(
            ["Règle", "En vigueur", "Proposé"],
            C.map(
              ([k, x, y]) =>
                `<tr><td>${k}</td><td class="small">${x || "–"}</td><td class="small"><b>${y || "–"}</b></td></tr>`,
            ),
          )
        : '<p class="small">Aucune différence avec la fiche en vigueur.</p>'
    }${boutons ? `<div class="row" style="margin-top:12px">${boutons}</div>` : ""}</div>`;
  }).join("")}`;
}

export function bailleurs() {
  const b = S.baiCopie || parId(liste(), S.baiSel) || {};
  return `<p class="sub">Chaque bailleur a sa fiche de règles. La règle la plus exigeante, de Synergie Sahel ou du bailleur, s'applique à chaque achat. Un projet cité dans une fiche suit d'office ses règles. Un changement de seuil est proposé ici et s'applique quand la gérante le valide.</p>${attente()}${tableau()}${essai()}${fiche(b)}`;
}
export function lierBailleurs() {
  const r = document.getElementById("cxBail");
  if (r) lierLignes(r);
}

/** Seuils avant et après, pour le journal. */
const tracer = (avant, apres) => {
  const dire = (b) =>
    baremeDe(b)
      .map((s) => `${s.nature || "Toutes"} ${nu(s.des)}${s.accord ? " accord" : ""}`)
      .join(", ") || "aucun";
  const [x, y] = [avant ? dire(avant) : "aucun", dire(apres)];
  return x === y ? "" : ` · seuils : ${x} ; puis ${y}`;
};
const sansSuivi = ({ modifiePar: _a, modifieLe: _b, proposePar: _c, proposeLe: _d, refus: _e, ...b }) => b;
const sansProposition = (id) => propositions().filter((p) => p.id !== id);
const viser = (b, copie = null) => {
  S.baiSel = b;
  S.baiCopie = copie;
};
actions({
  baiChoisir: (id) => viser(id || null),
  baiDupliquer: (id) => {
    const { id: _, ...copie } = parId(liste(), id);
    viser(null, copie);
  },
  baiReprendre: (id) => viser(null, sansSuivi(parId(propositions(), id))),
  baiRetirer: (id) =>
    enregistrerReglages(
      { regles: { ...S.compta.cfg.regles, propositions: sansProposition(id) } },
      "Proposition retirée.",
      `Règles proposées, retirées · ${parId(propositions(), id).nom}`,
    ),
  baiValider: (id) => {
    const p = parId(propositions(), id),
      B = liste(),
      b = sansSuivi(p);
    return enregistrerReglages(
      {
        regles: {
          ...S.compta.cfg.regles,
          bailleurs: parId(B, id) ? B.map((x) => (x.id === id ? b : x)) : [...B, b],
          propositions: sansProposition(id),
        },
      },
      "Règles validées : elles s'appliquent dès maintenant.",
      `Règles validées · ${p.nom}${tracer(parId(B, id), b)}`,
    );
  },
  baiRefuser: async (id) => {
    const motif = (prompt("Motif du refus :") || "").trim();
    if (!motif) return;
    const p = parId(propositions(), id);
    await enregistrerReglages(
      {
        regles: {
          ...S.compta.cfg.regles,
          propositions: propositions().map((x) => (x.id === id ? { ...x, refus: { motif } } : x)),
        },
      },
      "Proposition refusée.",
      `Règles refusées · ${p.nom} : ${motif}`,
    );
  },
  baiEssayer: () => void (S.baiEssai = lire("cxEssai")),
  baiEnregistrer: async (id) => {
    const v = lire("cxBail"),
      r = S.compta.cfg.regles || {},
      B = liste(),
      bareme = [];
    exiger(v.nom, "Indiquez le nom du bailleur.");
    exiger(
      !B.some((b) => b.id !== id && b.nom.toLowerCase() === v.nom.toLowerCase()),
      "Ce bailleur est déjà enregistré.",
    );
    for (let i = 0; i < NB_SEUILS; i++) {
      const s = {
        nature: v["n" + i],
        des: v["d" + i],
        offres: Number(v["o" + i]) || 0,
        procedure: v["p" + i],
        accord: v["a" + i],
        pieces: separer(v["x" + i]),
      };
      if (s.des == null) {
        exiger(
          !s.nature && !s.offres && !s.procedure && !s.accord && !s.pieces.length,
          `Seuil ${i + 1} : indiquez le montant de départ, 0 pour tous les montants.`,
        );
        continue;
      }
      exiger(s.des >= 0, `Seuil ${i + 1} : le montant ne peut pas être négatif.`);
      bareme.push(s);
    }
    const prefixe = v.prefixe.toUpperCase();
    exiger(/^[A-Z0-9-]{0,12}$/.test(prefixe), "Le préfixe des factures : lettres sans accent, chiffres et tirets.");
    const b = {
      ...sansSuivi(parId(B, id) || {}),
      id: id || "b" + Date.now().toString(36),
      nom: v.nom,
      programme: v.programme,
      source: v.source,
      verifieLe: v.verifieLe,
      suspendu: v.suspendu,
      bareme: bareme.sort((x, y) => x.des - y.des),
      /* Anciens champs : repris dans la première ligne du barème. */
      offresDes: null,
      offresNb: null,
      modes: cochees(v, "mode", MODES),
      especesMax: v.especesMax,
      menues: v.menues,
      decharge: v.decharge,
      conservation: Number(v.conservation) || null,
      pieces: [...new Set([...cochees(v, "piece", PIECES), ...separer(v.autres)])],
      destinataire: v.destinataire,
      prefixe,
      delais: lireDelais(v),
      piecesPrestation: separer(v.piecesPrestation),
      clauses: v.clauses,
    };
    if (!peut("compta.seul")) {
      const p = parId(propositions(), b.id);
      exiger(
        !p || p.refus || p.proposePar === S.uid,
        "Une autre personne a déjà une proposition pour ce bailleur : attendez la décision de la gérante.",
      );
      exiger(changements(parId(B, id), b).length, "Rien n'a changé dans cette fiche.");
      await enregistrerReglages(
        { regles: { ...r, propositions: [...sansProposition(b.id), b] } },
        "Proposition enregistrée : elle attend la validation de la gérante.",
        `Règles proposées · ${b.nom}${tracer(parId(B, id), b)}`,
      );
      return viser(null);
    }
    await enregistrerReglages(
      { regles: { ...r, bailleurs: parId(B, id) ? B.map((x) => (x.id === id ? b : x)) : [...B, b] } },
      "Bailleur enregistré.",
      `Règles du bailleur · ${b.nom}${tracer(parId(B, id), b)}`,
    );
    viser(null);
  },
});
