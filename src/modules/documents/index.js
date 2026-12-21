/**
 * Module « Documents et paie »
 * Rubriques : documents (attestations, certificats), registre, signature, paie.
 * Données : rh, registre, verrous, paie, settings, journal (voir AUDIT.md, section 4).
 */
import { ORDRE_LIAISONS, registerBinder, registerViews } from "../../core/registry.js";
import { bindRH } from "../talents/rh.js";
import { bindAtt, vAttest } from "./attestations.js";
import { bindDocumentSuivant } from "./generation.js";
import { bindPaie, bindPreparerPaie, vPaie } from "./paie.js";
import { bindReg, vRegistre } from "./registre.js";
import { bindSignature, vSignature } from "./signature.js";

registerViews({ attestations: vAttest, registre: vRegistre, signature: vSignature, paie: vPaie });
registerBinder(ORDRE_LIAISONS.documentSuivant, bindDocumentSuivant);
registerBinder(ORDRE_LIAISONS.preparerPaie, bindPreparerPaie);
/* Le formulaire d'identité de l'employeur (#oSave) est aussi lié par bindRH */
registerBinder(ORDRE_LIAISONS.rh, bindRH);
registerBinder(ORDRE_LIAISONS.attestations, bindAtt);
registerBinder(ORDRE_LIAISONS.registre, bindReg);
registerBinder(ORDRE_LIAISONS.signature, bindSignature);
registerBinder(ORDRE_LIAISONS.paie, bindPaie);
