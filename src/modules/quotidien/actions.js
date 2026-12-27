/**
 * Au quotidien · actions de la semaine
 * Actions par personne et par semaine, sous-actions ajoutées ou proposées,
 * retards de toutes les semaines, report, liens, messages préparés. La page
 * s'ouvre sur la liste.
 * Écrit dans actions et suivi.
 */
import { BUREAUX } from "../../config/constants.js";
import { patchDoc, selfPatch } from "../../core/data.js";
import { cheminNotes } from "../../core/notes.js";
import { $ } from "../../core/dom.js";
import { addDays, esc, fr, monday, pct, semaine, todayIso } from "../../core/format.js";
import {
  canEditFor,
  isCoachOf,
  meCid,
  myNom,
  peut,
  scopeIds,
  teamView,
  uidOf,
  vueMoi,
} from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { coachName, feu } from "../performance/service.js";
import { nomProjet, optionsProjet, projetsOuverts } from "./projets-service.js";
import { SANS } from "./regroupement.js";
import { actionEnRetard, report } from "./retards.js";
import { bureauOf, mesPropositions } from "./service.js";
import { aEnregistrer, avancement, creer, DECLINEE, pourReport, PROPOSEE, sousActions } from "./sous-actions.js";
import { tile } from "../../ui/indicator-card.js";
import { gmailLink, okUrl, outlookLink } from "../../ui/mail-links.js";
import { head } from "../../ui/page-header.js";
import { dire, emplacementPage, memeEssai, saisieEnCours, suivre } from "../../ui/retour.js";

const ASTAT = ["À faire", "En cours", "Bloqué", "Terminé", "Reporté"];
const AFEU = { "À faire": "", "En cours": "Orange", Bloqué: "Rouge", Terminé: "Vert", Reporté: "" };
function mailBlock(a) {
  const m = a.mail || {};
  if (!m.to) return "";
  const body =
    (m.body || "") +
    (a.liens && a.liens.length ? "\n\nDocuments :\n" + a.liens.map((l) => `${l.label} : ${l.url}`).join("\n") : "");
  return `<div class="small" style="margin-top:4px">Courriel à <span class="tag" style="user-select:all">${esc(m.to)}</span> · objet « ${esc(m.subject || a.titre)} » ·
   <a href="${esc(gmailLink(m.to, m.subject || a.titre, body))}" target="_blank" rel="noopener">Gmail</a> ·
   <a href="${esc(outlookLink(m.to, m.subject || a.titre, body))}" target="_blank" rel="noopener">Outlook</a> ·
   <a href="mailto:${esc(m.to)}?subject=${encodeURIComponent(m.subject || a.titre)}&body=${encodeURIComponent(body)}">Autre messagerie</a> ·
   <button type="button" class="btn ghost" style="padding:1px 8px" data-acopy="${esc(a.id)}" title="Copier le courriel">Copier</button> <span class="small" data-acmsg="${esc(a.id)}"></span></div>`;
}
/** Action d'une autre personne, qui a un compte pour répondre : la sous-action lui est proposée. */
const aProposer = (a) => a.cid !== meCid() && !!uidOf(a.cid);
/** Une proposition à trancher : la sous-action, l'action concernée, qui la propose. */
function carteProposition({ a, x }) {
  const t = esc(x.titre);
  return `<li data-prop="${esc(a.id)}|${esc(x.id)}"><div><p class="titre"><b>${t}</b></p>
   <p class="small">Pour l'action « ${esc(a.titre)} », semaine du ${fr(a.week)}${x.par ? ` · proposée par ${esc(x.par)}` : ""}</p></div>
   <div class="row"><button type="button" class="btn" data-prep="oui" aria-label="Accepter la sous-action : ${t}">Accepter</button><button type="button" class="btn ghost" data-prep="non" aria-label="Décliner la sous-action : ${t}">Décliner</button><span class="small" data-pmsg></span></div></li>`;
}
/** Manager direct sans droit d'écrire l'action : il propose par ses notes (core/notes.js). */
const parNotes = (a) => !canEditFor(a.cid) && isCoachOf(a.cid) && !!uidOf(a.cid);
/** Sous-actions d'une action : cases à cocher, propositions, ajout. « manager » : proposer sans rien modifier d'autre. */
function blocSous(a, ro, manager) {
  const ouverte = a.statut !== "Terminé" && a.statut !== "Reporté",
    propose = manager || (!ro && aProposer(a)),
    L = sousActions(a).filter(
      (x) => !x.etat || (x.etat === PROPOSEE && ouverte) || (x.etat === DECLINEE && ouverte && propose),
    ),
    { fait, total } = avancement(a);
  if (!L.length && ((ro && !manager) || !ouverte)) return "";
  const ligne = (x) => {
    const t = esc(x.titre),
      retirer = (manager ? !x.manager : ro || (x.etat && !propose))
        ? ""
        : ` <button type="button" class="btn ghost" data-sdel="${esc(x.id)}" title="Retirer" aria-label="Retirer la sous-action : ${t}">×</button>`;
    return x.etat
      ? `<li><span class="attente">${t} <span class="pill ${x.etat === PROPOSEE ? "Orange" : ""}">${esc(x.etat)}</span>${x.par ? ` <span class="muted">par ${esc(x.par)}</span>` : ""}</span>${retirer}</li>`
      : `<li><button type="button" class="case" role="checkbox" aria-checked="${!!x.fait}" data-sfait="${esc(x.id)}" ${ro ? "disabled" : ""}><span>${t}</span></button>${retirer}</li>`;
  };
  return `<div class="sous">${total ? `<div class="compte">Sous-actions faites : ${fait} sur ${total}</div>` : ""}${L.length ? `<ul>${L.map(ligne).join("")}</ul>` : ""}${
    (ro && !manager) || !ouverte
      ? ""
      : `<details ${S.saOuvert === a.id ? "open" : ""}><summary>${propose ? "Proposer sous-action" : "Ajouter sous-action"}</summary><div class="row"><input data-stitre maxlength="200" aria-label="Sous-action"><button type="button" class="btn ghost" data-sadd>${propose ? "Proposer" : "Ajouter"}</button></div></details>`
  }<span data-smsg></span></div>`;
}
/** Projet d'une action : à lire, ou à choisir puis enregistrer avec la ligne. Une action rattachée ne redevient pas « sans projet ». */
const projetDeLigne = (a, ro) =>
  ro
    ? `<div class="small muted">Projet : ${a.projet ? esc(nomProjet(a.projet)) : "à choisir"}</div>`
    : `<label class="projet-ligne small">Projet <select data-aproj>${a.projet ? "" : `<option value="">À choisir</option>`}${optionsProjet(a.projet)}</select></label>`;
export function vActions() {
  if (!S.aweek) S.aweek = monday(todayIso());
  const RO0 = !S.live || S.canWrite === false,
    ro = RO0 || !(peut("equipe.ecrire") || meCid()),
    t = todayIso();
  const moi = vueMoi("actions"),
    tva = !moi && teamView("actions"),
    fb = tva ? S.afB || "" : "",
    fs = S.afS || "",
    avecProjets = S.projets.length > 0,
    fp = avecProjets ? S.afP || "" : "",
    duProjet = (a) => !fp || (fp === SANS ? !a.projet : a.projet === fp),
    sc = moi ? [meCid()] : scopeIds(),
    fc = tva ? S.afC || "" : sc.includes(S.afC) ? S.afC : sc.length > 1 ? "" : meCid() || "";
  const late = (a) => actionEnRetard(a, t),
    limite = (a) => a.echeance || addDays(a.week, 4);
  let A = S.actions.filter((a) => a.week === S.aweek && (tva || sc.includes(a.cid)));
  const all = A,
    /* Les retards viennent de toutes les semaines, avec les filtres de personne et de bureau. */
    visibles = S.actions.filter((a) => (tva || sc.includes(a.cid)) && late(a)),
    retards = visibles
      .filter((a) => (!fb || bureauOf(a.cid) === fb) && (!fc || a.cid === fc) && duProjet(a))
      .sort((x, y) => limite(x).localeCompare(limite(y))),
    courante = S.aweek === monday(t);
  if (fb) A = A.filter((a) => bureauOf(a.cid) === fb);
  if (fs) A = A.filter((a) => a.statut === fs);
  if (fc) A = A.filter((a) => a.cid === fc);
  A = A.filter(duProjet);
  let h = head(
    "Actions de la semaine",
    `Semaine du ${fr(S.aweek)} au ${fr(addDays(S.aweek, 4))}. Chaque consultant inscrit ses actions, met à jour le statut et joint les liens vers les documents de travail.`,
    `<div class="row"><button type="button" class="btn ghost" data-awk="-7" aria-label="Semaine précédente">‹</button><b>${semaine(S.aweek)}</b><button type="button" class="btn ghost" data-awk="7" aria-label="Semaine suivante">›</button>${S.aweek === monday(todayIso()) ? "" : `<button type="button" class="btn ghost" data-awk="0">Cette semaine</button>`}</div>`,
  );
  const props = RO0 ? [] : mesPropositions();
  h += emplacementPage();
  if (props.length)
    h += `<section class="panel a-decider" aria-labelledby="acProp"><h3 id="acProp">Sous-actions proposées (${props.length})</h3><ul>${props.map(carteProposition).join("")}</ul></section>`;
  const cnt = (s) => all.filter((a) => a.statut === s).length;
  h += `<div class="tiles">${tile("Actions", String(all.length), "", "cette semaine")}${tile("Terminées", String(cnt("Terminé")), "Vert", all.length ? pct(cnt("Terminé") / all.length) : "")}${tile("En cours", String(cnt("En cours")), "Orange", "à terminer")}${tile("Bloquées", String(cnt("Bloqué")), cnt("Bloqué") ? "Rouge" : "", "à débloquer")}${tile("En retard", String(visibles.length), visibles.length ? "Rouge" : "Vert", "toutes semaines")}</div>`;
  let suite = "";
  if (tva)
    suite += `<h2>Par bureau</h2><div class="tw"><table><thead><tr><th>Bureau</th>${ASTAT.map((s) => `<th class="num">${s}</th>`).join("")}<th class="num">Réalisation</th></tr></thead><tbody>${BUREAUX.map(
      (b) => {
        const B = all.filter((a) => bureauOf(a.cid) === b);
        const r = B.length ? B.filter((a) => a.statut === "Terminé").length / B.length : null;
        return `<tr class="click" data-afb="${esc(b)}"><td>${esc(b)}</td>${ASTAT.map((s) => `<td class="num">${B.filter((a) => a.statut === s).length || ""}</td>`).join("")}<td class="num cell-${feu(r, "mois")}">${pct(r)}</td></tr>`;
      },
    ).join("")}</tbody></table></div>`;
  if (!ro)
    suite += `<h2>Nouvelle action</h2><div class="panel" id="naForm"><div class="champs">
    <label>Personne <select id="naC">${S.team
      .filter((c) => (!moi && peut("equipe.ecrire")) || c.id === meCid())
      .map((c) => `<option value="${esc(c.id)}" ${c.id === (fc || meCid()) ? "selected" : ""}>${esc(c.nom)}</option>`)
      .join("")}</select></label>
    ${projetsOuverts().length ? `<label>Projet <select id="naPr"><option value="">Choisir</option>${optionsProjet(fp && fp !== SANS ? fp : S.naP)}</select></label>` : ""}
    <label>Priorité <select id="naP"><option>Normale</option><option>Haute</option><option>Basse</option></select></label>
    <label>Échéance <input type="date" id="naE" value="${esc(addDays(S.aweek, 4))}"></label>
    <label class="large">Action, avec le résultat attendu <input id="naT"></label></div>
    <details class="autres" style="margin-top:18px"><summary>Sous-actions (facultatif)</summary><div class="champs" style="margin-top:12px">
    <label class="large">Une sous-action par ligne <textarea id="naS" rows="4"></textarea></label></div></details>
    <details class="autres" style="margin-top:18px"><summary>Lien et courriel (facultatif)</summary><div class="champs" style="margin-top:12px">
    <label>Nom du document <input id="naL1"></label><label>Lien du document <input id="naU1" type="url" placeholder="https://"></label>
    <label>Destinataire du courriel <input id="naM" type="email"></label><label>Objet du courriel <input id="naMS"></label></div></details>
    <div class="row" style="margin-top:14px"><button type="button" class="btn" id="naAdd">Ajouter</button><span class="small" id="naMsg"></span></div></div>`;
  h += `<h2>Liste</h2><div class="toolbar"><select id="afB" aria-label="Bureau" ${tva ? "" : "hidden"}><option value="">Tous les bureaux</option>${BUREAUX.map((b) => `<option ${fb === b ? "selected" : ""}>${esc(b)}</option>`).join("")}</select><select id="afC" aria-label="Personne" ${tva || sc.length > 1 ? "" : "hidden"}><option value="">${tva ? "Tous les consultants" : "Moi et mon équipe"}</option>${S.team
    .filter((c) => tva || sc.includes(c.id))
    .map((c) => `<option value="${esc(c.id)}" ${fc === c.id ? "selected" : ""}>${esc(c.nom)}</option>`)
    .join(
      "",
    )}</select><select id="afS" aria-label="Statut"><option value="">Tous les statuts</option>${ASTAT.map((s) => `<option ${fs === s ? "selected" : ""}>${s}</option>`).join("")}</select>${avecProjets ? `<select id="afP" aria-label="Projet"><option value="">Tous les projets</option>${optionsProjet(fp)}<option value="${SANS}" ${fp === SANS ? "selected" : ""}>Sans projet</option></select>` : ""}</div>`;
  const tableau = (L, dansRetards) =>
    `<div class="tw cartes"><table><thead><tr><th>Action</th><th>Responsable</th><th>Échéance</th><th>Statut</th><th></th></tr></thead><tbody>${L.map(
      (a) => {
        const ro = RO0 || !canEditFor(a.cid);
        return `<tr data-act="${esc(a.id)}"><td class="entier" style="min-width:200px"><b>${esc(a.titre)}</b>${a.priorite === "Haute" ? ' <span class="pill Rouge">priorité haute</span>' : ""}${late(a) ? ' <span class="pill Rouge">en retard</span>' : ""}${dansRetards ? `<div class="small muted">Semaine du ${fr(a.week)}</div>` : ""}${avecProjets ? projetDeLigne(a, ro) : ""}${a.note ? `<div class="small muted">${esc(a.note)}</div>` : ""}${blocSous(a, ro, !RO0 && parNotes(a))}${mailBlock(a)}
        ${(a.liens || []).map((l, i) => `<div class="small"><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || "Document")}</a>${ro ? "" : ` <button type="button" class="btn ghost" style="padding:0 6px" data-adel="${i}" title="Retirer ce lien" aria-label="Retirer ce lien">×</button>`}</div>`).join("")}
        ${ro ? "" : `<details class="small" style="margin-top:6px"><summary>Ajouter lien</summary><div class="row" style="gap:4px;margin-top:6px"><input data-al aria-label="Libellé du lien" placeholder="libellé" style="width:90px"><input data-au aria-label="Adresse du lien" placeholder="https://…" style="width:150px"><button type="button" class="btn ghost" style="padding:1px 8px" data-aaddl>Joindre</button></div></details>`}</td>
      <td class="small" style="white-space:nowrap" data-label="Responsable">${esc(coachName(a.cid))}</td><td data-label="Échéance">${fr(a.echeance)}</td>
      <td class="entier" data-label="Statut"><select data-ast aria-label="Statut de l'action" ${ro ? "disabled" : ""}>${ASTAT.map((s) => `<option ${a.statut === s ? "selected" : ""}>${s}</option>`).join("")}</select> ${AFEU[a.statut] ? `<span class="dot" style="background:var(--${AFEU[a.statut] === "Vert" ? "ok" : AFEU[a.statut] === "Orange" ? "warn" : "bad"})"></span>` : ""}</td>
      <td class="entier"${ro ? "" : ' data-label="Commentaire"'}>${ro ? "" : `<input data-anote aria-label="Commentaire" placeholder="commentaire" value="${esc(a.note || "")}" style="width:140px"> <button type="button" class="btn ghost" data-asave>Enregistrer</button> <button type="button" class="btn ghost" data-anext title="Copier l'action dans la prochaine semaine ouverte">Reporter</button> <span class="small" data-amsg></span>`}</td></tr>`;
      },
    ).join("")}</tbody></table></div>`;
  /* Semaine en cours : les retards d'abord, toutes semaines confondues, puis le reste de la semaine. */
  if (courante && retards.length) {
    h += `<section aria-labelledby="acRet"><h3 id="acRet">En retard (${retards.length})</h3>${tableau(retards, true)}</section>`;
    A = A.filter((a) => !late(a));
  }
  if (!A.length)
    h += `<div class="panel empty">Aucune ${courante && retards.length ? "autre " : ""}action pour cette semaine${fb || fs || fc || fp ? " avec ces filtres" : ""}.${ro ? "" : " Ajoutez-en une dans « Nouvelle action »."}</div>`;
  else if (courante && retards.length) h += `<p class="lbl">Cette semaine</p>`;
  for (const b of [...BUREAUX, "Non rattaché"]) {
    const B = A.filter((a) => bureauOf(a.cid) === b).sort((x, y) => (x.echeance || "").localeCompare(y.echeance || ""));
    if (B.length) h += `<h3 style="margin:18px 0 8px">${esc(b)}</h3>${tableau(B)}`;
  }
  return (
    h +
    `<p class="small muted">Les liens de messagerie ouvrent un brouillon prérempli dans Gmail, Outlook ou la messagerie de l'appareil : rien n'est envoyé sans votre clic sur Envoyer. Si un lien ne s'ouvre pas depuis la page, copiez le courriel.</p>` +
    suite
  );
}
const ligneDe = (id) => `tr[data-act="${CSS.escape(id)}"]`;
/** Écrit une action là où la personne a le droit de l'écrire. */
export async function ecrireAction(a) {
  if (!canEditFor(a.cid)) throw { code: "permission_denied" };
  const { _self, ...x } = aEnregistrer(a),
    u = _self || uidOf(a.cid),
    { id, cid, ...body } = x;
  if (!peut("equipe.ecrire")) await selfPatch("suivi", { actions: { [a.id]: body } });
  else if (u) await patchDoc("suivi/" + u, { actions: { [a.id]: body } }, { uid: u, cid: a.cid });
  else await S.db.doc("actions/" + a.id).set(x);
}
/** Enregistre une ligne de la liste. Terminée, une action en retard quitte la liste : le message la nomme. */
const enregistrer = (a, { ecrire = () => ecrireAction(a), ...options } = {}) =>
  suivre(ecrire, {
    zone: `${ligneDe(a.id)} [data-amsg]`,
    ligne: ligneDe(a.id),
    focus: `${ligneDe(a.id)} [data-asave]`,
    secours: (h) => `« ${a.titre} » enregistrée à ${h}`,
    ...options,
  });
/** Écrit une action dont les sous-actions changent ; le rendu suivant remet le curseur sur l'élément « focus ». */
const ecrireSous = (a, zone, focus, champ, options) =>
  suivre(() => ecrireAction(a), {
    zone,
    eclairer: ligneDe(a.id),
    apres: () => apresSous(focus, champ),
    ...options,
  });
/** Propose ou retire (null) des sous-actions dans les notes du manager direct. */
function ecrireNotes(a, sous, zone, focus, champ, options) {
  const coach = meCid();
  return suivre(
    async () => {
      if (!parNotes(a)) throw { code: "permission_denied" };
      await patchDoc(cheminNotes(a.cid, coach), { sous: { [a.id]: sous } }, { cid: a.cid, coach });
    },
    { zone, eclairer: ligneDe(a.id), apres: () => apresSous(focus, champ), ...options },
  );
}
function apresSous(focus, champ) {
  S.saFocus = focus;
  if (champ) champ.value = "";
  /* La liste se réaffiche tout de suite, sauf si une saisie de la page serait perdue. */
  if (!saisieEnCours()) {
    S.dirty = false;
    if (document.activeElement) document.activeElement.blur();
  }
}
/** La sous-action affichée a pu être retirée ailleurs pendant une saisie, avant que la page se réaffiche. */
function presente(a, sid, zone) {
  if ((a.sousActions || {})[sid]) return true;
  dire(zone, "Sous-action retirée entre-temps : actualisez la page.");
  return false;
}
function bindSous() {
  const action = (id) => JSON.parse(JSON.stringify(S.actions.find((x) => x.id === id) || {}));
  if (S.saFocus) {
    const el = document.querySelector(S.saFocus);
    S.saFocus = "";
    if (el) el.focus({ preventScroll: true });
  }
  document.querySelectorAll("[data-prop]").forEach((li) => {
    const [aid, sid] = li.dataset.prop.split("|");
    li.querySelectorAll("[data-prep]").forEach(
      (b) =>
        (b.onclick = () => {
          const a = action(aid),
            ligne = `[data-prop="${CSS.escape(li.dataset.prop)}"]`,
            zone = `${ligne} [data-pmsg]`,
            oui = b.dataset.prep === "oui";
          if (!presente(a, sid, zone)) return;
          a.sousActions[sid].etat = oui ? "" : DECLINEE;
          const { titre } = a.sousActions[sid];
          ecrireSous(a, zone, "", null, {
            ligne,
            liste: ".a-decider ul",
            fait: oui ? "Acceptée" : "Déclinée",
            secours: (h) => `« ${titre} » ${oui ? "acceptée" : "déclinée"} à ${h}`,
          });
        }),
    );
  });
  document.querySelectorAll("tr[data-act]").forEach((tr) => {
    const id = tr.dataset.act,
      ici = ligneDe(id) + " ",
      m = ici + "[data-smsg]";
    tr.querySelectorAll("[data-sfait]").forEach(
      (b) =>
        (b.onclick = async () => {
          const a = action(id);
          if (!presente(a, b.dataset.sfait, m)) return;
          const x = a.sousActions[b.dataset.sfait];
          x.fait = !x.fait;
          const montrer = (v) => b.setAttribute("aria-checked", String(v));
          montrer(x.fait);
          const focus = ici + `[data-sfait="${CSS.escape(b.dataset.sfait)}"]`,
            apres = () => (montrer(x.fait), apresSous(focus));
          if (!(await ecrireSous(a, m, focus, null, { apres }))) montrer(!x.fait);
        }),
    );
    tr.querySelectorAll("[data-sdel]").forEach(
      (b) =>
        (b.onclick = () => {
          const a = action(id);
          if (!presente(a, b.dataset.sdel, m)) return;
          if (parNotes(a)) return ecrireNotes(a, { [b.dataset.sdel]: null }, m, ici + ".sous summary");
          a.sousActions[b.dataset.sdel] = null;
          ecrireSous(a, m, ici + ".sous summary");
        }),
    );
    const add = tr.querySelector("[data-sadd]"),
      champ = tr.querySelector("[data-stitre]");
    if (!add) return;
    const bloc = add.closest("details");
    bloc.ontoggle = () => {
      if (bloc.open) S.saOuvert = id;
      else if (S.saOuvert === id) S.saOuvert = "";
    };
    champ.onkeydown = (e) => {
      if (e.key === "Enter") add.click();
    };
    add.onclick = () => {
      const a = action(id);
      if (!champ.value.trim()) {
        dire(m, "Décrivez la sous-action.");
        return;
      }
      S.saOuvert = id;
      const titre = champ.value.trim(),
        neuve = memeEssai(m, titre, () => creer([titre], { par: aProposer(a) ? myNom() : "" }));
      if (parNotes(a)) return ecrireNotes(a, neuve, m, ici + "[data-stitre]", champ, { essai: m });
      a.sousActions = { ...a.sousActions, ...neuve };
      ecrireSous(a, m, ici + "[data-stitre]", champ, { essai: m });
    };
  });
}
const choisirProjet = (x, tr) => {
  const s = tr.querySelector("[data-aproj]");
  if (s && s.value) x.projet = s.value;
};
export function bindActs() {
  bindSous();
  document.querySelectorAll("[data-awk]").forEach(
    (b) =>
      (b.onclick = () => {
        const n = Number(b.dataset.awk);
        S.aweek = n === 0 ? monday(todayIso()) : addDays(S.aweek || monday(todayIso()), n);
        render();
      }),
  );
  document.querySelectorAll("[data-afb]").forEach(
    (el) =>
      (el.onclick = () => {
        S.afB = el.dataset.afb;
        /* Le bureau choisi s'affiche dans la liste, première sous-page. */
        (S.tabs = S.tabs || {}).actions = 0;
        render();
      }),
  );
  [
    ["afB", "afB"],
    ["afS", "afS"],
    ["afC", "afC"],
    ["afP", "afP"],
  ].forEach(([id, k]) => {
    const el = $("#" + id);
    if (el)
      el.onchange = () => {
        S[k] = el.value;
        render();
      };
  });
  const add = $("#naAdd");
  if (add)
    add.onclick = async () => {
      const t = $("#naT").value.trim(),
        u = $("#naU1").value.trim(),
        to = $("#naM").value.trim();
      const projet = $("#naPr") ? $("#naPr").value : "";
      if ($("#naPr") && !projet) return dire("#naMsg", "Choisissez le projet.");
      if (!t) return dire("#naMsg", "Décrivez l'action.");
      if (u && !okUrl(u)) return dire("#naMsg", "Le lien doit commencer par https://");
      if (to && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return dire("#naMsg", "Adresse de courriel invalide.");
      const saisie = {
        cid: $("#naC").value,
        ...(projet ? { projet } : {}),
        week: S.aweek,
        titre: t,
        priorite: $("#naP").value,
        echeance: $("#naE").value,
        statut: "À faire",
        note: "",
        liens: u ? [{ label: $("#naL1").value.trim() || "Document", url: u }] : [],
        mail: to ? { to, subject: $("#naMS").value.trim() || t, body: "" } : null,
      };
      const etapes = $("#naS").value.split("\n"),
        a = memeEssai("#naMsg", { saisie, etapes }, () => ({
          ...saisie,
          id: S.db.collection("actions").doc().id,
          sousActions: creer(etapes),
          createdAt: new Date().toISOString(),
        }));
      return suivre(() => ecrireAction(a), {
        zone: "#naMsg",
        ligne: "#naForm",
        essai: "#naMsg",
        eclairer: ligneDe(a.id),
        fait: "Action ajoutée",
        /* Les actions d'un même projet se saisissent souvent à la suite : il reste choisi. */
        apres: () => (S.naP = projet),
      });
    };
  document.querySelectorAll("tr[data-act]").forEach((tr) => {
    const a = () => JSON.parse(JSON.stringify(S.actions.find((x) => x.id === tr.dataset.act)));
    const sv = tr.querySelector("[data-asave]");
    if (sv)
      sv.onclick = () => {
        const x = a();
        x.statut = tr.querySelector("[data-ast]").value;
        x.note = tr.querySelector("[data-anote]").value.trim();
        choisirProjet(x, tr);
        enregistrer(x);
      };
    const st = tr.querySelector("[data-ast]");
    if (st && !sv) st.disabled = true;
    const al = tr.querySelector("[data-aaddl]");
    if (al)
      al.onclick = () => {
        const x = a(),
          u = tr.querySelector("[data-au]").value.trim();
        if (!okUrl(u)) return dire(`${ligneDe(x.id)} [data-amsg]`, "Lien https:// requis.");
        x.liens = [...(x.liens || []), { label: tr.querySelector("[data-al]").value.trim() || "Document", url: u }];
        enregistrer(x);
      };
    tr.querySelectorAll("[data-adel]").forEach(
      (b) =>
        (b.onclick = () => {
          const x = a();
          x.liens.splice(Number(b.dataset.adel), 1);
          enregistrer(x);
        }),
    );
    const nx = tr.querySelector("[data-anext]");
    if (nx)
      nx.onclick = () => {
        const x = a();
        choisirProjet(x, tr);
        /* La copie est une nouvelle action : elle part avec son projet. */
        if (!x.projet && projetsOuverts().length)
          return dire(`${ligneDe(x.id)} [data-amsg]`, "Choisissez d'abord le projet.");
        const { week, echeance } = report(x);
        const essai = "report " + x.id;
        const copy = memeEssai(essai, { x, week }, () => ({
          ...x,
          id: S.db.collection("actions").doc().id,
          week,
          statut: x.statut === "Terminé" ? "Terminé" : "À faire",
          echeance,
          sousActions: pourReport(x),
          reportDe: x.id,
          createdAt: new Date().toISOString(),
        }));
        x.statut = "Reporté";
        enregistrer(x, {
          essai,
          fait: (h) => `Reportée à la semaine du ${fr(week)}, à ${h}`,
          secours: (h) => `« ${x.titre} » reportée à la semaine du ${fr(week)}, à ${h}`,
          ecrire: async () => {
            await ecrireAction(copy);
            try {
              await ecrireAction(x);
            } catch (e) {
              const doute = e.code === "reseau";
              throw {
                code: "partiel",
                doute,
                message: `La copie est créée pour la semaine du ${fr(week)}, mais ${doute ? "le statut « Reporté » de cette action n'est pas confirmé" : "cette action n'est pas encore marquée « Reporté »"}.`,
              };
            }
          },
        });
      };
    const cp = tr.querySelector("[data-acopy]");
    if (cp)
      cp.onclick = async () => {
        const x = a(),
          m = tr.querySelector("[data-acmsg]"),
          txt = `À : ${x.mail.to}\nObjet : ${x.mail.subject || x.titre}\n\n${x.mail.body || ""}${x.liens && x.liens.length ? "\nDocuments :\n" + x.liens.map((l) => `${l.label} : ${l.url}`).join("\n") : ""}`;
        try {
          await navigator.clipboard.writeText(txt);
          m.className = "saved";
          m.textContent = "Copié";
        } catch (e) {
          m.className = "err";
          m.textContent = "Copie refusée : sélectionnez l'adresse à la main.";
        }
      };
  });
}
