/**
 * Administration · journal des actions
 * Journal des actions, réservé à la gérante.
 */
import { dateHeure, esc } from "../../core/format.js";
import { S } from "../../core/state.js";
import { head } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";

/* ---------- Journal des actions sensibles ---------- */
const JTYPES = {
  paie: "Paie",
  registre: "Document numéroté",
  contrat: "Contrat",
  acces: "Accès et rôles",
  conge: "Décision de congé",
  param: "Paramètres",
  identite: "Identité de l'employeur",
  compta: "Comptabilité",
  export: "Export de la base",
};
export function vJournal() {
  if (!(S.live && peut("journal")))
    return head("Journal des actions sensibles", "") + `<div class="panel empty">Réservé à la gérante.</div>`;
  const who = (u) => {
    const a = Object.values(S.acces).find((x) => x.uid === u);
    return a ? a.nom || a.email : u === S.uid ? "vous" : u;
  };
  const E = [];
  for (const [u, d] of Object.entries(S.journal))
    for (const [id, e] of Object.entries(d.e || {})) if (e) E.push({ ...e, u, id });
  E.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  let h = head(
    "Journal des actions sensibles",
    "Paie, contrats, documents numérotés, décisions de congé, accès, paramètres. Chaque personne écrit dans son propre journal ; seule la gérante lit l'ensemble, et personne ne peut modifier le journal d'un autre.",
  );
  h += E.length
    ? `<div class="tw"><table><thead><tr><th>Date</th><th>Personne</th><th>Type</th><th>Détail</th><th>Consultant</th></tr></thead><tbody>${E.slice(
        0,
        500,
      )
        .map(
          (e) =>
            `<tr><td class="small" style="white-space:nowrap">${esc(dateHeure(e.at))}</td><td>${esc(who(e.u))}</td><td>${esc(JTYPES[e.type] || e.type)}</td><td class="small">${esc(e.detail)}</td><td>${e.cid ? `<span class="tag">${esc(e.cid)}</span>` : ""}</td></tr>`,
        )
        .join("")}</tbody></table></div>`
    : `<div class="panel empty">Aucune action enregistrée pour l'instant.</div>`;
  return h;
}
