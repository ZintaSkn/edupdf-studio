// Coffre des licences : logique commune (Node pour les tests, Cloudflare en ligne).
//  - une licence n'est signée que pour une commande payée, avec la durée et la quantité de la commande ;
//  - chaque signature est confirmée par une clé d'accès (empreinte, visage, code), vérifiée ICI, pour ces licences précises ;
//  - une commande ne donne qu'une fois ses licences : les redemander redonne les mêmes ;
//  - enregistrer ou retirer un appareil demande un code gardé hors ligne, bloqué une heure après 5 erreurs.
import { b64u, sha256, egaux, verifierCreation, verifierAccord } from './webauthn.js';
import { PRODUITS, Refus } from './produits.js';
export { Refus };

const TE = new TextEncoder(), DUREE = 5 * 60e3, HEURE = 3600e3, JOUR = 864e5;

/** Dépendances : store { get, put, delete, list(prefixe) → [[clé, valeur]] }, now(), lireCommande(ref), signer(nomCle, texte) → base64url, aCle(nomCle), alerter(texte). */
export function creerCoffre({ store, now, lireCommande, signer, aCle, alerter, reglages: { origine, rpId, code, limite = 20 } }) {
  const appareils = () => store.list('app:');
  async function nouveauDefi(d) {
    const t = now(); for (const [k, v] of await store.list('defi:')) if (v.fin < t) await store.delete(k);
    const defi = b64u(crypto.getRandomValues(new Uint8Array(32))); await store.put('defi:' + defi, { ...d, fin: t + DUREE }); return defi;
  }
  /** Un défi ne sert qu'une fois, réussi ou non. */
  async function prendreDefi(defi, type) {
    const k = 'defi:' + String(defi).slice(0, 60), d = await store.get(k); if (d) await store.delete(k);
    if (!d || d.type !== type || d.fin < now()) throw new Refus('Cette confirmation a expiré. Recommencez.', 409); return d;
  }
  async function exigerCode(saisi) {
    const t = now(), e = (await store.get('echecs')) || { n: 0, le: 0 }, n = t - e.le > HEURE ? 0 : e.n;
    if (!code || code.length < 20) throw new Refus('Le coffre n’est pas encore configuré.', 503);
    if (n >= 5) throw new Refus('Trop d’essais. Réessayez dans une heure.', 429);
    const net = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (egaux(await sha256(net(saisi)), await sha256(net(code)))) { await store.delete('echecs'); return; }
    await store.put('echecs', { n: n + 1, le: t }); throw new Refus('Code du coffre incorrect.', 403);
  }
  async function commandePayee(ref) {
    const c = /^CMD-[\w-]{4,40}$/.test(String(ref)) ? await lireCommande(ref) : null; if (!c) throw new Refus('Commande introuvable.', 404);
    if (!['payee', 'livree'].includes(c.statut)) throw new Refus('Marquez d’abord la commande payée.', 409);
    if (c.montant === null || c.montant < c.total) throw new Refus('Le montant reçu est inférieur au total de la commande.', 409);
    return c;
  }
  const produit = (k) => { const p = Object.hasOwn(PRODUITS, String(k)) && PRODUITS[k]; if (!p) throw new Refus('Logiciel inconnu.'); if (!aCle(p.cle)) throw new Refus(`La création en ligne n’est pas activée pour ${p.nom}.`, 503); return p; };

  return {
    async etat() {
      return { logiciels: Object.keys(PRODUITS).filter((k) => aCle(PRODUITS[k].cle)), rpId, appareils: (await appareils()).map(([id, a]) => ({ id: id.slice(4), nom: a.nom, le: a.le })),
        emises: (await store.list('lic:')).map(([k, v]) => { const [, ref, logiciel] = k.split(':'); return { ref, logiciel, le: v.le, nb: v.contenus.length }; }) };
    },
    async defi() { return { defi: await nouveauDefi({ type: 'enroler' }), rpId, appareils: (await appareils()).map(([k]) => k.slice(4)) }; },
    async enroler({ code: saisi, nom, defi, reponse }) {
      await exigerCode(saisi); await prendreDefi(defi, 'enroler');
      if ((await appareils()).length >= 5) throw new Refus('Cinq appareils au plus : retirez-en un d’abord.', 409);
      let compteur; try { compteur = await verifierCreation(reponse, { defi, origine, rpId }); } catch { throw new Refus('Cet appareil n’a pas pu être vérifié. Recommencez.', 403); }
      if (await store.get('app:' + reponse.id)) throw new Refus('Cet appareil est déjà enregistré.', 409);
      const n = String(nom || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 60) || 'Appareil';
      await store.put('app:' + reponse.id, { nom: n, cle: reponse.cle, alg: reponse.alg, compteur, le: now() });
      await alerter(`Un appareil peut maintenant confirmer les licences : ${n}.`); return { nom: n };
    },
    async retirer({ code: saisi, id }) {
      await exigerCode(saisi); const a = await store.get('app:' + id); if (!a) throw new Refus('Appareil introuvable.', 404);
      await store.delete('app:' + id); await alerter(`Appareil retiré du coffre des licences : ${a.nom}.`); return { nom: a.nom };
    },
    /** Première étape : les licences exactes à signer sont figées ici, puis montrées à l'administrateur. */
    async preparer({ ref, logiciel, postes }) {
      const p = produit(logiciel), c = await commandePayee(ref), l = c.articles.filter(p.concerne); if (!l.length) throw new Refus(`Cette commande ne contient pas ${p.nom}.`);
      const app = await appareils(); if (!app.length) throw new Refus('Enregistrez d’abord un appareil de confirmation.', 409);
      const deja = await store.get(`lic:${ref}:${logiciel}`), contenus = deja ? deja.contenus : p.contenus(c, l, postes, now());
      return { defi: await nouveauDefi({ type: 'creer', ref, logiciel, contenus }), rpId, appareils: app.map(([k]) => k.slice(4)), nom: p.nom, resume: p.resume(contenus), deja: deja ? deja.le : null };
    },
    async creer({ defi, reponse }) {
      const d = await prendreDefi(defi, 'creer'), k = 'app:' + String(reponse && reponse.id).slice(0, 1400), a = await store.get(k);
      if (!a) throw new Refus('Cet appareil n’est pas enregistré.', 403);
      let compteur; try { compteur = await verifierAccord(reponse, a, { defi, origine, rpId }); } catch { throw new Refus('Confirmation refusée. Recommencez.', 403); }
      await store.put(k, { ...a, compteur });
      const p = produit(d.logiciel), c = await commandePayee(d.ref), cle = `lic:${d.ref}:${d.logiciel}`, deja = await store.get(cle), contenus = deja ? deja.contenus : d.contenus, t = now();
      if (!deja && (await store.list('lic:')).filter(([, v]) => t - v.le < JOUR).length >= limite) throw new Refus(`Limite de sécurité atteinte : ${limite} commandes livrées en 24 heures.`, 429);
      const cles = []; for (const x of contenus) { const s = b64u(TE.encode(JSON.stringify(x))); cles.push(`SKN1.${s}.${await signer(p.cle, s)}`); }
      if (!deja) await store.put(cle, { le: t, contenus, appareil: a.nom });
      await alerter(`${deja ? 'Clé affichée de nouveau' : 'Licence créée'} : ${p.nom}, commande ${d.ref}. ${p.resume(contenus)}. Confirmée avec : ${a.nom}.`);
      return { ref: d.ref, nom: p.nom, cles, deja: !!deja, message: p.message(c, contenus, cles) };
    },
  };
}
