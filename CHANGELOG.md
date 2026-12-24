# Journal des modifications

## 2.1.1 (libellés des boutons, branche refonte/boutons)

- Boutons, liens d'action et entrées du menu ramenés à deux mots au plus. Six libellés gardent trois mots : « Inscrire au registre », « Valider les montants », « Clore et signer » (actions à conséquence) et « Tableau de bord », « Formations en ligne », « Fins de contrat » (menu).
- Infobulle (`title`) ou nom accessible (`aria-label`) ajouté quand le libellé court perd une précision ou se répète sur la page (« Traiter », « Ouvrir », « Ajouter », « Annuler »), et sur les boutons faits d'un seul symbole (‹, ›, ×).
- Accueil, bloc « À traiter » : la description reste en texte et un lien « Traiter » suit le nombre, comme dans le tableau de bord.
- Le test `tests/boutons.test.js` refuse tout nouveau libellé de plus de deux mots écrit dans le code, hors exceptions listées.
- Aucun changement de comportement, d'adresse ni de droit. Les titres des pages gardent leur nom complet. Les captures de `docs/captures/profils` montrent encore les anciens libellés du menu.

## 2.1.0 (affichage selon le profil, branche refonte/profils)

### Pilotage par config/roles.js

- `src/config/roles.js` devient la seule source des conditions de rôle : capacités (`CAPACITES`), rubriques par rôle et par capacité, blocs d'accueil (`ACCUEIL`) et compteurs du menu (`COMPTEURS`). Les vues appellent `peut()`, `viewAllowed()` ou `teamView()` (`src/core/permissions.js`) ; les 43 tests de `S.canAdmin`, `S.isOwner` ou d'un nom de rôle écrits dans les vues sont retirés.
- Une rubrique interdite ouverte par son adresse renvoie vers l'accueil et l'adresse suit.

### Accueil

- Nouvelle rubrique Accueil (`/accueil`), page d'arrivée de tous les rôles, composée de blocs propres au rôle : suivi personnel pour Associate, Implementation Associate et Stagiaire ; présences, congés à valider et priorités de livraison pour la Responsable de bureau ; feux tricolores, contrôle qualité, évaluation et fins de contrat pour la Direction ; l'ensemble plus accès, validations et paie pour la Gérante. Toute personne qui encadre reçoit aussi le bloc des congés à valider.

### Compteurs et droits de décision

- Les compteurs du menu ne comptent que ce que la personne connectée doit traiter : congés qu'elle peut décider, ses actions en retard, connexions à relier (gérante seule), paie (RH et dirigeants).
- La liste « À traiter » ne compte plus que les congés que la personne peut décider ; les demandes d'accès n'y figurent que pour la gérante.
- Les boutons de décision sur un congé n'apparaissent qu'au manager direct, ou à la gérante quand la personne n'a pas de manager actif, comme le prévoit `docs/DROITS.md`.
- Le bandeau « Mode simulation » n'est plus affiché qu'à la gérante.
- Le contrôle « Consultants sans accès inscrit » n'est calculé que pour la Gérante et la Direction, seules à lire les fiches d'accès.

### Accès et rôles

- Annuaire en lecture : rôle et sections en badges, sans listes déroulantes. La gérante modifie une fiche dans un panneau latéral ouvert par personne (touche Échap pour le fermer) ; les listes des consultants, des rôles et des sections n'y sont construites qu'une fois.
- La carte « Demandes à traiter » affiche une phrase (« 1 connexion à relier à une inscription ») à la place de l'état « Vert ».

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
