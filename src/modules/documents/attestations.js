/**
 * Documents et paie · documents
 * Attestations et certificats, saisie libre ou à partir de la fiche RH.
 */
import { pathOf } from "../../config/navigation.js";
import { $ } from "../../core/dom.js";
import { departementDe } from "../../core/cabinet.js";
import { esc, sit, todayIso } from "../../core/format.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { genAttest, produce, showDoc } from "./generation.js";
import { metrics } from "../performance/service.js";
import { saveOrg } from "../talents/rh.js";
import { org, orgForm } from "../talents/service.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";

/* ---------- Attestations ---------- */
const KTYPES = [
  ["contrat", "Contrat de consultant"],
  ["avenant", "Avenant de renouvellement"],
  ["notification", "Lettre de fin de contrat"],
];
const ATYPES = [
  ["contrat", "Contrat de consultant"],
  ["avenant", "Avenant de renouvellement"],
  ["notification", "Lettre de fin de contrat"],
  ["stage", "Attestation de stage"],
  ["travail", "Attestation de travail"],
  ["certificat", "Certificat de travail"],
  ["formation", "Attestation de formation (Académie)"],
];
function attDefaults(cid, type) {
  const c = S.team.find((t) => t.id === cid);
  if (!c) return { type, civ: "M." };
  const k = S.rh[cid] || {},
    a = {
      type,
      cid,
      civ: c.civ || "M.",
      nom: c.nom,
      fonction: k.poste || c.grade,
      dept: departementDe(c.bureau),
      start: k.start || "",
      end: k.end || "",
      contrat: k.type || "",
    };
  if (type === "formation") {
    const m = metrics(c);
    a.parcours = c.grade;
    a.start = S.settings.start;
    a.end = sit();
    a.fonction = c.grade;
    a.bilan = `À cette date, ${m.done} activités de formation sur ${m.assigned} ont été achevées, soit ${Math.round(m.hours)} heures${m.note != null ? `, avec une note moyenne de ${m.note.toFixed(1).replace(".", ",")} sur ${S.settings.noteMax} aux livrables d'atelier` : ""}.`;
  }
  return a;
}
export function vAttest() {
  if (!(S.live && peut("rh"))) return rhOnly("Attestations");
  const a = S.att || (S.att = { type: "stage", civ: "M." }),
    f = (id, v, type = "text", extra = "") => `<input id="${id}" type="${type}" value="${esc(v ?? "")}" ${extra}>`;
  let h = head(
    "Documents",
    "Contrats de consultant, avenants, lettres, attestations et certificats, au format officiel du cabinet. Chaque document produit est numéroté et inscrit au registre de la personne concernée.",
    `<a class="btn ghost" href="${pathOf("registre")}" data-go="registre">Registre des documents</a>`,
  );
  if (KTYPES.some((x) => x[0] === a.type)) {
    const ok = a.cid && S.rh[a.cid];
    h += `<div class="panel"><dl class="diag"><dt>Document</dt><dd><select id="aType">${ATYPES.map(([v, l]) => `<option value="${v}" ${a.type === v ? "selected" : ""}>${l}</option>`).join("")}</select></dd>
     <dt>Consultant</dt><dd><select id="aCid"><option value="">choisir</option>${S.team.map((t) => `<option value="${esc(t.id)}" ${a.cid === t.id ? "selected" : ""}>${esc(t.id)} · ${esc(t.nom)}${S.rh[t.id] ? "" : " (fiche contractuelle manquante)"}</option>`).join("")}</select></dd></dl>
     ${a.cid && !ok ? `<p class="err">La fiche contractuelle de ce consultant n'est pas remplie : complétez-la dans <a href="${pathOf("contrats")}" data-go="contrats">Contrats</a>.</p>` : ""}
     ${ok ? `<p class="small muted">Le document reprend la fiche contractuelle${a.type === "contrat" ? " : type, poste, dates, régime, mode de paiement (mensuel ou par livrable), préavis, clauses, et le règlement intérieur en annexe" : ""}. Pour modifier ces données, passez par <a href="${pathOf("contrats")}" data-go="contrats">Contrats</a>.</p>` : ""}
     <div class="row"><button type="button" class="btn" id="aGenK" ${ok ? "" : "disabled"}>Produire le document</button><span class="small" id="aMsg"></span></div></div>`;
    return h + orgForm() + `<div id="docOut"></div>`;
  }
  h += `<div class="panel"><dl class="diag">
   <dt>Document</dt><dd><select id="aType">${ATYPES.map(([v, l]) => `<option value="${v}" ${a.type === v ? "selected" : ""}>${l}</option>`).join("")}</select></dd>
   <dt>Reprendre un consultant</dt><dd><select id="aCid"><option value="">saisie libre (stagiaire, ancien collaborateur)</option>${S.team.map((t) => `<option value="${esc(t.id)}" ${a.cid === t.id ? "selected" : ""}>${esc(t.id)} · ${esc(t.nom)}</option>`).join("")}</select> <span class="small muted">remplit les champs à partir de l'équipe et du contrat</span></dd>
   <dt>Civilité</dt><dd><select id="aCiv">${["M.", "Mme"].map((x) => `<option ${a.civ === x ? "selected" : ""}>${x}</option>`).join("")}</select></dd>
   <dt>Nom complet</dt><dd>${f("aNom", a.nom, "text", 'style="width:100%"')}</dd>
   <dt>Fonction ou intitulé</dt><dd>${f("aFonc", a.fonction, "text", 'style="width:100%" placeholder="ex. Stagiaire – Chargé d\'appui projets"')}</dd>
   <dt>Département ou bureau</dt><dd>${f("aDept", a.dept, "text", 'style="width:100%" placeholder="ex. Gestion de projets"')}</dd>
   <dt>Du</dt><dd>${f("aStart", a.start, "date")} au ${f("aEnd", a.end, "date")} <span class="small muted">${a.type === "travail" ? "fin facultative" : ""}</span></dd>
   <dt>Durée (stage)</dt><dd>${f("aDur", a.duree, "text", 'placeholder="calculée si vide"')}</dd>
   ${a.type === "travail" ? `<dt>Type de contrat</dt><dd>${f("aCtr", a.contrat, "text", 'style="width:100%"')}</dd>` : ""}
   ${a.type === "formation" ? `<dt>Parcours</dt><dd>${f("aPar", a.parcours, "text")}</dd><dt>Bilan</dt><dd><textarea id="aBil">${esc(a.bilan || "")}</textarea><div class="small muted">calculé à partir du suivi de formation, modifiable</div></dd>` : ""}
   <dt>Appréciation</dt><dd><textarea id="aApp" placeholder="Facultatif. Phrase complète, par exemple : Durant cette période, M. X a fait preuve de…">${esc(a.appreciation || "")}</textarea></dd>
   <dt>Date de délivrance</dt><dd>${f("aDate", S.attDate || todayIso(), "date")}</dd>
   <dt>Signature et cachet</dt><dd>${peut("signer") ? `<label class="row" style="gap:6px"><input type="checkbox" id="aSig" ${a.signe ? "checked" : ""}> apposer la signature et le cachet de la ${esc(org().qualite)}</label>` : `<span class="small">Réservés à la Gérante : le document est préparé et numéroté sans signature, elle le signe à la main ou depuis son compte.</span>`}<div class="small muted">La signature n'apparaît qu'une fois le document numéroté et inscrit au registre.</div></dd></dl>
   <div class="row"><button type="button" class="btn" id="aGen">Produire le document</button><span class="small" id="aMsg"></span></div></div>`;
  h += orgForm();
  return h + `<div id="docOut"></div>`;
}
function readAtt() {
  const g = (id) => {
    const x = $("#" + id);
    return x ? x.value.trim() : undefined;
  };
  const a = {
    ...S.att,
    type: g("aType"),
    cid: g("aCid"),
    civ: g("aCiv"),
    nom: g("aNom"),
    fonction: g("aFonc"),
    dept: g("aDept"),
    start: g("aStart"),
    end: g("aEnd"),
    duree: g("aDur"),
    appreciation: g("aApp"),
  };
  a.signe = !!($("#aSig") && $("#aSig").checked);
  if ($("#aCtr")) a.contrat = g("aCtr");
  if ($("#aPar")) a.parcours = g("aPar");
  if ($("#aBil")) a.bilan = g("aBil");
  S.attDate = g("aDate") || todayIso();
  return a;
}
export function bindAtt() {
  const ty = $("#aType");
  if (!ty) return;
  const isK = (v) => KTYPES.some((x) => x[0] === v);
  ty.onchange = () => {
    const v = ty.value,
      cid = $("#aCid") ? $("#aCid").value : "";
    S.att = isK(v)
      ? { type: v, cid }
      : cid
        ? attDefaults(cid, v)
        : { ...(isK(S.att.type) ? { civ: "M." } : readAtt()), type: v };
    render();
  };
  $("#aCid").onchange = () => {
    const v = ty.value,
      cid = $("#aCid").value;
    S.att = isK(v) ? { type: v, cid } : cid ? attDefaults(cid, v) : { type: v, civ: $("#aCiv").value };
    render();
  };
  const gk = $("#aGenK");
  if (gk) gk.onclick = () => showDoc(S.att.type, S.att.cid);
  const gg = $("#aGen");
  if (gg)
    gg.onclick = () => {
      const a = readAtt(),
        m = $("#aMsg");
      S.att = a;
      if (!a.nom) {
        m.className = "err";
        m.textContent = "Indiquez le nom.";
        return;
      }
      if (!a.start || (a.type !== "travail" && !a.end)) {
        m.className = "err";
        m.textContent = "Indiquez les dates.";
        return;
      }
      if (a.end && a.end < a.start) {
        m.className = "err";
        m.textContent = "La fin précède le début.";
        return;
      }
      m.className = "small";
      m.textContent = "";
      produce(
        {
          type: a.type,
          cid: a.cid || "",
          civ: a.civ,
          nom: a.nom,
          date: S.attDate,
          signe: a.signe,
          objet: a.cid ? "" : "Saisie libre",
        },
        () => genAttest(a),
      );
    };
  const os = $("#oSave");
  if (os) os.onclick = saveOrg;
}
