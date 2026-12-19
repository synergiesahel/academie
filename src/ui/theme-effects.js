/**
 * Interface · effets du thème
 * Bouton de retour en haut de page et ouverture des liens externes dans un
 * nouvel onglet.
 *
 * Retiré lors de la refonte (code jamais exécuté, voir CHANGELOG) : couleur
 * et photo de rubrique, liens « page précédente / suivante », appel à
 * l'action d'en-tête, apparition au défilement et volet de transition. Ces
 * fonctions n'étaient appelées que par un observateur dont le rappel ne
 * faisait rien.
 */
const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Les liens externes s'ouvrent dans un nouvel onglet */
document.addEventListener(
  "click",
  function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var h = a.getAttribute("href");
    if (!/^https?:/i.test(h)) return;
    try {
      if (new URL(h).host === location.host) return;
    } catch {
      return;
    }
    a.target = "_blank";
    a.rel = "noopener";
  },
  true,
);

/** Ajoute le bouton « Revenir en haut de la page ». */
export function bootThemeEffects() {
  var up = document.createElement("button");
  up.id = "ssaTop";
  up.type = "button";
  up.setAttribute("aria-label", "Revenir en haut de la page");
  up.textContent = "↑";
  up.onclick = function () {
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };
  document.body.appendChild(up);
  window.addEventListener(
    "scroll",
    function () {
      up.classList.toggle("on", window.scrollY > 600);
    },
    { passive: true },
  );
}
