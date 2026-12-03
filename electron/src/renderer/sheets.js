'use strict';
/* Sheets (modal windows): framework, "Analyze ZIP File" and user guide. */

function openSheet(kind) {
  S.sheet = kind;
  $('sheetBackdrop').hidden = false;
  renderSheet();
}

function closeSheet() {
  if (S.recording) stopRecording();
  S.sheet = null;
  $('sheetBackdrop').hidden = true;
  $('sheet').innerHTML = '';
}

function renderSheet() {
  if (S.sheet === 'sorter') renderSorterSheet();
  else if (S.sheet === 'report') renderReportSheet();
  else if (S.sheet === 'guide') renderGuideSheet();
  else if (S.sheet === 'settings') renderSettingsSheet();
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
  renderAnalyzeButton();
}

async function startSort() {
  const s = S.sorter;
  if (!s.zip || s.running) return;
  const outBase = s.output || dirOf(s.zip.path);
  const output = joinPath(outBase, 'sorted_videos');
  if (S.player.current && (isUnder(S.player.current, output) || same(S.player.current, output))) stopPlayer();
  closeCategory();
  s.running = true;
  s.resultDir = null;
  s.progress = 0;
  s.status = T('Ready');
  addSortLog(T('🚀 Starting sort…'));
  renderAnalyzeButton();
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
    renderAnalyzeButton();
    await setExplorerRoot(r.output);
    if (S.sheet === 'sorter') closeSheet();
    banner('✅ ' + T('Sorted %@ videos into %@ folders', total, r.summary.length));
  } catch (e) {
    const msg = cleanError(e);
    addSortLog(T('❌ Error: %@', msg));
    s.status = T('Error');
    s.running = false;
    renderAnalyzeButton();
    if (S.sheet === 'sorter') renderSorterSheet();
    api.alert({ type: 'error', title: T('Error'), message: msg });
  }
}

// ---------------------------------------------------------------- guide
/** Guide text → HTML: ⟦Button⟧, ⟨Key⟩ and ⟨@action⟩ (configured shortcut) are shown like in the app. */
function guideText(s) {
  return esc(s)
    .replace(/⟦(.+?)⟧/g, '<span class="g-btn">$1</span>')
    .replace(/⟨@(\w+)⟩/g, (_m, id) => (S.keys[id] ? `<kbd>${esc(keyLabel(id))}</kbd>` : ''))
    .replace(/⟨(.+?)⟩/g, '<kbd>$1</kbd>');
}

function renderGuideSheet() {
  const secs = GUIDE.sections(S.lang, INFO.platform);
  const sc = GUIDE.shortcuts(S.lang, INFO.platform);
  const multi = sc.list[sc.list.length - 1];
  const cur = secs.find(x => x.id === S.guideChapter) || secs[0];
  const idx = secs.indexOf(cur);
  const langSelect = `<select class="inline" id="gdLang">${I18N.LANGUAGES.map(l =>
    `<option value="${l.code}" ${l.code === S.lang ? 'selected' : ''}>${l.name}</option>`).join('')}</select>`;
  const shortcutsHTML = () => {
    const groups = KEYS.GROUPS.map(g => {
      const rows = KEYS.ACTIONS.filter(a => a.group === g.id && S.keys[a.id]).map(a => [keyLabel(a.id), T(a.label)]);
      if (g.id === 'explorer') rows.push([multi.keys, multi.text]);
      return rows.length ? `<div class="g-sc"><h4>${esc(T(g.label))}</h4>${rows.map(([k, t]) => `<div><kbd>${esc(k)}</kbd><span>${esc(t)}</span></div>`).join('')}</div>` : '';
    }).join('');
    return `<div class="g-sc-grid">${groups}</div>
      <div><button class="btn" id="gdKeys">${icon('gear')}${esc(T('Change shortcuts…'))}</button></div>`;
  };
  const shot = cur.shot ? `<figure class="g-shot"><img src="assets/guide/${S.lang}/${cur.shot}.jpg" alt=""
      onerror="if(!this.dataset.f){this.dataset.f=1;this.src='assets/guide/en/${cur.shot}.jpg'}else{this.closest('figure').remove()}"></figure>` : '';
  const sheet = $('sheet');
  sheet.style.width = '1040px';
  sheet.innerHTML = `${sheetHead('book', T('False alarm analyzer Guide'), `<span class="caption">${esc(T('Version %@', INFO.version))}</span>` + langSelect)}
    <div class="guide">
      <nav class="g-nav">${secs.map((x, i) => `<button class="${x === cur ? 'on' : ''}" data-ch="${x.id}">${icon(x.icon)}<span>${esc(x.title)}</span></button>`).join('')}</nav>
      <article class="g-main" id="gdMain">
        <h2>${icon(cur.icon)}${esc(cur.title)}</h2>
        ${cur.lead ? `<p class="g-lead">${guideText(cur.lead)}</p>` : ''}
        ${shot}
        ${cur.steps.length ? `<ol class="g-steps">${cur.steps.map(x => `<li>${guideText(x)}</li>`).join('')}</ol>` : ''}
        ${cur.points.length ? `<ul class="g-points">${cur.points.map(x => `<li>${guideText(x)}</li>`).join('')}</ul>` : ''}
        ${cur.shortcuts ? shortcutsHTML() : ''}
        ${cur.details.length ? `<details class="g-details"><summary>${esc(T('More details'))}</summary><ul>${cur.details.map(x => `<li>${guideText(x)}</li>`).join('')}</ul></details>` : ''}
        <div class="g-pager">
          ${idx > 0 ? `<button class="btn" data-ch="${secs[idx - 1].id}">← ${esc(secs[idx - 1].title)}</button>` : '<span></span>'}
          ${idx < secs.length - 1 ? `<button class="btn primary" data-ch="${secs[idx + 1].id}">${esc(secs[idx + 1].title)} →</button>` : ''}
        </div>
      </article>
    </div>`;
  bindClose();
  $('gdLang').onchange = e => setLanguage(e.target.value);
  sheet.querySelectorAll('[data-ch]').forEach(b => { b.onclick = () => { S.guideChapter = b.dataset.ch; renderGuideSheet(); $('gdMain').scrollTop = 0; }; });
  if ($('gdKeys')) $('gdKeys').onclick = () => openSheet('settings');
}

// ---------------------------------------------------------------- settings
async function setAppearance(mode) {
  SET.appearance = mode;
  await api.setSetting('appearance', mode);
  if (S.sheet === 'settings') renderSettingsSheet();
}

let kbWarning = '';

function renderSettingsSheet() {
  const sheet = $('sheet');
  sheet.style.width = '640px';
  const d = KEYS.defaults(INFO.platform);
  const langSelect = `<select class="inline" id="stLang">${I18N.LANGUAGES.map(l =>
    `<option value="${l.code}" ${l.code === S.lang ? 'selected' : ''}>${l.name}</option>`).join('')}</select>`;
  const groups = KEYS.GROUPS.map(g => `<div class="card kb-group"><h3>${esc(T(g.label))}</h3><div class="kb-grid">
    ${KEYS.ACTIONS.filter(a => a.group === g.id).map(a => {
      const rec = S.recording === a.id;
      const custom = (S.keys[a.id] || '') !== (d[a.id] || '');
      return `<span>${esc(T(a.label))}</span>
        <button class="btn kb-key ${rec ? 'recording' : ''} ${custom && !rec ? 'custom' : ''}" data-kb="${a.id}"
          title="${esc(T('Click and press the new key combination'))}">${esc(rec ? T('Press keys…') : keyLabel(a.id))}</button>
        <button class="icon-btn" data-kbreset="${a.id}" title="${esc(T('Default: %@', KEYS.format(d[a.id], INFO.platform, S.lang)))}"
          ${custom ? '' : 'disabled'}>${icon('refresh')}</button>`;
    }).join('')}</div></div>`).join('');
  sheet.innerHTML = `${sheetHead('gear', T('Settings'))}
    <div class="sheet-body" style="max-height:calc(100vh - 220px)">
      <div class="card settings-form">
        <b>${esc(T('Language'))}</b><div>${langSelect}</div>
        <b>${esc(T('Appearance'))}</b><div>${segmented('stAppearance', [['system', T('System')], ['light', T('Light')], ['dark', T('Dark')]], SET.appearance || 'system')}</div>
        <b>${esc(T('Letterhead'))}</b><div>${segmented('stLetterhead', LETTERHEADS.map(l => [l.id, l.name]), letterhead().id)}
          <div class="caption" style="margin-top:4px">${esc(T('Logo, address, header / footer and accent colour of the PDF reports'))}</div></div>
        <b>${esc(T('Name in report'))}</b>
        <div><input class="field" id="stAuthor" style="width:260px" placeholder="${esc(T('e.g. Max Mustermann'))}" value="${esc(reportAuthor())}">
          <div class="caption" style="margin-top:4px">${esc(T('Shown in the letterhead of the PDF report'))}</div></div>
      </div>
      <div style="display:flex;align-items:baseline;gap:10px"><b style="font-size:15px">${esc(T('Keyboard shortcuts'))}</b>
        <span class="caption">${esc(T('Click a shortcut and press the new keys · Esc cancels · Backspace removes'))}</span></div>
      <div class="kb-warn" id="kbWarn">${esc(kbWarning)}</div>
      ${groups}
    </div>
    <div class="sheet-foot"><button class="btn" id="kbResetAll">${esc(T('Reset all shortcuts'))}</button></div>`;
  bindClose();
  $('stLang').onchange = e => setLanguage(e.target.value);
  $('stLetterhead').querySelectorAll('button').forEach(b => {
    b.onclick = () => { SET.letterhead = b.dataset.v; api.setSetting('letterhead', b.dataset.v); renderSettingsSheet(); };
  });
  $('stAppearance').querySelectorAll('button').forEach(b => { b.onclick = () => setAppearance(b.dataset.v); });
  $('stAuthor').oninput = e => { SET.reportAuthor = e.target.value.trim(); api.setSetting('reportAuthor', SET.reportAuthor); };
  sheet.querySelectorAll('[data-kb]').forEach(b => { b.onclick = () => startRecording(b.dataset.kb); });
  sheet.querySelectorAll('[data-kbreset]').forEach(b => { b.onclick = () => setBinding(b.dataset.kbreset, d[b.dataset.kbreset]); });
  $('kbResetAll').onclick = () => { kbWarning = ''; saveBindings(KEYS.defaults(INFO.platform)); };
}

function startRecording(id) {
  S.recording = id;
  kbWarning = '';
  api.setMenuState({ recording: true });
  renderSettingsSheet();
}

function stopRecording() {
  S.recording = null;
  api.setMenuState({ recording: false });
}

/** keydown while recording a shortcut. Returns true if the event was consumed. */
function handleRecordingKey(e) {
  if (!S.recording) return false;
  e.preventDefault();
  e.stopPropagation();
  const id = S.recording;
  if (e.key === 'Escape') { stopRecording(); renderSettingsSheet(); return true; }
  if ((e.key === 'Backspace' || e.key === 'Delete') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    stopRecording();
    setBinding(id, '');
    return true;
  }
  const acc = KEYS.fromEvent(e, INFO.platform);
  if (!acc) return true; // modifier only – keep waiting
  const action = KEYS.ACTIONS.find(a => a.id === id);
  if (KEYS.RESERVED.map(KEYS.normalize).includes(acc)) {
    kbWarning = T('%@ is reserved by the system.', KEYS.format(acc, INFO.platform, S.lang));
    $('kbWarn').textContent = kbWarning;
    return true;
  }
  if (action.scope === 'menu' && !KEYS.hasModifier(acc)) {
    kbWarning = T('Application shortcuts need %@, Alt or a function key.', isMac() ? '⌘' : (S.lang === 'de' ? 'Strg' : 'Ctrl'));
    $('kbWarn').textContent = kbWarning;
    return true;
  }
  stopRecording();
  setBinding(id, acc);
  return true;
}

function setBinding(id, acc) {
  const next = Object.assign({}, S.keys, { [id]: acc });
  kbWarning = '';
  if (acc) {
    for (const a of KEYS.ACTIONS) {
      if (a.id !== id && KEYS.normalize(next[a.id]) === acc) {
        next[a.id] = '';
        kbWarning = T('%@ was assigned to “%@” – that action now has no shortcut.', KEYS.format(acc, INFO.platform, S.lang), T(a.label));
      }
    }
  }
  saveBindings(next);
}

function saveBindings(map) {
  S.keys = map;
  const d = KEYS.defaults(INFO.platform);
  const custom = Object.fromEntries(Object.entries(map).filter(([k, v]) => v !== d[k]));
  api.setSetting('keybindings', custom);
  renderAll();
}
