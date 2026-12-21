import { esc, $, $$, segmented, pageHead, empty, toast } from '../ui.js';
import { won, toNum, today, koreanDate, formatPhone } from '../lib/format.js';
import { newLine, lineArea, lineAmount, calcTotals, nextQuoteNo, QUOTE_STATUS } from '../lib/quote.js';
import { newCalc, pickItem, windowBreakdown, specFromCalc } from '../lib/window-calc.js';
import { taxFromQuote } from '../lib/tax.js';
import { newJob, syncJobFromQuote } from '../lib/job.js';
import { clientTitle } from './clients.js';

const VAT_MODE = { separate: '부가세 별도', included: '부가세 포함' };
const BASIS = { each: '개당', sqm: '㎡당' };

// ───────────────────────── 견적 목록 ─────────────────────────
export async function renderList(root, _p, { repo, query }) {
  const all = (await repo.quotes.list()).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.no || '').localeCompare(a.no || ''));
  let status = query().get('status') || 'all';
  if (status !== 'all' && !QUOTE_STATUS[status]) status = 'all';
  let q = '';
  root.innerHTML = `
    ${pageHead('견적', `<a class="btn primary" href="#/quotes/new">+ 견적 쓰기</a>`)}
    <div class="search"><input type="search" placeholder="이름, 현장, 견적번호로 찾기" aria-label="견적 찾기" /></div>
    <div class="filter">${segmented('status', { all: '전체', ...QUOTE_STATUS }, status)}</div>
    <ul class="list" id="quoteList"></ul>`;
  const draw = () => {
    const rows = all.filter(
      (x) =>
        (status === 'all' || x.status === status) &&
        (!q || [x.customerName, x.site, x.no, x.customerPhone].join(' ').toLowerCase().includes(q.toLowerCase())),
    );
    $('#quoteList', root).innerHTML = rows.length
      ? rows
          .map((x) => {
            const t = calcTotals(x.lines, x.vatMode);
            return `<li><a class="row" href="#/quotes/${esc(x.id)}">
            <span class="row-main"><b>${esc(x.customerName || '이름 없음')}</b>
              <span class="muted">${esc(koreanDate(x.date))}${x.site ? ' · ' + esc(x.site) : ''}</span>
              <span class="muted small">${esc(x.no || '')} · 품목 ${(x.lines || []).length}줄</span></span>
            <span class="row-side"><b>${won(t.total)}원</b><span class="pill st-${esc(x.status)}">${QUOTE_STATUS[x.status] || ''}</span></span>
          </a></li>`;
          })
          .join('')
      : `<li>${empty(all.length ? '조건에 맞는 견적이 없어요.' : '아직 쓴 견적이 없어요.', '<a class="btn primary" href="#/quotes/new">+ 견적 쓰기</a>')}</li>`;
  };
  $('input[type=search]', root).addEventListener('input', (e) => ((q = e.target.value.trim()), draw()));
  $('[data-seg=status]', root).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    status = b.dataset.value;
    for (const x of $$('[data-seg=status] button', root)) x.classList.toggle('on', x === b);
    draw();
  });
  draw();
}

// ───────────────────────── 견적 쓰기 ─────────────────────────
export async function renderEditor(root, [id], ctx) {
  const { repo, go, query, onLeave } = ctx;
  const [settings, clientsRaw, allQuotes, taxItems] = await Promise.all([
    repo.getSettings(),
    repo.clients.list(),
    repo.quotes.list(),
    repo.tax.list(),
  ]);
  const clients = clientsRaw.sort((a, b) => clientTitle(a).localeCompare(clientTitle(b), 'ko'));
  const catalog = settings.catalog;
  const calcSet = settings.calc;

  let q;
  if (id === 'new') {
    q = {
      no: '', date: today(), status: 'draft', clientId: '', customerName: '', customerPhone: '',
      site: '', vatMode: 'separate', lines: [newLine()], note: '',
      terms: { validDays: settings.quoteValidDays, ...settings.terms },
    };
  } else {
    q = await repo.quotes.get(id);
    if (!q) return go('#/quotes');
  }
  q.terms = { validDays: settings.quoteValidDays, ...settings.terms, ...(q.terms || {}) };
  const qc = query().get('client');
  if (qc && clients.some((c) => c.id === qc)) q.clientId = qc;

  let saved = id !== 'new';
  let dirty = !!qc;
  const open = {}; // 줄별로 펼쳐 둔 칸 { [lineId]: { bd, calc, more } }
  const lineOpen = (l) => (open[l.id] ||= { bd: false, calc: !!l.calc && !saved, more: false });

  const clientOf = () => clients.find((c) => c.id === q.clientId);
  const hasContent = () => q.clientId || q.customerName || q.site || q.lines.some((l) => l.name || toNum(l.unitPrice) || l.calc);

  async function save(force = false) {
    if (!force && !dirty) return;
    if (!saved && !hasContent() && !force) return;
    const c = clientOf();
    if (c) {
      q.customerName = clientTitle(c);
      q.customerPhone = c.phone || '';
    }
    if (!q.no) q.no = nextQuoteNo(allQuotes.map((x) => x.no), q.date);
    q.totals = calcTotals(q.lines, q.vatMode); // 목록용 기록 (계산은 언제나 lines 로 다시 함)
    // 현장/건 묶기: 처음 저장할 때 건을 만들고, 이후 저장마다 건 정보·단계를 맞춘다
    const job = (q.jobId && (await repo.jobs.get(q.jobId))) || newJob();
    const savedJob = await repo.jobs.save(syncJobFromQuote(job, q));
    q.jobId = savedJob.id;
    q.version ||= 1;
    const r = await repo.quotes.save(q);
    Object.assign(q, { id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt });
    if (!saved) history.replaceState(null, '', `#/quotes/${esc(q.id)}`);
    saved = true;
    dirty = false;
    const st = $('#saveState', root);
    if (st) st.textContent = '✔ 저장됨';
  }
  let timer;
  const changed = () => {
    dirty = true;
    const st = $('#saveState', root);
    if (st) st.textContent = '저장 중…';
    clearTimeout(timer);
    timer = setTimeout(() => save(), 700);
  };
  onLeave(() => {
    clearTimeout(timer);
    return save();
  });

  // ── 화면 그리기
  const presetChips = settings.presets
    .map((p) => `<button type="button" class="chip" data-preset="${esc(p.id)}">+ ${esc(p.name)}</button>`)
    .join('');

  root.innerHTML = `
    ${pageHead((saved ? '견적 고치기' : '견적 쓰기') + (q.version > 1 ? ` <small class="muted">${q.version}번째 버전</small>` : ''), `<span id="saveState" class="muted small">${saved ? '✔ 저장됨' : ''}</span>`, '#/quotes')}
    <form id="qForm" class="quote-form" autocomplete="off" onsubmit="return false">
      <section class="card">
        <h2 class="card-title">누구에게</h2>
        <label class="field"><span class="label">거래처</span>
          <select name="clientId">
            <option value="">개인 손님 (이름·전화만 적기)</option>
            ${clients.map((c) => `<option value="${esc(c.id)}" ${c.id === q.clientId ? 'selected' : ''}>${esc(clientTitle(c))}${c.ceo && c.name ? ` (${esc(c.ceo)})` : ''}</option>`).join('')}
          </select>
        </label>
        <div id="custBox"></div>
        <button type="button" class="btn ghost" id="newClientBtn">+ 새 거래처 등록</button>
        <div class="grid2">
          <label class="field"><span class="label">현장 주소</span><input name="site" value="${esc(q.site)}" placeholder="예) 진주시 상대동 123" /></label>
          <label class="field"><span class="label">견적 날짜</span><input type="date" name="date" value="${esc(q.date)}" /></label>
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">품목 <span class="muted small" id="lineCount"></span></h2>
        <div id="lines"></div>
        <div class="add-line">
          <button type="button" class="btn primary" data-add="calc">+ 창 추가 (단가 계산기)</button>
          <button type="button" class="btn" data-add="blank">+ 빈 줄 추가</button>
        </div>
        <p class="muted small">자주 쓰는 품목</p>
        <div class="chips">${presetChips}</div>
      </section>

      <section class="card totals-card">
        ${segmented('vatMode', VAT_MODE, q.vatMode)}
        <div class="totals" id="totals"></div>
      </section>

      <section class="card">
        <label class="field"><span class="label">비고 (견적서에 찍혀요)</span>
          <textarea name="note" rows="3" placeholder="예) 시공 기간 약 2일, 계약금 30%">${esc(q.note)}</textarea></label>
        <details class="terms">
          <summary>견적서 조건 (유효기간 · 포함 항목 · 결제)</summary>
          <label class="field"><span class="label">유효기간 (일)</span><input data-term="validDays" inputmode="numeric" value="${esc(q.terms.validDays)}" /></label>
          <label class="field"><span class="label">포함 항목</span><input data-term="include" value="${esc(q.terms.include)}" /></label>
          <label class="field"><span class="label">불포함 항목</span><input data-term="exclude" value="${esc(q.terms.exclude)}" /></label>
          <label class="field"><span class="label">결제 조건</span><input data-term="payment" value="${esc(q.terms.payment)}" /></label>
          <label class="field"><span class="label">성능 (제안서에 표시)</span><input data-term="performance" value="${esc(q.terms.performance)}" placeholder="예) 열관류율 1.8 이하, 기밀 1등급" /></label>
        </details>
        <div class="field"><span class="label">견적 상태</span>${segmented('status', QUOTE_STATUS, q.status)}</div>
        <div id="taxBox"></div>
      </section>

      ${saved ? `<button type="button" class="btn ghost" id="versionBtn">⧉ 이 견적을 복사해 새 버전 만들기</button>` : ''}
      <div class="sticky-actions btn-row">
        <button type="button" class="btn danger ghost" id="delBtn" ${saved ? '' : 'hidden'}>삭제</button>
        <button type="button" class="btn primary big" id="printBtn">견적서 보기 · 보내기</button>
      </div>
    </form>`;

  const form = $('#qForm', root);
  const linesEl = $('#lines', root);

  function drawCustomer() {
    const c = clientOf();
    $('#custBox', root).innerHTML = c
      ? `<div class="cust-card">
          <div><b>${esc(clientTitle(c))}</b> ${c.ceo && c.name ? `· 대표 ${esc(c.ceo)}` : ''}</div>
          <div class="muted">${esc([c.bizNo, c.phone].filter(Boolean).join(' · ') || '사업자번호·전화 없음')}</div>
          <a href="#/clients/${esc(c.id)}?back=${encodeURIComponent('#/quotes/' + (q.id || 'new'))}" class="small">거래처 정보 고치기 ›</a>
        </div>`
      : `<div class="grid2">
          <label class="field"><span class="label">손님 이름</span><input name="customerName" value="${esc(q.customerName)}" placeholder="예) 김영희" /></label>
          <label class="field"><span class="label">전화</span><input name="customerPhone" type="tel" inputmode="tel" value="${esc(q.customerPhone)}" placeholder="010-0000-0000" /></label>
        </div>`;
  }

  // ── 품목 한 줄
  function calcPickers(line) {
    return catalog
      .map((g) => {
        const it = line.calc.items[g.key];
        if (g.type === 'check') {
          const on = !!it?.on;
          return `<label class="pick check ${on ? 'on' : ''}"><input type="checkbox" data-pick="${esc(g.key)}" ${on ? 'checked' : ''} />
            <span>${esc(g.label)}</span><small>${won(it?.price ?? g.price)}원</small></label>`;
        }
        const cur = it?.choiceId || '';
        const known = g.choices.some((c) => c.id === cur);
        const unit = { perJa: '/자', sqm: '/㎡', perPj: '', each: '' }[g.basis] || '';
        const priceTxt = (c) => (g.basis === 'shape' ? '' : ` · ${won(c.price)}${unit}`);
        return `<label class="pick"><span class="pick-label">${esc(g.label)}</span>
          <select data-pick="${esc(g.key)}">
            ${g.builtIn ? '' : `<option value="" ${it ? '' : 'selected'}>안 함</option>`}
            ${!known && it ? `<option value="${esc(cur)}" selected>${esc(it.label)} (예전 단가)</option>` : ''}
            ${g.choices.map((c) => `<option value="${esc(c.id)}" ${c.id === cur ? 'selected' : ''}>${esc(c.label)}${priceTxt(c)}</option>`).join('')}
          </select></label>`;
      })
      .join('');
  }

  function bdHTML(line) {
    const amt = lineAmount(line);
    if (!line.calc) {
      const mult = line.priceBasis === 'sqm' ? `${lineArea(line).toFixed(2)}㎡` : `${toNum(line.qty)}개`;
      return `<div class="bd-sum">단가 ${won(line.unitPrice)}원 × ${mult} = <b>${won(amt)}원</b></div>`;
    }
    const b = windowBreakdown(line, calcSet);
    const jaNote = toNum(line.width) && toNum(line.height)
      ? `자동 ${b.jaAuto}자 = (세로 ${toNum(line.height)}×${2 + b.vBars}줄 + 가로 ${toNum(line.width)}×${2 + b.hBars}줄) ÷ ${calcSet.jaMm}mm, 로스 ${calcSet.lossPct}%`
      : '가로·세로를 넣으면 자 수가 저절로 계산돼요.';
    return `
      <div class="bd-row ja">
        <span class="bd-name">프레임 자 수</span>
        <span class="bd-input"><input data-calc="ja" inputmode="numeric" value="${esc(b.ja)}" aria-label="자 수" /> 자</span>
        ${line.calc.ja !== null && line.calc.ja !== '' ? `<button type="button" class="link" data-reset="ja">자동(${b.jaAuto}자)으로</button>` : ''}
        <span class="bd-detail">${esc(jaNote)}</span>
      </div>
      ${b.rows
        .map(
          (r) => `<div class="bd-row ${r.edited ? 'edited' : ''}" data-row="${esc(r.key)}">
          <span class="bd-name">${esc(r.groupLabel)}<small>${esc(r.label)}</small></span>
          <span class="bd-input"><input data-amt="${esc(r.key)}" inputmode="numeric" value="${won(r.amount)}" aria-label="${esc(r.groupLabel)} 금액" /> 원</span>
          ${r.edited ? `<button type="button" class="link" data-reset="${esc(r.key)}">자동(${won(r.auto)})으로</button>` : ''}
          <span class="bd-detail">${esc(r.detail)}</span>
        </div>`,
        )
        .join('')}
      <div class="bd-sum">창 1개 = <b data-out="unit">${won(b.unitPrice)}원</b></div>
      <div class="bd-sum">× 수량 ${toNum(line.qty)} = <b data-out="amount2">${won(amt)}원</b></div>`;
  }

  function lineHTML(line, i) {
    const o = lineOpen(line);
    const isCalc = !!line.calc;
    return `<div class="line ${isCalc ? 'is-calc' : ''}" data-line="${esc(line.id)}">
      <div class="line-head">
        <span class="line-no">${i + 1}</span>
        <input class="code" data-f="code" value="${esc(line.code)}" placeholder="부호 (예: CAW-1)" aria-label="부호" />
        <button type="button" class="icon-btn" data-act="copy" title="이 줄 복사">⧉ 복사</button>
        <button type="button" class="icon-btn danger" data-act="remove" title="이 줄 지우기">✕</button>
      </div>
      <label class="field"><span class="label">품명</span><input data-f="name" value="${esc(line.name)}" placeholder="예) 알루미늄 프로젝트창 & 고정창" /></label>
      <div class="grid3">
        <label class="field"><span class="label">가로 mm</span><input data-f="width" inputmode="numeric" value="${esc(line.width)}" /></label>
        <label class="field"><span class="label">세로 mm</span><input data-f="height" inputmode="numeric" value="${esc(line.height)}" /></label>
        <label class="field"><span class="label">수량</span><input data-f="qty" inputmode="decimal" value="${esc(line.qty)}" /></label>
      </div>
      ${
        isCalc
          ? `<details class="calc" data-open="calc" ${o.calc ? 'open' : ''}><summary>구성 고르기 <span class="muted small">${esc(
              [line.calc.items.frame?.label, line.calc.items.shape?.label].filter(Boolean).join(' · '),
            )}</span></summary>
              <div class="picks">${calcPickers(line)}</div>
              <button type="button" class="link" data-act="calc-off">계산기 끄고 단가 직접 넣기</button>
            </details>`
          : `<div class="grid2 keep">
              <div class="field"><span class="label">단가 기준</span>${segmented('basis-' + line.id, BASIS, line.priceBasis)}</div>
              <label class="field"><span class="label">단가 (원)</span><input data-f="unitPrice" inputmode="numeric" value="${won(line.unitPrice)}" /></label>
            </div>`
      }
      <div class="price-row">
        ${
          isCalc
            ? `<button type="button" class="unit-btn" data-act="toggle-bd" aria-expanded="${o.bd}">
                <span class="muted small">창 1개 단가 · ${o.bd ? '접기' : '내역 보기'}</span>
                <b data-out="unitBtn">${won(line.unitPrice)}원</b><span class="chev">${o.bd ? '▴' : '▾'}</span></button>`
            : `<span class="muted small">면적 <span data-out="area">${lineArea(line).toFixed(2)}</span>㎡</span>`
        }
        <span class="line-amount"><span class="muted small">금액</span><b data-out="amount">${won(lineAmount(line))}원</b></span>
      </div>
      <div class="bd" data-bd ${isCalc && !o.bd ? 'hidden' : ''}>${bdHTML(line)}</div>
      ${isCalc ? `<p class="muted small">면적 <span data-out="area">${lineArea(line).toFixed(2)}</span>㎡</p>` : `<button type="button" class="link" data-act="calc-on">창 단가 계산기 쓰기</button>`}
      <details class="more" data-open="more" ${o.more ? 'open' : ''}>
        <summary>사양·위치 더 적기 <span class="muted small">${esc([line.frame, line.glass, line.location].filter(Boolean).join(' · '))}</span></summary>
        <label class="field"><span class="label">프레임 사양</span><input data-f="frame" value="${esc(line.frame)}" placeholder="예) 200x60 칼라알미늄바 불소수지도장" /></label>
        <label class="field"><span class="label">유리 사양</span><input data-f="glass" value="${esc(line.glass)}" placeholder="예) 28mm 로이복층유리" /></label>
        <label class="field"><span class="label">분할 메모</span><input data-f="division" value="${esc(line.division)}" placeholder="예) Fix1300/프로젝트600/Fix900" /></label>
        <label class="field"><span class="label">설치 위치</span><input data-f="location" value="${esc(line.location)}" placeholder="예) 어민쉼터#1" /></label>
        <label class="field"><span class="label">부속/옵션</span><input data-f="options" value="${esc(line.options)}" placeholder="예) 방충망 롤스크린" /></label>
        <div class="field"><span class="label">사진 (제안서에 들어가요, 선택)</span>
          ${line.photo ? `<img class="thumb" src="${esc(line.photo)}" alt="" /><button type="button" class="link" data-act="photo-del">사진 빼기</button>` : ''}
          <input type="file" accept="image/*" data-photo />
        </div>
      </details>
    </div>`;
  }

  const findLine = (el) => {
    const box = el.closest('[data-line]');
    return box ? { box, line: q.lines.find((l) => l.id === box.dataset.line) } : {};
  };

  function drawLines() {
    linesEl.innerHTML = q.lines.length ? q.lines.map(lineHTML).join('') : `<p class="muted">아래 버튼으로 품목을 넣어 주세요.</p>`;
    $('#lineCount', root).textContent = q.lines.length ? `${q.lines.length}줄` : '';
  }
  function redrawLine(line) {
    const box = $(`[data-line="${esc(line.id)}"]`, linesEl);
    if (!box) return drawLines();
    box.outerHTML = lineHTML(line, q.lines.indexOf(line));
  }

  /** 계산기 결과를 단가에 반영하고, 고른 항목으로 사양 글 채우기 */
  function applyCalc(line, withSpec = false) {
    if (!line.calc) return;
    line.unitPrice = windowBreakdown(line, calcSet).unitPrice;
    line.priceBasis = 'each';
    if (withSpec) {
      const spec = specFromCalc(line.calc);
      line.autoSpec ||= {};
      for (const k of ['name', 'frame', 'glass', 'options']) {
        if (!line[k] || line[k] === line.autoSpec[k]) line[k] = spec[k];
        line.autoSpec[k] = spec[k];
      }
    }
  }

  /** 입력 중에는 칸을 다시 그리지 않고 숫자만 바꾼다 (손가락 위치·키보드 유지) */
  function refreshNumbers(line, box, redrawBd) {
    applyCalc(line);
    const amt = won(lineAmount(line)) + '원';
    for (const el of $$('[data-out=area]', box)) el.textContent = lineArea(line).toFixed(2);
    $('[data-out=amount]', box).textContent = amt;
    const ub = $('[data-out=unitBtn]', box);
    if (ub) ub.textContent = won(line.unitPrice) + '원';
    const bd = $('[data-bd]', box);
    if (redrawBd) bd.innerHTML = bdHTML(line);
    else if (line.calc) {
      $('[data-out=unit]', bd).textContent = won(line.unitPrice) + '원';
      $('[data-out=amount2]', bd).textContent = amt;
      const b = windowBreakdown(line, calcSet);
      for (const r of b.rows) {
        const input = $(`[data-amt="${r.key}"]`, bd);
        if (input && input !== document.activeElement) input.value = won(r.amount);
      }
    }
    drawTotals();
  }

  function drawTotals() {
    const t = calcTotals(q.lines, q.vatMode);
    $('#totals', root).innerHTML = `
      <div><span>공급가액</span><b>${won(t.supply)}원</b></div>
      <div><span>부가세 (10%)</span><b>${won(t.vat)}원</b></div>
      <div class="grand"><span>합계</span><b>${won(t.total)}원</b></div>`;
  }

  function drawTaxBox() {
    const box = $('#taxBox', root);
    if (q.status !== 'contract') return (box.innerHTML = '');
    const existing = taxItems.find((t) => t.quoteId && t.quoteId === q.id);
    box.innerHTML = existing
      ? `<p class="notice ok">세금계산서 할 일을 이미 만들었어요. <a href="#/tax/${esc(existing.id)}">보기 ›</a></p>`
      : `<button type="button" class="btn accent big" id="makeTax">세금계산서 "끊어줄 것"으로 만들기</button>`;
  }

  drawCustomer();
  drawLines();
  drawTotals();
  drawTaxBox();

  // ── 입력 처리
  form.addEventListener('input', (e) => {
    const el = e.target;
    if (['site', 'date', 'note', 'customerName', 'customerPhone'].includes(el.name)) {
      q[el.name] = el.value;
      return changed();
    }
    if (el.dataset.term) {
      q.terms[el.dataset.term] = el.value;
      return changed();
    }
    const { box, line } = findLine(el);
    if (!line) return;
    if (el.dataset.f) {
      const f = el.dataset.f;
      line[f] = f === 'unitPrice' ? toNum(el.value) : el.value;
      if (['width', 'height', 'qty', 'unitPrice'].includes(f)) refreshNumbers(line, box, true);
    } else if (el.dataset.amt) {
      const it = line.calc.items[el.dataset.amt];
      it.amount = el.value.trim() === '' ? null : toNum(el.value);
      refreshNumbers(line, box, false);
    } else if (el.dataset.calc === 'ja') {
      line.calc.ja = el.value.trim() === '' ? null : toNum(el.value);
      refreshNumbers(line, box, false);
    }
    changed();
  });

  form.addEventListener('change', (e) => {
    const el = e.target;
    if (el.name === 'clientId') {
      q.clientId = el.value;
      drawCustomer();
      return changed();
    }
    if (el.name === 'customerPhone') {
      el.value = formatPhone(el.value) || el.value;
      q.customerPhone = el.value;
      return changed();
    }
    const { line } = findLine(el);
    if (!line) return;
    if (el.dataset.photo !== undefined && el.files?.[0]) {
      resizeImage(el.files[0]).then((url) => {
        line.photo = url;
        lineOpen(line).more = true;
        redrawLine(line);
        changed();
      }).catch(() => toast('사진을 읽지 못했어요.', 'err'));
      return;
    }
    if (el.dataset.pick) {
      const g = catalog.find((x) => x.key === el.dataset.pick);
      if (g.type === 'check') line.calc.items[g.key] = pickItem(g, el.checked);
      else if (!el.value) delete line.calc.items[g.key];
      else line.calc.items[g.key] = pickItem(g, el.value);
      applyCalc(line, true);
      redrawLine(line);
      drawTotals();
      changed();
    } else if (el.dataset.amt || el.dataset.calc || el.dataset.f === 'unitPrice') {
      redrawLine(line); // 고친 금액 표시(노란색)·자동값 버튼 보이기
    }
  });

  // 펼침 상태 기억
  form.addEventListener('toggle', (e) => {
    const d = e.target;
    if (!d.dataset?.open) return;
    const { line } = findLine(d);
    if (line) lineOpen(line)[d.dataset.open] = d.open;
  }, true);

  form.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    // 세그먼트 (부가세/상태/단가기준)
    const seg = btn.closest('[data-seg]');
    if (seg) {
      const v = btn.dataset.value;
      for (const b of $$('button', seg)) {
        b.classList.toggle('on', b === btn);
        b.setAttribute('aria-checked', b === btn);
      }
      const name = seg.dataset.seg;
      if (name === 'vatMode') {
        q.vatMode = v;
        drawTotals();
      } else if (name === 'status') {
        q.status = v;
        drawTaxBox();
      } else if (name.startsWith('basis-')) {
        const { box, line } = findLine(seg);
        line.priceBasis = v;
        refreshNumbers(line, box, true);
      }
      return changed();
    }

    if (btn.dataset.add) {
      const line = btn.dataset.add === 'calc' ? newLine({ calc: newCalc(catalog) }) : newLine();
      if (line.calc) {
        applyCalc(line, true);
        open[line.id] = { bd: false, calc: true, more: false };
      }
      q.lines.push(line);
      drawLines();
      drawTotals();
      $(`[data-line="${esc(line.id)}"] [data-f=width]`, linesEl)?.focus();
      return changed();
    }
    if (btn.dataset.preset) {
      const p = settings.presets.find((x) => x.id === btn.dataset.preset);
      const blank = q.lines.length === 1 && !q.lines[0].name && !toNum(q.lines[0].unitPrice) && !q.lines[0].calc;
      const line = newLine({ name: p.name, priceBasis: p.priceBasis || 'each', unitPrice: toNum(p.unitPrice), source: 'preset' });
      if (blank) q.lines = [line];
      else q.lines.push(line);
      drawLines();
      drawTotals();
      toast(`"${p.name}" 줄을 넣었어요.`);
      return changed();
    }

    const { line } = findLine(btn);
    const act = btn.dataset.act;
    if (line && act === 'toggle-bd') {
      lineOpen(line).bd = !lineOpen(line).bd;
      return redrawLine(line);
    }
    if (line && act === 'remove') {
      if ((line.name || toNum(line.unitPrice)) && !confirm(`${q.lines.indexOf(line) + 1}번 줄을 지울까요?`)) return;
      q.lines = q.lines.filter((l) => l !== line);
      drawLines();
      drawTotals();
      return changed();
    }
    if (line && act === 'copy') {
      const copy = newLine({ ...structuredClone(line), id: undefined });
      copy.id = newLine().id;
      q.lines.splice(q.lines.indexOf(line) + 1, 0, copy);
      drawLines();
      drawTotals();
      toast('줄을 복사했어요. 크기만 바꿔 쓰세요.');
      return changed();
    }
    if (line && act === 'photo-del') {
      line.photo = '';
      redrawLine(line);
      return changed();
    }
    if (line && act === 'calc-on') {
      line.calc = newCalc(catalog);
      applyCalc(line, true);
      lineOpen(line).calc = true;
      redrawLine(line);
      drawTotals();
      return changed();
    }
    if (line && act === 'calc-off') {
      if (!confirm('계산기 내역을 지우고 지금 단가를 그대로 둘까요?')) return;
      line.calc = null;
      redrawLine(line);
      return changed();
    }
    if (line && btn.dataset.reset) {
      if (btn.dataset.reset === 'ja') line.calc.ja = null;
      else line.calc.items[btn.dataset.reset].amount = null;
      applyCalc(line);
      redrawLine(line);
      drawTotals();
      return changed();
    }

    if (btn.id === 'newClientBtn') {
      await save(true);
      return go(`#/clients/new?back=${encodeURIComponent('#/quotes/' + q.id)}`);
    }
    if (btn.id === 'printBtn') {
      await save(true);
      return go(`#/quotes/${esc(q.id)}/print`);
    }
    if (btn.id === 'makeTax') {
      await save(true);
      const t = await repo.tax.save(taxFromQuote(q, clientOf(), today()));
      taxItems.push(t);
      drawTaxBox();
      ctx.refreshBadge();
      toast('세금계산서 할 일에 넣었어요.');
    }
    if (btn.id === 'versionBtn') {
      await save(true);
      const sameJob = allQuotes.filter((x) => x.jobId && x.jobId === q.jobId);
      const copy = structuredClone(q);
      for (const k of ['id', 'no', 'createdAt', 'updatedAt']) delete copy[k];
      copy.version = Math.max(q.version || 1, ...sameJob.map((x) => x.version || 1)) + 1;
      copy.status = 'draft';
      copy.date = today();
      copy.no = nextQuoteNo([...allQuotes.map((x) => x.no), q.no], copy.date);
      copy.lines = copy.lines.map((l) => ({ ...l, id: newLine().id }));
      const r = await repo.quotes.save(copy);
      toast(`${copy.version}번째 버전을 만들었어요.`);
      return go(`#/quotes/${esc(r.id)}`);
    }
    if (btn.id === 'delBtn') {
      if (!confirm('이 견적을 지울까요? 되돌릴 수 없어요.')) return;
      clearTimeout(timer);
      dirty = false;
      await repo.quotes.remove(q.id);
      toast('지웠어요.');
      go('#/quotes');
    }
  });
}

/** 사진을 긴 쪽 1200px JPEG 로 줄여 저장 공간 아끼기 */
function resizeImage(file, max = 1200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
