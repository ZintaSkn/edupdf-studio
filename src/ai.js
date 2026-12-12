// SknEDU-studio — assistant IA (l'utilisateur choisit son fournisseur et utilise SA clé ou SON abonnement).
//
// • Claude (Anthropic)          : SDK officiel @anthropic-ai/sdk, streaming, lecture directe du PDF (texte, images, mise en page)
// • ChatGPT (OpenAI), Gemini (Google), Mistral : API « chat completions » compatibles, streaming
// • Ollama                      : IA locale, gratuite, hors-ligne (aucune donnée ne quitte le PC)
// • Abonnement (ChatGPT Plus, Claude Pro, Gemini, Copilot…) : les abonnements grand public n'offrent pas d'API ;
//   SknEDU-studio prépare la demande, la copie et ouvre le site de l'IA dans le navigateur (géré côté interface).
//
// Les clés API sont chiffrées par Windows (DPAPI via safeStorage) et ne repartent jamais vers l'interface.
const fs = require('fs');
const path = require('path');

const PROVIDERS = {
  anthropic: { name: 'Claude (Anthropic)', keyUrl: 'https://platform.claude.com/settings/keys', models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], pdf: true },
  openai: { name: 'ChatGPT (OpenAI)', base: 'https://api.openai.com/v1', keyUrl: 'https://platform.openai.com/api-keys', models: ['gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6.1-terra', 'gpt-6-luna'] },
  gemini: { name: 'Gemini (Google)', base: 'https://generativelanguage.googleapis.com/v1beta/openai', keyUrl: 'https://aistudio.google.com/app/apikey', models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'] },
  mistral: { name: 'Mistral (Le Chat)', base: 'https://api.mistral.ai/v1', keyUrl: 'https://console.mistral.ai/api-keys', models: ['mistral-large-latest', 'mistral-small-latest'] },
  ollama: { name: 'Ollama (IA locale, gratuite, hors-ligne)', base: 'http://127.0.0.1:11434/v1', keyUrl: 'https://ollama.com/download', models: [], local: true }
};
// Modèles arrêtés par leur fournisseur : un choix enregistré passe tout seul au successeur que le fournisseur recommande
const RETIRED = {
  'gpt-5': 'gpt-6.2-sol', 'gpt-5-2025-08-07': 'gpt-6.2-sol', 'gpt-5-mini': 'gpt-6.1-terra', 'gpt-5-mini-2025-08-07': 'gpt-6.1-terra', // OpenAI, arrêt le 11/12/2026
  'gemini-2.5-pro': 'gemini-3.8-flash', 'gemini-2.5-flash': 'gemini-3.5-flash-lite' // Google, arrêt le 01/12/2026
};
const upToDate = (m) => RETIRED[m] || m;

let A = null; const running = new Map();
const cfgFile = () => path.join(A.app.getPath('userData'), 'ai.json');
const readCfg = () => { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { return { provider: 'anthropic', models: {}, keys: {} }; } };
const writeCfg = (c) => fs.writeFileSync(cfgFile(), JSON.stringify(c, null, 2));
async function getKey(provider) {
  const enc = readCfg().keys[provider]; if (!enc) return '';
  try {
    const d = await A.safeStorage.decryptStringAsync(Buffer.from(enc, 'base64'));
    if (d.shouldReEncrypt) { // le système a changé de clé : la clé API est protégée à nouveau
      try { const c = readCfg(); c.keys[provider] = (await A.safeStorage.encryptStringAsync(d.result)).toString('base64'); writeCfg(c); } catch { /* reste lisible telle quelle */ }
    }
    return d.result;
  } catch { return ''; }
}

/** État visible par l'interface (jamais les clés elles-mêmes). */
async function status() {
  const c = readCfg();
  return {
    provider: c.provider || 'anthropic', models: Object.fromEntries(Object.entries(c.models || {}).map(([k, m]) => [k, upToDate(m)])), sendPdf: c.sendPdf !== false,
    providers: Object.fromEntries(Object.entries(PROVIDERS).map(([k, p]) => [k, { name: p.name, keyUrl: p.keyUrl, models: p.models, pdf: !!p.pdf, local: !!p.local, hasKey: !!c.keys[k] || !!p.local }])),
    encryption: await A.safeStorage.isAsyncEncryptionAvailable()
  };
}
async function saveSettings({ provider, model, key, sendPdf, clearKey }) {
  if (!PROVIDERS[provider]) throw new Error('Fournisseur inconnu.');
  const c = readCfg(); c.keys = c.keys || {}; c.models = c.models || {};
  c.provider = provider;
  if (model) c.models[provider] = String(model).trim().slice(0, 100);
  if (typeof sendPdf === 'boolean') c.sendPdf = sendPdf;
  if (clearKey) delete c.keys[provider];
  if (key) {
    if (!(await A.safeStorage.isAsyncEncryptionAvailable())) throw new Error('Chiffrement Windows indisponible : la clé ne peut pas être enregistrée en sécurité.');
    c.keys[provider] = (await A.safeStorage.encryptStringAsync(String(key).trim())).toString('base64');
  }
  writeCfg(c);
  return status();
}
async function ollamaModels() {
  try { const r = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(2500) }); const j = await r.json(); return (j.models || []).map((m) => m.name); }
  catch { return null; } // Ollama non lancé / non installé
}

// ---------------------------------------------------------------- Claude (SDK officiel)
async function runClaude({ id, model, key, system, prompt, pdfBase64, images, send, signal }) {
  const Anthropic = require('@anthropic-ai/sdk').default || require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: key, maxRetries: 2 });
  const content = [];
  if (pdfBase64) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 } });
  for (const im of images || []) { const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(im); if (m) content.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } }); }
  content.push({ type: 'text', text: prompt });
  const params = {
    model, max_tokens: 16000, system,
    messages: [{ role: 'user', content }],
    output_config: { effort: model.includes('haiku') ? 'low' : 'medium' }
  };
  // Repli automatique sur un autre modèle si une protection refuse la demande (sauf Haiku, qui n'en dispose pas)
  if (!model.includes('haiku')) { params.betas = ['server-side-fallback-2026-07-01']; params.fallbacks = 'default'; }
  const stream = (params.betas ? client.beta.messages : client.messages).stream(params, { signal });
  for await (const ev of stream) {
    if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') send('ai-chunk', { id, text: ev.delta.text });
  }
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('L\'IA a refusé cette demande' + (msg.stop_details && msg.stop_details.explanation ? ` : ${msg.stop_details.explanation}` : '.'));
  if (msg.stop_reason === 'max_tokens') send('ai-chunk', { id, text: '\n\n[… réponse tronquée : demandez la suite]' });
  return { model: msg.model, usage: msg.usage };
}
/** Erreur compréhensible : « [code] explication ». Codes : credit, key, model, rate, overload, size, network. */
function friendlyError(provider, status, raw) {
  const P = PROVIDERS[provider] || { name: provider }; const name = P.name.split(' (')[0]; const m = String(raw || '');
  const cons = { anthropic: 'console Anthropic (platform.claude.com)', openai: 'console OpenAI (platform.openai.com)', gemini: 'console Google AI Studio', mistral: 'console Mistral (console.mistral.ai)' }[provider] || `console ${name}`;
  if (status === 402 || /credit balance|purchase credits|plans? & billing|insufficient_quota|billing|exceeded your current quota|quota exceeded|payment required/i.test(m))
    return `[credit] Votre compte ${name} n'a plus de crédit pour l'API. La clé est valide, mais l'API est facturée à part, en prépayé : un abonnement ${provider === 'anthropic' ? 'Claude Pro ou Max' : provider === 'openai' ? 'ChatGPT Plus' : 'grand public'} ne l'inclut pas. Ajoutez du crédit sur la ${cons}, ou utilisez votre abonnement par le navigateur, ou l'IA locale gratuite.`;
  if (status === 401 || /invalid x-api-key|invalid api key|incorrect api key|authentication|api key not valid/i.test(m))
    return `[key] Clé API ${name} refusée : elle est invalide, révoquée ou mal copiée. Recopiez-la depuis la ${cons}.`;
  if (status === 403 || /permission/i.test(m)) return `[key] Accès refusé par ${name} : cette clé n'a pas accès à ce modèle ou le compte est restreint.`;
  if (status === 404 || /not_found_error|model.*(not found|does not exist)|unknown model/i.test(m)) return `[model] Modèle introuvable chez ${name} : choisissez un autre modèle dans les réglages de l'assistant.`;
  if (status === 413 || /too large|prompt is too long|maximum context|context length|too many tokens/i.test(m)) return `[size] Document trop volumineux pour une seule demande : choisissez « Page courante » ou « Sélection » dans « Contenu envoyé ».`;
  if (status === 429 || /rate.?limit/i.test(m)) return `[rate] Limite d'utilisation ${name} atteinte : patientez une minute puis recommencez.`;
  if (status === 529 || status === 503 || /overloaded/i.test(m)) return `[overload] ${name} est momentanément surchargé : recommencez dans quelques instants.`;
  return null;
}
function claudeError(e) {
  const Anthropic = require('@anthropic-ai/sdk').default || require('@anthropic-ai/sdk');
  if (e instanceof Anthropic.APIError && e.status) { const msg = (e.error && e.error.error && e.error.error.message) || e.message; const f = friendlyError('anthropic', e.status, msg); if (f) return f; }
  if (e instanceof Anthropic.AuthenticationError) return '[key] Clé API Claude invalide ou révoquée.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'Accès refusé par Anthropic (droits du compte ou du modèle).';
  if (e instanceof Anthropic.RateLimitError) return 'Limite d\'utilisation atteinte : réessayez dans un moment (ou vérifiez le crédit du compte).';
  if (e instanceof Anthropic.BadRequestError) return 'Demande refusée par Claude : ' + e.message;
  if (e instanceof Anthropic.APIConnectionError) return '[network] Connexion impossible à Claude : vérifiez la connexion Internet.';
  if (e instanceof Anthropic.APIError) return `Erreur Claude (${e.status}) : ${e.message}`;
  return null;
}

// ---------------------------------------------------------------- ChatGPT, Gemini, Mistral, Ollama (format « chat completions »)
async function runCompatible({ id, provider, model, key, system, prompt, images, send, signal }) {
  const P = PROVIDERS[provider];
  const r = await fetch(`${P.base}/chat/completions`, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ model, stream: true, messages: [{ role: 'system', content: system }, { role: 'user', content: images && images.length ? [{ type: 'text', text: prompt }, ...images.map((url) => ({ type: 'image_url', image_url: { url } }))] : prompt }] })
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    let m = t; try { const j = JSON.parse(t); m = (j.error && (j.error.message || j.error)) || (Array.isArray(j) && j[0] && j[0].error && j[0].error.message) || t; } catch { /* texte brut */ }
    const fe = friendlyError(provider, r.status, `${m} ${t}`); if (fe) throw new Error(fe);
    throw new Error(`${P.name} (${r.status}) : ${String(m).slice(0, 300)}`);
  }
  const dec = new TextDecoder(); let buf = '';
  for await (const chunk of r.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim(); if (data === '[DONE]') return { model };
      try { const j = JSON.parse(data); const t = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (t) send('ai-chunk', { id, text: t }); } catch { /* ligne partielle */ }
    }
  }
  return { model };
}

async function chat(evt, { id, system, prompt, pdfBase64, images }) {
  require('./license').requirePremium('Assistant IA');
  const c = readCfg(); const provider = c.provider || 'anthropic'; const P = PROVIDERS[provider];
  const model = upToDate((c.models && c.models[provider]) || P.models[0]);
  const key = await getKey(provider);
  if (!P.local && !key) throw new Error(`Aucune clé API ${P.name} : ajoutez-la dans les réglages de l'assistant.`);
  if (!model) throw new Error('Choisissez un modèle dans les réglages de l\'assistant.');
  const ctrl = new AbortController(); running.set(id, ctrl);
  const send = (ch, payload) => { if (!evt.sender.isDestroyed()) evt.sender.send(ch, payload); };
  try {
    const args = { id, provider, model, key, system, prompt, images, send, signal: ctrl.signal };
    const r = provider === 'anthropic' ? await runClaude({ ...args, pdfBase64: c.sendPdf !== false ? pdfBase64 : null }) : await runCompatible(args);
    return { ok: true, provider: P.name, ...r };
  } catch (e) {
    if (ctrl.signal.aborted) return { ok: false, cancelled: true };
    if (provider === 'anthropic') { const m = claudeError(e); if (m) throw new Error(m); }
    if (provider !== 'ollama' && /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(String(e.cause || e.message))) throw new Error(`[network] Connexion impossible à ${P.name.split(' (')[0]} : vérifiez la connexion Internet.`);
    if (provider === 'ollama' && /fetch failed|ECONNREFUSED/i.test(String(e.cause || e.message))) throw new Error('[local] Ollama ne répond pas : installez-le (ollama.com) puis lancez « ollama run llama3.2 » une première fois.');
    throw e;
  } finally { running.delete(id); }
}

function init(deps) {
  A = deps;
  const ip = A.ipcMain;
  ip.handle('ai-status', () => status());
  ip.handle('ai-save', (_e, a) => saveSettings(a || {}));
  ip.handle('ai-ollama-models', () => ollamaModels());
  ip.handle('ai-chat', (e, a) => { A.guard('ai', 'Assistant IA'); A.logEvent('ai', { provider: PROVIDERS[readCfg().provider || 'anthropic'].name }); return chat(e, a); });
  // IA locale (Ollama) : installation guidée et téléchargement d'un modèle, avec progression
  ip.handle('ai-install-local', async (e, { model }) => {
    const send = (m) => { if (!e.sender.isDestroyed()) e.sender.send('ai-install-progress', m); };
    const mdl = String(model || 'llama3.2:3b').replace(/[^\w.:-]/g, '');
    if (!(await ollamaModels())) {
      if (process.platform !== 'win32') throw new Error('Installez Ollama depuis ollama.com, lancez-le, puis recommencez.');
      send('Installation d\'Ollama (moteur d\'IA locale)…');
      await new Promise((res) => require('child_process').execFile('winget', ['install', '-e', '--id', 'Ollama.Ollama', '--silent', '--accept-package-agreements', '--accept-source-agreements'], { timeout: 1800000, windowsHide: true }, () => res()));
      for (let i = 0; i < 30 && !(await ollamaModels()); i++) await new Promise((r) => setTimeout(r, 2000));
      if (!(await ollamaModels())) throw new Error('Ollama est installé mais ne répond pas encore : ouvrez-le une fois depuis le menu Démarrer, puis recommencez.');
    }
    send(`Téléchargement du modèle ${mdl}…`);
    const r = await fetch('http://127.0.0.1:11434/api/pull', { method: 'POST', body: JSON.stringify({ name: mdl, stream: true }) });
    const dec = new TextDecoder(); let buf = '';
    for await (const chunk of r.body) {
      buf += dec.decode(chunk, { stream: true }); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        try { const j = JSON.parse(line); if (j.error) throw new Error(j.error); if (j.total) send(`Téléchargement du modèle ${mdl} : ${Math.round((j.completed || 0) / j.total * 100)} %`); else if (j.status) send(j.status); } catch (err) { if (/error|Erreur/i.test(err.message)) throw err; }
      }
    }
    await saveSettings({ provider: 'ollama', model: mdl });
    return { ok: true, model: mdl };
  });  ip.handle('ai-cancel', (_e, { id }) => { const c = running.get(id); if (c) c.abort(); return true; });
}

module.exports = { friendlyError, init, PROVIDERS };
