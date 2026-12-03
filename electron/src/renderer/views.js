'use strict';
/* Main window views: header, validation bar, explorer / classification trees, video player. */

// ---------------------------------------------------------------- keyboard shortcut labels
/** Formatted shortcut of an action, e.g. "⌘E" / "Strg+E" / "T". */
const keyLabel = id => KEYS.format(S.keys[id], INFO.platform, S.lang);
const withKey = (text, id) => (S.keys[id] ? `${text} (${keyLabel(id)})` : text);

// ---------------------------------------------------------------- header
function renderHeader() {
  $('header').innerHTML = `
    <div class="brand">${icon('film', 'logo')}
      <div><h1>False alarm analyzer</h1><p>${esc(T('Sort, browse and rate event videos'))}</p></div></div>
    <div class="vsep"></div>
    <button class="step-btn" id="hReport" title="${esc(withKey(T('True/false summary and false alarm rate, Excel export'), 'report'))}">
      ${icon('table')}<span>${esc(T('Report…'))}</span></button>
    <div class="spacer"></div>
    <button class="head-icon" id="hLang" title="${esc(T('Language'))}">${icon('globe')}<span>${S.lang.toUpperCase()}</span></button>
    <button class="head-icon" id="hSettings" title="${esc(withKey(T('Settings'), 'settings'))}">${icon('gear', 'lg')}</button>
    <button class="head-icon" id="hHelp" title="${esc(withKey(T('User Guide'), 'guide'))}">${icon('help', 'lg')}</button>`;
  $('hReport').onclick = () => openReport();
  $('hSettings').onclick = () => openSheet('settings');
  $('hHelp').onclick = () => openSheet('guide');
  $('hLang').onclick = () => chooseLanguage();
}

/** Analyze button in the explorer tile – shows the progress while a ZIP file is sorted. */
function renderAnalyzeButton() {
  const el = $('exAnalyze');
  if (!el) return;
  const s = S.sorter;
  el.classList.toggle('running', s.running);
  el.innerHTML = s.running
    ? `<span class="spinner"></span><span class="num">${esc(T('Sorting… %@ %%', Math.round(s.progress * 100)))}</span>
       <span class="analyze-progress" style="width:${s.progress * 100}%"></span>`
    : `${icon('zip')}<span>${esc(T('Analyze ZIP File…'))}</span>`;
  el.title = withKey(T('Analyze an event report ZIP file'), 'analyze');
}

async function chooseLanguage() {
  const id = await api.contextMenu(I18N.LANGUAGES.map(l => ({ id: l.code, label: l.name, type: 'radio', checked: l.code === S.lang })));
  if (id) setLanguage(id);
}

async function setLanguage(code) {
  if (code === S.lang) return;
  I18N.setLanguage(code);
  S.lang = code;
  document.documentElement.lang = code;
  await api.setSetting('language', code);
  renderAll();
  banner('🌐 ' + I18N.LANGUAGES.find(l => l.code === code).name);
}

// ---------------------------------------------------------------- validation (below the video)
async function renderValidateBar() {
  const bar = $('validateBar');
  if (!bar || !S.explorer) return;
  const root = await ratingRoot();
  const c = await api.ratingCounts(root);
  const cur = currentVideo();
  const weather = cur ? await api.badWeather(cur) : { available: false, value: false };
  const pct = c.total ? (100 * c.rated) / c.total : 0;
  const btn = (id, cls, ic, text, action) =>
    `<button class="btn validate ${cls}" id="${id}" ${!c.total ? 'disabled' : ''} title="${esc(withKey(text, action))}">
       ${icon(ic)}<span>${esc(text)}</span>${S.keys[action] ? `<span class="key">${esc(keyLabel(action))}</span>` : ''}</button>`;
  bar.innerHTML = `
    ${btn('vbTrue', 'true', 'check', T('True alarm'), 'rateTrue')}
    ${btn('vbFalse', 'false', 'xcircle', T('False alarm'), 'rateFalse')}
    ${btn('vbSkip', '', 'chevronsRight', cur ? T('Skip') : T('Next unrated video'), 'skip')}
    <button class="btn validate weather ${weather.value ? 'on' : ''}" id="vbWeather" ${weather.available ? '' : 'disabled'}
      title="${esc(withKey(T('Bad weather (rain, snow, fog …) – can be excluded in the report'), 'badWeather'))}">
      ${icon('cloud')}<span>${esc(T('Bad weather'))}</span>${S.keys.badWeather ? `<span class="key">${esc(keyLabel('badWeather'))}</span>` : ''}</button>
    <div class="spacer"></div>
    ${c.total ? `<div class="vb-progress" title="${esc(root)}">
      <span class="muted num">${esc(T('%@ of %@ rated', c.rated, c.total))}</span>
      <div class="progress"><div style="width:${pct}%"></div></div></div>`
      : `<span class="caption">${esc(T('Analyze a ZIP file to start the validation'))}</span>`}`;
  $('vbTrue').onclick = () => rateCurrent(true);
  $('vbFalse').onclick = () => rateCurrent(false);
  $('vbSkip').onclick = () => skipCurrent();
  $('vbWeather').onclick = () => toggleBadWeather();
  renderCommentBar();
}

// ---------------------------------------------------------------- comment (cause / action) below the video
/** Saves a pending comment edit immediately (before the video is rated, moved or changed). */
async function flushComment() {
  const c = S.comment;
  if (!c.pending) return;
  clearTimeout(c.timer);
  const { path, value } = c.pending;
  c.pending = null;
  await api.setComment(path, value);
  const node = S.explorer && [...S.explorer.cache.values()].flat().find(n => same(n.path, path));
  if (node) { node.comment = value.cause || value.action || value.image ? value : null; renderTree(S.explorer); }
}

/** Captures the visible video frame (paused at the current position) as still image for the Project Report. */
async function saveSnapshot() {
  const cur = S.comment.path;
  const v = $('video');
  if (!cur || !same(cur, S.player.current)) { banner(T('Play the video first, then pause at the right moment')); return; }
  v.pause();
  const r = v.getBoundingClientRect();
  // only the image area (object-fit: contain), without black bars and player controls
  const ratio = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : r.width / r.height;
  let w = r.width; let h = w / ratio;
  if (h > r.height) { h = r.height; w = h * ratio; }
  const rect = { x: r.x + (r.width - w) / 2, y: r.y + (r.height - h) / 2, width: w, height: h };
  const controls = v.controls;
  v.controls = false;
  await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
  const name = await api.saveSnapshot(cur, rect);
  v.controls = controls;
  if (!name) return;
  S.comment.image = name;
  S.comment.pending = { path: cur, value: { cause: $('cmCause').value, action: $('cmAction').value, image: name } };
  await flushComment();
  banner(T('📷 Still image saved for the report'));
  renderCommentBar();
}

async function renderCommentBar() {
  const bar = $('commentBar');
  if (!bar) return;
  const cur = currentVideo();
  if (bar.contains(document.activeElement) && same(S.comment.path, cur)) return;
  await flushComment();
  const c = cur ? await api.comment(cur) : { available: false, cause: '', action: '', suggestions: { cause: [], action: [] } };
  S.comment.path = c.available ? cur : null;
  S.comment.image = c.image || '';
  const dis = c.available ? '' : 'disabled';
  const field = (id, label, value, list) => `<label class="cm-field"><span class="cm-label">${label}:</span>
    <input class="field" id="${id}" list="${id}List" ${dis} value="${esc(value)}" spellcheck="false"
      placeholder="${esc(c.available ? T('optional') : T('Select a video in a sorted folder'))}">
    <datalist id="${id}List">${list.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>`;
  bar.innerHTML = `${icon('message')}${field('cmCause', 'Cause', c.cause, c.suggestions.cause)}${field('cmAction', 'Action', c.action, c.suggestions.action)}
    <button class="icon-btn ${c.image ? 'on' : ''}" id="cmSnap" ${dis}
      title="${esc(c.image ? T('Still image saved for the report – click to replace, right-click to remove') : T('Save the current frame as still image for the report (Project Report)'))}">${icon('camera')}</button>`;
  $('cmSnap').onclick = () => saveSnapshot();
  $('cmSnap').oncontextmenu = async e => {
    e.preventDefault();
    if (!S.comment.image || !S.comment.path) return;
    S.comment.image = '';
    S.comment.pending = { path: S.comment.path, value: { cause: $('cmCause').value, action: $('cmAction').value, image: '' } };
    await flushComment();
    renderCommentBar();
  };
  const onInput = () => {
    if (!S.comment.path) return;
    S.comment.pending = { path: S.comment.path, value: { cause: $('cmCause').value, action: $('cmAction').value, image: S.comment.image } };
    clearTimeout(S.comment.timer);
    S.comment.timer = setTimeout(flushComment, 600);
  };
  for (const id of ['cmCause', 'cmAction']) {
    const inp = $(id);
    inp.oninput = onInput;
    inp.onblur = () => flushComment();
    inp.onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); inp.blur(); } };
  }
}

// ---------------------------------------------------------------- explorer tile
function renderExplorer() {
  const tree = S.explorer;
  const sortTitle = { name: 'Name (A–Z)', newest: 'Date (newest first)', oldest: 'Date (oldest first)' }[S.sort];
  $('explorerTile').innerHTML = `
    <button class="btn primary lg analyze-btn" id="exAnalyze"></button>
    <div class="tile-head"><h2>${esc(T('Explorer'))}</h2><div class="spacer"></div>
      <button class="icon-btn" id="exSort" title="${esc(T('Sort: %@', T(sortTitle)))}">${icon('sort')}</button>
      <button class="icon-btn" id="exUp" title="${esc(T('Parent folder'))}">${icon('up')}</button>
      <button class="icon-btn" id="exRefresh" title="${esc(T('Refresh'))}">${icon('refresh')}</button>
      <button class="icon-btn" id="exPick" title="${esc(T('Choose folder…'))}">${icon('folderOpen')}</button></div>
    <div class="root-line" title="${esc(tree.root)}">${icon('folderFill')}<span class="ellipsis">${esc(base(tree.root) || tree.root)}</span></div>
    <div class="tree" id="exTree" tabindex="0"></div>
    <div class="caption">${esc(T('Click to play · ⌘/⇧-click to select multiple · drag to move'))}</div>`;
  $('exAnalyze').onclick = () => openSheet('sorter');
  renderAnalyzeButton();
  $('exSort').onclick = async () => {
    const items = [['name', 'Name (A–Z)'], ['newest', 'Date (newest first)'], ['oldest', 'Date (oldest first)']]
      .map(([id, l]) => ({ id, label: T(l), type: 'radio', checked: S.sort === id }));
    const id = await api.contextMenu(items);
    if (id) { await setSort(id); renderExplorer(); }
  };
  $('exUp').onclick = async () => setExplorerRoot(await api.parent(tree.root));
  api.parent(tree.root).then(p => { if (same(p, tree.root)) $('exUp').disabled = true; });
  $('exRefresh').onclick = () => reloadAll();
  $('exPick').onclick = async () => {
    const d = await api.openFolder(T('Choose a folder for the explorer'), tree.root);
    if (d) setExplorerRoot(d);
  };
  attachTree(tree, $('exTree'), T('No folders or videos'));
}

// ---------------------------------------------------------------- tree rendering & events
function attachTree(tree, el, emptyText) {
  tree.el = el;
  tree.emptyText = emptyText;
  const itemOf = e => {
    const row = e.target.closest('.row');
    return row ? tree.items[Number(row.dataset.i)] : null;
  };
  el.addEventListener('click', async e => {
    const it = itemOf(e);
    if (!it) return;
    const p = it.node.path;
    if (e.target.closest('[data-chev]') && it.node.isDir) { toggleExpand(tree, p); return; }
    if ((isMac() ? e.metaKey : e.ctrlKey) || e.shiftKey) { clickWithModifiers(tree, p, e); return; }
    if (it.node.isDir) {
      const already = tree.selected.size === 1 && tree.selected.has(p);
      if (already) { await toggleExpand(tree, p); return; }
      await expand(tree, p);
    }
    await select(tree, p);
  });
  el.addEventListener('contextmenu', e => {
    const it = itemOf(e);
    if (!it) return;
    e.preventDefault();
    showRowMenu(tree, it.node);
  });
  el.addEventListener('dragstart', e => {
    const it = itemOf(e);
    if (!it) return;
    const paths = targetsFor(tree, it.node.path);
    S.dragPaths = paths;
    e.dataTransfer.setData('text/x-faa', JSON.stringify(paths));
    e.dataTransfer.effectAllowed = 'copyMove';
    const ghost = document.createElement('div');
    ghost.style.cssText = 'position:fixed;top:-100px;left:-100px;padding:6px 12px;border-radius:999px;background:#006bd9;color:#fff;font:600 13px var(--font);white-space:nowrap';
    ghost.textContent = paths.length > 1 ? T('%@ items', paths.length) : it.node.name;
    document.body.appendChild(ghost);
    e.dataTransfer.setDragImage(ghost, 12, 12);
    setTimeout(() => ghost.remove(), 0);
  });
  el.addEventListener('dragend', () => { S.dragPaths = null; setDropTarget(tree, null); });
  el.addEventListener('dragover', e => {
    e.preventDefault();
    const it = itemOf(e);
    const dir = it ? (it.node.isDir ? it.node.path : it.parent) : tree.root;
    e.dataTransfer.dropEffect = 'move';
    setDropTarget(tree, dir);
  });
  el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) setDropTarget(tree, null); });
  el.addEventListener('drop', e => {
    e.preventDefault();
    const dir = tree.dropTarget || tree.root;
    setDropTarget(tree, null);
    doTransfer(droppedPaths(e), dir);
  });
  renderTree(tree);
}

function droppedPaths(e) {
  const internal = e.dataTransfer.getData('text/x-faa');
  if (internal) { S.dragPaths = null; return JSON.parse(internal); }
  return [...e.dataTransfer.files].map(f => api.pathForFile(f)).filter(Boolean);
}

function setDropTarget(tree, dir) {
  if (same(tree.dropTarget, dir) || (!tree.dropTarget && !dir)) return;
  tree.dropTarget = dir;
  if (!tree.el) return;
  tree.el.classList.toggle('drop-root', !!dir && same(dir, tree.root));
  tree.el.querySelectorAll('.row').forEach(r => {
    const it = tree.items[Number(r.dataset.i)];
    r.classList.toggle('drop', !!dir && it.node.isDir && same(it.node.path, dir));
  });
}

function nodeIcon(n) {
  if (!n.isDir) return ['film', ''];
  if (n.name === TRUE_ALARM) return ['check', 'true'];
  if (n.name === FALSE_ALARM) return ['xcircle', 'false'];
  return ['folderFill', 'dir'];
}

function renderTree(tree) {
  const el = tree.el;
  if (!el || !el.isConnected) return;
  tree.items = visible(tree);
  if (!tree.items.length) {
    el.innerHTML = `<div class="empty">${icon('inbox', 'lg')}<div>${esc(tree.emptyText || '')}</div></div>`;
    return;
  }
  const byDate = S.sort !== 'name';
  const top = el.scrollTop;
  el.innerHTML = tree.items.map((it, i) => {
    const n = it.node;
    const [ic, cls] = nodeIcon(n);
    const classFolder = n.name === TRUE_ALARM || n.name === FALSE_ALARM;
    const sel = [...tree.selected].some(s => same(s, n.path));
    const date = byDate && !classFolder ? `<div class="date">${fmtDate(n.mtime)}</div>` : '';
    const badge = n.isDir && n.videoCount ? `<span class="badge ${cls === 'dir' ? '' : cls}">${n.videoCount}</span>` : '';
    const tip = `${n.path}\n${T('Modified: %@', fmtDate(n.mtime))}`;
    return `<div class="row ${sel ? 'selected' : ''}" draggable="true" data-i="${i}" title="${esc(tip)}" style="padding-left:${6 + it.depth * 14}px">
      <span class="chev ${tree.expanded.has(n.path) ? 'open' : ''}" ${n.isDir ? 'data-chev="1"' : ''}>${n.isDir ? icon('chevron') : ''}</span>
      <span class="ico ${cls}">${icon(ic)}</span>
      <span class="label"><div class="name">${esc(n.name)}</div>${date}</span>${n.comment ? `<span class="comment-ico" title="${esc(['Cause: ' + (n.comment.cause || '–'), 'Action: ' + (n.comment.action || '–')].join('\n'))}">${icon('message')}</span>` : ''}${n.badWeather ? `<span class="weather-ico" title="${esc(T('Bad weather'))}">${icon('cloud')}</span>` : ''}${badge}</div>`;
  }).join('');
  el.scrollTop = top;
}

function scrollToFocus(tree) {
  if (!tree.el) return;
  const i = tree.items.findIndex(it => same(it.node.path, tree.focus));
  const row = tree.el.querySelector(`.row[data-i="${i}"]`);
  if (row) row.scrollIntoView({ block: 'nearest' });
}

async function showRowMenu(tree, node) {
  const targets = targetsFor(tree, node.path);
  const videos = targets.filter(isVideo);
  const fm = isMac() ? 'Show in Finder' : 'Show in File Explorer';
  const items = [];
  if (node.isDir) {
    if (tree === S.explorer) items.push({ id: 'root', label: T('Open as Explorer Root') });
    const classFolder = node.name === TRUE_ALARM || node.name === FALSE_ALARM;
    if (!classFolder && !(await api.hasClassFolders(node.path))) {
      items.push({ id: 'mkclass', label: T('Create “true alarm” / “false alarm” Folders') });
    }
  } else {
    items.push({ id: 'play', label: T('Play') }, { type: 'separator' });
    items.push({ id: 'true', label: videos.length > 1 ? T('Mark %@ Videos as True Alarm', videos.length) : T('Mark as True Alarm') });
    items.push({ id: 'false', label: videos.length > 1 ? T('Mark %@ Videos as False Alarm', videos.length) : T('Mark as False Alarm') });
    items.push({ type: 'separator' }, { id: 'weather', label: T('Bad weather'), type: 'checkbox', checked: !!node.badWeather });
  }
  if (items.length) items.push({ type: 'separator' });
  items.push({ id: 'show', label: T(fm) });
  const id = await api.contextMenu(items);
  if (id === 'root') setExplorerRoot(node.path);
  else if (id === 'mkclass') createClassFolders(node.path);
  else if (id === 'play') select(tree, node.path);
  else if (id === 'true' || id === 'false') classify(videos, id === 'true');
  else if (id === 'weather') toggleBadWeather(videos);
  else if (id === 'show') api.showItems(targets);
}

// ---------------------------------------------------------------- classification tiles
function renderClassify() {
  const col = $('classifyColumn');
  if (!S.category) { col.hidden = true; col.innerHTML = ''; return; }
  col.hidden = false;
  const tile = (id, title, ic, cls) => `
    <div class="card tile classify-tile">
      <div class="tile-head"><span class="ico ${cls}" style="color:var(--${cls === 'true' ? 'green' : 'red'})">${icon(ic)}</span>
        <h2>${esc(title)}</h2><div class="spacer"></div><span class="badge ${cls}" id="${id}Count">0</span></div>
      <div class="tree" id="${id}"></div></div>`;
  col.innerHTML = `
    <div class="classify-head">${icon('folderFill')}<span class="ellipsis">${esc(base(S.category))}</span><div class="spacer"></div>
      <button class="icon-btn" id="clClose" title="${esc(T('Close rating tiles'))}">${icon('x')}</button></div>
    ${tile('trTree', T('True alarm'), 'check', 'true')}${tile('faTree', T('False alarm'), 'xcircle', 'false')}`;
  $('clClose').onclick = () => closeCategory();
  attachTree(S.trueTree, $('trTree'), T('Drop videos here'));
  attachTree(S.falseTree, $('faTree'), T('Drop videos here'));
  renderClassifyCounts();
}

function renderClassifyCounts() {
  if (!S.category) return;
  if ($('trTreeCount')) $('trTreeCount').textContent = rootVideoCount(S.trueTree);
  if ($('faTreeCount')) $('faTreeCount').textContent = rootVideoCount(S.falseTree);
}

// ---------------------------------------------------------------- player
function play(p, { time = 0, autoplay = true, force = false } = {}) {
  if (!force && same(p, S.player.current)) return;
  const v = $('video');
  S.player.current = p;
  v.src = fileUrl(p);
  v.playbackRate = S.player.rate;
  v.defaultPlaybackRate = S.player.rate;
  v.loop = S.player.loop;
  v.onloadedmetadata = () => {
    if (time) v.currentTime = time;
    if (autoplay) v.play().catch(() => {});
  };
  renderPlayerHead();
}

function stopPlayer() {
  const v = $('video');
  v.pause();
  v.removeAttribute('src');
  v.load();
  S.player.current = null;
  renderPlayerHead();
}

function togglePlay() {
  const v = $('video');
  if (!S.player.current) return;
  if (v.paused) v.play().catch(() => {}); else v.pause();
}

function stepFrame(n) {
  const v = $('video');
  if (!S.player.current) return;
  v.pause();
  v.currentTime = Math.max(0, v.currentTime + n / 25);
}

function jump(sec) {
  const v = $('video');
  if (!S.player.current) return;
  v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + sec));
}

function eventBadge(p) {
  const parent = dirOf(p);
  const pn = base(parent);
  if (pn === TRUE_ALARM || pn === FALSE_ALARM) return `${base(dirOf(parent))} · ${pn}`;
  return pn;
}

function renderPlayerHead() {
  const cur = S.player.current;
  $('playerHead').innerHTML = `<h2>${esc(T('Video Player'))}</h2><div class="spacer"></div>
    ${cur ? `<span class="chip">${esc(eventBadge(cur))}</span><span class="muted ellipsis" style="max-width:50%">${esc(base(cur))}</span>` : ''}`;
  $('placeholder').hidden = !!cur;
  $('videoWrap').classList.toggle('playing', !!cur);
  $('placeholder').innerHTML = `${icon('playRect', 'xl')}<div class="t1">${esc(T('Drop an MP4 file here'))}</div>
    <div>${esc(T('or click a video in the explorer'))}</div>`;
  renderValidateBar();
}

function renderPlayerControls() {
  const rates = [0.25, 0.5, 1, 1.5, 2, 4];
  $('playerControls').innerHTML = `
    <button class="icon-btn" id="pcBack" title="${esc(withKey(T('Back 5 seconds'), 'back5'))}">${icon('back5')}</button>
    <button class="icon-btn" id="pcPrev" title="${esc(withKey(T('Previous frame'), 'frameBack'))}">${icon('frameBack')}</button>
    <button class="icon-btn" id="pcNext" title="${esc(withKey(T('Next frame'), 'frameFwd'))}">${icon('frameFwd')}</button>
    <button class="icon-btn" id="pcFwd" title="${esc(withKey(T('Forward 5 seconds'), 'fwd5'))}">${icon('fwd5')}</button>
    <span class="vsep2"></span>
    <span title="${esc(T('Playback speed'))}" style="display:inline-flex;align-items:center;gap:5px">${icon('speed')}
      <select class="inline num" id="pcRate">${rates.map(r => `<option value="${r}" ${r === S.player.rate ? 'selected' : ''}>${r}×</option>`).join('')}</select></span>
    <button class="toggle-btn ${S.player.loop ? 'on' : ''}" id="pcLoop" title="${esc(T('Loop video'))}">${icon('repeat')}</button>
    <div class="spacer"></div>
    <span class="caption">${esc(withKey(T('Play / pause'), 'playPause'))}</span>`;
  $('pcBack').onclick = () => jump(-5);
  $('pcFwd').onclick = () => jump(5);
  $('pcPrev').onclick = () => stepFrame(-1);
  $('pcNext').onclick = () => stepFrame(1);
  $('pcRate').onchange = e => {
    S.player.rate = Number(e.target.value);
    const v = $('video');
    v.playbackRate = S.player.rate;
    v.defaultPlaybackRate = S.player.rate;
  };
  $('pcLoop').onclick = () => {
    S.player.loop = !S.player.loop;
    $('video').loop = S.player.loop;
    $('pcLoop').classList.toggle('on', S.player.loop);
  };
}

function initPlayerDrop() {
  const wrap = $('videoWrap');
  wrap.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; wrap.classList.add('drop'); });
  wrap.addEventListener('dragleave', e => { if (!wrap.contains(e.relatedTarget)) wrap.classList.remove('drop'); });
  wrap.addEventListener('drop', e => {
    e.preventDefault();
    wrap.classList.remove('drop');
    const v = droppedPaths(e).find(isVideo);
    if (v) play(v);
  });
  $('video').addEventListener('error', () => {
    if (S.player.current) banner(T('Video could not be played: %@', base(S.player.current)));
  });
}
