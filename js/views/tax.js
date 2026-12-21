import { esc, $, $$, field, segmented, formData, pageHead, empty, toast, copyText } from '../ui.js';
import { won, toNum, today, koreanDate, formatBizNo, isValidBizNo } from '../lib/format.js';
import { TAX_KIND, TAX_STATUS, statusOptions, clientSnapshot, taxCopyText } from '../lib/tax.js';
import { clientTitle } from './clients.js';

export async function renderList(root, _p, { repo, query, refreshBadge }) {
  const all = await repo.tax.list();
  const okKind = (k) => (k === 'sales' || k === 'purchase' ? k : null);
  let kind = okKind(query().get('kind')) || okKind(sessionStorage.getItem('taxKind')) || 'sales';
  let onlyPending = sessionStorage.getItem('taxPending') !== 'no';

  root.innerHTML = `
    ${pageHead('세금계산서 할 일', `<a class="btn primary" id="addBtn" href="#/tax/new?kind=${esc(kind)}">+ 추가</a>`)}
    <p class="muted small">실제 발행은 홈택스에서 해요. 여기서는 할 일을 적어 두고, "복사"로 정보를 한 번에 옮겨 적으세요.</p>
    <div class="tabs2" data-seg="kind">
      <button type="button" data-value="sales">${TAX_KIND.sales}<span class="cnt" data-cnt="sales"></span></button>
      <button type="button" data-value="purchase">${TAX_KIND.purchase}<span class="cnt" data-cnt="purchase"></span></button>
    </div>
    <label class="check-inline"><input type="checkbox" id="pendingOnly" ${onlyPending ? 'checked' : ''} /> 대기 중인 것만 보기</label>
    <ul class="list" id="taxList"></ul>`;

  const draw = () => {
    for (const b of $$('[data-seg=kind] button', root)) b.classList.toggle('on', b.dataset.value === kind);
    for (const k of ['sales', 'purchase']) {
      const n = all.filter((t) => t.kind === k && t.status === 'pending').length;
      $(`[data-cnt=${k}]`, root).textContent = n ? n : '';
    }
    $('#addBtn', root).href = `#/tax/new?kind=${kind}`;
    const rows = all
      .filter((t) => t.kind === kind && (!onlyPending || t.status === 'pending'))
      .sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || (b.date || '').localeCompare(a.date || ''));
    $('#taxList', root).innerHTML = rows.length
      ? rows
          .map(
            (t) => `<li class="tax-card ${esc(t.status)}" data-id="${esc(t.id)}">
          <div class="tax-top">
            <a href="#/tax/${esc(t.id)}" class="tax-name"><b>${esc(t.client?.name || t.client?.ceo || '이름 없음')}</b>
              <span class="muted">${esc(koreanDate(t.date))} · ${esc(t.item || '')}</span></a>
            <span class="pill st-${esc(t.status)}">${TAX_STATUS[t.status]}</span>
          </div>
          <div class="tax-money">
            <span>공급가액 <b>${won(t.supply)}</b></span><span>세액 <b>${won(t.vat)}</b></span><span>합계 <b>${won(toNum(t.supply) + toNum(t.vat))}</b></span>
          </div>
          ${t.client?.bizNo ? '' : '<p class="notice bad small">사업자번호가 없어요. 거래처 정보를 채워 주세요.</p>'}
          <div class="btn-row">
            <button type="button" class="btn" data-act="copy">📋 복사</button>
            ${
              t.status === 'pending'
                ? `<button type="button" class="btn primary" data-act="done">${t.kind === 'purchase' ? '받았어요' : '발행했어요'}</button>`
                : `<button type="button" class="btn ghost" data-act="undo">대기로 되돌리기</button>`
            }
          </div>
        </li>`,
          )
          .join('')
      : `<li>${empty(onlyPending ? '대기 중인 할 일이 없어요. 👍' : '아직 없어요.', `<a class="btn" href="#/tax/new?kind=${esc(kind)}">+ 추가</a>`)}</li>`;
  };

  $('[data-seg=kind]', root).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    kind = b.dataset.value;
    sessionStorage.setItem('taxKind', kind);
    draw();
  });
  $('#pendingOnly', root).addEventListener('change', (e) => {
    onlyPending = e.target.checked;
    sessionStorage.setItem('taxPending', onlyPending ? 'yes' : 'no');
    draw();
  });
  $('#taxList', root).addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const t = all.find((x) => x.id === btn.closest('[data-id]').dataset.id);
    if (btn.dataset.act === 'copy') {
      (await copyText(taxCopyText(t))) ? toast('복사했어요. 홈택스 화면에 붙여넣어 보세요.') : toast('복사하지 못했어요.', 'err');
      return;
    }
    t.status = btn.dataset.act === 'undo' ? 'pending' : t.kind === 'purchase' ? 'received' : 'issued';
    Object.assign(t, await repo.tax.save(t));
    toast(btn.dataset.act === 'undo' ? '대기로 돌렸어요.' : '완료로 바꿨어요.');
    refreshBadge();
    draw();
  });
  draw();
}

export async function renderForm(root, [id], { repo, go, query }) {
  const isNew = id === 'new';
  const clients = (await repo.clients.list()).sort((a, b) => clientTitle(a).localeCompare(clientTitle(b), 'ko'));
  const t = isNew
    ? { kind: query().get('kind') === 'purchase' ? 'purchase' : 'sales', date: today(), status: 'pending', client: {}, supply: 0, vat: 0, item: '' }
    : await repo.tax.get(id);
  if (!t) return go('#/tax');
  const c = t.client || {};
  let kind = t.kind;
  let status = t.status;
  let vatTouched = !isNew && toNum(t.vat) !== Math.floor(toNum(t.supply) / 10);

  root.innerHTML = `
    ${pageHead(isNew ? '세금계산서 할 일 추가' : '세금계산서 할 일', '', '#/tax')}
    <form class="card form" id="taxForm" autocomplete="off">
      <div class="field"><span class="label">종류</span>${segmented('kind', TAX_KIND, kind)}</div>
      <label class="field"><span class="label">거래처에서 불러오기</span>
        <select id="pickClient"><option value="">— 거래처 고르기 —</option>
          ${clients.map((x) => `<option value="${esc(x.id)}" ${x.id === t.clientId ? 'selected' : ''}>${esc(clientTitle(x))}</option>`).join('')}
        </select></label>
      ${field('상호', 'name', c.name)}
      ${field('대표자', 'ceo', c.ceo)}
      ${field('사업자등록번호', 'bizNo', c.bizNo, { inputmode: 'numeric', placeholder: '000-00-00000', hint: ' ' })}
      ${field('주소', 'address', c.address)}
      <div class="grid2">${field('업태', 'bizType', c.bizType)}${field('종목', 'bizItem', c.bizItem)}</div>
      ${field('이메일', 'email', c.email, { type: 'email', inputmode: 'email' })}
      <hr />
      <div class="grid2">
        ${field('작성일', 'date', t.date, { type: 'date' })}
        ${field('품목', 'item', t.item, { placeholder: '예) 알루미늄 샤시' })}
      </div>
      <div class="grid2">
        ${field('공급가액 (원)', 'supply', won(t.supply), { inputmode: 'numeric' })}
        ${field('세액 (원)', 'vat', won(t.vat), { inputmode: 'numeric', hint: '공급가액의 10%가 저절로 들어가요.' })}
      </div>
      <p class="sum-line">합계 <b id="sumOut">${won(toNum(t.supply) + toNum(t.vat))}원</b></p>
      <div class="field"><span class="label">상태</span><div id="statusBox"></div></div>
      ${field('메모', 'memo', t.memo, { type: 'textarea' })}
      ${t.quoteId ? `<p><a href="#/quotes/${esc(t.quoteId)}">연결된 견적 보기 ›</a></p>` : ''}
      <div class="btn-row sticky-actions">
        ${isNew ? '' : '<button type="button" class="btn danger ghost" id="delBtn">삭제</button>'}
        <button type="button" class="btn" id="copyBtn">📋 복사</button>
        <button type="submit" class="btn primary big">저장</button>
      </div>
    </form>`;

  const form = $('#taxForm', root);
  const drawStatus = () => {
    const opts = Object.fromEntries(statusOptions(kind).map((k) => [k, TAX_STATUS[k]]));
    if (!opts[status]) status = 'pending';
    $('#statusBox', form).innerHTML = segmented('status', opts, status);
  };
  drawStatus();

  const checkBiz = () => {
    const el = form.elements.bizNo;
    el.value = formatBizNo(el.value);
    const hint = $('[data-hint=bizNo]', form);
    const ok = isValidBizNo(el.value);
    hint.textContent = !el.value ? '' : ok ? '✔ 올바른 번호예요.' : el.value.length < 12 ? '' : '✖ 번호가 맞지 않아요.';
    hint.className = 'hint ' + (ok ? 'ok' : el.value.length >= 12 ? 'bad' : '');
  };
  form.elements.bizNo.addEventListener('input', checkBiz);
  checkBiz();

  const sum = () => ($('#sumOut', form).textContent = won(toNum(form.elements.supply.value) + toNum(form.elements.vat.value)) + '원');
  form.elements.supply.addEventListener('input', () => {
    if (!vatTouched) form.elements.vat.value = won(Math.floor(toNum(form.elements.supply.value) / 10));
    sum();
  });
  form.elements.vat.addEventListener('input', () => ((vatTouched = true), sum()));
  for (const n of ['supply', 'vat']) form.elements[n].addEventListener('blur', (e) => (e.target.value = won(e.target.value)));

  let clientId = t.clientId || '';
  $('#pickClient', form).addEventListener('change', (e) => {
    const x = clients.find((cl) => cl.id === e.target.value);
    clientId = x?.id || '';
    if (!x) return;
    const snap = clientSnapshot(x);
    for (const k of ['name', 'ceo', 'bizNo', 'address', 'bizType', 'bizItem', 'email']) form.elements[k].value = snap[k] || '';
    checkBiz();
  });

  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-seg] button');
    if (!b) return;
    const seg = b.closest('[data-seg]');
    for (const x of $$('button', seg)) x.classList.toggle('on', x === b);
    if (seg.dataset.seg === 'kind') {
      kind = b.dataset.value;
      drawStatus();
    } else status = b.dataset.value;
  });

  const collect = () => {
    const d = formData(form);
    return {
      ...t,
      kind,
      status,
      clientId,
      client: { ...c, name: d.name, ceo: d.ceo, bizNo: d.bizNo, address: d.address, bizType: d.bizType, bizItem: d.bizItem, email: d.email },
      date: d.date,
      item: d.item,
      supply: toNum(d.supply),
      vat: toNum(d.vat),
      memo: d.memo,
    };
  };

  $('#copyBtn', form).addEventListener('click', async () =>
    (await copyText(taxCopyText(collect()))) ? toast('복사했어요.') : toast('복사하지 못했어요.', 'err'),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = collect();
    if (!data.client.name && !data.client.ceo) return toast('상호를 넣어 주세요.', 'err');
    await repo.tax.save(data);
    sessionStorage.setItem('taxKind', data.kind);
    toast('저장했어요.');
    go('#/tax');
  });
  $('#delBtn', form)?.addEventListener('click', async () => {
    if (!confirm('이 할 일을 지울까요?')) return;
    await repo.tax.remove(t.id);
    go('#/tax');
  });
}
