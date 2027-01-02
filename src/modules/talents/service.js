/**
 * Talents et contrats · service
 * Types de contrat, identité de l'employeur, feu de fin de contrat, étapes
 * et score des candidatures.
 */
import { COMPS, ORGF, ROUTES } from "../../config/constants.js";
import { avg, daysTo, esc } from "../../core/format.js";
import { CHAMPS_CONTRATS, champsManquants, identiteCabinet } from "../../core/cabinet.js";
import { S } from "../../core/state.js";
import { effEnd, rhs } from "../quotidien/service.js";

export const CTYPES = [
  "Contrat de consultant",
  "Contrat à durée déterminée",
  "Contrat à durée indéterminée",
  "Contrat de prestation de services",
];
/** Contrat payé en honoraires, et non en salaire : consultant ou prestation de services. */
export const enHonoraires = (type) => type === CTYPES[0] || type === CTYPES[3];
export function ctLabel(x) {
  return x;
}
export function ctShort(x) {
  return enHonoraires(x)
    ? x === CTYPES[0]
      ? "Consultant"
      : "Prestation"
    : x === "Contrat à durée indéterminée"
      ? "CDI"
      : "CDD";
}
export const REGIMES = ["Présentiel", "Hybride", "Télétravail"];
/** Identité du cabinet pour les documents : enregistrée, sinon reprise de l'Académie (core/cabinet.js). */
export function org() {
  return identiteCabinet(S.settings.org, { annu: S.annu, acces: S.acces, team: S.team });
}
export function orgForm() {
  /* Un champ vide affiche en grisé la valeur que l'Académie reprend dans les documents. */
  const o = org(),
    repris = (x) => (o[x] && !champsManquants(o[x]).length ? o[x] : "");
  return `<details class="mod" id="orgIdent" style="margin-top:16px"><summary><span class="t">Identité de l'employeur dans les documents</span><span class="muted small">en-tête, signataire et pied de page</span></summary><div class="modbody">${ORGF.map(([x, l]) => `<div><div class="lbl">${l}</div><input id="o_${x}" value="${esc((S.settings.org || {})[x] || "")}" placeholder="${esc(repris(x))}" style="width:100%"></div>`).join("")}<h3 class="full" style="margin:8px 0 0">Mentions des contrats</h3>${CHAMPS_CONTRATS.map(([x, l]) => `<div><div class="lbl">${l}</div><input id="o_${x}" value="${esc((S.settings.org || {})[x] || "")}" placeholder="${x === "qualiteContrat" ? esc(o.qualiteContrat) : ""}" style="width:100%"></div>`).join("")}<div class="full row"><button type="button" class="btn ghost" id="oSave">Enregistrer l'identité</button><span class="small" id="oMsg"></span></div></div></details>`;
}
/** Contrat à terme sans décision arrêtée : rien de saisi, ou une discussion en cours. */
export function enAttenteDeDecision(k) {
  return !!(k && k.end && k.type !== CTYPES[2] && (!k.decision || k.decision === "En discussion"));
}
export function endFeu(c) {
  if (!c || !effEnd(c)) return "";
  const r = rhs(),
    d = daysTo(effEnd(c));
  return d <= r.alertRouge ? "Rouge" : d <= r.alertOrange ? "Orange" : "Vert";
}
export function candStages(c) {
  return c.etapes && c.etapes.length ? c.etapes : ROUTES[c.voie] || ROUTES["Processus normal"];
}
export function candCurrent(c) {
  const st = candStages(c);
  for (const k of st) {
    const r = (c.res || {})[k];
    if (!r || !r.resultat) return k;
    if (r.resultat === "Échec") return "stop:" + k;
  }
  return "fin";
}
export function candScore(c) {
  return avg(COMPS.map((k) => (c.score || {})[k]).filter((x) => typeof x === "number"));
}
export function candFeu(c) {
  const s = candScore(c),
    anyOne = COMPS.some((k) => (c.score || {})[k] === 1);
  if (s == null) return "";
  return anyOne || s < 2.5 ? "Rouge" : s < 3 ? "Orange" : "Vert";
}
