/**
 * Comptabilité · écritures
 * Journal en partie double, tiré des opérations, des factures et des biens ;
 * écritures diverses, écriture de paie, balance, exports. Écrit dans ecritures.
 */
import { moisLab } from "../../core/format.js";
import { peut } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { pill } from "../../ui/badge.js";
import { JOURNAUX, balance, ecriturePaie, ecritures, finDeMois, memesLignes, totauxLignes } from "./calculs.js";
import { planDe } from "./plan-comptes.js";
import {
  actions,
  bouton,
  choix,
  date,
  ecrire,
  esc,
  exiger,
  fcfa,
  fr,
  libelleDe,
  lire,
  nu,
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

const periode = () => S.cxPer || todayIso().slice(0, 7);
/** Mois ou année choisis : [du, au]. */
const bornes = (p) => (p.length === 4 ? [p + "-01-01", p + "-12-31"] : [p + "-01", finDeMois(p)]);
export function choixPeriode() {
  const t = todayIso().slice(0, 7),
    C = S.compta,
    D = [...C.ops, ...C.factures, ...C.manuelles].map((x) => x.date.slice(0, 7)),
    M = [...new Set([t, ...D])].sort().reverse(),
    A = [...new Set(M.map((m) => m.slice(0, 4)))];
  return `<select data-cx="filtre|cxPer" aria-label="Période">${optionsDe([...A.map((a) => [a, "Année " + a]), ...M.map((m) => [m, moisLab(m)])], periode())}</select>`;
}
export const borne = () => bornes(periode());
const deLaPeriode = () => {
  const [du, au] = borne();
  return ecritures(S.compta, au).filter((e) => e.date >= du && (!S.cxJou || e.journal === S.cxJou));
};
const NB = 8;

function paie() {
  const M = [...new Set(Object.values(S.paie || {}).map((p) => p.mois))].filter(Boolean).sort().reverse();
  if (!peut("rh")) return vide("L'écriture de paie demande aussi l'accès à la paie.");
  const L = M.map((m) => [m, ecriturePaie(Object.values(S.paie), m)]).filter(([, e]) => e.nb);
  if (!L.length) return vide("Aucun bulletin validé à comptabiliser.");
  return `${table(
    ["Mois", "#Bulletins", "#Total", "État", ""],
    L.map(([m, e]) => {
      const x = S.compta.manuelles.find((y) => y.paie === m),
        ok = x && memesLignes(x.lignes, e.lignes);
      return `<tr><td>${moisLab(m)}</td><td class="num">${e.nb}</td>${num(totauxLignes(e.lignes).debit)}<td>${ok ? pill("Vert", "comptabilisé") : x ? pill("Orange", "bulletins modifiés") : pill("Orange", "à comptabiliser")}</td><td>${ok ? "" : bouton(x ? "Actualiser" : "Comptabiliser", "ecrPaie", m)}</td></tr>`;
    }),
  )}<p class="small muted">L'écriture reprend les totaux des bulletins validés, sans aucun nom. Le versement des salaires se saisit ensuite dans Trésorerie, catégorie « Salaires nets », avec le mois de paie.</p>`;
}

export function vEcritures() {
  return page("Écritures", "", () => {
    const [du, au] = borne(),
      E = deLaPeriode(),
      T = totauxLignes(E.flatMap((e) => e.lignes)),
      B = balance(ecritures(S.compta, au), du, au),
      attente = B.find((c) => c.compte === "471"),
      P = planDe(S.compta.cfg),
      barre = (plus = "") => `<div class="toolbar">${choixPeriode()}${plus}</div>`;
    let h = `<div class="tiles">${tuile("Écritures", String(E.length), "", esc(periode().length === 4 ? "année " + periode() : moisLab(periode())))}${tuile("Total débit", fcfa(T.debit), T.debit === T.credit ? "Vert" : "Rouge", T.debit === T.credit ? "égal au crédit" : "différent du crédit")}${tuile("Compte d'attente", fcfa(attente ? Math.abs(attente.solde) : 0), attente && attente.solde ? "Orange" : "Vert", "à répartir avec l'expert-comptable")}</div>`;
    h += `<h2>Journal</h2>${barre(
      `<select data-cx="filtre|cxJou" aria-label="Journal">${optionsDe([["", "Tous les journaux"], ...Object.entries(JOURNAUX)], S.cxJou)}</select>${bouton("Exporter", "ecrExport", "", { ghost: true })}`,
    )}${
      E.length
        ? table(
            ["Date", "Journal", "Libellé", "Compte", "#Débit", "#Crédit", ""],
            E.map(
              (e) =>
                `<tr><td>${fr(e.date)}</td><td>${JOURNAUX[e.journal] || esc(e.journal)}</td><td>${esc(e.libelle)}<div class="small muted">${esc(e.piece || "")}</div></td><td class="small">${e.lignes.map((l) => `<div>${esc(l.compte)} ${esc(P[l.compte] || "")}</div>`).join("")}</td><td class="num nb">${e.lignes.map((l) => `<div>${l.debit ? nu(l.debit) : "&nbsp;"}</div>`).join("")}</td><td class="num nb">${e.lignes.map((l) => `<div>${l.credit ? nu(l.credit) : "&nbsp;"}</div>`).join("")}</td><td>${e.manuelle ? bouton("Supprimer", "ecrSupprimer", e.id, { ghost: true }) : ""}</td></tr>`,
            ),
          )
        : vide("Aucune écriture sur cette période.")
    }`;
    h += `<h2>Balance</h2>${barre(bouton("Exporter", "balExport", "", { ghost: true }))}${
      B.length
        ? table(
            ["Compte", "Libellé", "#Report", "#Débit", "#Crédit", "#Solde débiteur", "#Solde créditeur"],
            B.map(
              (c) =>
                `<tr><td>${esc(c.compte)}</td><td>${esc(P[c.compte] || "")}</td>${num(c.report, true)}${num(c.debit, true)}${num(c.credit, true)}${num(Math.max(0, c.solde), true)}${num(Math.max(0, -c.solde), true)}</tr>`,
            ),
          )
        : vide("Aucun mouvement.")
    }`;
    h += `<h2>Paie</h2>${paie()}`;
    h += `<h2>Écriture diverse</h2><datalist id="cxPlan">${Object.entries(P)
      .filter(([n]) => !/^5/.test(n))
      .sort()
      .map(([n, l]) => `<option value="${esc(n)}">${esc(l)}</option>`)
      .join("")}</datalist><div class="panel" id="cxEcr"><div class="champs">${date("Date", "date")}${choix(
      "Journal",
      "journal",
      [
        ["OD", JOURNAUX.OD],
        ["AN", JOURNAUX.AN],
      ],
    )}${texte("Pièce", "piece")}${texte("Libellé", "libelle", "", { large: true })}</div><div class="tw" style="margin-top:14px"><table class="saisie"><thead><tr><th>Compte</th><th class="num">Débit</th><th class="num">Crédit</th></tr></thead><tbody>${Array.from(
      { length: NB },
      (_, i) =>
        `<tr><td><input name="c${i}" list="cxPlan" inputmode="numeric" aria-label="Compte ${i + 1}" style="width:130px"></td>${["d", "k"].map((x) => `<td class="num"><input name="${x}${i}" inputmode="numeric" data-type="argent" aria-label="${x === "d" ? "Débit" : "Crédit"} ${i + 1}" style="width:140px"></td>`).join("")}</tr>`,
    ).join(
      "",
    )}</tbody></table></div><div class="row" style="margin-top:16px">${bouton("Enregistrer", "ecrAjouter")}<span class="small" data-msg role="status"></span></div></div>`;
    return h;
  });
}

actions({
  ecrAjouter: async () => {
    const v = lire("cxEcr"),
      L = [];
    for (let i = 0; i < NB; i++)
      if (v["c" + i] || v["d" + i] || v["k" + i])
        L.push({ compte: v["c" + i], debit: v["d" + i] || 0, credit: v["k" + i] || 0 });
    const T = totauxLignes(L);
    exiger(v.date && v.libelle, "Indiquez la date et le libellé.");
    exiger(
      !L.some((l) => /^5/.test(l.compte)),
      "Une banque, une caisse ou un compte mobile money ne se mouvemente pas à la main : passez par Trésorerie.",
    );
    exiger(
      L.length > 1 && T.debit === T.credit && T.debit > 0,
      `L'écriture n'est pas équilibrée : débit ${fcfa(T.debit)}, crédit ${fcfa(T.credit)}.`,
    );
    await ecrire(
      "ecritures",
      { date: v.date, libelle: v.libelle, journal: v.journal, piece: v.piece, lignes: L },
      "Écriture enregistrée.",
      `Écriture diverse · ${v.libelle} · ${fcfa(T.debit)}`,
    );
  },
  ecrPaie: async (m) => {
    const e = ecriturePaie(Object.values(S.paie), m),
      x = S.compta.manuelles.find((y) => y.paie === m);
    await ecrire(
      x ? "ecritures/" + x.id : "ecritures",
      {
        date: finDeMois(m),
        libelle: "Paie : " + moisLab(m).toLowerCase(),
        journal: "PA",
        piece: "",
        paie: m,
        lignes: e.lignes,
      },
      `Paie comptabilisée : ${moisLab(m).toLowerCase()}.`,
      `Écriture de paie · ${moisLab(m)}`,
    );
  },
  ecrSupprimer: async (id) => {
    const e = parId(S.compta.manuelles, id);
    if (!confirm(`Supprimer l'écriture « ${e.libelle} » ?`)) return true;
    await supprimer("ecritures/" + id, "Écriture supprimée.", `Écriture supprimée · ${e.libelle}`);
  },
  ecrExport: async () => {
    await telecharger(`journal_${periode()}.csv`, [
      ["Date", "Journal", "Pièce", "Libellé", "Projet", "Compte", "Intitulé", "Débit", "Crédit"],
      ...deLaPeriode().flatMap((e) =>
        e.lignes.map((l) => [
          e.date,
          e.journal,
          e.piece || "",
          e.libelle,
          e.projet || "",
          l.compte,
          libelleDe(l.compte),
          l.debit,
          l.credit,
        ]),
      ),
    ]);
    return true;
  },
  balExport: async () => {
    const [du, au] = borne();
    await telecharger(`balance_${periode()}.csv`, [
      ["Compte", "Intitulé", "Report", "Débit", "Crédit", "Solde"],
      ...balance(ecritures(S.compta, au), du, au).map((c) => [
        c.compte,
        libelleDe(c.compte),
        c.report,
        c.debit,
        c.credit,
        c.solde,
      ]),
    ]);
    return true;
  },
});
