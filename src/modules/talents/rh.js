/**
 * Talents et contrats · enregistrements RH
 * Présence, congés, décisions, contrats, identité de l'employeur et fins de
 * contrat. Liaison partagée par les rubriques Présence, Congés, Contrats,
 * Fins de contrat et Documents.
 */
import { JOURS, ORGF } from "../../config/constants.js";
import { CHAMPS_CONTRATS } from "../../core/cabinet.js";
import { patchDoc, selfPatch } from "../../core/data.js";
import { $ } from "../../core/dom.js";
import { addDays, monday, nowIso, pluriel, todayIso, workDays } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { canEditFor, meCid, peut, uidOf } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { showDoc } from "../documents/generation.js";
import { deciderConge } from "../quotidien/decision-conge.js";
import { leaveStatus, rhs } from "../quotidien/service.js";
import { messageErreur } from "../../core/errors.js";
import { recopierSemaine, zonePresence } from "../quotidien/recopie.js";
import { coachName } from "../performance/service.js";
import { dire, memeEssai, suivre } from "../../ui/retour.js";

/* ---------- Écritures RH ---------- */
function savePresence(cid) {
  const ligne = `tr[data-pres="${CSS.escape(cid)}"]`,
    semaine = S.week,
    days = {};
  document.querySelectorAll(`${ligne} [data-pd]`).forEach((s) => {
    if (s.value) days[s.dataset.pd] = s.value;
  });
  const full = Object.fromEntries(JOURS.map((j) => [j, days[j] || null])),
    ecrire = async () => {
      if (!canEditFor(cid)) throw { code: "permission_denied" };
      const u = uidOf(cid),
        presence = { [semaine]: { days: full, at: nowIso() } };
      if (!peut("equipe.ecrire")) await selfPatch("suivi", { presence });
      else if (u) await patchDoc("suivi/" + u, { presence }, { uid: u, cid });
      else await S.db.doc(`presence/${cid}_${semaine}`).set({ cid, week: semaine, days });
    };
  return suivre(ecrire, { zone: zonePresence(cid, semaine), ligne, focus: `[data-psave="${CSS.escape(cid)}"]` });
}
function saveLeave() {
  const from = $("#lF").value,
    to = $("#lTo").value || from,
    h = $("#lH").value,
    cid = $("#lC").value,
    ty = $("#lT").value,
    perm = $("#lP").value,
    faute = (t) => dire("#lMsg", t);
  if (!from) return faute("Indiquez la date de début.");
  if (to < from) return faute("La fin précède le début.");
  if (ty === "Permission exceptionnelle" && !perm) return faute("Choisissez le motif de la permission (art. 17).");
  if (h !== "" && !(Number(h) > 0)) return faute("Le nombre d'heures doit être positif.");
  const mine = S.leaves.filter((l) => l.cid === cid && leaveStatus(l) !== "Refusée");
  if (mine.some((l) => l.from <= to && from <= l.to)) return faute("Une demande existe déjà sur cette période.");
  if (ty === "Congé annuel" && !h) {
    const r = rhs(),
      y = from.slice(0, 4),
      pris = mine
        .filter((l) => l.type === "Congé annuel" && !l.heures && l.from.slice(0, 4) === y)
        .reduce((s, l) => s + workDays(l.from, l.to), 0),
      dem = workDays(from, to);
    if (r.congeAnnuel && pris + dem > r.congeAnnuel)
      return faute(
        `Solde insuffisant : ${pluriel(dem, "jour demandé", "jours demandés")}, ${pluriel(Math.max(0, r.congeAnnuel - pris), "disponible")} en ${y}.`,
      );
  }
  const adm = peut("equipe.ecrire");
  if (!adm && cid !== meCid()) return faute("Vous ne pouvez déposer une demande que pour vous-même.");
  const saisie = {
      cid,
      type: ty,
      permission: ty === "Permission exceptionnelle" ? perm : "",
      from,
      to,
      heures: h ? Number(h) : null,
      motif: $("#lM").value.trim(),
      urgence: $("#lU").checked,
    },
    { id, demande } = memeEssai("#lMsg", saisie, () => ({
      id: adm ? S.db.collection("leaves").doc().id : Date.now().toString(36),
      demande: { ...saisie, createdAt: new Date().toISOString() },
    })),
    ecrire = () => (adm ? S.db.doc("leaves/" + id).set(demande) : selfPatch("perso", { leaves: { [id]: demande } }));
  return suivre(ecrire, {
    zone: "#lMsg",
    ligne: "#lForm",
    essai: "#lMsg",
    eclairer: "",
    fait: "Demande envoyée",
    refus: adm ? "droits insuffisants" : "accès non activé",
  });
}
/** Trancher une demande : elle quitte le bloc « À décider » et rejoint les autres demandes. */
function decideLeave(id, status, li) {
  const cle = `[data-leave="${CSS.escape(id)}"]`,
    ligne = `.a-decider li${cle}`,
    demande = S.leaves.find((l) => l.id === id),
    certificat = li.querySelector("[data-ljus]"),
    reponse = {
      comment: li.querySelector("[data-lcom]").value.trim(),
      justificatif: certificat ? certificat.checked : false,
    };
  return suivre(() => deciderConge(id, status, reponse), {
    zone: `${ligne} [data-lmsg]`,
    ligne,
    eclairer: `tr${cle}`,
    liste: ".a-decider ul",
    fait: status,
    secours: (h) => `Demande de ${coachName(demande ? demande.cid : "")} ${status.toLowerCase()} à ${h}`,
    refus: "validation réservée au manager direct",
  });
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
  if (!k.type) {
    m.className = "err";
    m.textContent = "Choisissez le type de contrat.";
    return;
  }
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
  const decide = peut("renouvellements.decider");
  if (decide && k.modePaie === "Mensuel" && !(Number(k.remuneration) > 0)) {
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
  if (decide && k.modePaie === "Par livrable" && !k.livrables.length) {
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
  [...ORGF, ...CHAMPS_CONTRATS].forEach(([x]) => (o[x] = $("#o_" + x).value.trim()));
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
/** Date de notification et procédure de sortie. La décision se prend dans Renouvellements. */
async function saveFin(cid) {
  const box = document.querySelector(`[data-fin="${CSS.escape(cid)}"]`),
    m = box.querySelector("[data-fmsg]"),
    etapes = [...box.querySelectorAll("[data-fchk]")];
  const k = { ...(S.rh[cid] || {}), notifiedAt: box.querySelector("[data-fnot]").value };
  if (etapes.length) k.checklist = etapes.filter((x) => x.checked).map((x) => Number(x.dataset.fchk));
  try {
    await S.db.doc("rh/" + cid).set(k);
    m.className = "saved";
    m.textContent = "Enregistré";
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
        const tr = b.closest("[data-leave]");
        decideLeave(tr.dataset.leave, b.dataset.ldec, tr);
      }),
  );
  const statut = $("#lfS");
  if (statut)
    statut.onchange = () => {
      S.lfS = statut.value;
      render();
    };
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
