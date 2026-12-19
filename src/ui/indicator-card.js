/**
 * Interface · carte d'indicateur
 * Carte chiffrée affichée en tête de rubrique.
 */
import { pill } from "./badge.js";

export function tile(k, v, f, hint) {
  return `<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="h">${f ? pill(f) + " " : ""}${hint}</div></div>`;
}
