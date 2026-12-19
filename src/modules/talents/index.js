/**
 * Module « Talents et contrats »
 * Rubriques : recrutement, contrats, fins de contrat, renouvellements.
 * Données : recrut, postes, rh, validations, journal (voir AUDIT.md, section 4).
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { bindAtt } from "../documents/attestations.js";
import { bindDocumentSuivant } from "../documents/generation.js";
import { vContrats } from "./contrats.js";
import { vFins } from "./fins.js";
import { bindRec, vRecrutement } from "./recrutement.js";
import { bindRenouv, vRenouv } from "./renouvellements.js";
import { bindRH } from "./rh.js";

registerViews({ recrutement: vRecrutement, contrats: vContrats, fins: vFins, renouvellement: vRenouv });
registerBinder(ORDRE_LIAISONS.documentSuivant, bindDocumentSuivant);
registerBinder(ORDRE_LIAISONS.rh, bindRH);
registerBinder(ORDRE_LIAISONS.recrutement, bindRec);
/* Le formulaire d'identité de l'employeur (#oSave) apparaît aussi dans Contrats */
registerBinder(ORDRE_LIAISONS.attestations, bindAtt);
registerBinder(ORDRE_LIAISONS.renouvellements, bindRenouv);
