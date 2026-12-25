/**
 * Au quotidien · retards
 * Règle unique d'une action en retard, employée par Actions, le menu et
 * Contrôle qualité, et date d'une action reportée.
 */
import { addDays, todayIso } from "../../core/format.js";

/**
 * Action ni terminée ni reportée dont l'échéance est dépassée, quelle que soit sa semaine.
 * Sans échéance, le vendredi de sa semaine en tient lieu.
 */
export function actionEnRetard(a, t = todayIso()) {
  const limite = a.echeance || (a.week ? addDays(a.week, 4) : "");
  return !!limite && limite < t && a.statut !== "Terminé" && a.statut !== "Reporté";
}
/**
 * Semaine et échéance d'une action reportée : la semaine suivante, et jamais une semaine déjà
 * finie quand l'action vient de plus loin. L'échéance garde son jour, sauf s'il est passé.
 */
export function report(a, t = todayIso()) {
  let week = addDays(a.week, 7);
  while (addDays(week, 4) < t) week = addDays(week, 7);
  if (!a.echeance) return { week, echeance: "" };
  const ecart = Math.round((Date.parse(week) - Date.parse(a.week)) / 86400000),
    echeance = addDays(a.echeance, ecart);
  return { week, echeance: echeance < t ? addDays(week, 4) : echeance };
}
