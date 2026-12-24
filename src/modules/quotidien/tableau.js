/**
 * Au quotidien · tableau de bord
 * Vue d'ensemble : demandes à traiter, indicateurs de l'équipe, notes par module.
 */
import { BUREAUX, GRADES } from "../../config/constants.js";
import { pathOf } from "../../config/navigation.js";
import { avg, ech, esc, fr, monday, monthLabel, n0, n1, pct, sit, todayIso } from "../../core/format.js";
import { PLAN_INDEX } from "../../core/plan-index.js";
import { PLANBY } from "../../core/plan.js";
import { S } from "../../core/state.js";
import { allMetrics, applies, coachName, feu, qc } from "../performance/service.js";
import { bureauOf, todo } from "./service.js";
import { pill } from "../../ui/badge.js";
import { tile } from "../../ui/indicator-card.js";
import { head } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";

function todoPanel() {
  const T = todo();
  if (!(S.live && peut("taches.admin"))) return "";
  if (!T.length)
    return `<div class="banner info">Rien en attente : congés, contrats, fins de contrat, paie et recrutement sont à jour.</div>`;
  return `<h2>À traiter</h2><div class="tw" style="margin-bottom:28px"><table><thead><tr><th>Tâche</th><th class="num">Nombre</th><th>Concerne</th><th></th></tr></thead><tbody>${T.map((t) => `<tr><td>${esc(t.lab)}</td><td class="num"><b>${t.n}</b></td><td class="small muted">${esc(t.hint || "")}</td><td style="text-align:right"><button type="button" class="btn ghost" data-jump="${esc(t.view)}|${esc(t.key || "")}|${esc(t.val || "")}" aria-label="Traiter : ${esc(t.lab)}">Traiter</button></td></tr>`).join("")}</tbody></table></div>`;
}
export function vTableau() {
  if (!S.team.length)
    return (
      head("Tableau de bord") +
      todoPanel() +
      `<div class="panel empty">Aucun consultant enregistré. Ajoutez l'équipe dans <a href="${pathOf("equipe")}" data-go="equipe">Équipe</a>.</div>`
    );
  const rows = allMetrics(),
    M = rows.map((r) => r.m);
  const sum = (k) => M.reduce((a, m) => a + (m[k] || 0), 0);
  const ach = sum("due") ? sum("doneDue") / sum("due") : null,
    ponc = sum("done") ? sum("ontime") / sum("done") : null;
  const allNotes = [];
  for (const c of S.team)
    for (const r of Object.values(S.prog[c.id] || {}))
      if (typeof r.n === "number" && applies(PLANBY[PLANBY_FIND(c, r)] || {}, c.grade)) allNotes.push(r.n);
  const note = avg(rows.flatMap((r) => []).concat(noteAll()));
  const cnt = (f) => rows.filter((r) => r.feu === f).length;
  const q = qc(),
    ok = q.filter((x) => x.n === 0).length;
  let h =
    head(
      "Tableau de bord",
      `Situation au ${fr(sit())}. Score sur 100 : achèvement ${pct(S.settings.wAch)}, qualité des livrables ${pct(S.settings.wQual)}, ponctualité ${pct(S.settings.wPonc)}.`,
    ) + todoPanel();
  h += `<div class="tiles">
   ${tile("Achèvement global", pct(ach), feu(ach, "ach"), "éléments échus terminés")}
   ${tile("Ponctualité", pct(ponc), feu(ponc, "pon"), "terminés avant l'échéance")}
   ${tile("Note moyenne", n1(note), feu(note, "note"), "livrables des toolkits, sur 4")}
   ${tile("Score moyen", n0(avg(M.map((m) => m.score))), feu(avg(M.map((m) => m.score)), "score"), "sur 100")}
   ${tile("Feux", `${cnt("Vert")} · ${cnt("Orange")} · ${cnt("Rouge")}`, "", "vert · orange · rouge")}
   ${tile("Contrôle qualité", `${ok}/${q.length}`, ok === q.length ? "Vert" : "Orange", "contrôles sans anomalie")}
  </div>`;
  h += `<h2>Consultants</h2><div class="tw"><table><thead><tr><th>ID</th><th>Nom</th><th>Grade</th><th>Bureau</th><th class="num">Achèvement</th><th class="num">Ponctualité</th><th class="num">Note</th><th class="num">Retards</th><th class="num">Heures</th><th class="num">Score</th><th class="num">Rang</th><th>Feu</th><th>Coach</th></tr></thead><tbody>`;
  for (const r of [...rows].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))) {
    const m = r.m;
    h += `<tr class="click" data-fiche="${esc(r.c.id)}"><td class="tag">${esc(r.c.id)}</td><td>${esc(r.c.nom)}</td><td>${esc(r.c.grade)}</td><td class="small">${esc(r.c.bureau || "–")}</td>
    <td class="num cell-${feu(m.ach, "ach")}">${pct(m.ach)}</td><td class="num cell-${feu(m.ponc, "pon")}">${pct(m.ponc)}</td><td class="num cell-${feu(m.note, "note")}">${n1(m.note)}</td>
    <td class="num cell-${feu(m.late, "ret", true)}">${m.late}</td><td class="num">${n1(m.hours)}</td><td class="num">${n0(m.score)}</td><td class="num">${r.rank ?? "–"}</td><td>${pill(r.feu)}</td><td class="small">${esc(coachName(r.c.coach))}</td></tr>`;
  }
  h += `</tbody></table></div><p class="small muted">Cliquez sur une ligne pour ouvrir la fiche et le deep dive du consultant.</p>`;
  h += `<div class="grid2"><div><h2>Par grade</h2><div class="tw"><table><thead><tr><th>Grade</th><th class="num">Effectif</th><th class="num">Achèvement</th><th class="num">Note</th><th class="num">Score moyen</th></tr></thead><tbody>`;
  for (const g of GRADES) {
    const R = rows.filter((r) => r.c.grade === g);
    if (!R.length && g === "Implementation Associate") continue;
    const d = R.reduce((a, r) => a + r.m.due, 0),
      dd = R.reduce((a, r) => a + r.m.doneDue, 0);
    const nt = avg(R.flatMap((r) => notesOf(r.c)));
    const sc = avg(R.map((r) => r.m.score));
    h += `<tr><td>${g}</td><td class="num">${R.length}</td><td class="num cell-${feu(d ? dd / d : null, "ach")}">${pct(d ? dd / d : null)}</td><td class="num cell-${feu(nt, "note")}">${n1(nt)}</td><td class="num cell-${feu(sc, "score")}">${n0(sc)}</td></tr>`;
  }
  h += `</tbody></table></div></div><div><h2>Par coach</h2><div class="tw"><table><thead><tr><th>Coach</th><th class="num">Coachés</th><th class="num">Score moyen</th><th class="num">Orange</th><th class="num">Rouge</th></tr></thead><tbody>`;
  const coaches = [...new Set(S.team.map((t) => t.coach).filter(Boolean))];
  for (const co of coaches) {
    const R = rows.filter((r) => r.c.coach === co);
    const sc = avg(R.map((r) => r.m.score));
    h += `<tr><td>${esc(coachName(co))}</td><td class="num">${R.length}</td><td class="num cell-${feu(sc, "score")}">${n0(sc)}</td><td class="num">${R.filter((r) => r.feu === "Orange").length}</td><td class="num">${R.filter((r) => r.feu === "Rouge").length}</td></tr>`;
  }
  h += `</tbody></table></div></div></div>`;
  h += `<h2>Par bureau</h2><div class="tw"><table><thead><tr><th>Bureau</th><th class="num">Effectif</th><th class="num">Achèvement</th><th class="num">Note</th><th class="num">Score moyen</th><th class="num">Vert · orange · rouge</th><th class="num">Actions terminées cette semaine</th></tr></thead><tbody>${[
    ...BUREAUX,
    "Non rattaché",
  ]
    .map((b) => {
      const R = rows.filter((r) => (r.c.bureau || "Non rattaché") === b);
      if (!R.length) return "";
      const d = R.reduce((a, r) => a + r.m.due, 0),
        dd = R.reduce((a, r) => a + r.m.doneDue, 0);
      const nt = avg(R.flatMap((r) => notesOf(r.c))),
        sc = avg(R.map((r) => r.m.score));
      const wk = monday(todayIso()),
        A = S.actions.filter((a) => a.week === wk && bureauOf(a.cid) === b);
      return `<tr><td>${esc(b)}</td><td class="num">${R.length}</td><td class="num cell-${feu(d ? dd / d : null, "ach")}">${pct(d ? dd / d : null)}</td><td class="num cell-${feu(nt, "note")}">${n1(nt)}</td><td class="num cell-${feu(sc, "score")}">${n0(sc)}</td><td class="num">${["Vert", "Orange", "Rouge"].map((f) => R.filter((r) => r.feu === f).length).join(" · ")}</td><td class="num">${A.length ? A.filter((a) => a.statut === "Terminé").length + " / " + A.length : "–"}</td></tr>`;
    })
    .join("")}</tbody></table></div>`;
  h += `<div class="grid2"><div><h2>Par mois</h2><div class="tw"><table><thead><tr><th>Mois</th><th class="num">Assignés</th><th class="num">Terminés</th><th class="num">Réalisation</th><th class="num">Note</th></tr></thead><tbody>`;
  for (let m = 1; m <= 12; m++) {
    let a = 0,
      d = 0,
      ns = [];
    rows.forEach((r) => {
      const x = r.m.months[m - 1];
      a += x.a;
      d += x.d;
      ns.push(...x.notes);
    });
    const due = ech(m) <= sit();
    const t = due && a ? d / a : null;
    h += `<tr><td>${m}. ${monthLabel(m)}</td><td class="num">${a}</td><td class="num">${d}</td><td class="num cell-${feu(t, "mois")}">${due ? pct(t) : "à venir"}</td><td class="num">${n1(avg(ns))}</td></tr>`;
  }
  h += `</tbody></table></div></div><div><h2>Par module des toolkits</h2><div class="tw"><table><thead><tr><th>Module</th><th class="num">Notés</th><th class="num">Note</th><th class="num">Notes 1-2</th></tr></thead><tbody>`;
  for (const md of Object.values(PLAN_INDEX.mods)) {
    const ns = [];
    for (const c of S.team) {
      const r = (S.prog[c.id] || {})[md.code];
      if (r && typeof r.n === "number" && applies(PLANBY[md.code], c.grade)) ns.push(r.n);
    }
    const a = avg(ns);
    h += `<tr class="click" data-mod="${md.code}"><td><span class="tag">${md.code}</span> ${esc(md.t)}</td><td class="num">${ns.length}</td><td class="num cell-${feu(a, "note")}">${n1(a)}</td><td class="num">${ns.filter((x) => x <= 2).length}</td></tr>`;
  }
  h += `</tbody></table></div></div></div>`;
  return h;
}
function PLANBY_FIND() {
  return "";
}
function notesOf(c) {
  const P = S.prog[c.id] || {};
  return Object.entries(P)
    .filter(([k, r]) => typeof r.n === "number" && PLANBY[k] && applies(PLANBY[k], c.grade))
    .map(([k, r]) => r.n);
}
function noteAll() {
  return S.team.flatMap(notesOf);
}
