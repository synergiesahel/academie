/**
 * Documents et paie · règles de validation des bulletins
 * Fonctions sans accès à l'écran ni à la base : ce qui compte comme une
 * modification, qui peut valider, ce que devient un bulletin numéroté corrigé.
 */
const n = (v) => Number(v) || 0;
const contenu = (P, t) =>
  JSON.stringify([
    P.kind || "",
    P.mode || "",
    P.periode || "",
    n(P.taux),
    n(P.jours),
    n(P.base),
    (P.gains || []).map((g) => [g.lib || "", n(g.montant), !!g.cot, !!g.imp]),
    (P.livs || []).map((l) => [l.id, n(l.montant), l.valideLe || ""]),
    n(P.irpp),
    (P.retenues || []).map((r) => [r.lib || "", n(r.montant)]),
    n(P.avance),
    n(t && t.brut),
    n(t && t.net),
    n(t && t.ret),
    n(t && t.pat),
  ]);

/** Vrai si le bulletin à l'écran, avec ses totaux recalculés, diffère de celui qui est enregistré. */
export function estModifie(P, totaux, enregistre) {
  return !enregistre || contenu(P, totaux) !== contenu(enregistre, enregistre.totals);
}

/**
 * Raison pour laquelle cette personne ne peut pas valider, ou "" si elle le peut.
 * La gérante (signataire) valide seule ; toute autre personne valide un bulletin
 * enregistré, tel quel, préparé par quelqu'un d'autre.
 */
export function refusValidation({ modifie, preparePar, uid, signataire }) {
  if (signataire) return "";
  if (modifie) return "Enregistrez d'abord vos modifications : une autre personne devra ensuite valider.";
  if (!preparePar)
    return "Préparateur inconnu : enregistrez ce brouillon pour le reprendre à votre nom, ou demandez la validation de la Gérante.";
  if (preparePar === uid)
    return "Double validation : une autre personne que celle qui a préparé doit valider (ou la Gérante).";
  return "";
}

/** Bulletin corrigé : de nouveau à valider, puis à produire sous une nouvelle référence. */
export function rouvrir(P) {
  const x = { ...P, statut: "Brouillon", validePar: "", valideLe: "" };
  if (P.ref) {
    x.refsRemplacees = [...(P.refsRemplacees || []), P.ref];
    x.ref = "";
    x.envoyeLe = "";
  }
  return x;
}
