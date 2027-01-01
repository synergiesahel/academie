/**
 * Administration · rôle temporaire
 * « Mon rôle » : chacun lit son rôle et demande, pour une mission et des dates,
 * un rôle plus élevé ou des sections en plus. Dans « Accès », une personne qui
 * gère les accès accorde, ajuste, refuse ou met fin. La base vérifie tout et
 * rend le rôle habituel le lendemain de la date de fin.
 * Écrit dans demandesroles.
 */
import { ROLES, SECTIONS_DELEG } from "../../config/roles.js";
import { $ } from "../../core/dom.js";
import { addDays, esc, fr, todayIso } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { demandesRole, demandesRoleADecider, rolesAuDessus, temporaireDe } from "../../core/role-du-jour.js";
import { S } from "../../core/state.js";
import { head } from "../../ui/page-header.js";
import { dire, emplacementPage, memeEssai, suivre } from "../../ui/retour.js";
import { libelleDroits } from "./roles-equipe.js";

const DUREE_MAX = 90;
const COULEUR = { "En attente": "Orange", Accordée: "Vert", Refusée: "Rouge" };
const DEMANDABLES = SECTIONS_DELEG.filter(([k]) => k !== "acces");
const dates = (d) => (d.debut === d.fin ? `le ${fr(d.debut)}` : `du ${fr(d.debut)} au ${fr(d.fin)}`);
/** État lisible : une mission accordée puis passée est « Finie ». */
const etat = (d) => (d.statut === "Accordée" && d.fin < todayIso() ? "Finie" : d.statut);
const pastille = (d) => `<span class="pill ${COULEUR[etat(d)] || ""}">${esc(etat(d))}</span>`;

/** Champs communs à la demande et à la décision. */
const champs = (d, habituel, minimum) => `
  <label>Rôle <select data-rt="role"><option value="">garder le rôle habituel</option>${rolesAuDessus(habituel.role)
    .map((r) => `<option ${d.role === r ? "selected" : ""}>${esc(r)}</option>`)
    .join("")}</select></label>
  <label>Du <input type="date" data-rt="debut" min="${minimum}" value="${esc(d.debut)}"></label>
  <label>Au <input type="date" data-rt="fin" min="${minimum}" value="${esc(d.fin)}"></label>
  <fieldset class="cases large"><legend>Sections en plus</legend>${DEMANDABLES.filter(
    ([k]) => !(habituel.sections || []).includes(k),
  )
    .map(
      ([k, l]) =>
        `<label class="coche"><input type="checkbox" data-rtsec value="${k}" ${(d.sections || []).includes(k) ? "checked" : ""}> ${esc(l)}</label>`,
    )
    .join("")}</fieldset>`;
function lireChamps(boite) {
  const v = (k) => boite.querySelector(`[data-rt="${k}"]`).value;
  return {
    role: v("role"),
    debut: v("debut"),
    fin: v("fin"),
    sections: [...boite.querySelectorAll("[data-rtsec]:checked")].map((i) => i.value),
  };
}
/** Ce qui manque, en clair ; la base refait tous ces contrôles. */
export function manqueDemande(d) {
  if (!d.role && !d.sections.length) return "Choisissez un rôle ou une section.";
  if (!d.debut || !d.fin) return "Indiquez les deux dates.";
  if (d.fin < d.debut) return "La date de fin est avant la date de début.";
  if (d.fin < todayIso()) return "La date de fin est passée.";
  if (d.fin > addDays(d.debut, DUREE_MAX)) return `Un rôle temporaire dure ${DUREE_MAX} jours au plus.`;
  return "";
}

/* ---------- Mon rôle ---------- */
export function vMonRole() {
  const moi = (S.annu || {})[S.uid]; /* déjà au rôle du jour (core/app.js) */
  let h = head("Mon rôle", "") + emplacementPage();
  if (!S.live || !moi) return h + `<div class="panel empty">Votre accès n'est pas encore relié à votre compte.</div>`;
  const habituel = moi.habituel,
    t = temporaireDe(moi),
    enCours = t && t.debut <= todayIso(),
    miennes = demandesRole().filter((d) => d.uid === S.uid),
    attente = miennes.find((d) => d.statut === "En attente"),
    accordee = t && miennes.find((d) => d.statut === "Accordée" && d.fin >= todayIso()),
    r = ROLES.find((x) => x[0] === moi.role);
  h += `<h2>Mon rôle</h2><div class="panel"><p style="margin-top:0"><b>${esc(libelleDroits(moi.role, moi.sections))}</b></p>${r ? `<p class="small">${esc(r[2])}.</p>` : ""}${
    t
      ? `<p>${enCours ? "Rôle temporaire" : "Rôle temporaire à venir :"} ${enCours ? "" : `<b>${esc(libelleDroits(t.role, t.sections))}</b> `}${dates(t)}. Ensuite, vous retrouvez votre rôle habituel : ${esc(libelleDroits(habituel.role, habituel.sections))}.</p>`
      : ""
  }${accordee ? `<div class="row"><button type="button" class="btn ghost" data-rtfin="${esc(accordee.id)}">Mettre fin</button><span class="small" data-rtmsg="${esc(accordee.id)}"></span></div>` : ""}</div>`;
  h += `<h2>Demander un rôle temporaire</h2>`;
  if (attente)
    h += `<div class="panel" data-rtde="${esc(attente.id)}"><p style="margin-top:0"><b>${esc(libelleDroits(attente.role, attente.sections))}</b>, ${dates(attente)} ${pastille(attente)}</p><p>${esc(attente.mission)}</p><p class="small muted">Une personne qui gère les accès vous répondra ici.</p><div class="row"><button type="button" class="btn ghost" data-rtannuler="${esc(attente.id)}">Annuler</button><span class="small" data-rtmsg="${esc(attente.id)}"></span></div></div>`;
  else if (t)
    h += `<div class="panel empty">Une nouvelle demande sera possible à la fin de votre rôle temporaire.</div>`;
  else if (!rolesAuDessus(habituel.role).length)
    h += `<div class="panel empty">Votre rôle ouvre déjà toutes les rubriques. Pour signer des documents, la gérante peut vous déléguer sa signature.</div>`;
  else
    h += `<div class="panel" id="rtForm"><p style="margin-top:0">Pour une mission qui demande plus de droits que votre rôle habituel. Le rôle demandé s'arrête seul à la date de fin.</p><div class="champs">${champs({ debut: todayIso(), fin: "" }, habituel, todayIso())}<label class="large">Mission <textarea data-rt="mission" rows="3" maxlength="500"></textarea></label></div><div class="row" style="margin-top:14px"><button type="button" class="btn" id="rtOk">Envoyer</button><span class="small" id="rtMsg"></span></div></div>`;
  const passees = miennes.filter((d) => d !== attente);
  if (passees.length)
    h += `<h2>Mes demandes</h2><div class="tw"><table><thead><tr><th>Rôle demandé</th><th>Dates</th><th>Mission</th><th>Réponse</th></tr></thead><tbody>${passees
      .map(
        (d) =>
          `<tr><td>${esc(libelleDroits(d.role, d.sections))}</td><td class="nb">${dates(d)}</td><td class="small">${esc(d.mission)}</td><td>${pastille(d)}${d.decideNom && d.statut !== "Annulée" ? ` <span class="small muted">${esc(d.decideNom)}</span>` : ""}${d.motifRefus ? `<br><span class="small">${esc(d.motifRefus)}</span>` : ""}</td></tr>`,
      )
      .join("")}</tbody></table></div>`;
  return h;
}

/* ---------- Dans « Accès » : décider ---------- */
export function demandesDeRole() {
  const A = demandesRoleADecider(),
    t = todayIso(),
    enCours = demandesRole().filter((d) => d.statut === "Accordée" && d.fin >= t),
    mienne = demandesRole().some((d) => d.statut === "En attente" && d.uid === S.uid);
  let h = A.length
    ? `<section class="panel a-decider" aria-label="Demandes à décider"><ul id="rtListe">${A.map((d) => {
        const fiche = Object.values(S.acces).find((a) => a.uid === d.uid) || { role: d.roleHabituel, sections: [] };
        return `<li data-rtde="${esc(d.id)}"><div><p class="titre"><b>${esc(d.nom)}</b> · ${esc(libelleDroits(fiche.role, fiche.sections))}</p><p>Demande <b>${esc(libelleDroits(d.role, d.sections))}</b>, ${dates(d)}.</p><p>${esc(d.mission)}</p><details><summary>Ajuster avant d'accorder</summary><div class="champs">${champs(d, fiche, t)}</div></details></div>
      <div class="reponse"><label>Motif, en cas de refus <input data-rtmotif maxlength="500"></label><div class="row"><button type="button" class="btn" data-rtoui aria-label="Accorder à ${esc(d.nom)}">Accorder</button><button type="button" class="btn ghost" data-rtnon aria-label="Refuser à ${esc(d.nom)}">Refuser</button></div><span class="small" data-rtmsg="${esc(d.id)}"></span></div></li>`;
      }).join("")}</ul></section>`
    : `<div class="panel empty">Aucune demande à décider.</div>`;
  if (mienne) h += `<p class="small muted">Votre propre demande attend la réponse d'une autre personne.</p>`;
  if (enCours.length)
    h += `<h3>Rôles temporaires accordés</h3><div class="tw"><table><thead><tr><th>Personne</th><th>Rôle</th><th>Dates</th><th>Mission</th><th>Accordé par</th><th></th></tr></thead><tbody>${enCours
      .map(
        (d) =>
          `<tr data-rtde="${esc(d.id)}"><td>${esc(d.nom)}</td><td>${esc(libelleDroits(d.role, d.sections))}</td><td class="nb">${dates(d)}</td><td class="small">${esc(d.mission)}</td><td class="small">${esc(d.decideNom)}</td><td><button type="button" class="btn ghost" data-rtfin="${esc(d.id)}" aria-label="Mettre fin au rôle temporaire de ${esc(d.nom)}">Mettre fin</button> <span class="small" data-rtmsg="${esc(d.id)}"></span></td></tr>`,
      )
      .join("")}</tbody></table></div>`;
  return h;
}

const zone = (id) => `[data-rtmsg="${CSS.escape(id)}"]`,
  ligne = (id) => `[data-rtde="${CSS.escape(id)}"]`;
/** Change l'état d'une demande. `maj` garde les champs qui accompagnent la décision. */
const changer = (id, maj, options) =>
  suivre(() => S.db.doc("demandesroles/" + id).update(maj), {
    zone: zone(id),
    ligne: ligne(id),
    refus: "vous ne gérez pas les accès",
    ...options,
  });

export function lierRoleTemporaire() {
  const ok = $("#rtOk");
  if (ok)
    ok.onclick = () => {
      const boite = $("#rtForm"),
        d = { ...lireChamps(boite), mission: boite.querySelector('[data-rt="mission"]').value.trim() },
        manque = manqueDemande(d) || (d.mission ? "" : "Décrivez la mission.");
      if (manque) return dire("#rtMsg", manque);
      const { id } = memeEssai("#rtMsg", d, () => ({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      }));
      return suivre(
        () =>
          S.db
            .doc("demandesroles/" + id)
            .create({ uid: S.uid, statut: "En attente", ...d })
            /* Envoyée au premier essai, dont la réponse s'était perdue. */
            .catch((e) => {
              if (!e || e.code !== "exists") throw e;
            }),
        {
          zone: "#rtMsg",
          ligne: "#rtForm",
          essai: "#rtMsg",
          fait: "Demande envoyée",
          secours: (h) => `Demande envoyée à ${h}`,
          refus: "votre compte n'a pas d'accès actif",
        },
      );
    };
  document
    .querySelectorAll("[data-rtannuler]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          changer(b.dataset.rtannuler, { statut: "Annulée" }, { secours: (h) => `Demande annulée à ${h}` })),
    );
  document
    .querySelectorAll("[data-rtfin]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          changer(b.dataset.rtfin, { statut: "Terminée" }, { secours: (h) => `Rôle temporaire terminé à ${h}` })),
    );
  document.querySelectorAll("#rtListe [data-rtde]").forEach((li) => {
    const id = li.dataset.rtde,
      d = S.demandesRoles[id];
    li.querySelector("[data-rtoui]").onclick = () => {
      const choix = lireChamps(li),
        manque = manqueDemande(choix);
      if (manque) return dire(zone(id), manque);
      return changer(
        id,
        { statut: "Accordée", ...choix },
        {
          liste: "#rtListe",
          secours: (h) => `Rôle temporaire accordé à ${d.nom}, ${h}`,
          apres: () =>
            logAct(
              "acces",
              `Rôle temporaire de ${d.nom} : ${libelleDroits(choix.role, choix.sections)}, ${dates(choix)}`,
              d.cid,
            ),
        },
      );
    };
    li.querySelector("[data-rtnon]").onclick = () => {
      const motifRefus = li.querySelector("[data-rtmotif]").value.trim();
      if (!motifRefus) return dire(zone(id), "Indiquez le motif du refus.");
      return changer(
        id,
        { statut: "Refusée", motifRefus },
        {
          liste: "#rtListe",
          secours: (h) => `Demande de ${d.nom} refusée à ${h}`,
          apres: () => logAct("acces", `Rôle temporaire refusé à ${d.nom}`, d.cid),
        },
      );
    };
  });
}
