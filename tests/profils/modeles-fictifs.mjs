/* Modèles de contrat fictifs : le texte réel n'est pas dans ce dépôt public. */
const champs = [
  { id: "categorie", g: "Poste", lib: "Catégorie et échelon", t: "texte" },
  { id: "nationalite", g: "Personne", lib: "Nationalité", t: "texte" },
  { id: "primes", g: "Contrat", lib: "Primes et indemnités", t: "long" },
  { id: "remplacement", g: "Contrat", lib: "Remplacement d'une personne", t: "choix", d: "Non", c: ["Non", "Oui"] },
  { id: "terme", g: "Contrat", lib: "Terme", t: "choix", d: "Précis", c: ["Précis", "Imprécis"] },
  { id: "evenement", g: "Contrat", lib: "Événement", t: "texte", si: "terme=Imprécis" },
  { id: "visa", g: "Contrat", lib: "Visa", t: "choix", c: ["Obligatoire", "Dispensé"] },
  { id: "visaFinancier", g: "Signature", lib: "Visa financier", t: "texte", d: "sans objet" },
];
const base = { version: "essai", maj: "2027-01-01", controles: [{ point: "Point fictif", regle: "Règle fictive" }] };
export const MODELES_FICTIFS = {
  cdd: {
    ...base,
    titre: "Contrat fictif à durée déterminée",
    champs,
    texte: `Contrat n° {{numero}}
**{{nom}}**, né{{e}}, de nationalité {{nationalite}}.
## Article 1. Fictif
Poste : {{poste}}, {{categorie}}. Salaire de {{salaire}}[[primes:, plus {{primes}}]].
[[terme=Précis:Du {{debut}} au {{fin}}, soit {{dureeMois}}.]]
[[terme=Imprécis:Jusqu'à {{evenement}}.]]
[[teletravail:Télétravail : {{teleJours}} jours.]]
[[visa=Obligatoire:Visa du {{_}}.]][[visa=Dispensé:Sans visa.]]
- premier point
- second point
@clauses
Fait à {{ville}}, le {{aujourdhui}}.
@signatures Le Salarié
@page
# Annexe 1
|: Poste | {{poste}}
|= Texte | Version
| Texte fictif | 1
@page
@inclure avenant`,
  },
  avenant: {
    ...base,
    controles: [],
    titre: "Avenant fictif",
    champs: [
      { id: "contratRef", g: "Contrat", lib: "Contrat renouvelé", t: "texte" },
      { id: "visa", g: "Contrat", lib: "Visa", t: "choix", c: ["Obligatoire", "Dispensé"] },
      { id: "visaFinancier", g: "Signature", lib: "Visa financier", t: "texte", d: "sans objet" },
    ],
    texte: `Avenant {{numero}} au contrat {{contratRef}}, du {{debutAv}} au {{finAv}}, total {{total}}.
[[visa=Obligatoire:Visa.]][[visa=Dispensé:Sans visa.]]
Fait à {{ville}}.
@signatures Le Salarié`,
  },
  consultant: {
    ...base,
    titre: "Contrat fictif de consultant",
    champs: [
      { id: "livrables", g: "Annexe 1", lib: "Livrables", t: "long" },
      { id: "nbJours", g: "Contrat", lib: "Nombre de jours au plus", t: "nombre", si: "honoraires=temps" },
      { id: "visaFinancier", g: "Signature", lib: "Visa financier", t: "texte", d: "sans objet" },
    ],
    texte: `[[honoraires=forfait:Forfait de {{montantForfait}}.]]
[[honoraires=temps:{{tarifJour}} par jour, {{plafond}} au plus.]]
@livrables
@signatures Le Consultant
@page
# Annexe
@zones Le Consultant ; Validé pour Synergie Sahel`,
  },
  prestation: {
    ...base,
    titre: "Contrat fictif de prestation",
    champs: [
      { id: "denomination", g: "Entreprise", lib: "Dénomination", t: "texte" },
      { id: "representantEntreprise", g: "Entreprise", lib: "Représentant", t: "texte" },
      { id: "bordereau", g: "Prix", lib: "Bordereau des prix", t: "long" },
      { id: "montantTaxes", g: "Prix", lib: "Montant des taxes", t: "nombre", d: "0" },
      { id: "echeancier", g: "Prix", lib: "Échéancier de paiement", t: "long" },
      { id: "visaFinancier", g: "Signature", lib: "Visa financier", t: "texte", d: "sans objet" },
    ],
    texte: `{{denomination}} : {{prixHT}} hors taxes.
@bordereau
@echeancier
@signatures Pour le Prestataire`,
  },
};
MODELES_FICTIFS.cdi = { ...MODELES_FICTIFS.cdd, titre: "Contrat fictif à durée indéterminée" };
