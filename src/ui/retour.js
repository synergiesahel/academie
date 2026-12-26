/**
 * Interface · retour après un geste
 * Une seule façon de dire qu'un enregistrement a réussi ou échoué. Le message
 * de réussite n'apparaît qu'après la réponse de la base, avec l'heure ; un
 * échec dit que rien n'est enregistré et propose « Réessayer » quand cela peut
 * servir. La ligne modifiée s'éclaire une seule fois.
 *
 * render() réécrit #main dès que la donnée enregistrée revient de la base : les
 * messages sont donc gardés ici et reposés après chaque rendu, tant que la
 * personne reste sur la page et ne modifie pas la ligne à nouveau.
 */
import { heure } from "../core/format.js";
import { ORDRE_LIAISONS, registerBinder } from "../core/registry.js";
import { S } from "../core/state.js";

/** Durées en ms. Mêmes valeurs que --duree-eclair et --duree-ferme (styles/tokens.css). */
export const DUREE_ECLAIR = 1600,
  DUREE_FERME = 220,
  DUREE_RAPPEL = 5000;

/** Emplacement commun à la page, pour une ligne qui la quitte. Vide, il ne prend aucune place. */
export const emplacementPage = () => `<p class="retour-page" data-retour-page tabindex="-1"></p>`;
const PAGE = "[data-retour-page]";

/** « Enregistré à 14 h 32 ». `fait` : le verbe, ou une fonction qui reçoit l'heure. */
export const texteReussi = (fait, h) => (typeof fait === "function" ? fait(h) : `${fait} à ${h}`);

/**
 * Un échec : la cause en clair, et si réessayer peut servir. `refus` : la cause quand la base refuse faute de
 * droits. `doute` : un essai précédent est resté sans réponse, la base a pu l'enregistrer.
 */
export function texteEchec(e, refus = "droits insuffisants", doute = false) {
  const code = e && e.code;
  if (code === "partiel") return { texte: e.message, reprendre: true };
  if (code === "conflict")
    return {
      texte: doute
        ? "Une autre personne vient de modifier cette fiche. Vérifiez la version affichée avant de recommencer."
        : "Rien n'est enregistré : une autre personne vient de modifier cette fiche. Refaites votre changement sur la version affichée.",
      reprendre: false,
    };
  if (code === "regle") return { texte: `Rien n'est enregistré. ${e.message}`, reprendre: false };
  if (code === "reseau")
    return {
      texte: "Connexion perdue : l'enregistrement n'est pas confirmé.",
      reprendre: true,
    };
  return { texte: `Rien n'est enregistré : ${refus}.`, reprendre: true };
}

/* Messages en place, par emplacement (sélecteur CSS). */
const poses = new Map();
const un = (s) => (s ? document.querySelector(s) : null);

/** Lu par les lecteurs d'écran. Hors de #main : il survit au nouveau rendu de la page. */
function annoncer(texte) {
  let a = document.getElementById("annonce");
  if (!a) {
    a = document.createElement("div");
    a.id = "annonce";
    a.setAttribute("role", "status");
    document.body.append(a);
  }
  a.textContent = "";
  setTimeout(() => (a.textContent = texte), 50);
}

/* Le message est en haut de la page et la personne plus bas : il se montre aussi au bas de l'écran, un moment. */
let fin = 0;
function rappeler(el) {
  const a = document.getElementById("annonce");
  if (!a) return;
  const y = el.getBoundingClientRect().top;
  if (y > 64 && y < window.innerHeight - 90) return;
  a.className = "visible";
  clearTimeout(fin);
  fin = setTimeout(() => (a.className = ""), DUREE_RAPPEL);
}

/** Écrit un message dans son emplacement ; « Réessayer » à côté d'un échec. */
function ecrire(el, r) {
  el.className = `${r.zone === PAGE ? "retour-page " : ""}${r.erreur ? "err" : r.attente ? "small" : "saved"}`;
  el.textContent = r.texte;
  if (!r.reprise) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn ghost reessayer";
  b.textContent = "Réessayer";
  b.onclick = r.reprise;
  el.append(" ", b);
}

function eclairer(r) {
  const l = un(r.eclairer),
    ecoule = performance.now() - r.debut;
  if (!l || ecoule >= DUREE_ECLAIR) return;
  l.style.setProperty("--ecoule", `${-Math.round(ecoule)}ms`);
  l.classList.add("eclaire");
  setTimeout(() => l.classList.remove("eclaire"), DUREE_ECLAIR - ecoule);
}

/* La ligne traitée a quitté la liste : sa place se referme, et la ligne suivante prend le focus. Le
   focus va à la ligne et non à son bouton : une touche pressée deux fois ne décide pas deux demandes. */
function refermer(r) {
  const { liste, rang, hauteur } = r.sortie,
    ul = un(liste);
  r.sortie = null;
  const suivante = ul && (ul.children[rang] || ul.lastElementChild);
  if (ul && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const vide = document.createElement("li");
    vide.className = "referme";
    vide.setAttribute("aria-hidden", "true");
    vide.style.setProperty("--hauteur", `${hauteur}px`);
    ul.insertBefore(vide, ul.children[rang] || null);
    setTimeout(() => vide.remove(), DUREE_FERME);
  }
  const cible = suivante || un(PAGE);
  if (!cible || (document.activeElement && document.activeElement !== document.body)) return;
  cible.tabIndex = -1;
  cible.focus();
}

/** Repose les messages après un rendu. */
function reposer() {
  for (const [zone, r] of [...poses]) {
    if (r.vue !== S.view) {
      poses.delete(zone);
      continue;
    }
    let el = un(zone);
    if (!el && !r.revu && r.secours && !r.attente) {
      /* La ligne a quitté la page avec cet enregistrement : le message va en haut de la page. */
      poses.delete(zone);
      r.zone = PAGE;
      r.texte = r.secours;
      poses.set(PAGE, r);
      el = un(PAGE);
    }
    r.revu = true;
    if (el) ecrire(el, r);
    if (el && zone !== r.zone) rappeler(el);
    if (r.debut != null) eclairer(r);
    if (r.sortie && !un(r.ligne)) refermer(r);
    if (r.focus) {
      const f = un(r.focus);
      r.focus = "";
      if (f && (!document.activeElement || document.activeElement === document.body)) f.focus({ preventScroll: true });
    }
  }
}
registerBinder(ORDRE_LIAISONS.retour, reposer);

function poser(zone, r) {
  r.zone = zone;
  r.vue = S.view;
  poses.set(zone, r);
  const el = un(zone);
  if (el) ecrire(el, r);
}

/** Un message sans enregistrement : champ à corriger, consigne. */
export function dire(zone, texte, erreur = true) {
  poser(zone, { texte, erreur });
  annoncer(texte);
}

/** Un champ de la page, hors de `sauf`, porte-t-il une saisie non enregistrée ? */
export const saisieEnCours = (sauf) =>
  [...document.querySelectorAll("#main input, #main select, #main textarea")].some((e) => {
    if (sauf && sauf.contains(e)) return false;
    if (e.type === "checkbox" || e.type === "radio") return e.checked !== e.defaultChecked;
    if (e.tagName !== "SELECT") return e.value !== e.defaultValue;
    if (!e.options.length) return false;
    const defaut = [...e.options].findIndex((o) => o.defaultSelected);
    return e.selectedIndex !== Math.max(defaut, 0);
  });

/* Contenus fixés avant un envoi resté sans confirmation, par emplacement. */
const essais = new Map();
/**
 * Un contenu qui porte un nouvel identifiant (action, sous-action, demande) garde le même tant que l'envoi n'est
 * pas confirmé et que la saisie n'a pas changé : l'envoyer à nouveau, par « Réessayer » ou par le bouton de
 * départ, ne crée pas de doublon. cle : l'emplacement passé à suivre() dans `essai` ; saisie : ce qui a été saisi.
 */
export function memeEssai(cle, saisie, preparer) {
  const s = JSON.stringify(saisie),
    e = essais.get(cle);
  if (e && e.saisie === s) return e.contenu;
  const contenu = preparer();
  essais.set(cle, { saisie: s, contenu });
  return contenu;
}

/**
 * Enregistre puis dit le résultat. Renvoie vrai si la base a confirmé.
 * zone : emplacement du message ; ligne : l'élément enregistré, dont les champs ne sont plus « en cours de
 * saisie » après la réussite (tous deux des sélecteurs CSS, retrouvés après le nouveau rendu).
 * fait : verbe ou fonction de l'heure ; refus : cause en cas de droits insuffisants ; secours : fonction de
 * l'heure, message de haut de page si la ligne quitte la page ; eclairer : ligne à éclairer, si ce n'est pas
 * `ligne` ; liste : la liste d'où la ligne sort ; focus : où remettre le curseur ; apres : appelé après la
 * réussite, au premier essai comme après « Réessayer » ; essai : clé donnée à memeEssai().
 */
export async function suivre(enregistrer, options) {
  const {
      zone,
      ligne,
      fait = "Enregistré",
      refus,
      secours,
      eclairer: cible = ligne,
      liste,
      focus = "",
      apres,
      essai,
      doute = false,
    } = options,
    l = un(ligne),
    boutons = l ? [...l.querySelectorAll("button:not([disabled])")] : [];
  poser(zone, { texte: "Enregistrement…", attente: true });
  boutons.forEach((b) => (b.disabled = true));
  try {
    await enregistrer();
  } catch (e) {
    boutons.forEach((b) => (b.disabled = false));
    const { texte, reprendre } = texteEchec(e, refus, doute),
      suite = { ...options, doute: doute || !!(e && (e.code === "reseau" || e.doute)) };
    poser(zone, { texte, erreur: true, reprise: reprendre ? () => suivre(enregistrer, suite) : null });
    annoncer(texte);
    return false;
  }
  boutons.forEach((b) => (b.disabled = false));
  if (essai) essais.delete(essai);
  const h = heure(),
    texte = texteReussi(fait, h),
    sortie =
      l && liste ? { liste, rang: [...l.parentElement.children].indexOf(l), hauteur: l.offsetHeight || 0 } : null;
  /* La donnée enregistrée revient de la base juste après : la page se réaffiche avec elle, sauf si une
     autre saisie de la page serait perdue. */
  if (!saisieEnCours(l)) {
    S.dirty = false;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  }
  poser(zone, {
    texte,
    ligne,
    sortie,
    eclairer: cible,
    debut: performance.now(),
    secours: secours ? secours(h) : "",
    focus,
  });
  if (cible) eclairer(poses.get(zone));
  annoncer(secours ? secours(h) : texte);
  if (apres) apres();
  return true;
}

/* Une ligne modifiée à nouveau n'est plus « enregistrée » : son message s'efface dès la saisie. */
if (typeof document !== "undefined" && document.addEventListener)
  document.addEventListener("input", (e) => {
    for (const [zone, r] of poses) {
      const l = un(r.ligne);
      if (r.attente || r.erreur || !l || !l.contains(e.target)) continue;
      poses.delete(zone);
      const el = un(zone);
      if (el) el.textContent = "";
    }
  });
