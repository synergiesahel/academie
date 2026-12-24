/**
 * Talents et contrats · renouvellements
 * Options de renouvellement, décisions individuelles et groupées.
 * Liaison partagée avec la page Validations (filtres).
 */
import { $ } from "../../core/dom.js";
import { addDays, addMonths, esc, fr, todayIso } from "../../core/format.js";
import { logAct, logVal } from "../../core/journal.js";
import { myNom, myRole, peut } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { ctShort } from "./service.js";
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
    bulk = S.rnBulk || "cdd6";
  const L = S.team
    .map((t) => ({ t, k: S.rh[t.id] }))
    .filter((x) => x.k && x.k.end && x.k.type !== "Contrat à durée indéterminée")
    .sort((a, b) => String(a.k.end).localeCompare(String(b.k.end)));
  const att = L.filter((x) => !x.k.decision || x.k.decision === "En discussion"),
    ren = L.filter((x) => x.k.decision === "Renouveler");
  let h = head("Renouvellements");
  h += `<div class="tiles">${tile("À décider", String(att.length), att.length ? "Orange" : "Vert", "contrats")}${tile("Renouvelés en CDD", String(ren.filter((x) => !x.k.renewForme || x.k.renewForme === "CDD").length), "", "")}${tile("En contrat de prestation", String(ren.filter((x) => x.k.renewForme === "Prestation" || x.k.renewForme === "Consultant").length), "", "")}${tile("Passés en CDI", String(ren.filter((x) => x.k.renewForme === "CDI").length), "", "")}${tile("Non renouvelés", String(L.filter((x) => x.k.decision === "Ne pas renouveler").length), "", "")}</div>`;
  if (ok && att.length)
    h += `<div class="row" style="margin:16px 0 14px"><select id="rnBulk">${rnOptions(bulk)}</select><button type="button" class="btn" id="rnAll" title="Appliquer aux ${att.length} contrats en attente">Tout appliquer (${att.length})</button><span class="small" id="rnMsg"></span></div>`;
  if (!L.length) return h + `<div class="panel empty">Aucun contrat à terme en cours.</div>`;
  h += `<div class="tw"><table><thead><tr><th>Consultant</th><th>Échéance</th><th>Suite</th><th>Décision</th></tr></thead><tbody>${L.map(
    ({ t, k }) => {
      const dec = k.decision || "À décider",
        open = !k.decision || k.decision === "En discussion",
        opt = R[t.id] || (S.rnBulk ? bulk : rnDefault(k)),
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
          ? `<select data-rnopt="${esc(t.id)}" style="width:auto;min-width:0">${rnOptions(opt)}</select>`
          : esc(rnLabel(k) || "–");
      return `<tr data-rn="${esc(t.id)}"><td>${esc(t.nom)}<div class="small muted">${ctShort(k.type)}</div></td><td style="white-space:nowrap">${fr(k.end)}<div class="small muted">nouvelle fin : <span data-rnfin>${fin}</span></div></td><td>${suite}</td><td>${pill(dec === "Renouveler" ? "Vert" : dec === "Ne pas renouveler" ? "Rouge" : "Orange", esc(dec))}${k.decidePar ? `<div class="small muted">${esc(k.decidePar)} · ${fr(k.decideLe)}</div>` : ""}<div style="white-space:nowrap;margin-top:6px">${ok && open ? `<button type="button" class="btn ghost" data-rnok="${esc(t.id)}">Valider</button> <button type="button" class="btn ghost" data-rnno="${esc(t.id)}" title="Ne pas renouveler : fin de contrat">Mettre fin</button> <span class="small" data-rnmsg></span>` : ok ? `<button type="button" class="btn ghost" data-rnundo="${esc(t.id)}" aria-label="Annuler la décision">Annuler</button> <span class="small" data-rnmsg></span>` : ""}</div></td></tr>`;
    },
  ).join("")}</tbody></table></div>`;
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
async function unrenew(cid) {
  const k = { ...(S.rh[cid] || {}) },
    t = S.team.find((z) => z.id === cid);
  const old = k.decision;
  ["decision", "renewForme", "renewMois", "renewedTo", "renewType", "decidePar", "decideRole", "decideLe"].forEach(
    (f) => delete k[f],
  );
  await S.db.doc("rh/" + cid).set(k);
  S.rh[cid] = k;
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
        const td = sel.closest("tr").querySelector("[data-rnfin]");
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
  const all = $("#rnAll");
  if (all)
    all.onclick = async () => {
      const m = $("#rnMsg");
      all.disabled = true;
      m.className = "small";
      m.textContent = "Validation en cours…";
      let n = 0;
      for (const t of S.team) {
        const k = S.rh[t.id];
        if (
          k &&
          k.end &&
          k.type !== "Contrat à durée indéterminée" &&
          (!k.decision || k.decision === "En discussion")
        ) {
          try {
            if (await renew(t.id, true, (S.rnSel || {})[t.id] || S.rnBulk || rnDefault(k))) n++;
          } catch (e) {}
        }
      }
      m.className = "saved";
      m.textContent = n + " décision(s) enregistrée(s)";
      render();
    };
}
