/**
 * Talents et contrats · renouvellements
 * Seule page où se décide la suite d'un contrat, une personne à la fois ou
 * toutes ensemble. L'accueil l'ouvre sur une personne (?de=C05).
 * Liaison partagée avec la page Validations (filtres).
 */
import { $ } from "../../core/dom.js";
import { adresseDe, pathOf } from "../../config/navigation.js";
import { addDays, addMonths, esc, fr, todayIso } from "../../core/format.js";
import { logAct, logVal } from "../../core/journal.js";
import { myNom, myRole, peut } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { ctShort, enAttenteDeDecision } from "./service.js";
import { pill } from "../../ui/badge.js";
import { tile } from "../../ui/indicator-card.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { messageErreur } from "../../core/errors.js";

function canRenew() {
  return !!S.live && peut("renouvellements.decider");
}
const RN_OPTS = [
  ["cdd3", "CDD 3 mois"],
  ["cdd6", "CDD 6 mois"],
  ["cdd12", "CDD 12 mois"],
  ["cdd24", "CDD 24 mois"],
  ["cons3", "Prestation 3 mois"],
  ["cons6", "Prestation 6 mois"],
  ["cons12", "Prestation 12 mois"],
  ["cdi", "CDI"],
];
function rnOptions(sel) {
  const g = (lab, f) =>
    `<optgroup label="${lab}">${RN_OPTS.filter(([v]) => f(v))
      .map(([v, l]) => `<option value="${v}" ${sel === v ? "selected" : ""}>${l}</option>`)
      .join("")}</optgroup>`;
  return (
    g("CDD", (v) => v.startsWith("cdd")) +
    g("Contrat de prestation de services", (v) => v.startsWith("cons")) +
    g("CDI", (v) => v === "cdi")
  );
}
function rnPlan(k, opt) {
  if (opt === "cdi") return { forme: "CDI", mois: 0, fin: "", type: "Contrat à durée indéterminée" };
  const cons = String(opt).startsWith("cons"),
    n = Number(String(opt).replace(/\D/g, "")) || 6;
  return {
    forme: cons ? "Prestation" : "CDD",
    mois: n,
    fin: addMonths(k.end, n),
    type: cons ? "Contrat de prestation de services" : "Contrat à durée déterminée",
  };
}
function rnDefault(k) {
  return k && k.type === "Contrat de prestation de services" ? "cons6" : "cdd6";
}
function rnLabel(k) {
  if (k.decision !== "Renouveler") return "";
  return k.renewForme === "CDI"
    ? "CDI"
    : k.renewForme === "Prestation" || k.renewForme === "Consultant"
      ? `Prestation ${k.renewMois || 6} mois`
      : `CDD ${k.renewMois || 6} mois`;
}
export function vRenouv() {
  if (!(S.live && peut("rh"))) return rhOnly("Renouvellements");
  const ok = canRenew(),
    R = (S.rnSel = S.rnSel || {}),
    bulk = S.rnBulk || "cdd6",
    optDe = (t, k) => R[t.id] || (S.rnBulk ? bulk : rnDefault(k));
  const L = S.team
    .map((t) => ({ t, k: S.rh[t.id] }))
    .filter((x) => x.k && x.k.end && x.k.type !== "Contrat à durée indéterminée")
    .sort((a, b) => String(a.k.end).localeCompare(String(b.k.end)));
  const att = L.filter((x) => enAttenteDeDecision(x.k)),
    choisie = L.find((x) => x.t.id === S.rnPers),
    ren = L.filter((x) => x.k.decision === "Renouveler");
  const entete = `<thead><tr><th>Consultant</th><th>Échéance</th><th>Suite</th><th>Décision</th></tr></thead>`;
  /** Contenu commun à la ligne du tableau et à la fiche de la personne ouverte. */
  const contenu = ({ t, k }) => {
    const dec = k.decision || "À décider",
      open = enAttenteDeDecision(k),
      opt = optDe(t, k),
      p = rnPlan(k, opt);
    const fin =
      k.decision === "Ne pas renouveler"
        ? "–"
        : k.decision === "Renouveler"
          ? k.renewForme === "CDI"
            ? "sans terme"
            : fr(k.renewedTo)
          : p.fin
            ? fr(p.fin)
            : "sans terme";
    const suite =
      open && ok
        ? `<select data-rnopt="${esc(t.id)}" aria-label="Suite du contrat de ${esc(t.nom)}" style="width:auto;min-width:0">${rnOptions(opt)}</select>`
        : esc(rnLabel(k) || "–");
    const bouton = (attr, texte, aide) =>
      `<button type="button" class="btn ghost" ${attr}="${esc(t.id)}" aria-label="${aide} : ${esc(t.nom)}">${texte}</button>`;
    const actions = !ok
      ? ""
      : open
        ? bouton("data-rnok", "Valider", "Valider le renouvellement") +
          bouton("data-rnno", "Mettre fin", "Ne pas renouveler") +
          (k.decision
            ? bouton("data-rnundo", "Annuler", "Annuler la discussion")
            : bouton("data-rndisc", "En discussion", "Noter une discussion en cours"))
        : bouton("data-rnundo", "Annuler", "Annuler la décision") +
          (k.decision === "Renouveler"
            ? `<a href="${adresseDe("contrats", t.id)}" data-jump="contrats|csel|${esc(t.id)}">Produire l'avenant</a>`
            : `<a href="${pathOf("fins")}" data-go="fins">Préparer sortie</a>`);
    return {
      fin: `<span data-rnfin>${fin}</span>`,
      suite,
      etat: `${pill(dec === "Renouveler" ? "Vert" : dec === "Ne pas renouveler" ? "Rouge" : "Orange", esc(dec))}${k.decidePar ? `<div class="small muted">${esc(k.decidePar)} · ${fr(k.decideLe)}</div>` : ""}`,
      actions: `<div class="row" style="margin-top:6px">${actions} <span class="small" data-rnmsg></span></div>`,
    };
  };
  const rang = (x) => {
    const c = contenu(x);
    return `<tr data-rn="${esc(x.t.id)}"><td>${esc(x.t.nom)}<div class="small muted">${ctShort(x.k.type)}</div></td><td style="white-space:nowrap">${fr(x.k.end)}<div class="small muted">nouvelle fin : ${c.fin}</div></td><td>${c.suite}</td><td>${c.etat}${c.actions}</td></tr>`;
  };
  const fiche = (x) => {
    const c = contenu(x);
    return `<dl class="diag"><dt>Contrat</dt><dd>${esc(x.k.type || "")}, fin le ${fr(x.k.end)}</dd><dt>Suite</dt><dd>${c.suite}</dd><dt>Nouvelle fin</dt><dd>${c.fin}</dd><dt>Décision</dt><dd>${c.etat}</dd></dl>${c.actions}`;
  };
  const tableau = (X) => `<div class="tw"><table>${entete}<tbody>${X.map(rang).join("")}</tbody></table></div>`;
  let h = head("Renouvellements");
  /* La personne ouverte depuis l'accueil passe en tête ; elle n'est pas répétée dans la liste. */
  if (choisie)
    h += `<section class="panel" id="rnChoisie" data-rn="${esc(choisie.t.id)}" aria-labelledby="rnTitre" style="margin:0 0 20px"><div class="row" style="justify-content:space-between"><h3 id="rnTitre" style="margin:0">Contrat de ${esc(choisie.t.nom)}</h3><button type="button" class="btn ghost" id="rnFermer">Voir tout</button></div>${fiche(choisie)}</section>`;
  h += `<div class="tiles">${tile("À décider", String(att.length), att.length ? "Orange" : "Vert", "contrats")}${tile("Renouvelés en CDD", String(ren.filter((x) => !x.k.renewForme || x.k.renewForme === "CDD").length), "", "")}${tile("En contrat de prestation", String(ren.filter((x) => x.k.renewForme === "Prestation" || x.k.renewForme === "Consultant").length), "", "")}${tile("Passés en CDI", String(ren.filter((x) => x.k.renewForme === "CDI").length), "", "")}${tile("Non renouvelés", String(L.filter((x) => x.k.decision === "Ne pas renouveler").length), "", "")}</div>`;
  if (ok && att.length)
    h += `<div class="row" style="margin:16px 0 14px"><select id="rnBulk" aria-label="Suite à appliquer">${rnOptions(bulk)}</select><button type="button" class="btn" id="rnAll" title="Appliquer aux ${att.length} contrats en attente">Tout appliquer (${att.length})</button><span class="small" id="rnMsg" role="status">${esc(S.rnBilan || "")}</span></div>`;
  else if (S.rnBilan) h += `<p class="small" role="status">${esc(S.rnBilan)}</p>`;
  if (ok && att.length && S.rnConf)
    h += `<section class="panel" id="rnConf" role="group" aria-labelledby="rnConfT" tabindex="-1" style="margin:0 0 20px"><h3 id="rnConfT" style="margin-top:0">Renouveler ${att.length > 1 ? `ces ${att.length} contrats` : "ce contrat"} ?</h3><ul>${att
      .map(({ t, k }) => {
        const opt = optDe(t, k),
          p = rnPlan(k, opt);
        return `<li data-rnliste="${esc(t.id)}|${esc(opt)}"><b>${esc(t.nom)}</b> : ${esc((RN_OPTS.find(([v]) => v === opt) || ["", opt])[1])}, ${p.fin ? `jusqu'au ${fr(p.fin)}` : "sans terme"}${k.decision ? ` <span class="muted">(${esc(k.decision.toLowerCase())})</span>` : ""}</li>`;
      })
      .join(
        "",
      )}</ul><div class="row"><button type="button" class="btn" id="rnOui">Confirmer</button><button type="button" class="btn ghost" id="rnNon">Annuler</button></div></section>`;
  if (!L.length) return h + `<div class="panel empty">Aucun contrat à terme en cours.</div>`;
  const autres = L.filter((x) => x !== choisie);
  if (autres.length) h += tableau(autres);
  return h;
}
async function renew(cid, yes, opt) {
  const k = { ...(S.rh[cid] || {}) };
  if (!k.end) return false;
  const t = S.team.find((z) => z.id === cid),
    p = rnPlan(k, opt || "cdd6");
  const x = {
    ...k,
    decision: yes ? "Renouveler" : "Ne pas renouveler",
    renewForme: yes ? p.forme : "",
    renewMois: yes ? p.mois : 0,
    renewedTo: yes ? p.fin : "",
    renewType: yes ? p.type : "",
    decidePar: myNom(),
    decideRole: myRole(),
    decideLe: todayIso(),
  };
  await S.db.doc("rh/" + cid).set(x);
  S.rh[cid] = x;
  const debut = fr(addDays(k.end, 1));
  await logVal(
    yes ? "renouvellement" : "fin",
    t ? t.nom : cid,
    cid,
    yes
      ? p.forme === "CDI"
        ? `Passage en CDI à compter du ${debut}`
        : `${p.forme === "Prestation" ? "Contrat de prestation de services" : "CDD"} de ${p.mois} mois du ${debut} au ${fr(p.fin)}`
      : `Non renouvelé : fin le ${fr(k.end)}`,
  );
  logAct(
    "contrat",
    `${yes ? (p.forme === "CDI" ? "Passage en CDI" : (p.forme === "Prestation" ? "Contrat de prestation " : "Renouvellement CDD ") + p.mois + " mois") : "Non-renouvellement"} · ${t ? t.nom : cid}`,
    cid,
  );
  return true;
}
/** Une discussion est en cours : le contrat reste à décider. */
async function discuter(cid) {
  const k = { ...(S.rh[cid] || {}), decision: "En discussion" };
  await S.db.doc("rh/" + cid).set(k);
  S.rh[cid] = k;
}
async function unrenew(cid) {
  const k = { ...(S.rh[cid] || {}) },
    t = S.team.find((z) => z.id === cid);
  const old = k.decision;
  ["decision", "renewForme", "renewMois", "renewedTo", "renewType", "decidePar", "decideRole", "decideLe"].forEach(
    (f) => delete k[f],
  );
  await S.db.doc("rh/" + cid).set(k);
  S.rh[cid] = k;
  if (S.next && S.next.cid === cid) S.next = null;
  if (old === "En discussion") return;
  await logVal(old === "Renouveler" ? "renouvellement" : "fin", t ? t.nom : cid, cid, "Décision annulée");
  logAct("contrat", `Décision de renouvellement annulée · ${t ? t.nom : cid}`, cid);
}
export function bindRenouv() {
  const vt = $("#vfT");
  if (vt)
    vt.onchange = () => {
      S.vfT = vt.value;
      render();
    };
  const vp = $("#vfP");
  if (vp)
    vp.onchange = () => {
      S.vfP = vp.value;
      render();
    };
  if (S.view !== "renouvellement") {
    S.rnConf = false;
    S.rnBilan = "";
  }
  if (!canRenew()) return;
  const bk = $("#rnBulk");
  if (bk)
    bk.onchange = () => {
      S.rnBulk = bk.value;
      S.rnSel = {};
      render();
    };
  document.querySelectorAll("[data-rnopt]").forEach(
    (sel) =>
      (sel.onchange = () => {
        const cid = sel.dataset.rnopt,
          k = S.rh[cid],
          p = rnPlan(k, sel.value);
        S.rnSel[cid] = sel.value;
        /* La liste à confirmer suit le choix affiché. */
        if (S.rnConf) return render();
        const td = sel.closest("[data-rn]").querySelector("[data-rnfin]");
        if (td) td.textContent = p.fin ? fr(p.fin) : "sans terme";
      }),
  );
  document.querySelectorAll("[data-rnok],[data-rnno]").forEach(
    (b) =>
      (b.onclick = async () => {
        const cid = b.dataset.rnok || b.dataset.rnno,
          yes = !!b.dataset.rnok,
          m = b.parentElement.querySelector("[data-rnmsg]");
        b.disabled = true;
        try {
          await renew(cid, yes, (S.rnSel || {})[cid] || S.rnBulk || rnDefault(S.rh[cid]));
          /* Contrats propose ensuite de produire l'avenant ou la notification. */
          S.next = { cid, step: yes ? "avenant" : "notification" };
          render();
        } catch (e) {
          b.disabled = false;
          m.className = "err";
          m.textContent = messageErreur(e, "Refusé");
        }
      }),
  );
  document.querySelectorAll("[data-rnundo]").forEach(
    (b) =>
      (b.onclick = async () => {
        const m = b.parentElement.querySelector("[data-rnmsg]");
        b.disabled = true;
        try {
          await unrenew(b.dataset.rnundo);
          render();
        } catch (e) {
          b.disabled = false;
          m.className = "err";
          m.textContent = messageErreur(e, "Refusé");
        }
      }),
  );
  document.querySelectorAll("[data-rndisc]").forEach(
    (b) =>
      (b.onclick = async () => {
        const cid = b.dataset.rndisc,
          m = b.parentElement.querySelector("[data-rnmsg]");
        b.disabled = true;
        try {
          await discuter(cid);
          render();
        } catch (e) {
          b.disabled = false;
          m.className = "err";
          m.textContent = messageErreur(e, "Refusé");
        }
      }),
  );
  const fermer = $("#rnFermer");
  if (fermer)
    fermer.onclick = () => {
      S.rnPers = null;
      render();
    };
  const all = $("#rnAll");
  if (all)
    all.onclick = () => {
      S.rnConf = true;
      S.rnBilan = "";
      render();
      $("#rnConf").focus();
    };
  const non = $("#rnNon");
  if (non)
    non.onclick = () => {
      S.rnConf = false;
      render();
      $("#rnAll").focus();
    };
  const oui = $("#rnOui");
  if (oui)
    oui.onclick = async () => {
      /* Seules les personnes affichées dans la liste sont traitées, avec la suite affichée. */
      const liste = [...document.querySelectorAll("[data-rnliste]")].map((x) => x.dataset.rnliste.split("|"));
      oui.disabled = non.disabled = true;
      oui.textContent = "Enregistrement…";
      let n = 0,
        refus = 0;
      for (const [cid, opt] of liste) {
        if (!enAttenteDeDecision(S.rh[cid])) continue;
        try {
          if (await renew(cid, true, opt)) n++;
        } catch (e) {
          refus++;
        }
      }
      S.rnConf = false;
      S.rnBilan = `${n > 1 ? `${n} décisions enregistrées` : n ? "1 décision enregistrée" : "Aucune décision enregistrée"}${refus ? `, ${refus} en échec` : ""}`;
      render();
    };
}
