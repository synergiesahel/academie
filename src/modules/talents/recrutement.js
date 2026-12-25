/**
 * Talents et contrats · recrutement
 * Postes, candidatures, étapes, offre et embauche. Écrit dans recrut,
 * postes, puis rh et team à l'embauche.
 */
import { blocSignature } from "../../core/signature.js";
import { COMPS, ROUTES } from "../../config/constants.js";
import { $ } from "../../core/dom.js";
import { manque } from "../../core/cabinet.js";
import { dateDoc, esc, fr, n1, pluriel, todayIso } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { viewAllowed } from "../../core/permissions.js";
import { go, render } from "../../core/router.js";
import { nouveauCid } from "../../core/personnes.js";
import { S } from "../../core/state.js";
import { docShell, produce } from "../documents/generation.js";
import { candCurrent, candFeu, candScore, candStages, org } from "./service.js";
import { pill } from "../../ui/badge.js";
import { tile } from "../../ui/indicator-card.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { messageErreur } from "../../core/errors.js";

/* ---------- Recrutement : parcours talent ---------- */
const STAGES = {
  cv: {
    t: "Présélection sur dossier",
    d: "Lecture du CV et de la lettre au regard de la fiche de poste ; trois critères éliminatoires au plus, fixés avant la lecture.",
  },
  test: {
    t: "Test écrit ou étude de cas à domicile",
    d: "Exercice court et chronométré : note de synthèse, petit modèle chiffré ou analyse de TDR. Corrigé avec une grille écrite à l'avance.",
  },
  rh: {
    t: "Entretien RH",
    d: "Motivation, valeurs, éthique et protection (PSEA), disponibilité, conditions. Questions comportementales : situation, action, résultat.",
  },
  ps: {
    t: "Séance de problem solving",
    d: "Cas en direct de 45 minutes avec un senior associate : le candidat structure, formule des hypothèses, estime des ordres de grandeur et conclut. Grille du cas ci-dessous.",
  },
  tech: {
    t: "Entretien technique",
    d: "Avec un senior associate du pôle : méthodes (enquête, suivi-évaluation, entrepreneuriat), outils, missions passées vérifiables.",
  },
  dir: {
    t: "Entretien final avec la direction",
    d: "Adéquation au cabinet, projet professionnel, conditions de l'offre.",
  },
  ref: {
    t: "Vérification des références",
    d: "Deux références professionnelles au moins, dont un ancien supérieur ; questions identiques pour chaque candidat ; vérification des diplômes.",
  },
};
const CASES = [
  {
    k: "PS1",
    t: "Abandons dans un programme d'incubation",
    enonce:
      "Cas fictif : un programme d'incubation agricole au Salamat perd une part importante de ses agri-preneurs entre le troisième et le sixième mois. Le bailleur veut comprendre pourquoi et quoi changer avant la prochaine cohorte. Le candidat dispose de 45 minutes.",
    attendus:
      "Reformuler la question ; arbre des causes sans recouvrement (profil des bénéficiaires, offre de formation, accès au financement, contexte) ; deux ou trois hypothèses prioritaires ; les données à collecter pour les tester ; une recommandation provisoire et ses risques.",
  },
  {
    k: "PS2",
    t: "Taille du marché de l'eau en sachet à Am-Timan",
    enonce:
      "Cas fictif : un investisseur hésite à ouvrir une unité d'eau en sachet à Am-Timan. Sans donnée fournie, estimer le volume de ventes potentiel par jour et dire ce qu'il faudrait vérifier sur le terrain.",
    attendus:
      "Décomposition explicite (population, part des consommateurs, consommation par jour, saisonnalité, part de marché atteignable) ; hypothèses annoncées comme telles ; calcul à voix haute ; fourchette plutôt qu'un chiffre unique ; test de vraisemblance ; liste des vérifications.",
  },
  {
    k: "PS3",
    t: "Prioriser les provinces d'une enquête à budget limité",
    enonce:
      "Cas fictif : le budget d'une enquête nationale est réduit de moitié deux semaines avant le départ. Le client demande quelles provinces garder et comment préserver la qualité des résultats.",
    attendus:
      "Clarifier l'objectif de l'enquête et ses indicateurs ; critères de choix (représentativité, coût d'accès, sécurité, besoins du client) ; options comparées ; effet sur la précision ; recommandation et message au client.",
  },
];
const PS_GRID = [
  [
    "4",
    "Structure claire et sans recouvrement, hypothèses testables, chiffres maîtrisés, conclusion actionnable défendue face aux objections.",
  ],
  ["3", "Bonne structure, une branche ou un calcul fragile, conclusion présente."],
  ["2", "Raisonnement partiel, peu d'hypothèses, chiffres approximatifs non vérifiés."],
  ["1", "Pas de structure, pas de conclusion."],
];
function stageLabel(k) {
  if (k === "fin") return "Toutes étapes passées";
  if (k.startsWith("stop:")) return "Arrêt après : " + STAGES[k.slice(5)].t;
  return STAGES[k].t;
}
export function vRecrutement() {
  if (!(S.live && viewAllowed("recrutement"))) return rhOnly("Recrutement");
  const C = Object.values(S.cands).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  let h = head(
    "Recrutement : parcours talent",
    "Deux voies. Le processus normal enchaîne présélection, test, entretien RH, séance de problem solving, entretien technique, entretien final et références. Le recrutement direct, réservé aux profils déjà connus, passe par l'entretien final et les références, avec une justification écrite. Données réservées à la direction.",
  );
  const open = S.postes.filter((p) => p.statut !== "Pourvu" && p.statut !== "Fermé");
  h += `<div class="tiles">${tile("Postes ouverts", String(open.length), "", "")}${tile("Candidats en cours", String(C.filter((c) => !c.decision).length), "", "")}${tile("Retenus", String(C.filter((c) => c.decision === "Retenu").length), "", "")}${tile("Recrutements directs", String(C.filter((c) => c.voie === "Recrutement direct").length), C.some((c) => c.voie === "Recrutement direct" && !c.motifDirect) ? "Rouge" : "", "justification obligatoire")}</div>`;
  h += `<h2>Postes</h2><div class="tw"><table><thead><tr><th>Poste</th><th>Grade</th><th>Pôle</th><th>Ouvert le</th><th>Statut</th>${ROUTES["Processus normal"].map((k) => `<th class="num" title="${esc(STAGES[k].t)}">${k.toUpperCase()}</th>`).join("")}<th></th></tr></thead><tbody>${
    S.postes
      .map((p) => {
        const cs = C.filter((c) => c.poste === p.id);
        return `<tr><td><b>${esc(p.titre)}</b></td><td>${esc(p.grade)}</td><td class="small">${esc(p.pole || "")}</td><td>${fr(p.ouverture)}</td><td><select data-pstat="${esc(p.id)}">${["Ouvert", "En sélection", "Pourvu", "Fermé"].map((s) => `<option ${p.statut === s ? "selected" : ""}>${s}</option>`).join("")}</select></td>${ROUTES["Processus normal"].map((k) => `<td class="num">${cs.filter((c) => candCurrent(c) === k).length || ""}</td>`).join("")}<td class="small muted">${pluriel(cs.length, "candidat")}</td></tr>`;
      })
      .join("") || `<tr><td colspan="13" class="muted">Aucun poste ouvert.</td></tr>`
  }</tbody></table></div>
  <div class="panel" style="margin-top:10px"><div class="champs"><label>Intitulé du poste <input id="npT"></label><label>Grade <select id="npG"><option>Implementation Associate</option><option selected>Associate</option><option>Senior Associate</option></select></label><label>Pôle <input id="npP"></label></div><div class="row" style="margin-top:14px"><button type="button" class="btn" id="npAdd" aria-label="Ajouter le poste">Ajouter</button><span class="small" id="npMsg"></span></div></div>`;
  h += `<h2>Candidats</h2><div class="tw"><table><thead><tr><th>Candidat</th><th>Poste</th><th>Voie</th><th>Étape en cours</th><th class="num">Grille</th><th>Feu</th><th>Décision</th></tr></thead><tbody>${
    C.map((c) => {
      const p = S.postes.find((x) => x.id === c.poste);
      return `<tr class="click" data-cand="${esc(c.id)}"><td><b>${esc(c.nom)}</b>${c.fictif ? ' <span class="muted small">fictif</span>' : ""}</td><td class="small">${esc(p ? p.titre : "–")}</td><td class="small">${esc(c.voie)}${c.voie === "Recrutement direct" && !c.motifDirect ? ' <span class="pill Rouge">sans justification</span>' : ""}</td><td class="small">${esc(stageLabel(candCurrent(c)))}</td><td class="num">${n1(candScore(c))}</td><td>${pill(candFeu(c))}</td><td>${esc(c.decision || "en cours")}</td></tr>`;
    }).join("") || `<tr><td colspan="7" class="muted">Aucun candidat. Ajoutez le premier ci-dessous.</td></tr>`
  }</tbody></table></div>
  <div class="panel" style="margin-top:10px"><div class="champs"><label>Nom du candidat <input id="ncN"></label><label>Téléphone ou courriel <input id="ncC"></label><label>Poste <select id="ncP">${S.postes.map((p) => `<option value="${esc(p.id)}">${esc(p.titre)}</option>`).join("")}</select></label><label>Voie <select id="ncV">${Object.keys(
    ROUTES,
  )
    .map((v) => `<option>${v}</option>`)
    .join(
      "",
    )}</select></label></div><div class="row" style="margin-top:14px"><button type="button" class="btn" id="ncAdd" aria-label="Ajouter le candidat">Ajouter</button><span class="small" id="ncMsg"></span></div></div>`;
  const c = S.cands[S.candSel];
  if (c) h += candDetail(c);
  h += `<h2>Banque de cas de problem solving</h2><div class="grid2">${CASES.map((k) => `<div class="panel"><h3><span class="tag">${k.k}</span> ${esc(k.t)}</h3><p class="small">${esc(k.enonce)}</p><div class="lbl">Ce que l'on attend</div><p class="small">${esc(k.attendus)}</p></div>`).join("")}</div>
  <div class="panel" style="margin-top:12px"><div class="lbl">Grille de la séance de problem solving</div><div class="rubric">${PS_GRID.map(([n, t]) => `<div class="r${n}"><b>${n}</b> · ${esc(t)}</div>`).join("")}</div></div>`;
  return h;
}
function candDetail(c) {
  const st = candStages(c),
    p = S.postes.find((x) => x.id === c.poste) || {};
  let h = `<h2 id="candBox">Dossier : ${esc(c.nom)}</h2><div class="panel" data-cbox="${esc(c.id)}"><dl class="diag">
   <dt>Poste</dt><dd>${esc(p.titre || "–")} · ${esc(p.grade || "")}</dd><dt>Contact</dt><dd><input data-cf="contact" value="${esc(c.contact || "")}"></dd>
   <dt>Voie</dt><dd><select data-cf="voie">${Object.keys(ROUTES)
     .map((v) => `<option ${c.voie === v ? "selected" : ""}>${v}</option>`)
     .join("")}</select></dd>
   ${c.voie === "Recrutement direct" ? `<dt>Justification du recrutement direct</dt><dd><textarea data-cf="motifDirect" placeholder="Pourquoi pas de processus normal : profil déjà évalué en mission, urgence d'un mandat, compétence rare… Approuvée par la direction.">${esc(c.motifDirect || "")}</textarea></dd>` : ""}
   <dt>Étapes retenues</dt><dd class="row small">${Object.keys(STAGES)
     .map(
       (k) =>
         `<label class="row" style="gap:4px"><input type="checkbox" data-cst="${k}" ${st.includes(k) ? "checked" : ""}> ${esc(STAGES[k].t)}</label>`,
     )
     .join("")}</dd>
   <dt>Cas de problem solving</dt><dd><select data-cf="cas"><option value="">–</option>${CASES.map((k) => `<option value="${k.k}" ${c.cas === k.k ? "selected" : ""}>${k.k} · ${esc(k.t)}</option>`).join("")}</select></dd></dl>`;
  h += `<div class="tw" style="margin-top:10px"><table><thead><tr><th>Étape</th><th>Date</th><th>Évaluateur</th><th>Note</th><th>Résultat</th><th>Observations</th></tr></thead><tbody>${st
    .map((k) => {
      const r = (c.res || {})[k] || {};
      return `<tr data-cr="${k}"><td style="min-width:200px"><b>${esc(STAGES[k].t)}</b><div class="small muted">${esc(STAGES[k].d)}</div></td><td><input type="date" data-rf="date" value="${esc(r.date || "")}"></td><td><input data-rf="eval" value="${esc(r.eval || "")}" style="width:130px"></td><td><select data-rf="note"><option value="">–</option>${[1, 2, 3, 4].map((n) => `<option ${r.note === n ? "selected" : ""}>${n}</option>`).join("")}</select></td><td><select data-rf="resultat"><option value="">–</option>${["Validé", "Ajourné", "Échec"].map((x) => `<option ${r.resultat === x ? "selected" : ""}>${x}</option>`).join("")}</select></td><td><input data-rf="comment" value="${esc(r.comment || "")}" style="min-width:160px"></td></tr>`;
    })
    .join("")}</tbody></table></div>`;
  h += `<div class="lbl" style="margin-top:14px">Grille de compétences (consolidée après les entretiens, de 1 à 4)</div><div class="row small">${COMPS.map((k) => `<label>${esc(k)} <select data-sc="${esc(k)}"><option value="">–</option>${[1, 2, 3, 4].map((n) => `<option ${(c.score || {})[k] === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>`).join("")}</div>
   <p class="small muted">Moyenne ${n1(candScore(c))} ${pill(candFeu(c))} · Règle proposée : moyenne d'au moins 3 et aucune compétence à 1 pour retenir.</p>`;
  h += `<dl class="diag" style="margin-top:10px"><dt>Décision</dt><dd><select data-cf="decision"><option value="">en cours</option>${["Retenu", "Non retenu", "Vivier"].map((x) => `<option ${c.decision === x ? "selected" : ""}>${x}</option>`).join("")}</select></dd>
   <dt>Offre envoyée le</dt><dd><input type="date" data-cf="dateOffre" value="${esc(c.dateOffre || "")}"> acceptée <select data-cf="accepte"><option value="">–</option><option ${c.accepte === "Oui" ? "selected" : ""}>Oui</option><option ${c.accepte === "Non" ? "selected" : ""}>Non</option></select></dd>
   <dt>Date d'arrivée</dt><dd><input type="date" data-cf="arrivee" value="${esc(c.arrivee || "")}"></dd></dl>
   <div class="row" style="margin-top:10px"><button type="button" class="btn" id="cSave">Enregistrer</button><button type="button" class="btn ghost" id="cOffer" title="Produire la lettre d'offre">Produire l'offre</button>${c.decision === "Retenu" && c.accepte === "Oui" && !c.consultantId ? `<label class="small">Manager direct <select id="cMan"><option value="">choisir</option>${S.team.map((t) => `<option value="${esc(t.id)}">${esc(t.nom)}</option>`).join("")}</select></label><button type="button" class="btn ghost" id="cHire" title="Créer la fiche consultant et le contrat">Valider l'embauche</button>` : ""}${c.consultantId ? `<span class="pill Vert">intégré : ${esc(c.consultantId)}</span>` : ""}<span class="small" id="cMsg"></span></div></div><div id="docOut"></div>`;
  return h;
}
function genOffer(c) {
  const o = org(),
    p = S.postes.find((x) => x.id === c.poste) || {},
    today = dateDoc(todayIso());
  const title = `Lettre d'offre – ${c.nom}`;
  const body = `<p class="note">Modèle généré par l'Académie Synergie Sahel. À faire valider par un conseil juridique avant envoi.</p><p class="droite">${esc(o.ville)}, le ${today}</p><p><b>${esc(c.nom)}</b></p><p><b>Objet : proposition d'engagement</b></p><p>Madame, Monsieur,</p><p>À l'issue de notre processus de sélection, nous avons le plaisir de vous proposer le poste de <b>${p.titre ? esc(p.titre) : manque("intitulé du poste")}</b> ${p.grade ? ` (${esc(p.grade)})` : ""} au sein du pôle ${p.pole ? esc(p.pole) : manque("pôle du poste")}, à compter du ${c.arrivee ? dateDoc(c.arrivee) : manque("date d'arrivée")}.</p><p>Le type de contrat, la rémunération et les autres conditions figureront au contrat qui vous sera remis, accompagné du Règlement Intérieur de Synergie Sahel. Votre intégration comprend le parcours de formation de votre grade, à raison de deux jours par mois.</p><p>Nous vous remercions de nous faire part de votre réponse au plus tard <span class="nb">le <span class="ligne"></span>.</span></p><p>Veuillez agréer, Madame, Monsieur, l'expression de nos salutations distinguées.</p><div class="lettre-sig">${blocSignature(o, "lettre")}</div><p class="accord"><i>Bon pour accord, mention manuscrite « Lu et approuvé »</i><br><span class="nb">Date et signature : <span class="ligne"></span></span></p>`;
  return { title, html: docShell(title, body), body };
}
function readCand(id) {
  const box = document.querySelector(`[data-cbox="${CSS.escape(id)}"]`),
    c = JSON.parse(JSON.stringify(S.cands[id]));
  box.querySelectorAll("[data-cf]").forEach((el) => (c[el.dataset.cf] = el.value));
  c.etapes = [...box.querySelectorAll("[data-cst]")].filter((x) => x.checked).map((x) => x.dataset.cst);
  c.res = c.res || {};
  box.querySelectorAll("[data-cr]").forEach((tr) => {
    const r = {};
    tr.querySelectorAll("[data-rf]").forEach((el) => {
      if (el.value !== "") r[el.dataset.rf] = el.dataset.rf === "note" ? Number(el.value) : el.value;
    });
    c.res[tr.dataset.cr] = r;
  });
  c.score = {};
  box.querySelectorAll("[data-sc]").forEach((el) => {
    if (el.value) c.score[el.dataset.sc] = Number(el.value);
  });
  return c;
}
async function saveCand() {
  const id = S.candSel,
    c = readCand(id),
    m = $("#cMsg");
  if (c.voie === "Recrutement direct" && !String(c.motifDirect || "").trim()) {
    m.className = "err";
    m.textContent = "Justifiez le recrutement direct.";
    return;
  }
  if (c.decision === "Retenu" && candStages(c).includes("ref") && (c.res.ref || {}).resultat !== "Validé") {
    m.className = "err";
    m.textContent = "Les références doivent être vérifiées avant de retenir.";
    return;
  }
  try {
    await S.db.doc("recrut/" + id).set(c);
    m.className = "saved";
    m.textContent = "Dossier enregistré";
  } catch (e) {
    m.className = "err";
    m.textContent = messageErreur(e, "Réservé à la direction.");
  }
}
async function hireCand() {
  const c = S.cands[S.candSel],
    p = S.postes.find((x) => x.id === c.poste) || {},
    m = $("#cMsg");
  const manager = $("#cMan").value;
  if (!manager) {
    m.className = "err";
    m.textContent = "Choisissez le manager direct : c'est lui qui validera les congés.";
    return;
  }
  const id = nouveauCid();
  try {
    await S.db.doc("team/" + id).create({
      id,
      nom: c.nom,
      grade: p.grade || "Associate",
      pole: p.pole || "",
      entree: c.arrivee || todayIso(),
      coach: manager,
      fictif: !!c.fictif,
    });
    await S.db.doc("rh/" + id).set({
      cid: id,
      type: "",
      poste: p.titre || p.grade || "",
      start: c.arrivee || "",
      end: "",
      lieu: "N'Djaména",
      regime: "Présentiel",
      preavis: "30",
      riRemis: "",
      origine: "Recrutement " + (c.voie || ""),
    });
    await S.db.doc("recrut/" + c.id).set({ ...c, consultantId: id });
    if (p.id) await S.db.doc("postes/" + p.id).set({ ...p, statut: "Pourvu" });
    S.csel = id;
    S.next = { cid: id, step: "fiche" };
    logAct("recrutement", `Intégration de ${c.nom}`, id);
    go("contrats");
  } catch (e) {
    m.className = "err";
    m.textContent = messageErreur(e, "Échec : réservé à la direction.");
  }
}
export function bindRec() {
  document.querySelectorAll("[data-cand]").forEach(
    (el) =>
      (el.onclick = () => {
        S.candSel = el.dataset.cand;
        render();
        const b = document.getElementById("candBox");
        if (b) b.scrollIntoView();
      }),
  );
  document.querySelectorAll("[data-pstat]").forEach(
    (el) =>
      (el.onchange = async () => {
        const p = S.postes.find((x) => x.id === el.dataset.pstat);
        try {
          await S.db.doc("postes/" + p.id).set({ ...p, statut: el.value });
        } catch (e) {}
      }),
  );
  const np = $("#npAdd");
  if (np)
    np.onclick = async () => {
      const t = $("#npT").value.trim(),
        m = $("#npMsg");
      if (!t) {
        m.className = "err";
        m.textContent = "Intitulé requis.";
        return;
      }
      try {
        await S.db.collection("postes").add({
          titre: t,
          grade: $("#npG").value,
          pole: $("#npP").value.trim(),
          ouverture: todayIso(),
          statut: "Ouvert",
        });
        m.className = "saved";
        m.textContent = "Poste ouvert";
      } catch (e) {
        m.className = "err";
        m.textContent = messageErreur(e, "Réservé à la direction.");
      }
    };
  const nc = $("#ncAdd");
  if (nc)
    nc.onclick = async () => {
      const n = $("#ncN").value.trim(),
        m = $("#ncMsg");
      if (!n) {
        m.className = "err";
        m.textContent = "Nom requis.";
        return;
      }
      if (!$("#ncP").value) {
        m.className = "err";
        m.textContent = "Ouvrez d'abord un poste.";
        return;
      }
      try {
        const ref = S.db.collection("recrut").doc();
        await ref.set({
          id: ref.id,
          nom: n,
          contact: $("#ncC").value.trim(),
          poste: $("#ncP").value,
          voie: $("#ncV").value,
          etapes: ROUTES[$("#ncV").value],
          res: {},
          score: {},
          createdAt: new Date().toISOString(),
        });
        S.candSel = ref.id;
        m.className = "saved";
        m.textContent = "Candidat ajouté";
      } catch (e) {
        m.className = "err";
        m.textContent = messageErreur(e, "Réservé à la direction.");
      }
    };
  const cs = $("#cSave");
  if (cs) cs.onclick = saveCand;
  const ch = $("#cHire");
  if (ch) ch.onclick = hireCand;
  const co = $("#cOffer");
  if (co)
    co.onclick = () => {
      const c = S.cands[S.candSel];
      produce({ type: "offre", cid: "", nom: c.nom, objet: "Candidat" }, () => genOffer(c));
    };
  const cv = document.querySelector('[data-cf="voie"]');
  if (cv)
    cv.onchange = () => {
      const box = cv.closest("[data-cbox]");
      const st = ROUTES[cv.value];
      box.querySelectorAll("[data-cst]").forEach((x) => (x.checked = st.includes(x.dataset.cst)));
    };
}
