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
export const worksHref = (route = '', task = '') => `#/luot?tab=bai-lam${route ? `&duong=${route}` : ''}${task ? `&bai=${encodeURIComponent(task)}` : ''}`;
export const COMPARE_HREF = '#/bang-diem?tab=so-sanh';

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
