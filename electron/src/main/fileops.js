'use strict';
// File system operations for explorer, rating and undo (port of the Swift AppState logic).
const fs = require('fs');
const path = require('path');

const VIDEO_EXT = new Set(['.mp4', '.m4v', '.mov', '.avi']);
const TRUE_ALARM = 'true alarm';
const FALSE_ALARM = 'false alarm';
const HIDDEN = new Set(['System Volume Information', '$RECYCLE.BIN', 'desktop.ini', 'Thumbs.db', 'node_modules']);

const isVideo = p => VIDEO_EXT.has(path.extname(p).toLowerCase());
const isClassFolder = name => name === TRUE_ALARM || name === FALSE_ALARM;

function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch (_) { return false; }
}
function exists(p) {
  try { fs.accessSync(p); return true; } catch (_) { return false; }
}
function hasClassFolders(d) {
  return isDir(path.join(d, TRUE_ALARM)) && isDir(path.join(d, FALSE_ALARM));
}
function rawList(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter(e => !e.name.startsWith('.') && !e.name.startsWith('$') && !HIDDEN.has(e.name));
  } catch (_) { return []; }
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function sortEntries(list, sort) {
  list.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    const byName = collator.compare(a.name, b.name);
    if (sort === 'newest' && a.mtime !== b.mtime) return b.mtime - a.mtime;
    if (sort === 'oldest' && a.mtime !== b.mtime) return a.mtime - b.mtime;
    return byName;
  });
  return list;
}

function countVideos(dir) {
  return rawList(dir).filter(e => !e.isDirectory() && isVideo(e.name)).length;
}

/** Folders and videos of a directory, sorted; folders carry the number of videos directly inside. */
function listDir(dir, sort = 'name') {
  const out = [];
  for (const e of rawList(dir)) {
    const p = path.join(dir, e.name);
    let st;
    try { st = fs.statSync(p); } catch (_) { continue; }
    const d = st.isDirectory();
    if (!d && !isVideo(p)) continue;
    out.push({ name: e.name, path: p, isDir: d, mtime: st.mtimeMs });
  }
  sortEntries(out, sort);
  for (const o of out) if (o.isDir) o.videoCount = countVideos(o.path);
  return out;
}

function videosIn(dir, sort = 'name') {
  return listDir(dir, sort).filter(e => !e.isDir);
}

/** Event type folders (e.g. sorted_videos/Stopped_Vehicle) below `dir`, or `dir` itself. */
function eventFolders(dir) {
  if (hasClassFolders(dir)) return [dir];
  return rawList(dir)
    .filter(e => e.isDirectory() && !isClassFolder(e.name))
    .map(e => path.join(dir, e.name))
    .sort((a, b) => collator.compare(path.basename(a), path.basename(b)))
    .filter(d => hasClassFolders(d) || countVideos(d) > 0);
}

/** Folder containing the event type folders (e.g. sorted_videos). */
function guessFolder(explorerRoot, lastResult) {
  if (lastResult && isDir(lastResult)) return lastResult;
  const name = path.basename(explorerRoot);
  if (isClassFolder(name)) return path.dirname(path.dirname(explorerRoot));
  if (hasClassFolders(explorerRoot)) return path.dirname(explorerRoot);
  const sorted = path.join(explorerRoot, 'sorted_videos');
  if (isDir(sorted)) return sorted;
  return explorerRoot;
}

function unratedVideos(root, sort) {
  return eventFolders(root).flatMap(d => videosIn(d, sort).map(v => v.path));
}

function ratingCounts(root) {
  let rated = 0;
  let total = 0;
  for (const d of eventFolders(root)) {
    const t = countVideos(path.join(d, TRUE_ALARM));
    const f = countVideos(path.join(d, FALSE_ALARM));
    const u = countVideos(d);
    rated += t + f;
    total += t + f + u;
  }
  return { rated, total };
}

/** Event type folder for a clicked item (the folder itself, its parent or grandparent). */
function categoryFor(p) {
  const parent = path.dirname(p);
  const candidates = [parent, path.dirname(parent)];
  if (isDir(p)) candidates.unshift(p);
  return candidates.find(hasClassFolders) || null;
}

/** Event folder of a video: its folder, or one level up if it already lies in "true alarm"/"false alarm". */
function eventFolderOf(video) {
  const parent = path.dirname(video);
  return isClassFolder(path.basename(parent)) ? path.dirname(parent) : parent;
}

function uniqueDest(dir, name) {
  const ext = path.extname(name);
  const base = ext ? name.slice(0, -ext.length) : name;
  let dest = path.join(dir, name);
  for (let n = 2; exists(dest); n++) dest = path.join(dir, ext ? `${base} (${n})${ext}` : `${base} (${n})`);
  return dest;
}

const samePath = (a, b) => (process.platform === 'win32'
  ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase()
  : path.resolve(a) === path.resolve(b));

/**
 * Moves a file/folder into `dir` (copies when the target is on another drive/volume).
 * @returns {{from:string,to:string,copied:boolean}|null} null if nothing to do
 */
function transfer(src, dir) {
  const s = path.resolve(src);
  const d = path.resolve(dir);
  if (samePath(path.dirname(s), d) || samePath(s, d)) return null;
  const rel = path.relative(s, d);
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return null; // dir inside src
  const dest = uniqueDest(d, path.basename(s));
  try {
    fs.renameSync(s, dest);
    return { from: s, to: dest, copied: false };
  } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    fs.cpSync(s, dest, { recursive: true, preserveTimestamps: true });
    return { from: s, to: dest, copied: true };
  }
}

function transferAll(paths, dir) {
  const moves = [];
  const errors = [];
  for (const p of paths) {
    try {
      const m = transfer(p, dir);
      if (m) moves.push(m);
    } catch (e) { errors.push({ path: p, message: e.message, code: e.code }); }
  }
  return { moves, errors };
}

function classify(paths, asTrue) {
  const moves = [];
  const errors = [];
  const cats = [];
  for (const p of paths.filter(isVideo)) {
    const cat = eventFolderOf(p);
    try {
      fs.mkdirSync(path.join(cat, TRUE_ALARM), { recursive: true });
      fs.mkdirSync(path.join(cat, FALSE_ALARM), { recursive: true });
      const m = transfer(p, path.join(cat, asTrue ? TRUE_ALARM : FALSE_ALARM));
      if (m) moves.push(m);
      if (!cats.includes(cat)) cats.push(cat);
    } catch (e) { errors.push({ path: p, message: e.message, code: e.code }); }
  }
  return { moves, errors, cats };
}

function createClassFolders(dir) {
  fs.mkdirSync(path.join(dir, TRUE_ALARM), { recursive: true });
  fs.mkdirSync(path.join(dir, FALSE_ALARM), { recursive: true });
}

/** Reverts moves (newest first). Copies are removed again. Returns the restored paths. */
function undo(moves) {
  const restored = [];
  const errors = [];
  for (const m of [...moves].reverse()) {
    try {
      if (m.copied) {
        fs.rmSync(m.to, { recursive: true, force: true });
        restored.push(m.from);
        continue;
      }
      if (exists(m.from)) continue;
      fs.mkdirSync(path.dirname(m.from), { recursive: true });
      fs.renameSync(m.to, m.from);
      restored.push(m.from);
    } catch (e) { errors.push({ path: m.to, message: e.message }); }
  }
  return { restored, errors };
}

module.exports = {
  TRUE_ALARM, FALSE_ALARM, isVideo, isDir, exists, hasClassFolders, listDir, videosIn, countVideos, eventFolders,
  guessFolder, unratedVideos, ratingCounts, categoryFor, eventFolderOf, transfer, transferAll, classify,
  createClassFolders, undo, samePath,
};
