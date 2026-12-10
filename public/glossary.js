// The team's terms, each explained in one or two plain sentences. No DOM here, so tests can import it.
// auto: true → the first use on a page becomes a button that shows the explanation (reader.js). A word that also has an
// everyday meaning on this web ("vòng" of a run and "vòng 2" of the contest, "bước" of a run and "4 bước" of a guide)
// stays in the dictionary only, so a reader never gets the wrong explanation.
// k is an id-safe key; t the term as shown; also: other spellings; href: the page where the thing lives.
export const GLOSSARY = [
  { k: 'harness', t: 'Harness', auto: true, href: '#/harness',
    d: 'Chương trình bọc quanh model: đưa đề, cấp công cụ, điều khiển các vòng làm việc và thu bài nộp. Cuộc thi chấm harness của đội, chạy với một model đã khai báo.' },
  { k: 'hermes', t: 'Hermes', auto: true, href: '#/harness',
    d: 'Harness chính của đội: Hermes Agent, đội thêm skill và công cụ riêng. Gọi model qua khóa API trả tiền.' },
  { k: 'agy', t: 'agy', auto: true,
    d: 'Harness chạy bằng gói Antigravity, không tính tiền theo token. Đội giữ làm bản đối chứng.' },
  { k: 'goi-antigravity', t: 'Gói Antigravity', auto: true,
    d: 'Gói thuê bao Gemini của chủ dự án. Chạy bài bằng gói thì không trả theo token, nhưng có hạn mức.' },
  { k: 'khoa-api', t: 'Khóa API', auto: true,
    d: 'Khóa để gọi model và trả tiền theo token (Gemini hay Vertex). Mỗi lượt chạy trả tiền cần Châu đồng ý trước.' },
  { k: 'luot-chay', t: 'Lượt chạy', auto: true, href: '#/luot?tab=luot',
    d: 'Một lần agent làm trọn một bài, từ đọc đề đến nộp bài. Mỗi lượt có log, thời gian, chi phí và điểm.' },
  { k: 'bo-chay-bai', t: 'Bộ chạy bài', auto: true, href: '#/luot',
    d: 'Bốn bước để tự chạy một bài trên máy mình: chạy bằng Hermes, đọc log, đóng gói, tải gói lên web. Nằm ở tab đầu của hồ sơ mỗi bài.' },
  { k: 'ho-so-bai', t: 'Hồ sơ bài', auto: true, href: '#/luot',
    d: 'Trang riêng của một bài dev: đề và cách chạy, bài làm để soát, nhật ký từng bước, agent thấy gì, phiếu và bài học. Bấm tên bài ở bất kỳ trang nào để mở.' },
  { k: 'bai-dev', t: 'Bài dev', auto: true,
    d: 'Một trong 29 bài công khai, dùng để luyện và đo harness. Giải xét theo điểm trên bài ẩn ở vòng 2, không theo điểm bài dev.' },
  { k: 'bai-an', t: 'Bài ẩn', auto: true, also: ['bộ ẩn'],
    d: '56 bài ban tổ chức giữ kín. Vòng 2 của cuộc thi chấm trên các bài này, mỗi bài chạy 3 lần.' },
  { k: 'note', t: 'Note', auto: true, href: '#/skill',
    d: 'Một tệp hướng dẫn tiếng Anh trong thư viện skill. Agent mở note ra đọc khi gặp đúng loại việc.' },
  { k: 'skill', t: 'Skill', auto: true, href: '#/skill',
    d: 'Thư viện note của đội: kiến thức và quy trình chung theo ngành. Không chứa đáp án, không nhắc tên bài.' },
  { k: 'bai-hoc', t: 'Bài học', auto: true, href: '#/bai-hoc',
    d: 'Một quy tắc nhỏ rút từ lỗi của agent: khi gặp dấu hiệu gì, làm gì, kiểm thế nào. Được duyệt thì vào harness.' },
  { k: 'phieu-loi', t: 'Phiếu lỗi', auto: true, href: '#/phieu',
    d: 'Ghi một lỗi của agent trong một lượt chạy và giao cho người phụ trách sửa. Sửa xong thì đo lại rồi mới đóng.' },
  { k: 'don-sua', t: 'Đơn sửa', auto: true, href: '#/don',
    d: 'Đề xuất thay đổi một note hay bài học. Mỗi đơn đi riêng nên không đè lên bản của người khác; người duyệt xem Trước và Sau rồi gộp.' },
  { k: 'co-loi', t: 'Cờ lỗi', auto: true,
    d: 'Dấu hiệu bất thường web tự tìm thấy trong log một lượt chạy. Bấm vào cờ để mở phiếu lỗi cho đúng người.' },
  { k: 'log-tom-tat', t: 'Log tóm tắt', auto: true,
    d: 'Bản rút gọn log của một lượt chạy: các bước, note đã mở và cờ lỗi. Web đọc bản này để vẽ trang lượt chạy.' },
  { k: 'loi-dap-cuoi', t: 'Lời đáp cuối', auto: true, also: ['tin nhắn cuối'],
    d: 'Câu trả lời cuối cùng agent gửi khi làm xong bài. Giám khảo đọc nó để chấm phần viết.' },
  { k: 'tep-nop', t: 'Tệp nộp', auto: true,
    d: 'Tệp agent để lại làm bài nộp, ví dụ Word, Excel, bản vẽ. Script kiểm và giám khảo chấm trên các tệp này.' },
  { k: 'giam-khao', t: 'Giám khảo', auto: true,
    d: 'Một model (Claude Opus 5.5) chấm phần viết mở của bài nộp theo thang điểm của đề.' },
  { k: 'script-kiem', t: 'Script kiểm', auto: true,
    d: 'Chương trình chấm tự động từng mục định lượng trong bài nộp: con số, tệp, ràng buộc.' },
  { k: 'rubric', t: 'Rubric', auto: true,
    d: 'Bảng tiêu chí chấm của đề. Giám khảo cho điểm bài nộp theo từng tiêu chí trong bảng.' },
  { k: 'token', t: 'Token', auto: true,
    d: 'Đơn vị đo lượng chữ model đọc vào và viết ra. Chi phí một lượt chạy tính theo số token.' },
  { k: 'cache', t: 'Cache', auto: true,
    d: 'Phần ngữ cảnh model đã đọc ở lời gọi trước. Lời gọi sau đọc lại phần đó thì trúng cache và được tính giá rẻ hơn.' },
  { k: 'muc-suy-luan', t: 'Mức suy luận', auto: true,
    d: 'Model nghĩ sâu tới đâu trước khi trả lời. Mức cao hơn thường cho bài tốt hơn nhưng tốn token và thời gian hơn.' },
  { k: 'xhigh', t: 'XHIGH', auto: true,
    d: 'Mức suy luận cao nhất của Gemini 4 Neon. Bảng công khai chạy mọi model ở mức cao nhất của nó.' },
  { k: 'pareto', t: 'Pareto', auto: true,
    d: 'Đường biên Pareto gồm những hệ thống mà không hệ thống nào khác vừa điểm cao hơn vừa rẻ hơn. Giải trao cho 3 hệ thống có điểm trung bình vòng 2 cao nhất nằm trên đường này.' },
  { k: 'han-muc', t: 'Hạn mức', auto: true,
    d: 'Lượng dùng tối đa của một gói trong một khoảng thời gian. Lượt chạy bị dừng vì hết hạn mức là lượt không hợp lệ: đội không dùng để so điểm.' },
  { k: 'container', t: 'Container', auto: true,
    d: 'Môi trường chạy riêng của mỗi bài: chỉ gọi được model đã khai báo, không vào được web, tối đa 6 giờ.' },
  { k: 'bo-kit', t: 'Bộ kit', auto: true,
    d: 'Bộ công cụ ban tổ chức phát để chạy và chấm bài dev trên máy mình.' },
  { k: 'ban-kien-thuc', t: 'Bản kiến thức', auto: true, href: '#/don?tab=xuat-ban',
    d: 'Một phiên bản đã xuất bản của note và bài học được duyệt. Máy chạy bài kéo bản này về harness.' },
  { k: 'vong', t: 'Vòng (của một lượt chạy)',
    d: 'Một đợt làm việc liên tục của agent. Hết một vòng, harness có thể nhắc soát lại rồi cho làm tiếp. Khác với Vòng 2 của cuộc thi.' },
  { k: 'buoc', t: 'Bước (của một lượt chạy)',
    d: 'Một hành động của agent ghi trong log: một lần gọi công cụ hay một đoạn suy nghĩ.' },
  { k: 'tran', t: 'Trần chi phí',
    d: 'Số tiền tối đa cho một lượt chạy trả tiền. Chạm trần thì lượt dừng.' },
];
const BY_KEY = new Map(GLOSSARY.map((g) => [g.k, g]));
export const termOf = (k) => BY_KEY.get(k);
// Search ignores Vietnamese marks and case: "giam khao" finds "Giám khảo".
export const fold = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// One pattern for every auto term, longest spelling first ("bài dev" before a shorter term), whole words only: a letter,
// digit, "_" or "-" next to the match rules it out, so the code name "hermes-harness" is not two terms.
export function termMatcher(list = GLOSSARY) {
  const forms = [];
  for (const g of list) if (g.auto) for (const f of [g.t, ...(g.also || [])]) forms.push([f.toLowerCase(), g.k]);
  forms.sort((a, b) => b[0].length - a[0].length);
  const keys = new Map(forms);
  return { re: new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${forms.map(([f]) => reEsc(f)).join('|')})(?![\\p{L}\\p{N}_-])`, 'giu'), keyOf: (text) => keys.get(text.toLowerCase()) };
}
// Split one text into plain pieces and terms: ['Chạy bằng ', { k: 'hermes', text: 'Hermes' }, ' …']. A term already in
// `seen` stays plain, so a page explains each term once, at its first use. null when the text has no new term.
export function splitTerms(text, seen, m = termMatcher()) {
  const out = []; let last = 0;
  for (const hit of text.matchAll(m.re)) {
    const k = m.keyOf(hit[0]);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    if (hit.index > last) out.push(text.slice(last, hit.index));
    out.push({ k, text: hit[0] });
    last = hit.index + hit[0].length;
  }
  if (!out.length) return null;
  if (last < text.length) out.push(text.slice(last));
  return out;
}
// The short name of a section for "Trên trang này": the heading up to its first " · " ("Điện · Châu · 9 bài" → "Điện").
export function tocLabel(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const head = t.split(' · ')[0].trim();
  return head.length >= 2 ? head : t;
}
