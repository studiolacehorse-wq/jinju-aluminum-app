// 화면 공용 도우미
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

let toastTimer;
export function toast(msg, kind = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), 2600);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function download(filename, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

/** 라벨이 붙은 입력칸 */
export function field(label, name, value = '', opts = {}) {
  const { type = 'text', placeholder = '', inputmode = '', hint = '', cls = '', attrs = '' } = opts;
  const im = inputmode ? ` inputmode="${inputmode}"` : '';
  const input =
    type === 'textarea'
      ? `<textarea name="${name}" placeholder="${esc(placeholder)}" ${attrs}>${esc(value)}</textarea>`
      : `<input type="${type}" name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}"${im} ${attrs} />`;
  return `<label class="field ${cls}"><span class="label">${label}</span>${input}${hint ? `<span class="hint" data-hint="${name}">${hint}</span>` : ''}</label>`;
}

/** 큰 버튼 여러 개 중 하나 고르기 */
export function segmented(name, options, current) {
  return `<div class="seg" role="radiogroup" data-seg="${name}">${Object.entries(options)
    .map(
      ([v, label]) =>
        `<button type="button" role="radio" aria-checked="${v === current}" class="${v === current ? 'on' : ''}" data-value="${esc(v)}">${esc(label)}</button>`,
    )
    .join('')}</div>`;
}

export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else o[el.name] = el.value.trim();
  }
  return o;
}

export function pageHead(title, right = '', back = '') {
  return `<div class="page-head">${back ? `<a class="back" href="${esc(back)}" aria-label="뒤로">‹</a>` : ''}<h1>${title}</h1><div class="page-head-right">${right}</div></div>`;
}

/** 주소에서 받은 '돌아갈 곳'은 앱 안 경로(#/...)만 허용 */
export function safeRoute(v, fallback) {
  return typeof v === 'string' && /^#\/[\w\/-]*$/.test(v) ? v : fallback;
}

export function empty(msg, action = '') {
  return `<div class="empty"><p>${msg}</p>${action}</div>`;
}
