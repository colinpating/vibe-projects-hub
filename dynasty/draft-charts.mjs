// Exact readouts stay available without hover. Native selectors cover keyboard and touch.
import { present } from './class-data.mjs';
export const fmt = (x, n = 1) => (present(x) ? x.toFixed(n) : '—');
export const amount = (x, u) => (u === 'value' ? price(x) : fmt(x, u === 'points' ? 2 : 1));
export function columns(id, rows, selected, label, unit, field = 'v') {
  const maximum = Math.max(1, ...rows.flatMap((r) => [r[field], r.ref]).filter(present));
  const minimum = Math.min(0, ...rows.flatMap((r) => [r[field], r.ref]).filter(present));
  const pct = (v) => ((v - minimum) / (maximum - minimum)) * 96;
  const zero = pct(0);
  const tight = rows.length > 12;
  const tag = tight ? 'span' : 'button';
  const chart =
    `<div class="pillar${tight ? ' dense' : ''}" role="group" aria-label="${esc(label)}">` +
    rows
      .map((r, i) => {
        const value = r[field],
          marker = r.ref;
        return `<${tag} ${tight ? `aria-hidden="true" class="bar ${i === selected ? 'marked' : ''}"` : `data-plot="${id}" data-index="${i}" aria-pressed="${i === selected}"`} ${tight ? 'title' : 'aria-label'}="${esc(r.name)}, ${amount(value, unit)}${present(marker) ? ', median ' + amount(marker, unit) : ''}">
    <span class="stick">${zero > 0 ? `<em style="bottom:${zero}%"></em>` : ''}${present(value) ? `<i style="bottom:${Math.min(zero, pct(value))}%;height:${Math.abs(pct(value) - zero)}%"></i>` : '—'}${present(marker) ? `<b style="bottom:${pct(marker)}%"></b>` : ''}</span>
    ${tight ? String(r.name).slice(-2) : esc(r.name)}</${tag}>`;
      })
      .join('') +
    '</div>';
  if (!tight) return chart;
  return (
    `<div data-span="${id}">${chart}</div>` +
    (id === 'historyYear'
      ? ''
      : `<div class="roomTools"><label>Read year ${select(
          id,
          'Read year',
          rows.map((r) => [r.name, r.name]),
          rows[selected].name,
        )}</label></div>`)
  );
}
function trace(rows, lines, chosen, rounds = false, small = false) {
  const w = small ? 265 : 350,
    h = small ? 116 : 165,
    left = 35,
    right = w - 14,
    base = h - 21;
  const values = rows.flatMap((r) => lines.map((l) => r[l[0]])).filter(present);
  if (!values.length) return hint('No observations.');
  const max = Math.max(1, ...values),
    min = Math.min(0, ...values);
  const x = (i) =>
    left +
    (small
      ? (rows[i].label - rows[0].label) / Math.max(1, rows.at(-1).label - rows[0].label)
      : i / Math.max(1, rows.length - 1)) *
      (right - left);
  const y = (v) => base - ((v - min) * (base - 12)) / (max - min);
  let svg = `<svg class="trend" viewBox="0 0 ${w} ${h}" aria-hidden="true">`;
  for (const v of [max, (max + min) / 2, min]) {
    svg += `<path d="M${left} ${y(v)}H${right}" stroke="var(--line)"/><text x="${left - 4}" y="${y(v) + 4}" text-anchor="end">${fmt(v, max < 10 ? 1 : 0)}</text>`;
  }
  const ticks = rows.length > 12 ? 4 : 2;
  rows.forEach((r, i) => {
    if (rounds && i && i % 12 === 0)
      svg += `<path d="M${x(i - 0.5)} 9V${base}" stroke="var(--sub)" stroke-dasharray="2 4"/>`;
    if (
      small
        ? Number.isInteger(r.label)
        : i === rows.length - 1 || (i % ticks === 0 && i + 1 < rows.length - 1)
    )
      svg += `<text x="${x(i)}" y="${h - 4}" text-anchor="middle">${esc(r.label)}</text>`;
  });
  if (rows[chosen]) svg += `<path d="M${x(chosen)} 8V${base}" stroke="var(--sub)"/>`;
  if (small) {
    const band = rows.map((r, i) => [i, r]).filter(([, r]) => present(r.lo) && present(r.hi));
    if (band.length)
      svg += `<polygon fill="var(--sub)" fill-opacity=".19" points="${band
        .map(([i, r]) => x(i) + ',' + y(r.lo))
        .concat(band.reverse().map(([i, r]) => x(i) + ',' + y(r.hi)))
        .join(' ')}"/>`;
  }
  lines.forEach(([field], j) => {
    if (small && j > 1) return;
    let path = '',
      dots = '',
      start = true;
    rows.forEach((r, i) => {
      const v = r[field];
      if (!present(v)) {
        if (!small) start = true;
        return;
      }
      path += (start ? 'M' : 'L') + x(i) + ' ' + y(v);
      start = false;
      dots += `<circle cx="${x(i)}" cy="${y(v)}" ${small && !j && r.excluded ? 'stroke="currentColor" fill="var(--bg)" stroke-width="1.6"' : ''} r="${chosen === i ? 4 : small || rows.length <= 12 ? 2.4 : 1.6}"/>`;
    });
    const ink = ['currentColor', 'var(--sub)', 'var(--brand)'][j];
    svg += `<g fill="${ink}"><path d="${path}" fill="none" stroke="${ink}" stroke-width="2" stroke-dasharray="${['none', '5 4', '2 3'][j]}"/>${dots}</g>`;
  });
  return svg + '</svg>';
}
export function lines(id, rows, series, idx, caption, describe, rounds = false) {
  if (!rows.length) return hint('No observations.');
  const i = Math.min(rows.length - 1, idx),
    r = rows[i];
  const labels = series
    .map(([, name], j) => ['Solid', 'Dash', 'Dot'][j] + ' ' + name.toLowerCase())
    .join(' / ');
  return (
    `<div class="plotBox"><div class="plotLine" data-axis="${id}" data-length="${rows.length}">${trace(rows, series, i, rounds)}</div>` +
    hint(esc(caption) + '. ' + labels + '.') +
    '<div class="roomTools">' +
    select(
      id,
      caption,
      rows.map((r, j) => [j, r.name || r.label]),
      i,
    ) +
    describe(r) +
    '</div>' +
    hint(series.map(([key, name]) => name + ' ' + fmt(r[key], 2)).join(' / ')) +
    '</div>'
  );
}
export function ageTrace(series, band, metric) {
  const ages = new Map();
  const off = metric * 4 + 2;
  for (const t of band) {
    ages.set(t[0], { label: t[0], median: t[off + 1], lo: t[off], hi: t[off + 2] });
  }
  for (const t of series) {
    const age = t[0];
    const r = ages.get(age) || { label: age };
    r.point = t[metric + 1];
    r.excluded = !t.at(-1);
    ages.set(age, r);
  }
  const rows = [...ages.values()].sort((a, b) => a.label - b.label);
  return trace(rows, [['point'], ['median'], ['lo'], ['hi']], -1, false, true);
}
