/**
 * Comptabilité · trésorerie
 * Soldes, prévision à six mois, saisie des encaissements, décaissements et
 * virements, double validation, rapprochement avec le relevé. Écrit dans
 * tresorerie et previsions.
 */
import { moisLab } from "../../core/format.js";
import { peut } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { pill } from "../../ui/badge.js";
import { decaissementsAValider } from "./attente.js";
import { PERIODES, prevision, solde, somme, validee } from "./calculs.js";
import { achatRequis } from "./plan-comptes.js";
import { MODES } from "./regles-achats.js";
import {
  actions,
  argent,
  bouton,
  choix,
  comptes,
  date,
  ecrire,
  esc,
  exiger,
  fcfa,
  form,
  fr,
  libelleDe,
  lien,
  lire,
  nomCompte,
  nomDe,
  nu,
  num,
  optionsCategories,
  optionsComptes,
  optionsDe,
  page,
  parId,
  projet,
  supprimer,
  table,
  telecharger,
  texte,
  todayIso,
  tuile,
  vide,
} from "./service.js";

const SENS = { encaissement: "Encaissement", decaissement: "Décaissement", virement: "Virement interne" };
const objet = (o) => {
  const f = o.facture && parId(S.compta.factures, o.facture);
  return o.sens === "virement"
    ? `${nomCompte(o.compte)} vers ${nomCompte(o.vers)}`
    : f
      ? `Facture ${f.numero}`
      : libelleDe(o.categorie);
};
const signe = (o) => (o.sens === "virement" ? "" : o.sens === "encaissement" ? "+" : "−");
/* Opérations annulées, recalculées seulement quand la liste change. */
let vues = null,
  annulees = new Set();
const annulee = (o) => {
  if (vues !== S.compta.ops) {
    vues = S.compta.ops;
    annulees = new Set(vues.map((x) => x.annule).filter(Boolean));
  }
  return annulees.has(o.id);
};

function saisie() {
  const s = S.cxSens || "decaissement",
    v = s === "virement";
  const champs = [
    choix("Nature", "sens", Object.entries(SENS), s, 'data-cx="sens|"'),
    date("Date", "date"),
    argent("Montant (FCFA)", "montant"),
    choix(v ? "Depuis" : "Compte", "compte", optionsComptes()),
  ];
  if (v) champs.push(choix("Vers", "vers", optionsComptes(), (comptes()[1] || {}).id));
  else {
    champs.push(
      choix(
        "Catégorie",
        "categorie",
        optionsCategories(s, (n) => s === "encaissement" || !achatRequis(n)),
      ),
    );
    if (s === "decaissement") champs.push(choix("Mode de paiement", "mode", MODES));
    champs.push(projet());
  }
  champs.push(texte("Libellé", "libelle", "", { large: true, plus: 'placeholder="Qui, quoi, quelle période"' }));
  champs.push(
    texte("Justificatif", "piece", "", { large: true, plus: 'placeholder="Lien https:// ou numéro de la pièce"' }),
  );
  return (
    form("cxOp", champs, bouton("Enregistrer", "opAjouter")) +
    (s === "decaissement"
      ? `<p class="small muted">Une facture se règle depuis Factures. Un bien ou un consommable passe d'abord par Achats. Le décaissement compte dans le solde une fois validé par une autre personne.</p>`
      : "")
  );
}
function ligneOp(o) {
  const c = S.compta.cfg.clotureAu;
  return `<tr><td>${fr(o.date)}</td><td><b>${esc(o.libelle || objet(o))}</b><div class="small muted">${esc(objet(o))}${o.projet ? " · " + esc(o.projet) : ""}${o.mode ? " · " + esc(o.mode.toLowerCase()) : ""}</div></td><td>${esc(nomCompte(o.compte))}</td><td class="num nb">${signe(o)} ${nu(o.montant)}</td><td>${validee(o) ? (annulee(o) ? pill("Orange", "annulée") : o.pointeLe ? pill("Vert", "pointée") : "Validée") : pill("Orange", "à valider")}</td><td class="small">${lien(o.piece)}</td><td>${
    validee(o)
      ? o.annule || annulee(o)
        ? ""
        : bouton("Annuler", "opAnnuler", o.id, { ghost: true, titre: "Annuler par une opération inverse" })
      : !c || o.date > c
        ? bouton("Supprimer", "opSupprimer", o.id, { ghost: true })
        : ""
  }</td></tr>`;
}
const filtrees = () =>
  S.compta.ops
    .filter(
      (o) =>
        (!S.cxMois || o.date.startsWith(S.cxMois)) && (!S.cxCompte || o.compte === S.cxCompte || o.vers === S.cxCompte),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.saisiLe).localeCompare(String(a.saisiLe)));

function rapprochement(t) {
  const c = parId(comptes(), S.cxRap) || comptes()[0],
    au = S.cxRapAu || t,
    aPointer = S.compta.ops
      .filter((o) => validee(o) && !o.pointeLe && o.date <= au && o.date >= c.du && [o.compte, o.vers].includes(c.id))
      .sort((a, b) => a.date.localeCompare(b.date)),
    pointe = solde(c, S.compta.ops, au, true),
    releve = S.cxReleve,
    ecart = releve == null ? null : releve - pointe;
  return (
    form(
      "cxRapF",
      [
        choix("Compte", "compte", optionsComptes(), c.id),
        date("Relevé au", "au", au),
        argent("Solde du relevé", "releve", releve ?? ""),
      ],
      bouton("Comparer", "rapVoir"),
    ) +
    `<div class="tiles">${tuile("Solde des opérations pointées", fcfa(pointe), "", esc(c.nom))}${tuile("Écart avec le relevé", ecart == null ? "–" : fcfa(ecart), ecart == null ? "" : ecart ? "Rouge" : "Vert", ecart == null ? "saisissez le solde du relevé" : ecart ? "à expliquer" : "rapprochement juste")}${tuile("Solde comptable", fcfa(solde(c, S.compta.ops, au)), "", `au ${fr(au)}`)}</div>` +
    (aPointer.length
      ? table(
          ["Date", "Opération", "#Montant", "Sur le relevé"],
          aPointer.map(
            (o) =>
              `<tr><td>${fr(o.date)}</td><td>${esc(o.libelle || objet(o))}</td><td class="num nb">${o.sens === "encaissement" || o.vers === c.id ? "+" : "−"} ${nu(o.montant)}</td><td>${bouton("Pointer", "opPointer", o.id, { ghost: true })}</td></tr>`,
          ),
        )
      : vide("Toutes les opérations de ce compte sont pointées à cette date."))
  );
}

export function vTresorerie() {
  return page("Trésorerie", "", () => {
    const C = S.compta,
      t = todayIso();
    if (!comptes().length)
      return vide(
        peut("compta.valider")
          ? `Ajoutez d'abord vos comptes (banque, caisse, mobile money) avec leur solde de départ, dans <a href="#" data-go="comptes">Comptes</a>.`
          : "La direction doit d'abord créer les comptes de trésorerie, dans la rubrique Comptes.",
      );
    const L = comptes().map((c) => [c, solde(c, C.ops, t)]),
      total = somme(L, (x) => x[1]),
      P = prevision(C, t, 6),
      bas = P.mois.find((m) => m.bas < 0),
      seuil = Number(C.cfg.seuil) || 0,
      attente = C.ops.filter((o) => !validee(o)).sort((a, b) => a.date.localeCompare(b.date)),
      miennes = new Set(decaissementsAValider().map((o) => o.id));
    let h = `<div class="tiles">${tuile("Disponible", fcfa(total), total < seuil ? "Rouge" : "", seuil ? `seuil d'alerte ${fcfa(seuil)}` : "tous comptes")}${tuile("À valider", fcfa(somme(attente, (o) => o.montant)), attente.length ? "Orange" : "", `${attente.length} décaissement${attente.length > 1 ? "s" : ""}`)}${tuile("Dans six mois", fcfa(P.mois[5].fin), P.mois[5].fin < seuil ? "Rouge" : "Vert", "prévision")}${tuile("Premier creux", bas ? moisLab(bas.mois) : "aucun", bas ? "Rouge" : "Vert", bas ? `jusqu'à ${fcfa(bas.bas)}` : "sur six mois")}</div>`;
    h += `<h2>Situation</h2>${table(
      ["Compte", "Numéro", "#Solde", "#Pointé", "Dernière opération"],
      L.map(([c, s]) => {
        const d = C.ops
          .filter((o) => validee(o) && [o.compte, o.vers].includes(c.id))
          .map((o) => o.date)
          .sort()
          .pop();
        return `<tr><td><b>${esc(c.nom)}</b></td><td>${esc(c.num)}</td><td class="num nb${s < 0 ? " cell-Rouge" : ""}">${fcfa(s)}</td>${num(solde(c, C.ops, t, true))}<td>${fr(d)}</td></tr>`;
      }),
    )}`;
    h += `<h2>À valider</h2>${
      attente.length
        ? table(
            ["Date", "Décaissement", "Compte", "#Montant", "Saisi par", "Pièce", ""],
            attente.map(
              (o) =>
                `<tr><td>${fr(o.date)}</td><td><b>${esc(o.libelle || objet(o))}</b><div class="small muted">${esc(objet(o))} · ${esc(o.mode || "")}</div></td><td>${esc(nomCompte(o.compte))}</td>${num(o.montant)}<td>${esc(nomDe(o.saisiPar))}</td><td class="small">${lien(o.piece)}</td><td>${miennes.has(o.id) ? bouton("Valider", "opValider", o.id) : ""} ${bouton("Supprimer", "opSupprimer", o.id, { ghost: true })}</td></tr>`,
            ),
          )
        : vide("Aucun décaissement en attente.")
    }`;
    h += `<h2>Saisir</h2>${saisie()}`;
    const F = filtrees(),
      mois = [...new Set(C.ops.map((o) => o.date.slice(0, 7)))].sort().reverse();
    h += `<h2>Opérations</h2><div class="toolbar"><select data-cx="filtre|cxMois" aria-label="Mois">${optionsDe([["", "Tous les mois"], ...mois.map((m) => [m, moisLab(m)])], S.cxMois)}</select><select data-cx="filtre|cxCompte" aria-label="Compte">${optionsDe([["", "Tous les comptes"], ...optionsComptes()], S.cxCompte)}</select>${bouton("Exporter", "opExport", "", { ghost: true })}</div>${
      F.length
        ? table(["Date", "Opération", "Compte", "#Montant", "État", "Pièce", ""], F.map(ligneOp))
        : vide("Aucune opération avec ces filtres.")
    }`;
    h += `<h2>Rapprochement</h2>${rapprochement(t)}`;
    h += `<h2>Prévision</h2>${table(
      ["Mois", "#Début", "#Entrées", "#Sorties", "#Fin", "#Point bas", "Principaux mouvements"],
      P.mois.map(
        (m) =>
          `<tr><td>${moisLab(m.mois)}</td>${num(m.debut)}${num(m.entrees)}${num(m.sorties)}${num(m.fin)}<td class="num nb${m.bas < 0 ? " cell-Rouge" : m.bas < seuil ? " cell-Orange" : ""}">${nu(m.bas)}</td><td class="small">${[
            ...m.detail,
          ]
            .sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant))
            .slice(0, 3)
            .map((x) => `${esc(x.libelle)} (${nu(x.montant)})`)
            .join("<br>")}</td></tr>`,
      ),
    )}<p class="small muted">Calcul : solde d'aujourd'hui, factures non réglées à leur échéance, décaissements à valider et prévisions ci-dessous.</p><h3>Ajouter une prévision</h3>${form(
      "cxPrev",
      [
        choix("Nature", "sens", [
          ["decaissement", "Dépense"],
          ["encaissement", "Recette"],
        ]),
        texte("Libellé", "libelle", "", { plus: 'placeholder="Loyer, salaires, subvention…"' }),
        argent("Montant (FCFA)", "montant"),
        choix("Fréquence", "periode", PERIODES, "Chaque mois"),
        date("À partir du", "du"),
        date("Jusqu'au (facultatif)", "au", ""),
      ],
      bouton("Ajouter", "prevAjouter"),
    )}${
      C.previsions.length
        ? table(
            ["Libellé", "Fréquence", "Du", "Au", "#Montant", ""],
            C.previsions.map(
              (p) =>
                `<tr><td>${esc(p.libelle)}</td><td>${esc(p.periode)}</td><td>${fr(p.du)}</td><td>${fr(p.au)}</td><td class="num nb">${p.sens === "encaissement" ? "+" : "−"} ${nu(p.montant)}</td><td>${bouton("Supprimer", "prevSupprimer", p.id, { ghost: true })}</td></tr>`,
            ),
          )
        : ""
    }`;
    return h;
  });
}

actions({
  sens: (_, el) => void (S.cxSens = el.value),
  filtre: (cle, el) => void (S[cle] = el.value),
  opAjouter: async () => {
    const v = lire("cxOp");
    exiger(v.montant > 0, "Indiquez le montant.");
    exiger(v.date, "Indiquez la date.");
    exiger(v.sens === "virement" || v.categorie, "Choisissez une catégorie.");
    exiger(v.libelle, "Indiquez un libellé.");
    await ecrire(
      "tresorerie",
      v,
      v.sens === "decaissement" ? "Décaissement enregistré : il attend la validation." : `${SENS[v.sens]} enregistré.`,
    );
  },
  opValider: async (id) => {
    const o = parId(S.compta.ops, id);
    await ecrire(
      "tresorerie/" + id,
      { ...o, statut: "Validée" },
      "Décaissement validé.",
      `Décaissement validé · ${fcfa(o.montant)} · ${o.libelle || objet(o)}`,
    );
  },
  opSupprimer: async (id) => {
    if (!confirm("Supprimer cette opération non validée ?")) return true;
    await supprimer("tresorerie/" + id, "Opération supprimée.");
  },
  opAnnuler: async (id) => {
    const o = parId(S.compta.ops, id);
    if (!confirm(`Annuler cette opération de ${fcfa(o.montant)} ? Une opération inverse est créée à la date du jour.`))
      return true;
    const v = {
      annule: id,
      date: todayIso(),
      montant: o.montant,
      libelle: "Annulation : " + (o.libelle || objet(o)),
      projet: o.projet || "",
    };
    if (o.sens === "virement") Object.assign(v, { sens: "virement", compte: o.vers, vers: o.compte });
    else Object.assign(v, { sens: o.sens === "encaissement" ? "decaissement" : "encaissement", compte: o.compte });
    for (const k of ["categorie", "facture", "achat"]) if (o[k]) v[k] = o[k];
    await ecrire(
      "tresorerie",
      v,
      v.sens === "decaissement" ? "Annulation enregistrée : elle attend la validation." : "Opération annulée.",
      `Opération annulée · ${fcfa(o.montant)} · ${o.libelle || objet(o)}`,
    );
  },
  opPointer: async (id) => {
    await ecrire("tresorerie/" + id, { ...parId(S.compta.ops, id), pointeLe: todayIso() }, "Opération pointée.");
  },
  rapVoir: () => {
    const v = lire("cxRapF");
    Object.assign(S, { cxRap: v.compte, cxRapAu: v.au || todayIso(), cxReleve: v.releve });
  },
  opExport: async () => {
    await telecharger(`tresorerie_${S.cxMois || todayIso()}.csv`, [
      ["Date", "Nature", "Compte", "Objet", "Libellé", "Projet", "Mode", "Montant", "État", "Pointée le", "Pièce"],
      ...filtrees().map((o) => [
        o.date,
        SENS[o.sens],
        nomCompte(o.compte),
        objet(o),
        o.libelle || "",
        o.projet || "",
        o.mode || "",
        o.sens === "decaissement" ? -o.montant : o.montant,
        o.statut,
        o.pointeLe || "",
        o.piece || "",
      ]),
    ]);
    return true;
  },
  prevAjouter: async () => {
    const v = lire("cxPrev");
    exiger(v.libelle && v.montant > 0 && v.du, "Indiquez le libellé, le montant et la date de départ.");
    await ecrire("previsions", v, "Prévision ajoutée.");
  },
  prevSupprimer: async (id) => {
    if (!confirm("Supprimer cette prévision ?")) return true;
    await supprimer("previsions/" + id, "Prévision supprimée.");
  },
});
