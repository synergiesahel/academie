/**
 * Comptabilité · immobilisations
 * Registre des biens : numéro, valeur, amortissement, lieu, détenteur, état
 * constaté à l'inventaire, sortie. Écrit dans immobilisations.
 */
import { S } from "../../core/state.js";
import { peut } from "../../core/permissions.js";
import { pill } from "../../ui/badge.js";
import { amorti, presentAu, somme, valeurNette } from "./calculs.js";
import { TYPES_BIENS } from "./plan-comptes.js";
import {
  actions,
  argent,
  bouton,
  choix,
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
  num,
  optionsDe,
  page,
  parId,
  supprimer,
  table,
  telecharger,
  texte,
  todayIso,
  tuile,
  vide,
} from "./service.js";

const ETATS = ["Neuf", "Bon", "Usé", "En panne", "Introuvable"];
const FEU_ETAT = { Neuf: "Vert", Bon: "Vert", Usé: "Orange", "En panne": "Orange", Introuvable: "Rouge" };
const MOTIFS = ["Cession", "Don", "Perte ou vol", "Mise au rebut", "Restitution au bailleur"];
const types = () => TYPES_BIENS.map(([n, l]) => [n, l]);
const dernier = (b) => (b.constats || []).slice(-1)[0] || null;
/** Biens présents, non constatés depuis un an. */
const aConstater = (t) => {
  const an = `${Number(t.slice(0, 4)) - 1}${t.slice(4)}`;
  return S.compta.biens.filter((b) => presentAu(b, t) && !((dernier(b) || {}).date > an) && b.service <= an);
};

function ajouter() {
  return (
    form(
      "cxBien",
      [
        texte("Bien", "nom", "", { plus: 'placeholder="Ordinateur portable, bureau…"' }),
        choix("Type", "compte", types()),
        argent("Valeur d'achat hors taxe", "valeur"),
        date("Mis en service le", "service"),
        texte("Durée d'usage (années)", "duree", "", {
          type: "number",
          plus: 'min="0" max="50" placeholder="selon le type"',
        }),
        date("Date de reprise", "repriseLe"),
        texte("Numéro de série", "serie"),
        texte("Lieu", "lieu"),
        texte("Détenteur", "detenteur"),
        choix("État", "etat", ETATS, "Bon"),
        texte("Pièce", "piece", "", { plus: 'placeholder="Lien https:// ou référence"' }),
      ],
      bouton("Ajouter", "bienAjouter"),
    ) +
    `<p class="small muted">Réservé aux biens que Synergie Sahel possède déjà : ils entrent dans les comptes à la date de reprise, avec l'amortissement déjà couru. Un nouveau bien s'inscrit depuis son dossier d'achat, qui garde la commande, la facture et le paiement.</p>`
  );
}
function plan(b) {
  if (!Number(b.duree)) return "";
  const L = [],
    fin = Number(b.service.slice(0, 4)) + Number(b.duree) + 1;
  let avant = 0;
  for (let y = Number(b.service.slice(0, 4)); y <= fin; y++) {
    const c = amorti(b, y + "-12-31");
    if (c === avant) break;
    L.push(`<tr><td>${y}</td>${num(c - avant)}${num(c)}${num(b.valeur - c)}</tr>`);
    avant = c;
  }
  return `<h3>Amortissement</h3>${table(["Année", "#Dotation", "#Cumul", "#Valeur nette"], L)}`;
}
function fiche(b, t) {
  const c = dernier(b);
  let h = `<h2>Bien : ${esc(b.numero)}</h2><div class="tiles">${tuile(esc(b.nom), fcfa(b.valeur), "", esc(libelleDe(b.compte)))}${tuile("Valeur nette", fcfa(valeurNette(b, t)), "", `${b.duree ? `amorti sur ${b.duree} ans` : "non amorti"}, depuis le ${fr(b.service)}`)}${tuile("État", esc(b.etat || "–"), FEU_ETAT[b.etat] || "", c ? `constaté le ${fr(c.date)}` : "aucun constat")}</div>`;
  if (b.sortie)
    h += `<div class="banner">Sorti le ${fr(b.sortie.date)} : ${esc(b.sortie.motif)}. ${esc(b.sortie.note || "")}</div>`;
  h += `<h3>Fiche</h3>${form("cxBienF", [texte("Bien", "nom", b.nom), texte("Numéro de série", "serie", b.serie), texte("Lieu", "lieu", b.lieu), texte("Détenteur", "detenteur", b.detenteur), texte("Pièce", "piece", b.piece), texte("Note", "note", b.note)], bouton("Enregistrer", "bienFiche", b.id) + (b.piece ? `<span class="small">${lien(b.piece)}</span>` : ""))}`;
  if (!b.sortie) {
    h += `<h3>Constat d'inventaire</h3>${form("cxConst", [date("Date", "date", t), choix("État", "etat", ETATS, b.etat || "Bon"), texte("Observation", "note")], bouton("Constater", "bienConstat", b.id))}`;
    if (peut("compta.valider"))
      h += `<h3>Sortie du registre</h3>${form("cxSortie", [date("Date", "date", t), choix("Motif", "motif", MOTIFS), texte("Précision", "note", "", { plus: 'placeholder="Acheteur, procès-verbal, décision"' })], bouton("Sortir", "bienSortir", b.id))}<p class="small muted">Le prix d'une cession s'encaisse dans Trésorerie, catégorie « Cession d'un bien immobilisé ».</p>`;
  }
  h += plan(b);
  if ((b.constats || []).length)
    h += `<h3>Constats</h3>${table(
      ["Date", "État", "Observation"],
      [...b.constats]
        .reverse()
        .map((x) => `<tr><td>${fr(x.date)}</td><td>${esc(x.etat)}</td><td>${esc(x.note || "")}</td></tr>`),
    )}`;
  return (
    h +
    `<div class="row" style="margin-top:16px">${b.achat ? `<button type="button" class="btn ghost" data-jump="achats|achSel|${esc(b.achat)}">Dossier d'achat</button>` : ""}${bouton("Supprimer", "bienSupprimer", b.id, { ghost: true, titre: "Supprimer un bien saisi par erreur" })}</div>`
  );
}

const filtres = (t) =>
  S.compta.biens
    .filter(
      (b) =>
        (S.cxBE === "sortis" ? b.sortie : presentAu(b, t)) &&
        (!S.cxBT || b.compte === S.cxBT) &&
        (!S.cxBL || (b.lieu || "") === S.cxBL),
    )
    .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));

export function vImmobilisations() {
  return page("Immobilisations", "", () => {
    const C = S.compta,
      t = todayIso(),
      P = C.biens.filter((b) => presentAu(b, t)),
      brut = somme(P, (b) => b.valeur),
      net = somme(P, (b) => valeurNette(b, t)),
      X = aConstater(t),
      F = filtres(t),
      lieux = [...new Set(C.biens.map((b) => b.lieu).filter(Boolean))].sort(),
      ligne = (b) =>
        `<tr><td><b>${esc(b.numero)}</b></td><td>${esc(b.nom)}<div class="small muted">${esc(libelleDe(b.compte))}</div></td><td>${esc(b.lieu || "–")}<div class="small muted">${esc(b.detenteur || "")}</div></td><td>${fr(b.service)}</td>${num(b.valeur)}${num(valeurNette(b, t))}<td>${b.sortie ? "Sorti" : pill(FEU_ETAT[b.etat], (b.etat || "–").toLowerCase())}</td><td>${bouton("Ouvrir", "bienOuvrir", b.id, { ghost: true, titre: "Ouvrir le bien " + b.numero })}</td></tr>`,
      T = ["Numéro", "Bien", "Lieu et détenteur", "En service", "#Valeur", "#Valeur nette", "État", ""];
    let h = `<div class="tiles">${tuile("Biens", String(P.length), "", "au registre")}${tuile("Valeur d'achat", fcfa(brut), "", "biens présents")}${tuile("Valeur nette", fcfa(net), "", `${fcfa(brut - net)} amortis`)}${tuile("À constater", String(X.length), X.length ? "Orange" : "Vert", "sans constat depuis un an")}</div>`;
    h += `<h2>Registre</h2><div class="toolbar"><select data-cx="filtre|cxBE" aria-label="Présence">${optionsDe(
      [
        ["", "Biens présents"],
        ["sortis", "Biens sortis"],
      ],
      S.cxBE,
    )}</select><select data-cx="filtre|cxBT" aria-label="Type">${optionsDe([["", "Tous les types"], ...types()], S.cxBT)}</select><select data-cx="filtre|cxBL" aria-label="Lieu">${optionsDe([["", "Tous les lieux"], ...lieux], S.cxBL)}</select>${bouton("Exporter", "bienExport", "", { ghost: true })}</div>${F.length ? table(T, F.map(ligne)) : vide("Aucun bien avec ces filtres.")}`;
    h += `<h2>Inventaire</h2>${
      X.length
        ? `<p>Ces biens n'ont pas été vus depuis un an. Vérifiez chacun sur place, puis notez son état.</p>${table(
            ["Numéro", "Bien", "Lieu et détenteur", "Dernier constat", "État constaté"],
            X.map(
              (b) =>
                `<tr><td><b>${esc(b.numero)}</b></td><td>${esc(b.nom)}</td><td>${esc(b.lieu || "–")}<div class="small muted">${esc(b.detenteur || "")}</div></td><td>${fr((dernier(b) || {}).date)}</td><td><select data-cx="bienVu|${esc(b.id)}" aria-label="État de ${esc(b.numero)}">${optionsDe([["", "Choisir"], ...ETATS], "")}</select></td></tr>`,
            ),
          )}`
        : vide("Tous les biens ont été constatés depuis moins d'un an.")
    }`;
    h += `<h2>Reprendre</h2>${ajouter()}`;
    const b = parId(C.biens, S.immoSel);
    return h + (b ? fiche(b, t) : "");
  });
}

const constater = (b, x) => ({ ...b, etat: x.etat, constats: [...(b.constats || []), x] });
const revenir = (id) => {
  S.immoSel = id;
  S.subJump = true;
};
actions({
  bienOuvrir: revenir,
  bienAjouter: async () => {
    const v = lire("cxBien"),
      type = TYPES_BIENS.find((x) => x[0] === v.compte);
    exiger(v.nom && v.valeur > 0 && v.service && v.repriseLe, "Indiquez le bien, sa valeur et ses deux dates.");
    revenir(
      await ecrire(
        "immobilisations",
        { ...v, duree: v.duree === "" ? type[2] : Number(v.duree) },
        "Bien ajouté au registre.",
        `Bien repris · ${v.nom} · ${fcfa(v.valeur)}`,
      ),
    );
  },
  bienFiche: async (id) => {
    await ecrire("immobilisations/" + id, { ...parId(S.compta.biens, id), ...lire("cxBienF") }, "Fiche enregistrée.");
    revenir(id);
  },
  bienConstat: async (id) => {
    const v = lire("cxConst");
    exiger(v.date, "Indiquez la date.");
    await ecrire("immobilisations/" + id, constater(parId(S.compta.biens, id), v), "Constat enregistré.");
    revenir(id);
  },
  bienVu: async (id, el) => {
    if (!el.value) return true;
    const b = parId(S.compta.biens, id);
    await ecrire(
      "immobilisations/" + id,
      constater(b, { date: todayIso(), etat: el.value, note: "" }),
      `${b.numero} : ${el.value.toLowerCase()}.`,
    );
  },
  bienSortir: async (id) => {
    const v = lire("cxSortie"),
      b = parId(S.compta.biens, id);
    exiger(v.date, "Indiquez la date.");
    if (!confirm(`Sortir ${b.nom} du registre (${v.motif.toLowerCase()}) ?`)) return true;
    await ecrire(
      "immobilisations/" + id,
      { ...b, sortie: v },
      "Bien sorti du registre.",
      `Bien sorti · ${b.numero} · ${v.motif}`,
    );
    revenir(id);
  },
  bienSupprimer: async (id) => {
    const b = parId(S.compta.biens, id);
    if (!confirm(`Supprimer ${b.numero}, saisi par erreur ? Un bien perdu ou vendu se sort du registre.`)) return true;
    await supprimer("immobilisations/" + id, "Bien supprimé.", `Bien supprimé · ${b.numero} · ${b.nom}`);
    S.immoSel = null;
  },
  bienExport: async () => {
    const t = todayIso();
    await telecharger(`immobilisations_${t}.csv`, [
      [
        "Numéro",
        "Bien",
        "Compte",
        "Série",
        "Lieu",
        "Détenteur",
        "En service",
        "Durée",
        "Valeur",
        "Amorti",
        "Valeur nette",
        "État",
        "Dernier constat",
        "Sortie",
        "Motif",
      ],
      ...filtres(t).map((b) => [
        b.numero,
        b.nom,
        b.compte,
        b.serie || "",
        b.lieu || "",
        b.detenteur || "",
        b.service,
        Number(b.duree) || 0,
        b.valeur,
        amorti(b, t),
        valeurNette(b, t),
        b.etat || "",
        (dernier(b) || {}).date || "",
        (b.sortie || {}).date || "",
        (b.sortie || {}).motif || "",
      ]),
    ]);
    return true;
  },
});
