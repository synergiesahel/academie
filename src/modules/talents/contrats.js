/**
 * Talents et contrats · contrats
 * Fiche contrat de chaque personne et génération des documents.
 */
import { daysTo, esc, fcfa, fr } from "../../core/format.js";
import { S } from "../../core/state.js";
import { effEnd, rhs, seuleADiriger } from "../quotidien/service.js";
import { CTYPES, REGIMES, ctLabel, endFeu, orgForm } from "./service.js";
import { tile } from "../../ui/indicator-card.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { meCid, peut } from "../../core/permissions.js";

export function vContrats() {
  if (!(S.live && peut("rh"))) return rhOnly("Contrats");
  const sel = S.csel && S.team.find((t) => t.id === S.csel) ? S.csel : (S.team[0] || {}).id;
  S.csel = sel;
  const c = S.team.find((t) => t.id === sel),
    k = S.rh[sel] || {};
  const ending = S.team.filter(
    (t) =>
      S.rh[t.id] &&
      S.rh[t.id].end &&
      daysTo(S.rh[t.id].end) <= rhs().alertOrange &&
      !(S.rh[t.id].decision === "Renouveler" && S.rh[t.id].renewedTo),
  );
  let h = head(
    "Contrats",
    "Fiche contractuelle de chaque consultant et production du contrat à partir d'un modèle. Données visibles de la direction seulement.",
  );
  if (S.next && S.next.cid === sel) {
    const N = S.next,
      nm = esc((c || {}).nom || "");
    const txt = {
      fiche: `${nm} est intégré à l'équipe. Étape suivante : compléter la fiche contractuelle ci-dessous.`,
      contrat: `Fiche de ${nm} enregistrée. Étape suivante : produire le contrat, puis le numéroter.`,
      avenant: `Renouvellement décidé pour ${nm}. Étape suivante : produire l'avenant.`,
      notification: `Fin de contrat décidée pour ${nm}. Étape suivante : produire la notification.`,
    }[N.step];
    h += `<div class="banner info"><span>${txt}</span>${N.step !== "fiche" ? `<button type="button" class="btn" data-nextdoc="${N.step}|${esc(sel)}">Produire maintenant</button>` : ""}</div>`;
  }
  h += `<div class="tiles">${tile("Contrats enregistrés", String(Object.keys(S.rh).length), "", `sur ${S.team.length} consultants`)}${tile("Fins sous " + rhs().alertOrange + " jours", String(ending.length), ending.length ? "Orange" : "Vert", "à décider")}${tile("Régime hybride ou télétravail", String(Object.values(S.rh).filter((x) => x.regime && x.regime !== "Présentiel").length), "", "contrats")}</div>`;
  h += `<h2>Registre</h2><div class="tw"><table><thead><tr><th>Consultant</th><th>Type</th><th>Début</th><th>Fin</th><th class="num">Jours restants</th><th>Régime</th><th></th></tr></thead><tbody>${S.team
    .map((t) => {
      const x = S.rh[t.id] || {};
      const d = effEnd(x) ? daysTo(effEnd(x)) : null;
      return `<tr class="click" data-csel="${esc(t.id)}"><td><span class="tag">${esc(t.id)}</span> ${esc(t.nom)}</td><td class="small">${esc(x.type || "non saisi")}</td><td>${fr(x.start)}</td><td>${fr(effEnd(x))}${x.decision === "Renouveler" && x.renewedTo ? ' <span class="small muted">renouvelé</span>' : ""}</td><td class="num cell-${endFeu(x)}">${d == null ? "–" : d < 0 ? "échu" : d}</td><td>${esc(x.regime || "")}${x.regime === "Hybride" ? ` (${esc(x.teleJours || "?")} j)` : ""}</td><td>${t.id === sel ? '<span class="pill Vert">ouvert</span>' : ""}</td></tr>`;
    })
    .join("")}</tbody></table></div>`;
  if (!c) return h;
  const f = (id, v, type = "text", extra = "") => `<input id="${id}" type="${type}" value="${esc(v ?? "")}" ${extra}>`;
  /* La rémunération et la suite d'un contrat reviennent à la gérante et à la direction, jamais pour soi (même règle dans la base). */
  const mien = sel === meCid() && !seuleADiriger(),
    decide = peut("renouvellements.decider") && !mien,
    fige = (v) => (decide || (!mien && !v) ? "" : "disabled"),
    paie = decide ? "" : "disabled";
  h += `<h2>Fiche contractuelle : ${esc(c.nom)}</h2>${decide ? "" : `<div class="banner info">${mien ? "Votre propre contrat se lit ici ; la gérante ou la direction le modifie." : "Vous préparez la fiche. La rémunération, les livrables payables et tout changement de type ou de dates reviennent à la gérante ou à la direction."}</div>`}<div class="panel"><dl class="diag">
   <dt>Type de contrat</dt><dd><select id="kType" ${fige(k.type)}>${k.type ? "" : '<option value="">choisir</option>'}${CTYPES.map((t) => `<option value="${t}" ${k.type === t ? "selected" : ""}>${ctLabel(t)}</option>`).join("")}</select></dd>
   <dt>Intitulé du poste</dt><dd>${f("kPoste", k.poste || c.grade)}</dd>
   <dt>Début</dt><dd>${f("kStart", k.start, "date", fige(k.start))}</dd><dt>Fin</dt><dd>${f("kEnd", k.end, "date", fige(k.end || k.type))} <span class="small muted">vide pour un CDI</span></dd>
   <dt>Période d'essai (jours ouvrables)</dt><dd>${f("kEssai", k.essai, "number", 'min="0"')} <span class="small muted">pour un CDD : un jour par semaine de contrat, quinze au plus</span></dd>
   <dt>Lieu de travail</dt><dd>${f("kLieu", k.lieu || "N'Djaména")} <span class="small muted">ville et adresse du bureau</span></dd>
   <dt>Régime</dt><dd><select id="kReg">${REGIMES.map((t) => `<option ${k.regime === t ? "selected" : ""}>${t}</option>`).join("")}</select> jours de télétravail par semaine ${f("kTele", k.teleJours, "number", 'min="0" max="5" style="width:70px"')}</dd>
   <dt>Rémunération</dt><dd>${f("kRem", k.remuneration, "number", `min="0" placeholder="montant" ${paie}`)} FCFA par ${`<select id="kPer" ${fige(k.periode)}>${["mois", "jour", "mission"].map((p) => `<option ${k.periode === p ? "selected" : ""}>${p}</option>`).join("")}</select>`} <span class="small muted">brut ; un consultant est payé par jour, par mission ou par livrable</span></dd>
   <dt>N° CNPS ou NIF</dt><dd>${f("kImm", k.immat)} <span class="small muted">CNPS pour un salarié, NIF pour un consultant ; imprimé sur la paie</span></dd>
   <dt>Mode de paiement</dt><dd><select id="kMode" ${fige(k.modePaie)}>${["Mensuel", "Par livrable"].map((x) => `<option ${(k.modePaie || "Mensuel") === x ? "selected" : ""}>${x}</option>`).join("")}</select> <span class="small muted">mensuel : montant ci-dessus chaque mois ; par livrable : paiement à la validation de chaque livrable</span></dd>
   <dt>Livrables payables</dt><dd><textarea id="kLiv" ${paie} placeholder="Un livrable par ligne : intitulé ; montant ; échéance AAAA-MM-JJ">${esc((k.livrables || []).map((l) => [l.lib, l.montant, l.echeance || ""].join(" ; ")).join("\n"))}</textarea><div class="small muted">utilisé si le mode est « par livrable »${(k.livrables || []).length ? ` · ${k.livrables.length} livrables, total ${fcfa(k.livrables.reduce((s, l) => s + (Number(l.montant) || 0), 0))}` : ""}</div></dd>
   <dt>Préavis (jours)</dt><dd>${f("kPrea", k.preavis ?? 30, "number", 'min="0"')} <span class="small muted">pour un CDD : délai d'annonce du renouvellement</span></dd>
   <dt>Règlement intérieur remis le</dt><dd>${f("kRI", k.riRemis, "date")} <span class="small muted">accusé de réception versé au dossier (RI, art. 3)</span></dd>
   <dt>Clauses particulières</dt><dd><textarea id="kClause">${esc(k.clauses || "")}</textarea></dd></dl>
   <div class="row">${mien ? "" : `<button type="button" class="btn" id="kSave">Enregistrer</button>`}<button type="button" class="btn ghost" data-gen="contrat" title="Produire le contrat">Produire</button>${k.decision === "Renouveler" ? `<button type="button" class="btn ghost" data-gen="avenant" title="Produire l'avenant de renouvellement">Avenant</button>` : ""}<span class="small" id="kMsg"></span></div></div>`;
  if ((k.historique || []).length)
    h += `<h2>Périodes précédentes</h2><div class="tw"><table><thead><tr><th>Type</th><th>Début</th><th>Fin</th><th>Décidé par</th></tr></thead><tbody>${k.historique
      .map(
        (p) =>
          `<tr><td>${esc(p.type)}</td><td>${fr(p.debut)}</td><td>${fr(p.fin)}</td><td class="small">${esc(p.decidePar || "–")}${p.decideLe ? ` · ${fr(p.decideLe)}` : ""}</td></tr>`,
      )
      .reverse()
      .join("")}</tbody></table></div>`;
  h += orgForm();
  h += `<div id="docOut"></div>`;
  return h;
}
