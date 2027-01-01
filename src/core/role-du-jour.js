/**
 * Noyau · rôle du jour
 * Le rôle habituel reste dans la fiche d'accès ; un rôle temporaire, accordé
 * pour une mission, s'y ajoute avec ses dates. Même règle que la base
 * (academie_prive.acces_du_jour) : elle seule protège les données.
 */
import { ROLES } from "../config/roles.js";
import { todayIso } from "./format.js";
import { S } from "./state.js";

const NOMS = ROLES.map((r) => r[0]);
/** 0 pour le rôle le plus large ; après tous les autres si le rôle est inconnu. */
const rang = (r) => (NOMS.includes(r) ? NOMS.indexOf(r) : NOMS.length);
/** Rôles plus élevés que `role`, du plus proche au plus large. Celui de la gérante ne se donne pas pour un temps. */
export const rolesAuDessus = (role) => NOMS.slice(1, Math.max(rang(role), 1)).reverse();

/** Rôle temporaire en cours ou à venir d'une fiche, ou null. */
export const temporaireDe = (a, t = todayIso()) => (a && a.temporaire && a.temporaire.fin >= t ? a.temporaire : null);

/** Fiche avec le rôle et les sections du jour ; `habituel` garde le rôle et les sections de la fiche. */
export function accesDuJour(a, t = todayIso()) {
  if (!a) return a;
  const x = temporaireDe(a, t),
    sections = a.sections || [],
    habituel = { role: a.role, sections };
  if (!x || x.debut > t) return { ...a, sections, habituel };
  return {
    ...a,
    role: x.role && rang(x.role) < rang(a.role) ? x.role : a.role,
    sections: [...new Set([...sections, ...(x.sections || [])])],
    habituel,
  };
}

/** Demandes de rôle temporaire, de la plus récente à la plus ancienne. */
export const demandesRole = () =>
  Object.entries(S.demandesRoles || {})
    .map(([id, d]) => ({ ...d, id }))
    .sort((a, b) => String(b.demandeLe).localeCompare(String(a.demandeLe)));
/** Demandes en attente qu'une personne qui gère les accès peut trancher : pas la sienne. */
export const demandesRoleADecider = () => demandesRole().filter((d) => d.statut === "En attente" && d.uid !== S.uid);
