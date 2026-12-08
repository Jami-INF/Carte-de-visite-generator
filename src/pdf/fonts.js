import { Font } from '@react-pdf/renderer';

// TTF statiques livrés avec le site : aucun appel à un service de polices.
const fonts = `${import.meta.env.BASE_URL}fonts/`;
Font.register({
  family: 'Roboto',
  fonts: [
    {
      src: fonts + 'roboto-light.ttf',
      fontWeight: 300,
    },
    {
      src: fonts + 'roboto-regular.ttf',
      fontWeight: 400,
    },
    {
      src: fonts + 'roboto-medium.ttf',
      fontWeight: 500,
    },
    {
      src: fonts + 'roboto-bold.ttf',
      fontWeight: 700,
    },
  ],
});

// PT Serif pour le template Élégant (TTF statiques, même contrainte).
Font.register({
  family: 'PT Serif',
  fonts: [
    {
      src: fonts + 'pt-serif-regular.ttf',
      fontWeight: 400,
    },
    {
      src: fonts + 'pt-serif-bold.ttf',
      fontWeight: 700,
    },
  ],
});

// Pas de césure automatique : sur une carte de visite, un mot coupé
// est toujours une erreur.
Font.registerHyphenationCallback((word) => [word]);
