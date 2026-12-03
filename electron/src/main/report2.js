'use strict';
// Project Report (extended PDF report): per-folder fields, per-project revisions / history, table of contents with page numbers.
const fs = require('fs');
const path = require('path');

const FOLDER_FILE = 'report2.json';

function readJSON(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (_) { return fallback; }
}

/** Fields of the Project Report saved next to the sorted videos (null if never saved). */
function loadFolder(dir) {
  return readJSON(path.join(dir, FOLDER_FILE), null);
}

function saveFolder(dir, data) {
  try { fs.writeFileSync(path.join(dir, FOLDER_FILE), JSON.stringify(data, null, 2)); return true; } catch (_) { return false; }
}

/** Project store (revisions + history of all exports), keyed by project name – survives new weekly ZIPs. */
function projectStore(userData) {
  const file = path.join(userData, 'report2_projects.json');
  const all = () => readJSON(file, {});
  const key = name => String(name || '').trim().toLowerCase() || '(no project)';
  return {
    get(name) {
      const p = all()[key(name)] || {};
      return { revisions: p.revisions || [], history: p.history || [] };
    },
    /** Adds the revision and replaces the history entry of the same period. */
    commit(name, revision, snapshot) {
      const data = all();
      const k = key(name);
      const p = data[k] || { revisions: [], history: [] };
      if (revision) p.revisions = (p.revisions || []).concat(revision);
      if (snapshot) p.history = (p.history || []).filter(h => h.period !== snapshot.period).concat(snapshot);
      p.history.sort((a, b) => (a.from || 0) - (b.from || 0));
      data[k] = p;
      fs.writeFileSync(file, JSON.stringify(data, null, 2));
      return p;
    },
    removeHistory(name, period) {
      const data = all();
      const p = data[key(name)];
      if (!p) return null;
      p.history = (p.history || []).filter(h => h.period !== period);
      fs.writeFileSync(file, JSON.stringify(data, null, 2));
      return p;
    },
  };
}

/** Page (1-based) on which each heading marker ⟦id⟧ appears, using the text layer of a rendered PDF. */
async function headingPages(pdfBuffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfBuffer), isEvalSupported: false, verbosity: 0 }).promise;
  const pages = {};
  for (let n = 1; n <= doc.numPages; n++) {
    const text = (await (await doc.getPage(n)).getTextContent()).items.map(i => i.str).join('');
    for (const m of text.matchAll(/⟦(h\d+)⟧/g)) if (!pages[m[1]]) pages[m[1]] = n;
  }
  await doc.destroy();
  return pages;
}

/** Renders twice when the HTML has a table of contents: first to find the pages, then with the page numbers. */
async function renderWithToc(html, renderPDF) {
  const first = await renderPDF(html);
  if (!html.includes('data-toc=')) return first;
  const pages = await headingPages(first);
  return renderPDF(html.replace(/<span data-toc="(h\d+)">[^<]*<\/span>/g, (_m, id) => `<span>${pages[id] || ''}</span>`));
}

module.exports = { loadFolder, saveFolder, projectStore, renderWithToc, headingPages };
