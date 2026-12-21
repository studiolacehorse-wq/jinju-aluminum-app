// "현장/건" — 고객 한 건의 처음부터 끝까지를 묶는 단위 (순수 함수 + 데이터 모양)
//
// 문의 → 견적(여러 버전) → 발송 기록 → 시공 확정(일정·예약금·잔금) → 시공 기록(메모·사진·자재비)
//   → 입금 → 세금계산서 → 안내 문자
//
// 1차 MVP 에서 실제로 쓰는 것: 견적을 처음 저장할 때 건이 저절로 생기고(quote.jobId),
// 견적 상태에 따라 stage 가 바뀌고, 견적서 인쇄/공유를 sends 에 적고, 세금계산서 할 일에 jobId 가 붙는다.
// 나머지 칸(schedule, workLogs, payments, messages)은 다음 단계에서 화면·서버가 붙을 자리다.
// 견적·세금계산서는 각자 컬렉션에 두고 jobId 로 이어서, 건 하나가 너무 커지지 않게 했다.

export const JOB_STAGE = {
  inquiry: '문의',
  quoted: '견적',
  sent: '견적 보냄',
  contracted: '시공 확정',
  installing: '시공 중',
  installed: '시공 완료',
  paid: '입금 완료',
  closed: '마감',
  canceled: '취소',
};

/**
 * @typedef {Object} Job
 * @property {string} id
 * @property {string} title         현장 이름 (예: 어민쉼터 창호공사)
 * @property {keyof JOB_STAGE} stage
 * @property {string} clientId      거래처 (개인이면 비움)
 * @property {string} customerName
 * @property {string} customerPhone
 * @property {string} site          현장 주소
 * @property {{date:string, channel:string, memo:string, attachments:string[]}} inquiry  문의 (전화/문자/방문, AI 메모 인식 결과도 여기)
 * @property {Array<{at:string, quoteId:string, channel:'print'|'share'|'sms'|'kakao'|'email', to?:string}>} sends  발송 기록
 * @property {{installDate:string, installEndDate:string, calendarEventId:string,
 *             deposit:number, depositPaidAt:string, balance:number, balancePaidAt:string}} schedule  시공 확정 (구글 캘린더 연결 자리)
 * @property {Array<{id:string, date:string, memo:string, issues:string, photos:string[],
 *             materials:Array<{name:string, qty:number, unit:string, cost:number}>, laborCost:number}>} workLogs  시공 기록
 * @property {Array<{id:string, date:string, amount:number, method:'cash'|'transfer'|'card', memo:string}>} payments  입금
 * @property {Array<{id:string, at:string, kind:string, text:string, status:'draft'|'sent'|'failed', providerId?:string}>} messages  안내 문자 (문자 API 연결 자리)
 */

export function newJob(patch = {}) {
  return {
    title: '',
    stage: 'quoted',
    clientId: '',
    customerName: '',
    customerPhone: '',
    site: '',
    inquiry: { date: '', channel: '', memo: '', attachments: [] },
    sends: [],
    schedule: { installDate: '', installEndDate: '', calendarEventId: '', deposit: 0, depositPaidAt: '', balance: 0, balancePaidAt: '' },
    workLogs: [],
    payments: [],
    messages: [],
    ...patch,
  };
}

const QUOTE_TO_STAGE = { draft: 'quoted', sent: 'sent', contract: 'contracted' };
const ORDER = Object.keys(JOB_STAGE);

/** 견적이 저장될 때 건의 기본 정보와 단계를 맞춘다. 단계는 앞으로만 간다(시공 중인 건이 '견적'으로 돌아가지 않게). */
export function syncJobFromQuote(job, quote) {
  const next = { ...job };
  next.clientId = quote.clientId || next.clientId || '';
  next.customerName = quote.customerName || next.customerName;
  next.customerPhone = quote.customerPhone || next.customerPhone;
  next.site = quote.site || next.site;
  if (!next.title) next.title = quote.site || quote.customerName || '';
  const target = QUOTE_TO_STAGE[quote.status];
  if (target && (next.stage === 'canceled' || ORDER.indexOf(target) > ORDER.indexOf(next.stage))) next.stage = target;
  return next;
}
