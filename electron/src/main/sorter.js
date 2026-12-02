'use strict';
// Sorts the videos of an event report ZIP by event type (port of the Swift `Sorter`).
const fs = require('fs');
const path = require('path');
const yauzl = require('yauzl');
const { execFile } = require('child_process');

/** Report formats: Cascade (index.html in the ZIP root, MP4) and FLUX (report/index.html, AVI). */
const FORMATS = ['cascade', 'flux'];

const TRUE_ALARM = 'true alarm';
const FALSE_ALARM = 'false alarm';
const REPORT_INFO = 'report_info.json';

function openZip(file) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, autoClose: false, decodeStrings: true }, (err, zip) => (err ? reject(err) : resolve(zip)));
  });
}

function readAllEntries(zip) {
  return new Promise((resolve, reject) => {
    const entries = [];
    zip.on('entry', e => { entries.push(e); zip.readEntry(); });
    zip.on('end', () => resolve(entries));
    zip.on('error', reject);
    zip.readEntry();
  });
}

function openStream(zip, entry) {
  return new Promise((resolve, reject) => zip.openReadStream(entry, (err, s) => (err ? reject(err) : resolve(s))));
}

async function readEntryText(zip, entry) {
  const stream = await openStream(zip, entry);
  const chunks = [];
  for await (const c of stream) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

async function extractEntry(zip, entry, dest) {
  const stream = await openStream(zip, entry);
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(dest);
    stream.on('error', reject);
    out.on('error', reject);
    out.on('finish', resolve);
    stream.pipe(out);
  });
}

function stripTags(s) {
  let t = s.replace(/<[^>]+>/g, '');
  const ents = { '&amp;': '&', '&nbsp;': ' ', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
  for (const [k, v] of Object.entries(ents)) t = t.split(k).join(v);
  return t.trim();
}

const MONTHS = { jan: 1, feb: 2, mär: 3, mae: 3, mar: 3, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9,
  okt: 10, oct: 10, nov: 11, dez: 12, dec: 12, fév: 2, fev: 2, avr: 4, jui: 7, aoû: 8, aou: 8, déc: 12 };

/**
 * Parses e.g. "19 Nov. 2026 um 14:28:44" (Cascade, German), "19 Nov 2026 at 14:28:44" (English)
 * or "November 25, 2026 1:43:08 PM" (FLUX).
 */
function parseEventDate(text) {
  const t = text.split(/\s+/).filter(Boolean).join(' ');
  const month = name => MONTHS[name.toLowerCase().slice(0, 3)];
  let m = /(\d{1,2})\.?\s+([A-Za-zÄäÖöÜüéû]+)\.?,?\s+(\d{4}),?\s+(?:um|at|à)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t);
  if (m && month(m[2])) return new Date(+m[3], month(m[2]) - 1, +m[1], +m[4], +m[5], +(m[6] || 0));
  m = /([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(?:at\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(t);
  if (m && month(m[1])) {
    let h = +m[4];
    if (m[7]) { const pm = m[7].toUpperCase() === 'PM'; if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
    return new Date(+m[3], month(m[1]) - 1, +m[2], h, +m[5], +(m[6] || 0));
  }
  return null;
}

function tableRows(html) {
  const rows = [];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let row;
  while ((row = rowRe.exec(html))) {
    const cells = [];
    const cellRe = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    let c;
    while ((c = cellRe.exec(row[1]))) cells.push(c[1]);
    if (cells.length) rows.push(cells);
  }
  return rows;
}

/**
 * FLUX report (report/index.html): Start time | End time | Event source | Type | Description | Image | Image sequence.
 * Event source looks like "539 - ConfigurationName = Default, Spur = 1" -> camera "539".
 */
function extractFluxEvents(html) {
  const events = [];
  for (const cells of tableRows(html)) {
    if (cells.length < 7) continue;
    const type = stripTags(cells[3]);
    const href = /href=["']([^"']*videos\/[^"']+\.(?:avi|mp4|mov|m4v|mkv))["']/i.exec(cells[6]);
    if (!type || !href) continue;
    const source = stripTags(cells[2]).split(/\s+-\s+/)[0].trim();
    events.push({ type, video: href[1], start: parseEventDate(stripTags(cells[0])), source });
  }
  return events;
}

function extractEvents(html) {
  const events = [];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let row;
  while ((row = rowRe.exec(html))) {
    const cells = [];
    const cellRe = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    let c;
    while ((c = cellRe.exec(row[1]))) cells.push(c[1]);
    if (cells.length < 10) continue;
    const type = stripTags(cells[4]);
    const href = /href=["'](videos\/[^"']+\.mp4)["']/i.exec(cells[9]);
    if (!type || !href) continue;
    events.push({ type, video: href[1], start: parseEventDate(stripTags(cells[0])), source: stripTags(cells[3]) });
  }
  return events;
}

function remux(ffmpeg, src, dest) {
  return new Promise((resolve, reject) => {
    execFile(ffmpeg, ['-y', '-loglevel', 'error', '-fflags', '+genpts', '-i', src, '-c', 'copy', '-movflags', '+faststart', dest],
      { windowsHide: true }, (err, _out, stderr) => (err ? reject(new Error(stderr || err.message)) : resolve()));
  });
}

const isJunk = name => name.split('/').some(p => p === '__MACOSX' || p.startsWith('._'));

function folderName(type) {
  const n = type.replace(/[ /:\\]/g, '_').replace(/[<>"|?*]/g, '_');
  return n || 'Unknown';
}

function isoNoMillis(d) { return d.toISOString().replace(/\.\d{3}Z$/, 'Z'); }

/**
 * @param {object} o
 * @param {string} o.zip       path of the ZIP file
 * @param {string} o.output    path of the sorted_videos folder to create
 * @param {(msg:string)=>void} o.log
 * @param {(value:number, key:string, ...args)=>void} o.progress  value 0…1, i18n key + args
 * @param {(p:string)=>Promise<void>} o.trash  moves an existing folder to the trash
 * @param {(key:string, ...args)=>string} o.tr
 * @returns {Promise<Array<[string, number]>>} folder name and count
 */
async function sortZip({ zip: zipPath, output, log, progress, trash, tr, format = 'cascade', ffmpeg = null }) {
  progress(0.02, 'Reading ZIP contents…');
  log(tr('📦 Reading ZIP contents…'));
  const zip = await openZip(zipPath);
  try {
    const entries = (await readAllEntries(zip)).filter(e => !isJunk(e.fileName));
    const byName = new Map(entries.map(e => [e.fileName, e]));
    const depth = e => e.fileName.split('/').length;

    const htmlFor = fmt => entries
      .filter(e => (fmt === 'flux' ? /(^|\/)report\/index\.html$/i : /(^|\/)index\.html$/i).test(e.fileName))
      .sort((a, b) => depth(a) - depth(b))[0];
    const indexEntry = htmlFor(format);
    const otherName = format === 'flux' ? 'Cascade' : 'FLUX';
    const wrongFormat = () => new Error(tr('This does not look like a %@ report. Try “%@” in step 1.',
      format === 'flux' ? 'FLUX' : 'Cascade', otherName));
    if (!indexEntry) {
      if (htmlFor(format === 'flux' ? 'cascade' : 'flux')) throw wrongFormat();
      throw new Error(tr('index.html was not found in the ZIP file.'));
    }
    const htmlDir = path.posix.dirname(indexEntry.fileName);

    progress(0.06, 'Reading index.html…');
    log(tr('📄 Reading %@…', indexEntry.fileName));
    const html = await readEntryText(zip, indexEntry);
    const events = format === 'flux' ? extractFluxEvents(html) : extractEvents(html);
    log(tr('✅ Found %@ events with video', events.length));
    const undated = events.filter(e => !e.start).length;
    if (undated) log(tr('⚠️ Could not read start time for %@ events', undated));
    if (!events.length) {
      const other = format === 'flux' ? extractEvents(html) : (htmlFor('flux') ? [1] : []);
      if (other.length) throw wrongFormat();
      throw new Error(tr('No events with videos found in index.html.'));
    }
    const needsRemux = events.some(e => !/\.mp4$/i.test(e.video));
    if (needsRemux && !ffmpeg) log(tr('⚠️ ffmpeg not available – AVI videos are kept and cannot be played in the app'));

    if (fs.existsSync(output)) {
      log(process.platform === 'win32' ? '♻️ ' + tr('Moving existing sorted_videos folder to the Recycle Bin')
        : tr('♻️ Moving existing sorted_videos folder to the Trash'));
      await trash(output);
    }
    fs.mkdirSync(output, { recursive: true });

    const counts = new Map();
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const name = folderName(ev.type);
      if (!counts.has(name)) counts.set(name, 0);
      const folder = path.join(output, name);
      fs.mkdirSync(path.join(folder, TRUE_ALARM), { recursive: true });
      fs.mkdirSync(path.join(folder, FALSE_ALARM), { recursive: true });

      const entryName = path.posix.normalize(path.posix.join(htmlDir === '.' ? '' : htmlDir, ev.video)).replace(/^\.\//, '');
      let fileName = path.posix.basename(entryName);
      progress(0.1 + 0.9 * i / events.length, 'Copying video %@ of %@: %@', i + 1, events.length, fileName);
      const entry = byName.get(entryName);
      if (!entry) { log(tr('⚠️ Not found in ZIP: %@', entryName)); continue; }
      let dest = path.join(folder, fileName);
      await extractEntry(zip, entry, dest);
      if (ffmpeg && !/\.mp4$/i.test(fileName)) {
        // AVI (FLUX) -> MP4 without re-encoding, so the player can show it
        const mp4Name = fileName.replace(/\.[^.]+$/, '.mp4');
        const mp4 = path.join(folder, mp4Name);
        try {
          await remux(ffmpeg, dest, mp4);
          fs.rmSync(dest, { force: true });
          dest = mp4;
          fileName = mp4Name;
        } catch (e) {
          fs.rmSync(mp4, { force: true });
          log(tr('⚠️ Could not convert %@ to MP4: %@', fileName, e.message.split('\n')[0]));
        }
      }
      ev.file = fileName;
      // Event start time as file date -> explorer can sort by event time
      if (ev.start) { try { fs.utimesSync(dest, ev.start, ev.start); } catch (_) { /* ignore */ } }
      counts.set(name, counts.get(name) + 1);
    }

    writeReportInfo(output, path.basename(zipPath), events, format);
    progress(1, 'Done!');
    return [...counts.entries()];
  } finally {
    zip.close();
  }
}

/** Same format as the Swift app: cameras, period and per-video metadata for the report. */
function writeReportInfo(output, zipName, events, format) {
  const dates = events.map(e => e.start).filter(Boolean).map(d => d.getTime());
  const info = {
    zip: zipName,
    format,
    events: events.length,
    sources: [...new Set(events.map(e => e.source).filter(Boolean))].sort(),
  };
  if (dates.length) {
    info.first = isoNoMillis(new Date(Math.min(...dates)));
    info.last = isoNoMillis(new Date(Math.max(...dates)));
  }
  const videos = {};
  for (const ev of events) {
    const v = { source: ev.source, type: ev.type };
    if (ev.start) v.start = isoNoMillis(ev.start);
    videos[ev.file || path.posix.basename(ev.video)] = v;
  }
  info.videos = videos;
  fs.writeFileSync(path.join(output, REPORT_INFO), JSON.stringify(info, null, 2));
}

module.exports = { sortZip, extractEvents, extractFluxEvents, FORMATS, parseEventDate, folderName, TRUE_ALARM, FALSE_ALARM, REPORT_INFO };
