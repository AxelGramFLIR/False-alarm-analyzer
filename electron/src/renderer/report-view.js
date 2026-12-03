'use strict';
/* Report sheet: settings, evaluation against targets, tables, charts, Excel and PDF export. */

// ---------------------------------------------------------------- model
async function openReport() {
  const folder = await api.guessFolder(S.explorer.root, S.lastResult);
  await loadReport(folder);
  api.log(`[REPORT] folder=${S.report.folder} rows=${S.report.rows.length}`);
  openSheet('report');
}

async function loadReport(folder) {
  const d = await api.loadReport(folder);
  const own = d.settings || null;
  const s = own || SET.lastReportSettings || {};
  S.report = Object.assign(d, {
    grouping: 'eventType',
    cameraModel: s.cameraModel || 'ai',
    sensor: s.sensor || 'visual',
    site: s.site || 'tunnel',
    cameraName: s.cameraName || '',
    cameras: own && own.cameras > 0 ? own.cameras : (d.cameras != null ? d.cameras : (SET.reportCameras || 0)),
    days: own && own.days > 0 ? own.days : d.days,
    message: d.rows.length ? null : 'No event type folders with videos were found in this folder.',
    showTargets: false,
    allRows: d.rows,
    allCameraRows: d.cameraRows,
    badWeather: sum(d.rows.map(x => ({ t: x.wt, f: x.wf, u: x.wu }))),
  });
  applyWeatherFilter();
}

/** Rows used for all calculations: with or without the videos marked as bad weather. */
function applyWeatherFilter() {
  const r = S.report;
  const strip = x => (S.includeBadWeather ? { ...x } : { ...x, t: x.t - x.wt, f: x.f - x.wf, u: x.u - x.wu });
  r.rows = r.allRows.map(strip);
  const collator = new Intl.Collator(undefined, { numeric: true });
  r.cameraRows = r.allCameraRows.map(strip).filter(x => x.t + x.f + x.u > 0)
    .sort((a, b) => (a.f !== b.f ? b.f - a.f : collator.compare(a.type, b.type)));
}
const badWeatherCount = () => { const b = S.report.badWeather; return b.t + b.f + b.u; };
function badWeatherText() {
  const n = badWeatherCount();
  return T(S.includeBadWeather ? '%@ videos with bad weather – included in the calculation' : '%@ videos with bad weather – excluded from the calculation', n);
}

let saveTimer = null;
function saveReportSettings() {
  const r = S.report;
  const dict = { cameraModel: r.cameraModel, cameraName: r.cameraName, sensor: r.sensor, site: r.site, cameras: r.cameras, days: r.days };
  SET.lastReportSettings = dict;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    api.setSetting('lastReportSettings', dict);
    api.setSetting('reportCameras', r.cameras);
    api.saveReportSettings(r.folder, dict);
  }, 300);
}

const sum = rows => rows.reduce((a, r) => ({ type: 'Total', t: a.t + r.t, f: a.f + r.f, u: a.u + r.u }), { type: 'Total', t: 0, f: 0, u: 0 });
const share = r => (r.t + r.f ? r.f / (r.t + r.f) : null);
const rate = f => (S.report.cameras > 0 && S.report.days > 0 ? f / (S.report.cameras * S.report.days) : null);
const cameraRate = f => (S.report.days > 0 ? f / S.report.days : null);

const targetKey = inc => `${S.report.cameraModel}|${S.report.site}|${S.report.sensor}|${inc}`;
const defaultTargetFor = inc => EVAL.defaultTarget(inc, S.report.site, S.report.sensor, S.report.cameraModel);
function targetFor(inc) {
  const v = S.targets[targetKey(inc)];
  if (v !== undefined) return v < 0 ? null : v;
  return defaultTargetFor(inc);
}
const isCustomTarget = inc => S.targets[targetKey(inc)] !== undefined;
function rowTarget(row) {
  const inc = EVAL.incidentFromEventType(row.type);
  return inc ? targetFor(inc) : null;
}
function evaluation(row) {
  const t = rowTarget(row);
  if (t == null) return 'noTarget';
  const r = rate(row.f);
  if (r == null) return 'noData';
  return r <= t + 1e-12 ? 'ok' : 'exceeded';
}
function evalSummary() {
  const ev = S.report.rows.map(evaluation).filter(e => e === 'ok' || e === 'exceeded');
  return { ok: ev.filter(e => e === 'ok').length, evaluated: ev.length };
}
function overallText() {
  const s = evalSummary();
  if (!s.evaluated) return T('No targets defined for these event types.');
  if (s.ok === s.evaluated) return T('✅ All %@ event types with a target are within the target false alarm rate.', s.evaluated);
  return T('❌ %@ of %@ event types exceed the target false alarm rate.', s.evaluated - s.ok, s.evaluated);
}
const modelTitle = () => (EVAL.CAMERA_MODELS.find(m => m.id === S.report.cameraModel) || {}).title || 'AI';
const setupText = () => `${modelTitle()} · ${T(EVAL.SENSOR_TITLES[S.report.sensor])} · ${T(EVAL.SITE_TITLES[S.report.site])}`;
const periodText = () => (S.report.first != null ? `${fmtDate(S.report.first)} – ${fmtDate(S.report.last)}` : null);
const f3 = v => (v == null ? '–' : v.toFixed(3));
const pct = v => (v == null ? '–' : `${(v * 100).toFixed(1)} %`);

// ---------------------------------------------------------------- html building blocks (UI + PDF)
function evalBannerHTML() {
  const r = S.report;
  const s = evalSummary();
  const cls = !s.evaluated ? 'none' : s.ok === s.evaluated ? 'ok' : 'bad';
  const prelim = r.rows.length && sum(r.rows).u > 0 && s.evaluated
    ? `<div class="warn">${esc(T('Preliminary – %@ videos are not rated yet.', sum(r.rows).u))}</div>` : '';
  return `<div class="eval-banner ${cls}"><div class="h"><b>${esc(T('Overall evaluation'))}</b>
      <span class="caption">${esc(T('Targets: %@', setupText()))}${r.cameraName ? ' · ' + esc(r.cameraName) : ''}</span></div>
    <div class="res">${esc(overallText())}</div>${prelim}</div>`;
}

function evalCell(row) {
  const e = evaluation(row);
  if (e === 'ok') return `<span class="c-true">✅ ${esc(T('OK'))}</span>`;
  if (e === 'exceeded') {
    const factor = rate(row.f) / Math.max(rowTarget(row), 1e-9);
    return `<span class="c-false">❌ ${esc(T('Exceeded'))} (${factor.toFixed(1)}×)</span>`;
  }
  if (e === 'noTarget') return `<span class="c-muted">${esc(T('No target'))}</span>`;
  return '<span class="c-muted">–</span>';
}

function tableHTML({ firstCol, rows, rateTitle, rateFn, totalRate, withEval }) {
  const tot = sum(rows);
  const head = [firstCol, T('True'), T('False'), T('Unrated'), T('Total'), T('False alarm share'), rateTitle]
    .concat(withEval ? [T('Target'), T('Evaluation')] : []);
  const s = evalSummary();
  const line = (r, total) => `<tr class="${total ? 'total' : ''}">
    <td>${esc(total ? T('Total') : r.type)}</td><td class="c-true">${r.t}</td><td class="c-false">${r.f}</td>
    <td class="c-muted">${r.u}</td><td>${r.t + r.f + r.u}</td><td>${pct(share(r))}</td><td>${f3(total ? totalRate : rateFn(r))}</td>
    ${withEval ? (total
      ? `<td></td><td class="l">${s.evaluated ? `<span class="${s.ok === s.evaluated ? 'c-true' : 'c-false'}">${s.ok === s.evaluated ? '✅' : '❌'} ${s.ok}/${s.evaluated}</span>` : '–'}</td>`
      : `<td class="c-muted">${f3(rowTarget(r))}</td><td class="l">${evalCell(r)}</td>`) : ''}</tr>`;
  return `<table class="report"><thead><tr>${head.map((h, i) => `<th class="${withEval && i === head.length - 1 ? 'l' : ''}">${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => line(r, false)).join('')}${line(tot, true)}</tbody></table>`;
}

function niceMax(v) {
  if (v <= 5) return 5;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function chartSVG(rows, width) {
  const n = rows.length || 1;
  const rotate = n > 6;
  const H = 220;
  const bottom = rotate ? 70 : 24;
  const right = 34;
  const plotW = width - right;
  const max = niceMax(Math.max(1, ...rows.map(r => r.t + r.f + r.u)));
  const y = v => H - (v / max) * H;
  const band = plotW / n;
  const bw = Math.min(band * 0.72, 140);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i;
    g += `<line x1="0" x2="${plotW}" y1="${y(v)}" y2="${y(v)}" stroke="#e1e1e6"/>
      <text x="${plotW + 6}" y="${y(v) + 4}" font-size="10" fill="#6e6e73">${Math.round(v)}</text>`;
  }
  rows.forEach((r, i) => {
    const x = i * band + (band - bw) / 2;
    let acc = 0;
    for (const [val, col] of [[r.t, '#34a853'], [r.f, '#ea4335'], [r.u, '#d6d6db']]) {
      if (val > 0) g += `<rect x="${x}" y="${y(acc + val)}" width="${bw}" height="${y(acc) - y(acc + val)}" fill="${col}"/>`;
      acc += val;
    }
    const cx = i * band + band / 2;
    g += rotate
      ? `<text transform="translate(${cx + 3},${H + 8}) rotate(-90)" text-anchor="end" font-size="10" fill="#444">${esc(r.type)}</text>`
      : `<text x="${cx}" y="${H + 16}" text-anchor="middle" font-size="11" fill="#444">${esc(r.type)}</text>`;
  });
  return `<svg width="${width}" height="${H + bottom + 10}" viewBox="0 -10 ${width} ${H + bottom + 10}" font-family="-apple-system, Segoe UI, Arial">${g}</svg>`;
}

function chartHTML(rows, title, width) {
  return `<div class="chart-title">${esc(title)}</div>${chartSVG(rows, width)}
    <div class="legend"><span><i style="background:#34a853"></i>${esc(T('True'))}</span><span><i style="background:#ea4335"></i>${esc(T('False'))}</span>
    <span><i style="background:#d6d6db"></i>${esc(T('Unrated'))}</span></div>`;
}

function eventSectionHTML(width) {
  const r = S.report;
  return `${evalBannerHTML()}
    ${tableHTML({ firstCol: T('Event type'), rows: r.rows, rateTitle: T('False alarm rate'), rateFn: x => rate(x.f), totalRate: rate(sum(r.rows).f), withEval: true })}
    <div class="caption">${esc(T('False alarm rate = false ÷ (cameras × days) · False alarm share = false ÷ (true + false)'))}</div>
    ${r.rows.length ? chartHTML(r.rows, T('Videos per event type'), width) : ''}`;
}

function cameraSectionHTML(width, title) {
  const r = S.report;
  return `${tableHTML({ firstCol: T('Camera'), rows: r.cameraRows, rateTitle: T('False alarms / day'), rateFn: x => cameraRate(x.f), totalRate: rate(sum(r.rows).f), withEval: false })}
    <div class="caption">${esc(T('False alarms / day = false ÷ days (per camera) · Total row = false ÷ (cameras × days)'))}</div>
    ${chartHTML(r.cameraRows, title, width)}`;
}

/** Comments (cause / action) of the videos; columns Cause / Action optional (PDF check boxes). */
function commentsTableHTML(withCause, withAction) {
  const rating = x => (x.rating === 'true' ? `<span class="c-true">${esc(T('True'))}</span>`
    : x.rating === 'false' ? `<span class="c-false">${esc(T('False'))}</span>` : `<span class="c-muted">${esc(T('Unrated'))}</span>`);
  const head = [T('Video'), T('Event type'), T('Rating'), T('Camera')].concat(withCause ? ['Cause'] : [], withAction ? ['Action'] : []);
  return `<table class="report comments"><thead><tr>${head.map(h => `<th class="l">${esc(h)}</th>`).join('')}</tr></thead><tbody>
    ${S.report.comments.map(x => `<tr><td class="l">${esc(x.video)}${x.badWeather ? ' ☁︎' : ''}</td><td class="l">${esc(x.type)}</td><td class="l">${rating(x)}</td>
      <td class="l">${esc(x.camera || '–')}</td>${withCause ? `<td class="l wrap">${esc(x.cause || '–')}</td>` : ''}${withAction ? `<td class="l wrap">${esc(x.action || '–')}</td>` : ''}</tr>`).join('')}
    </tbody></table>`;
}

// ---------------------------------------------------------------- sheet
function segmented(id, options, value) {
  return `<div class="segmented" id="${id}">${options.map(([v, l]) =>
    `<button data-v="${esc(v)}" class="${v === value ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
}

function renderReportSheet() {
  const r = S.report;
  const sheet = $('sheet');
  sheet.style.width = '980px';
  sheet.style.position = 'relative';
  const hint = r.cameraHint ? T(r.cameraHint.key, ...r.cameraHint.args) : null;
  sheet.innerHTML = `${sheetHead('table', T('Report'))}
    <div class="sheet-body" style="height:calc(100vh - 330px)">
      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <div style="display:flex;align-items:center;gap:8px"><span style="color:var(--accent)">${icon('folderFill')}</span>
          <span class="ellipsis" style="flex:1">${esc(r.folder || T('No folder selected'))}</span>
          <button class="btn" id="rpPick">${esc(T('Choose Folder…'))}</button>
          <button class="btn" id="rpReload" title="${esc(T('Recount'))}">${icon('refresh')}</button></div>
        <div class="hr"></div>
        <div class="settings-grid">
          <span class="lbl">${esc(T('Camera type'))}</span>${segmented('rpModel', EVAL.CAMERA_MODELS.map(m => [m.id, m.title]), r.cameraModel)}
          <span class="lbl r">${esc(T('Camera name'))}</span>
          <input class="field" id="rpName" style="width:260px" placeholder="${esc(T('e.g. FLIR ITS-Series AI'))}" value="${esc(r.cameraName)}">
          <span class="lbl">${esc(T('Sensor'))}</span>${segmented('rpSensor', EVAL.SENSORS.map(x => [x, T(EVAL.SENSOR_TITLES[x])]), r.sensor)}
          <span class="lbl r">${esc(T('Number of cameras'))}</span>
          <input class="field num" id="rpCams" type="number" min="0" style="width:90px" value="${r.cameras}">
          <span class="lbl">${esc(T('Installation'))}</span>${segmented('rpSite', EVAL.SITES.map(x => [x, T(EVAL.SITE_TITLES[x])]), r.site)}
          <span class="lbl r">${esc(T('Days'))}</span>
          <input class="field num" id="rpDays" type="number" min="0" step="0.5" style="width:90px" value="${r.days}">
        </div>
        <div class="hr"></div>
        <div style="display:flex;align-items:center;gap:12px">
          <div style="flex:1;display:flex;flex-direction:column;gap:2px">
            ${periodText() ? `<span class="info-line">${icon('calendar')}${esc(T('Period: %@', periodText()))}</span>` : ''}
            ${hint ? `<span class="info-line">${icon('video')}${esc(hint)}</span>` : ''}
            <label class="check" style="margin-top:4px" title="${esc(T('Mark videos with W or the “Bad weather” button below the video'))}">
              <input type="checkbox" id="rpIncWeather" ${S.includeBadWeather ? 'checked' : ''}>
              ${esc(T('Include videos with bad weather in the calculation'))}</label>
            <span class="info-line" id="rpWeatherInfo">${icon('cloud')}<span></span></span></div>
          <button class="btn" id="rpTargets">${icon('target')}${esc(T('Edit Targets…'))}</button></div>
      </div>
      <div>${segmented('rpGroup', [['eventType', T('By Event Type')], ['camera', T('By Camera')], ['comments', `${T('Comments')} (${r.comments.length})`]], r.grouping).replace('class="segmented"', 'class="segmented" style="width:480px"')}</div>
      <div class="card" id="rpContent" style="display:flex;flex-direction:column;gap:12px"></div>
    </div>
    <div class="export-foot">
      <div class="export-card">
        <div class="ec-head">${icon('pdf')}<b>${esc(T('Short report (PDF)'))}</b></div>
        <div class="caption">${esc(T('Results, evaluation and charts on 1–2 pages'))}</div>
        <div class="ec-opts">
          <label class="check"><input type="checkbox" id="rpIncCam" ${S.includeCameras ? 'checked' : ''} ${r.hasCameraData ? '' : 'disabled'}>${esc(T('False alarms per camera'))}</label>
          <div class="check-row"><span>${esc(T('Comments:'))}</span>
            <label class="check"><input type="checkbox" id="rpPdfCause" ${S.pdfCause ? 'checked' : ''} ${r.comments.length ? '' : 'disabled'}>Cause</label>
            <label class="check"><input type="checkbox" id="rpPdfAction" ${S.pdfAction ? 'checked' : ''} ${r.comments.length ? '' : 'disabled'}>Action</label></div>
        </div>
        <div class="ec-btns">
          <button class="btn" id="rpPreview" ${r.rows.length ? '' : 'disabled'} title="${esc(T('Shows the PDF document without saving it'))}">${icon('eye')}${esc(T('Preview'))}</button>
          <button class="btn primary" id="rpPdf" ${r.rows.length ? '' : 'disabled'}>${icon('pdf')}${esc(T('Save PDF…'))}</button></div>
      </div>
      <div class="export-card">
        <div class="ec-head">${icon('checklist')}<b>${esc(T('Project Report (PDF)'))}</b></div>
        <div class="caption">${esc(T('Detailed English report: project data, revisions, findings with still images, technical alarms, history of all periods …'))}</div>
        <div class="ec-btns">
          <button class="btn" id="rpPreview2" ${r.rows.length ? '' : 'disabled'} title="${esc(T('Preview with the contents last entered in the Project Report dialog'))}">${icon('eye')}${esc(T('Preview'))}</button>
          <button class="btn primary" id="rpPdf2" ${r.rows.length ? '' : 'disabled'}>${icon('pdf')}${esc(T('Create Project Report…'))}</button></div>
      </div>
      <div class="export-card">
        <div class="ec-head">${icon('table')}<b>${esc(T('Excel table'))}</b></div>
        <div class="caption">${esc(T('Values as formulas – cameras and days can be changed in Excel'))}</div>
        <div class="ec-opts">
          <label class="check"><input type="checkbox" id="rpXlsCam" ${S.excelCameras ? 'checked' : ''} ${r.hasCameraData ? '' : 'disabled'}>${esc(T('Sheet “Cameras”'))}</label>
          <span class="caption">${esc(T('Sheet “Comments” is always included'))}</span>
        </div>
        <div class="ec-btns">
          <button class="btn" id="rpPreviewX" ${r.rows.length ? '' : 'disabled'} title="${esc(T('Shows the sheets of the Excel file without saving it'))}">${icon('eye')}${esc(T('Preview'))}</button>
          <button class="btn primary" id="rpXlsx" ${r.rows.length ? '' : 'disabled'}>${icon('export')}${esc(T('Save Excel…'))}</button></div>
      </div>
    </div>
    <div class="caption export-msg" id="rpMsg">${r.message ? esc(T(r.message)) : ''}</div>
    <div class="popover" id="rpPopover" hidden></div>`;
  bindClose();
  renderReportContent();

  const seg = (id, key, cb) => $(id).querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      r[key] = b.dataset.v;
      $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      if (cb) cb();
      renderReportContent();
      if (!$('rpPopover').hidden) renderTargetEditor();
    };
  });
  seg('rpModel', 'cameraModel', saveReportSettings);
  seg('rpSensor', 'sensor', saveReportSettings);
  seg('rpSite', 'site', saveReportSettings);
  seg('rpGroup', 'grouping');
  $('rpName').oninput = e => { r.cameraName = e.target.value; saveReportSettings(); renderReportContent(); };
  $('rpCams').oninput = e => { r.cameras = Math.max(0, parseInt(e.target.value, 10) || 0); saveReportSettings(); renderReportContent(); };
  $('rpDays').oninput = e => { r.days = Math.max(0, parseFloat(String(e.target.value).replace(',', '.')) || 0); saveReportSettings(); renderReportContent(); };
  $('rpPick').onclick = async () => {
    const d = await api.openFolder(T('Choose the folder with sorted videos'), r.folder);
    if (d) { await loadReport(d); renderReportSheet(); }
  };
  $('rpReload').onclick = async () => { await loadReport(r.folder); renderReportSheet(); };
  $('rpTargets').onclick = () => toggleTargetEditor();
  $('rpIncWeather').onchange = e => {
    S.includeBadWeather = e.target.checked;
    api.setSetting('includeBadWeather', S.includeBadWeather);
    applyWeatherFilter();
    renderReportContent();
  };
  $('rpIncCam').onchange = e => { S.includeCameras = e.target.checked; api.setSetting('includeCameraReport', S.includeCameras); };
  $('rpXlsCam').onchange = e => { S.excelCameras = e.target.checked; api.setSetting('excelCameraSheet', S.excelCameras); };
  $('rpPdfCause').onchange = e => { S.pdfCause = e.target.checked; api.setSetting('pdfCause', S.pdfCause); };
  $('rpPdfAction').onchange = e => { S.pdfAction = e.target.checked; api.setSetting('pdfAction', S.pdfAction); };
  $('rpXlsx').onclick = () => exportExcel();
  $('rpPdf').onclick = () => exportPDF();
  $('rpPreview').onclick = () => previewPDF();
  $('rpPdf2').onclick = () => openReport2();
  $('rpPreview2').onclick = () => previewReport2Direct();
  $('rpPreviewX').onclick = () => api.previewHTML(excelPreviewHTML(), T('Excel preview'));
}

function renderReportContent() {
  const r = S.report;
  const el = $('rpContent');
  if (!el) return;
  const wi = $('rpWeatherInfo');
  if (wi) { wi.hidden = !badWeatherCount(); wi.lastElementChild.textContent = badWeatherText(); }
  if (r.grouping === 'eventType') el.innerHTML = eventSectionHTML(880);
  else if (r.grouping === 'comments') {
    el.innerHTML = r.comments.length ? commentsTableHTML(true, true)
      : `<div class="info-line" style="font-size:13px">${icon('info')}${esc(T('No comments yet. Enter Cause / Action below the video.'))}</div>`;
  }
  else if (!r.hasCameraData) {
    el.innerHTML = `<div class="info-line" style="font-size:13px">${icon('info')}${esc(T('No camera data for this folder. Analyze the ZIP file again (⌘O) – the camera of each video is stored automatically.'))}</div>`;
  } else el.innerHTML = cameraSectionHTML(880, T('Videos per camera (sorted by false alarms)'));
  if (r.rows.length && sum(r.rows).u > 0) {
    el.insertAdjacentHTML('beforeend', `<div class="warn">${icon('alert')}${esc(T('%@ videos have not been rated yet.', sum(r.rows).u))}</div>`);
  }
}

// ---------------------------------------------------------------- target editor
function toggleTargetEditor() {
  const pop = $('rpPopover');
  if (!pop.hidden) { pop.hidden = true; return; }
  const btn = $('rpTargets').getBoundingClientRect();
  const sh = $('sheet').getBoundingClientRect();
  pop.style.top = `${btn.bottom - sh.top + 8}px`;
  pop.style.right = `${sh.right - btn.right}px`;
  pop.hidden = false;
  renderTargetEditor();
}

function renderTargetEditor() {
  const pop = $('rpPopover');
  const fmt = v => (v == null ? T('none') : String(v));
  pop.innerHTML = `<b style="font-size:14px">${esc(T('Target false alarm rate (per camera & day)'))}</b>
    <div class="caption" style="font-size:12px;margin-top:2px">${esc(setupText())}</div>
    <div class="target-grid">${EVAL.INCIDENTS.map(inc => {
      const v = targetFor(inc);
      return `<span>${esc(T(EVAL.INCIDENT_TITLES[inc]))}</span>
        <input class="field num" data-inc="${inc}" placeholder="${esc(T('none'))}" value="${v == null ? '' : v}">
        <span class="caption ${isCustomTarget(inc) ? 'custom' : ''}" id="def-${inc}">${esc(T('Default: %@', fmt(defaultTargetFor(inc))))}</span>`;
    }).join('')}</div>
    <div class="caption" style="line-height:1.5">${esc(T('Empty field = no target.'))}<br>
      ${esc(T('Fallen objects (visual): with active classification 0.01 (tunnel) / 0.15 (outdoor).'))}<br>
      ${esc(T('Level of Service 3 / 4 are evaluated as Queue.'))}</div>
    <div style="display:flex;margin-top:12px"><button class="btn" id="tgReset">${esc(T('Reset to Defaults'))}</button>
      <div class="spacer"></div><button class="btn primary" id="tgDone">${esc(T('Done'))}</button></div>`;
  pop.querySelectorAll('input[data-inc]').forEach(inp => {
    inp.oninput = () => {
      const inc = inp.dataset.inc;
      const txt = inp.value.trim().replace(',', '.');
      let v;
      if (txt === '') v = null;
      else { v = Number(txt); if (!isFinite(v) || v < 0) return; }
      const def = defaultTargetFor(inc);
      if (v === def) delete S.targets[targetKey(inc)]; else S.targets[targetKey(inc)] = v == null ? -1 : v;
      api.setSetting('targets', S.targets);
      $(`def-${inc}`).classList.toggle('custom', isCustomTarget(inc));
      renderReportContent();
    };
  });
  $('tgReset').onclick = () => {
    for (const inc of EVAL.INCIDENTS) delete S.targets[targetKey(inc)];
    api.setSetting('targets', S.targets);
    renderTargetEditor();
    renderReportContent();
  };
  $('tgDone').onclick = () => { pop.hidden = true; };
}

// ---------------------------------------------------------------- exports
function excelModel() {
  const r = S.report;
  const rowModel = (x, rateFn, withEval) => Object.assign({ type: x.type, t: x.t, f: x.f, u: x.u, rate: rateFn(x.f) },
    withEval ? { target: rowTarget(x), evaluation: evaluation(x) } : {});
  return {
    folder: r.folder, periodText: periodText(), cameras: r.cameras, days: r.days, cameraModel: modelTitle(), cameraName: r.cameraName,
    sensor: T(EVAL.SENSOR_TITLES[r.sensor]), site: T(EVAL.SITE_TITLES[r.site]), overallText: overallText(),
    hasCameraData: r.hasCameraData && S.excelCameras,
    comments: r.comments.map(x => ({ ...x, rating: x.rating === 'true' ? T('True alarm') : x.rating === 'false' ? T('False alarm') : T('Unrated') })),
    rows: r.rows.map(x => rowModel(x, rate, true)), cameraRows: r.cameraRows.map(x => rowModel(x, cameraRate, false)),
    totalRate: rate(sum(r.rows).f),
    badWeatherText: badWeatherCount() ? badWeatherText() : null,
    labels: {
      title: T('False Alarm Report'), folder: T('Folder'), period: T('Period'), cameras: T('Number of cameras'), days: T('Days'),
      formula: T('Formula'), formulaText: T('False alarm rate = false alarms ÷ (cameras × days)'), cameraType: T('Camera type'),
      cameraName: T('Camera name'), sensor: T('Sensor'), installation: T('Installation'), overall: T('Overall evaluation'),
      eventType: T('Event type'), trueAlarm: T('True alarm'), falseAlarm: T('False alarm'), unrated: T('Unrated'), total: T('Total'),
      share: T('False alarm share (rated)'), rate: T('False alarm rate (per camera & day)'), target: T('Target (FA / camera & day)'),
      evaluation: T('Evaluation'), noTarget: T('No target'), ok: T('OK'), exceeded: T('Exceeded'), camerasSheet: T('Cameras'),
      cameraTitle: T('False Alarms per Camera'), daysFromReport: T('Days (from sheet Report)'),
      cameraFormulaText: T('False alarms per day = false alarms ÷ days · Total row = false ÷ (cameras × days)'),
      camera: T('Camera'), perDay: T('False alarms per day'), badWeather: T('Bad weather'),
      commentsSheet: T('Comments'), video: T('Video'), rating: T('Rating'),
    },
  };
}

/** HTML view of the Excel workbook (one tab per sheet) for the preview window. */
function excelPreviewHTML() {
  const m = excelModel();
  const L = m.labels;
  const num = (v, d = 3) => (v == null || v === '' ? '' : typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(d)) : esc(v));
  const pctv = (t, f) => (t + f ? `${((100 * f) / (t + f)).toFixed(2)} %` : '');
  const table = (head, rows) => `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const dataRows = (rows, withTarget, totalRate) => {
    const tot = rows.reduce((a, x) => ({ t: a.t + x.t, f: a.f + x.f, u: a.u + x.u }), { t: 0, f: 0, u: 0 });
    const line = (x, total) => `<tr class="${total ? 'tot' : ''}"><td class="l">${esc(total ? L.total : x.type)}</td><td>${x.t}</td><td>${x.f}</td><td>${x.u}</td>
      <td>${x.t + x.f + x.u}</td><td>${pctv(x.t, x.f)}</td><td>${num(total ? totalRate : x.rate)}</td>
      ${withTarget ? `<td>${total ? '' : x.target == null ? esc(L.noTarget) : num(x.target)}</td><td class="l">${total ? esc(m.overallText) : x.evaluation === 'ok' ? esc(L.ok) : x.evaluation === 'exceeded' ? esc(L.exceeded) : ''}</td>` : ''}</tr>`;
    return rows.map(x => line(x, false)).concat(line(tot, true));
  };
  const meta = [[L.folder, m.folder], [L.period, m.periodText || '–'], [L.cameras, m.cameras], [L.days, m.days], [L.formula, L.formulaText],
    [L.cameraType, m.cameraModel], [L.cameraName, m.cameraName || '–'], [L.sensor, m.sensor], [L.installation, m.site], [L.overall, m.overallText]]
    .concat(m.badWeatherText ? [[L.badWeather, m.badWeatherText]] : []);
  const sheets = [{ name: 'Report', html: `<h3>${esc(L.title)}</h3><table class="meta">${meta.map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td class="l">${esc(v)}</td></tr>`).join('')}</table>
    ${table([L.eventType, L.trueAlarm, L.falseAlarm, L.unrated, L.total, L.share, L.rate, L.target, L.evaluation], dataRows(m.rows, true, m.totalRate))}` }];
  if (m.hasCameraData) {
    sheets.push({ name: L.camerasSheet, html: `<h3>${esc(L.cameraTitle)}</h3><p>${esc(L.daysFromReport)}: ${m.days} · ${esc(L.cameraFormulaText)}</p>
      ${table([L.camera, L.trueAlarm, L.falseAlarm, L.unrated, L.total, L.share, L.perDay], dataRows(m.cameraRows, false, m.totalRate))}` });
  }
  if (m.comments.length) {
    sheets.push({ name: L.commentsSheet, html: table([L.video, L.eventType, L.rating, L.camera, 'Cause', 'Action', L.badWeather],
      m.comments.map(x => `<tr>${[x.video, x.type, x.rating, x.camera || '', x.cause || '', x.action || '', x.badWeather ? '✓' : ''].map(v => `<td class="l">${esc(v)}</td>`).join('')}</tr>`)) });
  }
  const css = `body{margin:0;font:13px -apple-system,"Segoe UI",Arial,sans-serif;color:#1d1d1f;background:#fff}
    .tabs{position:sticky;top:0;display:flex;gap:2px;background:#e9ebef;padding:6px 10px 0;border-bottom:1px solid #c9ccd2}
    .tabs button{border:1px solid #c9ccd2;border-bottom:0;background:#f5f6f8;padding:6px 16px;border-radius:6px 6px 0 0;font:inherit;cursor:pointer}
    .tabs button.on{background:#fff;font-weight:600;color:#1d6f42}
    .sheet{display:none;padding:14px 18px}.sheet.on{display:block}
    h3{margin:0 0 10px}p{color:#555}
    table{border-collapse:collapse;margin:10px 0}td,th{border:1px solid #d9dce1;padding:4px 8px;text-align:right;white-space:nowrap}
    th{background:#eef0f3;font-weight:600;text-align:left}td.l{text-align:left;white-space:normal;max-width:360px}td.k{font-weight:600;text-align:left;background:#f7f8fa}
    tr.tot td{font-weight:700;background:#f7f8fa}table.meta td{border-color:#eee}`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(T('Excel preview'))}</title><style>${css}</style></head><body>
    <div class="tabs">${sheets.map((s, i) => `<button class="${i ? '' : 'on'}" onclick="document.querySelectorAll('.tabs button,.sheet').forEach(e=>e.classList.remove('on'));this.classList.add('on');document.getElementById('s${i}').classList.add('on')">${esc(s.name)}</button>`).join('')}</div>
    ${sheets.map((s, i) => `<div class="sheet ${i ? '' : 'on'}" id="s${i}">${s.html}</div>`).join('')}</body></html>`;
}

async function exportExcel() {
  try { await api.exportExcel(excelModel(), dirOf(S.report.folder)); } catch (e) {
    $('rpMsg').textContent = T('Excel export failed: %@', cleanError(e));
  }
}

/** Selectable letterheads (Settings → Letterhead): logo, address lines, header / footer line and accent colour. */
const LETTERHEADS = [
  {
    id: 'flir', name: 'Teledyne FLIR', logo: 'flir-logo.png', logoWidth: '41.5mm', accent: '#40E09C',
    lines: ['Teledyne FLIR Germany GmbH', 'Hanauer Landstraße 200, 60314 Frankfurt a. Main, Deutschland', 'www.flir.com'],
    header: 'FLIR Intelligent Transportation Systems', footer: 'Teledyne Confidential; Commercially Sensitive Business Data',
  },
  { id: 'goldfunk', name: 'Goldfunk', logo: 'goldfunk-logo.png', logoWidth: '52mm', accent: '#C9A43C', lines: ['Goldfunk'], header: '', footer: '' },
];
const letterhead = () => LETTERHEADS.find(l => l.id === SET.letterhead) || LETTERHEADS[0];
/** Corporate layout (logo, address, accent rule, info boxes); "green" is the accent colour of the selected letterhead. */
const CI = { get green() { return letterhead().accent; }, grey: '#545860', text: '#6B6B6B', box: '#F3F5F4' };
/** Author shown in the letterhead: setting, otherwise the name of the user account. */
const reportAuthor = () => (SET.reportAuthor != null ? SET.reportAuthor : INFO.userFullName || '');

function pdfHTML() {
  const r = S.report;
  const css = pdfCSS();
  const box = (k, v, wide) => `<div class="ci-box ${wide ? 'wide' : ''}"><div class="k">${esc(k)}</div><div class="v">${esc(v).replace(/\n/g, '<br>')}</div></div>`;
  const boxes = [
    box(T('Period'), (periodText() || '–').replace(' – ', ' –\n')),
    box(T('Camera type'), `${modelTitle()} · ${T(EVAL.SENSOR_TITLES[r.sensor])} · ${T(EVAL.SITE_TITLES[r.site])}`),
    box(T('Number of cameras'), r.cameras),
    box(T('Days'), r.days),
  ].concat(badWeatherCount() ? [box(T('Bad weather'), badWeatherText(), true)] : []);
  return `<!DOCTYPE html><html lang="${S.lang}"><head><meta charset="utf-8"><title>${esc([T('False Alarm Report'), r.cameraName].filter(Boolean).join(' – '))}</title><style>${css}</style></head><body>
    ${letterheadHTML()}
    <div class="ci-title">${esc(T('False Alarm Report'))}</div>
    ${r.cameraName ? `<div class="ci-project">${esc(r.cameraName)}</div>` : ''}
    <div class="ci-date">${esc(T('Created'))} · ${esc(fmtDate(Date.now()))}</div>
    <div class="ci-boxes">${boxes.join('')}</div>
    <h2>${esc(T('By event type'))}</h2>${eventSectionHTML(640)}
    ${r.hasCameraData && S.includeCameras ? `<h2 class="page-break">${esc(T('By camera'))}</h2>${cameraSectionHTML(640, T('Videos per camera'))}` : ''}
    ${r.comments.length && (S.pdfCause || S.pdfAction) ? `<h2>${esc(T('Comments'))}</h2>${commentsTableHTML(S.pdfCause, S.pdfAction)}` : ''}
  </body></html>`;
}

/** Logo, author + company address and green rule (Teledyne FLIR template). */
function letterheadHTML() {
  const lh = letterhead();
  const meta = { logo: lh.logo, header: lh.header, footer: lh.footer, accent: lh.accent };
  return `<!--FAA-LETTERHEAD ${JSON.stringify(meta).replace(/--/g, '')}-->
    <div class="ci-head"><img src="__LOGO__" alt="${esc(lh.name)}" style="width:${lh.logoWidth}"><div class="ci-addr">${reportAuthor() ? `<b>${esc(reportAuthor())}</b><br>` : ''}${lh.lines.map(esc).join('<br>')}</div></div>
    <div class="ci-rule"></div>`;
}

/** Print styles shared by PDF export 1 and 2. */
function pdfCSS() {
  return `
    @page { size: A4; }
    body { font-family: Aptos, -apple-system, "Segoe UI", Arial, sans-serif; font-size: 10.5px; color: #1d1d1f; margin: 0; }
    .ci-head { display: flex; justify-content: space-between; align-items: flex-start; }
    .ci-head img { width: 41.5mm; height: auto; }
    .ci-addr { text-align: right; color: ${CI.grey}; font-size: 8pt; line-height: 1.45; padding-top: 18px; }
    .ci-rule { border-bottom: 2.25pt solid ${CI.green}; margin: 4px 0 16px; padding-top: 4px; }
    .ci-title { color: ${CI.green}; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; font-size: 9pt; margin: 4px 0 3px; }
    .ci-project { font-size: 12pt; margin-bottom: 3px; }
    .ci-date { color: ${CI.text}; font-size: 10pt; margin-bottom: 14px; }
    .ci-boxes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0 6px; margin-bottom: 6px; }
    .ci-box { background: ${CI.box}; border-top: 0.5pt solid ${CI.green}; padding: 7px 8px; margin-bottom: 6px; }
    .ci-box.wide { grid-column: 1 / -1; }
    .ci-box .k { color: ${CI.text}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; font-size: 7pt; margin-bottom: 3px; }
    .ci-box .v { font-size: 9.5pt; }
    .ci-box.wide .v { word-break: break-all; }
    h2 { font-size: 13px; margin: 18px 0 8px; padding-bottom: 4px; border-bottom: 1.5pt solid ${CI.green}; }
    table.report { border-collapse: collapse; font-variant-numeric: tabular-nums; margin: 8px 0 4px; }
    table.report th { font-size: 9px; color: #6e6e73; text-align: right; padding: 3px 6px 5px; border-bottom: 1px solid #ddd; white-space: nowrap; }
    table.report td { text-align: right; padding: 3px 6px; white-space: nowrap; }
    table.report th:first-child, table.report td:first-child { text-align: left; padding-left: 0; }
    table.report .l { text-align: left; }
    table.report tr.total td { font-weight: 700; border-top: 1px solid #ddd; }
    .c-true { color: #1f9d3a; } .c-false { color: #d93025; } .c-muted { color: #6e6e73; }
    .caption { font-size: 9px; color: #6e6e73; margin-bottom: 8px; }
    .eval-banner { padding: 9px 11px; border-radius: 7px; border: 1px solid; margin: 6px 0; }
    .eval-banner.ok { background: #eef8f0; border-color: #a9d8b4; } .eval-banner.bad { background: #fdf0ef; border-color: #f0b4ae; }
    .eval-banner.none { background: #f5f5f7; border-color: #ddd; }
    .eval-banner .res { font-weight: 600; margin-top: 2px; } .eval-banner.ok .res { color: #1f9d3a; } .eval-banner.bad .res { color: #d93025; }
    .warn { color: #e8710a; font-size: 9px; } .chart-title { font-weight: 600; margin: 8px 0 4px; }
    .legend { display: flex; gap: 12px; font-size: 9px; color: #6e6e73; } .legend i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 4px; }
    .page-break { break-before: page; }
    table.comments td, table.comments th { text-align: left; padding-left: 0; padding-right: 10px; vertical-align: top; }
    table.comments td.wrap { white-space: normal; }
    table.comments tr { break-inside: avoid; }`;
}

async function previewPDF() {
  const b = $('rpPreview');
  if (b) b.disabled = true;
  try { await api.previewPDF(pdfHTML()); } catch (e) {
    $('rpMsg').textContent = `${T('PDF export failed.')} ${cleanError(e)}`;
  } finally { if (b) b.disabled = false; }
}

async function exportPDF() {
  try { await api.exportPDF(pdfHTML(), dirOf(S.report.folder)); } catch (e) {
    $('rpMsg').textContent = `${T('PDF export failed.')} ${cleanError(e)}`;
  }
}
