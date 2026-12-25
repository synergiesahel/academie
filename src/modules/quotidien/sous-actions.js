/**
 * Au quotidien · sous-actions
 * Étapes d'une action de la semaine, rangées dans l'action elle-même :
 * sousActions: { <id>: { titre, fait, etat, par, at } }. etat vide : retenue ;
 * « proposée » : attend la réponse de la personne responsable ; « déclinée ».
 * Une sous-action retirée vaut null, car l'écriture partielle fusionne les objets.
 * Module sans dépendance, testé par tests/sous-actions.test.js.
 */
export const PROPOSEE = "proposée",
  DECLINEE = "déclinée";

/** Sous-actions d'une action, dans l'ordre d'ajout. */
export const sousActions = (a) =>
  Object.entries((a && a.sousActions) || {})
    .filter(([, x]) => x && x.titre)
    .map(([id, x]) => ({ ...x, id }))
    .sort((x, y) => String(x.at || "").localeCompare(String(y.at || "")) || x.id.localeCompare(y.id));
export const retenues = (a) => sousActions(a).filter((x) => !x.etat);
/** Propositions sans réponse. Une action terminée ou reportée n'en attend plus. */
export const proposees = (a) =>
  a.statut === "Terminé" || a.statut === "Reporté" ? [] : sousActions(a).filter((x) => x.etat === PROPOSEE);

/** { fait, total } des sous-actions retenues. */
export function avancement(a) {
  const L = retenues(a);
  return { fait: L.filter((x) => x.fait).length, total: L.length };
}

/** Une sous-action par titre non vide. par : nom de la personne qui propose, vide pour un ajout direct. */
export function creer(titres, { par = "", at = new Date().toISOString() } = {}) {
  const base = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return Object.fromEntries(
    titres
      .map((t) => t.trim())
      .filter(Boolean)
      .map((titre, i) => [
        base + String(i).padStart(2, "0"),
        { titre, fait: false, etat: par ? PROPOSEE : "", par, at },
      ]),
  );
}

/** Sous-actions reprises par une action reportée : faites, à faire et proposées, sans les déclinées. */
export const pourReport = (a) =>
  Object.fromEntries(
    sousActions(a)
      .filter((x) => x.etat !== DECLINEE)
      .map(({ id, ...x }) => [id, x]),
  );
