/**
 * Interface · liens de messagerie
 * Vérification d'adresse web et liens de rédaction Gmail et Outlook.
 */
export function okUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:";
  } catch (e) {
    return false;
  }
}
export function gmailLink(to, su, body) {
  return (
    "https://mail.google.com/mail/?view=cm&fs=1&to=" +
    encodeURIComponent(to || "") +
    "&su=" +
    encodeURIComponent(su || "") +
    "&body=" +
    encodeURIComponent(body || "")
  );
}
export function outlookLink(to, su, body) {
  return (
    "https://outlook.office.com/mail/deeplink/compose?to=" +
    encodeURIComponent(to || "") +
    "&subject=" +
    encodeURIComponent(su || "") +
    "&body=" +
    encodeURIComponent(body || "")
  );
}
