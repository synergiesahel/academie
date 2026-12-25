/**
 * Comptabilité · comptes et règles
 * Comptes de trésorerie, règles d'achat et de paiement, bailleurs, plan de
 * comptes, clôture. Écrit dans compta/main (direction ; règles : gérante seule).
 */
import { pluriel } from "../../core/format.js";
import { peut } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { ecritures, finDeMois, moisPlus, solde, validee } from "./calculs.js";
import { TYPES_TRESORERIE, planDe } from "./plan-comptes.js";
import { MODES, PIECES } from "./regles-achats.js";
import {
  actions,
  argent,
  bouton,
  champ,
  choix,
  coche,
  comptes,
  date,
  ecrire,
  esc,
  exiger,
  fcfa,
  form,
  fr,
  lire,
  num,
  page,
  parId,
  table,
  telecharger,
  texte,
  todayIso,
  vide,
} from "./service.js";

const cases = (titre, nom, L, V) =>
  `<fieldset class="large cases"><legend>${titre}</legend>${L.map((x, i) => coche(esc(x), nom + i, (V || []).includes(x))).join("")}</fieldset>`;
const cochees = (v, nom, L) => L.filter((_, i) => v[nom + i]);
const ou = (x, f = (y) => y) => (x == null || x === "" ? "–" : f(x));

function regles() {
  const r = S.compta.cfg.regles || {},
    max = (q) => ((r.paliers || []).find((p) => p.qui === q) || {}).jusqua,
    B = r.bailleurs || [],
    b = B.find((x) => x.id === S.baiSel) || {};
  if (!peut("compta.seul"))
    return (
      (r.paliers
        ? table(
            ["Règle du cabinet", "Valeur"],
            [
              ["Autorisé par la comptabilité, jusqu'à", ou(max("comptable"), fcfa)],
              ["Autorisé par la direction, jusqu'à", ou(max("direction"), fcfa)],
              ["Au-delà", "la gérante"],
              ["Paiement en espèces, au plus", ou(r.especesMax, fcfa)],
              ["Offres demandées", r.offresDes == null ? "–" : `${r.offresNb} à partir de ${fcfa(r.offresDes)}`],
              ["Pièces avant paiement", ou((r.pieces || []).join(", "), esc)],
            ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`),
          )
        : vide("Aucune règle enregistrée : seule la gérante autorise les achats.")) + listeBailleurs(B, false)
    );
  return `${form(
    "cxRegles",
    [
      argent("La comptabilité autorise jusqu'à", "comptable", max("comptable")),
      argent("La direction autorise jusqu'à", "direction", max("direction")),
      argent("Paiement en espèces, au plus", "especesMax", r.especesMax),
      argent("Plusieurs offres à partir de", "offresDes", r.offresDes),
      texte("Nombre d'offres", "offresNb", r.offresNb || 3, { type: "number", plus: 'min="1" max="6"' }),
      texte("Conservation des pièces (années)", "conservation", r.conservation || 10, {
        type: "number",
        plus: 'min="1" max="30"',
      }),
      cases("Pièces exigées avant tout paiement", "piece", PIECES, r.pieces),
    ],
    bouton("Enregistrer", "regEnregistrer"),
  )}<p class="small muted">Au-delà du second montant, la gérante autorise. La personne qui prépare une demande ne l'autorise pas, sauf la gérante.</p>${listeBailleurs(B, true)}<h3>${b.id ? "Modifier " + esc(b.nom) : "Ajouter un bailleur"}</h3>${form(
    "cxBail",
    [
      texte("Bailleur", "nom", b.nom),
      argent("Plusieurs offres à partir de", "offresDes", b.offresDes),
      texte("Nombre d'offres", "offresNb", b.offresNb || 3, { type: "number", plus: 'min="1" max="6"' }),
      argent("Espèces, au plus", "especesMax", b.especesMax),
      texte("Conservation (années)", "conservation", b.conservation || "", {
        type: "number",
        plus: 'min="1" max="30"',
      }),
      cases("Modes de paiement acceptés (aucun coché : tous)", "mode", MODES, b.modes),
      cases("Pièces exigées en plus de celles du cabinet", "piece", PIECES, b.pieces),
      champ(
        "Clauses ajoutées au bon de commande, une par ligne",
        `<textarea name="clauses" rows="4">${esc(b.clauses || "")}</textarea>`,
        true,
      ),
    ],
    bouton("Enregistrer", "baiEnregistrer", b.id || "") +
      (b.id ? bouton("Nouveau", "baiChoisir", "", { ghost: true }) : ""),
  )}`;
}
const listeBailleurs = (B, modifiable) =>
  `<h3>Bailleurs</h3>${
    B.length
      ? table(
          ["Bailleur", "Modes de paiement", "Offres", "Espèces, au plus", "Pièces en plus", "Conservation", ""],
          B.map(
            (b) =>
              `<tr><td><b>${esc(b.nom)}</b></td><td>${esc((b.modes || []).join(", ") || "Tous")}</td><td>${b.offresDes == null ? "–" : `${b.offresNb} à partir de ${fcfa(b.offresDes)}`}</td><td>${ou(b.especesMax, fcfa)}</td><td class="small">${esc((b.pieces || []).join(", ") || "–")}</td><td>${b.conservation ? b.conservation + " ans" : "–"}</td><td>${modifiable ? bouton("Modifier", "baiChoisir", b.id, { ghost: true, titre: "Modifier " + b.nom }) : ""}</td></tr>`,
          ),
        )
      : vide("Aucun bailleur enregistré.")
  }`;

function cloture() {
  const c = S.compta.cfg.clotureAu || "",
    t = todayIso(),
    propose = finDeMois(c ? moisPlus(c.slice(0, 7), 1) : moisPlus(t.slice(0, 7), -1)),
    attente = S.compta.ops.filter((o) => !validee(o) && o.date <= propose).length,
    pointer = S.compta.ops.filter((o) => validee(o) && !o.pointeLe && o.date <= propose).length;
  return `<div class="banner info">${c ? `Comptes clos jusqu'au ${fr(c)} : plus rien ne s'y saisit ni ne s'y corrige.` : "Aucune période close."}</div>${
    peut("compta.valider")
      ? `${form("cxClot", [date("Clore jusqu'au", "au", propose < t ? propose : c)], bouton("Clore", "cloture"))}<ul><li>${attente ? `${pluriel(attente, "décaissement")} à valider avant de clore.` : "Aucun décaissement en attente."}</li><li>${pointer ? `${pluriel(pointer, "opération pas encore retrouvée", "opérations pas encore retrouvées")} sur un relevé.` : "Toutes les opérations sont rapprochées."}</li></ul><p class="small muted">Seule la gérante peut revenir à une date antérieure.</p>`
      : ""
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
                `<tr><td><b>${esc(x.nom)}</b></td><td>${esc(x.num)}</td>${num(x.solde)}<td>${fr(x.du)}</td>${num(solde(x, C.ops, t))}<td>${dir ? bouton("Modifier", "cptChoisir", x.id, { ghost: true, titre: "Modifier " + x.nom }) : ""}</td></tr>`,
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
        ],
        bouton("Enregistrer", "cptEnregistrer", c.id || "") +
          (c.id ? bouton("Nouveau", "cptChoisir", "", { ghost: true }) : ""),
      )}<h3>Alerte</h3>${form("cxSeuil", [argent("Prévenir si le disponible passe sous", "seuil", C.cfg.seuil)], bouton("Enregistrer", "seuil"))}`;
    h += `<h2>Règles d'achat</h2>${regles()}`;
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

const enregistrer = (v, message, trace) =>
  ecrire("compta/main", { comptes: [], plan: [], ...S.compta.cfg, ...v }, message, trace);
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
    };
    await enregistrer(
      { comptes: x ? L.map((y) => (y.id === id ? n : y)) : [...L, n] },
      "Compte enregistré.",
      `Compte de trésorerie · ${n.nom} · départ ${fcfa(n.solde)} au ${fr(n.du)}`,
    );
    S.cptSel = null;
  },
  seuil: () => enregistrer({ seuil: lire("cxSeuil").seuil || 0 }, "Alerte enregistrée.").then(() => undefined),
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
    await enregistrer(
      {
        regles: {
          ...(S.compta.cfg.regles || {}),
          paliers: p,
          especesMax: v.especesMax,
          offresDes: v.offresDes,
          offresNb: Number(v.offresNb) || 3,
          conservation: Number(v.conservation) || 10,
          pieces: cochees(v, "piece", PIECES),
        },
      },
      "Règles enregistrées.",
      "Règles d'achat modifiées",
    );
  },
  baiChoisir: (id) => void (S.baiSel = id || null),
  baiEnregistrer: async (id) => {
    const v = lire("cxBail"),
      r = S.compta.cfg.regles || {},
      B = r.bailleurs || [];
    exiger(v.nom, "Indiquez le nom du bailleur.");
    exiger(
      !B.some((b) => b.id !== id && b.nom.toLowerCase() === v.nom.toLowerCase()),
      "Ce bailleur est déjà enregistré.",
    );
    const b = {
      id: id || "b" + Date.now().toString(36),
      nom: v.nom,
      modes: cochees(v, "mode", MODES),
      especesMax: v.especesMax,
      offresDes: v.offresDes,
      offresNb: Number(v.offresNb) || 3,
      conservation: Number(v.conservation) || null,
      pieces: cochees(v, "piece", PIECES),
      clauses: v.clauses,
    };
    await enregistrer(
      { regles: { ...r, bailleurs: id ? B.map((x) => (x.id === id ? b : x)) : [...B, b] } },
      "Bailleur enregistré.",
      `Règles du bailleur · ${b.nom}`,
    );
    S.baiSel = null;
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
    await enregistrer(
      { clotureAu: au },
      au ? `Comptes clos jusqu'au ${fr(au)}.` : "Périodes rouvertes.",
      `Clôture · ${avant ? fr(avant) : "aucune"} puis ${au ? fr(au) : "aucune"}`,
    );
  },
  planAjouter: async () => {
    const v = lire("cxPlanF");
    exiger(/^[1-8]\d{1,7}$/.test(v.num) && v.nom, "Indiquez un numéro de 2 à 8 chiffres et un intitulé.");
    await enregistrer(
      { plan: [...(S.compta.cfg.plan || []).filter((x) => x.num !== v.num), { num: v.num, nom: v.nom }] },
      "Compte enregistré.",
    );
  },
  planExport: async () => {
    await telecharger("plan_de_comptes.csv", [["Numéro", "Intitulé"], ...Object.entries(planDe(S.compta.cfg)).sort()]);
    return true;
  },
});
