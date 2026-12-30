// Coffre des licences : logique commune (Node pour les tests, Cloudflare en ligne).
//  - seules les adresses de l'administrateur, prouvées par Cloudflare Access et vérifiées par le coffre, sont acceptées,
//    depuis n'importe quel appareil, navigateur ou lieu ;
//  - une licence n'est signée que pour une commande payée, avec la durée et la quantité de la commande ;
//  - les clés sortent une par une, séparées d'un délai fixe, chacune avec sa date et son heure exactes (horloge du serveur) ;
//  - une commande ne donne qu'une fois ses licences : les redemander redonne les mêmes ;
//  - une licence liée à un ordinateur peut être remplacée une seule fois (code mal saisi, nouvel ordinateur), sans prolonger sa durée.
import { PRODUITS, Refus } from './produits.js';
export { Refus };

const TE = new TextEncoder(), DUREE = 5 * 60e3, JOUR = 864e5;
const b64u = (o) => btoa(String.fromCharCode(...new Uint8Array(o))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** Côte d'Ivoire = temps universel, toute l'année. */
export const heure = (t) => { const [j, h] = new Date(t).toISOString().split('T'); return `${j.split('-').reverse().join('/')} à ${h.slice(0, 8)}`; };

/** Dépendances : store { get, put, delete, list(prefixe) → [[clé, valeur]] }, now(), lireCommande(ref), signer(nomCle, texte) → base64url, aCle(nomCle), alerter(texte). */
export function creerCoffre({ store, now, lireCommande, signer, aCle, alerter, reglages: { admins, limite = 20, delai = 60e3 } }) {
  const permis = String(admins || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
  const nomLicence = (ref, logiciel) => `lic:${ref}:${logiciel}`;
  function exigerAdmin(qui) {
    if (!permis.length) throw new Refus('Le coffre n’est pas encore configuré.', 503);
    if (!permis.includes(String(qui || '').toLowerCase())) throw new Refus('Ce compte ne peut pas créer de licence.', 403);
  }
  async function commandePayee(ref) {
    const c = /^CMD-[\w-]{4,40}$/.test(String(ref)) ? await lireCommande(ref) : null; if (!c) throw new Refus('Commande introuvable.', 404);
    if (!['payee', 'livree'].includes(c.statut)) throw new Refus('Marquez d’abord la commande payée.', 409);
    if (c.montant === null || c.montant < c.total) throw new Refus('Le montant reçu est inférieur au total de la commande.', 409);
    return c;
  }
  const finie = (l) => !!l && !l.arret && l.faites.length === l.prevues.length;
  /** Licence qu'on a le droit de remplacer. */
  async function aRemplacer(ref, logiciel, p) {
    const l = await store.get(nomLicence(ref, logiciel));
    if (!p.remplacer) throw new Refus(`${p.nom} : le changement d’ordinateur se fait dans le logiciel.`);
    if (l && l.remplace) throw new Refus('La licence de cette commande a déjà été remplacée.', 409);
    if (!finie(l)) throw new Refus('Aucune licence à remplacer pour cette commande.', 409);
    return l;
  }
  const produit = (k) => { const p = Object.hasOwn(PRODUITS, String(k)) && PRODUITS[k]; if (!p) throw new Refus('Logiciel inconnu.'); if (!aCle(p.cle)) throw new Refus(`La création en ligne n’est pas activée pour ${p.nom}.`, 503); return p; };
  /** Heure de la prochaine clé, ou null si rien n'attend. */
  async function prochaine() { return ((await store.get('attente')) || []).length ? Math.max(now(), ((await store.get('dernier')) || 0) + delai) : null; }
  /** Crée au plus UNE clé, seulement si le délai depuis la précédente est écoulé. Renvoie l'heure de la suivante. */
  async function avancer() {
    const file = (await store.get('attente')) || [], t = now(); if (!file.length) return null;
    if (t < ((await store.get('dernier')) || 0) + delai) return prochaine();
    const { ref, logiciel } = file[0], p = PRODUITS[logiciel], k = nomLicence(ref, logiciel), l = await store.get(k);
    try { produit(logiciel); await commandePayee(ref); } catch (e) {
      if (!(e instanceof Refus)) throw e;
      await store.put('attente', file.slice(1)); if (l.faites.length) await store.put(k, { ...l, arret: e.message }); else if (l.remplace) await store.put(k, l.remplace); else await store.delete(k);
      await alerter(`Création arrêtée : ${p.nom}, commande ${ref}. ${e.message}`); return prochaine();
    }
    const x = { ...(l.remplace ? p.redater : p.dater)(l.prevues[l.faites.length], t), creee: new Date(t).toISOString() }, faites = [...l.faites, x], fini = faites.length === l.prevues.length;
    await store.put('dernier', t); await store.put(k, { ...l, faites }); if (fini) await store.put('attente', file.slice(1));
    if (faites.length === 1 || fini) await alerter(`${l.remplace ? 'Licence de remplacement' : 'Licence'} créée le ${heure(t)} (heure d’Abidjan) : ${p.nom}, commande ${ref}, clé ${faites.length} sur ${l.prevues.length}. ${p.resume(faites)}. Demandée par ${l.qui}.`);
    return prochaine();
  }
  const suivi = async (ref, logiciel, l) => ({ ref, logiciel, le: l.le, nb: l.faites.length, total: l.prevues.length, heures: l.faites.map((x) => Date.parse(x.creee)), arret: l.arret || null, remplacee: !!l.remplace, remplacable: !!PRODUITS[logiciel].remplacer && finie(l) && !l.remplace });

  return {
    avancer, prochaine,
    async etat(_c, qui) {
      exigerAdmin(qui);
      return { logiciels: Object.keys(PRODUITS).filter((k) => aCle(PRODUITS[k].cle)), delai, maintenant: now(), prochaine: await prochaine(),
        emises: await Promise.all((await store.list('lic:')).map(([k, l]) => suivi(...k.split(':').slice(1), l))) };
    },
    /** Première étape : les licences exactes à signer sont figées ici, puis montrées à l'administrateur. */
    async preparer({ ref, logiciel, postes, remplacer }, qui) {
      exigerAdmin(qui); const p = produit(logiciel), c = await commandePayee(ref), l = c.articles.filter(p.concerne); if (!l.length) throw new Refus(`Cette commande ne contient pas ${p.nom}.`);
      const avant = remplacer === true ? await aRemplacer(ref, logiciel, p) : null;
      if (!avant && await store.get(nomLicence(ref, logiciel))) throw new Refus('Les licences de cette commande sont déjà créées ou en cours.', 409);
      const t = now(), contenus = avant ? p.remplacer(c, l, postes, t, avant.faites) : p.contenus(c, l, postes, t); for (const [k, v] of await store.list('accord:')) if (v.fin < t) await store.delete(k);
      const accord = b64u(crypto.getRandomValues(new Uint8Array(24))); await store.put('accord:' + accord, { ref, logiciel, contenus, remplacer: !!avant, fin: t + DUREE });
      return { accord, nom: p.nom, resume: p.resume(contenus), nb: contenus.length, delai };
    },
    /** Deuxième étape : la demande entre dans la file ; la première clé sort aussitôt si le délai est écoulé. */
    async creer({ accord }, qui) {
      exigerAdmin(qui); const k = 'accord:' + String(accord).slice(0, 60), d = await store.get(k); if (d) await store.delete(k);
      if (!d || d.fin < now()) throw new Refus('Cette confirmation a expiré. Recommencez.', 409);
      const p = produit(d.logiciel), cle = nomLicence(d.ref, d.logiciel), t = now(); await commandePayee(d.ref);
      const avant = d.remplacer ? await aRemplacer(d.ref, d.logiciel, p) : null;
      if (!avant && await store.get(cle)) throw new Refus('Les licences de cette commande sont déjà créées ou en cours.', 409);
      if ((await store.list('lic:')).flatMap(([, v]) => [v.le, v.remplace ? v.remplace.le : 0]).filter((x) => t - x < JOUR).length >= limite) throw new Refus(`Limite de sécurité atteinte : ${limite} créations en 24 heures.`, 429);
      await store.put(cle, { le: t, qui, prevues: d.contenus, faites: [], ...(avant ? { remplace: avant } : {}) }); await store.put('attente', [...((await store.get('attente')) || []), { ref: d.ref, logiciel: d.logiciel }]);
      await avancer(); const l = await store.get(cle); if (!l) throw new Refus('Création arrêtée : la commande n’est plus payée.', 409);
      return { nom: p.nom, ...await suivi(d.ref, d.logiciel, l), prochaine: await prochaine() };
    },
    async revoir({ ref, logiciel }, qui) {
      exigerAdmin(qui); const p = produit(logiciel), c = await commandePayee(ref), l = await store.get(nomLicence(ref, logiciel)); if (!l) throw new Refus('Aucune licence créée pour cette commande.', 404);
      if (!l.faites.length) throw new Refus('La première clé n’est pas encore prête.', 409);
      if (l.faites.length < l.prevues.length && !l.arret) throw new Refus(`Création en cours : ${l.faites.length} clé(s) sur ${l.prevues.length}.`, 409);
      const cles = []; for (const x of l.faites) { const s = b64u(TE.encode(JSON.stringify(x))); cles.push(`SKN1.${s}.${await signer(p.cle, s)}`); }
      await alerter(`Clé affichée : ${p.nom}, commande ${ref}, le ${heure(now())}, par ${qui}.`);
      return { ref, nom: p.nom, cles, heures: l.faites.map((x) => Date.parse(x.creee)), message: p.message(c, l.faites, cles) };
    },
  };
}
