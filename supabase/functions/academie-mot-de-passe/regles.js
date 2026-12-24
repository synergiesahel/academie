/**
 * Mots de passe de l'Académie : règles, sans accès réseau (testées dans tests/mot-de-passe.test.js).
 * `base` donne accès aux comptes et aux fiches d'accès ; index.ts le relie à Supabase.
 *
 * Qui réinitialise : la gérante (fiche d'accès), et tout compte portant academie_reinitialise = true
 * dans app_metadata, que seule la clé de service peut écrire.
 * Première connexion : le mot de passe commun donné par la direction ouvre le choix du sien, tant qu'aucun
 * n'a été choisi. Il ne devient jamais le mot de passe d'un compte. Il ne vaut pas pour la gérante,
 * dont le compte valide, signe et donne les droits.
 * État du mot de passe, dans app_metadata.academie_mdp : absent (jamais choisi), provisoire, choisi.
 */
const LETTRES = "abcdefghijkmnpqrstuvwxyz",
  CAPITALES = "ABCDEFGHJKLMNPQRSTUVWXYZ",
  CHIFFRES = "23456789";

/** Motif de refus d'un mot de passe, ou "" s'il convient. bcrypt ne lit que 72 octets. */
export function defaut(mdp) {
  if (typeof mdp !== "string" || mdp.length < 10) return "Choisissez au moins 10 caractères.";
  if (new TextEncoder().encode(mdp).length > 72) return "Ce mot de passe est trop long.";
  if (!/[a-z]/.test(mdp) || !/[A-Z]/.test(mdp) || !/\d/.test(mdp))
    return "Mettez au moins une minuscule, une majuscule et un chiffre.";
  return "";
}

/** Mot de passe provisoire de 12 caractères, sans caractères qui se confondent (0 et O, 1 et l). */
export function provisoire() {
  const tous = LETTRES + CAPITALES + CHIFFRES;
  for (;;) {
    let m = "";
    while (m.length < 12) {
      const [n] = crypto.getRandomValues(new Uint8Array(1));
      if (n < 256 - (256 % tous.length)) m += tous[n % tous.length];
    }
    if (!defaut(m)) return m;
  }
}

const memeAdresse = (a, b) => Boolean(a) && String(a).toLowerCase() === String(b || "").toLowerCase();
const refus = (status, message) => ({ status, corps: { message } });
const ok = (corps) => ({ status: 200, corps });
const reinitialise = (compte) => compte?.app_metadata?.academie_reinitialise === true;

/** Même règle que rattacher() : fiche reliée au compte, sinon fiche encore libre à la même adresse. */
const ficheDe = (fiches, compte) =>
  fiches.find((f) => f.uid === compte.id) || fiches.find((f) => !f.uid && memeAdresse(f.email, compte.email));

/** Rend un mot de passe provisoire à usage immédiat ; même refus quelle que soit la raison. */
async function premiereConnexion({ email, commun }, base) {
  const non = refus(400, "Adresse ou mot de passe incorrect.");
  if (typeof email !== "string" || typeof commun !== "string" || !(await base.communValide(commun))) return non;
  const fiche = (await base.fiches()).find((f) => f.actif !== false && memeAdresse(f.email, email.trim()));
  if (!fiche || fiche.role === "Gérante") return non;
  const compte = (await base.comptes()).find((c) =>
    fiche.uid ? c.id === fiche.uid : memeAdresse(c.email, fiche.email),
  );
  if (compte?.app_metadata?.academie_mdp) return non;
  const mdp = provisoire(),
    adresse = compte ? compte.email : fiche.email;
  await base.noter("premiere_connexion", compte, adresse, fiche.id);
  /* État laissé vide : si la personne ferme la page avant d'avoir choisi, elle peut recommencer. */
  if (compte) await base.changer(compte.id, mdp, null);
  else await base.creer(fiche.email, mdp, null);
  return ok({ mdp, email: adresse });
}

export async function traiter(demande, jeton, base) {
  if (demande.action === "premiere") return premiereConnexion(demande, base);
  const moi = jeton ? await base.compteDuJeton(jeton) : null;
  if (!moi) return refus(401, "Votre session a expiré. Reconnectez-vous.");
  const fiches = (await base.fiches()).filter((f) => f.actif !== false),
    maFiche = ficheDe(fiches, moi),
    autorise = reinitialise(moi) || (maFiche?.uid === moi.id && maFiche.role === "Gérante");
  if (!maFiche && !autorise) return refus(403, "Votre adresse n'est pas inscrite dans l'Académie.");

  if (demande.action === "choisir") {
    const { mdp, actuel } = demande,
      motif = defaut(mdp);
    if (motif) return refus(400, motif);
    if (moi.app_metadata?.academie_mdp === "choisi" && !(await base.motDePasseBon(moi.email, actuel)))
      return refus(400, "Le mot de passe actuel est incorrect.");
    if (await base.motDePasseBon(moi.email, mdp))
      return refus(400, "Choisissez un mot de passe différent de l'actuel.");
    await base.changer(moi.id, mdp, "choisi");
    return ok({});
  }

  if (!autorise) return refus(403, "Réservé à la gérante et aux personnes désignées par la direction.");
  const comptes = await base.comptes(),
    compteDe = (f) => comptes.find((c) => (f.uid ? c.id === f.uid : memeAdresse(c.email, f.email))),
    personnes = fiches.map((f) => ({ id: f.id, nom: f.nom || f.email, email: f.email, compte: compteDe(f) }));
  for (const c of comptes)
    if (reinitialise(c) && !personnes.some((p) => p.compte?.id === c.id))
      personnes.push({ id: c.id, nom: c.email, email: c.email, compte: c });
  const autres = personnes.filter((p) => p.compte?.id !== moi.id);

  if (demande.action === "liste")
    return ok({
      personnes: autres
        .map((p) => ({ id: p.id, nom: p.nom, email: p.email, etat: p.compte?.app_metadata?.academie_mdp || "aucun" }))
        .sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
    });

  if (demande.action === "reinitialiser") {
    const p = autres.find((x) => x.id === demande.id);
    if (!p) return refus(404, "Personne introuvable, ou accès désactivé.");
    const mdp = provisoire();
    /* Journal d'abord : pas de réinitialisation sans trace. */
    await base.noter("reinitialisation_mdp", moi, p.compte ? p.compte.email : p.email, p.id);
    if (p.compte) await base.changer(p.compte.id, mdp, "provisoire");
    else await base.creer(p.email, mdp, "provisoire");
    return ok({ mdp, nom: p.nom, email: p.compte ? p.compte.email : p.email });
  }
  return refus(400, "Demande inconnue.");
}
