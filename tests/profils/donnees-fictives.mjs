/**
 * Jeu de données entièrement fictif pour vérifier l'affichage selon le profil
 * (captures de la tâche T4). Aucun nom, aucune adresse ni aucun montant ne
 * vient de la base réelle. Les dates sont calculées à partir du jour courant.
 *
 * lisible() reproduit en JavaScript academie_prive.peut_lire
 * (supabase/migrations/20261219140000_droits_fonctions.sql) pour simuler ce
 * que la base renvoie à chaque rôle (tests/notes-manager.test.js s'en sert aussi).
 */
import { readFileSync } from "node:fs";
import { MODELES_FICTIFS } from "./modeles-fictifs.mjs";

const PLAN = JSON.parse(
  readFileSync(new URL("../../src/modules/formation/data/plan-index.json", import.meta.url), "utf8"),
).plan;

const iso = (d) => d.toISOString().slice(0, 10);
const jour = (n) => {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
const lundi = (s) => {
  const d = new Date(s + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return iso(d);
};
const AUJ = jour(0),
  SEM = lundi(AUJ),
  SEM_SUIV = lundi(jour(7)),
  MOIS = AUJ.slice(0, 7),
  DEBUT = "2026-07-01";

/* cid, nom, grade, bureau, coach, rôle (null : pas d'accès), relié à un compte */
const PERSONNES = [
  ["C01", "Hawa Démo", "Associate", "Bureau de la Gérante", "", "Gérante", true],
  ["C02", "Idriss Démo", "Senior Associate", "Responsable des programmes", "", "Direction", true],
  [
    "C03",
    "Nafissa Démo",
    "Senior Associate",
    "Responsable des programmes numériques",
    "C02",
    "Responsable de bureau",
    true,
  ],
  ["C04", "Youssouf Démo", "Associate", "Responsable support", "C01", "RH et support", true],
  ["C05", "Salma Démo", "Senior Associate", "Responsable des programmes numériques", "C03", "Senior Associate", true],
  ["C06", "Abakar Démo", "Associate", "Responsable des programmes numériques", "C05", "Associate", true],
  [
    "C07",
    "Zara Démo",
    "Implementation Associate",
    "Responsable des programmes numériques",
    "C06",
    "Implementation Associate",
    true,
  ],
  ["C08", "Moussa Démo", "Associate", "Responsable des programmes", "C03", "Stagiaire", true],
  ["C09", "Kaltouma Démo", "Associate", "Responsable des programmes numériques", "C03", "Associate", true],
  ["C10", "Ousmane Démo", "Senior Associate", "Responsable des programmes", "C02", "Senior Associate", true],
  ["C11", "Achta Démo", "Associate", "Responsable stratégie et partenariats", "C10", "Associate", true],
  ["C12", "Mahamat Démo", "Associate", "Responsable stratégie et partenariats", "C10", "Associate", false],
];
/* C04 tient aussi la comptabilité : profil « RH et support » avec la section. */
const SECTIONS = { C09: ["livraison"], C04: ["comptabilite"] };
const uidDe = (cid) => "00000000-0000-4000-8000-0000000000" + cid.slice(1).padStart(2, "0");
const mailDe = (nom) =>
  nom
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ /g, ".") + "@exemple.org";

function construire() {
  const D = {};
  const put = (p, v) => (D[p] = v);
  for (const [id, m] of Object.entries(MODELES_FICTIFS)) put("modeles/" + id, structuredClone(m));
  put("settings/main", {
    start: DEBUT,
    situation: "",
    simulation: true,
    daysPerMonth: 2,
    hoursPerDay: 8,
    wAch: 0.4,
    wQual: 0.4,
    wPonc: 0.2,
    noteMax: 4,
    thr: { ach: [0.85, 0.65], pon: [0.8, 0.6], note: [3, 2.5], ret: [1, 3], score: [75, 50], mois: [0.85, 0.65] },
    rh: { maxTele: 2, teamDay: "mar", alertRouge: 30, alertOrange: 90, congeAnnuel: 24 },
  });
  const map = {};
  PERSONNES.forEach(([cid, nom, grade, bureau, coach, role, relie], i) => {
    put("team/" + cid, {
      id: cid,
      civ: i % 2 ? "M." : "Mme",
      nom,
      grade,
      bureau,
      coach,
      email: mailDe(nom),
      entree: "2026-07-01",
      pole: "Programmes",
    });
    if (role) {
      const id = mailDe(nom).replace(/[@.]/g, "-");
      put("acces/" + id, {
        id,
        cid,
        nom,
        role,
        actif: true,
        email: mailDe(nom),
        uid: relie ? uidDe(cid) : "",
        createdAt: "2026-11-02T09:00:00Z",
        sections: SECTIONS[cid] || [],
      });
      if (relie) map[uidDe(cid)] = { cid, role, actif: true, sections: SECTIONS[cid] || [] };
    }
    /* Contrats : deux fins proches sans décision */
    const fin = { C06: jour(24), C11: jour(70) }[cid] || "2027-06-30";
    put("rh/" + cid, {
      cid,
      type: cid === "C08" ? "Contrat de consultant" : "Contrat à durée déterminée",
      start: "2026-07-01",
      end: fin,
      preavis: "15",
      poste: grade,
      lieu: "N'Djamena",
      regime: "Présentiel",
      immat: "fictif",
      remuneration: 100000,
      decision: "",
    });
    /* Parcours : mois écoulés presque tous terminés, quelques retards */
    const items = {};
    for (const e of PLAN.filter((e) => e.p === "Commun" || e.p === grade)) {
      const echeance = iso(new Date(Date.UTC(2026, 6 + e.m, 0)));
      if (echeance < AUJ) {
        const enRetard = (i + e.m + e.code.length) % 7 === 0;
        items[e.code] = enRetard
          ? { s: "En cours", at: echeance + "T10:00:00Z" }
          : {
              s: "Terminé",
              d: echeance,
              at: echeance + "T10:00:00Z",
              ...(e.type === "Module toolkit"
                ? { n: 2 + ((i + e.m) % 3), nat: echeance + "T12:00:00Z", l: "https://exemple.org/livrable" }
                : {}),
            };
      } else if (echeance.slice(0, 7) === MOIS && (i + e.code.length) % 2 === 0)
        items[e.code] = { s: "En cours", at: jour(-1) + "T08:00:00Z" };
    }
    put("progress/" + cid, { items });
    /* Présence de la semaine en cours et de la suivante */
    const jours = ["lun", "mar", "mer", "jeu", "ven"];
    for (const w of [SEM, SEM_SUIV])
      put(`presence/${cid}_${w}`, {
        cid,
        week: w,
        days: Object.fromEntries(jours.map((j, k) => [j, (i + k) % 5 === 0 ? "T" : (i + k) % 7 === 0 ? "M" : "P"])),
      });
    /* Actions de la semaine */
    const titres = [
      "Relire le rapport de mission",
      "Préparer l'atelier du mois",
      "Mettre à jour le tableau de suivi",
      "Envoyer la note au partenaire",
    ];
    const statuts = ["Terminé", "En cours", "À faire", "Bloqué"];
    /* Une action sur quatre n'a pas encore de projet, comme avant leur création. */
    const projets = ["alpha", "beta", "interne", ""];
    titres.slice(0, 2 + (i % 3)).forEach((t, k) =>
      put(`actions/a${cid}${k}`, {
        id: `a${cid}${k}`,
        cid,
        week: SEM,
        titre: t,
        statut: statuts[(i + k) % 4],
        echeance: jour(k - 2),
        priorite: "Normale",
        liens: [],
        note: "",
        createdAt: SEM + "T08:00:00Z",
        ...(projets[(2 * i + k) % 4] ? { projet: projets[(2 * i + k) % 4] } : {}),
      }),
    );
    /* Évaluation du cycle de décembre */
    const ESTAT = ["Fiche à remplir", "Fiche remise", "1x1 d'évaluation fait", "Examiné en comité", "Clos et signé"];
    put(`evaluations/2026-12_${cid}`, {
      id: `2026-12_${cid}`,
      cid,
      cycle: "2026-12",
      statut: ESTAT[i % 3],
      reviewer: coach || "C01",
      fonction: grade,
      recto: {},
      verso: {},
      comite: {},
      signe: {},
      actions: [],
    });
  });
  put("annuaire/main", { map, at: AUJ + "T00:00:00Z" });
  /* Projets : un responsable senior, un responsable associate, un projet interne, un projet clos */
  const projet = (id, nom, partenaire, responsable, echeance, statut = "Ouvert") =>
    put("projets/" + id, {
      nom,
      partenaire,
      responsable,
      responsableNom: PERSONNES.find((x) => x[0] === responsable)[1],
      echeance,
      statut,
      par: "Hawa Démo",
      parUid: uidDe("C01"),
      createdAt: jour(-30) + "T09:00:00Z",
    });
  projet("alpha", "Projet Alpha", "Bailleur fictif", "C05", jour(45));
  projet("beta", "Projet Beta", "Fondation fictive", "C06", jour(80));
  projet("interne", "Fonctionnement interne", "", "C01", "");
  projet("gamma", "Projet Gamma", "Client fictif A", "C10", jour(-20), "Clos");
  /* Congés : une demande en attente par niveau d'encadrement, plus des décisions */
  const conges = [
    ["l1", "C06", "Congé annuel", jour(9), jour(13), null],
    ["l2", "C07", "Autorisation d'absence", jour(4), jour(4), null],
    ["l3", "C09", "Congé annuel", jour(16), jour(20), null],
    ["l4", "C11", "Permission exceptionnelle", jour(-20), jour(-19), "Approuvée"],
    ["l5", "C06", "Congé annuel", jour(-40), jour(-36), "Approuvée"],
    ["l6", "C05", "Congé annuel", jour(-1), jour(3), "Approuvée"],
    ["l7", "C08", "Autorisation d'absence", jour(-10), jour(-10), "Refusée"],
    ["l8", "C04", "Congé annuel", jour(25), jour(29), null],
  ];
  for (const [id, cid, type, from, to, st] of conges) {
    put("leaves/" + id, {
      cid,
      type,
      from,
      to,
      motif: "Motif fictif",
      heures: null,
      urgence: false,
      createdAt: jour(-25) + "T09:00:00Z",
      permission: "",
    });
    if (st)
      put("leavedecisions/" + id, {
        status: st,
        par: "Manager fictif",
        role: "Associate",
        date: jour(-22),
        comment: "",
      });
  }
  /* Priorités de livraison des senior associates */
  const m = (k) => {
    const d = new Date(Date.UTC(2026, 6 + k, 1));
    return iso(d).slice(0, 7);
  };
  put("livraison/C05", {
    cid: "C05",
    priorite: "Lancer le module en ligne",
    indicateur: "Personnes inscrites",
    depart: "0",
    cible: "120",
    echeance: "2027-03-31",
    sens: "hausse",
    proba: "Vert-orange",
    justif: "Fictif",
    traj: { [m(4)]: 30, [m(5)]: 60 },
    reel: { [m(4)]: 34, [m(5)]: 62 },
  });
  put("livraison/C10", {
    cid: "C10",
    priorite: "Clôturer trois rapports",
    indicateur: "Rapports remis",
    depart: "0",
    cible: "3",
    echeance: "2027-01-31",
    sens: "hausse",
    proba: "Orange-rouge",
    justif: "Fictif",
    traj: { [m(4)]: 1, [m(5)]: 2 },
    reel: { [m(4)]: 1, [m(5)]: 1 },
  });
  put("livraison/C03", { cid: "C03", priorite: "", indicateur: "" });
  /* Paie du mois, demandes de connexion, validations */
  const MOIS_PREC = iso(new Date(Date.UTC(Number(MOIS.slice(0, 4)), Number(MOIS.slice(5)) - 2, 1))).slice(0, 7);
  for (const [cid] of PERSONNES) put(`paie/${cid}_${MOIS_PREC}`, { statut: "Envoyé", envoyeLe: MOIS_PREC + "-28" });
  put(`paie/C01_${MOIS}`, { statut: "Envoyé", envoyeLe: jour(-1) });
  put(`paie/C02_${MOIS}`, { statut: "Validé" });
  put(`paie/C03_${MOIS}`, { statut: "Brouillon" });
  /* Cas de démonstration : les vrais énoncés et corrigés ne figurent jamais dans ce dépôt public. */
  put("cas/PS1", {
    titre: "Démonstration : trois ateliers, une seule camionnette",
    grade: "Associate",
    comps: ["Résolution de problèmes", "Analyse quantitative"],
    statut: "En service",
    enonce:
      "Exemple de démonstration. Trois ateliers attendent leur matériel et une seule camionnette est libre deux jours.\n\nAtelier | Distance | Caisses\nNord | 40 km | 12\nEst | 90 km | 20\nSud | 25 km | 6\n\n1. Dans quel ordre livrer ?\n2. Que dire à l'atelier livré en dernier ?",
    corrige:
      "Le candidat compte les trajets et les caisses avant de proposer un ordre.\n\nIl prévient l'atelier livré en dernier.",
    infos: "La camionnette porte vingt caisses.",
    objection: "« L'atelier Est a appelé le premier. »",
    reperes: {
      4: "Chiffre, choisit et prévient.",
      3: "Choisit sans prévenir.",
      2: "Hésite entre deux ordres.",
      1: "Ne propose rien.",
    },
    maj: jour(-2) + "T09:00:00.000Z",
    par: "Hawa Démo",
    parUid: uidDe("C01"),
  });
  put("cas/PS2", {
    titre: "Démonstration : une salle réservée deux fois",
    grade: "Chef de projet",
    comps: ["Communication orale"],
    statut: "En service",
    enonce: "Exemple de démonstration. Deux équipes ont réservé la même salle à la même heure. Que proposez-vous ?",
    corrige: "Le candidat écoute les deux équipes puis propose une solution.",
    maj: jour(-5) + "T09:00:00.000Z",
    par: "Hawa Démo",
    parUid: uidDe("C01"),
  });
  put("cas/PS3", {
    titre: "Démonstration : un cas retiré",
    grade: "",
    comps: [],
    statut: "Retiré",
    enonce: "Exemple de démonstration.",
    corrige: "",
  });
  put("demandes/11111111-0000-4000-8000-000000000001", {
    uid: "11111111-0000-4000-8000-000000000001",
    email: "nouvelle.personne@exemple.org",
    name: "Nouvelle Personne",
    at: jour(-1) + "T08:00:00Z",
  });
  put(`validations/${uidDe("C05")}`, {
    e: {
      v1: {
        at: jour(-3) + "T10:00:00Z",
        cid: "C06",
        par: "Salma Démo",
        role: "Senior Associate",
        type: "conge",
        objet: "Congé annuel",
        detail: "Approuvée",
      },
    },
  });
  put(`validations/${uidDe("C01")}`, {
    e: {
      v2: {
        at: jour(-2) + "T10:00:00Z",
        cid: "C04",
        par: "Hawa Démo",
        role: "Gérante",
        type: "formation",
        objet: "A04",
        detail: "Note 3",
      },
    },
  });
  /* Journal des actions sensibles : chacun écrit dans le sien, la gérante lit tout */
  put(`journal/${uidDe("C01")}`, {
    e: {
      j1: {
        at: jour(-1) + "T16:40:00Z",
        type: "paie",
        detail: `Décembre 2026 · envoyé le ${jour(-1).split("-").reverse().join("/")}`,
        cid: "C01",
      },
      j2: {
        at: jour(-2) + "T09:15:00Z",
        type: "acces",
        detail: "Inscription achta.demo@exemple.org · Associate",
        cid: "C11",
      },
      j3: { at: jour(-2) + "T08:05:00Z", type: "conge", detail: "Approuvée · Congé annuel", cid: "C05" },
    },
  });
  put(`journal/${uidDe("C04")}`, {
    e: {
      j4: {
        at: jour(-4) + "T11:20:00Z",
        type: "contrat",
        detail: "Fiche contractuelle · Contrat à durée déterminée · 2026-07-01 au 2027-06-30",
        cid: "C09",
      },
    },
  });
  comptabilite(put);
  return D;
}

/** Comptabilité fictive : trois comptes, quatre mois d'opérations, factures, achats à chaque étape, biens. */
function comptabilite(put) {
  const compta = uidDe("C04"),
    dir = uidDe("C02"),
    ouverture = jour(-120);
  put("compta/main", {
    comptes: [
      { id: "bq", nom: "Banque fictive", num: "521", solde: 6500000, du: ouverture },
      { id: "ca", nom: "Caisse du bureau", num: "571", solde: 150000, du: ouverture },
      { id: "mm", nom: "Mobile money", num: "552", solde: 80000, du: ouverture },
    ],
    plan: [],
    seuil: 2000000,
    clotureAu: "",
    regles: {
      paliers: [
        { jusqua: 40000, qui: "comptable" },
        { jusqua: 250000, qui: "direction" },
        { jusqua: null, qui: "gerante" },
      ],
      especesMax: 40000,
      offresDes: 250000,
      offresNb: 3,
      conservation: 10,
      pieces: ["Facture", "PV de réception"],
      bailleurs: [
        {
          id: "b1",
          nom: "Bailleur fictif",
          modes: ["Virement", "Chèque"],
          offresDes: 100000,
          offresNb: 3,
          especesMax: null,
          conservation: 10,
          pieces: ["PV comparatif", "Autocertification"],
          clauses: "Pénalité de retard fictive : 0,5 % par semaine.",
        },
        {
          id: "b2",
          nom: "Fondation fictive",
          programme: "Projet Beta",
          source: "Manuel fictif, annexe 2",
          verifieLe: jour(-40),
          modes: [],
          bareme: [
            { nature: "", des: 200000, offres: 3, procedure: "Demande de cotations" },
            { nature: "Fournitures", des: 2000000, offres: 3, procedure: "Appel d'offres fictif", accord: true },
            { nature: "Services", des: 500000, offres: 0, accord: true, pieces: ["Termes de référence"] },
          ],
          especesMax: 30000,
          pieces: ["Autocertification", "Fiche projet"],
          piecesPrestation: ["Listes de présence"],
          destinataire: "Consortium fictif",
          prefixe: "BETA",
          delais: { rapport: 5, validation: 3, paiement: 15 },
          clauses: "",
        },
      ],
    },
  });
  let n = 0;
  const op = (j, sens, compte, montant, categorie, libelle, plus = {}) =>
    put("tresorerie/op" + ++n, {
      date: jour(j),
      sens,
      compte,
      montant,
      categorie,
      libelle,
      statut: "Validée",
      saisiPar: compta,
      saisiLe: jour(j) + "T09:00:00Z",
      validePar: dir,
      valideLe: jour(j) + "T15:00:00Z",
      ...(sens === "decaissement" ? { mode: { bq: "Virement", ca: "Espèces", mm: "Mobile money" }[compte] } : {}),
      ...(j < -35 ? { pointeLe: jour(-30) } : {}),
      ...plus,
    });
  for (const j of [-105, -75, -45, -15]) {
    op(j, "encaissement", "bq", 2400000, "706", "Prestation fictive", { projet: "Projet Alpha" });
    op(j + 4, "decaissement", "bq", 1650000, "422", "Salaires nets");
    op(j + 5, "decaissement", "bq", 250000, "622", "Loyer du bureau");
    op(j + 6, "decaissement", "ca", 18000, "614", "Taxis de mission", { projet: "Projet Beta" });
    op(j + 7, "decaissement", "mm", 12000, "628", "Forfait internet");
  }
  op(-20, "virement", "bq", 60000, "", "Réapprovisionnement de la caisse", { vers: "ca" });
  op(-2, "decaissement", "bq", 85000, "632", "Honoraires fictifs", { statut: "À valider", projet: "Projet Alpha" });
  op(-1, "decaissement", "ca", 9000, "638", "Repas de réunion", { statut: "À valider" });
  const fac = (id, type, numero, tiers, j, ech, ht, tva, categorie, plus = {}) =>
    put("factures/" + id, {
      type,
      numero,
      tiers,
      date: jour(j),
      echeance: jour(ech),
      ht,
      tva,
      categorie,
      libelle: "",
      projet: "Projet Alpha",
      ...plus,
    });
  fac("f1", "client", "FC-2026-014", "Client fictif A", -50, -12, 1800000, 0, "706");
  fac("f2", "client", "FC-2026-015", "Client fictif B", -10, 20, 3200000, 0, "706", { projet: "Projet Beta" });
  fac("f3", "fournisseur", "F-332", "Transport fictif", -8, 4, 140000, 0, "624");
  fac("f4", "fournisseur", "F-871", "Informatique fictive", -28, 2, 900000, 0, "2442", { achat: "a1" });
  op(-14, "encaissement", "bq", 800000, "", "Client fictif A · FC-2026-014", { facture: "f1" });
  const ach = (id, k, objet, categorie, montant, statut, plus = {}) =>
    put("achats/" + id, {
      numero: `ACH-2026-00${k}`,
      objet,
      categorie,
      montant,
      statut,
      motif: "Besoin fictif du bureau",
      demandeur: "Youssouf Démo",
      mode: "Virement",
      projet: "Projet Alpha",
      bailleur: "",
      lignes: [{ lib: objet, qte: 1, pu: montant }],
      offres: [],
      pieces: {},
      saisiPar: compta,
      saisiLe: jour(-30) + "T09:00:00Z",
      ...plus,
    });
  const code = "SS-7K4Q-M2XR-9ABC";
  ach("a1", 1, "Ordinateurs portables", "2442", 900000, "Reçue", {
    saisiLe: jour(-34) + "T09:00:00Z",
    lignes: [{ lib: "Ordinateur portable", qte: 2, pu: 460000 }],
    bailleur: "b1",
    offres: [
      { fournisseur: "Informatique fictive", details: "Garantie 12 mois", montant: 900000 },
      { fournisseur: "Bureautique Démo", details: "Garantie 6 mois", montant: 960000 },
      { fournisseur: "Matériel Exemple", details: "", montant: 1010000 },
    ],
    retenue: 0,
    autorisePar: uidDe("C01"),
    autoriseLe: jour(-32) + "T10:00:00Z",
    commande: { date: jour(-31), livraison: jour(-24), lieu: "Bureau de N'Djamena", garantie: "12 mois" },
    reception: { date: jour(-26), bl: "BL-45", conforme: true, observations: "", par: "Youssouf Démo" },
    pieces: { Facture: { le: jour(-25), ref: "Classeur 4" }, "PV comparatif": { le: jour(-33), code } },
  });
  ach("a2", 2, "Papier et cartouches", "6055", 36000, "Commandée", {
    autorisePar: dir,
    autoriseLe: jour(-4) + "T10:00:00Z",
    commande: { date: jour(-3), livraison: jour(5), lieu: "Bureau de N'Djamena" },
  });
  ach("a3", 3, "Bureau et chaises", "2444", 220000, "Demande");
  ach("a4", 4, "Carburant du mois", "6053", 180000, "Demande", { bailleur: "b1", mode: "Espèces" });
  put("pieces/" + code, {
    titre: "PV comparatif ACH-2026-001",
    modele: "PV comparatif",
    achat: "a1",
    dossier: "ACH-2026-001",
    html: `<h1>PV comparatif</h1><p>Texte fictif.</p><p class="note">Code ${code}</p>`,
    code,
    par: compta,
    parNom: "Youssouf Démo",
    le: jour(-33) + "T11:00:00Z",
    empreinte: "0".repeat(64),
  });
  const bien = (k, nom, compte, valeur, service, duree, plus = {}) =>
    put("immobilisations/i" + k, {
      numero: `IMM-2026-00${k}`,
      nom,
      compte,
      valeur,
      service,
      duree,
      lieu: "Bureau de N'Djamena",
      detenteur: "Équipe programmes",
      etat: "Bon",
      ...plus,
    });
  bien(1, "Véhicule de terrain", "245", 12000000, "2024-03-15", 5, {
    repriseLe: ouverture,
    constats: [{ date: jour(-60), etat: "Bon", note: "" }],
  });
  bien(2, "Imprimante", "2442", 350000, "2025-06-01", 3, { repriseLe: ouverture, etat: "Usé" });
  bien(3, "Groupe électrogène", "241", 1500000, "2023-01-10", 5, {
    repriseLe: ouverture,
    sortie: { date: jour(-10), motif: "Cession", note: "Acheteur fictif" },
  });
  /* Prestataires : un mois à chaque étape */
  const passe = jour(-31).slice(0, 7);
  const prest = (k, nom, fonction, montant, plus = {}) =>
    put("prestataires/q" + k, {
      nom,
      initiales: "DE",
      fonction,
      montant,
      projet: "Projet Beta",
      bailleur: "b2",
      mode: "Virement",
      categorie: "632",
      du: jour(-150).slice(0, 7) + "-01",
      au: "",
      tel: "00 00 00 00",
      adresse: "Adresse fictive",
      saisiPar: compta,
      accord: { montant, par: uidDe("C01"), le: jour(-140) + "T10:00:00Z" },
      ...plus,
    });
  const moisDe = (k, nom, fonction, montant, statut, plus = {}) =>
    put(`prestations/${passe}_q${k}`, {
      mois: passe,
      prestataire: "q" + k,
      nom,
      fonction,
      forfait: montant,
      montant,
      projet: "Projet Beta",
      bailleur: "b2",
      mode: "Virement",
      categorie: "632",
      statut,
      ...plus,
    });
  const rapport = { le: jour(-3), ref: "Classeur 7", par: compta },
    recu = { rapport, pieces: { "Listes de présence": { le: jour(-3), ref: "Classeur 7" } } },
    valide = { ...recu, validation: { par: dir, le: jour(-2) + "T10:00:00Z" } };
  [
    ["Fatimé Exemple", "Cheffe de projet", 420000, "À recevoir", {}],
    ["Djibrine Exemple", "Superviseur", 250000, "Reçu", recu],
    ["Zara Exemple", "Coach", 250000, "Validé", valide],
    ["Moussa Exemple", "Coach", 250000, "Validé", valide],
    ["Halimé Exemple", "Coach", 250000, "Validé", valide],
  ].forEach(([nom, fonction, m, statut, plus], k) => {
    prest(k, nom, fonction, m);
    moisDe(k, nom, fonction, m, statut, plus);
    if (k > 2)
      fac(
        `p_${passe}_q${k}`,
        "fournisseur",
        `BETA-DE-${passe.slice(2).replace("-", "")}-00${k}`,
        nom,
        -2,
        13,
        m,
        0,
        "632",
        {
          projet: "Projet Beta",
          prestation: `${passe}_q${k}`,
        },
      );
  });
  prest(5, "Brahim Exemple", "Coach", 250000);
  op(-1, "decaissement", "bq", 250000, "", "Halimé Exemple", { facture: `p_${passe}_q4`, projet: "Projet Beta" });
  put("previsions/p1", {
    sens: "decaissement",
    libelle: "Salaires nets",
    montant: 1650000,
    periode: "Chaque mois",
    du: jour(5),
    au: "",
  });
  put("previsions/p2", {
    sens: "decaissement",
    libelle: "Loyer du bureau",
    montant: 250000,
    periode: "Chaque mois",
    du: jour(8),
    au: "",
  });
}

/* ---------- Règles de lecture (port de academie_prive.peut_lire) ---------- */
const VOIT = {
  "RH et support": ["tableau", "actions", "fiche", "feux"],
  "Responsable de bureau": ["tableau", "actions", "fiche", "feux", "livraison"],
  "Senior Associate": ["livraison"],
};
function lecteur(D, uid, email) {
  const fiches = Object.entries(D)
    .filter(([p]) => p.startsWith("acces/"))
    .map(([, v]) => v);
  const moi = fiches.find((a) => a.actif !== false && (a.uid === uid || (!a.uid && a.email === email)));
  const role = moi ? moi.role : null,
    cid = moi ? moi.cid || null : null,
    sections = (moi && moi.sections) || [];
  const team = (c) => D["team/" + c];
  const admin = ["Gérante", "Direction", "RH et support"].includes(role),
    dirigeant = ["Gérante", "Direction"].includes(role);
  const manager = (c) => !!(c && cid && c !== cid && team(c) && team(c).coach === cid);
  const concerne = (c) => !!c && (c === cid || manager(c));
  const voit = (s) => dirigeant || (VOIT[role] || []).includes(s) || sections.includes(s);
  const cidDeUid = (u) => (fiches.find((a) => a.uid === u && a.actif !== false) || {}).cid || null;
  const managerActif = (c) => {
    const co = team(c) && team(c).coach;
    return !!co && co !== c && fiches.some((a) => a.cid === co && a.actif !== false);
  };
  const valide = (c) => !!c && !!role && (manager(c) || (role === "Gérante" && !managerActif(c)));
  return (p, v) => {
    const [col, ...r] = p.split("/"),
      rid = r.join("/");
    if (col === "demandes" && rid === uid) return true;
    if (!role) return false;
    switch (col) {
      case "annuaire":
      case "settings":
      case "projets":
        return true;
      case "acces":
        return dirigeant || v.uid === uid || (!v.uid && v.email === email);
      case "demandes":
        return dirigeant;
      case "team":
        return (
          rid === cid ||
          admin ||
          manager(rid) ||
          (team(cid) || {}).coach === rid ||
          ["tableau", "actions", "fiche", "feux", "livraison"].some(voit)
        );
      case "actions":
        return concerne(v.cid) || voit("actions") || voit("tableau");
      case "livraison":
        return concerne(v.cid || rid) || voit("livraison") || voit("tableau");
      case "progress":
        return concerne(rid) || admin || voit("fiche") || voit("feux") || voit("tableau");
      case "presence":
        return concerne(v.cid) || admin || role === "Responsable de bureau";
      case "leaves":
        return concerne(v.cid) || admin;
      case "leavedecisions": {
        const c = (D["leaves/" + rid] || {}).cid;
        return concerne(c) || valide(c) || admin;
      }
      case "perso":
      case "avis": {
        const c = cidDeUid(rid);
        return rid === uid || manager(c) || valide(c) || admin;
      }
      case "suivi":
        return (
          rid === uid ||
          admin ||
          manager(cidDeUid(rid)) ||
          ["tableau", "actions", "fiche", "feux", "livraison"].some(voit)
        );
      case "notes": {
        const c = v.cid || null;
        return (
          (!!c && c === cid && v.coach === (team(c) || {}).coach && rid === c + "_" + v.coach) ||
          (v.coach === cid && manager(c)) ||
          admin ||
          voit("fiche") ||
          voit("feux") ||
          voit("tableau")
        );
      }
      case "evaluations":
      case "unaun":
        return admin || (v.cid || rid) === cid || v.reviewer === cid;
      case "validations":
        return rid === uid || admin;
      case "journal":
        return rid === uid || role === "Gérante";
      case "recrut":
      case "postes":
        return admin || sections.includes("recrutement");
      case "compta":
      case "tresorerie":
      case "factures":
      case "previsions":
      case "ecritures":
      case "immobilisations":
      case "achats":
      case "pieces":
      case "prestataires":
      case "prestations":
        return dirigeant || sections.includes("comptabilite");
      default:
        return admin;
    }
  };
}

/** Jeu complet (sans filtre) et lecteur d'un rôle, pour les tests de droits. */
export function donneesFictives() {
  return construire();
}
export function lecteurFictif(D, role) {
  const p = PERSONNES.find((x) => x[5] === role);
  return { peutLire: lecteur(D, uidDe(p[0]), mailDe(p[1])), cid: p[0] };
}

/** Documents lisibles par le titulaire fictif du rôle, et son compte. */
export function jeuFictif(role) {
  const D = construire();
  const p = PERSONNES.find((x) => x[5] === role);
  const uid = uidDe(p[0]),
    email = mailDe(p[1]),
    peutLire = lecteur(D, uid, email);
  const docs = Object.entries(D)
    .filter(([path, data]) => peutLire(path, data))
    .map(([path, data]) => ({ path, data }));
  return { docs, uid, email, role, nom: p[1], total: Object.keys(D).length };
}

export const ROLES_FICTIFS = [...new Set(PERSONNES.map((p) => p[5]).filter(Boolean))];
