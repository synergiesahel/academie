/**
 * Administration · rôles de l'équipe
 * Une ligne par personne : le rôle se coche (un seul), les sections en plus
 * aussi. Rien n'est enregistré avant « Enregistrer », qui rappelle chaque
 * changement. Personne ne change sa propre ligne quand une autre personne gère
 * les accès : la base le refuse aussi.
 */
import { ROLES, SECTIONS_DELEG } from "../../config/roles.js";
import { $ } from "../../core/dom.js";
import { esc, fr, nowIso, pluriel } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { temporaireDe } from "../../core/role-du-jour.js";
import { S } from "../../core/state.js";
import { dire, suivre } from "../../ui/retour.js";

const LIB = Object.fromEntries(SECTIONS_DELEG);
const GERANTE = ROLES[0][0];
const ROLES_NOMS = ROLES.map((r) => r[0]);
const gere = (a) => a.actif !== false && a.uid && (a.role === GERANTE || (a.sections || []).includes("acces"));
/** La personne connectée peut-elle changer cette fiche ? Pas la sienne, si quelqu'un d'autre gère les accès. */
export const modifiable = (a) =>
  a.uid !== S.uid || !Object.values(S.acces).some((x) => x.id !== a.id && x.uid !== S.uid && gere(x));
export const libelleSections = (L) => (L || []).map((k) => LIB[k] || k).join(", ");
/** « RH et support + Comptabilité » */
export const libelleDroits = (role, sections) =>
  [role, libelleSections(sections)].filter(Boolean).join(" + ") || "aucun rôle";

const personnes = () =>
  Object.entries(S.acces)
    .map(([id, a]) => ({ ...a, id }))
    .filter((a) => a.actif !== false)
    .sort((a, b) => String(a.nom || a.email).localeCompare(String(b.nom || b.email), "fr"));

export function rolesEquipe() {
  const P = personnes();
  if (!P.length) return `<div class="panel empty">Aucune personne inscrite.</div>`;
  const ligne = (a) => {
    const nom = esc(a.nom || a.email),
      fixe = modifiable(a) ? "" : "disabled",
      t = temporaireDe(a),
      coche = (type, k, oui, lab) =>
        `<td class="case"><label><input type="${type}" ${type === "radio" ? `name="role-${esc(a.id)}" data-role` : "data-section"} value="${esc(k)}" ${oui ? "checked" : ""} ${fixe} aria-label="${nom} : ${esc(lab)}"></label></td>`;
    return `<tr data-rolede="${esc(a.id)}"><th scope="row">${nom}${fixe ? `<small>Votre accès : une autre personne le change</small>` : ""}${t ? `<small>${esc(libelleDroits(t.role, t.sections))} du ${fr(t.debut)} au ${fr(t.fin)}</small>` : ""}</th>${ROLES_NOMS.map((r) => coche("radio", r, a.role === r, r)).join("")}${SECTIONS_DELEG.map(([k, l]) => coche("checkbox", k, (a.sections || []).includes(k), l)).join("")}</tr>`;
  };
  return `<div class="panel" id="rolesEquipe"><p style="margin-top:0">Cochez le rôle de chaque personne, puis les sections à ouvrir en plus. « Accès et rôles » permet de gérer cette page.</p>
  <div class="tw grille-roles" tabindex="0" role="region" aria-label="Rôles de l'équipe"><table><thead><tr><td rowspan="2"></td><th colspan="${ROLES_NOMS.length}" scope="colgroup">Rôle, un seul par personne</th><th colspan="${SECTIONS_DELEG.length}" scope="colgroup">Sections en plus</th></tr><tr>${[...ROLES_NOMS, ...SECTIONS_DELEG.map((s) => s[1])].map((l) => `<th scope="col">${esc(l)}</th>`).join("")}</tr></thead><tbody>${P.map(ligne).join("")}</tbody></table></div>
  <div class="recap-roles" aria-live="polite"></div>
  <div class="row" style="margin-top:14px"><button type="button" class="btn" id="rolesOk" disabled>Enregistrer</button><span class="small" id="rolesMsg"></span></div></div>`;
}

/** Lignes dont les cases ne disent plus la même chose que la fiche. */
function changements() {
  const L = [];
  document.querySelectorAll("[data-rolede]").forEach((tr) => {
    const a = S.acces[tr.dataset.rolede];
    if (!a) return;
    const r = tr.querySelector("[data-role]:checked"),
      role = r ? r.value : a.role,
      sections = [...tr.querySelectorAll("[data-section]:checked")].map((i) => i.value),
      avant = a.sections || [];
    if (role !== a.role || sections.length !== avant.length || sections.some((k) => !avant.includes(k)))
      L.push({ id: tr.dataset.rolede, a, role, sections });
  });
  return L;
}

export function lierRolesEquipe() {
  const boite = $("#rolesEquipe"),
    bouton = $("#rolesOk");
  if (!boite || !bouton) return;
  const recap = () => {
    const L = changements();
    bouton.disabled = !L.length;
    bouton.textContent = L.length ? `Enregistrer ${pluriel(L.length, "changement")}` : "Enregistrer";
    boite.querySelector(".recap-roles").innerHTML = L.length
      ? `<ul>${L.map((x) => `<li><b>${esc(x.a.nom || x.a.email)}</b> : ${esc(libelleDroits(x.a.role, x.a.sections))} → ${esc(libelleDroits(x.role, x.sections))}</li>`).join("")}</ul>${L.some((x) => x.role === GERANTE && x.a.role !== GERANTE) ? `<p class="small"><b>Gérante</b> donne tous les droits, dont signer les documents et les paiements et lire la paie.</p>` : ""}`
      : "";
  };
  boite.onchange = recap;
  bouton.onclick = () => {
    const L = changements();
    if (!L.length) return dire("#rolesMsg", "Aucun changement.");
    return suivre(
      async () => {
        /* Un nouvel essai ne reprend que ce qui n'est pas passé. */
        const ratees = [];
        for (const x of changements())
          try {
            const fiche = { ...x.a, role: x.role, sections: x.sections, updatedAt: nowIso() };
            await S.db.doc("acces/" + x.id).set(fiche);
            S.acces[x.id] = fiche;
            logAct("acces", `Rôle ${x.a.nom || x.a.email} : ${libelleDroits(x.role, x.sections)}`, x.a.cid);
          } catch (e) {
            ratees.push({ x, e });
          }
        if (!ratees.length) return;
        if (L.length === 1) throw ratees[0].e;
        throw {
          code: "partiel",
          message: `Non enregistré : ${ratees.map(({ x, e }) => `${x.a.nom || x.a.email}${e && e.code === "regle" ? ` (${e.message})` : ""}`).join(", ")}.`,
        };
      },
      {
        zone: "#rolesMsg",
        ligne: "#rolesEquipe",
        eclairer: "",
        fait: (h) => `${pluriel(L.length, "changement enregistré", "changements enregistrés")} à ${h}`,
        refus: "vous ne gérez pas les accès",
      },
    );
  };
}
