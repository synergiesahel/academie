/**
 * Talents et contrats · fins de contrat
 * Échéances, notification et procédure de sortie. La décision se prend dans
 * Renouvellements ; la sortie se prépare une fois le non-renouvellement décidé.
 */
import { adresseDe } from "../../config/navigation.js";
import { addDays, daysTo, esc, fr, n0 } from "../../core/format.js";
import { S } from "../../core/state.js";
import { allMetrics } from "../performance/service.js";
import { effEnd, rhs } from "../quotidien/service.js";
import { enAttenteDeDecision, endFeu } from "./service.js";
import { pill } from "../../ui/badge.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";

const CHECK = [
  "Entretien de sortie réalisé",
  "Passation des dossiers en cours",
  "Fiche de capitalisation remise",
  "Matériel restitué",
  "Accès aux outils et comptes fermés",
  "Documents et données de Synergie Sahel restitués",
  "Solde de tout compte établi",
  "Certificat de travail remis",
];
/** Décision prise, ou lien vers la page où elle se prend. */
function decision(t, k) {
  const etat = k.decision || "à prendre",
    par = k.decidePar ? `, ${esc(k.decidePar)}${k.decideLe ? `, le ${fr(k.decideLe)}` : ""}` : "";
  if (!enAttenteDeDecision(k)) return `<b>${esc(etat)}</b>${par}`;
  return peut("renouvellements.decider")
    ? `<b>${esc(etat)}</b> <a href="${adresseDe("renouvellement", t.id)}" data-jump="renouvellement|rnPers|${esc(t.id)}" aria-label="Décider de la suite du contrat de ${esc(t.nom)}">Décider</a>`
    : `<b>${esc(etat)}</b>, par la direction ou la gérante`;
}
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
    const done = k.checklist || [],
      sortie = k.decision === "Ne pas renouveler";
    h += `<div class="panel" style="margin-bottom:12px" data-fin="${esc(t.id)}"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(t.nom)} <span class="tag">${esc(t.id)} · ${esc(k.type || "")}</span></h3>${pill(endFeu(k))}</div>
     <p class="small" style="margin:6px 0">Fin le ${fr(k.end)} (${d < 0 ? "échu depuis " + -d + " jours" : d + " jours"}). Notification au plus tard le ${fr(notif)}${late ? ' <span class="pill Rouge">dépassée</span>' : k.notifiedAt ? ` · notifié le ${fr(k.notifiedAt)}` : ""}. Score de formation : ${n0((allMetrics().find((x) => x.c.id === t.id) || { m: {} }).m.score)}.</p>
     <p class="small" style="margin:6px 0">Décision : ${decision(t, k)}</p>
     <div class="row"><label class="small">Notifié le <input type="date" data-fnot value="${esc(k.notifiedAt || "")}"></label></div>${
       sortie
         ? `
     <div class="lbl" style="margin-top:10px">Procédure de sortie</div><div class="row small">${CHECK.map((x, i) => `<label class="row" style="gap:4px"><input type="checkbox" data-fchk="${i}" ${done.includes(i) ? "checked" : ""}> ${x}</label>`).join("")}</div>`
         : ""
     }
     <div class="row" style="margin-top:10px"><button type="button" class="btn" data-fsave="${esc(t.id)}">Enregistrer</button>${
       k.decision === "Renouveler"
         ? `<button type="button" class="btn ghost" data-gen="avenant" data-gid="${esc(t.id)}">Produire l'avenant</button>`
         : sortie
           ? `<button type="button" class="btn ghost" data-gen="notification" data-gid="${esc(t.id)}" title="Produire la lettre de fin de contrat">Notifier</button><button type="button" class="btn ghost" data-gen="certificat" data-gid="${esc(t.id)}" title="Produire le certificat de travail">Produire certificat</button>`
           : ""
     }<span class="small" data-fmsg></span></div>${sortie ? `<p class="small muted" style="margin:6px 0 0">Procédure de sortie : ${done.length} étapes sur ${CHECK.length}.</p>` : ""}</div>`;
  }
  return h + `<div id="docOut"></div>`;
}
