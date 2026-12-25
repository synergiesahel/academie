/** Interface · icônes du menu : tracé simple de 20 px, couleur du texte. */
const T = {
  Accueil: "M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z",
  "Mon espace": "M10 10a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 10 10zM3.8 17c.5-3.2 3-4.8 6.2-4.8s5.700 1.600 6.200 4.800",
  Pilotage: "M3.500 16.500h13M5.500 13.500V9M10 13.500V4.500M14.500 13.500V7",
  Équipe:
    "M7.500 9.500a2.700 2.700 0 1 0 0-5.400 2.700 2.700 0 0 0 0 5.400zM2.500 16c.3-2.700 2.300-4 5-4s4.700 1.300 5 4M13 4.400a2.600 2.600 0 0 1 0 4.900M14.700 12.200c1.700.5 2.600 1.800 2.800 3.800",
  Contrats: "M5 3h6.500L15 6.500V17H5zM11.500 3v3.500H15M7.500 10h5M7.500 13h3",
  "Documents et paie": "M3 6h14v9.500H3zM3 9h14M6 12.500h3.500M5.500 6V4h9v2",
  Comptabilité:
    "M4 3h12v14H4zM6.500 5.500h7v3h-7zM7 11.500v.1M10 11.500v.1M13 11.500v.1M7 14.300v.1M10 14.300v.1M13 14.300v.1",
  Formation: "M2.500 7.500 10 4l7.500 3.500L10 11zM5.500 9v4.500c2.500 1.800 6.500 1.800 9 0V9M17.500 7.500V12",
  Réglages:
    "M4 6h7M14.500 6H16M4 14h1.500M9 14h7M12.700 7.800a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600zM7.200 15.800a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600z",
  Aide: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8 8.200c.1-1.200 1-1.900 2.100-1.900 1.200 0 2 .7 2 1.700 0 1.500-2.100 1.600-2.100 3.200M10 13.800v.1",
  Menu: "M3.500 6h13M3.500 10h13M3.500 14h13",
};
export const icone = (k) =>
  `<svg class="ico" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="${T[k] || T.Menu}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
