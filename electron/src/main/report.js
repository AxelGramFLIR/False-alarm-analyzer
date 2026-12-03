'use strict';
// Report data (port of the Swift ReportModel.load). Compatible with report_info.json / report_settings.json of the Mac app.
const fs = require('fs');
const path = require('path');
const ops = require('./fileops');
const flags = require('./flags');

const REPORT_INFO = 'report_info.json';
const REPORT_SETTINGS = 'report_settings.json';

const originalName = n => n.replace(/ \(\d+\)(?=\.[^.]+$)/, '');

function readJSON(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (_) { return null; }
}

/**
 * @param {string} selected folder chosen by the user
 * @returns report data; rates and evaluation are computed in the renderer (they depend on live settings)
 */
function loadReport(selected) {
  let dir = path.resolve(selected);
  if (path.basename(dir) === ops.TRUE_ALARM || path.basename(dir) === ops.FALSE_ALARM) dir = path.dirname(dir);

  const infoDir = ops.hasClassFolders(dir) ? path.dirname(dir) : dir;
  const info = readJSON(path.join(infoDir, REPORT_INFO));
  const videoInfo = (info && info.videos) || {};
  const hasCameraData = Object.keys(videoInfo).length > 0;
  const bad = flags.badWeatherSet(infoDir);
  const badIn = list => list.filter(v => bad.has(v.name)).length;
  const commentMap = flags.commentsOf(infoDir);
  const comments = [];
  const addComments = (list, type, rating) => {
    for (const v of list) {
      const c = commentMap[v.name];
      if (!c) continue;
      const camera = (videoInfo[originalName(v.name)] || {}).source || '';
      comments.push({ video: v.name, type, rating, camera, cause: c.cause, action: c.action, image: c.image ? path.join(infoDir, '.report_images', c.image) : '', badWeather: bad.has(v.name) });
    }
  };

  const perCamera = new Map();
  const allVideos = [];
  const addCamera = (list, kind) => {
    for (const v of list) {
      const cam = (videoInfo[originalName(v.name)] || {}).source || 'Unknown';
      const c = perCamera.get(cam) || { t: 0, f: 0, u: 0, wt: 0, wf: 0, wu: 0 };
      c[kind] += 1;
      if (bad.has(v.name)) c[`w${kind}`] += 1;
      perCamera.set(cam, c);
    }
  };

  const rows = ops.eventFolders(dir).map(d => {
    const t = ops.videosIn(path.join(d, ops.TRUE_ALARM));
    const f = ops.videosIn(path.join(d, ops.FALSE_ALARM));
    const u = ops.videosIn(d);
    allVideos.push(...t, ...f, ...u);
    addCamera(t, 't'); addCamera(f, 'f'); addCamera(u, 'u');
    addComments(t, path.basename(d), 'true'); addComments(f, path.basename(d), 'false'); addComments(u, path.basename(d), 'unrated');
    return { type: path.basename(d), t: t.length, f: f.length, u: u.length, wt: badIn(t), wf: badIn(f), wu: badIn(u) };
  });

  const cameraRows = [...perCamera.entries()]
    .map(([type, c]) => Object.assign({ type }, c));

  let first = null;
  let last = null;
  let cameras = null;
  let cameraHint = null;
  if (info) {
    if (Array.isArray(info.sources) && info.sources.length) {
      cameras = info.sources.length;
      cameraHint = { key: '%@ cameras with events in the report', args: [info.sources.length] };
    }
    first = info.first ? Date.parse(info.first) : null;
    last = info.last ? Date.parse(info.last) : null;
  } else {
    cameraHint = { key: 'No camera info found – please enter the number (re-analyzing the ZIP provides it automatically)', args: [] };
    const dates = allVideos.map(v => v.mtime);
    if (dates.length) { first = Math.min(...dates); last = Math.max(...dates); }
  }
  const days = first != null && last != null ? Math.max(1, Math.ceil((last - first) / 86400000)) : 0;

  return {
    folder: dir, rows, cameraRows, comments, hasCameraData, cameras, cameraHint, first, last, days,
    settings: readJSON(path.join(dir, REPORT_SETTINGS)),
  };
}

function saveSettings(dir, settings) {
  try { fs.writeFileSync(path.join(dir, REPORT_SETTINGS), JSON.stringify(settings, null, 2)); } catch (_) { /* read-only */ }
}

module.exports = { loadReport, saveSettings };
