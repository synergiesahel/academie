/**
 * Interface · messages de l'application
 * Bandeau fixe en bas de l'écran, hors de la page : il survit au nouveau
 * rendu d'une rubrique. Sert à signaler une coupure des mises à jour en direct
 * (sans lui, un écran périmé se présenterait comme à jour) et un conflit de saisie.
 */
function bandeau(etat, texte, duree) {
  let e = document.getElementById("etatConnexion");
  if (!e) {
    e = document.createElement("div");
    e.id = "etatConnexion";
    e.setAttribute("role", "status");
    document.body.append(e);
  }
  e.dataset.etat = etat;
  e.textContent = texte;
  if (duree) setTimeout(() => e.textContent === texte && e.remove(), duree);
}

export function etatConnexion(etat) {
  if (etat === "coupee") bandeau(etat, "Connexion interrompue : les données affichées peuvent dater.");
  else if (document.getElementById("etatConnexion")) bandeau(etat, "Connexion rétablie, données à jour.", 4000);
}

/** Le rôle de la personne a changé pendant qu'elle travaille : le bandeau reste jusqu'au rechargement. */
export function annoncerAcces() {
  if (typeof document === "undefined" || document.getElementById("accesChange")) return;
  const e = document.createElement("div"),
    b = document.createElement("button");
  e.id = "accesChange";
  e.setAttribute("role", "status");
  e.textContent = "Votre rôle a changé. Enregistrez votre saisie, puis rechargez la page. ";
  b.type = "button";
  b.className = "btn";
  b.textContent = "Recharger";
  b.onclick = () => location.reload();
  e.append(b);
  document.body.append(e);
}

export function annoncerConflit(texte) {
  if (typeof document !== "undefined") bandeau("conflit", texte, 12000);
}
