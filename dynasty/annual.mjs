// Published annual contributions already include the career adjustment.
// Undo only the time discount, never add another tail or sum this display.
// The 2026 split is display only. It never joins the sealed historical series.
const dollars = (v) => (v < 0 ? '−' : '') + usd(Math.abs(v));
const exact = (v) => (v < 0 ? '−' : '') + cash(Math.abs(v));
export const seasonNote = 'Season $ is what his points were worth to a typical team in this league (undiscounted).';
export function evidence(split) {
  if (!Number.isFinite(split?.swing)) return '';
  return '<details class="fold"><summary>Evidence</summary>' +
    '<p class="take">Your team’s actual prize swing is estimated at <b>' + exact(split.swing) +
    '</b> through Week ' + split.through + '. We replayed your actual starts with the best projected eligible ' +
    'backup instead. We kept the schedule and the same draws for games left. This estimate includes weekly highs. ' +
    'It does not change Season $ or his trade price.</p></details>';
}

export function annual(p, past, basis, discounted = false, split) {
  const first = yrs[0],
    years = Object.keys(past || {}).map(Number);
  if (split) years.push(2026);
  const start = years.length ? Math.min(...years, Math.max(2008, basis.entry || first)) : first;
  const series = [];
  for (let y = start; y < first; y++) {
    if (y === 2026 && split) {
      const { played, projected } = split;
      // Stack like signs. Opposing contributions extend either side of zero.
      const base = played * projected < 0 ? 0 : played;
      series.push({ y, recorded: true, split, v: played + projected, base, end: base + projected });
    } else series.push({ y, v: past?.[y] ?? null, recorded: true });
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
  const x = (i) => left + (i + 0.5 + (years.length && !series[i].recorded ? 1 : 0)) * step;
  const values = series.flatMap((d) => d.split ? [d.split.played, d.end] : [d.v ?? 0]);
  const y = d3.scaleLinear([Math.min(0, ...values), Math.max(1, ...values)], [bottom, 34]).nice(4);
  const zero = y(0),
    size = Math.min(30, step * 0.69);
  let draw = axis(y, left, right, y.ticks(4), dollars) + ln(left, zero, right, zero, 'axisline');
  if (years.length) {
    const now = left + (first - start + 0.5) * step;
    draw +=
      ln(now, 21, now, bottom, 'muteline', 'stroke-dasharray="3 3"') + txt(now, 14, 'Now', 'middle', 'exact');
  }
  const marks = series.map(({ y: year, v, recorded, split: parts, base, end }, i) => {
    const cx = x(i),
      cy = y(v ?? 0);
    if (parts) {
      // Keep the second segment lighter even in dark mode. The diagonal
      // lines distinguish it without relying on shade or a minimum height.
      draw += '<defs><pattern id="career-rest" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(35)">' +
        '<rect width="5" height="5" fill="white"/><rect width="5" height="5" fill="var(--sub)" opacity=".45"/>' +
        '<path d="M0 0V5" stroke="var(--control)" stroke-width="2"/></pattern></defs>';
      const bar = (from, to, fill, attrs) =>
        box(cx - size / 2, Math.min(y(from), y(to)), size, Math.abs(y(from) - y(to)), fill, attrs);
      draw += bar(0, parts.played, 'var(--sub)', 'data-piece="played"');
      draw += bar(base, end, 'url(#career-rest)', 'data-piece="projected"');
      if (parts.projected)
        draw += ln(cx - size / 2, y(end), cx + size / 2, y(end), 'muteline');
      if (!parts.played && !parts.projected)
        draw += ln(cx - size / 2, zero, cx + size / 2, zero, 'ink');
    } else if (v != null) {
      draw += box(
        cx - size / 2,
        Math.min(zero, cy),
        size,
        Math.max(1, Math.abs(zero - cy)),
        recorded ? 'var(--sub)' : colors(p.p),
      );
      if (step >= 32 && (v >= 0 || step > 40)) draw += txt(cx, cy - 6, dollars(v), 'middle', 'exact halo');
    } else draw += txt(cx, zero - 7, '—');
    if (step >= 23 || parts || (year % 2 === 1 && (!split || Math.abs(year - 2026) > 1)))
      draw += txt(cx, bottom + 18, step < 39 ? '’' + (year % 100) : year);
    return {
      x: cx,
      y: cy,
      info: parts
        ? ['2026 total ' + exact(v), 'So far ' + exact(parts.played), 'Projected ' + exact(parts.projected)]
        : [year + ' ' + (recorded ? 'recorded' : 'forecast'), v == null ? 'No data' : exact(v)],
    };
  });
  const buttons = p.t
    ? `<button class="text" data-discount aria-pressed="${discounted}">Discount forecast</button>`
    : '';
  const detail = table(
    ['Season', 'Basis', 'Season $'],
    series.map((d) =>
      d.split
        ? row([d.y, 'So far<br>Projected<br><b>Total</b>',
            exact(d.split.played) + '<br>' + exact(d.split.projected) + '<br><b>' + exact(d.v) + '</b>'])
        : row([d.y, d.recorded ? 'Recorded' : 'Forecast', d.v == null ? '—' : exact(d.v)])),
  );
  const note = split
    ? '<b>2026</b> ' + exact(split.played) + ' so far (solid), ' + exact(split.projected) +
      ' projected (striped).<br>' + shortDate(split.run) +
      (split.through >= 17 ? '. Season complete.' : split.live ? '. Week ' + split.live + ' in progress.' :
        '. Through Week ' + split.through + '.') + '<br>' + seasonNote
    : 'Dashes mean no data.';
  return (
    frame(
      'career',
      'Value by season',
      buttons,
      years.length ? 'Gray recorded / Color forecast' : p.t ? 'Forecast only' : 'Recorded only',
      discounted ? '2027+ discounted' : 'Undiscounted',
      w,
      bottom + 26,
      draw,
      marks,
      (split ? note : seasonNote + (years.length ? ' ' + note : '')) +
        (discounted ? ' Only 2027 onward is discounted at 8% a year.' : ''),
    ) +
    '<details class="annual-data"><summary>Season amounts</summary>' +
    detail +
    (split ? '<p class="take">The projection is the change in Season $ after simulating the games left. ' +
      'A game below the bar can reduce the total. We count the full season once.</p>' : '') +
    (p.t ? '<p class="take">The 2027–31 forecasts include the career adjustment.</p>' : '') +
    '</details>' + evidence(split)
  );
}

export function mountAnnual(p, past, basis, split) {
  const host = sheet.querySelector('.annual');
  if (!host) return;
  function paint(discounted) {
    host.innerHTML = annual(p, past, basis, discounted, split);
    const button = host.querySelector('[data-discount]');
    if (button)
      button.onclick = () => {
        paint(!discounted);
        host.querySelector('[data-discount]').focus({ preventScroll: true });
      };
  }
  paint(false);
}
