-- Scénarios de la comptabilité (migration 20261225090000). Données fictives ; « assoc_recrut » reçoit la section comptabilite.
update academie.docs set data = data || '{"sections":["recrutement","comptabilite"]}' where path = 'acces/assoc_recrut';
insert into tests.scenarios values ('C01',$t$Réglages : créés par la direction$t$,$t$ok$t$,
  coalesce(tests.agir('direction', $q$insert into academie.docs(path,data) values ('compta/main','{"comptes":[{"id":"bq","nom":"Banque","num":"521","solde":1000000,"du":"2026-07-01"},{"id":"ca","nom":"Caisse","num":"571","solde":0,"du":"2026-07-01"}]}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C02',$t$Réglages : non modifiables par la section comptabilité$t$,$t$refusé : La comptabilité propose une fiche de bailleur, la gérante la valide ; les autres réglages reviennent à la direction ou à la gérante.$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"seuil":1}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C03',$t$Lecture des réglages : gerante$t$,$t$1$t$,
  coalesce(tests.agir('gerante', $q$select count(*)::text from academie.docs where path='compta/main'$q$), 'refusé'));
insert into tests.scenarios values ('C04',$t$Lecture des réglages : direction$t$,$t$1$t$,
  coalesce(tests.agir('direction', $q$select count(*)::text from academie.docs where path='compta/main'$q$), 'refusé'));
insert into tests.scenarios values ('C05',$t$Lecture des réglages : assoc_recrut$t$,$t$1$t$,
  coalesce(tests.agir('assoc_recrut', $q$select count(*)::text from academie.docs where path='compta/main'$q$), 'refusé'));
insert into tests.scenarios values ('C06',$t$Lecture des réglages : rh$t$,$t$0$t$,
  coalesce(tests.agir('rh', $q$select count(*)::text from academie.docs where path='compta/main'$q$), 'refusé'));
insert into tests.scenarios values ('C07',$t$Lecture des réglages : resp_bureau$t$,$t$0$t$,
  coalesce(tests.agir('resp_bureau', $q$select count(*)::text from academie.docs where path='compta/main'$q$), 'refusé'));
insert into tests.scenarios values ('C08',$t$Lecture des réglages : associate$t$,$t$0$t$,
  coalesce(tests.agir('associate', $q$select count(*)::text from academie.docs where path='compta/main'$q$), 'refusé'));
insert into tests.scenarios values ('C09',$t$RH et support ne saisit pas$t$,$t$refusé : new row violates row-level security policy for table "docs"$t$,
  coalesce(tests.agir('rh', $q$insert into academie.docs(path,data) values ('tresorerie/d1','{"date":"2026-11-10","sens":"decaissement","compte":"bq","montant":50000,"categorie":"622","mode":"Virement","libelle":"Loyer"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C10',$t$Décaissement saisi par la comptabilité$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/d1','{"date":"2026-11-10","sens":"decaissement","compte":"bq","montant":50000,"categorie":"622","mode":"Virement","libelle":"Loyer"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C11',$t$Décaissement : statut forcé à la saisie$t$,$t$1$t$,
  coalesce(tests.agir('assoc_recrut', $q$select count(*)::text from academie.docs where path='tresorerie/d1' and data->>'statut'='À valider' and data->>'saisiPar'='{uid}'$q$), 'refusé'));
insert into tests.scenarios values ('C12',$t$Décaissement : la comptabilité ne valide pas$t$,$t$refusé : Un paiement, un virement ou une annulation est validé par la gérante ou la direction.$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/d1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C13',$t$Décaissement : changer le montant en validant$t$,$t$refusé : Seule la personne qui a saisi cette opération la modifie, avant toute signature. Refusez-la avec un motif pour la faire corriger.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Validée","montant":60000}' where path='tresorerie/d1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C14',$t$Décaissement : devenir un encaissement$t$,$t$refusé : Le sens d'une opération ne change pas : supprimez-la et saisissez-la de nouveau.$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"sens":"encaissement"}' where path='tresorerie/d1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C15',$t$Décaissement : validé par la gérante$t$,$t$ok$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/d1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C16',$t$Opération validée : montant$t$,$t$refusé : Une opération validée ne se modifie plus : annulez-la par une opération inverse.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"montant":1}' where path='tresorerie/d1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C17',$t$Opération validée : suppression$t$,$t$refusé : Une opération validée ne se supprime pas : annulez-la par une opération inverse.$t$,
  coalesce(tests.agir('gerante', $q$delete from academie.docs where path='tresorerie/d1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C18',$t$Opération validée : pointage$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"pointeLe":"2026-11-30"}' where path='tresorerie/d1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C19',$t$Double validation : la direction ne valide pas sa saisie$t$,$t$refusé : Enregistrez d'abord l'opération : une autre personne la valide ensuite.$t$,
  coalesce(tests.agir('direction', $q$insert into academie.docs(path,data) values ('tresorerie/d2','{"date":"2026-11-10","sens":"decaissement","compte":"bq","montant":50000,"categorie":"622","mode":"Virement","libelle":"Loyer","statut":"Validée"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C20',$t$Direction : saisie simple$t$,$t$ok$t$,
  coalesce(tests.agir('direction', $q$insert into academie.docs(path,data) values ('tresorerie/d2','{"date":"2026-11-10","sens":"decaissement","compte":"bq","montant":50000,"categorie":"622","mode":"Virement","libelle":"Loyer"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C21',$t$Direction : validation de sa saisie$t$,$t$refusé : Double validation : une autre personne que celle qui a saisi doit valider.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/d2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C22',$t$Gérante : saisie et validation seule$t$,$t$refusé : Enregistrez d'abord l'opération : une autre personne la valide ensuite.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('tresorerie/d3','{"date":"2026-11-10","sens":"decaissement","compte":"bq","montant":50000,"categorie":"622","mode":"Virement","libelle":"Loyer","statut":"Validée"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C23',$t$Montant décimal$t$,$t$refusé : Le montant est un nombre entier de FCFA, supérieur à zéro.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('tresorerie/d4','{"date":"2026-11-10","sens":"decaissement","compte":"bq","montant":10.5,"categorie":"622","mode":"Virement","libelle":"Loyer"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C24',$t$Compte inconnu$t$,$t$refusé : Compte de trésorerie inconnu.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('tresorerie/d4','{"date":"2026-11-10","sens":"decaissement","compte":"zz","montant":50000,"categorie":"622","mode":"Virement","libelle":"Loyer"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C25',$t$Virement vers le même compte$t$,$t$refusé : Un virement va d'un compte de trésorerie à un autre.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('tresorerie/d4','{"date":"2026-11-11","sens":"virement","compte":"bq","vers":"bq","montant":5}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C26',$t$Virement$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/v1','{"date":"2026-11-11","sens":"virement","compte":"bq","vers":"ca","montant":20000}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C27',$t$Annulation : montant différent$t$,$t$refusé : L'annulation doit reprendre exactement l'opération d'origine, en sens inverse.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/a1','{"date":"2026-11-10","sens":"encaissement","compte":"bq","montant":49000,"categorie":"622","libelle":"Loyer","annule":"d1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C28',$t$Annulation$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/a1','{"date":"2026-11-10","sens":"encaissement","compte":"bq","montant":50000,"categorie":"622","mode":"Virement","libelle":"Loyer","annule":"d1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C29',$t$Annulation : une seule fois$t$,$t$refusé : Cette opération est déjà annulée.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/a2','{"date":"2026-11-10","sens":"encaissement","compte":"bq","montant":50000,"categorie":"622","mode":"Virement","libelle":"Loyer","annule":"d1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C30',$t$Facture client$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('factures/f1','{"type":"client","numero":"F-1","tiers":"Client fictif","date":"2026-11-05","echeance":"2026-12-05","ht":100000,"tva":0,"categorie":"706"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C31',$t$Facture sans tiers$t$,$t$refusé : La facture demande un tiers, un numéro et une catégorie.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('factures/f2','{"type":"client","numero":"F-1","tiers":"","date":"2026-11-05","echeance":"2026-12-05","ht":100000,"tva":0,"categorie":"706"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C32',$t$Encaissement de la facture$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/e1','{"date":"2026-11-20","sens":"encaissement","compte":"bq","montant":40000,"facture":"f1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C33',$t$Facture payée : montant$t$,$t$refusé : Cette facture a un paiement ou se trouve dans une période close : seuls l'échéance, l'objet et la pièce changent.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"ht":1}' where path='factures/f1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C34',$t$Facture payée : suppression$t$,$t$refusé : Cette facture a un paiement ou se trouve dans une période close : saisissez un avoir.$t$,
  coalesce(tests.agir('gerante', $q$delete from academie.docs where path='factures/f1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C35',$t$Écriture déséquilibrée$t$,$t$refusé : L'écriture n'est pas équilibrée.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('ecritures/o1','{"date":"2026-11-30","libelle":"OD","lignes":[{"compte":"622","debit":10,"credit":0},{"compte":"408","debit":0,"credit":9}]}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C36',$t$Écriture équilibrée$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('ecritures/o1','{"date":"2026-11-30","libelle":"OD","lignes":[{"compte":"622","debit":10,"credit":0},{"compte":"408","debit":0,"credit":10}]}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C37',$t$Bien : entrée$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('immobilisations/i1','{"nom":"Ordinateur","compte":"2442","valeur":600000,"service":"2026-11-01","duree":3}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C38',$t$Bien : compte hors classe 2$t$,$t$refusé : Le bien demande un nom, un compte de classe 2, une valeur, une date de mise en service et une durée.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('immobilisations/i2','{"nom":"Ordinateur","compte":"622","valeur":600000,"service":"2026-11-01","duree":3}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C39',$t$Bien : sortie par la comptabilité$t$,$t$refusé : La sortie d'un bien est décidée par la gérante ou la direction.$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"sortie":{"date":"2026-12-10","motif":"Vol"}}' where path='immobilisations/i1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C40',$t$Prévision sans montant$t$,$t$refusé : Une prévision demande un sens, un montant entier et une date.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('previsions/p1','{"sens":"encaissement","du":"2027-01-01"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C41',$t$Prévision$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('previsions/p1','{"sens":"encaissement","du":"2027-01-01","montant":5}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C42',$t$Clôture avec un décaissement en attente$t$,$t$refusé : Des opérations de cette période attendent encore une validation.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"clotureAu":"2026-11-30"}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C43',$t$Suppression du décaissement en attente$t$,$t$ok$t$,
  coalesce(tests.agir('direction', $q$delete from academie.docs where path='tresorerie/d2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C43a',$t$Virement et annulation en attente : clôture refusée$t$,$t$refusé : Des opérations de cette période attendent encore une validation.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"clotureAu":"2026-11-30"}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C43b',$t$Virement validé par la gérante$t$,$t$ok$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/v1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C43c',$t$Annulation validée par la gérante$t$,$t$ok$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/a1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C44',$t$Clôture dans le futur$t$,$t$refusé : La clôture porte sur une date passée.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"clotureAu":"2099-01-01"}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C45',$t$Clôture par la gérante$t$,$t$ok$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"clotureAu":"2026-11-30"}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C46',$t$Période close : opération$t$,$t$refusé : Cette période est close.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('tresorerie/z1','{"date":"2026-11-10","sens":"decaissement","compte":"bq","montant":50000,"categorie":"622","mode":"Virement","libelle":"Loyer"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C47',$t$Période close : facture$t$,$t$refusé : Cette période est close.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('factures/z1','{"type":"client","numero":"F-1","tiers":"Client fictif","date":"2026-11-05","echeance":"2026-12-05","ht":100000,"tva":0,"categorie":"706"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C48',$t$Période close : écriture$t$,$t$refusé : Cette période est close.$t$,
  coalesce(tests.agir('gerante', $q$delete from academie.docs where path='ecritures/o1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C49',$t$Période close : valeur du bien$t$,$t$refusé : Ce bien a des amortissements dans une période close : sa valeur, sa durée et ses dates ne changent plus.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"valeur":1}' where path='immobilisations/i1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C50',$t$Période close : bien supprimé$t$,$t$refusé : Ce bien a des amortissements dans une période close : sortez-le du registre au lieu de le supprimer.$t$,
  coalesce(tests.agir('gerante', $q$delete from academie.docs where path='immobilisations/i1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C51',$t$Période close : lieu du bien$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"lieu":"Am-Timan"}' where path='immobilisations/i1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C52',$t$Période close : solde de départ$t$,$t$refusé : Le solde de départ de ce compte est dans une période close.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"comptes":[{"id":"bq","nom":"Banque","num":"521","solde":5,"du":"2026-07-01"},{"id":"ca","nom":"Caisse","num":"571","solde":0,"du":"2026-07-01"}]}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C53',$t$Sortie du bien par la direction$t$,$t$ok$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"sortie":{"date":"2026-12-10","motif":"Vol"}}' where path='immobilisations/i1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C54',$t$Réouverture par la direction$t$,$t$refusé : La gérante clôt la période, après avoir relu le rapprochement et la balance.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"clotureAu":""}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C55',$t$Réouverture par la gérante$t$,$t$ok$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"clotureAu":""}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C56',$t$Compte utilisé retiré$t$,$t$refusé : Ce compte de trésorerie a des opérations : il ne se supprime pas.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"comptes":[{"id":"bq","nom":"Banque","num":"521","solde":1000000,"du":"2026-07-01"}]}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('C57',$t$Réglages : suppression$t$,$t$refusé$t$,
  coalesce(tests.agir('gerante', $q$delete from academie.docs where path='compta/main' returning 'ok'$q$), 'refusé'));

-- Achats, modes de paiement, règles des bailleurs et documents codés
insert into tests.scenarios values ('H01',$t$Règles : la direction ne les change pas$t$,$t$refusé : Seule la gérante change les règles d'achat et de paiement.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"regles":{"paliers":[{"jusqua":50000,"qui":"comptable"},{"jusqua":200000,"qui":"direction"},{"qui":"gerante"}],"especesMax":50000,"offresDes":500000,"offresNb":3,"pieces":["Facture"],"bailleurs":[{"id":"b1","nom":"Bailleur fictif","modes":["Virement"],"offresDes":100000,"offresNb":2,"pieces":["Autocertification"]}]}}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H02',$t$Règles : enregistrées par la gérante$t$,$t$ok$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"regles":{"paliers":[{"jusqua":50000,"qui":"comptable"},{"jusqua":200000,"qui":"direction"},{"qui":"gerante"}],"especesMax":50000,"offresDes":500000,"offresNb":3,"pieces":["Facture"],"bailleurs":[{"id":"b1","nom":"Bailleur fictif","modes":["Virement"],"offresDes":100000,"offresNb":2,"pieces":["Autocertification"]}]}}' where path='compta/main' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H03',$t$Bien payé sans achat$t$,$t$refusé : Un bien ou un consommable se paie sur un achat autorisé : passez par Achats.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('tresorerie/h1','{"date":"2026-12-10","sens":"decaissement","compte":"bq","montant":50,"categorie":"2442","mode":"Virement"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H04',$t$Espèces depuis la banque$t$,$t$refusé : Indiquez le mode de paiement, cohérent avec le compte : virement ou chèque (banque), espèces (caisse), mobile money.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('tresorerie/h1','{"date":"2026-12-10","sens":"decaissement","compte":"bq","montant":50,"categorie":"622","mode":"Espèces"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H05',$t$Espèces au-dessus du plafond$t$,$t$refusé : Ce montant dépasse le plafond des paiements en espèces.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('tresorerie/h1','{"date":"2026-12-10","sens":"decaissement","compte":"ca","montant":50001,"categorie":"622","mode":"Espèces"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H06',$t$Achat : créé déjà autorisé$t$,$t$refusé : Un achat commence par une demande.$t$,
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('achats/p1','{"objet": "Papier", "motif": "Besoin du bureau", "categorie": "6055", "mode": "Virement", "montant": 40000, "lignes": [{"lib": "Ramette", "qte": 1, "pu": 40000}], "statut": "Autorisée"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H07',$t$Achat : montant différent du total$t$,$t$refusé : Le montant de l'achat doit être celui de l'offre retenue, ou le total des articles.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('achats/p1','{"objet": "Papier", "motif": "Besoin du bureau", "categorie": "6055", "mode": "Virement", "montant": 40000, "lignes": [{"lib": "x", "qte": 1, "pu": 1}]}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H08',$t$Achat : demande$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('achats/p1','{"objet": "Papier", "motif": "Besoin du bureau", "categorie": "6055", "mode": "Virement", "montant": 40000, "lignes": [{"lib": "Ramette", "qte": 1, "pu": 40000}]}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H09',$t$Achat : numéro donné par la base$t$,$t$1$t$,
  coalesce(tests.agir('assoc_recrut', $q$select count(*)::text from academie.docs where path='achats/p1' and data->>'numero' ~ '^ACH-\d{4}-001$'$q$), 'refusé'));
insert into tests.scenarios values ('H10',$t$Achat : la personne qui demande autorise$t$,$t$refusé : Double validation : une personne qui a préparé ou modifié la demande ne l'autorise pas. Celle de la gérante revient à la direction.$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"statut":"Autorisée"}' where path='achats/p1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H11',$t$Achat : changé en autorisant$t$,$t$refusé : Le contenu d'un achat ne change qu'à l'état de demande. Enregistrez-le d'abord, puis changez son état.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Autorisée","montant":1}' where path='achats/p1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H12',$t$Achat : autorisé par la direction$t$,$t$ok$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Autorisée"}' where path='achats/p1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H13',$t$Paiement avant réception$t$,$t$refusé : Un achat se paie après sa réception, sauf avance prévue dans la demande.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/h2','{"date":"2026-12-10","sens":"decaissement","compte":"bq","montant":40000,"categorie":"6055","mode":"Virement","achat":"p1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H14',$t$Achat : réception sans commande$t$,$t$refusé : Cet achat ne peut pas passer de « Autorisée » à « Reçue ».$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"statut":"Reçue"}' where path='achats/p1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H15',$t$Achat : commande$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"statut":"Commandée","commande":{"date":"2026-12-05"}}' where path='achats/p1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H16',$t$Achat : réception non conforme$t$,$t$refusé : La réception demande une date après la commande et un contrôle conforme.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"statut":"Reçue","reception":{"date":"2026-12-08"}}' where path='achats/p1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H17',$t$Achat : réception$t$,$t$ok$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"statut":"Reçue","reception":{"date":"2026-12-08","conforme":true}}' where path='achats/p1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H18',$t$Paiement : autre mode que celui autorisé$t$,$t$refusé : L'achat a été autorisé avec un autre mode de paiement : Virement.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/h2','{"date":"2026-12-10","sens":"decaissement","compte":"bq","montant":40000,"categorie":"6055","mode":"Chèque","achat":"p1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H19',$t$Paiement au-dessus du montant autorisé$t$,$t$refusé : Ce paiement dépasse le montant autorisé de l'achat.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/h2','{"date":"2026-12-10","sens":"decaissement","compte":"bq","montant":40001,"categorie":"6055","mode":"Virement","achat":"p1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H20',$t$Paiement saisi$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/h2','{"date":"2026-12-10","sens":"decaissement","compte":"bq","montant":40000,"categorie":"6055","mode":"Virement","achat":"p1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H21',$t$Second paiement du même achat$t$,$t$refusé : Ce paiement dépasse le montant autorisé de l'achat.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/h3','{"date":"2026-12-10","sens":"decaissement","compte":"bq","montant":1,"categorie":"6055","mode":"Virement","achat":"p1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H22',$t$Paiement validé sans la facture$t$,$t$refusé : Pièce manquante dans le dossier d'achat : Facture.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/h2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H23',$t$Dossier : facture jointe$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"pieces":{"Facture":{"le":"2026-12-09"}}}' where path='achats/p1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H24',$t$Paiement validé$t$,$t$ok$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/h2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H25',$t$Achat payé : rouvert$t$,$t$refusé : Cet achat ne peut pas passer de « Reçue » à « Demande ».$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"statut":"Demande"}' where path='achats/p1' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H26',$t$Achat de 150 000 : demande$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('achats/p2','{"objet": "Papier", "motif": "Besoin du bureau", "categorie": "6055", "mode": "Chèque", "montant": 150000, "lignes": [{"lib": "Ramette", "qte": 1, "pu": 150000}], "bailleur": "b1"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H27',$t$Achat : comptable, sa propre demande$t$,$t$refusé : Double validation : une personne qui a préparé ou modifié la demande ne l'autorise pas. Celle de la gérante revient à la direction.$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"statut":"Autorisée"}' where path='achats/p2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H28',$t$Bailleur : mode refusé$t$,$t$refusé : Ce bailleur n'accepte pas ce mode de paiement.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Autorisée"}' where path='achats/p2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H29',$t$Achat corrigé$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"mode":"Virement"}' where path='achats/p2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H30',$t$Bailleur : offres manquantes$t$,$t$refusé : Il faut 2 offres pour ce montant, ou une dérogation écrite, accordée par la gérante.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Autorisée"}' where path='achats/p2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H31',$t$Offres ajoutées, la plus chère retenue$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"offres":[{"fournisseur":"A","montant":150000},{"fournisseur":"B","montant":140000}],"retenue":0}' where path='achats/p2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H32',$t$Offre la plus chère sans raison$t$,$t$refusé : L'offre retenue n'est pas la moins chère : écrivez pourquoi.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Autorisée"}' where path='achats/p2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H33',$t$Raison écrite$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$update academie.docs set data = data || '{"justification":"Délai plus court"}' where path='achats/p2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H34',$t$Achat du bailleur autorisé$t$,$t$ok$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Autorisée"}' where path='achats/p2' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H35',$t$Achat de 300 000 : demande$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('achats/p3','{"objet": "Papier", "motif": "Besoin du bureau", "categorie": "6055", "mode": "Virement", "montant": 300000, "lignes": [{"lib": "Ramette", "qte": 1, "pu": 300000}]}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H36',$t$Achat de 300 000 : direction$t$,$t$refusé : Ce montant est autorisé par la gérante.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Autorisée"}' where path='achats/p3' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H37',$t$Achat de 300 000 : gérante$t$,$t$ok$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"statut":"Autorisée"}' where path='achats/p3' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H38',$t$Facture de consommable sans achat$t$,$t$refusé : La facture d'un bien ou d'un consommable se rattache à un achat autorisé.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('factures/h1','{"type":"fournisseur","numero":"A","tiers":"Papeterie fictive","date":"2026-12-06","echeance":"2026-12-30","ht":10,"tva":0,"categorie":"6055"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H39',$t$Facture au-dessus de l'achat$t$,$t$refusé : Les factures dépassent le montant autorisé de l'achat.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('factures/h1','{"type":"fournisseur","numero":"A","tiers":"Papeterie fictive","date":"2026-12-06","echeance":"2026-12-30","ht":300001,"tva":0,"categorie":"6055","achat":"p3"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H40',$t$Facture rattachée$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('factures/h1','{"type":"fournisseur","numero":"A","tiers":"Papeterie fictive","date":"2026-12-06","echeance":"2026-12-30","ht":300000,"tva":0,"categorie":"6055","achat":"p3"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H41',$t$Achat : lecture par RH sans section$t$,$t$0$t$,
  coalesce(tests.agir('rh', $q$select count(*)::text from academie.docs where col='achats'$q$), 'refusé'));
insert into tests.scenarios values ('H42',$t$Document : code absent du texte$t$,$t$refusé : Le document doit porter son titre et son code de vérification.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('pieces/SS-7K4Q-M2XR-9ABC','{"titre":"Bon","html":"<p>x</p>"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H43',$t$Document : code mal formé$t$,$t$refusé : Code de vérification invalide.$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('pieces/abc','{"titre":"Bon","html":"<p>abc</p>"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H44',$t$Document édité$t$,$t$ok$t$,
  coalesce(tests.agir('assoc_recrut', $q$insert into academie.docs(path,data) values ('pieces/SS-7K4Q-M2XR-9ABC','{"titre":"Bon","html":"<p>SS-7K4Q-M2XR-9ABC</p>","par":"faux"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H45',$t$Document : auteur et empreinte donnés par la base$t$,$t$1$t$,
  coalesce(tests.agir('gerante', $q$select count(*)::text from academie.docs where path='pieces/SS-7K4Q-M2XR-9ABC' and data->>'par' <> 'faux' and data->>'empreinte' = encode(sha256(convert_to(data->>'html','UTF8')),'hex')$q$), 'refusé'));
insert into tests.scenarios values ('H46',$t$Document : modification$t$,$t$refusé : Un document édité ne se modifie pas et ne se supprime pas.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"titre":"Autre"}' where path='pieces/SS-7K4Q-M2XR-9ABC' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H47',$t$Document : suppression$t$,$t$refusé$t$,
  coalesce(tests.agir('gerante', $q$delete from academie.docs where path='pieces/SS-7K4Q-M2XR-9ABC' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('H48',$t$Bien : numéro donné par la base$t$,$t$1$t$,
  coalesce(tests.agir('gerante', $q$select count(*)::text from academie.docs where path='immobilisations/i1' and data->>'numero' ~ '^IMM-\d{4}-001$'$q$), 'refusé'));
