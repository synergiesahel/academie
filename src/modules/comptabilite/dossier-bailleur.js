/**
 * Comptabilité · budgets et dossier du bailleur
 * Le budget d'un projet se colle une fois ; chaque dépense choisit sa ligne. Le
 * dossier réunit, pour un projet et une période, le décompte dans la forme du
 * budget, la liste numérotée des pièces et le rapprochement du compte dédié.
 * Écrit dans compta/main (budgets), tresorerie (ligne) et pieces.
 */
import { pluriel } from "../../core/format.js";
import { peut } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { lecture, listePieces } from "./achats.js";
import { decompte, depenses, lireBudget, memeProjet, trimestrePrecedent } from "./budget.js";
import { somme } from "./calculs.js";
import { enregistrerDocument, kv, signatures } from "./documents-achat.js";
import { rapprochementGarde } from "./rapprochements.js";
import { bailleursDuProjet } from "./regles-achats.js";
import {
  actions,
  bouton,
  budgets,
  champ,
  choix,
  comptes,
  date,
  ecrire,
  enregistrerReglages,
  esc,
  exiger,
  fcfa,
  flash,
  form,
  fr,
  lire,
  nu,
  num,
  optionsDe,
  parId,
  projet,
  table,
  telecharger,
  todayIso,
  tuile,
  vide,
} from "./service.js";

const MODELE = "Dossier du bailleur";
const budgetDe = (p) => budgets().find((b) => memeProjet(b.projet, p));
const bailleurDe = (p) => bailleursDuProjet(S.compta.cfg.regles, p)[0];

/* ---------- Budgets (rubrique Comptes) ---------- */
export function budgetsHtml() {
  const B = budgets(),
    b = budgetDe(S.budSel) || { projet: "", lignes: [] };
  return `<p class="sub">Le budget signé avec le bailleur, une fois par projet. Les dépenses choisissent ensuite leur ligne, et le dossier du bailleur se monte seul dans Résultat.</p>${
    B.length
      ? table(
          ["Projet", "#Lignes", "#Montant", ""],
          B.map(
            (x) =>
              `<tr><td><b>${esc(x.projet)}</b></td><td class="num">${x.lignes.length}</td>${num(somme(x.lignes, (l) => l.montant))}<td>${peut("compta.valider") ? bouton("Modifier", "budOuvrir", x.projet, { ghost: true, titre: "Modifier le budget de " + x.projet }) : ""}</td></tr>`,
          ),
        )
      : vide("Aucun budget enregistré.")
  }${
    peut("compta.valider")
      ? `<h3>${b.projet ? "Modifier " + esc(b.projet) : "Coller un budget"}</h3>${form(
          "cxBud",
          [
            projet(b.projet).replace("Projet (facultatif)", "Projet"),
            champ(
              "Budget copié du tableur : code, intitulé, montant",
              `<textarea name="budget" rows="8" placeholder="3.1	Transport	1 200 000">${esc(b.lignes.map((l) => [l.code, l.lib, l.montant].join("\t")).join("\n"))}</textarea>`,
              true,
            ),
          ],
          bouton("Enregistrer", "budEnregistrer") +
            (b.projet ? bouton("Nouveau", "budOuvrir", "", { ghost: true }) : ""),
        )}<p class="small muted">Une ligne par poste. Les titres et les totaux sont ignorés.</p>`
      : `<p class="small muted">La direction ou la gérante enregistre un budget.</p>`
  }`;
}

/* ---------- Dossier (rubrique Résultat) ---------- */
const periode = () => {
  const [du, au] = trimestrePrecedent(todayIso());
  return { projet: (budgets()[0] || {}).projet, du, au, ...(S.dosBai || {}) };
};
/** Tout ce que montre le dossier, et ce qui manque pour l'éditer. */
function calculer({ projet: p, du, au }) {
  const b = budgetDe(p),
    X = depenses(S.compta, p, au),
    D = decompte(b, X, du),
    codes = new Set(b.lignes.map((l) => l.code)),
    P = X.filter((x) => x.date >= du),
    sansLigne = X.filter((x) => !codes.has(x.ligne)),
    sansPiece = P.filter((x) => x.manque),
    C = comptes()
      .filter((c) => memeProjet(c.projet, p) && c.du <= au)
      .map((c) => ({ c, r: rapprochementGarde(c.id, au) })),
    attente = S.compta.ops.filter((o) => o.statut === "À valider" && o.date <= au && memeProjet(o.projet, p)).length;
  return { b, X, D, P, sansLigne, sansPiece, C, attente, sansReleve: C.filter((x) => !x.r) };
}
const lignesDecompte = (D, cellule) => [
  ...D.lignes.map((l) => [l.code, l.lib, l.montant, l.avant, l.periode, l.cumul, l.solde]),
  ...(D.hors.cumul || D.hors.periode
    ? [["", "Dépenses sans ligne du budget", 0, D.hors.avant, D.hors.periode, D.hors.cumul, -D.hors.cumul]]
    : []),
  cellule,
];
const totalDe = (D) => ["", "Total", D.total.montant, D.total.avant, D.total.periode, D.total.cumul, D.total.solde];
const T = ["Code", "Ligne du budget", "Budget", "Avant la période", "Période", "Cumul", "Solde"];

export function dossierHtml() {
  if (!budgets().length)
    return vide(
      'Enregistrez d\'abord le budget du projet dans <a href="#" data-go="comptes">Comptes</a>, onglet Budgets.',
    );
  const f = periode(),
    choixProjet = form(
      "cxDos",
      [
        choix(
          "Projet",
          "projet",
          budgets().map((b) => b.projet),
          f.projet,
        ),
        date("Du", "du", f.du),
        date("Au", "au", f.au),
      ],
      bouton("Afficher", "dosVoir"),
    );
  if (!budgetDe(f.projet)) return choixProjet;
  const K = calculer(f),
    m = (n) => `<td class="num nb${n < 0 ? " cell-Rouge" : ""}">${nu(n)}</td>`,
    options = (x) => optionsDe([["", "Choisir"], ...K.b.lignes.map((l) => [l.code, `${l.code} ${l.lib}`])], x.ligne),
    manques = [
      K.sansLigne.length && `${pluriel(K.sansLigne.length, "dépense")} sans ligne du budget`,
      K.sansPiece.length && `${pluriel(K.sansPiece.length, "dépense")} sans pièce`,
      ...K.sansReleve.map((x) => `rapprochement de ${esc(x.c.nom)} au ${fr(f.au)} à garder dans Trésorerie`),
      K.attente && `${pluriel(K.attente, "paiement")} en attente de signature`,
    ].filter(Boolean),
    E = S.compta.pieces.filter((p) => p.modele === MODELE && memeProjet(p.projetDossier, f.projet));
  return `${choixProjet}<div class="tiles">${tuile("Dépensé sur la période", fcfa(K.D.total.periode), "", `${K.P.length} opération${K.P.length > 1 ? "s" : ""}`)}${tuile("Dépensé depuis le début", fcfa(K.D.total.cumul), "", K.D.total.montant ? `${Math.round((K.D.total.cumul / K.D.total.montant) * 100)} % du budget` : "")}${tuile("Reste au budget", fcfa(K.D.total.solde), K.D.total.solde < 0 ? "Rouge" : "", esc((bailleurDe(f.projet) || { nom: "Fonds propres" }).nom))}</div>${
    manques.length
      ? `<div class="banner" style="margin-top:14px">À compléter : ${manques.join(" ; ")}.</div>`
      : `<div class="banner info" style="margin-top:14px">Le dossier est complet.</div>`
  }<h3>Décompte</h3>${table(
    T.map((x, i) => (i > 1 ? "#" + x : x)),
    lignesDecompte(K.D, totalDe(K.D)).map(
      ([c, l, ...n], i, L) =>
        `<tr><td>${esc(c)}</td><td>${i === L.length - 1 ? `<b>${esc(l)}</b>` : esc(l)}</td>${n.map(m).join("")}</tr>`,
    ),
  )}<h3>Dépenses et pièces</h3>${
    K.P.length || K.sansLigne.length
      ? table(
          ["Date", "Dépense", "#Montant", "Ligne du budget", "Pièces"],
          [...new Set([...K.sansLigne, ...K.P])].map(
            (x) =>
              `<tr><td>${fr(x.date)}</td><td><b>${esc(x.tiers || x.libelle)}</b>${x.tiers ? `<div class="small muted">${esc(x.libelle)}</div>` : ""}</td>${m(x.montant)}<td><select data-cx="dosLigne|${esc(x.o.id)}" aria-label="Ligne du budget : ${esc(x.libelle)}">${options(x)}</select></td><td class="small">${x.preuves.map(([k, r]) => `${esc(k)} : ${esc(r)}`).join("<br>") || "–"}</td></tr>`,
          ),
        )
      : vide("Aucune dépense payée sur cette période.")
  }<div class="row" style="margin-top:16px">${bouton("Éditer dossier", "dosEditer")}${bouton("Exporter", "dosExport", "", { ghost: true })}<span class="small" data-msg role="status"></span></div><p class="small muted">Seules les dépenses payées et signées comptent. Les pièces originales restent au classement indiqué ; joignez-les dans l'ordre de la liste.</p>${E.length ? `<h3>Dossiers édités</h3>${listePieces(E)}` : ""}${lecture((p) => p.modele === MODELE)}`;
}

/** Document du dossier : décompte, pièces numérotées, rapprochement. */
function editerDossier(f, K) {
  const B = bailleurDe(f.projet),
    td = (n) => `<td class="r">${nu(n)}</td>`;
  return enregistrerDocument(
    MODELE,
    `${f.projet}, du ${fr(f.du)} au ${fr(f.au)}`,
    kv([
      ["Projet", f.projet],
      ["Bailleur", (B || {}).nom],
      ["Période", `du ${fr(f.du)} au ${fr(f.au)}`],
      ["Dépenses de la période", fcfa(K.D.total.periode)],
    ]) +
      `<h2>Décompte</h2><table class="pt"><thead><tr>${T.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${lignesDecompte(
        K.D,
        totalDe(K.D),
      )
        .map(
          ([c, l, ...n], i, L) =>
            `<tr${i === L.length - 1 ? ' class="tot"' : ""}><td>${esc(c)}</td><td>${esc(l)}</td>${n.map(td).join("")}</tr>`,
        )
        .join(
          "",
        )}</tbody></table><h2>Pièces</h2>${K.P.length ? `<table class="pt"><thead><tr><th>N°</th><th>Date</th><th>Dépense</th><th>Ligne</th><th>Montant</th><th>Pièces</th></tr></thead><tbody>${K.P.map((x, i) => `<tr><td>${i + 1}</td><td>${fr(x.date)}</td><td>${esc([x.tiers, x.libelle].filter(Boolean).join(", "))}</td><td>${esc(x.ligne)}</td>${td(x.montant)}<td>${x.preuves.map(([k, r]) => `${esc(k)} : ${esc(r)}`).join("<br>")}</td></tr>`).join("")}</tbody></table>` : "<p>Aucune dépense sur cette période.</p>"}<h2>Rapprochement</h2>${
        K.C.length
          ? `<table class="pt"><thead><tr><th>Compte</th><th>Solde du relevé</th><th>Opérations pointées</th><th>Écart</th><th>État</th></tr></thead><tbody>${K.C.map(({ c, r }) => `<tr><td>${esc(c.nom)}</td>${td(r.rapprochement.releve)}${td(r.rapprochement.pointe)}${td(r.rapprochement.ecart)}<td>${esc(r.id)}${r.rapprochement.explication ? `<br>${esc(r.rapprochement.explication)}` : ""}</td></tr>`).join("")}</tbody></table>`
          : "<p>Aucun compte de trésorerie n'est rattaché à ce projet.</p>"
      }` +
      signatures([
        ["Établi par", ""],
        ["Pour le cabinet", ""],
      ]),
    { projetDossier: f.projet, du: f.du, au: f.au },
  );
}

actions({
  budOuvrir: (p) => {
    S.budSel = p || null;
  },
  budEnregistrer: async () => {
    const v = lire("cxBud"),
      { lignes, ignorees } = lireBudget(v.budget);
    exiger(v.projet, "Indiquez le projet.");
    exiger(lignes.length, "Aucune ligne lue : trois colonnes, code, intitulé et montant.");
    exiger(new Set(lignes.map((l) => l.code)).size === lignes.length, "Deux lignes portent le même code.");
    const autres = budgets().filter((b) => !memeProjet(b.projet, S.budSel));
    exiger(
      !autres.some((b) => memeProjet(b.projet, v.projet)),
      `Le projet « ${v.projet} » a déjà un budget : ouvrez-le pour le modifier.`,
    );
    await enregistrerReglages(
      { budgets: [...autres, { projet: v.projet, lignes }] },
      `Budget enregistré : ${lignes.length} lignes, ${fcfa(somme(lignes, (l) => l.montant))}.${ignorees.length ? ` Lignes ignorées : ${ignorees.length}.` : ""}`,
      `Budget du projet ${v.projet} · ${lignes.length} lignes`,
    );
    S.budSel = null;
  },
  dosVoir: () => {
    const v = lire("cxDos");
    exiger(v.du && v.au && v.du <= v.au, "La période commence avant sa fin.");
    S.dosBai = v;
  },
  dosLigne: async (id, el) => {
    await ecrire("tresorerie/" + id, { ...parId(S.compta.ops, id), ligne: el.value }, "Ligne enregistrée.");
  },
  dosEditer: async () => {
    const f = periode(),
      K = calculer(f);
    exiger(f.au <= todayIso(), "La période n'est pas terminée.");
    exiger(!K.sansLigne.length, "Des dépenses n'ont pas de ligne du budget : choisissez-la dans la liste.");
    exiger(!K.sansPiece.length, "Des dépenses n'ont pas de pièce : indiquez leur justificatif.");
    exiger(!K.sansReleve.length, "Gardez d'abord le rapprochement du compte du projet à cette date, dans Trésorerie.");
    const code = await editerDossier(f, K);
    flash(`Dossier édité, code ${code}.`);
    S.pieceSel = code;
    S.subJump = true;
  },
  dosExport: async () => {
    const f = periode(),
      K = calculer(f);
    await telecharger(`dossier_${f.du}_${f.au}.csv`, [
      T,
      ...lignesDecompte(K.D, totalDe(K.D)),
      [],
      ["N°", "Date", "Tiers", "Libellé", "Ligne", "Montant", "Pièces"],
      ...K.P.map((x, i) => [
        i + 1,
        x.date,
        x.tiers,
        x.libelle,
        x.ligne,
        x.montant,
        x.preuves.map((p) => p.join(" : ")).join(" ; "),
      ]),
    ]);
    return true;
  },
});
