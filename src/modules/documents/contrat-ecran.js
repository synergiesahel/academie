/**
 * Documents et paie · production d'un contrat ou d'un avenant
 * Le modèle vient de la base (collection « modeles »). Ce que la fiche contractuelle et
 * l'identité ne disent pas se saisit ici, et reste dans la fiche (rh/<cid>, champ contrat).
 * Tant qu'une information manque ou qu'une règle n'est pas tenue, le document n'est pas produit.
 */
import { champsManquants, signataireParDefaut } from "../../core/cabinet.js";
import { contratAu } from "../../core/contrat.js";
import { $ } from "../../core/dom.js";
import { messageErreur } from "../../core/errors.js";
import { addDays, esc, fr, pluriel, todayIso } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { S } from "../../core/state.js";
import { session } from "../../core/store.js";
import { org } from "../talents/service.js";
import { blocages, condition, corps, MODELE_DE, valeurs } from "./contrat-modele.js";
import { docShell, REGT, showDocObj, titre } from "./generation.js";

const ID = "ct_",
  modeleDe = async (cle) => (await S.db.doc("modeles/" + cle).get()).data();

/** Contrat sans personne de l'équipe (entreprise) : sa saisie ne dure que le temps de la visite. */
const SANS_FICHE = "entreprise";
const ecrireSaisie = async (cid, contrat) => {
  if (cid === SANS_FICHE) S.contratEntreprise = { ...S.contratEntreprise, ...contrat };
  else await S.db.doc("rh/" + cid).update({ contrat });
};
const saisieDe = (cid) => (cid === SANS_FICHE ? S.contratEntreprise : (S.rh[cid] || {}).contrat) || {};

function message(out, titreDoc, texte) {
  S.lastDoc = null;
  S.docOuvert = null;
  out.innerHTML = `<h2>${esc(titreDoc)}</h2><div class="banner info" role="status"><span>${texte}</span></div>`;
  out.scrollIntoView();
}

/* Un renouvellement qui change de type (CDI, consultant) ou qui prolonge une mission est un nouveau contrat. */
function ficheDe(kind, cid) {
  const k = S.rh[cid] || {};
  if (kind !== "avenant") return { kind, k };
  const meme = k.type === "Contrat à durée déterminée" && k.renewForme !== "CDI" && (k.renewType || k.type) === k.type;
  return meme || !k.end
    ? { kind, k }
    : { kind: "contrat", k: { ...contratAu(k, addDays(k.end, 1)), clauses: k.clauses } };
}

/** Ouvre la production d'un contrat : aperçu si tout est renseigné, sinon formulaire. */
export async function showContrat(demande, cid, { formulaire = false, defiler = true } = {}) {
  const out = $("#docOut");
  if (!out) return;
  const { kind, k } = cid === SANS_FICHE ? { kind: demande, k: {} } : ficheDe(demande, cid),
    cle = cid === SANS_FICHE ? "prestation" : kind === "avenant" ? "avenant" : MODELE_DE[k.type];
  if (!cle)
    return message(
      out,
      REGT[kind],
      "Choisissez d'abord le type de contrat dans la fiche contractuelle, puis enregistrez-la.",
    );
  const modele = await modeleDe(cle),
    inclus = { avenant: await modeleDe("avenant") };
  if (!modele)
    return message(
      out,
      REGT[kind],
      "Le modèle de ce contrat n'est pas encore installé dans l'Académie : demandez le modèle validé à la direction.",
    );
  const c = S.team.find((t) => t.id === cid) || {},
    sig = signataireParDefaut({ annu: S.annu, acces: S.acces, team: S.team });
  const contexte = () => ({
    k,
    c,
    o: org(),
    ref: S.docRef,
    aujourdhui: todayIso(),
    saisie: saisieDe(cid),
    estSignataire: !!(sig && sig.cid === cid),
    contratInitial: S.registre
      .filter((r) => r.type === "contrat" && r.cid === cid && cid !== SANS_FICHE)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .at(-1),
  });
  const nomPartie = () => c.nom || saisieDe(cid).denomination || "entreprise";
  const build = () => {
    const ctx = contexte(),
      V = valeurs(cle, modele, ctx),
      body = titre(modele.titre) + corps(modele, V, ctx, { inclus });
    const t = `${modele.titre} – ${nomPartie()}${S.docRef ? " – " + S.docRef.replace(/\//g, "-") : ""}`;
    return { title: t, html: docShell(t, body), body };
  };
  const ouvrirFormulaire = () => showContrat(demande, cid, { formulaire: true });
  const controles = { html: () => listeControles(modele, cid), lier: () => lierControles(cid) };
  const ctx = contexte(),
    V = valeurs(cle, modele, ctx),
    d = build(),
    regles = blocages(cle, V, ctx),
    manquent = champsManquants(d.body);
  if (!formulaire && !regles.length && !manquent.length) {
    const meta = {
      type: kind,
      cid: cid === SANS_FICHE ? "" : cid,
      nom: nomPartie(),
      civ: c.civ,
      objet: `${modele.titre}, modèle ${modele.version}`,
    };
    return showDocObj(d, { meta, build, completer: ouvrirFormulaire, controles }, null, !defiler);
  }

  /* ---------- Formulaire ---------- */
  S.lastDoc = null;
  S.docOuvert = { vue: S.view, cid, rouvrir: () => showContrat(demande, cid, { formulaire: true, defiler: false }) };
  const visibles = modele.champs.filter((f) => !f.si || condition(f.si, V.v)),
    libelles = new Set(modele.champs.map((f) => f.lib.toLowerCase())),
    ailleurs = manquent.filter((m) => !libelles.has(m.toLowerCase())),
    groupes = [...new Set(visibles.map((f) => f.g))],
    vide = (f) => !String(V.v[f.id] ?? "").trim() && manquent.some((m) => m.toLowerCase() === f.lib.toLowerCase());
  const champ = (f) => {
    const id = ID + f.id,
      x = V.v[f.id] ?? "",
      aide = f.aide ? ` <span class="small muted">${esc(f.aide)}</span>` : "",
      attr = `id="${id}" aria-label="${esc(f.lib)}"`;
    const saisie =
      f.t === "choix"
        ? `<select ${attr}>${x ? "" : `<option value="">choisir</option>`}${f.c.map((o) => `<option ${o === x ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : f.t === "long"
          ? `<textarea ${attr} rows="${String(x).split("\n").length + 1}">${esc(x)}</textarea>`
          : `<input ${attr} type="${f.t === "date" ? "date" : f.t === "nombre" ? "number" : "text"}" value="${esc(x)}"${f.t === "date" ? "" : ' style="width:100%"'}>`;
    return `<dt>${esc(f.lib)}</dt><dd>${saisie}${aide}</dd>`;
  };
  const n = regles.length + manquent.length;
  out.innerHTML = `<h2>${esc(d.title)}</h2>${
    n
      ? `<div class="banner" role="status"><div><p style="margin:0 0 6px"><b>${pluriel(n, "point")} avant l'aperçu.</b> Les rubriques ouvertes ci-dessous sont à compléter.</p>${
          regles.length || ailleurs.length
            ? `<ul style="margin:0 0 0 18px;padding:0">${[...regles, ...ailleurs].map((x) => `<li>${esc(x.charAt(0).toUpperCase() + x.slice(1))}</li>`).join("")}</ul>`
            : ""
        }</div></div>`
      : ""
  }${ailleurs.some((m) => /identité de l'employeur|signataire|cabinet/.test(m)) && document.getElementById("orgIdent") ? `<div class="row" style="margin-bottom:10px"><button type="button" class="btn ghost" id="ctIdent">Compléter l'identité</button></div>` : ""}<div id="ctForm">${groupes
    .map((g) => {
      const F = visibles.filter((f) => f.g === g),
        reste = F.filter(vide).length;
      return `<details class="mod" ${reste ? "open" : ""}><summary><span class="t">${esc(g)}</span><span class="muted small">${reste ? `${reste} à compléter` : "complet"}</span></summary><div class="panel"><dl class="diag">${F.map(champ).join("")}</dl></div></details>`;
    })
    .join(
      "",
    )}</div><div class="row" style="margin:12px 0"><button type="button" class="btn" id="ctOk">Enregistrer</button><span class="small" id="ctMsg" role="status"></span></div><p class="small muted">${
    cid === SANS_FICHE
      ? "Cette saisie reste sur cette page : elle se perd si vous fermez l'Académie avant de numéroter."
      : "Le poste, les dates, la rémunération et le lieu de travail viennent de la fiche contractuelle."
  } Modèle ${esc(modele.version)} du ${fr(modele.maj)}.</p>${controles.html()}`;
  controles.lier();
  const ident = $("#ctIdent");
  if (ident)
    ident.onclick = () => {
      const det = document.getElementById("orgIdent");
      det.open = true;
      det.scrollIntoView();
    };
  $("#ctOk").onclick = async () => {
    const m = $("#ctMsg"),
      contrat = {};
    for (const f of visibles) {
      const x = document.getElementById(ID + f.id).value.trim();
      if (x !== String(V.v[f.id] ?? "").trim() || saisieDe(cid)[f.id] !== undefined) contrat[f.id] = x;
    }
    $("#ctOk").disabled = true;
    try {
      await ecrireSaisie(cid, contrat);
      if (cid !== SANS_FICHE) logAct("contrat", `Informations du contrat · ${modele.titre}`, cid);
      S.dirty = false;
      if (cid !== SANS_FICHE) S.rh[cid] = { ...S.rh[cid], contrat: { ...saisieDe(cid), ...contrat } };
      await showContrat(demande, cid);
    } catch (e) {
      $("#ctOk").disabled = false;
      m.className = "err";
      m.textContent = messageErreur(e, "Enregistrement refusé : réservé à l'administration.");
    }
  };
  if (defiler) out.scrollIntoView();
}

/* ---------- Contrôles avant signature ---------- */
/* Page interne du modèle : elle reste à l'écran et ne s'imprime pas avec le contrat. */
function listeControles(modele, cid) {
  const L = modele.controles || [];
  if (!L.length) return "";
  const faits = saisieDe(cid).controles || {},
    n = L.filter((x) => faits[x.point]).length;
  return `<details class="mod" id="ctControles" ${S.controlesOuverts ? "open" : ""}><summary><span class="t">Contrôles avant signature</span><span class="muted small">${n} sur ${L.length}</span></summary><div class="panel"><ul class="controles">${L.map(
    (x) =>
      `<li><label><input type="checkbox" data-ctl="${esc(x.point)}" ${faits[x.point] ? "checked" : ""}> <span><b>${esc(x.point)}</b>${faits[x.point] ? ` <span class="small muted">${esc(faits[x.point])}</span>` : ""}<br><span class="small">${esc(x.regle)}</span></span></label></li>`,
  ).join("")}</ul><span class="small" id="ctlMsg" role="status"></span></div></details>`;
}
function lierControles(cid) {
  const boite = document.getElementById("ctControles");
  if (!boite) return;
  boite.ontoggle = () => (S.controlesOuverts = boite.open);
  boite.querySelectorAll("[data-ctl]").forEach(
    (x) =>
      (x.onchange = async () => {
        const fait = x.checked ? `${fr(todayIso())}, ${session.NOM || "administration"}` : "",
          controles = { ...saisieDe(cid).controles, [x.dataset.ctl]: fait };
        try {
          await ecrireSaisie(cid, { controles });
          if (cid !== SANS_FICHE) S.rh[cid] = { ...S.rh[cid], contrat: { ...saisieDe(cid), controles } };
          boite.querySelector("summary .small").textContent =
            `${Object.values(controles).filter(Boolean).length} sur ${boite.querySelectorAll("[data-ctl]").length}`;
        } catch (e) {
          x.checked = !x.checked;
          const m = $("#ctlMsg");
          m.className = "err";
          m.textContent = messageErreur(e, "Enregistrement refusé : réservé à l'administration.");
        }
      }),
  );
}
