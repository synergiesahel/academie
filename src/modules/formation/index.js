/**
 * Module « Formation »
 * Rubriques : parcours mois par mois, toolkits, bibliothèque d'outils,
 * formations en ligne, programmes externes.
 * Données : contenu statique (data/*.json), progress pour la progression.
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import {
  bindDomaineCatalogue,
  bindPisteToolkit,
  bindRechercheCatalogue,
  bindRechercheOutils,
  vCatalogue,
  vOutils,
  vParcours,
  vProgrammes,
  vToolkits,
} from "./vues.js";

registerViews({
  parcours: vParcours,
  toolkits: vToolkits,
  outils: vOutils,
  catalogue: vCatalogue,
  programmes: vProgrammes,
});
registerBinder(ORDRE_LIAISONS.pisteToolkit, bindPisteToolkit);
registerBinder(ORDRE_LIAISONS.rechercheOutils, bindRechercheOutils);
registerBinder(ORDRE_LIAISONS.rechercheCatalogue, bindRechercheCatalogue);
registerBinder(ORDRE_LIAISONS.domaineCatalogue, bindDomaineCatalogue);
