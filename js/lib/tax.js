// 세금계산서 할 일 관련 순수 함수
import { calcTotals } from './quote.js';
import { won } from './format.js';

export const TAX_KIND = { sales: '내가 끊어줄 것', purchase: '받아야 할 것' };
export const TAX_STATUS = { pending: '대기', issued: '발행완료', received: '받음' };

/** 매출이면 대기/발행완료, 매입이면 대기/받음 */
export function statusOptions(kind) {
  return kind === 'purchase' ? ['pending', 'received'] : ['pending', 'issued'];
}

/** 거래처에서 세금계산서에 필요한 정보만 떼어 둔다 (나중에 거래처를 고쳐도 기록은 그대로) */
export function clientSnapshot(client) {
  if (!client) return null;
  const { name = '', ceo = '', bizNo = '', address = '', bizType = '', bizItem = '', email = '', phone = '' } = client;
  return { name, ceo, bizNo, address, bizType, bizItem, email, phone };
}

/** 계약된 견적 → "내가 끊어줄 것" 할 일 */
export function taxFromQuote(quote, client, date) {
  const t = calcTotals(quote.lines, quote.vatMode);
  const names = (quote.lines || []).map((l) => l.name).filter(Boolean);
  const item = names.length > 1 ? `${names[0]} 외 ${names.length - 1}건` : names[0] || '알루미늄 샤시';
  const snap = clientSnapshot(client) || {
    name: quote.customerName || '',
    ceo: '',
    bizNo: '',
    address: '',
    bizType: '',
    bizItem: '',
    email: '',
    phone: quote.customerPhone || '',
  };
  return {
    kind: 'sales',
    clientId: quote.clientId || '',
    client: snap,
    date: date || quote.date,
    supply: t.supply,
    vat: t.vat,
    item,
    status: 'pending',
    quoteId: quote.id,
    jobId: quote.jobId || '',
    memo: quote.site ? `현장: ${quote.site}` : '',
  };
}

/** 홈택스에 옮겨 적기 좋게 한 번에 복사할 글 */
export function taxCopyText(t) {
  const c = t.client || {};
  const rows = [
    ['구분', TAX_KIND[t.kind] || ''],
    ['작성일자', t.date],
    ['등록번호', c.bizNo],
    ['상호', c.name],
    ['성명(대표자)', c.ceo],
    ['사업장주소', c.address],
    ['업태', c.bizType],
    ['종목', c.bizItem],
    ['이메일', c.email],
    ['품목', t.item],
    ['공급가액', won(t.supply)],
    ['세액', won(t.vat)],
    ['합계금액', won(Number(t.supply || 0) + Number(t.vat || 0))],
  ];
  return rows
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
}

/** 홈 화면 요약: 이번 달 견적/계약 금액, 대기 중 세금계산서 */
export function monthSummary(quotes, taxItems, now = new Date()) {
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const inMonth = (quotes || []).filter((q) => (q.date || '').startsWith(ym) && q.status !== 'canceled');
  const sum = (arr) => arr.reduce((a, q) => a + calcTotals(q.lines, q.vatMode).total, 0);
  const contracts = inMonth.filter((q) => q.status === 'contract');
  const pending = (taxItems || []).filter((t) => t.status === 'pending');
  return {
    quoteCount: inMonth.length,
    quoteTotal: sum(inMonth),
    contractCount: contracts.length,
    contractTotal: sum(contracts),
    pendingSales: pending.filter((t) => t.kind === 'sales').length,
    pendingPurchase: pending.filter((t) => t.kind === 'purchase').length,
    pendingTotal: pending.length,
  };
}
