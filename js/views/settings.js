import { esc, $, $$, field, pageHead, toast, download } from '../ui.js';
import { toNum, won, formatBizNo, today } from '../lib/format.js';
import { newId } from '../lib/quote.js';
import { BASIS_LABEL, newGroup } from '../lib/window-calc.js';

const BASIS_FOR_CUSTOM = { each: '창 1개당', sqm: '㎡당', perPj: 'PJ 1개당' };

export async function render(root, _p, { repo }) {
  const s = await repo.getSettings();
  const co = s.company;

  root.innerHTML = `
    ${pageHead('설정')}

    <details class="card set-sec" open>
      <summary><h2>회사 정보 <span class="muted small">견적서에 찍혀요</span></h2></summary>
      <form id="coForm" class="form">
        ${field('상호', 'name', co.name)}
        ${field('대표', 'ceo', co.ceo)}
        ${field('사업자등록번호', 'bizNo', co.bizNo, { inputmode: 'numeric' })}
        ${field('주소', 'address', co.address)}
        ${field('업태', 'bizType', co.bizType)}
        ${field('종목', 'bizItem', co.bizItem)}
        ${field('전화', 'phone', co.phone, { type: 'tel', inputmode: 'tel' })}
        ${field('팩스', 'fax', co.fax, { type: 'tel', inputmode: 'tel' })}
        ${field('이메일', 'email', co.email, { type: 'email', inputmode: 'email' })}
        ${field('입금 계좌 (견적서에 표시, 비워도 됨)', 'bank', co.bank, { placeholder: '예) 농협 000-0000-0000-00 하태준' })}
        ${field('견적 유효기간 기본값 (일)', 'quoteValidDays', s.quoteValidDays, { inputmode: 'numeric' })}
        <button type="submit" class="btn primary big">회사 정보 저장</button>
      </form>
    </details>

    <details class="card set-sec">
      <summary><h2>창 단가 계산 <span class="muted small">자 계산·구성 항목·기본 단가</span></h2></summary>
      <form id="calcForm" class="form">
        <div class="grid3">
          ${field('1자 길이 (mm)', 'jaMm', s.calc.jaMm, { inputmode: 'numeric' })}
          ${field('로스율 (%)', 'lossPct', s.calc.lossPct, { inputmode: 'decimal' })}
          <label class="field"><span class="label">프레임 금액 버림</span>
            <select name="frameRound">
              ${[[0, '안 함'], [1000, '천원 단위'], [10000, '만원 단위']].map(([v, l]) => `<option value="${v}" ${toNum(s.calc.frameRound) === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select></label>
        </div>
        <p class="muted small">자 수 = (세로×세로줄 + 가로×가로줄) ÷ 1자 길이 × (1 + 로스율), 올림. 가로살 개수는 "창 형태"에서 정해져요.</p>
        <div id="catalog"></div>
        <button type="button" class="btn" id="addGroup">+ 구성 묶음 추가 (예: 손잡이, 사다리차)</button>
        <p class="muted small">단가를 바꿔도 이미 쓴 견적 금액은 그대로예요. 새로 고를 때부터 바뀐 단가가 들어가요.</p>
        <button type="submit" class="btn primary big">계산 설정 저장</button>
      </form>
    </details>

    <details class="card set-sec">
      <summary><h2>자주 쓰는 품목 <span class="muted small">견적 쓸 때 한 번에 넣는 버튼</span></h2></summary>
      <form id="presetForm" class="form">
        <div id="presets"></div>
        <button type="button" class="btn" id="addPreset">+ 품목 추가</button>
        <button type="submit" class="btn primary big">자주 쓰는 품목 저장</button>
      </form>
    </details>

    <details class="card set-sec">
      <summary><h2>견적서 조건 기본값</h2></summary>
      <form id="termsForm" class="form">
        ${field('포함 항목', 'include', s.terms.include)}
        ${field('불포함 항목', 'exclude', s.terms.exclude)}
        ${field('결제 조건', 'payment', s.terms.payment)}
        ${field('성능 (제안서)', 'performance', s.terms.performance, { placeholder: '예) 열관류율 1.8 이하, 기밀 1등급' })}
        <button type="submit" class="btn primary big">조건 저장</button>
      </form>
    </details>

    <details class="card set-sec">
      <summary><h2>결제·안내 <span class="muted small">견적서 맨 아래 PAYMENT · INFO</span></h2></summary>
      <form id="noticeForm" class="form">
        ${field('입금 계좌', 'payBank', s.notice.payBank, { placeholder: '예) 농협 312-0129-0486-21' })}
        ${field('예금주', 'payHolder', s.notice.payHolder)}
        ${field('예약금 비율 (%) · 정하면 채우세요', 'depositPct', s.notice.depositPct, { inputmode: 'decimal', placeholder: '비워 두면 안 나와요' })}
        <label class="field"><span class="label">시공 일정 안내</span><textarea name="schedule" rows="2">${esc(s.notice.schedule)}</textarea></label>
        <label class="field"><span class="label">유효기간 안내 · {일} 자리에 유효기간 일수가 들어가고, 끝에 만료 날짜가 붙어요</span><textarea name="validity" rows="2">${esc(s.notice.validity)}</textarea></label>
        <label class="field"><span class="label">더 넣을 안내 (한 줄에 하나, 비워도 됨)</span><textarea name="extra" rows="2">${esc(s.notice.extra)}</textarea></label>
        <button type="submit" class="btn primary big">결제·안내 저장</button>
      </form>
    </details>

    <section class="card set-sec">
      <h2>백업</h2>
      <p class="muted">자료는 이 기기(브라우저) 안에만 저장돼요. 가끔 <b>백업 파일 내려받기</b>를 눌러 카톡 "나와의 채팅"이나 PC에 보관해 두세요.</p>
      <div class="btn-row">
        <button type="button" class="btn primary" id="exportBtn">⬇ 백업 파일 내려받기</button>
        <label class="btn">⬆ 백업 파일 불러오기<input type="file" accept="application/json,.json" id="importInput" hidden /></label>
      </div>
    </section>

    <section class="card set-sec">
      <h2>폰 홈 화면에 앱으로 놓기</h2>
      <p class="muted"><b>아이폰</b>: 사파리 아래 공유 버튼(□↑) → "홈 화면에 추가".<br><b>안드로이드</b>: 크롬 오른쪽 위 ⋮ → "홈 화면에 추가" 또는 "앱 설치".</p>
    </section>`;

  // ── 회사 정보
  const coForm = $('#coForm', root);
  coForm.elements.bizNo.addEventListener('input', (e) => (e.target.value = formatBizNo(e.target.value)));
  coForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries([...coForm.elements].filter((x) => x.name).map((x) => [x.name, x.value.trim()]));
    s.quoteValidDays = toNum(d.quoteValidDays) || 15;
    delete d.quoteValidDays;
    s.company = { ...co, ...d };
    await repo.saveSettings(s);
    toast('회사 정보를 저장했어요.');
  });

  // ── 구성 항목(카탈로그)
  const catalog = structuredClone(s.catalog);
  const catEl = $('#catalog', root);
  const drawCatalog = () => {
    catEl.innerHTML = catalog
      .map((g, gi) => {
        const head = `<div class="grp-head">
          <input class="grp-label" data-g="${gi}" data-k="label" value="${esc(g.label)}" aria-label="묶음 이름" />
          <span class="muted small">${g.type === 'check' ? '넣기/빼기' : '하나 고르기'}${g.basis !== 'shape' ? ' · ' + BASIS_LABEL[g.basis] : ''}</span>
          ${g.builtIn ? '' : `<button type="button" class="icon-btn danger" data-delgroup="${gi}" aria-label="묶음 지우기">✕</button>`}
        </div>`;
        if (g.type === 'check') {
          return `<div class="grp">${head}<label class="field inline"><span class="label">단가 (원)</span><input data-g="${gi}" data-k="price" inputmode="numeric" value="${won(g.price)}" /></label></div>`;
        }
        const rows = g.choices
          .map(
            (c, ci) => `<div class="choice">
            <label class="radio-default" title="기본으로 고를 항목"><input type="radio" name="def-${gi}" data-g="${gi}" data-def="${esc(c.id)}" ${g.default === c.id ? 'checked' : ''} /><span>기본</span></label>
            <input data-g="${gi}" data-c="${ci}" data-k="label" value="${esc(c.label)}" aria-label="항목 이름" />
            ${
              g.basis === 'shape'
                ? `<label class="mini">가로살<input data-g="${gi}" data-c="${ci}" data-k="hBars" inputmode="numeric" value="${toNum(c.hBars)}" /></label>
                   <label class="mini">PJ<input data-g="${gi}" data-c="${ci}" data-k="pj" inputmode="numeric" value="${toNum(c.pj)}" /></label>`
                : `<label class="mini wide">원<input data-g="${gi}" data-c="${ci}" data-k="price" inputmode="numeric" value="${won(c.price)}" /></label>`
            }
            <button type="button" class="icon-btn danger" data-delchoice="${gi}:${ci}" aria-label="항목 지우기">✕</button>
          </div>`,
          )
          .join('');
        return `<div class="grp">${head}${rows}<button type="button" class="link" data-addchoice="${gi}">+ ${esc(g.label)} 항목 추가</button></div>`;
      })
      .join('');
  };
  drawCatalog();

  catEl.addEventListener('input', (e) => {
    const el = e.target;
    const g = catalog[el.dataset.g];
    if (!g) return;
    if (el.dataset.def) return;
    const k = el.dataset.k;
    const val = ['price', 'hBars', 'pj'].includes(k) ? toNum(el.value) : el.value;
    if (el.dataset.c !== undefined) g.choices[el.dataset.c][k] = val;
    else g[k] = val;
  });
  catEl.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.def) catalog[el.dataset.g].default = el.dataset.def;
    if (el.inputMode === 'numeric' && el.dataset.k === 'price') el.value = won(el.value);
  });
  catEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.addchoice !== undefined) {
      const g = catalog[b.dataset.addchoice];
      g.choices.push(g.basis === 'shape' ? { id: newId(), label: '새 형태', hBars: 0, vBars: 0, pj: 0 } : { id: newId(), label: '새 항목', price: 0 });
      drawCatalog();
    } else if (b.dataset.delchoice) {
      const [gi, ci] = b.dataset.delchoice.split(':').map(Number);
      if (catalog[gi].builtIn && catalog[gi].choices.length <= 1) return toast('하나는 남겨 두어야 해요.');
      catalog[gi].choices.splice(ci, 1);
      drawCatalog();
    } else if (b.dataset.delgroup !== undefined) {
      if (!confirm(`"${catalog[b.dataset.delgroup].label}" 묶음을 지울까요?`)) return;
      catalog.splice(Number(b.dataset.delgroup), 1);
      drawCatalog();
    }
  });
  $('#addGroup', root).addEventListener('click', () => {
    const label = prompt('묶음 이름 (예: 손잡이, 사다리차)');
    if (!label) return;
    const type = confirm('여러 개 중 하나를 고르는 묶음인가요?\n[확인] 하나 고르기   [취소] 넣기/빼기 (체크)') ? 'select' : 'check';
    const sqm = type === 'select' && confirm('면적(㎡)당 단가인가요?\n[확인] ㎡당   [취소] 창 1개당');
    const g = { ...newGroup(label), type, basis: sqm ? 'sqm' : 'each' };
    if (type === 'check') g.price = 0;
    catalog.push(g);
    drawCatalog();
  });

  const calcForm = $('#calcForm', root);
  calcForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    s.calc = {
      ...s.calc,
      jaMm: toNum(calcForm.elements.jaMm.value) || 303,
      lossPct: toNum(calcForm.elements.lossPct.value),
      frameRound: toNum(calcForm.elements.frameRound.value),
    };
    for (const g of catalog) if (g.type === 'select' && !g.choices.some((c) => c.id === g.default)) g.default = g.choices[0]?.id || '';
    s.catalog = catalog;
    await repo.saveSettings(s);
    toast('계산 설정을 저장했어요.');
  });

  // ── 자주 쓰는 품목
  const presets = structuredClone(s.presets);
  const preEl = $('#presets', root);
  const drawPresets = () => {
    preEl.innerHTML = presets
      .map(
        (p, i) => `<div class="choice">
        <input data-i="${i}" data-k="name" value="${esc(p.name)}" aria-label="품목 이름" />
        <select data-i="${i}" data-k="priceBasis" aria-label="단가 기준">${Object.entries(BASIS_FOR_CUSTOM)
          .filter(([v]) => v !== 'perPj')
          .map(([v, l]) => `<option value="${v}" ${p.priceBasis === v ? 'selected' : ''}>${v === 'each' ? '개당' : l}</option>`)
          .join('')}</select>
        <label class="mini wide">원<input data-i="${i}" data-k="unitPrice" inputmode="numeric" value="${won(p.unitPrice)}" /></label>
        <button type="button" class="icon-btn danger" data-del="${i}" aria-label="지우기">✕</button>
      </div>`,
      )
      .join('');
  };
  drawPresets();
  preEl.addEventListener('input', (e) => {
    const el = e.target;
    const p = presets[el.dataset.i];
    if (p) p[el.dataset.k] = el.dataset.k === 'unitPrice' ? toNum(el.value) : el.value;
  });
  preEl.addEventListener('change', (e) => {
    const el = e.target;
    const p = presets[el.dataset.i];
    if (p && el.tagName === 'SELECT') p[el.dataset.k] = el.value;
  });
  preEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-del]');
    if (!b) return;
    presets.splice(Number(b.dataset.del), 1);
    drawPresets();
  });
  $('#addPreset', root).addEventListener('click', () => {
    presets.push({ id: newId(), name: '', priceBasis: 'each', unitPrice: 0 });
    drawPresets();
    $$('input[data-k=name]', preEl).at(-1).focus();
  });
  $('#presetForm', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    s.presets = presets.filter((p) => p.name.trim());
    await repo.saveSettings(s);
    toast('자주 쓰는 품목을 저장했어요.');
  });

  // ── 조건
  const termsForm = $('#termsForm', root);
  termsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    s.terms = Object.fromEntries(['include', 'exclude', 'payment', 'performance'].map((k) => [k, termsForm.elements[k].value.trim()]));
    await repo.saveSettings(s);
    toast('조건을 저장했어요.');
  });

  // ── 결제·안내
  const noticeForm = $('#noticeForm', root);
  noticeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(['payBank', 'payHolder', 'depositPct', 'schedule', 'validity', 'extra'].map((k) => [k, noticeForm.elements[k].value.trim()]));
    d.depositPct = d.depositPct ? String(toNum(d.depositPct) || '') : '';
    s.notice = d;
    await repo.saveSettings(s);
    toast('결제·안내를 저장했어요.');
  });

  // ── 백업
  $('#exportBtn', root).addEventListener('click', async () => {
    const data = await repo.exportAll();
    download(`진주알미늄_백업_${today()}.json`, JSON.stringify(data, null, 2));
    toast('백업 파일을 내려받았어요.');
  });
  $('#importInput', root).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const n = (data.clients?.length || 0) + (data.quotes?.length || 0) + (data.tax?.length || 0);
      if (!confirm(`백업(${n}건)으로 지금 자료를 바꿀까요? 지금 자료는 지워져요.`)) return;
      await repo.importAll(data);
      toast('백업을 불러왔어요.');
      setTimeout(() => location.reload(), 600);
    } catch (err) {
      toast(err.message || '백업 파일을 읽지 못했어요.', 'err');
    }
    e.target.value = '';
  });
}
