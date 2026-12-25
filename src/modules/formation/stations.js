/**
 * Formation · stations du parcours
 * Les douze mois du parcours et l'avancement réel d'une personne. Les nombres
 * viennent de metrics() (performance/service.js), comme ceux de la fiche :
 * cette page ne refait aucun calcul d'avancement.
 */
import { gradeSenior } from "../../config/constants.js";
import { cap, ech, monthLabel, nombre, pluriel, sit, todayIso } from "../../core/format.js";
import { PLAN } from "../../core/plan.js";
import { S } from "../../core/state.js";
import { applies, load, metrics, theme } from "../performance/service.js";

export const PISTES = ["Associate", "Senior Associate"];
const COURTS = {
  janvier: "janv.",
  février: "févr.",
  avril: "avr.",
  juillet: "juil.",
  septembre: "sept.",
  octobre: "oct.",
  novembre: "nov.",
  décembre: "déc.",
};
const MOTS = { cours: "mois en cours", retard: "en retard", fait: "terminé", venir: "à venir" };

/** Parcours montré à une personne : le sien, sinon Associate. */
export const pisteDe = (c) => (c && gradeSenior(c.grade) ? "Senior Associate" : "Associate");

/** Les éléments d'un mois. `suivi` : l'élément compte dans la fiche de la personne. */
function elements(m, piste, c) {
  const P = (c && S.prog[c.id]) || {};
  return PLAN.filter((e) => e.m === m && applies(e, piste)).map((e) => {
    const r = P[e.code] || {},
      suivi = !!c && applies(e, c.grade),
      fait = suivi && r.s === "Terminé";
    return { ...e, suivi, fait, date: fait ? r.d : "", encours: suivi && r.s === "En cours" };
  });
}

/**
 * Les douze stations d'un parcours. `c` : la personne dont on montre l'avancement,
 * ou null pour le seul contenu. États : fait (tout est terminé), retard (échéance
 * passée, il en manque), cours (le mois en cours), venir.
 */
export function stations(piste, c) {
  const mois = c ? metrics(c).months : null,
    t = todayIso(),
    s = sit();
  let courant = 0;
  for (let m = 12; m >= 1; m--) if (ech(m) >= t) courant = m;
  return Array.from({ length: 12 }, (_, i) => {
    const m = i + 1,
      { a, d } = mois ? mois[i] : { a: 0, d: 0 },
      liste = elements(m, piste, c),
      retard = a > d && ech(m) < s,
      nom = monthLabel(m).split(" ")[0],
      etat = m === courant ? "cours" : retard ? "retard" : a && a === d ? "fait" : "venir",
      compte = a ? `${d} sur ${a}` : pluriel(liste.length, "élément");
    return {
      m,
      etat,
      retard,
      passe: m < courant || !courant,
      nom,
      court: COURTS[nom] || nom,
      libelle: monthLabel(m),
      echeance: ech(m),
      theme: theme(m, piste),
      a,
      d,
      compte,
      mot: a ? MOTS[etat] : m === courant ? MOTS.cours : "",
      charge: charge(m, piste),
      elements: liste,
    };
  });
}

/** « 14 h de travail sur 16 h disponibles », en toutes lettres : la charge n'est pas un avancement. */
function charge(m, piste) {
  const L = load(m, piste),
    dispo = cap();
  return `${nombre(L.total)} h de travail ${L.total > dispo ? "pour" : "sur"} ${nombre(dispo)} h disponibles${L.ni ? `, plus ${pluriel(L.ni, "élément")} sans durée connue` : ""}`;
}
