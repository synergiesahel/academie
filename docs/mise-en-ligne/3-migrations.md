# Migrations de la base, sauvegarde et retour arrière

## État de la base relevé le 20 décembre 2026

Relevé fait en lecture seule à 00 h 55 UTC sur le projet Supabase `rvsqkczcpqhodvyakppq`, qui héberge aussi le C-VIT :

- la table `academie.docs` porte toujours ses 13 politiques d'origine et le schéma `academie_prive` n'existe pas : aucune des migrations de la refonte n'est appliquée ;
- le schéma `academie` contient les 9 fonctions relevées le 19 décembre (`a_section`, `cid_de_uid`, `est_admin`, `est_gerante`, `est_manager_de`, `mon_cid`, `rattacher`, `role_courant`, `touch`) ;
- la table compte 225 documents, dont 14 fiches d'accès actives (11 Associate, 1 Direction, 1 Gérante, 1 Responsable de bureau) ;
- le dernier document a été modifié le 19 décembre 2026 à 21 h 04 UTC, après la sauvegarde du 19 décembre : une nouvelle sauvegarde est donc nécessaire juste avant les migrations ;
- la dernière migration enregistrée sur le projet est `20261220003812 durcissement_droits_cvit`, propre au C-VIT ; aucune de ses instructions ne mentionne le schéma `academie`.

## Ordre d'application

Les six fichiers sont dans `supabase/migrations/`. Chacun s'applique en une transaction, dans cet ordre :

| Ordre | Fichier                                   | Effet                                                                                                                                             |
| ----- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `20261219140000_droits_fonctions.sql`     | Crée le schéma `academie_prive` et les fonctions de droits ; aucun effet sur les lectures tant que l'étape 3 n'est pas faite                      |
| 2     | `20261219140100_droits_journal.sql`       | Crée `academie.journal_acces`, les déclencheurs sur les fiches d'accès, la garde « au moins une gérante active » et la nouvelle `rattacher()`     |
| 3     | `20261219140200_droits_politiques.sql`    | Remplace les 13 politiques par 4, retire tout droit au rôle `anon`, supprime 7 anciennes fonctions de `academie`                                  |
| 4     | `20261220010000_notes_manager.sql`        | Étend la lecture et l'écriture à la collection `notes` (PR n° 8, fusionnée le 20 décembre 2026) et y copie les notes déjà rangées dans les suivis |
| 5     | `20261220160000_signature_validation.sql` | Signature de la gérante, délégation et journal des signatures                                                                                     |
| 6     | `20261224090000_controles_metier.sql`     | Contrôles sur les évaluations, la paie, les congés décidés et les journaux (voir `docs/DROITS.md`, « Contrôles métier ») ; aucun document modifié |

Commande pour chaque fichier, avec l'adresse de connexion Postgres du projet :

```sh
psql "$URL_BASE" -v ON_ERROR_STOP=1 -1 -f supabase/migrations/20261219140000_droits_fonctions.sql
```

Avec le connecteur Supabase, chaque fichier passe par un appel `apply_migration` qui porte le nom du fichier sans son horodatage ; le projet enregistre alors la date du jour comme version.

Les migrations passent avant la publication de la nouvelle page. La page du 9 décembre reste utilisable entre les deux : elle n'appelle que `rattacher()`, dont la signature et le résultat (le rôle) ne changent pas, et lit des données désormais filtrées (voir `docs/DROITS.md`, « Effets sur l'interface actuelle »). L'ordre inverse exposerait la nouvelle page à des écritures dans la collection `notes` que les anciennes politiques ne prévoient pas.

## Répétition faite le 20 décembre 2026

Sur un Postgres 16 local, à partir du schéma relevé le 19 décembre et des 225 documents de la sauvegarde (copie hors du dépôt), les quatre fichiers ont été appliqués dans l'ordre, chacun en une transaction, sans erreur. Résultat après chaque étape :

| Étape                     | Documents | Politiques | `academie_prive` | Documents `notes` | Fonctions de `academie` |
| ------------------------- | --------- | ---------- | ---------------- | ----------------- | ----------------------- |
| départ                    | 225       | 13         | absent           | 0                 | 9                       |
| après 1 et 2              | 225       | 13         | présent          | 0                 | 9                       |
| après 3                   | 225       | 4          | présent          | 0                 | 2                       |
| après 4                   | 225       | 4          | présent          | 0                 | 2                       |
| retour arrière des notes  | 225       | 4          | présent          | 0                 | 2                       |
| retour arrière des droits | 225       | 13         | absent           | 0                 | 9                       |

Aucune note n'est copiée sur cette copie, car la collection `suivi` n'y contient aucun document. Le banc `supabase/tests/lancer.sh` (données fictives, huit rôles) est aussi passé sans écart sur `refonte/integration` le 20 décembre 2026, retours arrière compris.

## Sauvegarde juste avant

Le jour de la mise en ligne, immédiatement avant l'étape 1, Claude refait la sauvegarde du 19 décembre avec la même méthode, dans le dossier partagé du projet Duet (`academie/backup/<date>/`), hors du dépôt public :

1. export de `academie.docs` en quatre lots, avec contrôle MD5 calculé dans Postgres puis sur le fichier écrit ;
2. production de `restauration.sql` par `backup/2026-12-19/outils/restaurer.py` ;
3. relevé du schéma (politiques, fonctions, droits) et comparaison avec `backup/2026-12-19/base/schema-academie.sql` : aucune différence attendue ;
4. liste des comptes de connexion rattachés à l'Académie.

Si un document change entre la sauvegarde et l'étape 1, la sauvegarde est refaite.

Le script `scripts/sauvegarde.sh` fait une sauvegarde chiffrée, la restaure dans un Postgres jetable et compare le contenu avant de la garder ; il refuse d'écrire dans ce dépôt public. À lancer chaque semaine et avant chaque migration.

La base de recette se prépare sur un projet Supabase distinct avec `scripts/base-recette.sh` (schéma, migrations, données fictives).

## Contrôles après application

| Contrôle                                                                                                                    | Résultat attendu                                             |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Politiques sur `academie.docs`                                                                                              | 4 : droits lecture, création, modification, suppression      |
| Droit de lecture du rôle `anon` sur `academie.docs`                                                                         | aucun                                                        |
| Fonctions du schéma `academie`                                                                                              | `rattacher`, `touch`                                         |
| Nombre de documents                                                                                                         | identique à la sauvegarde, plus les documents `notes` copiés |
| Documents lus sous l'identité des comptes Gérante, Direction, Responsable de bureau et d'un Associate (transaction annulée) | conformes à la matrice par collection de `docs/DROITS.md`    |
| Conseiller de sécurité Supabase                                                                                             | aucune alerte nouvelle sur `academie` et `academie_prive`    |
| Première connexion après publication                                                                                        | ligne « connexion » dans `academie.journal_acces`            |

## Retour arrière de la base

Dans l'ordre inverse, chacun en une transaction :

```sh
psql "$URL_BASE" -v ON_ERROR_STOP=1 -1 -f supabase/retour_arriere/20261224_controles.sql
psql "$URL_BASE" -v ON_ERROR_STOP=1 -1 -f supabase/retour_arriere/20261220_signature.sql
psql "$URL_BASE" -v ON_ERROR_STOP=1 -1 -f supabase/retour_arriere/20261220_notes_manager.sql
psql "$URL_BASE" -v ON_ERROR_STOP=1 -1 -f supabase/retour_arriere/20261219_droits.sql
```

Les deux premiers retirent les contrôles métier et la signature. Le troisième rétablit les fonctions de droits du 19 décembre et retire `coach_de` ; les documents `notes` restent, lisibles par l'administration seulement. Le dernier rétablit les 13 politiques, les 9 fonctions et l'ancienne `rattacher()`, supprime le schéma `academie_prive`, et garde la table `journal_acces` et ses lignes, sans déclencheur. Aucun ne supprime de document.

Si des données ont été abîmées, `restauration.sql` de la sauvegarde du jour remet chaque document sauvegardé dans son état, sans supprimer les documents créés après.

Le retour arrière se décide sans attendre dans trois cas : une personne inscrite ne peut plus se connecter, la page reste blanche pour un rôle, ou une personne lit des données qui ne la concernent pas. La page se remet en même temps par l'action `ancienne-page` du flux Production ([2-publication.md](2-publication.md)).
