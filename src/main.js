/**
 * Point d'entrée de l'Académie Synergie Sahel
 * Charge les styles, ouvre l'écran de connexion, affiche la rubrique
 * demandée et active les effets du thème. Les rubriques sont chargées à la
 * demande (config/navigation.js).
 */
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/theme.css";
import "./auth/gate.css";
import "./styles/charte.css";
import "./styles/sous-pages.css";
import "./styles/accueil-pilotage.css";
import "./styles/aplats.css";
import "./styles/cartes.css";
import "./styles/sous-actions.css";
import "./styles/projets.css";
import "./styles/chemin.css";
import "./styles/fiche.css";
import "./styles/etapes.css";
import "./styles/retour.css";
import "./styles/nav.css";
import "./styles/terrain.css";

import { startSession } from "./auth/session.js";
import { init } from "./core/app.js";
import { bootThemeEffects } from "./ui/theme-effects.js";

startSession();
init();
bootThemeEffects();
if (import.meta.env.PROD && navigator.serviceWorker)
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(() => {});
  });
