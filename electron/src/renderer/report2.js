'use strict';
/* Project Report (extended PDF report): the Teledyne FLIR report design extended by optional content blocks of the
   "Analysis of AID Alerts and Technical Alarms" report (project / document info, revision history, period details,
   false alert findings with still images, technical alarms, missed detections, summary of all periods, appendix).
   Section headings are always English. Fields are saved per sorted folder (report2.json), revisions and the history
   of all periods per project name (app data). */

const R2_SECTIONS = [
  { id: 'project', title: 'Project information', on: true },
  { id: 'document', title: 'Document information', on: true },
  { id: 'toc', title: 'Contents', on: true },
  { id: 'purpose', title: 'Document Purpose', on: true },
  { id: 'revision', title: 'Revision History', on: true },
  { id: 'reference', title: 'Reference Documents', on: false },
  { id: 'procedure', title: 'Analysis Procedure', on: false },
  { id: 'equipment', title: 'Equipment Covered', on: true },
  { id: 'period', title: 'Period details', on: false },
  { id: 'summary2', title: 'AID Alert Summary (detailed table)', on: true },
  { id: 'cameras', title: 'False Alarms per Camera', on: true },
  { id: 'falseAlerts', title: 'False Alerts: Details, Findings and Corrective Actions', on: true },
  { id: 'techSummary', title: 'Technical Alarm Summary', on: true },
  { id: 'techActions', title: 'Technical Alarms: Details, Findings and Corrective Actions', on: true },
  { id: 'missed', title: 'Missed Detections', on: true },
  { id: 'history', title: 'Summary for the Full Reporting Period', on: true },
  { id: 'appendix', title: 'Appendix', on: true },
];

const R2_DEFAULTS = () => ({
  sections: Object.fromEntries(R2_SECTIONS.map(s => [s.id, s.on])),
  project: { name: '', orderNo: '', projectManager: '', salesManager: '' },
  document: { purpose: 'Analysis of AID Detections', date: '', location: '', fileReference: '', recipients: '' },
  purpose: 'This report summarizes the automatic incident detection (AID) events recorded by each camera over the reporting period.\n\nIt is used to classify false alarms and to track the effectiveness of the improvements made.',
  reference: '',
  procedure: '- Retrieve the data for analysis.\n- Analyze the data.\n- Take corrective action.\n- Draft and issue this analysis report.',
  equipment: '',
  period: { dataReviewed: '', activeCameras: '', excludedCameras: '' },
  falseAlerts: '',
  falseAlertImages: true,
  techRows: [],
  techActions: '',
  missed: 'The control room did not identify or report any missed detections during the period.',
  appendix: '',
  revisionComment: '',
});
/** Fields that are carried over to a new folder (same project, next week). */
const R2_CARRY = ['sections', 'project', 'document', 'purpose', 'reference', 'procedure', 'equipment', 'appendix', 'falseAlertImages'];

// ---------------------------------------------------------------- state & persistence
async function openReport2() {
  await loadReport2();
  renderReport2();
}

/** Project Report preview straight from the report sheet (with the saved fields of the dialog). */
async function previewReport2Direct() {
  const b = $('rpPreview2');
  if (b) b.disabled = true;
  try {
    await loadReport2();
    await api.previewPDF2(await report2HTML(nextRevision()));
  } catch (e) { $('rpMsg').textContent = `${T('PDF export failed.')} ${cleanError(e)}`; }
  finally { if (b) b.disabled = false; }
}

async function loadReport2() {
  const r = S.report;
  const res = await api.report2Load(r.folder, '');
  const base = R2_DEFAULTS();
  const last = SET.report2Last || {};
  const data = res.folder || Object.assign(base, Object.fromEntries(R2_CARRY.filter(k => last[k] != null).map(k => [k, last[k]])));
  for (const k of Object.keys(base)) if (data[k] == null) data[k] = base[k];
  data.sections = Object.assign(base.sections, data.sections);
  for (const k of ['project', 'document', 'period']) data[k] = Object.assign(base[k], data[k]);
  if (!data.project.name) data.project.name = r.cameraName || '';
  if (!data.document.date) data.document.date = todayText();
  S.r2 = { data, project: await api.report2Project(data.project.name), timer: null };
}

const todayText = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

function saveReport2() {
  const st = S.r2;
  clearTimeout(st.timer);
  st.timer = setTimeout(async () => {
    await api.report2Save(S.report.folder, st.data);
    const carry = Object.fromEntries(R2_CARRY.map(k => [k, st.data[k]]));
    carry.document = Object.assign({}, carry.document, { date: '' });
    SET.report2Last = carry;
    api.setSetting('report2Last', carry);
  }, 400);
}

const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function setPath(o, p, v) {
  const ks = p.split('.');
  const last = ks.pop();
  ks.reduce((a, k) => a[k], o)[last] = v;
}

// ---------------------------------------------------------------- dialog
function renderReport2() {
  const st = S.r2;
  const d = st.data;
  let el = $('r2Overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'r2Overlay';
    el.className = 'r2-overlay';
    $('sheet').appendChild(el);
  }
  const top = el.querySelector('.r2-body') ? el.querySelector('.r2-body').scrollTop : 0;
  const input = (k, label, ph = '') => `<label class="r2-f"><span>${esc(label)}</span>
    <input class="field" data-k="${k}" value="${esc(getPath(d, k) || '')}" placeholder="${esc(ph)}"></label>`;
  const area = (k, ph = '', rows = 3) => `<textarea class="field r2-area" data-k="${k}" rows="${rows}" placeholder="${esc(ph)}">${esc(getPath(d, k) || '')}</textarea>`;
  const r = S.report;
  const falseComments = r.comments.filter(c => c.rating === 'false');
  const bodies = {
    project: `<div class="r2-grid">${input('project.name', 'Project Name')}${input('project.orderNo', 'Order No.')}
      ${input('project.projectManager', 'Project Manager')}${input('project.salesManager', 'Sales Manager')}</div>
      <div class="caption">${esc(T('Shown as grey info boxes on the first page. The project name also links revisions and the history of all periods.'))}</div>`,
    document: `<div class="r2-grid">${input('document.purpose', 'Document Purpose')}${input('document.date', 'Date')}
      ${input('document.location', 'Location')}${input('document.fileReference', 'File Reference')}${input('document.recipients', 'Recipient(s)', 'CITA, FLIR')}</div>`,
    toc: `<div class="caption">${esc(T('Generated automatically with page numbers.'))}</div>`,
    purpose: area('purpose', '', 3),
    revision: `${st.project.revisions.length ? `<table class="r2-table"><tr><th>Rev.</th><th>Date</th><th>Author</th><th>Comment</th></tr>
      ${st.project.revisions.map(v => `<tr><td>${v.rev}</td><td>${esc(v.date)}</td><td>${esc(v.author)}</td><td>${esc(v.comment)}</td></tr>`).join('')}</table>` : ''}
      ${input('revisionComment', T('Comment for the new revision'), nextRevision().comment)}
      <div class="caption">${esc(T('Every export adds a revision (number, date, your name) automatically.'))}</div>`,
    reference: `${area('reference', 'e.g. Specification: … – minimum detection rate 95 %, false alerts ≤ 0.25 / day / camera …', 4)}
      <div class="caption">${esc(T('The target false alarm rates of the report are listed automatically.'))}</div>`,
    procedure: area('procedure', '', 4),
    equipment: `<div class="caption">${esc(T('Automatic: number of cameras and cameras with events.'))}</div>${area('equipment', 'e.g. AID server: …', 2)}`,
    period: `<div class="r2-grid">${input('period.dataReviewed', 'Data reviewed', 'Link / file')}${input('period.activeCameras', 'Cameras deployed', 'e.g. 16 of the 24 cameras are currently deployed.')}
      ${input('period.excludedCameras', 'Excluded cameras', 'e.g. Camera 2400 is excluded because …')}</div>`,
    cameras: `<div class="caption">${esc(r.hasCameraData ? T('Table and chart per camera, sorted by false alarms.') : T('No camera data for this folder.'))}</div>`,
    summary2: `<div class="caption">${esc(T('Additional table per event type: alarms, true / false, true alarms transmitted (%), FA/day/camera (green / red against the target).'))}</div>`,
    falseAlerts: `${area('falseAlerts', 'General findings and corrective actions …', 3)}
      <label class="check"><input type="checkbox" data-k="falseAlertImages" ${d.falseAlertImages ? 'checked' : ''}>${esc(T('Include still images'))}</label>
      <div class="caption">${esc(T('%@ false alarms with comment (Cause / Action), %@ with still image – camera button below the video.', falseComments.length, falseComments.filter(c => c.image).length))}</div>`,
    techSummary: `<table class="r2-table"><tr><th>${esc(T('Camera'))}</th><th>${esc(T('Errors'))}</th><th>${esc(T('Description'))}</th><th></th></tr>
      ${d.techRows.map((t, i) => `<tr><td><input class="field" data-k="techRows.${i}.camera" value="${esc(t.camera)}"></td>
        <td><input class="field num" style="width:70px" data-k="techRows.${i}.count" value="${esc(t.count)}"></td>
        <td><input class="field" style="width:100%" data-k="techRows.${i}.description" value="${esc(t.description)}"></td>
        <td><button class="icon-btn" data-del="${i}" title="${esc(T('Remove'))}">${icon('x')}</button></td></tr>`).join('')}</table>
      <button class="btn" id="r2AddTech">${esc(T('Add row'))}</button>`,
    techActions: area('techActions', '', 3),
    missed: area('missed', '', 2),
    history: `${historyRows().length ? `<table class="r2-table"><tr><th>${esc(T('Period'))}</th><th>${esc(T('Cameras'))}</th><th>${esc(T('Days'))}</th><th>FA/day/camera</th><th></th></tr>
      ${historyRows().map(h => `<tr><td>${esc(h.period)}${h.current ? ` <span class="caption">(${esc(T('this report'))})</span>` : ''}</td><td>${h.cameras}</td><td>${h.days}</td>
        <td>${f3(h.all)}</td><td>${h.current ? '' : `<button class="icon-btn" data-hdel="${esc(h.period)}" title="${esc(T('Remove'))}">${icon('x')}</button>`}</td></tr>`).join('')}</table>` : ''}
      <div class="caption">${esc(T('Every export saves the results of its period for project “%@”.', d.project.name || '–'))}</div>`,
    appendix: area('appendix', 'e.g. release notes, cameras replaced …', 3),
  };
  el.innerHTML = `<div class="r2-panel">
    <div class="sheet-head"><span style="color:var(--accent)">${icon('pdf', 'lg')}</span><h2 style="flex:none">${esc(T('Project Report'))}</h2>
      <span class="caption">${esc(T('Your report design plus optional content blocks'))}</span><div class="spacer"></div>
      <button class="btn" id="r2Close">${esc(T('Close'))}</button></div>
    <div class="r2-body">${R2_SECTIONS.map(s => `<div class="card r2-card ${d.sections[s.id] ? '' : 'off'}">
      <label class="check r2-title"><input type="checkbox" data-sec="${s.id}" ${d.sections[s.id] ? 'checked' : ''}>${esc(s.title)}</label>
      <div class="r2-content">${bodies[s.id]}</div></div>`).join('')}</div>
    <div class="sheet-foot"><span class="caption" id="r2Msg" style="flex:1"></span>
      <button class="btn lg" id="r2Preview">${icon('eye')}${esc(T('PDF Preview'))}</button>
      <button class="btn primary lg" id="r2Export">${icon('pdf')}${esc(T('Export PDF…'))}</button></div></div>`;
  el.querySelector('.r2-body').scrollTop = top;

  el.querySelectorAll('[data-sec]').forEach(cb => {
    cb.onchange = () => { d.sections[cb.dataset.sec] = cb.checked; cb.closest('.r2-card').classList.toggle('off', !cb.checked); saveReport2(); };
  });
  el.querySelectorAll('[data-k]').forEach(inp => {
    const ev = inp.type === 'checkbox' ? 'onchange' : 'oninput';
    inp[ev] = () => {
      setPath(d, inp.dataset.k, inp.type === 'checkbox' ? inp.checked : inp.value);
      saveReport2();
      if (inp.dataset.k === 'project.name') refreshProject();
    };
  });
  el.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { d.techRows.splice(+b.dataset.del, 1); saveReport2(); renderReport2(); }; });
  el.querySelectorAll('[data-hdel]').forEach(b => {
    b.onclick = async () => { st.project = await api.report2RemoveHistory(d.project.name, b.dataset.hdel) || st.project; renderReport2(); };
  });
  $('r2AddTech').onclick = () => { d.techRows.push({ camera: '', count: '', description: '' }); saveReport2(); renderReport2(); };
  $('r2Close').onclick = () => closeReport2();
  $('r2Preview').onclick = () => runReport2(false);
  $('r2Export').onclick = () => runReport2(true);
}

let r2ProjectTimer = null;
function refreshProject() {
  clearTimeout(r2ProjectTimer);
  r2ProjectTimer = setTimeout(async () => {
    S.r2.project = await api.report2Project(S.r2.data.project.name);
    const ae = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    renderReport2();
    if (ae) { const inp = document.querySelector(`#r2Overlay [data-k="${ae}"]`); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
  }, 500);
}

function closeReport2() {
  const el = $('r2Overlay');
  if (el) el.remove();
}

async function runReport2(doExport) {
  const msg = $('r2Msg');
  const btn = $(doExport ? 'r2Export' : 'r2Preview');
  btn.disabled = true;
  msg.textContent = T('Creating PDF…');
  try {
    const rev = nextRevision();
    const html = await report2HTML(rev);
    if (!doExport) { await api.previewPDF2(html); msg.textContent = ''; return; }
    const file = await api.exportPDF2(html, dirOf(S.report.folder));
    if (!file) { msg.textContent = ''; return; }
    S.r2.project = await api.report2Commit(S.r2.data.project.name, S.r2.data.sections.revision ? rev : null, currentSnapshot());
    S.r2.data.revisionComment = '';
    saveReport2();
    renderReport2();
    $('r2Msg').textContent = T('Saved: %@', base(file));
  } catch (e) {
    msg.textContent = `${T('PDF export failed.')} ${cleanError(e)}`;
  } finally { if (btn.isConnected) btn.disabled = false; }
}

// ---------------------------------------------------------------- data for revisions / history
function nextRevision() {
  const revs = S.r2.project.revisions;
  const rev = (revs.length ? Math.max(...revs.map(v => +v.rev || 0)) : 0) + 1;
  const period = periodText() ? periodText().replace(/ \d{1,2}:\d{2}/g, '') : '';
  const comment = (S.r2.data.revisionComment || '').trim()
    || (rev === 1 ? `Created${period ? ` – data from ${period}` : ''}` : `Added data${period ? ` from ${period}` : ''}`);
  return { rev, date: todayText(), author: reportAuthor(), comment };
}

function currentSnapshot() {
  const r = S.report;
  return {
    period: periodText() ? periodText().replace(/ \d{1,2}:\d{2}/g, '') : r.folder,
    from: r.first, to: r.last, cameras: r.cameras, days: r.days,
    rows: r.rows.map(x => ({ type: x.type, f: x.f, rate: rate(x.f), target: rowTarget(x) })),
    all: rate(sum(r.rows).f),
  };
}

function historyRows() {
  const cur = Object.assign(currentSnapshot(), { current: true });
  return S.r2.project.history.filter(h => h.period !== cur.period).concat(cur).sort((a, b) => (a.from || 0) - (b.from || 0));
}

// ---------------------------------------------------------------- PDF building blocks
/** Plain text → HTML: paragraphs, "- " / "• " lists and links. */
function textHTML(s) {
  const link = t => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  const out = [];
  let list = [];
  const flush = () => { if (list.length) { out.push(`<ul>${list.map(l => `<li>${link(l)}</li>`).join('')}</ul>`); list = []; } };
  for (const line of String(s || '').split('\n')) {
    const m = line.match(/^\s*[-•➢>]\s+(.*)$/);
    if (m) { list.push(m[1]); continue; }
    flush();
    out.push(line.trim() ? `<p>${link(line)}</p>` : '<p class="gap"></p>');
  }
  flush();
  return out.join('');
}

const rateCell = (v, target) => {
  const cls = target == null || v == null ? '' : v <= target + 1e-12 ? 'ok' : 'bad';
  return `<td class="fa ${cls}">${v == null ? '–' : v.toFixed(2)}</td>`;
};

/** Detailed table per event type (layout of the colleague's report, in the Teledyne FLIR colours). */
function summary2HTML() {
  const r = S.report;
  const rows = [];
  for (const x of r.rows) {
    const rated = x.t + x.f;
    rows.push(`<tr class="tot"><td>${esc(x.type)} – alarms</td><td>${x.t + x.f + x.u}</td></tr>`,
      `<tr class="t"><td>True alarms</td><td>${x.t}</td></tr>`,
      `<tr class="f"><td>False alarms</td><td>${x.f}</td></tr>`,
      `<tr class="p"><td>True alarms transmitted (%)</td><td>${rated ? ((100 * x.t) / rated).toFixed(1) : '–'}</td></tr>`);
    if (x.u) rows.push(`<tr class="u"><td>Unrated</td><td>${x.u}</td></tr>`);
  }
  rows.push(`<tr class="c"><td>Camera count</td><td>${r.cameras}</td></tr>`, `<tr class="c"><td>Number of days</td><td>${r.days}</td></tr>`);
  for (const x of r.rows) rows.push(`<tr><td>FA/day/camera – ${esc(x.type)}</td>${rateCell(rate(x.f), rowTarget(x))}</tr>`);
  const s = evalSummary();
  const allCls = !s.evaluated ? '' : s.ok === s.evaluated ? 'ok' : 'bad';
  rows.push(`<tr class="all"><td>FA/day/camera – All cameras</td><td class="fa ${allCls}">${rate(sum(r.rows).f) == null ? '–' : rate(sum(r.rows).f).toFixed(2)}</td></tr>`);
  return `<table class="r2-sum"><thead><tr><th>Site</th><th>${esc(S.r2.data.document.location || S.r2.data.project.name || '')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function historyHTML() {
  const tables = historyRows().map(h => `<table class="r2-sum small"><thead><tr><th colspan="2">${esc(h.period)}</th></tr></thead><tbody>
    <tr class="c"><td>Camera count</td><td>${h.cameras}</td></tr><tr class="c"><td>Number of days</td><td>${h.days}</td></tr>
    ${h.rows.map(x => `<tr><td>FA/day/camera – ${esc(x.type)}</td>${rateCell(x.rate, x.target)}</tr>`).join('')}
    <tr class="all"><td>FA/day/camera – All cameras</td><td class="fa">${h.all == null ? '–' : h.all.toFixed(2)}</td></tr></tbody></table>`);
  return `<div class="r2-hist">${tables.join('')}</div>`;
}

function falseAlertsHTML(d) {
  const list = S.report.comments.filter(c => c.rating === 'false');
  const byType = new Map();
  for (const c of list) { if (!byType.has(c.type)) byType.set(c.type, []); byType.get(c.type).push(c); }
  const items = [...byType.entries()].map(([type, cs]) => `<h4>${esc(type)} – ${cs.length} false alarm${cs.length > 1 ? 's' : ''}</h4>
    ${cs.map(c => `<div class="r2-finding"><div><b>${c.camera ? `Camera ${esc(c.camera)}` : esc(c.video)}</b>${c.camera ? ` <span class="c-muted">· ${esc(c.video)}</span>` : ''}</div>
      ${c.cause ? `<div><span class="lbl">Cause:</span> ${esc(c.cause)}</div>` : ''}${c.action ? `<div><span class="lbl">Action:</span> ${esc(c.action)}</div>` : ''}
      ${d.falseAlertImages && c.image ? `<img src="${fileUrl(c.image)}">` : ''}</div>`).join('')}`).join('');
  return `${textHTML(d.falseAlerts)}${items}`;
}

/** The extended report is always English (like the colleague's report); the app language is restored afterwards. */
async function report2HTML(rev) {
  const lang = I18N.getLanguage();
  I18N.setLanguage('en');
  try { return buildReport2HTML(rev); } finally { I18N.setLanguage(lang); }
}

function buildReport2HTML(rev) {
  const r = S.report;
  const d = S.r2.data;
  const on = id => d.sections[id];
  const toc = [];
  let n = 0;
  let sub = 0;
  const h2 = (title, cls = '') => { n += 1; sub = 0; const id = `h${toc.length + 1}`; toc.push({ id, num: `${n}`, title, level: 1 });
    return `<h2 class="${cls}">${n} ${esc(title)}<span class="toc-mark">⟦${id}⟧</span></h2>`; };
  const h3 = title => { sub += 1; const id = `h${toc.length + 1}`; toc.push({ id, num: `${n}.${sub}`, title, level: 2 });
    return `<h3>${n}.${sub} ${esc(title)}<span class="toc-mark">⟦${id}⟧</span></h3>`; };

  const box = (k, v) => `<div class="ci-box"><div class="k">${esc(k)}</div><div class="v">${esc(v || '–').replace(/\n/g, '<br>')}</div></div>`;
  const projectBoxes = on('project') ? [box('Project Name', d.project.name), box('Order No.', d.project.orderNo),
    box('Project Manager', d.project.projectManager), box('Sales Manager', d.project.salesManager)] : [];
  const stdBoxes = [box(T('Period'), (periodText() || '–').replace(' – ', ' –\n')),
    box(T('Camera type'), `${modelTitle()} · ${T(EVAL.SENSOR_TITLES[r.sensor])} · ${T(EVAL.SITE_TITLES[r.site])}`),
    box(T('Number of cameras'), r.cameras), box(T('Days'), r.days)];
  const docTable = on('document') ? `<table class="r2-doc">${[['Document Purpose', d.document.purpose], ['Date', d.document.date],
    ['Location', d.document.location], ['File Reference', d.document.fileReference], ['Recipient(s)', d.document.recipients]]
    .map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td>${esc(v || '–').replace(/,\s*/g, '<br>')}</td></tr>`).join('')}</table>` : '';

  // body sections (numbering in this order; TOC is built while generating)
  const parts = [];
  if (on('purpose')) parts.push(h2('Document Purpose', 'page-break') + textHTML(d.purpose));
  const firstBreak = () => (parts.length ? '' : 'page-break');
  if (on('revision')) {
    const revs = S.r2.project.revisions.concat(rev ? [rev] : []);
    parts.push(h2('Revision History', firstBreak()) + `<table class="r2-grid-t"><thead><tr><th>Rev.</th><th>Date</th><th>Author</th><th>Comments</th></tr></thead>
      <tbody>${revs.map(v => `<tr><td>${v.rev}</td><td>${esc(v.date)}</td><td>${esc(v.author)}</td><td>${esc(v.comment)}</td></tr>`).join('')}</tbody></table>`);
  }
  if (on('reference')) {
    const targets = EVAL.INCIDENTS.map(inc => [inc, targetFor(inc)]).filter(([, t]) => t != null);
    parts.push(h2('Reference Documents', firstBreak()) + textHTML(d.reference)
      + (targets.length ? `<p><b>Target false alarm rate (FA/day/camera)</b> – ${esc(setupText())}</p>
        <ul>${targets.map(([inc, t]) => `<li>${esc(T(EVAL.INCIDENT_TITLES[inc]))}: ${t}</li>`).join('')}</ul>` : ''));
  }
  if (on('procedure')) parts.push(h2('Analysis Procedure', firstBreak()) + textHTML(d.procedure));
  if (on('equipment')) {
    const cams = [...new Set(r.cameraRows.map(c => c.type))].filter(c => c && c !== 'Unknown');
    parts.push(h2('Equipment Covered', firstBreak()) + `<table class="r2-grid-t narrow"><tbody>
      <tr><td>Number of cameras</td><td>${r.cameras}</td></tr>${cams.length ? `<tr><td>Cameras with events</td><td>${cams.length}: ${esc(cams.join(', '))}</td></tr>` : ''}
      <tr><td>Camera type</td><td>${esc(setupText())}${r.cameraName ? ` · ${esc(r.cameraName)}` : ''}</td></tr></tbody></table>` + textHTML(d.equipment));
  }
  // period block
  const period = periodText() ? periodText().replace(/ \d{1,2}:\d{2}/g, '') : '';
  let block = h2(`Data from ${period || '–'}`, 'page-break');
  if (on('period')) block += textHTML([d.period.dataReviewed && `Data reviewed: ${d.period.dataReviewed}`, d.period.activeCameras, d.period.excludedCameras].filter(Boolean).join('\n'));
  block += h3('AID Alert Summary') + eventSectionHTML(640) + (on('summary2') ? summary2HTML() : '');
  if (r.hasCameraData && on('cameras')) block += h3('False Alarms per Camera') + cameraSectionHTML(640, T('Videos per camera'));
  if (on('falseAlerts')) block += h3('False Alerts: Details, Findings and Corrective Actions') + falseAlertsHTML(d);
  if (on('techSummary')) {
    const rows = d.techRows.filter(t => t.camera || t.count || t.description);
    block += h3('Technical Alarm Summary') + (rows.length ? `<table class="r2-grid-t"><thead><tr><th>Camera</th><th>Errors</th><th>Description</th></tr></thead>
      <tbody>${rows.map(t => `<tr><td>${esc(t.camera)}</td><td>${esc(t.count)}</td><td>${esc(t.description)}</td></tr>`).join('')}</tbody></table>` : '<p>No technical alarms.</p>');
  }
  if (on('techActions')) block += h3('Technical Alarms: Details, Findings and Corrective Actions') + (textHTML(d.techActions) || '<p>No action.</p>');
  if (on('missed')) block += h3('Missed Detections') + textHTML(d.missed);
  parts.push(block);
  if (on('history')) parts.push(h2('Summary for the Full Reporting Period', 'page-break') + historyHTML());
  if (on('appendix')) parts.push(h2('Appendix', 'page-break') + textHTML(d.appendix));

  const tocHTML = on('toc') ? `<div class="r2-toc"><div class="ci-title">Contents</div>${toc.map(t => `<div class="l${t.level}">
    <span class="num">${t.num}</span><span class="t">${esc(t.title)}</span><span class="dots"></span><span data-toc="${t.id}">00</span></div>`).join('')}</div>` : '';
  const title = 'False Alarm Analysis Report';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc([title, d.project.name].filter(Boolean).join(' – '))}</title>
    <style>${pdfCSS()}${r2CSS()}</style></head><body>
    ${letterheadHTML()}
    <div class="ci-title">${esc(title)}</div>
    ${d.project.name || r.cameraName ? `<div class="ci-project">${esc(d.project.name || r.cameraName)}</div>` : ''}
    <div class="ci-date">${esc(d.document.date || todayText())}${rev && on('revision') ? ` · Rev. ${rev.rev}` : ''}</div>
    ${projectBoxes.length ? `<div class="ci-boxes">${projectBoxes.join('')}</div>` : ''}
    <div class="ci-boxes">${stdBoxes.join('')}</div>
    ${docTable}
    ${tocHTML}
    ${parts.join('')}
  </body></html>`;
}

const r2CSS = () => `
  .toc-mark { font-size: 1px; color: #fff; }
  h3 { font-size: 11.5px; margin: 16px 0 6px; color: #1d1d1f; }
  h4 { font-size: 10.5px; margin: 12px 0 4px; }
  p { margin: 0 0 4px; line-height: 1.45; } p.gap { height: 6px; margin: 0; }
  ul { margin: 2px 0 8px; padding-left: 18px; line-height: 1.45; }
  a { color: #1f5596; }
  .r2-doc { border-collapse: collapse; width: 100%; margin: 4px 0 10px; font-size: 9.5pt; }
  .r2-doc td { padding: 5px 8px; border-top: 0.5pt solid ${CI.green}; background: ${CI.box}; vertical-align: top; }
  .r2-doc td.k { width: 34%; color: ${CI.text}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; font-size: 7pt; }
  .r2-doc tr + tr td { border-top: 2px solid #fff; }
  .r2-toc { margin-top: 14px; break-inside: avoid; }
  .r2-toc > div { display: flex; align-items: baseline; gap: 6px; font-size: 10px; padding: 2px 0; }
  .r2-toc .l1 { font-weight: 600; margin-top: 4px; } .r2-toc .l2 { padding-left: 18px; color: #333; }
  .r2-toc .num { min-width: 22px; } .r2-toc .dots { flex: 1; border-bottom: 1px dotted #aaa; transform: translateY(-3px); }
  table.r2-grid-t { border-collapse: collapse; width: 100%; margin: 6px 0 10px; font-size: 9.5px; }
  table.r2-grid-t th { text-align: left; font-size: 8.5px; color: #6e6e73; border-bottom: 1px solid #ddd; padding: 3px 6px; }
  table.r2-grid-t td { padding: 4px 6px; border-bottom: 0.5pt solid #eee; vertical-align: top; }
  table.r2-grid-t.narrow { width: auto; } table.r2-grid-t.narrow td:first-child { color: #6e6e73; padding-left: 0; }
  table.r2-sum { border-collapse: collapse; margin: 12px 0 6px; font-size: 9.5px; min-width: 300px; break-inside: avoid; }
  table.r2-sum th { background: ${CI.grey}; color: #fff; text-align: left; padding: 4px 8px; }
  table.r2-sum td { padding: 3px 8px; border-bottom: 1px solid #fff; background: ${CI.box}; }
  table.r2-sum td:last-child { text-align: right; min-width: 70px; font-variant-numeric: tabular-nums; }
  table.r2-sum tr.tot td { font-weight: 700; background: #e6e8e7; }
  table.r2-sum tr.t td { background: #e3f4e8; } table.r2-sum tr.f td { background: #fdecea; }
  table.r2-sum tr.c td { background: #e8eef8; } table.r2-sum tr.all td { font-weight: 700; }
  table.r2-sum td.fa.ok { background: #bfe8cb; color: #12672a; font-weight: 700; } table.r2-sum td.fa.bad { background: #f7c4bf; color: #a3170e; font-weight: 700; }
  table.r2-sum.small { min-width: 0; width: 100%; margin: 0; }
  .r2-hist { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; }
  .r2-finding { margin: 4px 0 10px; padding: 6px 8px; border-left: 2pt solid ${CI.green}; background: ${CI.box}; break-inside: avoid; }
  .r2-finding .lbl { color: ${CI.text}; font-weight: 700; }
  .r2-finding img { display: block; max-width: 95mm; max-height: 55mm; margin-top: 6px; border-radius: 2px; }`;
