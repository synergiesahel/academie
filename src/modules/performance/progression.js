/**
 * Livraison et performance · tête de la fiche
 * Le score et ce qu'il compte, l'année en points (un point par élément du
 * parcours), puis les critères. Tous les nombres viennent de metrics() ; les
 * mois et leur état, des stations du parcours (formation/stations.js).
 */
import { ech, esc, fr, n0, n1, nombre, pct, pluriel } from "../../core/format.js";
import { PLAN } from "../../core/plan.js";
import { S } from "../../core/state.js";
import { point, pill } from "../../ui/badge.js";
import { stations } from "../formation/stations.js";
import { applies, feu } from "./service.js";

/** Aucun élément du parcours de la personne n'est renseigné : un zéro se lirait comme un résultat. */
export const sansSuivi = (c) => {
  const P = S.prog[c.id] || {};
  return !PLAN.some((e) => {
    const r = applies(e, c.grade) && P[e.code];
    return r && (r.n != null || r.d || (r.s && r.s !== "À faire"));
  });
};

const part = (x) => `${nombre(x * 100)}&nbsp;%`;
function score(c, m, f) {
  const st = S.settings;
  if (m.score == null)
    return `<p class="v texte">Pas encore de score</p><p>Il se calcule à partir de la première échéance du parcours, le ${fr(ech(1))}.</p>`;
  if (sansSuivi(c))
    return `<p class="v texte">Suivi à remplir</p><p>Aucun élément n'est renseigné pour cette personne, alors que ${pluriel(m.due, "est arrivé", "sont arrivés")} à échéance. Le suivi se remplit dans l'onglet Formation.</p>`;
  return `<p class="v">${n0(m.score)}<small> sur 100</small></p><p>${pill(f)}</p>
  <p>Le score compte l'achèvement pour ${part(st.wAch)}, la note des livrables pour ${part(st.wQual)} et la ponctualité pour ${part(st.wPonc)}.${m.note == null ? " Sans livrable noté, la part de la note vaut zéro." : ""}</p>`;
}

const ETATS = { fait: "terminé", retard: "en retard", venir: "à faire" };
/** Les mois du parcours de la personne, un point par élément. */
export function annee(c) {
  return stations(c.grade, c).map((s) => ({
    ...s,
    points: s.elements
      .filter((e) => e.suivi)
      .map((e) => ({ code: e.code, titre: e.title, etat: e.fait ? "fait" : s.retard ? "retard" : "venir" }))
      .sort((a, b) => (b.etat === "fait") - (a.etat === "fait")),
  }));
}
function mois(s) {
  const nom = `<span class="points">${s.points.map((p) => `<i class="${p.etat}" title="${esc(p.code)} ${esc(p.titre)}, ${ETATS[p.etat]}"></i>`).join("")}</span><span class="noeud"></span><span class="nom">${esc(s.court)}</span>`,
    classe = [s.etat === "cours" && "cours", s.passe && "passe"].filter(Boolean).join(" ");
  return `<li${classe ? ` class="${classe}"` : ""} style="--rang:${s.m}">${
    s.a
      ? `<button type="button" data-mois="${s.m}" aria-label="${esc(`${s.libelle} : ${s.compte}${s.mot ? `, ${s.mot}` : ""}. Ouvrir le mois`)}">${nom}</button>`
      : `<span class="vide" aria-label="${esc(s.libelle)} : aucun élément">${nom}</span>`
  }</li>`;
}

const critere = (k, v, f, legende) =>
  `<div${f === "Rouge" ? ' class="alerte"' : ""}><dt>${k}</dt><dd><b>${v}</b><span>${f ? point(f) : ""}${legende}</span></dd></div>`;
function criteres(c, m) {
  const prevues = PLAN.filter((e) => applies(e, c.grade) && typeof e.h === "number").reduce((a, e) => a + e.h, 0);
  return `<dl class="criteres">${[
    critere(
      "Achèvement",
      pct(m.ach),
      feu(m.ach, "ach"),
      m.due ? `${m.doneDue} sur ${m.due} échus` : "aucune échéance passée",
    ),
    critere(
      "Note moyenne",
      n1(m.note),
      feu(m.note, "note"),
      m.note == null ? "aucun livrable noté" : `sur ${nombre(S.settings.noteMax)}`,
    ),
    critere(
      "Ponctualité",
      pct(m.ponc),
      feu(m.ponc, "pon"),
      m.done ? `${m.ontime} sur ${m.done} terminés` : "aucun élément terminé",
    ),
    critere("Retards", String(m.late), feu(m.late, "ret", true), m.late >= 2 ? "éléments" : "élément"),
    critere("Heures réalisées", n1(m.hours), "", `sur ${nombre(prevues)} prévues`),
  ].join("")}</dl>`;
}

/** Le haut de la fiche. `f` : le feu du score. */
export function teteFiche(c, m, f) {
  const A = annee(c),
    legende = [
      ["fait", m.done, m.done >= 2 ? "terminés" : "terminé"],
      ["retard", m.late, "en retard"],
      ["venir", m.assigned - m.done - m.late, "à faire"],
    ].filter(([, n]) => n);
  return `<div class="fiche-tete"><section class="fiche-score" aria-labelledby="fScore"><h2 id="fScore">Score</h2>${score(c, m, f)}</section>
  <section class="annee" aria-labelledby="fAnnee"><h2 id="fAnnee">${m.done} sur ${pluriel(m.assigned, "élément")} du parcours</h2><ol>${A.map(mois).join("")}</ol>
  <p class="annee-legende">${legende.map(([e, n, mot]) => `<span><i class="${e}"></i>${n} ${mot}</span>`).join("")}</p></section></div>${sansSuivi(c) ? "" : criteres(c, m)}`;
}

/** Un mois de l'année en points ouvre ce mois dans l'onglet Formation. */
export function bindAnnee() {
  document.querySelectorAll(".annee [data-mois]").forEach(
    (b) =>
      (b.onclick = () => {
        const volet = document.querySelector(`#main details[data-garder="mois-${b.dataset.mois}"]`),
          page = volet && volet.closest(".subsec"),
          onglet = page && document.getElementById(page.getAttribute("aria-labelledby"));
        if (!volet) return;
        if (onglet) onglet.click();
        volet.open = true;
        volet.scrollIntoView({ block: "start" });
        volet.querySelector("summary").focus({ preventScroll: true });
      }),
  );
}
