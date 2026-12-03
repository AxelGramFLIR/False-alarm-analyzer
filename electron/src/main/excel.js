'use strict';
// Excel export with real formulas (same layout as the Swift app's XLSX writer).
const ExcelJS = require('exceljs');

const FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } };

/**
 * @param {object} m  model prepared (and translated) by the renderer
 * @param {string} file target .xlsx path
 */
async function writeExcel(m, file) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'False alarm analyzer';
  wb.calcProperties.fullCalcOnLoad = true;
  const L = m.labels;

  // --- Sheet "Report" (name fixed: referenced by formulas of the camera sheet)
  const ws = wb.addWorksheet('Report');
  ws.columns = [26, 12, 12, 12, 10, 22, 30, 24, 16].map(w => ({ width: w }));
  ws.getCell('A1').value = L.title;
  ws.getCell('A1').font = { bold: true, size: 14 };
  const meta = [
    [L.folder, m.folder], [L.period, m.periodText || '–'], [L.cameras, m.cameras], [L.days, m.days],
    [L.formula, L.formulaText], [L.cameraType, m.cameraModel], [L.cameraName, m.cameraName || '–'],
    [L.sensor, m.sensor], [L.installation, m.site], [L.overall, m.overallText],
  ];
  if (m.badWeatherText) meta.push([L.badWeather, m.badWeatherText]);
  meta.forEach(([k, v], i) => {
    const r = ws.getRow(i + 2);
    r.getCell(1).value = k;
    r.getCell(2).value = v;
    if (i === 2 || i === 3 || i >= 5) r.getCell(1).font = { bold: true };
  });
  ws.getCell('B5').numFmt = '0.00';
  const headerRow = meta.length + 3;
  writeTable(ws, headerRow, [L.eventType, L.trueAlarm, L.falseAlarm, L.unrated, L.total, L.share, L.rate, L.target, L.evaluation],
    m.rows, n => `IF($B$4*$B$5=0,"",C${n}/($B$4*$B$5))`, r => r.rate, m.totalRate, null, { L, withTarget: true, overall: m.overallText });

  // --- Sheet "Cameras"
  if (m.hasCameraData) {
    const cs = wb.addWorksheet(L.camerasSheet);
    cs.columns = [20, 12, 12, 12, 10, 22, 28].map(w => ({ width: w }));
    cs.getCell('A1').value = L.cameraTitle;
    cs.getCell('A1').font = { bold: true, size: 14 };
    cs.getCell('A2').value = L.daysFromReport;
    cs.getCell('B2').value = { formula: 'Report!B5', result: m.days };
    cs.getCell('B2').numFmt = '0.00';
    cs.getCell('A3').value = L.formula;
    cs.getCell('B3').value = L.cameraFormulaText;
    writeTable(cs, 5, [L.camera, L.trueAlarm, L.falseAlarm, L.unrated, L.total, L.share, L.perDay],
      m.cameraRows, n => `IF(Report!$B$5=0,"",C${n}/Report!$B$5)`, r => r.rate, m.totalRate,
      n => `IF(Report!$B$4*Report!$B$5=0,"",C${n}/(Report!$B$4*Report!$B$5))`, { L, withTarget: false });
  }

  // --- Sheet "Comments" (cause / action per video)
  if (m.comments && m.comments.length) {
    const ks = wb.addWorksheet(L.commentsSheet);
    ks.columns = [44, 22, 14, 12, 40, 40, 14].map(w => ({ width: w }));
    const head = ks.getRow(1);
    [L.video, L.eventType, L.rating, L.camera, 'Cause', 'Action', L.badWeather].forEach((t, i) => {
      const c = head.getCell(i + 1);
      c.value = t;
      c.font = { bold: true };
      c.fill = FILL;
    });
    m.comments.forEach((x, i) => {
      ks.getRow(i + 2).values = [x.video, x.type, x.rating, x.camera || '', x.cause || '', x.action || '', x.badWeather ? '✓' : ''];
      ks.getRow(i + 2).alignment = { vertical: 'top', wrapText: true };
    });
    ks.views = [{ state: 'frozen', ySplit: 1 }];
  }

  await wb.xlsx.writeFile(file);
}

function writeTable(ws, headerRow, headers, rows, rateFormula, rateOf, totalRate, totalRateFormula, o) {
  const h = ws.getRow(headerRow);
  headers.forEach((t, i) => {
    const c = h.getCell(i + 1);
    c.value = t;
    c.font = { bold: true };
    c.fill = FILL;
  });
  const first = headerRow + 1;
  rows.forEach((r, i) => {
    const n = first + i;
    const row = ws.getRow(n);
    row.getCell(1).value = r.type;
    row.getCell(2).value = r.t;
    row.getCell(3).value = r.f;
    row.getCell(4).value = r.u;
    row.getCell(5).value = { formula: `B${n}+C${n}+D${n}`, result: r.t + r.f + r.u };
    const rated = r.t + r.f;
    row.getCell(6).value = { formula: `IF((B${n}+C${n})=0,"",C${n}/(B${n}+C${n}))`, result: rated ? r.f / rated : '' };
    row.getCell(6).numFmt = '0.00%';
    row.getCell(7).value = { formula: rateFormula(n), result: rateOf(r) ?? '' };
    row.getCell(7).numFmt = '0.000';
    if (o.withTarget) {
      if (r.target == null) row.getCell(8).value = o.L.noTarget;
      else { row.getCell(8).value = r.target; row.getCell(8).numFmt = '0.000'; }
      row.getCell(9).value = {
        formula: `IF(ISNUMBER(H${n}),IF(G${n}="","",IF(G${n}<=H${n},"${o.L.ok}","${o.L.exceeded}")),"")`,
        result: r.evaluation === 'ok' ? o.L.ok : r.evaluation === 'exceeded' ? o.L.exceeded : '',
      };
    }
  });
  const last = first + rows.length - 1;
  const n = last + 1;
  const sum = col => (rows.length ? `SUM(${col}${first}:${col}${last})` : '0');
  const tot = rows.reduce((a, r) => ({ t: a.t + r.t, f: a.f + r.f, u: a.u + r.u }), { t: 0, f: 0, u: 0 });
  const row = ws.getRow(n);
  row.getCell(1).value = o.L.total;
  row.getCell(2).value = { formula: sum('B'), result: tot.t };
  row.getCell(3).value = { formula: sum('C'), result: tot.f };
  row.getCell(4).value = { formula: sum('D'), result: tot.u };
  row.getCell(5).value = { formula: sum('E'), result: tot.t + tot.f + tot.u };
  row.getCell(6).value = { formula: `IF((B${n}+C${n})=0,"",C${n}/(B${n}+C${n}))`, result: tot.t + tot.f ? tot.f / (tot.t + tot.f) : '' };
  row.getCell(6).numFmt = '0.00%';
  row.getCell(7).value = { formula: (totalRateFormula || rateFormula)(n), result: totalRate ?? '' };
  row.getCell(7).numFmt = '0.000';
  if (o.withTarget) row.getCell(9).value = o.overall;
  row.eachCell(c => { c.font = { bold: true }; });
}

module.exports = { writeExcel };
