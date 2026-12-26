/**
 * Comptabilité · rubriques
 * Trésorerie, achats, factures, prestataires, immobilisations, écritures, résultat, réglages comptables.
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { lierAchats, vAchats } from "./achats.js";
import { lierBailleurs } from "./bailleurs.js";
import { vEcritures } from "./ecritures.js";
import { vFactures } from "./factures.js";
import { vImmobilisations } from "./immobilisations.js";
import { vComptes } from "./reglages.js";
import { vPrestataires } from "./prestataires.js";
import { vResultat } from "./resultat.js";
import { brancher, lierLots, lierProjets } from "./service.js";
import { lierTresorerie, vTresorerie } from "./tresorerie.js";

registerViews({
  tresorerie: vTresorerie,
  achats: vAchats,
  factures: vFactures,
  prestataires: vPrestataires,
  immobilisations: vImmobilisations,
  ecritures: vEcritures,
  resultat: vResultat,
  comptes: vComptes,
});
registerBinder(ORDRE_LIAISONS.comptabilite, brancher);
registerBinder(ORDRE_LIAISONS.comptabilite, lierAchats);
registerBinder(ORDRE_LIAISONS.comptabilite, lierBailleurs);
registerBinder(ORDRE_LIAISONS.comptabilite, lierProjets);
registerBinder(ORDRE_LIAISONS.comptabilite, lierLots);
registerBinder(ORDRE_LIAISONS.comptabilite, lierTresorerie);
