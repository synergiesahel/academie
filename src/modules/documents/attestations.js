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
import { showContrat } from "./contrat-ecran.js";
import { genAttest, genRecommandation, produce, showDoc } from "./generation.js";
import { metrics } from "../performance/service.js";
import { saveOrg } from "../talents/rh.js";
import { orgForm } from "../talents/service.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";

/* ---------- Attestations ---------- */
const KTYPES = [
  ["contrat", "Contrat"],
  ["avenant", "Avenant de renouvellement"],
  ["notification", "Lettre de fin de contrat"],
];
const ATYPES = [
  ["contrat", "Contrat"],
  ["entreprise", "Contrat de prestation (entreprise)"],
  ["avenant", "Avenant de renouvellement"],
  ["notification", "Lettre de fin de contrat"],
  ["stage", "Attestation de stage"],
  ["travail", "Attestation de travail"],
  ["certificat", "Certificat de travail"],
  ["formation", "Attestation de formation (Académie)"],
  ["recommandation", "Lettre de recommandation"],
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
    "Contrats, avenants, lettres, attestations, certificats et recommandations, au format officiel de Synergie Sahel. Chaque document produit est numéroté et inscrit au registre de la personne concernée.",
    `<a class="btn ghost" href="${pathOf("registre")}" data-go="registre">Registre</a>`,
  );
  if (a.type === "entreprise")
    return (
      h +
      `<div class="panel"><dl class="diag"><dt>Document</dt><dd><select id="aType">${ATYPES.map(([v, l]) => `<option value="${v}" ${a.type === v ? "selected" : ""}>${l}</option>`).join("")}</select></dd></dl><p class="small muted">Pour une entreprise ou un entreprenant déclaré. Une personne sans entreprise reçoit un contrat de consultant.</p><div class="row"><button type="button" class="btn" id="aGenE">Produire</button></div></div>` +
      orgForm() +
      `<div id="docOut"></div>`
    );
  if (KTYPES.some((x) => x[0] === a.type)) {
    const ok = a.cid && S.rh[a.cid];
    h += `<div class="panel"><dl class="diag"><dt>Document</dt><dd><select id="aType">${ATYPES.map(([v, l]) => `<option value="${v}" ${a.type === v ? "selected" : ""}>${l}</option>`).join("")}</select></dd>
     <dt>Consultant</dt><dd><select id="aCid"><option value="">choisir</option>${S.team.map((t) => `<option value="${esc(t.id)}" ${a.cid === t.id ? "selected" : ""}>${esc(t.id)} · ${esc(t.nom)}${S.rh[t.id] ? "" : " (fiche contractuelle manquante)"}</option>`).join("")}</select></dd></dl>
     ${a.cid && !ok ? `<p class="err">La fiche contractuelle de ce consultant n'est pas remplie : complétez-la dans <a href="${pathOf("contrats")}" data-go="contrats">Contrats</a>.</p>` : ""}
     ${ok ? `<p class="small muted">Le document reprend la fiche contractuelle${a.type === "contrat" ? " et demande ce qui lui manque" : ""}. Pour modifier ces données, passez par <a href="${pathOf("contrats")}" data-go="contrats">Contrats</a>.</p>` : ""}
     <div class="row"><button type="button" class="btn" id="aGenK" ${ok ? "" : "disabled"}>Produire</button><span class="small" id="aMsg"></span></div></div>`;
    return h + orgForm() + `<div id="docOut"></div>`;
  }
  const reco = a.type === "recommandation";
  h += `<div class="panel"><dl class="diag">
   <dt>Document</dt><dd><select id="aType">${ATYPES.map(([v, l]) => `<option value="${v}" ${a.type === v ? "selected" : ""}>${l}</option>`).join("")}</select></dd>
   <dt>Reprendre un consultant</dt><dd><select id="aCid"><option value="">saisie libre (stagiaire, partenaire, ancien collaborateur)</option>${S.team.map((t) => `<option value="${esc(t.id)}" ${a.cid === t.id ? "selected" : ""}>${esc(t.id)} · ${esc(t.nom)}</option>`).join("")}</select> <span class="small muted">remplit les champs à partir de l'équipe et du contrat</span></dd>
   <dt>Civilité</dt><dd><select id="aCiv">${["M.", "Mme"].map((x) => `<option ${a.civ === x ? "selected" : ""}>${x}</option>`).join("")}</select></dd>
   <dt>Nom complet</dt><dd>${f("aNom", a.nom, "text", 'style="width:100%"')}</dd>
   <dt>Fonction ou intitulé</dt><dd>${f("aFonc", a.fonction, "text", 'style="width:100%" placeholder="ex. Chargé d\'appui projets"')}</dd>
   ${reco ? `<dt>Dans le cadre</dt><dd>${f("aCadre", a.cadre, "text", 'style="width:100%" placeholder="ex. du projet Hub Jeune"')}</dd>` : `<dt>Département ou bureau</dt><dd>${f("aDept", a.dept, "text", 'style="width:100%" placeholder="ex. Gestion de projets"')}</dd>`}
   <dt>Du</dt><dd>${f("aStart", a.start, "date")} au ${f("aEnd", a.end, "date")} <span class="small muted">${a.type === "travail" || reco ? "fin facultative" : ""}</span></dd>
   ${reco ? "" : `<dt>Durée (stage)</dt><dd>${f("aDur", a.duree, "text", 'placeholder="calculée si vide"')}</dd>`}
   ${a.type === "travail" ? `<dt>Type de contrat</dt><dd>${f("aCtr", a.contrat, "text", 'style="width:100%"')}</dd>` : ""}
   ${a.type === "formation" ? `<dt>Parcours</dt><dd>${f("aPar", a.parcours, "text")}</dd><dt>Bilan</dt><dd><textarea id="aBil">${esc(a.bilan || "")}</textarea><div class="small muted">calculé à partir du suivi de formation, modifiable</div></dd>` : ""}
   ${reco ? `<dt>Motif</dt><dd>${f("aMotif", a.motif, "text", 'style="width:100%" placeholder="Recommandé pour… ex. le poste de chargé de programme"')}</dd><dt>Destinataire</dt><dd><textarea id="aDest" rows="2" placeholder="Facultatif. Nom, fonction, organisation">${esc(a.destinataire || "")}</textarea></dd><dt>Formule d'appel</dt><dd>${f("aAppel", a.appel, "text", 'style="width:100%" placeholder="Madame, Monsieur"')}</dd>` : ""}
   <dt>Appréciation</dt><dd><textarea id="aApp" ${reco ? 'rows="6"' : ""} placeholder="${reco ? "Obligatoire. Les faits que vous avez constatés vous-même et la manière de travailler de la personne. Une ligne par paragraphe." : "Facultatif. Phrase complète, par exemple : Durant cette période, M. X a fait preuve de…"}">${esc(a.appreciation || "")}</textarea></dd>
   <dt>Date de délivrance</dt><dd>${f("aDate", S.attDate || todayIso(), "date")}</dd>
   <dt>Signature</dt><dd><span class="small">Une fois numéroté, le document attend la validation de la gérante, ou de la personne à qui elle a délégué sa signature. La signature n'apparaît qu'après cette validation, et le document ne se télécharge qu'ensuite.</span></dd></dl>
   <div class="row"><button type="button" class="btn" id="aGen">Produire</button><span class="small" id="aMsg"></span></div></div>`;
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
  for (const [k, id] of [
    ["cadre", "aCadre"],
    ["motif", "aMotif"],
    ["destinataire", "aDest"],
    ["appel", "aAppel"],
  ])
    if ($("#" + id)) a[k] = g(id);
  if ($("#aCtr")) a.contrat = g("aCtr");
  if ($("#aPar")) a.parcours = g("aPar");
  if ($("#aBil")) a.bilan = g("aBil");
  S.attDate = g("aDate") || todayIso();
  return a;
}
export function bindAtt() {
  const ty = $("#aType");
  if (!ty) return;
  const ge = $("#aGenE");
  if (ge) ge.onclick = () => showContrat("contrat", "entreprise");
  const isK = (v) => KTYPES.some((x) => x[0] === v);
  ty.onchange = () => {
    const v = ty.value,
      cid = $("#aCid") ? $("#aCid").value : "";
    S.att =
      v === "entreprise"
        ? { type: v }
        : isK(v)
          ? { type: v, cid }
          : cid
            ? attDefaults(cid, v)
            : { ...(isK(S.att.type) || S.att.type === "entreprise" ? { civ: "M." } : readAtt()), type: v };
    render();
  };
  if ($("#aCid"))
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
      if (!a.start || (!["travail", "recommandation"].includes(a.type) && !a.end)) {
        m.className = "err";
        m.textContent = "Indiquez les dates.";
        return;
      }
      if (a.end && a.end < a.start) {
        m.className = "err";
        m.textContent = "La fin précède le début.";
        return;
      }
      if (a.type === "recommandation" && !a.appreciation) {
        m.className = "err";
        m.textContent = "Écrivez l'appréciation : les faits que vous avez constatés.";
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
          objet: (a.type === "recommandation" && a.motif) || (a.cid ? "" : "Saisie libre"),
        },
        () => (a.type === "recommandation" ? genRecommandation(a) : genAttest(a)),
      );
    };
  const os = $("#oSave");
  if (os) os.onclick = saveOrg;
}
