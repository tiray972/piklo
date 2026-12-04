# Piklo — consignes locales

- Lire le [README](README.md), puis la feuille de route [AMELIORATIONS.md](AMELIORATIONS.md) et le dernier `docs/LOT*.md`.
- Projet Firebase : `piklo-3edb2` uniquement. Ne jamais toucher à `builder-next-97206`.
- Tests : `npm test`, `npm run typecheck:platform` ; ne pas lancer `npm run build` pendant le serveur de dev (`.next` partagé).
- Tailwind : seuls certains paliers d'opacité existent (/20, /30, /40…) ; redémarrer le serveur après un changement de config.
- Tests de formulaires : adresses `@example.test` uniquement. Une démo simule l'envoi ; un site actif écrit dans le CRM.
