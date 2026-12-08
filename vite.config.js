import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages sert le site depuis /<nom-du-repo>/, pas depuis la racine du
// domaine. Sans `base`, les assets sont demandés à /assets/… → 404 → page
// blanche. On déduit le nom du repo de GITHUB_REPOSITORY (fourni par GitHub
// Actions) : renommer le repo ne demande alors aucune modification de code.
// En local, et en dev, on reste à la racine « / ».
const repo = process.env.GITHUB_REPOSITORY?.split('/')[1];

// Ce fichier est chargé comme module ES (« type »: « module » dans
// package.json) : __dirname n'y existe pas.
const here = fileURLToPath(new URL('.', import.meta.url));

// Le générateur de QR 3D manipule des mots de passe wifi : la promesse
// « rien ne quitte l'appareil » doit être vérifiable, pas déclarative.
// `connect-src 'none'` interdit toute requête réseau après chargement.
//
// Deux raisons de n'injecter cette CSP qu'au build, et que sur /qr-3d/ :
//  - en dev, `connect-src 'none'` couperait le websocket HMR de Vite ;
//  - le générateur de cartes lit ses TTF locaux via fetch : il aurait
//    besoin de connect-src 'self'. La CSP stricte reste propre à la 3D.
const CSP =
  "default-src 'self'; " +
  "script-src 'self' 'wasm-unsafe-eval'; " +
  "worker-src 'self'; " +
  "style-src 'self' 'unsafe-inline'; " +
  'img-src ' + "'self'" + ' data: blob:; ' +
  "connect-src 'none'; " +
  "form-action 'none'; " +
  "base-uri 'none'; " +
  "object-src 'none'";

const cspQr3d = {
  name: 'csp-qr3d',
  apply: 'build',
  transformIndexHtml(html, ctx) {
    if (!ctx.path.includes('qr-3d')) return html;
    // Après la déclaration de jeu de caractères, qui doit rester dans les
    // 1024 premiers octets du document.
    return html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
    );
  },
};

export default defineConfig(({ command }) => ({
  base: command === 'build' && repo ? `/${repo}/` : '/',
  plugins: [react(), tailwindcss(), cspQr3d],
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      // Deux applications indépendantes dans un seul déploiement. Chacune a
      // son point d'entrée : la page carte de visite ne charge rien de la 3D,
      // et three.js reste en import dynamique côté QR.
      input: {
        carte: resolve(here, 'index.html'),
        qr3d: resolve(here, 'qr-3d/index.html'),
      },
    },
  },
}));
