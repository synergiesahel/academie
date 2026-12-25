/**
 * Références · procédures
 * Les gestes courants, une sous-page par procédure (ui/tabs.js).
 * Contenu statique : data/procedures.json. Le dépôt est public, donc les
 * montants, les seuils, les circuits de paiement et de signature n'y figurent pas.
 */
import { esc } from "../../core/format.js";
import { head } from "../../ui/page-header.js";
import PROCEDURES from "./data/procedures.json";

const PROCEDURES_CSS = `<style>
.procedure{max-width:50em}
.procedure h3{font-size:clamp(22px,2vw,28px);line-height:1.15;letter-spacing:-.025em;margin:0}
.procedure .accroche{max-width:42em;margin:14px 0 0;font-size:17px;line-height:1.6}
.procedure dl{display:grid;grid-template-columns:9em minmax(0,1fr);gap:16px 24px;margin:28px 0 0}
.procedure dt{font-weight:700;line-height:1.55}
.procedure dd{margin:0;line-height:1.55}
@media (max-width:560px){.procedure .accroche{font-size:16px}.procedure dl{grid-template-columns:minmax(0,1fr);gap:2px;margin-top:22px}.procedure dd{margin-bottom:14px}}
</style>`;

function procedure(p) {
  return `<h2 data-onglet="${esc(p.onglet)}">${esc(p.titre)}</h2>
<article class="procedure"><h3>${esc(p.titre)}</h3>${p.accroche ? `<p class="accroche">${esc(p.accroche)}</p>` : ""}
<dl>${p.gestes.map(([quoi, geste]) => `<dt>${esc(quoi)}</dt><dd>${esc(geste)}</dd>`).join("")}</dl></article>`;
}

export function vProcedures() {
  return (
    head("Procédures", "", "", false, "En cas d'écart, le manuel de procédures fait foi") +
    PROCEDURES_CSS +
    PROCEDURES.map(procedure).join("")
  );
}
