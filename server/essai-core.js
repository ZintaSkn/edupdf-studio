// Essai gratuit des autres logiciels ZintaServices (aujourd'hui : SknIADetector), vérifié en ligne.
//
// Route à part : POST /v1/essai { produit, poste, nonce }. Les routes de SknEDU-studio (/v1/activate, /v1/deactivate,
// /v1/status, voir core.js) ne sont pas touchées.
//
// Règles :
//  - le premier appel pour un couple (produit, poste) fixe la date de début de l'essai ; elle ne change plus jamais :
//    effacer les traces sur l'ordinateur ne relance pas l'essai ;
//  - la réponse est signée avec la clé du service (SERVER_PRIVATE_KEY, déjà en place) : un faux serveur ne peut pas
//    accorder d'essai. La signature porte sur « SKNE.<données> » et non sur les données seules, pour qu'un jeton d'essai
//    ne puisse jamais passer pour un jeton SknEDU-studio « SKNT.<données>.<signature> », ni l'inverse ;
//  - le nonce choisi par le logiciel est renvoyé dans la réponse signée : une ancienne réponse rejouée est refusée ;
//  - on ne reçoit et ne garde que le code du poste (empreinte de l'identifiant Windows, 16 caractères) et le produit :
//    ni nom, ni e-mail, ni document. Le client conserve seulement { debut }.
//
// Dépendances injectées : store { get, put }, now() → ms, sign(texte) → signature base64url (clé du service).
'use strict';

const DAY = 86400000;
const PRODUITS = { 'sknia-detector': { jours: 15 } };
const POSTE_RE = /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/;
const NONCE_RE = /^[0-9a-f]{32}$/;

class EssaiError extends Error { constructor(code, message, status) { super(message); this.code = code; this.status = status || 400; } }

function createTrialService({ store, now, sign }) {
  return {
    /** Démarre l'essai au premier appel, puis renvoie toujours la même date de début, avec l'heure du serveur. */
    async essai({ produit, poste, nonce } = {}) {
      const p = Object.prototype.hasOwnProperty.call(PRODUITS, produit) ? PRODUITS[produit] : null;
      if (!p) throw new EssaiError('PRODUIT', 'Logiciel inconnu.');
      poste = String(poste || '').toUpperCase();
      if (!POSTE_RE.test(poste)) throw new EssaiError('POSTE', 'Code de poste invalide.');
      if (!NONCE_RE.test(String(nonce || ''))) throw new EssaiError('NONCE', 'Demande invalide.');
      const t = now(); const key = `essai:${produit}:${poste}`;
      let e = await store.get(key);
      if (!e || !Number.isFinite(e.debut)) { e = { debut: t }; await store.put(key, e); }
      const payload = { v: 1, type: 'essai', produit, poste, debut: e.debut, fin: e.debut + p.jours * DAY, maintenant: t, nonce };
      const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
      return { jeton: `SKNE.${data}.${await sign('SKNE.' + data)}`, ...payload };
    }
  };
}

/** Requête HTTP → service d'essai (commun au test Node et au Worker). */
async function handleEssai(service, method, body) {
  try {
    if (method !== 'POST') throw new EssaiError('METHOD', 'Méthode non autorisée.', 405);
    return { status: 200, body: { ok: true, ...(await service.essai(body || {})) } };
  } catch (e) {
    return { status: e.status || 500, body: { ok: false, code: e.code || 'ERROR', error: e instanceof EssaiError ? e.message : 'Erreur du service d\'essai.' } };
  }
}

module.exports = { createTrialService, handleEssai, EssaiError, PRODUITS, DAY };
