/**
 * Documents et paie · paie
 * Calcul, préparation, production et envoi des documents de paie du mois.
 * Écrit dans paie, settings et journal.
 */
import { $ } from "../../core/dom.js";
import { champsManquants, departementDe, manque } from "../../core/cabinet.js";
import {
  dateDoc,
  daysTo,
  deM,
  esc,
  fcfa,
  fr,
  lastDay,
  longDate,
  moisLab,
  nowIso,
  shiftM,
  todayIso,
} from "../../core/format.js";
import { contratAu } from "../../core/contrat.js";
import { logAct } from "../../core/journal.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { docShell, produce, showDocObj, showManques, signBlock, titre, withRef } from "./generation.js";
import { estModifie, refusValidation, rouvrir } from "./regles-paie.js";
import { kindOf, payables, pset } from "./service.js";
import { effEnd } from "../quotidien/service.js";
import { org } from "../talents/service.js";
import { tile } from "../../ui/indicator-card.js";
import { gmailLink, outlookLink } from "../../ui/mail-links.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { peut } from "../../core/permissions.js";
import { messageErreur } from "../../core/errors.js";

function paidLiv(cid, except) {
  const o = {};
  for (const p of Object.values(S.paie))
    if (p.cid === cid && p.mois !== except)
      (p.livs || []).forEach((l) => {
        o[l.id] = p.mois;
      });
  return o;
}
function payDefaults(cid, m) {
  const k = contratAu(S.rh[cid], lastDay(m)) || {},
    mode = k.modePaie || "Mensuel",
    P = {
      cid,
      mois: m,
      kind: kindOf(k),
      mode,
      periode: k.periode || "mois",
      taux: Number(k.remuneration) || 0,
      jours: "",
      base: 0,
      gains: [],
      livs: [],
      irpp: 0,
      retenues: [],
      avance: 0,
      statut: "Brouillon",
    };
  if (mode === "Mensuel" && P.periode === "mois") {
    const a = m + "-01",
      b = lastDay(m),
      s = k.start && k.start > a ? k.start : a,
      e = effEnd(k) && effEnd(k) < b ? effEnd(k) : b,
      nm = Number(b.slice(8)),
      nj = Math.max(0, Math.round((new Date(e) - new Date(s)) / 864e5) + 1);
    P.base = nj >= nm ? P.taux : Math.round((P.taux * nj) / nm);
    if (nj < nm) P.prorata = nj + " j / " + nm;
  }
  return P;
}
function calcPay(P) {
  const st = pset(),
    G = [];
  if (P.mode === "Par livrable")
    (P.livs || []).forEach((l) =>
      G.push({
        lib: "Livrable validé : " + l.lib,
        base: "",
        taux: "",
        montant: Number(l.montant) || 0,
        cot: true,
        imp: true,
      }),
    );
  else if (P.periode === "jour")
    G.push({
      lib: P.kind === "bulletin" ? "Salaire" : "Honoraires",
      base: `${Number(P.jours) || 0} j`,
      taux: fcfa(P.taux),
      montant: (Number(P.jours) || 0) * (Number(P.taux) || 0),
      cot: true,
      imp: true,
    });
  else
    G.push({
      lib: P.kind === "bulletin" ? "Salaire de base" : "Honoraires du mois",
      base: P.prorata || "",
      taux: P.prorata ? fcfa(P.taux) : "",
      montant: Number(P.base) || 0,
      cot: true,
      imp: true,
    });
  (P.gains || []).forEach((g) =>
    G.push({ lib: g.lib, base: "", taux: "", montant: Number(g.montant) || 0, cot: !!g.cot, imp: !!g.imp }),
  );
  const brut = G.reduce((s, g) => s + g.montant, 0),
    cotisable = G.filter((g) => g.cot).reduce((s, g) => s + g.montant, 0),
    soumis = G.filter((g) => g.imp).reduce((s, g) => s + g.montant, 0);
  const D = [];
  let pat = 0;
  if (P.kind === "bulletin") {
    for (const c of st.cotisations) {
      const as = Math.min(cotisable, Number(c.plafond) || Infinity),
        sal = Math.round((as * (Number(c.ts) || 0)) / 100),
        pp = Math.round((as * (Number(c.tp) || 0)) / 100);
      pat += pp;
      D.push({ lib: c.lib, base: fcfa(as), taux: `${c.ts || 0} %`, montant: sal, pat: pp });
    }
    const cs = D.reduce((s, d) => s + d.montant, 0);
    if (Number(P.irpp))
      D.push({ lib: "Impôt sur le revenu (IRPP)", base: fcfa(soumis - cs), taux: "", montant: Number(P.irpp) });
  } else if (Number(st.tauxRetenue))
    D.push({
      lib: `Retenue à la source (${st.tauxRetenue} %)`,
      base: fcfa(soumis),
      taux: `${st.tauxRetenue} %`,
      montant: Math.round((soumis * Number(st.tauxRetenue)) / 100),
    });
  (P.retenues || []).forEach((r) => D.push({ lib: r.lib, base: "", taux: "", montant: Number(r.montant) || 0 }));
  if (Number(P.avance)) D.push({ lib: "Avance ou acompte déjà versé", base: "", taux: "", montant: Number(P.avance) });
  const ret = D.reduce((s, d) => s + d.montant, 0),
    cotSal = P.kind === "bulletin" ? D.slice(0, st.cotisations.length).reduce((s, d) => s + d.montant, 0) : 0;
  return { G, D, brut, cotisable, soumis, ret, pat, net: brut - ret, netImp: soumis - cotSal };
}
function cumul(P) {
  const y = P.mois.slice(0, 4);
  let b = 0,
    n = 0;
  for (const p of Object.values(S.paie))
    if (p.cid === P.cid && p.mois.slice(0, 4) === y && p.mois < P.mois && p.ref && p.totals) {
      b += p.totals.brut || 0;
      n += p.totals.net || 0;
    }
  const c = calcPay(P);
  return { brut: b + c.brut, net: n + c.net };
}
function genPay(P) {
  const o = org(),
    c = S.team.find((t) => t.id === P.cid) || {},
    k = contratAu(S.rh[P.cid], lastDay(P.mois)) || {},
    X = calcPay(P),
    st = pset(),
    bul = P.kind === "bulletin",
    cu = cumul(P);
  const title = bul ? "Bulletin de paie" : "État d'honoraires";
  const rows = [
    ...X.G.map(
      (g) =>
        `<tr><td>${esc(g.lib)}</td><td class="r">${esc(g.base)}</td><td class="r">${esc(g.taux)}</td><td class="r">${fcfa(g.montant)}</td><td></td>${bul ? "<td></td>" : ""}</tr>`,
    ),
    ...X.D.map(
      (d) =>
        `<tr><td>${esc(d.lib)}</td><td class="r">${esc(d.base)}</td><td class="r">${esc(d.taux)}</td><td></td><td class="r">${fcfa(d.montant)}</td>${bul ? `<td class="r">${d.pat != null ? fcfa(d.pat) : ""}</td>` : ""}</tr>`,
    ),
  ].join("");
  const body = `${titre(title)}<p class="sous-titre">Période : ${esc(moisLab(P.mois))}, du 1<sup>er</sup> au ${dateDoc(lastDay(P.mois))}</p>
  <table class="kv"><tr><td class="k">Employeur</td><td><b>${esc(o.nom)}</b><br>${esc(o.forme)}<br>${esc(o.adresse)}</td><td class="k">${bul ? "Salarié" : "Prestataire"}</td><td><b>${esc(c.civ || "")} ${esc(c.nom || "")}</b><br>Matricule ${esc(P.cid)}${k.poste || c.grade ? ` · ${esc(k.poste || c.grade)}` : ""}<br>${esc(departementDe(c.bureau))}</td></tr>
  <tr><td class="k">Contrat</td><td>${k.type ? esc(k.type) : manque("type de contrat (fiche contractuelle)")}<br>depuis le ${k.start ? dateDoc(k.start) : manque("date de début (fiche contractuelle)")}</td><td class="k">${bul ? "N° CNPS" : "NIF"}</td><td>${k.immat ? esc(k.immat) : manque(bul ? "numéro CNPS (fiche contractuelle)" : "NIF (fiche contractuelle)")}<br>Paiement ${P.mode === "Par livrable" ? "par livrable" : "mensuel"}</td></tr></table>
  <table class="pt"><tr><th>Rubrique</th><th class="r">Base</th><th class="r">Taux</th><th class="r">À payer</th><th class="r">À retenir</th>${bul ? '<th class="r">Part employeur</th>' : ""}</tr>${rows}
  <tr class="tot"><td>Totaux</td><td></td><td></td><td class="r">${fcfa(X.brut)}</td><td class="r">${fcfa(X.ret)}</td>${bul ? `<td class="r">${fcfa(X.pat)}</td>` : ""}</tr></table>
  <div class="net"><span>Net à payer</span><span>${fcfa(X.net)}</span></div>
  <table class="kv"><tr><td class="k">${bul ? "Salaire brut" : "Honoraires bruts"}</td><td>${fcfa(X.brut)}</td>${bul ? `<td class="k">Net imposable</td><td>${fcfa(X.netImp)}</td>` : `<td class="k">Montant soumis à retenue</td><td>${fcfa(X.soumis)}</td>`}</tr>
  <tr><td class="k">Cumul brut ${P.mois.slice(0, 4)}</td><td>${fcfa(cu.brut)}</td><td class="k">Cumul net ${P.mois.slice(0, 4)}</td><td>${fcfa(cu.net)}</td></tr>
  <tr><td class="k">Mode de versement</td><td colspan="3">${st.versement ? esc(st.versement) : manque("mode de versement (paramètres de paie)")}</td></tr></table>
  <p class="mention">Toute réclamation sur ce document est à adresser à la direction avant le ${dateDoc(shiftM(P.mois, 1) + "-" + String(st.reclamation || 5).padStart(2, "0"))}. Conservez ce document.</p>
  ${signBlock(o)}`;
  return {
    title: `${title} ${moisLab(P.mois)} – ${c.nom || P.cid}`,
    html: docShell(title, body, false),
    body,
    hint: "Taux de cotisation, retenue à la source et IRPP : vérifiez-les avec le comptable avant envoi.",
  };
}
function payMail(P) {
  const c = S.team.find((t) => t.id === P.cid) || {},
    lab = P.kind === "bulletin" ? "bulletin de paie" : "état d'honoraires",
    st = pset();
  const su = `${P.kind === "bulletin" ? "Bulletin de paie" : "État d'honoraires"} – ${moisLab(P.mois)}`;
  const body = `Bonjour ${c.nom || ""},\n\nVous trouverez ci-joint votre ${lab} ${deM(P.mois)} (réf. ${P.ref}). Merci de le vérifier et de signaler toute erreur avant le ${longDate(shiftM(P.mois, 1) + "-" + String(st.reclamation || 5).padStart(2, "0"))}.\n\nCordialement,`;
  return { to: c.email || "", su, body };
}
export function vPaie() {
  if (!(S.live && peut("rh"))) return rhOnly("Paie");
  const m = S.pmois || (S.pmois = todayIso().slice(0, 7)),
    st = pset(),
    L = payables(m);
  const doc = (id) => S.paie[id + "_" + m];
  const nProd = L.filter((t) => doc(t.id) && doc(t.id).ref).length,
    nSent = L.filter((t) => doc(t.id) && doc(t.id).envoyeLe).length,
    nVal = L.filter((t) => doc(t.id) && ["Validé", "Produit", "Envoyé"].includes(doc(t.id).statut)).length;
  const dLeft = daysTo(lastDay(m));
  let h = head(
    "Paie",
    `Bulletins de paie (contrats de travail) et états d'honoraires (contrats de prestation), payés au mois ou par livrable validé. Chaque document est numéroté au registre, puis envoyé au consultant par courriel en fin de mois.`,
    `<div class="row"><button type="button" class="btn ghost" data-pm="-1">‹</button><b>${esc(moisLab(m))}</b><button type="button" class="btn ghost" data-pm="1">›</button><button type="button" class="btn ghost" data-pm="0">Mois en cours</button></div>`,
  );
  if (dLeft >= 0 && dLeft <= 5 && nSent < L.length)
    h += `<div class="banner">Fin de mois dans ${dLeft} jour(s) : ${L.length - nSent} document(s) de ${esc(moisLab(m))} restent à envoyer.</div>`;
  {
    const nNew = L.filter((t) => !doc(t.id)).length;
    if (nNew)
      h += `<div class="row" style="margin:0 0 18px"><button type="button" class="btn" id="pAll">Préparer les ${nNew} bulletin(s) manquant(s) de ${esc(moisLab(m))}</button><span id="pAllMsg" class="small muted">Brouillons calculés depuis les fiches contractuelles, au prorata du mois.</span></div>`;
  }
  if (L.some((t) => kindOf(contratAu(S.rh[t.id], lastDay(m))) === "bulletin") && !st.cotisations.length)
    h += `<div class="banner">Aucune cotisation sociale n'est paramétrée : les bulletins sortiront sans retenue CNPS. Renseignez les taux avec votre comptable dans « Paramètres de paie » ci-dessous.</div>`;
  if (L.some((t) => kindOf(contratAu(S.rh[t.id], lastDay(m))) === "honoraires") && !Number(st.tauxRetenue))
    h += `<div class="banner">Le taux de retenue à la source sur les honoraires n'est pas renseigné (« Paramètres de paie »).</div>`;
  h += `<div class="tiles">${tile("À payer ce mois", String(L.length), "", "contrats actifs")}${tile("Validés", `${nVal}/${L.length}`, nVal === L.length && L.length ? "Vert" : "Orange", "montants arrêtés")}${tile("Numérotés", `${nProd}/${L.length}`, nProd === L.length && L.length ? "Vert" : "Orange", "inscrits au registre")}${tile("Envoyés", `${nSent}/${L.length}`, nSent === L.length && L.length ? "Vert" : dLeft <= 5 ? "Rouge" : "Orange", dLeft >= 0 ? `fin du mois dans ${dLeft} j` : "mois écoulé")}</div>`;
  h += `<div class="row" style="margin:6px 0 10px"><button type="button" class="btn ghost" id="pPrep">Préparer les brouillons des contrats mensuels</button><span class="small" id="pPmsg"></span></div>`;
  h += `<div class="tw"><table><thead><tr><th>Consultant</th><th>Document</th><th>Mode</th><th class="num">Brut</th><th class="num">Net</th><th>Statut</th><th>Référence</th><th>Envoyé le</th></tr></thead><tbody>${
    L.map((t) => {
      const k = contratAu(S.rh[t.id], lastDay(m)),
        p = doc(t.id);
      return `<tr class="click" data-psel="${esc(t.id)}"><td><span class="tag">${esc(t.id)}</span> ${esc(t.nom)}</td><td class="small">${kindOf(k) === "bulletin" ? "Bulletin de paie" : "État d'honoraires"}</td><td class="small">${esc(k.modePaie || "Mensuel")}</td><td class="num">${p && p.totals ? fcfa(p.totals.brut) : "–"}</td><td class="num">${p && p.totals ? fcfa(p.totals.net) : "–"}</td><td>${p ? `<span class="pill ${p.statut === "Envoyé" ? "Vert" : p.statut === "Brouillon" ? "Orange" : ""}">${esc(p.statut)}</span>` : '<span class="muted">à préparer</span>'}</td><td class="small">${p && p.ref ? esc(p.ref) : ""}</td><td>${p && p.envoyeLe ? fr(p.envoyeLe) : ""}</td></tr>`;
    }).join("") ||
    `<tr><td colspan="8" class="muted">Aucun contrat actif sur ce mois (renseignez les fiches dans Contrats).</td></tr>`
  }</tbody></table></div>`;
  const cid = S.psel && L.some((t) => t.id === S.psel) ? S.psel : null;
  if (cid) {
    const id = cid + "_" + m;
    if (!S.pdraft || S.pdraft.cid !== cid || S.pdraft.mois !== m)
      S.pdraft = JSON.parse(JSON.stringify(S.paie[id] || payDefaults(cid, m)));
    const P = S.pdraft,
      k = contratAu(S.rh[cid], lastDay(m)),
      c = S.team.find((t) => t.id === cid),
      X = calcPay(P),
      bul = P.kind === "bulletin",
      n = (id_, v, ex = "") => `<input id="${id_}" type="number" min="0" value="${esc(v ?? "")}" ${ex}>`;
    h += `<h2>${esc(c.nom)} · ${bul ? "bulletin de paie" : "état d'honoraires"} ${esc(deM(m))}</h2><div class="grid2"><div class="panel"><p class="small muted" style="margin-top:0">${esc(k.type || "")} · paiement ${P.mode === "Par livrable" ? "par livrable" : "mensuel"}${P.mode === "Mensuel" ? ` · ${fcfa(P.taux)} par ${esc(P.periode)}` : ""}. Ces données viennent de la fiche contractuelle.</p><dl class="diag">`;
    if (P.mode === "Par livrable") {
      const paid = paidLiv(cid, m);
      h += `<dt>Livrables validés ce mois</dt><dd>${
        (k.livrables || []).length
          ? (k.livrables || [])
              .map((l) => {
                const on = (P.livs || []).find((x) => x.id === l.id);
                return paid[l.id]
                  ? `<div class="small muted">✓ ${esc(l.lib)} · ${fcfa(l.montant)} · payé en ${esc(moisLab(paid[l.id]))}</div>`
                  : `<div class="row" style="gap:6px"><label class="row" style="gap:4px"><input type="checkbox" data-pliv="${esc(l.id)}" ${on ? "checked" : ""}> ${esc(l.lib)} · ${fcfa(l.montant)}${l.echeance ? ` · échéance ${fr(l.echeance)}` : ""}</label> validé le <input type="date" data-plivd="${esc(l.id)}" value="${esc((on && on.valideLe) || "")}"></div>`;
              })
              .join("")
          : '<span class="err">Aucun livrable dans la fiche contractuelle.</span>'
      }</dd>`;
    } else if (P.periode === "jour") h += `<dt>Jours prestés</dt><dd>${n("pJours", P.jours)} × ${fcfa(P.taux)}</dd>`;
    else h += `<dt>${bul ? "Salaire de base" : "Honoraires du mois"}</dt><dd>${n("pBase", P.base)} FCFA</dd>`;
    h += `<dt>Primes, indemnités, frais</dt><dd>${(P.gains || []).map((g, i) => `<div class="row" style="gap:6px;margin-bottom:4px"><input data-pg="${i}" data-k="lib" value="${esc(g.lib)}" placeholder="libellé"><input data-pg="${i}" data-k="montant" type="number" min="0" value="${esc(g.montant)}" style="width:120px">${bul ? `<label class="small"><input type="checkbox" data-pg="${i}" data-k="cot" ${g.cot ? "checked" : ""}> cotisable</label><label class="small"><input type="checkbox" data-pg="${i}" data-k="imp" ${g.imp ? "checked" : ""}> imposable</label>` : `<label class="small"><input type="checkbox" data-pg="${i}" data-k="imp" ${g.imp ? "checked" : ""}> soumis à retenue</label>`}<button type="button" class="btn ghost" data-pgdel="${i}">×</button></div>`).join("")}<button type="button" class="btn ghost" id="pGadd">+ ligne</button></dd>`;
    if (bul)
      h += `<dt>IRPP du mois</dt><dd>${n("pIrpp", P.irpp)} FCFA <span class="small muted">montant calculé selon le barème en vigueur, saisi par le comptable</span></dd>`;
    h += `<dt>Autres retenues</dt><dd>${(P.retenues || []).map((r, i) => `<div class="row" style="gap:6px;margin-bottom:4px"><input data-pr="${i}" data-k="lib" value="${esc(r.lib)}" placeholder="libellé"><input data-pr="${i}" data-k="montant" type="number" min="0" value="${esc(r.montant)}" style="width:120px"><button type="button" class="btn ghost" data-prdel="${i}">×</button></div>`).join("")}<button type="button" class="btn ghost" id="pRadd">+ retenue</button></dd>
      <dt>Avance déjà versée</dt><dd>${n("pAv", P.avance)} FCFA</dd></dl></div>
      <div class="panel"><h3 style="margin-top:0">Calcul</h3><dl class="diag"><dt>${bul ? "Brut" : "Honoraires bruts"}</dt><dd>${fcfa(X.brut)}</dd>${X.D.map((d) => `<dt>${esc(d.lib)}</dt><dd>− ${fcfa(d.montant)}</dd>`).join("")}<dt><b>Net à payer</b></dt><dd><b>${fcfa(X.net)}</b></dd>${bul ? `<dt>Charges employeur</dt><dd>${fcfa(X.pat)}</dd>` : ""}</dl>
      <p class="small">Statut : <b>${esc(P.statut)}</b>${P.preparePar ? ` · préparé par ${esc(P.preparePar === S.uid ? "vous" : "un autre éditeur")}` : ""}${P.validePar ? ` · validé par ${esc(P.validePar === S.uid ? "vous" : "un autre éditeur")}` : ""}${P.ref ? ` · réf. ${esc(P.ref)}` : ""}${P.envoyeLe ? ` · envoyé le ${fr(P.envoyeLe)}` : ""}</p>
      <div class="row"><button type="button" class="btn ghost" id="pSave">Enregistrer</button><button type="button" class="btn ghost" id="pVal" ${P.preparePar === S.uid && !peut("signer") ? 'disabled title="Double validation : une autre personne doit valider"' : ""}>Valider les montants</button><button type="button" class="btn" id="pGen" ${["Validé", "Produit", "Envoyé"].includes(P.statut) ? "" : "disabled"}>Produire le document</button><span class="small" id="pMsg"></span></div>
      ${
        P.ref
          ? (() => {
              const ml = payMail(P);
              return `<div class="lbl" style="margin-top:12px">Envoi au consultant</div>${ml.to ? `<p class="small" style="margin:4px 0">À <span class="tag">${esc(ml.to)}</span> · objet « ${esc(ml.su)} ». Le courriel ne contient aucun montant. Téléchargez d'abord le document, puis joignez-le au brouillon : <a href="${esc(gmailLink(ml.to, ml.su, ml.body))}" target="_blank" rel="noopener">Gmail</a> · <a href="${esc(outlookLink(ml.to, ml.su, ml.body))}" target="_blank" rel="noopener">Outlook</a> · <a href="mailto:${esc(ml.to)}?subject=${encodeURIComponent(ml.su)}&body=${encodeURIComponent(ml.body)}">Messagerie de l'appareil</a></p>` : `<p class="err small">Adresse du consultant manquante : renseignez-la dans Équipe.</p>`}
        <div class="row"><button type="button" class="btn ghost" id="pDoc">Rouvrir le document</button><label class="small">Envoyé le <input type="date" id="pSentD" value="${esc(P.envoyeLe || todayIso())}"></label><button type="button" class="btn ghost" id="pSent">Marquer comme envoyé</button></div>`;
            })()
          : ""
      }
      ${P.ref ? `<p class="small muted">Toute modification après numérotation demande de produire un nouveau document, avec une nouvelle référence.</p>` : ""}</div></div>`;
  }
  const cot = st.cotisations.map((c) => [c.lib, c.ts, c.tp, c.plafond || ""].join(" ; ")).join("\n");
  h += `<details class="mod" style="margin-top:16px"><summary><span class="t">Paramètres de paie</span><span class="muted small">taux à fixer avec le comptable</span></summary><div class="modbody">
    <div class="full"><div class="lbl">Cotisations sociales (bulletins) : une par ligne, « libellé ; taux salarial % ; taux employeur % ; plafond mensuel facultatif »</div><textarea id="psCot" style="width:100%" placeholder="libellé ; taux salarial ; taux employeur ; plafond">${esc(cot)}</textarea></div>
    <div><div class="lbl">Retenue à la source sur honoraires (%)</div><input id="psRet" type="number" min="0" step="0.1" value="${esc(st.tauxRetenue)}"></div>
    <div><div class="lbl">Jour du rappel de paie (chaque mois)</div><input id="psRap" type="number" min="1" max="28" value="${esc(st.rappel || 25)}"></div>
    <div><div class="lbl">Jour limite de réclamation (mois suivant)</div><input id="psRec" type="number" min="1" max="28" value="${esc(st.reclamation)}"></div>
    <div class="full"><div class="lbl">Mode de versement imprimé sur les documents</div><input id="psVer" value="${esc(st.versement)}" style="width:100%" placeholder="ex. virement bancaire, mobile money"></div>
    <div class="full row"><button type="button" class="btn ghost" id="psSave">Enregistrer les paramètres</button><span class="small" id="psMsg"></span></div></div></details>`;
  return h + `<div id="docOut"></div>`;
}
function readPay() {
  const P = S.pdraft;
  if (!P) return P;
  const v = (id) => {
    const x = $("#" + id);
    return x ? x.value : undefined;
  };
  if ($("#pBase")) P.base = Number(v("pBase")) || 0;
  if ($("#pJours")) P.jours = v("pJours");
  if ($("#pIrpp")) P.irpp = Number(v("pIrpp")) || 0;
  if ($("#pAv")) P.avance = Number(v("pAv")) || 0;
  document.querySelectorAll("[data-pg]").forEach((x) => {
    const g = P.gains[Number(x.dataset.pg)];
    if (!g) return;
    const k = x.dataset.k;
    g[k] = x.type === "checkbox" ? x.checked : k === "montant" ? Number(x.value) || 0 : x.value;
  });
  document.querySelectorAll("[data-pr]").forEach((x) => {
    const r = P.retenues[Number(x.dataset.pr)];
    if (!r) return;
    const k = x.dataset.k;
    r[k] = k === "montant" ? Number(x.value) || 0 : x.value;
  });
  if (document.querySelector("[data-pliv]")) {
    const k = S.rh[P.cid] || {};
    P.livs = [...document.querySelectorAll("[data-pliv]")]
      .filter((x) => x.checked)
      .map((x) => {
        const l = (k.livrables || []).find((y) => y.id === x.dataset.pliv) || {};
        const d = document.querySelector(`[data-plivd="${CSS.escape(x.dataset.pliv)}"]`);
        return { id: l.id, lib: l.lib, montant: Number(l.montant) || 0, valideLe: d ? d.value : "" };
      });
  }
  return P;
}
async function prepAll() {
  const m = S.pmois || todayIso().slice(0, 7),
    L = payables(m).filter((t) => !S.paie[t.id + "_" + m]),
    out = $("#pAllMsg");
  let ok = 0,
    skip = [];
  for (const t of L) {
    const P = payDefaults(t.id, m);
    if (P.mode === "Par livrable") {
      skip.push(t.nom);
      continue;
    }
    const X = calcPay(P);
    P.preparePar = S.uid;
    P.totals = { brut: X.brut, net: X.net, ret: X.ret, pat: X.pat };
    P.updatedAt = new Date().toISOString();
    P.auto = true;
    try {
      await S.db.doc("paie/" + t.id + "_" + m).set(JSON.parse(JSON.stringify(P)));
      ok++;
    } catch (e) {}
  }
  logAct("paie", `${moisLab(m)} · préparation groupée de ${ok} bulletin(s)`, "");
  if (out) {
    out.className = "saved";
    out.textContent = `${ok} bulletin(s) préparé(s) en brouillon${skip.length ? `. À faire à la main (paiement par livrable) : ${skip.join(", ")}` : ""}. Vérifiez puis validez chaque bulletin.`;
  }
}
/** Enregistre le bulletin à l'écran ; « valider » arrête en plus ses montants. */
async function savePay(valider) {
  const saisie = readPay(),
    P = { ...saisie },
    m = $("#pMsg");
  if (P.mode === "Par livrable" && (P.livs || []).some((l) => !l.valideLe)) {
    m.className = "err";
    m.textContent = "Indiquez la date de validation de chaque livrable coché.";
    return false;
  }
  const X = calcPay(P);
  if (X.net < 0) {
    m.className = "err";
    m.textContent = "Le net est négatif : vérifiez les retenues.";
    return false;
  }
  const totaux = { brut: X.brut, net: X.net, ret: X.ret, pat: X.pat },
    enregistre = S.paie[P.cid + "_" + P.mois],
    modifie = estModifie(P, totaux, enregistre),
    ancienneRef = P.ref;
  if (valider) {
    const refus = refusValidation({ modifie, preparePar: P.preparePar, uid: S.uid, signataire: peut("signer") });
    if (refus) {
      m.className = "err";
      m.textContent = refus;
      return false;
    }
    if (!modifie && P.statut !== "Brouillon") {
      m.className = "small";
      m.textContent = "Montants déjà validés.";
      return false;
    }
    if (modifie) Object.assign(P, rouvrir(P));
    P.statut = "Validé";
    P.validePar = S.uid;
    P.valideLe = nowIso();
  } else {
    if (!modifie && P.preparePar) {
      m.className = "small";
      m.textContent = "Aucune modification à enregistrer.";
      return false;
    }
    Object.assign(P, rouvrir(P));
    P.preparePar = S.uid;
  }
  const remplacee = ancienneRef && !P.ref ? ` · ${ancienneRef} remplacé` : "";
  P.totals = totaux;
  P.updatedAt = new Date().toISOString();
  try {
    await S.db.doc("paie/" + P.cid + "_" + P.mois).set(JSON.parse(JSON.stringify(P)));
    logAct(
      "paie",
      `${moisLab(P.mois)} · ${valider ? "validation" : "préparation"} · net ${fcfa(X.net)}${remplacee}`,
      P.cid,
    );
    Object.assign(saisie, P);
    m.className = "saved";
    m.textContent = valider
      ? "Montants validés"
      : remplacee
        ? "Enregistré : bulletin à revalider, puis à produire sous une nouvelle référence."
        : "Enregistré";
    return true;
  } catch (e) {
    m.className = "err";
    m.textContent = messageErreur(e, "Réservé à la direction.");
    return false;
  }
}
export function bindPaie() {
  document.querySelectorAll("[data-pm]").forEach(
    (b) =>
      (b.onclick = () => {
        const n = Number(b.dataset.pm);
        S.pmois = n === 0 ? todayIso().slice(0, 7) : shiftM(S.pmois, n);
        S.pdraft = null;
        render();
      }),
  );
  document.querySelectorAll("[data-psel]").forEach(
    (el) =>
      (el.onclick = () => {
        S.psel = el.dataset.psel;
        S.pdraft = null;
        render();
      }),
  );
  const re = () => {
    readPay();
    render();
  };
  document
    .querySelectorAll("#pBase,#pJours,#pIrpp,#pAv,[data-pg],[data-pr],[data-pliv],[data-plivd]")
    .forEach((x) => (x.onchange = re));
  const ga = $("#pGadd");
  if (ga)
    ga.onclick = () => {
      const P = readPay();
      P.gains.push({ lib: "", montant: 0, cot: P.kind === "bulletin", imp: true });
      render();
    };
  const ra = $("#pRadd");
  if (ra)
    ra.onclick = () => {
      const P = readPay();
      P.retenues.push({ lib: "", montant: 0 });
      render();
    };
  document.querySelectorAll("[data-pgdel]").forEach(
    (b) =>
      (b.onclick = () => {
        const P = readPay();
        P.gains.splice(Number(b.dataset.pgdel), 1);
        render();
      }),
  );
  document.querySelectorAll("[data-prdel]").forEach(
    (b) =>
      (b.onclick = () => {
        const P = readPay();
        P.retenues.splice(Number(b.dataset.prdel), 1);
        render();
      }),
  );
  const sv = $("#pSave");
  if (sv) sv.onclick = () => savePay(false);
  const vl = $("#pVal");
  if (vl)
    vl.onclick = async () => {
      if (await savePay(true)) render();
    };
  const gn = $("#pGen");
  if (gn)
    gn.onclick = () => {
      const P = readPay(),
        c = S.team.find((t) => t.id === P.cid) || {};
      if (estModifie(P, calcPay(P), S.paie[P.cid + "_" + P.mois])) {
        $("#pMsg").className = "err";
        $("#pMsg").textContent =
          "Les montants ont changé depuis la validation : enregistrez-les et faites-les valider avant de produire le document.";
        return;
      }
      produce(
        { type: P.kind, cid: P.cid, nom: c.nom, civ: c.civ, date: lastDay(P.mois), objet: moisLab(P.mois) },
        () => genPay(P),
        async (ref) => {
          P.ref = ref;
          P.statut = "Produit";
          P.envoyeLe = "";
          const X = calcPay(P);
          P.totals = { brut: X.brut, net: X.net, ret: X.ret, pat: X.pat };
          await S.db.doc("paie/" + P.cid + "_" + P.mois).set(JSON.parse(JSON.stringify(P)));
        },
      );
    };
  const pd = $("#pDoc");
  if (pd)
    pd.onclick = () => {
      const P = S.paie[S.pdraft.cid + "_" + S.pdraft.mois] || S.pdraft,
        c = S.team.find((t) => t.id === P.cid) || {},
        build = () => genPay(P),
        d = withRef(P.ref, build),
        manquent = champsManquants(d.body);
      /* Un bulletin déjà numéroté ne se rouvre pas avec des trous (identité effacée depuis, par exemple). */
      if (manquent.length) showManques(d, manquent);
      else
        showDocObj(
          d,
          {
            meta: { type: P.kind, cid: P.cid, nom: c.nom, civ: c.civ, date: lastDay(P.mois), objet: moisLab(P.mois) },
            build,
          },
          P.ref,
        );
    };
  const ps = $("#pSent");
  if (ps)
    ps.onclick = async () => {
      /* L'envoi porte sur le bulletin enregistré, pas sur une saisie en cours. */
      const P = JSON.parse(JSON.stringify(S.paie[S.pdraft.cid + "_" + S.pdraft.mois] || S.pdraft));
      P.envoyeLe = $("#pSentD").value || todayIso();
      P.statut = "Envoyé";
      try {
        await S.db.doc("paie/" + P.cid + "_" + P.mois).set(JSON.parse(JSON.stringify(P)));
        logAct("paie", `${moisLab(P.mois)} · envoyé le ${fr(P.envoyeLe)}`, P.cid);
        S.pdraft = P;
        render();
      } catch (e) {
        $("#pMsg").className = "err";
        $("#pMsg").textContent = messageErreur(e, "Réservé à la direction.");
      }
    };
  const pp = $("#pPrep");
  if (pp)
    pp.onclick = async () => {
      const m = S.pmois,
        msg = $("#pPmsg");
      let n = 0;
      try {
        for (const t of payables(m)) {
          const k = S.rh[t.id];
          if ((k.modePaie || "Mensuel") !== "Mensuel" || S.paie[t.id + "_" + m]) continue;
          const P = payDefaults(t.id, m),
            X = calcPay(P);
          P.preparePar = S.uid;
          P.updatedAt = new Date().toISOString();
          P.totals = { brut: X.brut, net: X.net, ret: X.ret, pat: X.pat };
          await S.db.doc("paie/" + t.id + "_" + m).set(P);
          n++;
        }
        msg.className = "saved";
        msg.textContent = `${n} brouillon(s) créé(s). Les contrats par livrable se préparent un par un.`;
      } catch (e) {
        msg.className = "err";
        msg.textContent = messageErreur(e, "Réservé à la direction.");
      }
    };
  const pss = $("#psSave");
  if (pss)
    pss.onclick = async () => {
      const m = $("#psMsg");
      const cot = $("#psCot")
        .value.split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => {
          const [lib, ts, tp, pl] = s.split(";").map((x) => (x || "").trim());
          return {
            lib,
            ts: Number(String(ts).replace(",", ".")) || 0,
            tp: Number(String(tp).replace(",", ".")) || 0,
            plafond: Number(String(pl || "").replace(/[^\d]/g, "")) || "",
          };
        });
      const paie = {
        cotisations: cot,
        tauxRetenue: $("#psRet").value,
        reclamation: Number($("#psRec").value) || 5,
        rappel: Number($("#psRap").value) || 25,
        versement: $("#psVer").value.trim(),
      };
      try {
        await S.db.doc("settings/main").update({ paie });
        logAct("param", "Paramètres de paie modifiés");
        m.className = "saved";
        m.textContent = "Paramètres enregistrés";
      } catch (e) {
        m.className = "err";
        m.textContent = messageErreur(e, "Réservé à la direction.");
      }
    };
}

/** Bouton « préparer tous les documents du mois ». */
export function bindPreparerPaie() {
  const pa = $("#pAll");
  if (pa) pa.onclick = prepAll;
}
