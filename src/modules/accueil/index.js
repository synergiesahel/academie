/**
 * Module « Accueil »
 * Rubrique : page d'accueil propre à chaque profil (config/roles.js, ACCUEIL).
 * Données : lues seulement, celles que la base renvoie à la personne connectée.
 */
import { registerViews } from "../../core/registry.js";
import { vAccueil } from "./vue.js";

registerViews({ accueil: vAccueil });
