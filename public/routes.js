// Addresses of the web that more than one page builds, and the old addresses that still work. No DOM and no import, so
// the tests run this file as it is.
//
// One page per dev task, the task dossier (dossier.js): #/bai/<task>?tab=de|bai-lam|nhat-ky|agent|phieu. Every task name
// on the web links there. A run's work opens in its tab "bai-lam": &xem=<work> picks the run, &o=nx|de the side panel.
export const DOSSIER_TABS = ['de', 'bai-lam', 'nhat-ky', 'agent', 'phieu'];
export const taskHref = (id, tab = '') => `#/bai/${encodeURIComponent(id)}${tab ? `?tab=${tab}` : ''}`;
// The work of a run. Without its task (a mention from before the task was kept) the address goes to the list of works,
// which looks the task up in the pack index and moves on to the dossier.
export const workHref = (id, task = '', o = '') => (task ? `${taskHref(task, 'bai-lam')}&xem=${encodeURIComponent(id)}` : `#/luot?tab=bai-lam&xem=${encodeURIComponent(id)}`)
  + (o ? `&o=${o}` : '');
// Two runs of one task compared (dossier.js → workdiff.js): A on the left, B on the right, changes counted from A to B.
export const runPairHref = (task, a, b) => `${taskHref(task, 'bai-lam')}&so=${encodeURIComponent(a)},${encodeURIComponent(b)}`;
export const worksHref = (route = '', task = '') => `#/luot?tab=bai-lam${route ? `&duong=${route}` : ''}${task ? `&bai=${encodeURIComponent(task)}` : ''}`;
export const COMPARE_HREF = '#/bang-diem?tab=so-sanh';

// The pages inside a page, each with an address of its own (?tab=<key>; '' is the page's first one). The sidebar lists
// them under their page while that page is open, so they are seen without looking for a tab strip; on a narrow screen,
// where the sidebar is one row of icons, the strip above the content does the same job. One list, both places.
export const SUBNAV = {
  luot: [['', 'Các bài'], ['luot', 'Lượt có log'], ['bai-lam', 'Bài làm đã chạy']],
  'bang-diem': [['', 'Bảng điểm'], ['so-sanh', 'So sánh phiên bản']],
  harness: [['', 'Tải harness'], ['agent', 'Tool của agent'], ['tool', 'Tool và người chạy'], ['theo-doi', 'Bảng theo dõi lượt chạy'], ['suc-khoe', 'Sức khỏe Tool & Skill']],
  agent: [['', 'Một bài'], ['ma-tran', 'Ma trận 29 bài'], ['danh-muc', 'Danh mục note']],
};
export const subHref = (page, key = '') => `#/${page}${key ? `?tab=${key}` : ''}`;
// The sub-page an address shows: the one its ?tab= names, else the first. null for a page with no sub-pages, and for a
// detail view inside the page (#/luot/<run>), which is none of them.
export function subOf(page, detail = '', query = '') {
  const list = SUBNAV[page];
  if (!list || detail) return null;
  const tab = new URLSearchParams(query).get('tab') || '';
  return (list.find(([k]) => k === tab) || list[0])[0];
}

// Old addresses (links in the activity log, in a mention, in a bookmark) and where they go now. The page replaces the
// address (location.replace), so going back does not land on the old one again.
//   string           the new address
//   { work, o }      the work of a run: the task is looked up in the pack index first (dossier.js, workTarget)
//   ''               not an old address
export function legacyTarget(hash) {
  const [path, query = ''] = String(hash || '').split('?');
  const parts = path.split('/');
  const page = parts[1] || '';
  const q = new URLSearchParams(query);
  const o = ['nx', 'de'].includes(q.get('o')) ? q.get('o') : '';
  // #/luot?bai=<task>: the run kit of one task, now the first tab of its dossier.
  if (page === 'luot' && !parts[2] && q.get('bai') && !q.has('tab')) return taskHref(q.get('bai'));
  // #/do and #/luot?tab=so-sanh: "So sánh phiên bản", now a tab of Bảng điểm & So sánh.
  if (page === 'do' || (page === 'luot' && !parts[2] && q.get('tab') === 'so-sanh')) return COMPARE_HREF;
  // #/harness?tab=ket-qua: "Kết quả đã chạy", now the tab "Bài làm đã chạy" of 29 bài dev; one run's work, its dossier.
  if (page === 'harness' && q.get('tab') === 'ket-qua') {
    if (q.get('xem')) return { work: q.get('xem'), o };
    const route = q.get('duong') || ''; const task = q.get('bai') || '';
    return worksHref(/^[a-z]{2,8}$/.test(route) ? route : '', task);
  }
  // The list of works asked for one run (workHref without a task): on to its dossier once the task is known.
  if (page === 'luot' && !parts[2] && q.get('tab') === 'bai-lam' && q.get('xem')) return { work: q.get('xem'), o };
  return '';
}
