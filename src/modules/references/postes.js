/**
 * Références · fiches de poste
 * Les cinq postes de direction, une sous-page par poste (ui/tabs.js).
 * Contenu statique : data/postes.json. Le dépôt est public, donc les seuils,
 * les circuits de paiement et de signature n'y figurent pas.
 */
import { esc } from "../../core/format.js";
import { head } from "../../ui/page-header.js";
import POSTES from "./data/postes.json";

const POSTES_CSS = `<style>
.poste h3{font-size:clamp(22px,2vw,28px);line-height:1.15;letter-spacing:-.025em;margin:0 0 6px}
.poste .lien{margin:0;color:var(--muted)}
.poste .mission{max-width:46em;margin:18px 0 28px;font-size:17px;line-height:1.6}
.poste-corps{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:28px clamp(28px,4vw,56px);align-items:start}
.poste h4{margin:0 0 8px;font-size:15px;font-weight:700}
.poste ul{margin:0;padding-left:18px}
.poste li{margin:0 0 9px;line-height:1.55}
.poste .panel>*+h4{margin-top:20px}
.poste .panel p,.poste .panel li:last-child{margin:0}
.poste .panel p+p{margin-top:6px}
@media (max-width:860px){.poste-corps{grid-template-columns:minmax(0,1fr);gap:24px}.poste .mission{margin:14px 0 22px;font-size:16px}}
</style>`;

const liste = (l) => `<ul>${l.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;

function fiche(p) {
  return `<h2 data-onglet="${esc(p.onglet)}">${esc(p.titre)}</h2>
<article class="poste"><h3>${esc(p.titre)}</h3><p class="lien">${esc(p.lien)}</p><p class="mission">${esc(p.mission)}</p>
<div class="poste-corps"><div><h4>Responsabilités</h4>${liste(p.taches)}</div>
<div class="panel"><h4>${esc(p.seul)}</h4><p>${esc(p.decide)}</p><h4>Doit obtenir un accord</h4>${p.accords.map((t) => `<p>${esc(t)}</p>`).join("")}<h4>Résultats suivis</h4>${liste(p.resultats)}</div></div></article>`;
}

export function vPostes() {
  return (
    head("Fiches de poste", "", "", false, "Direction de Synergie Sahel") + POSTES_CSS + POSTES.map(fiche).join("")
  );
}
