// SknEDU-studio — processus principal (Electron)
// Étapes du démarrage (ms depuis le lancement du processus), lues par l'auto-test : repèrent ce qui ralentit l'ouverture.
const MARKS = global.__edupdfMarks = { chargement: Math.round(process.uptime() * 1000) }; const mark = (k) => { MARKS[k] = Math.round(process.uptime() * 1000); };
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
// Zero Trust : tout appel interne enregistré après cette ligne vérifie son appelant (voir src/zerotrust.js)
const zt = require('./zerotrust'); zt.guardIpc(ipcMain);
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');

let win = null;
let pendingOpen = [];
let dirty = false;
ipcMain.on('set-dirty', (_e, v) => { dirty = !!v; });

// Nouveau nom (SknEDU-studio) : les réglages restent dans le dossier d'origine, pour que les postes déjà installés
// conservent clés IA, administration, fichiers récents et préférences après la mise à jour.
app.setName('SknEDU-studio');
app.setPath('userData', path.join(app.getPath('appData'), 'EduPDF Studio'));
// Auto-test : profil et dossier « machine » isolés (aucun effet sur la configuration réelle du PC)
if (process.env.EDUPDF_SELFTEST) { app.setPath('userData', path.join(process.env.EDUPDF_SELFTEST, 'userdata')); process.env.EDUPDF_MACHINE_DIR = path.join(process.env.EDUPDF_SELFTEST, 'machine'); }
const mu = require('./mu');
const admin = require('./admin');
const cloud = require('./cloud');
const ai = require('./ai');
const license = require('./license');
const codeupdate = require('./codeupdate');
// ---------- Chiffrement en transit : TLS 1.3 minimum pour toutes les connexions sortantes (Node et Chromium) ----------
require('tls').DEFAULT_MIN_VERSION = 'TLSv1.3';
app.commandLine.appendSwitch('ssl-version-min', 'tls1.3');
const classroom = require('./classroom');
const exchange = require('./exchange');
const epreuve = require('./epreuve');
const { Notification, Tray, nativeImage } = require('electron');
const ICON = process.platform === 'win32' ? path.join(__dirname, 'icon.ico') : path.join(__dirname, 'renderer', 'icon.png');

// ---------- Fichiers acceptés ----------
const PDF_EXT = ['pdf'];
const IMG_EXT = ['png', 'jpg', 'jpeg', 'jfif', 'jpe', 'bmp', 'gif', 'webp', 'avif', 'ico'];
// Formats lus par MuPDF (mise en page conservée)
const MU_EXT = ['epub', 'cbz', 'fb2', 'mobi', 'tif', 'tiff', 'jxr', 'pnm', 'pbm', 'pgm', 'ppm', 'pam', 'psd'];
// Pages web : rendues par Chromium (mise en page conservée)
const HTML_EXT = ['html', 'htm', 'xhtml', 'mht', 'mhtml', 'svg'];
const TXT_EXT = ['txt', 'md', 'csv', 'json', 'xml', 'log', 'tex', 'ini', 'srt', 'vtt'];
const OFFICE_EXT = ['doc', 'docx', 'docm', 'dot', 'dotx', 'odt', 'ott', 'rtf', 'wpd', 'wps',
  'ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'pot', 'potx', 'odp', 'otp',
  'xls', 'xlsx', 'xlsm', 'xlsb', 'ods', 'ots', 'odg', 'otg', 'vsd', 'vsdx', 'pub'];
const HEIC_EXT = ['heic', 'heif'];
const XPS_EXT = ['xps', 'oxps'];
const ALL_EXT = [...PDF_EXT, ...IMG_EXT, ...HEIC_EXT, ...MU_EXT, ...HTML_EXT, ...TXT_EXT, ...OFFICE_EXT, ...XPS_EXT];

function kindOf(file) {
  const ext = path.extname(file).slice(1).toLowerCase();
  if (PDF_EXT.includes(ext)) return 'pdf';
  if (HEIC_EXT.includes(ext)) return 'heic';
  if (XPS_EXT.includes(ext)) return 'xps';
  if (IMG_EXT.includes(ext)) return 'image';
  if (MU_EXT.includes(ext)) return 'mu';
  if (HTML_EXT.includes(ext)) return 'html';
  if (TXT_EXT.includes(ext)) return 'text';
  if (OFFICE_EXT.includes(ext)) return 'office';
  return 'unknown';
}

/** Reconnaît un fichier par son contenu (extension absente ou trompeuse). */
function sniff(buf) {
  const head = buf.subarray(0, 1024).toString('latin1');
  if (head.includes('%PDF-')) return 'pdf';
  if (buf[0] === 0x89 && head.startsWith('\x89PNG')) return 'image';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image';
  if (head.startsWith('GIF8') || head.startsWith('BM') || (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP')) return 'image';
  if (head.startsWith('II*\0') || head.startsWith('MM\0*')) return 'mu';
  if (/^\s*<(\?xml|svg|!doctype html|html)/i.test(head)) return 'html';
  const sample = buf.subarray(0, 8192);
  if (!sample.includes(0)) return 'text';
  return null;
}

// ---------- LibreOffice (conversion Word / PowerPoint / Excel → PDF) ----------
function findSoffice() {
  const candidates = [
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
    '/usr/bin/soffice', '/usr/bin/libreoffice', '/snap/bin/libreoffice', '/opt/libreoffice/program/soffice', '/Applications/LibreOffice.app/Contents/MacOS/soffice'
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

/**
 * Conversion LibreOffice. Profil séparé : la conversion fonctionne même si LibreOffice est déjà ouvert.
 * @param {string} target ex. 'pdf', 'docx:"MS Word 2007 XML"'
 * @param {string} [infilter] filtre d'import (ex. 'writer_pdf_import' pour PDF → Word)
 */
function convertWithOffice(file, target = 'pdf', infilter = null) {
  return new Promise((resolve, reject) => {
    const soffice = findSoffice();
    if (!soffice) return reject(new Error('LIBREOFFICE_MISSING'));
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupdf-'));
    // URL encodée : fonctionne aussi avec un nom d'utilisateur accentué (ex. C:\Users\Aïcha)
    const profile = require('url').pathToFileURL(path.join(app.getPath('userData'), 'lo-profile')).href;
    const args = [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--nologo'];
    if (infilter) args.push(`--infilter=${infilter}`);
    args.push('--convert-to', target, '--outdir', outDir, file);
    execFile(soffice, args, { timeout: 300000, windowsHide: true }, (err) => {
      const ext = target.split(':')[0];
      const out = path.join(outDir, path.basename(file, path.extname(file)) + '.' + ext);
      if (err || !fs.existsSync(out)) { fs.rmSync(outDir, { recursive: true, force: true }); return reject(err || new Error('Conversion LibreOffice échouée')); }
      const bytes = fs.readFileSync(out);
      fs.rmSync(outDir, { recursive: true, force: true });
      resolve(bytes);
    });
  });
}

// ---------- Photos d'iPhone / Android (HEIC, HEIF) ----------
async function heicToJpeg(buf) {
  const convert = require('heic-convert');
  try { return Buffer.from(await convert({ buffer: buf, format: 'JPEG', quality: 0.92 })); }
  catch (e) { throw new Error('Photo HEIC illisible : ' + e.message); }
}

// ---------- XPS / OXPS : rendu par Windows (WPF) en images ----------
function xpsToImages(file) {
  return new Promise((resolve, reject) => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupdf-xps-'));
    const q = (s) => s.replace(/'/g, "''");
    const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore, PresentationFramework, ReachFramework, WindowsBase
$doc = New-Object System.Windows.Xps.Packaging.XpsDocument('${q(file)}', [System.IO.FileAccess]::Read)
$pag = $doc.GetFixedDocumentSequence().DocumentPaginator
$pag.ComputePageCount()
for ($i = 0; $i -lt $pag.PageCount; $i++) {
  $p = $pag.GetPage($i); $s = $p.Size
  $bmp = New-Object System.Windows.Media.Imaging.RenderTargetBitmap([int]($s.Width * 2), [int]($s.Height * 2), 192, 192, [System.Windows.Media.PixelFormats]::Pbgra32)
  $dv = New-Object System.Windows.Media.DrawingVisual; $dc = $dv.RenderOpen()
  $dc.DrawRectangle([System.Windows.Media.Brushes]::White, $null, (New-Object System.Windows.Rect(0, 0, $s.Width, $s.Height))); $dc.Close()
  $bmp.Render($dv); $bmp.Render($p.Visual)
  $enc = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
  $enc.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($bmp))
  $fs = [System.IO.File]::Create((Join-Path '${q(outDir)}' ('p{0:D4}.png' -f $i))); $enc.Save($fs); $fs.Close()
}
$doc.Close()`;
    execFile('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', ps], { timeout: 300000, windowsHide: true }, (err, _so, se) => {
      const files = fs.existsSync(outDir) ? fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).sort() : [];
      const imgs = files.map((f) => fs.readFileSync(path.join(outDir, f)));
      fs.rmSync(outDir, { recursive: true, force: true });
      if (!imgs.length) return reject(new Error('Lecture XPS impossible : ' + String(se || (err && err.message) || '').trim().slice(0, 200)));
      resolve(imgs);
    });
  });
}

// ---------- Fichiers Office protégés par mot de passe ----------
function officeEncrypted(buf) {
  try { return require('officecrypto-tool').isEncrypted(buf); } catch { return false; }
}
const lockedOffice = new Set(); // fichiers Office protégés réellement ouverts par l'utilisateur
async function officeWithPassword(file, password) {
  const oc = require('officecrypto-tool');
  let plain;
  try { plain = await oc.decrypt(fs.readFileSync(file), { password }); }
  catch (e) {
    if (/password/i.test(e.message)) return null;
    throw new Error(`Ce fichier Office protégé utilise un chiffrement non pris en charge (${e.message}). Ouvrez-le dans Word avec son mot de passe, puis enregistrez-le sans mot de passe.`);
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupdf-dec-'));
  const tmp = path.join(tmpDir, path.basename(file));
  fs.writeFileSync(tmp, plain);
  try {
    if (findSoffice()) return await convertWithOffice(tmp);
    if (/\.docx$/i.test(file)) return await docxToPdfApprox(tmp);
    throw new Error('LIBREOFFICE_MISSING');
  } finally { fs.rmSync(tmpDir, { recursive: true, force: true }); }
}

// ---------- Pages web et Word (sans LibreOffice) → PDF via Chromium ----------
async function htmlToPdf(file) {
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
  try {
    await w.loadFile(file);
    return await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true });
  } finally { w.destroy(); }
}
async function docxToPdfApprox(file) {
  const mammoth = require('mammoth');
  const { value } = await mammoth.convertToHtml({ path: file });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupdf-h-')); const tmp = path.join(tmpDir, 'document.html');
  fs.writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.35;margin:0}
table{border-collapse:collapse}td,th{border:1px solid #999;padding:3px 6px}img{max-width:100%}</style>${value}`);
  try { return await htmlToPdf(tmp); } finally { fs.rmSync(tmpDir, { recursive: true, force: true }); }
}

const isOle = (buf) => buf.length > 8 && buf.readUInt32BE(0) === 0xd0cf11e0;
const pdfName = (name) => name.replace(/\.[^.]+$/, '') + '.pdf';

/** Prépare un PDF : déchiffre les PDF protégés (restrictions) et demande le mot de passe si nécessaire. */
async function preparePdf(buf, name, file) {
  let info;
  try { info = await mu.inspectPdf(buf); } catch { info = null; }
  if (!info) { // fichier endommagé : tentative de réparation
    try { return { name, path: null, kind: 'pdf', bytes: await mu.repairPdf(buf), note: 'repaired' }; } catch { return { name, path: file, kind: 'pdf', bytes: buf }; }
  }
  if (!info.encrypted) return { name, path: file, kind: 'pdf', bytes: buf };
  admin.guard('unlock', `Ouvrir le PDF protégé « ${name} »`);
  if (info.needsPassword) return { name, path: file, kind: 'pdf', locked: true, bytes: buf };
  admin.logEvent('unlock', { file: name, how: 'restrictions levées' });
  return { name, path: file, kind: 'pdf', bytes: await mu.decryptPdf(buf), note: 'unrestricted' };
}

async function loadFile(file) {
  const r = await loadFileRaw(file);
  if (r) r.orig = { name: path.basename(file), path: file, ext: path.extname(file).slice(1).toLowerCase() };
  return r;
}
async function loadFileRaw(file) {
  const name = path.basename(file);
  let kind = kindOf(file);
  if (kind === 'heic') return { name, path: null, kind: 'image', bytes: await heicToJpeg(fs.readFileSync(file)) };
  if (kind === 'xps') return { name: pdfName(name), path: null, kind: 'images', images: await xpsToImages(file), note: 'xps' };
  if (kind === 'office') {
    if (officeEncrypted(fs.readFileSync(file))) { lockedOffice.add(path.resolve(file)); return { name: pdfName(name), path: file, kind: 'office', locked: true }; }
    if (!findSoffice()) {
      if (/\.docx$/i.test(file)) return { name: pdfName(name), path: null, kind: 'pdf', bytes: await docxToPdfApprox(file), note: 'approx' };
      throw new Error('LIBREOFFICE_MISSING');
    }
    try { return { name: pdfName(name), path: null, kind: 'pdf', bytes: await convertWithOffice(file) }; }
    catch (e) {
      if (/x$|m$/i.test(path.extname(file)) && isOle(fs.readFileSync(file))) throw new Error('OFFICE_LOCKED');
      throw e;
    }
  }
  if (kind === 'html') return { name: pdfName(name), path: null, kind: 'pdf', bytes: await htmlToPdf(file) };
  const buf = fs.readFileSync(file);
  if (kind === 'unknown') {
    kind = sniff(buf);
    if (!kind) { // dernier recours : MuPDF, puis LibreOffice
      try { return { name: pdfName(name), path: null, kind: 'pdf', bytes: await mu.convertToPdf(buf, name) }; } catch { /* suite */ }
      if (findSoffice()) return { name: pdfName(name), path: null, kind: 'pdf', bytes: await convertWithOffice(file) };
      throw new Error(`Format non reconnu : ${name}`);
    }
  }
  if (kind === 'pdf') return preparePdf(buf, name, file);
  if (kind === 'mu') return { name: pdfName(name), path: null, kind: 'pdf', bytes: await mu.convertToPdf(buf, name) };
  if (kind === 'html') return { name: pdfName(name), path: null, kind: 'pdf', bytes: await htmlToPdf(file) };
  if (kind === 'text') return { name, path: null, kind, text: buf.toString('utf8').replace(/^﻿/, '') };
  return { name, path: null, kind, bytes: buf };
}

/**
 * Affichage adapté à l'écran au démarrage :
 * - reprend la taille de la dernière session si elle tient entièrement dans un écran actuel ;
 * - sinon : plein écran utile sur les petits écrans (portables 1366×768, mise à l'échelle 125–150 %),
 *   fenêtre centrée de taille confortable sur les grands écrans.
 */
function fitWindowToScreen(w) {
  const { screen } = require('electron');
  const saved = readSettings().window;
  if (saved && saved.bounds) {
    const b = saved.bounds;
    const d = screen.getDisplayMatching(b).workArea;
    const fits = b.width >= 760 && b.height >= 520 && b.x >= d.x - 8 && b.y >= d.y - 8 && b.x + b.width <= d.x + d.width + 8 && b.y + b.height <= d.y + d.height + 8;
    if (fits) { w.setBounds(b); if (saved.maximized) w.maximize(); return; }
  }
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  if (wa.width < 1500 || wa.height < 950) { w.setBounds(wa); w.maximize(); return; }
  const width = Math.min(1600, Math.round(wa.width * 0.85)), height = Math.min(1050, Math.round(wa.height * 0.9));
  w.setBounds({ x: wa.x + Math.round((wa.width - width) / 2), y: wa.y + Math.round((wa.height - height) / 2), width, height });
}

// ---------- Fenêtre ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 760, minHeight: 520, show: false,
    title: 'SknEDU-studio',
    icon: ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged, // application installée : outils de développement indisponibles
      backgroundThrottling: false // OCR / export continuent même fenêtre réduite
    }
  });
  Menu.setApplicationMenu(null);
  // Taille adaptée à l'écran (portables 1366×768, écrans 4K…) : plein écran utile si l'écran est petit
  fitWindowToScreen(win);
  win.once('ready-to-show', () => { global.__edupdfReadyMs = Math.round(process.uptime() * 1000); mark('fenetreAffichee'); win.show(); codeupdate.confirmStart(); }); // temps de démarrage (mesuré par l'auto-test)
  let crashes = [];
  win.webContents.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit') return;
    zt.audit('interface_plantee', { raison: d.reason }); crashes = crashes.filter((t) => Date.now() - t < 300000); crashes.push(Date.now());
    if (process.env.EDUPDF_SELFTEST || crashes.length > 3 || !win || win.isDestroyed()) return; // pas de boucle de relance
    dirty = false; win.reload(); // la copie de récupération propose les documents au rechargement
  });
  win.on('unresponsive', async () => {
    zt.audit('interface_figee', {}); if (process.env.EDUPDF_SELFTEST) return;
    const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Attendre', 'Relancer l\'affichage'], defaultId: 0, cancelId: 0, title: 'SknEDU-studio', message: 'SknEDU-studio ne répond plus.', detail: 'Un traitement long est peut-être en cours. Si vous relancez l\'affichage, les documents non enregistrés seront proposés à la récupération.' });
    if (r.response === 1 && win && !win.isDestroyed()) { dirty = false; win.webContents.forcefullyCrashRenderer(); win.reload(); }
  }); // démarrage réussi après une mise à jour du contenu
  // mémorise la taille et la position pour la prochaine ouverture (si l'écran est toujours le même)
  const remember = () => { try { const s = readSettings(); s.window = { bounds: win.getNormalBounds(), maximized: win.isMaximized() }; writeSettings(s); } catch { /* */ } };
  win.on('close', remember);
  win.on('close', (e) => {
    if (!dirty) return;
    const c = dialog.showMessageBoxSync(win, {
      type: 'warning', buttons: ['Quitter sans enregistrer', 'Annuler'], defaultId: 1, cancelId: 1,
      title: 'SknEDU-studio', message: 'Le document a des modifications non enregistrées.'
    });
    if (c === 1) e.preventDefault(); else recoveryClear();
  });
  win.on('closed', () => { if (!dirty) recoveryClear(); });
  mark('fenetreCreee'); win.webContents.once('did-finish-load', () => mark('pageChargee'));
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  if (process.env.EDUPDF_SELFTEST) require('./selftest')(win, process.env.EDUPDF_SELFTEST);
  win.webContents.on('did-finish-load', () => {
    if (pendingOpen.length) { pendingOpen.forEach(grantPath); win.webContents.send('open-paths', pendingOpen); pendingOpen = []; }
  });
  // Liens externes dans le navigateur par défaut (https uniquement) ; aucune navigation hors de l'application
  try { win.webContents.session.setSpellCheckerLanguages(['fr', 'en-US']); } catch { /* macOS : correcteur du système */ }
  win.webContents.on('context-menu', (_e, p) => {
    if (!p.isEditable) return;
    const items = (p.dictionarySuggestions || []).slice(0, 6).map((s) => ({ label: s, click: () => win.webContents.replaceMisspelling(s) }));
    if (p.misspelledWord) {
      if (!items.length) items.push({ label: 'Aucune suggestion', enabled: false });
      items.push({ type: 'separator' }, { label: `Ajouter « ${p.misspelledWord} » au dictionnaire`, click: () => win.webContents.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' });
    }
    items.push({ label: 'Couper', role: 'cut' }, { label: 'Copier', role: 'copy' }, { label: 'Coller', role: 'paste' }, { type: 'separator' }, { label: 'Tout sélectionner', role: 'selectAll' });
    Menu.buildFromTemplate(items).popup({ window: win });
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

// ---------- Zero Trust côté application : tout ce qui n'est pas explicitement permis est refusé ----------
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-attach-webview', (ev) => ev.preventDefault()); // aucune vue web intégrée
  wc.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (ev, url) => { if (!/^file:/i.test(url)) ev.preventDefault(); });
});
const ALLOWED_PERMISSIONS = new Set(['fullscreen', 'clipboard-read', 'clipboard-sanitized-write']); // diaporama, coller une réponse d'IA, copier
app.whenReady().then(() => {
  const { session } = require('electron');
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(ALLOWED_PERMISSIONS.has(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ALLOWED_PERMISSIONS.has(perm));
});

function openMain() {
  if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); return; }
  createWindow();
}

// Une erreur imprévue du processus principal est consignée, sans fermer le logiciel
process.on('uncaughtException', (e) => { try { zt.audit('erreur_interne', { message: String(e && e.message).slice(0, 200) }); } catch { /* */ } console.error(e); });
function filesFromArgv(argv) {
  return argv.slice(1).filter((a) => !a.startsWith('-') && fs.existsSync(a) && fs.statSync(a).isFile());
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const files = filesFromArgv(argv);
    if (!win || win.isDestroyed()) { openMain(); pendingOpen = files; return; }
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
      if (files.length) { files.forEach(grantPath); win.webContents.send('open-paths', files); }
    }
  });
  app.whenReady().then(async () => {
    mark('electronPret');
    try { await loadDataKey(); } catch (e) { console.error('Clé de données', e); }
    zt.init({ app, key: () => dataKey() }); zt.audit('demarrage', { systeme: process.platform, installe: app.isPackaged });
    admin.init({ app, Notification, Tray, Menu, nativeImage, BrowserWindow, ipcMain, dialog, shell, iconPath: ICON, openMain, preloadAdmin: path.join(__dirname, 'admin-preload.js') });
    license.init({ app, ipcMain, dialog });
    codeupdate.init({ app, net: require('electron').net });
    classroom.init({ app, ipcMain, guard: admin.guard, getWin: () => win, audit: (t, d) => zt.audit(t, d), heic: (b) => heicToJpeg(b), docx: (pages) => require('docx').Packer.toBuffer(layoutDocx(pages)),
      fetch: (...a) => require('electron').net.fetch(...a), // passe par le proxy du système (réseaux d'établissement)
      relayUrl: () => { const c = require('../package.json').commercial || {}; return (process.env.EDUPDF_SELFTEST && process.env.EDUPDF_RELAY) || c.relay || c.licenceServer || ''; } });
    epreuve.init({ app, ipcMain, shell, guard: admin.guard, logEvent: admin.logEvent, audit: (t, d) => zt.audit(t, d), premium: license.requirePremium, getWin: () => win,
      readSettings: () => readSettings(), writeSettings: (v) => writeSettings(v), grant: (f) => grantPath(f), protect: (b) => encryptData(b), unprotect: (b) => decryptData(b),
      heic: (b) => heicToJpeg(b), docx: (pages) => require('docx').Packer.toBuffer(layoutDocx(pages)), fetch: (...a) => require('electron').net.fetch(...a),
      relayUrl: () => { const c = require('../package.json').commercial || {}; return (process.env.EDUPDF_SELFTEST && process.env.EDUPDF_RELAY) || c.relay || c.licenceServer || ''; } });
    exchange.init({ app, ipcMain, shell, guard: admin.guard, logEvent: admin.logEvent, premium: license.requirePremium, getWin: () => win, readSettings: () => readSettings(), writeSettings: (v) => writeSettings(v), grant: (f) => grantPath(f), docExt: () => ALL_EXT,
      roots: () => { const l = cloud.detect(readSettings().clouds || []); const t = process.env.EDUPDF_SELFTEST && path.join(process.env.EDUPDF_SELFTEST, 'cloud'); if (t && fs.existsSync(t)) l.push({ id: 'custom', name: 'Test', path: t }); return l; } });
    ai.init({ app, ipcMain, safeStorage: require('electron').safeStorage, guard: admin.guard, logEvent: admin.logEvent });
    admin.logEvent('app_start', {});
    if (admin.effective().blocked) admin.logEvent('user_blocked', {});
    pendingOpen = app.isPackaged ? filesFromArgv(process.argv) : [];
    // --admin-tray : lancement discret au démarrage de Windows (surveillance et notifications seulement)
    mark('modulesInitialises');
    if (!process.argv.includes('--admin-tray')) createWindow();
    setupAutoUpdate();
  });
  // La surveillance administrateur continue en arrière-plan (icône près de l'horloge)
  app.on('window-all-closed', () => { if (!admin.hasTrayOrConsole()) app.quit(); });
}

// ---------- IPC : fichiers ----------
ipcMain.handle('dialog-open', async (_e, opts = {}) => {
  const filters = opts.imagesOnly
    ? [{ name: 'Images', extensions: [...IMG_EXT, ...HEIC_EXT, 'tif', 'tiff'] }]
    : [
      { name: 'Tous les documents', extensions: ALL_EXT },
      { name: 'PDF', extensions: PDF_EXT },
      { name: 'Images et photos', extensions: [...IMG_EXT, ...HEIC_EXT] },
      { name: 'XPS', extensions: XPS_EXT },
      { name: 'Word / PowerPoint / Excel / OpenOffice', extensions: OFFICE_EXT },
      { name: 'EPUB, BD (CBZ), FB2, MOBI, TIFF…', extensions: MU_EXT },
      { name: 'Pages web', extensions: HTML_EXT },
      { name: 'Texte', extensions: TXT_EXT },
      { name: 'Tous les fichiers', extensions: ['*'] }
    ];
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters });
  if (r.canceled) return [];
  return loadMany(r.filePaths);
});

// Chemins venant de l'interface (glisser-déposer) : uniquement des fichiers existants d'un type pris en charge
const DOC_EXT_RE = () => new RegExp('\\.(' + ALL_EXT.join('|') + ')$', 'i');
// Zero Trust : l'interface n'ouvre que les fichiers désignés par l'utilisateur lui-même (glisser-déposer, double-clic dans
// l'Explorateur, fichiers récents, copies reçues en classe) — jamais un chemin choisi par du code de la page.
const grantedPaths = new Set();
const pathKey = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
const grantPath = (p) => { if (typeof p === 'string' && path.isAbsolute(p) && !p.includes('\0')) grantedPaths.add(pathKey(p)); };
const inside = (dir, p) => { const rel = path.relative(dir, path.resolve(p)); return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel); };
function grantedPath(p) {
  const k = pathKey(p);
  if (grantedPaths.has(k) || (readSettings().recent || []).some((r) => r && typeof r.path === 'string' && pathKey(r.path) === k)) return true;
  if (inside(path.join(app.getPath('userData'), 'classe'), p)) return true; // copies rendues par les élèves
  return !!process.env.EDUPDF_SELFTEST && inside(process.env.EDUPDF_SELFTEST, p); // auto-test : son propre dossier seulement
}
ipcMain.on('grant-dropped', (e, p) => { if (win && e.sender === win.webContents) grantPath(p); e.returnValue = true; });
function safeDocPath(p) {
  if (typeof p !== 'string' || !path.isAbsolute(p) || p.includes('\0') || !grantedPath(p)) return false;
  try { const st = fs.statSync(p); return st.isFile() && st.size <= 2 * 1024 ** 3 && DOC_EXT_RE().test(p); } catch { return false; }
}
ipcMain.handle('load-paths', (_e, paths) => {
  const asked = Array.isArray(paths) ? paths : []; const ok = asked.filter(safeDocPath);
  if (ok.length < asked.length) zt.audit('ouverture_refusee', { nombre: asked.length - ok.length, exemple: path.basename(String(asked.find((p) => !ok.includes(p)) || '')).slice(0, 60) });
  return loadMany(ok.slice(0, 200));
});

async function loadMany(paths) {
  const out = [];
  for (const p of paths) {
    try { const f = await loadFile(p); if (f.kind === 'pdf' && f.path) allow(f.path); addRecent(p); admin.logEvent('file_open', { file: path.basename(p) }); out.push(f); }
    catch (err) { out.push({ name: path.basename(p), error: err.message }); }
  }
  return out;
}

// Écriture directe autorisée seulement vers un fichier ouvert ou enregistré par l'utilisateur
const writable = new Set();
const allow = (p) => { if (p) writable.add(path.resolve(p).toLowerCase()); };
ipcMain.handle('dialog-save', async (_e, { bytes, defaultName, filters, filePath }) => {
  admin.guard('save', 'Enregistrer');
  let target = filePath && (writable.has(path.resolve(filePath).toLowerCase()) || process.env.EDUPDF_SELFTEST) ? filePath : null;
  if (!target) {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.basename(defaultName || 'Document.pdf'), filters });
    if (r.canceled) return null;
    target = r.filePath;
  }
  try { fs.writeFileSync(target, Buffer.from(bytes)); }
  catch (e) { throw new Error(e.code === 'EBUSY' || e.code === 'EPERM' ? 'Le fichier est ouvert dans un autre logiciel ou en lecture seule. Fermez-le ou choisissez « Enregistrer sous ».' : e.message); }
  allow(target); addRecent(target);
  admin.logEvent('save', { file: path.basename(target) });
  return target;
});

ipcMain.handle('save-many', async (_e, { files }) => {
  admin.guard('save', 'Enregistrer plusieurs fichiers');
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], title: 'Choisir un dossier' });
  if (r.canceled) return null;
  for (const f of files) {
    const n = path.basename(String(f.name || 'document.pdf')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '_').slice(0, 180) || 'document.pdf';
    fs.writeFileSync(path.join(r.filePaths[0], n), Buffer.from(f.bytes));
  }
  return r.filePaths[0];
});

// ---------- Impression (boîte d'impression Windows) ----------
ipcMain.handle('print-pages', async (_e, { pages }) => {
  admin.guard('print', 'Imprimer');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupdf-print-'));
  const imgs = pages.map((p, i) => { const f = path.join(dir, `p${i}.jpg`); fs.writeFileSync(f, Buffer.from(p.bytes)); return { f: path.basename(f), w: p.w, h: p.h }; });
  const html = `<!doctype html><meta charset="utf-8"><style>@page{margin:0}html,body{margin:0;padding:0}
    img{display:block;width:100vw;height:auto;page-break-after:always;break-after:page}img:last-child{page-break-after:auto}</style>
    ${imgs.map((i) => `<img src="${i.f}">`).join('')}`;
  fs.writeFileSync(path.join(dir, 'print.html'), html);
  const pw = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
  try {
    await pw.loadFile(path.join(dir, 'print.html'));
    const landscape = pages.length && pages[0].w > pages[0].h;
    return await new Promise((resolve) => pw.webContents.print({ silent: false, printBackground: true, landscape, margins: { marginType: 'none' } },
      (ok, reason) => { if (ok) admin.logEvent('print', { pages: pages.length }); resolve({ ok, reason: ok ? '' : reason }); }));
  } finally { pw.destroy(); fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---------- Suppression définitive sous les zones masquées / corrigées (MuPDF) ----------
ipcMain.handle('redact-pdf', (_e, { bytes, pages }) => mu.redactPdf(bytes, pages));
ipcMain.handle('compress-pdf', (_e, { bytes }) => { license.requirePremium('Réduction de la taille'); return mu.compressPdf(bytes); });

// ---------- PDF → Word / PowerPoint fidèle (LibreOffice) ----------
// Formats Office et filtres LibreOffice correspondants
const OFFICE_TARGETS = {
  docx: { fam: 'text', f: 'docx:"MS Word 2007 XML"', label: 'Word' }, doc: { fam: 'text', f: 'doc:"MS Word 97"', label: 'Word 97-2003' },
  odt: { fam: 'text', f: 'odt:writer8', label: 'OpenDocument Texte' }, rtf: { fam: 'text', f: 'rtf:"Rich Text Format"', label: 'RTF' },
  txt: { fam: 'text', f: 'txt:Text', label: 'Texte' }, html: { fam: 'text', f: 'html:"HTML (StarWriter)"', label: 'Page web' },
  pptx: { fam: 'slides', f: 'pptx:"Impress MS PowerPoint 2007 XML"', label: 'PowerPoint' }, ppt: { fam: 'slides', f: 'ppt:"MS PowerPoint 97"', label: 'PowerPoint 97-2003' },
  odp: { fam: 'slides', f: 'odp:impress8', label: 'OpenDocument Présentation' },
  xlsx: { fam: 'sheet', f: 'xlsx:"Calc MS Excel 2007 XML"', label: 'Excel' }, xls: { fam: 'sheet', f: 'xls:"MS Excel 97"', label: 'Excel 97-2003' },
  ods: { fam: 'sheet', f: 'ods:calc8', label: 'OpenDocument Tableur' }, csv: { fam: 'sheet', f: 'csv:"Text - txt - csv (StarCalc)":59,34,76', label: 'CSV' },
  pdf: { fam: 'any', f: 'pdf', label: 'PDF' }
};
const FAMILY_OF_EXT = (ext) => (['doc', 'docx', 'docm', 'dot', 'dotx', 'odt', 'ott', 'rtf', 'wpd', 'wps', 'txt', 'html', 'htm'].includes(ext) ? 'text'
  : ['ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'pot', 'potx', 'odp', 'otp'].includes(ext) ? 'slides'
    : ['xls', 'xlsx', 'xlsm', 'xlsb', 'ods', 'ots', 'csv'].includes(ext) ? 'sheet' : 'other');

async function saveAs(buf, defaultName, ext) {
  if (process.env.EDUPDF_SELFTEST) { const p = path.join(process.env.EDUPDF_SELFTEST, path.basename(defaultName)); fs.writeFileSync(p, buf); return p; }
  const t = OFFICE_TARGETS[ext] || { label: ext.toUpperCase() };
  // chemin complet accepté : « enregistrer au format d'origine » propose le dossier et le nom du fichier ouvert
  const r = await dialog.showSaveDialog(win, { defaultPath: path.isAbsolute(defaultName) ? defaultName.replace(/\.[^.\\/]+$/, '.' + ext) : path.basename(defaultName), filters: [{ name: t.label, extensions: [ext] }] });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, buf); allow(r.filePath);
  admin.logEvent('export', { file: path.basename(r.filePath) });
  return r.filePath;
}

/** PDF → Word / PowerPoint / OpenDocument / RTF / HTML / texte (mise en page fidèle, LibreOffice). */
ipcMain.handle('pdf-to-office', async (_e, { bytes, format, defaultName }) => {
  license.requirePremium('Conversion PDF → Office');
  admin.guard('convert', 'Convertir en ' + format);
  const t = OFFICE_TARGETS[format]; if (!t) throw new Error('Format inconnu : ' + format);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupdf-x-'));
  const src = path.join(dir, 'document.pdf'); fs.writeFileSync(src, Buffer.from(bytes));
  try {
    const out = await convertWithOffice(src, t.f, t.fam === 'slides' ? 'impress_pdf_import' : 'writer_pdf_import');
    return saveAs(out, defaultName, format);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/** Tableaux → Excel (.xlsx), CSV ou OpenDocument (.ods). */
ipcMain.handle('export-sheet', async (_e, { sheets, defaultName, format }) => {
  license.requirePremium('Conversion PDF → tableur');
  admin.guard('convert', 'Convertir en tableur');
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook(); wb.creator = 'SknEDU-studio';
  sheets.forEach((s, i) => {
    const ws = wb.addWorksheet((s.name || `Page ${i + 1}`).slice(0, 31).replace(/[\\/?*[\]:]/g, '-'));
    s.rows.forEach((r) => ws.addRow(r));
    ws.columns.forEach((c) => { let w = 8; c.eachCell({ includeEmpty: false }, (cell) => { w = Math.max(w, Math.min(60, String(cell.value ?? '').length + 2)); }); c.width = w; });
    if (s.rows.length) ws.getRow(1).font = { bold: true };
  });
  if (format === 'csv') {
    const all = sheets.flatMap((s, i) => [...(i ? [[]] : []), ...s.rows]);
    const csv = '﻿' + all.map((r) => r.map((v) => { const t = String(v ?? ''); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(';')).join('\r\n');
    return saveAs(Buffer.from(csv, 'utf8'), defaultName, 'csv');
  }
  const xlsx = Buffer.from(await wb.xlsx.writeBuffer());
  if (format === 'xlsx') return saveAs(xlsx, defaultName, 'xlsx');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupdf-s-'));
  try { const src = path.join(dir, 'tableau.xlsx'); fs.writeFileSync(src, xlsx); return saveAs(await convertWithOffice(src, OFFICE_TARGETS[format].f), defaultName, format); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/** Pages → diapositives PowerPoint (sans LibreOffice : chaque page devient une diapositive image). */
ipcMain.handle('export-pptx-images', async (_e, { slides, defaultName }) => {
  license.requirePremium('Conversion PDF → PowerPoint');
  admin.guard('convert', 'Convertir en PowerPoint');
  const PptxGenJS = require('pptxgenjs');
  const pptx = new PptxGenJS();
  const w = slides[0].w, h = slides[0].h; const W = 10, H = 10 * h / w;
  pptx.defineLayout({ name: 'EDUPDF', width: W, height: H }); pptx.layout = 'EDUPDF';
  for (const s of slides) {
    const sl = pptx.addSlide(); const k = Math.min(W / s.w, H / s.h);
    sl.addImage({ data: 'image/jpeg;base64,' + Buffer.from(s.bytes).toString('base64'), x: (W - s.w * k) / 2, y: (H - s.h * k) / 2, w: s.w * k, h: s.h * k });
    if (s.notes) sl.addNotes(s.notes);
  }
  return saveAs(await pptx.write({ outputType: 'nodebuffer' }), defaultName, 'pptx');
});

/** Fichier Office → autre format Office ou PDF (LibreOffice). */
ipcMain.handle('convert-office-file', async (_e, { target }) => {
  license.requirePremium('Conversion de fichiers Office');
  admin.guard('convert', 'Convertir un fichier Office');
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Documents Office', extensions: OFFICE_EXT.concat(['csv', 'txt', 'html', 'htm']) }] });
  if (r.canceled) return null;
  const file = r.filePaths[0]; const ext = path.extname(file).slice(1).toLowerCase();
  const t = OFFICE_TARGETS[target]; const fam = FAMILY_OF_EXT(ext);
  if (!t) throw new Error('Format inconnu');
  if (t.fam !== 'any' && fam !== 'other' && t.fam !== fam) {
    throw new Error(`Un fichier ${ext.toUpperCase()} ne peut pas devenir un fichier ${target.toUpperCase()} (${fam === 'text' ? 'texte' : fam === 'sheet' ? 'tableur' : 'présentation'} → ${t.fam === 'text' ? 'texte' : t.fam === 'sheet' ? 'tableur' : 'présentation'}). Passez par le PDF si besoin.`);
  }
  let src = file; let tmp = null;
  if (officeEncrypted(fs.readFileSync(file))) throw new Error('OFFICE_LOCKED');
  try {
    const out = await convertWithOffice(src, t.f);
    return saveAs(out, path.basename(file, path.extname(file)) + '.' + target, target);
  } finally { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); }
});
ipcMain.handle('office-targets', () => Object.fromEntries(Object.entries(OFFICE_TARGETS).map(([k, v]) => [k, { fam: v.fam, label: v.label }])));

// ---------- Cloud : OneDrive, Google Drive, Dropbox, iCloud, Box… ----------
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const readSettings = () => { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; } };
const writeSettings = (s) => fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2));
// ---------- Fichiers récents (barre latérale Accueil) ----------
function addRecent(file) {
  try {
    const s = readSettings(); const full = path.resolve(file);
    s.recent = [{ path: full, name: path.basename(full), ts: Date.now() }, ...(s.recent || []).filter((r) => r.path.toLowerCase() !== full.toLowerCase())].slice(0, 15);
    writeSettings(s);
  } catch { /* liste facultative */ }
}
ipcMain.handle('recent-list', () => (readSettings().recent || []).filter((r) => fs.existsSync(r.path)).map((r) => ({ ...r, dir: path.dirname(r.path) })));
ipcMain.handle('recent-clear', () => { const s = readSettings(); s.recent = []; writeSettings(s); return true; });
ipcMain.handle('recent-open', (_e, { file }) => {
  const known = (readSettings().recent || []).some((r) => r.path === file);
  if (!known) throw new Error('Fichier inconnu.');
  return loadMany([file]);
});
const recoveryDir = () => path.join(app.getPath('userData'), 'recuperation');
const recId = (id) => String(id || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
function recoveryClear(id) {
  try {
    if (id) { for (const ext of ['.pdf', '.json']) fs.rmSync(path.join(recoveryDir(), recId(id) + ext), { force: true }); }
    else fs.rmSync(recoveryDir(), { recursive: true, force: true });
  } catch { /* */ }
}
ipcMain.handle('update-pref', (_e, v) => { const s = readSettings(); if (typeof v === 'boolean') { s.autoUpdate = v; writeSettings(s); } return s.autoUpdate !== false; });
// ---------- Chiffrement au repos : clé de données AES-256 protégée par le système (DPAPI sous Windows) ----------
const { safeStorage } = require('electron');
const ENC_MAGIC = Buffer.from('SKNE1');
let DATA_KEY = null;
/** Charge (ou crée) la clé de données une fois au démarrage, avec le chiffrement asynchrone du système (Electron 45.7 et suivants).
 *  Les clés protégées par les versions précédentes se relisent telles quelles (même format « v10 »). */
async function loadDataKey() {
  if (DATA_KEY) return DATA_KEY;
  const f = path.join(app.getPath('userData'), 'cle-donnees.bin'); const prot = await safeStorage.isAsyncEncryptionAvailable();
  const store = async (key) => { // écriture atomique : la clé en place n'est jamais à moitié remplacée
    const data = prot ? Buffer.concat([Buffer.from('P'), await safeStorage.encryptStringAsync(key.toString('base64'))]) : Buffer.concat([Buffer.from('R'), key]);
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', data, { mode: 0o600 }); fs.renameSync(f + '.tmp', f);
  };
  let raw = null; try { raw = fs.readFileSync(f); } catch { /* première utilisation */ }
  if (raw) {
    let key = null; let renew = false;
    try {
      if (raw[0] === 0x50) { const d = await safeStorage.decryptStringAsync(raw.subarray(1)); key = Buffer.from(d.result, 'base64'); renew = d.shouldReEncrypt; } // P = protégée
      else key = raw.subarray(1); // R = brute (chiffrement du système indisponible à sa création)
    } catch { key = null; }
    if (key && key.length === 32) {
      DATA_KEY = key;
      if (renew && prot) try { await store(key); } catch { /* reste lisible telle quelle */ } // le système a changé de clé : protection renouvelée
      return DATA_KEY;
    }
    try { fs.renameSync(f, f + '.illisible'); } catch { /* */ } // profil Windows changé : l'ancienne clé est gardée de côté, jamais écrasée
  }
  const key = crypto.randomBytes(32); await store(key); DATA_KEY = key;
  return DATA_KEY;
}
function dataKey() {
  if (!DATA_KEY) throw new Error('Clé de données non chargée.');
  return DATA_KEY;
}
function encryptData(buf) {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', dataKey(), iv);
  const ct = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([ENC_MAGIC, iv, c.getAuthTag(), ct]);
}
function decryptData(buf) {
  if (!buf.subarray(0, 5).equals(ENC_MAGIC)) return buf; // anciennes copies non chiffrées
  const d = crypto.createDecipheriv('aes-256-gcm', dataKey(), buf.subarray(5, 17)); d.setAuthTag(buf.subarray(17, 33));
  return Buffer.concat([d.update(buf.subarray(33)), d.final()]);
}
ipcMain.handle('recovery-save', (_e, { id, name, bytes }) => {
  const d = recoveryDir(); fs.mkdirSync(d, { recursive: true }); const k = recId(id); if (!k) return false;
  const tmp = path.join(d, k + '.tmp'); fs.writeFileSync(tmp, encryptData(Buffer.from(bytes))); fs.renameSync(tmp, path.join(d, k + '.pdf'));
  fs.writeFileSync(path.join(d, k + '.json'), JSON.stringify({ name: path.basename(String(name || 'Document.pdf')), date: Date.now() }));
  return true;
});
// Coffre : petites données personnelles chiffrées (AES-256-GCM, clé protégée par Windows) — liste fermée de noms
const VAULT = new Set(['signature']);
const vaultFile = (name) => path.join(app.getPath('userData'), 'coffre', name + '.bin');
ipcMain.handle('vault-get', (_e, name) => { if (!VAULT.has(name)) return null; try { return decryptData(fs.readFileSync(vaultFile(name))).toString('utf8'); } catch { return null; } });
ipcMain.handle('vault-set', (_e, { name, value }) => {
  if (!VAULT.has(name)) return false; const f = vaultFile(name);
  if (value == null || value === '') { fs.rmSync(f, { force: true }); return true; }
  if (typeof value !== 'string' || value.length > 4 * 1024 * 1024) return false;
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, encryptData(Buffer.from(value, 'utf8'))); return true;
});
// Journal de sécurité (traçabilité) : consultation et contrôle d'intégrité
ipcMain.handle('audit-list', (_e, limit) => zt.list(Number(limit) || 200));
ipcMain.handle('recovery-list', () => {
  const d = recoveryDir(); const out = [];
  for (const f of (() => { try { return fs.readdirSync(d); } catch { return []; } })()) {
    if (!f.endsWith('.json')) continue; const k = f.slice(0, -5);
    try { const m = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); if (fs.existsSync(path.join(d, k + '.pdf'))) out.push({ id: k, name: m.name, date: m.date }); } catch { /* */ }
  }
  return out.sort((x, y) => y.date - x.date);
});
ipcMain.handle('recovery-load', async (_e, { id }) => {
  const p = path.join(recoveryDir(), recId(id) + '.pdf');
  const m = (() => { try { return JSON.parse(fs.readFileSync(path.join(recoveryDir(), recId(id) + '.json'), 'utf8')); } catch { return {}; } })();
  let bytes; try { bytes = decryptData(fs.readFileSync(p)); }
  catch { recoveryClear(id); throw new Error('Cette copie de récupération est illisible (session Windows ou clé de chiffrement changée) : elle a été supprimée.'); }
  return { name: m.name || 'Document récupéré.pdf', path: null, kind: 'pdf', bytes, note: 'recovered' };
});
ipcMain.handle('recovery-clear', (_e, { id }) => { recoveryClear(id); return true; });
ipcMain.handle('cloud-list', () => ({ clouds: cloud.detect(readSettings().clouds || []), install: cloud.INSTALL }));
ipcMain.handle('cloud-save', async (_e, { cloudPath, bytes, defaultName }) => {
  admin.guard('cloud', 'Enregistrer dans le cloud');
  if (!cloud.detect(readSettings().clouds || []).some((c) => c.path === cloudPath)) throw new Error('Dossier cloud inconnu.');
  const dir = cloud.targetDir(cloudPath);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(dir, path.basename(defaultName || 'Document.pdf')), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, Buffer.from(bytes)); allow(r.filePath);
  admin.logEvent('cloud', { file: path.basename(r.filePath), service: path.basename(cloudPath) });
  return r.filePath;
});
ipcMain.handle('cloud-autosave', async (_e, { cloudPath, bytes, name }) => {
  license.requirePremium('Sauvegarde automatique dans le cloud');
  admin.guard('cloud', 'Sauvegarde automatique dans le cloud');
  if (!cloud.detect(readSettings().clouds || []).some((c) => c.path === cloudPath)) throw new Error('Dossier cloud inconnu.');
  const base = path.basename(String(name || 'Document.pdf')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\.[^.]*$/, '') || 'Document';
  const dir = path.join(cloud.targetDir(cloudPath), 'Sauvegardes automatiques'); fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, base + '.pdf'); const tmp = p + '.tmp';
  fs.writeFileSync(tmp, Buffer.from(bytes)); fs.renameSync(tmp, p); // écriture atomique : jamais de fichier à moitié synchronisé
  return p;
});
ipcMain.handle('cloud-open', async (_e, { cloudPath }) => {
  admin.guard('cloud', 'Ouvrir depuis le cloud');
  const r = await dialog.showOpenDialog(win, { defaultPath: cloudPath, properties: ['openFile', 'multiSelections'], filters: [{ name: 'Tous les documents', extensions: ALL_EXT }, { name: 'Tous les fichiers', extensions: ['*'] }] });
  return r.canceled ? [] : loadMany(r.filePaths);
});
ipcMain.handle('cloud-add', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Dossier synchronisé avec votre cloud' });
  if (r.canceled) return null;
  const s = readSettings(); s.clouds = (s.clouds || []).filter((c) => c.path !== r.filePaths[0]).concat([{ path: r.filePaths[0], name: path.basename(r.filePaths[0]) }]);
  writeSettings(s); return r.filePaths[0];
});
ipcMain.handle('cloud-remove', (_e, { cloudPath }) => { const s = readSettings(); s.clouds = (s.clouds || []).filter((c) => c.path !== cloudPath); writeSettings(s); return true; });
ipcMain.handle('cloud-install', (_e, { id }) => new Promise((resolve) => {
  const it = cloud.INSTALL[id]; if (!it) return resolve({ ok: false });
  execFile('winget', ['install', '-e', '--id', it.id, '--silent', '--accept-package-agreements', '--accept-source-agreements'], { timeout: 1800000, windowsHide: true },
    (err, so, se) => resolve({ ok: !err, log: String(se || so || (err && err.message) || '').trim().slice(-300) }));
}));

// ---------- Mode présentateur : projection sur le second écran ----------
let presentWin = null;
ipcMain.handle('displays', () => require('electron').screen.getAllDisplays().length);
ipcMain.handle('present-open', () => {
  const { screen } = require('electron');
  const ext = screen.getAllDisplays().find((d) => d.id !== screen.getDisplayMatching(win.getBounds()).id);
  if (!ext) return false;
  if (presentWin && !presentWin.isDestroyed()) return true;
  presentWin = new BrowserWindow({ x: ext.bounds.x, y: ext.bounds.y, width: ext.bounds.width, height: ext.bounds.height, fullscreen: true, frame: false, backgroundColor: '#000',
    title: 'SknEDU-studio — projection', icon: ICON, webPreferences: { preload: path.join(__dirname, 'present-preload.js'), contextIsolation: true, sandbox: true } });
  presentWin.setMenu(null);
  presentWin.loadFile(path.join(__dirname, 'renderer', 'present.html'));
  presentWin.webContents.on('will-navigate', (e) => e.preventDefault());
  presentWin.on('closed', () => { presentWin = null; if (win && !win.isDestroyed()) win.webContents.send('present-closed'); });
  return true;
});
ipcMain.on('present-frame', (_e, url) => { if (presentWin && !presentWin.isDestroyed() && /^data:image\/(jpeg|png);base64,/.test(url)) presentWin.webContents.send('present-frame', url); });
ipcMain.on('present-key', (_e, k) => { if (win && !win.isDestroyed()) win.webContents.send('present-key', k); });
ipcMain.handle('present-close', () => { if (presentWin && !presentWin.isDestroyed()) presentWin.close(); presentWin = null; return true; });

// ---------- Publipostage : lecture d'un tableur (Excel ou CSV) ----------
ipcMain.handle('read-sheet', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Tableur', extensions: ['xlsx', 'xlsm', 'csv', 'txt'] }] });
  if (r.canceled) return null;
  const file = r.filePaths[0]; let rows = [];
  if (/\.(xlsx|xlsm)$/i.test(file)) {
    const ExcelJS = require('exceljs'); const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(file);
    const ws = wb.worksheets[0];
    ws.eachRow({ includeEmpty: false }, (row) => rows.push(row.values.slice(1).map((v) => (v && typeof v === 'object' ? (v.text || v.result || (v instanceof Date ? v.toLocaleDateString('fr-FR') : '')) : v instanceof Date ? v.toLocaleDateString('fr-FR') : v ?? ''))));
  } else {
    const txt = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); const sep = (txt.split('\n')[0].match(/;/g) || []).length >= (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    for (const line of txt.split(/\r?\n/)) { if (!line.trim()) continue; const cells = []; let cur = '', q = false;
      for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (c === sep && !q) { cells.push(cur); cur = ''; } else cur += c; }
      cells.push(cur); rows.push(cells); }
  }
  const headers = (rows.shift() || []).map((h, i) => String(h || `Colonne ${i + 1}`).trim());
  return { file: path.basename(file), headers, rows: rows.map((r) => headers.map((_, i) => String(r[i] ?? '').trim())).filter((r) => r.some(Boolean)) };
});

// ---------- Fichiers Office protégés ----------
ipcMain.handle('unlock-office', async (_e, { file, password }) => {
  if (typeof file !== 'string' || !lockedOffice.has(path.resolve(file))) throw new Error('Fichier non autorisé.');
  const bytes = await officeWithPassword(file, password);
  return bytes ? { ok: true, bytes } : { ok: false };
});

// ---------- Signature numérique avec certificat (.p12 / .pfx) ----------
ipcMain.handle('pick-certificate', async () => {
  if (process.env.EDUPDF_SELFTEST) { const t = path.join(process.env.EDUPDF_SELFTEST, 'test.p12'); pickedCerts.add(path.resolve(t)); return t; } // auto-test : pas de fenêtre
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Certificat', extensions: ['p12', 'pfx'] }] });
  if (r.canceled) return null; pickedCerts.add(path.resolve(r.filePaths[0])); return r.filePaths[0];
});
const pickedCerts = new Set();
ipcMain.handle('sign-pdf', async (_e, { bytes, certPath, passphrase, reason, location, name }) => {
  license.requirePremium('Signature numérique par certificat');
  if (typeof certPath !== 'string' || !pickedCerts.has(path.resolve(certPath))) throw new Error('Choisissez le certificat dans la fenêtre de sélection.');
  admin.guard('sign', 'Signature numérique');
  admin.logEvent('sign', { how: 'certificat' }); zt.audit('signature_certificat', {});
  const { PDFDocument } = require('pdf-lib');
  const { pdflibAddPlaceholder } = require('@signpdf/placeholder-pdf-lib');
  const { P12Signer } = require('@signpdf/signer-p12');
  const { SignPdf } = require('@signpdf/signpdf');
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  pdflibAddPlaceholder({ pdfDoc: doc, reason: reason || 'Approbation du document', contactInfo: '', name: name || '', location: location || '', signatureLength: 16384 });
  const prepared = Buffer.from(await doc.save({ useObjectStreams: false }));
  let signer;
  try { signer = new P12Signer(fs.readFileSync(certPath), { passphrase: passphrase || '' }); }
  catch { throw new Error('Certificat illisible ou mot de passe du certificat incorrect.'); }
  try { return await new SignPdf().sign(prepared, signer); }
  catch (e) { throw new Error(/password|MAC|decrypt/i.test(e.message) ? 'Mot de passe du certificat incorrect.' : e.message); }
});

ipcMain.handle('office-status', () => !!findSoffice());
ipcMain.handle('install-office', () => new Promise((resolve) => {
  execFile('winget', ['install', '-e', '--id', 'TheDocumentFoundation.LibreOffice', '--silent',
    '--accept-package-agreements', '--accept-source-agreements'], { timeout: 1800000, windowsHide: true },
  (err, so, se) => resolve({ ok: !!findSoffice(), log: String(se || so || (err && err.message) || '').trim().slice(-300) }));
}));

// ---------- IPC : protection par mot de passe (MuPDF) ----------
ipcMain.handle('unlock-pdf', async (_e, { bytes, password }) => {
  admin.guard('unlock', 'Déverrouiller un PDF');
  const out = await mu.decryptPdf(bytes, password);
  if (out) admin.logEvent('unlock', { how: 'mot de passe saisi' });
  return out ? { ok: true, bytes: out } : { ok: false };
});
ipcMain.handle('encrypt-pdf', (_e, { bytes, opts }) => { admin.guard('protect', 'Protéger par mot de passe'); admin.logEvent('protect', {}); return mu.encryptPdf(bytes, opts); });

// ---------- IPC : polices Windows (réécriture fidèle, tous alphabets) ----------
const FONT_DIRS = [path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts'),
  path.join(process.env.LOCALAPPDATA || os.homedir(), 'Microsoft', 'Windows', 'Fonts')];
const fontFiles = new Map();
/** Extrait une police d'une collection .ttc (pdf-lib n'accepte que des .ttf / .otf). */
function ttcExtract(buf, index) {
  if (buf.toString('latin1', 0, 4) !== 'ttcf') return buf;
  const n = buf.readUInt32BE(8); if (index >= n) index = 0;
  const off = buf.readUInt32BE(12 + 4 * index);
  const numTables = buf.readUInt16BE(off + 4);
  const head = 12 + 16 * numTables;
  const tables = [];
  for (let i = 0; i < numTables; i++) {
    const r = off + 12 + 16 * i;
    tables.push({ tag: buf.subarray(r, r + 4), sum: buf.readUInt32BE(r + 4), o: buf.readUInt32BE(r + 8), len: buf.readUInt32BE(r + 12) });
  }
  const out = Buffer.alloc(tables.reduce((s, t) => s + ((t.len + 3) & ~3), head));
  buf.copy(out, 0, off, off + 12);
  let pos = head;
  tables.forEach((t, i) => {
    const r = 12 + 16 * i;
    t.tag.copy(out, r); out.writeUInt32BE(t.sum, r + 4); out.writeUInt32BE(pos, r + 8); out.writeUInt32BE(t.len, r + 12);
    buf.copy(out, pos, t.o, t.o + t.len); pos += (t.len + 3) & ~3;
  });
  return out;
}
// Index des polices installées (Windows, macOS, Linux) : nom de fichier en minuscules → chemin
const EXTRA_FONT_DIRS = process.platform === 'darwin' ? ['/System/Library/Fonts', '/System/Library/Fonts/Supplemental', '/Library/Fonts', path.join(os.homedir(), 'Library', 'Fonts')]
  : process.platform === 'linux' ? ['/usr/share/fonts', '/usr/local/share/fonts', path.join(os.homedir(), '.local', 'share', 'fonts'), path.join(os.homedir(), '.fonts')] : [];
let fontIndex = null;
function buildFontIndex() {
  fontIndex = new Map();
  const walk = (d, depth) => { let list = []; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) { const p = path.join(d, e.name); if (e.isDirectory() && depth < 4) walk(p, depth + 1); else if (/\.(ttf|otf|ttc)$/i.test(e.name) && !fontIndex.has(e.name.toLowerCase())) fontIndex.set(e.name.toLowerCase(), p); } };
  [...FONT_DIRS, ...EXTRA_FONT_DIRS].forEach((d) => walk(d, 0));
}
// Équivalents macOS / Linux des polices Windows
const FONT_ALT = {
  'arial.ttf': ['Arial.ttf', 'LiberationSans-Regular.ttf', 'DejaVuSans.ttf'], 'arialbd.ttf': ['Arial Bold.ttf', 'LiberationSans-Bold.ttf', 'DejaVuSans-Bold.ttf'],
  'ariali.ttf': ['Arial Italic.ttf', 'LiberationSans-Italic.ttf'], 'arialbi.ttf': ['Arial Bold Italic.ttf', 'LiberationSans-BoldItalic.ttf'],
  'times.ttf': ['Times New Roman.ttf', 'LiberationSerif-Regular.ttf', 'DejaVuSerif.ttf'], 'timesbd.ttf': ['Times New Roman Bold.ttf', 'LiberationSerif-Bold.ttf'],
  'timesi.ttf': ['Times New Roman Italic.ttf', 'LiberationSerif-Italic.ttf'], 'timesbi.ttf': ['Times New Roman Bold Italic.ttf', 'LiberationSerif-BoldItalic.ttf'],
  'cour.ttf': ['Courier New.ttf', 'LiberationMono-Regular.ttf', 'DejaVuSansMono.ttf'], 'courbd.ttf': ['Courier New Bold.ttf', 'LiberationMono-Bold.ttf'],
  'georgia.ttf': ['Georgia.ttf'], 'georgiab.ttf': ['Georgia Bold.ttf'], 'verdana.ttf': ['Verdana.ttf', 'DejaVuSans.ttf'], 'verdanab.ttf': ['Verdana Bold.ttf'],
  'tahoma.ttf': ['Tahoma.ttf'], 'trebuc.ttf': ['Trebuchet MS.ttf'], 'comic.ttf': ['Comic Sans MS.ttf'], 'calibri.ttf': ['Carlito-Regular.ttf', 'LiberationSans-Regular.ttf'],
  'calibrib.ttf': ['Carlito-Bold.ttf'], 'segoeui.ttf': ['Arial Unicode.ttf', 'DejaVuSans.ttf', 'NotoSans-Regular.ttf'], 'seguisym.ttf': ['Apple Symbols.ttf', 'DejaVuSans.ttf', 'NotoSansSymbols-Regular.ttf'],
  'msyh.ttc': ['PingFang.ttc', 'NotoSansCJK-Regular.ttc', 'Arial Unicode.ttf'], 'ebrima.ttf': ['NotoSansNKo-Regular.ttf', 'NotoSans-Regular.ttf']
};
function findFontFile(name) {
  if (!fontIndex) buildFontIndex();
  for (const n of [name, ...(FONT_ALT[name.toLowerCase()] || [])]) { const p = fontIndex.get(n.toLowerCase()); if (p) return p; }
  return null;
}
ipcMain.handle('font-file', (_e, spec) => {
  if (fontFiles.has(spec)) return fontFiles.get(spec);
  const [name, idx] = String(spec).split('#');
  let data = null;
  if (/^[\w .-]+\.(ttf|otf|ttc)$/i.test(name)) {
    const f = findFontFile(name);
    if (f) { data = fs.readFileSync(f); if (/\.ttc$/i.test(f)) data = ttcExtract(data, +idx || 0); }
  }
  fontFiles.set(spec, data);
  return data;
});
ipcMain.handle('open-external', (_e, url) => {
  if (!(/^https:\/\//i.test(String(url)) || /^mailto:[^\s<>"']+$/i.test(String(url)))) return null; // pages https et e-mails seulement
  if (process.env.EDUPDF_SELFTEST) { (global.__edupdfExternal = global.__edupdfExternal || []).push(String(url)); return null; } // auto-test : aucun navigateur ouvert
  return shell.openExternal(String(url));
});
// Presse-papiers (texte seulement) : copier une demande d'IA, coller sa réponse — la page y a déjà droit, ce chemin est simplement fiable sans le focus
// (selon la version d'Electron, le presse-papiers répond tout de suite ou par une promesse : « await » couvre les deux)
ipcMain.handle('clipboard-read', async () => String((await require('electron').clipboard.readText()) || '').slice(0, 4 * 1048576));
ipcMain.handle('clipboard-write', async (_e, text) => { if (typeof text !== 'string' || text.length > 4 * 1048576) return false; await require('electron').clipboard.writeText(text); return true; });
ipcMain.handle('show-in-folder', (_e, p) => { if (typeof p === 'string' && path.isAbsolute(p) && fs.existsSync(p)) shell.showItemInFolder(p); });
ipcMain.handle('app-version', () => app.getVersion());

// ---------- IPC : scanner (Windows WIA) ----------
ipcMain.handle('scan', () => new Promise((resolve, reject) => {
  try { admin.guard('scan', 'Scanner'); } catch (e) { return reject(e); }
  if (process.platform !== 'win32') return reject(new Error('Le scan WIA nécessite Windows.'));
  const out = path.join(os.tmpdir(), `edupdf-scan-${Date.now()}.jpg`);
  const ps = `
$ErrorActionPreference = 'Stop'
$dlg = New-Object -ComObject WIA.CommonDialog
$img = $dlg.ShowAcquireImage(1, 1, 0, '{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}', $false, $true, $false)
if ($img -eq $null) { exit 3 }
if (Test-Path '${out}') { Remove-Item '${out}' }
$img.SaveFile('${out}')
`;
  execFile('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', ps],
    { windowsHide: false, timeout: 600000 }, (err, _so, se) => {
      if (fs.existsSync(out)) {
        const bytes = fs.readFileSync(out); fs.unlinkSync(out); return resolve(bytes);
      }
      if (err && err.code === 3) return resolve(null);
      reject(new Error((se || (err && err.message) || 'Aucun scanner détecté').toString().trim().slice(0, 400)));
    });
}));

// ---------- IPC : OCR (Tesseract, 100 % hors-ligne) ----------
let ocrWorker = null;
let ocrLangs = '';
function langDir(lang) {
  const base = path.dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`))
    .replace('app.asar', 'app.asar.unpacked');
  const sub = ['4.0.0_best_int', ...fs.readdirSync(base)].find((d) => fs.existsSync(path.join(base, d, `${lang}.traineddata.gz`)));
  return path.join(base, sub);
}
let langServer = null;
function serveFolder(dir) {
  if (langServer) return Promise.resolve(langServer);
  const http = require('http');
  const srv = http.createServer((req, res) => {
    const f = path.join(dir, path.basename(decodeURIComponent(req.url.split('?')[0])));
    if (!f.startsWith(dir) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => {
    langServer = `http://127.0.0.1:${srv.address().port}`;
    resolve(langServer);
  }));
}
async function getWorker(langs) {
  if (ocrWorker && ocrLangs === langs) return ocrWorker;
  if (ocrWorker) await ocrWorker.terminate();
  const { createWorker } = require('tesseract.js');
  // Toutes les langues doivent partager le même dossier : on copie dans un cache local
  const cache = path.join(app.getPath('userData'), 'tessdata');
  fs.mkdirSync(cache, { recursive: true });
  for (const l of langs.split('+')) {
    const dst = path.join(cache, `${l}.traineddata.gz`);
    if (!fs.existsSync(dst)) fs.copyFileSync(path.join(langDir(l), `${l}.traineddata.gz`), dst);
  }
  // Sous Electron, Tesseract charge les langues par URL : on les sert en local (127.0.0.1, aucun accès Internet)
  const langPath = await serveFolder(cache);
  ocrWorker = await createWorker(langs.split('+'), 1, {
    langPath, cacheMethod: 'none', gzip: true,
    errorHandler: (e) => console.error('OCR', e)
  });
  ocrLangs = langs;
  return ocrWorker;
}

ipcMain.handle('ocr', async (_e, { dataUrl, langs }) => {
  license.requirePremium('OCR (texte modifiable)');
  admin.guard('ocr', 'OCR');
  const worker = await getWorker(langs || 'fra+eng');
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  const { data } = await worker.recognize(buf, {}, { text: true, blocks: true });
  const words = [];
  const lines = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    lines.push({ text: l.text.trim(), bbox: l.bbox });
    for (const w of l.words || []) if (w.text.trim()) words.push({ text: w.text, bbox: w.bbox, conf: w.confidence });
  }
  return { text: data.text, words, lines };
});

// ---------- IPC : export Word (.docx) ----------
// ---------- Mise en page identique : Word (et formats LibreOffice dérivés) et PowerPoint
const LAYOUT = { ascent: 0.93, line: 1.22 }; // position de la ligne de base dans le cadre, hauteur de ligne (en taille de police)
// Format d'une image d'après ses premiers octets : la bibliothèque Word (docx 9) l'exige pour chaque image insérée
function imageType(bytes) {
  const b = Buffer.from(bytes);
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif';
  if (b[0] === 0x42 && b[1] === 0x4d) return 'bmp';
  return 'png';
}
function layoutDocx(pages) {
  const { Document, Paragraph, TextRun, ImageRun, HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom, TextWrappingType, LineRuleType, SectionType, HeightRule } = require('docx');
  const tw = (pt) => Math.max(0, Math.round(pt * 20)); const px = (pt) => Math.round(pt * 96 / 72);
  const safe = (s) => String(s || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const sections = pages.slice(0, 2000).map((p) => ({
    properties: { type: SectionType.NEXT_PAGE, page: { size: { width: tw(p.w), height: tw(p.h) }, margin: { top: 0, right: 0, bottom: 0, left: 0, header: 0, footer: 0, gutter: 0 } } },
    children: [
      new Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [new ImageRun({ type: imageType(p.bg), data: Buffer.from(p.bg), transformation: { width: px(p.w), height: px(p.h) },
        floating: { horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 }, verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 }, behindDocument: true, allowOverlap: true, lockAnchor: true, wrap: { type: TextWrappingType.NONE } } })] }),
      ...(p.lines || []).slice(0, 5000).map((l) => new Paragraph({
        frame: { type: 'absolute', position: { x: tw(l.x), y: tw(l.yb - LAYOUT.ascent * l.size) }, width: tw(l.w * 1.12 + 1.5 * l.size), height: tw(l.size * LAYOUT.line), rule: HeightRule.EXACT, anchor: { horizontal: 'page', vertical: 'page' } },
        spacing: { before: 0, after: 0, line: tw(l.size * LAYOUT.line), lineRule: LineRuleType.EXACT },
        children: (l.runs || []).map((r) => new TextRun({ text: safe(r.text), font: r.font || 'Arial', size: Math.max(2, Math.round(r.size * 2)), bold: !!r.bold, italics: !!r.italic, color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color.slice(1) : '000000' }))
      }))
    ]
  }));
  return new Document({ creator: 'SknEDU-studio', sections });
}
ipcMain.handle('export-docx-layout', async (_e, { pages, defaultName, format = 'docx' }) => {
  license.requirePremium('Conversion PDF → Word'); admin.guard('convert', 'Convertir en ' + format);
  const { Packer } = require('docx'); const buf = await Packer.toBuffer(layoutDocx(pages));
  if (format === 'docx') return saveAs(buf, defaultName, 'docx');
  const t = OFFICE_TARGETS[format]; if (!t) throw new Error('Format inconnu : ' + format);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupdf-x-')); const src = path.join(dir, 'document.docx'); fs.writeFileSync(src, buf);
  try { return saveAs(await convertWithOffice(src, t.f), defaultName, format); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
ipcMain.handle('export-pptx-layout', async (_e, { pages, defaultName, format = 'pptx' }) => {
  license.requirePremium('Conversion PDF → PowerPoint'); admin.guard('convert', 'Convertir en ' + format);
  const PptxGenJS = require('pptxgenjs'); const pptx = new PptxGenJS();
  const W = pages[0].w / 72, H = pages[0].h / 72; pptx.defineLayout({ name: 'EDUPDF', width: W, height: H }); pptx.layout = 'EDUPDF';
  for (const p of pages.slice(0, 2000)) {
    const sl = pptx.addSlide(); const k = Math.min(W / (p.w / 72), H / (p.h / 72)); const ox = (W - p.w / 72 * k) / 2, oy = (H - p.h / 72 * k) / 2; const inch = (pt) => pt / 72 * k;
    sl.addImage({ data: 'image/jpeg;base64,' + Buffer.from(p.bg).toString('base64'), x: ox, y: oy, w: p.w / 72 * k, h: p.h / 72 * k });
    for (const l of (p.lines || []).slice(0, 3000)) {
      sl.addText((l.runs || []).map((r) => ({ text: String(r.text || ''), options: { fontFace: r.font || 'Arial', fontSize: Math.max(1, Math.round(r.size * k * 2) / 2), bold: !!r.bold, italic: !!r.italic, color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color.slice(1) : '000000' } })),
        { x: ox + inch(l.x), y: oy + inch(l.yb - LAYOUT.ascent * l.size), w: inch(l.w * 1.12 + 1.5 * l.size), h: inch(l.size * LAYOUT.line), margin: 0, valign: 'top', fit: 'none', wrap: false, paraSpaceBefore: 0, paraSpaceAfter: 0 });
    }
  }
  const buf = await pptx.write({ outputType: 'nodebuffer' });
  if (format === 'pptx') return saveAs(buf, defaultName, 'pptx');
  const t = OFFICE_TARGETS[format]; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edupdf-x-')); const src = path.join(dir, 'document.pptx'); fs.writeFileSync(src, buf);
  try { return saveAs(await convertWithOffice(src, t.f), defaultName, format); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
ipcMain.handle('export-docx', async (_e, { pages, defaultName }) => {
  license.requirePremium('Conversion PDF → Word');
  admin.guard('convert', 'Convertir en Word');
  const { Document, Packer, Paragraph, TextRun, PageBreak, ImageRun } = require('docx');
  const children = [];
  pages.forEach((paras, i) => {
    paras.forEach((t) => {
      if (t.image) {
        const k = Math.min(1, 600 / t.w);
        children.push(new Paragraph({ children: [new ImageRun({ type: imageType(t.image), data: Buffer.from(t.image), transformation: { width: Math.round(t.w * k), height: Math.round(t.h * k) } })] }));
      } else {
        children.push(new Paragraph({ children: [new TextRun({ text: t.text, size: Math.round((t.size || 11) * 2), bold: !!t.bold, italics: !!t.italic, font: t.font || undefined, color: t.color ? t.color.replace('#', '') : undefined })] }));
      }
    });
    if (i < pages.length - 1) children.push(new Paragraph({ children: [new PageBreak()] }));
  });
  const doc = new Document({ sections: [{ children }] });
  const buf = await Packer.toBuffer(doc);
  const r = process.env.EDUPDF_SELFTEST ? { filePath: path.join(process.env.EDUPDF_SELFTEST, path.basename(defaultName)) }
    : await dialog.showSaveDialog(win, { defaultPath: defaultName, filters: [{ name: 'Word', extensions: ['docx'] }] });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, buf); allow(r.filePath);
  admin.logEvent('export', { file: path.basename(r.filePath) });
  return r.filePath;
});

// ---------- Mises à jour automatiques ----------
// ---------- Contrôle intelligent des applications (Windows 11) ----------
// En mode « appliqué », Windows bloque tout installateur non signé : la mise à jour ne doit alors jamais fermer
// l'application pour lancer un installateur qui ne démarrera pas.
function smartAppControlEnforced() {
  if (process.platform !== 'win32') return false;
  try {
    const out = require('child_process').execFileSync('reg.exe', ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\CI\\Policy', '/v', 'VerifiedAndReputablePolicyState'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    return /VerifiedAndReputablePolicyState\s+REG_DWORD\s+0x1\b/i.test(out);
  } catch { return false; }
}
function authenticodeStatus(file) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32' || !file) return resolve('Unknown');
    const ps = `(Get-AuthenticodeSignature -LiteralPath '${String(file).replace(/'/g, "''")}').Status`;
    require('child_process').execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 30000, env: (({ PSModulePath, ...e }) => e)(process.env) }, (err, out) => resolve(err ? 'Unknown' : String(out).trim()));
  });
}
ipcMain.handle('smart-app-control', () => smartAppControlEnforced());

function setupAutoUpdate() {
  if (!app.isPackaged) return;
  if (process.windowsStore) { // version Microsoft Store : mises à jour signées et installées par le Store
    ipcMain.handle('check-update', () => { if (win) win.webContents.send('update-status', { status: 'store' }); });
    return;
  }
  let autoUpdater;
  try { ({ autoUpdater } = require('electron-updater')); } catch { return; }
  // Journal des mises à jour (diagnostic) : %APPDATA%\SknEDU-studio\logs\mises-a-jour.log, limité à 1 Mo
  const logFile = path.join(app.getPath('userData'), 'logs', 'mises-a-jour.log');
  const write = (lvl) => (m) => { try { fs.mkdirSync(path.dirname(logFile), { recursive: true }); const fd = fs.openSync(logFile, 'a'); let full = false; try { fs.writeSync(fd, `[${new Date().toISOString()}] ${lvl} ${m}\n`); full = fs.fstatSync(fd).size > 1048576; } finally { fs.closeSync(fd); } if (full) fs.renameSync(logFile, logFile + '.1'); } catch { /* */ } };
  autoUpdater.logger = { info: write('INFO'), warn: write('WARN'), error: write('ERREUR'), debug: () => {} };
  autoUpdater.allowDowngrade = false;
  autoUpdater.disableWebInstaller = true;
  const sac = smartAppControlEnforced(); const portable = codeupdate.isPortable();
  // Contrôle intelligent actif ou version sans installation : mise à jour du contenu signée, sans installateur
  const contentFirst = process.platform === 'win32' && (sac || portable);
  autoUpdater.autoDownload = process.platform !== 'darwin' && !contentFirst; // macOS : l'installation automatique exige une signature Apple
  autoUpdater.autoInstallOnAppQuit = !sac && !portable; // installateur : autorisé seulement après vérification de sa signature
  let installable = !sac && !portable; let staged = null;
  const send = (status, info) => win && win.webContents.send('update-status', { status, info });
  autoUpdater.on('checking-for-update', () => send('checking'));
  autoUpdater.on('update-available', async (i) => {
    send('available', i.version);
    if (!contentFirst) return;
    if (staged && staged.version === i.version) return send(staged.elevate ? 'ready-admin' : 'ready', i.version); // déjà prête
    try {
      const r = await codeupdate.prepare(i.version, (p) => send('progress', p));
      if (r.ready) { staged = r; zt.audit('mise_a_jour_prete', { version: i.version, administrateur: !!r.elevate }); write('INFO')(`Contenu ${i.version} téléchargé et vérifié (signature et empreintes)${r.elevate ? ' : installation pour tous les utilisateurs, autorisation administrateur à la mise en place' : ' : mise en place à la fermeture'}`); return send(r.elevate ? 'ready-admin' : 'ready', i.version); }
      write('INFO')(`Mise à jour du contenu impossible (${r.reason})`);
    } catch (e) { write('ERREUR')('Mise à jour du contenu : ' + e.message); }
    if (portable) return send('manual', i.version); // version sans installation : nouvelle archive à télécharger
    autoUpdater.downloadUpdate().catch(() => send('offline')); // installateur : sa signature est vérifiée à l'arrivée
  });
  // fermeture normale : le contenu préparé est mis en place juste après (sans redémarrage)
  app.on('will-quit', () => { if (staged && !staged.elevate) { codeupdate.apply(staged, false); staged = null; } });
  autoUpdater.on('update-not-available', () => send('none'));
  autoUpdater.on('download-progress', (p) => send('progress', Math.round(p.percent)));
  autoUpdater.on('update-downloaded', async (i) => {
    if (!sac) return send('ready', i.version);
    const st = await authenticodeStatus(i.downloadedFile);
    write('INFO')(`Contrôle intelligent des applications actif ; signature de l'installateur ${i.version} : ${st}`);
    installable = st === 'Valid'; autoUpdater.autoInstallOnAppQuit = installable;
    send(installable ? 'ready' : 'blocked', i.version);
  });
  autoUpdater.on('error', () => send('offline'));
  const check = () => { if (readSettings().autoUpdate === false) return Promise.resolve(); return autoUpdater.checkForUpdates().catch(() => send('offline')); }; // désactivable dans Préférences
  setTimeout(check, 5000);
  setInterval(check, 4 * 60 * 60 * 1000); // toutes les 4 h
  ipcMain.handle('check-update', () => autoUpdater.checkForUpdates().catch(() => send('offline'))); // vérification demandée par l'utilisateur
  ipcMain.handle('install-update', () => {
    if (staged) { zt.audit('mise_a_jour_installation', { version: staged.version }); codeupdate.apply(staged, true); staged = null; setImmediate(() => app.quit()); return true; } // redémarrage, retour arrière si besoin
    if (!installable) return false; autoUpdater.quitAndInstall(); return true;
  });
}
ipcMain.handle('is-packaged', () => app.isPackaged);
// Version sans installation : raccourcis Bureau et menu Démarrer créés à la demande (aucun installateur nécessaire)
ipcMain.handle('portable-info', () => ({ portable: codeupdate.isPortable(), asked: !!readSettings().shortcutsAsked }));
ipcMain.handle('create-shortcuts', (_e, yes) => {
  const s = readSettings(); s.shortcutsAsked = true; writeSettings(s);
  if (!yes || !codeupdate.isPortable()) return false;
  const opt = { target: process.execPath, icon: path.join(process.resourcesPath, 'icon.ico'), iconIndex: 0, appUserModelId: 'com.edupdf.studio', description: 'SknEDU-studio' };
  const lnks = [path.join(app.getPath('desktop'), 'SknEDU-studio.lnk'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'SknEDU-studio.lnk')];
  return lnks.map((l) => { try { fs.mkdirSync(path.dirname(l), { recursive: true }); return shell.writeShortcutLink(l, 'create', opt); } catch { return false; } }).every(Boolean);
});
