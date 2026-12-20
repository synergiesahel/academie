/**
 * Module « Administration »
 * Rubriques : accès et rôles, validations, journal des actions, équipe,
 * paramètres.
 * Données : acces, annuaire, demandes, validations, journal, team, settings.
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { bindRenouv } from "../talents/renouvellements.js";
import { bindAcces, vAcces } from "./acces.js";
import { bindEquipe, vEquipe } from "./equipe.js";
import { vJournal } from "./journal.js";
import { bindParametres, vParametres } from "./parametres.js";
import { vValid } from "./validations.js";

registerViews({ acces: vAcces, validations: vValid, journal: vJournal, equipe: vEquipe, parametres: vParametres });
registerBinder(ORDRE_LIAISONS.equipe, bindEquipe);
registerBinder(ORDRE_LIAISONS.parametres, bindParametres);
registerBinder(ORDRE_LIAISONS.acces, bindAcces);
/* Les filtres de la page Validations (#vfP, #vfT) sont liés par bindRenouv */
registerBinder(ORDRE_LIAISONS.renouvellements, bindRenouv);
