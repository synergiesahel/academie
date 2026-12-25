/**
 * Livraison et performance · évaluation de la performance
 * Cycles, auto-évaluation, avis du reviewer, entretiens individuels.
 * Écrit dans evaluations, unaun et validations.
 */
import { patchDoc } from "../../core/data.js";
import { $ } from "../../core/dom.js";
import { esc, fr, nowIso, todayIso } from "../../core/format.js";
import { meCid, myCid, myNom, peut, vueMoi } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { roleDuCid } from "../quotidien/service.js";
import { coachName } from "./service.js";
import { tile } from "../../ui/indicator-card.js";
import { head } from "../../ui/page-header.js";
import { messageErreur } from "../../core/errors.js";

/* ---------- Évaluation de la performance (note 202612, annexes 1 à 3) ---------- */
const EDOM = [
  ["qualite", "Qualité du travail", "Livrables justes, analyse solide, problèmes réglés"],
  ["organisation", "Organisation et délais", "Délais tenus ou retards signalés tôt, tracker à jour"],
  ["communication", "Communication et relations", "Avec l'équipe, les clients, les partenaires et le terrain"],
  [
    "equipe",
    "Esprit d'équipe et conduite",
    "Entraide, formation suivie, respect du Règlement intérieur et du Code de bonne conduite ; pour la direction, pilotage de l'équipe",
  ],
];
const ESCALE = { 1: "À améliorer", 2: "Conforme", 3: "Fort", 4: "Très fort" };
const EDEC = ["Maintien", "Promotion", "Plan d'amélioration", "Prime"];
const ESTAT = ["Fiche à remplir", "Fiche remise", "1x1 d'évaluation fait", "Examiné en comité", "Clos et signé"];
export const ECYCLES = {
  "2026-12": {
    lab: "Décembre 2026",
    steps: [
      ["Lancement", "2026-12-07"],
      ["Fiches remises", "2026-12-11"],
      ["1x1 d'évaluation", "2026-12-14", "2026-12-18"],
      ["Comité", "2026-12-21"],
      ["1x1 de retour", "2026-12-22", "2026-12-23"],
      ["Clôture", "2026-12-24"],
    ],
    dev: false,
  },
  "2027-06": { lab: "Juin 2027", steps: [], dev: true },
};
/** État du cycle d'évaluation en cours, pour la page d'accueil. */
export function etatEvaluations(cy = "2026-12") {
  const C = ECYCLES[cy],
    E = evalsOf(cy),
    t = todayIso(),
    suivante = C.steps.find(([, d1, d2]) => (d2 || d1) >= t);
  return {
    lab: C.lab,
    total: E.length,
    parStatut: ESTAT.map((st) => [st, E.filter((e) => (e.statut || ESTAT[0]) === st).length]),
    clos: E.filter((e) => e.statut === ESTAT[ESTAT.length - 1]).length,
    suivante: suivante ? { lab: suivante[0], date: suivante[1] } : null,
  };
}
function eGlob(n) {
  if (!n) return null;
  const v = EDOM.map(([k]) => Number(n[k] && n[k].n));
  if (v.some((x) => !(x >= 1))) return null;
  return Math.round(((v[0] * 2 + v[1] + v[2] + v[3]) / 5) * 10) / 10;
}
function evalsOf(cy) {
  return Object.values(S.evals || {}).filter((e) => e.cycle === cy);
}
function canEvalSelf(e) {
  return !!S.live && (peut("equipe.ecrire") || (myCid() && myCid() === e.cid));
}
function canEvalRev(e) {
  return !!S.live && (peut("equipe.ecrire") || (myCid() && myCid() === e.reviewer));
}
export function vEval() {
  const cy = S.ecy || "2026-12",
    C = ECYCLES[cy] || ECYCLES["2026-12"],
    moi = vueMoi("evaluation"),
    me = moi ? meCid() : myCid();
  let E = evalsOf(cy).sort((a, b) => String(a.cid).localeCompare(String(b.cid)));
  const visible = E.filter((e) => e.cid === me || (!moi && (peut("equipe.ecrire") || e.reviewer === me)));
  let h = head(
    "Évaluation de la performance",
    "Deux fois par an, chaque personne fait le point avec son reviewer sur une seule fiche ; le comité de direction harmonise les notes et décide des suites. Chaque mois, un 1x1 de 30 minutes entretient le suivi.",
    `<div class="row"><select id="eCy" aria-label="Cycle">${Object.entries(ECYCLES)
      .map(([k, v]) => `<option value="${k}" ${k === cy ? "selected" : ""}>Cycle ${esc(v.lab)}</option>`)
      .join("")}</select></div>`,
  );
  h += `<style>.ev-tl{display:grid;grid-template-columns:repeat(6,1fr);gap:2px;margin:0 0 22px}.ev-tl div{background:var(--sunk);padding:14px 14px 12px}.ev-tl div.on{background:var(--ink);color:var(--surface)}.ev-tl div.done{background:var(--accent-soft)}.ev-tl b{display:block;font-size:13.5px;margin-bottom:4px}.ev-tl span{font-size:12px;opacity:.75}
  .ev-sc{display:grid;grid-template-columns:repeat(4,1fr);gap:2px;margin:6px 0 0}.ev-sc div{padding:10px;font-size:12.5px;background:var(--surface);border:1px solid var(--line)}.ev-sc b{font-size:18px;display:block}
  .ev-g{font-size:40px;font-family:var(--display);font-weight:600;line-height:1}.ev-card{border:1px solid var(--line);background:var(--surface);padding:20px;margin:0 0 14px}.ev-card h3{margin:0 0 12px}.ev-card textarea{width:100%;min-height:58px}.ev-card table{width:100%}.ev-card td,.ev-card th{vertical-align:top}
  @media (max-width:860px){.ev-tl{grid-template-columns:repeat(2,1fr)}}</style>`;
  if (C.steps.length) {
    const t = todayIso();
    h += `<div class="ev-tl">${C.steps
      .map(([l, d1, d2]) => {
        const end = d2 || d1,
          cls = t > end ? "done" : (t >= d1 && t <= end) || (!d2 && t === d1) ? "on" : "";
        return `<div class="${cls}"><b>${esc(l)}</b><span>${d2 ? `du ${fr(d1)} au ${fr(d2)}` : fr(d1)}</span></div>`;
      })
      .join("")}</div>`;
  }
  if (C.dev)
    h += `<div class="banner info">En juin, l'évaluation sert au développement seulement ; les décisions de promotion et de prime se prennent en décembre.</div>`;
  const cnt = (i) => E.filter((e) => ESTAT.indexOf(e.statut || ESTAT[0]) >= i).length;
  /* Depuis « Mon espace » : ma fiche seule, sans les comptes ni la liste de l'équipe. */
  if (moi && !visible.length)
    h += `<div class="panel empty">Aucune fiche d'évaluation n'est ouverte à votre nom pour ce cycle.</div>`;
  if (!moi)
    h += `<div class="tiles">${tile("Personnes évaluées", String(E.length), "", "cycle " + esc(C.lab))}${tile("Fiches remises", `${cnt(1)}/${E.length}`, cnt(1) === E.length ? "Vert" : "Orange", "échéance " + fr((C.steps[1] || [])[1]))}${tile("1x1 d'évaluation faits", `${cnt(2)}/${E.length}`, "", "")}${tile("Clos et signés", `${cnt(4)}/${E.length}`, "", "")}</div>`;
  if (!moi)
    h += `<h2>Qui évalue qui</h2><div class="tw"><table><thead><tr><th>Personne évaluée</th><th>Fonction</th><th>Reviewer</th><th class="num">Note auto</th><th class="num">Note retenue</th><th>Étape</th></tr></thead><tbody>${
      visible
        .map((e) => {
          const g1 = eGlob(e.recto && e.recto.notes),
            g2 = eGlob(e.verso && e.verso.notes);
          return `<tr class="click" data-esel="${esc(e.id)}"><td style="white-space:nowrap"><span class="tag">${esc(e.cid)}</span> ${esc(coachName(e.cid))}${e.cid === me ? ' <span class="small muted">vous</span>' : ""}</td><td class="small">${esc(e.fonction || "")}</td><td style="white-space:nowrap">${esc(coachName(e.reviewer))}${e.reviewer === me ? ' <span class="small muted">vous</span>' : ""}${e.reviewerNote ? `<div class="small muted">${esc(e.reviewerNote)}</div>` : ""}</td><td class="num">${g1 == null ? "–" : String(g1).replace(".", ",")}</td><td class="num">${g2 == null ? "–" : String(Math.round(g2))}</td><td>${(() => {
            const st = e.statut || ESTAT[0],
              c = st === "Clos et signé" ? "Vert" : st === "Fiche à remplir" ? "Orange" : "";
            return c ? `<span class="pill ${c}">${esc(st)}</span>` : esc(st);
          })()}</td></tr>`;
        })
        .join("") || `<tr><td colspan="6" class="muted">Aucune fiche à afficher pour vous dans ce cycle.</td></tr>`
    }</tbody></table></div>`;
  const sel = visible.find((e) => e.id === S.esel) || visible.find((e) => e.cid === me) || visible[0];
  if (sel) {
    S.esel = sel.id;
    h += evalForm(sel);
  }
  if (!moi && peut("equipe.ecrire")) {
    h += `<h2>Tableau du comité</h2><p class="small muted">Chacun sort quand son propre cas est examiné. Toute note 1 ou 4 est justifiée par un fait.</p><div class="tw"><table><thead><tr><th>Personne</th><th class="num">Note auto</th><th class="num">Note retenue</th><th>Décision</th><th>Action prioritaire</th></tr></thead><tbody>${E.map(
      (e) => {
        const g1 = eGlob(e.recto && e.recto.notes),
          g2 = eGlob(e.verso && e.verso.notes);
        return `<tr><td><span class="tag">${esc(e.cid)}</span> ${esc(coachName(e.cid))}</td><td class="num">${g1 == null ? "–" : Math.round(g1)}</td><td class="num">${g2 == null ? "–" : Math.round(g2)}</td><td>${esc((e.comite && e.comite.decision) || "–")}</td><td class="small">${esc(((e.actions || [])[0] || {}).t || "")}</td></tr>`;
      },
    ).join("")}</tbody></table></div>`;
  }
  h += `<h2>Les suites</h2><div class="tw"><table><thead><tr><th>Décision</th><th>Règle</th></tr></thead><tbody>
   <tr><td>Développement</td><td class="small">Trois actions par personne, prises dans le programme de formation existant.</td></tr>
   <tr><td>Promotion</td><td class="small">En décembre seulement : note globale d'au moins 3 et au moins un an dans le grade.</td></tr>
   <tr><td>Contrat</td><td class="small">Dès qu'un domaine est noté 1 : trois mois d'amélioration avec 1x1 tous les quinze jours, avant toute décision sur le contrat.</td></tr>
   <tr><td>Prime</td><td class="small">À partir d'une note globale de 3. Le montant est fixé à part par la Gérante.</td></tr>
   <tr><td>Direction</td><td class="small">Les mêmes règles s'appliquent. La décision est prise par les deux autres membres du comité, la personne concernée étant sortie.</td></tr></tbody></table></div>`;
  return h;
}
function evalForm(e) {
  const rs = !canEvalSelf(e) ? "disabled" : "",
    rv = !canEvalRev(e) ? "disabled" : "",
    ra = !(S.live && peut("equipe.ecrire")) ? "disabled" : "";
  /* Étapes dans l'ordre (même règle dans la base) : fiche remise, 1x1, comité, clôture par la gérante. */
  const rang = ESTAT.indexOf(e.statut || ESTAT[0]),
    deLaGerante = roleDuCid(e.cid) === "Gérante",
    cloture = peut("signer") ? e.cid !== myCid() : deLaGerante && peut("renouvellements.decider"),
    apres = (n, raison) => (rang < n ? `disabled title="${raison}"` : "");
  const R = e.recto || {},
    V = e.verso || {},
    K = e.comite || {},
    A = e.actions || [],
    g2 = eGlob(V.notes),
    g1 = eGlob(R.notes);
  const sel = (k, v, dis, attr) =>
    `<select ${attr}="${k}" ${dis}><option value="">–</option>${[1, 2, 3, 4].map((n) => `<option value="${n}" ${Number(v) === n ? "selected" : ""}>${n} · ${ESCALE[n]}</option>`).join("")}</select>`;
  let h = `<h2>Fiche de ${esc(coachName(e.cid))}</h2><div class="row small muted" style="margin:-6px 0 12px">Fonction : ${esc(e.fonction || "")} · Reviewer : ${esc(coachName(e.reviewer))} · Cycle : ${esc((ECYCLES[e.cycle] || {}).lab || e.cycle)}${e.source ? ` · <a href="${esc(e.source)}" target="_blank" rel="noopener" title="Fiche d'origine dans Drive">fiche d'origine</a>` : ""}</div>`;
  h += `<div class="grid2"><div class="ev-card" data-eform="${esc(e.id)}"><h3>Recto : la personne évaluée</h3><p class="small muted">30 minutes au plus. Trois lignes au plus par case. Partir du tracker et du journal des 1x1.</p>
   <div class="lbl">Ce que j'ai apporté de plus important</div><textarea data-er="apport" ${rs}>${esc(R.apport || "")}</textarea>
   <div class="lbl">Ce que je veux améliorer</div><textarea data-er="ameliorer" ${rs}>${esc(R.ameliorer || "")}</textarea>
   <div class="lbl">Le soutien dont j'ai besoin</div><textarea data-er="soutien" ${rs}>${esc(R.soutien || "")}</textarea>
   <div class="tw cartes" style="margin-top:10px"><table><thead><tr><th>Domaine</th><th>Ma note</th><th>Un exemple qui la justifie</th></tr></thead><tbody>${EDOM.map(([k, l, d]) => `<tr><td class="entier" title="${esc(d)}">${l}</td><td class="entier" data-label="Ma note">${sel(k, R.notes && R.notes[k] && R.notes[k].n, rs, "data-ern")}</td><td class="entier" data-label="Un exemple qui la justifie"><textarea data-ere="${k}" ${rs} style="min-height:44px">${esc((R.notes && R.notes[k] && R.notes[k].ex) || "")}</textarea></td></tr>`).join("")}</tbody></table></div>
   <div class="row" style="margin-top:10px"><span class="small">Note auto : <b>${g1 == null ? "–" : String(g1).replace(".", ",")}</b></span>${rs ? "" : `<button type="button" class="btn" data-esave="recto">Enregistrer</button><button type="button" class="btn ghost" data-esave="remettre" title="Remettre ma fiche au reviewer">Transmettre</button>`}<span class="small" data-emsg="recto"></span></div></div>
   <div class="ev-card" data-eform2="${esc(e.id)}"><h3>Verso : le reviewer</h3><div class="lbl">Après le 1x1 d'évaluation</div>
   <div class="tw cartes"><table><thead><tr><th>Domaine</th><th>Note convenue</th><th>Commentaire (un fait)</th></tr></thead><tbody>${EDOM.map(([k, l]) => `<tr><td class="entier">${l}</td><td class="entier" data-label="Note convenue">${sel(k, V.notes && V.notes[k] && V.notes[k].n, rv, "data-evn")}</td><td class="entier" data-label="Commentaire du reviewer (un fait)"><textarea data-evc="${k}" ${rv} style="min-height:44px">${esc((V.notes && V.notes[k] && V.notes[k].com) || "")}</textarea></td></tr>`).join("")}</tbody></table></div>
   <div class="lbl">Points forts</div><textarea data-ev="forts" ${rv}>${esc(V.forts || "")}</textarea>
   <div class="lbl">Axes de progrès</div><textarea data-ev="progres" ${rv}>${esc(V.progres || "")}</textarea>
   <div class="lbl">Désaccord éventuel</div><textarea data-ev="desaccord" ${rv}>${esc(V.desaccord || "")}</textarea>
   <div class="lbl" style="margin-top:12px">Trois actions pour le prochain cycle</div>${[0, 1, 2].map((i) => `<div class="row" style="gap:6px;margin-bottom:6px"><span class="small">${i + 1}</span><input data-eat="${i}" aria-label="Action ${i + 1}" value="${esc((A[i] || {}).t || "")}" placeholder="action prise dans le programme de formation" style="flex:1" ${rv}><input type="date" data-eae="${i}" aria-label="Échéance de l'action ${i + 1}" value="${esc((A[i] || {}).e || "")}" ${rv}></div>`).join("")}
   <div class="row" style="margin-top:10px">${rv ? "" : `<button type="button" class="btn" data-esave="verso">Enregistrer</button><button type="button" class="btn ghost" data-esave="1x1" ${apres(1, "La fiche doit d'abord être remise") || 'title="Marquer le 1x1 d\'évaluation comme fait"'}>Confirmer 1x1</button>`}<span class="small" data-emsg="verso"></span></div></div></div>`;
  const one = g2 != null && EDOM.some(([k]) => Number(V.notes[k].n) === 1);
  h += `<div class="ev-card"><h3>Après le comité</h3><div class="row" style="gap:28px;align-items:flex-end"><div><div class="lbl">Note globale (qualité × 2 + 3 autres) ÷ 5</div><div class="ev-g">${g2 == null ? "–" : Math.round(g2)}</div><div class="small muted">${g2 == null ? "en attente des notes convenues" : "calcul : " + String(g2).replace(".", ",")}</div></div>
   <label class="small">Décision <select data-ek="decision" ${ra}><option value="">–</option>${EDEC.map((d) => `<option ${K.decision === d ? "selected" : ""}>${d}</option>`).join("")}</select></label>
   <label class="small">Observation du comité <input data-ek="obs" value="${esc(K.obs || "")}" style="width:260px" ${ra}></label>
   ${ra ? "" : `<button type="button" class="btn" data-esave="comite" ${apres(2, "Le 1x1 d'évaluation doit d'abord être fait")}>Enregistrer</button>${cloture ? `<button type="button" class="btn ghost" data-esave="clore" ${apres(3, "Le comité doit d'abord avoir décidé")}>Clore et signer</button>` : `<span class="small muted">${deLaGerante ? "La direction clôt et signe." : "La gérante clôt et signe."}</span>`}`}<span class="small" data-emsg="comite"></span></div>
   ${one ? `<p class="small" style="margin:10px 0 0"><span class="pill Rouge">Rouge</span> Un domaine est noté 1 : trois mois d'amélioration avec 1x1 tous les quinze jours avant toute décision sur le contrat.</p>` : ""}
   ${g2 != null && Math.round(g2) >= 3 && e.cycle.endsWith("-12") ? `<p class="small muted" style="margin:10px 0 0">Note globale d'au moins 3 : prime possible (montant fixé par la Gérante) ; promotion possible si au moins un an dans le grade.</p>` : ""}
   <p class="small muted" style="margin:10px 0 0">Signatures : ${["evalue", "reviewer", deLaGerante ? "direction" : "gerante"].map((k) => `${{ evalue: "évalué(e)", reviewer: "reviewer", gerante: "Gérante", direction: "Direction" }[k]} ${e.signe && e.signe[k] ? "✓ " + fr(e.signe[k]) : "……"}`).join(" · ")}</p></div>`;
  const J = ((S.unaun || {})[e.cid] || {}).e || {},
    JL = Object.entries(J)
      .map(([id, x]) => ({ id, ...x }))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  h += `<div class="ev-card"><h3>Journal des 1x1 mensuels</h3><p class="small muted">30 minutes, la première semaine du mois. Quatre questions : qu'est-ce qui avance, qu'est-ce qui bloque, quel retour dans chaque sens, quelle priorité pour le mois. Obligatoire à partir de janvier 2027.</p>
   ${JL.length ? `<div class="tw"><table><thead><tr><th>Date</th><th>Ce qui avance / ce qui bloque</th><th>Retour dans chaque sens</th><th>Priorité du mois</th></tr></thead><tbody>${JL.map((x) => `<tr><td style="white-space:nowrap">${fr(x.date)}</td><td class="small">${esc(x.avance || "")}</td><td class="small">${esc(x.retour || "")}</td><td class="small">${esc(x.priorite || "")}</td></tr>`).join("")}</tbody></table></div>` : `<p class="small muted">Aucun 1x1 inscrit pour l'instant.</p>`}
   ${rv ? "" : `<div class="champs" style="margin-top:12px"><label>Date <input type="date" id="j1D" value="${esc(todayIso())}"></label><label>Ce qui avance ou bloque <input id="j1A"></label><label>Retour dans chaque sens <input id="j1R"></label><label>Priorité du mois <input id="j1P"></label></div><div class="row" style="margin-top:12px"><button type="button" class="btn ghost" id="j1Add">Nouveau 1x1</button><span class="small" id="j1Msg"></span></div>`}</div>`;
  return h;
}
async function saveEval(kind) {
  const e = JSON.parse(JSON.stringify((S.evals || {})[S.esel] || null));
  if (!e) return;
  const m = document.querySelector(
      `[data-emsg="${kind === "remettre" ? "recto" : kind === "1x1" ? "verso" : kind === "clore" ? "comite" : kind}"]`,
    ),
    f1 = document.querySelector("[data-eform]"),
    f2 = document.querySelector("[data-eform2]");
  const now = todayIso();
  if (kind === "recto" || kind === "remettre") {
    const R = { ...(e.recto || {}), notes: {} };
    f1.querySelectorAll("[data-er]").forEach((x) => (R[x.dataset.er] = x.value.trim()));
    EDOM.forEach(([k]) => {
      R.notes[k] = {
        n: Number(f1.querySelector(`[data-ern="${k}"]`).value) || null,
        ex: f1.querySelector(`[data-ere="${k}"]`).value.trim(),
      };
    });
    if (kind === "remettre" && EDOM.some(([k]) => !R.notes[k].n || !R.notes[k].ex)) {
      m.className = "err";
      m.textContent = "Chaque note doit s'appuyer sur un exemple concret.";
      return;
    }
    e.recto = R;
    if (kind === "remettre") {
      e.statut = ESTAT[Math.max(1, ESTAT.indexOf(e.statut || ESTAT[0]))];
      e.remiseLe = now;
      e.signe = { ...(e.signe || {}) };
    }
  }
  if (kind === "verso" || kind === "1x1") {
    const V = { ...(e.verso || {}), notes: {} };
    f2.querySelectorAll("[data-ev]").forEach((x) => (V[x.dataset.ev] = x.value.trim()));
    EDOM.forEach(([k]) => {
      V.notes[k] = {
        n: Number(f2.querySelector(`[data-evn="${k}"]`).value) || null,
        com: f2.querySelector(`[data-evc="${k}"]`).value.trim(),
      };
    });
    if (EDOM.some(([k]) => [1, 4].includes(V.notes[k].n) && !V.notes[k].com)) {
      m.className = "err";
      m.textContent = "Toute note 1 ou 4 est justifiée par un fait.";
      return;
    }
    e.verso = V;
    e.actions = [0, 1, 2].map((i) => ({
      t: f2.querySelector(`[data-eat="${i}"]`).value.trim(),
      e: f2.querySelector(`[data-eae="${i}"]`).value,
    }));
    if (kind === "1x1") {
      if (eGlob(V.notes) == null) {
        m.className = "err";
        m.textContent = "Saisissez les quatre notes convenues.";
        return;
      }
      e.statut = ESTAT[Math.max(2, ESTAT.indexOf(e.statut || ESTAT[0]))];
      e.unaunLe = now;
    }
  }
  if (kind === "comite" || kind === "clore") {
    const K = { ...(e.comite || {}) };
    document.querySelectorAll("[data-ek]").forEach((x) => (K[x.dataset.ek] = x.value.trim()));
    K.globale = eGlob(e.verso && e.verso.notes);
    e.comite = K;
    if (!K.decision) {
      m.className = "err";
      m.textContent = "Choisissez la décision.";
      return;
    }
    if (K.decision === "Promotion" && !e.cycle.endsWith("-12")) {
      m.className = "err";
      m.textContent = "Les promotions se décident en décembre seulement.";
      return;
    }
    if ((K.decision === "Prime" || K.decision === "Promotion") && !(Math.round(K.globale || 0) >= 3)) {
      m.className = "err";
      m.textContent = "Prime ou promotion : note globale d'au moins 3.";
      return;
    }
    e.statut = ESTAT[Math.max(kind === "clore" ? 4 : 3, ESTAT.indexOf(e.statut || ESTAT[0]))];
  }
  e.updatedAt = nowIso();
  try {
    await S.db.doc("evaluations/" + e.id).set(e);
    S.evals[e.id] = e;
    m.className = "saved";
    m.textContent = "Enregistré";
    if (kind !== "recto" && kind !== "verso") render();
  } catch (x) {
    m.className = "err";
    m.textContent = messageErreur(x, "Refusé : droits insuffisants.");
  }
}
export function bindEval() {
  const c = $("#eCy");
  if (c)
    c.onchange = () => {
      S.ecy = c.value;
      S.esel = null;
      render();
    };
  document.querySelectorAll("[data-esel]").forEach(
    (el) =>
      (el.onclick = () => {
        S.esel = el.dataset.esel;
        render();
      }),
  );
  document.querySelectorAll("[data-esave]").forEach((b) => (b.onclick = () => saveEval(b.dataset.esave)));
  const j = $("#j1Add");
  if (j)
    j.onclick = async () => {
      const e = (S.evals || {})[S.esel],
        m = $("#j1Msg");
      if (!e) return;
      const id = Date.now().toString(36);
      const x = {
        date: $("#j1D").value || todayIso(),
        avance: $("#j1A").value.trim(),
        retour: $("#j1R").value.trim(),
        priorite: $("#j1P").value.trim(),
        par: myNom(),
      };
      if (!x.avance && !x.priorite) {
        m.className = "err";
        m.textContent = "Écrivez au moins ce qui avance et la priorité.";
        return;
      }
      try {
        await patchDoc("unaun/" + e.cid, { e: { [id]: x } }, { cid: e.cid, reviewer: e.reviewer });
        m.className = "saved";
        m.textContent = "1x1 inscrit";
      } catch (err) {
        m.className = "err";
        m.textContent = messageErreur(err, "Refusé : droits insuffisants.");
      }
    };
}
