/**
 * Comptabilité · aides communes aux rubriques
 * Champs de formulaire, lecture d'une saisie, enregistrement avec message,
 * téléchargement, noms. Chaque bouton porte data-cx="action|valeur" ; les
 * rubriques déclarent leurs actions avec actions({ … }).
 */
import { $ } from "../../core/dom.js";
import { messageErreur } from "../../core/errors.js";
import { esc, fcfa, fr, todayIso } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { peut } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { use } from "../../core/store.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { tile } from "../../ui/indicator-card.js";
import { csv } from "./calculs.js";
import { memeProjet } from "./budget.js";
import { bailleursDuProjet, projetsDe } from "./regles-achats.js";
import { categories, planDe } from "./plan-comptes.js";

/** Montant sans l'unité, pour les tableaux et les champs. */
export const nu = (n) => fcfa(n).replace(/\s*FCFA$/, "");

/** Carte d'indicateur : l'unité en petit après un montant, un texte en corps réduit. */
export const tuile = (k, v, f, h) => {
  const t = tile(k, String(v).replace(/\s*FCFA$/, " <small>FCFA</small>"), f, h);
  return /^\D*$/.test(v) || String(v).length > 22 ? t.replace('class="v"', 'class="v texte"') : t;
};

/* ---------- Page ---------- */
/** En-tête d'une rubrique, avec le message du dernier enregistrement ; refus si la personne n'a pas accès. */
export function page(titre, sous, corps) {
  if (!S.live || !peut("compta")) return rhOnly(titre);
  const f = S.cxFlash && Date.now() - S.cxFlash.at < 8000 ? S.cxFlash.texte : "";
  return head(titre, sous) + (f ? `<div class="banner info" role="status">${esc(f)}</div>` : "") + corps();
}
export const vide = (t) => `<div class="panel empty">${t}</div>`;
/** Ajoute à chaque cellule l'intitulé de sa colonne, lu quand la ligne devient une carte. */
const etiqueter = (T, ligne) => {
  let i = 0;
  return ligne.replace(/<td(?=[\s>])/g, () => {
    const t = i && T[i];
    i++;
    return t ? `<td data-label="${esc(t.replace(/^#/, ""))}"` : "<td";
  });
};
/**
 * Tableau : T donne les intitulés, « # » devant une colonne de nombres. Une dernière colonne sans
 * intitulé porte les boutons : sur téléphone, chaque ligne devient alors une carte (styles/cartes.css),
 * car des boutons fixés à droite cacheraient les montants.
 */
export const table = (T, lignes, pied = "") => {
  const cartes = T.length > 3 && !T[T.length - 1];
  return tableau(T, cartes ? lignes.map((l) => etiqueter(T, l)) : lignes, pied, cartes);
};
const tableau = (T, lignes, pied, cartes) =>
  `<div class="tw${cartes ? " cartes liste" : ""}"><table><thead><tr>${T.map((t) => (t[0] === "#" ? `<th class="num">${t.slice(1)}</th>` : `<th>${t}</th>`)).join("")}</tr></thead><tbody>${lignes.join("")}</tbody>${pied ? `<tfoot>${pied}</tfoot>` : ""}</table></div>`;
export const num = (n, vide0 = false) => `<td class="num nb">${vide0 && !n ? "" : nu(n)}</td>`;

/* ---------- Formulaires ---------- */
export const champ = (libelle, html, large = false) =>
  `<label${large ? ' class="large"' : ""}><span>${libelle}</span>${html}</label>`;
export const texte = (libelle, nom, v = "", { large, type = "text", plus = "" } = {}) =>
  champ(libelle, `<input type="${type}" name="${nom}" value="${esc(v)}" ${plus}>`, large);
/** Montant entier en FCFA : clavier numérique, espaces acceptées. */
export const argent = (libelle, nom, v = "", plus = "") =>
  champ(
    libelle,
    `<input name="${nom}" inputmode="numeric" autocomplete="off" data-type="argent" value="${v === "" || v == null ? "" : nu(v)}" ${plus}>`,
  );
export const date = (libelle, nom, v = todayIso()) => texte(libelle, nom, v, { type: "date" });
/** options : [valeur, libellé] ou simple texte. */
export const choix = (libelle, nom, options, v = "", plus = "") =>
  champ(libelle, `<select name="${nom}" ${plus}>${optionsDe(options, v)}</select>`);
export const optionsDe = (L, v) =>
  L.map((o) => (Array.isArray(o) ? o : [o, o]))
    .map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v ?? "") ? "selected" : ""}>${esc(l)}</option>`)
    .join("");
export const coche = (libelle, nom, v) =>
  `<label class="coche"><input type="checkbox" name="${nom}" ${v ? "checked" : ""}> <span>${libelle}</span></label>`;
export const bouton = (libelle, action, valeur = "", { ghost = false, titre = "" } = {}) =>
  `<button type="button" class="btn${ghost ? " ghost" : ""}" data-cx="${action}|${esc(valeur)}"${titre ? ` title="${esc(titre)}" aria-label="${esc(titre)}"` : ""}>${libelle}</button>`;
export const form = (id, champs, boutons) =>
  `<div class="panel" id="${id}"><div class="champs">${champs.join("")}</div><div class="row" style="margin-top:16px">${boutons}<span class="small" data-msg role="status"></span></div></div>`;

/** Groupe de cases à cocher, une par valeur de L ; cochees() relit la sélection. */
export const cases = (titre, nom, L, V) =>
  `<fieldset class="large cases"><legend>${titre}</legend>${L.map((x, i) => coche(esc(x), nom + i, (V || []).includes(x))).join("")}</fieldset>`;
export const cochees = (v, nom, L) => L.filter((_, i) => v[nom + i]);
/** Valeur mise en forme, ou un tiret si elle manque. */
export const ou = (x, f = (y) => y) => (x == null || x === "" ? "–" : f(x));

const nombreDe = (s) => {
  const t = String(s).replace(/[\s\u00a0\u202f]/g, "");
  return /^-?\d+$/.test(t) ? Number(t) : null;
};
/** Saisie d'un formulaire : { nom: valeur }. Un montant vide vaut null, un montant illisible arrête l'enregistrement. */
export function lire(racine) {
  const V = {};
  for (const e of (typeof racine === "string" ? $("#" + racine) : racine).querySelectorAll("[name]")) {
    if (e.type === "checkbox") V[e.name] = e.checked;
    else if (e.dataset.type === "argent") {
      V[e.name] = e.value.trim() ? nombreDe(e.value) : null;
      if (e.value.trim() && V[e.name] === null) {
        e.focus();
        throw { code: "regle", message: "Les montants sont des nombres entiers de FCFA, sans virgule." };
      }
    } else V[e.name] = e.value.trim();
  }
  return V;
}
export const exiger = (condition, message) => {
  if (!condition) throw { code: "regle", message };
};

/* ---------- Listes ---------- */
export const comptes = () => S.compta.cfg.comptes || [];
export const optionsComptes = () => comptes().map((c) => [c.id, c.nom]);
export const nomCompte = (id) => (comptes().find((c) => c.id === id) || { nom: "?" }).nom;
export const libelleDe = (n) => planDe(S.compta.cfg)[n] || n;
export const optionsCategories = (sens, garder = () => true) => [
  ["", "Choisir"],
  ...categories(sens, S.compta.cfg)
    .filter(([n]) => garder(n))
    .map(([n, l]) => [n, `${l} (${n})`]),
];
export const parId = (L, id) => L.find((x) => x.id === id) || null;
/** Champ projet avec les projets déjà saisis en proposition. */
export function projet(v = "") {
  const C = S.compta,
    P = [
      ...new Set(
        [...C.ops, ...C.factures, ...C.achats, ...C.prestataires]
          .map((x) => x.projet)
          .concat(((C.cfg.regles || {}).bailleurs || []).flatMap(projetsDe))
          .filter(Boolean),
      ),
    ].sort();
  return champ(
    "Projet (facultatif)",
    `<input name="projet" list="cxProjets" value="${esc(v)}" autocomplete="off"><datalist id="cxProjets">${P.map((p) => `<option value="${esc(p)}">`).join("")}</datalist>`,
  );
}
/* ---------- Lignes du budget ---------- */
export const budgets = () => S.compta.cfg.budgets || [];
/** Choix de la ligne du budget, si un budget est enregistré. La valeur porte le projet et le code. */
export function champLigne(leProjet, code) {
  if (!budgets().length) return "";
  const b = budgets().find((x) => memeProjet(x.projet, leProjet));
  return choix(
    "Ligne du budget (facultatif)",
    "ligne",
    [
      ["", "À préciser"],
      ...budgets().flatMap((x) => x.lignes.map((l) => [`${x.projet}|${l.code}`, `${x.projet} · ${l.code} ${l.lib}`])),
    ],
    b && code ? `${b.projet}|${code}` : "",
  );
}
/** Garde le code seul (sans effet s'il l'est déjà) ; un projet laissé vide prend celui de la ligne, avec son bailleur. */
export function poserLigne(v) {
  const i = String(v.ligne || "").indexOf("|");
  if (i < 0) return v;
  const p = v.ligne.slice(0, i);
  exiger(!v.projet || memeProjet(v.projet, p), `La ligne choisie est celle du projet « ${p} ».`);
  v.projet = v.projet || p;
  v.ligne = v.ligne.slice(i + 1);
  const [b] = bailleursDuProjet(S.compta.cfg.regles, v.projet);
  if ("bailleur" in v && !v.bailleur && b) v.bailleur = b.id;
  return v;
}

/* ---------- Plusieurs lignes à la fois ---------- */
/** Case d'une ligne dans un lot ; le total du lot se met à jour (lierLots). */
export const caseLot = (lot, id, montant = 0, titre = "") =>
  `<label class="coche"><input type="checkbox" data-lot="${lot}" value="${esc(id)}" data-montant="${montant}"${titre ? ` aria-label="${esc(titre)}"` : ""}> <span>Vu</span></label>`;
/** Pied d'un lot : total des lignes cochées et bouton. */
export const piedLot = (lot, libelle, action, valeur = "") =>
  `<div class="row" style="margin-top:12px">${bouton(libelle, action, valeur)}<span class="small" data-lot-total="${lot}">Cochez les lignes vues.</span><span class="small" data-msg role="status"></span></div>`;
export const cochesLot = (lot) =>
  [...document.querySelectorAll(`#main [data-lot="${lot}"]:checked`)].map((e) => e.value);
export function lierLots() {
  document.querySelectorAll("#main [data-lot-total]").forEach((t) => {
    const lot = t.dataset.lotTotal,
      E = [...document.querySelectorAll(`#main [data-lot="${lot}"]`)],
      maj = () => {
        const C = E.filter((e) => e.checked),
          m = C.reduce((s, e) => s + Number(e.dataset.montant), 0);
        t.textContent = C.length ? `${C.length} sur ${E.length}${m ? `, ${fcfa(m)}` : ""}` : "Cochez les lignes vues.";
      };
    E.forEach((e) => e.addEventListener("change", maj));
  });
}
/** Traite une liste l'une après l'autre ; au premier refus, dit combien sont passées. */
export async function enSerie(L, faire, nom = (x) => x.nom) {
  let n = 0;
  for (const x of L) {
    try {
      await faire(x);
    } catch (e) {
      throw {
        code: "regle",
        message: `${n} sur ${L.length} faits. Arrêt sur ${nom(x)} : ${messageErreur(e, "enregistrement refusé.")}`,
      };
    }
    n++;
  }
  return n;
}

/** Nom d'une personne à partir de son compte. */
export function nomDe(uid) {
  if (!uid) return "–";
  const cid = ((S.annu || {})[uid] || {}).cid,
    t = cid && S.team.find((x) => x.id === cid),
    a = Object.values(S.acces || {}).find((x) => x.uid === uid);
  return (t && t.nom) || (a && a.nom) || (uid === S.uid ? "vous" : "une autre personne");
}
/** Lien vers une pièce classée ailleurs : adresse https, sinon texte. */
export const lien = (u) =>
  /^https:\/\//.test(u || "")
    ? `<a href="${esc(u)}" target="_blank" rel="noopener">Ouvrir</a>`
    : u
      ? esc(u)
      : '<span class="muted">–</span>';
export { esc, fcfa, fr, todayIso };

/* ---------- Actions ---------- */
const ACTIONS = {};
export const actions = (A) => Object.assign(ACTIONS, A);
/** Message conservé après le nouveau rendu de la page. */
export const flash = (t) => (S.cxFlash = { texte: t, at: Date.now() });
/** Enregistre, note l'action au journal si « trace » est donné, puis réaffiche la page. */
export async function ecrire(chemin, donnees, message, trace) {
  const { id, ...v } = donnees;
  if (chemin.includes("/")) await S.db.doc(chemin).set(v);
  else ({ id: donnees.id } = await S.db.collection(chemin).add(v));
  if (trace) logAct("compta", trace);
  if (message) flash(message);
  return donnees.id;
}
/** Change une partie des réglages comptables (compta/main). */
export const enregistrerReglages = (v, message, trace) =>
  ecrire("compta/main", { comptes: [], plan: [], ...S.compta.cfg, ...v }, message, trace);
export async function supprimer(chemin, message, trace) {
  await S.db.doc(chemin).delete();
  if (trace) logAct("compta", trace);
  flash(message);
}
export async function telecharger(filename, lignes) {
  const dl = await use("downloads");
  await dl.save({ filename, data: csv(lignes), type: "text/csv;charset=utf-8" });
}
/** Boutons data-plus : affichent la ligne masquée suivante du tableau de saisie. */
export function lierLignes(r) {
  r.querySelectorAll("[data-plus]").forEach(
    (b) =>
      (b.onclick = () => {
        const x = r.querySelector(`tr[data-rang="${b.dataset.plus}"][hidden]`);
        if (x) {
          x.hidden = false;
          x.querySelector("input:not([type=radio]), select").focus();
        }
        b.hidden = !r.querySelector(`tr[data-rang="${b.dataset.plus}"][hidden]`);
      }),
  );
}
/** Projet saisi : son bailleur est choisi d'office, dans tout formulaire qui a les deux champs. */
export function lierProjets() {
  document.querySelectorAll('#main input[name="projet"]').forEach((el) =>
    el.addEventListener("change", () => {
      const s = el.closest(".champs").querySelector('select[name="bailleur"]'),
        [b] = bailleursDuProjet(S.compta.cfg.regles, el.value);
      if (s && b) s.value = b.id;
    }),
  );
}
/** Laisse le magasin prévenir ses abonnés avant le nouveau rendu. */
const apres = () => new Promise((r) => setTimeout(r, 0));

export function brancher() {
  document.querySelectorAll("#main [data-cx]").forEach((el) => {
    const [nom, ...reste] = el.dataset.cx.split("|"),
      f = ACTIONS[nom];
    if (!f) return;
    const lancer = async (ev) => {
      if (ev) ev.preventDefault();
      S.cxFlash = null;
      document.querySelectorAll("#main > .banner[role=status]").forEach((x) => x.remove());
      const zone = el.closest(".panel, td, .toolbar, .row") || el.parentElement;
      let m = zone.querySelector("[data-msg]");
      if (!m) {
        m = document.createElement("span");
        m.className = "small";
        m.dataset.msg = "";
        m.setAttribute("role", "status");
        zone.append(m);
      }
      m.className = "small";
      m.textContent = "";
      if ("disabled" in el) el.disabled = true;
      try {
        const garder = await f(reste.join("|"), el);
        if (garder !== true) {
          await apres();
          S.dirty = false;
          if (document.activeElement) document.activeElement.blur();
          render();
        }
      } catch (e) {
        if (!e || !e.code) console.error(e);
        m.className = "err";
        m.textContent = messageErreur(e, "Enregistrement refusé : droits insuffisants.");
      }
      if (el.isConnected && "disabled" in el) el.disabled = false;
    };
    if (/^(SELECT|INPUT)$/.test(el.tagName)) el.onchange = lancer;
    else el.onclick = lancer;
  });
}
