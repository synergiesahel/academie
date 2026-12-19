# Journal des modifications

## 2.0.0 (refonte de la structure, branche refonte/structure)

Aucun changement visuel ni fonctionnel attendu : les 157 écrans parcourus pour les 8 rôles et 62 interactions donnent le même HTML qu'avant, sur la sauvegarde des données du 19 décembre 2026.

### Structure

- Le fichier `index.html` de 877 987 octets (2 254 190 octets une fois déballé dans le navigateur) devient un projet Vite en modules ES : 71 fichiers JavaScript répartis entre `src/core`, `src/auth`, `src/config`, `src/ui`, `src/modules` (7 groupes de rubriques), `src/styles` et `src/assets`.
- Chaque groupe de rubriques est chargé à la première visite d'une de ses rubriques.
- supabase-js est installé par npm (version 2.120.1 fixée) au lieu d'être chargé depuis jsDelivr ; il est toujours chargé après l'affichage de l'écran de connexion.
- Le contenu statique (catalogue de 101 formations, 24 modules toolkit, plan de 62 étapes, 45 outils, 7 programmes, 145 articles du règlement intérieur) passe du script principal à des fichiers JSON chargés avec leur rubrique. Le démarrage n'utilise qu'un extrait du plan (`plan-index.json`, généré par `npm run data:plan`).

### Adresses

- Chaque rubrique a une adresse lisible (`/conges`, `/administration/acces`, liste dans `src/config/navigation.js`). Les anciennes adresses en `#rubrique` sont reconnues et converties.
- Les liens internes des rubriques pointent vers ces adresses.

### Poids

- Retrait des 45 déclarations `@font-face` Inter et Sora embarquées en base64 (1,8 Mo), jamais utilisées.
- Plus Jakarta Sans et Geist Mono sont servies depuis le site (WOFF2, jeux latin et latin étendu) au lieu de Google Fonts.
- Logo du menu en WebP sans perte (3 256 octets au lieu de 7 889 en PNG), pixels identiques.
- Le logo des documents produits reste intégré au fichier téléchargé : il est lu depuis `src/assets/logo-documents.png` à la construction.

### Code mort retiré

- Fonctions du script de thème jamais exécutées : couleur et photo de rubrique, liens « page précédente / suivante », appel à l'action d'en-tête, apparition au défilement, volet de transition, observateur sans effet. Les 5 photos de `img/`, qu'elles seules utilisaient, sont retirées (elles restent dans l'historique Git et la sauvegarde).
- Animation `motions/6-halo.svg`, jamais référencée.
- Variables locales inutilisées (`ro` dans Présence, bloc `try … catch` qui relançait l'erreur dans la génération des documents).
- Éléments propres à l'ancien hébergement par artefact : chargeur de paquet, balise `claude:viewport-fit-sides`, retrait du badge `#__claude_design_branding`, objet global `window.claude`.

### Correction liée au chargement différé

- Quand une vue choisit la personne affichée pendant son rendu (fiche personnelle à l'ouverture), le menu est recalculé dans le même rendu pour surligner « Ma fiche ». Avant, ce surlignage n'apparaissait qu'au rendu suivant.
- Avant l'ouverture de la session, aucune rubrique n'est téléchargée : l'écran de connexion couvre la page.

### Outils

- ESLint, Prettier, tests `node:test`, mesure du poids, en-tête de commentaire dans chaque module.
- GitHub Actions : vérification, recette distincte de la production, mise en production manuelle (non activée).
