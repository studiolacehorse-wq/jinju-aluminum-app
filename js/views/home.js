import { esc } from '../ui.js';
import { won, koreanDate } from '../lib/format.js';
import { monthSummary } from '../lib/tax.js';
import { calcTotals, QUOTE_STATUS } from '../lib/quote.js';

export async function render(root, _params, { repo }) {
  const [quotes, taxItems, settings] = await Promise.all([repo.quotes.list(), repo.tax.list(), repo.getSettings()]);
  const now = new Date();
  const s = monthSummary(quotes, taxItems, now);
  const recent = [...quotes].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 5);

  root.innerHTML = `
  <section class="home">
    <p class="hello">${esc(settings.company.ceo)} 대표님, 안녕하세요.</p>

    <div class="big-actions">
      <a class="big-btn primary" href="#/quotes/new"><span class="bi">✎</span><span>견적 쓰기</span></a>
      <a class="big-btn" href="#/clients"><span class="bi">☰</span><span>거래처</span></a>
      <a class="big-btn" href="#/tax"><span class="bi">₩</span><span>세금계산서</span>${
        s.pendingTotal ? `<span class="big-badge">${s.pendingTotal}</span>` : ''
      }</a>
    </div>

    <h2 class="sec-title">${now.getMonth() + 1}월 요약</h2>
    <div class="stats">
      <a class="stat" href="#/quotes">
        <span class="stat-label">이번 달 견적</span>
        <span class="stat-num">${won(s.quoteTotal)}<small>원</small></span>
        <span class="stat-sub">${s.quoteCount}건</span>
      </a>
      <a class="stat ok" href="#/quotes?status=contract">
        <span class="stat-label">이번 달 계약</span>
        <span class="stat-num">${won(s.contractTotal)}<small>원</small></span>
        <span class="stat-sub">${s.contractCount}건</span>
      </a>
      <a class="stat ${s.pendingTotal ? 'warn' : ''}" href="#/tax">
        <span class="stat-label">대기 중 세금계산서</span>
        <span class="stat-num">${s.pendingTotal}<small>건</small></span>
        <span class="stat-sub">끊어줄 것 ${s.pendingSales} · 받을 것 ${s.pendingPurchase}</span>
      </a>
    </div>

    ${
      recent.length
        ? `<h2 class="sec-title">최근 견적</h2>
      <ul class="list">${recent
        .map(
          (q) => `<li><a class="row" href="#/quotes/${esc(q.id)}">
            <span class="row-main"><b>${esc(q.customerName || '이름 없음')}</b><span class="muted">${esc(koreanDate(q.date))}${q.site ? ' · ' + esc(q.site) : ''}</span></span>
            <span class="row-side"><b>${won(calcTotals(q.lines, q.vatMode).total)}원</b><span class="pill st-${esc(q.status)}">${QUOTE_STATUS[q.status] || ''}</span></span>
          </a></li>`,
        )
        .join('')}</ul>`
        : ''
    }
  </section>`;
}
