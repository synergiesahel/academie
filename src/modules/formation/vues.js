/**
 * Formation · rubriques
 * Parcours mois par mois, toolkits, bibliothèque d'outils, formations en
 * ligne, programmes externes (contenu statique).
 */
import { $ } from "../../core/dom.js";
import { render } from "../../core/router.js";
import { PISTES } from "../../config/constants.js";
import { pathOf } from "../../config/navigation.js";
import { esc, fr, nombre, todayIso } from "../../core/format.js";
import { meCid, teamView } from "../../core/permissions.js";
import { PLAN, PLANBY } from "../../core/plan.js";
import { S } from "../../core/state.js";
import { CATALOGUE, OUTILS, PROGRAMMES, TOOLKITS } from "./data.js";
import { applies } from "../performance/service.js";
import { pisteDe, stations } from "./stations.js";
import { head } from "../../ui/page-header.js";

/** Une ligne par élément du mois : son état, son titre, sa durée, et « Ouvrir ». */
function ligneElement(e, st) {
  const etat = !e.suivi
      ? ""
      : e.fait
        ? `Terminé${e.date ? ` le ${fr(e.date)}` : ""}`
        : st.retard
          ? `<span class="tard">En retard</span>`
          : e.encours
            ? "En cours"
            : "À faire",
    details = [
      e.code,
      e.type === "Module toolkit"
        ? e.p === "Commun"
          ? "Tronc commun, atelier interne"
          : "Atelier interne"
        : e.p === "Commun"
          ? "Tronc commun"
          : "Formation en ligne",
      typeof e.h === "number" ? `${nombre(e.h)} h` : "durée non indiquée",
      etat,
    ].filter(Boolean),
    lien = e.u
      ? `href="${esc(e.u)}" target="_blank" rel="noopener"`
      : `href="${pathOf("toolkits")}" data-mod="${esc(e.code)}"`;
  return `<li class="${e.fait ? "fait" : ""}">${e.suivi ? `<span class="rond" aria-hidden="true"></span>` : ""}<div><p class="titre">${esc(e.title)}</p><p class="small muted">${details.join(" · ")}</p></div><a ${lien} aria-label="Ouvrir : ${esc(e.title)}">Ouvrir</a></li>`;
}
export function vParcours() {
  /* Chacun voit son parcours et son avancement. L'encadrement choisit entre les parcours :
     sur celui qu'il ne suit pas, la page montre le contenu, sans avancement. */
  const moi = S.team.find((t) => t.id === meCid()),
    choix = !moi || teamView("tableau"),
    piste = (choix && S.piste) || pisteDe(moi),
    c = moi && piste === pisteDe(moi) ? moi : null,
    /* Seul le tronc commun compte dans la fiche d'un grade qui n'a pas son propre parcours. */
    partiel = c && !PISTES.includes(c.grade);
  const precision = partiel
    ? "Votre fiche ne compte que les éléments du tronc commun."
    : c && choix
      ? `Votre avancement dans le parcours ${esc(piste)}.`
      : choix
        ? `Contenu du parcours ${esc(piste)}. L'avancement de chaque personne se lit dans sa fiche.`
        : "";
  let h = head("Parcours mois par mois", "", choix ? choixPiste(piste, "data-piste") : "", false, precision);
  for (const st of stations(piste, c)) {
    h += `<h2 data-onglet="${esc(st.nom)}" data-station="${st.etat}${st.passe ? " passe" : ""}" data-court="${esc(st.court)}" data-compte="${esc(st.compte)}" data-mot="${st.retard ? "en retard" : ""}" data-titre="${esc([st.libelle, st.compte, st.mot].filter(Boolean).join(", "))}"${st.etat === "cours" ? " data-defaut" : ""}>Mois ${st.m} · ${esc(st.libelle)}</h2>
    <div class="mois-tete"><div><h3>${esc(st.theme)}</h3><p class="mois">Mois ${st.m} · ${esc(st.libelle)}, échéance le ${fr(st.echeance)}</p><p class="small muted">${esc(st.charge)}</p></div>${st.a ? `<p class="mois-compte${st.retard ? " tard" : ""}"><b>${st.compte}</b> ${st.d >= 2 ? "terminés" : "terminé"}</p>` : ""}</div>
    <ul class="mois-elements">${st.elements.map((e) => ligneElement(e, st)).join("")}</ul>`;
  }
  return h;
}
/** Un bouton par parcours, dans l'en-tête. */
const choixPiste = (piste, attribut) =>
  `<div class="row">${PISTES.map((p) => `<button type="button" class="btn ${p === piste ? "" : "ghost"}" ${attribut}="${p}" aria-pressed="${p === piste}">${p}</button>`).join("")}</div>`;
/** Titre et présentation des ateliers de chaque parcours. */
const TOOLKIT = {
  Associate: [
    "Toolkit Associate&nbsp;: Learn to consult",
    "Douze ateliers pour apprendre le métier, du problème posé à la recommandation défendue. Chaque atelier se valide par un livrable sur une mission réelle, noté de 1 à 4.",
  ],
  "Senior Associate": [
    "Toolkit Senior Associate&nbsp;: Manage performance and team",
    "Douze ateliers de délivrologie appliquée. Dès le mois 1, chaque participant porte une priorité réelle et chaque atelier y ajoute une pièce : chaîne de livraison, trajectoire, plan et premortem, routines, résolution de problèmes, jugement de probabilité, revues avec les décideurs, transfert au client. Apport court, puis travail sur sa propre priorité.",
  ],
  "Chef de projet": [
    "Toolkit Chef de projet",
    "Les ateliers Senior Associate, appliqués à son projet, avec deux demi-journées de plus : le budget au mois 5 et le rapport au bailleur au mois 6.",
  ],
  "Responsable de programme": [
    "Toolkit Responsable de programme",
    "Les ateliers Senior Associate, élargis à plusieurs projets : le budget au mois 5, l'arbitrage entre projets au mois 6, la réception d'un mandat au mois 9 et l'offre technique au mois 12.",
  ],
};
/** Atelier commun à tous les parcours, annoncé sous chaque présentation. */
const TRONC_COMMUN = " Un atelier de procédures, commun à tous les parcours, s'y ajoute au mois 4.";
export function vToolkits() {
  const t = S.track || pisteDe(S.team.find((x) => x.id === meCid())),
    mods = Object.values(TOOLKITS)
      .filter((m) => applies(PLANBY[m.code], t))
      .sort((a, b) => a.mois - b.mois);
  let h = head(TOOLKIT[t][0], TOOLKIT[t][1] + TRONC_COMMUN, choixPiste(t, "data-track"));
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
      return `<tr><td class="num">${c.n}</td><td><a href="${esc(c.u)}" target="_blank" rel="noopener">${esc(c.t)}</a><div class="small muted">${esc(c.dom)}</div></td><td class="small">${esc(c.org)}</td><td class="small">${esc(c.dur)}</td><td>${c.lg}</td><td class="small">${esc(c.g)}</td><td class="small">${p ? `${esc([p.p, ...(p.aussi || [])].join(", "))} · mois ${p.m}` : "Électif"}</td></tr>`;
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

/** Choix de la piste, dans Toolkits et dans Parcours. */
export function bindPisteToolkit() {
  document.querySelectorAll("[data-piste]").forEach(
    (el) =>
      (el.onclick = () => {
        S.piste = el.dataset.piste;
        render();
      }),
  );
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
