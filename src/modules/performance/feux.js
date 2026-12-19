/**
 * Livraison et performance · feux tricolores
 * Tableau des feux par personne et par mois.
 */
import { esc, fr, n0, n1, pct, sit } from "../../core/format.js";
import { allMetrics, feu } from "./service.js";
import { pill } from "../../ui/badge.js";
import { head } from "../../ui/page-header.js";

export function vFeux() {
  const rows = allMetrics();
  const s = sit();
  let h = head(
    "Feux tricolores",
    `Vert, orange ou rouge selon les seuils fixés dans Paramètres. Le taux mensuel n'est affiché que pour les mois échus au ${fr(s)}.`,
  );
  h += `<div class="tw"><table class="heat"><thead><tr><th style="text-align:left">Consultant</th><th>Achèvement</th><th>Ponctualité</th><th>Qualité</th><th>Retards</th><th>Score</th>${Array.from({ length: 12 }, (_, i) => `<th>M${i + 1}</th>`).join("")}</tr></thead><tbody>`;
  for (const r of rows) {
    const m = r.m;
    h += `<tr class="click" data-fiche="${esc(r.c.id)}"><td style="text-align:left;white-space:nowrap"><span class="tag">${esc(r.c.id)}</span> ${esc(r.c.nom)}</td>
    <td class="cell-${feu(m.ach, "ach")}">${pct(m.ach)}</td><td class="cell-${feu(m.ponc, "pon")}">${pct(m.ponc)}</td><td class="cell-${feu(m.note, "note")}">${n1(m.note)}</td><td class="cell-${feu(m.late, "ret", true)}">${m.late}</td><td class="cell-${r.feu}">${n0(m.score)}</td>`;
    m.months.forEach((x, i) => {
      const t = x.due && x.a ? x.d / x.a : null;
      h += `<td class="cell-${feu(t, "mois")}">${t == null ? "" : pct(t)}</td>`;
    });
    h += `</tr>`;
  }
  h += `</tbody></table></div>`;
  const cols = [
    ["Achèvement", (r) => feu(r.m.ach, "ach")],
    ["Ponctualité", (r) => feu(r.m.ponc, "pon")],
    ["Qualité", (r) => feu(r.m.note, "note")],
    ["Retards", (r) => feu(r.m.late, "ret", true)],
    ["Score", (r) => r.feu],
  ];
  h += `<h2>Décompte</h2><div class="tw"><table><thead><tr><th>Feu</th>${cols.map((c) => `<th class="num">${c[0]}</th>`).join("")}</tr></thead><tbody>`;
  for (const f of ["Vert", "Orange", "Rouge"])
    h += `<tr><td>${pill(f)}</td>${cols.map((c) => `<td class="num">${rows.filter((r) => c[1](r) === f).length}</td>`).join("")}</tr>`;
  return h + `</tbody></table></div>`;
}
