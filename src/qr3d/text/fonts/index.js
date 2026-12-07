// Fichier généré par scripts/preparer-polices.py — ne pas éditer.
//
// Chaque police est en import dynamique : son poids n'est chargé
// que lorsqu'on ajoute réellement du texte au modèle.

export const FONTS = [
  {
    "id": "inter-bold",
    "label": "Inter Gras",
    "note": "Sans serif neutre. Le choix par défaut.",
    "licence": "SIL Open Font License 1.1"
  },
  {
    "id": "inter-regular",
    "label": "Inter",
    "note": "Plus léger : à réserver aux grandes tailles.",
    "licence": "SIL Open Font License 1.1"
  },
  {
    "id": "archivo-black",
    "label": "Archivo Black",
    "note": "Très gras. Le plus sûr à imprimer, même petit.",
    "licence": "SIL Open Font License 1.1"
  },
  {
    "id": "roboto-condensed-bold",
    "label": "Roboto Condensed Gras",
    "note": "Étroit : pour un texte long sur une plaque étroite.",
    "licence": "Apache License 2.0"
  }
];

export const LOADERS = {
  'inter-bold': () => import('./inter-bold.js'),
  'inter-regular': () => import('./inter-regular.js'),
  'archivo-black': () => import('./archivo-black.js'),
  'roboto-condensed-bold': () => import('./roboto-condensed-bold.js'),
};
