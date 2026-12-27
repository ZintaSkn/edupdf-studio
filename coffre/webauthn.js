// Vérification d'une clé d'accès (WebAuthn) : empreinte, visage ou code de l'appareil. Aucune dépendance.
const TE = new TextEncoder(), TD = new TextDecoder();
export const b64u = (o) => btoa(String.fromCharCode(...new Uint8Array(o))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const deB64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const sha256 = async (d) => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof d === 'string' ? TE.encode(d) : d));
export const egaux = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };

const ALGOS = {
  '-7': [{ name: 'ECDSA', namedCurve: 'P-256' }, { name: 'ECDSA', hash: 'SHA-256' }],
  '-257': [{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, { name: 'RSASSA-PKCS1-v1_5' }],
};
/** Signature ECDSA : du format DER (navigateur) au format r||s (WebCrypto). */
function deDer(d) {
  let i = 2; if (d[0] !== 0x30 || d[1] !== d.length - 2) throw new Error('DER');
  const lire = () => {
    if (d[i++] !== 0x02) throw new Error('DER'); const l = d[i++]; let v = d.slice(i, i + l); i += l; if (v.length !== l) throw new Error('DER');
    while (v.length > 32 && v[0] === 0) v = v.slice(1); if (!l || v.length > 32) throw new Error('DER');
    const o = new Uint8Array(32); o.set(v, 32 - v.length); return o;
  };
  const r = lire(), s = lire(); if (i !== d.length) throw new Error('DER'); const o = new Uint8Array(64); o.set(r); o.set(s, 32); return o;
}
export const importer = (spki, alg) => { const a = ALGOS[String(alg)]; if (!a) throw new Error('algorithme'); return crypto.subtle.importKey('spki', spki, a[0], false, ['verify']); };

/** Contexte signé par l'appareil : bonne action, bon défi, bon site, personne vérifiée. Retourne { client, auth, compteur }. */
async function contexte(rep, { type, defi, origine, rpId }) {
  const client = deB64u(rep.client), auth = deB64u(rep.auth), c = JSON.parse(TD.decode(client));
  if (c.type !== type || c.challenge !== defi || c.origin !== origine || c.crossOrigin === true) throw new Error('contexte');
  if (auth.length < 37 || !egaux(auth.slice(0, 32), await sha256(rpId))) throw new Error('site');
  if ((auth[32] & 0x05) !== 0x05) throw new Error('personne non vérifiée'); // présence et vérification (empreinte, visage ou code)
  return { client, auth, compteur: new DataView(auth.buffer, auth.byteOffset).getUint32(33) };
}
export async function verifierCreation(rep, attendu) {
  const { auth, compteur } = await contexte(rep, { ...attendu, type: 'webauthn.create' });
  const id = deB64u(rep.id); if (!(auth[32] & 0x40) || id.length < 16 || id.length > 1023) throw new Error('identifiant');
  const l = (auth[53] << 8) | auth[54]; if (l !== id.length || !egaux(auth.slice(55, 55 + l), id)) throw new Error('identifiant');
  await importer(deB64u(rep.cle), rep.alg); // clé publique lisible et algorithme accepté
  return compteur;
}
export async function verifierAccord(rep, appareil, attendu) {
  const { client, auth, compteur } = await contexte(rep, { ...attendu, type: 'webauthn.get' });
  const h = await sha256(client), signe = new Uint8Array(auth.length + 32); signe.set(auth); signe.set(h, auth.length);
  const s = deB64u(rep.sig), cle = await importer(deB64u(appareil.cle), appareil.alg);
  if (!(await crypto.subtle.verify(ALGOS[String(appareil.alg)][1], cle, String(appareil.alg) === '-7' ? deDer(s) : s, signe))) throw new Error('signature');
  if ((compteur || appareil.compteur) && compteur <= appareil.compteur) throw new Error('compteur'); // copie de la clé d'accès
  return compteur;
}
