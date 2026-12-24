/**
 * Connexion · mots de passe
 * Choix de son propre mot de passe, et réinitialisation de celui d'une autre personne par la
 * gérante et les comptes désignés. La fonction Edge academie-mot-de-passe vérifie tous les droits :
 * cacher un bouton ici ne protège rien.
 */
import { esc } from "../core/format.js";
import { FN_MDP, SB_KEY, sb } from "../core/supabase.js";
import { ecran, hideGate } from "./gate.js";

const ETATS = { aucun: "jamais choisi", provisoire: "provisoire", choisi: "choisi" };

/** Appelle la fonction ; lève une erreur dont le message peut être affiché. */
async function demander(corps) {
  const { data } = await sb().auth.getSession();
  let r, d;
  try {
    r = await fetch(FN_MDP, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SB_KEY,
        Authorization: `Bearer ${data.session ? data.session.access_token : ""}`,
      },
      body: JSON.stringify(corps),
    });
    d = await r.json();
  } catch {
    throw new Error("Service injoignable. Vérifiez la connexion internet, puis réessayez.");
  }
  if (!r.ok) throw Object.assign(new Error(d.message || "Demande refusée."), { status: r.status });
  return d;
}

/**
 * Première connexion avec le mot de passe commun donné par la direction : rend l'adresse et un mot de
 * passe provisoire pour ouvrir la session, ou null si elle est refusée. Une panne lève une erreur :
 * elle ne doit pas passer pour un mauvais mot de passe.
 */
export const premiereConnexion = (email, commun) =>
  demander({ action: "premiere", email, commun }).catch((e) => {
    if (e.status === 400) return null;
    throw e;
  });

/** Vrai si la personne doit choisir son mot de passe avant d'entrer (provisoire, ou jamais choisi). */
export const doitChoisir = (user) => !user.app_metadata || user.app_metadata.academie_mdp !== "choisi";

/** Vrai si le compte connecté peut réinitialiser les mots de passe. */
export const peutReinitialiser = () =>
  demander({ action: "liste" }).then(
    () => true,
    () => false,
  );

/**
 * Écran « Choisissez votre mot de passe ». impose : à l'ouverture, sans annulation possible.
 * apres(session) est appelée avec la nouvelle session, car le changement ferme toutes les autres.
 */
export function choisirMotDePasse(user, { impose, apres }) {
  const g = ecran();
  g.innerHTML = `<form class="box" novalidate><h1>${impose ? "Choisissez votre mot de passe" : "Changer mon mot de passe"}</h1><p>Au moins 10 caractères, avec une minuscule, une majuscule et un chiffre. Le même mot de passe sert au C-VIT si vous y avez un compte.</p><input type="email" autocomplete="username" value="${esc(user.email)}" hidden>${
    impose
      ? ""
      : `<label for="mAct">Mot de passe actuel</label><input id="mAct" type="password" autocomplete="current-password">`
  }<label for="mNew">Nouveau mot de passe</label><input id="mNew" type="password" autocomplete="new-password"><label for="mBis">Le même, une deuxième fois</label><input id="mBis" type="password" autocomplete="new-password"><button type="submit">Enregistrer</button><br><button type="button" class="lnk" id="mNon">${impose ? "Se déconnecter" : "Annuler"}</button><div class="msg" id="mMsg" role="status"></div></form>`;
  const q = (s) => g.querySelector(s),
    m = q("#mMsg"),
    b = q("[type=submit]");
  const dire = (t, err) => {
    m.className = err ? "msg err" : "msg";
    m.textContent = t;
  };
  q("#mNon").onclick = async () => {
    if (!impose) return hideGate();
    await sb().auth.signOut({ scope: "local" });
    location.reload();
  };
  q("form").onsubmit = async (ev) => {
    ev.preventDefault();
    const mdp = q("#mNew").value;
    if (mdp !== q("#mBis").value) return dire("Les deux saisies sont différentes.", true);
    b.disabled = true;
    dire("Enregistrement…");
    try {
      await demander({ action: "choisir", mdp, actuel: impose ? undefined : q("#mAct").value });
    } catch (e) {
      b.disabled = false;
      return dire(e.message, true);
    }
    const { data, error } = await sb().auth.signInWithPassword({ email: user.email, password: mdp });
    if (error) {
      /* Le mot de passe est changé, seule la reconnexion a échoué : repartir de l'écran de connexion. */
      await sb().auth.signOut({ scope: "local" });
      return location.reload();
    }
    apres(data.session);
  };
  q(impose ? "#mNew" : "#mAct").focus();
}

/** Écran de réinitialisation. fermer : appelée à la fermeture (par défaut, retour à l'application). */
export async function ouvrirReinitialisation(fermer = hideGate) {
  const g = ecran();
  g.innerHTML = `<div class="box"><h1>Réinitialiser un mot de passe</h1><div id="rCorps"><p>Lecture de la liste…</p></div><button type="button" class="lnk" id="rNon">Fermer</button><div class="msg" id="rMsg" role="status"></div></div>`;
  const q = (s) => g.querySelector(s),
    m = q("#rMsg");
  q("#rNon").onclick = () => fermer();
  const dire = (t, err) => {
    m.className = err ? "msg err" : "msg";
    m.textContent = t;
  };
  let personnes;
  try {
    ({ personnes } = await demander({ action: "liste" }));
  } catch (e) {
    if (q("#rCorps")) q("#rCorps").innerHTML = "";
    return dire(e.message, true);
  }
  if (!q("#rCorps")) return;
  q("#rCorps").innerHTML =
    `<p>La personne reçoit un mot de passe provisoire et en choisit un autre à sa connexion. Ses sessions ouvertes sont fermées, au C-VIT aussi.</p><label for="rQui">Personne</label><select id="rQui"><option value="">Choisir une personne</option>${personnes.map((p) => `<option value="${esc(p.id)}">${esc(p.nom)} (${ETATS[p.etat] || esc(p.etat)})</option>`).join("")}</select><button type="button" id="rOk">Réinitialiser</button>`;
  const b = q("#rOk"),
    s = q("#rQui");
  /* Deuxième clic pour confirmer : l'ancien mot de passe est perdu aussitôt. */
  let confirme = "";
  s.onchange = () => {
    confirme = "";
    b.textContent = "Réinitialiser";
    dire("");
  };
  b.onclick = async () => {
    const p = personnes.find((x) => x.id === s.value);
    if (!p) return dire("Choisissez une personne.", true);
    if (confirme !== p.id) {
      confirme = p.id;
      b.textContent = "Confirmer";
      return dire(`Le mot de passe actuel de ${p.nom} ne marchera plus.`);
    }
    b.disabled = s.disabled = true;
    dire("Réinitialisation…");
    try {
      const r = await demander({ action: "reinitialiser", id: p.id });
      if (!q("#rCorps")) return;
      dire("");
      q("#rCorps").innerHTML =
        `<p>Mot de passe provisoire de ${esc(r.nom)}, à utiliser avec l'adresse ${esc(r.email)} :</p><output class="provisoire">${esc(r.mdp)}</output><p>Notez-le maintenant : il ne sera plus affiché. Transmettez-le de vive voix ou par message privé.</p>`;
    } catch (e) {
      b.disabled = s.disabled = false;
      dire(e.message, true);
    }
  };
}
