/**
 * Livraison et performance · contrôle qualité
 * Liste des points de contrôle calculés par qc().
 */
import { qc } from "./service.js";
import { head } from "../../ui/page-header.js";

export function vQualite() {
  const q = qc(),
    bad = q.filter((x) => x.n > 0).sort((a, b) => b.n - a.n),
    ok = q.length - bad.length;
  let h = head(
    "Contrôle qualité",
    bad.length
      ? `${bad.length} contrôle${bad.length > 1 ? "s" : ""} en souffrance sur ${q.length}. Les ${ok} contrôles sans anomalie sont masqués.`
      : `Les ${q.length} contrôles sont sans anomalie.`,
  );
  if (!bad.length) return h + `<div class="panel empty">Aucune action en souffrance. Tout est à jour.</div>`;
  h += `<div class="tw"><table><thead><tr><th>Ce qui est en souffrance</th><th class="num">Cas</th><th>Où corriger</th></tr></thead><tbody>${bad.map((x) => `<tr><td>${x.lab}</td><td class="num"><span class="pill Rouge">${x.n}</span></td><td class="small">${x.where}</td></tr>`).join("")}</tbody></table></div>`;
  return h;
}
