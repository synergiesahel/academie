/**
 * Module « Au quotidien »
 * Rubriques : tableau de bord, actions de la semaine, projets, présence et
 * télétravail, congés et absences.
 * Données : actions, projets, presence, leaves, leavedecisions, suivi (voir AUDIT.md, section 4).
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { bindActs, vActions } from "./actions.js";
import { vConges } from "./conges.js";
import { vPresence } from "./presence.js";
import { bindProjets, vProjets } from "./projets.js";
import { vTableau } from "./tableau.js";
import { bindRH } from "../talents/rh.js";

registerViews({ tableau: vTableau, actions: vActions, projets: vProjets, presence: vPresence, conges: vConges });
registerBinder(ORDRE_LIAISONS.rh, bindRH);
registerBinder(ORDRE_LIAISONS.actions, bindActs);
registerBinder(ORDRE_LIAISONS.projets, bindProjets);
