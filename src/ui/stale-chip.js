/**
 * Interface · nouvelles données
 * Bouton « Nouvelles données : actualiser » quand une mise à jour arrive
 * pendant une saisie.
 */
import { render } from "../core/router.js";
import { S } from "../core/state.js";

export function staleChip(on) {
  let c = document.getElementById("staleChip");
  if (!on) {
    if (c) c.remove();
    return;
  }
  if (c) return;
  c = document.createElement("button");
  c.id = "staleChip";
  c.type = "button";
  c.className = "btn";
  c.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:50";
  c.textContent = "Nouvelles données : actualiser";
  c.title = "Actualise la page ; une saisie non enregistrée sera perdue";
  c.onclick = () => {
    S.dirty = false;
    render();
  };
  document.body.append(c);
}
