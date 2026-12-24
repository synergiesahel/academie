/**
 * Envoi des courriels de connexion (codes de l'Académie, liens du C-VIT) par Brevo.
 * Appelée par Supabase Auth, réglage « Send Email hook ». Règles sans accès réseau :
 * testées dans Node (tests/envoi-code.test.js).
 */
const ACADEMIE = "https://academie.synergiesahel.org";
const TOLERANCE = 300; /* secondes : une demande plus ancienne est refusée */

const octets = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Vrai si la demande vient bien de Supabase Auth (signature Standard Webhooks). */
export async function signatureValide(corps, entetes, secret, maintenant = Date.now()) {
  const id = entetes.get("webhook-id"),
    quand = entetes.get("webhook-timestamp"),
    signatures = entetes.get("webhook-signature");
  if (!id || !quand || !signatures || !secret) return false;
  if (!(Math.abs(maintenant / 1000 - Number(quand)) <= TOLERANCE)) return false;
  try {
    const cle = await crypto.subtle.importKey(
      "raw",
      octets(
        secret
          .trim()
          .replace(/^v1,/, "")
          .replace(/^whsec_/, ""),
      ),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const message = new TextEncoder().encode(`${id}.${quand}.${corps}`);
    for (const s of signatures.split(" ")) {
      const [version, valeur] = s.split(",");
      if (version === "v1" && valeur && (await crypto.subtle.verify("HMAC", cle, octets(valeur), message))) return true;
    }
  } catch {
    /* secret ou signature illisible : refus */
  }
  return false;
}

const echapper = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const TEXTES = {
  signup: [
    "Confirmez votre inscription",
    "Confirmez votre adresse pour terminer votre inscription.",
    "Confirmer l'adresse",
  ],
  invite: ["Votre invitation", "Vous êtes invité à créer votre compte.", "Accepter l'invitation"],
  recovery: ["Votre nouveau mot de passe", "Vous avez demandé à changer de mot de passe.", "Changer le mot de passe"],
  magiclink: ["Votre connexion", "Vous avez demandé à vous connecter.", "Se connecter"],
  email: ["Votre connexion", "Vous avez demandé à vous connecter.", "Se connecter"],
  email_change: ["Votre changement d'adresse", "Confirmez le changement de votre adresse.", "Confirmer le changement"],
  reauthentication: ["Votre code de vérification", "Saisissez ce code pour confirmer votre identité.", ""],
};

function composer({ a, code, hash, type, redirection, base }) {
  const academie = redirection === ACADEMIE || redirection.startsWith(ACADEMIE + "/"),
    nom = academie ? "Académie Synergie Sahel" : "C-VIT";
  let [sujet, phrase, bouton] = TEXTES[type] || TEXTES.magiclink;
  if (academie && type !== "email_change") {
    sujet = "Votre code de connexion";
    phrase = "Saisissez ce code dans la page de connexion de l'Académie.";
    bouton = "";
  }
  const lien =
    bouton &&
    `${base}/auth/v1/verify?token=${encodeURIComponent(hash)}&type=${encodeURIComponent(type)}&redirect_to=${encodeURIComponent(redirection)}`;
  const fin = "Ce message n'est valable que peu de temps. Si vous n'êtes pas à l'origine de la demande, ignorez-le.";
  return {
    a,
    nom,
    sujet: `${sujet} · ${nom}`,
    texte: [phrase, lien ? `${bouton} : ${lien}` : `Code : ${code}`, fin].join("\n\n"),
    html: `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#eef1f6;font-family:Arial,sans-serif;color:#0f2a47"><div style="max-width:460px;margin:auto;background:#fff;padding:28px"><h1 style="font-size:20px;margin:0 0 14px">${echapper(nom)}</h1><p style="font-size:15px;line-height:1.5">${echapper(phrase)}</p>${
      lien
        ? `<p style="margin:22px 0"><a href="${echapper(lien)}" style="background:#0f2a47;color:#fff;padding:12px 18px;text-decoration:none;font-weight:bold">${echapper(bouton)}</a></p>`
        : `<p style="font-size:30px;font-weight:bold;letter-spacing:5px;margin:22px 0">${echapper(code)}</p>`
    }<p style="font-size:13px;line-height:1.5;color:#4d5a6d">${echapper(fin)}</p></div></body></html>`,
  };
}

/** Courriels à envoyer pour une demande de Supabase Auth : un seul, ou deux pour un changement d'adresse. */
export function courriels(demande, base) {
  const u = demande.user || {},
    d = demande.email_data || {},
    type = d.email_action_type || "",
    commun = { type, redirection: d.redirect_to || d.site_url || "", base };
  /* Changement d'adresse : Supabase croise les noms, token_hash_new va avec l'adresse actuelle. */
  if (type === "email_change" && d.token_hash_new && u.new_email)
    return [
      composer({ ...commun, a: u.email, code: d.token, hash: d.token_hash_new }),
      composer({ ...commun, a: u.new_email, code: d.token_new, hash: d.token_hash }),
    ];
  return [
    composer({ ...commun, a: (type === "email_change" && u.new_email) || u.email, code: d.token, hash: d.token_hash }),
  ];
}
