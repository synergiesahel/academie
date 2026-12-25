/**
 * Interface · carte d'indicateur
 * Carte chiffrée affichée en tête de rubrique. Le chiffre est brun ; il passe
 * au rouge seulement quand le feu est rouge (retard, refus, seuil d'alerte).
 */
import { point } from "./badge.js";

export function tile(k, v, f, hint) {
  return `<div class="tile${f === "Rouge" ? " alerte" : ""}"><div class="k">${k}</div><div class="v">${v}</div><div class="h">${f ? point(f) : ""}${hint}</div></div>`;
}
