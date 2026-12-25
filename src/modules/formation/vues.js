/**
 * Formation · rubriques
 * Parcours mois par mois, toolkits, bibliothèque d'outils, formations en
 * ligne, programmes externes (contenu statique).
 */
import { $ } from "../../core/dom.js";
import { render } from "../../core/router.js";
import { gradeSenior, parcoursDe } from "../../config/constants.js";
import { pathOf } from "../../config/navigation.js";
import { cap, ech, esc, fr, monthLabel, n1, todayIso } from "../../core/format.js";
import { meCid, teamView } from "../../core/permissions.js";
import { PLAN } from "../../core/plan.js";
import { S } from "../../core/state.js";
import { CATALOGUE, OUTILS, PROGRAMMES, TOOLKITS } from "./data.js";
import { applies, load, theme } from "../performance/service.js";
import { head } from "../../ui/page-header.js";

export function vParcours() {
  /* L'encadrement voit les deux parcours ; les autres, le leur. */
  const moi = S.team.find((t) => t.id === meCid()),
    suivi = moi ? parcoursDe(moi.grade) : "";
  let h = head(
    "Parcours mois par mois",
    `Deux jours par mois : jour 1 pour les formations en ligne, jour 2 pour l'atelier interne du toolkit. Capacité : ${cap()} heures par mois.`,
    "",
    false,
    moi && suivi !== moi.grade ? `Votre grade, ${esc(moi.grade)}, suit le parcours ${esc(suivi)}.` : "",
  );
  const pistes = ["Associate", "Senior Associate"].filter(
    (g) => !moi || teamView("tableau") || (g === "Senior Associate") === gradeSenior(moi.grade),
  );
  for (let m = 1; m <= 12; m++) {
    h += `<h2 data-onglet="${esc(monthLabel(m).split(" ")[0])}"${ech(m) >= todayIso() && (m === 1 || ech(m - 1) < todayIso()) ? " data-defaut" : ""}>Mois ${m} · ${monthLabel(m)} <span class="muted small">échéance ${fr(ech(m))}</span></h2><p class="mois">Mois ${m} · ${monthLabel(m)}, échéance le ${fr(ech(m))}</p><div class="grid2">`;
    for (const g of pistes) {
      const L = load(m, g),
        items = PLAN.filter((e) => e.m === m && applies(e, g));
      h += `<div class="panel"><h3>${g} · ${esc(theme(m, g))}</h3><div class="row small" style="margin:6px 0 10px"><div class="bar ${L.total > cap() ? "over" : ""}" style="flex:1"><i style="width:${Math.min(100, (L.total / cap()) * 100)}%"></i></div><span class="tag">${n1(L.total)} / ${cap()} h${L.ni ? ` · ${L.ni} sans durée` : ""}</span></div>
      <table><tbody>${items.map((e) => `<tr><td class="tag">${e.code}</td><td>${e.u ? `<a href="${esc(e.u)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : `<a href="${pathOf("toolkits")}" data-mod="${e.code}">${esc(e.title)}</a>`}<div class="small muted">${e.type === "Module toolkit" ? (e.p === "Commun" ? "Tronc commun, atelier interne" : "Atelier interne") : e.p === "Commun" ? "Tronc commun" : "Formation en ligne"}</div></td><td class="num">${typeof e.h === "number" ? n1(e.h) + " h" : "n.i."}</td></tr>`).join("")}</tbody></table></div>`;
    }
    h += `</div>`;
  }
  return h;
}
export function vToolkits() {
  const t = S.track,
    mods = Object.values(TOOLKITS)
      .filter((m) => m.track === t || m.track === "Commun")
      .sort((a, b) => a.mois - b.mois);
  let h = head(
    t === "Associate"
      ? "Toolkit Associate&nbsp;: Learn to consult"
      : "Toolkit Senior Associate&nbsp;: Manage performance and team",
    t === "Associate"
      ? "Douze ateliers pour apprendre le métier, du problème posé à la recommandation défendue. Chaque atelier se valide par un livrable sur une mission réelle, noté de 1 à 4. Un atelier de procédures, commun aux deux pistes, s'y ajoute au mois 4."
      : "Douze ateliers de délivrologie appliquée. Dès le mois 1, chaque participant porte une priorité réelle et chaque atelier y ajoute une pièce : chaîne de livraison, trajectoire, plan et premortem, routines, résolution de problèmes, jugement de probabilité, revues avec les décideurs, transfert au client. Apport court, puis travail sur sa propre priorité. Un atelier de procédures, commun aux deux pistes, s'y ajoute au mois 4.",
    `<div class="row"><button type="button" class="btn ${t === "Associate" ? "" : "ghost"}" data-track="Associate">Associate</button><button type="button" class="btn ${t !== "Associate" ? "" : "ghost"}" data-track="Senior Associate">Senior Associate</button></div>`,
  );
  for (const md of mods) {
    const on = PLAN.filter((e) => e.m === md.mois && e.type === "Formation en ligne" && applies(e, t));
    h += `<details class="mod" id="m-${md.code}" ${S.mod === md.code ? "open" : ""}><summary><span class="code">${md.code}</span><span class="t">${esc(md.t)}</span><span class="muted small">mois ${md.mois} · ${md.track === "Commun" ? "tronc commun, " : ""}atelier ${md.h} h</span></summary><div class="modbody">
     <div class="full"><div class="lbl">Objectif</div><p><b>${esc(md.obj)}</b></p></div>
     <div class="full"><div class="lbl">Contenus clés</div><p>${esc(md.cont)}</p></div>
     <div><div class="lbl">Cas pratique de l'atelier (fictif)</div><p>${esc(md.cas)}</p></div>
     <div><div class="lbl">Déroulé de la ${md.h > 4 ? "journée" : "demi-journée"}</div><ul class="agenda">${md.der
       .split(" ; ")
       .map((x) => {
         const i = x.indexOf(" ");
         return `<li><b>${esc(x.slice(0, i))}</b><span>${esc(x.slice(i + 1))}</span></li>`;
       })
       .join("")}</ul></div>
     <div><div class="lbl">Exercice sur une mission réelle</div><p>${esc(md.exo)}</p><div class="lbl" style="margin-top:10px">Livrable-preuve</div><p>${esc(md.liv)}</p></div>
     <div><div class="lbl">Outils</div><p>${esc(md.outils)}</p><div class="lbl" style="margin-top:10px">Formations en ligne du mois</div><p>${on.map((e) => `<a href="${esc(e.u)}" target="_blank" rel="noopener">${esc(e.title)}</a>`).join(" · ") || "–"}</p></div>
     <div class="full"><div class="lbl">Grille de notation</div><div class="rubric"><div class="r4"><b>4 · maîtrise autonome</b><br>${esc(md.n4)}</div><div class="r3"><b>3 · appui léger</b><br>${esc(md.n3)}</div><div class="r2"><b>2 · maîtrise partielle</b><br>${esc(md.n2)}</div><div class="r1"><b>1 · insuffisant</b><br>${esc(md.n1)}</div></div></div>
     <div><div class="lbl">Erreurs fréquentes</div><p>${esc(md.err)}</p></div>
     <div><div class="lbl">Questions de vérification</div><p>${esc(md.qs)}</p></div>
     <div class="full"><div class="lbl">Références</div><p class="small">${esc(md.ref)}</p></div>
    </div></details>`;
  }
  return h;
}
export function vOutils() {
  let h = head(
    "Bibliothèque d'outils",
    "37 outils de conseil : quand les utiliser, comment, ce qu'ils produisent et le piège à éviter.",
    `<input id="qT" type="search" aria-label="Rechercher un outil" placeholder="Rechercher un outil" value="${esc(S.qT || "")}">`,
  );
  const q = (S.qT || "").toLowerCase(),
    L = OUTILS.filter((t) => !q || JSON.stringify(t).toLowerCase().includes(q));
  h += `<div class="tw"><table><thead><tr><th>Outil</th><th>Quand</th><th>Comment</th><th>Produit</th><th>Piège</th><th>Modules</th><th>Référence</th></tr></thead><tbody>${L.map((t) => `<tr><td style="min-width:150px"><span class="tag">${t.code}</span> <b>${esc(t.t)}</b></td><td class="small">${esc(t.quand)}</td><td class="small" style="min-width:240px">${esc(t.comment)}</td><td class="small">${esc(t.produit)}</td><td class="small">${esc(t.piege)}</td><td class="tag">${esc(t.modules)}</td><td class="small">${esc(t.ref)}</td></tr>`).join("")}</tbody></table></div>`;
  return h;
}
export function vCatalogue() {
  const doms = [...new Set(CATALOGUE.map((c) => c.dom))];
  let h = head(
    "Formations en ligne",
    "101 formations gratuites vérifiées entre le 11 et le 17/10/2026. « À confirmer » signifie plateforme gratuite ou prix non affiché.",
    `<div class="row"><input id="qC" type="search" aria-label="Rechercher une formation" placeholder="Rechercher" value="${esc(S.qC || "")}"><select id="dC" aria-label="Domaine"><option value="">Tous les domaines</option>${doms.map((d) => `<option ${S.dC === d ? "selected" : ""}>${esc(d)}</option>`).join("")}</select></div>`,
  );
  const q = (S.qC || "").toLowerCase(),
    inPlan = Object.fromEntries(PLAN.filter((e) => e.n).map((e) => [e.n, e]));
  const L = CATALOGUE.filter((c) => (!S.dC || c.dom === S.dC) && (!q || (c.t + c.org).toLowerCase().includes(q)));
  h += `<div class="tw"><table><thead><tr><th class="num">N°</th><th>Formation</th><th>Organisme</th><th>Durée</th><th>Langue</th><th>Gratuité</th><th>Parcours</th></tr></thead><tbody>${L.map(
    (c) => {
      const p = inPlan[c.n];
      return `<tr><td class="num">${c.n}</td><td><a href="${esc(c.u)}" target="_blank" rel="noopener">${esc(c.t)}</a><div class="small muted">${esc(c.dom)}</div></td><td class="small">${esc(c.org)}</td><td class="small">${esc(c.dur)}</td><td>${c.lg}</td><td class="small">${esc(c.g)}</td><td class="small">${p ? `${esc(p.p)} · mois ${p.m}` : "Électif"}</td></tr>`;
    },
  ).join("")}</tbody></table></div>`;
  return h;
}
export function vProgrammes() {
  const t = todayIso();
  let h = head(
    "Programmes externes",
    "Programmes sélectifs gratuits auxquels les consultants sont invités à candidater. Dates relevées entre le 11 et le 17/10/2026.",
  );
  h += `<div class="tw"><table><thead><tr><th>Programme</th><th>Éligibilité</th><th>Date limite</th><th class="num">Jours restants</th><th>Précision</th></tr></thead><tbody>${PROGRAMMES.map(
    (p) => {
      const d = p.dl ? Math.round((new Date(p.dl) - new Date(t)) / 864e5) : null;
      return `<tr><td><a href="${esc(p.u)}" target="_blank" rel="noopener">${esc(p.t)}</a></td><td class="small">${esc(p.elig)}</td><td>${fr(p.dl)}</td><td class="num ${d == null ? "" : d < 0 ? "cell-Rouge" : d < 30 ? "cell-Orange" : "cell-Vert"}">${d == null ? "–" : d < 0 ? "échue" : d}</td><td class="small">${esc(p.prec)}</td></tr>`;
    },
  ).join("")}</tbody></table></div>`;
  return h;
}

/** Choix de la piste des toolkits. */
export function bindPisteToolkit() {
  document.querySelectorAll("[data-track]").forEach(
    (el) =>
      (el.onclick = () => {
        S.track = el.dataset.track;
        render();
      }),
  );
}
/** Recherche dans la bibliothèque d'outils (le curseur reste en place). */
export function bindRechercheOutils() {
  const qT = $("#qT");
  if (qT)
    qT.oninput = () => {
      S.qT = qT.value;
      const p = qT.selectionStart;
      render();
      const n = $("#qT");
      n.focus();
      n.setSelectionRange(p, p);
    };
}
/** Recherche dans le catalogue des formations en ligne. */
export function bindRechercheCatalogue() {
  const qC = $("#qC");
  if (qC)
    qC.oninput = () => {
      S.qC = qC.value;
      const p = qC.selectionStart;
      render();
      const n = $("#qC");
      n.focus();
      n.setSelectionRange(p, p);
    };
}
/** Filtre du catalogue par domaine. */
export function bindDomaineCatalogue() {
  const dC = $("#dC");
  if (dC)
    dC.onchange = () => {
      S.dC = dC.value;
      render();
    };
}
