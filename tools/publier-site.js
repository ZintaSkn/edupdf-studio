// Publie zintaservices.com avec son espace admin : node tools/publier-site.js
// (génère le site, teste l'espace admin, met la base de contenus à jour, puis envoie le tout à Cloudflare Pages)
'use strict';
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const racine = path.join(__dirname, '..'), pf = path.join(__dirname, 'pages-functions');
if (fs.readFileSync(path.join(pf, 'wrangler.toml'), 'utf8').includes('"A-REMPLACER"')) {
  console.error("Publication arrêtée : la base de contenus n'est pas créée (voir docs/ESPACE-ADMIN.md, étape 1).");
  process.exit(1);
}
const lancer = (c, cwd) => execSync(c, { cwd, stdio: 'inherit', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
lancer('node tools/site.js', racine);
lancer('node --no-warnings tools/pages-functions/test.mjs', racine);
lancer('node --no-warnings coffre/test.mjs', racine);
lancer('node --no-warnings alertes/test.mjs', racine);
lancer('npx --yes wrangler@4 d1 migrations apply zinta-contenus --remote', pf);
lancer('npx --yes wrangler@4 deploy', path.join(racine, 'coffre')); // coffre des licences : le site s'y relie
lancer('npx --yes wrangler@4 deploy', path.join(racine, 'alertes')); // alertes par e-mail : même chose
lancer('npx --yes wrangler@4 pages deploy --branch main --commit-dirty=true', pf);
