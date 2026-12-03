'use strict';
// Per-video data ("bad weather" flag and comment with cause / action), stored in video_flags.json
// next to report_info.json in the sorted folder.
const fs = require('fs');
const path = require('path');
const ops = require('./fileops');

const FLAGS_FILE = 'video_flags.json';

/** Sorted folder (e.g. sorted_videos) of a video in <root>/<event type>[/true alarm|false alarm]/<video>, or null. */
function rootOf(video) {
  const ev = ops.eventFolderOf(video);
  return ops.hasClassFolders(ev) ? path.dirname(ev) : null;
}

function read(root) {
  let d = {};
  try { d = JSON.parse(fs.readFileSync(path.join(root, FLAGS_FILE), 'utf8')) || {}; } catch (_) { /* none yet */ }
  return {
    badWeather: Array.isArray(d.badWeather) ? d.badWeather : [],
    comments: d.comments && typeof d.comments === 'object' ? d.comments : {},
  };
}

const cleanComment = c => {
  const cause = String((c && c.cause) || '').trim();
  const action = String((c && c.action) || '').trim();
  const image = (c && c.image) || '';
  if (!cause && !action && !image) return null;
  return image ? { cause, action, image } : { cause, action };
};

function write(root, flags) {
  const file = path.join(root, FLAGS_FILE);
  const out = {};
  const bad = [...new Set(flags.badWeather)].sort();
  if (bad.length) out.badWeather = bad;
  const comments = {};
  for (const name of Object.keys(flags.comments).sort()) {
    const c = cleanComment(flags.comments[name]);
    if (c) comments[name] = c;
  }
  if (Object.keys(comments).length) out.comments = comments;
  if (!Object.keys(out).length) { fs.rmSync(file, { force: true }); return; }
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
}

/** Set of bad-weather file names of a sorted folder. */
function badWeatherSet(root) {
  return new Set(read(root).badWeather);
}

/** Comments of a sorted folder: { fileName: { cause, action } }. */
function commentsOf(root) {
  return read(root).comments;
}

function isBadWeather(video) {
  const root = rootOf(video);
  return !!root && badWeatherSet(root).has(path.basename(video));
}

/** Sets the flag for all videos; returns the number of changed videos. */
function setBadWeather(videos, value) {
  const byRoot = new Map();
  for (const v of videos.filter(ops.isVideo)) {
    const root = rootOf(v);
    if (!root) continue;
    if (!byRoot.has(root)) byRoot.set(root, []);
    byRoot.get(root).push(path.basename(v));
  }
  let changed = 0;
  for (const [root, names] of byRoot) {
    const flags = read(root);
    const set = new Set(flags.badWeather);
    for (const n of names) {
      if (value && !set.has(n)) { set.add(n); changed++; }
      if (!value && set.delete(n)) changed++;
    }
    flags.badWeather = [...set];
    write(root, flags);
  }
  return changed;
}

/** Comment of a video: { available, cause, action, suggestions: { cause: [], action: [] } }. */
function getComment(video) {
  const root = rootOf(video);
  if (!root) return { available: false, cause: '', action: '', suggestions: { cause: [], action: [] } };
  const all = commentsOf(root);
  const c = all[path.basename(video)] || {};
  const uniq = key => [...new Set(Object.values(all).map(x => x[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { available: true, root, cause: c.cause || '', action: c.action || '', image: c.image || '', suggestions: { cause: uniq('cause'), action: uniq('action') } };
}

function setComment(video, comment) {
  const root = rootOf(video);
  if (!root) return false;
  const flags = read(root);
  const c = cleanComment(comment);
  if (c) flags.comments[path.basename(video)] = c; else delete flags.comments[path.basename(video)];
  write(root, flags);
  return true;
}

/** Keeps flag and comment when a video is moved or renamed (e.g. "x (2).mp4" or into another sorted folder). */
function followMoves(moves) {
  for (const m of moves) {
    if (!ops.isVideo(m.from)) continue;
    const fromRoot = rootOf(m.from);
    const toRoot = rootOf(m.to);
    if (!fromRoot) continue;
    const name = path.basename(m.from);
    const newName = path.basename(m.to);
    if (fromRoot === toRoot && name === newName) continue;
    const src = read(fromRoot);
    const bad = src.badWeather.includes(name);
    const comment = src.comments[name];
    if (!bad && !comment) continue;
    if (!m.copied) {
      src.badWeather = src.badWeather.filter(n => n !== name);
      delete src.comments[name];
      write(fromRoot, src);
    }
    if (toRoot) {
      const dst = read(toRoot);
      if (bad) dst.badWeather.push(newName);
      if (comment) dst.comments[newName] = comment;
      write(toRoot, dst);
    }
  }
}

module.exports = { FLAGS_FILE, rootOf, badWeatherSet, commentsOf, isBadWeather, setBadWeather, getComment, setComment, followMoves };
