// 앱이 쓰는 데이터 창구. 화면은 이것만 부르고, 실제로 어디에 저장되는지는 어댑터가 정한다.
import { COLLECTIONS } from './adapters.js';
import { newId } from '../lib/quote.js';
import { DEFAULT_CATALOG, DEFAULT_CALC_SETTINGS } from '../lib/window-calc.js';
import { DEFAULT_NOTICE } from '../lib/notice.js';

export const DEFAULT_COMPANY = {
  name: '진주알미늄종합상사',
  ceo: '하태준',
  bizNo: '613-22-89123',
  address: '경상남도 진주시 공단로 126(상평동)',
  bizType: '제조업, 건설업, 도소매',
  bizItem: '알미늄샷시, 시설물관리, 샤시·부속',
  phone: '',
  fax: '',
  email: '',
  bank: '',
};

export const DEFAULT_PRESETS = [
  { id: 'p-sash', name: '알루미늄 샤시', priceBasis: 'each', unitPrice: 0 },
  { id: 'p-hisash', name: '하이샤시', priceBasis: 'each', unitPrice: 0 },
  { id: 'p-screen', name: '방충망', priceBasis: 'each', unitPrice: 50000 },
  { id: 'p-glass', name: '유리 교체', priceBasis: 'sqm', unitPrice: 0 },
  { id: 'p-parts', name: '부속 교체', priceBasis: 'each', unitPrice: 0 },
  { id: 'p-install', name: '시공비', priceBasis: 'each', unitPrice: 0 },
  { id: 'p-demolish', name: '철거비', priceBasis: 'each', unitPrice: 0 },
];

export const DEFAULT_SETTINGS = {
  company: DEFAULT_COMPANY,
  presets: DEFAULT_PRESETS,
  catalog: DEFAULT_CATALOG,
  calc: DEFAULT_CALC_SETTINGS,
  quoteValidDays: 15,
  // 견적서 끝장 "조건"의 기본값 (견적마다 고칠 수 있음)
  terms: {
    include: '롤방충망, 부속철물 일체',
    exclude: '기존 창 철거·폐기물 처리, 미장·도장 보수 (필요하면 따로 견적)',
    payment: '계약 시 협의',
    performance: '',
  },
  // 견적서 하단 PAYMENT 결제안내 / INFO 안내
  notice: DEFAULT_NOTICE,
};

const clone = (x) => structuredClone(x);

// 백업 파일은 밖에서 들어온 자료라 모양을 검사한다 (이상한 id·상태값·사진 주소는 버림)
const ID_RE = /^[\w-]{1,80}$/;
const ENUMS = {
  quotes: { status: ['draft', 'sent', 'contract', 'canceled'] },
  tax: { status: ['pending', 'issued', 'received'], kind: ['sales', 'purchase'] },
  clients: { kind: ['business', 'personal'] },
};
function isSafeRow(collection, row) {
  if (!row || typeof row !== 'object' || !ID_RE.test(String(row.id))) return false;
  for (const [k, allowed] of Object.entries(ENUMS[collection] || {})) if (row[k] !== undefined && !allowed.includes(row[k])) return false;
  for (const k of ['clientId', 'jobId', 'quoteId']) if (row[k] && !ID_RE.test(String(row[k]))) return false;
  return true;
}
function cleanRow(row) {
  if (!Array.isArray(row.lines)) return row;
  return {
    ...row,
    lines: row.lines
      .filter((l) => l && ID_RE.test(String(l.id)))
      .map((l) => (l.photo && !/^data:image\/(png|jpeg|webp|gif);base64,/.test(l.photo) ? { ...l, photo: '' } : l)),
  };
}

export function createRepo(adapter) {
  const stamp = (obj) => {
    const now = new Date().toISOString();
    return { ...obj, id: obj.id || newId(), createdAt: obj.createdAt || now, updatedAt: now };
  };

  const collection = (name) => ({
    list: () => adapter.getAll(name),
    get: (id) => adapter.get(name, id),
    save: (obj) => adapter.put(name, stamp(obj)),
    remove: (id) => adapter.remove(name, id),
  });

  return {
    clients: collection('clients'),
    jobs: collection('jobs'),
    quotes: collection('quotes'),
    tax: collection('tax'),

    async getSettings() {
      const row = await adapter.get('meta', 'settings');
      const s = row?.value || {};
      return {
        ...clone(DEFAULT_SETTINGS),
        ...s,
        company: { ...DEFAULT_COMPANY, ...(s.company || {}) },
        calc: { ...DEFAULT_CALC_SETTINGS, ...(s.calc || {}) },
        terms: { ...DEFAULT_SETTINGS.terms, ...(s.terms || {}) },
        notice: { ...DEFAULT_NOTICE, ...(s.notice || {}) },
      };
    },
    async saveSettings(value) {
      await adapter.put('meta', { id: 'settings', value });
      return value;
    },

    /** JSON 백업 내보내기 */
    async exportAll() {
      const out = { app: 'jinju-aluminum', version: 1, exportedAt: new Date().toISOString() };
      for (const c of COLLECTIONS) out[c] = await adapter.getAll(c);
      return out;
    },
    /** JSON 백업 불러오기 (지금 데이터를 지우고 백업으로 바꿈) */
    async importAll(data) {
      if (!data || data.app !== 'jinju-aluminum') throw new Error('이 앱의 백업 파일이 아니에요.');
      for (const c of COLLECTIONS) {
        if (!Array.isArray(data[c])) continue;
        await adapter.clear(c);
        for (const row of data[c]) if (isSafeRow(c, row)) await adapter.put(c, cleanRow(row));
      }
    },
  };
}
