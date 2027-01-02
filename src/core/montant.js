/**
 * Noyau · montant en toutes lettres
 * Employé par les pièces d'achat et par les contrats.
 */
const U =
  "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf".split(
    " ",
  );
const DZ = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
function centaine(n, final) {
  const c = Math.floor(n / 100),
    r = n % 100,
    L = [];
  if (c) L.push(c === 1 ? "cent" : `${U[c]} cent${!r && final ? "s" : ""}`);
  if (r && r < 20) L.push(U[r]);
  else if (r) {
    const d = Math.floor(r / 10),
      base = d === 7 || d === 9 ? r - (d - 1) * 10 : r % 10;
    if (!base) L.push(DZ[d] + (d === 8 && final ? "s" : ""));
    else L.push(DZ[d] + ((base === 1 || base === 11) && d < 8 ? " et " : "-") + U[base]);
  }
  return L.join(" ");
}
/** 1 250 300 : « un million deux cent cinquante mille trois cents ». */
export function montantEnLettres(n) {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) return String(n);
  if (!n) return U[0];
  const L = [],
    bloc = (x) => Math.floor(n / x) % 1000;
  for (const [x, nom] of [
    [1e9, "milliard"],
    [1e6, "million"],
  ])
    if (bloc(x)) L.push(`${centaine(bloc(x), true)} ${nom}${bloc(x) > 1 ? "s" : ""}`);
  if (bloc(1e3)) L.push(bloc(1e3) === 1 ? "mille" : `${centaine(bloc(1e3), false)} mille`);
  if (n % 1000) L.push(centaine(n % 1000, true));
  return L.join(" ");
}
