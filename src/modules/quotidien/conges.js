/**
 * Au quotidien · congés et absences
 * Demandes que la personne connectée peut trancher en tête de page, puis les
 * autres demandes (en cartes sur téléphone), le dépôt d'une demande et les jours approuvés dans l'année.
 */
import { PERMS } from "../../config/constants.js";
import { esc, fr, pluriel, todayIso, workDays } from "../../core/format.js";
import { meCid, myReports, peut, scopeIds, teamView, vueMoi } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { coachName } from "../performance/service.js";
import {
  activeManagerOf,
  congesADecider,
  joursDAttente,
  lateRequest,
  leaveStatus,
  managerOf,
  permMax,
  rhs,
} from "./service.js";
import { pill } from "../../ui/badge.js";
import { head } from "../../ui/page-header.js";
import { emplacementPage } from "../../ui/retour.js";

const LTYPES = [
  "Congé annuel",
  "Permission exceptionnelle",
  "Autorisation d'absence",
  "Arrêt maladie",
  "Congé maternité",
  "Récupération",
];
const STATUTS = ["En attente", "Approuvée", "Refusée"];
/** Points à vérifier avant de décider : délai, urgence, durée permise, certificat. */
function reserves(l) {
  const d = S.decisions[l.id];
  return `${lateRequest(l) ? ' <span class="pill Orange">moins de 48 h (art. 11)</span>' : ""}${l.urgence ? ' <span class="pill Orange">urgence</span>' : ""}${permMax(l) && workDays(l.from, l.to) > permMax(l) ? ` <span class="pill Rouge">dépasse ${permMax(l)} j (art. 17)</span>` : ""}${l.type === "Arrêt maladie" ? (d && d.justificatif ? ' <span class="pill Vert">certificat reçu</span>' : ' <span class="pill Orange">certificat attendu</span>') : ""}`;
}
const jours = (n) => `${n} ${n > 1 ? "jours ouvrables" : "jour ouvrable"}`;
/** Une demande à trancher : qui, quoi, quand, puis la réponse. */
function carteDecision(l) {
  const nom = esc(coachName(l.cid)),
    mg = activeManagerOf(l.cid),
    relais = mg && mg.id !== meCid(),
    champ = `commentaire-${esc(l.id)}`;
  return `<li data-leave="${esc(l.id)}"><div><p class="titre"><b>${nom}</b> · ${esc(l.type)}${reserves(l)}</p>
   <p class="small">${l.from === l.to ? `Le ${fr(l.from)}` : `Du ${fr(l.from)} au ${fr(l.to)}`} · ${l.heures ? `${esc(l.heures)} h` : jours(workDays(l.from, l.to))}${l.permission ? ` · ${esc(l.permission)}` : ""}</p>${l.motif ? `<p class="small muted">${esc(l.motif)}</p>` : ""}${relais ? `<p class="small muted">Relais : ${esc(mg.nom)} n'a pas répondu depuis ${jours(joursDAttente(l))}.</p>` : ""}</div>
   <div class="reponse"><label for="${champ}">Commentaire <input id="${champ}" data-lcom></label>${l.type === "Arrêt maladie" ? '<label class="small coche"><input type="checkbox" data-ljus> certificat reçu</label>' : ""}<div class="row"><button type="button" class="btn" data-ldec="Approuvée" aria-label="Approuver la demande de ${nom}">Approuver</button><button type="button" class="btn ghost" data-ldec="Refusée" aria-label="Refuser la demande de ${nom}">Refuser</button><span class="small" data-lmsg></span></div></div></li>`;
}
export function vConges() {
  const r = rhs(),
    moi = vueMoi("conges"),
    ro = !S.live || S.canWrite === false,
    adm = !moi && S.live && peut("equipe.ecrire");
  let h = head(
    "Congés et absences",
    `Le consultant dépose sa demande, son manager direct l'approuve ou la refuse. Sans réponse après ${pluriel(r.relaisConge, "jour travaillé", "jours travaillés")}, du lundi au vendredi, la gérante décide. Une demande décidée ne change plus. Les demandes approuvées apparaissent dans le planning de présence.`,
  );
  const aDecider = ro || moi ? [] : congesADecider().sort((a, b) => a.from.localeCompare(b.from));
  h += emplacementPage();
  if (aDecider.length)
    h += `<section class="panel a-decider" aria-labelledby="lDecT"><h3 id="lDecT">À décider (${aDecider.length})</h3><ul>${aDecider.map(carteDecision).join("")}</ul></section>`;
  let formulaire = "";
  if (!ro && (adm || meCid()))
    formulaire = `<h2>Nouvelle demande</h2><div class="panel" id="lForm"><div class="champs">
   ${adm ? `<label>Personne <select id="lC">${S.team.map((t) => `<option value="${esc(t.id)}" ${t.id === meCid() ? "selected" : ""}>${esc(t.nom)}</option>`).join("")}</select></label>` : `<input type="hidden" id="lC" value="${esc(meCid())}">`}
   <label>Type <select id="lT">${LTYPES.map((t) => `<option>${t}</option>`).join("")}</select></label>
   <label id="lPbloc" hidden>Motif de permission (art. 17) <select id="lP"><option value="">choisir</option>${PERMS.map(([m, d]) => `<option value="${esc(m)}">${esc(m)} · ${d} j</option>`).join("")}</select></label>
   <label>Du <input type="date" id="lF"></label><label>Au <input type="date" id="lTo"></label>
   <label>Heures, pour une absence courte <input type="number" id="lH" min="0" step="0.5"></label>
   <label class="large">Motif, sans détail médical <input id="lM"></label></div>
   <label class="row small urgence"><input type="checkbox" id="lU"> urgence (régularisation, art. 11)</label>
   <div class="row"><button type="button" class="btn" id="lSave">Envoyer</button><span class="small" id="lMsg"></span></div>
   <p class="small muted" style="margin:14px 0 0">Règlement intérieur, art. 11 : permission ou autorisation d'absence demandée par écrit au moins 48 heures à l'avance, avec justificatifs ; arrêt maladie justifié par certificat médical sous 48 heures ; en urgence, information immédiate puis demande écrite au plus tard au retour. Les demandes sont visibles de l'équipe : n'indiquez jamais de diagnostic, le certificat se remet à la direction.</p></div>`;
  const tvc = !moi && (adm || teamView("tableau")),
    scL = moi ? [meCid()] : scopeIds(),
    statut = STATUTS.includes(S.lfS) ? S.lfS : "",
    visibles = S.leaves.filter((l) => (tvc || scL.includes(l.cid)) && !aDecider.includes(l)),
    L = visibles
      .filter((l) => !statut || leaveStatus(l) === statut)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  /* Qui administre ou encadre voit d'abord les demandes ; les autres, le formulaire. */
  const encadre = !moi && (adm || myReports().length > 0);
  if (!encadre) h += formulaire;
  h += `<h2>${aDecider.length ? "Autres demandes" : "Demandes"}</h2>${visibles.length ? `<div class="toolbar"><label class="small">Statut <select id="lfS"><option value="">Tous</option>${STATUTS.map((x) => `<option value="${x}" ${statut === x ? "selected" : ""}>${x}</option>`).join("")}</select></label></div>` : ""}${
    L.length
      ? `<div class="tw cartes"><table><thead><tr><th>Consultant</th><th>Type</th><th>Période</th><th class="num">Jours ouvrables</th><th>Motif</th><th>Statut</th><th>Décision</th></tr></thead><tbody>${L.map(
          (l) => {
            const st = leaveStatus(l),
              d = S.decisions[l.id];
            return `<tr data-leave="${esc(l.id)}"><td class="entier personne" style="white-space:nowrap">${esc(coachName(l.cid))}</td><td class="entier" data-label="Demande">${esc(l.type)}${l.permission ? `<div class="small muted">${esc(l.permission)}</div>` : ""}${reserves(l)}</td><td data-label="Dates">${l.from === l.to ? fr(l.from) : `${fr(l.from)} au ${fr(l.to)}`}</td><td class="num" data-label="Jours ouvrables">${l.heures ? esc(l.heures) + " h" : workDays(l.from, l.to)}</td><td class="small entier"${l.motif ? ' data-label="Motif"' : ""}>${esc(l.motif || "")}</td>
    <td data-label="Statut">${pill(st === "Approuvée" ? "Vert" : st === "Refusée" ? "Rouge" : "Orange", st)}${d && d.comment ? `<div class="small muted">${esc(d.comment)}</div>` : ""}</td>
    <td data-label="Décision"><span class="small">${
      d && d.par
        ? esc(d.par) + (d.date ? " · " + fr(d.date) : "")
        : (() => {
            const mg = managerOf(l.cid);
            return mg ? esc(mg.nom) : "Direction";
          })()
    }</span></td></tr>`;
          },
        ).join("")}</tbody></table></div>`
      : `<div class="panel empty">${visibles.length ? "Aucune demande avec ce statut." : aDecider.length ? "Aucune autre demande." : `Aucune demande pour l'instant.${formulaire ? " Déposez la première dans « Nouvelle demande »." : ""}`}</div>`
  }`;
  if (encadre) h += formulaire;
  const y = todayIso().slice(0, 4);
  h += `<h2>Jours approuvés en ${y}</h2><div class="tw cartes"><table><thead><tr><th>Consultant</th>${LTYPES.map((t) => `<th class="num">${t}</th>`).join("")}<th class="num">Solde congé annuel</th></tr></thead><tbody>${S.team
    .filter((c) => tvc || c.id === meCid())
    .map((c) => {
      const A = S.leaves.filter((l) => l.cid === c.id && leaveStatus(l) === "Approuvée" && l.from.slice(0, 4) === y);
      const by = (t) => A.filter((l) => l.type === t).reduce((s, l) => s + (l.heures ? 0 : workDays(l.from, l.to)), 0);
      return `<tr${c.id === meCid() ? ' class="moi"' : ""}><td class="entier personne"><span class="tag">${esc(c.id)}</span> ${esc(c.nom)}</td>${LTYPES.map((t) => `<td class="num" data-label="${t}">${by(t) || ""}</td>`).join("")}<td class="num" data-label="Solde congé annuel">${r.congeAnnuel ? r.congeAnnuel - by("Congé annuel") : "non paramétré"}</td></tr>`;
    })
    .join("")}</tbody></table></div>
   <p class="small muted">Droit annuel : ${r.congeAnnuel} jours ouvrables (règlement intérieur, art. 16). Congé maternité : 14 semaines, dont 6 avant et 8 après l'accouchement (art. 18).</p>`;
  return h;
}
