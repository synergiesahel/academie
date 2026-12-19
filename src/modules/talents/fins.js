/**
 * Talents et contrats · fins de contrat
 * Échéances, liste de contrôle et décisions de fin.
 */
import { addDays, daysTo, esc, fr, n0 } from "../../core/format.js";
import { S } from "../../core/state.js";
import { allMetrics } from "../performance/service.js";
import { effEnd, rhs } from "../quotidien/service.js";
import { endFeu } from "./service.js";
import { pill } from "../../ui/badge.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";

const CHECK = [
  "Entretien de sortie réalisé",
  "Passation des dossiers en cours",
  "Fiche de capitalisation remise",
  "Matériel restitué",
  "Accès aux outils et comptes fermés",
  "Documents et données du cabinet restitués",
  "Solde de tout compte établi",
  "Certificat de travail remis",
];
export function vFins() {
  if (!(S.live && peut("rh"))) return rhOnly("Fins de contrat");
  const r = rhs();
  const L = S.team
    .map((t) => ({ t, k: S.rh[t.id] }))
    .filter((x) => x.k && effEnd(x.k) && daysTo(effEnd(x.k)) <= Math.max(r.alertOrange, 120))
    .sort((a, b) => effEnd(a.k).localeCompare(effEnd(b.k)));
  let h = head(
    "Fins de contrat",
    `Contrats échus ou arrivant à terme dans les ${Math.max(r.alertOrange, 120)} jours. Rouge sous ${r.alertRouge} jours, orange sous ${r.alertOrange} jours. La date limite de notification tient compte du préavis.`,
  );
  if (!L.length) return h + `<div class="panel empty">Aucun contrat n'arrive à terme dans cette période.</div>`;
  for (const { t, k } of L) {
    const d = daysTo(k.end),
      notif = addDays(k.end, -(Number(k.preavis) || 0)),
      late = daysTo(notif) < 0 && !k.notifiedAt;
    const done = k.checklist || [];
    h += `<div class="panel" style="margin-bottom:12px" data-fin="${esc(t.id)}"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(t.nom)} <span class="tag">${esc(t.id)} · ${esc(k.type || "")}</span></h3>${pill(endFeu(k))}</div>
     <p class="small" style="margin:6px 0">Fin le ${fr(k.end)} (${d < 0 ? "échu depuis " + -d + " jours" : d + " jours"}). Notification au plus tard le ${fr(notif)}${late ? ' <span class="pill Rouge">dépassée</span>' : k.notifiedAt ? ` · notifié le ${fr(k.notifiedAt)}` : ""}. Score de formation : ${n0((allMetrics().find((x) => x.c.id === t.id) || { m: {} }).m.score)}.</p>
     <div class="row"><label class="small">Décision <select data-fdec>${["", "En discussion", "Renouveler", "Ne pas renouveler"].map((o) => `<option ${k.decision === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>
      <label class="small">Nouvelle fin si renouvellement <input type="date" data-fnew value="${esc(k.renewedTo || "")}"></label>
      <label class="small">Notifié le <input type="date" data-fnot value="${esc(k.notifiedAt || "")}"></label></div>
     <div class="lbl" style="margin-top:10px">Procédure de sortie</div><div class="row small">${CHECK.map((x, i) => `<label class="row" style="gap:4px"><input type="checkbox" data-fchk="${i}" ${done.includes(i) ? "checked" : ""}> ${x}</label>`).join("")}</div>
     <div class="row" style="margin-top:10px"><button type="button" class="btn" data-fsave="${esc(t.id)}">Enregistrer</button><button type="button" class="btn ghost" data-gen="${k.decision === "Renouveler" ? "avenant" : "notification"}" data-gid="${esc(t.id)}" ${k.decision === "Renouveler" ? "" : 'title="Produire la lettre de fin de contrat"'}>${k.decision === "Renouveler" ? "Produire l'avenant" : "Notifier"}</button><button type="button" class="btn ghost" data-gen="certificat" data-gid="${esc(t.id)}" title="Produire le certificat de travail">Produire certificat</button><span class="small" data-fmsg></span></div>
     <p class="small muted" style="margin:6px 0 0">Procédure de sortie : ${done.length} étapes sur ${CHECK.length}.</p></div>`;
  }
  return h + `<div id="docOut"></div>`;
}
