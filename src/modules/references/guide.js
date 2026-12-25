/**
 * Références · mode d'emploi
 * Mode d'emploi de l'Académie.
 */
import { pathOf } from "../../config/navigation.js";
import { head } from "../../ui/page-header.js";

export function vGuide() {
  return (
    head("Mode d'emploi", "Qui fait quoi dans l'académie.") +
    `<p class="sub" style="margin-bottom:24px">Dans une rubrique, les onglets ouvrent chaque sous-page. Sur ordinateur, les touches gauche et droite passent de l'une à l'autre ; sur téléphone, un glissement ou les flèches.</p>
  <div class="grid2">
  <div class="panel"><h3>Consultant</h3><p>Chaque mois, suivre les formations en ligne (jour 1), puis l'atelier interne (jour 2). Dans <a href="${pathOf("fiche")}" data-go="fiche">Fiche consultant</a>, choisir son nom, passer chaque élément à « Terminé », saisir la date et indiquer si l'attestation est déposée.</p></div>
  <div class="panel"><h3>Senior associate et coach</h3><p>Noter de 1 à 4 les livrables des ateliers avec la grille du toolkit. Lire le diagnostic automatique avant chaque entretien et fixer un plan de rattrapage pour tout feu rouge. Suivre son équipe dans le tableau « Par coach ».</p></div>
  <div class="panel"><h3>Direction</h3><p>Tenir à jour l'équipe et les paramètres (dates, pondérations, seuils). Vérifier le contrôle qualité chaque mois et repérer les modules dont plus de 30 % des notes sont à 1 ou 2 : c'est le module qu'il faut revoir.</p></div>
  <div class="panel"><h3>Ressources humaines</h3><p>La direction conduit les recrutements : voie directe, justifiée par écrit, ou processus normal avec test, entretiens et séance de problem solving. Chaque consultant déclare sa semaine (présentiel, télétravail, terrain), au besoin avec « Recopier semaine », qui reprend la précédente avant l'enregistrement, et dépose ses demandes de congé ou d'absence selon l'article 11 du règlement intérieur. La direction approuve, tient les fiches contractuelles, produit contrats, avenants, lettres de fin et certificats de travail, et suit les fins de contrat. La suite de chaque contrat se décide dans <a href="${pathOf("renouvellement")}" data-go="renouvellement">Renouvellements</a>, réservé à la gérante et à la direction ; la notification et la procédure de sortie se tiennent dans <a href="${pathOf("fins")}" data-go="fins">Fins de contrat</a>.</p></div>
  <div class="panel"><h3>Actions de la semaine</h3><p>Chaque lundi, chaque consultant inscrit ses actions de la semaine, avec une échéance et les liens vers les documents de travail. Il met à jour le statut au fil de la semaine. Le vendredi, chaque responsable de bureau passe la liste en revue : ce qui n'est pas fini est reporté, ce qui est bloqué est traité. Une action peut porter un courriel prérempli, qui s'ouvre dans Gmail, Outlook ou la messagerie de l'appareil.</p></div>
  <div class="panel"><h3>Comptabilité</h3><p>La comptabilité saisit chaque opération dans <a href="${pathOf("tresorerie")}" data-go="tresorerie">Trésorerie</a> avec son mode de paiement et sa pièce ; la direction ou la gérante valide les décaissements. Chaque mois : rapprocher chaque compte de son relevé, passer les écritures de paie, vérifier la balance, puis clore le mois dans Comptes.</p></div>
  <div class="panel"><h3>Achats et biens</h3><p>Un bien ou un consommable passe toujours par <a href="${pathOf("achats")}" data-go="achats">Achats</a> : demande, offres, autorisation, commande, réception, facture, paiement. Les seuils et les pièces viennent des règles du cabinet et du bailleur. Chaque document édité porte un code, que l'onglet « Vérifier un document » contrôle. Les biens reçus s'inscrivent dans Immobilisations.</p></div>
  <div class="panel"><h3>Prestataires et bailleurs</h3><p>Chaque mois, ouvrir <a href="${pathOf("prestataires")}" data-go="prestataires">Prestataires</a> et préparer le mois. Pour chaque personne : enregistrer le rapport, le faire valider par la direction, éditer la facture, payer, puis classer la décharge signée. La comptabilité propose un bailleur ou un nouveau seuil, que la gérante valide, dans <a href="${pathOf("comptes")}" data-go="comptes">Comptes</a>, onglet Bailleurs.</p></div>
  <div class="panel"><h3>Accès</h3><p>Chaque consultant enregistre son propre suivi. La direction et les RH gèrent l'équipe, les paramètres et les documents. Les rôles se règlent dans <a href="${pathOf("acces")}" data-go="acces">Accès</a>.</p></div></div>
  <h2>Sources</h2><p class="sub">Les modules s'inspirent des méthodes publiées en conseil et en management : Minto ; Rasiel, The McKinsey Way ; Conn et McLean, Bulletproof Problem Solving ; Klein, HBR 2007 ; Rogers et Blenko, HBR 2006 (RAPID) ; Zelazny ; Whitmore ; Grove. Aucun contenu propriétaire n'est reproduit.</p>`
  );
}
