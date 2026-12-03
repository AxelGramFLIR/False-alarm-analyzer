'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (ch, ...a) => ipcRenderer.invoke(ch, ...a);

contextBridge.exposeInMainWorld('api', {
  info: () => invoke('app:info'),
  getSettings: () => invoke('settings:get'),
  setSetting: (k, v) => invoke('settings:set', k, v),
  setMenuState: s => invoke('menu:state', s),
  log: m => invoke('log', m),
  openLogs: () => invoke('logs:open'),

  openZip: dir => invoke('dialog:openZip', dir),
  openFolder: (title, dir) => invoke('dialog:openFolder', title, dir),
  alert: o => invoke('ui:alert', o),
  contextMenu: items => invoke('ui:contextMenu', items),

  list: (dir, sort) => invoke('fs:list', dir, sort),
  isDir: p => invoke('fs:isDir', p),
  exists: p => invoke('fs:exists', p),
  parent: p => invoke('fs:parent', p),
  categoryFor: p => invoke('fs:categoryFor', p),
  hasClassFolders: p => invoke('fs:hasClassFolders', p),
  createClassFolders: p => invoke('fs:createClassFolders', p),
  transfer: (paths, dir) => invoke('fs:transfer', paths, dir),
  classify: (paths, asTrue) => invoke('fs:classify', paths, asTrue),
  undo: moves => invoke('fs:undo', moves),
  unrated: (root, sort) => invoke('fs:unrated', root, sort),
  ratingCounts: root => invoke('fs:ratingCounts', root),
  badWeather: p => invoke('flags:badWeather', p),
  comment: p => invoke('flags:comment', p),
  setComment: (p, c) => invoke('flags:setComment', p, c),
  setBadWeather: (paths, value) => invoke('flags:setBadWeather', paths, value),
  guessFolder: (root, last) => invoke('fs:guessFolder', root, last),
  join: (base, ...parts) => invoke('fs:pathFor', base, ...parts),
  showItems: paths => invoke('shell:showItems', paths),
  openPath: p => invoke('shell:openPath', p),

  startSort: (zip, outputBase, format) => invoke('sort:start', zip, outputBase, format),
  loadReport: dir => invoke('report:load', dir),
  saveReportSettings: (dir, s) => invoke('report:saveSettings', dir, s),
  exportExcel: (model, dir) => invoke('export:excel', model, dir),
  exportPDF: (html, dir) => invoke('export:pdf', html, dir),
  previewPDF: html => invoke('preview:pdf', html),
  exportPDF2: (html, dir) => invoke('export:pdf2', html, dir),
  previewPDF2: html => invoke('preview:pdf2', html),
  previewHTML: (html, title) => invoke('preview:html', html, title),
  report2Load: (dir, project) => invoke('report2:load', dir, project),
  report2Save: (dir, data) => invoke('report2:save', dir, data),
  report2Project: name => invoke('report2:project', name),
  report2Commit: (name, revision, snapshot) => invoke('report2:commit', name, revision, snapshot),
  report2RemoveHistory: (name, period) => invoke('report2:removeHistory', name, period),
  saveSnapshot: (video, rect) => invoke('snapshot:save', video, rect),
  snapshotPath: (root, name) => invoke('snapshot:path', root, name),

  /** Real path of a file dropped from the Finder / File Explorer. */
  pathForFile: file => { try { return webUtils.getPathForFile(file); } catch (_) { return null; } },

  on: (channel, fn) => {
    const allowed = ['menu', 'sort:progress', 'sort:log'];
    if (!allowed.includes(channel)) return;
    ipcRenderer.on(channel, (_e, ...a) => fn(...a));
  },
});
