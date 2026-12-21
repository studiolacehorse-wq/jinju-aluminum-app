// 견적서 하단 "PAYMENT 결제안내 / INFO 안내" 문구 만들기 (설정 → 결제·안내에서 고침)
import { toNum } from './format.js';

export const DEFAULT_NOTICE = {
  payBank: '농협 312-0129-0486-21',
  payHolder: '하태준(진주알미늄종합상사)',
  // 예약금 비율(%). 아직 안 정해서 비워 둠. 채우면 안내 문구에 "예약금(합계의 N%)" 로 들어감
  depositPct: '',
  schedule: '시공 일정은 입금 순으로 잡히며, 예약금 입금이 완료되어야 일정이 확정됩니다.',
  validity: '본 견적은 발행일 기준 {일}일간 유효합니다.',
  extra: '',
};

const pad2 = (x) => String(x).padStart(2, '0');
export function addDays(ymd, days) {
  const d = new Date(`${ymd}T00:00:00`);
  if (!ymd || Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + toNum(days));
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
const dot = (ymd) => String(ymd || '').replace(/-/g, '.');

/**
 * @param notice 설정의 notice
 * @param {{date:string, validDays:number}} q 견적일(발행일)과 유효기간(일)
 * @returns {{pay: [string,string][], info: string[]}}
 */
export function noticeParts(notice, { date, validDays }) {
  const n = { ...DEFAULT_NOTICE, ...(notice || {}) };
  const pay = [
    ['입금 계좌', String(n.payBank || '').trim()],
    ['예금주', String(n.payHolder || '').trim()],
  ].filter(([, v]) => v);
  const pct = toNum(n.depositPct);
  let schedule = String(n.schedule || '').trim();
  if (schedule && pct > 0) {
    schedule = schedule.includes('예약금') ? schedule.replace('예약금', `예약금(합계의 ${pct}%)`) : `${schedule} (예약금: 합계의 ${pct}%)`;
  }
  const days = toNum(validDays) || 15;
  let validity = String(n.validity || '').trim().replace(/\{일\}/g, String(days));
  const until = addDays(date, days);
  if (validity && until) validity += ` (${dot(until)}까지)`;
  const extra = String(n.extra || '').split('\n').map((x) => x.trim()).filter(Boolean);
  return { pay, info: [schedule, validity, ...extra].filter(Boolean) };
}
