/**
 * Documents et paie · signature
 * Validation des documents numérotés par la gérante, ou par la personne à qui
 * elle a délégué sa signature ; import de l'image de la signature et
 * délégation (gérante seule) ; journal des signatures (gérante seule).
 * Écrit dans edites, secure/signature et delegation. La base contrôle chaque
 * écriture et tient le journal (docs/DROITS.md, migration 20261220160000).
 */
import { $ } from "../../core/dom.js";
import { esc, fr, longDate, todayIso } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { peut } from "../../core/permissions.js";
import { render } from "../../core/router.js";
import {
  SIGIMG,
  apposer,
  delegationActive,
  documentsEnAttente,
  estEnCours,
  idEdite,
  maDelegation,
  maValidation,
  peutValiderDocument,
} from "../../core/signature.js";
import { S } from "../../core/state.js";
import { recevoir } from "../../core/store.js";
import { sb } from "../../core/supabase.js";
import { tile } from "../../ui/indicator-card.js";
import { head, rhOnly } from "../../ui/page-header.js";
import { org } from "../talents/service.js";
import { REGT, corriger, modifier } from "./generation.js";
import { retouchable, retoucher } from "./retouche.js";

/* L'image est réduite à 600 pixels de large, le fond clair devient transparent. */
const LARGEUR = 600,
  MAX_OCTETS = 400000;
const jour = (iso) => (iso ? fr(String(iso).slice(0, 10)) : "");
const lib = (e) => e.titre || REGT[e.type] || e.type || "Document";
let journal = null;

function ligneDoc(e, bouton) {
  const p = e.prepare || {};
  return `<tr ${S.sigSel === idEdite(e.ref) ? 'aria-current="true"' : ""}><td><span class="tag">${esc(e.ref)}</span></td><td>${esc(lib(e))}</td><td>${esc(e.nom || "")}</td><td class="small">${esc(p.nom || "")}</td><td class="small">${jour(p.at)}</td><td>${bouton}</td></tr>`;
}
function apercu(e) {
  const v = maValidation(peut("signer"));
  return `<div class="panel" id="sigPanel"><h3 style="margin-top:0">${esc(lib(e))} · ${esc(e.nom || "")} · ${esc(e.ref)}</h3>
  <p class="small">Aperçu du document tel qu'il sera édité après votre validation${v && v.delegation ? ", avec la mention « Pour la gérante et par délégation »" : ""}${v && v.image ? ", avec l'image de la signature" : ", sans image de signature"}.</p>
  <iframe id="sigFrame" title="Aperçu du document validé" sandbox="allow-same-origin" style="width:100%;height:560px;border:1px solid var(--line);border-radius:8px;background:#fff"></iframe>
  <div class="row" style="margin-top:10px"><button type="button" class="btn" id="sigOk">Valider et signer</button>${peut("signer") && retouchable(e.type) ? '<button type="button" class="btn ghost" id="sigEdit">Modifier</button>' : ""}<button type="button" class="btn ghost" id="sigNo">Renvoyer</button><button type="button" class="btn ghost" id="sigClose">Fermer</button><span class="small" id="sigMsg" role="status"></span></div>
  <div id="sigMotifBloc" hidden style="margin-top:8px"><label class="lbl" for="sigMotif">Motif du renvoi</label><textarea id="sigMotif" rows="2" style="width:100%" maxlength="500"></textarea><button type="button" class="btn ghost" id="sigNoOk" style="margin-top:6px" title="Confirmer le renvoi">Renvoyer</button></div></div>`;
}
function blocImage() {
  return `<h2>Image de votre signature</h2><div class="panel"><div class="row" style="align-items:center;gap:18px">${
    SIGIMG
      ? `<img src="${SIGIMG}" alt="Signature enregistrée" style="height:80px;background:#fff;border:1px solid var(--line);border-radius:6px;padding:6px">`
      : '<span class="small muted">Aucune image enregistrée : les documents validés portent votre nom et votre fonction, sans signature.</span>'
  }</div>
  <p class="small" style="margin-bottom:6px">Signez sur une feuille blanche, photographiez ou numérisez la signature (avec le cachet si vous le souhaitez), puis importez l'image : PNG, JPEG ou WebP. Elle est réduite à ${LARGEUR} pixels de large et son fond clair devient transparent. Elle n'est lisible que par vous, et par la personne déléguée si vous le permettez.</p>
  <div class="row"><input type="file" id="sigFile" aria-label="Image de la signature" accept="image/png,image/jpeg,image/webp"><button type="button" class="btn" id="sigSave" disabled>Enregistrer l'image</button>${SIGIMG ? '<button type="button" class="btn ghost" id="sigDel">Retirer l\'image</button>' : ""}<span class="small" id="sigImgMsg" role="status"></span></div>
  <img id="sigPrev" alt="Aperçu de l'image importée" hidden style="height:80px;margin-top:8px;background:#fff;border:1px solid var(--line);border-radius:6px;padding:6px"></div>`;
}
function blocDelegation() {
  const d = delegationActive(),
    t = todayIso();
  let h = `<h2>Délégation de signature</h2><div class="panel">`;
  if (d) {
    h += `<p style="margin-top:0"><b>${esc(d.nom)}</b>, ${esc(d.fonction)}, ${estEnCours(d, t) ? "signe" : "signera"} pour vous et par délégation du ${longDate(d.debut)} au ${longDate(d.fin)}, ${d.image ? "avec l'image de votre signature" : "sans l'image de votre signature"}.</p>
    <div class="row"><button type="button" class="btn ghost" id="delStop" title="Mettre fin à la délégation">Révoquer</button><span class="small" id="delMsg" role="status"></span></div>`;
  } else {
    const P = Object.values(S.acces || {})
      .filter((a) => a.uid && a.actif !== false && a.uid !== S.uid)
      .sort((a, b) => String(a.nom || a.email).localeCompare(String(b.nom || b.email)));
    h += `<p class="small" style="margin-top:0">Aucune délégation en cours. La personne déléguée valide les documents à votre place jusqu'à la date de fin ; chaque document porte alors « Pour la gérante et par délégation » et son nom. Elle doit s'être déjà connectée à l'Académie.</p>
    <div class="row" style="align-items:flex-end"><label class="small">Personne<br><select id="delQui"><option value="">choisir</option>${P.map((a) => `<option value="${esc(a.uid)}" data-role="${esc(a.role || "")}">${esc(a.nom || a.email)} · ${esc(a.role || "")}</option>`).join("")}</select></label>
    <label class="small">Fonction sur les documents<br><input id="delFonc" maxlength="120" placeholder="Directeur des programmes"></label>
    <label class="small">Du<br><input type="date" id="delDeb" value="${t}" min="${t}"></label>
    <label class="small">Au<br><input type="date" id="delFin" min="${t}"></label></div>
    <label class="small row" style="gap:6px;margin-top:8px"><input type="checkbox" id="delImg"> Les documents validés par délégation portent l'image de ma signature</label>
    <div class="row" style="margin-top:8px"><button type="button" class="btn" id="delGo" title="Déléguer ma signature">Déléguer</button><span class="small" id="delMsg" role="status"></span></div>`;
  }
  const H = Object.entries(S.delegations || {})
    .map(([id, x]) => ({ id, ...x }))
    .filter((x) => !d || x.id !== d.id)
    .sort((a, b) => String(b.creeLe).localeCompare(String(a.creeLe)));
  if (H.length)
    h += `<details style="margin-top:10px"><summary class="small">Délégations passées (${H.length})</summary><div class="tw"><table><thead><tr><th>Personne</th><th>Fonction</th><th>Du</th><th>Au</th><th>Image</th><th>Fin anticipée</th></tr></thead><tbody>${H.map((x) => `<tr><td>${esc(x.nom)}</td><td class="small">${esc(x.fonction)}</td><td>${fr(x.debut)}</td><td>${fr(x.fin)}</td><td>${x.image ? "oui" : "non"}</td><td class="small">${jour(x.revoqueLe)}</td></tr>`).join("")}</tbody></table></div></details>`;
  return h + `</div>`;
}
const EVT = {
  signature_importee: "Image de la signature importée",
  signature_remplacee: "Image de la signature remplacée",
  signature_retiree: "Image de la signature retirée",
  delegation_creee: "Délégation accordée",
  delegation_revoquee: "Délégation terminée",
  document_soumis: "Document soumis",
  document_valide: "Document validé",
  document_renvoye: "Document renvoyé",
  document_supprime: "Document supprimé",
};
function detailJournal(x) {
  const d = x.details || {};
  if (x.evenement.startsWith("delegation"))
    return `${esc(d.nom || "")}${d.fin ? `, jusqu'au ${fr(d.fin)}` : ""}${d.image === true ? ", avec l'image" : ""}`;
  if (x.evenement.startsWith("document"))
    return `${esc(d.ref || "")}${d.nom ? ` · ${esc(d.nom)}` : ""}${d.delegation ? " · par délégation" : ""}${d.motif ? ` · ${esc(d.motif)}` : ""}`;
  return "";
}
function blocJournal() {
  let h = `<h2>Journal des signatures</h2>`;
  if (journal === null) return h + `<div class="panel empty" id="sigJournal">Chargement du journal…</div>`;
  if (journal === false) return h + `<div class="panel empty">Journal illisible pour le moment.</div>`;
  if (!journal.length) return h + `<div class="panel empty">Aucun événement.</div>`;
  return (
    h +
    `<div class="tw"><table><thead><tr><th>Date</th><th>Événement</th><th>Détail</th><th>Par</th></tr></thead><tbody>${journal
      .map(
        (x) =>
          `<tr><td class="small">${esc(new Date(x.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }))}</td><td>${esc(EVT[x.evenement] || x.evenement)}</td><td class="small">${detailJournal(x)}</td><td class="small">${esc(x.acteur_email || "")}</td></tr>`,
      )
      .join("")}</tbody></table></div>`
  );
}

export function vSignature() {
  if (!(S.live && peut("documents.valider"))) return rhOnly("Signature");
  const gerante = peut("signer"),
    A = documentsEnAttente(),
    V = Object.values(S.edites || {})
      .filter((e) => e.statut === "valide")
      .sort((a, b) => String((b.validation || {}).at).localeCompare(String((a.validation || {}).at))),
    md = maDelegation();
  if (S.sigSel && !A.some((e) => idEdite(e.ref) === S.sigSel)) S.sigSel = null;
  let h = head(
    "Signature",
    gerante
      ? "Les documents numérotés attendent votre validation avant d'être édités. Votre signature n'apparaît qu'après la validation, et chaque validation est inscrite au journal."
      : "Documents à valider pour la gérante et par délégation. Votre nom figure sur chaque document que vous validez, et chaque validation est inscrite au journal.",
  );
  if (md)
    h += `<div class="banner info">Vous signez pour la gérante et par délégation jusqu'au ${longDate(md.fin)}${md.image ? ", avec l'image de sa signature" : ""}.</div>`;
  h += `<div class="tiles">${tile("À valider", String(A.length), A.length ? "Orange" : "", "documents en attente")}${tile("Validés", String(V.length), "", "depuis la mise en place")}${tile("Par délégation", String(V.filter((e) => (e.validation || {}).delegation).length), "", "parmi les validés")}</div>`;
  h += `<h2>Documents à valider</h2>`;
  h += A.length
    ? `<div class="tw"><table><thead><tr><th>Référence</th><th>Document</th><th>Bénéficiaire</th><th>Préparé par</th><th>Soumis le</th><th></th></tr></thead><tbody>${A.map((e) => ligneDoc(e, peutValiderDocument(e, gerante) ? `<button type="button" class="btn ghost" data-sigopen="${esc(idEdite(e.ref))}">Ouvrir</button>` : '<span class="small muted">revient à la gérante</span>')).join("")}</tbody></table></div>`
    : `<div class="panel empty">Aucun document en attente.</div>`;
  const sel = S.sigSel && (S.edites || {})[S.sigSel];
  if (sel) h += apercu(sel);
  if (V.length)
    h += `<h2>Derniers documents validés</h2><div class="tw"><table><thead><tr><th>Référence</th><th>Document</th><th>Bénéficiaire</th><th>Validé par</th><th>Le</th></tr></thead><tbody>${V.slice(
      0,
      15,
    )
      .map((e) => {
        const v = e.validation || {};
        return `<tr><td><span class="tag">${esc(e.ref)}</span></td><td>${esc(lib(e))}</td><td>${esc(e.nom || "")}</td><td class="small">${esc(v.nom || "")}${v.delegation ? " (par délégation)" : ""}</td><td class="small">${jour(v.at)}</td></tr>`;
      })
      .join("")}</tbody></table></div>`;
  if (gerante) h += blocImage() + blocDelegation() + blocJournal();
  return h;
}

/* ---------- Image : lecture, réduction, fond transparent ---------- */
function lireImage(file) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(file),
      im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url);
      ok(im);
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      ko(new Error("illisible"));
    };
    im.src = url;
  });
}
function versPng(im, largeur) {
  const w = Math.min(largeur, im.naturalWidth),
    h = Math.round((im.naturalHeight * w) / im.naturalWidth),
    c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.drawImage(im, 0, 0, w, h);
  const px = x.getImageData(0, 0, w, h),
    d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const m = Math.min(d[i], d[i + 1], d[i + 2]);
    if (m > 225) d[i + 3] = 0;
    else if (m > 190) d[i + 3] = Math.min(d[i + 3], Math.round(((225 - m) / 35) * 255));
  }
  x.putImageData(px, 0, 0);
  return c.toDataURL("image/png");
}
async function preparerImage(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("format");
  if (file.size > 8 * 1024 * 1024) throw new Error("taille");
  const im = await lireImage(file);
  for (const l of [LARGEUR, 450, 320]) {
    const u = versPng(im, l);
    if (u.length <= MAX_OCTETS) return u;
  }
  throw new Error("taille");
}

/**
 * Validation ou renvoi : simple mise à jour (pas d'insertion), que la base contrôle et complète
 * (qui valide, quand, par délégation ou non). Renvoie le document tel que la base l'a enregistré.
 */
async function ecrireEdite(id, data) {
  if (!sb()) {
    await S.db.doc("edites/" + id).set(data);
    return null;
  }
  const { data: r, error } = await sb()
    .schema("academie")
    .from("docs")
    .update({ data })
    .eq("path", "edites/" + id)
    .select("path,data,updated_at")
    .maybeSingle();
  if (error || !r) throw error || new Error("refus");
  recevoir(r);
  return r.data;
}
async function chargerJournal() {
  if (!sb()) return;
  const { data, error } = await sb()
    .schema("academie")
    .from("journal_signatures")
    .select("at,acteur_email,evenement,cible,details")
    .order("at", { ascending: false })
    .limit(60);
  journal = error ? false : data || [];
  if (S.view === "signature") render();
}

export function bindSignature() {
  if (S.view !== "signature" || !$("#main h1")) return;
  document.querySelectorAll("[data-sigopen]").forEach(
    (el) =>
      (el.onclick = () => {
        S.sigSel = el.dataset.sigopen;
        render();
        const p = $("#sigPanel");
        if (p) p.scrollIntoView();
      }),
  );
  const sel = S.sigSel && (S.edites || {})[S.sigSel];
  if (sel && $("#sigFrame")) {
    const v = maValidation(peut("signer")),
      o = org();
    $("#sigFrame").srcdoc = v ? apposer(sel.html, o, v) : sel.html;
    $("#sigClose").onclick = () => {
      S.sigSel = null;
      render();
    };
    /* La gérante corrige elle-même le texte ; l'image de la signature n'entre pas dans le document modifié. */
    const ed = $("#sigEdit");
    if (ed)
      ed.onclick = () =>
        modifier(
          $("#sigPanel"),
          { title: lib(sel), html: sel.html },
          {
            libelle: "Enregistrer",
            aide: "Vous relirez le document corrigé avant de le signer.",
            fermer: render,
            garder: async (R) => {
              await corriger(sel.ref, sel, retoucher(sel.html, R));
              render();
            },
          },
        );
    $("#sigNo").onclick = () => {
      $("#sigMotifBloc").hidden = false;
      $("#sigMotif").focus();
    };
    $("#sigNoOk").onclick = async () => {
      const m = $("#sigMsg"),
        motif = $("#sigMotif").value.trim();
      if (!motif) {
        m.className = "err";
        m.textContent = "Indiquez le motif du renvoi.";
        return;
      }
      try {
        const x = await ecrireEdite(S.sigSel, { ...sel, statut: "renvoye", renvoi: { motif } });
        if (x) S.edites = { ...S.edites, [S.sigSel]: x };
        logAct("signature", `${sel.ref} · renvoyé · ${motif}`, sel.cid);
        S.sigSel = null;
        render();
      } catch (e) {
        m.className = "err";
        m.textContent = "Renvoi refusé par la base.";
      }
    };
    $("#sigOk").onclick = async () => {
      const m = $("#sigMsg"),
        b = $("#sigOk");
      const vv = maValidation(peut("signer"));
      if (!vv) {
        m.className = "err";
        m.textContent = "Votre délégation n'est plus en cours.";
        return;
      }
      b.disabled = true;
      m.className = "small";
      m.textContent = "Validation…";
      const id = S.sigSel;
      try {
        const x = await ecrireEdite(id, { ...sel, statut: "valide", html: apposer(sel.html, org(), vv) });
        if (x) S.edites = { ...S.edites, [id]: x };
        logAct("signature", `${sel.ref} · validé${vv.delegation ? " par délégation" : ""}`, sel.cid);
        S.sigSel = null;
        render();
      } catch (e) {
        b.disabled = false;
        m.className = "err";
        m.textContent =
          ((S.edites || {})[id] || {}).html !== sel.html
            ? "Ce document a été modifié depuis son ouverture : fermez-le, puis relisez-le avant de signer."
            : "Validation refusée par la base : réservée à la gérante et à la personne déléguée en cours.";
      }
    };
  }
  if (!peut("signer")) return;
  if (journal === null) chargerJournal();
  let png = null;
  const f = $("#sigFile"),
    sv = $("#sigSave"),
    im = $("#sigImgMsg");
  if (f)
    f.onchange = async () => {
      png = null;
      sv.disabled = true;
      const file = f.files && f.files[0];
      if (!file) return;
      try {
        png = await preparerImage(file);
        $("#sigPrev").src = png;
        $("#sigPrev").hidden = false;
        sv.disabled = false;
        im.className = "small";
        im.textContent = "Vérifiez l'aperçu, puis enregistrez.";
      } catch (e) {
        im.className = "err";
        im.textContent =
          e.message === "format"
            ? "Format non pris en charge : PNG, JPEG ou WebP."
            : e.message === "taille"
              ? "Image trop lourde, même réduite : recadrez-la au plus près de la signature."
              : "Image illisible.";
      }
    };
  if (sv)
    sv.onclick = async () => {
      if (!png) return;
      sv.disabled = true;
      try {
        await S.db.doc("secure/signature").set({ img: png });
        journal = null;
        im.className = "saved";
        im.textContent = "Image enregistrée.";
        render();
      } catch (e) {
        sv.disabled = false;
        im.className = "err";
        im.textContent = "Enregistrement refusé par la base.";
      }
    };
  const del = $("#sigDel");
  if (del)
    del.onclick = async () => {
      if (!confirm("Retirer l'image de votre signature ? Les documents déjà validés la gardent.")) return;
      const { error } = await sb().schema("academie").from("docs").delete().eq("path", "secure/signature");
      if (error) {
        im.className = "err";
        im.textContent = "Retrait refusé par la base.";
        return;
      }
      journal = null;
      render();
    };
  const qui = $("#delQui");
  if (qui)
    qui.onchange = () => {
      const o = qui.selectedOptions[0];
      if (o && !$("#delFonc").value) $("#delFonc").value = o.dataset.role || "";
    };
  const go = $("#delGo");
  if (go)
    go.onclick = async () => {
      const m = $("#delMsg"),
        uid = qui.value,
        debut = $("#delDeb").value || todayIso(),
        fin = $("#delFin").value;
      if (!uid || !fin) {
        m.className = "err";
        m.textContent = "Choisissez la personne et la date de fin.";
        return;
      }
      if (fin < debut || fin < todayIso()) {
        m.className = "err";
        m.textContent = "La date de fin doit suivre la date de début.";
        return;
      }
      go.disabled = true;
      try {
        await S.db.collection("delegation").add({
          uid,
          fonction: $("#delFonc").value.trim(),
          debut,
          fin,
          image: $("#delImg").checked,
        });
        journal = null;
        render();
      } catch (e) {
        go.disabled = false;
        m.className = "err";
        m.textContent = "Délégation refusée par la base : une délégation est peut-être déjà prévue.";
      }
    };
  const stop = $("#delStop");
  if (stop)
    stop.onclick = async () => {
      const d = delegationActive();
      if (!d || !confirm(`Mettre fin dès maintenant à la délégation de ${d.nom} ?`)) return;
      try {
        await S.db.doc("delegation/" + d.id).update({ revoque: true });
        journal = null;
        render();
      } catch (e) {
        $("#delMsg").className = "err";
        $("#delMsg").textContent = "Fin de délégation refusée par la base.";
      }
    };
}
