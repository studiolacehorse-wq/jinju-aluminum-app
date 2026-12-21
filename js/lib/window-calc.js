// 창 1개 단가 계산기 (대표님 손계산 방식) — 순수 함수
//
// 창 1개 = 프레임 + 개폐창(PJ) + 제작·부속 + 방충망 (+ 유리, 시공비, 철거비 등 고른 항목)
// 프레임 = 자 수 × 자당 단가 (1자 = 303mm), 금액은 설정한 단위로 버림(기본 만원)
// 자 수 = (세로 × 세로줄 수 + 가로 × 가로줄 수) ÷ 303 × (1 + 로스율) 을 올림
//   세로줄 = 양쪽 2줄 + 세로살, 가로줄 = 위아래 2줄 + 가로살 (가로살 개수는 '창 형태'에서 정해짐)
//
// 항목 목록과 기본 단가는 설정(catalog)에 있고, 줄에서 고르는 순간 이름·단가를 줄에 복사해 둔다.
// 그래서 나중에 설정 단가를 바꿔도 이미 쓴 견적 금액은 그대로다.
import { toNum, won } from './format.js';

export const DEFAULT_CALC_SETTINGS = {
  jaMm: 303,
  lossPct: 3,
  frameRound: 10000, // 프레임 금액 끝자리 버림 (0 = 안 함, 1000, 10000)
};

/**
 * basis(단가 기준):
 *  perJa  자당 (프레임)
 *  shape  금액 없음, 가로살·PJ 개수를 정함 (창 형태)
 *  perPj  PJ 1개당 × 창 형태의 PJ 개수
 *  each   창 1개당 고정 금액
 *  sqm    창 1개 면적(㎡)당
 * type: select(하나 고르기) / check(넣기·빼기)
 */
export const DEFAULT_CATALOG = [
  {
    key: 'frame', label: '프레임', type: 'select', basis: 'perJa', builtIn: true, default: 'f1',
    choices: [
      { id: 'f1', label: '블랙 200x60 단열바', price: 15500 },
      { id: 'f2', label: '화이트 200x60 단열바', price: 15500 },
      { id: 'f3', label: '칼라 200x60 불소수지도장', price: 15500 },
    ],
  },
  {
    key: 'shape', label: '창 형태', type: 'select', basis: 'shape', builtIn: true, default: 's2',
    choices: [
      { id: 's1', label: '고정', hBars: 0, vBars: 0, pj: 0 },
      { id: 's2', label: '프로젝트', hBars: 0, vBars: 0, pj: 1 },
      { id: 's3', label: '고정+프로젝트', hBars: 1, vBars: 0, pj: 1 },
      { id: 's4', label: '고정+프로젝트+고정', hBars: 2, vBars: 0, pj: 1 },
      { id: 's5', label: '고정+고정', hBars: 1, vBars: 0, pj: 0 },
    ],
  },
  {
    key: 'glass', label: '유리', type: 'select', basis: 'sqm', default: 'g1',
    choices: [
      { id: 'g1', label: '28mm 로이복층유리', price: 0 },
      { id: 'g2', label: '24mm 복층유리', price: 0 },
      { id: 'g3', label: '22mm 복층유리', price: 0 },
    ],
  },
  {
    key: 'pj', label: '개폐창(PJ)', type: 'select', basis: 'perPj', default: 'p2',
    choices: [
      { id: 'p0', label: '없음', price: 0 },
      { id: 'p1', label: 'PJ 소', price: 130000 },
      { id: 'p2', label: 'PJ 중', price: 160000 },
      { id: 'p3', label: 'PJ 대', price: 170000 },
    ],
  },
  {
    key: 'make', label: '제작·부속', type: 'select', basis: 'each', default: 'm2',
    choices: [
      { id: 'm1', label: '제작·부속 소', price: 20000 },
      { id: 'm2', label: '제작·부속 중', price: 40000 },
      { id: 'm3', label: '제작·부속 대', price: 50000 },
    ],
  },
  {
    key: 'screen', label: '방충망', type: 'select', basis: 'each', default: 'r1',
    choices: [
      { id: 'r1', label: '롤방충망', price: 50000 },
      { id: 'r0', label: '없음', price: 0 },
    ],
  },
  { key: 'install', label: '시공비', type: 'check', basis: 'each', price: 0 },
  { key: 'demolish', label: '철거비', type: 'check', basis: 'each', price: 0 },
];

export const BASIS_LABEL = { perJa: '자당', shape: '', perPj: 'PJ 1개당', each: '창 1개당', sqm: '㎡당' };

/**
 * @typedef {Object} PickedItem  줄에 복사해 둔 고른 항목
 * @property {string} groupLabel
 * @property {string} basis
 * @property {string} [choiceId]  select 일 때
 * @property {string} label       고른 이름 (check 는 groupLabel 과 같음)
 * @property {number} price       고른 순간의 단가
 * @property {boolean} [on]       check 일 때 넣었는지
 * @property {number} [hBars] @property {number} [vBars] @property {number} [pj]  shape 일 때
 * @property {number|null} [amount] 사람이 직접 고친 금액 (null 이면 자동)
 *
 * @typedef {Object} WindowCalc
 * @property {Object<string, PickedItem>} items
 * @property {number|null} ja  사람이 고친 자 수 (null 이면 자동)
 */

function pickFromChoice(group, choice) {
  const base = { groupLabel: group.label, basis: group.basis, choiceId: choice.id, label: choice.label, price: toNum(choice.price), amount: null };
  if (group.basis === 'shape') Object.assign(base, { hBars: toNum(choice.hBars), vBars: toNum(choice.vBars), pj: toNum(choice.pj) });
  return base;
}

/** 그룹에서 항목 하나를 골라 줄에 넣을 모양으로 (check 그룹은 on/off) */
export function pickItem(group, choiceIdOrOn) {
  if (group.type === 'check') {
    return { groupLabel: group.label, basis: group.basis, label: group.label, price: toNum(group.price), on: !!choiceIdOrOn, amount: null };
  }
  const choice = group.choices.find((c) => c.id === choiceIdOrOn) || group.choices.find((c) => c.id === group.default) || group.choices[0];
  return choice ? pickFromChoice(group, choice) : null;
}

/** 계산기를 처음 켤 때: 각 그룹의 기본값으로 */
export function newCalc(catalog = DEFAULT_CATALOG) {
  const items = {};
  for (const g of catalog) {
    const it = pickItem(g, g.type === 'check' ? false : g.default);
    if (it) items[g.key] = it;
  }
  return { items, ja: null };
}

/** 프레임 총길이로 자 수 자동 계산 */
export function autoJa(width, height, hBars = 0, vBars = 0, settings = {}) {
  const s = { ...DEFAULT_CALC_SETTINGS, ...settings };
  const w = toNum(width);
  const h = toNum(height);
  if (!w || !h) return 0;
  const totalMm = h * (2 + toNum(vBars)) + w * (2 + toNum(hBars));
  const raw = (totalMm / toNum(s.jaMm || 303)) * (1 + toNum(s.lossPct) / 100);
  return Math.ceil(raw - 1e-9); // 부동소수 오차로 33.0000001 → 34 가 되지 않게
}

const isSet = (v) => v !== null && v !== undefined && v !== '';

/**
 * 창 1개 단가 내역.
 * @returns {{rows: Array<{key,groupLabel,label,detail,auto,amount,edited}>, ja, jaAuto, unitPrice}}
 *   rows 는 금액이 0 이고 고르지 않은 항목은 뺀다.
 */
export function windowBreakdown(line, settings = {}) {
  const s = { ...DEFAULT_CALC_SETTINGS, ...settings };
  const items = line.calc?.items || {};
  const shape = Object.values(items).find((it) => it.basis === 'shape');
  const hBars = toNum(shape?.hBars);
  const vBars = toNum(shape?.vBars);
  const pjCount = shape ? toNum(shape.pj) : 1;
  const jaAuto = autoJa(line.width, line.height, hBars, vBars, s);
  const ja = isSet(line.calc?.ja) ? toNum(line.calc.ja) : jaAuto;
  const areaEach = (toNum(line.width) * toNum(line.height)) / 1e6;

  const rows = [];
  for (const [key, it] of Object.entries(items)) {
    if (it.basis === 'shape') continue;
    if (it.on === false) continue;
    const price = toNum(it.price);
    let auto = 0;
    let detail = '';
    if (it.basis === 'perJa') {
      const raw = ja * price;
      const unit = toNum(s.frameRound);
      auto = unit > 0 ? Math.floor(raw / unit) * unit : raw;
      detail = `${ja}자 × ${won(price)}` + (auto !== raw ? ` = ${won(raw)} → ${won(auto)}` : '');
    } else if (it.basis === 'perPj') {
      auto = price * pjCount;
      detail = pjCount === 1 ? '' : `${won(price)} × ${pjCount}개`;
    } else if (it.basis === 'sqm') {
      auto = Math.round(areaEach * price);
      detail = price ? `${areaEach.toFixed(2)}㎡ × ${won(price)}` : '';
    } else {
      auto = price;
    }
    const edited = isSet(it.amount);
    const amount = edited ? toNum(it.amount) : auto;
    if (!amount && !edited) continue; // "없음", 0원 유리, 고정창의 PJ 등은 내역에서 생략
    rows.push({ key, basis: it.basis, groupLabel: it.groupLabel, label: it.label, price, detail, auto, amount, edited });
  }
  const unitPrice = rows.reduce((a, r) => a + r.amount, 0);
  return { rows, ja, jaAuto, hBars, vBars, pjCount, shapeLabel: shape?.label || '', unitPrice };
}

/** 펼친 내역을 한 줄 글로: "33자 × 15,500 = 510,000 / PJ 170,000 / ... = 780,000" */
export function breakdownText(line, settings = {}) {
  const b = windowBreakdown(line, settings);
  const parts = b.rows.map((r) =>
    r.basis === 'perJa' && !r.edited ? `${b.ja}자 × ${won(r.price)} = ${won(r.amount)}` : `${r.label} ${won(r.amount)}`,
  );
  return `${parts.join(' / ')} = ${won(b.unitPrice)}`;
}

/** 고른 항목으로 품목의 사양 글(프레임·유리·옵션)과 품명을 채워 준다 */
export function specFromCalc(calc) {
  const it = calc?.items || {};
  const opts = Object.values(it)
    .filter((x) => !['perJa', 'shape', 'sqm', 'perPj'].includes(x.basis) && x.on !== false && x.label !== '없음' && !/제작|부속/.test(x.label))
    .map((x) => x.label);
  return {
    frame: it.frame?.label || '',
    glass: it.glass?.label || '',
    options: opts.join(', '),
    name: it.shape ? `알루미늄 ${it.shape.label.replace(/프로젝트/g, '프로젝트창').replace(/^고정$/, '고정창')}` : '',
  };
}

/** 설정 화면에서 쓰는 빈 그룹·항목 */
export function newGroup(label = '새 항목') {
  return { key: 'g' + Date.now().toString(36), label, type: 'select', basis: 'each', default: '', choices: [] };
}
