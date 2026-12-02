'use strict';
/* Entry point: startup, keyboard handling, menu events. */

function renderAll() {
  renderHeader();
  renderRatingBar();
  renderExplorer();
  renderClassify();
  renderPlayerHead();
  renderPlayerControls();
  if (S.sheet) renderSheet();
}

function onKey(e) {
  if (S.sheet) {
    if (e.key === 'Escape') {
      const pop = $('rpPopover');
      if (pop && !pop.hidden) pop.hidden = true; else closeSheet();
    }
    return;
  }
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const actions = {
    ArrowDown: () => moveSelection(1),
    ArrowUp: () => moveSelection(-1),
    ArrowRight: () => expandOrCollapse(true),
    ArrowLeft: () => expandOrCollapse(false),
    ' ': () => togglePlay(),
    t: () => rateCurrent(true),
    f: () => rateCurrent(false),
    s: () => skipCurrent(),
    ',': () => stepFrame(-1),
    '.': () => stepFrame(1),
    j: () => jump(-5),
    l: () => jump(5),
  };
  if (!actions[k]) return;
  e.preventDefault();
  actions[k]();
}

function onMenu(action) {
  if (action.startsWith('language:')) { setLanguage(action.slice(9)); return; }
  const map = {
    analyze: () => openSheet('sorter'),
    report: () => openReport(),
    guide: () => openSheet('guide'),
    toggleValidation: () => toggleRatingMode(),
    rateTrue: () => rateCurrent(true),
    rateFalse: () => rateCurrent(false),
    skip: () => skipCurrent(),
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
  S.sorter.status = T('Ready');
  S.sorter.format = SET.reportFormat || 'cascade';
  S.includeCameras = SET.includeCameraReport !== false;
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
