'use strict';
const { app, BrowserWindow, Menu, ipcMain, dialog, shell, nativeTheme } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const i18n = require('../shared/i18n');
const guide = require('../shared/guide');
const KEYS = require('../shared/keybindings');
const ops = require('./fileops');
const report = require('./report');
const flags = require('./flags');
const report2 = require('./report2');
const { sortZip } = require('./sorter');
const { writeExcel } = require('./excel');

const tr = i18n.tr;

/** Bundled ffmpeg (ffmpeg-static); inside the packaged app it lives in app.asar.unpacked. */
function ffmpegPath() {
  try {
    const p = require('ffmpeg-static');
    if (!p) return null;
    const real = p.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
    return fs.existsSync(real) ? real : null;
  } catch (_) { return null; }
}
const isMac = process.platform === 'darwin';

// ---------------------------------------------------------------- logging
const logDir = path.join(os.homedir(), '.video_sorter_logs');
fs.mkdirSync(logDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const logFile = path.join(logDir, `false_alarm_analyzer_${stamp}.log`);
function log(msg) {
  const t = new Date().toTimeString().slice(0, 8);
  try { fs.appendFileSync(logFile, `[${t}] ${msg}\n`); } catch (_) { /* ignore */ }
}
log(`=== FALSE ALARM ANALYZER ${app.getVersion()} - SESSION STARTED ===`);
log(`${process.platform} ${os.release()} · Electron ${process.versions.electron}`);
process.on('uncaughtException', e => log(`[CRASH] ${e.stack || e}`));

// ---------------------------------------------------------------- settings
const settingsFile = path.join(app.getPath('userData'), 'settings.json');
let settings = {};
try { settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8')); } catch (_) { settings = {}; }
const APPEARANCES = ['system', 'light', 'dark'];
/** Light / dark mode: "system" follows the OS; also applies to native menus and dialogs. */
function applyAppearance() {
  nativeTheme.themeSource = APPEARANCES.includes(settings.appearance) ? settings.appearance : 'system';
}
applyAppearance();
function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
    fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2));
  } catch (e) { log(`[ERROR] settings: ${e.message}`); }
}
if (!settings.language) {
  const loc = app.getLocale().slice(0, 2);
  settings.language = ['de', 'fr'].includes(loc) ? loc : 'en';
}
i18n.setLanguage(settings.language);

// ---------------------------------------------------------------- window
let win = null;
const menuState = { showLog: false, recording: false };

function send(channel, ...args) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
}
const action = name => () => send('menu', name);

function buildMenu() {
  const t = guide.terms(settings.language, process.platform);
  const kb = KEYS.resolve(settings.keybindings, process.platform);
  // While a shortcut is being recorded in the settings, menu accelerators must not fire.
  const acc = id => (menuState.recording || !kb[id] ? undefined : kb[id]);
  const hint = id => (kb[id] ? `  (${KEYS.format(kb[id], process.platform, settings.language)})` : '');
  const template = [];
  if (isMac) {
    template.push({
      label: app.name,
      submenu: [
        { role: 'about', label: tr('About False alarm analyzer') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: tr('Quit') + ' False alarm analyzer' },
      ],
    });
  }
  template.push({
    label: t.FILE,
    submenu: [
      { label: tr('Analyze ZIP File…'), accelerator: acc('analyze'), click: action('analyze') },
      { label: tr('Report (Excel)…'), accelerator: acc('report'), click: action('report') },
      { type: 'separator' },
      { label: tr('Settings…'), accelerator: acc('settings'), click: action('settings') },
      ...(isMac ? [] : [{ type: 'separator' }, { role: 'quit', label: tr('Quit') }]),
    ],
  });
  template.push({
    label: t.EDIT,
    submenu: [
      { label: tr('Undo'), accelerator: acc('undo'), click: action('undo') },
      { type: 'separator' },
      { role: 'cut', label: tr('Cut') },
      { role: 'copy', label: tr('Copy') },
      { role: 'paste', label: tr('Paste') },
      { role: 'selectAll', label: tr('Select All') },
    ],
  });
  template.push({
    label: tr('Validation'),
    submenu: [
      { label: tr('Mark as True Alarm') + hint('rateTrue'), click: action('rateTrue') },
      { label: tr('Mark as False Alarm') + hint('rateFalse'), click: action('rateFalse') },
      { label: tr('Skip / next unrated video') + hint('skip'), click: action('skip') },
      { type: 'separator' },
      { label: tr('Bad weather') + hint('badWeather'), click: action('badWeather') },
    ],
  });
  template.push({
    label: t.VIEW,
    submenu: [
      {
        label: tr('Language'),
        submenu: i18n.LANGUAGES.map(l => ({
          label: l.name, type: 'radio', checked: settings.language === l.code, click: () => send('menu', `language:${l.code}`),
        })),
      },
      {
        label: tr('Appearance'),
        submenu: [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([id, label]) => ({
          label: tr(label), type: 'radio', checked: (settings.appearance || 'system') === id, click: () => send('menu', `appearance:${id}`),
        })),
      },
      { label: tr('Show Log'), type: 'checkbox', checked: menuState.showLog, accelerator: acc('toggleLog'), click: action('toggleLog') },
      { type: 'separator' },
      { role: 'resetZoom', label: tr('Actual Size') },
      { role: 'zoomIn', label: tr('Zoom In') },
      { role: 'zoomOut', label: tr('Zoom Out') },
      { type: 'separator' },
      { role: 'togglefullscreen', label: tr('Toggle Full Screen') },
      { role: 'toggleDevTools', label: tr('Developer Tools'), accelerator: isMac ? 'Alt+Command+I' : 'Ctrl+Shift+I' },
    ],
  });
  if (isMac) template.push({ role: 'windowMenu', label: tr('Window') });
  template.push({
    role: 'help',
    label: t.HELP,
    submenu: [
      { label: tr('False alarm analyzer Guide'), accelerator: acc('guide'), click: action('guide') },
      { type: 'separator' },
      { label: tr('Open Debug Logs'), click: () => openLogs() },
      ...(isMac ? [] : [{ type: 'separator' }, { label: tr('About False alarm analyzer'), click: showAbout }]),
    ],
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function showAbout() {
  dialog.showMessageBox(win, {
    type: 'info', title: 'False alarm analyzer',
    message: 'False alarm analyzer', detail: tr('Version %@', app.getVersion()),
  });
}

function openLogs() {
  log('[ACTION] openLogs');
  shell.showItemInFolder(logFile);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1060, minHeight: 680,
    title: 'False alarm analyzer',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#16181d' : '#f2f4f8',
    icon: path.join(__dirname, '..', '..', 'build', 'icon.png'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  win.once('ready-to-show', () => { if (!process.env.FAA_SCREENSHOT) win.show(); });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('render-process-gone', (_e, d) => log(`[CRASH] renderer ${d.reason}`));
  win.webContents.on('console-message', e => { if (e.level === 'error' || e.level === 'warning') log(`[RENDERER] ${e.message}`); });

  // Test hook: FAA_SCREENSHOT=out.png renders the window offscreen and exits.
  if (process.env.FAA_SCREENSHOT) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      if (process.env.FAA_SCRIPT) await win.webContents.executeJavaScript(process.env.FAA_SCRIPT).catch(e => log(String(e)));
      setTimeout(async () => {
        // optional: FAA_SHOT_SELECTOR ("a|b" = union) crops to elements, FAA_SHOT_WIDTH scales, *.jpg is saved as JPEG (guide screenshots)
        let rect;
        if (process.env.FAA_SHOT_SELECTOR) {
          rect = await win.webContents.executeJavaScript(`(() => { const rs = ${JSON.stringify(process.env.FAA_SHOT_SELECTOR)}.split('|')
              .map(q => document.querySelector(q)).filter(Boolean).map(e => e.getBoundingClientRect());
            if (!rs.length) return null; const p = ${Number(process.env.FAA_SHOT_PAD || 0)};
            const x1 = Math.min(...rs.map(r => r.left)) - p, y1 = Math.min(...rs.map(r => r.top)) - p;
            const x2 = Math.max(...rs.map(r => r.right)) + p, y2 = Math.max(...rs.map(r => r.bottom)) + p;
            return { x: Math.max(0, Math.round(x1)), y: Math.max(0, Math.round(y1)), width: Math.round(x2 - Math.max(0, x1)), height: Math.round(y2 - Math.max(0, y1)) }; })()`);
        }
        let img = await win.webContents.capturePage(rect || undefined);
        if (process.env.FAA_SHOT_WIDTH) img = img.resize({ width: Number(process.env.FAA_SHOT_WIDTH), quality: 'best' });
        fs.writeFileSync(process.env.FAA_SCREENSHOT, /\.jpe?g$/i.test(process.env.FAA_SCREENSHOT) ? img.toJPEG(82) : img.toPNG());
        app.exit(0);
      }, Number(process.env.FAA_DELAY || 1500));
    }, 800));
  }
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => app.quit());

// ---------------------------------------------------------------- IPC
const handle = (ch, fn) => ipcMain.handle(ch, async (_e, ...a) => {
  try { return await fn(...a); } catch (e) { log(`[ERROR] ${ch}: ${e.stack || e}`); throw e; }
});

/** Full name of the logged-in user (macOS: account name, otherwise the login name) – default author of PDF reports. */
function userFullName() {
  try {
    if (process.platform === 'darwin') return require('child_process').execFileSync('id', ['-F'], { encoding: 'utf8', timeout: 2000 }).trim();
  } catch (_) { /* fall through */ }
  return '';
}
handle('app:info', () => ({
  platform: process.platform, version: app.getVersion(), logFile, logDir,
  downloads: app.getPath('downloads'), home: os.homedir(), sep: path.sep, userFullName: userFullName(),
}));
handle('settings:get', () => settings);
handle('settings:set', (key, value) => {
  settings[key] = value;
  saveSettings();
  if (key === 'language') { i18n.setLanguage(value); buildMenu(); log(`[LANG] ${value}`); }
  if (key === 'appearance') { applyAppearance(); buildMenu(); log(`[APPEARANCE] ${value}`); }
  if (key === 'keybindings') { buildMenu(); log(`[KEYS] ${JSON.stringify(value)}`); }
  return true;
});
handle('menu:state', state => { Object.assign(menuState, state); buildMenu(); return true; });
handle('log', msg => { log(msg); return true; });
handle('logs:open', () => openLogs());

handle('dialog:openZip', async defaultPath => {
  const r = await dialog.showOpenDialog(win, {
    title: tr('Choose the event report ZIP file'), defaultPath: defaultPath || app.getPath('downloads'),
    properties: ['openFile'], filters: [{ name: 'ZIP', extensions: ['zip'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  return { path: p, size: fs.statSync(p).size };
});
handle('dialog:openFolder', async (title, defaultPath) => {
  const r = await dialog.showOpenDialog(win, {
    title, defaultPath: defaultPath || app.getPath('downloads'), properties: ['openDirectory', 'createDirectory'],
  });
  return r.canceled ? null : r.filePaths[0] || null;
});
handle('ui:alert', o => dialog.showMessageBox(win, { type: o.type || 'info', title: o.title, message: o.title, detail: o.message, buttons: ['OK'] }));
handle('ui:contextMenu', items => new Promise(resolve => {
  let chosen = null;
  const build = list => list.map(it => (it.type === 'separator' ? { type: 'separator' } : {
    label: it.label, type: it.type || 'normal', checked: !!it.checked, enabled: it.enabled !== false,
    submenu: it.submenu ? build(it.submenu) : undefined,
    click: it.submenu ? undefined : () => { chosen = it.id; },
  }));
  Menu.buildFromTemplate(build(items)).popup({ window: win, callback: () => setTimeout(() => resolve(chosen), 0) });
}));

handle('fs:list', (dir, sort) => {
  const list = ops.listDir(dir, sort);
  const video = list.find(e => !e.isDir);
  const root = video && flags.rootOf(video.path);
  if (root) {
    const bad = flags.badWeatherSet(root);
    const comments = flags.commentsOf(root);
    for (const e of list) {
      if (e.isDir) continue;
      if (bad.has(e.name)) e.badWeather = true;
      if (comments[e.name]) e.comment = comments[e.name];
    }
  }
  return list;
});
handle('fs:isDir', p => ops.isDir(p));
handle('fs:exists', p => ops.exists(p));
handle('fs:parent', p => path.dirname(p));
handle('fs:categoryFor', p => ops.categoryFor(p));
handle('fs:hasClassFolders', p => ops.hasClassFolders(p));
handle('fs:createClassFolders', p => ops.createClassFolders(p));
handle('fs:transfer', (paths, dir) => {
  const r = ops.transferAll(paths, dir);
  r.moves.forEach(m => log(`[${m.copied ? 'COPY' : 'MOVE'}] ${m.from} -> ${m.to}`));
  r.errors.forEach(e => log(`[ERROR] transfer ${e.path}: ${e.message}`));
  flags.followMoves(r.moves);
  return r;
});
handle('fs:classify', (paths, asTrue) => {
  const r = ops.classify(paths, asTrue);
  r.moves.forEach(m => log(`[CLASSIFY] ${path.basename(m.from)} -> ${asTrue ? 'true' : 'false'} alarm`));
  r.errors.forEach(e => log(`[ERROR] classify ${e.path}: ${e.message}`));
  flags.followMoves(r.moves);
  return r;
});
handle('fs:undo', moves => {
  const r = ops.undo(moves);
  const restored = new Set(r.restored);
  flags.followMoves(moves.filter(m => restored.has(m.from)).map(m => ({ from: m.to, to: m.from, copied: false })));
  log(`[UNDO] ${r.restored.length} files`);
  return r;
});
handle('flags:badWeather', p => ({ available: !!flags.rootOf(p), value: flags.isBadWeather(p) }));
handle('flags:comment', p => flags.getComment(p));
handle('flags:setComment', (p, c) => {
  const ok = flags.setComment(p, c);
  log(`[COMMENT] ${path.basename(p)}: cause="${(c && c.cause) || ''}" action="${(c && c.action) || ''}"`);
  return ok;
});
handle('flags:setBadWeather', (paths, value) => {
  const n = flags.setBadWeather(paths, value);
  log(`[WEATHER] ${value ? 'set' : 'cleared'} ${n}: ${paths.map(p => path.basename(p)).join(', ')}`);
  return n;
});
handle('fs:unrated', (root, sort) => ops.unratedVideos(root, sort));
handle('fs:ratingCounts', root => ops.ratingCounts(root));
handle('fs:guessFolder', (root, last) => ops.guessFolder(root, last));
handle('fs:pathFor', (base, ...parts) => path.join(base, ...parts));
handle('shell:showItems', paths => { if (paths[0]) shell.showItemInFolder(paths[0]); });
handle('shell:openPath', p => shell.openPath(p));

handle('sort:start', async (zip, outputBase, format) => {
  const output = path.join(outputBase || path.dirname(zip), 'sorted_videos');
  const ffmpeg = ffmpegPath();
  log(`[PROCESS] format=${format} zip=${zip} output=${output} ffmpeg=${ffmpeg || 'none'}`);
  const summary = await sortZip({
    zip, output, tr, format, ffmpeg,
    log: m => { log(`[UI] ${m}`); send('sort:log', m); },
    progress: (value, key, ...args) => send('sort:progress', { value, key, args }),
    trash: p => shell.trashItem(p),
  });
  return { output, summary };
});

handle('report:load', dir => report.loadReport(dir));
handle('report:saveSettings', (dir, s) => report.saveSettings(dir, s));

async function savePath(title, ext, defaultDir) {
  const d = new Date();
  const name = `False-Alarm-Report_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.${ext}`;
  if (process.env.FAA_EXPORT_DIR) return path.join(process.env.FAA_EXPORT_DIR, name); // test hook
  const r = await dialog.showSaveDialog(win, {
    title, defaultPath: path.join(defaultDir || app.getPath('documents'), name),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  return r.canceled ? null : r.filePath;
}
handle('export:excel', async (model, defaultDir) => {
  const file = await savePath(tr('Save report as Excel'), 'xlsx', defaultDir);
  if (!file) return null;
  await writeExcel(model, file);
  log(`[EXPORT] ${file}`);
  if (!process.env.FAA_EXPORT_DIR) shell.openPath(file);
  return file;
});
const escHtml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Renders the report HTML to a PDF buffer incl. header / footer of the selected letterhead on every page. */
async function renderPDF(html) {
  const tmp = path.join(app.getPath('temp'), `faa-report-${Date.now()}.html`);
  let lh = { logo: 'flir-logo.png', header: 'FLIR Intelligent Transportation Systems', footer: 'Teledyne Confidential; Commercially Sensitive Business Data', accent: '#40E09C' };
  const m = html.match(/<!--FAA-LETTERHEAD (\{.*?\})-->/);
  if (m) { try { lh = Object.assign(lh, JSON.parse(m[1])); } catch (_) { /* keep default */ } }
  const accent = /^#[0-9a-fA-F]{6}$/.test(lh.accent) ? lh.accent : '#40E09C';
  const logo = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'assets', path.basename(lh.logo))).toString('base64');
  fs.writeFileSync(tmp, html.replace('__LOGO__', `data:image/png;base64,${logo}`));
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await pw.loadFile(tmp);
    // Chromium renders the header / footer templates without page CSS, so all sizes are given explicitly in px.
    const base = 'font-family: Aptos, -apple-system, Segoe UI, Arial, sans-serif; color: #545860; width: 100%; box-sizing: border-box; -webkit-print-color-adjust: exact;';
    return await pw.webContents.printToPDF({
      printBackground: true, pageSize: 'A4', displayHeaderFooter: true,
      margins: { top: 0.75, bottom: 0.75, left: 1, right: 1 },
      headerTemplate: `<div style="${base} font-size: 10.5px; font-weight: 700; text-align: right; padding: 26px 96px 0;">${escHtml(lh.header)}</div>`,
      footerTemplate: `<div style="${base} font-size: 10px; padding: 0 96px 26px;"><div style="border-top: 1px solid ${accent}; padding-top: 5px; display: flex; justify-content: space-between;">
        <span>${escHtml(lh.footer)}</span><span>${tr('Page')} <span class="pageNumber"></span></span></div></div>`,
    });
  } finally {
    pw.destroy();
    fs.rmSync(tmp, { force: true });
  }
}

handle('export:pdf', async (html, defaultDir) => {
  const file = await savePath(tr('Save report as PDF'), 'pdf', defaultDir);
  if (!file) return null;
  fs.writeFileSync(file, await renderPDF(html));
  log(`[EXPORT] ${file}`);
  if (!process.env.FAA_EXPORT_DIR) shell.openPath(file);
  return file;
});

// ---------------------------------------------------------------- Project Report (extended PDF report)
const projects = () => report2.projectStore(app.getPath('userData'));
handle('report2:load', (dir, project) => ({ folder: report2.loadFolder(dir), project: projects().get(project) }));
handle('report2:save', (dir, data) => report2.saveFolder(dir, data));
handle('report2:project', name => projects().get(name));
handle('report2:commit', (name, revision, snapshot) => projects().commit(name, revision, snapshot));
handle('report2:removeHistory', (name, period) => projects().removeHistory(name, period));
handle('export:pdf2', async (html, defaultDir) => {
  const file = await savePath(tr('Save report as PDF'), 'pdf', defaultDir);
  if (!file) return null;
  fs.writeFileSync(file, await report2.renderWithToc(html, renderPDF));
  log(`[EXPORT2] ${file}`);
  if (!process.env.FAA_EXPORT_DIR) shell.openPath(file);
  return file;
});
handle('preview:pdf2', async html => openPreview(await report2.renderWithToc(html, renderPDF)));

/** Still image of the video player area (the player renders local files, so the canvas API cannot read them). */
handle('snapshot:save', async (video, rect) => {
  const root = flags.rootOf(video);
  if (!root) return null;
  const img = await win.webContents.capturePage({
    x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height),
  });
  const dir = path.join(root, '.report_images');
  fs.mkdirSync(dir, { recursive: true });
  const name = `${path.basename(video)}.jpg`;
  fs.writeFileSync(path.join(dir, name), img.toJPEG(85));
  log(`[SNAPSHOT] ${name}`);
  return name;
});
handle('snapshot:path', (root, name) => path.join(root, '.report_images', name));

/** PDF preview in an app window (Chromium PDF viewer: zoom, pages, print, download). */
let previewWin = null;
handle('preview:pdf', async html => openPreview(await renderPDF(html)));
handle('preview:html', (html, title) => {
  const file = path.join(app.getPath('temp'), 'False-Alarm-Report-Preview.html');
  fs.writeFileSync(file, html);
  return showPreview(file, title);
});
function openPreview(pdf) {
  const file = path.join(app.getPath('temp'), 'False-Alarm-Report-Preview.pdf');
  fs.writeFileSync(file, pdf);
  return showPreview(file, tr('PDF Preview'));
}
/** Preview window: PDF (Chromium PDF viewer) or HTML (Excel preview). */
async function showPreview(file, title) {
  if (!previewWin || previewWin.isDestroyed()) {
    previewWin = new BrowserWindow({
      width: 900, height: 1000, parent: win, title: tr('PDF Preview'),
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#16181d' : '#f2f4f8',
      webPreferences: { plugins: true, sandbox: true, contextIsolation: true },
    });
    previewWin.on('page-title-updated', e => e.preventDefault());
    previewWin.on('closed', () => { previewWin = null; });
  }
  await previewWin.loadFile(file);
  previewWin.setTitle(title);
  previewWin.show();
  previewWin.focus();
  log(`[PREVIEW] ${path.extname(file)}`);
  return true;
}

