// 가로·세로·분할 메모로 창 그림(SVG)을 그리는 순수 함수
import { toNum, won } from './format.js';

const FIXED = /^(fix|f|고정|픽스|고정창)$/i;
const PROJECT = /^(프로젝트창?|pj|p|project|열림|개폐)$/i;
const SLIDE = /^(미서기|슬라이딩|slide|sl|이중창|미닫이)$/i;
const CASEMENT = /^(여닫이|케이스먼트|casement|tt|턴앤틸트|틸트)$/i;

function typeOf(word) {
  const w = word.replace(/창$/, '').trim();
  if (FIXED.test(w) || FIXED.test(word)) return 'fixed';
  if (PROJECT.test(w) || PROJECT.test(word)) return 'project';
  if (SLIDE.test(w)) return 'slide';
  if (CASEMENT.test(w)) return 'casement';
  return 'fixed';
}

export const TYPE_LABEL = { fixed: '고정', project: '프로젝트', slide: '미서기', casement: '여닫이' };

/**
 * 분할 메모("Fix1300/프로젝트600/Fix900")나 창 형태("고정+프로젝트+고정")를
 * 위에서 아래로 쌓인 칸 목록으로. 크기를 안 쓴 칸은 남은 높이를 나눠 갖는다.
 * @returns {Array<{type:string, size:number}>}
 */
export function parseDivision(division, shapeLabel, height) {
  const H = toNum(height);
  const src = String(division || '').trim() || String(shapeLabel || '').trim();
  if (!src) return [{ type: 'fixed', size: H }];
  const parts = src
    .split(/\s*[/+,·|]\s*|\s+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = /^(.*?)[\s:]*(\d{2,5})(?:mm)?$/.exec(p);
      return m ? { type: typeOf(m[1] || '고정'), size: Number(m[2]) } : { type: typeOf(p), size: 0 };
    });
  if (!parts.length) return [{ type: 'fixed', size: H }];
  const known = parts.reduce((a, p) => a + p.size, 0);
  const unknown = parts.filter((p) => !p.size).length;
  if (unknown) {
    const each = Math.max(0, (H || known || 1000) - known) / unknown;
    for (const p of parts) if (!p.size) p.size = Math.round(each);
  }
  return parts;
}

const n = (v) => won(v);

/** 창 그림 SVG 문자열 */
export function windowSvg(line, { stroke = '#2b2622', label = '#6f6458', fill = 'none' } = {}) {
  const W = toNum(line.width) || 1000;
  const H = toNum(line.height) || 1000;
  const shape = line.calc?.items?.shape?.label || '';
  const parts = parseDivision(line.division, shape, H);
  const total = parts.reduce((a, p) => a + p.size, 0) || H;

  // 그림 영역: 긴 쪽을 260 정도로 맞춤
  const maxBox = 260;
  const k = maxBox / Math.max(W, H);
  const w = Math.max(60, W * k);
  const h = Math.max(60, H * k);
  const x0 = 46;
  const y0 = 28;
  const vbW = x0 + w + 64;
  const vbH = y0 + h + 22;

  let y = y0;
  const segs = [];
  const labels = [];
  const dims = [];
  parts.forEach((p, i) => {
    const sh = (p.size / total) * h;
    if (i > 0) segs.push(`<line x1="${x0}" y1="${y.toFixed(1)}" x2="${x0 + w}" y2="${y.toFixed(1)}"/>`);
    const cy = y + sh / 2;
    if (p.type === 'project') {
      segs.push(`<path d="M${x0 + 8} ${(y + sh - 4).toFixed(1)} L${x0 + w / 2} ${(y + 4).toFixed(1)} L${x0 + w - 8} ${(y + sh - 4).toFixed(1)}" stroke-width="1.2" stroke-dasharray="4 3"/>`);
    } else if (p.type === 'casement') {
      segs.push(`<path d="M${x0 + 6} ${(y + 4).toFixed(1)} L${x0 + w - 6} ${cy.toFixed(1)} L${x0 + 6} ${(y + sh - 4).toFixed(1)}" stroke-width="1.2" stroke-dasharray="4 3"/>`);
    } else if (p.type === 'slide') {
      segs.push(`<line x1="${x0 + w / 2}" y1="${(y + 4).toFixed(1)}" x2="${x0 + w / 2}" y2="${(y + sh - 4).toFixed(1)}" stroke-width="1"/>`);
      segs.push(`<path d="M${x0 + w * 0.3} ${cy.toFixed(1)} h${w * 0.4} m-6 -4 l6 4 l-6 4" stroke-width="1"/>`);
    }
    if (sh >= 14) labels.push(`<text x="${x0 + w / 2}" y="${(cy + 4).toFixed(1)}">${TYPE_LABEL[p.type]}</text>`);
    if (parts.length > 1) dims.push(`<text x="${x0 + w + 8}" y="${(cy + 4).toFixed(1)}">${n(p.size)}</text>`);
    y += sh;
  });

  const inner = Math.min(6, w / 20);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW.toFixed(0)} ${vbH.toFixed(0)}" class="win-svg" role="img" aria-label="창 그림 ${n(W)} × ${n(H)}">
  <g fill="${fill}" stroke="${stroke}" stroke-width="2">
    <rect x="${x0}" y="${y0}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>
    <rect x="${x0 + inner}" y="${y0 + inner}" width="${(w - inner * 2).toFixed(1)}" height="${(h - inner * 2).toFixed(1)}" stroke-width="0.8"/>
    ${segs.join('\n    ')}
  </g>
  <g font-size="11" fill="${label}" text-anchor="middle" font-family="inherit">
    ${labels.join('')}
    <text x="${x0 + w / 2}" y="${y0 - 10}">${n(W)}</text>
  </g>
  <g font-size="10" fill="${label}" font-family="inherit">${dims.join('')}
    <text x="${x0 - 14}" y="${y0 + h / 2}" text-anchor="middle" transform="rotate(-90 ${x0 - 14} ${y0 + h / 2})">${n(H)}</text>
  </g>
  <g stroke="${label}" stroke-width="0.6">
    <line x1="${x0}" y1="${y0 - 6}" x2="${x0 + w}" y2="${y0 - 6}"/><line x1="${x0 - 8}" y1="${y0}" x2="${x0 - 8}" y2="${y0 + h}"/>
  </g>
</svg>`;
}

/** 열림 방식 설명 (제안서 사양 카드용) */
export function openingText(line) {
  const parts = parseDivision(line.division, line.calc?.items?.shape?.label || '', line.height);
  const types = [...new Set(parts.map((p) => p.type))];
  if (types.includes('project')) return '프로젝트창 · 아래쪽이 밖으로 열림';
  if (types.includes('slide')) return '미서기 · 옆으로 밀어서 열림';
  if (types.includes('casement')) return '여닫이 · 문처럼 열림';
  return '고정창 · 열리지 않음';
}
