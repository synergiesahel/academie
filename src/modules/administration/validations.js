/**
 * Administration · validations
 * Historique des décisions, écrit par la base au moment où elles sont prises :
 * contrats, congés, évaluations, paie, achats, paiements, prestataires,
 * documents, réglages. Aucun montant n'y figure.
 */
import { dateHeure, esc, pluriel } from "../../core/format.js";
import { planLabel } from "../../core/plan.js";
import { S } from "../../core/state.js";
import { tile } from "../../ui/indicator-card.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";

/* ---------- Renouvellements et validations ---------- */
const VTYPES = {
  renouvellement: "Renouvellement de contrat",
  fin: "Fin de contrat",
  conge: "Congé",
  formation: "Formation",
  evaluation: "Évaluation",
  contrat: "Contrat",
  paie: "Paie",
  achat: "Achat",
  paiement: "Paiement",
  prestataire: "Prestataire",
  document: "Document",
  reglage: "Réglage comptable",
};
export function vValid() {
  if (!(S.live && peut("rh"))) return rhOnly("Validations");
  const E = [];
  for (const [u, d] of Object.entries(S.valids || {}))
    for (const [id, e] of Object.entries((d && d.e) || {})) if (e) E.push({ ...e, id, u });
  E.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const fT = S.vfT || "",
    fP = S.vfP || "",
    people = [...new Set(E.map((e) => e.par || "–"))].sort();
  const F = E.filter((e) => (!fT || e.type === fT) && (!fP || (e.par || "–") === fP));
  let h = head(
    "Validations",
    "Qui a décidé quoi, et quand : contrats, congés, évaluations, paie, achats, paiements, prestataires et documents. La base inscrit chaque décision avec son auteur ; personne ne peut en ajouter, en changer ni en retirer. Les montants restent dans Comptabilité et Paie.",
  );
  if (people.length)
    h += `<div class="tiles">${people
      .map((p) => {
        const X = E.filter((e) => (e.par || "–") === p);
        return tile(
          esc(p),
          String(X.length),
          "",
          esc((X[0] || {}).role || "") +
            " · " +
            Object.keys(VTYPES)
              .map((k) => {
                const n = X.filter((e) => e.type === k).length;
                return n ? n + " " + VTYPES[k].toLowerCase() : "";
              })
              .filter(Boolean)
              .join(", "),
        );
      })
      .join("")}</div>`;
  h += `<div class="row" style="margin:0 0 12px"><select id="vfT" aria-label="Type"><option value="">Tous les types</option>${Object.entries(
    VTYPES,
  )
    .map(([k, l]) => `<option value="${k}" ${fT === k ? "selected" : ""}>${l}</option>`)
    .join(
      "",
    )}</select><select id="vfP" aria-label="Personne"><option value="">Toutes les personnes</option>${people.map((p) => `<option ${fP === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select><span class="small muted">${pluriel(F.length, "validation")}</span></div>`;
  h += F.length
    ? `<div class="tw"><table><thead><tr><th>Date</th><th>Validé par</th><th>Type</th><th>Objet</th><th>Consultant</th><th>Détail</th></tr></thead><tbody>${F.slice(
        0,
        800,
      )
        .map(
          (e) =>
            `<tr><td class="small" style="white-space:nowrap">${esc(dateHeure(e.at))}</td><td style="white-space:nowrap">${esc(e.par || "–")}<div class="small muted">${esc(e.role || "")}</div></td><td>${esc(VTYPES[e.type] || e.type)}</td><td class="small">${esc(e.type === "formation" && /^[A-Z]\d+$/.test(e.objet || "") ? planLabel(e.objet) : e.objet || "")}</td><td>${e.cid ? `<span class="tag">${esc(e.cid)}</span>` : ""}</td><td class="small">${esc(e.detail || "")}</td></tr>`,
        )
        .join("")}</tbody></table></div>`
    : `<div class="panel empty">Aucune validation enregistrée pour ce filtre.</div>`;
  return h;
}
