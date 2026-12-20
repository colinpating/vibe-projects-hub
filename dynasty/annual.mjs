// Published annual contributions already include the career adjustment.
// Undo only the time discount, never add another tail or sum this display.
const dollars = (v) => (v < 0 ? '−' : '') + usd(Math.abs(v));
const exact = (v) => (v < 0 ? '−' : '') + cash(Math.abs(v));
export function annual(p, past, basis, discounted = false) {
  const first = yrs[0],
    years = Object.keys(past || {}).map(Number);
  const start = years.length ? Math.min(...years, Math.max(2015, basis.entry || first)) : first;
  const series = [];
  for (let y = start; y < first; y++) {
    series.push({ y, v: past[y] ?? null, replay: true });
  }
  for (const [i, t] of (p.t || []).entries()) {
    series.push({ y: yrs[i], v: t * 37 * (discounted ? 1 : 1.08 ** i) });
  }
  if (!series.length) return '';
  const w = chartWidth(),
    left = 46,
    right = w - 5,
    bottom = 157;
  const step = (right - left) / (series.length + Number(years.length > 0));
  const x = (i) => left + (i + 0.5 + (years.length && !series[i].replay ? 1 : 0)) * step;
  const values = series.map((d) => d.v ?? 0);
  const y = d3.scaleLinear([Math.min(0, ...values), Math.max(1, ...values)], [bottom, 34]).nice(4);
  const zero = y(0),
    size = Math.min(30, step * 0.69);
  let draw = axis(y, left, right, y.ticks(4), dollars) + ln(left, zero, right, zero, 'axisline');
  if (years.length) {
    const now = left + (first - start + 0.5) * step;
    draw +=
      ln(now, 21, now, bottom, 'muteline', 'stroke-dasharray="3 3"') + txt(now, 14, 'Now', 'middle', 'exact');
  }
  const marks = series.map(({ y: year, v, replay }, i) => {
    const cx = x(i),
      cy = y(v ?? 0);
    if (v != null) {
      draw += box(
        cx - size / 2,
        Math.min(zero, cy),
        size,
        Math.max(1, Math.abs(zero - cy)),
        replay ? 'var(--sub)' : colors(p.p),
      );
      if (step >= 32 && (v >= 0 || step > 40)) draw += txt(cx, cy - 6, dollars(v), 'middle', 'exact halo');
    } else draw += txt(cx, zero - 7, '—');
    if (step >= 23 || year % 2 === 1) draw += txt(cx, bottom + 18, step < 39 ? '’' + (year % 100) : year);
    return {
      x: cx,
      y: cy,
      info: [year + ' ' + (replay ? 'replay' : 'forecast'), v == null ? 'No replay' : exact(v)],
    };
  });
  const buttons = p.t
    ? `<button class="text" data-discount aria-pressed="${discounted}">Discount forecast</button>`
    : '';
  const detail = table(
    ['Season', 'Basis', 'Value'],
    series.map((d) => row([d.y, d.replay ? 'Replay' : 'Forecast', d.v == null ? '—' : exact(d.v)])),
  );
  return (
    frame(
      'career',
      'Value by season',
      buttons,
      years.length ? 'Gray replay / Color forecast' : p.t ? 'Forecast only' : 'Replay only',
      discounted ? '8% discount' : 'Undiscounted',
      w,
      bottom + 26,
      draw,
      marks,
      'Extra prize dollars per season. ' +
        (years.length
          ? 'Gray bars replay NFL results from 2015–25. Dashes mean no replay, including 2026. '
          : basis.r
            ? ''
            : 'No replay available. ') +
        (p.t
          ? (discounted ? 'Forecasts discount 8% a year to 2027. ' : '') +
            'Forecasts include the career adjustment.'
          : ''),
    ) +
    '<details class="annual-data"><summary>Season amounts</summary>' +
    detail +
    '</details>'
  );
}

export function mountAnnual(p, past, basis) {
  const host = sheet.querySelector('.annual');
  if (!host) return;
  function paint(discounted) {
    host.innerHTML = annual(p, past, basis, discounted);
    const button = host.querySelector('[data-discount]');
    if (button)
      button.onclick = () => {
        paint(!discounted);
        host.querySelector('[data-discount]').focus({ preventScroll: true });
      };
  }
  paint(false);
}
