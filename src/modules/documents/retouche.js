/**
 * Documents et paie · modification d'un document avant sa signature
 * Chaque paragraphe, intertitre, puce ou case de tableau se modifie sur place,
 * dans l'aperçu. Le titre, la référence et le bloc signature restent fixes : la
 * base refuse un document sans bloc signature. Un document signé ne se modifie
 * plus (la base le refuse aussi, migration 20261220160000).
 * Seul du texte simple est repris : ni balise collée, ni style, ni image.
 */
import { esc } from "../../core/format.js";

/** Bulletins et états d'honoraires : leurs montants viennent de la paie, où ils se corrigent. */
const MONTANTS_CALCULES = ["bulletin", "honoraires"];
/** Le texte de ce type de document peut-il être modifié à la main ? */
export const retouchable = (type) => !MONTANTS_CALCULES.includes(type);

const BLOCS = "p,h2,h3,li,td,th",
  FIXES = ".ref,.signer,.lettre-sig,.cachet,table.sig",
  CLASSES = ["nb", "ligne", "nom", "n"],
  BALISES = { B: "b", STRONG: "b", I: "i", EM: "i", SUP: "sup", SPAN: "span" };

/** Contenu d'un bloc modifié, réduit au texte et aux mises en forme des modèles. */
export function contenuPropre(noeud) {
  let h = "";
  for (const x of noeud.childNodes) {
    if (x.nodeType === 3) h += esc(x.data).replace(/\n/g, "<br>");
    else if (x.nodeType !== 1) continue;
    else if (x.nodeName === "BR") h += "<br>";
    else if (["SCRIPT", "STYLE", "IMG", "SVG", "IFRAME"].includes(x.nodeName.toUpperCase())) continue;
    else {
      const b = BALISES[x.nodeName],
        c = CLASSES.find((k) => k === x.className),
        t = contenuPropre(x);
      if (!b || (b === "span" && !c) || (!t && c !== "ligne")) h += t;
      else h += `<${b}${c ? ` class="${c}"` : ""}>${t}</${b}>`;
    }
  }
  return h;
}
const vide = (h) => !/class="ligne"/.test(h) && !h.replace(/<[^>]+>|&nbsp;|\s/g, "");
/** Paragraphes d'un texte : une ligne vide les sépare. */
export const paragraphesDe = (h) =>
  h
    .split(/(?:\s*<br>\s*){2,}/)
    .map((x) => x.replace(/^(?:\s*<br>)+|(?:<br>\s*)+$/g, "").trim())
    .filter((x) => !vide(x));

/* Blocs modifiables, toujours dans le même ordre pour un même modèle. */
const blocsDe = (doc) =>
  [...doc.querySelectorAll(BLOCS)].filter(
    (e) => e.closest(".corps") && !e.closest(FIXES) && !e.querySelector(BLOCS) && !/<!--\/?sig/.test(e.innerHTML),
  );

/** Applique des retouches ([rang du bloc, contenu propre]) au texte d'un document. */
export function retoucher(html, retouches) {
  if (!retouches.length) return html;
  const doc = new DOMParser().parseFromString(html, "text/html"),
    B = blocsDe(doc);
  for (const [i, contenu] of retouches) {
    const e = B[i];
    if (!e) continue;
    const P = paragraphesDe(contenu);
    if (/^T[DH]$/.test(e.nodeName)) e.innerHTML = P.join("<br><br>");
    else if (!P.length) e.remove();
    else {
      for (const p of P.slice(0, -1)) {
        const avant = e.cloneNode(false);
        avant.innerHTML = p;
        e.before(avant);
      }
      e.innerHTML = P.at(-1);
    }
  }
  return "<!doctype html>" + doc.documentElement.outerHTML;
}

/** Rend modifiable le document affiché dans un cadre. Rend la fonction qui relève les retouches. */
export function ouvrirRetouche(cadre, surSaisie) {
  const doc = cadre.contentDocument,
    B = blocsDe(doc),
    avant = B.map(contenuPropre),
    st = doc.createElement("style");
  st.textContent =
    "[contenteditable]{outline:1px solid #ece6e1;outline-offset:3px;cursor:text}[contenteditable]:hover{outline-color:#d3b6a2}[contenteditable]:focus{outline:1.5px solid #b5541f}";
  doc.head.append(st);
  for (const e of B) {
    e.setAttribute("contenteditable", "true");
    /* Collage et retour à la ligne en texte simple, quel que soit le navigateur. */
    e.addEventListener("paste", (ev) => {
      ev.preventDefault();
      inserer(doc, ev.clipboardData.getData("text/plain").replace(/\r/g, ""));
    });
    e.addEventListener("drop", (ev) => ev.preventDefault());
    e.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter" || ev.isComposing) return;
      ev.preventDefault();
      doc.execCommand("insertLineBreak");
    });
    e.addEventListener("input", surSaisie);
  }
  if (B[0]) B[0].focus({ preventScroll: true });
  return () => B.map((e, i) => [i, contenuPropre(e)]).filter(([i, h]) => h !== avant[i]);
}
function inserer(doc, texte) {
  texte.split("\n").forEach((l, i) => {
    if (i) doc.execCommand("insertLineBreak");
    if (l) doc.execCommand("insertText", false, l);
  });
}
