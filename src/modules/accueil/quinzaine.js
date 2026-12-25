/**
 * Accueil · quinzaine
 * Échelle des quatorze jours du bandeau, du lundi de la semaine en cours au
 * dimanche de la semaine suivante : un grand point sur aujourd'hui, un anneau
 * avec le nombre d'échéances sur les jours à venir qui en portent. Les retards
 * restent dans leur compteur : un jour passé ne porte jamais de nombre.
 */
import { addDays, esc, monday, pluriel } from "../../core/format.js";

const INITIALES = ["L", "M", "M", "J", "V", "S", "D"];

/** Les quatorze jours. `bande` : jours de l'onglet Échéances (pilotage.js), qui commence aujourd'hui. */
export function quinzaine(t, bande) {
  const nombre = Object.fromEntries(bande.map((j) => [j.date, j.aTraiter.length + j.reperes.length])),
    lundi = monday(t);
  return Array.from({ length: 14 }, (_, i) => {
    const date = addDays(lundi, i);
    return { date, rang: i, initiale: INITIALES[i % 7], passe: date < t, auj: date === t, n: nombre[date] || 0 };
  });
}

/** `nomDuJour` : « jeudi 31 décembre », pour les lecteurs d'écran. */
export function rendreQuinzaine(jours, nomDuJour) {
  const auj = jours.find((j) => j.auj),
    etiquette = (j) =>
      `<span class="jour-nom"><span class="initiale">${j.initiale} </span>${Number(j.date.slice(8))}</span>`,
    classes = (j) => [j.passe && "passe", j.auj && "auj", j.n && "marque"].filter(Boolean).join(" "),
    contenu = (j) =>
      j.n
        ? `<button type="button" data-echeance="${j.date}" aria-label="${esc(nomDuJour(j.date))}${j.auj ? ", aujourd'hui" : ""} : ${pluriel(j.n, "échéance", "échéances")}"><span class="rond">${j.n}</span>${etiquette(j)}</button>`
        : `<span class="rond"></span>${etiquette(j)}`;
  return `<section class="quinzaine" aria-label="Échéances, du ${esc(nomDuJour(jours[0].date))} au ${esc(nomDuJour(jours[13].date))}" style="--rang:${auj.rang}">
    <p class="k" aria-hidden="true">Échéances</p>
    <div class="echelle"><span class="echelle-point" aria-hidden="true"></span><ol>${jours.map((j) => `<li class="${classes(j)}"${j.auj ? ' aria-current="date"' : ""}>${contenu(j)}</li>`).join("")}</ol></div>
  </section>`;
}

/** Un jour marqué ouvre l'onglet Échéances sur sa ligne. */
export function bindQuinzaine() {
  document.querySelectorAll("[data-echeance]").forEach((b) => {
    b.onclick = () => {
      const page = document.querySelector(".bande-echeances")?.closest(".subsec"),
        onglet = page && document.getElementById(page.getAttribute("aria-labelledby"));
      if (!onglet) return;
      onglet.click();
      page.querySelectorAll("[data-jour]").forEach((l) => {
        const visee = l.dataset.jour === b.dataset.echeance;
        l.classList.toggle("visee", visee);
        if (visee) l.focus();
      });
    };
  });
}
