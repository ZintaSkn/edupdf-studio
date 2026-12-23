// Accès administrateur : jeton signé par Cloudflare Access (code à usage unique reçu par e-mail).
// Tout est refusé tant que ACCESS_EQUIPE, ACCESS_AUD et ADMIN_EMAILS ne sont pas renseignés.
const TE = new TextEncoder(), TD = new TextDecoder();
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
let cles = { equipe: '', le: 0, liste: [] };

async function cleDe(equipe, kid, f) {
  const trouver = () => cles.equipe === equipe && cles.liste.find((k) => k.kid === kid);
  const age = Date.now() - cles.le;
  if (cles.equipe !== equipe || age > 3600e3 || (!trouver() && age > 60e3)) {
    const r = await f(`https://${equipe}.cloudflareaccess.com/cdn-cgi/access/certs`);
    if (!r.ok) throw new Error('clés Access indisponibles');
    cles = { equipe, le: Date.now(), liste: (await r.json()).keys || [] };
  }
  return trouver();
}

/** Adresse e-mail de l'administrateur connecté, ou null. */
export async function administrateur(request, env, f = fetch) {
  const hote = new URL(request.url).hostname;
  if (env.ADMIN_LOCAL === 'oui' && (hote === 'localhost' || hote === '127.0.0.1')) return 'essai local';
  const equipe = String(env.ACCESS_EQUIPE || ''), aud = String(env.ACCESS_AUD || '');
  const permis = String(env.ADMIN_EMAILS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
  const jeton = request.headers.get('Cf-Access-Jwt-Assertion') || '';
  if (!/^[a-z0-9-]+$/.test(equipe) || !aud || !permis.length || !jeton) return null;
  try {
    const [h, p, s, reste] = jeton.split('.');
    if (!s || reste !== undefined) return null;
    const tete = JSON.parse(TD.decode(b64(h))), c = JSON.parse(TD.decode(b64(p)));
    if (tete.alg !== 'RS256') return null;
    const jwk = await cleDe(equipe, tete.kid, f); if (!jwk) return null;
    const algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const k = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, algo, false, ['verify']);
    if (!(await crypto.subtle.verify(algo, k, b64(s), TE.encode(h + '.' + p)))) return null;
    const t = Date.now() / 1000;
    if (c.iss !== `https://${equipe}.cloudflareaccess.com` || ![].concat(c.aud).includes(aud) || !(c.exp > t) || (c.nbf && c.nbf > t + 60)) return null;
    const email = String(c.email || '').toLowerCase();
    return permis.includes(email) ? email : null;
  } catch { return null; }
}
