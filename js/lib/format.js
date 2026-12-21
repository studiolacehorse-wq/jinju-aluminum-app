// 숫자·사업자번호·전화번호 모양 다듬기 (화면 없이 쓸 수 있는 순수 함수만)

export function onlyDigits(s) {
  return String(s ?? '').replace(/\D/g, '');
}

/** 사업자등록번호를 000-00-00000 모양으로. 입력 중간에도 쓸 수 있게 자릿수만큼만 하이픈을 넣는다. */
export function formatBizNo(input) {
  const d = onlyDigits(input).slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

/**
 * 사업자등록번호 체크섬 검사 (국세청 방식).
 * 가중치 1,3,7,1,3,7,1,3,5 를 곱해 더하고, 9번째 자리×5 의 십의 자리를 한 번 더 더한다.
 */
export function isValidBizNo(input) {
  const d = onlyDigits(input);
  if (d.length !== 10) return false;
  const n = [...d].map(Number);
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += n[i] * w[i];
  sum += Math.floor((n[8] * 5) / 10);
  return (10 - (sum % 10)) % 10 === n[9];
}

/** 전화번호에 하이픈 넣기: 010-1234-5678, 02-123-4567, 055-123-4567, 1588-1234 */
export function formatPhone(input) {
  const d = onlyDigits(input).slice(0, 11);
  if (d.startsWith('02')) {
    if (d.length <= 2) return d;
    if (d.length <= 5) return `02-${d.slice(2)}`;
    if (d.length <= 9) return `02-${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
    return `02-${d.slice(2, 6)}-${d.slice(6, 10)}`;
  }
  if (/^1\d{7}$/.test(d)) return `${d.slice(0, 4)}-${d.slice(4)}`;
  if (d.length <= 3) return d;
  if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`;
  if (d.length <= 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

/** "1,234" "1234원" 같은 문자열도 숫자로. 못 읽으면 0 */
export function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v ?? '').replace(/[,\s원₩]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

/** 1234567 -> "1,234,567" */
export function won(n) {
  return Math.round(toNum(n)).toLocaleString('ko-KR');
}

const DIGITS = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SMALL = ['', '십', '백', '천'];
const BIG = ['', '만', '억', '조'];

/** 1230000 -> "일백이십삼만" (견적서의 "일금 ○○원정" 용) */
export function koreanNumber(n) {
  let v = Math.floor(Math.abs(toNum(n)));
  if (v === 0) return '영';
  let out = '';
  let bigIdx = 0;
  while (v > 0) {
    const chunk = v % 10000;
    if (chunk > 0) {
      let part = '';
      const s = String(chunk).padStart(4, '0');
      for (let i = 0; i < 4; i++) {
        const dgt = Number(s[i]);
        if (dgt) part += DIGITS[dgt] + SMALL[3 - i];
      }
      out = part + BIG[bigIdx] + out;
    }
    v = Math.floor(v / 10000);
    bigIdx++;
  }
  return out;
}

/** 오늘 날짜 YYYY-MM-DD (로컬 시간 기준) */
export function today(d = new Date()) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "2026-12-19" -> "2026년 12월 19일" */
export function koreanDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
  if (!m) return s || '';
  return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`;
}
