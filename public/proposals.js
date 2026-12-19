// "Đơn sửa" (Change Requests): conflict-free editing for Notes & Lessons with Before/After diff and 3-way merge.
import { S, $, h, raw, esc, api, toast, refresh, render, copy, openDialog, later, md,
  PEOPLE, DISC, STATUS, TPL, TSTATUS, VERDICT, who, when, ago, hhmm, st, meter, issuesHtml, nextStep,
  commentsHtml, hunksHtml, fieldDiffHtml, FIELD_LABEL, fmtFieldVal, actions, changes, lessonTitle,
  allItems, itemOf, testsOf, pullCmd } from './core.js';

const ACTIVE = ['nhap', 'dang_thu', 'cho_duyet', 'tra_lai'];
// The first harness pack that carries a knowledge version (S.d.builds is newest first; a pack records the version the
// project pulled before it was packed).
const packWith = (version) => [...(S.d.builds || [])].reverse().find((b) => (Number(b.knowledge_version) || 0) >= version);
const MERGED_HEAD = '## Team lessons (merged';

function opt(map, cur) { return Object.entries(map).map(([k, l]) => h`<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`); }

// ---------- Create new proposal dialog (callable from #/don, #/skill, #/bai-hoc, #/phieu) ----------
export function newProposalDialog(pre = {}) {
  const targetType = pre.targetType || 'note';
  const notes = S.d.notes.filter((n) => n.type !== 'lessons');
  const lessons = S.d.state.lessons.filter((l) => l.status !== 'da_gop' && !l.mergeInto);
  const tickets = S.d.state.tickets.filter((t) => t.status !== 'dong');
  let uploadedText = null;
  let uploadedName = '';
  const dlg = openDialog(targetType === 'new_note' ? 'Tạo đơn thêm note mới' : 'Tạo đơn sửa mới', h`<div class="form" style="padding:0">
    <p class="small muted">Đơn chụp lại bản hiện tại làm mốc "Trước". Nhiều người cùng sửa một file sẽ có đơn riêng không đè nhau; Châu duyệt xong tự ghép an toàn.</p>
    <div class="row2">
      <label>Loại đơn<select data-pt>${[['note', 'Sửa Note skill (.md)'], ['new_note', 'Tạo Note tham khảo mới (.md)'], ['lesson', 'Sửa Bài học đã có']].map(([k, l]) => h`<option value="${k}" ${k === targetType ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label data-pexist>Mục cần sửa<select data-pid></select></label>
    </div>
    <div class="stack" data-pnew style="display:none;gap:10px">
      <div class="row2">
        <label>Ngành<select data-nprefix>${[['ee', 'Điện'], ['me', 'Cơ khí'], ['fire', 'Phòng cháy'], ['ce', 'Xây dựng'], ['st', 'Kết cấu']].map(([k, l]) => h`<option value="${k}">${l}</option>`)}</select></label>
        <label>Chủ đề (tiếng Anh)<input data-nslug placeholder="ví dụ: generator sizing"><span class="help">Tên file: ref-&lt;ngành&gt;-&lt;chủ-đề&gt;.md</span></label>
      </div>
      <div class="row"><label class="btn sm">Nạp sẵn từ file .md (tùy chọn)<input type="file" accept=".md,text/markdown" data-nfile hidden></label><span class="small muted" data-nfname>Chưa chọn file (tạo từ mẫu sẵn)</span></div>
    </div>
    <label>Tiêu đề đơn<input data-ptitle value="${pre.title || ''}" placeholder="Ví dụ: Thêm bước kiểm tra hệ số nhiệt độ dây dẫn"></label>
    <label>Lý do sửa (người duyệt đọc dòng này đầu tiên)<textarea rows="2" data-preason placeholder="Sửa lỗi gì, căn cứ từ lượt chạy hay tài liệu nào">${pre.reason || ''}</textarea></label>
    <label>Gắn với phiếu lỗi (nếu có)<select data-ptk><option value="">Không gắn phiếu</option>${tickets.map((t) => h`<option value="${t.id}" ${t.id === pre.ticket ? 'selected' : ''}>${t.id} · ${t.title}</option>`)}</select></label>
  </div>`, h`<span class="small tag-bad" data-msg></span><button class="btn primary" data-go>Tạo đơn</button>`);

  const selType = dlg.querySelector('[data-pt]');
  const selId = dlg.querySelector('[data-pid]');
  const existWrap = dlg.querySelector('[data-pexist]');
  const newWrap = dlg.querySelector('[data-pnew]');
  const fileIn = dlg.querySelector('[data-nfile]');
  const fileLbl = dlg.querySelector('[data-nfname]');
  const slugIn = dlg.querySelector('[data-nslug]');
  const fillTargets = (tp) => {
    const isNewNote = tp === 'new_note';
    existWrap.style.display = isNewNote ? 'none' : '';
    newWrap.style.display = isNewNote ? '' : 'none';
    if (isNewNote) return;
    if (tp === 'note') {
      const def = pre.targetId && notes.some((n) => n.name === pre.targetId) ? pre.targetId : notes[0]?.name || '';
      selId.innerHTML = notes.map((n) => h`<option value="${n.name}" ${n.name === def ? 'selected' : ''}>${n.name}.md · ${DISC[n.disc]} (${n.words}/${n.limit} chữ)</option>`.s).join('');
    } else {
      const def = pre.targetId && lessons.some((l) => l.id === pre.targetId) ? pre.targetId : lessons[0]?.id || '';
      selId.innerHTML = lessons.length
        ? lessons.map((l) => h`<option value="${l.id}" ${l.id === def ? 'selected' : ''}>${l.id} · ${lessonTitle(l)} (${DISC[l.disc]})</option>`.s).join('')
        : '<option value="">Chưa có bài học nào để tạo đơn sửa</option>';
    }
  };
  fillTargets(targetType);
  selType.onchange = () => fillTargets(selType.value);
  fileIn.onchange = async () => {
    const f = fileIn.files?.[0];
    if (!f) return;
    uploadedText = await f.text();
    uploadedName = f.name;
    fileLbl.textContent = `Đã nạp ${f.name}`;
    if (!slugIn.value.trim()) {
      slugIn.value = f.name.replace(/\.md$/i, '').replace(/^ref-[a-z]+-/, '').replace(/-/g, ' ');
    }
  };

  dlg.querySelector('[data-go]').onclick = async () => {
    const msg = dlg.querySelector('[data-msg]');
    const tp = selType.value;
    let apiType = tp;
    let tid = selId.value;
    let afterText;
    if (tp === 'new_note') {
      apiType = 'note';
      const rawSlug = slugIn.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const fileStem = uploadedName.replace(/\.md$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const slug = rawSlug || fileStem.replace(/^ref-[a-z]+-/, '');
      if (!slug) { msg.textContent = 'Nhập chủ đề (tiếng Anh) hoặc nạp file .md.'; slugIn.focus(); return; }
      tid = fileStem && !rawSlug && /^ref-[a-z]+-/.test(fileStem) ? fileStem : `ref-${dlg.querySelector('[data-nprefix]').value}-${slug}`;
      afterText = uploadedText !== null ? uploadedText
        : `# ${slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())}\nUse when: Task involves …\n\nApply the adopted code edition named in the project documents.\n\n## 1. …\n`;
    } else if (!tid) { msg.textContent = 'Chọn file/mục cần sửa.'; return; }
    const title = dlg.querySelector('[data-ptitle]').value.trim()
      || (tp === 'new_note' ? `Thêm note ${tid}.md` : `Sửa ${apiType === 'note' ? `${tid}.md` : tid}`);
    const reason = dlg.querySelector('[data-preason]').value.trim();
    const ticket = dlg.querySelector('[data-ptk]').value;
    try {
      const payload = { targetType: apiType, targetId: tid, title, reason, ticket };
      if (afterText !== undefined) payload.afterText = afterText;
      const r = await api('/api/proposal', payload);
      dlg.close();
      toast(`Đã tạo đơn ${r.proposal.id}`);
      const openTab = uploadedText !== null ? 'diff' : 'sua';
      S.propView = { id: '', tab: openTab, mode: 'effective', choices: {}, manual: false };
      await refresh();
      S.propCache[r.proposal.id] = r;
      location.hash = `#/don/${r.proposal.id}?tab=${openTab}`;
    } catch (err) { msg.textContent = err.message; }
  };
}

// ---------- List & unified review view (#/don) ----------
function itemCard(x) {
  return h`<article class="item"><div class="row" style="justify-content:space-between"><div class="row"><span class="chip">${x.kind}</span><span class="chip">${DISC[x.disc]}</span><span class="small muted">${who(x.by)}</span></div><a class="small" href="${x.href}">Mở</a></div>
    <div class="ttl">${x.title}</div>${x.text ? h`<p class="small muted clamp">${x.text}</p>` : ''}${nextStep(x, 0, true)}</article>`;
}

export function viewProposals(id, query) {
  if (id) return viewProposalDetail(id, query);
  const q = new URLSearchParams(query);
  if (q.get('moi') === '1' && S.propNewHash !== location.hash) {
    S.propNewHash = location.hash;
    setTimeout(() => {
      newProposalDialog({ targetType: q.get('type') || 'note', targetId: q.get('target') || '', ticket: q.get('ticket') || '' });
      history.replaceState(null, '', '#/don');
      S.propNewHash = null;
    }, 0);
  }
  const chau = S.as === 'chau';
  const rawTab = q.get('tab') || (chau ? 'cho_duyet' : 'mo');
  const validTabs = chau ? ['mo', 'cho_duyet', 'chay', 'xuat-ban', 'tat_ca'] : ['mo', 'cho_duyet', 'tat_ca'];
  const tab = validTabs.includes(rawTab) ? rawTab : (chau ? 'cho_duyet' : 'mo');
  S.propTab = tab;
  const f = S.propFilter;
  const { tabsHtml, listHtml } = proposalList(tab);
  const showFilter = tab === 'mo' || tab === 'tat_ca';
  return h`<div class="ph"><div><h1 tabindex="-1">Đơn &amp; Duyệt</h1><p>Đơn sửa độc lập (xem Trước ↔ Sau, tự ghép 3 chiều), hàng chờ duyệt, chạy thử và xuất bản phiên bản kiến thức.</p></div>
    <button class="btn primary" data-act="prop-new">Tạo đơn sửa</button></div>
  <div class="prop-bar" style="margin-bottom:14px">
    <span><b>Quy trình mới qua GitHub PR:</b> Mọi thay đổi harness, skill và prompt hiện được review qua <b>GitHub PRs</b> (<span class="mono">kaggle-harness/hermes-bundle/pulls</span>). Lịch sử đơn sửa cũ bên dưới vẫn giữ nguyên để tra cứu.</span>
    <div class="row" style="gap:6px">
      <a class="btn sm" href="#/harness">Mở Harness &amp; PRs</a>
      <a class="btn sm primary" href="https://github.com/kaggle-harness/hermes-bundle/pulls" target="_blank" rel="noopener noreferrer">Mở GitHub PRs</a>
    </div>
  </div>
  <div class="tabs page-tabs" role="tablist" id="prop-tabs" style="margin-bottom:14px">${tabsHtml}</div>
  ${showFilter ? h`<div class="filters" style="margin-bottom:16px">
    <input type="search" data-inp="prop-q" value="${f.q || ''}" placeholder="Tìm theo mã đơn, tên file hay tiêu đề" aria-label="Tìm đơn sửa">
    <label class="row small"><input type="checkbox" data-chg="prop-mine" ${f.mine ? 'checked' : ''}> Chỉ đơn của tôi</label>
  </div>` : ''}
  <div id="prop-list">${listHtml}</div>`;
}

function propTable(list, pm) {
  if (!list.length) return h`<div class="empty"><p>Chưa có đơn sửa nào ở mục này. Bấm <b>Tạo đơn sửa</b> để bắt đầu.</p></div>`;
  return h`<section class="card" style="overflow-x:auto"><table class="tbl">
    <tr><th>Mã</th><th>Đơn sửa &amp; File</th><th>Người gửi</th><th class="num">Thay đổi</th><th>Trạng thái</th><th>Cập nhật</th></tr>
    ${list.map((p) => {
      const m = pm[p.id] || {};
      const targetLabel = p.targetType === 'note' ? `${p.targetId}.md` : `Bài học ${p.targetId}`;
      return h`<tr class="${m.mergeStatus === 'conflict' ? 'row-drop' : ''}">
        <td class="mono"><a href="#/don/${p.id}">${p.id}</a></td>
        <td><a href="#/don/${p.id}"><b>${p.title}</b></a>
          <div class="row" style="margin-top:4px"><span class="chip mono">${targetLabel}</span><span class="chip">${DISC[m.disc] || 'Chung'}</span>
            ${m.mergeStatus === 'conflict' ? h`<span class="st tra_lai">Xung đột (${m.conflicts})</span>` : m.autoMerged ? h`<span class="st da_duyet">Tự ghép sạch</span>` : ''}
            ${m.otherCount ? h`<span class="chip">Cùng sửa với ${m.otherCount} đơn</span>` : ''}</div>
          ${p.reason ? h`<div class="small muted clamp" style="margin-top:2px">${p.reason}</div>` : ''}</td>
        <td>${who(p.by)}</td>
        <td class="num"><span class="stat-mini"><span class="p-add">+${m.added || 0}</span><span class="p-del">−${m.removed || 0}</span></span></td>
        <td>${st(p.status)}</td>
        <td class="small muted">${ago(p.updatedAt || p.at)}</td></tr>`;
    })}</table></section>`;
}

// The tab counts and the active panel, apart from the page, so typing in the search box repaints only these.
function proposalList(tab) {
  const f = S.propFilter;
  const chau = S.as === 'chau';
  const pm = S.d.proposalMeta || {};
  const allProps = S.d.state.proposals || [];
  const filteredProps = allProps.filter((p) => {
    if (f.mine && p.by !== S.as) return false;
    const kw = (f.q || '').toLowerCase().trim();
    if (kw && !`${p.id} ${p.title} ${p.targetId} ${p.reason || ''}`.toLowerCase().includes(kw)) return false;
    return true;
  });
  const openProps = filteredProps.filter((p) => ['nhap', 'dang_thu', 'tra_lai'].includes(p.status));
  const items = allItems();
  const otherTesting = items.filter((x) => x.type !== 'proposal' && x.status === 'dang_thu' && (chau || x.by === S.as));
  const reviewAll = items.filter((x) => x.status === 'cho_duyet');
  const reqs = S.d.state.requests.filter((r) => r.status === 'cho_bat');
  const approved = items.filter((x) => x.status === 'da_duyet');
  const pub = S.d.state.published;

  const tabs = [
    ['mo', `Đơn đang mở · ${openProps.length + otherTesting.length}`],
    ['cho_duyet', `Chờ duyệt · ${reviewAll.length}`],
    ...(chau ? [['chay', `Chạy thử · ${reqs.length}`], ['xuat-ban', `Xuất bản · ${approved.length}`]] : []),
    ['tat_ca', `Lịch sử đơn · ${filteredProps.length}`],
  ];
  const tabsHtml = h`${tabs.map(([k, l]) => h`<a role="tab" href="#/don?tab=${k}" aria-selected="${tab === k}">${l}</a>`)}`;

  let listHtml;
  if (tab === 'cho_duyet') {
    listHtml = reviewAll.length ? h`<div class="list-rows">${reviewAll.map((x) => {
      const ev = testsOf(x.type, x.id);
      const harm = ev.some((t) => t.verdict === 'co_hai');
      const m = x.type === 'proposal' ? pm[x.id] : null;
      return h`<div class="lrow"><div>
        <div class="row"><a href="${x.href}"><b>${x.title}</b></a><span class="chip">${x.kind}</span><span class="chip">${DISC[x.disc]}</span>
          ${m?.mergeStatus === 'conflict' ? h`<span class="st tra_lai">Xung đột (${m.conflicts})</span>` : m?.autoMerged ? h`<span class="st da_duyet">Tự ghép sạch</span>` : ''}
          ${m?.otherCount ? h`<span class="chip">Cùng sửa với ${m.otherCount} đơn</span>` : ''}</div>
        <div class="sub">${who(x.by)}${m ? ` · +${m.added || 0}/−${m.removed || 0}` : ''} · ${ev.length} bằng chứng thử${ev.length ? `: ${[...new Set(ev.map((t) => `${t.kind === 'hoi_thu' ? 'hỏi thử' : t.kind === 'chay_thu' ? 'chạy thử' : 'agent thấy gì'} ${VERDICT[t.verdict] || ''}`.trim()))].join(', ')}` : ''}</div>
        ${harm ? h`<span class="small tag-bad">Có lần hỏi thử kết luận "có hại": đọc kỹ trước khi nhận.</span>` : ''}</div>
        ${chau ? h`<button class="btn sm primary" data-flow="review:${x.type}:${x.id}">Duyệt</button>` : h`<a class="btn sm" href="${x.href}">Xem</a>`}</div>`;
    })}</div>`
      : h`<div class="empty"><p>Không có mục nào chờ duyệt.</p></div>`;
  } else if (tab === 'chay') {
    listHtml = reqs.length ? h`<div class="stack"><div class="list-rows">${reqs.map((r) => {
      const x = itemOf(r.type, r.item);
      return h`<div class="lrow"><div><b>${x?.title || r.item}</b><div class="sub">${who(r.by)} xin chạy ${r.tasks.join(', ')} · ${hhmm(r.at)}</div></div>
        <div class="row"><button class="quiet-act" data-refuse="${r.id}">Từ chối</button><button class="btn sm primary" data-run="${r.id}">Bật chạy thử</button></div></div>`;
    })}</div><p class="small muted">Bản thật: máy chạy bài kéo yêu cầu về, chạy sau bài hiện tại của hàng đợi chính, không chạy song song bài 8–12 GB.</p></div>`
      : h`<div class="empty"><p>Không có yêu cầu chạy thử nào chờ bật.</p></div>`;
  } else if (tab === 'xuat-ban') {
    listHtml = h`<div class="stack">${approved.length ? h`<div class="list-rows">${approved.map((x) => h`<a class="lrow" href="${x.href}"><div>${x.title}<div class="sub">${x.kind} · ${DISC[x.disc]} · ${who(x.by)}</div></div>${st(x.status)}</a>`)}</div>`
      : h`<div class="empty"><p>Chưa có mục nào đã duyệt chờ xuất bản.</p></div>`}
      <div class="row"><button class="btn primary" data-act="publish" ${approved.length ? '' : 'disabled'}>Xuất bản phiên bản ${pub.version + 1}</button>
        <span class="small muted">${approved.length ? `${approved.length} mục sẽ vào harness. Phiếu lỗi gắn với các mục này chuyển sang "Chờ đo lại".` : 'Cần ít nhất một mục đã duyệt.'}</span></div>
      <section class="card stack"><h2>Lịch sử phiên bản kiến thức</h2>
        ${S.d.state.versions.length ? h`<div style="overflow-x:auto"><table class="tbl"><tr><th>Phiên bản</th><th>Lúc</th><th>Người</th><th class="num">Tệp</th><th>Mục mới</th><th>Vào gói harness</th></tr>
          ${S.d.state.versions.map((v) => { const b = packWith(v.version); return h`<tr><td>v${v.version}</td><td>${when(v.at)}</td><td>${who(v.by)}</td><td class="num">${v.files}</td><td class="small">${v.items.map((i) => i.title).join(', ') || '—'}</td>
            <td class="small">${b ? h`<a href="#/harness">${b.commit ? `commit ${b.commit}` : 'gói'} · ${when(b.made)}</a>` : h`<span class="muted">chưa vào gói nào</span>`}</td></tr>`; })}</table></div>`
          : h`<p class="small muted">${pub.version ? `Phiên bản hiện tại ${pub.version} (${(pub.files || []).length} tệp, ${when(pub.at)}).` : 'Chưa xuất bản lần nào.'}</p>`}
        <p class="small muted">Xuất bản mới chỉ ghi phiên bản vào kho của web. Để agent dùng được, Châu kéo về dự án hackathon bằng <span class="mono">${pullCmd()}</span>, kiểm, rồi đóng gói harness; cột "Vào gói harness" hiện gói đầu tiên mang phiên bản đó.</p>
      </section></div>`;
  } else if (tab === 'tat_ca') {
    listHtml = propTable(filteredProps, pm);
  } else {
    listHtml = h`<div class="stack">${propTable(openProps, pm)}
      ${otherTesting.length ? h`<section class="stack" style="margin-top:8px"><h2>Bài học &amp; tài liệu đang thử · ${otherTesting.length}</h2><div class="cards">${otherTesting.map(itemCard)}</div></section>` : ''}</div>`;
  }
  return { tabsHtml, listHtml };
}

// ---------- Detail view (#/don/<id>) ----------
function loadProposal(id) {
  const c = S.propCache[id];
  if (!c) {
    S.propCache[id] = { loading: true };
    api(`/api/proposal/${encodeURIComponent(id)}`)
      .then((r) => { S.propCache[id] = r; render(); })
      .catch((e) => { S.propCache[id] = { error: e.message }; render(); });
    return null;
  }
  return c.loading ? null : c;
}

function viewProposalDetail(id, query) {
  const c = loadProposal(id);
  if (!c) return h`<div class="ph"><div><h1 tabindex="-1">Đơn sửa ${id}</h1><p>Đang tải chi tiết và đối chiếu Trước ↔ Sau…</p></div></div>`;
  if (c.error) return h`<div class="ph"><div><h1 tabindex="-1">Không đọc được đơn ${id}</h1><p>${c.error}</p></div><a class="btn" href="#/don">Về danh sách đơn</a></div>`;

  const p = c.proposal;
  const ev = c.eval;
  const v = S.propView;
  const editable = ['nhap', 'dang_thu', 'tra_lai'].includes(p.status) && (p.by === S.as || S.as === 'chau');
  const qTab = new URLSearchParams(query).get('tab');
  if (v.id !== id || v.draftTitle === undefined) {
    Object.assign(v, { id, tab: qTab || (ev.merge.status === 'conflict' ? 'xung-dot' : editable && p.by === S.as && p.status === 'nhap' ? 'sua' : 'diff'),
      mode: 'effective', choices: {}, manual: false, draftTitle: p.title, draftReason: p.reason || '',
      draftText: p.targetType === 'note' ? p.afterText : '', draftFields: p.targetType === 'lesson' ? structuredClone(p.afterFields) : null });
  } else if (qTab && qTab !== v.qTab) {
    v.tab = qTab;
  }
  v.qTab = qTab;
  if (!editable && v.tab === 'sua') v.tab = 'diff';

  const targetHref = p.targetType === 'note' ? `#/skill/${p.targetId}` : `#/bai-hoc/${p.targetId}`;
  const targetLabel = p.targetType === 'note' ? `${p.targetId}.md` : `Bài học ${p.targetId}`;
  const bad = ev.check.issues.filter((i) => i.level === 'bad').length;
  const hasConflict = ev.merge.status === 'conflict';
  const tabs = [
    ['diff', 'So sánh Trước ↔ Sau'],
    ...(editable ? [['sua', 'Sửa nội dung']] : []),
    ...(hasConflict ? [['xung-dot', `Giải quyết xung đột · ${ev.merge.conflicts.length}`]] : []),
    ...(p.targetType === 'note' ? [['preview', 'Xem trước']] : []),
  ];
  const tests = S.d.state.tests.filter((t) => t.type === 'proposal' && t.item === p.id);
  const staleTest = p.contentUpdatedAt && tests.length && Date.parse(p.contentUpdatedAt) > Date.parse(tests[0].at);
  const diffStats = p.targetType === 'note'
    ? (ev.effectiveDiff || ev.origDiff)
    : { added: (ev.effectiveChanges || ev.changedFields || []).length, removed: 0 };

  let body;
  if (v.tab === 'sua' && editable) body = editPane(p, ev);
  else if (v.tab === 'xung-dot' && hasConflict) body = conflictPane(p, ev);
  else if (v.tab === 'preview' && p.targetType === 'note') body = h`<div class="preview">${raw(md(hasConflict ? p.afterText : ev.merge.merged))}</div>`;
  else body = diffPane(p, ev);

  const itemForStep = { type: 'proposal', id: p.id, by: p.by, status: p.status, review: p.review, ticket: p.ticket };
  const stepDisabledBad = hasConflict ? Math.max(1, bad) : bad;

  return h`<div class="stack">
    <div class="ph"><div>
      <div class="row small" style="margin-bottom:4px"><a href="#/don">Đơn &amp; Duyệt</a><span class="muted">/</span><span class="mono">${p.id}</span>${st(p.status)}
        <span class="stat-mini"><span class="p-add">+${diffStats.added || 0}</span><span class="p-del">−${diffStats.removed || 0}</span></span></div>
      <h1 tabindex="-1">${p.title}</h1>
      <p>Sửa <a class="mono" href="${targetHref}">${targetLabel}</a> · người gửi <b>${who(p.by)}</b> · mở ${ago(p.at)}${p.appliedAt ? ` · đã duyệt ${when(p.appliedAt)}` : ''}</p>
    </div>
    <a class="btn" href="${targetHref}">Mở file gốc</a></div>

    ${ev.otherOpen.length ? h`<div class="prop-bar"><span><b>Cùng sửa ${targetLabel}:</b> đang có ${ev.otherOpen.length} đơn khác mở (${ev.otherOpen.map((o) => h`<a href="#/don/${o.id}">${o.id} · ${who(o.by)}</a>`).reduce((a, b) => [...a, ', ', b], []).slice(1)}). Các đơn độc lập, không đè bài nhau.</span></div>` : ''}
    ${hasConflict ? h`<div class="prop-bar bad"><span><b>Phát hiện ${ev.merge.conflicts.length} đoạn xung đột:</b> bản chuẩn của ${targetLabel} vừa được duyệt cập nhật ở cùng chỗ với đơn này. Chưa thể duyệt trước khi xử lý xung đột.</span>
      <button class="btn sm" data-act="prop-tab" data-tab="xung-dot">Mở xử lý xung đột</button></div>`
      : ev.drifted && ev.merge.autoMerged && ACTIVE.includes(p.status) ? h`<div class="prop-bar ok"><span><b>Bản gốc vừa cập nhật — đã tự ghép sạch 3 chiều:</b> đơn này sửa đoạn khác nên không đụng dòng. Tab Trước ↔ Sau đang hiện đúng thay đổi sẽ áp dụng.</span>
        ${(p.by === S.as || S.as === 'chau') && editable ? h`<button class="btn sm" data-act="prop-sync">Đồng bộ mốc gốc</button>` : ''}</div>` : ''}
    ${staleTest ? h`<div class="prop-bar warn"><span><b>Lưu ý:</b> nội dung đơn đã được chỉnh sửa sau lần thử gần nhất (${ago(tests[0].at)}). Nên thử lại để chắc chắn trước khi gửi/duyệt.</span></div>` : ''}

    <div class="prop-grid">
      <section class="pane">
        <div class="pane-h">
          <div class="stack" style="gap:2px"><b>${p.reason ? `Lý do: ${p.reason}` : 'Chi tiết thay đổi'}</b>
            ${p.mergeLessons?.length ? h`<span class="small muted">Đơn này gộp ${p.mergeLessons.length} bài học (${p.mergeLessons.join(', ')}) vào ${p.targetId}.md.</span>` : ''}</div>
          <div class="row">
            <span class="small muted" id="prop-save-state">${p.updatedAt ? `Cập nhật ${hhmm(p.updatedAt)}` : ''}</span>
            ${editable && p.targetType === 'note' ? h`<details class="more-menu"><summary aria-label="Thêm thao tác">⋯ Khác</summary><div class="more-pop">
              <label>Nạp nội dung từ file .md<input type="file" accept=".md,text/markdown" id="prop-md-up" hidden></label>
              ${(v.draftText || '').includes(MERGED_HEAD) ? h`<button type="button" data-act="prop-merge-prompt">Chép prompt gộp gọn</button>` : ''}
            </div></details>` : ''}
          </div>
        </div>
        <div class="tabs" role="tablist">
          ${tabs.map(([k, l]) => h`<button role="tab" data-act="prop-tab" data-tab="${k}" aria-selected="${v.tab === k}">${l}</button>`)}
        </div>
        <div class="tabbody">${body}</div>
        <div class="detail">${commentsHtml('proposal', p.id)}</div>
      </section>

      <aside class="pane sticky">
        <div class="pane-h"><h3>Vòng đời đơn sửa</h3></div>
        <div class="detail">${nextStep(itemForStep, stepDisabledBad)}</div>
        <div class="pane-h"><h3>Kiểm của máy</h3></div>
        <div class="detail">${issuesHtml(ev.check.issues)}
          ${p.targetType === 'note' ? h`<div class="stack" style="gap:4px"><span class="small"><b>Ngân sách chữ</b> · ${ev.check.words}/${ev.check.limit}</span>${meter(ev.check.words, ev.check.limit)}</div>
            <div class="stack" style="gap:4px"><span class="small"><b>Dòng danh mục agent thấy</b></span><div class="catline">${ev.check.catalog}</div></div>`
            : h`<div class="stack" style="gap:4px"><span class="small"><b>${ev.check.file}</b> · ${ev.check.used + ev.check.words}/${ev.check.limit} chữ</span>${meter(ev.check.used + ev.check.words, ev.check.limit)}</div>`}
        </div>
      </aside>
    </div>
  </div>`;
}

function diffPane(p, ev) {
  const v = S.propView;
  if (p.targetType === 'note') {
    const showOrig = v.mode === 'orig' || ev.merge.status === 'conflict';
    const d = showOrig ? ev.origDiff : ev.effectiveDiff;
    return h`<div class="stack">
      ${ev.drifted && ev.merge.status !== 'conflict' ? h`<div class="row" style="justify-content:space-between">
        <span class="small muted">${showOrig ? 'Đang xem thay đổi gốc so với lúc tạo đơn.' : 'Đang xem thay đổi thực tế so với bản chuẩn hiện tại (đã ghép 3 chiều).'}</span>
        <div class="seg" style="width:auto;min-width:280px">
          <button data-act="prop-mode" data-mode="effective" aria-pressed="${!showOrig}">So với bản hiện tại</button>
          <button data-act="prop-mode" data-mode="orig" aria-pressed="${showOrig}">So với bản gốc lúc mở</button>
        </div></div>` : ''}
      ${ev.merge.status === 'conflict' ? h`<p class="small tag-warn">Đơn đang xung đột với bản hiện tại: bên dưới là phần bạn dự định sửa trên bản gốc cũ. Mở tab <b>Giải quyết xung đột</b> để chọn bản ghép.</p>` : ''}
      ${hunksHtml(d, 'Đơn chưa có thay đổi nào so với bản trước. Mở tab Sửa nội dung để chỉnh sửa.')}
    </div>`;
  }
  const showOrig = v.mode === 'orig' || ev.merge.status === 'conflict';
  const list = showOrig ? ev.changedFields : ev.effectiveChanges;
  return h`<div class="stack">
    ${ev.drifted && ev.merge.status !== 'conflict' ? h`<div class="row" style="justify-content:space-between">
      <span class="small muted">Bản gốc bài học vừa thay đổi; máy đã tự ghép các mục không trùng nhau.</span>
      <div class="seg" style="width:auto;min-width:280px">
        <button data-act="prop-mode" data-mode="effective" aria-pressed="${!showOrig}">So với bản hiện tại</button>
        <button data-act="prop-mode" data-mode="orig" aria-pressed="${showOrig}">So với bản gốc lúc mở</button>
      </div></div>` : ''}
    ${fieldDiffHtml(list, 'Chưa sửa trường nào của bài học. Mở tab Sửa nội dung để chỉnh.')}
  </div>`;
}

function editPane(p, ev) {
  const v = S.propView;
  if (p.targetType === 'note') {
    return h`<div class="stack">
      <div class="row2">
        <label class="f">Tiêu đề đơn<input data-inp="prop-meta" data-k="draftTitle" value="${v.draftTitle}"></label>
        <label class="f">Lý do sửa<input data-inp="prop-meta" data-k="draftReason" value="${v.draftReason}" placeholder="Sửa để khắc phục lỗi nào"></label>
      </div>
      <textarea class="code" data-inp="prop-text" aria-label="Nội dung note đề xuất" spellcheck="false">${v.draftText}</textarea>
      <div class="edbar"><span>${ev.check.words}/${ev.check.limit} chữ</span>${meter(ev.check.words, ev.check.limit)}
        <span class="${ev.check.issues.some((i) => i.level === 'bad') ? 'tag-bad' : 'tag-ok'}">${ev.check.issues.length ? `${ev.check.issues.length} lỗi` : 'Qua kiểm'}</span></div>
    </div>`;
  }
  const lf = v.draftFields || p.afterFields;
  const t = TPL[lf.tpl] || TPL.quy_trinh;
  const files = S.d.state.files;
  return h`<div class="form" style="padding:0">
    <div class="row2">
      <label>Tiêu đề đơn<input data-inp="prop-meta" data-k="draftTitle" value="${v.draftTitle}"></label>
      <label>Lý do sửa<input data-inp="prop-meta" data-k="draftReason" value="${v.draftReason}"></label>
    </div>
    <p class="sec">Nội dung bài học đề xuất</p>
    <div class="row2">
      <label>Mẫu<select data-chg="prop-lf" data-f="tpl">${Object.entries(TPL).map(([k, val]) => h`<option value="${k}" ${k === lf.tpl ? 'selected' : ''}>${val[0]}</option>`)}</select></label>
      <label>Ngành<select data-chg="prop-lf" data-f="disc">${opt(DISC, lf.disc)}</select></label>
    </div>
    <label>Chủ đề<input data-inp="prop-lf" data-f="topic" value="${lf.topic || ''}"></label>
    <label>Khi <span class="help">${t[1]}</span><textarea data-inp="prop-lf" data-f="khi" rows="2">${lf.khi || ''}</textarea></label>
    <label>Làm <span class="help">${t[2]}</span><textarea data-inp="prop-lf" data-f="lam" rows="3">${lf.lam || ''}</textarea></label>
    <label>Kiểm <span class="help">${t[3]}</span><textarea data-inp="prop-lf" data-f="kiem" rows="2">${lf.kiem || ''}</textarea></label>
    <label>Vì sao<textarea data-inp="prop-lf" data-f="visao" rows="2">${lf.visao || ''}</textarea></label>
    <div class="row2">
      <label>Nguồn<select data-chg="prop-lf" data-f="src"><option value="own" ${lf.source?.own ? 'selected' : ''}>Kinh nghiệm của tôi</option>${files.map((f) => h`<option value="${f.id}" ${lf.source?.file === f.id ? 'selected' : ''}>${f.name}</option>`)}</select></label>
      <label>Ở đâu trong nguồn<input data-inp="prop-lf" data-f="where" value="${lf.source?.where || ''}"></label>
    </div>
    <label>Bản vào harness (tiếng Anh)<textarea data-inp="prop-lf" data-f="en" rows="4">${lf.en || ''}</textarea></label>
  </div>`;
}

function conflictPane(p, ev) {
  const v = S.propView;
  const canResolve = S.as === 'chau' || (p.by === S.as && ['nhap', 'dang_thu', 'tra_lai'].includes(p.status));
  const list = ev.merge.conflicts;
  const allChosen = list.every((cf) => v.choices[cf.id || cf.field]);
  if (p.targetType === 'note') {
    return h`<div class="stack">
      <p class="small muted">Cả bản chuẩn hiện tại và đơn <b>${p.id}</b> đều sửa trúng ${list.length} đoạn dưới đây. Chọn cách xử lý cho từng đoạn, hoặc bật chế độ chỉnh tay toàn văn rồi lưu để đồng bộ mốc gốc.</p>
      ${list.map((cf, i) => {
        const ch = v.choices[cf.id] || '';
        return h`<div class="conflict-box">
          <div class="row" style="justify-content:space-between"><b>Xung đột #${i + 1} (quanh dòng ${cf.baseStart})</b>
            <div class="seg seg3" style="width:auto;min-width:340px">
              <button data-act="prop-pick" data-cid="${cf.id}" data-v="current" aria-pressed="${ch === 'current'}" ${canResolve ? '' : 'disabled'}>Giữ bản hiện tại</button>
              <button data-act="prop-pick" data-cid="${cf.id}" data-v="proposed" aria-pressed="${ch === 'proposed'}" ${canResolve ? '' : 'disabled'}>Lấy đơn ${p.id}</button>
              <button data-act="prop-pick" data-cid="${cf.id}" data-v="both" aria-pressed="${ch === 'both'}" ${canResolve ? '' : 'disabled'}>Giữ cả hai</button>
            </div></div>
          <div class="conflict-cols">
            <div class="conflict-side cur"><div class="sh">Bản hiện tại (đã duyệt trước)</div><pre>${cf.current.join('\n') || '(đã xóa đoạn này)'}</pre></div>
            <div class="conflict-side prop"><div class="sh">Đề xuất của đơn ${p.id} (${who(p.by)})</div><pre>${cf.proposed.join('\n') || '(đã xóa đoạn này)'}</pre></div>
          </div>
          ${cf.base.length ? h`<details class="small"><summary>Xem bản gốc ban đầu trước cả 2 đơn</summary><pre class="log">${cf.base.join('\n')}</pre></details>` : ''}
        </div>`;
      })}
      ${canResolve ? h`<div class="row">
        <button class="btn primary" data-act="prop-resolve" ${allChosen ? '' : 'disabled'}>Áp dụng cách chọn & cập nhật đơn</button>
        <button class="btn" data-act="prop-manual-toggle">${v.manual ? 'Ẩn khung chỉnh tay' : 'Chỉnh tay toàn văn'}</button>
        ${S.as === 'chau' && p.status === 'cho_duyet' ? h`<button class="btn" data-flow="review:proposal:${p.id}">Trả lại người viết</button>` : ''}
      </div>` : h`<p class="small muted">Chỉ ${who(p.by)} hoặc Châu mới xử lý được xung đột.</p>`}
      ${v.manual && canResolve ? h`<div class="stack" style="gap:6px"><span class="small"><b>Chỉnh tay toàn văn</b> (xóa các dòng <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code> / <code>=======</code> / <code>&gt;&gt;&gt;&gt;&gt;&gt;&gt;</code> rồi lưu):</span>
        <textarea class="code" id="prop-manual-txt" spellcheck="false">${ev.merge.merged}</textarea>
        <div class="row"><button class="btn primary" data-act="prop-resolve-manual">Lưu bản chỉnh tay & gỡ xung đột</button></div></div>` : ''}
    </div>`;
  }
  // Lesson field conflicts
  return h`<div class="stack">
    <p class="small muted">Bài học gốc vừa được duyệt đổi cùng các mục dưới đây với đơn ${p.id}. Chọn giữ giá trị nào cho từng mục:</p>
    ${list.map((cf) => {
      const ch = v.choices[cf.field] || '';
      return h`<div class="conflict-box">
        <div class="row" style="justify-content:space-between"><b>Mục: ${FIELD_LABEL[cf.field] || cf.field}</b>
          <div class="seg" style="width:auto;min-width:260px">
            <button data-act="prop-pick" data-cid="${cf.field}" data-v="current" aria-pressed="${ch === 'current'}" ${canResolve ? '' : 'disabled'}>Giữ bản hiện tại</button>
            <button data-act="prop-pick" data-cid="${cf.field}" data-v="proposed" aria-pressed="${ch === 'proposed'}" ${canResolve ? '' : 'disabled'}>Lấy đơn ${p.id}</button>
          </div></div>
        <div class="conflict-cols">
          <div class="conflict-side cur"><div class="sh">Bản hiện tại</div><pre>${fmtFieldVal(cf.field, cf.current)}</pre></div>
          <div class="conflict-side prop"><div class="sh">Đề xuất đơn ${p.id}</div><pre>${fmtFieldVal(cf.field, cf.proposed)}</pre></div>
        </div></div>`;
    })}
    ${canResolve ? h`<div class="row"><button class="btn primary" data-act="prop-resolve" ${allChosen ? '' : 'disabled'}>Áp dụng cách chọn & cập nhật đơn</button></div>` : ''}
  </div>`;
}

// ---------- Autosave & actions ----------
async function saveProposalNow() {
  const v = S.propView;
  const c = S.propCache[v.id];
  if (!c?.proposal) return;
  const p = c.proposal;
  if (!['nhap', 'dang_thu', 'tra_lai'].includes(p.status)) return;
  const stEl = $('#prop-save-state'); if (stEl) stEl.textContent = 'Đang lưu…';
  try {
    const payload = p.targetType === 'note'
      ? { id: p.id, title: v.draftTitle, reason: v.draftReason, afterText: v.draftText }
      : { id: p.id, title: v.draftTitle, reason: v.draftReason, afterFields: v.draftFields };
    const r = await api('/api/proposal', payload);
    S.propCache[p.id] = r;
    if (stEl) stEl.textContent = `Đã lưu lúc ${hhmm(r.proposal.updatedAt)}`;
    // Refresh check bar without disrupting active textarea focus
    const bar = $('.edbar');
    if (bar && r.eval?.check) {
      const ck = r.eval.check;
      bar.innerHTML = h`<span>${ck.words}/${ck.limit} chữ</span>${meter(ck.words, ck.limit)}<span class="${ck.issues.some((i) => i.level === 'bad') ? 'tag-bad' : 'tag-ok'}">${ck.issues.length ? `${ck.issues.length} lỗi` : 'Qua kiểm'}</span>`.s;
    }
    // Sync header/list metadata in background
    S.d = await api('/api/state');
  } catch (err) { toast(err.message, 'bad'); }
}

actions['prop-new'] = (t) => newProposalDialog({ targetType: t.dataset.type || 'note', targetId: t.dataset.target || '', ticket: t.dataset.ticket || '' });
actions['prop-tab'] = (t) => { S.propView.tab = t.dataset.tab; render(); };
actions['prop-mode'] = (t) => { S.propView.mode = t.dataset.mode; render(); };
actions['prop-pick'] = (t) => { S.propView.choices[t.dataset.cid] = t.dataset.v; render(); };
actions['prop-manual-toggle'] = () => { S.propView.manual = !S.propView.manual; render(); };
actions['prop-sync'] = async () => {
  const id = S.propView.id;
  try {
    const r = await api('/api/proposal-rebase', { id });
    S.propCache[id] = r;
    S.propView.draftText = r.proposal.afterText || '';
    S.propView.draftFields = r.proposal.afterFields ? structuredClone(r.proposal.afterFields) : null;
    toast('Đã đồng bộ mốc gốc mới nhất cho đơn sửa');
    await refresh();
  } catch (err) { toast(err.message, 'bad'); }
};
actions['prop-resolve'] = async () => {
  const v = S.propView;
  try {
    const r = await api('/api/proposal-rebase', { id: v.id, choices: v.choices });
    S.propCache[v.id] = r;
    Object.assign(v, { tab: 'diff', choices: {}, manual: false, draftText: r.proposal.afterText || '', draftFields: r.proposal.afterFields ? structuredClone(r.proposal.afterFields) : null });
    toast('Đã giải quyết xung đột và cập nhật mốc gốc');
    await refresh();
  } catch (err) { toast(err.message, 'bad'); }
};
actions['prop-resolve-manual'] = async () => {
  const v = S.propView;
  const txt = $('#prop-manual-txt')?.value ?? '';
  if (/^<<<<<<< |^=======$|^>>>>>>> /m.test(txt)) { toast('Còn dấu mốc xung đột (<<<<<<< / ======= / >>>>>>>): xóa hết trước khi lưu', 'bad'); return; }
  try {
    const r = await api('/api/proposal-rebase', { id: v.id, resolvedText: txt });
    S.propCache[v.id] = r;
    Object.assign(v, { tab: 'diff', choices: {}, manual: false, draftText: r.proposal.afterText || '' });
    toast('Đã lưu bản chỉnh tay và gỡ xung đột');
    await refresh();
  } catch (err) { toast(err.message, 'bad'); }
};
actions['prop-merge-prompt'] = () => {
  const v = S.propView;
  const c = S.propCache[v.id];
  if (!c?.proposal) return;
  const p = c.proposal;
  const n = S.d.notes.find((x) => x.name === p.targetId);
  const text = v.draftText || p.afterText || '';
  const part = text.split(MERGED_HEAD)[1] || '';
  const rules = part.split(/\r?\n/).filter((x) => /^\s*-\s+/.test(x)).join('\n');
  copy(`Gộp các quy tắc sau vào note kỹ năng "${p.targetId}.md" của một AI agent làm bài kỹ thuật ngành ${DISC[n?.disc] || ''}.
Yêu cầu:
- Giữ nguyên dòng 1 (# tiêu đề) và dòng 2 (Use when: …); dòng Use when tối đa 30 chữ.
- Viết tiếng Anh, câu mệnh lệnh ngắn. Đưa mỗi quy tắc vào đúng mục có sẵn của note; không lặp ý đã có; hai quy tắc trùng thì hợp nhất.
- Note bên dưới đã có mục "${MERGED_HEAD} …)" ở cuối: đưa từng quy tắc của mục đó vào đúng chỗ trong note, rồi bỏ hẳn mục đó.
- Quy tắc nào mâu thuẫn với nội dung có sẵn thì KHÔNG tự chọn: liệt kê ở cuối câu trả lời, ngoài note.
- Toàn bộ note tối đa ${n?.limit || 1700} chữ. Không tên dự án, tên bài hay số riêng của một đề; không tên công cụ.
- Trả lại toàn bộ note đã sửa, rồi danh sách mâu thuẫn (nếu có).

Quy tắc cần gộp:
${rules}

Note hiện tại:
"""
${text}
"""`, 'Đã chép prompt gộp gọn. Dán kết quả của AI vào khung Sửa nội dung rồi xem tab Trước ↔ Sau.');
};

changes['prop-q'] = (el) => {
  S.propFilter.q = el.value;
  const { tabsHtml, listHtml } = proposalList(S.propTab || 'mo');
  const tb = document.getElementById('prop-tabs'); const ls = document.getElementById('prop-list');
  if (tb && ls) { tb.innerHTML = tabsHtml.s; ls.innerHTML = listHtml.s; } else render();
};
changes['prop-mine'] = (el) => { S.propFilter.mine = el.checked; render(); };
changes['prop-meta'] = (el) => { S.propView[el.dataset.k] = el.value; later('prop-save', saveProposalNow, 900); };
changes['prop-text'] = (el) => { S.propView.draftText = el.value; later('prop-save', saveProposalNow, 1000); };
changes['prop-lf'] = (el) => {
  const lf = S.propView.draftFields; if (!lf) return;
  const f = el.dataset.f;
  if (f === 'src') lf.source = el.value === 'own' ? { own: true, where: lf.source?.where || '' } : { file: el.value, where: lf.source?.where || '' };
  else if (f === 'where') lf.source = { ...(lf.source || { own: true }), where: el.value };
  else lf[f] = el.value;
  later('prop-save', saveProposalNow, 900);
  if (f === 'tpl') render();
};
// Handle uploading a replacement .md file inside a proposal editor.
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'prop-md-up') return;
  const f = e.target.files?.[0]; if (!f) return;
  S.propView.draftText = await f.text();
  await saveProposalNow();
  S.propView.tab = 'diff';
  toast(`Đã nạp ${f.name}: xem Trước ↔ Sau`);
  render();
});
