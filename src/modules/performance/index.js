/**
 * Module « Livraison et performance »
 * Rubriques : priorités de livraison, fiche consultant, feux tricolores,
 * contrôle qualité, évaluation de la performance.
 * Données : livraison, progress, evaluations, unaun (voir AUDIT.md, section 4).
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { bindEval, vEval } from "./evaluation.js";
import { vFeux } from "./feux.js";
import { bindConsultant, bindProgression, vFiche } from "./fiche.js";
import { bindLivr, vLivraison } from "./livraison.js";
import { vQualite } from "./qualite.js";

registerViews({ livraison: vLivraison, fiche: vFiche, feux: vFeux, qualite: vQualite, evaluation: vEval });
registerBinder(ORDRE_LIAISONS.consultant, bindConsultant);
registerBinder(ORDRE_LIAISONS.progression, bindProgression);
registerBinder(ORDRE_LIAISONS.livraison, bindLivr);
registerBinder(ORDRE_LIAISONS.evaluation, bindEval);
