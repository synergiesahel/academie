# Check-list de mise en ligne de l'Académie

Rien n'est publié et aucune migration n'est appliquée avant votre accord écrit. Les détails sont dans [1-recette.md](1-recette.md), [2-publication.md](2-publication.md) et [3-migrations.md](3-migrations.md).

## Ce que vous décidez ou faites

| N°  | Point                                | Ce qui est attendu de vous                                                                                                                                                                                                           |
| --- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| V1  | Base Supabase de test                | Choisir : mettre AgroSouk en pause (gratuit, site AgroSouk hors ligne pendant la recette), passer à l'offre Pro (25 dollars par mois), ou recetter sans base de test (contrôles en lecture seule, puis recette rapide en production) |
| V2  | Comptes de recette                   | Fournir 5 adresses qui reçoivent du courrier, pour RH et support, Senior Associate, Associate, Implementation Associate, Stagiaire (plus une pour le compte désactivé)                                                               |
| V3  | Trois choix de la matrice des droits | Confirmer ou modifier : congés validés par le seul manager direct ; Responsable de bureau qui voit toutes les présences mais seulement les congés de ses encadrés ; RH et support sans fiches d'accès                                |
| V4  | Deux accueils ajoutés hors plan      | Garder ou retirer l'accueil Senior Associate (suivi personnel et livraison de l'équipe) et l'accueil RH et support (à traiter, fins de contrat, paie)                                                                                |
| V5  | Écarts entre le menu et DROITS.md    | Trancher : RH et support sans Renouvellements, Validations ni Paramètres ; Responsable de bureau et Senior Associate sans Équipe ni Paramètres ; périmètre des priorités de livraison du Senior Associate                            |
| V6  | PR n° 6 (libellés courts)            | La relire et la fusionner, ou la laisser hors de cette mise en ligne                                                                                                                                                                 |
| V7  | `AUDIT.md` sur `main`                | Dire s'il faut le retirer du dépôt public ; après le passage à « GitHub Actions », le site ne le publie plus, mais le dépôt le montre toujours                                                                                       |
| V8  | Réglages du site de recette          | Faire les quatre réglages du README (dépôt `academie-recette`, Pages sur `gh-pages`, secret `RECETTE_DEPLOY_TOKEN`, adresses autorisées dans Supabase), ou m'autoriser à les faire                                                   |
| V9  | Réglage de GitHub Pages              | Au moment convenu, passer la source de Pages à « GitHub Actions » (Settings, Pages), ou m'autoriser à le faire                                                                                                                       |
| V10 | Fusions dans `main`                  | Fusionner les deux pull requests vers `main` quand je les ouvre, ou m'autoriser à le faire                                                                                                                                           |
| V11 | Accord écrit                         | Écrire dans cette conversation votre accord de mise en ligne, avec le jour, l'heure et les quatre personnes de la recette rapide en production                                                                                       |

## Ce que je fais après votre accord, dans cet ordre

| N°  | Étape                                                                                                   | Arrêt si                                                    |
| --- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| M1  | Recette complète sur le site de recette, selon le choix V1 ; feuille de résultats remise                | un écart bloquant                                           |
| M2  | Pull request vers `main` qui n'ajoute que `production.yml`, sans effet sur la page servie               |                                                             |
| M3  | Après le réglage V9 : Production `ancienne-page`, qui republie la page actuelle par le nouveau flux     | contrôle de la page servie en échec                         |
| M4  | Sauvegarde complète de la base, contrôlée par MD5                                                       | un document modifié pendant la sauvegarde                   |
| M5  | Migrations 1 à 4, puis contrôles après application                                                      | une erreur ou un contrôle non conforme : retour arrière     |
| M6  | Production `essai` sur `refonte/integration`                                                            | un test ou un contrôle en échec                             |
| M7  | Pull request de `refonte/integration` vers `main`                                                       |                                                             |
| M8  | Production `publier`, contrôle automatique de la page servie                                            | contrôle en échec : `ancienne-page`                         |
| M9  | Recette rapide en production avec les quatre personnes, puis compte rendu                               | un écart bloquant : retour arrière de la page et de la base |
| M10 | Désactivation puis suppression des comptes de recette créés en production, s'il y en a (par la gérante) |                                                             |

Retour arrière, à tout moment : Production `ancienne-page` pour la page, puis les deux scripts de `supabase/retour_arriere/` dans l'ordre inverse pour la base.
