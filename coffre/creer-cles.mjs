// À lancer UNE fois sur le PC du vendeur : node coffre/creer-cles.mjs <dossier-prive>
// Crée une clé de signature en ligne par logiciel et le code du coffre. Ne remplace jamais un fichier existant et
// n'affiche que les clés publiques (à intégrer aux logiciels). Ne touche pas à cle-privee-licences.pem.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUITS } from './produits.js';
const dir = process.argv[2], racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rel = dir && path.relative(racine, path.resolve(dir));
const die = (m) => { console.error('Erreur : ' + m); process.exit(1); };
if (!dir || !fs.existsSync(dir)) die('usage : node coffre/creer-cles.mjs <dossier-prive existant>');
if (!rel.startsWith('..') && !path.isAbsolute(rel)) die('le dossier privé ne doit pas être dans le dépôt.');
const ecrire = (f, t) => { try { fs.writeFileSync(path.join(dir, f), t, { flag: 'wx', mode: 0o600 }); return true; } catch (e) { if (e.code !== 'EEXIST') throw e; console.log(`${f} existe déjà : conservé.`); return false; } };
for (const [k, p] of Object.entries(PRODUITS)) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519'), f = `cle-en-ligne-${k}.pem`;
  if (ecrire(f, privateKey.export({ type: 'pkcs8', format: 'pem' }))) console.log(`${p.nom} : ${f} (secret ${p.cle})\nClé publique à intégrer au logiciel :\n${publicKey.export({ type: 'spki', format: 'pem' })}`);
}
const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = Array.from({ length: 6 }, () => Array.from({ length: 5 }, () => A[crypto.randomInt(A.length)]).join('')).join('-');
if (ecrire('code-coffre.txt', code + '\n')) console.log('Code du coffre : code-coffre.txt. Recopiez-le sur papier, puis gardez-le en lieu sûr.');
