// What the Tài liệu page takes: documents and resources for a discipline, never a harness or a code folder. A zip of a
// harness dropped there was unpacked into one "document" per file (2026-12-17: 255 files, mostly .py and SKILL.md);
// harness folders go to the Harness page, where each member's zip is compared with Châu's.
//
// A file marks a harness folder when its name is one only a harness or an agent plugin has. public/ws.js keeps the same
// list (HARNESS_MARKER there) to stop such a zip in the browser before anything is sent.
export const HARNESS_MARKER = /(^|\/)(SKILL\.md|plugin\.ya?ml|submission\.ya?ml|__init__\.py|pyproject\.toml|requirements\.txt)$/i;
export const isHarnessMarker = (name) => HARNESS_MARKER.test(String(name || ''));

// The documents to leave off the page: every file that came from the same zip (same person, same zip name) as a marker
// file. The rows stay in the data (nothing is deleted); the page and the counts just do not list them.
export function harnessZipFiles(files) {
  const zips = new Set();
  for (const f of files || []) if (f.fromZip && isHarnessMarker(f.name)) zips.add(`${f.by}\u0000${f.fromZip}`);
  return new Set((files || []).filter((f) => f.fromZip && zips.has(`${f.by}\u0000${f.fromZip}`)).map((f) => f.id));
}
