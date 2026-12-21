import { esc, $, $$, field, segmented, formData, pageHead, empty, toast, safeRoute } from '../ui.js';
import { formatBizNo, formatPhone, isValidBizNo, onlyDigits } from '../lib/format.js';
import { parseBizText } from '../lib/parse-biz-text.js';

export const KIND = { business: '사업자', personal: '개인' };

const matches = (c, q) => {
  if (!q) return true;
  const hay = [c.name, c.ceo, c.phone, c.bizNo, c.address, c.memo].join(' ').toLowerCase();
  const qd = onlyDigits(q);
  return hay.includes(q.toLowerCase()) || (qd.length >= 3 && onlyDigits([c.phone, c.bizNo].join(' ')).includes(qd));
};

export const clientTitle = (c) => c?.name || c?.ceo || '이름 없음';

export async function renderList(root, _p, { repo }) {
  const all = (await repo.clients.list()).sort((a, b) => clientTitle(a).localeCompare(clientTitle(b), 'ko'));
  root.innerHTML = `
    ${pageHead('거래처', `<a class="btn primary" href="#/clients/new">+ 추가</a>`)}
    <div class="search"><input type="search" placeholder="이름, 전화, 사업자번호로 찾기" aria-label="거래처 찾기" /></div>
    <ul class="list" id="clientList"></ul>`;
  const list = $('#clientList', root);
  const draw = (q = '') => {
    const rows = all.filter((c) => matches(c, q));
    list.innerHTML = rows.length
      ? rows
          .map(
            (c) => `<li><a class="row" href="#/clients/${esc(c.id)}">
          <span class="row-main"><b>${esc(clientTitle(c))}</b>
            <span class="muted">${esc([c.name && c.ceo ? c.ceo : '', c.bizNo, c.phone].filter(Boolean).join(' · '))}</span></span>
          <span class="row-side"><span class="pill">${KIND[c.kind] || '사업자'}</span></span>
        </a></li>`,
          )
          .join('')
      : `<li>${empty(all.length ? '찾는 거래처가 없어요.' : '아직 거래처가 없어요.<br>문자로 받은 사업자 정보를 붙여넣어 쉽게 추가할 수 있어요.', '<a class="btn primary" href="#/clients/new">+ 거래처 추가</a>')}</li>`;
  };
  $('input[type=search]', root).addEventListener('input', (e) => draw(e.target.value.trim()));
  draw();
}

export async function renderForm(root, [id], { repo, go, query }) {
  const isNew = id === 'new';
  const c = isNew ? { kind: 'business' } : await repo.clients.get(id);
  if (!c) return go('#/clients');
  const back = safeRoute(query().get('back'), '#/clients');

  root.innerHTML = `
    ${pageHead(isNew ? '거래처 추가' : '거래처 고치기', '', back)}

    <details class="paste card" ${isNew ? 'open' : ''}>
      <summary>📋 문자 붙여넣기로 자동 채우기</summary>
      <p class="muted">고객이 문자로 보낸 사업자 정보를 길게 눌러 복사한 뒤, 아래 칸에 붙여넣고 버튼을 누르세요.</p>
      <textarea id="pasteBox" rows="5" placeholder="예) 상호: 진주건설&#10;대표: 김철수&#10;사업자번호: 123-45-67890&#10;메일: abc@naver.com"></textarea>
      <div class="btn-row">
        <button type="button" class="btn" id="pasteFromClip">붙여넣기</button>
        <button type="button" class="btn primary" id="parseBtn">자동으로 채우기</button>
      </div>
      <div id="parseResult"></div>
    </details>

    <form id="clientForm" class="card form" autocomplete="off">
      <div class="field"><span class="label">구분</span>${segmented('kind', KIND, c.kind || 'business')}</div>
      ${field('상호 (가게·회사 이름)', 'name', c.name)}
      ${field('대표자 (개인은 이름)', 'ceo', c.ceo)}
      ${field('사업자등록번호', 'bizNo', c.bizNo, { inputmode: 'numeric', placeholder: '000-00-00000', hint: ' ' })}
      ${field('전화', 'phone', c.phone, { type: 'tel', inputmode: 'tel', placeholder: '010-0000-0000' })}
      ${field('세금계산서 받을 이메일', 'email', c.email, { type: 'email', inputmode: 'email' })}
      ${field('주소', 'address', c.address)}
      <div class="grid2">
        ${field('업태', 'bizType', c.bizType, { placeholder: '예) 건설업' })}
        ${field('종목', 'bizItem', c.bizItem, { placeholder: '예) 실내건축' })}
      </div>
      ${field('메모', 'memo', c.memo, { type: 'textarea' })}
      <div class="btn-row sticky-actions">
        ${isNew ? '' : '<button type="button" class="btn danger ghost" id="delBtn">삭제</button>'}
        <button type="submit" class="btn primary big">저장</button>
      </div>
      ${
        isNew
          ? ''
          : `<div class="btn-row"><a class="btn" href="#/quotes/new?client=${esc(c.id)}">이 거래처로 견적 쓰기</a>${
              c.phone ? `<a class="btn" href="tel:${esc(onlyDigits(c.phone))}">📞 전화 걸기</a>` : ''
            }</div>`
      }
    </form>`;

  const form = $('#clientForm', root);
  let kind = c.kind || 'business';
  const bizInput = form.elements.bizNo;
  const phoneInput = form.elements.phone;

  const checkBizNo = () => {
    const hint = $('[data-hint=bizNo]', form);
    const d = onlyDigits(bizInput.value);
    hint.className = 'hint';
    if (!d) hint.textContent = kind === 'business' ? '숫자 10자리를 넣으면 하이픈이 저절로 들어가요.' : '';
    else if (d.length < 10) hint.textContent = `${10 - d.length}자리 더 넣어 주세요.`;
    else if (isValidBizNo(d)) {
      hint.textContent = '✔ 올바른 번호예요.';
      hint.className = 'hint ok';
    } else {
      hint.textContent = '✖ 번호가 맞지 않아요. 다시 확인해 주세요.';
      hint.className = 'hint bad';
    }
  };
  bizInput.addEventListener('input', () => {
    bizInput.value = formatBizNo(bizInput.value);
    checkBizNo();
  });
  phoneInput.addEventListener('blur', () => (phoneInput.value = formatPhone(phoneInput.value) || phoneInput.value));
  checkBizNo();

  const setKind = (k) => {
    kind = k;
    for (const b of $$('[data-seg=kind] button', form)) {
      b.classList.toggle('on', b.dataset.value === k);
      b.setAttribute('aria-checked', b.dataset.value === k);
    }
    checkBizNo();
  };
  $('[data-seg=kind]', form).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) setKind(b.dataset.value);
  });

  // 문자 붙여넣기
  $('#pasteFromClip', root).addEventListener('click', async () => {
    try {
      $('#pasteBox', root).value = await navigator.clipboard.readText();
    } catch {
      toast('칸을 길게 눌러 "붙여넣기"를 해 주세요.');
      $('#pasteBox', root).focus();
    }
  });
  $('#parseBtn', root).addEventListener('click', () => {
    const { fields, found, warnings } = parseBizText($('#pasteBox', root).value);
    const box = $('#parseResult', root);
    if (!found.length) {
      box.innerHTML = `<p class="notice bad">알아볼 수 있는 정보가 없어요. 직접 입력해 주세요.</p>`;
      return;
    }
    for (const el of $$('.filled', form)) el.classList.remove('filled');
    for (const k of found) {
      const el = form.elements[k];
      if (!el) continue;
      el.value = fields[k];
      el.closest('.field').classList.add('filled');
    }
    setKind(fields.kind);
    box.innerHTML = `<p class="notice ok">${found.length}칸을 채웠어요. <b>노란 칸</b>이 맞는지 확인하고 저장을 누르세요.</p>${warnings
      .map((w) => `<p class="notice bad">${esc(w)}</p>`)
      .join('')}`;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = { ...c, ...formData(form), kind };
    if (!data.name && !data.ceo) return toast('상호나 이름 중 하나는 넣어 주세요.', 'err');
    if (data.bizNo && !isValidBizNo(data.bizNo) && !confirm('사업자등록번호가 맞지 않아 보여요. 그래도 저장할까요?')) return;
    const saved = await repo.clients.save(data);
    toast('저장했어요.');
    const ret = safeRoute(query().get('back'), '');
    go(ret ? `${ret}${ret.includes('?') ? '&' : '?'}client=${esc(saved.id)}` : '#/clients');
  });

  $('#delBtn', root)?.addEventListener('click', async () => {
    if (!confirm(`"${clientTitle(c)}" 거래처를 지울까요?`)) return;
    await repo.clients.remove(c.id);
    toast('지웠어요.');
    go('#/clients');
  });
}
