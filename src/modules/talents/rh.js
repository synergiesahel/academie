/**
 * Talents et contrats · enregistrements RH
 * Présence, congés, décisions, contrats, identité de l'employeur et fins de
 * contrat. Liaison partagée par les rubriques Présence, Congés, Contrats,
 * Fins de contrat et Documents.
 */
import { JOURS, ORGF } from "../../config/constants.js";
import { patchDoc, selfPatch } from "../../core/data.js";
import { $ } from "../../core/dom.js";
import { addDays, fr, monday, nowIso, todayIso, workDays } from "../../core/format.js";
import { logAct, logVal } from "../../core/journal.js";
import { canEditFor, meCid, myNom, myRole, peut, uidOf } from "../../core/permissions.js";
import { go, render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { showDoc } from "../documents/generation.js";
import { deciderConge } from "../quotidien/decision-conge.js";
import { leaveStatus, rhs } from "../quotidien/service.js";
import { messageErreur } from "../../core/errors.js";

/* ---------- Écritures RH ---------- */
/**
 * Reprend dans la page la semaine précédente d'une personne, sans l'enregistrer. Un jour de congé
 * approuvé n'a pas de liste à remplir : il n'est jamais remplacé. Un jour non déclaré la semaine
 * précédente garde sa valeur.
 */
function recopierSemaine(cid) {
  const tr = document.querySelector(`tr[data-pres="${CSS.escape(cid)}"]`),
    msg = document.querySelector(`[data-pmsg="${CSS.escape(cid)}"]`),
    avant = addDays(S.week, -7),
    jours = (S.presence[`${cid}_${avant}`] || {}).days || {};
  let n = 0;
  tr.querySelectorAll("[data-pd]").forEach((s) => {
    const v = jours[s.dataset.pd];
    if (!v || ![...s.options].some((o) => o.value === v)) return;
    s.value = v;
    n++;
  });
  if (n) S.dirty = true;
  msg.className = n ? "small" : "err";
  msg.textContent = n
    ? `Semaine du ${fr(avant)} reprise : vérifiez, puis enregistrez.`
    : `Rien n'est déclaré pour la semaine du ${fr(avant)}.`;
}
async function savePresence(cid) {
  const tr = document.querySelector(`tr[data-pres="${CSS.escape(cid)}"]`),
    msg = document.querySelector(`[data-pmsg="${CSS.escape(cid)}"]`);
  const days = {};
  tr.querySelectorAll("[data-pd]").forEach((s) => {
    if (s.value) days[s.dataset.pd] = s.value;
  });
  try {
    if (!canEditFor(cid)) throw 0;
    const u = uidOf(cid);
    if (!peut("equipe.ecrire")) {
      const full = {};
      JOURS.forEach((j) => (full[j] = days[j] || null));
      await selfPatch("suivi", { presence: { [S.week]: { days: full, at: nowIso() } } });
    } else if (u) {
      const full = {};
      JOURS.forEach((j) => (full[j] = days[j] || null));
      await patchDoc("suivi/" + u, { presence: { [S.week]: { days: full, at: nowIso() } } }, { uid: u, cid });
    } else await S.db.doc(`presence/${cid}_${S.week}`).set({ cid, week: S.week, days });
    msg.className = "saved";
    msg.textContent = "Enregistré";
  } catch (e) {
    msg.className = "err";
    msg.textContent = messageErreur(e, "Refusé");
  }
}
async function saveLeave() {
  const m = $("#lMsg"),
    from = $("#lF").value,
    to = $("#lTo").value || from,
    h = $("#lH").value;
  if (!from) {
    m.className = "err";
    m.textContent = "Indiquez la date de début.";
    return;
  }
  if (to < from) {
    m.className = "err";
    m.textContent = "La fin précède le début.";
    return;
  }
  const ty = $("#lT").value,
    perm = $("#lP").value;
  if (ty === "Permission exceptionnelle" && !perm) {
    m.className = "err";
    m.textContent = "Choisissez le motif de la permission (art. 17).";
    return;
  }
  if (h !== "" && !(Number(h) > 0)) {
    m.className = "err";
    m.textContent = "Le nombre d'heures doit être positif.";
    return;
  }
  {
    const cid = $("#lC").value,
      mine = S.leaves.filter((l) => l.cid === cid && leaveStatus(l) !== "Refusée");
    if (mine.some((l) => l.from <= to && from <= l.to)) {
      m.className = "err";
      m.textContent = "Une demande existe déjà sur cette période.";
      return;
    }
    if (ty === "Congé annuel" && !h) {
      const r = rhs(),
        y = from.slice(0, 4),
        pris = mine
          .filter((l) => l.type === "Congé annuel" && !l.heures && l.from.slice(0, 4) === y)
          .reduce((s, l) => s + workDays(l.from, l.to), 0),
        dem = workDays(from, to);
      if (r.congeAnnuel && pris + dem > r.congeAnnuel) {
        m.className = "err";
        m.textContent = `Solde insuffisant : ${dem} jour(s) demandé(s), ${Math.max(0, r.congeAnnuel - pris)} disponible(s) en ${y}.`;
        return;
      }
    }
  }
  const L0 = {
    cid: $("#lC").value,
    type: ty,
    permission: ty === "Permission exceptionnelle" ? perm : "",
    from,
    to,
    heures: h ? Number(h) : null,
    motif: $("#lM").value.trim(),
    urgence: $("#lU").checked,
    createdAt: new Date().toISOString(),
  };
  if (!peut("equipe.ecrire")) {
    if (L0.cid !== meCid()) {
      m.className = "err";
      m.textContent = "Vous ne pouvez déposer une demande que pour vous-même.";
      return;
    }
    try {
      await selfPatch("perso", { leaves: { [Date.now().toString(36)]: L0 } });
      m.className = "saved";
      m.textContent = "Demande envoyée";
    } catch (e) {
      m.className = "err";
      m.textContent = messageErreur(e, "Envoi refusé : accès non activé.");
    }
    return;
  }
  try {
    await S.db.collection("leaves").add({
      cid: $("#lC").value,
      type: ty,
      permission: ty === "Permission exceptionnelle" ? perm : "",
      from,
      to,
      heures: h ? Number(h) : null,
      motif: $("#lM").value.trim(),
      urgence: $("#lU").checked,
      createdAt: new Date().toISOString(),
    });
    m.className = "saved";
    m.textContent = "Demande envoyée";
  } catch (e) {
    m.className = "err";
    m.textContent = messageErreur(e, "Envoi refusé : droits insuffisants.");
  }
}
async function decideLeave(id, status, tr) {
  const m = tr.querySelector("[data-lmsg]"),
    j = tr.querySelector("[data-ljus]");
  try {
    await deciderConge(id, status, {
      comment: tr.querySelector("[data-lcom]").value.trim(),
      justificatif: j ? j.checked : false,
    });
    m.className = "saved";
    m.textContent = status;
  } catch (e) {
    m.className = "err";
    m.textContent = messageErreur(e, "Refusé : validation réservée au manager direct.");
  }
}
async function saveContract() {
  const g = (id) => $("#" + id).value,
    m = $("#kMsg"),
    cid = S.csel;
  const k = {
    ...(S.rh[cid] || {}),
    cid,
    type: g("kType"),
    poste: g("kPoste"),
    start: g("kStart"),
    end: g("kEnd"),
    essai: g("kEssai"),
    lieu: g("kLieu"),
    regime: g("kReg"),
    teleJours: g("kTele"),
    remuneration: g("kRem"),
    periode: g("kPer"),
    modePaie: g("kMode"),
    immat: g("kImm"),
    livrables: parseLiv(g("kLiv"), (S.rh[cid] || {}).livrables),
    preavis: g("kPrea"),
    clauses: g("kClause"),
    riRemis: g("kRI"),
  };
  if (!k.start) {
    m.className = "err";
    m.textContent = "Date de début requise.";
    return;
  }
  const neg = [
    ["remuneration", "La rémunération"],
    ["essai", "La période d'essai"],
    ["preavis", "Le préavis"],
    ["teleJours", "Le nombre de jours de télétravail"],
  ].find(([f]) => k[f] !== "" && k[f] != null && !(Number(k[f]) >= 0));
  if (neg) {
    m.className = "err";
    m.textContent = neg[1] + " doit être un nombre positif.";
    return;
  }
  if (k.modePaie === "Mensuel" && !(Number(k.remuneration) > 0)) {
    m.className = "err";
    m.textContent = "Indiquez la rémunération (paiement mensuel).";
    return;
  }
  if (Number(k.teleJours) > 5) {
    m.className = "err";
    m.textContent = "Cinq jours de télétravail par semaine au plus.";
    return;
  }
  if (k.regime === "Hybride" && !(Number(k.teleJours) > 0)) {
    m.className = "err";
    m.textContent = "Régime hybride : indiquez le nombre de jours de télétravail.";
    return;
  }
  if (k.livrables.some((l) => l.echeanceInvalide)) {
    m.className = "err";
    m.textContent = "Échéance de livrable illisible : écrivez AAAA-MM-JJ ou JJ/MM/AAAA.";
    return;
  }
  k.livrables = k.livrables.map(({ echeanceInvalide, ...l }) => l);
  if (k.modePaie === "Par livrable" && !k.livrables.length) {
    m.className = "err";
    m.textContent = "Saisissez au moins un livrable payable.";
    return;
  }
  if (k.livrables.some((l) => !(l.montant > 0))) {
    m.className = "err";
    m.textContent = "Chaque livrable doit avoir un montant (intitulé ; montant ; échéance).";
    return;
  }
  if (k.end && k.end < k.start) {
    m.className = "err";
    m.textContent = "La fin précède le début.";
    return;
  }
  if (k.type !== "Contrat à durée indéterminée" && !k.end) {
    m.className = "err";
    m.textContent = "Date de fin requise pour ce type de contrat.";
    return;
  }
  try {
    await S.db.doc("rh/" + cid).set(k);
    logAct("contrat", `Fiche contractuelle · ${k.type || ""} · ${k.start || ""} au ${k.end || "indéterminé"}`, cid);
    m.className = "saved";
    m.textContent = "Fiche enregistrée";
    S.next = { cid, step: "contrat" };
    render();
  } catch (e) {
    m.className = "err";
    m.textContent = messageErreur(e, "Réservé à la direction.");
  }
}
export async function saveOrg() {
  const o = {};
  ORGF.forEach(([x]) => (o[x] = $("#o_" + x).value.trim()));
  const m = $("#oMsg");
  try {
    await S.db.doc("settings/main").update({ org: o });
    logAct("identite", "Identité de l'employeur modifiée");
    m.className = "saved";
    m.textContent = "Identité enregistrée";
  } catch (e) {
    m.className = "err";
    m.textContent = messageErreur(e, "Échec de l'enregistrement.");
  }
}
async function saveFin(cid) {
  const box = document.querySelector(`[data-fin="${CSS.escape(cid)}"]`),
    m = box.querySelector("[data-fmsg]");
  const chk = [...box.querySelectorAll("[data-fchk]")].filter((x) => x.checked).map((x) => Number(x.dataset.fchk));
  const k = {
    ...(S.rh[cid] || {}),
    decision: box.querySelector("[data-fdec]").value,
    renewedTo: box.querySelector("[data-fnew]").value,
    notifiedAt: box.querySelector("[data-fnot]").value,
    checklist: chk,
  };
  if (k.decision === "Renouveler" && !k.renewedTo) {
    m.className = "err";
    m.textContent = "Indiquez la nouvelle date de fin.";
    return;
  }
  const chg = k.decision && k.decision !== (S.rh[cid] || {}).decision && k.decision !== "En discussion";
  if (chg) {
    k.decidePar = myNom();
    k.decideRole = myRole();
    k.decideLe = todayIso();
  }
  try {
    await S.db.doc("rh/" + cid).set(k);
    if (chg) {
      const tt = S.team.find((z) => z.id === cid);
      logVal(
        k.decision === "Renouveler" ? "renouvellement" : "fin",
        tt ? tt.nom : cid,
        cid,
        k.decision === "Renouveler"
          ? k.renewForme === "CDI"
            ? `Passage en CDI à compter du ${fr(addDays(k.end, 1))}`
            : `Contrat renouvelé jusqu'au ${fr(k.renewedTo)}`
          : `Non renouvelé : fin le ${fr(k.end)}`,
      );
    }
    m.className = "saved";
    m.textContent = "Enregistré";
    if (k.decision && k.decision !== (S.rh[cid] || {}).decision) {
      S.csel = cid;
      S.next = { cid, step: k.decision === "Renouveler" ? "avenant" : "notification" };
      go("contrats");
    }
  } catch (e) {
    m.className = "err";
    m.textContent = messageErreur(e, "Réservé à la direction.");
  }
}
export function bindRH() {
  document.querySelectorAll("[data-wk]").forEach(
    (b) =>
      (b.onclick = () => {
        const n = Number(b.dataset.wk);
        S.week = n === 0 ? monday(todayIso()) : addDays(S.week || monday(todayIso()), n);
        render();
      }),
  );
  document.querySelectorAll("[data-pcopie]").forEach((b) => (b.onclick = () => recopierSemaine(b.dataset.pcopie)));
  document.querySelectorAll("[data-psave]").forEach((b) => (b.onclick = () => savePresence(b.dataset.psave)));
  const ls = $("#lSave");
  if (ls) {
    ls.onclick = saveLeave;
    const type = $("#lT");
    type.onchange = () => ($("#lPbloc").hidden = type.value !== "Permission exceptionnelle");
  }
  document.querySelectorAll("[data-ldec]").forEach(
    (b) =>
      (b.onclick = () => {
        const tr = b.closest("tr");
        decideLeave(tr.dataset.leave, b.dataset.ldec, tr);
      }),
  );
  document.querySelectorAll("[data-csel]").forEach(
    (el) =>
      (el.onclick = () => {
        S.csel = el.dataset.csel;
        render();
      }),
  );
  const ks = $("#kSave");
  if (ks) ks.onclick = saveContract;
  const os = $("#oSave");
  if (os) os.onclick = saveOrg;
  document.querySelectorAll("[data-fsave]").forEach((b) => (b.onclick = () => saveFin(b.dataset.fsave)));
  document
    .querySelectorAll("[data-gen]")
    .forEach((b) => (b.onclick = () => showDoc(b.dataset.gen, b.dataset.gid || S.csel)));
}
function parseLiv(txt, old) {
  old = old || [];
  return String(txt || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s, i) => {
      const [lib, mt, ech] = s.split(";").map((x) => (x || "").trim());
      const o = old.find((x) => x.lib === lib);
      const fe = (ech || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/),
        e2 = fe ? `${fe[3]}-${fe[2].padStart(2, "0")}-${fe[1].padStart(2, "0")}` : ech || "";
      return {
        id: o ? o.id : "L" + Date.now().toString(36) + i,
        lib: lib || "Livrable",
        montant: Number(String(mt || "").replace(/[^\d]/g, "")) || 0,
        echeance: /^\d{4}-\d{2}-\d{2}$/.test(e2) ? e2 : "",
        ...(e2 && !/^\d{4}-\d{2}-\d{2}$/.test(e2) ? { echeanceInvalide: true } : {}),
      };
    });
}
