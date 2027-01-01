/**
 * Comptabilité · comptes et règles
 * Comptes de trésorerie, règles d'achat et de paiement, plan de comptes, clôture ;
 * les bailleurs sont dans bailleurs.js. Écrit dans compta/main (direction ; règles : gérante seule).
 */
import { pluriel } from "../../core/format.js";
import { peut } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { ecritures, enAttente, finDeMois, moisPlus, pointee, solde, validee } from "./calculs.js";
import { bailleurs } from "./bailleurs.js";
import { budgetsHtml } from "./dossier-bailleur.js";
import { rapprochementGarde } from "./rapprochements.js";
import { TYPES_TRESORERIE, planDe } from "./plan-comptes.js";
import { delaisDe, lireDelais } from "./prestations.js";
import { PIECES } from "./regles-achats.js";
import {
  actions,
  argent,
  bouton,
  cases,
  choix,
  cochees,
  comptes,
  date,
  enregistrerReglages,
  esc,
  exiger,
  fcfa,
  form,
  fr,
  lire,
  num,
  ou,
  page,
  parId,
  projet,
  table,
  telecharger,
  texte,
  todayIso,
  vide,
} from "./service.js";

function regles() {
  const r = S.compta.cfg.regles || {},
    max = (q) => ((r.paliers || []).find((p) => p.qui === q) || {}).jusqua,
    delais = delaisDe(r);
  if (!peut("compta.seul"))
    return r.paliers
      ? table(
          ["Règle de Synergie Sahel", "Valeur"],
          [
            ["Autorisé par la comptabilité, jusqu'à", ou(max("comptable"), fcfa)],
            ["Autorisé par la direction, jusqu'à", ou(max("direction"), fcfa)],
            ["Au-delà", "la gérante"],
            ["Paiement en espèces, au plus", ou(r.especesMax, fcfa)],
            ["Menues dépenses, au plus", ou(r.menues, fcfa)],
            ["Offres demandées", r.offresDes == null ? "–" : `${r.offresNb} à partir de ${fcfa(r.offresDes)}`],
            [
              "Contestation avant la commande",
              ou(r.contestation, (n) => pluriel(n, "jour ouvrable", "jours ouvrables")),
            ],
            ["Deux signatures au-dessus de", ou(r.doubleDes, fcfa)],
            ["Pièces avant paiement", ou((r.pieces || []).join(", "), esc)],
          ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`),
        )
      : vide("Aucune règle enregistrée : seule la gérante autorise les achats.");
  return `${form(
    "cxRegles",
    [
      argent("La comptabilité autorise jusqu'à", "comptable", max("comptable")),
      argent("La direction autorise jusqu'à", "direction", max("direction")),
      argent("Paiement en espèces, au plus", "especesMax", r.especesMax),
      argent("Menues dépenses, au plus : un reçu et une signature", "menues", r.menues),
      argent("Plusieurs offres à partir de", "offresDes", r.offresDes),
      texte("Nombre d'offres", "offresNb", r.offresNb || 3, { type: "number", plus: 'min="1" max="6"' }),
      texte("Contestation avant la commande (jours ouvrables)", "contestation", r.contestation || "", {
        type: "number",
        plus: 'min="0" max="60"',
      }),
      argent("Deux signatures sur un paiement au-dessus de", "doubleDes", r.doubleDes),
      texte("Conservation des pièces (années)", "conservation", r.conservation || 10, {
        type: "number",
        plus: 'min="1" max="30"',
      }),
      texte("Rapport d'un prestataire, au plus tard le", "jRapport", delais.rapport, {
        type: "number",
        plus: 'min="1" max="28"',
      }),
      texte("Validation du rapport (jours)", "jValidation", delais.validation, {
        type: "number",
        plus: 'min="1" max="60"',
      }),
      texte("Paiement après facture (jours)", "jPaiement", delais.paiement, {
        type: "number",
        plus: 'min="1" max="90"',
      }),
      cases("Pièces exigées avant tout paiement", "piece", PIECES, r.pieces),
    ],
    bouton("Enregistrer", "regEnregistrer"),
  )}<p class="small muted">Au-delà du second montant, la gérante autorise. Personne n'autorise sa propre demande : celle de la gérante revient à la direction. La gérante signe chaque paiement ; au-dessus du montant des deux signatures, la direction signe aussi. Le délai de contestation, du lundi au vendredi, vaut pour les achats à plusieurs offres. Une menue dépense se saisit dans Trésorerie ; sur le projet d'un bailleur, sa fiche doit aussi l'admettre.</p>`;
}

function cloture() {
  const c = S.compta.cfg.clotureAu || "",
    t = todayIso(),
    propose = finDeMois(c ? moisPlus(c.slice(0, 7), 1) : moisPlus(t.slice(0, 7), -1)),
    attente = S.compta.ops.filter((o) => enAttente(o) && o.date <= propose).length,
    manuelles = S.compta.manuelles.filter((e) => !e.paie && e.date > c && e.date <= propose).length,
    pointer = S.compta.ops.filter((o) => validee(o) && !pointee(o) && o.date <= propose).length,
    sansReleve = comptes().filter((x) => x.projet && x.du <= propose && !rapprochementGarde(x.id, propose));
  return `<div class="banner info">${c ? `Comptes clos jusqu'au ${fr(c)} : plus rien ne s'y saisit ni ne s'y corrige.` : "Aucune période close."}</div>${
    peut("compta.seul")
      ? `${form("cxClot", [date("Clore jusqu'au", "au", propose < t ? propose : c)], bouton("Clore", "cloture"))}<ul><li>${attente ? `${pluriel(attente, "opération")} à valider avant de clore.` : "Aucune opération en attente."}</li><li>${pointer ? `${pluriel(pointer, "opération pas encore retrouvée", "opérations pas encore retrouvées")} sur un relevé.` : "Toutes les opérations sont rapprochées."}</li>${sansReleve.map((x) => `<li>${esc(x.nom)}, compte du projet ${esc(x.projet)} : rapprochement à garder au ${fr(propose)}, dans Trésorerie.</li>`).join("")}<li>${manuelles ? `${pluriel(manuelles, "écriture saisie à la main", "écritures saisies à la main")} à relire dans Écritures.` : "Aucune écriture saisie à la main."}</li></ul>`
      : `<p class="small muted">La gérante clôt chaque mois, après avoir relu le rapprochement, les écritures saisies à la main et la balance.</p>`
  }`;
}

export function vComptes() {
  return page("Comptes", "", () => {
    const C = S.compta,
      t = todayIso(),
      dir = peut("compta.valider"),
      c = comptes().find((x) => x.id === S.cptSel) || {},
      P = planDe(C.cfg),
      utilises = new Set(ecritures(C, t).flatMap((e) => e.lignes.map((l) => l.compte)));
    let h = `<h2>Comptes de trésorerie</h2>${
      comptes().length
        ? table(
            ["Compte", "Numéro", "#Solde de départ", "Au", "#Solde du jour", ""],
            comptes().map(
              (x) =>
                `<tr><td><b>${esc(x.nom)}</b>${x.projet ? `<div class="small muted">projet ${esc(x.projet)}</div>` : ""}</td><td>${esc(x.num)}</td>${num(x.solde)}<td>${fr(x.du)}</td>${num(solde(x, C.ops, t))}<td>${dir ? bouton("Modifier", "cptChoisir", x.id, { ghost: true, titre: "Modifier " + x.nom }) : ""}</td></tr>`,
            ),
          )
        : vide("Aucun compte. Ajoutez la banque, la caisse et le mobile money, avec leur solde de départ.")
    }`;
    if (dir)
      h += `<h3>${c.id ? "Modifier " + esc(c.nom) : "Ajouter un compte"}</h3>${form(
        "cxCpt",
        [
          texte("Nom", "nom", c.nom, { plus: 'placeholder="Banque principale, caisse du bureau…"' }),
          choix(
            "Type",
            "type",
            TYPES_TRESORERIE.map(([l, n]) => [n, l]),
            c.num ? c.num.slice(0, 3) : "521",
          ),
          argent("Solde de départ", "solde", c.solde ?? 0),
          date("À la date du", "du", c.du || t),
          projet(c.projet || ""),
        ],
        bouton("Enregistrer", "cptEnregistrer", c.id || "") +
          (c.id ? bouton("Nouveau", "cptChoisir", "", { ghost: true }) : ""),
      )}<h3>Alerte</h3>${form("cxSeuil", [argent("Prévenir si le disponible passe sous", "seuil", C.cfg.seuil)], bouton("Enregistrer", "seuil"))}`;
    h += `<h2>Règles d'achat</h2>${regles()}`;
    h += `<h2>Bailleurs</h2>${bailleurs()}`;
    h += `<h2>Budgets</h2>${budgetsHtml()}`;
    h += `<h2>Clôture</h2>${cloture()}`;
    h += `<h2>Plan de comptes</h2>${dir ? form("cxPlanF", [texte("Numéro", "num", "", { plus: 'inputmode="numeric"' }), texte("Intitulé", "nom")], bouton("Enregistrer", "planAjouter")) : ""}<div class="toolbar">${bouton("Exporter", "planExport", "", { ghost: true })}</div>${table(
      ["Numéro", "Intitulé", "Utilisé"],
      Object.entries(P)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([n, l]) => `<tr><td>${esc(n)}</td><td>${esc(l)}</td><td>${utilises.has(n) ? "Oui" : ""}</td></tr>`),
    )}<p class="small muted">Extrait du plan SYSCOHADA révisé. Un numéro déjà présent reçoit le nouvel intitulé. À faire valider par l'expert-comptable.</p>`;
    return h;
  });
}

/** Numéro libre à partir de la racine du type : 521, puis 5211, 5212… */
function numeroLibre(racine, L) {
  if (!L.some((x) => x.num === racine)) return racine;
  let i = 1;
  while (L.some((x) => x.num === racine + i)) i++;
  return racine + i;
}
actions({
  cptChoisir: (id) => void (S.cptSel = id || null),
  cptEnregistrer: async (id) => {
    const v = lire("cxCpt"),
      L = [...comptes()],
      autres = L.filter((x) => x.id !== id),
      x = parId(L, id);
    exiger(v.nom && v.du, "Indiquez le nom et la date du solde de départ.");
    const n = {
      id: id || "c" + Date.now().toString(36),
      nom: v.nom,
      num: x && x.num.startsWith(v.type) ? x.num : numeroLibre(v.type, autres),
      solde: v.solde || 0,
      du: v.du,
      projet: v.projet,
    };
    await enregistrerReglages(
      { comptes: x ? L.map((y) => (y.id === id ? n : y)) : [...L, n] },
      "Compte enregistré.",
      `Compte de trésorerie · ${n.nom} · départ ${fcfa(n.solde)} au ${fr(n.du)}`,
    );
    S.cptSel = null;
  },
  seuil: () => enregistrerReglages({ seuil: lire("cxSeuil").seuil || 0 }, "Alerte enregistrée.").then(() => undefined),
  regEnregistrer: async () => {
    const v = lire("cxRegles"),
      p = [];
    exiger(
      v.direction == null || (v.comptable || 0) <= v.direction,
      "Le montant de la direction doit dépasser celui de la comptabilité.",
    );
    if (v.comptable) p.push({ jusqua: v.comptable, qui: "comptable" });
    if (v.direction) p.push({ jusqua: v.direction, qui: "direction" });
    p.push({ jusqua: null, qui: "gerante" });
    await enregistrerReglages(
      {
        regles: {
          ...(S.compta.cfg.regles || {}),
          paliers: p,
          especesMax: v.especesMax,
          menues: v.menues,
          offresDes: v.offresDes,
          offresNb: Number(v.offresNb) || 3,
          contestation: Number(v.contestation) || null,
          doubleDes: v.doubleDes,
          conservation: Number(v.conservation) || 10,
          delais: lireDelais(v),
          pieces: cochees(v, "piece", PIECES),
        },
      },
      "Règles enregistrées.",
      "Règles d'achat modifiées",
    );
  },
  cloture: async () => {
    const { au } = lire("cxClot"),
      avant = S.compta.cfg.clotureAu || "";
    if (
      !confirm(
        au
          ? `Clore les comptes jusqu'au ${fr(au)} ? Rien ne pourra plus y être saisi ni corrigé.`
          : "Rouvrir toutes les périodes ?",
      )
    )
      return true;
    await enregistrerReglages(
      { clotureAu: au },
      au ? `Comptes clos jusqu'au ${fr(au)}.` : "Périodes rouvertes.",
      `Clôture · ${avant ? fr(avant) : "aucune"} puis ${au ? fr(au) : "aucune"}`,
    );
  },
  planAjouter: async () => {
    const v = lire("cxPlanF");
    exiger(/^[1-8]\d{1,7}$/.test(v.num) && v.nom, "Indiquez un numéro de 2 à 8 chiffres et un intitulé.");
    await enregistrerReglages(
      { plan: [...(S.compta.cfg.plan || []).filter((x) => x.num !== v.num), { num: v.num, nom: v.nom }] },
      "Compte enregistré.",
    );
  },
  planExport: async () => {
    await telecharger("plan_de_comptes.csv", [["Numéro", "Intitulé"], ...Object.entries(planDe(S.compta.cfg)).sort()]);
    return true;
  },
});
