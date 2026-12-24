/**
 * Noyau · identifiants des personnes
 * Un identifiant (C07) relie la fiche, le contrat, la paie et les documents :
 * il ne ressert pas après le départ d'une personne.
 */
import { S } from "./state.js";

/** Prochain identifiant de personne : jamais un numéro déjà porté par une fiche, un contrat, un bulletin ou un document. */
export function prochainCid(...listes) {
  const pris = listes.flat().map((c) => Number((/^C(\d+)$/.exec(String(c || "")) || [])[1]) || 0);
  return "C" + String(Math.max(0, ...pris) + 1).padStart(2, "0");
}

/** Identifiant libre, sans reprendre celui d'une personne partie. */
export function nouveauCid() {
  return prochainCid(
    S.team.map((t) => t.id),
    Object.keys(S.rh),
    Object.values(S.paie).map((p) => p.cid),
    Object.values(S.acces).map((a) => a.cid),
    S.registre.map((r) => r.cid),
  );
}
