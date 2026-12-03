'use strict';
// Cross-platform tests (run in CI on Windows and macOS): sorting, classify/undo, report, Excel export.
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const yazl = require('yazl');
const ExcelJS = require('exceljs');
const i18n = require('../src/shared/i18n');
const guide = require('../src/shared/guide');
const ev = require('../src/shared/evaluation');
const { sortZip, parseEventDate, extractFluxEvents } = require('../src/main/sorter');
const { execFileSync } = require('child_process');
const ffmpeg = require('ffmpeg-static');
const ops = require('../src/main/fileops');
const report = require('../src/main/report');
const flags = require('../src/main/flags');
const { writeExcel } = require('../src/main/excel');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'faa-test-'));
let passed = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); passed++; };

function row(start, source, type, video) {
  const cells = [start, start, 'LOCAL', source, type, 'Richtung:1', '', '', '<img src="images/x.jpg">',
    `<a href="${video}">video</a>`, ''];
  return `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
}

function makeZip(file) {
  return new Promise(resolve => {
    const z = new yazl.ZipFile();
    const rows = [
      row('19 Nov. 2026\n um\n 14:28:44', 'K106_s', 'Fallen Object', 'videos/a1.mp4'),
      row('19 Nov. 2026 um 14:02:14', 'K203_s', 'Fallen Object', 'videos/a2.mp4'),
      row('18 Nov. 2026 um 13:44:29', 'K106_s', 'Stopped Vehicle', 'videos/b1.mp4'),
      row('12 Nov 2026 at 16:02:03', 'K104_s', 'Underspeed', 'videos/c1.mp4'),
      row('13 Nov. 2026 um 09:00:00', 'K104_s', 'Level of Service 3', 'videos/missing.mp4'),
    ];
    z.addBuffer(Buffer.from(`<html><body><table><tr><th>Startzeit</th></tr>${rows.join('\n')}</table></body></html>`), 'index.html');
    for (const v of ['a1', 'a2', 'b1', 'c1']) z.addBuffer(Buffer.from(`fake video ${v}`), `videos/${v}.mp4`);
    z.addBuffer(Buffer.from('img'), 'images/x.jpg');
    z.end();
    z.outputStream.pipe(fs.createWriteStream(file)).on('close', resolve);
  });
}

(async () => {
  // --- i18n / guide / evaluation
  i18n.setLanguage('de');
  ok(i18n.tr('Copying video %@ of %@: %@', 1, 2, 'x') === 'Kopiere Video 1 von 2: x', 'i18n template');
  ok(i18n.tr('Sorting… %@ %%', 5) === 'Sortiere… 5 %', 'i18n percent');
  i18n.setLanguage('en');
  ok(guide.shortcuts('de', 'win32').list[0].keys === 'Strg+O', 'windows shortcuts');
  ok(guide.shortcuts('en', 'darwin').list[0].keys === '⌘O', 'mac shortcuts');
  ok(!JSON.stringify(guide.sections('en', 'win32')).includes('⌘'), 'no ⌘ in Windows guide');
  const ids = l => guide.sections(l, 'darwin').map(x => x.id).join();
  ok(ids('en') === ids('de') && ids('en') === ids('fr'), 'guide chapters equal in all languages');
  ok(guide.sections('en', 'darwin').filter(x => x.shot).every(x => ['en', 'de', 'fr'].every(l =>
    fs.existsSync(path.join(__dirname, '..', 'src', 'renderer', 'assets', 'guide', l, `${x.shot}.jpg`)))), 'guide screenshots exist');
  ok(ev.incidentFromEventType('Level_of_Service_4') === 'queue', 'LoS -> queue');
  ok(ev.defaultTarget('fallenObjects', 'outdoor', 'visual') === 0.25, 'target table');
  ok(parseEventDate('19 Nov. 2026 um 14:28:44').getHours() === 14, 'date parse');

  // --- FLUX format
  const pm = parseEventDate('November 25, 2026 1:43:08 PM');
  ok(pm && pm.getHours() === 13 && pm.getDate() === 25, 'FLUX date (PM)');
  ok(parseEventDate('November 25, 2026 12:05:00 AM').getHours() === 0, 'FLUX date (12 AM)');
  const fluxRow = (start, src, type, vid) => `<tr><td>${start}</td><td>${start}</td><td>${src}</td><td>${type}</td><td>48 km/h</td>
    <td><a href="../images/x.jpg"><img src="../img/image.png"></a></td><td><a href="../videos/${vid}"><img src="../img/video.png"></a></td></tr>`;
  const fluxHtml = `<table class="data"><thead><tr><th>Start time</th></tr></thead><tbody>
    ${fluxRow('November 25, 2026 10:23:05 AM', '539 - ConfigurationName = Default, Spur = 1', 'Underspeed', 'v1.avi')}
    ${fluxRow('November 26, 2026 2:37:20 PM', '542 - ConfigurationName = Default, Spur = 2', 'Underspeed', 'v2.avi')}
    ${fluxRow('November 27, 2026 9:00:00 AM', '539 - ConfigurationName = Default, Spur = 1', 'Stopped Vehicle', 'v3.avi')}
  </tbody></table>`;
  const fev = extractFluxEvents(fluxHtml);
  ok(fev.length === 3 && fev[0].source === '539' && fev[0].video === '../videos/v1.avi', 'FLUX table parsing');

  let avi = null;
  if (process.env.CI) ok(ffmpeg && fs.existsSync(ffmpeg), 'ffmpeg-static installed (required for release builds)');
  if (ffmpeg && fs.existsSync(ffmpeg)) {
    avi = path.join(tmp, 'sample.avi');
    execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=1:size=64x48:rate=10', '-c:v', 'mpeg4', avi]);
  }
  const fluxZip = path.join(tmp, 'Reporting - FLUX.zip');
  await new Promise(resolve => {
    const z = new yazl.ZipFile();
    const root = 'Reporting - 20261202T100651/';
    z.addBuffer(Buffer.from('<meta http-equiv="refresh" content="0;url=report/index.html">'), root + 'index.html');
    z.addBuffer(Buffer.from(fluxHtml), root + 'report/index.html');
    for (const v of ['v1', 'v2', 'v3']) z.addBuffer(avi ? fs.readFileSync(avi) : Buffer.from('x'), `${root}videos/${v}.avi`);
    z.addBuffer(Buffer.from('junk'), `__MACOSX/${root}videos/._v1.avi`);
    z.end();
    z.outputStream.pipe(fs.createWriteStream(fluxZip)).on('close', resolve);
  });
  const fluxOut = path.join(tmp, 'flux_sorted');
  const noop = { log: () => {}, progress: () => {}, trash: async p => fs.rmSync(p, { recursive: true }), tr: i18n.tr };
  await assert.rejects(sortZip({ ...noop, zip: fluxZip, output: fluxOut, format: 'cascade' }), /FLUX/, 'wrong format hint');
  passed++;
  const fsum = Object.fromEntries(await sortZip({ ...noop, zip: fluxZip, output: fluxOut, format: 'flux', ffmpeg: avi ? ffmpeg : null }));
  ok(fsum.Underspeed === 2 && fsum.Stopped_Vehicle === 1, 'FLUX sort counts');
  const ext = avi ? 'mp4' : 'avi';
  ok(fs.existsSync(path.join(fluxOut, 'Underspeed', `v1.${ext}`)) && !fs.existsSync(path.join(fluxOut, 'Underspeed', 'v1.avi')) === !!avi,
    `FLUX video stored as ${ext}`);
  const finfo = JSON.parse(fs.readFileSync(path.join(fluxOut, 'report_info.json'), 'utf8'));
  ok(finfo.format === 'flux' && finfo.sources.join() === '539,542' && finfo.videos[`v1.${ext}`].source === '539', 'FLUX report_info');
  ok(report.loadReport(fluxOut).cameraRows.find(c => c.type === '539').u === 2, 'FLUX camera report');

  // --- sorting
  const zip = path.join(tmp, 'Ereignisbericht.zip');
  await makeZip(zip);
  const out = path.join(tmp, 'sorted_videos');
  const logs = [];
  const summary = await sortZip({ zip, output: out, log: m => logs.push(m), progress: () => {}, trash: async p => fs.rmSync(p, { recursive: true }), tr: i18n.tr });
  const counts = Object.fromEntries(summary);
  ok(counts.Fallen_Object === 2 && counts.Stopped_Vehicle === 1 && counts.Underspeed === 1, 'sort counts');
  ok(counts.Level_of_Service_3 === 0 && logs.some(l => l.includes('missing.mp4')), 'missing video reported');
  ok(ops.hasClassFolders(path.join(out, 'Fallen_Object')), 'class folders created');
  const a1 = path.join(out, 'Fallen_Object', 'a1.mp4');
  ok(fs.statSync(a1).mtime.getHours() === 14 && fs.statSync(a1).mtime.getMinutes() === 28, 'event time as file date');
  const info = JSON.parse(fs.readFileSync(path.join(out, 'report_info.json'), 'utf8'));
  ok(info.sources.length === 3 && info.videos['a1.mp4'].source === 'K106_s', 'report_info.json');

  // sorting again moves the old result to the "trash"
  await sortZip({ zip, output: out, log: () => {}, progress: () => {}, trash: async p => fs.rmSync(p, { recursive: true }), tr: i18n.tr });
  ok(fs.existsSync(a1), 'resort');

  // --- explorer listing & rating queue
  const list = ops.listDir(out, 'name');
  ok(list.every(e => e.isDir) && list.find(e => e.name === 'Fallen_Object').videoCount === 2, 'listDir');
  ok(ops.guessFolder(path.join(out, 'Fallen_Object', 'true alarm')) === out, 'guessFolder from class folder');
  ok(ops.unratedVideos(out, 'name').length === 4, 'unrated queue');

  // --- classify + undo
  const r1 = ops.classify([a1, path.join(out, 'Stopped_Vehicle', 'b1.mp4')], false);
  ok(r1.moves.length === 2 && fs.existsSync(path.join(out, 'Fallen_Object', 'false alarm', 'a1.mp4')), 'classify false');
  const r2 = ops.classify([path.join(out, 'Fallen_Object', 'false alarm', 'a1.mp4')], true);
  ok(fs.existsSync(path.join(out, 'Fallen_Object', 'true alarm', 'a1.mp4')), 'reclassify false -> true');
  ops.undo(r2.moves);
  ok(fs.existsSync(path.join(out, 'Fallen_Object', 'false alarm', 'a1.mp4')), 'undo');
  ok(ops.ratingCounts(out).rated === 2 && ops.ratingCounts(out).total === 4, 'rating counts');
  ok(ops.categoryFor(path.join(out, 'Fallen_Object', 'false alarm', 'a1.mp4')) === path.join(out, 'Fallen_Object'), 'categoryFor');

  // transfer with name clash
  fs.writeFileSync(path.join(out, 'Underspeed', 'true alarm', 'c1.mp4'), 'other');
  const t = ops.transferAll([path.join(out, 'Underspeed', 'c1.mp4')], path.join(out, 'Underspeed', 'true alarm'));
  ok(t.moves[0] && path.basename(t.moves[0].to) === 'c1 (2).mp4', 'unique name on clash');

  // --- report
  const rep = report.loadReport(out);
  const fo = rep.rows.find(x => x.type === 'Fallen_Object');
  ok(fo.f === 1 && fo.u === 1 && rep.cameras === 3 && rep.days === 7, 'report rows / cameras / days');
  ok(rep.hasCameraData && rep.cameraRows.find(c => c.type === 'K104_s').t === 2, 'camera rows incl. duplicate name');
  // --- bad weather flags: follow moves and undo, counted separately in the report
  const fa1 = path.join(out, 'Fallen_Object', 'false alarm', 'a1.mp4');
  ok(flags.setBadWeather([fa1], true) === 1 && flags.isBadWeather(fa1), 'set bad weather');
  const r3 = ops.classify([fa1], true);
  flags.followMoves(r3.moves);
  const ta1 = path.join(out, 'Fallen_Object', 'true alarm', 'a1.mp4');
  ok(flags.isBadWeather(ta1), 'bad weather follows classify');
  ops.undo(r3.moves);
  flags.followMoves(r3.moves.map(m => ({ from: m.to, to: m.from, copied: false })));
  ok(flags.isBadWeather(fa1), 'bad weather follows undo');
  const wfo = report.loadReport(out).rows.find(x => x.type === 'Fallen_Object');
  ok(wfo.f === 1 && wfo.wf === 1 && wfo.wt === 0, 'report counts bad weather');
  ok(flags.setComment(fa1, { cause: ' Shadow ', action: 'Mask zone' }) && flags.getComment(fa1).cause === 'Shadow', 'set comment');
  const r4 = ops.classify([fa1], true);
  flags.followMoves(r4.moves);
  const c4 = flags.getComment(ta1);
  ok(c4.action === 'Mask zone' && c4.suggestions.cause[0] === 'Shadow', 'comment follows classify + suggestions');
  ops.undo(r4.moves);
  flags.followMoves(r4.moves.map(m => ({ from: m.to, to: m.from, copied: false })));
  const rc = report.loadReport(out).comments;
  ok(rc.length === 1 && rc[0].rating === 'false' && rc[0].type === 'Fallen_Object' && rc[0].badWeather, 'report lists comments');
  flags.setComment(fa1, { cause: '', action: '' });
  ok(report.loadReport(out).comments.length === 0, 'empty comment removed');
  flags.setBadWeather([fa1], false);
  ok(!fs.existsSync(path.join(out, flags.FLAGS_FILE)), 'flags file removed when empty');
  report.saveSettings(out, { cameraModel: 'xml2', cameras: 20, days: 7 });
  ok(report.loadReport(out).settings.cameraModel === 'xml2', 'report settings persisted');

  // --- excel
  const xlsx = path.join(tmp, 'report.xlsx');
  const labels = new Proxy({}, { get: (_o, k) => String(k) });
  await writeExcel({
    folder: out, periodText: 'p', cameras: 3, days: 7, cameraModel: 'AI', cameraName: 'Test', sensor: 'Visual', site: 'Tunnel',
    overallText: 'x', hasCameraData: true, totalRate: 0.1,
    rows: rep.rows.map(x => ({ ...x, rate: x.f / 21, target: 0.05, evaluation: 'ok' })),
    cameraRows: rep.cameraRows.map(x => ({ ...x, rate: x.f / 7 })), labels,
  }, xlsx);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(xlsx);
  const ws = wb.getWorksheet('Report');
  ok(ws.getCell('B4').value === 3 && ws.getCell('G14').value.formula.includes('$B$4*$B$5'), 'excel formulas');
  ok(wb.worksheets.length === 2 && wb.worksheets[1].getCell('B2').value.formula === 'Report!B5', 'excel camera sheet');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`✅ ${passed} checks passed (${process.platform}, ffmpeg: ${avi ? 'yes' : 'no'})`);
})().catch(e => {
  console.error('❌', e);
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(1);
});
