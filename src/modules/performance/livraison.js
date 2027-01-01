/**
 * Livraison et performance · priorités de livraison
 * Priorité, trajectoire et graphique de chaque personne. Écrit dans livraison.
 */
import { gradeSenior, MOIS } from "../../config/constants.js";
import { patchDoc, selfPatch } from "../../core/data.js";
import { $ } from "../../core/dom.js";
import { esc, fr, moisLab, shiftM, todayIso } from "../../core/format.js";
import { canEditFor, peut, uidOf } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { tile } from "../../ui/indicator-card.js";
import { head } from "../../ui/page-header.js";

/* ---------- Priorités de livraison (délivrologie) ---------- */
const PROBA = ["Vert", "Vert-orange", "Orange-rouge", "Rouge"],
  PCLS = { Vert: "Vert", "Vert-orange": "Orange", "Orange-rouge": "Orange", Rouge: "Rouge" };
function livMonths() {
  const s = (S.settings.start || todayIso()).slice(0, 7);
  return Array.from({ length: 12 }, (_, i) => shiftM(s, i));
}
/* Porteurs d'une priorité : l'équipe de direction, puis les grades seniors. */
const DIRECTION = ["Gérante", "Direction", "Responsable de bureau"];
function roleDe(t) {
  if (DIRECTION.includes(t.grade)) return t.grade;
  const a =
    Object.values(S.annu || {}).find((x) => x.cid === t.id && x.actif !== false) ||
    Object.values(S.acces || {}).find((x) => x.cid === t.id && x.actif !== false);
  return a && a.role ? a.role : "";
}
export function porteursLivraison() {
  const dir = [],
    sen = [];
  for (const t of S.team) {
    const r = roleDe(t);
    if (DIRECTION.includes(r)) dir.push({ t, fonction: r });
    else if (gradeSenior(t.grade)) sen.push({ t, fonction: t.grade });
  }
  dir.sort((a, b) => DIRECTION.indexOf(a.fonction) - DIRECTION.indexOf(b.fonction));
  return [...dir, ...sen];
}
export function livState(L) {
  if (!L) return null;
  const ms = livMonths(),
    up = L.sens !== "baisse";
  let last = null;
  for (const m of ms) {
    const r = L.reel && L.reel[m],
      p = L.traj && L.traj[m];
    if (r !== undefined && r !== "" && r !== null)
      last = { m, r: Number(r), p: p === undefined || p === "" ? null : Number(p) };
  }
  if (!last) return { last: null };
  const gap = last.p == null ? null : up ? last.r - last.p : last.p - last.r;
  return { last, gap, on: gap == null ? null : gap >= 0 };
}
function livChart(L) {
  const ms = livMonths(),
    P = ms.map((m) => (L.traj && L.traj[m] !== undefined && L.traj[m] !== "" ? Number(L.traj[m]) : null)),
    R = ms.map((m) => (L.reel && L.reel[m] !== undefined && L.reel[m] !== "" ? Number(L.reel[m]) : null));
  const vals = [...P, ...R, Number(L.depart), Number(L.cible)].filter((v) => v != null && !isNaN(v));
  if (vals.length < 2) return "";
  let lo = Math.min(...vals),
    hi = Math.max(...vals);
  if (hi === lo) {
    hi += 1;
    lo -= 1;
  }
  const W = 640,
    H = 220,
    pl = 44,
    pr = 12,
    pt = 12,
    pb = 28;
  const x = (i) => pl + (i * (W - pl - pr)) / 11,
    y = (v) => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
  const path = (A) => {
    let d = "",
      on = false;
    A.forEach((v, i) => {
      if (v == null) {
        on = false;
        return;
      }
      d += (on ? "L" : "M") + x(i).toFixed(1) + "," + y(v).toFixed(1);
      on = true;
    });
    return d;
  };
  const ticks = [lo, (lo + hi) / 2, hi];
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trajectoire prévue et réalisé" style="width:100%;max-width:${W}px;height:auto">
   ${ticks.map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${Math.round(v * 10) / 10}</text>`).join("")}
   ${ms.map((m, i) => (i % 2 === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--muted)">${MOIS[Number(m.slice(5)) - 1].slice(0, 4)}.</text>` : "")).join("")}
   <path d="${path(P)}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="6 4"/>
   <path d="${path(R)}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
   ${R.map((v, i) => (v == null ? "" : `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="var(--accent)"/>`)).join("")}
  </svg><div class="small muted">Tirets : trajectoire prévue · trait plein : réalisé</div>`;
}
export function vLivraison() {
  const porteurs = porteursLivraison(),
    seniors = porteurs.map((p) => p.t),
    RO0 = !S.live || S.canWrite === false;
  let h = head(
    "Priorités de livraison",
    "Dès le premier mois, chaque membre de l'équipe de direction (Gérante, Direction, responsables de bureau) et chaque personne d'un grade senior (Senior Associate, Chef de projet, Responsable de programme) porte une priorité réelle : un résultat chiffré et daté d'une mission en cours ou une priorité de Synergie Sahel. Chacun saisit la trajectoire prévue, le réalisé de chaque mois et son jugement sur la probabilité de livraison. Les ateliers du parcours s'appliquent à cette priorité.",
  );
  const st = porteurs.map(({ t, fonction }) => ({ t, fonction, L: S.livr[t.id], s: livState(S.livr[t.id]) }));
  const on = st.filter((x) => x.s && x.s.on === true).length,
    off = st.filter((x) => x.s && x.s.on === false).length,
    none = st.filter((x) => !x.L || !x.L.priorite).length;
  h += `<div class="tiles">${tile("Priorités prises en charge", `${seniors.length - none}/${seniors.length}`, none ? "Orange" : "Vert", "direction et grades seniors")}${tile("Sur la trajectoire", String(on), "Vert", "dernier mois saisi")}${tile("En retard sur la trajectoire", String(off), off ? "Rouge" : "Vert", "à traiter en revue")}</div>`;
  h += `<div class="tw"><table><thead><tr><th>Porteur</th><th>Priorité</th><th>Indicateur</th><th class="num">Départ</th><th class="num">Cible</th><th>Dernier mois</th><th class="num">Prévu</th><th class="num">Réalisé</th><th>Position</th><th>Probabilité</th></tr></thead><tbody>${st.map(({ t, fonction, L, s }) => `<tr class="click" data-lsel="${esc(t.id)}"><td><span class="tag">${esc(t.id)}</span> ${esc(t.nom)}<div class="small muted">${esc(fonction)}</div></td><td>${L && L.priorite ? esc(L.priorite) : '<span class="muted">non définie</span>'}</td><td class="small">${esc((L && L.indicateur) || "")}</td><td class="num">${esc((L && L.depart) || "")}</td><td class="num">${esc((L && L.cible) || "")}${L && L.echeance ? `<div class="small muted">${fr(L.echeance)}</div>` : ""}</td><td>${s && s.last ? esc(moisLab(s.last.m)) : "–"}</td><td class="num">${s && s.last && s.last.p != null ? s.last.p : "–"}</td><td class="num">${s && s.last ? s.last.r : "–"}</td><td>${s && s.on != null ? `<span class="pill ${s.on ? "Vert" : "Rouge"}">${s.on ? "sur la trajectoire" : "en retard"}</span>` : '<span class="muted">–</span>'}</td><td>${L && L.proba ? `<span class="pill ${PCLS[L.proba]}">${esc(L.proba)}</span>` : '<span class="muted">–</span>'}</td></tr>`).join("") || `<tr><td colspan="10" class="muted">Aucun membre de la direction ni grade senior dans l'équipe.</td></tr>`}</tbody></table></div>`;
  const cid = S.lsel && seniors.some((t) => t.id === S.lsel) ? S.lsel : null;
  if (cid) {
    const ro = RO0 || !canEditFor(cid),
      L = S.livr[cid] || {},
      c = S.team.find((t) => t.id === cid),
      ms = livMonths(),
      dis = ro ? "disabled" : "",
      f = (id, v, ty = "text", ex = "") => `<input id="${id}" type="${ty}" value="${esc(v ?? "")}" ${dis} ${ex}>`;
    h += `<h2>${esc(c.nom)} · priorité de livraison</h2><div class="grid2"><div class="panel"><dl class="diag">
      <dt>Priorité (une phrase)</dt><dd><textarea id="lvP" ${dis} placeholder="Quel résultat, pour qui, combien, pour quand">${esc(L.priorite || "")}</textarea></dd>
      <dt>Mission ou client</dt><dd>${f("lvM", L.mission, "text", 'style="width:100%"')}</dd>
      <dt>Responsable côté client</dt><dd>${f("lvR", L.responsable, "text", 'style="width:100%" placeholder="fonction"')}</dd>
      <dt>Indicateur et source</dt><dd>${f("lvI", L.indicateur, "text", 'style="width:100%"')}</dd>
      <dt>Sens</dt><dd><select id="lvS" ${dis}><option value="hausse" ${L.sens !== "baisse" ? "selected" : ""}>doit augmenter</option><option value="baisse" ${L.sens === "baisse" ? "selected" : ""}>doit baisser</option></select></dd>
      <dt>Point de départ</dt><dd>${f("lvD", L.depart, "number", 'step="any"')}</dd>
      <dt>Cible et échéance</dt><dd>${f("lvC", L.cible, "number", 'step="any"')} au ${f("lvE", L.echeance, "date")}</dd>
      <dt>Probabilité de livraison</dt><dd><select id="lvPr" ${dis}><option value="">non évaluée</option>${PROBA.map((p) => `<option ${L.proba === p ? "selected" : ""}>${p}</option>`).join("")}</select> <span class="small muted">cadre d'évaluation, module S07</span></dd>
      <dt>Justification</dt><dd><textarea id="lvJ" ${dis} placeholder="Faits sur la planification, la capacité à faire avancer, le stade de livraison et la trajectoire">${esc(L.justif || "")}</textarea></dd>
      <dt>Décisions demandées</dt><dd><textarea id="lvDec" ${dis} placeholder="Ce que le décideur doit trancher ce mois-ci">${esc(L.decisions || "")}</textarea></dd></dl></div>
      <div class="panel"><h3 style="margin-top:0">Trajectoire</h3>${livChart(L) || '<p class="small muted">Saisissez le départ, la cible et quelques mois pour voir la courbe.</p>'}
      <div class="tw"><table><thead><tr><th>Mois</th><th class="num">Prévu</th><th class="num">Réalisé</th></tr></thead><tbody>${ms.map((m) => `<tr><td>${esc(moisLab(m))}</td><td class="num"><input type="number" step="any" data-lt="${m}" value="${esc(L.traj && L.traj[m] != null ? L.traj[m] : "")}" style="width:90px" ${dis}></td><td class="num"><input type="number" step="any" data-lr="${m}" value="${esc(L.reel && L.reel[m] != null ? L.reel[m] : "")}" style="width:90px" ${dis}></td></tr>`).join("")}</tbody></table></div>
      <div class="row" style="margin-top:8px"><button type="button" class="btn" id="lvSave" ${dis}>Enregistrer</button><span class="small" id="lvMsg"></span></div>
      <p class="small muted">Saisissez la trajectoire une fois au mois 3 (module S03), puis le réalisé chaque mois avant l'atelier.</p></div></div>`;
  }
  return h;
}
export function bindLivr() {
  document.querySelectorAll("[data-lsel]").forEach(
    (el) =>
      (el.onclick = () => {
        S.lsel = el.dataset.lsel;
        render();
      }),
  );
  const b = $("#lvSave");
  if (!b) return;
  b.onclick = async () => {
    const g = (id) => $("#" + id).value.trim(),
      m = $("#lvMsg"),
      traj = {},
      reel = {};
    document.querySelectorAll("[data-lt]").forEach((x) => {
      if (x.value !== "") traj[x.dataset.lt] = Number(x.value);
    });
    document.querySelectorAll("[data-lr]").forEach((x) => {
      if (x.value !== "") reel[x.dataset.lr] = Number(x.value);
    });
    const L = {
      cid: S.lsel,
      priorite: g("lvP"),
      mission: g("lvM"),
      responsable: g("lvR"),
      indicateur: g("lvI"),
      sens: g("lvS"),
      depart: g("lvD"),
      cible: g("lvC"),
      echeance: g("lvE"),
      proba: g("lvPr"),
      justif: g("lvJ"),
      decisions: g("lvDec"),
      traj,
      reel,
      updatedAt: new Date().toISOString(),
    };
    if (!L.priorite) {
      m.className = "err";
      m.textContent = "Écrivez la priorité.";
      return;
    }
    if (L.proba && !L.justif) {
      m.className = "err";
      m.textContent = "Justifiez la probabilité par des faits.";
      return;
    }
    try {
      if (!canEditFor(S.lsel)) throw 0;
      const u = uidOf(S.lsel);
      if (!peut("equipe.ecrire") || u) {
        livMonths().forEach((mm) => {
          if (!(mm in traj)) traj[mm] = null;
          if (!(mm in reel)) reel[mm] = null;
        });
      }
      if (!peut("equipe.ecrire")) await selfPatch("suivi", { livr: L });
      else if (u) await patchDoc("suivi/" + u, { livr: L }, { uid: u, cid: S.lsel });
      else await S.db.doc("livraison/" + S.lsel).set(L);
      m.className = "saved";
      m.textContent = "Enregistré";
    } catch (e) {
      m.className = "err";
      m.textContent = "Enregistrement refusé : droits insuffisants.";
    }
  };
}
