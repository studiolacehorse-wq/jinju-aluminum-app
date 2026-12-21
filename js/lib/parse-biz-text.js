// 고객이 문자로 보낸 사업자 정보를 붙여넣으면 거래처 칸을 뽑아 주는 파서 (정규식 기반)
import { formatBizNo, formatPhone, isValidBizNo, onlyDigits } from './format.js';

// 필드별로 사람들이 흔히 쓰는 이름표. 긴 것부터 맞춰 보도록 정렬해서 쓴다.
const LABELS = {
  name: ['상호명', '상호', '회사명', '업체명', '법인명', '사업자명', '거래처명', '상점명', '가게명', '업소명'],
  ceo: ['대표자성명', '대표자명', '대표자', '대표이사', '대표명', '대표', '성명', '이름'],
  bizNo: ['사업자등록번호', '사업자번호', '사업자등록', '등록번호', '사업자no', '사업자'],
  address: ['사업장소재지', '사업장주소', '사업자주소', '본점소재지', '소재지', '주소지', '주소'],
  bizTypeItem: ['업태및종목', '업태/종목', '업태,종목', '업태·종목'],
  bizType: ['업태'],
  bizItem: ['종목', '업종'],
  email: ['세금계산서이메일', '세금계산서메일', '계산서이메일', '계산서메일', '전자세금계산서', '이메일주소', '이메일', '메일주소', '메일', 'e-mail', 'email'],
  phone: ['전화번호', '휴대전화', '휴대폰', '핸드폰', '연락처', '전화', '핸폰', 'h.p', 'hp', 'tel', 'mobile', '폰'],
  ignore: ['팩스번호', '팩스', 'fax', '계좌번호', '계좌', '은행'],
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
// "상 호", "주    소" 처럼 글자 사이에 띄어쓰기가 있어도 맞게
const labelPattern = (label) => [...label].map(escapeRe).join('[ \\t]*');

const ALL = Object.entries(LABELS)
  .flatMap(([field, labels]) => labels.map((label) => ({ field, label })))
  .sort((a, b) => b.label.length - a.label.length);

// 이름표 앞: 줄 시작 또는 공백/쉼표/괄호/글머리표. 이름표 뒤: 구분자(: = ) ] 등) 또는 공백
const LABEL_RE = new RegExp(
  `(^|[\\s,;/·•*\\-▶■□○●◆◇>|(\\[【<])[ \\t]*(${ALL.map((x) => labelPattern(x.label)).join('|')})[ \\t]*[)\\]】>]?[ \\t]*(?:[:：=\\-]|[ \\t]|(?=\\n)|$)`,
  'gim',
);

function fieldOf(matchedLabel) {
  const key = matchedLabel.replace(/[ \t]/g, '').toLowerCase();
  const hit = ALL.find((x) => x.label.toLowerCase() === key);
  return hit ? hit.field : null;
}

const BIZNO_RE = /(?<!\d)([1-9]\d{2})[ \-.]?(\d{2})[ \-.]?(\d{5})(?!\d)/g;
const PHONE_RE = /(?<![\d-])(0\d{1,2})[ \-.)]?(\d{3,4})[ \-.]?(\d{4})(?![\d-])|(?<![\d-])(1[5-9]\d{2})-?(\d{4})(?![\d-])/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

const COMPANY_HINT = /(\(주\)|㈜|주식회사|\(유\)|유한회사|상사|상회|건설|산업|공업|인테리어|유리|샤시|샷시|창호|기업|종합|철물|건축|개발|테크|코리아|스토어|마트|센터)/;
const ADDRESS_HINT = /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청|전라|경상|특별시|광역시|[가-힣]+시\s|[가-힣]+군\s|[가-힣]+구\s).*(로|길|동|리|읍|면|번지)\s*\d*/;

function clean(v) {
  return String(v || '')
    .replace(/^[\s:：=\-,;/·]+/, '')
    .replace(/[\s,;/·]+$/, '')
    .trim();
}

/**
 * @param {string} text 붙여넣은 문자 내용
 * @returns {{fields: Object, found: string[], warnings: string[]}}
 *   fields: name, ceo, bizNo, address, bizType, bizItem, phone, email, kind ('business'|'personal')
 */
export function parseBizText(text) {
  const src = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[  -​　]/g, ' ')
    .replace(/：/g, ':');

  const out = {};
  const warnings = [];

  // 1) 이름표가 붙은 값 뽑기
  const marks = [];
  LABEL_RE.lastIndex = 0;
  let m;
  while ((m = LABEL_RE.exec(src))) {
    const labelStart = m.index + m[1].length;
    marks.push({ field: fieldOf(m[2]), start: labelStart, valueStart: m.index + m[0].length });
    if (m[0].length === 0) LABEL_RE.lastIndex++;
    // 구분자가 줄바꿈일 때 다음 줄 이름표를 놓치지 않게 한 칸 뒤로
    if (/\n$/.test(m[0])) LABEL_RE.lastIndex = m.index + m[0].length - 1;
  }
  for (let i = 0; i < marks.length; i++) {
    const { field, valueStart } = marks[i];
    const nextStart = i + 1 < marks.length ? marks[i + 1].start : src.length;
    let value = src.slice(valueStart, nextStart);
    // 값이 비고 바로 줄바꿈이면 다음 줄을 값으로 (예: "상호\n진주건설")
    if (!value.trim() && src[valueStart] === '\n') continue;
    const nl = value.indexOf('\n');
    if (nl === 0) {
      const rest = value.slice(1);
      const nl2 = rest.indexOf('\n');
      value = nl2 === -1 ? rest : rest.slice(0, nl2);
    } else if (nl > 0) {
      value = value.slice(0, nl);
    }
    value = clean(value);
    if (!value || !field || field === 'ignore') continue;
    if (out[field] === undefined) out[field] = value;
  }

  // 업태/종목 한 줄에 같이 쓴 경우
  if (out.bizTypeItem) {
    const [t, ...rest] = out.bizTypeItem.split(/\s*[/,]\s*/);
    if (!out.bizType) out.bizType = clean(t);
    if (!out.bizItem && rest.length) out.bizItem = clean(rest.join(', '));
    delete out.bizTypeItem;
  }

  // 팩스·계좌 줄은 번호 찾기에서 빼기
  const searchable = src
    .split('\n')
    .filter((line) => !/(팩스|fax|계좌|은행|농협|국민|신한|우리|하나|기업은행|경남은행|부산은행)/i.test(line))
    .join('\n');

  // 2) 사업자번호: 이름표 값에서 숫자만, 없으면 본문 전체에서 형태로 찾기
  let bizNoRaw = out.bizNo ? onlyDigits(out.bizNo) : '';
  if (bizNoRaw.length !== 10) {
    bizNoRaw = '';
    const cands = [...searchable.matchAll(BIZNO_RE)].map((x) => x[1] + x[2] + x[3]);
    bizNoRaw = cands.find(isValidBizNo) || cands[0] || '';
  }
  if (bizNoRaw) {
    out.bizNo = formatBizNo(bizNoRaw);
    if (!isValidBizNo(bizNoRaw)) warnings.push('사업자등록번호가 올바르지 않아 보여요. 숫자를 다시 확인해 주세요.');
  } else {
    delete out.bizNo;
  }

  // 3) 이메일
  const emailFrom = (s) => {
    const e = (String(s || '').match(EMAIL_RE) || [])[0];
    return e ? e.replace(/\s/g, '').toLowerCase() : '';
  };
  const email = emailFrom(out.email) || emailFrom(searchable);
  if (email) out.email = email;
  else delete out.email;

  // 4) 전화: 이름표 값 우선, 없으면 본문에서 (휴대폰 우선). 사업자번호와 같은 숫자는 제외
  const phonesIn = (s) =>
    [...String(s || '').matchAll(PHONE_RE)]
      .map((x) => onlyDigits(x[0]))
      .filter((d) => d !== bizNoRaw);
  let phone = phonesIn(out.phone)[0];
  if (!phone) {
    const all = phonesIn(searchable);
    phone = all.find((d) => /^01[016789]/.test(d)) || all[0];
  }
  if (phone) out.phone = formatPhone(phone);
  else delete out.phone;

  // 5) 상호·주소를 이름표 없이 쓴 경우 줄 모양으로 추측
  const lines = src
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const plain = (l) => !EMAIL_RE.test(l) && !LABEL_RE.test(l) && onlyDigits(l).length < 6;
  const resetRe = () => {
    EMAIL_RE.lastIndex = 0;
    LABEL_RE.lastIndex = 0;
  };
  if (!out.name) {
    const hit = lines.find((l) => {
      resetRe();
      return COMPANY_HINT.test(l) && l.length <= 30 && plain(l) && !ADDRESS_HINT.test(l);
    });
    if (hit) out.name = clean(hit);
  }
  if (!out.address) {
    const hit = lines.find((l) => {
      resetRe();
      return ADDRESS_HINT.test(l) && !EMAIL_RE.test(l) && !LABEL_RE.test(l);
    });
    if (hit) out.address = clean(hit);
  }
  // 이름표 없이 "박대성 010-1234-5678" 처럼 이름과 전화를 한 줄에 쓴 경우 → 대표자
  if (!out.ceo) {
    for (const l of lines) {
      PHONE_RE.lastIndex = 0;
      if (!PHONE_RE.test(l)) continue;
      const m = /^([가-힣]{2,4})(?:\s*(?:사장|대표|실장|과장|부장|님))?[\s,:]*(?=0|\d)/.exec(l);
      if (m && !COMPANY_HINT.test(m[1])) {
        out.ceo = m[1];
        break;
      }
    }
    PHONE_RE.lastIndex = 0;
  }
  resetRe();

  // 6) 뒷정리
  if (out.ceo) out.ceo = out.ceo.replace(/\s*(님|사장님|대표님)$/, '').trim();
  if (out.name) out.name = out.name.replace(/\s*(입니다|이에요|예요)\.?$/, '').trim();

  out.kind = out.bizNo ? 'business' : 'personal';
  const found = Object.keys(out).filter((k) => k !== 'kind');
  return { fields: out, found, warnings };
}
