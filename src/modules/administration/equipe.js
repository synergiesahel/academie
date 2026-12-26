/**
 * Administration · équipe
 * Fiches de l'équipe (team) : ajout et modification.
 */
import { BUREAUX, GRADES } from "../../config/constants.js";
import { $ } from "../../core/dom.js";
import { esc, todayIso } from "../../core/format.js";
import { nouveauCid } from "../../core/personnes.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { coachName } from "../performance/service.js";
import { head } from "../../ui/page-header.js";
import { meCid, peut } from "../../core/permissions.js";
import { messageErreur } from "../../core/errors.js";

const opt = (v, l, choisi) => `<option value="${esc(v)}" ${choisi ? "selected" : ""}>${esc(l)}</option>`;
const optCoach = (v) =>
  opt("Direction des programmes", "Direction des programmes", v === "Direction des programmes") +
  /* Personne ne se désigne manager, sauf la gérante : même règle que la base. */
  S.team
    .filter((t) => t.id === v || t.id !== meCid() || peut("signer"))
    .map((t) => opt(t.id, t.nom, v === t.id))
    .join("");
const optBureau = (v) => opt("", "non rattaché", !v) + BUREAUX.map((b) => opt(b, b, v === b)).join("");

/** Personne enregistrée à l'instant : le message reste affiché après un nouveau rendu. */
let enregistre = "";
/** Panneau latéral de modification d'une personne. */
function panneau(t) {
  return `<aside class="panneau-lateral" id="eqPanel" data-team="${esc(t.id)}" role="dialog" aria-modal="false" aria-labelledby="eqPanTitre" tabindex="-1">
  <div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap"><div><h2 id="eqPanTitre" style="margin:0">${esc(t.nom)}</h2><p class="small muted" style="margin:4px 0 0">${esc(t.id)}${t.fictif ? " · fictif" : ""}</p></div><button type="button" class="btn ghost" data-eqclose>Fermer</button></div>
  <div class="champs" style="margin-top:18px">
  <label class="large">Nom <input data-f="nom" value="${esc(t.nom)}"></label>
  <label class="large">Civilité <select data-f="civ">${opt("", "–", !t.civ)}${["Mme", "M."].map((x) => opt(x, x, t.civ === x)).join("")}</select></label>
  <label class="large">Grade <select data-f="grade">${GRADES.map((g) => opt(g, g, t.grade === g)).join("")}</select></label>
  <label class="large">Bureau <select data-f="bureau">${optBureau(t.bureau)}</select></label>
  <label class="large">Manager direct <select data-f="coach">${optCoach(t.coach)}</select></label>
  <label class="large">Pôle <input data-f="pole" value="${esc(t.pole || "")}"></label>
  <label class="large">Courriel professionnel <input type="email" data-f="email" value="${esc(t.email || "")}"></label>
  <label class="large">Date d'entrée <input type="date" data-f="entree" value="${esc(t.entree || "")}"></label>
  </div>
  <div class="row" style="margin-top:18px"><button type="button" class="btn" data-tsave>Enregistrer</button><span class="small ${enregistre === t.id ? "saved" : ""}" data-tmsg role="status">${enregistre === t.id ? "Enregistré" : ""}</span></div>
</aside>`;
}

export function vEquipe() {
  const ro = !S.live || !peut("equipe.ecrire");
  let h = head(
    "Personnes",
    ro
      ? "Lecture seule : seuls les éditeurs de la page modifient l'équipe."
      : "« Modifier » ouvre la fiche de la personne à droite. L'identifiant ne change pas une fois créé.",
  );
  h += `<div class="tw cartes"><table><thead><tr><th>Nom</th><th>Grade</th><th>Bureau</th><th>Manager direct</th>${ro ? "" : "<th>Action</th>"}</tr></thead><tbody>${S.team
    .map(
      (t) =>
        `<tr><td class="entier">${esc(t.nom)}${t.fictif ? ' <span class="small muted">fictif</span>' : ""}</td><td data-label="Grade">${esc(t.grade)}</td><td data-label="Bureau">${esc(t.bureau || "non rattaché")}</td><td data-label="Manager direct" class="entier">${esc(coachName(t.coach))}</td>${ro ? "" : `<td><button type="button" class="btn ghost" data-tedit="${esc(t.id)}" aria-label="Modifier ${esc(t.nom)}">Modifier</button></td>`}</tr>`,
    )
    .join("")}</tbody></table></div>`;
  if (ro) return h;
  h += `<div class="panel" style="margin-top:14px"><h3>Ajouter un consultant</h3><div class="champs"><label>Nom <input id="nNom"></label><label>Civilité <select id="nCiv"><option>Mme</option><option>M.</option></select></label><label>Grade <select id="nGrade">${GRADES.map((g) => opt(g, g, g === "Associate")).join("")}</select></label><label>Bureau <select id="nBur">${BUREAUX.map((b) => opt(b, b, false)).join("")}</select></label><label>Pôle <input id="nPole"></label><label>Manager direct <select id="nCoach">${optCoach("")}</select></label></div><div class="row" style="margin-top:14px"><button type="button" class="btn" id="addT">Ajouter</button><span class="small" id="addMsg" role="status"></span></div></div>`;
  const t = S.team.find((x) => x.id === S.eqEdit);
  return h + (t ? panneau(t) : "");
}
async function saveTeam(pan) {
  const id = pan.dataset.team,
    msg = pan.querySelector("[data-tmsg]");
  const t = { ...S.team.find((x) => x.id === id) };
  pan.querySelectorAll("[data-f]").forEach((el) => (t[el.dataset.f] = el.value));
  if (!t.nom.trim()) {
    msg.className = "err";
    msg.textContent = "Nom requis.";
    return;
  }
  t.fictif = false;
  try {
    await S.db.doc("team/" + id).set(t);
    S.team = S.team.map((x) => (x.id === id ? t : x));
    enregistre = id;
    render();
    $("#eqPanel [data-tsave]")?.focus();
  } catch (e) {
    msg.className = "err";
    msg.textContent = messageErreur(e, "Refusé : réservé aux éditeurs.");
  }
}
async function addTeam() {
  const nom = $("#nNom").value.trim(),
    msg = $("#addMsg");
  if (!nom) {
    msg.className = "err";
    msg.textContent = "Nom requis.";
    return;
  }
  const id = nouveauCid();
  try {
    await S.db.doc("team/" + id).create({
      id,
      civ: $("#nCiv").value,
      nom,
      grade: $("#nGrade").value,
      pole: $("#nPole").value,
      bureau: $("#nBur").value,
      coach: $("#nCoach").value,
      entree: todayIso(),
      fictif: false,
    });
    msg.className = "saved";
    msg.textContent = "Ajouté : " + id;
  } catch (e) {
    msg.className = "err";
    msg.textContent = messageErreur(e, "Refusé : réservé aux éditeurs.");
  }
}

/** Ouverture, enregistrement et ajout des fiches de l'équipe. */
export function bindEquipe() {
  document.querySelectorAll("[data-tedit]").forEach(
    (b) =>
      (b.onclick = () => {
        S.eqEdit = b.dataset.tedit;
        enregistre = "";
        render();
        $("#eqPanel")?.focus();
      }),
  );
  const pan = $("#eqPanel");
  if (pan) {
    const fermer = () => {
      const id = S.eqEdit;
      S.eqEdit = null;
      render();
      document.querySelector(`[data-tedit="${CSS.escape(id)}"]`)?.focus();
    };
    pan.querySelector("[data-eqclose]").onclick = fermer;
    pan.onkeydown = (e) => {
      if (e.key === "Escape") fermer();
    };
    pan.oninput = () => {
      enregistre = "";
      pan.querySelector("[data-tmsg]").textContent = "";
    };
    pan.querySelector("[data-tsave]").onclick = () => saveTeam(pan);
  }
  const add = $("#addT");
  if (add) add.onclick = addTeam;
}
