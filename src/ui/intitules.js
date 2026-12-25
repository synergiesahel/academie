/**
 * Interface · intitulés des champs
 * Donne un intitulé aux champs que la page nomme seulement par sa mise en
 * forme : terme d'une liste (dt), texte .lbl placé au-dessus, en-tête de
 * colonne et ligne d'un tableau. Les lecteurs d'écran l'annoncent. Un champ
 * qui a déjà un intitulé n'est pas modifié.
 */
const texte = (e) => (e ? e.textContent.replace(/\s+/g, " ").trim() : "");

/** Le champ a déjà un nom : balise label, ou attribut aria. */
export function aUnIntitule(e) {
  return !!(
    (e.getAttribute("aria-label") || "").trim() ||
    e.getAttribute("aria-labelledby") ||
    [...(e.labels || [])].some((l) => texte(l))
  );
}
/** Texte .lbl qui précède le champ, dans le même bloc. */
function lblAvant(e) {
  for (let x = e; x && x.id !== "main"; x = x.parentElement)
    for (let p = x.previousElementSibling; p; p = p.previousElementSibling)
      if (p.classList.contains("lbl")) return texte(p);
  return "";
}
/** « Statut · F028 Titre » : en-tête de la colonne, puis première cellule de la ligne. */
function caseTableau(e) {
  const td = e.closest("td"),
    table = td && td.closest("table");
  if (!table) return "";
  const col = table.tHead ? texte(table.tHead.rows[table.tHead.rows.length - 1].cells[td.cellIndex]) : "",
    premiere = td.parentElement.cells[0],
    ligne =
      premiere === td
        ? ""
        : [...premiere.childNodes]
            .filter((n) => n.nodeName !== "DIV")
            .map((n) => n.textContent)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
  return [col, ligne].filter(Boolean).join(" · ");
}
function intitule(e) {
  const dd = e.closest("dd");
  return (
    (dd && dd.previousElementSibling && texte(dd.previousElementSibling)) ||
    caseTableau(e) ||
    lblAvant(e) ||
    e.getAttribute("placeholder") ||
    ""
  );
}
/** Appelée après chaque rendu (core/router.js). */
export function intituler(racine) {
  racine.querySelectorAll("input, select, textarea").forEach((e) => {
    if (e.type === "hidden" || aUnIntitule(e)) return;
    const t = intitule(e);
    if (t) e.setAttribute("aria-label", t);
  });
}
