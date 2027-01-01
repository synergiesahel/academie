/**
 * Administration · accès et rôles
 * Rôles de l'équipe à cocher (roles-equipe.js), demandes de rôle temporaire
 * (role-temporaire.js), annuaire avec un panneau latéral de modification,
 * demandes de connexion, signature, sauvegarde (export). Les gestes sont
 * réservés à la gérante et aux personnes qui ont la section Accès et rôles.
 * Écrit dans acces et journal ; la base recalcule l'annuaire.
 */
import { pathOf } from "../../config/navigation.js";
import { ROLES, ROLE_LVL, SECTIONS_DELEG } from "../../config/roles.js";
import { $ } from "../../core/dom.js";
import { esc, fr, nowIso, slug, todayIso } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { render } from "../../core/router.js";
import { SIGIMG } from "../../core/signature.js";
import { peut } from "../../core/permissions.js";
import { demandesRoleADecider, temporaireDe } from "../../core/role-du-jour.js";
import { S } from "../../core/state.js";
import { use } from "../../core/store.js";
import { tile } from "../../ui/indicator-card.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { messageErreur } from "../../core/errors.js";
import { ouvrirReinitialisation } from "../../auth/mots-de-passe.js";
import { emplacementPage } from "../../ui/retour.js";
import { demandesDeRole } from "./role-temporaire.js";
import { libelleDroits, modifiable, rolesEquipe } from "./roles-equipe.js";

const SECTION_LIB = Object.fromEntries(SECTIONS_DELEG);
const badge = (t) => `<span class="pill">${esc(t)}</span>`;
function consultantDe(a) {
  const t = a.cid && S.team.find((x) => x.id === a.cid);
  return t
    ? `<span class="tag">${esc(t.id)}</span> ${esc(t.nom)}`
    : a.cid
      ? `<span class="tag">${esc(a.cid)}</span>`
      : "hors équipe";
}
function statutDe(a) {
  return a.actif === false
    ? '<span class="pill Rouge">désactivé</span>'
    : a.uid
      ? '<span class="pill Vert">actif</span>'
      : '<span class="pill Orange">en attente</span>';
}
const temporaire = (a) => {
  const t = temporaireDe(a);
  return t
    ? `<br><span class="small muted">${esc(libelleDroits(t.role, t.sections))} du ${fr(t.debut)} au ${fr(t.fin)}</span>`
    : "";
};
/** Panneau latéral de modification d'une fiche d'accès : les listes ne sont construites qu'une fois. */
function panneau(a) {
  return `<aside class="panneau-lateral" id="accPanel" data-accpanel="${esc(a.id)}" role="dialog" aria-modal="false" aria-labelledby="accPanTitre" tabindex="-1">
  <div class="row" style="justify-content:space-between;align-items:flex-start"><div><h2 id="accPanTitre" style="margin:0">${esc(a.nom || a.email)}</h2><p class="small muted" style="margin:4px 0 0">${esc(a.email)}</p></div><button type="button" class="btn ghost" data-accclose>Fermer</button></div>
  <label class="lbl" for="accCid">Consultant</label>
  <select id="accCid"><option value="">hors équipe</option>${S.team.map((t) => `<option value="${esc(t.id)}" ${a.cid === t.id ? "selected" : ""}>${esc(t.id)} · ${esc(t.nom)}</option>`).join("")}</select>
  <label class="lbl" for="accRole">Rôle</label>
  <select id="accRole">${ROLES.map((r) => `<option ${a.role === r[0] ? "selected" : ""}>${r[0]}</option>`).join("")}</select>
  <fieldset class="panneau-sections"><legend class="lbl">Sections supplémentaires</legend>${SECTIONS_DELEG.map(([k, l]) => `<label class="small"><input type="checkbox" data-acs="${k}" ${(a.sections || []).includes(k) ? "checked" : ""}> ${l}</label>`).join("")}</fieldset>
  <div class="row" style="margin-top:14px"><button type="button" class="btn" data-accsave>Enregistrer</button><button type="button" class="btn ghost" data-acctog>${a.actif === false ? "Réactiver l'accès" : "Désactiver l'accès"}</button></div>
  <p class="small" data-accmsg role="status"></p>
</aside>`;
}
export function vAcces() {
  if (!(S.live && peut("acces.lire"))) return rhOnly("Accès et rôles");
  const A = Object.values(S.acces).sort((a, b) => String(a.email).localeCompare(String(b.email)));
  const D = Object.values(S.demandes)
    .filter((d) => !(S.annu[d.uid] && S.annu[d.uid].actif !== false))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const byMail = (e) => A.find((a) => a.email && e && a.email.toLowerCase() === String(e).toLowerCase());
  const last = (a) => {
    const d = a.uid && S.sv[a.uid];
    return d && d.vu ? fr(d.vu) : "";
  };
  const own = peut("acces.gerer"),
    R = own ? demandesRoleADecider() : [];
  if (!own || !S.acces[S.accEdit]) S.accEdit = null;
  let h = head(
    "Accès et rôles",
    "Personnes autorisées à utiliser l'Académie et rôle de chacune. Le rôle fixe les pages visibles et ce que la personne peut modifier.",
  );
  h += emplacementPage();
  if (!own)
    h += `<div class="banner">Lecture seule : la gérante et les personnes qui ont la section « Accès et rôles » inscrivent une personne, changent un rôle ou désactivent un accès.</div>`;

  h += `<div class="tiles">${tile("Personnes inscrites", String(A.length), "", "dans l'annuaire")}${tile("Accès actifs", String(A.filter((a) => a.uid && a.actif !== false).length), "", "compte relié")}${tile("En attente de première connexion", String(A.filter((a) => !a.uid && a.actif !== false).length), "", "inscrits, jamais venus")}${tile("Demandes à traiter", String(D.length), "", D.length ? `${D.length > 1 ? "connexions" : "connexion"} à relier à une inscription` : "aucune connexion en attente de rattachement")}</div>`;
  if (own)
    h += `<h2>Rôles de l'équipe</h2>${rolesEquipe()}<h2>Demandes de rôle${R.length ? ` (${R.length})` : ""}</h2>${demandesDeRole()}`;
  h += `<h2>Annuaire</h2><div class="tw"><table><thead><tr><th>Courriel</th><th>Nom</th><th>Consultant</th><th>Rôle</th><th>Sections supplémentaires</th><th>Statut</th><th>Dernière visite</th>${own ? "<th></th>" : ""}</tr></thead><tbody>${
    A.map(
      (
        a,
      ) => `<tr data-accrow="${esc(a.id)}" ${S.accEdit === a.id ? 'aria-current="true"' : ""}><td class="small">${esc(a.email)}</td><td>${esc(a.nom || "")}</td>
    <td class="small">${consultantDe(a)}</td><td>${badge(a.role || "sans rôle")}${temporaire(a)}</td>
    <td>${(a.sections || []).length ? (a.sections || []).map((k) => badge(SECTION_LIB[k] || k)).join(" ") : '<span class="small muted">aucune</span>'}</td><td>${statutDe(a)}</td><td class="small">${last(a)}</td>
    ${own ? `<td><button type="button" class="btn ghost" data-accedit="${esc(a.id)}" aria-controls="accPanel" ${modifiable(a) ? "" : 'disabled title="Une autre personne qui gère les accès change le vôtre"'}>Modifier</button></td>` : ""}</tr>`,
    ).join("") || `<tr><td colspan="${own ? 8 : 7}" class="muted">Aucune personne inscrite.</td></tr>`
  }</tbody></table></div>`;
  if (own && S.accEdit) h += panneau(S.acces[S.accEdit]);
  if (own)
    h += `<div class="panel" style="margin-top:12px"><h3 style="margin-top:0">Inscrire une personne</h3><div class="champs"><label>Adresse <input id="acE" type="email" placeholder="adresse@synergiesahel.org"></label><label>Nom <input id="acN"></label><label>Consultant <select id="acC"><option value="">hors équipe</option>${S.team.map((t) => `<option value="${esc(t.id)}">${esc(t.id)} · ${esc(t.nom)}</option>`).join("")}</select></label><label>Rôle <select id="acR">${ROLES.map((r) => `<option>${r[0]}</option>`).join("")}</select></label></div><div class="row" style="margin-top:14px"><button type="button" class="btn" id="acAdd">Inscrire</button><span class="small" id="acMsg"></span></div>
    <p class="small muted" style="margin-bottom:0">Après l'inscription, donnez à la personne le mot de passe de première connexion, ou un mot de passe provisoire (onglet « Mots de passe »). À sa première connexion, elle choisit le sien et son compte est relié à son inscription.</p></div>`;
  h += `<h2>Mots de passe</h2><div class="panel"><p class="small" style="margin-top:0">Mot de passe oublié : donnez à la personne un mot de passe provisoire, qu'elle remplacera à sa connexion. Chacun change le sien avec le bouton « Mot de passe » du menu. Réservé à la gérante et aux personnes désignées par la direction.</p><button type="button" class="btn" id="accMdp">Réinitialiser</button></div>`;
  h += `<h2>Demandes de connexion</h2>${
    D.length
      ? `<div class="tw"><table><thead><tr><th>Nom du compte</th><th>Courriel transmis</th><th>Première visite</th><th>${own ? "Relier à" : "Inscription reconnue"}</th>${own ? "<th></th>" : ""}</tr></thead><tbody>${D.map(
          (d) => {
            const m = byMail(d.email);
            return `<tr data-dem="${esc(d.uid)}"><td>${esc(d.name || "nom non transmis")}</td><td class="small">${esc(d.email || "non transmis")}</td><td class="small">${fr((d.at || "").slice(0, 10))}</td>
    ${
      own
        ? `<td><select data-demto><option value="">choisir une inscription</option>${A.filter(
            (a) => !a.uid && a.actif !== false,
          )
            .map(
              (a) =>
                `<option value="${esc(a.id)}" ${m && m.id === a.id ? "selected" : ""}>${esc(a.email)} · ${esc(a.role)}</option>`,
            )
            .join(
              "",
            )}</select></td><td><button type="button" class="btn ${m ? "" : "ghost"}" data-demok ${m ? 'title="Adresse reconnue"' : ""}>${m ? "Activer" : "Relier"}</button> <span class="small" data-demmsg></span></td></tr>`
        : `<td class="small">${m ? `${esc(m.email)} · ${badge(m.role)}` : '<span class="muted">aucune inscription reconnue</span>'}</td></tr>`
    }`;
          },
        ).join("")}</tbody></table></div>`
      : `<div class="panel empty">Aucune demande en attente.</div>`
  }`;
  const grp = (lvl) => A.filter((a) => a.actif !== false && ROLE_LVL[a.role] === lvl).map((a) => a.email);
  h += `<h2>Adresses par niveau d'accès</h2><div class="panel"><p class="small" style="margin-top:0">Liste à jour des adresses, regroupées par niveau d'accès :</p>
    <dl class="diag"><dt>Éditeur</dt><dd class="small" style="user-select:all">${esc(grp("Éditeur").join(", ") || "aucun")}</dd><dt>Contributeur</dt><dd class="small" style="user-select:all">${esc(grp("Contributeur").join(", ") || "aucun")}</dd>
    <dt>À retirer du partage</dt><dd class="small" style="user-select:all">${esc(
      A.filter((a) => a.actif === false)
        .map((a) => a.email)
        .join(", ") || "aucun",
    )}</dd></dl>
    <p class="small muted" style="margin-bottom:0">Désactiver une personne coupe immédiatement la prise en compte de ses saisies dans le site ; retirez-la aussi du partage pour lui fermer la lecture.</p></div>`;
  h += `<h2>Ce que chaque rôle permet</h2><div class="tw"><table><thead><tr><th>Rôle</th><th>Niveau de partage</th><th>Ce que le rôle permet</th></tr></thead><tbody>${ROLES.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="small">${r[2]}</td></tr>`).join("")}</tbody></table></div>`;
  h += `<h2>Signature</h2><div class="panel small">${peut("signer") ? `${SIGIMG ? "L'image de votre signature est enregistrée dans l'espace protégé de la base." : "Aucune image de signature enregistrée."} L'import de l'image, la délégation de signature et la validation des documents sont dans la rubrique <a href="${pathOf("signature")}" data-go="signature">Signature</a>.` : "Les documents numérotés attendent la validation de la gérante, ou de la personne à qui elle a délégué sa signature."}</div>`;
  if (peut("signer"))
    h += `<h2>Sauvegarde</h2><div class="panel"><p class="small" style="margin-top:0">Télécharge toute la base dans un fichier. À faire chaque mois, et avant tout changement de compte propriétaire. Le fichier contient des salaires et des données de santé : rangez-le dans un dossier protégé.</p><div class="row"><button type="button" class="btn" id="expBtn" title="Télécharger toute la base">Exporter</button><span class="small" id="expMsg"></span></div></div>`;
  return h;
}
export function bindAcces() {
  const mb = $("#accMdp");
  if (mb) mb.onclick = () => ouvrirReinitialisation();
  const xb = $("#expBtn");
  if (xb) xb.onclick = () => exportBase(xb, $("#expMsg"));
  const add = $("#acAdd");
  if (!add) return;
  add.onclick = async () => {
    const e = $("#acE").value.trim(),
      m = $("#acMsg");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) {
      m.className = "err";
      m.textContent = "Adresse invalide.";
      return;
    }
    const id = slug(e);
    if (S.acces[id]) {
      m.className = "err";
      m.textContent = "Adresse déjà inscrite.";
      return;
    }
    const cid = $("#acC").value;
    if (cid && Object.values(S.acces).some((a) => a.cid === cid && a.actif !== false)) {
      m.className = "err";
      m.textContent = "Ce consultant a déjà un accès actif.";
      return;
    }
    try {
      await S.db.doc("acces/" + id).set({
        id,
        email: e.toLowerCase(),
        nom: $("#acN").value.trim(),
        cid,
        role: $("#acR").value,
        actif: true,
        uid: "",
        createdAt: nowIso(),
      });
      logAct("acces", `Inscription ${e} · ${$("#acR").value}`, cid);
      m.className = "saved";
      m.textContent = "Inscrit";
    } catch (x) {
      m.className = "err";
      m.textContent = messageErreur(x, "Réservé à la direction.");
    }
  };
  document.querySelectorAll("[data-accedit]").forEach(
    (b) =>
      (b.onclick = () => {
        S.accEdit = b.dataset.accedit;
        render();
        const p = $("#accPanel");
        if (p) p.focus();
      }),
  );
  const pan = $("#accPanel");
  if (pan) {
    const fermer = () => {
      const id = S.accEdit;
      S.accEdit = null;
      render();
      const b = document.querySelector(`[data-accedit="${CSS.escape(id)}"]`);
      if (b) b.focus();
    };
    pan.querySelector("[data-accclose]").onclick = fermer;
    pan.onkeydown = (e) => {
      if (e.key === "Escape") fermer();
    };
    const a = () => ({ ...S.acces[pan.dataset.accpanel] }),
      m = pan.querySelector("[data-accmsg]");
    pan.querySelector("[data-accsave]").onclick = async () => {
      const x = a();
      x.cid = $("#accCid").value;
      x.role = $("#accRole").value;
      x.sections = [...pan.querySelectorAll("[data-acs]:checked")].map((i) => i.dataset.acs);
      x.updatedAt = nowIso();
      if (x.cid && Object.values(S.acces).some((o) => o.id !== x.id && o.cid === x.cid && o.actif !== false)) {
        m.className = "err";
        m.textContent = "Consultant déjà relié à une autre adresse.";
        return;
      }
      try {
        await S.db.doc("acces/" + x.id).set(x);
        S.acces[x.id] = x;
        logAct("acces", `Rôle ${x.email} : ${x.role}${x.sections.length ? " + " + x.sections.join(", ") : ""}`, x.cid);
        m.className = "saved";
        m.textContent = "Enregistré";
      } catch (e) {
        m.className = "err";
        m.textContent = messageErreur(e, "Refusé");
      }
    };
    pan.querySelector("[data-acctog]").onclick = async () => {
      const x = a();
      x.actif = x.actif === false;
      x.updatedAt = nowIso();
      try {
        await S.db.doc("acces/" + x.id).set(x);
        S.acces[x.id] = x;
        logAct("acces", `${x.actif ? "Réactivation" : "Désactivation"} ${x.email}`, x.cid);
        render();
      } catch (e) {
        m.className = "err";
        m.textContent = messageErreur(e, "Refusé");
      }
    };
  }
  document.querySelectorAll("tr[data-dem]").forEach((tr) => {
    tr.querySelector("[data-demok]").onclick = async () => {
      const m = tr.querySelector("[data-demmsg]"),
        id = tr.querySelector("[data-demto]").value,
        uid = tr.dataset.dem;
      if (!id) {
        m.className = "err";
        m.textContent = "Choisissez l'inscription à relier.";
        return;
      }
      if (Object.values(S.acces).some((a) => a.uid === uid)) {
        m.className = "err";
        m.textContent = "Compte déjà relié.";
        return;
      }
      const x = { ...S.acces[id], uid, linkedAt: nowIso() };
      try {
        await S.db.doc("acces/" + id).set(x);
        S.acces[id] = x;
        logAct("acces", `Compte relié à ${x.email}`, x.cid);
        m.className = "saved";
        m.textContent = "Accès activé";
      } catch (e) {
        m.className = "err";
        m.textContent = messageErreur(e, "Refusé");
      }
    };
  });
}
const EXPORT_COLS = [
  "team",
  "settings",
  "progress",
  "presence",
  "leaves",
  "leavedecisions",
  "actions",
  "livraison",
  "rh",
  "recrut",
  "postes",
  "registre",
  "paie",
  "suivi",
  "notes",
  "perso",
  "avis",
  "annuaire",
  "acces",
  "demandes",
  "demandesroles",
  "journal",
  "validations",
  "evaluations",
  "unaun",
  "compta",
  "tresorerie",
  "factures",
  "previsions",
  "ecritures",
  "immobilisations",
  "achats",
  "pieces",
  "prestataires",
  "prestations",
];
async function exportBase(btn, msg) {
  btn.disabled = true;
  msg.className = "small";
  msg.textContent = "Lecture de la base…";
  try {
    const out = { exporte: nowIso(), version: "academie-v11", collections: {} };
    for (const c of EXPORT_COLS) {
      const s = await S.db.collection(c).get();
      out.collections[c] = {};
      s.docs.forEach((d) => (out.collections[c][d.id] = d.data()));
    }
    const dl = await use("downloads");
    if (!dl) throw { code: "unavailable" };
    await dl.save({ filename: `sauvegarde_academie_${todayIso()}.json`, data: JSON.stringify(out, null, 1) });
    await logAct("export", "Export complet de la base");
    msg.className = "saved";
    msg.textContent =
      "Sauvegarde enregistrée. Conservez-la dans un dossier protégé : elle contient des données confidentielles.";
  } catch (e) {
    msg.className = "err";
    msg.textContent = e && e.code === "declined" ? "Téléchargement annulé." : "Export impossible ici.";
  }
  btn.disabled = false;
}
