// 앱 시작점: 저장소를 고르고, 주소(#/...)에 맞는 화면을 그린다.
import { IndexedDbAdapter, MemoryAdapter } from './store/adapters.js';
import { createRepo } from './store/repo.js';
import { $$, esc, toast } from './ui.js';
import * as home from './views/home.js';
import * as clients from './views/clients.js';
import * as quotes from './views/quotes.js';
import * as print from './views/print.js';
import * as tax from './views/tax.js';
import * as settings from './views/settings.js';

// ▼ 클라우드 동기화로 바꿀 때는 이 한 줄만 바꾸면 된다 (adapters.js 참고)
const adapter = 'indexedDB' in window ? new IndexedDbAdapter() : new MemoryAdapter();
const repo = createRepo(adapter);

const routes = [
  [/^\/?$/, 'home', home.render],
  [/^\/clients$/, 'clients', clients.renderList],
  [/^\/clients\/(new|[\w-]+)$/, 'clients', clients.renderForm],
  [/^\/quotes$/, 'quotes', quotes.renderList],
  [/^\/quotes\/(new|[\w-]+)$/, 'quotes', quotes.renderEditor],
  [/^\/quotes\/([\w-]+)\/print$/, 'quotes', print.render],
  [/^\/tax$/, 'tax', tax.renderList],
  [/^\/tax\/(new|[\w-]+)$/, 'tax', tax.renderForm],
  [/^\/settings$/, 'settings', settings.render],
];

const ctx = {
  repo,
  go: (hash) => (location.hash = hash),
  query: () => new URLSearchParams(location.hash.split('?')[1] || ''),
  refreshBadge,
};

async function refreshBadge() {
  const items = await repo.tax.list();
  const n = items.filter((t) => t.status === 'pending').length;
  for (const b of $$('[data-badge]')) {
    b.hidden = n === 0;
    b.textContent = n;
  }
}

let leaving = null; // 화면을 떠날 때 할 일 (예: 견적 자동 저장)
ctx.onLeave = (fn) => (leaving = fn);

async function route() {
  if (leaving) {
    const fn = leaving;
    leaving = null;
    try { await fn(); } catch (e) { console.error(e); }
  }
  const path = (location.hash.replace(/^#/, '') || '/').split('?')[0];
  const view = document.getElementById('view');
  for (const [re, tab, render] of routes) {
    const m = path.match(re);
    if (!m) continue;
    for (const a of $$('[data-tab]')) a.classList.toggle('active', a.dataset.tab === tab);
    document.body.dataset.page = tab + (path.endsWith('/print') ? '-print' : '');
    try {
      await render(view, m.slice(1), ctx);
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="empty"><p>화면을 여는 중에 문제가 생겼어요.</p><p class="muted">${esc(e.message || e)}</p></div>`;
    }
    window.scrollTo(0, 0);
    refreshBadge();
    return;
  }
  location.hash = '#/';
}

window.addEventListener('hashchange', route);
route();

// 오프라인에서도 열리도록 서비스 워커 등록
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('서비스 워커 등록 실패', e));
}

// 저장 공간이 지워지지 않게 브라우저에 요청 (지원하는 경우)
navigator.storage?.persist?.().catch(() => {});

window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  toast('저장 중 문제가 생겼어요. 다시 해 주세요.', 'err');
});
