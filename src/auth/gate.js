/**
 * Connexion · écran de connexion
 * Trois états : saisie de l'adresse, saisie du code à usage unique reçu par
 * courriel (envoyé par Supabase Auth via Brevo), refus si l'adresse n'est pas
 * inscrite ou désactivée, et panne du service. La création du compte d'une adresse inscrite passe
 * par la fonction Edge academie-acces.
 */
import { esc } from "../core/format.js";
import { FN, HERE, SB_KEY, sb } from "../core/supabase.js";

let gate = null;

/** Affiche l'écran « Connexion… » pendant le démarrage. */
export function showConnecting() {
  gate = document.createElement("div");
  gate.id = "ssaGate";
  gate.innerHTML = `<div class="box"><p>Connexion…</p></div>`;
  (document.body || document.documentElement).append(gate);
}

/** Retire l'écran de connexion une fois la session ouverte. */
export function hideGate() {
  if (gate) {
    gate.remove();
    gate = null;
  }
}

/** Vrai si le service n'a pas pu envoyer le code : courriel, réseau ou serveur. */
export const envoiEnPanne = (e) =>
  /^hook_|^unexpected_failure$/.test(e.code || "") || e.name === "AuthRetryableFetchError" || e.status >= 500;

/** step : "email" (par défaut), "code", "refus" ou "panne". note : {t, err}. */
export function showGate(step, note, email) {
  if (!gate) {
    gate = document.createElement("div");
    gate.id = "ssaGate";
    document.body.append(gate);
  }
  if (step === "refus") {
    gate.innerHTML = `<div class="box"><h1>Accès non autorisé</h1><p>L'adresse ${esc(email || "")} n'est pas inscrite dans l'Académie, ou son accès est désactivé. Demandez à la direction de vous inscrire.</p><button type="button" id="gOut">Changer d'adresse</button></div>`;
    gate.querySelector("#gOut").onclick = async () => {
      await sb().auth.signOut();
      showGate("email");
    };
    return;
  }
  if (step === "panne") {
    gate.innerHTML = `<div class="box"><h1>Connexion au service impossible</h1><p>Vos données n'ont pas pu être chargées. Votre accès n'est pas en cause : vérifiez la connexion internet, puis réessayez.</p><button type="button" id="gRe">Réessayer</button></div>`;
    gate.querySelector("#gRe").onclick = () => location.reload();
    return;
  }
  if (step === "code") {
    gate.innerHTML = `<div class="box"><h1>Vérifiez votre messagerie</h1><p>Un message vient d'être envoyé à ${esc(email)}. Saisissez ci-dessous le code à usage unique qu'il contient. Il peut arriver dans les courriers indésirables.</p><label for="gCode">Code de connexion</label><input id="gCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10"><button type="button" id="gOk">Valider</button><br><button type="button" class="lnk" id="gBack">Autre adresse</button><div class="msg" id="gMsg"></div></div>`;
    const m = gate.querySelector("#gMsg"),
      c = gate.querySelector("#gCode");
    gate.querySelector("#gBack").onclick = () => showGate("email");
    const ok = async () => {
      const token = c.value.replace(/\D/g, "");
      if (token.length < 6) {
        m.className = "msg err";
        m.textContent = "Saisissez le code reçu.";
        return;
      }
      m.className = "msg";
      m.textContent = "Vérification…";
      const { error } = await sb().auth.verifyOtp({ email, token, type: "email" });
      if (error) {
        m.className = "msg err";
        m.textContent = "Code invalide ou expiré.";
      }
    };
    gate.querySelector("#gOk").onclick = ok;
    c.onkeydown = (e) => {
      if (e.key === "Enter") ok();
    };
    c.focus();
    return;
  }
  gate.innerHTML = `<div class="box"><h1>Académie Synergie Sahel</h1><p>Espace réservé au personnel du cabinet. Saisissez l'adresse inscrite par la direction : vous recevrez un code de connexion.</p><label for="gMail">Adresse électronique</label><input id="gMail" type="email" autocomplete="email" value="${esc(email || "")}"><button type="button" id="gSend" title="Recevoir le code de connexion">Continuer</button><div class="msg ${note && note.err ? "err" : ""}" id="gMsg">${esc((note && note.t) || "")}</div></div>`;
  const m = gate.querySelector("#gMsg"),
    i = gate.querySelector("#gMail"),
    b = gate.querySelector("#gSend");
  const send = async () => {
    const e = i.value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) {
      m.className = "msg err";
      m.textContent = "Adresse invalide.";
      return;
    }
    b.disabled = true;
    m.className = "msg";
    m.textContent = "Envoi…";
    try {
      await fetch(FN, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SB_KEY },
        body: JSON.stringify({ email: e }),
      });
    } catch {
      /* la fonction répond de la même façon dans tous les cas : on continue */
    }
    const { error } = await sb().auth.signInWithOtp({
      email: e,
      options: { shouldCreateUser: false, emailRedirectTo: HERE },
    });
    b.disabled = false;
    if (error && /rate|seconds|limit/i.test(error.message)) {
      m.className = "msg err";
      m.textContent = "Trop de demandes rapprochées. Réessayez dans une minute.";
      return;
    }
    /* Panne de l'envoi : le dire, au lieu de demander un code qui n'arrivera pas. Une adresse
       non inscrite (otp_disabled) garde la même réponse qu'une adresse inscrite. */
    if (error && envoiEnPanne(error)) {
      m.className = "msg err";
      m.textContent = "Le code n'a pas pu être envoyé. Réessayez dans quelques minutes, puis prévenez la direction.";
      return;
    }
    showGate("code", null, e);
  };
  b.onclick = send;
  i.onkeydown = (e) => {
    if (e.key === "Enter") send();
  };
  i.focus();
}
