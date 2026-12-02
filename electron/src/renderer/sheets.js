'use strict';
/* Sheets (modal windows): framework, "Analyze ZIP File" and user guide. */

function openSheet(kind) {
  S.sheet = kind;
  $('sheetBackdrop').hidden = false;
  renderSheet();
}

function closeSheet() {
  S.sheet = null;
  $('sheetBackdrop').hidden = true;
  $('sheet').innerHTML = '';
}

function renderSheet() {
  if (S.sheet === 'sorter') renderSorterSheet();
  else if (S.sheet === 'report') renderReportSheet();
  else if (S.sheet === 'guide') renderGuideSheet();
}

function sheetHead(ic, title, extra = '') {
  return `<div class="sheet-head">${icon(ic)}<h2>${esc(title)}</h2>${extra}<button class="btn" data-close>${esc(T('Close'))}</button></div>`;
}

function bindClose() {
  $('sheet').querySelectorAll('[data-close]').forEach(b => { b.onclick = closeSheet; });
}

// ---------------------------------------------------------------- Analyze ZIP File
function stepRow(n, ic, title, value, detail, done, btnId, disabled) {
  return `<div class="card step-row">
    <div class="step-circle ${done ? 'done' : ''}">${icon(done ? 'check' : ic)}</div>
    <div class="step-text"><div class="cap">${esc(T('Step %@ · %@', n, title))}</div>
      <div class="val ellipsis">${esc(value)}</div>${detail ? `<div class="caption ellipsis" title="${esc(detail)}">${esc(detail)}</div>` : ''}</div>
    <button class="btn lg" id="${btnId}" ${disabled ? 'disabled' : ''}>${esc(T('Choose…'))}</button></div>`;
}

function renderSorterSheet() {
  const s = S.sorter;
  const outBase = s.output || (s.zip ? dirOf(s.zip.path) : null);
  const sheet = $('sheet');
  sheet.style.width = '540px';
  const fmt = s.format || 'cascade';
  sheet.innerHTML = `${sheetHead('zip', T('Analyze ZIP File'))}
    <div class="sheet-body">
      <div class="card" style="display:grid;grid-template-columns:auto 1fr;gap:6px 14px;align-items:center">
        <span class="muted">${esc(T('Report format'))}</span>
        <div class="segmented" id="srFormat">${[['cascade', 'Cascade'], ['flux', 'FLUX']].map(([v, l]) =>
          `<button data-v="${v}" class="${v === fmt ? 'on' : ''}" ${s.running ? 'disabled' : ''}>${l}</button>`).join('')}</div>
        <span></span><span class="caption">${esc(fmt === 'flux'
          ? T('FLUX: report/index.html, AVI videos are converted to MP4')
          : T('Cascade: index.html in the ZIP, MP4 videos'))}</span>
      </div>
      ${stepRow(1, 'zip', T('ZIP file'), s.zip ? base(s.zip.path) : T('No file selected'),
        s.zip ? `${dirOf(s.zip.path)} · ${fmtSize(s.zip.size)}` : '', !!s.zip, 'srZip', s.running)}
      ${stepRow(2, 'folder', T('Destination'), s.output ? base(s.output) : T('Default: next to the ZIP file'),
        outBase ? T('Saves to: %@', joinPath(outBase, 'sorted_videos')) : '', !!s.output, 'srOut', s.running)}
      <div style="display:flex;align-items:center;gap:10px">
        <button class="btn primary lg" id="srStart" ${!s.zip || s.running ? 'disabled' : ''}>${icon('play')}
          ${esc(s.running ? T('Sorting…') : T('Start Sorting'))}</button>
        <button class="btn lg" id="srOpen" ${s.resultDir ? '' : 'disabled'}>${icon('folder')}${esc(T('Open Folder'))}</button>
        <div class="spacer"></div>
        <button class="icon-btn" id="srMore" title="${esc(T('More options'))}">${icon('more', 'lg')}</button>
      </div>
      <div class="card" id="srProgress" ${s.running ? '' : 'hidden'}>
        <div style="display:flex;align-items:center"><b style="font-size:14px">${esc(T('Progress'))}</b><div class="spacer"></div>
          <b class="num" id="srPct" style="color:var(--accent)">${Math.round(s.progress * 100)} %</b></div>
        <div class="progress accent" style="width:100%;margin:10px 0"><div id="srBar" style="width:${s.progress * 100}%"></div></div>
        <div class="caption ellipsis" id="srStatus">${esc(s.status)}</div>
      </div>
      <div class="card" ${S.showLog ? '' : 'hidden'}>
        <div style="display:flex;align-items:center;margin-bottom:8px"><b style="font-size:14px">${esc(T('Log'))}</b><div class="spacer"></div>
          <button class="icon-btn" id="srHideLog" title="${esc(T('Hide log'))}">${icon('x')}</button></div>
        <div class="log-box" id="srLog">${esc(s.logs.join('\n'))}</div>
      </div>
      <div class="caption">${esc(T('This window closes automatically when sorting is done. Sorting keeps running if you close it earlier.'))}</div>
    </div>`;
  bindClose();
  const log = $('srLog');
  if (log) log.scrollTop = log.scrollHeight;
  $('srZip').onclick = async () => {
    const z = await api.openZip(s.zip ? dirOf(s.zip.path) : INFO.downloads);
    if (!z) return;
    s.zip = z;
    s.resultDir = null;
    s.progress = 0;
    s.status = T('Ready');
    addSortLog(T('✅ ZIP file selected: %@', base(z.path)));
    renderSorterSheet();
  };
  $('srOut').onclick = async () => {
    const d = await api.openFolder(T('Choose destination folder'), outBase || INFO.downloads);
    if (!d) return;
    s.output = d;
    addSortLog(T('✅ Destination folder selected: %@', d));
    renderSorterSheet();
  };
  $('srStart').onclick = () => startSort();
  $('srFormat').querySelectorAll('button').forEach(b => {
    b.onclick = () => { s.format = b.dataset.v; api.setSetting('reportFormat', s.format); renderSorterSheet(); };
  });
  $('srOpen').onclick = () => api.openPath(s.resultDir);
  $('srHideLog').onclick = () => setShowLog(false);
  $('srMore').onclick = async () => {
    const id = await api.contextMenu([
      { id: 'log', label: T('Show Log'), type: 'checkbox', checked: S.showLog },
      { type: 'separator' },
      { id: 'debug', label: T('Open Debug Logs') },
    ]);
    if (id === 'log') setShowLog(!S.showLog);
    if (id === 'debug') api.openLogs();
  };
}

function setShowLog(on) {
  S.showLog = on;
  api.setMenuState({ showLog: on });
  if (S.sheet === 'sorter') renderSorterSheet();
}

function addSortLog(line) {
  S.sorter.logs.push(line);
  api.log(`[UI] ${line}`);
  const box = $('srLog');
  if (box) { box.textContent = S.sorter.logs.join('\n'); box.scrollTop = box.scrollHeight; }
}

function updateSortProgress() {
  const s = S.sorter;
  if ($('srPct')) {
    $('srPct').textContent = `${Math.round(s.progress * 100)} %`;
    $('srBar').style.width = `${s.progress * 100}%`;
    $('srStatus').textContent = s.status;
  }
  const h = $('hStep1');
  if (h) h.querySelector('.num').textContent = T('Sorting… %@ %%', Math.round(s.progress * 100));
}

async function startSort() {
  const s = S.sorter;
  if (!s.zip || s.running) return;
  const outBase = s.output || dirOf(s.zip.path);
  const output = joinPath(outBase, 'sorted_videos');
  if (S.player.current && (isUnder(S.player.current, output) || same(S.player.current, output))) stopPlayer();
  closeCategory();
  setRatingMode(false);
  s.running = true;
  s.resultDir = null;
  s.progress = 0;
  s.status = T('Ready');
  addSortLog(T('🚀 Starting sort…'));
  renderHeader();
  if (S.sheet === 'sorter') renderSorterSheet();
  try {
    const r = await api.startSort(s.zip.path, s.output, s.format || 'cascade');
    const total = r.summary.reduce((a, [, n]) => a + n, 0);
    addSortLog(T('✨ Done! Sorted %@ videos:', total));
    for (const [name, n] of r.summary) addSortLog(`   • ${name}: ${n}`);
    addSortLog(`📁 ${r.output}`);
    s.resultDir = r.output;
    S.lastResult = r.output;
    s.running = false;
    renderHeader();
    await setExplorerRoot(r.output);
    if (S.sheet === 'sorter') closeSheet();
    banner('✅ ' + T('Sorted %@ videos into %@ folders', total, r.summary.length));
  } catch (e) {
    const msg = cleanError(e);
    addSortLog(T('❌ Error: %@', msg));
    s.status = T('Error');
    s.running = false;
    renderHeader();
    if (S.sheet === 'sorter') renderSorterSheet();
    api.alert({ type: 'error', title: T('Error'), message: msg });
  }
}

// ---------------------------------------------------------------- guide
function renderGuideSheet() {
  const secs = GUIDE.sections(S.lang, INFO.platform);
  const sc = GUIDE.shortcuts(S.lang, INFO.platform);
  const langSelect = `<select class="inline" id="gdLang">${I18N.LANGUAGES.map(l =>
    `<option value="${l.code}" ${l.code === S.lang ? 'selected' : ''}>${l.name}</option>`).join('')}</select>`;
  const sheet = $('sheet');
  sheet.style.width = '740px';
  sheet.innerHTML = `${sheetHead('book', T('False alarm analyzer Guide'), `<span class="caption">${esc(T('Version %@', INFO.version))}</span>` + langSelect)}
    <div class="sheet-body" style="height:calc(100vh - 160px)">
      ${secs.map(s => `<div class="card guide-sec"><h3>${icon(GUIDE_ICONS[s.icon] || 'info')}${esc(s.title)}</h3>
        ${s.intro ? `<p>${esc(s.intro)}</p>` : ''}<ul>${s.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}
      <div class="card guide-sec"><h3>${icon('keyboard')}${esc(sc.title)}</h3>
        <div class="sc-grid">${sc.list.map(x => `<span class="key">${esc(x.keys)}</span><span>${esc(x.text)}</span>`).join('')}</div></div>
    </div>`;
  bindClose();
  $('gdLang').onchange = e => setLanguage(e.target.value);
}
