/**
 * Module « Références »
 * Rubriques : règlement intérieur, mode d'emploi. Contenu statique.
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { vGuide } from "./guide.js";
import { bindRI, vRI } from "./reglement.js";

registerViews({ reglement: vRI, guide: vGuide });
registerBinder(ORDRE_LIAISONS.reglement, bindRI);
