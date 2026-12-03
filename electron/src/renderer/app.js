'use strict';
/* Entry point: startup, keyboard handling, menu events. */

function renderAll() {
  renderHeader();
  renderExplorer();
  renderClassify();
  renderPlayerHead();
  renderPlayerControls();
  if (S.sheet) renderSheet();
}

/** In-window actions (menu actions are triggered by the menu accelerators). */
const KEY_ACTIONS = {
  rateTrue: () => rateCurrent(true),
  rateFalse: () => rateCurrent(false),
  skip: () => skipCurrent(),
  badWeather: () => toggleBadWeather(),
  playPause: () => togglePlay(),
  back5: () => jump(-5),
  fwd5: () => jump(5),
  frameBack: () => stepFrame(-1),
  frameFwd: () => stepFrame(1),
  prev: () => moveSelection(-1),
  next: () => moveSelection(1),
  collapse: () => expandOrCollapse(false),
  expand: () => expandOrCollapse(true),
};

function onKey(e) {
  if (handleRecordingKey(e)) return;
  if (S.sheet) {
    if (e.key === 'Escape') {
      const pop = $('rpPopover');
      if ($('r2Overlay')) closeReport2();
      else if (pop && !pop.hidden) pop.hidden = true; else closeSheet();
    }
    return;
  }
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
  const acc = KEYS.fromEvent(e, INFO.platform);
  if (!acc) return;
  const id = Object.keys(KEY_ACTIONS).find(k => S.keys[k] && KEYS.normalize(S.keys[k]) === acc);
  if (!id) return;
  e.preventDefault();
  KEY_ACTIONS[id]();
}

function onMenu(action) {
  if (action.startsWith('language:')) { setLanguage(action.slice(9)); return; }
  if (action.startsWith('appearance:')) { setAppearance(action.slice(11)); return; }
  const map = {
    analyze: () => openSheet('sorter'),
    report: () => openReport(),
    guide: () => openSheet('guide'),
    settings: () => openSheet('settings'),
    rateTrue: () => rateCurrent(true),
    rateFalse: () => rateCurrent(false),
    skip: () => skipCurrent(),
    badWeather: () => toggleBadWeather(),
    undo: () => undo(),
    toggleLog: () => setShowLog(!S.showLog),
  };
  if (map[action]) map[action]();
}

async function init() {
  INFO = await api.info();
  SET = await api.getSettings();
  document.body.classList.add(isMac() ? 'mac' : 'win');
  I18N.setLanguage(SET.language || 'en');
  S.lang = I18N.getLanguage();
  document.documentElement.lang = S.lang;
  S.sort = SET.explorerSort || 'name';
  S.targets = SET.targets || {};
  S.keys = KEYS.resolve(SET.keybindings, INFO.platform);
  S.sorter.status = T('Ready');
  S.sorter.format = SET.reportFormat || 'cascade';
  S.includeCameras = SET.includeCameraReport !== false;
  S.excelCameras = SET.excelCameraSheet != null ? SET.excelCameraSheet !== false : S.includeCameras;
  S.pdfCause = SET.pdfCause !== false;
  S.pdfAction = SET.pdfAction !== false;
  S.includeBadWeather = SET.includeBadWeather !== false;
  let root = SET.explorerRoot;
  if (!root || !(await api.isDir(root))) root = INFO.downloads;
  S.explorer = newTree(root, 'explorer');
  S.activeTree = S.explorer;
  await reloadTree(S.explorer);

  renderAll();
  initPlayerDrop();

  document.addEventListener('keydown', onKey);
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => e.preventDefault());
  $('banner').onclick = () => { $('banner').hidden = true; };
  $('sheetBackdrop').addEventListener('mousedown', e => {
    if (e.target === $('sheetBackdrop') && S.sheet !== 'sorter') closeSheet();
  });

  api.on('menu', onMenu);
  api.on('sort:log', line => { S.sorter.logs.push(line); const b = $('srLog'); if (b) { b.textContent = S.sorter.logs.join('\n'); b.scrollTop = b.scrollHeight; } });
  api.on('sort:progress', p => {
    S.sorter.progress = p.value;
    S.sorter.status = T(p.key, ...p.args);
    updateSortProgress();
  });
  api.log('[UI] renderer ready');
}

window.addEventListener('error', e => api.log(`[RENDERER ERROR] ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', e => api.log(`[RENDERER ERROR] ${e.reason && (e.reason.stack || e.reason)}`));
init();
