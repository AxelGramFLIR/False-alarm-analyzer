'use strict';
/* Core: state, helpers, tree model, file actions, undo, alarm validation. */

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VIDEO_RE = /\.(mp4|m4v|mov|avi)$/i;
const isVideo = p => VIDEO_RE.test(p || '');
const TRUE_ALARM = 'true alarm';
const FALSE_ALARM = 'false alarm';

let INFO = { platform: 'darwin', sep: '/' };
let SET = {};

const isMac = () => INFO.platform === 'darwin';
const isWin = () => INFO.platform === 'win32';

/** Translate + adapt macOS key symbols to Windows (⌘ → Ctrl/Strg, ⌘? → F1 …). */
function T(key, ...args) {
  const s = I18N.tr(key, ...args);
  if (isMac()) return s;
  const lang = I18N.getLanguage();
  const ctrl = lang === 'de' ? 'Strg' : 'Ctrl';
  const shift = lang === 'de' ? 'Umschalt' : lang === 'fr' ? 'Maj' : 'Shift';
  return s.replace(/⌘\/⇧/g, `${ctrl}/${shift}`).replace(/⌘\?/g, 'F1').replace(/⇧⌘/g, `${ctrl}+${shift}+`)
    .replace(/⌘/g, `${ctrl}+`).replace(/⇧-/g, `${shift}-`);
}

const base = p => String(p).replace(/[\\/]+$/, '').split(/[\\/]/).pop();
function dirOf(p) {
  const s = String(p).replace(/[\\/]+$/, '');
  const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  if (i < 0) return s;
  if (i === 0) return s[0];
  if (/^[A-Za-z]:$/.test(s.slice(0, i))) return s.slice(0, i + 1);
  return s.slice(0, i);
}
const norm = p => (isWin() ? String(p).toLowerCase().replace(/\//g, '\\') : String(p));
const same = (a, b) => !!a && !!b && norm(a) === norm(b);
function isUnder(p, dir) {
  if (!p || !dir) return false;
  const d = norm(dir).replace(/[\\/]+$/, '');
  return norm(p).startsWith(d + (isWin() ? '\\' : '/'));
}
const joinPath = (...parts) => parts.join(INFO.sep).replace(/([\\/])[\\/]+/g, '$1');

function fileUrl(p) {
  const s = String(p).replace(/\\/g, '/');
  const enc = s.split('/').map((seg, i) => (i === 0 && /^[A-Za-z]:$/.test(seg) ? seg : encodeURIComponent(seg))).join('/');
  return s.startsWith('/') ? 'file://' + enc : 'file:///' + enc;
}

const pad = n => String(n).padStart(2, '0');
function fmtDate(ms) {
  if (ms == null || isNaN(ms)) return '–';
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fmtSize(bytes) {
  const u = ['bytes', 'KB', 'MB', 'GB', 'TB'];
  let v = bytes;
  let i = 0;
  while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
  return `${i ? v.toFixed(v < 10 ? 2 : 1) : v} ${u[i]}`;
}
const cleanError = e => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

// ---------------------------------------------------------------- state
const S = {
  lang: 'en',
  sort: 'name',
  showLog: false,
  keys: {},
  explorer: null,
  trueTree: null,
  falseTree: null,
  category: null,
  activeTree: null,
  dragPaths: null,
  undo: [],
  lastResult: null,
  targets: {},
  player: { current: null, rate: 1, loop: false },
  sorter: { zip: null, output: null, running: false, progress: 0, status: 'Ready', logs: [], resultDir: null },
  sheet: null,
  report: null,
  includeCameras: true,
  excelCameras: true,
  pdfCause: true,
  pdfAction: true,
  includeBadWeather: true,
  comment: { path: null, timer: null, pending: null },
};

const allTrees = () => [S.explorer, S.trueTree, S.falseTree].filter(Boolean);

// ---------------------------------------------------------------- banner
let bannerTimer = null;
function banner(text) {
  const b = $('banner');
  b.textContent = text;
  b.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { b.hidden = true; }, 6000);
}

// ---------------------------------------------------------------- tree model
function newTree(root, kind) {
  return { root, kind, expanded: new Set(), selected: new Set(), focus: null, cache: new Map(), dropTarget: null, items: [], el: null };
}

async function fetchDir(tree, dir) {
  const list = await api.list(dir, S.sort);
  tree.cache.set(dir, list);
  return list;
}

function visible(tree) {
  const out = [];
  const walk = (dir, depth) => {
    for (const n of tree.cache.get(dir) || []) {
      out.push({ node: n, depth, parent: dir });
      if (n.isDir && tree.expanded.has(n.path)) walk(n.path, depth + 1);
    }
  };
  walk(tree.root, 0);
  return out;
}

async function reloadTree(tree) {
  tree.cache.clear();
  await fetchDir(tree, tree.root);
  for (const d of [...tree.expanded]) {
    if (await api.isDir(d)) await fetchDir(tree, d);
    else tree.expanded.delete(d);
  }
  const vis = new Set(visible(tree).map(i => norm(i.node.path)));
  for (const s of [...tree.selected]) if (!vis.has(norm(s))) tree.selected.delete(s);
  if (tree.focus && !vis.has(norm(tree.focus))) tree.focus = null;
}

async function expand(tree, dir) {
  tree.expanded.add(dir);
  if (!tree.cache.has(dir)) await fetchDir(tree, dir);
}

async function toggleExpand(tree, dir) {
  if (tree.expanded.has(dir)) tree.expanded.delete(dir);
  else await expand(tree, dir);
  renderTree(tree);
}

function rootVideoCount(tree) {
  return (tree.cache.get(tree.root) || []).filter(n => !n.isDir).length;
}

async function reloadAll() {
  await Promise.all(allTrees().map(reloadTree));
  allTrees().forEach(renderTree);
  renderClassifyCounts();
  renderValidateBar();
}

async function setExplorerRoot(dir) {
  S.explorer = newTree(dir, 'explorer');
  S.activeTree = S.explorer;
  api.setSetting('explorerRoot', dir);
  closeCategory();
  await reloadTree(S.explorer);
  renderExplorer();
}

async function setSort(sort) {
  S.sort = sort;
  api.setSetting('explorerSort', sort);
  await reloadAll();
}

// ---------------------------------------------------------------- selection
async function select(tree, p, { play: doPlay = true } = {}) {
  tree.focus = p;
  tree.selected = new Set([p]);
  S.activeTree = tree;
  if (doPlay && isVideo(p)) play(p);
  renderTree(tree);
  scrollToFocus(tree);
  if (tree === S.explorer) await updateCategory(p);
}

/** Click with modifiers: ⌘ (mac) / Ctrl (Windows) toggles, Shift selects a range. */
function clickWithModifiers(tree, p, e) {
  S.activeTree = tree;
  const toggleKey = isMac() ? e.metaKey : e.ctrlKey;
  if (toggleKey) {
    if (tree.selected.has(p)) tree.selected.delete(p); else tree.selected.add(p);
    tree.focus = p;
  } else if (e.shiftKey && tree.focus) {
    const paths = visible(tree).map(i => i.node.path);
    const a = paths.findIndex(x => same(x, tree.focus));
    const b = paths.findIndex(x => same(x, p));
    if (a >= 0 && b >= 0) tree.selected = new Set(paths.slice(Math.min(a, b), Math.max(a, b) + 1));
  }
  renderTree(tree);
}

/** Items an action applies to: the whole selection if the clicked item is part of it. */
function targetsFor(tree, p) {
  if (!tree.selected.has(p) || tree.selected.size < 2) return [p];
  return visible(tree).map(i => i.node.path).filter(x => tree.selected.has(x));
}

async function reveal(p) {
  const tree = S.explorer;
  if (isUnder(p, tree.root)) {
    let dir = dirOf(p);
    const chain = [];
    while (isUnder(dir, tree.root)) { chain.unshift(dir); dir = dirOf(dir); }
    for (const d of chain) await expand(tree, d);
  }
  await select(tree, p);
}

// ---------------------------------------------------------------- category tiles
async function updateCategory(p) {
  const cat = await api.categoryFor(p);
  if (cat) {
    if (same(cat, S.category)) return;
    S.category = cat;
    S.trueTree = newTree(joinPath(cat, TRUE_ALARM), 'true');
    S.falseTree = newTree(joinPath(cat, FALSE_ALARM), 'false');
    await Promise.all([reloadTree(S.trueTree), reloadTree(S.falseTree)]);
    renderClassify();
  } else if (await api.isDir(p)) {
    closeCategory();
  }
}

function closeCategory() {
  S.category = null;
  S.trueTree = null;
  S.falseTree = null;
  if (S.activeTree && S.activeTree.kind !== 'explorer') S.activeTree = S.explorer;
  renderClassify();
}

// ---------------------------------------------------------------- player file handling
/** Windows locks playing files: release the player before moving them, restore afterwards. */
function releaseIfAffected(paths) {
  const cur = S.player.current;
  if (!cur || !paths.some(p => same(p, cur) || isUnder(cur, p))) return null;
  const v = $('video');
  const state = { path: cur, time: v.currentTime || 0, playing: !v.paused };
  stopPlayer();
  return state;
}

function relocatedPath(p, moves) {
  for (const m of moves) {
    if (m.copied) continue;
    if (same(m.from, p)) return m.to;
    if (isUnder(p, m.from)) return m.to + p.slice(m.from.length);
  }
  return p;
}

function restorePlayer(state, moves) {
  if (!state) return;
  play(relocatedPath(state.path, moves), { time: state.time, autoplay: state.playing, force: true });
}

// ---------------------------------------------------------------- undo
function pushUndo(label, moves) {
  if (!moves.length) return;
  S.undo.push({ label, moves });
  if (S.undo.length > 200) S.undo.shift();
}

async function undo() {
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) { document.execCommand('undo'); return; }
  const g = S.undo.pop();
  if (!g) return;
  const st = releaseIfAffected(g.moves.map(m => m.to));
  const r = await api.undo(g.moves);
  if (st) restorePlayer(st, g.moves.map(m => ({ from: m.to, to: m.from, copied: false })));
  await reloadAll();
  if (r.restored.length) await reveal(r.restored[r.restored.length - 1]);
  banner(T('↩︎ Undone: %@', g.label));
}

// ---------------------------------------------------------------- move & classify
async function reportErrors(errors) {
  if (!errors.length) return;
  await api.alert({ type: 'error', title: T('Move failed'), message: errors.map(e => `${base(e.path)}: ${e.message}`).join('\n') });
}

async function doTransfer(paths, dir) {
  paths = paths.filter(Boolean);
  await flushComment();
  if (!paths.length || !dir) return;
  const st = releaseIfAffected(paths);
  const r = await api.transfer(paths, dir);
  if (st) restorePlayer(st, r.moves);
  pushUndo(paths.length > 1 ? T('Move %@ Items', paths.length) : T('Move'), r.moves);
  await reloadAll();
  await reportErrors(r.errors);
}

async function classify(paths, asTrue, { restore = true } = {}) {
  await flushComment();
  const vids = paths.filter(isVideo);
  if (!vids.length) return null;
  const st = releaseIfAffected(vids);
  const r = await api.classify(vids, asTrue);
  if (st && restore) restorePlayer(st, r.moves);
  const label = vids.length > 1
    ? T(asTrue ? 'Mark %@ Videos as True Alarm' : 'Mark %@ Videos as False Alarm', vids.length)
    : T(asTrue ? 'Mark as True Alarm' : 'Mark as False Alarm');
  pushUndo(label, r.moves);
  for (const c of r.cats) if (isUnder(c, S.explorer.root)) S.explorer.expanded.add(c);
  await reloadAll();
  if (r.cats[0]) await updateCategory(r.cats[0]);
  await reportErrors(r.errors);
  return r;
}

async function createClassFolders(dir) {
  await api.createClassFolders(dir);
  S.explorer.expanded.add(dir);
  await reloadAll();
  await select(S.explorer, dir, { play: false });
}

// ---------------------------------------------------------------- alarm validation
const ratingRoot = () => api.guessFolder(S.explorer.root, S.lastResult);

function currentVideo() {
  if (S.player.current) return S.player.current;
  const f = S.explorer.focus;
  return f && isVideo(f) ? f : null;
}

function nextAfter(cur, queue) {
  if (!cur) return queue[0] || null;
  const i = queue.findIndex(q => same(q, cur));
  if (i < 0) return queue[0] || null;
  if (i + 1 < queue.length) return queue[i + 1];
  return i > 0 ? queue[0] : null;
}

/** Makes sure the explorer shows `root` (so that revealed videos are visible). */
async function ensureExplorerShows(root) {
  if (!same(root, S.explorer.root) && !isUnder(root, S.explorer.root)) await setExplorerRoot(root);
}

/** T / F: rate the current video and continue with the next unrated one. */
async function rateCurrent(asTrue) {
  const cur = currentVideo();
  if (!cur) { await skipCurrent(); return; }
  const root = await ratingRoot();
  const next = nextAfter(cur, await api.unrated(root, S.sort));
  await classify([cur], asTrue, { restore: false });
  if (next && !same(next, cur)) { await ensureExplorerShows(root); await reveal(next); } else await allRated(root);
}

/** S: next unrated video (also starts the validation when nothing is selected). */
async function skipCurrent() {
  const root = await ratingRoot();
  const queue = await api.unrated(root, S.sort);
  if (!queue.length) { banner(T('No unrated videos in %@', base(root))); return; }
  const next = nextAfter(currentVideo(), queue);
  if (next) { await ensureExplorerShows(root); await reveal(next); } else await allRated(root);
}

/** W / button / context menu: toggles "bad weather" for the given videos (default: the current one). */
async function toggleBadWeather(paths) {
  const vids = (paths || [currentVideo()]).filter(p => p && isVideo(p));
  if (!vids.length) return;
  const st = await api.badWeather(vids[0]);
  if (!st.available) { banner(T('Bad weather can only be marked for videos in a sorted folder')); return; }
  const value = !st.value;
  await api.setBadWeather(vids, value);
  await reloadAll();
  banner(value ? T('☁️ Marked as bad weather') : T('Bad weather mark removed'));
}

async function allRated(root) {
  if ((await api.unrated(root, S.sort)).length === 0) {
    banner(T('🎉 All videos rated – open the Report (⌘E) for the results').replace(/\(.*?\)/, `(${keyLabel('report')})`));
  }
}

// ---------------------------------------------------------------- keyboard navigation
async function moveSelection(delta) {
  const tree = S.activeTree || S.explorer;
  const items = visible(tree);
  if (!items.length) return;
  const i = items.findIndex(x => same(x.node.path, tree.focus));
  const n = i < 0 ? 0 : Math.min(Math.max(i + delta, 0), items.length - 1);
  await select(tree, items[n].node.path);
}

async function expandOrCollapse(open) {
  const tree = S.activeTree || S.explorer;
  const sel = tree.focus;
  if (!sel) return;
  const item = visible(tree).find(x => same(x.node.path, sel));
  if (open) {
    if (item && item.node.isDir) { await expand(tree, sel); renderTree(tree); }
  } else if (tree.expanded.has(sel)) {
    tree.expanded.delete(sel);
    renderTree(tree);
  } else if (item && !same(item.parent, tree.root)) {
    await select(tree, item.parent, { play: false });
  }
}
