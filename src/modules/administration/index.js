/**
 * Module « Administration »
 * Rubriques : accès et rôles, validations, journal des actions, équipe,
 * paramètres, mon rôle.
 * Données : acces, annuaire, demandes, demandesroles, validations, journal, team, settings.
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { bindRenouv } from "../talents/renouvellements.js";
import { bindAcces, vAcces } from "./acces.js";
import { lierRolesEquipe } from "./roles-equipe.js";
import { lierRoleTemporaire, vMonRole } from "./role-temporaire.js";
import { bindEquipe, vEquipe } from "./equipe.js";
import { vJournal } from "./journal.js";
import { bindParametres, vParametres } from "./parametres.js";
import { vValid } from "./validations.js";

registerViews({
  acces: vAcces,
  validations: vValid,
  journal: vJournal,
  equipe: vEquipe,
  parametres: vParametres,
  monrole: vMonRole,
});
registerBinder(ORDRE_LIAISONS.equipe, bindEquipe);
registerBinder(ORDRE_LIAISONS.parametres, bindParametres);
registerBinder(ORDRE_LIAISONS.acces, bindAcces);
registerBinder(ORDRE_LIAISONS.acces, lierRolesEquipe);
registerBinder(ORDRE_LIAISONS.acces, lierRoleTemporaire);
/* Les filtres de la page Validations (#vfP, #vfT) sont liés par bindRenouv */
registerBinder(ORDRE_LIAISONS.renouvellements, bindRenouv);
