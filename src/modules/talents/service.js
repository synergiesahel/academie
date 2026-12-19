/**
 * Talents et contrats · service
 * Types de contrat, identité de l'employeur, feu de fin de contrat, étapes
 * et score des candidatures.
 */
import { COMPS, ORGF, ROUTES } from "../../config/constants.js";
import { avg, daysTo, esc } from "../../core/format.js";
import { S } from "../../core/state.js";
import { effEnd, rhs } from "../quotidien/service.js";

export const CTYPES = [
  "Contrat de prestation de services",
  "Contrat à durée déterminée",
  "Contrat à durée indéterminée",
];
export function ctLabel(x) {
  return x;
}
export function ctShort(x) {
  return x === "Contrat de prestation de services"
    ? "Prestation"
    : x === "Contrat à durée indéterminée"
      ? "CDI"
      : "CDD";
}
export const REGIMES = ["Présentiel", "Hybride", "Télétravail"];
export function org() {
  const o = S.settings.org || {},
    f = (k) => (o[k] && String(o[k]).trim() ? o[k] : "[À compléter]"),
    g = (k) => (o[k] && String(o[k]).trim() ? o[k] : "");
  return {
    nom: f("nom"),
    forme: f("forme"),
    adresse: f("adresse"),
    representant: f("representant"),
    qualite: f("qualite"),
    ville: f("ville"),
    email: g("email"),
    tel: g("tel"),
    siege: g("siege"),
  };
}
export function orgForm() {
  return `<details class="mod" style="margin-top:16px"><summary><span class="t">Identité de l'employeur dans les documents</span><span class="muted small">en-tête, signataire et pied de page</span></summary><div class="modbody">${ORGF.map(([x, l]) => `<div><div class="lbl">${l}</div><input id="o_${x}" value="${esc((S.settings.org || {})[x] || "")}" style="width:100%"></div>`).join("")}<div class="full row"><button type="button" class="btn ghost" id="oSave">Enregistrer l'identité</button><span class="small" id="oMsg"></span></div></div></details>`;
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
