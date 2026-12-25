/**
 * Au quotidien · actions de la semaine
 * Actions par personne et par semaine, retards de toutes les semaines, report,
 * liens, messages préparés. La page s'ouvre sur la liste.
 * Écrit dans actions et suivi.
 */
import { BUREAUX } from "../../config/constants.js";
import { patchDoc, selfPatch } from "../../core/data.js";
import { $ } from "../../core/dom.js";
import { addDays, esc, fr, monday, pct, semaine, todayIso } from "../../core/format.js";
import { canEditFor, meCid, peut, scopeIds, teamView, uidOf, vueMoi } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { coachName, feu } from "../performance/service.js";
import { actionEnRetard, report } from "./retards.js";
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
  const moi = vueMoi("actions"),
    tva = !moi && teamView("actions"),
    fb = tva ? S.afB || "" : "",
    fs = S.afS || "",
    sc = moi ? [meCid()] : scopeIds(),
    fc = tva ? S.afC || "" : sc.includes(S.afC) ? S.afC : sc.length > 1 ? "" : meCid() || "";
  const late = (a) => actionEnRetard(a, t),
    limite = (a) => a.echeance || addDays(a.week, 4);
  let A = S.actions.filter((a) => a.week === S.aweek && (tva || sc.includes(a.cid)));
  const all = A,
    /* Les retards viennent de toutes les semaines, avec les filtres de personne et de bureau. */
    visibles = S.actions.filter((a) => (tva || sc.includes(a.cid)) && late(a)),
    retards = visibles
      .filter((a) => (!fb || bureauOf(a.cid) === fb) && (!fc || a.cid === fc))
      .sort((x, y) => limite(x).localeCompare(limite(y))),
    courante = S.aweek === monday(t);
  if (fb) A = A.filter((a) => bureauOf(a.cid) === fb);
  if (fs) A = A.filter((a) => a.statut === fs);
  if (fc) A = A.filter((a) => a.cid === fc);
  let h = head(
    "Actions de la semaine",
    `Semaine du ${fr(S.aweek)} au ${fr(addDays(S.aweek, 4))}. Chaque consultant inscrit ses actions, met à jour le statut et joint les liens vers les documents de travail.`,
    `<div class="row"><button type="button" class="btn ghost" data-awk="-7" aria-label="Semaine précédente">‹</button><b>${semaine(S.aweek)}</b><button type="button" class="btn ghost" data-awk="7" aria-label="Semaine suivante">›</button>${S.aweek === monday(todayIso()) ? "" : `<button type="button" class="btn ghost" data-awk="0">Cette semaine</button>`}</div>`,
  );
  const cnt = (s) => all.filter((a) => a.statut === s).length;
  h += `<div class="tiles">${tile("Actions", String(all.length), "", "cette semaine")}${tile("Terminées", String(cnt("Terminé")), "Vert", all.length ? pct(cnt("Terminé") / all.length) : "")}${tile("En cours", String(cnt("En cours")), "Orange", "à terminer")}${tile("Bloquées", String(cnt("Bloqué")), cnt("Bloqué") ? "Rouge" : "", "à débloquer")}${tile("En retard", String(visibles.length), visibles.length ? "Rouge" : "Vert", "toutes semaines")}</div>`;
  let suite = "";
  if (tva)
    suite += `<h2>Par bureau</h2><div class="tw"><table><thead><tr><th>Bureau</th>${ASTAT.map((s) => `<th class="num">${s}</th>`).join("")}<th class="num">Réalisation</th></tr></thead><tbody>${BUREAUX.map(
      (b) => {
        const B = all.filter((a) => bureauOf(a.cid) === b);
        const r = B.length ? B.filter((a) => a.statut === "Terminé").length / B.length : null;
        return `<tr class="click" data-afb="${esc(b)}"><td>${esc(b)}</td>${ASTAT.map((s) => `<td class="num">${B.filter((a) => a.statut === s).length || ""}</td>`).join("")}<td class="num cell-${feu(r, "mois")}">${pct(r)}</td></tr>`;
      },
    ).join("")}</tbody></table></div>`;
  if (!ro)
    suite += `<h2>Nouvelle action</h2><div class="panel"><div class="champs">
    <label>Personne <select id="naC">${S.team
      .filter((c) => (!moi && peut("equipe.ecrire")) || c.id === meCid())
      .map((c) => `<option value="${esc(c.id)}" ${c.id === (fc || meCid()) ? "selected" : ""}>${esc(c.nom)}</option>`)
      .join("")}</select></label>
    <label>Priorité <select id="naP"><option>Normale</option><option>Haute</option><option>Basse</option></select></label>
    <label>Échéance <input type="date" id="naE" value="${esc(addDays(S.aweek, 4))}"></label>
    <label class="large">Action, avec le résultat attendu <input id="naT"></label></div>
    <details class="autres" style="margin-top:18px"><summary>Lien et courriel (facultatif)</summary><div class="champs" style="margin-top:12px">
    <label>Nom du document <input id="naL1"></label><label>Lien du document <input id="naU1" type="url" placeholder="https://"></label>
    <label>Destinataire du courriel <input id="naM" type="email"></label><label>Objet du courriel <input id="naMS"></label></div></details>
    <div class="row" style="margin-top:14px"><button type="button" class="btn" id="naAdd">Ajouter</button><span class="small" id="naMsg" role="status"></span></div></div>`;
  h += `<h2>Liste</h2><div class="toolbar"><select id="afB" aria-label="Bureau" ${tva ? "" : "hidden"}><option value="">Tous les bureaux</option>${BUREAUX.map((b) => `<option ${fb === b ? "selected" : ""}>${esc(b)}</option>`).join("")}</select><select id="afC" aria-label="Personne" ${tva || sc.length > 1 ? "" : "hidden"}><option value="">${tva ? "Tous les consultants" : "Moi et mon équipe"}</option>${S.team
    .filter((c) => tva || sc.includes(c.id))
    .map((c) => `<option value="${esc(c.id)}" ${fc === c.id ? "selected" : ""}>${esc(c.nom)}</option>`)
    .join(
      "",
    )}</select><select id="afS" aria-label="Statut"><option value="">Tous les statuts</option>${ASTAT.map((s) => `<option ${fs === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>`;
  const tableau = (L, dansRetards) =>
    `<div class="tw"><table><thead><tr><th>Action</th><th>Responsable</th><th>Échéance</th><th>Statut</th><th></th></tr></thead><tbody>${L.map(
      (a) => {
        const ro = RO0 || !canEditFor(a.cid);
        return `<tr data-act="${esc(a.id)}"><td style="min-width:200px"><b>${esc(a.titre)}</b>${a.priorite === "Haute" ? ' <span class="pill Rouge">priorité haute</span>' : ""}${late(a) ? ' <span class="pill Rouge">en retard</span>' : ""}${dansRetards ? `<div class="small muted">Semaine du ${fr(a.week)}</div>` : ""}${a.note ? `<div class="small muted">${esc(a.note)}</div>` : ""}${mailBlock(a)}
        ${(a.liens || []).map((l, i) => `<div class="small"><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || "Document")}</a>${ro ? "" : ` <button type="button" class="btn ghost" style="padding:0 6px" data-adel="${i}" title="Retirer ce lien" aria-label="Retirer ce lien">×</button>`}</div>`).join("")}
        ${ro ? "" : `<details class="small" style="margin-top:6px"><summary>Ajouter lien</summary><div class="row" style="gap:4px;margin-top:6px"><input data-al aria-label="Libellé du lien" placeholder="libellé" style="width:90px"><input data-au aria-label="Adresse du lien" placeholder="https://…" style="width:150px"><button type="button" class="btn ghost" style="padding:1px 8px" data-aaddl>Joindre</button></div></details>`}</td>
      <td class="small" style="white-space:nowrap">${esc(coachName(a.cid))}</td><td>${fr(a.echeance)}</td>
      <td><select data-ast aria-label="Statut de l'action" ${ro ? "disabled" : ""}>${ASTAT.map((s) => `<option ${a.statut === s ? "selected" : ""}>${s}</option>`).join("")}</select> ${AFEU[a.statut] ? `<span class="dot" style="background:var(--${AFEU[a.statut] === "Vert" ? "ok" : AFEU[a.statut] === "Orange" ? "warn" : "bad"})"></span>` : ""}</td>
      <td>${ro ? "" : `<input data-anote aria-label="Commentaire" placeholder="commentaire" value="${esc(a.note || "")}" style="width:140px"> <button type="button" class="btn ghost" data-asave>Enregistrer</button> <button type="button" class="btn ghost" data-anext title="Copier l'action dans la prochaine semaine ouverte">Reporter</button> <span class="small" data-amsg></span>`}</td></tr>`;
      },
    ).join("")}</tbody></table></div>`;
  /* Semaine en cours : les retards d'abord, toutes semaines confondues, puis le reste de la semaine. */
  if (courante && retards.length) {
    h += `<section aria-labelledby="acRet"><h3 id="acRet">En retard (${retards.length})</h3>${tableau(retards, true)}</section>`;
    A = A.filter((a) => !late(a));
  }
  if (!A.length)
    h += `<div class="panel empty">Aucune ${courante && retards.length ? "autre " : ""}action pour cette semaine${fb || fs || fc ? " avec ces filtres" : ""}.${ro ? "" : " Ajoutez-en une dans « Nouvelle action »."}</div>`;
  else if (courante && retards.length) h += `<p class="lbl">Cette semaine</p>`;
  for (const b of [...BUREAUX, "Non rattaché"]) {
    const B = A.filter((a) => bureauOf(a.cid) === b).sort((x, y) => (x.echeance || "").localeCompare(y.echeance || ""));
    if (B.length) h += `<h3 style="margin:18px 0 8px">${esc(b)}</h3>${tableau(B)}`;
  }
  return (
    h +
    `<p class="small muted">Les liens de messagerie ouvrent un brouillon prérempli dans Gmail, Outlook ou la messagerie de l'appareil : rien n'est envoyé sans votre clic sur Envoyer. Si un lien ne s'ouvre pas depuis la page, copiez le courriel.</p>` +
    suite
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
        /* Le bureau choisi s'affiche dans la liste, première sous-page. */
        (S.tabs = S.tabs || {}).actions = 0;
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
        const { week, echeance } = report(x);
        const copy = {
          ...x,
          id: ref.id,
          week,
          statut: x.statut === "Terminé" ? "Terminé" : "À faire",
          echeance,
          reportDe: x.id,
          createdAt: new Date().toISOString(),
        };
        x.statut = "Reporté";
        if (await actWrite(copy, tr)) await actWrite(x, tr);
        m.className = "saved";
        m.textContent = `Reportée à la semaine du ${fr(week)}`;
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
