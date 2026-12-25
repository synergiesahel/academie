/**
 * Administration · paramètres
 * Seuils des feux tricolores, règles RH et mode simulation.
 */
import { JLAB, JOURS } from "../../config/constants.js";
import { $ } from "../../core/dom.js";
import { esc } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { S } from "../../core/state.js";
import { rhs } from "../quotidien/service.js";
import { head } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";
import { messageErreur } from "../../core/errors.js";

export function vParametres() {
  const st = S.settings,
    ro = !S.live || !peut("equipe.ecrire");
  const inp = (id, v, type = "number", step = "any") =>
    `<input id="${id}" type="${type}" step="${step}" value="${esc(v)}" ${ro ? "disabled" : ""}>`;
  let h = head(
    "Paramètres",
    ro
      ? "Lecture seule : seuls les éditeurs de la page modifient les paramètres."
      : "Les changements s'appliquent à tous les écrans dès l'enregistrement.",
  );
  h += `<div class="grid2"><div class="panel"><h3>Calendrier et capacité</h3><div class="diag">
   <dt>Démarrage</dt><dd>${inp("pStart", st.start, "date")}</dd>
   <dt>Date de situation</dt><dd>${inp("pSit", st.situation, "date")} <div class="small muted">Vide : la date du jour.</div></dd>
   <dt>Jours par mois</dt><dd>${inp("pDays", st.daysPerMonth)}</dd><dt>Heures par jour</dt><dd>${inp("pHours", st.hoursPerDay)}</dd>
   <dt>Données de test</dt><dd><label class="row small"><input id="pSim" type="checkbox" ${st.simulation ? "checked" : ""} ${ro ? "disabled" : ""}> afficher l'avertissement de simulation</label></dd></div></div>
  <div class="panel"><h3>Score sur 100</h3><div class="diag"><dt>Achèvement</dt><dd>${inp("wA", st.wAch)}</dd><dt>Qualité</dt><dd>${inp("wQ", st.wQual)}</dd><dt>Ponctualité</dt><dd>${inp("wP", st.wPonc)}</dd><dt>Note maximale</dt><dd>${inp("pNM", st.noteMax)}</dd></div><p class="small muted">Les trois pondérations doivent totaliser 1.</p></div></div>`;
  const labels = {
    ach: "Achèvement",
    pon: "Ponctualité",
    note: "Note moyenne",
    ret: "Retards (au plus)",
    score: "Score",
    mois: "Taux mensuel",
  };
  h += `<h2>Seuils des feux tricolores</h2><div class="tw"><table><thead><tr><th>Indicateur</th><th>Vert si</th><th>Orange si</th></tr></thead><tbody>${Object.entries(
    st.thr,
  )
    .map(([k, [v, o]]) => `<tr><td>${labels[k]}</td><td>${inp("tv_" + k, v)}</td><td>${inp("to_" + k, o)}</td></tr>`)
    .join(
      "",
    )}</tbody></table></div><p class="small muted">Taux exprimés de 0 à 1 (0,85 = 85 %). En dessous du seuil orange : rouge ; pour les retards, au-dessus.</p>`;
  const R = rhs();
  h += `<h2>Règles RH</h2><div class="panel"><dl class="diag"><dt>Télétravail maximal</dt><dd>${inp("rT", R.maxTele)} par semaine, en jours</dd><dt>Jour d'équipe</dt><dd><select id="rD" ${ro ? "disabled" : ""}><option value="">aucun</option>${JOURS.map((j) => `<option value="${j}" ${R.teamDay === j ? "selected" : ""}>${JLAB[j]}</option>`).join("")}</select></dd><dt>Congé annuel</dt><dd>${inp("rC", R.congeAnnuel)} jours ouvrables (RI, art. 16 : 24)</dd><dt>Congé sans réponse</dt><dd>la gérante décide après ${inp("rL", R.relaisConge)} jours ouvrables</dd><dt>Alerte fin de contrat</dt><dd>rouge sous ${inp("rR", R.alertRouge)} jours, orange sous ${inp("rO", R.alertOrange)} jours</dd></dl></div>`;
  if (!ro)
    h += `<div class="row"><button type="button" class="btn" id="saveP">Enregistrer</button><span class="small" id="pMsg"></span></div>`;
  return h;
}
async function saveSettings() {
  const g = (id) => $("#" + id).value,
    num = (id) => Number(g(id)),
    msg = $("#pMsg");
  const thr = {};
  for (const k of Object.keys(S.settings.thr)) thr[k] = [num("tv_" + k), num("to_" + k)];
  const st = {
    /* Les réglages saisis ailleurs (paie, identité du cabinet) sont conservés. */
    ...S.settings,
    start: g("pStart"),
    situation: g("pSit"),
    daysPerMonth: num("pDays"),
    hoursPerDay: num("pHours"),
    wAch: num("wA"),
    wQual: num("wQ"),
    wPonc: num("wP"),
    noteMax: num("pNM"),
    thr,
    simulation: $("#pSim").checked,
    rh: {
      maxTele: num("rT"),
      teamDay: g("rD"),
      congeAnnuel: num("rC"),
      alertRouge: num("rR"),
      alertOrange: num("rO"),
      relaisConge: num("rL"),
    },
  };
  if (!st.start) {
    msg.className = "err";
    msg.textContent = "Date de démarrage requise.";
    return;
  }
  try {
    await S.db.doc("settings/main").set(st);
    logAct("param", "Paramètres de l'académie modifiés");
    msg.className = "saved";
    msg.textContent = "Enregistré";
  } catch (e) {
    msg.className = "err";
    msg.textContent = messageErreur(e, "Refusé : réservé aux éditeurs.");
  }
}

/** Enregistrement des paramètres. */
export function bindParametres() {
  const sp = $("#saveP");
  if (sp) sp.onclick = saveSettings;
}
