/**
 * Module « Accueil »
 * Rubrique : page d'accueil propre à chaque profil (config/roles.js, ACCUEIL).
 * Données : celles que la base renvoie à la personne connectée ; seule écriture,
 * la décision sur un congé (quotidien/decision-conge.js).
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { bindDecisions } from "./pilotage.js";
import { bindQuinzaine } from "./quinzaine.js";
import { vAccueil } from "./vue.js";

registerViews({ accueil: vAccueil });
registerBinder(ORDRE_LIAISONS.decisions, bindDecisions);
registerBinder(ORDRE_LIAISONS.quinzaine, bindQuinzaine);
