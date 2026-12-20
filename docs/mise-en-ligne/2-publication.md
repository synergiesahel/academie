# Publication de la page construite

## Situation au 20 décembre 2026

GitHub Pages publie academie.synergiesahel.org à partir du contenu brut de la branche `main` (réglage « Deploy from a branch »). La dernière publication est celle du commit `0a61b91` du 9 décembre 2026 : une seule page `index.html` de 878 Ko, plus les images. Avec ce réglage, `main` est publiée telle quelle, y compris `AUDIT.md` et `backup/`, présents sur `main` depuis l'audit du 19 décembre.

La refonte est un projet Vite : sa page `index.html` charge `/src/main.js` et des modules qui n'existent qu'après la construction (`npm run build`, dossier `dist`). Fusionner la refonte dans `main` sans changer le réglage de Pages publierait une page blanche. Le réglage doit donc passer à « GitHub Actions » avant cette fusion, et la page est ensuite publiée par le flux `.github/workflows/production.yml`.

## Flux Production

Le flux ne se lance qu'à la main, depuis l'onglet Actions du dépôt (Production, puis Run workflow). Il ne réagit à aucun envoi, aucune pull request et aucun horaire ; un test (`tests/publication.test.js`) refuse toute modification qui ajouterait un tel déclencheur.

| Action          | Branche choisie    | Confirmation   | Effet                                                                                                                                      |
| --------------- | ------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `essai`         | n'importe laquelle | aucune         | Construit la page de production, lance ESLint, les tests, le contrôle du contenu et la mesure du poids ; ne publie rien                    |
| `publier`       | `main` seulement   | écrire PUBLIER | Construit `main`, contrôle le dossier `dist`, le publie, puis contrôle la page servie                                                      |
| `ancienne-page` | `main` seulement   | écrire PUBLIER | Vérifie l'empreinte SHA-256 de `backup/2026-12-19/version-en-ligne/academie-0a61b91.zip`, publie son contenu, puis contrôle la page servie |

Le contrôle du contenu (`scripts/verifier-publication.mjs`) refuse la publication si `dist` contient un fichier source, `AUDIT.md`, la sauvegarde, un fichier `.env`, un script SQL, une archive, ou un motif de clé secrète ; si `404.html` diffère de `index.html` ; si un chemin ne commence pas par `/assets/` ; si `CNAME` ne vaut pas `academie.synergiesahel.org` ; si l'adresse Supabase de `.env` est absente. Le même contrôle tourne désormais à chaque pull request (flux Vérification), pour la production et pour la recette.

Après la publication, le flux interroge academie.synergiesahel.org pendant 5 minutes au plus et échoue si la page servie n'est pas celle attendue (page construite pour `publier`, page du 9 décembre pour `ancienne-page`), si `AUDIT.md` ne répond pas 404, ou si l'adresse `/conges` ouverte directement ne renvoie pas l'application.

Une correction faite au passage : la construction de recette contenait le fichier `CNAME` de la production. Publié par le dépôt `academie-recette`, il aurait demandé à GitHub d'attribuer le domaine academie.synergiesahel.org à ce second dépôt. `vite.config.js` le retire désormais de toute construction autre que la production.

## Réglage de GitHub Pages à basculer

Dans le dépôt `synergiesahel/academie` : Settings, Pages, Build and deployment, Source. Remplacer « Deploy from a branch » par « GitHub Actions ». Rien d'autre à changer.

Après le changement, vérifier sur la même page que le domaine personnalisé reste academie.synergiesahel.org et que « Enforce HTTPS » reste coché, puis, dans Settings, Environments, `github-pages`, que la règle de déploiement accepte la branche `main`.

Ce que GitHub sert entre ce changement et la première publication par le flux n'a pas pu être vérifié. Pour ne laisser aucun intervalle sans page, la première action après le changement est `ancienne-page`, qui republie la page actuelle à l'identique par le nouveau chemin. Elle exige que `production.yml` soit déjà sur `main` : il y arrive par une petite pull request qui ne contient que ce fichier. Jekyll, qui construit aujourd'hui la page à partir de `main`, ignore les dossiers dont le nom commence par un point : cette pull request ne change rien à la page servie.

## Revenir en arrière

Deux retours sont possibles, du plus rapide au plus complet. Relancer Production avec `ancienne-page` remet la page du 9 décembre en quelques minutes, sans toucher à `main` ni au réglage de Pages. Remettre la source sur « Deploy from a branch » ne suffit plus une fois la refonte fusionnée dans `main` : il faudrait aussi revenir sur cette fusion, solution à garder pour le dernier recours. Le retour arrière de la base est décrit dans [3-migrations.md](3-migrations.md) ; la page du 9 décembre reste utilisable avec la base avant et après les migrations, car elle n'appelle que `rattacher()`, dont la signature ne change pas.
