/**
 * Comptabilité · prestataires
 * Personnes payées au mois : rapport, validation, facture, paiement, décharge.
 * Écrit dans prestataires, prestations, factures, tresorerie et pieces.
 */
import { addDays, moisLab, pluriel as pl } from "../../core/format.js";
import { peut } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { pill } from "../../ui/badge.js";
import { lecture, listePieces } from "./achats.js";
import { honorairesAValider, prestationsAValider } from "./attente.js";
import { moisPlus, somme } from "./calculs.js";
import { honoraires, honorairesEnAttente } from "./circuits.js";
import { editerDecharge, editerEtat, editerFacture } from "./documents-prestation.js";
import { achatRequis } from "./plan-comptes.js";
import {
  ETAPES,
  dechargeRequise,
  delaisDe,
  enMission,
  etape,
  idFacture,
  initialesDe,
  lireListe,
} from "./prestations.js";
import { MODES, modeVaAvec } from "./regles-achats.js";
import {
  actions,
  argent,
  bouton,
  caseLot,
  champ,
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
  lien,
  lire,
  nomDe,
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

const regles = () => S.compta.cfg.regles || {};
const bailleurs = () => regles().bailleurs || [];
const bailleurDe = (x) => parId(bailleurs(), x.bailleur);
const factureDe = (pr) => parId(S.compta.factures, idFacture(pr));
const etapeDe = (pr) =>
  etape(pr, factureDe(pr), S.compta.ops, delaisDe(regles(), bailleurDe(pr)), dechargeRequise(pr, bailleurDe(pr)));
const moisVu = () => S.prMois || moisPlus(todayIso().slice(0, 7), -1);
const missions = (m) => S.compta.prestataires.filter((p) => enMission(p, m));
const duMois = (m) =>
  S.compta.prestations
    .filter((x) => x.mois === m && (!S.prProjet || x.projet === S.prProjet))
    .sort((a, b) => a.nom.localeCompare(b.nom));
const FEU = { fini: "Vert", decharge: "Vert" };
const pastille = (e) =>
  pill(e.pour && e.pour < todayIso() ? "Rouge" : FEU[e.cle] || "Orange", e.texte.toLowerCase()) +
  (e.pour ? `<div class="small muted">avant le ${fr(e.pour)}</div>` : "");
const mission = (x) =>
  `${esc(x.projet || "–")}<div class="small muted">${esc((bailleurDe(x) || { nom: "Fonds propres" }).nom)}</div>`;

/* ---------- Mois ---------- */
function leMois() {
  const m = moisVu(),
    L = duMois(m),
    E = L.map((pr) => ({ pr, e: etapeDe(pr) })),
    de = (cle) => E.filter((x) => x.e.cle === cle).map((x) => x.pr),
    sansSuivi = missions(m).filter((p) => !parId(S.compta.prestations, `${m}_${p.id}`)),
    absents = sansSuivi.filter((p) => honoraires(p) != null),
    bloques = sansSuivi.length - absents.length,
    actuel = todayIso().slice(0, 7),
    M = [
      ...new Set([
        m,
        ...Array.from({ length: 12 }, (_, i) => moisPlus(actuel, -i)),
        ...S.compta.prestations.map((x) => x.mois),
      ]),
    ].sort((a, b) => b.localeCompare(a)),
    P = [...new Set(S.compta.prestations.map((x) => x.projet).filter(Boolean))].sort(),
    payer = de("payer"),
    factures = L.filter(factureDe);
  let h = `<div class="toolbar"><select data-cx="prMois|" aria-label="Mois">${optionsDe(
    M.map((x) => [x, moisLab(x)]),
    m,
  )}</select>${P.length > 1 ? `<select data-cx="prProjet|" aria-label="Projet">${optionsDe([["", "Tous les projets"], ...P], S.prProjet)}</select>` : ""}${L.length ? bouton("Exporter", "prExport", "", { ghost: true }) : ""}</div>
<div class="tiles">${tuile("Rapports attendus", String(de("rapport").length), de("rapport").length ? "Orange" : "", `sur ${L.length}`)}${tuile("À valider", String(de("valider").length), de("valider").length ? "Orange" : "", "par la direction")}${tuile("Reste à payer", fcfa(somme([...de("facturer"), ...payer, ...de("attente")], (x) => x.montant)), "", "rapports validés")}${tuile("Total du mois", fcfa(somme(L, (x) => x.montant)), "", `${pl(L.length, "personne", "personnes")}`)}</div>`;
  if (absents.length)
    h += `<div class="banner info" style="margin-top:14px">${pl(absents.length, "prestataire", "prestataires")} en mission en ${moisLab(m)} sans suivi ouvert.</div><div class="row" style="margin-bottom:16px">${bouton("Préparer", "prPreparer", m)}<span class="small" data-msg role="status"></span></div>`;
  if (bloques)
    h += `<div class="banner" style="margin-top:14px">${pl(bloques, "prestataire attend", "prestataires attendent")} la validation des honoraires par la gérante. Leur mois s'ouvre ensuite.</div>`;
  h += L.length
    ? table(
        ["Prestataire", "Projet et bailleur", "#Montant", "Étape", ""],
        E.map(
          ({ pr, e }) =>
            `<tr><td><b>${esc(pr.nom)}</b><div class="small muted">${esc(pr.fonction)}</div></td><td>${mission(pr)}</td>${num(pr.montant)}<td>${pastille(e)}</td><td>${bouton("Ouvrir", "prOuvrir", pr.id, { ghost: true, titre: `Ouvrir ${pr.nom}, ${moisLab(pr.mois)}` })}</td></tr>`,
        ),
      )
    : sansSuivi.length
      ? ""
      : vide("Aucun prestataire en mission ce mois-là.");
  h += rapportsDuMois(m, de("rapport")) + validationsDuMois(m);
  if (de("facturer").length)
    h += `<h3>Facturer</h3>${form("cxPrFac", [date("Date des factures", "date")], bouton("Facturer", "prFacturerTout", m))}<p class="small muted">Une facture codée par rapport validé (${de("facturer").length}), à faire signer.</p>`;
  if (payer.length)
    h += `<h3>Payer</h3>${form("cxPrPay", [date("Date", "date"), choix("Compte", "compte", optionsComptes()), texte("Justificatif", "piece", "", { plus: 'placeholder="Ordre de virement, bordereau"' })], bouton("Payer", "prPayerTout", m))}<p class="small muted">${pl(payer.length, "facture", "factures")}, ${fcfa(somme(payer, (x) => x.montant))}. Seules celles dont le mode de paiement va avec le compte choisi sont payées. Chaque paiement attend la validation.</p>`;
  if (factures.length)
    h += `<h3>État de paiement</h3><div class="panel"><p>Liste à émarger, ${pl(factures.length, "personne facturée", "personnes facturées")}, avec le total en lettres.</p><div class="row">${bouton("Éditer", "prEtat", m)}<span class="small" data-msg role="status"></span></div></div>`;
  const D = S.compta.pieces.filter((p) => p.mois === m);
  return h + (D.length ? listePieces(D) : "");
}

/** Rapports au forfait, sans autre pièce demandée par le bailleur : un classement par ligne, un seul enregistrement. */
function rapportsDuMois(m, L) {
  const S1 = L.filter((pr) => !((bailleurDe(pr) || {}).piecesPrestation || []).length);
  if (S1.length < 2) return "";
  return `<h3>Rapports reçus</h3><div class="panel" id="cxPrRaps"><div class="champs">${date("Reçus le", "le")}</div>${table(
    ["Prestataire", "Classement du rapport"],
    S1.map(
      (pr) =>
        `<tr><td>${esc(pr.nom)}${pr.renvoi ? `<div class="small muted">À corriger : ${esc(pr.renvoi.motif)}</div>` : ""}</td><td><input name="ref_${esc(pr.id)}" aria-label="Classement du rapport : ${esc(pr.nom)}" placeholder="Lien ou référence"></td></tr>`,
    ),
  )}<div class="row" style="margin-top:12px">${bouton("Enregistrer", "prRapportsTout", m)}<span class="small" data-msg role="status"></span></div><p class="small muted">Une ligne vide reste attendue. Pour un montant réduit, ouvrez la personne.</p></div>`;
}
/** Rapports à valider ensemble : la personne coche ceux qu'elle a lus. */
function validationsDuMois(m) {
  const L = prestationsAValider().filter((x) => x.mois === m && (!S.prProjet || x.projet === S.prProjet));
  if (L.length < 2) return "";
  return `<h3>Valider les rapports</h3>${table(
    ["Prestataire", "Rapport", "#Montant", ""],
    L.map(
      (x) =>
        `<tr><td>${esc(x.nom)}${x.observation ? `<div class="small muted">${esc(x.observation)}</div>` : ""}</td><td>${lien(x.rapport.ref)}</td>${num(x.montant)}<td>${caseLot("rapports", x.id, x.montant, "Rapport lu : " + x.nom)}</td></tr>`,
    ),
  )}${piedLot("rapports", "Valider sélection", "prValiderTout", m)}`;
}

/* ---------- Détail d'un mois ---------- */
function detail(pr) {
  const e = etapeDe(pr),
    f = factureDe(pr),
    dir = peut("compta.valider"),
    aJoindre = (bailleurDe(pr) || {}).piecesPrestation || [],
    r = pr.rapport,
    t = todayIso();
  let h = `<h2>${esc(pr.nom)} : ${moisLab(pr.mois)}</h2><ol class="etapes">${(dechargeRequise(pr, bailleurDe(pr)) ? ETAPES : ETAPES.slice(0, 4)).map((x, i) => `<li${i < e.rang ? ' class="fait"' : ""}>${x}</li>`).join("")}</ol><div class="tiles">${tuile(esc(pr.fonction), fcfa(pr.montant), "", pr.montant < pr.forfait ? `forfait ${fcfa(pr.forfait)}` : "forfait du mois")}${tuile("Projet", esc(pr.projet || "–"), "", esc((bailleurDe(pr) || { nom: "Fonds propres" }).nom))}${tuile("Paiement", esc(pr.mode), "", f ? `facture ${esc(f.numero)}` : "après la facture")}${tuile("Suite", esc(e.texte), "", e.pour ? `avant le ${fr(e.pour)}` : "")}</div>`;
  if (pr.renvoi && e.cle === "rapport") h += `<div class="banner">À corriger : ${esc(pr.renvoi.motif)}</div>`;
  if (r)
    h += table(
      ["Rapport", "Classement"],
      [
        [`Reçu le ${fr(r.le)}, enregistré par ${esc(nomDe(r.par))}`, lien(r.ref)],
        ...aJoindre.map((p) => [esc(p), lien(((pr.pieces || {})[p] || {}).ref)]),
        ...(pr.validation
          ? [[`Validé le ${fr(pr.validation.le.slice(0, 10))} par ${esc(nomDe(pr.validation.par))}`, ""]]
          : []),
        ...(pr.observation ? [[`Observation : ${esc(pr.observation)}`, ""]] : []),
        ...(pr.decharge ? [[`Décharge signée le ${fr(pr.decharge.le)}`, lien(pr.decharge.ref)]] : []),
      ].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`),
    );
  if (e.cle === "valider") {
    const peutValider = prestationsAValider().some((x) => x.id === pr.id);
    h += `<h3>Valider</h3><div class="panel"><div class="row">${peutValider ? bouton("Valider", "prValider", pr.id) : ""}${dir ? bouton("Renvoyer", "prRenvoyer", pr.id, { ghost: true }) : ""}<span class="small" data-msg role="status"></span></div>${peutValider ? "" : `<p class="small muted">${dir ? "Vous avez enregistré ce rapport, ou il vous concerne : une autre personne le valide." : "La direction ou la gérante valide ce rapport."}</p>`}</div>`;
  }
  if (e.cle === "rapport" || e.cle === "valider")
    h += `<h3>${r ? "Corriger" : "Rapport reçu"}</h3>${form(
      "cxPrRap",
      [
        date("Reçu le", "le", r ? r.le : t),
        texte("Classement", "ref", r ? r.ref : "", { plus: 'placeholder="Lien https:// ou référence"' }),
        ...aJoindre.map((p, i) =>
          texte(esc(p), "j" + i, ((pr.pieces || {})[p] || {}).ref, { plus: 'placeholder="Lien ou référence"' }),
        ),
        argent("Montant du mois", "montant", pr.montant),
        texte("Observation (obligatoire si le montant est réduit)", "observation", pr.observation, { large: true }),
      ],
      bouton("Enregistrer", "prRapport", pr.id),
    )}`;
  if (e.cle === "facturer")
    h += `<h3>Facturer</h3>${form("cxPrFac1", [date("Date de la facture", "date")], bouton("Facturer", "prFacturer", pr.id) + (dir ? bouton("Renvoyer", "prRenvoyer", pr.id, { ghost: true }) : ""))}`;
  if (f)
    h += `<h3>Facture ${esc(f.numero)}</h3><div class="row"><button type="button" class="btn${e.cle === "payer" ? "" : " ghost"}" data-jump="factures|facSel|${esc(f.id)}">${e.cle === "payer" ? "Payer" : "Ouvrir"}</button>${S.compta.pieces.some((p) => p.prestation === pr.id && p.modele === "Facture de prestation") ? "" : bouton("Éditer facture", "prEditerFacture", pr.id, { ghost: true })}<span class="small" data-msg role="status"></span></div>`;
  if (e.cle === "decharge")
    h += `<h3>Décharge</h3>${form("cxPrDec", [date("Signée le", "le"), texte("Classement", "ref", "", { plus: 'placeholder="Lien https:// ou référence"' })], bouton("Enregistrer", "prDecharge", pr.id) + bouton("Éditer décharge", "prEditerDecharge", pr.id, { ghost: true }))}<p class="small muted">Éditez la décharge, faites-la signer, puis indiquez où elle est classée.</p>`;
  const D = S.compta.pieces.filter((p) => p.prestation === pr.id);
  if (D.length) h += `<h3>Documents</h3>${listePieces(D)}`;
  if (!f && pr.statut !== "Validé")
    h += `<div class="row" style="margin-top:14px">${bouton("Retirer mois", "prRetirer", pr.id, { ghost: true })}</div>`;
  return h;
}

/* ---------- Annuaire ---------- */
const categorie = (v) =>
  choix(
    "Catégorie",
    "categorie",
    optionsCategories("decaissement", (n) => /^6/.test(n) && !achatRequis(n)),
    v || "632",
  );
const cadre = (p) => [
  projet(p.projet),
  champLigne(p.projet, p.ligne),
  choix(
    "Bailleur",
    "bailleur",
    [
      ["", "Fonds propres"],
      ...bailleurs()
        .filter((b) => !b.suspendu || b.id === p.bailleur)
        .map((b) => [b.id, b.nom]),
    ],
    p.bailleur,
  ),
  argent("Montant par mois", "montant", p.montant),
  choix("Mode de paiement", "mode", MODES, p.mode || "Virement"),
  categorie(p.categorie),
  date("Début de mission", "du", p.du || todayIso().slice(0, 8) + "01"),
  date("Fin (facultatif)", "au", p.au || ""),
];
/** Honoraires qui attendent la gérante, ou refusés : l'ancien montant reste payé. */
function etatHonoraires(x) {
  if (x.refusHonoraires)
    return `<div>${pill("Rouge", `${fcfa(x.refusHonoraires.montant)} refusé`)}</div><div class="small muted">${esc(x.refusHonoraires.motif)}</div>`;
  if (!honorairesEnAttente(x)) return "";
  return `<div>${pill("Orange", honoraires(x) == null ? "à valider" : `${fcfa(x.montant)} à valider`)}</div><div class="small muted">proposé par ${esc(nomDe(x.proposePar))}</div>`;
}
function annuaire() {
  const p = parId(S.compta.prestataires, S.prFiche) || {},
    L = [...S.compta.prestataires].sort((a, b) => a.nom.localeCompare(b.nom)),
    aValider = new Set(honorairesAValider().map((x) => x.id)),
    t = todayIso();
  return `${
    L.length
      ? table(
          ["Prestataire", "Projet et bailleur", "#Par mois", "Mission", ""],
          L.map(
            (x) =>
              `<tr><td><b>${esc(x.nom)}</b><div class="small muted">${esc(x.fonction)}</div></td><td>${mission(x)}</td><td class="num nb">${fcfa(honoraires(x) ?? x.montant)}${etatHonoraires(x)}</td><td>${x.au ? `${fr(x.du)} au ${fr(x.au)}` : `depuis le ${fr(x.du)}`}${x.au && x.au < t ? `<div>${pill("Rouge", "terminée")}</div>` : ""}</td><td>${aValider.has(x.id) ? `${bouton("Valider", "prHonoraires", x.id, { titre: "Valider les honoraires de " + x.nom })} ${bouton("Refuser", "prHonorairesNon", x.id, { ghost: true, titre: "Refuser les honoraires de " + x.nom })} ` : ""}${bouton("Modifier", "prFiche", x.id, { ghost: true, titre: "Modifier " + x.nom })}</td></tr>`,
          ),
        )
      : vide("Aucun prestataire. Ajoutez une personne, ou collez une liste.")
  }<h3>${p.id ? "Modifier " + esc(p.nom) : "Ajouter une personne"}</h3>${form(
    "cxPrest",
    [
      texte("Nom et prénoms", "nom", p.nom),
      texte("Initiales (numéro de facture)", "initiales", p.initiales, {
        plus: 'maxlength="6" placeholder="Calculées si vides"',
      }),
      texte("Fonction", "fonction", p.fonction),
      ...cadre(p),
      texte("Téléphone", "tel", p.tel, { type: "tel" }),
      texte("Adresse", "adresse", p.adresse),
      texte("NIF", "nif", p.nif),
      texte("Compte ou numéro à payer", "coordonnees", p.coordonnees),
      texte("Contrat", "contrat", p.contrat, { plus: 'placeholder="Lien https:// ou référence"' }),
      choix(
        "Compte dans l'Académie",
        "cid",
        /* Une fois relié, le compte n'est changé que par la gérante. */
        [["", "Aucun"], ...S.team.map((c) => [c.id, c.nom]).sort((a, b) => a[1].localeCompare(b[1]))].filter(
          ([id]) => !p.cid || peut("compta.seul") || id === p.cid,
        ),
        p.cid,
      ),
    ],
    bouton("Enregistrer", "prEnregistrer", p.id || "") +
      (p.id
        ? bouton("Nouveau", "prFiche", "", { ghost: true }) + bouton("Supprimer", "prSupprimer", p.id, { ghost: true })
        : ""),
  )}<p class="small muted">Une personne reliée à un compte de l'Académie ne valide ni son rapport ni son paiement. La gérante valide les honoraires et chacun de leurs changements. Un nouveau montant vaut pour les mois préparés après sa validation.</p>${
    p.id
      ? ""
      : `<h3>Coller une liste</h3>${form("cxPrListe", [...cadre({}), champ("Liste copiée d'un tableur : nom, fonction, initiales, téléphone, adresse", `<textarea name="liste" rows="6" placeholder="Une personne par ligne"></textarea>`, true)], bouton("Ajouter", "prListe"))}<p class="small muted">Le montant, le projet et les dates valent pour toute la liste. Collez une liste par montant.</p>`
  }`;
}

export function vPrestataires() {
  return page("Prestataires", "", () => {
    const pr = parId(S.compta.prestations, S.prSel);
    return (
      `<h2>Mois</h2>${leMois()}<h2>Personnes</h2>${annuaire()}` +
      (pr ? detail(pr) : "") +
      lecture((p) => p.prestation || p.mois)
    );
  });
}

/* ---------- Actions ---------- */
const ouvrir = (id) => {
  S.prSel = id;
  S.pieceSel = null;
  S.subJump = true;
};
const voirPiece = (code) => {
  S.pieceSel = code;
  S.subJump = true;
};
const change = async (id, v, message, trace) => {
  const pr = parId(S.compta.prestations, id);
  await ecrire(
    "prestations/" + id,
    { ...pr, ...v },
    message,
    trace && `${trace} · ${pr.nom} · ${pr.mois} · ${fcfa(pr.montant)}`,
  );
  ouvrir(id);
};
/** Crée la facture d'un mois validé, puis son document. La base donne le numéro et refuse un second exemplaire. */
async function facturer(pr, le) {
  const id = idFacture(pr);
  await S.db.doc("factures/" + id).create({
    type: "fournisseur",
    tiers: pr.nom,
    numero: "à attribuer",
    date: le,
    echeance: addDays(le, delaisDe(regles(), bailleurDe(pr)).paiement),
    ht: pr.montant,
    tva: 0,
    categorie: pr.categorie,
    projet: pr.projet,
    libelle: `${pr.fonction}, ${moisLab(pr.mois)}`,
    piece: pr.rapport.ref,
    prestation: pr.id,
  });
  const f = (await S.db.doc("factures/" + id).get()).data();
  return editerFacture(pr, { ...f, id });
}
const payer = (pr, v, mode) => {
  const f = factureDe(pr);
  return ecrire("tresorerie", {
    ...v,
    montant: pr.montant,
    mode,
    sens: "decaissement",
    facture: f.id,
    projet: pr.projet,
    libelle: `${pr.nom} · ${f.numero}`,
  });
};
const lirePrestataire = (v) => {
  poserLigne(v);
  exiger(v.nom && v.fonction && v.montant > 0 && v.du, "Indiquez le nom, la fonction, le montant et le début.");
  const initiales = (v.initiales || initialesDe(v.nom)).toUpperCase();
  exiger(/^[A-Z]{1,6}$/.test(initiales), "Les initiales : une à six lettres sans accent.");
  /* La gérante valide en saisissant ; pour toute autre personne, la base garde le montant en attente. */
  return { ...v, initiales, ...(peut("compta.seul") ? { accord: { montant: v.montant } } : {}) };
};

actions({
  prMois: (_, el) => void (S.prMois = el.value),
  prProjet: (_, el) => void (S.prProjet = el.value),
  prOuvrir: ouvrir,
  prFiche: (id) => void (S.prFiche = id || null),
  prEnregistrer: async (id) => {
    const v = lirePrestataire(lire("cxPrest"));
    await ecrire(
      id ? "prestataires/" + id : "prestataires",
      v,
      peut("compta.seul")
        ? "Prestataire enregistré."
        : "Prestataire enregistré. Un nouveau montant attend la validation de la gérante.",
      `Prestataire · ${v.nom}`,
    );
    S.prFiche = null;
  },
  prListe: async () => {
    const { liste, ...commun } = lire("cxPrListe"),
      L = lireListe(liste);
    exiger(L.length, "Collez au moins une ligne.");
    poserLigne(commun);
    /* Une liste reprise après un arrêt : les personnes déjà inscrites sur ce projet sont passées. */
    const connus = new Set(
        S.compta.prestataires
          .filter((p) => (p.projet || "") === commun.projet && !(p.au && p.au < commun.du))
          .map((p) => p.nom.toLowerCase()),
      ),
      V = L.filter((x) => !connus.has(x.nom.toLowerCase())).map((x) => lirePrestataire({ ...commun, ...x }));
    exiger(V.length, "Toutes ces personnes sont déjà inscrites sur ce projet.");
    const n = await enSerie(V, (v) => ecrire("prestataires", v));
    flash(
      `${pl(n, "prestataire ajouté", "prestataires ajoutés")}${L.length > n ? `, ${L.length - n} déjà dans la liste` : ""}.`,
    );
  },
  prHonoraires: async (id) => {
    const p = parId(S.compta.prestataires, id);
    await ecrire(
      "prestataires/" + id,
      { ...p, accord: { montant: p.montant } },
      "Honoraires validés.",
      `Honoraires validés · ${p.nom} · ${fcfa(p.montant)}`,
    );
  },
  prHonorairesNon: async (id) => {
    const p = parId(S.compta.prestataires, id),
      motif = prompt("Motif du refus :");
    if (!motif || !motif.trim()) return true;
    await ecrire(
      "prestataires/" + id,
      { ...p, refusHonoraires: { motif: motif.trim() } },
      "Honoraires refusés.",
      `Honoraires refusés · ${p.nom} · ${fcfa(p.montant)}`,
    );
  },
  prSupprimer: async (id) => {
    const p = parId(S.compta.prestataires, id);
    if (!confirm(`Supprimer ${p.nom} de la liste ?`)) return true;
    await supprimer("prestataires/" + id, "Prestataire supprimé.", `Prestataire supprimé · ${p.nom}`);
    S.prFiche = null;
  },
  prPreparer: async (m) => {
    const L = missions(m).filter((p) => honoraires(p) != null && !parId(S.compta.prestations, `${m}_${p.id}`)),
      n = await enSerie(L, (p) => S.db.doc(`prestations/${m}_${p.id}`).create({ mois: m, prestataire: p.id }));
    flash(`${pl(n, "suivi ouvert", "suivis ouverts")} pour ${moisLab(m)}.`);
  },
  prRapport: async (id) => {
    const pr = parId(S.compta.prestations, id),
      v = lire("cxPrRap"),
      pieces = { ...(pr.pieces || {}) };
    exiger(v.ref, "Indiquez où le rapport est classé.");
    exiger(v.le <= todayIso(), "La date de réception ne peut pas être à venir.");
    exiger(v.montant > 0 && v.montant <= pr.forfait, `Le montant va de 1 à ${fcfa(pr.forfait)}.`);
    ((bailleurDe(pr) || {}).piecesPrestation || []).forEach((p, i) => {
      if (v["j" + i]) pieces[p] = { le: v.le, ref: v["j" + i] };
      else delete pieces[p];
    });
    await change(
      id,
      { statut: "Reçu", rapport: { le: v.le, ref: v.ref }, montant: v.montant, observation: v.observation, pieces },
      "Rapport enregistré : il attend la validation.",
    );
  },
  prRapportsTout: async (m) => {
    const v = lire("cxPrRaps"),
      L = duMois(m).filter((pr) => v["ref_" + pr.id]);
    exiger(L.length, "Indiquez où au moins un rapport est classé.");
    exiger(v.le && v.le <= todayIso(), "La date de réception ne peut pas être à venir.");
    const n = await enSerie(L, (pr) =>
      ecrire("prestations/" + pr.id, { ...pr, statut: "Reçu", rapport: { le: v.le, ref: v["ref_" + pr.id] } }),
    );
    flash(`${pl(n, "rapport enregistré", "rapports enregistrés")} : en attente de validation.`);
  },
  prValiderTout: async (m) => {
    const ids = new Set(cochesLot("rapports")),
      L = duMois(m).filter((pr) => ids.has(pr.id));
    exiger(L.length, "Cochez les rapports lus.");
    const n = await enSerie(L, (pr) =>
      ecrire(
        "prestations/" + pr.id,
        { ...pr, statut: "Validé" },
        null,
        `Rapport validé · ${pr.nom} · ${pr.mois} · ${fcfa(pr.montant)}`,
      ),
    );
    flash(`${pl(n, "rapport validé", "rapports validés")}.`);
  },
  prValider: (id) => change(id, { statut: "Validé" }, "Rapport validé.", "Rapport validé"),
  prRenvoyer: async (id) => {
    const motif = prompt("Ce qui doit être corrigé :");
    if (!motif || !motif.trim()) return true;
    await change(id, { statut: "À recevoir", renvoi: { motif: motif.trim() } }, "Rapport renvoyé.", "Rapport renvoyé");
  },
  prRetirer: async (id) => {
    const pr = parId(S.compta.prestations, id);
    if (!confirm(`Retirer ${pr.nom} du mois ${moisLab(pr.mois)} ?`)) return true;
    await supprimer("prestations/" + id, "Mois retiré.", `Mois retiré · ${pr.nom} · ${pr.mois}`);
    S.prSel = null;
  },
  prFacturer: async (id) => {
    const code = await facturer(parId(S.compta.prestations, id), lire("cxPrFac1").date);
    flash(`Facture éditée, code ${code}.`);
    voirPiece(code);
  },
  prFacturerTout: async (m) => {
    const { date: le } = lire("cxPrFac"),
      L = duMois(m).filter((pr) => etapeDe(pr).cle === "facturer"),
      n = await enSerie(L, (pr) => facturer(pr, le));
    flash(`${pl(n, "facture éditée", "factures éditées")}.`);
  },
  prEditerFacture: async (id) => {
    const pr = parId(S.compta.prestations, id);
    voirPiece(await editerFacture(pr, factureDe(pr)));
  },
  prPayerTout: async (m) => {
    const v = lire("cxPrPay"),
      c = parId(comptes(), v.compte),
      L = duMois(m).filter((pr) => etapeDe(pr).cle === "payer" && c && modeVaAvec(pr.mode, c.num));
    exiger(c, "Choisissez le compte.");
    exiger(L.length, "Aucune de ces factures ne se paie depuis ce compte : vérifiez leur mode de paiement.");
    if (
      !confirm(
        `Enregistrer ${pl(L.length, "paiement", "paiements")}, ${fcfa(somme(L, (x) => x.montant))}, depuis ${c.nom} ?`,
      )
    )
      return true;
    const n = await enSerie(L, (pr) => payer(pr, v, pr.mode));
    flash(`${pl(n, "paiement enregistré", "paiements enregistrés")} : en attente de signature.`);
  },
  prEtat: async (m) => {
    const L = duMois(m)
        .map((pr) => ({ pr, f: factureDe(pr) }))
        .filter((x) => x.f),
      P = [...new Set(L.map((x) => x.pr.projet))];
    exiger(P.length === 1, "Choisissez d'abord un projet : un état de paiement par projet.");
    voirPiece(await editerEtat(m, L, P[0]));
  },
  prEditerDecharge: async (id) => {
    const pr = parId(S.compta.prestations, id);
    voirPiece(await editerDecharge(pr, factureDe(pr), S.compta.ops));
  },
  prDecharge: async (id) => {
    const v = lire("cxPrDec");
    exiger(v.ref && v.le <= todayIso(), "Indiquez la date de signature et le classement.");
    await change(id, { decharge: v }, "Décharge classée : le mois est terminé.");
  },
  prExport: async () => {
    const m = moisVu();
    await telecharger(`prestataires_${m}.csv`, [
      ["Mois", "Nom", "Fonction", "Projet", "Bailleur", "Montant", "Mode", "Étape", "Facture", "Échéance"],
      ...duMois(m).map((pr) => {
        const f = factureDe(pr) || {};
        return [
          m,
          pr.nom,
          pr.fonction,
          pr.projet,
          (bailleurDe(pr) || { nom: "Fonds propres" }).nom,
          pr.montant,
          pr.mode,
          etapeDe(pr).texte,
          f.numero || "",
          f.echeance || "",
        ];
      }),
    ]);
    return true;
  },
});
