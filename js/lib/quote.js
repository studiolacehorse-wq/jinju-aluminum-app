// 견적 품목·금액 계산 (순수 함수). 화면과 저장소는 이 파일을 몰라도 되고, 이 파일도 화면을 모른다.
import { toNum } from './format.js';

/**
 * 견적 품목 한 줄의 데이터 구조.
 * 창호일람표(창호 도면 표) 한 줄과 1:1로 맞췄다. 나중에 도면 사진에서 AI가 뽑은 결과를
 * 그대로 이 모양으로 넣으면 된다(source: 'ai', sourceRef 에 사진/페이지 정보).
 *
 * @typedef {Object} QuoteLine
 * @property {string} id
 * @property {string} code        부호 (예: CAW-1, SSD)
 * @property {string} name        품명 (예: 칼라알루미늄 프로젝트창 & 고정창)
 * @property {string} frame       프레임 사양 (예: 200x60 칼라알미늄바 불소수지도장)
 * @property {string} glass       유리 사양 (예: 28mm 로이복층유리)
 * @property {number} width       가로 mm
 * @property {number} height      세로 mm
 * @property {string} division    분할 메모 (예: Fix1300/프로젝트600/Fix900)
 * @property {number} qty         수량
 * @property {string} location    설치 위치 (예: 어민쉼터#1)
 * @property {string} options     부속/옵션 (예: 방충망 롤스크린)
 * @property {'each'|'sqm'} priceBasis  단가 기준: 개당 / ㎡당
 * @property {number} unitPrice   단가
 * @property {import('./window-calc.js').WindowCalc|null} calc  창 1개 단가 계산기(구성 항목) 내역.
 *           내부용이라 고객 견적서에는 안 나온다. null 이면 단가를 직접 넣은 줄.
 * @property {'manual'|'preset'|'ai'} source  어디서 왔는지
 * @property {string} [sourceRef] AI 추출 시 원본(도면 사진 id, 페이지, 줄 번호 등)
 */

export function newLine(patch = {}) {
  return {
    id: patch.id || cryptoId(),
    code: '',
    name: '',
    frame: '',
    glass: '',
    width: '',
    height: '',
    division: '',
    qty: 1,
    location: '',
    options: '',
    priceBasis: 'each',
    unitPrice: 0,
    calc: null,
    source: 'manual',
    sourceRef: '',
    ...patch,
  };
}

/** 면적 ㎡ (가로×세로×수량), 소수 둘째 자리까지 */
export function lineArea(line) {
  const w = toNum(line.width);
  const h = toNum(line.height);
  const q = toNum(line.qty);
  if (!w || !h || !q) return 0;
  // mm² → ㎡ 는 1,000,000 으로 나눔. 소수 둘째 자리 반올림을 정수 연산으로.
  return Math.round((w * h * q) / 10000) / 100;
}

/** 줄 금액: 개당이면 수량×단가, ㎡당이면 면적×단가 (원 단위 반올림) */
export function lineAmount(line) {
  const price = toNum(line.unitPrice);
  if (line.priceBasis === 'sqm') {
    const areaHundredths = Math.round(lineArea(line) * 100);
    return Math.round((areaHundredths * price) / 100);
  }
  return Math.round(toNum(line.qty) * price);
}

/**
 * 공급가액 / 부가세 / 합계.
 * - separate(부가세 별도): 품목 합계가 공급가액, 부가세는 10% (원 미만 버림)
 * - included(부가세 포함): 품목 합계가 합계금액, 공급가액 = 합계 ÷ 1.1 반올림, 세액 = 나머지
 */
export function calcTotals(lines, vatMode = 'separate') {
  const sum = (lines || []).reduce((a, l) => a + lineAmount(l), 0);
  if (vatMode === 'included') {
    const supply = Math.round((sum * 10) / 11);
    return { supply, vat: sum - supply, total: sum };
  }
  const vat = Math.floor(sum / 10);
  return { supply: sum, vat, total: sum + vat };
}

/** 견적 번호: Q-20261219-01 */
export function nextQuoteNo(existingNos, date) {
  const ymd = String(date || '').replace(/-/g, '');
  const prefix = `Q-${ymd}-`;
  let max = 0;
  for (const no of existingNos || []) {
    if (no && no.startsWith(prefix)) max = Math.max(max, parseInt(no.slice(prefix.length), 10) || 0);
  }
  return prefix + String(max + 1).padStart(2, '0');
}

export const QUOTE_STATUS = {
  draft: '작성중',
  sent: '보냄',
  contract: '계약',
  canceled: '취소',
};

function cryptoId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
export { cryptoId as newId };
