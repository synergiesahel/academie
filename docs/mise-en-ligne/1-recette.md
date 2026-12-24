# Plan de recette de l'Académie par rôle

Ce plan sert à vérifier la refonte (branche `refonte/integration`) avant sa mise en ligne sur academie.synergiesahel.org. Il couvre les 8 rôles de `src/config/roles.js`, avec une vraie connexion par code, les droits appliqués par la base Supabase et l'affichage sur téléphone. Chaque contrôle a un code, un résultat attendu et une marque L (lecture seule) ou E (écrit dans la base). Notez sur la feuille de résultats le commit testé, la date, l'appareil et, pour chaque contrôle, OK ou écart avec une capture.

## Conditions

Le site de recette est https://synergiesahel.github.io/academie-recette/, publié par le flux `recette.yml` une fois les quatre réglages du README faits (dépôt `academie-recette`, Pages sur `gh-pages`, secret `RECETTE_DEPLOY_TOKEN`, adresses autorisées dans Supabase). Il doit pointer vers une base Supabase de test restaurée depuis la sauvegarde la plus récente, avec les quatre migrations de [3-migrations.md](3-migrations.md) appliquées. Tant que cette base n'existe pas, `.env.test` désigne la base de production : seuls les contrôles L peuvent alors être faits, et seulement après la mise en ligne (section « Recette rapide en production »).

Quatre rôles ont un compte réel au 20 décembre 2026 : Gérante (1), Direction (1), Responsable de bureau (1) et Associate (11). Les quatre autres n'ont aucune fiche d'accès. Il faut donc des comptes de recette, inscrits par la gérante, chacun avec une boîte aux lettres qui reçoit vraiment les codes :

| Compte de recette    | Rôle                     | Relation à créer dans la fiche équipe                 |
| -------------------- | ------------------------ | ----------------------------------------------------- |
| Recette RH           | RH et support            | aucune                                                |
| Recette Senior       | Senior Associate         | manager (coach) de Recette Associate                  |
| Recette Associate    | Associate                | encadré par Recette Senior, manager de Recette Junior |
| Recette Junior       | Implementation Associate | encadré par Recette Associate                         |
| Recette Stagiaire    | Stagiaire                | encadré par Recette Associate                         |
| Recette Désactivé    | Associate                | fiche désactivée après une première connexion         |
| adresse non inscrite | aucun                    | aucune fiche                                          |

Les comptes réels Gérante, Direction et Responsable de bureau servent pour leur rôle. Sur une base de test, ces comptes de recette se suppriment avec la base. En production, ils laissent des lignes dans le journal des accès et doivent être désactivés puis supprimés par la gérante après la recette.

Deux appareils suffisent : un ordinateur (Chrome, fenêtre d'au moins 1 366 pixels de large) et un téléphone (largeur d'environ 390 pixels, Chrome ou Safari). La personne qui détient la boîte aux lettres fait la connexion et les contrôles à l'écran. Claude fait les contrôles côté base (requêtes sous l'identité de chaque compte de recette, dans une transaction annulée), les captures automatiques et la tenue de la feuille de résultats.

## Contrôles communs à chaque rôle

| Code | Contrôle                                                      | Résultat attendu                                                                                                           | Type |
| ---- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---- |
| C01  | Connexion : saisir l'adresse et le mot de passe provisoire    | Choix d'un nouveau mot de passe demandé, puis accueil affiché avec le nom de la personne                                   | E    |
| C02  | Fermer l'onglet et rouvrir l'Académie le même jour            | Aucun nouvel écran de connexion ; aucune demande de connexion créée (compteur d'Accès et rôles inchangé chez la gérante)   | E    |
| C03  | Compter les rubriques du menu                                 | Exactement les rubriques de la table « Rubriques visibles par rôle »                                                       | L    |
| C04  | Lire les blocs de l'accueil                                   | Les blocs listés pour le rôle, dans cet ordre                                                                              | L    |
| C05  | Ouvrir directement l'adresse interdite indiquée pour le rôle  | Retour à l'accueil, aucune donnée de la rubrique affichée                                                                  | L    |
| C06  | Ouvrir directement `/conges` dans un nouvel onglet            | Rubrique Congés et absences affichée, pas de page d'erreur GitHub                                                          | L    |
| C07  | Lire les compteurs du menu                                    | Chaque compteur ne compte que ce que la personne a elle-même à faire                                                       | L    |
| C08  | Sur téléphone : accueil, congés, actions, formations en ligne | Menu qui s'ouvre et se ferme, aucun défilement horizontal, boutons lisibles et utilisables au doigt                        | L    |
| C09  | Apparence                                                     | Couleurs marine du C-VIT, texte lisible sur chaque fond, aucune trace de l'ancien orange                                   | L    |
| C10  | Libellés des boutons (si la PR n° 6 est fusionnée)            | Deux mots au plus, sauf les six exceptions listées dans la PR n° 6                                                         | L    |
| C11  | Se déconnecter, puis utiliser la flèche Retour du navigateur  | Écran de connexion ; aucune donnée réaffichée                                                                              | L    |
| C12  | Première ouverture sur téléphone en 4G                        | Écran de connexion utilisable en moins de 3 secondes (mesure locale du 19 décembre 2026 : 1,4 seconde en 4G lente simulée) | L    |

## Rubriques visibles par rôle

Les intitulés sont ceux de `refonte/integration` au 20 décembre 2026. La PR n° 6 raccourcit certains intitulés du menu sans changer les adresses : en cas de doute, se fier à l'adresse. Abréviations : Gér. Gérante, Dir. Direction, RH RH et support, RdB Responsable de bureau, SA Senior Associate, A Associate, IA Implementation Associate, Stg. Stagiaire. Fiche consultant et Actions de la semaine apparaissent pour toute personne reliée à une fiche consultant.

| Rubrique                     | Adresse                           | Gér. | Dir. | RH  | RdB | SA  | A   | IA  | Stg. |
| ---------------------------- | --------------------------------- | ---- | ---- | --- | --- | --- | --- | --- | ---- |
| Accueil                      | `/accueil`                        | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Tableau de bord              | `/tableau-de-bord`                | oui  | oui  | oui | oui | non | non | non | non  |
| Actions de la semaine        | `/actions`                        | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Présence et télétravail      | `/presence`                       | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Congés et absences           | `/conges`                         | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Priorités de livraison       | `/performance/livraison`          | oui  | oui  | non | oui | oui | non | non | non  |
| Fiche consultant             | `/performance/fiche`              | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Feux tricolores              | `/performance/feux-tricolores`    | oui  | oui  | oui | oui | non | non | non | non  |
| Contrôle qualité             | `/performance/controle-qualite`   | oui  | oui  | oui | non | non | non | non | non  |
| Évaluation de la performance | `/performance/evaluation`         | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Parcours mois par mois       | `/formation/parcours`             | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Toolkits                     | `/formation/toolkits`             | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Bibliothèque d'outils        | `/formation/outils`               | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Formations en ligne          | `/formation/catalogue`            | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Programmes externes          | `/formation/programmes`           | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Recrutement                  | `/talents/recrutement`            | oui  | oui  | oui | non | non | non | non | non  |
| Contrats                     | `/talents/contrats`               | oui  | oui  | oui | non | non | non | non | non  |
| Fins de contrat              | `/talents/fins-de-contrat`        | oui  | oui  | oui | non | non | non | non | non  |
| Renouvellements              | `/talents/renouvellements`        | oui  | oui  | non | non | non | non | non | non  |
| Documents                    | `/documents/attestations`         | oui  | oui  | oui | non | non | non | non | non  |
| Registre                     | `/documents/registre`             | oui  | oui  | oui | non | non | non | non | non  |
| Paie                         | `/documents/paie`                 | oui  | oui  | oui | non | non | non | non | non  |
| Accès et rôles               | `/administration/acces`           | oui  | oui  | non | non | non | non | non | non  |
| Validations                  | `/administration/validations`     | oui  | oui  | non | non | non | non | non | non  |
| Journal des actions          | `/administration/journal`         | oui  | non  | non | non | non | non | non | non  |
| Équipe                       | `/administration/equipe`          | oui  | oui  | oui | non | non | non | non | non  |
| Paramètres                   | `/administration/parametres`      | oui  | oui  | non | non | non | non | non | non  |
| Règlement intérieur          | `/references/reglement-interieur` | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Mode d'emploi                | `/references/mode-d-emploi`       | oui  | oui  | oui | oui | oui | oui | oui | oui  |
| Nombre de rubriques          |                                   | 29   | 28   | 23  | 16  | 14  | 13  | 13  | 13   |

Cette table est calculée à partir de `src/config/roles.js` et `src/config/navigation.js`. Elle fait apparaître trois écarts avec `docs/DROITS.md`, hérités du menu de l'ancienne page et à trancher avant la mise en ligne : RH et support n'a pas Renouvellements, Validations ni Paramètres dans son menu alors que la matrice lui donne l'écriture ou la lecture ; Responsable de bureau et Senior Associate n'ont ni Équipe ni Paramètres alors que la matrice leur donne la lecture ; pour Priorités de livraison, la matrice par rubrique donne au Senior Associate la lecture de l'équipe, la matrice par collection seulement celle de ses encadrés.

## Contrôles propres à chaque rôle

### Gérante

Accueil attendu : À traiter, Congés à valider, Présences, Priorités de livraison de l'équipe, Feux tricolores, Contrôle qualité, Évaluation de la performance, Fins de contrat, Accès et rôles, Validations, Paie. Adresse interdite pour C05 : aucune ; ouvrir `/rubrique-inexistante` à la place, qui doit ramener à l'accueil.

| Code | Contrôle                                                        | Résultat attendu                                                                                          | Type |
| ---- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---- |
| G01  | Inscrire chaque compte de recette depuis Accès et rôles         | Fiche créée ; ligne « inscription » au journal des accès ; ligne « rattachement » à sa première connexion | E    |
| G02  | Changer le rôle de Recette Stagiaire en Associate, puis revenir | Lignes « changement_role » ; nouveau menu de la personne à sa réouverture                                 | E    |
| G03  | Donner puis retirer la section Recrutement à Recette Associate  | Lignes « changement_sections » ; rubrique Recrutement visible puis masquée                                | E    |
| G04  | Désactiver Recette Désactivé                                    | À sa réouverture : écran « Accès non autorisé » ; ligne « desactivation »                                 | E    |
| G05  | Retirer le rôle Gérante de sa propre fiche                      | Refus de la base, message d'erreur, fiche inchangée                                                       | E    |
| G06  | Ouvrir le Journal des actions et le journal des accès           | Lignes des contrôles précédents, avec auteur et date                                                      | L    |
| G07  | Décider le congé d'une personne sans manager actif              | Décision enregistrée et visible par la personne                                                           | E    |
| G08  | Ouvrir le congé d'une personne qui a un manager actif           | Aucun bouton de décision (choix « manager direct seul » à confirmer)                                      | L    |
| G09  | Modifier la signature et le cachet                              | Enregistrés                                                                                               | E    |
| G10  | Cocher l'avertissement de simulation dans Paramètres            | Bandeau « Mode simulation » visible par la gérante seule ; décocher ensuite                               | E    |

### Direction

Accueil attendu : Feux tricolores, Contrôle qualité, Évaluation de la performance, Fins de contrat. Adresse interdite pour C05 : `/administration/journal`.

| Code | Contrôle                                              | Résultat attendu                                                           | Type |
| ---- | ----------------------------------------------------- | -------------------------------------------------------------------------- | ---- |
| D01  | Ouvrir Accès et rôles                                 | Fiches et demandes lisibles, aucun bouton d'inscription ni de modification | L    |
| D02  | Ouvrir le congé d'une personne qui a un manager actif | Aucun bouton de décision (même choix que G08)                              | L    |
| D03  | Décider un renouvellement de contrat de recette       | Décision enregistrée                                                       | E    |
| D04  | Modifier un contrat, une ligne du registre, une paie  | Enregistré                                                                 | E    |
| D05  | Ouvrir Signature et cachet                            | Lecture seule                                                              | L    |

### RH et support

Compte : Recette RH. Accueil attendu : À traiter, Fins de contrat, Paie. Adresse interdite pour C05 : `/administration/acces`.

| Code | Contrôle                                                                 | Résultat attendu                                                                            | Type |
| ---- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ---- |
| H01  | Créer et modifier un contrat, un document, une paie de recette           | Enregistrés                                                                                 | E    |
| H02  | Ouvrir Recrutement et Équipe                                             | Lecture et écriture                                                                         | E    |
| H03  | Requête de Claude sous l'identité du compte : fiches d'accès et demandes | Aucun document renvoyé, sauf sa propre fiche (choix « RH sans fiches d'accès » à confirmer) | L    |
| H04  | Ouvrir un congé                                                          | Lecture, aucun bouton de décision                                                           | L    |
| H05  | Vérifier l'absence de Renouvellements, Validations, Paramètres           | Conforme à la table ; écart avec DROITS.md à trancher                                       | L    |

### Responsable de bureau

Accueil attendu : Présences, Congés à valider, Priorités de livraison de l'équipe. Adresse interdite pour C05 : `/performance/controle-qualite`.

| Code | Contrôle                                                      | Résultat attendu                                                                            | Type |
| ---- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---- |
| B01  | Ouvrir Présence et télétravail                                | Planning de toute l'équipe (choix « présences de tous » à confirmer)                        | L    |
| B02  | Ouvrir Congés et absences                                     | Ses congés et ceux de ses encadrés seulement ; décision possible sur ses encadrés seulement | L    |
| B03  | Ouvrir Tableau de bord, Feux tricolores, Fiche consultant     | Données de l'équipe en lecture, aucun bouton de modification pour une autre personne        | L    |
| B04  | Ajouter une de ses actions de la semaine                      | Enregistrée                                                                                 | E    |
| B05  | Requête de Claude : écrire dans le suivi d'une autre personne | Refus de la base                                                                            | E    |

### Senior Associate

Compte : Recette Senior. Accueil attendu : Mes actions de la semaine, Mes congés, Mes livrables, Mon parcours de formation, Priorités de livraison de l'équipe, plus Congés à valider puisqu'il encadre Recette Associate. Adresse interdite pour C05 : `/tableau-de-bord`.

| Code | Contrôle                                             | Résultat attendu                                                                                      | Type |
| ---- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---- |
| S01  | Ouvrir Priorités de livraison                        | Priorités de ses encadrés en lecture, la sienne en écriture ; noter si l'écran annonce toute l'équipe | L    |
| S02  | Noter un livrable de Recette Associate dans sa fiche | Note enregistrée ; visible par Recette Associate à sa réouverture                                     | E    |
| S03  | Ouvrir la fiche d'une personne qu'il n'encadre pas   | Aucun bouton de note ; requête de Claude refusée par la base                                          | L    |

### Associate

Compte : Recette Associate (et un compte réel pour la recette rapide en production). Accueil attendu : Mes actions de la semaine, Mes congés, Mes livrables, Mon parcours de formation, plus Congés à valider s'il encadre quelqu'un. Adresse interdite pour C05 : `/talents/contrats`.

| Code | Contrôle                                                                          | Résultat attendu                                                                              | Type |
| ---- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---- |
| A01  | Ouvrir Présence, Congés, listes déroulantes de personnes                          | Lui-même, son manager et ses encadrés seulement                                               | L    |
| A02  | Déposer une demande de congé                                                      | Visible chez Recette Senior sans recharger la page (compteur Congés et bloc Congés à valider) | E    |
| A03  | Chercher un bouton de décision sur son propre congé                               | Absent                                                                                        | L    |
| A04  | Décider le congé déposé par Recette Junior                                        | Décision enregistrée, visible chez Recette Junior                                             | E    |
| A05  | Lire sa fiche consultant après S02                                                | Note de Recette Senior visible                                                                | L    |
| A06  | Remplir sa propre évaluation                                                      | Enregistrée ; l'évaluation d'un collègue n'apparaît pas                                       | E    |
| A07  | Requête de Claude sous son identité : contrats, paie, registre, journal des accès | Aucun document renvoyé                                                                        | L    |

### Implementation Associate

Compte : Recette Junior. Accueil attendu : Mes actions de la semaine, Mes congés, Mes livrables, Mon parcours de formation. Adresse interdite pour C05 : `/documents/paie`.

| Code | Contrôle                                               | Résultat attendu                                                    | Type |
| ---- | ------------------------------------------------------ | ------------------------------------------------------------------- | ---- |
| I01  | Déposer une demande de congé                           | Visible chez Recette Associate ; décision (A04) visible ici ensuite | E    |
| I02  | Ouvrir Présence et Congés                              | Lui-même et son manager seulement                                   | L    |
| I03  | Lire sa fiche consultant après une note de son manager | Note visible                                                        | L    |

### Stagiaire

Compte : Recette Stagiaire. Accueil attendu : Mes actions de la semaine, Mes congés, Mes livrables, Mon parcours de formation. Adresse interdite pour C05 : `/administration/equipe`.

| Code | Contrôle                                   | Résultat attendu                                       | Type |
| ---- | ------------------------------------------ | ------------------------------------------------------ | ---- |
| T01  | Marquer un module de formation comme suivi | Progression enregistrée, toujours là à la réouverture  | E    |
| T02  | Ouvrir Présence, Congés, Évaluation        | Ses propres données et celles de son manager seulement | L    |

## Contrôles transverses

| Code | Contrôle                                                                 | Résultat attendu                                                                                      | Type |
| ---- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ---- |
| X01  | Saisir l'adresse non inscrite                                            | Même message que pour une adresse inscrite ; aucun code reçu ; aucun compte créé (vérifié par Claude) | L    |
| X02  | Ouvrir deux sessions en même temps (Recette Associate et Recette Senior) | Une modification faite d'un côté apparaît de l'autre sans recharger                                   | E    |
| X03  | Requêtes de Claude sous l'identité de chaque compte de recette           | Nombre de documents lus conforme à la matrice par collection de DROITS.md                             | L    |
| X04  | Conseiller de sécurité Supabase sur la base de test                      | Aucune alerte nouvelle sur les schémas `academie` et `academie_prive`                                 | L    |
| X05  | Ouvrir une ancienne adresse en `#conges`                                 | Conversion en `/conges`, rubrique affichée                                                            | L    |
| X06  | Code reçu sur une adresse Gmail et une adresse Outlook                   | Courriel en boîte de réception, expéditeur de l'Académie                                              | E    |

## Décision

Un écart est bloquant quand il touche la connexion (C01, X01), les droits (C05, B05, S03, A07, H03, X03), une perte de données ou une page blanche : la mise en ligne attend sa correction. Un écart d'intitulé, d'alignement ou de couleur n'est pas bloquant si vous l'acceptez : il est corrigé après la mise en ligne.

## Recette rapide en production

Juste après la publication, quatre personnes ouvrent l'Académie en production avec leur compte réel : la gérante, la direction, la responsable de bureau et un Associate. Chacune fait C01, C03, C04, C06 et C08, sans rien écrire d'autre que sa connexion. La gérante vérifie ensuite G06 (lignes « connexion » des quatre comptes dans le journal des accès). Claude vérifie de son côté le contrôle automatique du flux de publication (page servie, `AUDIT.md` absent, adresse `/conges` ouverte directement) et le nombre de documents lus sous l'identité de ces quatre comptes. Un seul écart bloquant entraîne le retour arrière décrit dans [3-migrations.md](3-migrations.md).
