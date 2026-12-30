// Logiciels dont les licences peuvent être signées en ligne. Un logiciel de plus = une entrée ici et un secret « CLE_… ».
// contenus() ne lit que la commande enregistrée et les offres officielles : rien n'est choisi librement par l'administrateur.
import { OFFRES } from '../tools/pages-functions/lib/prix.js';

const POSTE = /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/, EXEMPLE = '1A2B-3C4D-5E6F-7A8B'; // ancien exemple affiché dans les formulaires : jamais un vrai poste
export class Refus extends Error { constructor(m, statut = 400) { super(m); this.statut = statut; } }
const jour = (t) => new Date(t).toISOString().slice(0, 10);

export const PRODUITS = {
  sknedu: {
    nom: 'SknEDU-studio', cle: 'CLE_SKNEDU', concerne: (a) => a.id.startsWith('offre:'),
    contenus(c, l, _postes, t) {
      const o = OFFRES.find((x) => 'offre:' + x.id === l[0].id), qte = l[0].qte;
      if (l.length !== 1 || !o || !c.email || (o.parPoste ? qte < o.min || qte > 500 : qte !== 1)) throw new Refus('Cette commande ne correspond à aucune offre SknEDU-studio.');
      return Array.from({ length: qte }, (_, i) => ({ v: 2, product: 'SknEDU-studio', edition: o.edition, org: c.org || c.nom || c.email, email: c.email.toLowerCase(), days: o.jours, ref: qte > 1 ? `${c.ref}-${i + 1}` : c.ref, issued: jour(t), order: c.ref }));
    },
    /** Date réelle de création de cette clé. */
    dater: (x, t) => ({ ...x, issued: jour(t) }),
    resume: (p) => `${p.length} licence(s) ${p[0].edition === 'etablissement' ? 'Établissement' : 'Enseignant'} de ${p[0].days} jours, pour ${p[0].email}`,
    message: (c, p, cles) => `Bonjour${c.nom ? ' ' + c.nom : ''},\nMerci pour votre paiement (commande ${c.ref}). Voici ${cles.length > 1 ? 'vos clés' : 'votre clé'} de licence SknEDU-studio (${p[0].days} jours${cles.length > 1 ? ', une clé par poste' : ''}) :\n\n${cles.join('\n\n')}\n\nDans SknEDU-studio : Aide › Licence et édition › collez la clé › Activer (connexion Internet nécessaire).\nLa licence fonctionne avec le compte ${p[0].email}, sur un ordinateur à la fois.`,
  },
  sknia: {
    nom: 'SknIADetector', cle: 'CLE_SKNIA', postes: true, concerne: (a) => a.id === 'logiciel:sknia-detector',
    contenus(c, l, postes, t) {
      const qte = l.reduce((s, a) => s + a.qte, 0), p = [...new Set((postes || []).map((x) => String(x).trim().toUpperCase()))];
      if (p.some((x) => !POSTE.test(x))) throw new Refus('Code du poste incomplet : il compte quatre groupes de quatre caractères.');
      if (p.includes(EXEMPLE)) throw new Refus('Ce code est un exemple. Copiez celui de l’encadré « Licence » du logiciel, sur l’ordinateur du client.');
      if (p.length !== qte) throw new Refus(`Il faut ${qte} code(s) de poste pour cette commande (${p.length} saisi(s)).`);
      return [{ v: 1, produit: 'sknia-detector', client: c.org || c.nom, ...(c.email ? { email: c.email } : {}), postes: p, expire: jour(t + 365 * 864e5), ref: c.ref, emise: jour(t) }];
    },
    dater: (x, t) => ({ ...x, expire: jour(t + 365 * 864e5), emise: jour(t) }),
    /** Remplacement (code mal saisi, nouvel ordinateur) : mêmes droits et même échéance que la licence d'origine, autre poste. */
    remplacer(c, l, postes, t, avant) {
      const n = this.contenus(c, l, postes, t)[0], a = avant[0];
      if (a.expire < jour(t)) throw new Refus('Cette licence a expiré : elle se renouvelle avec une nouvelle commande.', 409);
      if (n.postes.length === a.postes.length && n.postes.every((x) => a.postes.includes(x))) throw new Refus('La licence est déjà prévue pour ce poste.');
      return [{ ...a, postes: n.postes, ref: c.ref + '-R1', emise: jour(t) }];
    },
    redater: (x, t) => ({ ...x, emise: jour(t) }),
    resume: (p) => `${p[0].ref.endsWith('-R1') ? 'Licence de remplacement' : "Licence d'un an"}, jusqu'au ${p[0].expire.split('-').reverse().join('/')}, pour ${p[0].client} (${p[0].postes.join(', ')})`,
    message: (c, p, cles) => `Bonjour${c.nom ? ' ' + c.nom : ''},\n${p[0].ref.endsWith('-R1') ? `Voici votre nouvelle clé de licence SknIADetector (commande ${c.ref}). Elle remplace la précédente et reste valable` : `Merci pour votre paiement (commande ${c.ref}). Voici votre clé de licence SknIADetector, valable`} jusqu'au ${p[0].expire.split('-').reverse().join('/')} :\n\n${cles[0]}\n\nDans SknIADetector : encadré « Licence » en haut de la page › Activer une licence › collez la clé › Activer.`,
  },
};
