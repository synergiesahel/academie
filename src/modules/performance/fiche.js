/**
 * Livraison et performance · fiche consultant
 * Dossier RH, indicateurs, diagnostic, livrables à reprendre et saisie
 * mensuelle d'une personne. Écrit dans
 * progress, suivi et notes (notes du manager sur ses encadrés).
 */
import { $ } from "../../core/dom.js";
import { render } from "../../core/router.js";
import { gradeSenior, STATUTS } from "../../config/constants.js";
import { patchDoc, selfPatch } from "../../core/data.js";
import { cheminNotes } from "../../core/notes.js";
import {
  avg,
  ech,
  esc,
  fcfa,
  fr,
  moisLab,
  monthLabel,
  n0,
  n1,
  nombre,
  nowIso,
  pct,
  pluriel,
  todayIso,
  workDays,
} from "../../core/format.js";
import { logVal } from "../../core/journal.js";
import { canEditFor, canNote, isCoachOf, meCid, peut, scopeIds, teamView } from "../../core/permissions.js";
import { PLAN_INDEX } from "../../core/plan-index.js";
import { PLAN, planLabel } from "../../core/plan.js";
import { S } from "../../core/state.js";
import { allMetrics, applies, feu, theme } from "./service.js";
import { effEnd, leaveStatus, managerOf, rhs } from "../quotidien/service.js";
import { endFeu } from "../talents/service.js";
import { pill } from "../../ui/badge.js";
import { tile } from "../../ui/indicator-card.js";
import { head } from "../../ui/page-header.js";

function diagnostic(c, m, gradeAvg) {
  const d = [],
    fa = feu(m.ach, "ach"),
    fq = feu(m.note, "note"),
    fp = feu(m.ponc, "pon");
  d.push([
    "Rythme",
    fa === "Rouge"
      ? `Décrochage : ${m.late} éléments en retard. Plan de rattrapage daté avec le coach au prochain entretien, en commençant par les modules du toolkit.`
      : fa === "Orange"
        ? "Vigilance : fixer une échéance de rattrapage pour chaque élément en retard."
        : "Conforme.",
  ]);
  d.push([
    "Qualité",
    m.note == null
      ? "Aucun livrable noté à ce jour."
      : fq === "Rouge"
        ? "Livrables nettement sous le niveau attendu : reprendre avec le coach les livrables notés 1 ou 2 et refaire le plus faible."
        : fq === "Orange"
          ? "À consolider : viser la note 3 sur les prochains livrables, avec relecture par un pair avant remise."
          : "Conforme.",
  ]);
  d.push([
    "Organisation",
    m.ponc == null
      ? "Aucun élément terminé à ce jour."
      : fp === "Rouge"
        ? "La majorité des éléments est terminée après l'échéance : bloquer les deux jours de formation dans l'agenda et fixer des échéances intermédiaires."
        : fp === "Orange"
          ? "Retards ponctuels : vérifier la charge de mission des mois concernés."
          : "Conforme.",
  ]);
  if (m.score != null && gradeAvg != null) {
    const e = m.score - gradeAvg;
    d.push([
      "Position dans le grade",
      e < -10
        ? `Score inférieur de ${Math.round(-e)} points à la moyenne du grade : entretien de recadrage avec plan écrit.`
        : e > 10
          ? `Score supérieur de ${Math.round(e)} points à la moyenne du grade : confier un rôle de tutorat ou d'animation d'atelier.`
          : "Dans la moyenne du grade.",
    ]);
  }
  if (gradeSenior(c.grade)) {
    const R = allMetrics().filter((r) => r.c.coach === c.id);
    d.push([
      "Encadrement",
      R.length
        ? `${R.length} associates coachés, score moyen ${n0(avg(R.map((r) => r.m.score)))}, dont ${R.filter((r) => r.feu === "Rouge").length} en rouge et ${R.filter((r) => r.feu === "Orange").length} en orange.`
        : "Aucun associate coaché.",
    ]);
  }
  return d;
}
/** Dernière évaluation de la personne, avec le lien vers sa fiche. */
function ligneEval(cid) {
  const e = Object.values(S.evals || {})
    .filter((x) => x.cid === cid)
    .sort((a, b) => String(b.cycle).localeCompare(String(a.cycle)))[0];
  return `<tr><td>Évaluation</td><td>${e ? `${esc(e.cycle)} · ${esc(e.statut || "Fiche à remplir")}` : "aucune fiche"}</td><td style="text-align:right">${e ? `<button type="button" class="btn ghost" data-jump="evaluation|esel|${esc(e.id)}" aria-label="Ouvrir l'évaluation">Ouvrir</button>` : ""}</td></tr>`;
}
export function vFiche() {
  if (!S.team.length) return head("Fiche consultant") + `<div class="panel empty">Aucun consultant enregistré.</div>`;
  const tv = teamView("fiche"),
    sc = scopeIds();
  if (!tv && meCid() && !sc.includes(S.sel)) S.sel = meCid();
  if (!S.sel || !S.team.find((t) => t.id === S.sel)) S.sel = S.team[0].id;
  const c = S.team.find((t) => t.id === S.sel),
    rows = allMetrics(),
    me = rows.find((r) => r.c.id === c.id),
    m = me.m;
  const same = rows.filter((r) => r.c.grade === c.grade);
  const G = (k) => avg(same.map((r) => r.m[k])),
    A = (k) => avg(rows.map((r) => r.m[k]));
  const sel = `<label class="row small">Consultant <select id="selC">${S.team.map((t) => `<option value="${esc(t.id)}" ${t.id === c.id ? "selected" : ""}>${esc(t.id)} · ${esc(t.nom)}</option>`).join("")}</select></label>`;
  const selS = `<label class="row small">Personne <select id="selC">${S.team
    .filter((t) => sc.includes(t.id))
    .map(
      (t) =>
        `<option value="${esc(t.id)}" ${t.id === c.id ? "selected" : ""}>${esc(t.nom)}${t.id === meCid() ? " (moi)" : ""}</option>`,
    )
    .join("")}</select></label>`;
  let h =
    head(esc(c.nom), "", tv ? sel : sc.length > 1 ? selS : "") +
    `<p class="meta">${esc(c.grade)} · ${esc(c.bureau || "bureau non renseigné")}${c.pole ? " · " + esc(c.pole) : ""} · manager direct : ${esc(managerOf(c.id) ? managerOf(c.id).nom : "Direction")}${tv ? ` · rang ${me.rank ?? "–"} sur ${rows.filter((r) => r.rank).length}` : ""}</p>`;
  h += `<div class="tiles">${tile("Score", n0(m.score), me.feu, "sur 100")}${tile("Achèvement", pct(m.ach), feu(m.ach, "ach"), `${m.doneDue} sur ${m.due} échus`)}${tile("Ponctualité", pct(m.ponc), feu(m.ponc, "pon"), `${m.ontime} sur ${m.done} terminés`)}${tile("Note moyenne", n1(m.note), feu(m.note, "note"), "sur 4")}${tile("Retards", String(m.late), feu(m.late, "ret", true), "éléments")}${tile("Heures réalisées", n1(m.hours), "", `sur ${nombre(PLAN.filter((e) => applies(e, c.grade) && typeof e.h === "number").reduce((a, e) => a + e.h, 0))} prévues`)}</div>`;
  if (S.live && peut("equipe.ecrire")) {
    const k = S.rh[c.id] || {},
      y = todayIso().slice(0, 4),
      mm = todayIso().slice(0, 7);
    const pris = S.leaves
      .filter(
        (l) =>
          l.cid === c.id &&
          l.type === "Congé annuel" &&
          !l.heures &&
          leaveStatus(l) === "Approuvée" &&
          l.from.slice(0, 4) === y,
      )
      .reduce((s, l) => s + workDays(l.from, l.to), 0);
    const attente = S.leaves.filter((l) => l.cid === c.id && leaveStatus(l) === "En attente").length,
      pb = S.paie[c.id + "_" + mm],
      docs = (S.registre || []).filter((r) => r.cid === c.id).length;
    h += `<h2>Dossier RH</h2><div class="tw" style="margin-bottom:28px"><table><tbody>
     <tr><td>Contrat</td><td>${k.type ? esc(k.type) + " · du " + fr(k.start) + (effEnd(k) ? " au " + fr(effEnd(k)) : "") : '<span class="pill Orange">fiche à compléter</span>'} ${effEnd(k) ? pill(endFeu(k)) : ""}</td><td style="text-align:right"><button type="button" class="btn ghost" data-jump="contrats|csel|${esc(c.id)}" aria-label="Ouvrir le contrat">Ouvrir</button></td></tr>
     <tr><td>Congés ${y}</td><td>${pluriel(pris, "jour pris", "jours pris")}, ${pluriel(Math.max(0, rhs().congeAnnuel - pris), "restant")}${attente ? ` · ${pluriel(attente, "demande")} en attente` : ""}</td><td style="text-align:right"><button type="button" class="btn ghost" data-jump="conges||" aria-label="Ouvrir les congés">Ouvrir</button></td></tr>
     <tr><td>Paie ${esc(moisLab(mm))}</td><td>${pb ? esc(pb.statut || "Brouillon") + (pb.totals ? " · net " + fcfa(pb.totals.net) : "") + (pb.envoyeLe ? " · envoyé" : "") : "non préparée"}</td><td style="text-align:right"><button type="button" class="btn ghost" data-jump="paie|psel|${esc(c.id)}" aria-label="Ouvrir la paie">Ouvrir</button></td></tr>
     <tr><td>Documents numérotés</td><td>${docs}</td><td style="text-align:right"><button type="button" class="btn ghost" data-jump="registre||" aria-label="Ouvrir le registre">Ouvrir</button></td></tr>
    ${ligneEval(c.id)}</tbody></table></div>`;
  }
  h += `<h2 data-onglet="Performance">Performance</h2><div class="grid2"><div><h2>Indicateurs comparés</h2><div class="tw"><table><thead><tr><th>Indicateur</th><th class="num">Consultant</th><th class="num">Grade</th><th class="num">Cabinet</th><th>Feu</th></tr></thead><tbody>
   ${[
     ["Achèvement", "ach", pct, "ach", false],
     ["Ponctualité", "ponc", pct, "pon", false],
     ["Note", "note", n1, "note", false],
     ["Retards", "late", n0, "ret", true],
     ["Score", "score", n0, "score", false],
   ]
     .map(
       ([l, k, f, t, low]) =>
         `<tr><td>${l}</td><td class="num">${f(m[k])}</td><td class="num">${f(G(k))}</td><td class="num">${f(A(k))}</td><td>${pill(feu(m[k], t, low))}</td></tr>`,
     )
     .join("")}
  </tbody></table></div></div><div><h2>Diagnostic</h2><div class="panel"><dl class="diag">${diagnostic(c, m, G("score"))
    .map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`)
    .join("")}</dl></div></div></div>`;
  h += `<div class="grid2"><div><h2>Livrables à reprendre (notes 1 ou 2)</h2>${m.weak.length ? `<div class="tw"><table><thead><tr><th>Module</th><th class="num">Note</th><th>Outils à retravailler</th></tr></thead><tbody>${m.weak.map((w) => `<tr><td><span class="tag">${w.code}</span> ${esc(w.title)}</td><td class="num">${w.r.n}</td><td class="small">${esc(PLAN_INDEX.mods[w.code]?.outils || "")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="panel muted">Aucun livrable noté 1 ou 2.</div>`}</div>
   <div><h2>Éléments en retard</h2>${m.lateList.length ? `<div class="tw"><table><thead><tr><th>Élément</th><th>Échéance</th><th>Statut</th></tr></thead><tbody>${m.lateList.map((x) => `<tr><td><span class="tag">${x.code}</span> ${esc(x.title)}</td><td>${fr(x.E)}</td><td>${esc(x.r.s || "À faire")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="panel muted">Aucun retard.</div>`}</div></div>`;
  h += `<h2 data-onglet="Formation">Suivi et saisie, mois par mois</h2><p class="sub small">${S.live ? (S.canWrite === false ? "Lecture seule : vos droits ne permettent pas d'enregistrer." : "Modifiez une ligne puis cliquez sur Enregistrer. Le consultant renseigne statut, date et attestation ; le coach note le livrable.") : "Saisie désactivée en consultation."}</p>`;
  const P = S.prog[c.id] || {},
    RO0 = !S.live || S.canWrite === false,
    ro = RO0 || !canEditFor(c.id),
    roN = RO0 || !canNote(c.id);
  for (let mo = 1; mo <= 12; mo++) {
    const items = PLAN.filter((e) => e.m === mo && applies(e, c.grade));
    const x = m.months[mo - 1];
    const t = x.due && x.a ? x.d / x.a : null;
    h += `<details class="mod" ${x.due && x.d < x.a ? "open" : ""}><summary><span class="code">M${mo}</span><span class="t">${esc(theme(mo, c.grade))}</span><span class="muted small">${monthLabel(mo)} · échéance ${fr(ech(mo))}</span>${x.due ? pill(feu(t, "mois")) : ""}</summary><div class="tw" style="border:0;border-radius:0"><table><thead><tr><th>Élément</th><th>Statut</th><th>Achevé le</th><th>Attestation / livrable</th><th>Note</th><th>Commentaire</th><th></th></tr></thead><tbody>`;
    for (const e of items) {
      const r = P[e.code] || {},
        on = e.type === "Formation en ligne",
        k = `${c.id}|${e.code}`;
      h += `<tr data-row="${esc(k)}"><td style="min-width:220px"><span class="tag">${e.code}</span> ${e.u ? `<a href="${esc(e.u)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title)}<div class="small muted">${on ? "Formation en ligne" : "Atelier interne"} · ${typeof e.h === "number" ? nombre(e.h) + " h" : "durée non indiquée"}</div></td>
      <td><select data-f="s" ${ro ? "disabled" : ""}>${STATUTS.map((s) => `<option ${(r.s || "À faire") === s ? "selected" : ""}>${s}</option>`).join("")}</select></td>
      <td><input type="date" data-f="d" value="${esc(r.d || "")}" ${ro ? "disabled" : ""}></td>
      <td>${on ? `<select data-f="a" ${ro ? "disabled" : ""}><option value="">–</option><option ${r.a === "Oui" ? "selected" : ""}>Oui</option><option ${r.a === "Non" ? "selected" : ""}>Non</option></select>` : `<select data-f="l" ${ro ? "disabled" : ""}><option value="">–</option><option ${r.l === "Oui" ? "selected" : ""}>Oui</option><option ${r.l === "Non" ? "selected" : ""}>Non</option></select>`}</td>
      <td>${on ? "" : `<select data-f="n" ${roN ? "disabled" : ""}><option value="">–</option>${[1, 2, 3, 4].map((n) => `<option ${r.n === n ? "selected" : ""}>${n}</option>`).join("")}${r.n != null && ![1, 2, 3, 4].includes(r.n) ? `<option selected>${r.n}</option>` : ""}</select>`}</td>
      <td><input type="text" data-f="c" value="${esc(r.c || "")}" placeholder="${on ? "" : "évaluateur, remarques"}" ${ro ? "disabled" : ""} style="min-width:140px"></td>
      <td>${ro && roN ? "" : `<button type="button" class="btn ghost" data-save="${esc(k)}">Enregistrer</button> <span class="small" data-msg="${esc(k)}"></span>`}</td></tr>`;
    }
    h += `</tbody></table></div></details>`;
  }
  return h;
}
const writing = {};
async function saveRow(k) {
  const [cid, code] = k.split("|"),
    tr = document.querySelector(`tr[data-row="${CSS.escape(k)}"]`),
    msg = document.querySelector(`[data-msg="${CSS.escape(k)}"]`);
  const r = {};
  tr.querySelectorAll("[data-f]").forEach((el) => {
    const v = el.value;
    if (v === "") return;
    r[el.dataset.f] = el.dataset.f === "n" ? Number(v) : v;
  });
  if (r.s === "Terminé" && !r.d) {
    msg.className = "err";
    msg.textContent = "Saisir la date d'achèvement.";
    return;
  }
  if (r.d && r.s !== "Terminé") {
    msg.className = "err";
    msg.textContent = "Une date suppose le statut Terminé.";
    return;
  }
  if (r.n != null && r.l !== "Oui") {
    msg.className = "err";
    msg.textContent = "Une note suppose un livrable rendu.";
    return;
  }
  if (writing[cid]) {
    msg.textContent = "Patientez…";
    return;
  }
  writing[cid] = true;
  msg.className = "small";
  msg.textContent = "Enregistrement…";
  try {
    const at = nowIso();
    if (peut("equipe.ecrire")) {
      const vide = { s: null, d: null, a: null, l: null, c: null, n: null, nat: null };
      await patchDoc(
        "progress/" + cid,
        { items: { [code]: { ...vide, ...r, at, ...(r.n != null ? { nat: at } : {}) } } },
        {},
      );
    } else if (cid === meCid()) {
      const full = { s: null, d: null, a: null, l: null, c: null };
      const { n, ...own } = r;
      await selfPatch("suivi", { prog: { [code]: { ...full, ...own, at } } });
    } else if (isCoachOf(cid)) {
      const coach = meCid();
      await patchDoc(
        cheminNotes(cid, coach),
        { items: { [code]: r.n != null ? { n: r.n, at } : null } },
        { cid, coach },
      );
    } else throw { code: "forbidden" };
    msg.className = "saved";
    msg.textContent = "Enregistré";
    if ((peut("equipe.ecrire") || isCoachOf(cid)) && cid !== meCid() && (r.s === "Terminé" || r.n != null))
      logVal(
        "formation",
        planLabel(code),
        cid,
        [
          r.s === "Terminé" ? "Terminé" + (r.d ? " le " + fr(r.d) : "") : "",
          r.n != null ? "note " + r.n + " sur " + S.settings.noteMax : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
  } catch (e) {
    msg.className = "err";
    msg.textContent =
      e && e.code === "forbidden"
        ? "Vous ne pouvez modifier que votre propre suivi, ou les notes des associates que vous coachez."
        : e && e.code === "invalid_argument"
          ? "Enregistrement refusé : accès non activé ou droits insuffisants."
          : "Échec de l'enregistrement, réessayez.";
    if (e && e.code === "invalid_argument") S.canWrite = false;
  } finally {
    writing[cid] = false;
  }
}

/** Choix du consultant affiché dans la fiche. */
export function bindConsultant() {
  const sc = $("#selC");
  if (sc)
    sc.onchange = () => {
      S.sel = sc.value;
      render();
    };
}
/** Enregistrement d'une ligne de progression. */
export function bindProgression() {
  document.querySelectorAll("[data-save]").forEach((b) => (b.onclick = () => saveRow(b.dataset.save)));
}
