/**
 * Au quotidien · actions de la semaine
 * Actions par personne et par semaine, report, liens, messages préparés.
 * Écrit dans actions et suivi.
 */
import { BUREAUX } from "../../config/constants.js";
import { patchDoc, selfPatch } from "../../core/data.js";
import { $ } from "../../core/dom.js";
import { addDays, esc, fr, monday, pct, semaine, todayIso } from "../../core/format.js";
import { canEditFor, meCid, peut, scopeIds, teamView, uidOf } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { coachName, feu } from "../performance/service.js";
import { bureauOf } from "./service.js";
import { tile } from "../../ui/indicator-card.js";
import { gmailLink, okUrl, outlookLink } from "../../ui/mail-links.js";
import { head } from "../../ui/page-header.js";
import { messageErreur } from "../../core/errors.js";

const ASTAT = ["À faire", "En cours", "Bloqué", "Terminé", "Reporté"];
const AFEU = { "À faire": "", "En cours": "Orange", Bloqué: "Rouge", Terminé: "Vert", Reporté: "" };
function mailBlock(a) {
  const m = a.mail || {};
  if (!m.to) return "";
  const body =
    (m.body || "") +
    (a.liens && a.liens.length ? "\n\nDocuments :\n" + a.liens.map((l) => `${l.label} : ${l.url}`).join("\n") : "");
  return `<div class="small" style="margin-top:4px">Courriel à <span class="tag" style="user-select:all">${esc(m.to)}</span> · objet « ${esc(m.subject || a.titre)} » ·
   <a href="${esc(gmailLink(m.to, m.subject || a.titre, body))}" target="_blank" rel="noopener">Gmail</a> ·
   <a href="${esc(outlookLink(m.to, m.subject || a.titre, body))}" target="_blank" rel="noopener">Outlook</a> ·
   <a href="mailto:${esc(m.to)}?subject=${encodeURIComponent(m.subject || a.titre)}&body=${encodeURIComponent(body)}">Autre messagerie</a> ·
   <button type="button" class="btn ghost" style="padding:1px 8px" data-acopy="${esc(a.id)}" title="Copier le courriel">Copier</button> <span class="small" data-acmsg="${esc(a.id)}"></span></div>`;
}
export function vActions() {
  if (!S.aweek) S.aweek = monday(todayIso());
  const RO0 = !S.live || S.canWrite === false,
    ro = RO0 || !(peut("equipe.ecrire") || meCid()),
    t = todayIso();
  const tva = teamView("actions"),
    fb = tva ? S.afB || "" : "",
    fs = S.afS || "",
    sc = scopeIds(),
    fc = tva ? S.afC || "" : sc.includes(S.afC) ? S.afC : sc.length > 1 ? "" : meCid() || "";
  let A = S.actions.filter((a) => a.week === S.aweek && (tva || sc.includes(a.cid)));
  const all = A;
  if (fb) A = A.filter((a) => bureauOf(a.cid) === fb);
  if (fs) A = A.filter((a) => a.statut === fs);
  if (fc) A = A.filter((a) => a.cid === fc);
  const late = (a) => a.echeance && a.echeance < t && a.statut !== "Terminé" && a.statut !== "Reporté";
  let h = head(
    "Actions de la semaine",
    `Semaine du ${fr(S.aweek)} au ${fr(addDays(S.aweek, 4))}. Chaque consultant inscrit ses actions, met à jour le statut et joint les liens vers les documents de travail.`,
    `<div class="row"><button type="button" class="btn ghost" data-awk="-7" aria-label="Semaine précédente">‹</button><b>${semaine(S.aweek)}</b><button type="button" class="btn ghost" data-awk="7" aria-label="Semaine suivante">›</button>${S.aweek === monday(todayIso()) ? "" : `<button type="button" class="btn ghost" data-awk="0">Cette semaine</button>`}</div>`,
  );
  const cnt = (s) => all.filter((a) => a.statut === s).length;
  h += `<div class="tiles">${tile("Actions", String(all.length), "", "cette semaine")}${tile("Terminées", String(cnt("Terminé")), "Vert", all.length ? pct(cnt("Terminé") / all.length) : "")}${tile("En cours", String(cnt("En cours")), "Orange", "à terminer")}${tile("Bloquées", String(cnt("Bloqué")), cnt("Bloqué") ? "Rouge" : "", "à débloquer")}${tile("En retard", String(all.filter(late).length), all.some(late) ? "Rouge" : "Vert", "échéance dépassée")}</div>`;
  if (tva)
    h += `<h2>Par bureau</h2><div class="tw"><table><thead><tr><th>Bureau</th>${ASTAT.map((s) => `<th class="num">${s}</th>`).join("")}<th class="num">Réalisation</th></tr></thead><tbody>${BUREAUX.map(
      (b) => {
        const B = all.filter((a) => bureauOf(a.cid) === b);
        const r = B.length ? B.filter((a) => a.statut === "Terminé").length / B.length : null;
        return `<tr class="click" data-afb="${esc(b)}"><td>${esc(b)}</td>${ASTAT.map((s) => `<td class="num">${B.filter((a) => a.statut === s).length || ""}</td>`).join("")}<td class="num cell-${feu(r, "mois")}">${pct(r)}</td></tr>`;
      },
    ).join("")}</tbody></table></div>`;
  if (!ro)
    h += `<h2>Nouvelle action</h2><div class="panel"><div class="row">
    <select id="naC">${S.team
      .filter((c) => peut("equipe.ecrire") || c.id === meCid())
      .map((c) => `<option value="${esc(c.id)}">${esc(c.id)} · ${esc(c.nom)}</option>`)
      .join("")}</select>
    <input id="naT" placeholder="Action (verbe + résultat attendu)" style="min-width:260px;flex:1">
    <select id="naP"><option>Normale</option><option>Haute</option><option>Basse</option></select>
    <label class="small">échéance <input type="date" id="naE" value="${esc(addDays(S.aweek, 4))}"></label></div>
    <div class="row" style="margin-top:8px"><input id="naL1" placeholder="Libellé du document" style="width:180px"><input id="naU1" placeholder="Lien https:// (Drive, SharePoint, Notion…)" style="flex:1;min-width:220px"></div>
    <div class="row" style="margin-top:8px"><input id="naM" placeholder="Courriel lié : destinataire (facultatif)" style="width:240px"><input id="naMS" placeholder="Objet du courriel" style="flex:1;min-width:200px"></div>
    <div class="row" style="margin-top:8px"><button type="button" class="btn" id="naAdd">Ajouter l'action</button><span class="small" id="naMsg"></span></div></div>`;
  h += `<h2>Liste</h2><div class="toolbar"><select id="afB" ${tva ? "" : "hidden"}><option value="">Tous les bureaux</option>${BUREAUX.map((b) => `<option ${fb === b ? "selected" : ""}>${esc(b)}</option>`).join("")}</select><select id="afC" ${tva || sc.length > 1 ? "" : "hidden"}><option value="">${tva ? "Tous les consultants" : "Moi et mon équipe"}</option>${S.team
    .filter((c) => tva || sc.includes(c.id))
    .map((c) => `<option value="${esc(c.id)}" ${fc === c.id ? "selected" : ""}>${esc(c.nom)}</option>`)
    .join(
      "",
    )}</select><select id="afS"><option value="">Tous les statuts</option>${ASTAT.map((s) => `<option ${fs === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>`;
  if (!A.length)
    return (
      h +
      `<div class="panel empty">Aucune action pour cette semaine${fb || fs || fc ? " avec ces filtres" : ""}. Ajoutez la première avec le formulaire ci-dessus.</div>`
    );
  for (const b of [...BUREAUX, "Non rattaché"]) {
    const B = A.filter((a) => bureauOf(a.cid) === b).sort((x, y) => (x.echeance || "").localeCompare(y.echeance || ""));
    if (!B.length) continue;
    h += `<h3 style="margin:18px 0 8px">${esc(b)}</h3><div class="tw"><table><thead><tr><th>Action</th><th>Responsable</th><th>Échéance</th><th>Statut</th><th>Documents</th><th></th></tr></thead><tbody>`;
    for (const a of B) {
      const ro = RO0 || !canEditFor(a.cid);
      h += `<tr data-act="${esc(a.id)}"><td style="min-width:240px"><b>${esc(a.titre)}</b>${a.priorite === "Haute" ? ' <span class="pill Rouge">priorité haute</span>' : ""}${late(a) ? ' <span class="pill Rouge">en retard</span>' : ""}${a.note ? `<div class="small muted">${esc(a.note)}</div>` : ""}${mailBlock(a)}</td>
      <td class="small" style="white-space:nowrap">${esc(coachName(a.cid))}</td><td>${fr(a.echeance)}</td>
      <td><select data-ast ${ro ? "disabled" : ""}>${ASTAT.map((s) => `<option ${a.statut === s ? "selected" : ""}>${s}</option>`).join("")}</select> ${AFEU[a.statut] ? `<span class="dot" style="background:var(--${AFEU[a.statut] === "Vert" ? "ok" : AFEU[a.statut] === "Orange" ? "warn" : "bad"})"></span>` : ""}</td>
      <td class="small">${(a.liens || []).map((l, i) => `<div><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || "Document")}</a>${ro ? "" : ` <button type="button" class="btn ghost" style="padding:0 6px" data-adel="${i}" title="Retirer ce lien" aria-label="Retirer ce lien">×</button>`}</div>`).join("")}
        ${ro ? "" : `<div class="row" style="gap:4px;margin-top:4px"><input data-al placeholder="libellé" style="width:90px"><input data-au placeholder="https://…" style="width:150px"><button type="button" class="btn ghost" style="padding:1px 8px" data-aaddl>+ lien</button></div>`}</td>
      <td>${ro ? "" : `<input data-anote placeholder="commentaire" value="${esc(a.note || "")}" style="width:140px"> <button type="button" class="btn ghost" data-asave>Enregistrer</button> <button type="button" class="btn ghost" data-anext title="Copier l'action dans la semaine suivante">Reporter</button> <span class="small" data-amsg></span>`}</td></tr>`;
    }
    h += `</tbody></table></div>`;
  }
  return (
    h +
    `<p class="small muted">Les liens de messagerie ouvrent un brouillon prérempli dans Gmail, Outlook ou la messagerie de l'appareil : rien n'est envoyé sans votre clic sur Envoyer. Si un lien ne s'ouvre pas depuis la page, copiez le courriel.</p>`
  );
}
async function actWrite(a, tr) {
  const m = tr ? tr.querySelector("[data-amsg]") : $("#naMsg");
  try {
    if (!canEditFor(a.cid)) throw 0;
    const { _self, ...x } = a,
      u = _self || uidOf(a.cid);
    if (!peut("equipe.ecrire")) {
      const { id, cid, ...body } = x;
      await selfPatch("suivi", { actions: { [a.id]: body } });
    } else if (u) {
      const { id, cid, ...body } = x;
      await patchDoc("suivi/" + u, { actions: { [a.id]: body } }, { uid: u, cid: a.cid });
    } else await S.db.doc("actions/" + a.id).set(x);
    if (m) {
      m.className = "saved";
      m.textContent = "Enregistré";
    }
    return true;
  } catch (e) {
    if (m) {
      m.className = "err";
      m.textContent = messageErreur(e, "Refusé : droits insuffisants.");
    }
    return false;
  }
}
export function bindActs() {
  document.querySelectorAll("[data-awk]").forEach(
    (b) =>
      (b.onclick = () => {
        const n = Number(b.dataset.awk);
        S.aweek = n === 0 ? monday(todayIso()) : addDays(S.aweek || monday(todayIso()), n);
        render();
      }),
  );
  document.querySelectorAll("[data-afb]").forEach(
    (el) =>
      (el.onclick = () => {
        S.afB = el.dataset.afb;
        render();
      }),
  );
  [
    ["afB", "afB"],
    ["afS", "afS"],
    ["afC", "afC"],
  ].forEach(([id, k]) => {
    const el = $("#" + id);
    if (el)
      el.onchange = () => {
        S[k] = el.value;
        render();
      };
  });
  const add = $("#naAdd");
  if (add)
    add.onclick = async () => {
      const m = $("#naMsg"),
        t = $("#naT").value.trim(),
        u = $("#naU1").value.trim(),
        to = $("#naM").value.trim();
      if (!t) {
        m.className = "err";
        m.textContent = "Décrivez l'action.";
        return;
      }
      if (u && !okUrl(u)) {
        m.className = "err";
        m.textContent = "Le lien doit commencer par https://";
        return;
      }
      if (to && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
        m.className = "err";
        m.textContent = "Adresse de courriel invalide.";
        return;
      }
      const ref = S.db.collection("actions").doc();
      const a = {
        id: ref.id,
        cid: $("#naC").value,
        week: S.aweek,
        titre: t,
        priorite: $("#naP").value,
        echeance: $("#naE").value,
        statut: "À faire",
        note: "",
        liens: u ? [{ label: $("#naL1").value.trim() || "Document", url: u }] : [],
        mail: to ? { to, subject: $("#naMS").value.trim() || t, body: "" } : null,
        createdAt: new Date().toISOString(),
      };
      if (await actWrite(a)) {
        m.className = "saved";
        m.textContent = "Action ajoutée";
      }
    };
  document.querySelectorAll("tr[data-act]").forEach((tr) => {
    const a = () => JSON.parse(JSON.stringify(S.actions.find((x) => x.id === tr.dataset.act)));
    const sv = tr.querySelector("[data-asave]");
    if (sv)
      sv.onclick = () => {
        const x = a();
        x.statut = tr.querySelector("[data-ast]").value;
        x.note = tr.querySelector("[data-anote]").value.trim();
        actWrite(x, tr);
      };
    const st = tr.querySelector("[data-ast]");
    if (st && !sv) st.disabled = true;
    const al = tr.querySelector("[data-aaddl]");
    if (al)
      al.onclick = () => {
        const x = a(),
          u = tr.querySelector("[data-au]").value.trim(),
          m = tr.querySelector("[data-amsg]");
        if (!okUrl(u)) {
          m.className = "err";
          m.textContent = "Lien https:// requis.";
          return;
        }
        x.liens = [...(x.liens || []), { label: tr.querySelector("[data-al]").value.trim() || "Document", url: u }];
        actWrite(x, tr);
      };
    tr.querySelectorAll("[data-adel]").forEach(
      (b) =>
        (b.onclick = () => {
          const x = a();
          x.liens.splice(Number(b.dataset.adel), 1);
          actWrite(x, tr);
        }),
    );
    const nx = tr.querySelector("[data-anext]");
    if (nx)
      nx.onclick = async () => {
        const x = a(),
          m = tr.querySelector("[data-amsg]");
        const ref = S.db.collection("actions").doc();
        const copy = {
          ...x,
          id: ref.id,
          week: addDays(x.week, 7),
          statut: x.statut === "Terminé" ? "Terminé" : "À faire",
          echeance: x.echeance ? addDays(x.echeance, 7) : "",
          reportDe: x.id,
          createdAt: new Date().toISOString(),
        };
        x.statut = "Reporté";
        if (await actWrite(copy, tr)) await actWrite(x, tr);
        m.className = "saved";
        m.textContent = "Reportée à la semaine suivante";
      };
    const cp = tr.querySelector("[data-acopy]");
    if (cp)
      cp.onclick = async () => {
        const x = a(),
          m = tr.querySelector("[data-acmsg]"),
          txt = `À : ${x.mail.to}\nObjet : ${x.mail.subject || x.titre}\n\n${x.mail.body || ""}${x.liens && x.liens.length ? "\nDocuments :\n" + x.liens.map((l) => `${l.label} : ${l.url}`).join("\n") : ""}`;
        try {
          await navigator.clipboard.writeText(txt);
          m.className = "saved";
          m.textContent = "Copié";
        } catch (e) {
          m.className = "err";
          m.textContent = "Copie refusée : sélectionnez l'adresse à la main.";
        }
      };
  });
}
