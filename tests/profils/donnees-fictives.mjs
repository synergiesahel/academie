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
        sections: cid === "C09" ? ["livraison"] : [],
      });
      if (relie) map[uidDe(cid)] = { cid, role, actif: true, sections: cid === "C09" ? ["livraison"] : [] };
    }
    /* Contrats : deux fins proches sans décision */
    const fin = { C06: jour(24), C11: jour(70) }[cid] || "2027-06-30";
    put("rh/" + cid, {
      cid,
      type: cid === "C08" ? "Contrat de prestation de services" : "Contrat à durée déterminée",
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
        items[e.code] = { s: "En cours", at: AUJ + "T08:00:00Z" };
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
  return D;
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
