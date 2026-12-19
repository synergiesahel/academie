# Sauvegarde du 19 décembre 2026

Sauvegarde faite avant la refonte, sans aucune modification de la base ni de l'hébergement. Le dépôt `synergiesahel/academie` est public : les données du personnel n'y figurent pas.

## Contenu de ce dossier

| Élément | Fichier | Contrôle |
|---|---|---|
| Version en ligne (commit `0a61b91`, dernier déploiement GitHub Pages du 9 décembre 2026 à 13 h 22 UTC) | `version-en-ligne/academie-0a61b91.zip` | SHA-256 `113e7c42e4a39eaad5d8caf29aed3f5240dd3d9fcfa491f0e9dd77efc119eee4` |
| Schéma `academie` : table, 9 fonctions, 2 index, 1 déclencheur, 13 politiques RLS, droits | `base/schema-academie.sql` | relevé par requête sur le catalogue Postgres |
| Fonction Edge `academie-acces` (version 2, active) | `base/fonction-academie-acces/index.ts` | copie du code déployé |
| Scripts de l'audit (déballage de la page, modèle du menu, références croisées, restauration) | `outils/` | |

## Données, conservées hors du dépôt

Les 225 documents de la table `academie.docs` et les 4 comptes de connexion rattachés à l'Académie sont dans le dossier partagé du projet Duet, `academie/backup/2026-12-19/donnees/` :

| Fichier | Contenu | MD5 vérifié contre la base |
|---|---|---|
| `docs-1-acces-actions.jsonl` | 69 documents (accès, actions) | `837666b1e0f1535cd87d46df9f9cc478` |
| `docs-2-annuaire-leaves.jsonl` | 78 documents (annuaire, demandes, évaluations, congés et décisions) | `0dd870ef8f4225da1a551f090cd713f2` |
| `docs-3-livraison-progress.jsonl` | 47 documents (livraison, postes, présence, progression) | `696ff2540651d80be054db68b713fc51` |
| `docs-4-rh-validations.jsonl` | 31 documents (fiches RH, paramètres, équipe, validations) | `8d099cd9e7fd88f55dc4e6f145dbe1ae` |
| `academie-docs-complet.jsonl` | les quatre lots réunis, une ligne par document | SHA-256 dans `SHA256SUMS` |
| `auth-users-academie.json` | identifiant, adresse et dates des 4 comptes créés par l'Académie | |
| `restauration.sql` | 225 instructions `insert … on conflict do update`, produites par `outils/restaurer.py` | |

Chaque MD5 a été calculé dans Postgres sur le texte exact du lot, puis recalculé sur le fichier écrit : les deux valeurs sont identiques pour les quatre lots.

## Restaurer

1. Sur un environnement de test, rejouer `base/schema-academie.sql` avec le rôle `postgres`.
2. Exécuter `restauration.sql`. Le script suspend le déclencheur `academie_touch` pour garder les dates d'origine et ne supprime aucun document créé après la sauvegarde.
3. Pour revenir à la page du 9 décembre, republier le contenu de `academie-0a61b91.zip` sur la branche `main`.
