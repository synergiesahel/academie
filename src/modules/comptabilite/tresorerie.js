/**
 * Comptabilité · trésorerie
 * Soldes, prévision à six mois, saisie des encaissements, décaissements et
 * virements, signatures, rapprochement avec le relevé. Écrit dans
 * tresorerie et previsions.
 */
import { moisLab } from "../../core/format.js";
import { peut } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { pill } from "../../ui/badge.js";
import { lecture, listePieces } from "./achats.js";
import { decaissementsAValider, payeeDe, roleDe, seuilDouble } from "./attente.js";
import { PERIODES, champPointe, enAttente, pointee, prevision, refusee, solde, somme, validee } from "./calculs.js";
import { signaturesAttendues } from "./circuits.js";
import { achatRequis, estPaie, serviceRequis } from "./plan-comptes.js";
import { editerRapprochement, rapprochements } from "./rapprochements.js";
import { MODES, plafondMenues } from "./regles-achats.js";
import {
  actions,
  argent,
  bouton,
  caseLot,
  champLigne,
  choix,
  cochesLot,
  comptes,
  date,
  ecrire,
  enSerie,
  esc,
  exiger,
  fcfa,
  flash,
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
  piedLot,
  poserLigne,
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
/** Menue dépense : payée en espèces ou par mobile money, sur un reçu et une signature. */
const comptesMenues = () => comptes().filter((c) => /^5[57]/.test(c.num));
const menuesOuvertes = () => plafondMenues(S.compta.cfg.regles) != null && comptesMenues().length > 0;
const objet = (o) => {
  const f = o.facture && parId(S.compta.factures, o.facture);
  return o.sens === "virement"
    ? `${nomCompte(o.compte)} vers ${nomCompte(o.vers)}`
    : f
      ? `Facture ${f.numero}`
      : libelleDe(o.categorie);
};
const signe = (o) => (o.sens === "virement" ? "" : o.sens === "encaissement" ? "+" : "−");
/* Annulations par opération, recalculées seulement quand la liste change. */
let vues = null,
  annulations = new Map();
/** Annulation d'une opération : elle attend une signature, ou elle est faite. */
const annulation = (o) => {
  if (vues !== S.compta.ops) {
    vues = S.compta.ops;
    annulations = new Map();
    for (const x of vues) if (x.annule && !refusee(x) && !annulations.has(x.annule)) annulations.set(x.annule, x);
  }
  return annulations.get(o.id);
};
const MANQUE = { Gérante: "la gérante", Direction: "la direction" };
/** Signatures reçues et attendues, en une ligne. */
const signatures = (o) => {
  const S1 = (o.signatures || []).map((x) => `signé par ${esc(x.nom || nomDe(x.par))}`),
    L = signaturesAttendues(o, roleDe, seuilDouble(), payeeDe(o)).map((r) => MANQUE[r]);
  return [...S1, L.length ? `attend ${L.join(" et ")}` : ""].filter(Boolean).join(", ");
};

const natures = () => [...(menuesOuvertes() ? [["menue", "Menue dépense"]] : []), ...Object.entries(SENS)];
function saisieMenue() {
  return (
    form(
      "cxOp",
      [
        choix("Nature", "sens", natures(), "menue", 'data-cx="sens|"'),
        date("Date", "date"),
        argent("Montant (FCFA)", "montant"),
        choix(
          "Payé depuis",
          "compte",
          comptesMenues().map((c) => [c.id, c.nom]),
        ),
        choix(
          "Catégorie",
          "categorie",
          optionsCategories("decaissement", (n) => /^6/.test(n) && !/^(632|66)/.test(n)),
        ),
        projet(),
        champLigne(),
        texte("Libellé", "libelle", "", { large: true, plus: 'placeholder="Quoi, pour qui"' }),
        texte("Reçu", "piece", "", { large: true, plus: 'placeholder="Lien https:// ou numéro du reçu"' }),
      ],
      bouton("Enregistrer", "opAjouter"),
    ) +
    `<p class="small muted">Jusqu'à ${fcfa(plafondMenues(S.compta.cfg.regles))}, le reçu suffit : ni demande, ni bon de commande. La dépense attend une signature. Un même besoin ne se partage pas en plusieurs reçus. Sur le projet d'un bailleur, sa fiche doit admettre les menues dépenses.</p>`
  );
}
function saisie() {
  const s = S.cxSens || "decaissement",
    v = s === "virement";
  if (s === "menue" && menuesOuvertes()) return saisieMenue();
  const champs = [
    choix("Nature", "sens", natures(), s, 'data-cx="sens|"'),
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
        optionsCategories(s, (n) => s === "encaissement" || !(achatRequis(n) || serviceRequis(n))),
      ),
    );
    if (s === "decaissement")
      champs.push(
        choix("Mode de paiement", "mode", MODES),
        texte("Mois de paie", "mois", "", { type: "month", plus: "data-paie" }),
      );
    champs.push(projet());
    if (s === "decaissement") champs.push(champLigne());
  }
  champs.push(texte("Libellé", "libelle", "", { large: true, plus: 'placeholder="Qui, quoi, quelle période"' }));
  champs.push(
    texte("Justificatif", "piece", "", { large: true, plus: 'placeholder="Lien https:// ou numéro de la pièce"' }),
  );
  return (
    form("cxOp", champs, bouton("Enregistrer", "opAjouter")) +
    (s === "decaissement"
      ? `<p class="small muted">Une facture se règle depuis Factures. Un bien, un consommable ou un service passe d'abord par Achats, une personne payée au mois par Prestataires. Les salaires se versent dans la limite des bulletins validés du mois. Le décaissement compte dans le solde une fois signé.</p>`
      : v
        ? `<p class="small muted">Le virement compte dans les soldes une fois signé par une autre personne.</p>`
        : "")
  );
}
function etatOp(o) {
  const a = annulation(o);
  if (refusee(o)) return pill("Rouge", "refusée") + `<div class="small muted">${esc(o.refus.motif)}</div>`;
  if (enAttente(o)) return pill("Orange", "à valider");
  if (a) return pill("Orange", validee(a) ? "annulée" : "annulation à valider");
  return pointee(o) ? pill("Vert", "pointée") : "Validée";
}
/** La personne qui a saisi peut retirer sa saisie tant que personne n'a signé ; sinon, elle se refuse. */
const retirable = (o) => enAttente(o) && o.saisiPar === S.uid && !(o.signatures || []).length;
function ligneOp(o) {
  const c = S.compta.cfg.clotureAu;
  return `<tr><td>${fr(o.date)}</td><td><b>${esc(o.libelle || objet(o))}</b><div class="small muted">${esc(objet(o))}${o.projet ? " · " + esc(o.projet) : ""}${o.mode ? " · " + esc(o.mode.toLowerCase()) : ""}</div></td><td>${esc(nomCompte(o.compte))}</td><td class="num nb">${signe(o)} ${nu(o.montant)}</td><td>${etatOp(o)}</td><td class="small">${lien(o.piece)}</td><td>${
    validee(o)
      ? [
          o.annule || annulation(o)
            ? ""
            : bouton("Annuler", "opAnnuler", o.id, { ghost: true, titre: "Annuler par une opération inverse" }),
          (o.pointeLe || o.pointeVersLe) && (!c || o.date > c)
            ? bouton("Dépointer", "opDepointer", o.id, { ghost: true, titre: "Retirer le pointage sur le relevé" })
            : "",
        ].join(" ")
      : retirable(o) && (!c || o.date > c)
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
      .filter(
        (o) =>
          validee(o) && o.date <= au && o.date >= c.du && [o.compte, o.vers].includes(c.id) && !o[champPointe(o, c.id)],
      )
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
              `<tr><td>${fr(o.date)}</td><td>${esc(o.libelle || objet(o))}</td><td class="num nb">${o.sens === "encaissement" || o.vers === c.id ? "+" : "−"} ${nu(o.montant)}</td><td>${caseLot("pointer", o.id, 0, "Vue sur le relevé : " + (o.libelle || objet(o)))}</td></tr>`,
          ),
        ) + piedLot("pointer", "Pointer sélection", "opPointerLot")
      : `<div style="margin-top:14px">${vide("Toutes les opérations de ce compte sont pointées à cette date.")}</div>`) +
    garder(c, au, pointe, releve, ecart)
  );
}

/** Garder le rapprochement : document édité, avec le relevé et l'écart expliqué. La clôture du mois vaut signature. */
function garder(c, au, pointe, releve, ecart) {
  const R = rapprochements(c.id);
  return (
    (releve == null
      ? ""
      : `<h3>Garder</h3>${form(
          "cxRapG",
          [
            texte("Relevé classé", "ref", "", { plus: 'placeholder="Lien https:// ou référence"' }),
            ...(ecart ? [texte("Explication de l'écart", "explication", "", { large: true })] : []),
          ],
          bouton("Garder", "rapGarder", c.id),
        )}<p class="small muted">Le rapprochement au ${fr(au)} se garde tel quel, avec le solde du relevé et l'écart. La gérante le signe en clôturant le mois.</p>`) +
    (R.length ? `<h3>Rapprochements gardés</h3>${listePieces(R)}` : "")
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
      attente = C.ops.filter(enAttente).sort((a, b) => a.date.localeCompare(b.date)),
      miennes = new Set(decaissementsAValider().map((o) => o.id)),
      lot = miennes.size > 1;
    let h = `<div class="tiles">${tuile("Disponible", fcfa(total), total < seuil ? "Rouge" : "", seuil ? `seuil d'alerte ${fcfa(seuil)}` : "tous comptes")}${tuile("À valider", fcfa(somme(attente, (o) => o.montant)), attente.length ? "Orange" : "", `${attente.length} opération${attente.length > 1 ? "s" : ""}`)}${tuile("Dans six mois", fcfa(P.mois[5].fin), P.mois[5].fin < seuil ? "Rouge" : "Vert", "prévision")}${tuile("Premier creux", bas ? moisLab(bas.mois) : "aucun", bas ? "Rouge" : "Vert", bas ? `jusqu'à ${fcfa(bas.bas)}` : "sur six mois")}</div>`;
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
            ["Date", "Opération", "Compte", "#Montant", "Saisi par", "Pièce", ""],
            attente.map(
              (o) =>
                `<tr><td>${fr(o.date)}</td><td><b>${esc(o.libelle || objet(o))}</b><div class="small muted">${esc(objet(o))}${o.mode ? " · " + esc(o.mode) : ""}${o.menue ? " · menue dépense" : ""}</div></td><td>${esc(nomCompte(o.compte))}</td>${num(o.montant)}<td>${esc(nomDe(o.saisiPar))}<div class="small muted">${signatures(o)}</div></td><td class="small">${lien(o.piece)}</td><td>${miennes.has(o.id) ? (lot ? caseLot("signer", o.id, o.montant, "Vu : " + (o.libelle || objet(o))) : "") + bouton("Signer", "opValider", o.id, { ghost: lot }) : ""} ${retirable(o) ? bouton("Supprimer", "opSupprimer", o.id, { ghost: true }) : peut("compta.valider") ? bouton("Refuser", "opRefuser", o.id, { ghost: true }) : ""}</td></tr>`,
            ),
          ) + (lot ? piedLot("signer", "Signer sélection", "opSignerLot") : "")
        : vide("Aucune opération en attente.")
    }<p class="small muted">La gérante signe chaque paiement ; le sien est signé par la direction.${seuilDouble() == null ? "" : ` Au-dessus de ${fcfa(seuilDouble())}, les deux signent.`}</p>`;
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
    )}<p class="small muted">Calcul : solde d'aujourd'hui, factures non réglées à leur échéance, opérations à valider et prévisions ci-dessous.</p><h3>Ajouter une prévision</h3>${form(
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
    return h + lecture((p) => !!p.rapprochement);
  });
}

/** Le mois de paie ne se demande que pour un versement de salaires ou d'honoraires. */
export function lierTresorerie() {
  const m = document.querySelector("#cxOp [data-paie]"),
    c = document.querySelector('#cxOp [name="categorie"]');
  if (!m || !c) return;
  const maj = () => (m.closest("label").hidden = !estPaie(c.value));
  c.addEventListener("change", maj);
  maj();
}

actions({
  sens: (_, el) => void (S.cxSens = el.value),
  filtre: (cle, el) => void (S[cle] = el.value),
  opAjouter: async () => {
    const v = lire("cxOp");
    exiger(v.montant > 0, "Indiquez le montant.");
    exiger(v.date, "Indiquez la date.");
    exiger(v.sens === "virement" || v.categorie, "Choisissez une catégorie.");
    exiger(!estPaie(v.categorie) || v.mois, "Indiquez le mois de paie.");
    if (!estPaie(v.categorie)) delete v.mois;
    exiger(v.libelle, "Indiquez un libellé.");
    poserLigne(v);
    if (v.sens === "menue") {
      const c = parId(comptes(), v.compte),
        r = S.compta.cfg.regles,
        /* Le compte d'un projet garde la règle de son bailleur, quel que soit le projet indiqué. */
        P = [plafondMenues(r, v.projet), plafondMenues(r, c.projet)],
        max = P.includes(null) ? null : Math.min(...P);
      exiger(max != null, "Le bailleur de ce projet n'admet pas de menue dépense : passez par Achats.");
      exiger(v.montant <= max, `Une menue dépense va jusqu'à ${fcfa(max)} : passez par Achats.`);
      exiger(v.piece, "Indiquez où le reçu est classé.");
      Object.assign(v, {
        sens: "decaissement",
        menue: true,
        mode: c.num.startsWith("57") ? "Espèces" : "Mobile money",
      });
    }
    await ecrire(
      "tresorerie",
      v,
      v.sens === "encaissement" ? "Encaissement enregistré." : `${SENS[v.sens]} enregistré : il attend une signature.`,
    );
  },
  opValider: async (id) => {
    const o = parId(S.compta.ops, id);
    await ecrire(
      "tresorerie/" + id,
      { ...o, statut: "Validée" },
      null,
      `Signé · ${fcfa(o.montant)} · ${o.libelle || objet(o)}`,
    );
    /* La base garde l'opération en attente tant qu'une signature manque. */
    const x = (await S.db.doc("tresorerie/" + id).get()).data();
    flash(validee(x) ? "Opération validée." : "Signature enregistrée : une autre est attendue.");
  },
  opSignerLot: async () => {
    const ids = new Set(cochesLot("signer")),
      L = decaissementsAValider().filter((o) => ids.has(o.id));
    exiger(L.length, "Cochez les opérations vues.");
    if (!confirm(`Signer ${L.length} opération${L.length > 1 ? "s" : ""}, ${fcfa(somme(L, (o) => o.montant))} ?`))
      return true;
    let faites = 0;
    /* Une signature par opération : chacune garde la sienne dans la base. */
    await enSerie(
      L,
      async (o) => {
        await ecrire(
          "tresorerie/" + o.id,
          { ...o, statut: "Validée" },
          null,
          `Signé · ${fcfa(o.montant)} · ${o.libelle || objet(o)}`,
        );
        if (validee((await S.db.doc("tresorerie/" + o.id).get()).data())) faites++;
      },
      (o) => o.libelle || objet(o),
    );
    flash(
      `${L.length} signature${L.length > 1 ? "s" : ""} enregistrée${L.length > 1 ? "s" : ""}${faites < L.length ? `, ${L.length - faites} en attente d'une autre signature` : ""}.`,
    );
  },
  opRefuser: async (id) => {
    const o = parId(S.compta.ops, id),
      motif = prompt("Motif du refus :");
    if (!motif || !motif.trim()) return true;
    await ecrire(
      "tresorerie/" + id,
      { ...o, statut: "Refusée", refus: { motif: motif.trim() } },
      "Opération refusée.",
      `Refusé · ${fcfa(o.montant)} · ${o.libelle || objet(o)}`,
    );
  },
  opSupprimer: async (id) => {
    if (!confirm("Supprimer cette opération non validée ?")) return true;
    await supprimer("tresorerie/" + id, "Opération supprimée.");
  },
  opAnnuler: async (id) => {
    const o = parId(S.compta.ops, id);
    if (
      !confirm(
        `Annuler cette opération de ${fcfa(o.montant)} ? Une opération inverse est créée à la date du jour ; elle attend une signature.`,
      )
    )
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
    for (const k of ["categorie", "facture", "achat", "mois", "ligne"]) if (o[k]) v[k] = o[k];
    await ecrire(
      "tresorerie",
      v,
      "Annulation enregistrée : elle attend une signature.",
      `Annulation demandée · ${fcfa(o.montant)} · ${o.libelle || objet(o)}`,
    );
  },
  opPointerLot: async () => {
    const L = cochesLot("pointer").map((id) => parId(S.compta.ops, id)),
      { id: compte } = parId(comptes(), S.cxRap) || comptes()[0];
    exiger(L.length, "Cochez les opérations vues sur le relevé.");
    await enSerie(
      L,
      (o) => ecrire("tresorerie/" + o.id, { ...o, [champPointe(o, compte)]: S.cxRapAu || todayIso() }),
      (o) => o.libelle || objet(o),
    );
    flash(`${L.length} opération${L.length > 1 ? "s pointées" : " pointée"}.`);
  },
  opDepointer: async (id) => {
    await ecrire(
      "tresorerie/" + id,
      { ...parId(S.compta.ops, id), pointeLe: "", pointeVersLe: "" },
      "Pointage retiré : l'opération revient dans la liste à pointer.",
    );
  },
  rapGarder: async (id) => {
    const c = parId(comptes(), id),
      v = lire("cxRapG");
    exiger(v.ref, "Indiquez où le relevé est classé.");
    exiger(v.explication !== "", "Expliquez l'écart avec le relevé.");
    const code = await editerRapprochement(c, S.cxRapAu || todayIso(), S.cxReleve, v);
    flash(`Rapprochement gardé, code ${code}.`);
    S.cxReleve = null;
    S.pieceSel = code;
    S.subJump = true;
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
        [o.pointeLe, o.pointeVersLe].filter(Boolean).join(" / "),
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
