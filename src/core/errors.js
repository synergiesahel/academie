/**
 * Noyau · erreurs
 * Erreurs normalisées renvoyées par le magasin de documents (code et message,
 * comme les attend le reste de l'application) et message affiché quand le
 * module d'une rubrique ne se charge pas.
 */

/** Écriture refusée par la base (droits RLS ou contrainte). */
export function permissionDenied(message) {
  return { code: "permission_denied", message };
}

/** Mise à jour d'un document qui n'existe pas. */
export function invalidArgument() {
  return { code: "invalid_argument" };
}

/** HTML affiché dans #main quand le code d'une rubrique ne peut pas être téléchargé. */
export function messageChargementRubrique() {
  return `<div class="panel empty">Cette rubrique n'a pas pu être chargée. Vérifiez la connexion internet puis rechargez la page.</div>`;
}
