// Coffre des licences de ZintaServices : aucune adresse publique, seul le site (liaison COFFRE) peut l'appeler.
import { DurableObject } from 'cloudflare:workers';
import { EmailMessage } from 'cloudflare:email';
import { administrateur } from '../tools/pages-functions/lib/acces.js';
import { creerCoffre, Refus } from './coeur.js';

const TE = new TextEncoder(), b64 = (o) => btoa(String.fromCharCode(...new Uint8Array(o))), b64u = (o) => b64(o).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const pem = (t) => Uint8Array.from(atob(t.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
const OPERATIONS = ['etat', 'preparer', 'creer', 'revoir'];

export class Coffre extends DurableObject {
  file = Promise.resolve(); cles = new Map();
  constructor(ctx, env) {
    super(ctx, env); const s = ctx.storage;
    this.coffre = creerCoffre({
      store: { get: (k) => s.get(k), put: (k, v) => s.put(k, v), delete: (k) => s.delete(k), list: async (prefix) => [...await s.list({ prefix })] },
      now: () => Date.now(), aCle: (n) => !!env[n], signer: (n, t) => this.signer(n, t), alerter: (t) => this.alerter(t),
      lireCommande: async (ref) => { const c = await env.DB.prepare('SELECT ref, statut, nom, org, email, articles, total, montant FROM commandes WHERE ref = ?').bind(ref).first(); return c && { ...c, articles: JSON.parse(c.articles) }; },
      reglages: { admin: env.ADMIN_LOCAL === 'oui' ? 'essai local' : env.ADMIN_EMAIL, limite: Number(env.LIMITE_JOUR) || 20, delai: (Number(env.DELAI_SECONDES) || 60) * 1000 },
    });
  }
  async signer(nom, texte) {
    if (!this.cles.has(nom)) this.cles.set(nom, await crypto.subtle.importKey('pkcs8', pem(this.env[nom]), { name: 'Ed25519' }, false, ['sign']));
    return b64u(await crypto.subtle.sign({ name: 'Ed25519' }, this.cles.get(nom), TE.encode(texte)));
  }
  /** Alerte par e-mail : une panne d'envoi ne bloque pas la livraison, elle est notée dans les journaux. */
  async alerter(texte) {
    const { ALERTE, ALERTE_EMAIL: a, ALERTE_DE: de } = this.env; if (!ALERTE || !a) return;
    const brut = [`From: ZintaServices <${de}>`, `To: <${a}>`, `Subject: =?utf-8?B?${b64(TE.encode('Licences ZintaServices : activité du coffre'))}?=`, `Message-ID: <${crypto.randomUUID()}@${de.split('@')[1]}>`, `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '',
      b64(TE.encode(`${texte}\n\nSi ce n'est pas vous, changez tout de suite le mot de passe de votre boîte e-mail, puis déconnectez-vous de l'espace admin.`)).replace(/.{76}/g, '$&\r\n')].join('\r\n');
    this.ctx.waitUntil(ALERTE.send(new EmailMessage(de, a, brut)).catch((e) => console.error('alerte non envoyée', e && e.message)));
  }
  /** Une opération à la fois : deux demandes simultanées ne peuvent pas signer deux fois. */
  operer(op, corps, qui) {
    const r = this.file.then(async () => {
      try { const o = await this.coffre[op](corps, qui); await this.reveiller(); return { statut: 200, corps: o }; }
      catch (e) { if (e instanceof Refus) return { statut: e.statut, corps: { erreur: e.message } }; console.error('coffre', op, e && e.message); return { statut: 500, corps: { erreur: 'Le coffre ne répond pas. Réessayez.' } }; }
    });
    this.file = r; return r;
  }
  async reveiller() { const t = await this.coffre.prochaine(); if (t !== null) await this.ctx.storage.setAlarm(t); }
  /** Minuteur du serveur : crée la clé suivante, même si l'administrateur a fermé la page. */
  alarm() { const r = this.file.then(async () => { await this.coffre.avancer(); await this.reveiller(); }); this.file = r.catch(() => {}); return r; }
}
export default {
  async fetch(request, env) {
    const op = new URL(request.url).pathname.slice(1); if (request.method !== 'POST' || !OPERATIONS.includes(op)) return new Response(null, { status: 404 });
    // l'identité est vérifiée ici, avec le jeton signé par Cloudflare Access : le site ne fait que le transmettre
    const jeton = request.headers.get('Cf-Access-Jwt-Assertion') || '', local = env.ADMIN_LOCAL === 'oui';
    const qui = await administrateur(new Request(local ? 'http://localhost/' : 'https://coffre/', { headers: { 'Cf-Access-Jwt-Assertion': jeton } }), { ...env, ADMIN_EMAILS: env.ADMIN_EMAIL });
    if (!qui) return Response.json({ erreur: 'Ce compte ne peut pas créer de licence.' }, { status: 403 });
    const r = await env.COFFRE.get(env.COFFRE.idFromName('coffre')).operer(op, await request.json(), qui);
    return Response.json(r.corps, { status: r.statut });
  },
};
