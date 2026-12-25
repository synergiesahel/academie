/**
 * Au quotidien · présence et télétravail
 * Planning hebdomadaire de présence, en cartes sur téléphone. Écrit dans
 * presence et suivi (talents/rh.js).
 */
import { JLAB, JOURS } from "../../config/constants.js";
import { pathOf } from "../../config/navigation.js";
import { addDays, esc, fr, monday, pluriel, semaine, todayIso } from "../../core/format.js";
import { canEditFor, meCid, vueMoi } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { approvedLeaveOn, leaveStatus, rhs } from "./service.js";
import { pill } from "../../ui/badge.js";
import { tile } from "../../ui/indicator-card.js";
import { head } from "../../ui/page-header.js";

const PCODES = { P: "Présentiel", T: "Télétravail", M: "Mission terrain", C: "Congé", A: "Absence autorisée" };
export function vPresence() {
  const r = rhs(),
    moi = vueMoi("presence"),
    equipe = moi ? S.team.filter((c) => c.id === meCid()) : S.team;
  if (!S.week) S.week = monday(todayIso());
  const days = JOURS.map((k, i) => ({ k, date: addDays(S.week, i) }));
  const RO0 = !S.live || S.canWrite === false;
  let h = head(
    "Présence et télétravail",
    `Semaine du ${fr(S.week)}. Règle : ${pluriel(r.maxTele, "jour")} de télétravail au plus par semaine${r.teamDay ? `, présence attendue le ${JLAB[r.teamDay].toLowerCase()} (jour d'équipe)` : ""}. Les congés approuvés s'inscrivent d'eux-mêmes.`,
    `<div class="row"><button type="button" class="btn ghost" data-wk="-7" aria-label="Semaine précédente">‹</button><b>${semaine(S.week)}</b><button type="button" class="btn ghost" data-wk="7" aria-label="Semaine suivante">›</button>${S.week === monday(todayIso()) ? "" : `<button type="button" class="btn ghost" data-wk="0">Cette semaine</button>`}</div>`,
  );
  const counts = {};
  days.forEach((d) => (counts[d.k] = { P: 0, T: 0, M: 0, C: 0, A: 0 }));
  let rows = "",
    over = 0,
    missTeam = 0;
  for (const c of equipe) {
    const ro = RO0 || !canEditFor(c.id);
    const doc = S.presence[`${c.id}_${S.week}`] || {},
      D = doc.days || {};
    let tele = 0,
      cells = "",
      miss = false;
    for (const d of days) {
      const lv = approvedLeaveOn(c.id, d.date);
      let v = lv ? (lv.type === "Autorisation d'absence" ? "A" : "C") : D[d.k] || "";
      if (v) counts[d.k][v]++;
      if (v === "T") tele++;
      if (d.k === r.teamDay && v && !["P", "M", "C", "A"].includes(v)) miss = true;
      const intitule = `${JLAB[d.k]} ${d.date.slice(8)}/${d.date.slice(5, 7)}`;
      cells += lv
        ? `<td data-label="${intitule}"><span class="pill ${v === "C" ? "Orange" : "Vert"}" title="${esc(lv.type)}">${PCODES[v]}</span></td>`
        : `<td data-label="${intitule}"><select data-pd="${d.k}" aria-label="${intitule}, ${esc(c.nom)}" ${ro ? "disabled" : ""}><option value="">–</option>${Object.entries(
            PCODES,
          )
            .filter(([k]) => k !== "C" && k !== "A")
            .map(([k, l]) => `<option value="${k}" ${v === k ? "selected" : ""}>${l}</option>`)
            .join("")}</select></td>`;
    }
    const f = tele <= r.maxTele ? "Vert" : tele === r.maxTele + 1 ? "Orange" : "Rouge";
    if (f !== "Vert") over++;
    if (miss) missTeam++;
    rows += `<tr data-pres="${esc(c.id)}"${c.id === meCid() ? ' class="moi"' : ""}><td class="entier" style="white-space:nowrap"><span class="tag">${esc(c.id)}</span> ${esc(c.nom)}</td>${cells}<td class="num" data-label="Télétravail">${tele} j</td><td data-label="Règle">${pill(f)}${miss ? ' <span class="pill Rouge">jour d\'équipe</span>' : ""}</td><td class="entier">${ro ? "" : `<div class="row"><button type="button" class="btn ghost" data-pcopie="${esc(c.id)}" title="Reprendre la semaine précédente, sans l'enregistrer">Recopier semaine</button><button type="button" class="btn ghost" data-psave="${esc(c.id)}">Enregistrer</button></div><span class="small" data-pmsg="${esc(c.id)}_${esc(S.week)}"></span>`}</td></tr>`;
  }
  if (!moi)
    h += `<div class="tiles">${tile(
      "Présents aujourd'hui",
      String(
        S.team.filter((c) => {
          const t = todayIso();
          const doc = S.presence[`${c.id}_${monday(t)}`];
          const k = JOURS[(new Date().getDay() + 6) % 7];
          return k && doc && doc.days && doc.days[k] === "P";
        }).length,
      ),
      "",
      "déclarés en présentiel",
    )}
   ${tile("Dépassements de télétravail", String(over), over ? "Orange" : "Vert", "cette semaine")}${tile("Absences au jour d'équipe", String(missTeam), missTeam ? "Rouge" : "Vert", "sans motif")}
   ${tile("Congés en attente", String(S.leaves.filter((l) => leaveStatus(l) === "En attente").length), "", "à décider")}</div>`;
  h += `<h2>Planning de la semaine</h2><div class="tw cartes"><table><thead><tr><th>Consultant</th>${days.map((d) => `<th>${JLAB[d.k]} ${d.date.slice(8)}/${d.date.slice(5, 7)}</th>`).join("")}<th class="num">Télétravail</th><th>Règle</th><th></th></tr></thead><tbody>${rows}</tbody>
   ${moi ? "" : `<tfoot><tr><td class="small muted entier">Présentiel / télétravail / terrain</td>${days.map((d) => `<td class="tag" data-label="${JLAB[d.k]}">${counts[d.k].P} / ${counts[d.k].T} / ${counts[d.k].M}</td>`).join("")}<td colspan="3"></td></tr></tfoot>`}</table></div>`;
  h += `<div class="panel small" style="margin-top:14px"><b>Horaires du règlement intérieur (art. 9)</b> : 39 heures par semaine, de 8h00 à 17h00 du lundi au jeudi et de 8h00 à 16h00 le vendredi, pause de 12h30 à 13h30, samedi non travaillé. Le pointage et le récapitulatif mensuel des heures restent obligatoires (art. 10). Le règlement intérieur ne traite pas du télétravail : la règle ci-dessus est un paramètre de la direction, à formaliser par note de service.</div>`;
  h += `<p class="small muted">Chaque consultant déclare sa semaine avant le lundi. Les congés et autorisations d'absence se demandent dans <a href="${pathOf("conges")}" data-go="conges">Congés</a>.</p>`;
  return h;
}
