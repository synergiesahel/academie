# Audit de l'Académie Synergie Sahel avant la refonte

Relevé du 19 décembre 2026 sur le commit `0a61b91` (branche `main`), le schéma `academie` du projet Supabase `rvsqkczcpqhodvyakppq` et la fonction Edge `academie-acces`. Aucun fichier applicatif, aucune donnée et aucun réglage d'hébergement n'a été modifié. Ce dépôt est public : le document ne cite ni nom, ni adresse, ni donnée du personnel.

## 1. Sauvegardes

La version en ligne et le schéma sont dans `backup/2026-12-19/` (voir son `README.md`). Les 225 documents de la table `academie.docs` et les 4 comptes de connexion de l'Académie sont conservés hors du dépôt, dans le dossier partagé du projet, avec un contrôle MD5 par lot calculé dans Postgres puis sur les fichiers écrits. Un script de restauration (`backup/2026-12-19/outils/restaurer.py`) reconstruit les 225 documents à l'identique.

Sur ces 225 documents, 61 portent un identifiant `sim` : 36 demandes de congé, 24 décisions et 1 validation. Ce sont des données de test, et le paramètre `simulation` vaut `true`. La recette (T6) devra décider si on les purge avant la mise en production.

## 2. Hébergement actuel

L'Académie est publiée par GitHub Pages depuis la branche `main` du dépôt `synergiesahel/academie`, sous le domaine `academie.synergiesahel.org` déclaré dans le fichier `CNAME`. Le dernier déploiement de l'environnement `github-pages` correspond au commit `0a61b91` (9 décembre 2026, 13 h 22 UTC), qui est aussi la tête de `main` : la version en ligne et le dépôt sont identiques. Aucun serveur ne fait tourner de code : la page parle directement à Supabase et à une fonction Edge.

Le site `www.synergiesahel.org` est hébergé de la même façon : GitHub Pages, dépôt `synergiesahel/site`, branche `main`, avec un workflow GitHub Actions (« Pages du site ») qui régénère les pages statiques. L'Académie est donc déjà chez le même hébergeur que le site, dans la même organisation GitHub. Deux façons de la « rattacher » au site existent :

| Option | Ce qu'elle demande | Effet sur la sécurité |
|---|---|---|
| Garder le sous-domaine `academie.synergiesahel.org` et le dépôt séparé | Ajouter à ce dépôt un workflow de construction (Vite) et de publication Pages ; partager les jetons de design avec le site par un paquet ou une copie versionnée | Origine distincte du site public : une faille du site n'atteint pas la session de l'Académie |
| Servir l'Académie sous `www.synergiesahel.org/academie/` | Intégrer la construction de l'Académie au workflow du dépôt `site` ; mettre à jour l'URL de redirection Supabase Auth, la liste `ORIGINES` de la fonction `academie-acces` et la clé de stockage de session ; retirer `/academie/` du plan du site et du contrôle de liens | Même origine que le site public : tout script du site peut lire la session de l'Académie |

La première option est la plus simple pour T2 et garde l'isolement actuel. Elle n'exige aucun déplacement.

## 3. Composition de la page

Le dépôt contient un `index.html` de 877 987 octets (421 204 octets compressés). C'est un paquet : au chargement, un script déballe un manifeste de 9 fichiers de polices et un gabarit JSON de 495 474 caractères, puis remplace la page. La page reconstruite pèse 2 254 190 octets, dont 1 830 464 octets de CSS et 413 219 octets de JS.

| Bloc | Taille | Constat |
|---|---|---|
| Premier bloc `<style>` | 1 801 540 octets | 45 déclarations `@font-face` (Inter en 5 graisses, Sora en 5 graisses, 7 jeux de caractères chacun) qui embarquent en base64 les 9 mêmes fichiers WOFF2 ; chaque fichier est recopié 5 fois, une fois par graisse, alors que ce sont des polices variables |
| Thème d'origine (`<style>` sans id) | 11 241 octets | définit `--body` en Inter et `--display` en Sora ; 48 de ses 121 sélecteurs sont redéfinis par le thème suivant |
| Thème `ssa-theme` | 10 870 octets | redéfinit `--body` et `--display` en Plus Jakarta Sans et `--mono` en Geist Mono, chargées depuis Google Fonts |
| Quatre petits blocs `<style>` | 6 820 octets | styles de composants et de sous-pages |
| Script principal | 397 689 octets | dont 148 896 octets de contenu statique (catalogue de 101 formations, 24 modules toolkit, plan de 62 étapes, 45 outils, 7 programmes, 145 articles du règlement intérieur) et un logo PNG de 4 896 caractères en base64 |
| Script de connexion | 9 945 octets | client Supabase, écran de code à usage unique, chargement de toutes les données lisibles |
| Script `ssa-theme-js` | 5 585 octets | animations et habillage |

Les polices Inter et Sora ne sont utilisées nulle part : le thème `ssa-theme` remplace les variables qui les appelaient. Les 1,8 Mo de CSS sont donc du poids mort à 98 %. Le dossier `motions/` contient un fichier jamais référencé (`6-halo.svg`) ; les 17 autres animations et les 5 photos de `img/` sont utilisées. La recherche de fonctions jamais appelées dans le script principal (197 fonctions) n'en trouve aucune.

## 4. Les rubriques et leurs données

Toutes les données sont dans une seule table, `academie.docs`, sur le modèle d'une base documentaire : chaque ligne a un chemin `collection/identifiant` et un contenu JSON. Les colonnes `col` et `rid` sont calculées à partir du chemin. Les « tables » de l'application sont donc des collections : 15 en contiennent au moins un document, 10 autres sont prévues par le code et encore vides (`paie`, `registre`, `recrut`, `suivi`, `perso`, `avis`, `unaun`, `journal`, `secure`, `verrous`).

Au démarrage, le script lit tous les documents que les politiques RLS autorisent, s'abonne au temps réel sur toute la table, puis chaque rubrique filtre en mémoire. Le menu compte 28 rubriques en 7 groupes, plus un groupe « Mon espace » dont les entrées ouvrent les mêmes vues filtrées sur la personne connectée. Les collections lues ci-dessous s'ajoutent au socle que toutes les vues lisent (`team`, `acces`, `annuaire`, `settings`). L'analyse est statique : elle suit les appels de fonctions et peut compter une lecture que la vue n'exécute pas dans tous les cas.

| Groupe | Rubrique | Vue | Lignes | Collections lues | Collections écrites |
|---|---|---|---|---|---|
| Au quotidien | Tableau de bord | `vTableau` | 46 | actions, demandes, leaves, leavedecisions, livraison, paie, progress, recrut, rh | aucune |
| Au quotidien | Actions de la semaine | `vActions` | 37 | actions | actions, suivi |
| Au quotidien | Présence et télétravail | `vPresence` | 32 | presence, leaves, leavedecisions | presence, suivi |
| Au quotidien | Congés et absences | `vConges` | 25 | leaves, leavedecisions | leaves, perso, leavedecisions, avis, validations, journal |
| Livraison et performance | Priorités de livraison | `vLivraison` | 27 | livraison | livraison, suivi |
| Livraison et performance | Fiche consultant | `vFiche` | 43 | progress, leaves, leavedecisions, paie, registre, rh | progress, suivi, validations |
| Livraison et performance | Feux tricolores | `vFeux` | 16 | progress | aucune |
| Livraison et performance | Contrôle qualité | `vQualite` | 8 | mêmes collections que le tableau de bord | aucune |
| Livraison et performance | Évaluation de la performance | `vEval` | 27 | evaluations, unaun | evaluations, unaun, validations |
| Formation | Parcours mois par mois | `vParcours` | 12 | contenu statique | aucune |
| Formation | Toolkits | `vToolkits` | 22 | contenu statique | aucune |
| Formation | Bibliothèque d'outils | `vOutils` | 6 | contenu statique | aucune |
| Formation | Formations en ligne | `vCatalogue` | 9 | contenu statique | aucune |
| Formation | Programmes externes | `vProgrammes` | 6 | contenu statique | aucune |
| Talents et contrats | Recrutement | `vRecrutement` | 15 | recrut, postes | recrut, postes ; à l'embauche : rh, team, journal |
| Talents et contrats | Contrats | `vContrats` | 34 | rh | rh, settings (identité de l'employeur), journal |
| Talents et contrats | Fins de contrat | `vFins` | 22 | rh, progress | rh, validations |
| Talents et contrats | Renouvellements | `vRenouv` | 16 | rh | rh, validations, journal |
| Documents et paie | Documents | `vAttest` | 31 | rh | registre, verrous, journal |
| Documents et paie | Registre | `vRegistre` | 16 | registre | aucune |
| Documents et paie | Paie | `vPaie` | 45 | paie, rh | paie, settings, journal |
| Administration | Accès et rôles | `vAcces` | 31 | demandes, suivi, secure (signature) | acces, annuaire, journal |
| Administration | Validations | `vValid` | 15 | validations | aucune |
| Administration | Journal des actions | `vJournal` | 9 | journal | aucune |
| Administration | Équipe | `vEquipe` | 10 | socle seul | team |
| Administration | Paramètres | `vParametres` | 17 | settings | settings, journal |
| Références | Règlement intérieur | `vRI` | 10 | contenu statique | aucune |
| Références | Mode d'emploi | `vGuide` | 12 | contenu statique | aucune |

À la connexion, la fonction `announce` écrit aussi dans `demandes` et `suivi`. La signature et le cachet sont prévus dans le document `secure/signature` : ce document n'existe pas dans la base au 19 décembre 2026.

## 5. Politiques RLS

La table `academie.docs` a la sécurité par ligne activée et 13 politiques, toutes réservées au rôle `authenticated`. Les rôles métier sont lus par des fonctions `SECURITY DEFINER` qui cherchent l'adresse du jeton dans la collection `acces` : `role_courant()`, `est_admin()` (Gérante, Direction, RH et support), `est_gerante()`, `mon_cid()`, `a_section(s)`, `cid_de_uid(u)`, `est_manager_de(c)`. La fonction `rattacher()` relie le compte à sa fiche d'accès, réécrit `annuaire/main` et efface la demande de connexion.

| Politique | Opération | Règle |
|---|---|---|
| `lecture` | SELECT | sa propre demande ; avec un rôle, toutes les collections sauf paie, registre, rh, recrut, postes, acces, demandes, secure, verrous, journal, perso, validations, evaluations, unaun ; tout sauf le journal pour les administrateurs ; le journal pour la gérante et pour ses propres lignes ; ses propres `perso` et `validations` |
| `creation` | INSERT | sa propre demande ; les administrateurs partout sauf journal et validations ; avec un rôle, ses propres suivi, perso, journal, avis, validations ; suivi et avis pour Responsable de bureau et Senior Associate |
| `modification` | UPDATE | mêmes règles que `creation` |
| `suppression` | DELETE | administrateurs, sauf journal et validations |
| `delegation recrutement lecture`, `creation`, `modification` | SELECT, INSERT, UPDATE | recrut et postes pour les personnes qui ont la section Recrutement |
| `evaluations lecture`, `ecriture`, `modification` | SELECT, INSERT, UPDATE | evaluations et unaun pour les administrateurs, la personne évaluée et son reviewer |
| `manager conges lecture` | SELECT | `perso` des personnes encadrées |
| `manager conges avis creation`, `modification` | INSERT, UPDATE | `avis` et `leavedecisions` des personnes encadrées |

Collections lisibles par toute personne qui a un rôle, quel que soit ce rôle : `actions`, `annuaire`, `avis`, `leaves`, `leavedecisions`, `livraison`, `presence`, `progress`, `settings`, `suivi`, `team`. Un Associate télécharge donc à la connexion les congés et motifs d'absence de toute l'équipe, les décisions prises, les actions de chacun, les priorités de livraison, la progression de formation de tous et la fiche équipe avec les adresses, alors que son menu n'affiche aucune de ces rubriques pour les autres. Un compte du projet Supabase sans rôle dans l'Académie (le projet est partagé avec le C-VIT) ne lit que sa propre demande de connexion et peut en créer une.

Autres constats sur la base :

- La règle « seule la gérante inscrit une personne, change un rôle ou désactive un accès » n'existe que dans l'interface. Côté base, la politique `creation` et la politique `modification` laissent tout administrateur (Direction, RH et support) écrire dans la collection `acces`, donc changer un rôle, y compris le sien, en appelant l'API directement.
- Le rôle `authenticated` détient sur la table les droits `TRUNCATE`, `TRIGGER` et `REFERENCES` en plus de la lecture et de l'écriture. L'API REST ne permet pas de les utiliser, mais ils sont à retirer.
- Les fonctions `role_courant`, `est_admin`, `est_gerante` et `mon_cid` sont exécutables par `anon` ; le conseiller de sécurité Supabase le signale. `anon` n'a pas l'usage du schéma `academie`, ce qui bloque l'appel en pratique, à confirmer par un test.
- Les 9 fonctions `SECURITY DEFINER` sont appelables par tout compte connecté via `/rest/v1/rpc`. Elles renvoient le rôle ou l'identifiant interne de l'appelant, et `est_manager_de(c)` répond par oui ou non sur une relation d'encadrement.
- Le contrôle de rôle repose sur l'adresse contenue dans le jeton, alors que `rattacher()` relie déjà chaque compte à son identifiant : un contrôle sur l'identifiant ne dépendrait plus d'un changement d'adresse dans la fiche d'accès.
- La fonction Edge `academie-acces` (sans vérification de jeton) crée un compte uniquement pour une adresse inscrite et active, et répond de la même façon dans tous les cas. Elle accepte aussi l'origine `http://localhost:8000`.
- La protection contre les mots de passe divulgués est désactivée dans Supabase Auth. L'Académie n'utilise pas de mot de passe (code à usage unique), d'où un effet limité.
- 14 fiches d'accès existent, 3 comptes sont reliés (Gérante, Direction, un Associate) et un quatrième compte a été créé sans connexion aboutie.

## 6. Qui voit quoi

Le menu est calculé dans le navigateur à partir de `ROLE_VIEWS`, de la liste `ADMIN_ONLY_VIEWS` (12 rubriques réservées à Gérante, Direction, RH et support) et de `OWNER_ONLY_VIEWS` (le journal, réservé à la gérante). Reproduction du calcul pour une personne qui a une fiche d'équipe, sans section déléguée :

| Rôle | Rubriques visibles | Groupes |
|---|---|---|
| Gérante | 30 | 8 |
| Direction | 29 | 8 |
| RH et support | 24 | 8 |
| Responsable de bureau | 17 | 5 |
| Senior Associate | 13 | 3 |
| Associate, Implementation Associate, Stagiaire | 12 (13 avec des personnes encadrées) | 3 |

Le menu de 29 rubriques en 8 groupes est celui du compte Direction : les 27 rubriques autorisées, sans le journal, plus « Ma fiche » et « Mes actions ». Le bandeau « Lecture seule : seule la gérante inscrit une personne, change un rôle ou désactive un accès » s'affiche sur la page Accès et rôles pour toute personne autre que la gérante. Ce n'est ni un défaut ni un effet du mode simulation : c'est le comportement prévu pour la direction. Le bandeau « Mode simulation » s'affiche aux seuls administrateurs, car `settings/main.simulation` vaut `true`.

## 7. Rôle « RH et support »

Le rôle existe dans le code (liste `ROLES`, `ROLE_VIEWS`, liste des éditeurs du script de connexion) et dans la base (fonction `est_admin()`). Aucune des 14 fiches d'accès ne le porte au 19 décembre 2026. Il donne 24 rubriques. Dans l'interface, il n'ouvre ni le journal ni la page Accès et rôles ; côté base, `est_admin()` lui donne les mêmes droits d'écriture que la direction, collection `acces` comprise (voir section 5).

## 8. Points à reprendre dans T2 et T3

- Retirer les 45 déclarations Inter et Sora, le thème d'origine redondant et `6-halo.svg` ; servir les polices utilisées en fichiers WOFF2 auto-hébergés.
- Sortir les 148 896 octets de contenu statique du script principal pour les charger avec la rubrique Formation.
- Réserver l'écriture de la collection `acces` à la gérante dans les politiques, pas seulement dans l'interface.
- Restreindre la politique `lecture` collection par collection selon la matrice de T3, en commençant par `leaves`, `leavedecisions`, `team`, `progress`, `actions` et `livraison`.
- Retirer `TRUNCATE`, `TRIGGER` et `REFERENCES` au rôle `authenticated`, et l'exécution des fonctions par `anon`.
- Décider si l'Académie garde son propre projet Supabase ou partage celui du C-VIT : le partage met dans le même annuaire de comptes le personnel et les utilisateurs du C-VIT.
- Purger ou garder les 61 documents de test avant la production.

## 9. Ce que cet audit n'a pas pu vérifier

- La page servie à `academie.synergiesahel.org` n'a pas pu être téléchargée depuis l'environnement de l'audit ; la correspondance avec `0a61b91` repose sur l'historique des déploiements GitHub Pages.
- La configuration d'envoi des courriels de Supabase Auth (Brevo) et le blocage par adresse IP côté Brevo ne sont pas lisibles avec les outils disponibles.
- Les enregistrements DNS du sous-domaine n'ont pas été consultés.
- Le nombre de requêtes et le temps de chargement réels n'ont pas été mesurés dans un navigateur ; les tailles ci-dessus viennent des fichiers.
- Les écrans par rôle viennent d'une reproduction du code du menu, pas d'une connexion avec un compte de chaque rôle.
- Le plan Supabase du projet et l'existence de sauvegardes automatiques côté Supabase n'ont pas été vérifiés.
