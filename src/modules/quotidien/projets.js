/**
 * Au quotidien · projets
 * Toutes les actions, de toutes les semaines, vues par projet, par consultant
 * ou les deux à la fois. Un projet ouvert montre qui fait quoi ; un consultant
 * ouvert montre ses projets. Création et suivi des projets.
 * Écrit dans projets, et dans les actions pour les rattacher.
 */
import { adresseDe } from "../../config/navigation.js";
import { $ } from "../../core/dom.js";
import { esc, fr, pct, pluriel, todayIso } from "../../core/format.js";
import { canEditFor, meCid, peut, scopeIds } from "../../core/permissions.js";
import { go, render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { pill } from "../../ui/badge.js";
import { tile } from "../../ui/indicator-card.js";
import { head } from "../../ui/page-header.js";
import { dire, emplacementPage, memeEssai, suivre } from "../../ui/retour.js";
import { ecrireAction } from "./actions.js";
import {
  actionsVisibles,
  estClos,
  lireMesProjets,
  nomPersonne,
  nomProjet,
  optionsProjet,
  projetDe,
  projetsClos,
  projetsOuverts,
  tient,
  voitTout,
} from "./projets-service.js";
import { bilan, cesures, cleProjet, comptees, grouper, ouvertes, parUrgence, SANS } from "./regroupement.js";
import { actionEnRetard } from "./retards.js";

const FEU = { "En cours": "Orange", Bloqué: "Rouge", Terminé: "Vert" };
const lien = (cle, texte) => `<a href="${esc(adresseDe("projets", cle))}" data-projet="${esc(cle)}">${esc(texte)}</a>`;
const retards = (n) => (n ? `<span class="pill Rouge">${n} en retard</span>` : "");
const avance = (b) =>
  b.total
    ? `<span class="avance" style="--part:${Math.round(b.part * 100)}%">${b.faites} sur ${pluriel(b.total, "terminée")}</span>`
    : `<span class="muted">aucune action</span>`;
const nomCle = (k) => (k === SANS ? "Sans projet" : nomProjet(k));
/** Ordre alphabétique, « Sans projet » en dernier. */
const parNomDeProjet = (x, y) => (x === SANS) - (y === SANS) || nomCle(x).localeCompare(nomCle(y), "fr");
const lectureSeule = () => !S.live || S.canWrite === false;

/* ---------- Vue d'ensemble ---------- */
function parProjet(A, t) {
  const G = grouper(A, cleProjet),
    ligne = (k, p) => {
      const b = bilan(G.get(k) || [], t);
      return `<tr><td class="entier">${lien(k, nomCle(k))}${p && p.partenaire ? `<div class="small muted">${esc(p.partenaire)}</div>` : ""}</td><td data-label="Responsable">${p ? esc(p.responsableNom || nomPersonne(p.responsable)) : ""}</td><td data-label="Avancement">${avance(b)}</td><td${b.retard ? ' data-label="Retards"' : ""}>${retards(b.retard)}</td><td data-label="Consultants" class="num">${b.personnes.length || ""}</td><td${p && p.echeance ? ' data-label="Échéance"' : ""}>${p && p.echeance ? fr(p.echeance) : ""}</td></tr>`;
    },
    tableau = (lignes) =>
      `<div class="tw cartes"><table><thead><tr><th>Projet</th><th>Responsable</th><th>Avancement</th><th>Retards</th><th class="num">Consultants</th><th>Échéance</th></tr></thead><tbody>${lignes.join("")}</tbody></table></div>`,
    actif = (p) => comptees(G.get(p.id) || []).length > 0,
    L = projetsOuverts(),
    clos = projetsClos(),
    lignes = [...L.filter(actif), ...L.filter((p) => !actif(p))].map((p) => ligne(p.id, p));
  if (comptees(G.get(SANS) || []).length) lignes.push(ligne(SANS, null));
  return (
    (lignes.length
      ? tableau(lignes)
      : `<div class="panel empty">Aucun projet ouvert.${peut("projets.creer") ? " Créez-en un dans « Nouveau projet »." : ""}</div>`) +
    (clos.length
      ? `<details class="autres" data-garder="projets-clos" style="margin-top:18px"><summary>Projets clos (${clos.length})</summary>${tableau(clos.map((p) => ligne(p.id, p)))}</details>`
      : "")
  );
}
function parConsultant(A, t) {
  const G = [...grouper(comptees(A), (a) => a.cid)].sort((x, y) =>
    nomPersonne(x[0]).localeCompare(nomPersonne(y[0]), "fr"),
  );
  return `<div class="tw cartes"><table><thead><tr><th>Consultant</th><th>Projets</th><th>Avancement</th><th class="num">En cours</th><th class="num">Bloquées</th><th>Retards</th></tr></thead><tbody>${G.map(
    ([cid, L]) => {
      const b = bilan(L, t),
        P = [...grouper(L, cleProjet).keys()].sort(parNomDeProjet).map((k) => esc(nomCle(k)));
      return `<tr><td class="entier">${lien(cid, nomPersonne(cid))}</td><td class="entier small" data-label="Projets">${P.join(", ")}</td><td data-label="Avancement">${avance(b)}</td><td class="num" data-label="En cours">${b.enCours}</td><td class="num" data-label="Bloquées">${b.bloquees}</td><td${b.retard ? ' data-label="Retards"' : ""}>${retards(b.retard)}</td></tr>`;
    },
  ).join("")}</tbody></table></div>`;
}
/** Vue croisée : une ligne par consultant, une colonne par projet, actions ouvertes et retards. */
function croisee(A, t) {
  const O = ouvertes(A);
  if (!O.length) return `<div class="panel empty">Aucune action ouverte.</div>`;
  const parP = grouper(O, cleProjet),
    K = [...parP.keys()].sort(parNomDeProjet),
    G = [...grouper(O, (a) => a.cid)].sort((x, y) => nomPersonne(x[0]).localeCompare(nomPersonne(y[0]), "fr")),
    retard = (L) => L.filter((a) => actionEnRetard(a, t)).length,
    cas = (L, k) => {
      if (!L.length) return `<td class="num"></td>`;
      const r = retard(L);
      return `<td class="num" data-label="${esc(nomCle(k))}"><b>${L.length}</b>${r ? `<span class="tard">${r === L.length ? "en retard" : `${r} en retard`}</span>` : ""}</td>`;
    };
  return `<p class="small muted">Actions ouvertes de chaque consultant, par projet.</p><div class="tw cartes croisee" style="--projets:${K.length}"><table><thead><tr><th>Consultant</th>${K.map((k) => `<th class="num">${lien(k, cesures(nomCle(k)))}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>${G.map(
    ([cid, L]) =>
      `<tr><td class="entier">${lien(cid, nomPersonne(cid))}</td>${K.map((k) =>
        cas(
          L.filter((a) => cleProjet(a) === k),
          k,
        ),
      ).join("")}<td class="num" data-label="Total"><b>${L.length}</b></td></tr>`,
  ).join(
    "",
  )}</tbody><tfoot><tr><td class="entier">Total</td>${K.map((k) => `<td class="num" data-label="${esc(nomCle(k))}">${parP.get(k).length}</td>`).join("")}<td class="num" data-label="Total">${O.length}</td></tr></tfoot></table></div>`;
}

/* ---------- Formulaire d'un projet ---------- */
function formulaire(p) {
  const x = p || { nom: "", partenaire: "", responsable: meCid() || "", echeance: "" },
    /* Un projet déjà confié à une personne dont la fiche n'est pas lisible garde son responsable. */
    R =
      S.team.some((t) => t.id === x.responsable) || !x.responsable
        ? S.team
        : [...S.team, { id: x.responsable, nom: x.responsableNom || x.responsable }];
  return `<div class="panel" id="pjForm"><div class="champs">
    <label class="large">Nom du projet <input id="pjN" maxlength="120" value="${esc(x.nom)}"></label>
    <label>Partenaire ou client (facultatif) <input id="pjP" maxlength="120" value="${esc(x.partenaire || "")}"></label>
    <label>Responsable <select id="pjR"><option value="">Choisir</option>${R.map((t) => `<option value="${esc(t.id)}" ${t.id === x.responsable ? "selected" : ""}>${esc(t.nom)}</option>`).join("")}</select></label>
    <label>Échéance (facultatif) <input type="date" id="pjE" value="${esc(x.echeance || "")}"></label></div>
    <div class="row" style="margin-top:14px"><button type="button" class="btn" id="pjOk">${p ? "Enregistrer" : "Créer"}</button>${p ? `<button type="button" class="btn ghost" id="pjAnnuler">Annuler</button>` : ""}<span class="small" id="pjMsg"></span></div></div>`;
}

/* ---------- Un projet, un consultant, ou les actions sans projet ---------- */
/** Actions d'un groupe. « semaine » : lien vers la semaine, quand la personne peut l'ouvrir. */
function lignes(L, t, rattacher) {
  const sc = scopeIds(),
    tout = voitTout();
  return `<div class="tw cartes groupe"><table><colgroup><col><col class="c-date"><col class="c-date"><col class="c-etat">${rattacher ? `<col class="c-projet">` : ""}</colgroup><thead><tr><th>Action</th><th>Semaine</th><th>Échéance</th><th>Statut</th>${rattacher ? "<th>Projet</th>" : ""}</tr></thead><tbody>${[
    ...L,
  ]
    .sort(parUrgence(t))
    .map((a) => {
      const sem = a.week ? fr(a.week) : "–";
      return `<tr data-pact="${esc(a.id)}"><td class="entier">${esc(a.titre)}${a.note ? `<div class="small muted">${esc(a.note)}</div>` : ""}</td><td data-label="Semaine">${a.week && (tout || sc.includes(a.cid)) ? `<a href="${esc(adresseDe("actions"))}" data-psem="${esc(a.week)}|${esc(a.cid)}">${sem}</a>` : sem}</td><td data-label="Échéance">${fr(a.echeance)}</td><td data-label="Statut">${pill(FEU[a.statut] || "Gris", esc(a.statut || "À faire"))}${actionEnRetard(a, t) ? ` <span class="pill Rouge">en retard</span>` : ""}</td>${
        rattacher
          ? `<td data-label="Projet">${canEditFor(a.cid) && !lectureSeule() ? `<select data-prat aria-label="Projet de l'action : ${esc(a.titre)}"><option value="">Choisir</option>${optionsProjet()}</select>` : `<span class="muted">sans projet</span>`} <span class="small" data-pmsg></span></td>`
          : ""
      }</tr>`;
    })
    .join("")}</tbody></table></div>`;
}
function detail(A, t, { titre, precision = "", cle, nom, actions = "", suite = "", vide, rattacher = false }) {
  const b = bilan(A, t),
    L = S.projTout ? comptees(A) : ouvertes(A),
    G = [...grouper(L, cle)].sort(
      (x, y) => bilan(y[1], t).retard - bilan(x[1], t).retard || nom(x[0]).localeCompare(nom(y[0]), "fr"),
    ),
    entete = ([k, M]) => {
      const g = bilan(
        A.filter((a) => cle(a) === k),
        t,
      );
      return `<h3 class="qui">${esc(nom(k))} <span class="small muted">${pluriel(g.ouvertes, "ouverte")}, ${pluriel(g.faites, "terminée")}</span></h3>${lignes(M, t, rattacher)}`;
    };
  return (
    head(
      esc(titre),
      "",
      `<div class="row"><button type="button" class="btn ghost" data-projet="">Tous projets</button></div>`,
      false,
      precision,
    ) +
    emplacementPage() +
    `<div class="tiles">${tile("Actions", String(b.total), "", "toutes semaines")}${tile("Terminées", String(b.faites), "", pct(b.part))}${tile("En cours", String(b.enCours), "", "à terminer")}${tile("Bloquées", String(b.bloquees), b.bloquees ? "Rouge" : "", "à débloquer")}${tile("En retard", String(b.retard), b.retard ? "Rouge" : "", "échéance passée")}</div>` +
    actions +
    `<div class="toolbar" style="margin-top:18px"><select id="pjF" aria-label="Actions affichées"><option value="">Actions ouvertes</option><option value="1" ${S.projTout ? "selected" : ""}>Toutes les actions</option></select></div>` +
    (G.length
      ? G.map(entete).join("")
      : `<div class="panel empty">${b.total && !S.projTout ? "Toutes les actions sont terminées." : vide}</div>`) +
    suite
  );
}
/** Ce que la personne voit quand elle n'a pas la vue de toute l'équipe. */
function portee(p) {
  if (voitTout()) return "";
  if (p && p.responsable === meCid())
    return S.projLu && S.projLu.erreur
      ? `<div class="banner">Les actions des autres consultants n'ont pas pu être lues. Rouvrez la page dans une minute.</div>`
      : "";
  return `<p class="small muted">Vous voyez vos actions et celles des personnes que vous encadrez. Le responsable d'un projet voit toutes les actions du projet.</p>`;
}
function vProjet(p, A, t) {
  const L = A.filter((a) => a.projet === p.id),
    tenu = tient(p) && !lectureSeule(),
    ajout = !estClos(p) && !lectureSeule() && (peut("equipe.ecrire") || meCid()),
    boutons = [
      ajout ? `<button type="button" class="btn" id="pjAjout">Ajouter action</button>` : "",
      tenu ? `<button type="button" class="btn ghost" id="pjModif">Modifier</button>` : "",
      tenu ? `<button type="button" class="btn ghost" id="pjClore">${estClos(p) ? "Rouvrir" : "Clore"}</button>` : "",
      tenu && voitTout() && !A.some((a) => a.projet === p.id)
        ? `<button type="button" class="btn ghost" id="pjSuppr">Supprimer</button>`
        : "",
    ].join("");
  return detail(L, t, {
    titre: p.nom,
    precision: [
      p.partenaire && esc(p.partenaire),
      `Responsable : ${esc(p.responsableNom || nomPersonne(p.responsable))}`,
      p.echeance && `Échéance : ${fr(p.echeance)}`,
      estClos(p) && "Projet clos",
    ]
      .filter(Boolean)
      .join(" · "),
    cle: (a) => a.cid,
    nom: nomPersonne,
    vide: "Aucune action dans ce projet.",
    actions: `${boutons ? `<div class="row" id="pjBoutons" style="margin-top:16px">${boutons}<span class="small" id="pjEtat"></span></div>` : ""}${tenu && S.projEdit ? `<div style="margin-top:14px">${formulaire(p)}</div>` : ""}${portee(p)}`,
  });
}

export function vProjets() {
  const t = todayIso(),
    A = actionsVisibles(),
    k = S.projSel,
    p = k ? projetDe(k) : null;
  if (p) return vProjet(p, A, t);
  if (k === SANS)
    return detail(
      A.filter((a) => !a.projet),
      t,
      {
        titre: "Sans projet",
        cle: (a) => a.cid,
        nom: nomPersonne,
        rattacher: true,
        vide: "Toutes les actions ont leur projet.",
        actions: portee(null),
      },
    );
  if (/^C\d+$/.test(k) && (A.some((a) => a.cid === k) || S.team.some((x) => x.id === k)))
    return detail(
      A.filter((a) => a.cid === k),
      t,
      { titre: nomPersonne(k), cle: cleProjet, nom: nomCle, vide: "Aucune action.", actions: portee(null) },
    );
  const b = bilan(A, t),
    sans = comptees(A).filter((a) => !a.projet).length,
    plusieurs = new Set(A.map((a) => a.cid)).size > 1;
  return (
    head("Projets") +
    emplacementPage() +
    `<div class="tiles">${tile("Projets ouverts", String(projetsOuverts().length), "", pluriel(projetsClos().length, "clos", "clos"))}${tile("Actions ouvertes", String(b.ouvertes), "", `sur ${b.total}, toutes semaines`)}${tile("En retard", String(b.retard), b.retard ? "Rouge" : "", "échéance passée")}${tile("Sans projet", String(sans), "", "à rattacher")}</div>` +
    portee(null) +
    `<h2>Par projet</h2>${parProjet(A, t)}` +
    (plusieurs ? `<h2>Par consultant</h2>${parConsultant(A, t)}<h2>Vue croisée</h2>${croisee(A, t)}` : "") +
    (peut("projets.creer") && !lectureSeule() ? `<h2>Nouveau projet</h2>${formulaire(null)}` : "")
  );
}

/* ---------- Gestes ---------- */
const ouvrir = (cle) => {
  S.projSel = cle;
  S.projEdit = false;
  go("projets");
};
/** Champs saisis, ou null après avoir dit ce qui manque. */
function saisie() {
  const x = {
    nom: $("#pjN").value.trim().replace(/\s+/g, " "),
    partenaire: $("#pjP").value.trim(),
    responsable: $("#pjR").value,
    echeance: $("#pjE").value,
  };
  if (!x.nom) return dire("#pjMsg", "Donnez un nom au projet.");
  if (!x.responsable) return dire("#pjMsg", "Choisissez le responsable.");
  const autre = S.projets.find((p) => p.id !== S.projSel && p.nom.toLowerCase() === x.nom.toLowerCase());
  if (autre) return dire("#pjMsg", "Un projet porte déjà ce nom.");
  return { ...x, responsableNom: nomPersonne(x.responsable) };
}
export function bindProjets() {
  if (S.view !== "projets") return;
  lireMesProjets();
  document.querySelectorAll("#main [data-projet]").forEach(
    (b) =>
      (b.onclick = (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        ouvrir(b.dataset.projet);
      }),
  );
  document.querySelectorAll("#main [data-psem]").forEach(
    (b) =>
      (b.onclick = (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        [S.aweek, S.afC] = b.dataset.psem.split("|");
        Object.assign(S, { afB: "", afS: "", afP: "" });
        (S.tabs = S.tabs || {}).actions = 0;
        go("actions");
      }),
  );
  const filtre = $("#pjF");
  if (filtre)
    filtre.onchange = () => {
      S.projTout = !!filtre.value;
      render();
    };
  const p = projetDe(S.projSel),
    ref = p && S.db && S.db.doc("projets/" + p.id),
    clic = (id, f) => {
      const b = $(id);
      if (b) b.onclick = f;
    };
  clic("#pjAjout", () => {
    S.naP = p.id;
    /* « Nouvelle action » est la dernière sous-page, après la liste et, pour l'équipe, les bureaux. */
    (S.tabs = S.tabs || {}).actions = voitTout() ? 2 : 1;
    go("actions");
  });
  clic("#pjModif", () => {
    S.projEdit = !S.projEdit;
    render();
    $("#pjN")?.focus();
  });
  clic("#pjAnnuler", () => {
    S.projEdit = false;
    render();
  });
  clic("#pjClore", () => {
    const statut = estClos(p) ? "Ouvert" : "Clos";
    return suivre(() => ref.update({ statut }), {
      zone: "#pjEtat",
      ligne: "#pjBoutons",
      fait: statut === "Clos" ? "Projet clos" : "Projet rouvert",
    });
  });
  clic("#pjSuppr", () =>
    suivre(() => ref.delete(), {
      zone: "#pjEtat",
      ligne: "#pjBoutons",
      secours: (h) => `« ${p.nom} » supprimé à ${h}`,
      apres: () => ouvrir(""),
    }),
  );
  clic("#pjOk", () => {
    const x = saisie();
    if (!x) return;
    if (p)
      return suivre(() => ref.update(x), {
        zone: "#pjMsg",
        ligne: "#pjForm",
        secours: (h) => `« ${x.nom} » enregistré à ${h}`,
        apres: () => (S.projEdit = false),
      });
    const { id, ...neuf } = memeEssai("#pjMsg", x, () => ({
      ...x,
      statut: "Ouvert",
      id: S.db.collection("projets").doc().id,
    }));
    return suivre(() => S.db.doc("projets/" + id).set(neuf), {
      zone: "#pjMsg",
      ligne: "#pjForm",
      essai: "#pjMsg",
      fait: "Projet créé",
      apres: () =>
        $("#pjForm")
          ? $("#pjForm")
              .querySelectorAll("input")
              .forEach((e) => (e.value = ""))
          : null,
    });
  });
  document.querySelectorAll("#main [data-prat]").forEach(
    (s) =>
      (s.onchange = () => {
        const id = s.closest("[data-pact]").dataset.pact,
          a = S.actions.find((x) => x.id === id),
          ligne = `[data-pact="${CSS.escape(id)}"]`;
        if (!a || !s.value) return;
        return suivre(() => ecrireAction({ ...a, projet: s.value }), {
          zone: `${ligne} [data-pmsg]`,
          ligne,
          fait: "Rattachée",
          secours: (h) => `« ${a.titre} » rattachée à « ${nomProjet(s.value)} » à ${h}`,
        });
      }),
  );
}
