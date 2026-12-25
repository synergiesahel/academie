/**
 * Module « Références »
 * Rubriques : règlement intérieur, fiches de poste, mode d'emploi. Contenu statique.
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { vGuide } from "./guide.js";
import { vPostes } from "./postes.js";
import { bindRI, vRI } from "./reglement.js";

registerViews({ reglement: vRI, fichesPoste: vPostes, guide: vGuide });
registerBinder(ORDRE_LIAISONS.reglement, bindRI);
