// Service d'alertes de ZintaServices : aucune adresse publique, appelé par le site (liaison ALERTES) et par le minuteur.
import { EmailMessage } from 'cloudflare:email';
import { creerAlertes, message } from './coeur.js';

function alertes(env) {
  const { COURRIER, ALERTE_EMAIL: a, DE: de, DB: db } = env; if (!COURRIER || !a) return null;
  return creerAlertes({ db, now: () => Date.now(), envoyer: (objet, texte) => COURRIER.send(new EmailMessage(de, a, message({ de, a, objet, texte, id: crypto.randomUUID(), le: Date.now() }))) });
}
const essayer = async (f, nom) => { try { await f(); } catch (e) { console.error('alerte', nom, e && e.message); } };
export default {
  async fetch(request, env) {
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/nouveau') return new Response(null, { status: 404 });
    const x = alertes(env); if (x) await essayer(x.nouveautes, 'nouveautés'); return new Response(null, { status: 204 });
  },
  async scheduled(evenement, env) { const x = alertes(env); if (!x) return; await essayer(x.nouveautes, 'nouveautés'); await essayer(x.resume, 'résumé'); },
};
