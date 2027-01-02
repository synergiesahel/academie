# Journal des modifications

## Contrats : nouveaux modèles (2 janvier 2027)

- Contrats et avenants sont de nouveau produits : CDD, CDI, consultant, prestation par une entreprise, avenant de renouvellement du CDD. Chaque contrat porte ses annexes : fiche de poste ou termes de référence, textes remis, avenant vierge, état des jours ou procès-verbal de réception.
- Une information qui manque est demandée dans un formulaire, puis gardée dans la fiche contractuelle. Ce que la fiche ou l'identité de l'employeur dit déjà n'est pas redemandé.
- Le contrat n'est pas produit si une règle n'est pas tenue : durée et nombre de renouvellements du CDD, période d'essai, visa de l'ONAPE, avenant demandé après le terme, consultant payé au mois, échéancier différent du prix.
- Liste « Contrôles avant signature » sous l'aperçu : chaque point coché garde la date et le nom. Elle ne s'imprime pas et ne bloque pas la numérotation.
- Un renouvellement qui change le type de contrat donne un nouveau contrat, pas un avenant.
- Nouveau type « Contrat de consultant ». Documents, « Contrat de prestation (entreprise) » : sans fiche d'équipe.
- Identité de l'employeur : autorisation, NIF, CNPS, qualité du signataire, décision du Bureau et version des textes remis.
- Le règlement intérieur n'est plus joint en entier : l'annexe 2 cite sa version, remise contre signature.
- Le texte des modèles est dans la base, pas dans ce dépôt. Sans lui, l'Académie affiche un message et ne produit aucun contrat.
- Base : migration `20270102150000_modeles_contrats.sql`, retour arrière `20270102_modeles_contrats.sql`.

## Confidentialité : l'association est responsable des données (2 janvier 2027)

- Page « Confidentialité et conditions d'utilisation » : le responsable des données est l'association Synergie Sahel, représentée par sa présidente. La page disait « le cabinet », représenté par sa gérante.
- Sans changement : contrats et documents édités, base de données.

## Synergie Sahel, think tank (1er janvier 2027)

- Écran de connexion, aperçu de partage et page Confidentialité : Synergie Sahel est présentée comme un think tank sahélien basé au Tchad.
- Rubriques, aide, fiches de poste et parcours de formation : « Synergie Sahel » ou « le think tank » remplace « le cabinet » et « l'organisation ».
- Sans changement : contrats, avenants, lettres, attestations, pièces d'achat et signatures, où « le Cabinet » désigne l'employeur ou l'acheteur, et la base de données.

## Contrôle de lancement en 20 points (1er janvier 2027)

- Page « Confidentialité et conditions d'utilisation », lisible sans connexion, liée à l'écran de connexion et au pied de chaque page.
- Icône de l'onglet et de l'écran d'accueil du téléphone, description, image et texte d'aperçu quand le lien est partagé.
- Documents, sur téléphone : la page ne déborde plus.
- Deux liens de formation cassés corrigés. Liens externes vérifiés chaque mois (`.github/workflows/liens.yml`).
- Le contrôle avant publication refuse une page dont un fichier cité manque.

## Accès : rôles à cocher, rôle temporaire (1er janvier 2027)

- Accès, onglet « Rôles de l'équipe » : une ligne par personne, le rôle et les sections se cochent, puis un seul enregistrement après un rappel des changements.
- Nouvelle section « Accès et rôles » : la personne qui la reçoit gère les rôles comme la gérante, sans devenir gérante.
- Nouvelle rubrique « Mon rôle » : chacun demande un rôle plus élevé ou des sections en plus, pour une mission et des dates, 90 jours au plus. Une personne qui gère les accès accorde, ajuste ou refuse. Le rôle habituel revient seul après la date de fin.
- Personne ne change son propre accès ni ne répond à sa propre demande. Chaque changement est au journal des accès.
- Un bandeau propose de recharger la page quand le rôle d'une personne change pendant qu'elle travaille.
- Base : migration `20270101090000_roles_temporaires.sql`, retour arrière `20270101_roles_temporaires.sql`. À appliquer avant la publication de l'interface.

## Documents : recommandation, modification avant signature, charte du site (à paraître)

- Nouveau document : « Lettre de recommandation ». L'appréciation est obligatoire ; la numérotation et la signature suivent le circuit des autres documents.
- « Modifier » ouvre le texte d'un document sur place, avant sa numérotation puis jusqu'à sa signature. Le titre, la référence et le bloc signature restent fixes. Un document signé ne se modifie plus.
- La gérante peut aussi corriger depuis la rubrique Signature. Si le texte a changé depuis l'ouverture, la signature est refusée et le document est à relire.
- Bulletins de paie et états d'honoraires : leurs montants se corrigent dans la paie, pas dans le texte.
- Tous les documents édités suivent la charte de www.synergiesahel.org : Plus Jakarta Sans, grand titre aligné à gauche, encre brune, filets clairs, un point orange. Les documents déjà signés gardent leur présentation.
- Aucun changement de la base ni des droits.

## Dossiers : où en est l'achat, où en est le paiement (à paraître)

- Achats et Prestataires : les étapes d'un dossier se lisent sur un chemin en pointillés, avec la date de chaque étape franchie. Il remplace les traits de couleur.
- Sous l'étape en cours : ce qui reste à faire, la fonction qui doit agir et depuis quand. Une donnée absente n'est pas écrite.
- Quand la base a confirmé une étape, le point glisse vers la suivante. Un achat refusé s'arrête à l'autorisation, avec le mot écrit.
- La colonne « Suite » des achats distingue deux cas de plus : « Demande à compléter » quand une règle bloque l'autorisation, « Paiement à signer » quand il est saisi.
- Sur téléphone, un dossier ouvert depuis une liste s'affiche depuis son début.
- Aucun changement des circuits, des seuils ni des droits.

## Projets : chaque action dans son projet (à paraître)

- Nouvelle rubrique « Projets », pour tous. Quatre sous-pages : par projet, par consultant, vue croisée (consultants en lignes, projets en colonnes) et nouveau projet. Un clic sur un projet montre qui fait quoi, un clic sur un consultant montre ses projets.
- Un projet a un nom, un partenaire ou client, un responsable, une échéance et un état, ouvert ou clos. Seuls le nom et le responsable sont demandés.
- Créent un projet : Gérante, Direction, Responsable de bureau, Senior Associate, et les grades Senior Associate, Chef de projet et Responsable de programme. Le modifient et le closent : son responsable, la personne qui l'a créé et la direction générale.
- Actions : le projet se choisit dans « Nouvelle action » et sur chaque ligne, avec un filtre par projet. Dès qu'un projet est ouvert, une nouvelle action en demande un. Les anciennes actions sans projet restent lisibles et modifiables, et se rattachent depuis « Sans projet ».
- Le responsable d'un projet lit toutes les actions du projet, même celles des personnes qu'il n'encadre pas. Les autres droits de lecture ne changent pas.
- Mise en service, dans cet ordre : la migration `supabase/migrations/20270102090000_projets.sql`, puis le site, puis les projets et le rattachement des actions. Retour arrière : `supabase/retour_arriere/20270102_projets.sql`.

## Contrats : le type se choisit (à paraître)

- Une fiche contractuelle vide s'ouvre sur « choisir », et l'enregistrement demande le type. Elle proposait d'office un contrat de prestation de services, ce qui changeait le document de paie.

## Contrats et avenants : la soumission à la validation (à paraître)

- Un contrat ou un avenant numéroté entre de nouveau dans la file de validation. La base refusait son bloc signature, dont la mise en page avait changé dans l'interface seulement.
- Par délégation, le bloc suit le texte que la base recompose. Aucun changement de la base ni des droits.
- Un test compare désormais les blocs de l'interface aux règles écrites dans la migration.

## Contrats et avenants : modèles suspendus (à paraître)

- « Produire » n'édite plus de contrat ni d'avenant : un message renvoie au modèle validé par la direction. Les fiches contractuelles, les échéances, les renouvellements et la paie ne changent pas.
- Lettres de fin de contrat, certificats et attestations restent disponibles.
- Pour rétablir les modèles : vider `MODELES_SUSPENDUS` dans `src/modules/documents/generation.js`.

## Recrutement : cas de problem solving modifiables en ligne (à paraître)

- La gérante, la direction et RH et support lisent, ajoutent, corrigent et retirent les cas depuis la rubrique Recrutement. Un tableau se colle depuis un tableur.
- Énoncés et corrigés sont dans la base (collection `cas`), plus dans ce dépôt public. La section Recrutement ne les ouvre pas : une personne qui la reçoit voit les dossiers, pas les corrigés.
- « Imprimer l'énoncé » donne la page à remettre au candidat, sans le corrigé.
- Si une autre personne a changé le cas entre-temps, l'enregistrement s'arrête et le dit.
- Dossier candidat : les cas en service sont classés par grade. Un cas retiré reste lisible dans les dossiers qui le citent.
- Aucun changement des droits ni de la structure de la base : la règle des collections réservées à l'administration s'applique déjà (`supabase/tests/outils.sql`, L34, E39, E40). Enregistrer les cas avant de publier, sinon la banque s'affiche vide.

## Fiche : la progression avant les chiffres (à paraître)

- Le score vient en premier et en grand, avec la phrase qui dit ce qu'il compte. Les cinq critères suivent, plus petits. Aucun calcul ne change.
- L'année en points : un point par élément du parcours de la personne, plein s'il est terminé. Un mois ouvre ses lignes dans l'onglet Formation.
- Avant la première échéance du parcours, la fiche donne la date du premier score. Une fiche sans donnée le dit au lieu d'afficher un zéro.
- Parcours : avant la date de départ, aucun mois n'est montré comme « mois en cours ».

## Confirmations après un geste (à paraître)

- Accueil, Congés, Actions, Présence et fiche : un enregistrement réussi donne son heure (« Enregistré à 14 h 32 »), après la réponse de la base. Le message reste affiché quand la page se réaffiche.
- Un échec dit que rien n'est enregistré et pourquoi, avec « Réessayer » quand cela peut servir.
- Si la connexion se perd, la page dit que l'enregistrement n'est pas confirmé : la base a pu le recevoir. Un second essai ne crée pas de doublon, par « Réessayer » ou par le bouton de départ (`src/core/store.js`, `src/core/data.js`).
- La ligne modifiée s'éclaire une fois. Une demande tranchée quitte la liste, le compteur change et la ligne suivante prend le focus.
- Son propre enregistrement ne fait plus apparaître « Nouvelles données : actualiser ». Un formulaire envoyé se vide.
- Actions, « Reporter » : si la copie est créée mais que l'action d'origine n'est pas marquée « Reporté », la page le dit. Elle annonçait un report réussi.

## Preuves pour les bailleurs et étapes en moins (à paraître)

- Menue dépense : un reçu et une signature suffisent, dans la limite fixée par la gérante et par la fiche du bailleur.
- Achats : expression de besoins, bon de commande, procès-verbaux et avis aux candidats se créent seuls au bon moment. Le procès-verbal de comparaison porte la déclaration d'indépendance de la commission. Un lien avec le fournisseur se déclare, une contestation s'inscrit et reçoit une réponse.
- Signatures, rapports, validations et pointages se font aussi par lot. Aucune case n'est cochée d'avance ; chaque décision garde sa propre trace.
- Prestataires : décharge signée seulement en espèces, par mobile money ou si le bailleur la demande.
- Budget par projet, collé depuis un tableur. « Dossier du bailleur » : décompte par ligne, pièces numérotées, rapprochement, export.
- Rapprochement gardé comme document, avec l'écart expliqué. L'opération se pointe à la date du relevé, et un virement sur chacun de ses deux comptes.
- Délai de contestation et relais des congés : du lundi au vendredi. Les jours de congé se décomptent comme avant.
- Base : migration `20261228090000_preuves_et_allegements.sql`, à appliquer avant la publication des écrans.

## Parcours des chefs de projet et des responsables de programme (à paraître)

- Chaque grade a son parcours, bâti sur celui de Senior Associate. Le chef de projet y ajoute le budget (C01) et le rapport au bailleur (C02). Le responsable de programme y ajoute le budget (C01), l'arbitrage entre projets (R01), la réception d'un mandat (R02) et l'offre technique (A12).
- Ces ateliers prennent la place d'éléments moins utiles au grade : la charge ne dépasse pas la capacité du mois. Un atelier commun terminé dans un grade compte dans l'autre.
- `plan.json` : `aussi` ajoute un élément à un autre parcours, `sauf` l'en retire. L'appartenance se lit en un seul endroit, `dansParcours()` (`src/config/constants.js`).
- Parcours et Toolkits : un bouton par parcours pour l'encadrement ; Toolkits s'ouvre sur le parcours de la personne. L'attestation de formation cite le parcours du grade.
- Aucun changement de la base, des droits ni des dates. La priorité de livraison reste attendue des deux grades.

## Parcours : douze stations et l'avancement réel (à paraître)

- Les onglets de mois deviennent un chemin de douze stations. Sous chaque mois, l'avancement de la personne (« 1 sur 3 »), avec les nombres de sa fiche. Un mois passé et incomplet porte les mots « en retard ».
- La charge du mois s'écrit en toutes lettres (« 14 h de travail sur 16 h disponibles »). La barre qui la montrait se lisait comme un avancement.
- Chaque élément du mois montre son état : à faire, en cours, terminé ou en retard.
- L'encadrement choisit entre les parcours Associate et Senior Associate ; il voit son avancement sur le sien, et le contenu seul sur l'autre.
- Sur téléphone, le chemin est vertical et le mois choisi s'ouvre sous sa station.

## Rapidité et mémoire (à paraître)

- Documents édités, pièces d'achat, écritures, immobilisations et prévisions : lus à l'ouverture d'un espace qui s'en sert, et non plus à l'entrée dans l'Académie. L'accueil et les compteurs du menu ne lisent que les documents en attente de validation (`src/core/lots.js`, clé `lot` de `src/config/navigation.js`).
- Une rubrique se prépare dès que la souris s'arrête sur son lien, que le doigt se pose ou que le clavier l'atteint. Au repos, l'espace le plus ouvert sur l'appareil est préparé aussi. Rien de cela en mode économie de données ou en 2G (`src/core/anticipation.js`).
- À l'ouverture, les documents et la première rubrique se chargent pendant la vérification du compte, et non plus après.
- Les fichiers de l'Académie restent sur le disque de l'appareil d'une visite à l'autre. Aucune donnée du cabinet n'y est gardée (`scripts/sw-modele.js`, produit `sw.js`). Pour retirer ce mécanisme, publier un `sw.js` qui vide les copies et appelle `self.registration.unregister()` : supprimer le fichier ne suffit pas.
- Les changements reçus au même moment donnent une seule relecture par collection. Les longs tableaux sont repliés avant la mise en page.
- Aucun changement de la base, des droits ni des écrans.

## Sous-actions proposées par le manager (à paraître)

- Le manager direct propose une sous-action aux personnes qu'il encadre, depuis la page Actions, sans autre droit sur l'action. La personne répond « Accepter » ou « Décliner » comme pour une proposition de la direction ; le manager voit la réponse et retire une proposition tant qu'elle est en attente.
- La proposition est rangée dans ses notes de manager (`notes`, champ `sous`), que la base lui ouvre déjà. La réponse s'écrit dans l'action de la personne. Aucun changement de la base ni des droits.
- Après un changement de manager, les propositions sans réponse de l'ancien ne s'affichent plus.

## Comptabilité : les tableaux sur téléphone (à paraître)

- Prestataires, Bailleurs et les autres listes de la Comptabilité qui portent un bouton : sur téléphone, chaque ligne se lit en carte, avec l'intitulé de chaque valeur. Les montants ne passent plus sous les boutons.
- Les seuils d'une fiche de bailleur se saisissent aussi en cartes.
- Indicateurs : le montant suit la largeur de sa carte, et « FCFA » n'en sort plus.

## Grades (à paraître)

- Deux grades de plus : Chef de projet et Responsable de programme. Ils se choisissent dans Personnes et à l'ouverture d'un poste, et ont leur ligne dans le tableau « Par grade » dès qu'une personne les porte.
- Tous deux suivent le parcours de formation Senior Associate, avec une priorité de livraison à tenir. L'attestation de formation garde le grade exact et cite le parcours Senior Associate.
- Les formulaires lisent une seule liste de grades (`GRADES`, `src/config/constants.js`) ; « Ajouter un consultant » propose donc aussi Implementation Associate.
- Aucun changement de la base ni des droits : le rôle, qui ouvre les rubriques, se règle toujours dans Accès.

## 3.3.0 (circuits de validation)

- Trésorerie : un paiement, un virement ou une annulation attend une signature. La gérante signe chaque opération, la direction signe celles de la gérante ; au-dessus d'un montant fixé dans Comptes, les deux signent. Un refus garde son motif.
- Services : payés depuis Achats ou Prestataires. Salaires et honoraires nets : versés dans la limite des bulletins validés du mois.
- Achats : une personne qui a préparé ou modifié une demande ne l'autorise pas ; celle de la gérante revient à la direction ; la réception revient à une personne qui n'a ni autorisé ni commandé ; avis aux soumissionnaires et délai de contestation avant la commande ; alerte sur les achats semblables du trimestre ; pièces figées après le paiement.
- Prestataires : la gérante valide les honoraires et chacun de leurs changements.
- Contrats : la rémunération et la suite reviennent à la gérante ou à la direction, jamais pour soi.
- Congés : sans réponse du manager, la gérante prend le relais ; la direction décide pour la gérante. Une demande décidée ne change plus.
- Évaluations : étapes dans l'ordre, clôture par la gérante.
- Validations : l'historique couvre tous les circuits. La base l'écrit, sans montant.
- Mise en service : appliquer `supabase/migrations/20261227090000_circuits_validation.sql` avant de publier la page, puis fixer les deux nouvelles règles dans Comptes.

## Sous-actions (à paraître)

- Actions de la semaine : une action se découpe en sous-actions, ajoutées à la création (une par ligne) ou ensuite avec « Ajouter sous-action ». Chacune se coche ; le compte (« 2 sur 3 ») s'affiche sous l'action. Le statut de l'action reste choisi à la main.
- La gérante, la direction et RH et support proposent une sous-action à une autre personne. La proposition apparaît en haut de la page Actions de cette personne et dans son accueil ; elle répond « Accepter » ou « Décliner ». Une proposition déclinée reste visible de l'administration, qui peut la retirer.
- « Reporter » reprend les sous-actions, faites ou non, et les propositions sans réponse.
- Sur téléphone, chaque action se lit en carte, sans défilement de côté.
- Aucun changement de la base ni des droits : les sous-actions sont rangées dans l'action.

## Accueil : la quinzaine sur une échelle (à paraître)

- Le bandeau montre les quatorze jours, du lundi de la semaine au dimanche suivant. Le grand point orange est aujourd'hui ; un anneau porte le nombre d'échéances des jours à venir. Un clic ouvre l'onglet Échéances sur la bonne ligne.
- L'échelle remplace le compteur « 7 prochains jours ». Les compteurs passent à trois, sur une seule ligne au téléphone, sans trait au-dessus.
- La première tâche est plus grande, avec un bouton plein. Les suivantes ne changent pas.
- L'onglet Échéances liste tous les jours concernés, et non plus les six premiers.
- « Ce qui attend quelqu'un » devient « En attente d'une autre personne », sans barre sur le côté.
- Mouvement : à l'arrivée sur l'accueil, le point avance du lundi à aujourd'hui en 0,4 s. Une donnée reçue, une recherche ou un filtre ne le relancent pas, et le réglage « réduire les animations » le supprime (`src/ui/mouvement.js`).

## Sous-pages allégées (à paraître)

- Sur ordinateur, les sous-pages se parcourent par les onglets et les touches gauche et droite. Le compteur « 1 / 4 », ses flèches et le bouton « Suivant » n'y sont plus affichés.
- Les onglets passent à la ligne quand ils sont nombreux (Parcours, Accès et rôles) : tous restent visibles, en un clic.
- Sur téléphone, rien ne change : glissement horizontal, flèches et « Suivant ».

## Procédures (à paraître)

- Aide : nouvelle rubrique « Procédures », en lecture pour tous les rôles. Une sous-page pour les achats, les missions, le courrier, les biens et les formations. Le manuel de procédures fait foi.

## Module de formation aux procédures (à paraître)

- Un atelier de plus dans le parcours, P01 « Acheter, justifier, partir en mission », quatre heures, au mois 4. Il est commun à tous les grades et figure dans les quatre parcours de la rubrique Toolkits.
- Il compte dans l'avancement de chacun comme les autres étapes. Si l'échéance du mois 4 est déjà passée, d'après la date de départ réglée dans Paramètres, il s'affiche en retard pour tous dès la publication.
- La fiche ne porte ni montant ni corrigé. Les supports de la séance restent hors de l'Académie.
- Aucun changement de la base ni des droits.

## Fiches de poste (à paraître)

- Aide : nouvelle rubrique « Fiches de poste », en lecture pour tous les rôles. Une sous-page pour chacun des cinq postes de direction : mission, responsabilités, décisions prises seul, accords à obtenir, résultats suivis.

## 3.2.0 (bailleurs extensibles et prestataires)

- Bailleurs : une fiche par bailleur ou par projet (Comptes, onglet Bailleurs). Autant de seuils que nécessaire, selon la nature du marché et le montant : nombre d'offres, procédure, accord écrit préalable, pièces. Pièces libres, source et date de vérification des règles, délais, clauses. Ajouter un bailleur ne demande aucun changement du code ; une fiche se duplique, se suspend et s'essaie sur un montant.
- La comptabilité propose un changement de fiche, seuils compris ; il s'applique quand la gérante le valide, et la valeur en vigueur reste affichée à côté. La base inscrit qui propose, qui valide et quand.
- Un projet cité dans la fiche d'un bailleur suit d'office ses règles, pour les achats comme pour les prestataires.
- Un accord écrit exigé par le bailleur bloque la commande et le paiement tant qu'il n'est pas au dossier.
- Nouvelle rubrique Prestataires, pour les personnes payées au mois : rapport, validation, facture, paiement, décharge. Préparation du mois, factures et paiements groupés, liste collée depuis un tableur.
- Facture, état de paiement et décharge portent un code de vérification. La base donne à chaque facture un numéro unique, même pour deux personnes aux mêmes initiales.
- Mise en service : appliquer `supabase/migrations/20261226090000_bailleurs_prestataires.sql` avant de publier la page.

## Libellés et champs (à paraître)

- Accueil et activité : les livrables sont nommés par leur titre, avec leur code.
- Accords et nombres : « 10 jours », « 1 bulletin », « 164,58 ».
- Chaque champ a un intitulé lu par les lecteurs d'écran ; les formulaires d'ajout l'affichent au-dessus du champ. Les champs d'un tableau reprennent l'en-tête de colonne et la ligne (`src/ui/intitules.js`).
- Une adresse inconnue affiche « Page introuvable », avec un lien vers l'accueil.
- Une adresse personnelle ouverte directement (`/actions`, `/conges`) ne renvoie plus à l'accueil pendant le chargement.

## « Mon espace » complet (à paraître)

- Gérante, Direction, RH et support, et Responsable de bureau trouvent aussi dans « Mon espace » leurs congés, leur présence et leur évaluation, limités à eux-mêmes ; « Mes actions » suit la même règle. L'adresse porte `?de=moi`.
- Sur téléphone, les notes de la fiche d'évaluation se remplissent en cartes, sans sortir de l'écran.
- « Équipe » et « Pilotage » gardent les vues de toute l'équipe.

## Congés : les demandes à décider en tête (à paraître)

- Un bloc « À décider », au-dessus des onglets, réunit les demandes que la personne connectée peut trancher, avec le commentaire et les deux réponses. Une demande décidée quitte aussitôt le bloc.
- Sur téléphone, chaque demande et chaque solde se lisent en carte, sans défilement de côté.
- Les autres demandes restent dessous, avec un filtre par statut. Toute personne qui encadre voit les demandes avant le formulaire.

## Contrats : une seule page de décision (à paraître)

- La suite d'un contrat se décide seulement dans Renouvellements. Depuis l'accueil, « Décider » ouvre cette page sur la personne, avec son code dans l'adresse (`?de=C05`).
- Fins de contrat garde l'échéance, la date de notification et la procédure de sortie, affichée après « Ne pas renouveler ». L'état « En discussion » se note dans Renouvellements.
- « Tout appliquer » affiche la liste des personnes et la suite prévue pour chacune, puis demande une confirmation. Le nombre de décisions enregistrées reste affiché.
- RH et support suit les fins de contrat sans saisir la décision, réservée à la gérante et à la direction (`renouvellements.decider`).

## Présence : cartes sur téléphone et recopie (à paraître)

- Sous 700 px, une carte par personne, la sienne en premier, sans défilement de côté.
- « Recopier semaine » reprend la semaine précédente dans la page ; rien n'est enregistré avant « Enregistrer ». Les jours de congé approuvé ne sont pas remplacés.

## Actions : la liste d'abord, retards compris (à paraître)

- La page s'ouvre sur la liste pour tous les rôles ; « Par bureau » et « Nouvelle action » suivent.
- Un bloc « En retard » reprend en tête les actions non terminées dont l'échéance est passée, quelle que soit leur semaine. La même règle sert au menu et à Contrôle qualité ; une action sans échéance compte à partir du vendredi de sa semaine.
- « Reporter » une action ancienne la place dans la première semaine qui n'est pas finie, au lieu de la semaine qui suivait la sienne.
- Une action partagée modifiée par une personne qui a un compte ne s'affiche plus deux fois.
- Formulaire : un intitulé au-dessus de chaque champ ; lien et courriel, facultatifs, sont repliés.

## Tableaux lisibles sans défilement (à paraître)

- Tableau de bord : nom, score, feu, achèvement, retards et coach. La ponctualité, la note, les heures, le rang, le grade et le bureau se lisent dans la fiche.
- Personnes : liste en lecture (nom, grade, bureau, manager direct) ; « Modifier » ouvre un panneau à droite, avec un intitulé par champ.
- Sur téléphone, ces listes, et les synthèses par bureau, par grade et par coach, se lisent en cartes.

## Accueil plus compact (à paraître)

- De 861 à 1099 px de large, la photo se place à droite du titre et les chiffres dessous : au moins cinq tâches se voient sans défiler à 1047 x 898. En dessous de 861 px, la photo est moins haute.

## Couleur réservée au sens (à paraître)

- Les chiffres des indicateurs sont en brun foncé. Une valeur en alerte passe en rouge et en gras ; sur l'accueil, « En retard » est un bloc rouge.
- L'orange reste aux actions et aux compteurs du menu.

## Un seul total à traiter (à paraître)

- L'accueil et le menu affichent le même nombre d'éléments à traiter ; l'accueil précise « dont 4 en retard ». Jusqu'ici, l'accueil retirait les retards de son total.
- La liste de l'accueil reprend toutes les actions que le menu compte en retard.

## 3.1.0 (comptabilité, achats et immobilisations)

- Nouvel espace « Comptabilité », sept rubriques : Trésorerie, Achats, Factures, Immobilisations, Écritures, Résultat, Comptes.
- Trésorerie : solde par compte, double validation des décaissements, rapprochement avec le relevé, prévision sur six mois.
- Achats de biens et de consommables : demande, offres, autorisation selon le montant, commande, réception, facture, paiement. Mode de paiement obligatoire. Règles propres à chaque bailleur : modes acceptés, offres, espèces, pièces, conservation, clauses.
- Six documents d'achat remplis depuis le dossier, avec mention électronique et code de vérification tiré au hasard. Le texte est gardé et ne change plus ; un onglet vérifie un code.
- Immobilisations : numéro par bien, amortissement linéaire, constats d'inventaire, sortie du registre.
- Écritures produites depuis les opérations, factures, paies et amortissements ; journal, balance, export, clôture. Plan de comptes SYSCOHADA à faire valider par l'expert-comptable.
- Section d'accès « Comptabilité », attribuée par la gérante. Voir `docs/DROITS.md`.
- Les milliers d'un montant sont séparés par une espace plus visible.
- Mise en service : appliquer `supabase/migrations/20261225090000_comptabilite.sql` avant de publier la page.

## 3.0.0 (charte du site public)

- Présentation reprise de www.synergiesahel.org : encre brune, crème, sables et orange, grands titres serrés, chiffres fins, liens fléchés, angles nets, progression en trame de points. Une seule police, Plus Jakarta Sans ; le rouge reste réservé aux retards et aux refus.
- Photos de terrain du site : une par espace dans le bandeau de titre, une par jour sur l'accueil, une à la connexion. Sur téléphone, seules celles de l'accueil et de la connexion sont chargées.
- Accueil : la situation en chiffres est dans le bandeau, les priorités suivent sans autre cadre.
- Tableaux larges : la colonne des actions reste visible pendant le défilement.
- Téléphone : « Mot de passe » et « Déconnexion » sont au bas du menu complet, qui défile sur les petits écrans.
- Les anciennes illustrations animées ne sont plus affichées.
- Impression : le menu n'est plus imprimé avant la page.

## 2.5.2 (première connexion plus claire)

- Écran « Première connexion » séparé : le mot de passe donné par la direction est visible et le navigateur ne le remplit pas à la place de la personne. Une panne du service n'est plus présentée comme un mauvais mot de passe.
- Première connexion : la vérification du mot de passe commun échouait sur le vrai service, qui refuse une modification sans condition. Corrigé dans la base, avec un contrôle dans le banc SQL.

## 2.5.1 (première connexion)

- Mot de passe commun de première connexion, donné par la direction : il ouvre le choix du mot de passe personnel, une seule fois par personne et jusqu'à une date de fin. Il ne vaut pas pour la gérante. Seule son empreinte est gardée, dans la base.

## 2.5.0 (connexion par mot de passe)

- Connexion par adresse et mot de passe, sans code ni courriel. Chacun choisit son mot de passe à sa première ouverture et le change depuis le pied du menu.
- Réinitialisation par la gérante et les comptes désignés par la direction : mot de passe provisoire affiché une seule fois, sessions fermées, ligne ajoutée au journal des accès.
- La déconnexion ne ferme plus que l'appareil utilisé.
- Fonction Supabase `envoi-code`, en réserve pour les courriels du C-VIT : envoi par Brevo, sans dépendre de l'adresse `synergiesahel.org`. Réglages en tête de `supabase/functions/envoi-code/index.ts`.

## 2.4.0 (navigation et présentation)

- Menu : huit espaces et « Mon espace » au lieu de la liste de toutes les rubriques. Les rubriques d'un espace s'ouvrent par des onglets sous le titre. Le nombre d'éléments à traiter s'affiche sur l'espace. Les adresses des rubriques ne changent pas.
- Recherche dans le menu : une rubrique ou une personne (touche « / »).
- Bouton Précédent du navigateur : il revient à la rubrique et à la personne affichées avant. L'adresse d'une fiche ou d'un contrat s'enregistre en favori.
- Téléphone : barre d'espaces en bas de l'écran, menu complet par « Menu », bandeau de titre plus court.
- Accueil : une demande de congé s'approuve ou se refuse sur place ; un refus demande un motif. Un arrêt maladie se décide dans la rubrique Congés, avec le certificat. Toute la liste à traiter est lisible, sans changer de page.
- Pages en sous-pages lues de gauche à droite, aplats de couleur sans image, libellés de deux mots au plus.
- Couleurs : un point de couleur devant la légende des indicateurs ; dans les tableaux, seules les valeurs à surveiller sont colorées. Le sens est aussi écrit pour les lecteurs d'écran.
- Paie : un seul bouton « Préparer », un seul message sur les taux à renseigner, et la prochaine étape de chaque bulletin.
- Congés : formulaire avec un intitulé par champ ; le motif de permission n'apparaît que pour une permission.
- Parcours : ouverture sur le mois en cours ; chaque personne voit le parcours de son grade, l'encadrement voit les deux.
- Fiche : dernière évaluation dans le dossier RH. Dates du journal et des validations au format français.

## 2.3.5 (fiabilité des saisies)

- Actions et candidats : chaque ajout crée un nouvel enregistrement. Auparavant, le deuxième ajout prenait la place du premier. Même correction pour « Reporter » une action.
- Paramètres : l'enregistrement conserve les réglages de paie (cotisations, retenue, rappel, mode de versement).
- Paie : un bulletin validé ou numéroté puis corrigé redevient un brouillon ; il est à valider de nouveau, puis à produire sous une nouvelle référence. L'ancienne référence reste notée sur le bulletin et au journal. Une personne autre que la gérante ne peut pas valider un montant qu'elle vient de modifier. Tous les brouillons préparés en groupe portent le nom de la personne qui les a préparés.
- Saisie à plusieurs : si une autre personne a modifié la fiche entre-temps, sa saisie n'est plus effacée ; la version récente s'affiche avec un message.
- Numérotation : un numéro de document est réservé par la base. Deux personnes qui numérotent en même temps obtiennent deux numéros.
- Contrats : un renouvellement prend effet le lendemain de la fin ; la période échue reste visible sous « Périodes précédentes » et la nouvelle échéance déclenche les mêmes alertes. La paie d'un mois passé suit le contrat de ce mois.
- Recrutement : le manager direct est choisi à l'embauche. Le code d'une personne partie n'est plus réattribué.
- Connexion : une panne du service ne s'affiche plus comme un refus d'accès ; une coupure des mises à jour en direct est signalée, et les données sont relues au retour.
- Messages d'erreur : connexion perdue, conflit de saisie et droits insuffisants sont distingués.
- Base (migration à appliquer) : contrôles sur les évaluations, la paie, les congés décidés et les journaux, voir `docs/DROITS.md`.
- Ouverture : si les données ne se chargent pas entièrement, un message le dit au lieu d'ouvrir l'Académie sur des données partielles. Chaque page refusée est redemandée deux fois.

## 2.3.4 (export PDF et modèle commun à tous les documents)

- Bouton « Enregistrer en PDF » sur un document validé : il ouvre la fenêtre d'impression du navigateur sur le document seul, une fois ses polices et la signature chargées ; le nom proposé reprend le titre et la référence (« Attestation_de_stage-Mme_Achta_Démo-SS-RH-2026-001 »). Le PDF a la même mise en page que l'aperçu, découpée en pages A4. Sur téléphone, le document s'ouvre dans un nouvel onglet, sans script, pour Partager puis Imprimer.
- Fichier .html téléchargé autonome : les quatre fichiers de Source Serif 4 y sont incrustés, il s'ouvre et s'imprime à l'identique sans connexion. Le document validé enregistré en base ne change pas.
- Attestations et certificats en paysage : en-tête et texte sur une largeur de 170 mm centrée, au lieu de lignes de toute la largeur de la page.
- Lettres de fin de contrat et d'offre, avenants, contrats et bulletins au même modèle : dates en toutes lettres, lignes à remplir à la main dessinées en filet (plus de soulignés), bloc signature de la lettre à droite, sans style en ligne. Contrats et avenants : la date et les deux signatures restent sur la même page, et les lignes de signature des deux parties sont alignées. Lettre d'offre sans « () » quand le grade manque, bulletin sans « · » isolé quand le poste manque.

## 2.3.3 (texte des attestations et bloc signature)

- Attestations et certificats en une phrase : « Synergie Sahel atteste que Mme Achta Démo a effectué un stage de six mois en qualité de… au département…, du 1er juillet au 31 décembre 2026. » Le nom et la fonction de la signataire ne figurent plus que dans le bloc signature ; le poste n'est cité qu'une fois ; l'année n'est répétée que si elle change.
- Durée en mois et en toutes lettres (« six mois », « cinq mois et quinze jours », « vingt jours » sous un mois) pour les stages, certificats et attestations de formation. Pour un stage, une durée saisie à la main reste prioritaire. À partir de vingt-quatre mois, la durée s'écrit en ans et mois.
- Formule finale raccourcie : « Cette attestation est délivrée pour servir et valoir ce que de droit. »
- Bloc signature : « Fait à … », place de l'image de la signature, nom en demi-gras, fonction, et place du cachet (cercle en pointillé) à gauche. Le même bloc sert aux bulletins de paie, datés du jour de leur production. Les documents déjà numérotés gardent leur présentation d'origine.

## 2.3.2 (attestations en paysage)

- Attestations et certificats de nouveau en A4 paysage, avec la même mise en page (marges de 2,5 cm, logo en haut à gauche, adresse en pied de page). Contrats, avenants, lettres et bulletins restent en portrait.
- En paysage, espacements verticaux resserrés (en-tête, référence, titre, nom, paragraphes, bloc signature) pour qu'un document numéroté et signé, avec une appréciation et la mention de délégation, tienne sur une page. La ligne « Fait à » et le bloc signature ne se séparent plus d'une page à l'autre.

## 2.3.1 (mise en page A4 des documents édités)

- Page A4 portrait pour tous les documents, attestations et certificats compris (auparavant en paysage), avec des marges de 2,5 cm.
- En-tête : petit logo en haut à gauche, courriel et téléphone du cabinet à droite quand ils sont saisis ; la référence du document passe sous l'en-tête. Les doubles filets bleu et or en haut et en bas de page, et les traits de part et d'autre du titre, sont supprimés.
- Pied de page : raison sociale, forme et siège (ou adresse) du cabinet, sans marque « À compléter ». À l'écran, en bas de la feuille ; à l'impression depuis Chrome ou Edge, dans la marge du bas de chaque page, avec le numéro de page pour les contrats et avenants.
- À l'écran, le document se présente comme une feuille A4 sur fond neutre ; sur téléphone, la feuille occupe la largeur de l'écran.
- Les documents déjà numérotés gardent leur présentation d'origine. Typographie, texte et bloc signature : tâches suivantes.

## 2.3.0 (navigation horizontale)

- Les sous-sections d'une rubrique se lisent l'une après l'autre, de gauche à droite : onglets fixés en haut, flèches et position « 2 / 4 », bouton « Suivant » en bas de chaque sous-page, touches ← → et glissé horizontal sur écran tactile. La « Vue d'ensemble », qui empilait toutes les sections, est retirée ; l'impression garde toutes les sections.
- Accueil : la situation en chiffres reste en tête, puis quatre sous-pages (À traiter en priorité, Échéances, Par sujet, Activité). « Par sujet » devient un carrousel de cartes avec flèches et position « 1-3 / 10 ». La citation du jour quitte l'accueil.
- Styles dans `src/styles/sous-pages.css`.

## 2.3.0 (signature de la gérante)

- Tous les documents numérotés attendent la validation de la gérante, ou de la personne à qui elle a délégué sa signature, avant d'être téléchargés. La signature n'apparaît qu'après la validation ; un document validé ne change plus.
- Nouvelle rubrique Documents et paie, Signature : documents à valider avec l'aperçu du document signé, validation ou renvoi avec un motif ; pour la gérante, import de l'image de sa signature (fond clair rendu transparent), délégation datée avec ou sans l'image, journal des signatures. Compteur dans le menu et ligne « Valider … documents » dans « À traiter en priorité ».
- La mention « Pour la gérante et par délégation », avec le nom et la fonction de la personne déléguée, remplace le nom de la gérante sur les documents validés par délégation.
- Le registre affiche l'état de validation de chaque document et ouvre le document validé.
- Base : migration `20261220160000_signature_validation.sql` (collections `secure`, `delegation`, `edites`, table `journal_signatures`, contrôles par déclencheur), retour arrière `supabase/retour_arriere/20261220_signature.sql`. Voir `docs/DROITS.md`, « Signature des documents ».

## 2.2.1 (données des documents édités)

- Identité du cabinet : un champ vide d'« Identité de l'employeur » est repris de l'Académie quand elle le connaît. Raison sociale « Synergie Sahel », ville de signature « N'Djamena », signataire : la personne active au rôle de gérante, avec sa civilité et son nom de la fiche Équipe, en qualité de « Gérante ». Une valeur saisie prime toujours ; le signataire saisi n'est jamais complété par celui de l'Académie. Les champs vides du formulaire affichent en grisé la valeur reprise (`src/core/cabinet.js`).
- Blocage : une information manquante devient une marque « [À compléter : libellé] ». Tant qu'il en reste une, le document n'est pas produit : la liste des informations à compléter remplace l'aperçu, avec un bouton qui ouvre l'identité de l'employeur. Couvre attestations, certificats, contrats, avenants, lettres de fin de contrat, lettres d'offre, bulletins et états d'honoraires.
- Département : les bureaux portent le titre de leur responsable ; le document cite le domaine (« Stratégie et partenariats », « Programmes », « Gérance » pour le bureau de la gérante) et non l'intitulé d'un poste. Même correction sur le bulletin de paie et pour le pôle du contrat quand la fiche Équipe n'en donne pas.
- Dates : « 1<sup>er</sup> » en exposant dans les documents ; durée d'un stage en mois entiers quand les dates tombent juste (du 1er juillet au 31 décembre : six mois, et non 184 jours).
- Dates vides des contrats, avenants, lettres et bulletins, type de contrat du bulletin : ils affichaient « – » ou rien sans bloquer, ils bloquent désormais. Un bulletin déjà numéroté rouvert avec une information devenue manquante affiche la liste au lieu du document.
- Tests : `tests/documents.test.js`.

## 2.2.0 (menu latéral et priorités de livraison)

### Menu latéral

- Les groupes du menu se replient : un seul groupe ouvert à la fois, celui de la rubrique affichée s'ouvre à chaque changement de rubrique. Un groupe replié affiche la somme de ses compteurs et un point marque le groupe de la page en cours.
- Champ « Rechercher une rubrique » en tête du menu (touche « / ») : filtre sans tenir compte des accents, Entrée ouvre la première rubrique trouvée, Échap efface.
- Ouverture animée, rubriques repliées hors de la tabulation (`inert`), titres de groupe en boutons avec `aria-expanded`. Sous 860 px, le menu reste la ligne défilante actuelle.

### Priorités de livraison

- L'équipe de direction (Gérante, Direction, Responsable de bureau) porte aussi une priorité de livraison, en tête du tableau et avec sa fonction sous le nom ; le bloc d'accueil compte la direction avec les senior associates.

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
