/**
 * Noyau · contrat en vigueur
 * Une fiche contractuelle (rh/<cid>) décrit la période en cours. Une décision
 * « Renouveler » prend effet le lendemain de la fin : la période échue passe
 * dans « historique » et la nouvelle devient la période en cours, sans décision.
 * L'échéance suivante déclenche donc les mêmes alertes que la première.
 */
import { addDays } from "./format.js";

/* Champs propres à une période : ils partent avec elle dans l'historique. */
const DECISION = [
  "decision",
  "renewForme",
  "renewMois",
  "renewedTo",
  "renewType",
  "decidePar",
  "decideRole",
  "decideLe",
  "notifiedAt",
  "checklist",
];

/** Fiche telle qu'elle s'applique à la date donnée (AAAA-MM-JJ). */
export function contratAu(k, date) {
  if (!k) return k;
  /* Date passée : la période de l'historique qui la contient. */
  const p = (k.historique || []).find((h) => h.fin && h.fin >= date);
  if (p) return { ...k, ...p, end: p.fin, historique: undefined };
  const sansTerme = k.renewForme === "CDI";
  if (k.decision !== "Renouveler" || !k.end || date <= k.end || !(sansTerme || k.renewedTo)) return k;
  const periode = { type: k.type || "", debut: k.debutPeriode || k.start || "", fin: k.end },
    suite = { ...k };
  for (const c of DECISION) {
    if (k[c] !== undefined && k[c] !== "") periode[c] = k[c];
    delete suite[c];
  }
  return {
    ...suite,
    type: k.renewType || (sansTerme ? "Contrat à durée indéterminée" : k.type),
    end: sansTerme ? "" : k.renewedTo,
    debutPeriode: addDays(k.end, 1),
    historique: [...(k.historique || []), periode],
  };
}
