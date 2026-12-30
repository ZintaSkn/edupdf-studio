// Identité légale de l'entreprise (RCCM, siège) : saisie à la main, publiée seulement une fois verrouillée.
import { Refus, ligne, noter } from './contenus.js';
const refuser = (m, s) => { throw new Refus(m, s); };
const VIDE = { rccm: '', adresse: '', verrou: 0 };
export const lire = async (db) => { const r = await db.prepare("SELECT valeur FROM reglages WHERE cle = 'entreprise'").first(); return r ? { ...VIDE, ...JSON.parse(r.valeur) } : VIDE; };
/** Version lue par le client, comparée dans la requête : deux pages ouvertes ne s'écrasent pas. */
async function ecrire(db, qui, avant, apres, action) {
  const r = await db.prepare("INSERT INTO reglages (cle, valeur, modifie_le) VALUES ('entreprise', ?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur, modifie_le = excluded.modifie_le WHERE reglages.valeur = ?").bind(JSON.stringify(apres), Date.now(), JSON.stringify(avant)).run();
  if (!r.meta.changes) refuser('Ces informations ont changé entre-temps. Rechargez la page.', 409);
  await noter(db, qui, action, 'entreprise', apres.rccm).run();
}
export async function regler(db, qui, b) {
  const a = await lire(db);
  if (b.action === 'deverrouiller') {
    if (!a.verrou) refuser('Ces informations ne sont pas verrouillées.', 409);
    if (ligne(b.confirme, 60, 'RCCM').toUpperCase() !== a.rccm) refuser('Le numéro saisi ne correspond pas au RCCM verrouillé.');
    return ecrire(db, qui, a, { ...a, verrou: 0 }, 'RCCM déverrouillé');
  }
  if (a.verrou) refuser('Le RCCM est verrouillé. Déverrouillez-le avant de le modifier.', 423);
  const n = { rccm: ligne(b.rccm, 40, 'RCCM').toUpperCase(), adresse: ligne(b.adresse, 160, 'Adresse'), verrou: b.action === 'verrouiller' ? 1 : 0, le: Date.now() };
  if (n.rccm && !/^(?=.*\d)[A-Z]{2}[A-Z0-9 ./-]{6,38}$/.test(n.rccm)) refuser('RCCM : recopiez-le comme sur votre registre, par exemple CI-ABJ-03-2026-B12-01234.');
  if (n.verrou && !n.rccm) refuser('Saisissez le RCCM avant de le verrouiller.');
  return ecrire(db, qui, a, n, n.verrou ? 'RCCM verrouillé et publié' : 'RCCM enregistré');
}
