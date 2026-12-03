'use strict';
// Per-video flags (currently "bad weather"), stored in video_flags.json next to report_info.json in the sorted folder.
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
  try {
    const d = JSON.parse(fs.readFileSync(path.join(root, FLAGS_FILE), 'utf8'));
    return { badWeather: Array.isArray(d.badWeather) ? d.badWeather : [] };
  } catch (_) { return { badWeather: [] }; }
}

function write(root, flags) {
  const file = path.join(root, FLAGS_FILE);
  flags.badWeather = [...new Set(flags.badWeather)].sort();
  if (!flags.badWeather.length) { fs.rmSync(file, { force: true }); return; }
  fs.writeFileSync(file, JSON.stringify(flags, null, 2));
}

/** Set of bad-weather file names of a sorted folder. */
function badWeatherSet(root) {
  return new Set(read(root).badWeather);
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

/** Keeps the flag when a video is moved or renamed (e.g. "x (2).mp4" or into another sorted folder). */
function followMoves(moves) {
  for (const m of moves) {
    if (!ops.isVideo(m.from)) continue;
    const fromRoot = rootOf(m.from);
    const toRoot = rootOf(m.to);
    if (!fromRoot) continue;
    const src = read(fromRoot);
    const name = path.basename(m.from);
    if (!src.badWeather.includes(name)) continue;
    if (fromRoot === toRoot && name === path.basename(m.to)) continue;
    if (!m.copied) { src.badWeather = src.badWeather.filter(n => n !== name); write(fromRoot, src); }
    if (toRoot) { const dst = read(toRoot); dst.badWeather.push(path.basename(m.to)); write(toRoot, dst); }
  }
}

module.exports = { FLAGS_FILE, rootOf, badWeatherSet, isBadWeather, setBadWeather, followMoves };
