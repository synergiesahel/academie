/**
 * Connexion · écran de connexion
 * Adresse et mot de passe ; refus si l'adresse n'est pas inscrite ou désactivée ;
 * panne du service. Le choix et la réinitialisation d'un mot de passe sont dans mots-de-passe.js.
 */
import logo from "../assets/logo.webp";
import { lienRegles } from "../ui/liens-regles.js";
import { esc } from "../core/format.js";
import { sb } from "../core/supabase.js";
import { photoConnexion } from "../ui/photos.js";
import { ouvrirReinitialisation, peutReinitialiser, premiereConnexion } from "./mots-de-passe.js";

let gate = null;

/** Écran plein, photo d'un côté et zone à remplir de l'autre. Rend cette zone. */
export function ecran() {
  if (!gate) {
    gate = document.createElement("div");
    gate.id = "ssaGate";
    gate.innerHTML = `<div class="gate-photo">${photoConnexion()}<p>Au Sahel, décider sur des faits</p></div><div class="gate-zone"></div>`;
    (document.body || document.documentElement).append(gate);
  }
  gate.classList.remove("attente");
  return gate.lastElementChild;
}

/** Affiche l'écran « Connexion… » pendant le démarrage, sans photo : il ne dure qu'un instant. */
export function showConnecting() {
  ecran().innerHTML = `<div class="box"><p>Connexion…</p></div>`;
  gate.classList.add("attente");
}

/** Retire l'écran de connexion une fois la session ouverte. */
export function hideGate() {
  if (gate) {
    gate.remove();
    gate = null;
  }
}

/** Message d'un échec de connexion. Le même pour une adresse inconnue et un mauvais mot de passe. */
export function messageConnexion(e) {
  if (e.code === "invalid_credentials") return "Adresse ou mot de passe incorrect.";
  if (e.status === 429) return "Trop d'essais rapprochés. Réessayez dans quelques minutes.";
  return "Connexion impossible pour le moment. Vérifiez la connexion internet, puis réessayez.";
}

function refus(email) {
  const g = ecran();
  g.innerHTML = `<div class="box"><h1>Accès non autorisé</h1><p>L'adresse ${esc(email || "")} n'est pas inscrite dans l'Académie, ou son accès est désactivé. Demandez à la direction de vous inscrire.</p><button type="button" id="gOut">Changer d'adresse</button></div>`;
  g.querySelector("#gOut").onclick = async () => {
    await sb().auth.signOut({ scope: "local" });
    showGate("email");
  };
  /* Compte désigné pour réinitialiser les mots de passe sans être inscrit dans l'Académie. */
  peutReinitialiser().then((oui) => {
    const out = g.querySelector("#gOut");
    if (!oui || !out) return;
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "Réinitialiser un mot de passe";
    b.onclick = () => ouvrirReinitialisation(() => refus(email));
    const boite = out.parentNode;
    boite.querySelector("h1").textContent = "Mots de passe";
    boite.querySelector("p").textContent =
      `${email} n'est pas inscrit dans l'Académie, mais peut réinitialiser le mot de passe du personnel.`;
    out.className = "lnk";
    out.before(b, document.createElement("br"));
  });
}

/** step : "email" (par défaut), "premiere", "refus" ou "panne". note : {t, err}. */
export function showGate(step, note, email) {
  if (step === "refus") return refus(email);
  const g = ecran();
  if (step === "panne") {
    g.innerHTML = `<div class="box"><h1>Connexion au service impossible</h1><p>Vos données n'ont pas pu être chargées. Votre accès n'est pas en cause : vérifiez la connexion internet, puis réessayez.</p><button type="button" id="gRe">Réessayer</button></div>`;
    g.querySelector("#gRe").onclick = () => location.reload();
    return;
  }
  const premiere = step === "premiere";
  /* Première connexion : mot de passe visible et champ que le navigateur ne remplit pas tout seul. */
  g.innerHTML = `<form class="box" novalidate><img class="gate-logo" src="${logo}" alt="Synergie Sahel" width="118"><h1>${premiere ? "Première connexion" : "Académie"}</h1><p>${
    premiere
      ? "Saisissez le mot de passe donné par la direction, pas le vôtre. Vous choisirez le vôtre à l'écran suivant."
      : "Espace réservé au personnel du think tank Synergie Sahel."
  }</p><label for="gMail">Adresse électronique</label><input id="gMail" type="email" autocomplete="username" value="${esc(email || "")}">${
    premiere
      ? `<label for="gPass">Mot de passe donné par la direction</label><input id="gPass" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false">`
      : `<label for="gPass">Mot de passe</label><input id="gPass" type="password" autocomplete="current-password">`
  }<button type="submit" id="gSend">${premiere ? "Continuer" : "Se connecter"}</button><br><button type="button" class="lnk" id="gMode">${premiere ? "Connexion habituelle" : "Première connexion"}</button>${
    premiere
      ? ""
      : `<p class="aide">Mot de passe oublié : demandez-en un provisoire à la gérante ou à la direction.</p>`
  }<div class="msg ${note && note.err ? "err" : ""}" id="gMsg" role="status">${esc((note && note.t) || "")}</div><p class="regles">${lienRegles()}</p></form>`;
  const m = g.querySelector("#gMsg"),
    i = g.querySelector("#gMail"),
    p = g.querySelector("#gPass"),
    b = g.querySelector("#gSend");
  const erreur = (t) => {
    m.className = "msg err";
    m.textContent = t;
  };
  g.querySelector("#gMode").onclick = () => showGate(premiere ? "email" : "premiere", null, i.value.trim());
  g.querySelector("form").onsubmit = async (ev) => {
    ev.preventDefault();
    const e = i.value.trim().toLowerCase(),
      mdp = premiere ? p.value.trim() : p.value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return erreur("Adresse invalide.");
    if (!mdp)
      return erreur(premiere ? "Saisissez le mot de passe donné par la direction." : "Saisissez votre mot de passe.");
    if (!sb()) return location.reload();
    b.disabled = true;
    m.className = "msg";
    m.textContent = "Connexion…";
    /* Réussite : session.js reçoit la session et ouvre l'Académie. */
    let t;
    try {
      t = await (premiere ? entrerPremiere(e, mdp) : entrer(e, mdp));
    } catch (x) {
      t = x.message;
    }
    b.disabled = false;
    if (t) {
      erreur(t);
      p.select();
    }
  };
  (i.value ? p : i).focus();
}

/** Ouvre la session ; rend le message d'échec, ou "" si elle est ouverte. */
async function entrer(email, password) {
  const { error } = await sb().auth.signInWithPassword({ email, password });
  if (!error) return "";
  /* Mot de passe de première connexion saisi sur l'écran habituel : on l'accepte aussi. */
  if (error.code === "invalid_credentials" && !(await entrerPremiere(email, password))) return "";
  return messageConnexion(error);
}

async function entrerPremiere(email, commun) {
  const r = await premiereConnexion(email, commun);
  if (!r)
    return "Adresse ou mot de passe de première connexion incorrect. Si vous avez déjà choisi votre mot de passe, cliquez sur « Connexion habituelle ».";
  const { error } = await sb().auth.signInWithPassword({ email: r.email, password: r.mdp });
  return error ? messageConnexion(error) : "";
}
