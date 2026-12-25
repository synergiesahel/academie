# Académie Synergie Sahel

Plateforme interne du personnel de Synergie Sahel, publiée sur https://academie.synergiesahel.org. Ses rubriques sont réparties en huit espaces (accueil, pilotage, équipe, contrats, documents et paie, formation, réglages, aide), plus « Mon espace » pour ce qui concerne la personne connectée. Les données sont dans le schéma `academie` du projet Supabase `rvsqkczcpqhodvyakppq` ; la connexion se fait par un code à usage unique envoyé par Supabase Auth via Brevo.

Depuis la version 2.0.0, le code est un projet Vite en modules ES, sans framework. L'audit qui a précédé la refonte est dans [AUDIT.md](AUDIT.md).

## Installation

Il faut Node.js 22 ou plus récent.

```sh
npm ci
npm run dev        # serveur local sur http://localhost:5173
```

La connexion depuis le poste local demande un compte inscrit dans l'Académie. Les variables publiques sont dans `.env` (production) et `.env.test` (recette). Aucune clé secrète ne doit y figurer : le dépôt et la page sont publics.

## Commandes

| Commande                                | Effet                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run dev`                           | Serveur de développement avec rechargement à chaud                                         |
| `npm run build`                         | Construction de production dans `dist/` (vérifie d'abord l'index du plan de formation)     |
| `npm run build:test`                    | Construction de recette, publiée sous `/academie-recette/`                                 |
| `npm run preview`                       | Sert `dist/` en local                                                                      |
| `npm run lint`                          | ESLint                                                                                     |
| `npm run format`                        | Prettier sur tout le dépôt                                                                 |
| `npm test`                              | Tests de cohérence (menu, adresses, modules, plan de formation, absence de clé secrète)    |
| `npm run mesure`                        | Poids chargé à l'ouverture, après `npm run build`                                          |
| `node scripts/verifier-publication.mjs` | Contrôle du dossier `dist` avant publication (`--recette` pour la construction de recette) |
| `npm run data:plan`                     | Régénère `src/modules/formation/data/plan-index.json` après une modification du catalogue  |

## Structure

```text
index.html               page d'entrée (menu latéral et zone #main)
src/main.js              point d'entrée : styles, connexion, premier rendu
src/auth/                écran de connexion (adresse, code, refus) et session
src/core/                état S, magasin de documents Supabase, routeur, registre des rubriques,
                         permissions d'affichage, formats, journal, erreurs
src/config/              constantes, rôles, menu et adresses des rubriques
src/ui/                  composants réutilisables : en-tête de page, carte d'indicateur, badge,
                         onglets, tableaux paginés, menu, écran de verrouillage
src/modules/<groupe>/    un dossier par groupe de rubriques : index.js (enregistrement),
                         une vue par rubrique, service.js (règles et calculs partagés), data/
src/styles/              tokens.css (couleurs, polices), fonts.css, base.css, theme.css,
                         charte.css (habillage commun), terrain.css (charte de www.synergiesahel.org)
src/assets/              polices WOFF2, logo WebP, photos de terrain, animations SVG, logo des documents
scripts/                 index du plan de formation, mesure du poids
tests/                   tests node:test
backup/                  sauvegarde du 19 décembre 2026 (schéma, page d'origine, outils)
```

Le noyau ne charge que ce qu'il faut pour le menu et l'écran de connexion. Chaque groupe de rubriques est un module chargé à la première visite d'une de ses rubriques (`config/navigation.js`, objet `MODULES`). Les services (`service.js`) contiennent les règles dont le menu a besoin (compteurs, demandes à traiter) ; ils font partie du chargement initial.

Une rubrique a une adresse lisible, par exemple `/conges` ou `/administration/acces`. Les anciennes adresses en `#conges` restent reconnues et sont converties. La personne ouverte dans une fiche, un contrat ou un bulletin s'ajoute à l'adresse (`?de=C05`). Une rubrique d'équipe ouverte depuis « Mon espace » par qui voit toute l'équipe porte `?de=moi` et se limite à la personne connectée. GitHub Pages sert `404.html`, copie de `index.html`, pour une adresse de rubrique ouverte directement.

## Ajouter une rubrique

1. Créer la vue dans le dossier du groupe, par exemple `src/modules/talents/formations-internes.js`, avec un en-tête de commentaire, une fonction `vFormationsInternes()` qui renvoie le HTML de `#main` et, si la rubrique a des boutons ou des champs, une fonction de liaison `bindFormationsInternes()`.
2. Dans `src/modules/talents/index.js`, enregistrer la vue avec `registerViews({ formationsInternes: vFormationsInternes })` et la liaison avec `registerBinder(rang, bindFormationsInternes)` ; ajouter le rang dans `ORDRE_LIAISONS` (`src/core/registry.js`).
3. Dans `src/config/navigation.js`, ajouter `["formationsInternes", "Formations internes"]` à l'espace voulu dans `VIEWS` et l'adresse dans `CHEMINS`.
4. Dans `src/config/roles.js`, ajouter la clé aux rôles qui la voient (`ROLE_VIEWS` ou `BASE_VIEWS`) et, si elle demande une capacité, à `VUES_CAPACITE`. Dans la vue, tester un droit avec `peut("capacité")` (`src/core/permissions.js`), jamais avec un nom de rôle.
5. Vérifier que les politiques RLS de Supabase autorisent les lectures et écritures de la rubrique : le menu ne protège pas les données.
6. Lancer `npm test` : il vérifie qu'aucune rubrique n'est oubliée dans le menu, les adresses ou les modules.

## Ajouter un rôle

Tout l'affichage selon le profil se règle dans `src/config/roles.js` :

1. Ajouter le rôle à `ROLES` (nom, niveau de partage, description), puis ses rubriques dans `ROLE_VIEWS`.
2. Lui donner ses capacités dans `CAPACITES` (par exemple `equipe.ecrire` pour saisir pour toute l'équipe, `rh` pour les contrats et la paie).
3. Choisir les blocs de sa page d'accueil dans `ACCUEIL` (blocs disponibles dans `src/modules/accueil/blocs.js`).
4. Côté base, ajouter le rôle dans les fonctions et politiques RLS (`academie_prive.role()`, `est_admin()`, `voit_equipe()`, voir `docs/DROITS.md`). Sans cette étape, le rôle voit un menu mais la base refuse ses lectures.
5. Lancer `npm test` (`tests/profils.test.js` vérifie qu'aucune vue ne teste un nom de rôle et que chaque rôle a son accueil), puis inscrire une personne avec ce rôle depuis Administration, Accès et rôles.

Pour vérifier l'affichage de chaque rôle sans base, `tests/profils/captures.mjs` ouvre l'Académie construite avec des données entièrement fictives et une connexion simulée, et enregistre une capture de l'accueil et du menu par rôle (mode d'emploi en tête du fichier).

## Déploiement

Trois flux GitHub Actions sont dans `.github/workflows/`.

`verification.yml` s'exécute à chaque pull request et à chaque envoi sur `main` ou `refonte/**` : ESLint, Prettier, tests, construction et mesure du poids.

`recette.yml` construit la version de recette à chaque envoi sur une branche `refonte/**`. La page construite est toujours disponible en artefact « academie-recette » sur la page de l'exécution. Pour la publier automatiquement sur https://synergiesahel.github.io/academie-recette/, il faut une fois pour toutes :

1. créer le dépôt `synergiesahel/academie-recette` ;
2. dans ses réglages Pages, servir la branche `gh-pages` ;
3. créer un jeton GitHub limité à ce dépôt, avec le droit Contents en écriture, et l'enregistrer dans ce dépôt-ci comme secret `RECETTE_DEPLOY_TOKEN` ;
4. ajouter https://synergiesahel.github.io/academie-recette/ aux adresses de redirection autorisées de Supabase Auth, et l'origine https://synergiesahel.github.io à la liste `ORIGINES` de la fonction Edge `academie-acces` (sans cela, la connexion par code fonctionne pour les comptes déjà créés, mais pas la première connexion d'une personne).

Tant qu'aucun projet ni branche Supabase de test n'existe, la recette lit et écrit dans la même base que la production (`.env.test`).

`production.yml` publie `academie.synergiesahel.org`. Il ne se lance qu'à la main, avec trois actions : `essai` (construction et contrôles, sans publication), `publier` (depuis `main`, en écrivant PUBLIER) et `ancienne-page` (retour à la page du 9 décembre 2026, depuis `main`, en écrivant PUBLIER). Les publications ne fonctionnent qu'après le passage de la source de GitHub Pages à « GitHub Actions » (Settings > Pages), prévu à la mise en ligne. Jusque-là, GitHub Pages publie le contenu brut de la branche `main` : la refonte ne doit donc pas être fusionnée dans `main` avant ce changement. Les branches de la refonte se fusionnent dans `refonte/integration`.

Chaque construction est contrôlée par `scripts/verifier-publication.mjs` avant d'être publiée (aucun fichier source, d'audit ou de sauvegarde, chemins et domaine conformes). Le plan de recette, le mode d'emploi de la publication, l'ordre des migrations et la check-list de mise en ligne sont dans `docs/mise-en-ligne/`.

## Données et sécurité

- Le filtrage du menu par rôle (`src/config/roles.js`) ne protège aucune donnée : la protection est dans les politiques RLS de Supabase.
- La clé publique Supabase (`sb_publishable_…`) peut figurer dans la page. Une clé `service_role` ou une clé Brevo ne doit jamais entrer dans ce dépôt ; un test le vérifie.
- Les données du personnel et de la comptabilité, dont les seuils d'achat, ne sont pas dans ce dépôt public. La sauvegarde de la base du 19 décembre 2026 est conservée hors du dépôt (voir `backup/2026-12-19/README.md`).
