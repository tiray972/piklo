// Garde-fou : builder-next-97206 est une application sans rapport, en production. site-platform ne doit jamais s'y
// connecter (voir docs/LOT0-INVENTAIRE.md) : utiliser un projet Firebase dédié ou les données fictives du noyau.
if ([process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, process.env.FIREBASE_PROJECT_ID].includes('builder-next-97206')) {
  throw new Error('site-platform : le projet Firebase builder-next-97206 est interdit. Mettre un projet dédié dans .env.local.');
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true, // <--- ⛔ Ignore les erreurs TS au build
  },
  images: { unoptimized: true },
};

module.exports = nextConfig;
