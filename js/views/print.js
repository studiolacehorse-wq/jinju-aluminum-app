// 고객용 견적서 출력: "창호 제안서"(가로 A4, 여러 장) / "간단 견적서"(세로 A4, 한 장)
import { esc, $, $$, segmented, toast, copyText } from '../ui.js';
import { won, toNum, koreanNumber, koreanDate } from '../lib/format.js';
import { lineArea, lineAmount, calcTotals } from '../lib/quote.js';
import { windowBreakdown, breakdownText } from '../lib/window-calc.js';
import { windowSvg, openingText, parseDivision } from '../lib/window-svg.js';
import { clientTitle } from './clients.js';
import { noticeParts } from '../lib/notice.js';

const MODES = { proposal: '창호 제안서', simple: '간단 견적서' };
const PRETENDARD = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css';
const pad2 = (x) => String(x).padStart(2, '0');

function addDays(ymd, days) {
  const d = new Date(`${ymd}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + toNum(days));
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
const dotDate = (ymd) => String(ymd || '').replace(/-/g, '.');
const isWindow = (l) => toNum(l.width) > 0 && toNum(l.height) > 0;
const shapeOf = (l) => l.calc?.items?.shape?.label || (l.division ? parseDivision(l.division, '', l.height).map((p) => ({ fixed: '고정', project: '프로젝트', slide: '미서기', casement: '여닫이' })[p.type]).join(' + ') : '');
const kindEn = (l) => {
  const types = new Set(parseDivision(l.division, l.calc?.items?.shape?.label || '', l.height).map((p) => p.type));
  if (types.has('project') && types.has('fixed')) return 'PROJECT & FIXED WINDOW';
  if (types.has('project')) return 'PROJECT WINDOW';
  if (types.has('slide')) return 'SLIDING WINDOW';
  if (types.has('casement')) return 'CASEMENT WINDOW';
  return 'FIXED WINDOW';
};
const screenOf = (l) => {
  const s = l.calc?.items?.screen;
  if (s) return s.label === '없음' ? '없음' : s.label;
  return /방충망/.test(l.options || '') ? (l.options.match(/[^,]*방충망[^,]*/) || [''])[0].trim() : '없음';
};
const spaced = (s) => String(s).replace(/\s*\+\s*/g, ' + ');

export async function render(root, [id], { repo, go }) {
  const [q, settings] = await Promise.all([repo.quotes.get(id), repo.getSettings()]);
  if (!q) return go('#/quotes');
  const client = q.clientId ? await repo.clients.get(q.clientId) : null;
  const co = settings.company;
  const terms = { validDays: settings.quoteValidDays, ...(settings.terms || {}), ...(q.terms || {}) };
  const t = calcTotals(q.lines, q.vatMode);
  const toName = client ? clientTitle(client) : q.customerName || '';
  const notice = noticeParts(settings.notice, { date: q.date, validDays: terms.validDays });
  // 견적서 맨 아래 PAYMENT 결제안내 / INFO 안내
  const noticeBlock = (cls) =>
    notice.pay.length || notice.info.length
      ? `<div class="p-notice ${cls}">
      ${notice.pay.length ? `<div class="pn-box"><p class="pn-h"><b>PAYMENT</b> 결제안내</p>${notice.pay.map(([k, v]) => `<div class="pn-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
      ${notice.info.length ? `<div class="pn-box"><p class="pn-h"><b>INFO</b> 안내</p><ul>${notice.info.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    </div>`
      : '';

  let mode = localStorage.getItem('printMode') || 'proposal';
  let showBd = false;

  if (!document.getElementById('pretendard')) {
    const l = document.createElement('link');
    l.id = 'pretendard';
    l.rel = 'stylesheet';
    l.href = PRETENDARD;
    document.head.appendChild(l);
  }

  root.innerHTML = `
    <div class="print-toolbar no-print">
      <a class="btn" href="#/quotes/${esc(q.id)}">‹ 견적으로</a>
      ${segmented('mode', MODES, mode)}
      <label class="check-inline"><input type="checkbox" id="bdToggle" /> 단가 내역도 넣기 (내부용)</label>
      <div class="btn-row">
        <button type="button" class="btn primary" id="printBtn">🖨 인쇄 · PDF 저장</button>
        <button type="button" class="btn accent" id="shareBtn">📤 문자·카톡 보내기</button>
      </div>
      <p class="muted small">PDF로 보내려면 "인쇄 · PDF 저장"에서 <b>PDF로 저장</b>(폰은 인쇄 화면에서 공유)을 고르세요.</p>
    </div>
    <div class="sheets" id="sheets"></div>`;

  const sheets = $('#sheets', root);

  // ── 공통 조각
  const logo = (short = false) => `<div class="p-logo"><span class="p-mark">진</span>${esc(short ? co.name.replace(/종합상사$/, '') : co.name)}</div>`;
  const foot = (left, i, n) => `<div class="p-foot"><span>${left}</span><span>${pad2(i)} / ${pad2(n)}</span></div>`;
  const bdTable = (l) => {
    if (!l.calc) return '';
    const b = windowBreakdown(l, settings.calc);
    return `<table class="p-table bd-table"><tr><th colspan="2">단가 내역 (내부용)</th></tr>
      ${b.rows.map((r) => `<tr><td>${esc(r.groupLabel)} · ${esc(r.label)}${r.basis === 'perJa' && !r.edited ? ` (${b.ja}자 × ${won(r.price)})` : ''}</td><td class="n">${won(r.amount)}</td></tr>`).join('')}
      <tr class="tot"><td>창 1개</td><td class="n">${won(b.unitPrice)}</td></tr></table>`;
  };

  // ── 창호 제안서 (가로)
  function proposal() {
    const lines = q.lines || [];
    const winLines = lines.filter(isWindow);
    const ROWS = 11;
    const chunks = [];
    for (let i = 0; i < Math.max(1, lines.length); i += ROWS) chunks.push(lines.slice(i, i + ROWS));
    const total = 1 + chunks.length + winLines.length + 1;
    let page = 0;
    const pages = [];
    const winCount = winLines.reduce((a, l) => a + toNum(l.qty), 0);
    const frames = [...new Set(winLines.map((l) => l.frame).filter(Boolean))];

    pages.push(`<section class="pg pg-l cover">
      <div class="p-rule" style="margin-top:22px"></div>
      <div class="cover-body">
        ${logo()}
        <h1>창호 제안서 <span class="tag">고객용</span></h1>
        <div class="sub">${esc(q.site || '')}${q.site ? ' · ' : ''}${esc(dotDate(q.date))}</div>
        ${toName ? `<div class="to">${esc(toName)} 귀하</div>` : ''}
      </div>
      ${foot('| WINDOW PROPOSAL', ++page, total)}
    </section>`);

    chunks.forEach((rows, ci) => {
      const last = ci === chunks.length - 1;
      pages.push(`<section class="pg pg-l">
        <div class="p-title"><div><h2 class="red">창호 일람표${chunks.length > 1 ? ` <small>(${ci + 1}/${chunks.length})</small>` : ''}</h2><div class="en">WINDOW SCHEDULE</div></div>${logo(true)}</div>
        <div class="p-meta">현장: ${esc(q.site || '-')} &nbsp;/&nbsp; 창 ${winLines.length}종 ${won(winCount)}개${frames.length === 1 ? ` &nbsp;/&nbsp; 프레임: ${esc(frames[0])}` : ''}</div>
        <table class="p-table">
          <tr><th>위치</th><th>부호</th><th>창 형태 · 품명</th><th>유리</th><th>규격(W×H)</th><th>수량</th><th>단가</th><th>금액</th></tr>
          ${rows
            .map(
              (l) => `<tr><td>${esc(l.location)}</td><td>${esc(l.code)}</td><td>${esc(spaced(shapeOf(l) || l.name))}${showBd && l.calc ? `<div class="bd-line">${esc(breakdownText(l, settings.calc))}</div>` : ''}</td><td>${esc(l.glass)}</td>
              <td class="n">${isWindow(l) ? `${won(l.width)} × ${won(l.height)}` : ''}</td><td class="n">${esc(won(l.qty))}</td>
              <td class="n">${won(l.unitPrice)}${l.priceBasis === 'sqm' ? '/㎡' : ''}</td><td class="n">${won(lineAmount(l))}</td></tr>`,
            )
            .join('')}
          ${
            last
              ? `<tr class="tot"><td colspan="7">공급가액</td><td class="n">${won(t.supply)}</td></tr>
          <tr class="tot"><td colspan="7">부가세 10%</td><td class="n">${won(t.vat)}</td></tr>
          <tr class="tot"><td colspan="7">합계${q.vatMode === 'included' ? ' (부가세 포함)' : ''}</td><td class="n red">${won(t.total)}</td></tr>`
              : ''
          }
        </table>
        ${last && (terms.include || terms.performance) ? `<div class="p-note">${esc([terms.include ? `포함: ${terms.include}` : '', terms.performance].filter(Boolean).join(' · '))}</div>` : ''}
        ${foot('JINJU ALUMINIUM / WINDOW SCHEDULE', ++page, total)}
      </section>`);
    });

    for (const l of winLines) {
      const chips = [
        ['프레임', l.frame || '-'],
        ['유리', l.glass || '-'],
        ['열림 방식', openingText(l)],
        ['방충망', screenOf(l)],
        ['성능', terms.performance || '-'],
        ['설치 위치', `${l.location || '-'}\n${won(l.qty)}개`],
      ];
      pages.push(`<section class="pg pg-l">
        <div class="p-title"><div><h2>${esc(l.code || '')} &nbsp;${esc(spaced(shapeOf(l) || l.name))}</h2><div class="en">${kindEn(l)}</div></div>${logo(true)}</div>
        <div class="p-rule"></div>
        <div class="p-grid">
          <div class="p-draw">${windowSvg(l)}</div>
          <div>
            <p class="p-lbl">SPEC PALETTE</p>
            <div class="p-chips">${chips.map(([k, v]) => `<div class="p-chip"><b>${k}</b><span>${esc(v).replace(/\n/g, '<br>')}</span></div>`).join('')}</div>
            ${l.options ? `<p class="p-small">부속/옵션: ${esc(l.options)}</p>` : ''}
            <p class="p-lbl">PRICE</p>
            <table class="p-table"><tr><th>개당 단가</th><th>수량</th><th>금액</th></tr>
              <tr><td class="n">${won(l.unitPrice)}${l.priceBasis === 'sqm' ? ' /㎡' : ''}</td><td class="n">${esc(won(l.qty))}${l.priceBasis === 'sqm' ? ` (${lineArea(l).toFixed(2)}㎡)` : ''}</td><td class="n">${won(lineAmount(l))}</td></tr></table>
            ${showBd ? bdTable(l) : ''}
            ${l.photo ? `<div class="p-photo"><img src="${esc(l.photo)}" alt="현장 사진" /></div>` : ''}
            <div class="p-note">그림은 이해를 돕기 위한 것으로 실제 제품과 차이가 있을 수 있습니다.</div>
          </div>
        </div>
        ${foot(`| ${esc(l.code || 'WINDOW')} WINDOW PROPOSAL`, ++page, total)}
      </section>`);
    }

    const condRows = [
      ['견적 번호', q.no],
      ['견적일', koreanDate(q.date)],
      ['부가세', q.vatMode === 'included' ? '위 금액에 부가세 포함' : '부가세 별도 (합계에 10% 더함)'],
      ['합계 금액', `일금 ${koreanNumber(t.total)}원정 (₩${won(t.total)})`],
      ['포함 항목', terms.include],
      ['불포함 항목', terms.exclude],
      ['결제 조건', terms.payment],
      ['비고', q.note],
    ].filter(([, v]) => v);
    pages.push(`<section class="pg pg-l">
      <div class="p-title"><div><h2>조건 및 공급자 정보</h2><div class="en">TERMS &amp; SUPPLIER</div></div>${logo(true)}</div>
      <div class="p-rule"></div>
      <div class="p-grid cond">
        <table class="p-table kv">${condRows.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>
        <div class="supplier">
          <p class="p-lbl">SUPPLIER</p>
          <table class="p-table kv">
            <tr><th>상호</th><td>${esc(co.name)}</td></tr>
            <tr><th>대표</th><td>${esc(co.ceo)}</td></tr>
            <tr><th>사업자등록번호</th><td>${esc(co.bizNo)}</td></tr>
            <tr><th>주소</th><td>${esc(co.address)}</td></tr>
            <tr><th>업태 / 종목</th><td>${esc(co.bizType)} / ${esc(co.bizItem)}</td></tr>
            ${co.phone ? `<tr><th>전화</th><td>${esc(co.phone)}</td></tr>` : ''}
            ${co.bank && !notice.pay.length ? `<tr><th>입금 계좌</th><td>${esc(co.bank)}</td></tr>` : ''}
          </table>
          <div class="seal"><span>${esc(co.name)}</span><span>대표 ${esc(co.ceo)}</span><span class="seal-box">(인)</span></div>
          <p class="p-small">위와 같이 제안 드립니다.</p>
        </div>
      </div>
      ${noticeBlock('pn-l')}
      ${foot('| TERMS', ++page, total)}
    </section>`);
    return pages.join('');
  }

  // ── 간단 견적서 (세로 한 장)
  function simple() {
    const validUntil = addDays(q.date, terms.validDays);
    return `<section class="pg pg-p simple">
      <h1 class="s-title">견 적 서</h1>
      <div class="s-top">
        <div class="s-to">
          <div class="s-name"><b>${esc(toName || '　　　　')}</b> 귀하</div>
          ${q.site ? `<div>현장: ${esc(q.site)}</div>` : ''}
          <div>견적일: ${esc(koreanDate(q.date))}</div>
          ${validUntil ? `<div>유효기간: ${esc(koreanDate(validUntil))}까지</div>` : ''}
          <div>견적번호: ${esc(q.no || '')}</div>
          <p class="s-greet">아래와 같이 견적합니다.</p>
        </div>
        <table class="s-co">
          <tr><th rowspan="6" class="vert">공<br>급<br>자</th><th>등록번호</th><td colspan="3"><b>${esc(co.bizNo)}</b></td></tr>
          <tr><th>상호</th><td>${esc(co.name)}</td><th>대표</th><td>${esc(co.ceo)} <span class="in">(인)</span></td></tr>
          <tr><th>주소</th><td colspan="3">${esc(co.address)}</td></tr>
          <tr><th>업태</th><td colspan="3">${esc(co.bizType)}</td></tr>
          <tr><th>종목</th><td colspan="3">${esc(co.bizItem)}</td></tr>
          <tr><th>전화</th><td colspan="3">${esc(co.phone || '')}</td></tr>
        </table>
      </div>
      <div class="s-big">합계 금액(부가세 포함) &nbsp; 일금 ${koreanNumber(t.total)}원정 <span>(₩${won(t.total)})</span></div>
      <table class="s-table">
        <tr><th>부호</th><th>품명 · 사양</th><th>규격(mm)</th><th>위치</th><th>수량</th><th>단가</th><th>금액</th></tr>
        ${(q.lines || [])
          .map((l) => {
            const sub = [l.frame, l.glass, l.division, l.options].filter(Boolean).join(' · ');
            return `<tr><td>${esc(l.code)}</td><td>${esc(l.name)}${sub ? `<div class="sub">${esc(sub)}</div>` : ''}${
              showBd && l.calc ? `<div class="sub bd-line">${esc(breakdownText(l, settings.calc))}</div>` : ''
            }</td>
            <td class="n">${isWindow(l) ? `${won(l.width)} × ${won(l.height)}` : ''}</td><td>${esc(l.location)}</td>
            <td class="n">${esc(won(l.qty))}${l.priceBasis === 'sqm' ? `<div class="sub">${lineArea(l).toFixed(2)}㎡</div>` : ''}</td>
            <td class="n">${won(l.unitPrice)}${l.priceBasis === 'sqm' ? '<div class="sub">/㎡</div>' : ''}</td><td class="n">${won(lineAmount(l))}</td></tr>`;
          })
          .join('')}
        <tr class="sum"><td colspan="6">공급가액</td><td class="n">${won(t.supply)}</td></tr>
        <tr class="sum"><td colspan="6">부가세 (10%)</td><td class="n">${won(t.vat)}</td></tr>
        <tr class="sum"><td colspan="6">합계</td><td class="n">${won(t.total)}</td></tr>
      </table>
      <div class="s-note">
        ${[terms.include ? `포함: ${terms.include}` : '', terms.exclude ? `불포함: ${terms.exclude}` : '', terms.payment ? `결제: ${terms.payment}` : '', q.note]
          .filter(Boolean)
          .map((x) => `<div>${esc(x).replace(/\n/g, '<br>')}</div>`)
          .join('')}
        ${co.bank && !notice.pay.length ? `<div>입금 계좌: ${esc(co.bank)}</div>` : ''}
      </div>
      ${noticeBlock('pn-p')}
    </section>`;
  }

  // 화면 폭에 맞춰 종이를 줄여 보여 주기 (인쇄할 때는 원래 크기)
  function fit() {
    const pageW = mode === 'proposal' ? 1123 : 794;
    const avail = sheets.clientWidth || window.innerWidth;
    sheets.style.setProperty('--z', Math.min(1, avail / pageW).toFixed(4));
  }

  function draw() {
    sheets.className = `sheets mode-${mode}`;
    sheets.innerHTML = mode === 'proposal' ? proposal() : simple();
    let st = document.getElementById('pageStyle');
    if (!st) {
      st = document.createElement('style');
      st.id = 'pageStyle';
      document.head.appendChild(st);
    }
    st.textContent = `@page { size: A4 ${mode === 'proposal' ? 'landscape' : 'portrait'}; margin: 0; }`;
    document.title = `${MODES[mode]}_${toName || '고객'}_${q.date}`;
    fit();
  }
  draw();
  const onResize = () => fit();
  window.addEventListener('resize', onResize);
  window.addEventListener('hashchange', () => {
    window.removeEventListener('resize', onResize);
    document.title = '진주알미늄 업무';
  }, { once: true });

  $('[data-seg=mode]', root).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    mode = b.dataset.value;
    localStorage.setItem('printMode', mode);
    for (const x of $$('[data-seg=mode] button', root)) x.classList.toggle('on', x === b);
    draw();
  });
  $('#bdToggle', root).addEventListener('change', (e) => {
    showBd = e.target.checked;
    draw();
  });
  // 발송 기록을 현장/건에 남긴다 (나중에 문자 API 가 붙으면 같은 자리에 쌓임)
  const logSend = async (channel) => {
    if (!q.jobId) return;
    const job = await repo.jobs.get(q.jobId);
    if (!job) return;
    job.sends = [...(job.sends || []), { at: new Date().toISOString(), quoteId: q.id, channel, mode }];
    await repo.jobs.save(job);
  };
  $('#printBtn', root).addEventListener('click', () => {
    logSend('print');
    window.print();
  });

  $('#shareBtn', root).addEventListener('click', async () => {
    const text = [
      `[${co.name} 견적]`,
      toName ? `${toName} 귀하` : '',
      q.site ? `현장: ${q.site}` : '',
      `견적일: ${koreanDate(q.date)}`,
      '',
      ...(q.lines || []).map(
        (l) =>
          `${l.code ? l.code + ' ' : ''}${l.name || shapeOf(l) || '품목'}${isWindow(l) ? ` ${won(l.width)}×${won(l.height)}` : ''} ${won(l.qty)}개 ${won(lineAmount(l))}원`,
      ),
      '',
      `공급가액 ${won(t.supply)}원 / 부가세 ${won(t.vat)}원`,
      `합계 ${won(t.total)}원`,
      q.note ? `\n${q.note}` : '',
      notice.pay.length ? `\n[결제안내] ${notice.pay.map(([, v]) => v).join(' / ')}` : '',
      ...notice.info.map((x, i) => `${i === 0 && !notice.pay.length ? '\n' : ''}※ ${x}`),
      `\n${co.name} ${co.ceo}${co.phone ? ' ' + co.phone : ''}`,
    ]
      .filter((x) => x !== '')
      .join('\n');
    if (navigator.share) {
      try {
        await navigator.share({ title: `${co.name} 견적서`, text });
        logSend('share');
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    if (await copyText(text)) {
      logSend('copy');
      toast('견적 내용을 복사했어요. 문자·카톡에 붙여넣으세요.');
    }
    else toast('복사하지 못했어요.', 'err');
  });
}
