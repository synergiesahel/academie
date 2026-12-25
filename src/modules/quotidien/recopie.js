/**
 * Au quotidien · recopie de la semaine
 * Reprise de la présence déclarée la semaine précédente.
 */
import { addDays, fr } from "../../core/format.js";
import { S } from "../../core/state.js";
import { dire } from "../../ui/retour.js";

/** Emplacement du message d'une personne. Il porte la semaine : un message ne passe pas à la suivante. */
export const zonePresence = (cid, semaine) => `[data-pmsg="${CSS.escape(`${cid}_${semaine}`)}"]`;

/**
 * Reprend dans la page la semaine précédente d'une personne, sans l'enregistrer. Un jour de congé
 * approuvé n'a pas de liste à remplir : il n'est jamais remplacé. Un jour non déclaré la semaine
 * précédente garde sa valeur.
 */
export function recopierSemaine(cid) {
  const tr = document.querySelector(`tr[data-pres="${CSS.escape(cid)}"]`),
    avant = addDays(S.week, -7),
    jours = (S.presence[`${cid}_${avant}`] || {}).days || {};
  let n = 0;
  tr.querySelectorAll("[data-pd]").forEach((s) => {
    const v = jours[s.dataset.pd];
    if (!v || ![...s.options].some((o) => o.value === v)) return;
    s.value = v;
    n++;
  });
  if (n) S.dirty = true;
  dire(
    zonePresence(cid, S.week),
    n
      ? `Semaine du ${fr(avant)} reprise : vérifiez, puis enregistrez.`
      : `Rien n'est déclaré pour la semaine du ${fr(avant)}.`,
    !n,
  );
}
