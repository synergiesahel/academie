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

export const CONFLIT =
  "Une autre personne vient de modifier cette fiche. La version récente est affichée : refaites votre changement.";

/** Le document a changé depuis sa lecture : rien n'a été écrit, la version récente est affichée. */
export function conflit() {
  return { code: "conflict" };
}

/** Création refusée : le chemin existe déjà. */
export function dejaPris() {
  return { code: "exists" };
}

/** Erreur renvoyée par la base ou par le réseau. Les contrôles de la base (déclencheurs) parlent français. */
export function erreurBase(e) {
  if (e.code === "23514") return { code: "regle", message: e.message };
  if (e.code) return permissionDenied(e.message);
  return { code: "reseau", message: e.message };
}

/** Message à afficher selon la cause ; « defaut » quand la base refuse faute de droits. */
export function messageErreur(e, defaut) {
  const code = e && e.code;
  if (code === "conflict") return CONFLIT;
  if (code === "reseau") return "Connexion perdue : rien n'a été enregistré. Réessayez.";
  if (code === "regle") return e.message;
  return defaut;
}

/** HTML affiché dans #main quand le code d'une rubrique ne peut pas être téléchargé. */
export function messageChargementRubrique() {
  return `<div class="panel empty">Cette rubrique n'a pas pu être chargée. Vérifiez la connexion internet puis rechargez la page.</div>`;
}
