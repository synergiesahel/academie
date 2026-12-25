/**
 * Documents et paie · registre
 * Registre des documents numérotés, filtres par personne, type et année.
 */
import { pathOf } from "../../config/navigation.js";
import { $ } from "../../core/dom.js";
import { esc, fr, pluriel } from "../../core/format.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { REGT, showDocObj } from "./generation.js";
import { edite } from "../../core/signature.js";
import { tile } from "../../ui/indicator-card.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";

/** État de validation d'un document numéroté (collection edites). */
function etat(ref) {
  const E = edite(ref);
  if (!E) return '<span class="small muted">non soumis</span>';
  if (E.statut === "valide")
    return `<span class="pill Vert">validé</span>${E.validation && E.validation.delegation ? ' <span class="small muted">par délégation</span>' : ""}`;
  if (E.statut === "renvoye") return '<span class="pill Rouge">renvoyé</span>';
  return '<span class="pill Orange">en attente</span>';
}
export function vRegistre() {
  if (!(S.live && peut("rh"))) return rhOnly("Registre des documents");
  const F = S.rfil,
    R = [...S.registre].sort((x, y) => String(y.ref).localeCompare(String(x.ref)));
  const ans = [...new Set(R.map((r) => String(r.ref).split("/")[2]).filter(Boolean))].sort().reverse();
  const L = R.filter(
    (r) =>
      (!F.cid || (F.cid === "_hors" ? !r.cid : r.cid === F.cid)) &&
      (!F.type || r.type === F.type) &&
      (!F.an || String(r.ref).includes("/" + F.an + "/")),
  );
  let h = head(
    "Registre des documents",
    "Tous les documents numérotés : contrats, avenants, lettres, attestations, certificats, bulletins de paie et états d'honoraires. Chaque production reçoit une référence unique SS/RH/année/numéro.",
    `<a class="btn ghost" href="${pathOf("attestations")}" data-go="attestations">Nouveau document</a>`,
  );
  h += `<div class="tiles">${tile("Documents numérotés", String(R.length), "", "tous types")}${tile("Personnes concernées", String(new Set(R.map((r) => r.cid || "x:" + r.nom)).size), "", "équipe et hors équipe")}${tile("Documents validés", String(R.filter((r) => (edite(r.ref) || {}).statut === "valide").length), "", "signés par la gérante ou par délégation")}${tile("En attente de validation", String(R.filter((r) => (edite(r.ref) || {}).statut === "attente").length), "", "à valider avant téléchargement")}</div>`;
  const types = Object.keys(REGT).filter((k) => R.some((r) => r.type === k));
  h += `<h2>Par consultant</h2><div class="tw"><table><thead><tr><th>Consultant</th><th class="num">Total</th>${types.map((k) => `<th class="num">${esc(REGT[k])}</th>`).join("")}<th>Dernier document</th></tr></thead><tbody>${S.team
    .map((t) => {
      const X = R.filter((r) => r.cid === t.id);
      return `<tr class="click" data-rcid="${esc(t.id)}"><td><span class="tag">${esc(t.id)}</span> ${esc(t.nom)}</td><td class="num"><b>${X.length}</b></td>${types.map((k) => `<td class="num">${X.filter((r) => r.type === k).length || ""}</td>`).join("")}<td class="small">${X[0] ? `${esc(X[0].ref)} · ${esc(REGT[X[0].type] || X[0].type)}` : '<span class="muted">aucun</span>'}</td></tr>`;
    })
    .join("")}
   <tr class="click" data-rcid="_hors"><td class="muted">Hors équipe (stagiaires, candidats, anciens)</td><td class="num"><b>${R.filter((r) => !r.cid).length}</b></td>${types.map((k) => `<td class="num">${R.filter((r) => !r.cid && r.type === k).length || ""}</td>`).join("")}<td></td></tr></tbody></table></div>`;
  h += `<h2>Documents</h2><div class="row" style="margin-bottom:8px"><label class="small">Personne <select id="rfC"><option value="">toutes</option><option value="_hors" ${F.cid === "_hors" ? "selected" : ""}>hors équipe</option>${S.team.map((t) => `<option value="${esc(t.id)}" ${F.cid === t.id ? "selected" : ""}>${esc(t.id)} · ${esc(t.nom)}</option>`).join("")}</select></label>
   <label class="small">Type <select id="rfT"><option value="">tous</option>${Object.entries(REGT)
     .map(([k, l]) => `<option value="${k}" ${F.type === k ? "selected" : ""}>${esc(l)}</option>`)
     .join("")}</select></label>
   <label class="small">Année <select id="rfA"><option value="">toutes</option>${ans.map((a) => `<option ${F.an === a ? "selected" : ""}>${a}</option>`).join("")}</select></label><span class="small muted">${pluriel(L.length, "document")}</span></div>`;
  h += L.length
    ? `<div class="tw"><table><thead><tr><th>Référence</th><th>Document</th><th>Bénéficiaire</th><th>Objet</th><th>Date du document</th><th>Validation</th><th>Numéroté le</th><th></th></tr></thead><tbody>${L.slice(
        0,
        300,
      )
        .map(
          (r) =>
            `<tr><td><span class="tag">${esc(r.ref)}</span></td><td>${esc(REGT[r.type] || r.type)}</td><td>${r.cid ? `<span class="tag">${esc(r.cid)}</span> ` : ""}${esc(r.civ || "")} ${esc(r.nom || "")}</td><td class="small">${esc(r.objet || "")}</td><td>${fr(r.date)}</td><td>${etat(r.ref)}</td><td class="small">${esc((r.createdAt || "").slice(0, 10).split("-").reverse().join("/"))}</td><td>${edite(r.ref) ? `<button type="button" class="btn ghost" data-ropen="${esc(r.ref)}">Ouvrir</button>` : ""}</td></tr>`,
        )
        .join("")}</tbody></table></div>`
    : `<div class="panel empty">Aucun document pour ces critères.</div>`;
  return h + `<div id="docOut"></div>`;
}
export function bindReg() {
  document.querySelectorAll("[data-ropen]").forEach(
    (el) =>
      (el.onclick = () => {
        const E = edite(el.dataset.ropen);
        if (E) showDocObj({ title: E.titre || E.ref, html: E.html, body: "" }, null, E.ref);
      }),
  );
  document.querySelectorAll("[data-rcid]").forEach(
    (el) =>
      (el.onclick = () => {
        S.rfil.cid = el.dataset.rcid;
        render();
      }),
  );
  [
    ["rfC", "cid"],
    ["rfT", "type"],
    ["rfA", "an"],
  ].forEach(([id, k]) => {
    const x = $("#" + id);
    if (x)
      x.onchange = () => {
        S.rfil[k] = x.value;
        render();
      };
  });
}
