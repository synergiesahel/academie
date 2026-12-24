# Droits d'accès de l'Académie

Ce document fixe ce que chaque rôle peut faire dans l'Académie et la façon dont la base Supabase l'applique. Les règles sont écrites dans les politiques RLS de la table `academie.docs` (migrations `supabase/migrations/20261219140000` à `20261219140200`, complétées par `20261220010000` pour les notes du manager et `20261220160000` pour la signature) : une rubrique masquée dans le menu ne suffit plus, l'API refuse elle-même les données qui ne concernent pas la personne connectée.

## Principes

Le rôle d'une personne se lit dans sa fiche d'accès (collection `acces`), retrouvée par l'identifiant du compte connecté. L'adresse électronique ne sert qu'à la première connexion, avant que `rattacher()` relie la fiche au compte. Une fiche désactivée (`actif` à `false`) ne donne plus aucun droit : la personne ne lit plus que sa propre demande de connexion.

Le manager direct est la personne désignée comme `coach` dans la fiche équipe (collection `team`). Toute personne qui encadre lit, en plus de ses propres données, les actions, congés, présences, progression, priorités de livraison et évaluations de ses encadrés, et valide leurs congés, quel que soit son rôle.

Les fonctions qui calculent ces droits sont dans le schéma `academie_prive`. L'API REST ne publie pas ce schéma : ces fonctions ne sont plus appelables par `/rest/v1/rpc`, à la différence des sept fonctions qu'elles remplacent dans le schéma `academie`. La seule fonction encore appelable est `academie.rattacher()`, utilisée à l'ouverture de session.

## Rôles

| Rôle                     | Fiches d'accès au 19 décembre 2026 | Vue par défaut sur l'équipe                                                                              |
| ------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Gérante                  | 1                                  | toute l'Académie, seule à gérer les accès                                                                |
| Direction                | 1                                  | toute l'Académie, sans la gestion des accès                                                              |
| Responsable de bureau    | 1                                  | tableau de bord, actions, fiches, feux tricolores, priorités de livraison, présences                     |
| RH et support            | 0                                  | contrats, paie, documents, équipe, recrutement, plus tableau de bord, actions, fiches et feux tricolores |
| Senior Associate         | 0                                  | priorités de livraison                                                                                   |
| Associate                | 11                                 | ses propres données                                                                                      |
| Implementation Associate | 0                                  | ses propres données                                                                                      |
| Stagiaire                | 0                                  | ses propres données                                                                                      |

Les vues par défaut reprennent la liste `ROLE_VIEWS` de l'interface actuelle.

## Sections supplémentaires

La gérante peut attribuer six sections à une personne, en plus de son rôle. Chaque section ouvre la lecture des données de toute l'équipe pour la rubrique concernée.

| Section                | Code          | Données ouvertes                                                               |
| ---------------------- | ------------- | ------------------------------------------------------------------------------ |
| Recrutement            | `recrutement` | candidatures et postes (`recrut`, `postes`), en lecture et en écriture         |
| Tableau de bord        | `tableau`     | fiches équipe, actions, priorités de livraison, progression, suivis personnels |
| Actions de l'équipe    | `actions`     | fiches équipe, actions, suivis personnels                                      |
| Fiches de l'équipe     | `fiche`       | fiches équipe, progression, suivis personnels                                  |
| Feux tricolores        | `feux`        | fiches équipe, progression, suivis personnels                                  |
| Priorités de livraison | `livraison`   | fiches équipe, priorités de livraison, suivis personnels                       |

Aucune section n'ouvre les contrats (`rh`), la paie, le registre, la signature, ni les congés des personnes que l'on n'encadre pas. La signature s'ouvre par une délégation de la gérante (voir « Signature des documents »).

## Matrice par rubrique

Droits : aucun, lecture, écriture, validation. « Soi » signifie les données de la personne connectée. Les droits liés à l'encadrement (voir Principes) s'ajoutent à chaque colonne.

| Rubrique                                   | Gérante                                         | Direction                | RH et support            | Responsable de bureau        | Senior Associate             | Associate, Implementation Associate, Stagiaire |
| ------------------------------------------ | ----------------------------------------------- | ------------------------ | ------------------------ | ---------------------------- | ---------------------------- | ---------------------------------------------- |
| Tableau de bord                            | lecture                                         | lecture                  | lecture                  | lecture                      | aucun                        | aucun                                          |
| Actions de la semaine                      | écriture                                        | écriture                 | écriture                 | lecture équipe, écriture soi | écriture soi                 | écriture soi                                   |
| Présence et télétravail                    | écriture                                        | écriture                 | écriture                 | lecture équipe, écriture soi | écriture soi                 | écriture soi                                   |
| Congés et absences                         | écriture, validation des personnes sans manager | écriture, lecture        | écriture, lecture        | demande soi                  | demande soi                  | demande soi                                    |
| Priorités de livraison                     | écriture                                        | écriture                 | écriture                 | lecture équipe, écriture soi | lecture équipe, écriture soi | écriture soi                                   |
| Fiche consultant                           | écriture                                        | écriture                 | écriture                 | lecture équipe               | lecture soi                  | lecture soi                                    |
| Feux tricolores                            | lecture                                         | lecture                  | lecture                  | lecture                      | aucun                        | aucun                                          |
| Contrôle qualité                           | lecture                                         | lecture                  | lecture                  | aucun                        | aucun                        | aucun                                          |
| Évaluation de la performance               | écriture                                        | écriture                 | écriture                 | écriture soi                 | écriture soi                 | écriture soi                                   |
| Formation (5 rubriques)                    | lecture, progression soi                        | lecture, progression soi | lecture, progression soi | lecture, progression soi     | lecture, progression soi     | lecture, progression soi                       |
| Recrutement                                | écriture                                        | écriture                 | écriture                 | aucun                        | aucun                        | aucun                                          |
| Contrats, fins de contrat, renouvellements | écriture                                        | écriture                 | écriture                 | aucun                        | aucun                        | aucun                                          |
| Documents, registre, paie                  | écriture                                        | écriture                 | écriture                 | aucun                        | aucun                        | aucun                                          |
| Signature : valider les documents          | validation                                      | aucun                    | aucun                    | aucun                        | aucun                        | aucun                                          |
| Signature : image et délégation            | écriture                                        | lecture des délégations  | aucun                    | aucun                        | aucun                        | aucun                                          |
| Accès et rôles                             | écriture                                        | lecture                  | aucun                    | aucun                        | aucun                        | aucun                                          |
| Validations                                | lecture                                         | lecture                  | lecture                  | soi                          | soi                          | soi                                            |
| Journal des actions et journal des accès   | lecture                                         | aucun                    | aucun                    | aucun                        | aucun                        | aucun                                          |
| Équipe                                     | écriture                                        | écriture                 | écriture                 | lecture                      | lecture                      | lecture soi, manager et encadrés               |
| Paramètres                                 | écriture                                        | écriture                 | écriture                 | lecture                      | lecture                      | lecture                                        |
| Règlement intérieur, mode d'emploi         | lecture                                         | lecture                  | lecture                  | lecture                      | lecture                      | lecture                                        |

L'évaluation de la performance est aussi écrite par la personne désignée comme `reviewer` de l'évaluation. Le libellé « Contrat de prestation de services » reste proposé à côté du CDD et du CDI : il figure dans la liste `CTYPES` de l'interface, que ces migrations ne modifient pas, et aucune règle de la base ne limite les types de contrat.

## Matrice par collection

C'est la traduction exacte de `academie_prive.lire_doc`, `ecrire_doc` et `supprimer_doc` : ces fonctions traitent les collections `secure`, `delegation` et `edites` et renvoient toutes les autres à `peut_lire`, `peut_ecrire` et `peut_supprimer`. « Admin » désigne Gérante, Direction et RH et support ; « dirigeants » désigne Gérante et Direction ; « encadrant » désigne le manager direct de la personne concernée.

| Collection                          | Contenu                                                      | Lecture                                                                                         | Création et modification                                                        | Suppression                      |
| ----------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------- |
| `acces`                             | fiches d'accès : rôle, sections, état                        | dirigeants ; chacun sa fiche                                                                    | gérante                                                                         | gérante                          |
| `annuaire`                          | correspondance compte, consultant, rôle                      | toute personne qui a un rôle                                                                    | gérante, et la base elle-même                                                   | gérante                          |
| `demandes`                          | demandes de connexion                                        | dirigeants ; chacun la sienne                                                                   | chacun la sienne                                                                | gérante                          |
| `settings`                          | paramètres, identité de l'employeur                          | toute personne qui a un rôle                                                                    | admin                                                                           | admin                            |
| `team`                              | fiches équipe, adresses, manager                             | soi, son manager, ses encadrés, admin, sections tableau, actions, fiche, feux, livraison        | admin                                                                           | admin                            |
| `actions`                           | actions partagées                                            | soi, encadrant, dirigeants, sections actions et tableau                                         | admin                                                                           | admin                            |
| `livraison`                         | priorités de livraison                                       | soi, encadrant, dirigeants, sections livraison et tableau                                       | admin                                                                           | admin                            |
| `progress`                          | progression de formation                                     | soi, encadrant, admin, sections fiche, feux et tableau                                          | admin                                                                           | admin                            |
| `presence`                          | planning de présence                                         | soi, encadrant, admin, Responsable de bureau                                                    | admin                                                                           | admin                            |
| `suivi`                             | espace personnel : actions, présence, livraison, progression | soi, encadrant, admin, sections tableau, actions, fiche, feux et livraison                      | soi, admin                                                                      | admin                            |
| `notes`                             | notes du manager sur la progression d'un encadré             | l'encadré (notes de son manager actuel), ce manager, admin, sections fiche, feux et tableau     | le manager direct, dans son propre document                                     | admin                            |
| `leaves`                            | congés saisis par l'administration                           | soi, encadrant, admin                                                                           | admin                                                                           | admin                            |
| `leavedecisions`                    | décisions sur ces congés                                     | soi, encadrant, admin                                                                           | encadrant ; gérante si la personne n'a pas de manager actif                     | admin                            |
| `perso`                             | demandes de congé déposées par chacun                        | soi, encadrant, admin                                                                           | soi                                                                             | admin                            |
| `avis`                              | décisions sur ces demandes                                   | soi, encadrant, admin                                                                           | encadrant ; gérante si la personne n'a pas de manager actif                     | admin                            |
| `evaluations`, `unaun`              | évaluations et entretiens individuels                        | admin, la personne évaluée, son reviewer                                                        | admin, la personne évaluée, son reviewer                                        | admin                            |
| `validations`                       | historique des validations de chacun                         | soi, admin                                                                                      | soi                                                                             | personne                         |
| `journal`                           | journal des actions sensibles de chacun                      | soi, gérante                                                                                    | soi                                                                             | personne                         |
| `rh`, `paie`, `registre`, `verrous` | contrats, paie, documents numérotés                          | admin                                                                                           | admin                                                                           | admin                            |
| `secure`                            | image de la signature de la gérante                          | gérante ; personne déléguée en cours si la délégation permet l'image                            | gérante, image PNG de 300 Ko au plus                                            | gérante                          |
| `delegation`                        | délégations de signature                                     | dirigeants ; la personne déléguée                                                               | gérante (création, puis révocation seulement)                                   | personne                         |
| `edites`                            | documents numérotés et leur validation                       | admin ; personne déléguée en cours : documents en attente et ceux qu'elle a validés ou renvoyés | admin (soumission) ; gérante et personne déléguée en cours (validation, renvoi) | admin, jamais un document validé |
| `recrut`, `postes`                  | recrutement                                                  | admin, section recrutement                                                                      | admin, section recrutement                                                      | admin                            |
| toute autre collection              |                                                              | admin                                                                                           | admin                                                                           | admin                            |

Personne ne valide son propre congé, sauf la gérante quand elle n'a pas de manager actif.

Dans la matrice par rubrique, la personne à qui la gérante a délégué sa signature valide aussi les documents tant que la délégation est en cours, quel que soit son rôle.

## Signature des documents

Tous les documents produits par l'Académie (attestations, certificats, contrats, avenants, lettres, bulletins de paie, états d'honoraires) sont soumis à la signature de la gérante. Migration `supabase/migrations/20261220160000_signature_validation.sql`, rubrique Documents et paie, Signature.

- La gérante importe elle-même l'image de sa signature (`secure/signature`). L'interface la réduit à 600 pixels de large et rend son fond clair transparent ; la base n'accepte qu'une image PNG de 300 Ko au plus. Elle n'est lisible que par la gérante, et par la personne déléguée si la délégation le permet.
- Un document numéroté entre dans la collection `edites`, en attente. Seule l'administration (Gérante, Direction, RH et support) le soumet. La base refuse un document sans bloc signature, ou qui contient déjà l'image de la signature, même écrite autrement. L'interface ne propose le téléchargement qu'une fois le document validé ; l'administration lit toutefois par l'API le document en attente, qui ne porte alors aucune signature.
- La gérante, ou la personne déléguée, valide ou renvoie le document avec un motif (mise à jour simple : la base refuse cette opération en insertion avec reprise, l'« upsert », pour une personne déléguée). À la validation, le bloc signature du document est remplacé par celui de la personne qui valide : nom et fonction de la gérante, avec l'image si elle l'a importée ; ou « Pour la gérante et par délégation », nom et fonction de la personne déléguée, avec l'image seulement si la délégation le permet. La base inscrit elle-même dans le document qui a validé, quand, et si c'était par délégation ; ces données ne viennent pas de l'interface. Elle vérifie aussi qu'en dehors des blocs signature le document est identique à celui qui a été soumis (titre compris) et qu'aucun repère de signature ne traîne hors d'un bloc. Pour une validation par délégation, chaque bloc doit être exactement celui que produit l'interface : mention, nom et fonction de la personne déléguée, avec ou sans l'image selon la délégation. Pour la gérante, un bloc ne contient que du texte, quelques balises de mise en forme et l'image.
- Un document validé ne se modifie plus et ne se supprime plus. Un document renvoyé peut être corrigé et soumis de nouveau par l'administration, sous le même numéro et pour la même personne. Un numéro déjà soumis ne resert jamais, même après la suppression du document en attente.
- La gérante délègue sa signature à une personne nommée, qui a un accès actif et s'est déjà connectée, avec une date de fin (et une date de début, aujourd'hui par défaut). Une seule délégation peut être en cours ou prévue à la fois. Une délégation ne se modifie pas et ne s'efface pas : la gérante y met fin, et en crée une autre si besoin. La base relève elle-même le nom de la personne déléguée dans sa fiche d'accès. Les dates s'entendent à l'heure de N'Djamena, date de fin incluse.
- La table `academie.journal_signatures` garde une ligne par événement : image importée, remplacée ou retirée, délégation accordée ou terminée, document soumis, validé, renvoyé ou supprimé, avec le compte qui agit et la date. Seule la gérante la lit, dans la rubrique Signature ; aucun compte n'y écrit par l'API.

Le chemin d'un document (`collection/identifiant`) ne change jamais par l'API, quelle que soit la collection : un changement de chemin permettait de sortir un document d'une collection protégée, par exemple un document validé ou un journal personnel.

Un document validé contient l'image de la signature quand elle a été apposée : l'administration, qui télécharge et transmet les documents, la lit donc dans ces documents et pourrait la recopier ailleurs. La base empêche seulement qu'elle soit apposée hors d'une validation, même écrite autrement dans un document soumis. La personne déléguée ne relit un document qu'elle a validé avec l'image que tant que sa délégation permet l'image.

Retour arrière : `supabase/retour_arriere/20261220_signature.sql` remet les politiques sur `peut_lire`, `peut_ecrire` et `peut_supprimer` et retire le déclencheur et les fonctions de la signature ; les documents restent en place, lisibles et modifiables par l'administration, et le journal des signatures est conservé.

## Contrôles métier

Les politiques disent qui écrit dans une collection. Le déclencheur `academie_metier` (migration `supabase/migrations/20261224090000_controles_metier.sql`) dit ce que chacun peut y changer. Un refus s'affiche tel quel dans l'interface.

| Collection               | Règle                                                                                                                                                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `evaluations`            | l'administration ouvre la fiche ; la personne évaluée remplit le recto et la remet ; le reviewer remplit le verso et confirme le 1x1 ; le comité est inscrit par l'administration, jamais pour son propre cas ; une fiche close ne change plus         |
| `unaun`                  | tenu par le reviewer, le manager ou l'administration, pas par la personne concernée ; un 1x1 inscrit ne change plus                                                                                                                                    |
| `paie`                   | la base inscrit qui prépare et qui valide ; hors gérante, une personne ne valide ni ce qu'elle a préparé, ni un montant qu'elle vient de changer, ni son propre bulletin ; un bulletin numéroté ne change plus sous sa référence et ne se supprime pas |
| `perso`                  | une demande de congé qui a reçu une décision ne change plus                                                                                                                                                                                            |
| `journal`, `validations` | ajout seulement ; heure et auteur donnés par la base                                                                                                                                                                                                   |
| `team`                   | personne, sauf la gérante, ne change son propre manager ni son propre grade                                                                                                                                                                            |

La clé de service et les restaurations ne sont pas contrôlées. Retour arrière : `supabase/retour_arriere/20261224_controles.sql`. Scénarios M01 à M36 du banc.

## Notes du manager sur la progression

Un manager qui n'est ni Gérante, ni Direction, ni RH et support note de 1 à 4 les livrables de formation des personnes qu'il encadre. Ces notes sont rangées dans la collection `notes`, un document par personne encadrée et par manager, au chemin `notes/<code de l'encadré>_<code du manager>` (migration `supabase/migrations/20261220010000_notes_manager.sql`). Les administrateurs continuent d'écrire directement dans la progression (`progress`).

- La personne encadrée lit les notes de son manager actuel, et seulement celles-là. Elle ne lit pas celles d'un ancien manager, ni les notes données aux autres encadrés, ni le suivi personnel de son manager.
- Le manager lit et modifie ses notes tant qu'il encadre la personne. S'il n'est plus désigné comme `coach` dans la fiche équipe, il ne les lit plus.
- Personne d'autre n'écrit dans ce document, ni au nom du manager : un autre compte, l'encadré compris, ne peut ni créer ni modifier `notes/<encadré>_<manager>`.
- L'administration (Gérante, Direction, RH et support) et les personnes qui ont la section fiche, feux ou tableau lisent ces notes, comme la progression.

La migration reprend les notes déjà rangées dans le suivi d'un manager, pour les personnes qu'il encadre encore, sans les effacer du suivi. Aucune note n'était enregistrée au 19 décembre 2026. Le retour arrière `supabase/retour_arriere/20261220_notes_manager.sql` rétablit les fonctions de droits du 19 décembre ; les documents `notes` restent alors lisibles par l'administration seulement. Le retour arrière complet (`20261219_droits.sql`) rendrait ces documents lisibles par toute personne inscrite, comme toutes les données avant le 19 décembre.

## Inscriptions, rôles et journal des accès

Seule la gérante inscrit une personne, change un rôle ou une section, désactive ou supprime un accès : la collection `acces` n'accepte aucune écriture d'un autre compte, y compris de la Direction sur sa propre fiche. Un déclencheur refuse toute modification qui laisserait la base sans gérante active.

La table `academie.journal_acces` garde une ligne par événement, avec le compte qui agit, son adresse, la date, la fiche concernée et les valeurs avant et après :

| Événement                                                                                           | Origine                                                                  |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `connexion`                                                                                         | ouverture de l'Académie par un compte inscrit (appel de `rattacher()`)   |
| `connexion_refusee`                                                                                 | ouverture par un compte connecté mais non inscrit ou désactivé           |
| `rattachement`                                                                                      | première connexion d'une personne inscrite, qui relie la fiche au compte |
| `inscription`, `suppression`                                                                        | création ou suppression d'une fiche d'accès                              |
| `changement_role`, `changement_sections`, `changement_cid`, `changement_email`, `changement_compte` | modification d'une fiche d'accès                                         |
| `desactivation`, `reactivation`                                                                     | changement de l'état d'une fiche                                         |

Seule la gérante lit ce journal. Aucun compte ne peut y écrire, le modifier ou l'effacer par l'API : les lignes viennent des déclencheurs et de `rattacher()`.

L'annuaire `annuaire/main` est recalculé par la base à chaque changement d'une fiche d'accès, avec le rôle, l'état et les sections de chaque compte relié. Il reste cohérent même si l'interface n'appelle pas `syncAnnu`.

## Sécurité de la connexion

Depuis le 24 décembre 2026, chacun se connecte avec son adresse et un mot de passe qu'il choisit ; aucun courriel n'est envoyé. La fonction Edge `academie-mot-de-passe` permet de changer le sien, et à la gérante de réinitialiser celui des autres. La direction peut désigner d'autres comptes : la clé `academie_reinitialise` vaut `true` dans leur `app_metadata`, que l'API ne laisse pas modifier. À la première connexion, un mot de passe commun donné par la direction permet à chaque personne inscrite, sauf la gérante, de choisir le sien ; son empreinte et sa date de fin sont dans `academie.premiere_connexion`, lisible avec la seule clé de service. Une réinitialisation donne un mot de passe provisoire affiché une seule fois, ferme les sessions de la personne et ajoute une ligne `reinitialisation_mdp` au journal des accès. Les comptes sont communs avec le C-VIT : le mot de passe est donc le même. Les droits de table ont été réduits : le rôle `anon` n'a plus aucun droit sur `academie.docs` ni sur `rattacher()`, et `authenticated` perd `TRUNCATE`, `TRIGGER` et `REFERENCES`.

## Effets sur l'interface actuelle

L'interface n'est pas modifiée par cette étape (T3). Elle continue de lire tout ce que la base lui donne, qui est désormais filtré. Les écarts suivants seront traités par l'affichage selon le profil (T4) :

- Un Associate, un Implementation Associate ou un Stagiaire ne voit plus dans le planning de présence, la liste des congés et les listes déroulantes que lui-même, son manager et ses encadrés.
- La Direction et RH et support voient encore le bouton de décision sur les congés ; la base n'accepte la décision que du manager direct, et l'interface affiche alors son message existant « Refusé : validation réservée au manager direct ».
- RH et support ne lit plus les fiches d'accès ni les demandes de connexion ; la page Accès et rôles, que son menu n'affiche pas, resterait vide.
- Les notes qu'un manager donne sur la progression de ses encadrés étaient rangées dans son propre suivi, que l'encadré ne lit pas. Elles ont désormais leur collection `notes` (voir la section suivante).
- La Responsable de bureau et le Senior Associate n'écrivent plus dans le suivi ni dans les avis des autres personnes, ce que les anciennes politiques leur permettaient pour toute l'équipe.

## Tests

`supabase/tests/lancer.sh` crée un Postgres jetable qui reproduit les rôles et les fonctions `auth.uid()` et `auth.jwt()` de Supabase, charge le schéma relevé en production le 19 décembre 2026 avec des données fictives, puis exécute la matrice avant et après les migrations, des scénarios de journalisation, et le retour arrière. Le script s'arrête en erreur au moindre écart avec les droits attendus, écrits dans `supabase/tests/outils.sql`.

Les cibles L21, L30 à L33, E12 et E24 à E38 et les scénarios P01 à P27 contrôlent la signature (données de `supabase/tests/donnees_signature.sql`), et `tests/signature.test.js` les blocs signature et la délégation côté interface. Les cibles L25 à L29 et E21 à E23 et les scénarios S18 à S23 contrôlent les notes du manager ; `tests/notes-manager.test.js` vérifie, pour chacun des huit rôles, les documents `notes` lus et la note retenue dans la progression. Les personas couvrent les huit rôles, un Associate qui a la section Recrutement, un Associate qui a les sections Fiches et Priorités de livraison et ne s'est jamais connecté, un compte désactivé et un compte du C-VIT sans fiche d'accès.

## Retour arrière

`supabase/retour_arriere/20261219_droits.sql` rétablit en une commande les 13 politiques, les fonctions et la version de `rattacher()` relevées le 19 décembre 2026. Il conserve la table `journal_acces` et ses lignes, sans déclencheur ni lecture par l'API.

```
psql "$URL_BASE" -v ON_ERROR_STOP=1 -1 -f supabase/retour_arriere/20261219_droits.sql
```
