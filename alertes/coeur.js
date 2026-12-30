// Alertes au vendeur : nouvelles commandes et nouveaux commentaires, puis résumé du matin.
// Les e-mails ne contiennent ni nom, ni téléphone, ni texte d'un client : seulement des références et des quantités.
import { lire as lireStocks } from '../tools/pages-functions/lib/stocks.js';

const PAUSE = 10 * 60e3, ADMIN = 'https://zintaservices.com/admin/';
const SECTIONS = { education: 'Éducation', electronique: 'Électronique', sante: 'Bio santé' };
const nb = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' '), s = (n, un, des) => `${nb(n)} ${n > 1 ? des : un}`;
const liste = (l, max = 10) => [...l.slice(0, max).map((x) => `- ${x}`), ...(l.length > max ? [`- et ${l.length - max} de plus`] : [])].join('\n');
const jour = (t) => new Date(t).toISOString().slice(0, 10); // heure d'Abidjan = UTC

/** Dépendances : db (D1), now(), envoyer(objet, texte). */
export function creerAlertes({ db, now, envoyer }) {
  /** Un seul appel réserve l'envoi : deux déclenchements simultanés ne font pas deux e-mails. */
  const reserver = async (cle, valeur, condition, ...args) => (await db.prepare(`INSERT INTO reglages (cle, valeur, modifie_le) VALUES (?, ?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur, modifie_le = excluded.modifie_le WHERE ${condition}`).bind(cle, valeur, now(), ...args).run()).meta.changes === 1;

  /** Signale tout ce qui ne l'a pas encore été ; au plus un e-mail toutes les 10 minutes, qui regroupe le reste. */
  async function nouveautes() {
    if (!await db.prepare("SELECT 1 AS x FROM commandes WHERE alerte = 0 AND origine <> 'admin' UNION ALL SELECT 1 FROM commentaires WHERE alerte = 0 LIMIT 1").first()) return false;
    if (!await reserver('alerte:envoi', String(now()), 'reglages.modifie_le <= ?', now() - PAUSE)) return false;
    const c = (await db.prepare("UPDATE commandes SET alerte = 1 WHERE alerte = 0 AND origine <> 'admin' RETURNING ref, total, devis, cree_le").all()).results, m = (await db.prepare('UPDATE commentaires SET alerte = 1 WHERE alerte = 0 RETURNING id, section').all()).results;
    if (!c.length && !m.length) return false;
    const objet = [c.length && s(c.length, 'nouvelle commande', 'nouvelles commandes'), m.length && s(m.length, 'nouveau commentaire', 'nouveaux commentaires')].filter(Boolean).join(', ');
    const texte = [c.length && `${s(c.length, 'commande reçue', 'commandes reçues')} :\n${liste(c.sort((a, b) => a.cree_le - b.cree_le).map((x) => `${x.ref} : ${[x.total && nb(x.total) + ' FCFA', x.devis && 'articles sur devis'].filter(Boolean).join(' + ') || 'sans montant'}`))}\nVérifiez l'argent reçu dans Wave ou MTN MoMo avant de livrer.\n${ADMIN}#commandes`,
      m.length && `${s(m.length, 'commentaire à valider', 'commentaires à valider')} : ${[...new Set(m.map((x) => SECTIONS[x.section] || x.section))].join(', ')}.\n${ADMIN}#commentaires`].filter(Boolean).join('\n\n');
    try { await envoyer(objet, texte); return true; } catch (e) {
      // envoi manqué : remis en attente, le minuteur réessaiera
      await db.batch([db.prepare('UPDATE commandes SET alerte = 0 WHERE ref IN (SELECT value FROM json_each(?))').bind(JSON.stringify(c.map((x) => x.ref))), db.prepare('UPDATE commentaires SET alerte = 0 WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(m.map((x) => x.id)))]); throw e;
    }
  }

  /** Résumé du matin : une fois par jour, entre 7 h et 11 h, et seulement s'il y a quelque chose à faire. */
  async function resume() {
    const t = now(), h = new Date(t).getUTCHours(), auj = jour(t); if (h < 7 || h > 11) return false;
    if (!await reserver('alerte:resume', auj, 'reglages.valeur <> excluded.valeur')) return false;
    try {
      const [c, m, k] = await Promise.all([db.prepare("SELECT ref, statut FROM commandes WHERE statut IN ('recue', 'payee') ORDER BY cree_le").all(), db.prepare("SELECT count(*) AS n FROM commentaires WHERE statut = 'attente'").first(), lireStocks(db, t)]);
      const de = (e) => c.results.filter((x) => x.statut === e).map((x) => x.ref), payees = de('payee'), recues = de('recue'), a = k.articles.filter((x) => x.actif && !x.exemple);
      const blocs = [[payees, 'À livrer (payées)', (x) => x], [recues, 'Paiement à vérifier', (x) => x], [a.filter((x) => x.commander > 0).sort((x, y) => x.dispo - y.dispo), 'À commander chez vos fournisseurs', (x) => `${x.nom} : ${nb(x.commander)} (${x.dispo <= 0 ? 'en rupture' : `il en reste ${nb(x.dispo)}`})`],
        [a.filter((x) => x.perimes > 0), 'Périmés, à retirer', (x) => `${x.nom} : ${nb(x.perimes)}`], [a.filter((x) => x.bientot > 0), 'À vendre avant 90 jours', (x) => `${x.nom} : ${nb(x.bientot)}`]].filter(([l]) => l.length).map(([l, titre, f]) => `${titre} : ${nb(l.length)}\n${liste(l.map(f))}`);
      if (m.n) blocs.push(`Commentaires à valider : ${nb(m.n)}`);
      if (!blocs.length) return false;
      await envoyer(`Votre journée du ${auj.split('-').reverse().join('/')}`, `${blocs.join('\n\n')}\n\n${ADMIN}`); return true;
    } catch (e) { await db.prepare("UPDATE reglages SET valeur = '' WHERE cle = 'alerte:resume'").run(); throw e; } // nouvel essai dans 10 minutes
  }
  return { nouveautes, resume };
}

const TE = new TextEncoder(), b64 = (t) => { let o = ''; for (const x of TE.encode(t)) o += String.fromCharCode(x); return btoa(o); };
/** E-mail brut. L'objet est découpé en mots encodés de 45 octets au plus, sans couper un caractère. */
export function message({ de, a, objet, texte, id, le }) {
  const mots = ['']; for (const c of objet) { if (TE.encode(mots.at(-1) + c).length > 45) mots.push(''); mots[mots.length - 1] += c; }
  return [`From: ZintaServices <${de}>`, `To: <${a}>`, `Subject: ${mots.map((x) => `=?utf-8?B?${b64(x)}?=`).join('\r\n ')}`, `Message-ID: <${id}@${de.split('@')[1]}>`, `Date: ${new Date(le).toUTCString()}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(texte).replace(/.{76}/g, '$&\r\n')].join('\r\n');
}
