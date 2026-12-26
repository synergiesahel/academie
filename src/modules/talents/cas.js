/**
 * Talents et contrats · banque de cas de problem solving
 * Les énoncés et les corrigés sont dans la base (collection cas), lus et
 * modifiés par la gérante, la direction et RH et support. Ne jamais les
 * écrire dans ce dépôt : il est public, un candidat pourrait les y lire.
 */
import { COMPS, GRADES } from "../../config/constants.js";
import { $ } from "../../core/dom.js";
import { dateDoc, esc, nowIso } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { myNom, peut } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { dire, emplacementPage, memeEssai, saisieEnCours, suivre } from "../../ui/retour.js";
import { docShell, titre } from "../documents/generation.js";
import { ecranTactile, imprimer } from "../documents/export.js";

const numero = (code) => Number(String(code).replace(/\D/g, "")) || 0;
/** Cas de la base, dans l'ordre des codes. */
export const listeCas = () => Object.values(S.cas).sort((a, b) => numero(a.code) - numero(b.code));
export const enService = (k) => k.statut !== "Retiré";

/* ---------- Texte d'un cas ---------- */
const cellules = (l) =>
  (l.includes("\t") ? l.split("\t") : l.replace(/^\s*\||\|\s*$/g, "").split("|")).map((x) => x.trim());
const estTableau = (L) => L.length > 1 && (L.every((l) => l.includes("\t")) || L.every((l) => l.includes("|")));
/**
 * Texte saisi, rendu en HTML. Une ligne vide sépare deux paragraphes. Un bloc dont chaque ligne contient une barre |
 * ou une tabulation (collage depuis un tableur) devient un tableau ; sa première ligne donne les intitulés.
 */
export function texteCas(t, classe = "") {
  return String(t || "")
    .replace(/\r/g, "")
    .split(/\n[ \u00a0]*\n+/)
    .map((b) => b.split("\n").filter((l) => l.trim()))
    .filter((L) => L.length)
    .map((L) => {
      if (!estTableau(L)) return `<p>${L.map((l) => esc(l.trim())).join("<br>")}</p>`;
      const [tete, ...corps] = L.map(cellules),
        cases = (r, b) => tete.map((_, i) => `<${b}>${esc(r[i] || "")}</${b}>`).join("");
      return `<div class="tw"><table${classe ? ` class="${classe}"` : ""}><thead><tr>${cases(tete, "th")}</tr></thead><tbody>${corps.map((r) => `<tr>${cases(r, "td")}</tr>`).join("")}</tbody></table></div>`;
    })
    .join("");
}

/** Menu du dossier candidat : les cas en service par grade, et celui du dossier même retiré ou illisible. */
export function optionsCas(choisi) {
  const L = listeCas().filter((k) => enService(k) || k.code === choisi),
    option = (k) =>
      `<option value="${esc(k.code)}" ${k.code === choisi ? "selected" : ""}>${esc(k.code)}${k.titre ? ` · ${esc(k.titre)}` : ""}</option>`,
    groupes = [...GRADES, ""].map((g) => {
      const G = L.filter((k) => (GRADES.includes(k.grade) ? k.grade : "") === g);
      return G.length ? `<optgroup label="${g || "Tous grades"}">${G.map(option).join("")}</optgroup>` : "";
    });
  return `<option value="">–</option>${choisi && !S.cas[choisi] ? option({ code: choisi }) : ""}${groupes.join("")}`;
}

/* ---------- Rubrique ---------- */
const NOTES = [4, 3, 2, 1];
const bloc = (t, texte) => (texte ? `<h4>${t}</h4>${texteCas(texte)}` : "");

function lecture(k) {
  const reperes = NOTES.filter((n) => (k.reperes || {})[n]);
  return `<div class="panel" id="casBox" style="scroll-margin-top:72px"><h3>${esc(k.code)} · ${esc(k.titre)}</h3>
  <p class="small muted">${[k.grade || "Tous grades", ...(k.comps || [])].map(esc).join(" · ")}</p>
  ${texteCas(k.enonce)}
  <details data-garder="cas-${esc(k.code)}"><summary>Corrigé, réservé à l'évaluateur</summary>${bloc("Attendus", k.corrige)}${bloc("À donner si le candidat le demande", k.infos)}${bloc("Objection à soulever", k.objection)}${
    reperes.length
      ? `<h4>Repères de notation</h4><div class="rubric">${reperes.map((n) => `<div class="r${n}"><b>${n}</b> ${esc(k.reperes[n])}</div>`).join("")}</div>`
      : ""
  }</details>
  <div class="row" style="margin-top:14px"><button type="button" class="btn" id="casModifier">Modifier</button><button type="button" class="btn ghost" id="casEnonce" title="Imprimer la page à remettre au candidat, sans le corrigé">Imprimer l'énoncé</button><button type="button" class="btn ghost" data-cas="">Fermer</button><span class="small" id="casMsg"></span></div>
  ${k.maj ? `<p class="small muted">Modifié le ${dateDoc(k.maj.slice(0, 10))}${k.par ? ` par ${esc(k.par)}` : ""}</p>` : ""}</div>`;
}

function formulaire(k) {
  const zone = (champ, lib, lignes, valeur = k[champ]) =>
    `<label class="large">${lib} <textarea data-kf="${champ}" rows="${lignes}">${esc(valeur || "")}</textarea></label>`;
  return `<div class="panel" id="casBox" style="scroll-margin-top:72px" data-base="${esc(k.maj || "")}"><h3>${k.code ? `Modifier ${esc(k.code)}` : "Nouveau cas"}</h3>
  <div class="champs"><label class="large">Titre <input data-kf="titre" value="${esc(k.titre || "")}"></label>
  <label>Grade visé <select data-kf="grade"><option value="">Tous grades</option>${GRADES.map((g) => `<option ${k.grade === g ? "selected" : ""}>${g}</option>`).join("")}</select></label>
  <label>Statut <select data-kf="statut">${["En service", "Retiré"].map((s) => `<option ${(k.statut || "En service") === s ? "selected" : ""}>${s}</option>`).join("")}</select></label></div>
  <fieldset class="cases" style="margin:14px 0"><legend>Compétences observées</legend>${COMPS.map((c) => `<label class="coche"><input type="checkbox" data-kc="${esc(c)}" ${(k.comps || []).includes(c) ? "checked" : ""}> ${esc(c)}</label>`).join("")}</fieldset>
  <div class="champs">${zone("enonce", "Énoncé et questions, remis au candidat", 14)}
  <p class="small muted large" style="margin:0">Une ligne vide sépare deux paragraphes. Un tableau se colle depuis un tableur, ou s'écrit avec une barre | entre les colonnes.</p>
  ${zone("corrige", "Corrigé : les attendus", 12)}${zone("infos", "À donner si le candidat le demande", 3)}${zone("objection", "Objection à soulever", 2)}${NOTES.map((n) => zone("n" + n, `Repère pour la note ${n}`, 2, (k.reperes || {})[n])).join("")}</div>
  <div class="row" style="margin-top:14px"><button type="button" class="btn" id="casSave">Enregistrer</button><button type="button" class="btn ghost" id="casAnnuler">Annuler</button><span class="small" id="casMsg"></span></div></div>`;
}

/** Banque de cas, dans la rubrique Recrutement. */
export function vBanque() {
  let h = `<h2 id="banqueCas">Banque de cas de problem solving</h2>`;
  if (!peut("cas"))
    return (
      h + `<div class="panel empty">Les cas et leurs corrigés sont réservés à la direction et à RH et support.</div>`
    );
  const L = listeCas();
  h += `${emplacementPage()}<div class="tw cartes"><table><thead><tr><th>Code</th><th>Cas</th><th>Grade visé</th><th>Compétences</th><th></th></tr></thead><tbody>${
    L.map(
      (k) =>
        `<tr data-ligne-cas="${esc(k.code)}"><td class="entier"><b>${esc(k.code)}</b>${enService(k) ? "" : ' <span class="small muted">retiré</span>'}</td><td class="entier">${esc(k.titre)}</td><td class="small" data-label="Grade visé">${esc(k.grade || "Tous grades")}</td><td class="small" data-label="Compétences">${esc((k.comps || []).join(", "))}</td><td class="entier"><button type="button" class="btn ghost" data-cas="${esc(k.code)}" aria-label="Ouvrir ${esc(k.code)}">Ouvrir</button></td></tr>`,
    ).join("") || `<tr><td colspan="5" class="muted entier">Aucun cas enregistré.</td></tr>`
  }</tbody></table></div>
  <div class="row" style="margin-top:10px"><button type="button" class="btn ghost" id="casNouveau">Nouveau cas</button></div>`;
  const k = S.cas[S.casSel];
  if (S.casEdit) h += formulaire(k || {});
  else if (k) h += lecture(k);
  return h;
}

/* ---------- Enregistrement ---------- */
function lireFormulaire() {
  const box = $("#casBox"),
    v = {};
  box.querySelectorAll("[data-kf]").forEach((e) => (v[e.dataset.kf] = e.value.trim()));
  const reperes = {};
  for (const n of NOTES) {
    if (v["n" + n]) reperes[n] = v["n" + n];
    delete v["n" + n];
  }
  return {
    ...v,
    reperes,
    comps: [...box.querySelectorAll("[data-kc]")].filter((e) => e.checked).map((e) => e.dataset.kc),
  };
}
const signe = (c) => ({ ...c, maj: nowIso(), par: myNom(), parUid: S.uid || "" });
/** Écrit un nouveau cas sous le premier code libre, même si deux personnes en ajoutent un au même moment. */
export async function creerCas(contenu) {
  for (let n = Math.max(0, ...listeCas().map((k) => numero(k.code))) + 1; ; n++) {
    const code = "PS" + n,
      ref = S.db.doc("cas/" + code);
    try {
      await ref.create({ ...contenu, code });
      return code;
    } catch (e) {
      if (!e || e.code !== "exists") throw e;
      /* Un premier essai resté sans réponse était bien enregistré : le cas n'est pas créé deux fois. */
      const d = (await ref.get()).data();
      if (d && d.maj === contenu.maj && d.parUid === contenu.parUid) return code;
    }
  }
}
/** Remplace un cas, sauf si une autre personne l'a changé depuis l'ouverture du formulaire (base : sa date d'alors). */
export async function modifierCas(code, base, contenu) {
  const ref = S.db.doc("cas/" + code),
    d = (await ref.get()).data() || {};
  if ((d.maj || "") !== base && d.maj !== contenu.maj)
    throw {
      code: "regle",
      message: "Une autre personne a modifié ce cas entre-temps. Copiez votre texte, puis rouvrez le cas.",
    };
  await ref.set({ ...d, ...contenu, code });
  return code;
}
function enregistrer() {
  const v = lireFormulaire(),
    code = S.cas[S.casSel] ? S.casSel : "",
    base = $("#casBox").dataset.base;
  if (!v.titre || !v.enonce) return dire("#casMsg", v.titre ? "Énoncé requis." : "Titre requis.");
  const contenu = memeEssai("#casMsg", [code, base, v], () => signe(v));
  let ecrit = code;
  return suivre(async () => (ecrit = await (code ? modifierCas(code, base, contenu) : creerCas(contenu))), {
    zone: "#casMsg",
    ligne: "#casBox",
    eclairer: code ? `[data-ligne-cas="${code}"]` : "",
    refus: "réservé à la direction et à RH et support",
    essai: "#casMsg",
    apres: () => {
      logAct("recrutement", `Cas ${ecrit} ${code ? "modifié" : "ajouté"} : ${v.titre}`);
      S.casEdit = false;
      S.casSel = ecrit;
      S.cas = { ...S.cas, [ecrit]: { ...S.cas[ecrit], ...contenu, code: ecrit } };
      if (!S.dirty) render();
    },
  });
}

/** Page à remettre au candidat : l'énoncé seul. */
export function pageEnonce(k) {
  const t = `Étude de cas ${k.code}`;
  S.docRef = "";
  return {
    title: t,
    html: docShell(
      t,
      `${titre(k.titre)}<p class="note">Cas fictif, chiffres inventés. Séance de 45 minutes.</p>${texteCas(k.enonce, "pt")}`,
    ),
  };
}
async function imprimerEnonce(k) {
  /* Sur téléphone, l'onglet s'ouvre pendant le clic (sinon le navigateur le bloque), puis reçoit le document. */
  const onglet = ecranTactile() ? window.open("", "_blank") : null;
  try {
    await imprimer(pageEnonce(k), onglet);
  } catch (e) {
    if (onglet) onglet.close();
    dire("#casMsg", "Impression impossible dans ce navigateur.");
  }
}

/* Changer de cas réaffiche la page : une saisie en cours ailleurs (dossier d'un candidat) serait perdue. */
function afficher(code, edition, sauf) {
  if (saisieEnCours(sauf)) return dire("[data-retour-page]", "Enregistrez d'abord votre saisie en cours.");
  S.casSel = code;
  S.casEdit = edition;
  S.dirty = false;
  render();
  const b = $("#casBox") || $("#banqueCas");
  if (b) b.scrollIntoView();
}
export function bindCas() {
  document.querySelectorAll("[data-cas]").forEach((b) => (b.onclick = () => afficher(b.dataset.cas, false)));
  const sur = (id, f) => {
    const b = $(id);
    if (b) b.onclick = f;
  };
  sur("#casNouveau", () => afficher("", true));
  sur("#casModifier", () => afficher(S.casSel, true));
  sur("#casAnnuler", () => afficher(S.casSel, false, $("#casBox")));
  sur("#casSave", enregistrer);
  sur("#casEnonce", () => imprimerEnonce(S.cas[S.casSel]));
}
