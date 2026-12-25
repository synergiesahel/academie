/**
 * Administration · équipe
 * Fiches de l'équipe (team) : ajout et modification.
 */
import { BUREAUX, GRADES } from "../../config/constants.js";
import { $ } from "../../core/dom.js";
import { esc, todayIso } from "../../core/format.js";
import { nouveauCid } from "../../core/personnes.js";
import { S } from "../../core/state.js";
import { head } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";
import { messageErreur } from "../../core/errors.js";

export function vEquipe() {
  const ro = !S.live || !peut("equipe.ecrire");
  let h = head(
    "Personnes",
    ro
      ? "Lecture seule : seuls les éditeurs de la page modifient l'équipe."
      : "Modifiez une ligne puis enregistrez. L'identifiant ne change pas une fois créé.",
  );
  h += `<div class="tw"><table><thead><tr><th>ID</th><th>Civilité</th><th>Nom</th><th>Grade</th><th>Bureau</th><th>Pôle</th><th>Courriel</th><th>Entrée</th><th>Manager direct</th><th></th></tr></thead><tbody>`;
  const coachOpts = (v) =>
    `<option value="Direction des programmes" ${v === "Direction des programmes" ? "selected" : ""}>Direction des programmes</option>` +
    S.team
      .map((t) => `<option value="${esc(t.id)}" ${v === t.id ? "selected" : ""}>${esc(t.id)} · ${esc(t.nom)}</option>`)
      .join("");
  for (const t of S.team)
    h += `<tr data-team="${esc(t.id)}"><td class="tag">${esc(t.id)}${t.fictif ? ' <span class="muted">fictif</span>' : ""}</td><td><select data-f="civ" ${ro ? "disabled" : ""}><option value="">–</option>${["Mme", "M."].map((x) => `<option ${(t.civ || "") === x ? "selected" : ""}>${x}</option>`).join("")}</select></td><td><input data-f="nom" value="${esc(t.nom)}" ${ro ? "disabled" : ""}></td><td><select data-f="grade" ${ro ? "disabled" : ""}>${GRADES.map((g) => `<option ${t.grade === g ? "selected" : ""}>${g}</option>`).join("")}</select></td><td><select data-f="bureau" ${ro ? "disabled" : ""}><option value="">non rattaché</option>${BUREAUX.map((b) => `<option ${t.bureau === b ? "selected" : ""}>${esc(b)}</option>`).join("")}</select></td><td><input data-f="pole" value="${esc(t.pole || "")}" ${ro ? "disabled" : ""}></td><td><input type="email" data-f="email" value="${esc(t.email || "")}" placeholder="adresse professionnelle" ${ro ? "disabled" : ""}></td><td><input type="date" data-f="entree" value="${esc(t.entree || "")}" ${ro ? "disabled" : ""}></td><td><select data-f="coach" ${ro ? "disabled" : ""}>${coachOpts(t.coach)}</select></td><td>${ro ? "" : `<button type="button" class="btn ghost" data-tsave="${esc(t.id)}">Enregistrer</button> <span class="small" data-tmsg="${esc(t.id)}"></span>`}</td></tr>`;
  h += `</tbody></table></div>`;
  if (!ro)
    h += `<div class="panel" style="margin-top:14px"><h3>Ajouter un consultant</h3><div class="row"><select id="nCiv"><option>Mme</option><option>M.</option></select><input id="nNom" placeholder="Nom"><select id="nGrade"><option>Associate</option><option>Senior Associate</option></select><select id="nBur">${BUREAUX.map((b) => `<option>${esc(b)}</option>`).join("")}</select><input id="nPole" placeholder="Pôle"><select id="nCoach">${coachOpts("")}</select><button type="button" class="btn" id="addT">Ajouter</button><span class="small" id="addMsg"></span></div></div>`;
  return h;
}
async function saveTeam(id) {
  const tr = document.querySelector(`tr[data-team="${CSS.escape(id)}"]`),
    msg = document.querySelector(`[data-tmsg="${CSS.escape(id)}"]`);
  const t = { ...S.team.find((x) => x.id === id) };
  tr.querySelectorAll("[data-f]").forEach((el) => (t[el.dataset.f] = el.value));
  if (!t.nom.trim()) {
    msg.className = "err";
    msg.textContent = "Nom requis.";
    return;
  }
  t.fictif = false;
  try {
    await S.db.doc("team/" + id).set(t);
    msg.className = "saved";
    msg.textContent = "Enregistré";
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

/** Enregistrement et ajout des fiches de l'équipe. */
export function bindEquipe() {
  document.querySelectorAll("[data-tsave]").forEach((b) => (b.onclick = () => saveTeam(b.dataset.tsave)));
  const add = $("#addT");
  if (add) add.onclick = addTeam;
}
