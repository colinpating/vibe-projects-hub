// SVG charts for the existing sports data sheet. A chart is one keyboard stop.
// Read the nearest season, rank or position by pointer, tap or arrow key.
const plots = new Map();
const yrs = [2027, 2028, 2029, 2030, 2031];
const colors = (p) => 'var(--' + (p === 'PICK' ? 'pick' : p.toLowerCase()) + ')';
const chartWidth = () => Math.max(274, Math.min(362, innerWidth - 28));
const txt = (x, y, text, anchor = 'middle', cls = '') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}">${esc(text)}</text>`;
const ln = (x1, y1, x2, y2, cls = 'gridline', other = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}" ${other}/>`;
const box = (x, y, width, height, fill, extra = '') =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" ${extra}/>`;
const dot = (x, y, r, fill, stroke = 'none', sw = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const path = (ds, x, y, style = 'ink', dash = '') =>
  `<path d="${d3
    .line()
    .x((_, i) => x(i))
    .y(y)(
    ds,
  )}" fill="none" stroke-width="2" class="${style}" stroke-linejoin="round" stroke-dasharray="${dash}"/>`;
const point = (n, left, right) => d3.scalePoint(d3.range(n), [left, right]);
const scale = (max, bottom, top, min = 0) => d3.scaleLinear([min, max], [bottom, top]);
const val = (n, digits = 2) => d3.format(',.' + digits + 'f')(n);
const cash = (n) => '$' + val(n);
const exactPt = (n) => d3.format('.5~f')(n);
const exactChange = (d) => d3.format('+.4~f')(d);
const frame = (id, label, bits, units, other, w, h, draw, marks, take = '', vertical = false) => {
  plots.set(id, { w, h, marks, vertical });
  return `<figure id="${id}"><figcaption><h2>${label}</h2><span>${bits}</span></figcaption>
 <div class="units"><span>${units}</span><span>${other}</span></div>
 <div class="graph" role="slider" aria-label="${esc(label.replace(/<[^>]*>/g, ' '))}" aria-orientation="${vertical ? 'vertical' : 'horizontal'}" aria-valuemin="1" aria-valuemax="${marks.length}" aria-valuenow="1" aria-valuetext="${esc(marks[0].info.join(', '))}" tabindex="0">
 <svg aria-hidden="true" viewBox="0 0 ${w} ${h}">${draw}<g class="inspect"></g></svg><div class="tip" hidden aria-hidden="true"></div></div>
 ${take ? '<p class="take">' + take + '</p>' : ''}</figure>`;
};
function axis(y, left, right, ticks, format = String) {
  return ticks
    .map(
      (t) =>
        ln(left, y(t), right, y(t), t === 0 ? 'axisline' : 'gridline') +
        txt(left - 7, y(t) + 4, format(t), 'end'),
    )
    .join('');
}
function yearsAt(x, y) {
  return yrs.map((year, i) => txt(x(i), y, year)).join('');
}
function positionPlot() {
  const w = chartWidth(),
    l = 40,
    r = w - 106,
    b = 176,
    high = Math.max(10, ...data.positions.flatMap((p) => [p.me, p.median])),
    x = scale(high, l, r).nice(4),
    ticks = x.ticks(4);
  let svg = txt(w - 60, 13, 'You', 'end', 'exact') + txt(w - 1, 13, 'Median', 'end');
  svg += ticks.map((t) => ln(x(t), 23, x(t), b) + txt(x(t), 13, t)).join('');
  let marks = data.positions.map(({ pos, me, median }, i) => {
    const y = 39 + i * 30,
      name = pos === 'PICK' ? 'Picks' : pos;
    svg +=
      txt(0, y + 4, name, 'start', 'exact') +
      box(l, y - 6, x(me) - l, 12, colors(pos)) +
      ln(x(median), y - 10, x(median), y + 10, '', 'stroke="var(--bg)" stroke-width="5"') +
      ln(x(median), y - 10, x(median), y + 10, 'ink', 'stroke-width="2"') +
      txt(w - 60, y + 4, val(me, 1), 'end', 'strong') +
      txt(w - 1, y + 4, val(median, 1), 'end');
    return {
      x: x(me),
      y,
      info: [name + ' lineup points', 'cpdodger  ' + exactPt(me), 'League median  ' + exactPt(median)],
    };
  });
  return frame(
    'positions',
    'Lineup value by position',
    '2027–31',
    'Your lineup points',
    'Tick = league median',
    w,
    177,
    svg,
    marks,
    'The bars count starters and a quarter of the value of your four best backups.',
    true,
  );
}
// Same precision and half-point convention as the exported trade finder.
const lineupPoints = v => Math.round((v + 1e-9) * 100) / 100;
function tradePlots(left, right, a, b) {
  const send = yrs.map((_, i) => add(left, (p) => p.t[i]) * 37),
    get = yrs.map((_, i) => add(right, (p) => p.t[i]) * 37);
  const w = chartWidth(),
    base = 155,
    x = point(5, 49, w - 67),
    max = Math.max(10, ...send, ...get),
    y = scale(max, base, 22).nice(4);
  let svg = axis(y, 43, w - 61, y.ticks(4), usd) + yearsAt(x, base + 20);
  svg += path(send, x, y) + path(get, x, y, 'muteline', '5 3');
  const marks = yrs.map((yr, i) => {
    svg +=
      dot(x(i), y(send[i]), 4, 'var(--text)') +
      box(x(i) - 3.5, y(get[i]) - 3.5, 7, 7, 'var(--bg)', 'stroke="var(--sub)" stroke-width="2"');
    return {
      x: x(i),
      y: y(send[i]),
      info: [
        yr + ' discounted value',
        'Send  ' + cash(send[i]),
        'Receive  ' + cash(get[i]),
        'Difference  ' + d3.format('+$,.2f')(get[i] - send[i]),
      ],
    };
  });
  let sy = y(send[4]),
    ry = y(get[4]);
  if (Math.abs(sy - ry) < 18) {
    const mid = Math.max(14, Math.min(base - 7, (sy + ry) / 2)),
      n = sy <= ry ? 1 : -1;
    sy = mid - 9 * n;
    ry = mid + 9 * n;
  }
  svg += txt(w - 55, sy + 4, 'Send', 'start', 'exact') + txt(w - 55, ry + 4, 'Receive', 'start');
  for (const [values, isSend] of [
    [send, true],
    [get, false],
  ]) {
    const yy = y(values[0]),
      top = send[0] >= get[0] === isSend;
    if (top || yy < base - 19)
      svg += txt(x(0) + 5, top ? yy - 10 : yy + 20, usd(values[0]), 'start', 'exact halo');
  }
  const upper = frame(
    'prices',
    'Trade value by season',
    '2027–31',
    'Discounted dollars ($)',
    '8% annual discount',
    w,
    182,
    svg,
    marks,
    [...left, ...right].some(p => p.extra != null)
      ? 'Totals also include 2032 for 2028 picks. Send ' + cash(add(left, p => p.extra || 0) * 37) +
        ', receive ' + cash(add(right, p => p.extra || 0) * 37) + '.'
      : '',
  );
  const x2 = point(5, 66, w - 31),
    maxabs = Math.max(0.1, ...a.map(Math.abs), ...b.map(Math.abs));
  const yc = scale(maxabs, 163, 24, -maxabs).nice(4),
    bottom = yc.range()[0];
  let plot =
    axis(
      yc,
      28,
      w,
      yc.ticks(4).filter((t) => Math.abs(t) <= maxabs),
      (n) => (n > 0 ? '+' + n : n),
    ) + yearsAt(x2, bottom + 28);
  // Keep the two readouts on separate baselines even when both bars are zero.
  plot += txt(1, bottom + 48, 'You', 'start', 'strong') +
    txt(1, bottom + 66, 'Them', 'start', 'strong');
  const bars = yrs.map((yr, i) => {
    for (const [v, k] of [
      [a[i], 0],
      [b[i], 1],
    ]) {
      const px = x2(i) + (k ? 14 : -14),
        py = yc(v),
        col = v < 0 ? 'var(--bad)' : v > 0 ? 'var(--good)' : 'var(--sub)';
      const h = Math.abs(yc(0) - py);
      plot += box(
        px - 9,
        Math.min(py, yc(0)),
        18,
        h,
        k && h > 3 ? 'var(--bg)' : col,
        k && h > 3 ? 'stroke="' + col + '" stroke-width="2"' : '',
      );
      const change = lineupPoints(v);
      plot += txt(x2(i), bottom + 48 + 18 * k,
        change ? sign(change, 2) : v > .00001 ? '+<0.01' : v < -.00001 ? '−<0.01' : '0',
        'middle', 'exact ' + (v < 0 ? 'down' : v > 0 ? 'up' : ''));
    }
    return {
      x: x2(i),
      y: yc(a[i]),
      info: [
        yr + ' lineup change',
        'You  ' + exactChange(a[i]) + ' pts',
        data.teams[partner] + '  ' + exactChange(b[i]) + ' pts',
      ],
    };
  });
  return (
    upper +
    frame(
      'change',
      'Lineup change',
      'Points per season',
      '<i class="keymark filled"></i>You',
      '<i class="keymark open"></i>' + esc(data.teams[partner]),
      w,
      bottom + 73,
      plot,
      bars,
      'Both teams refill their lineups after the trade. Four backups count at 25% each.',
    )
  );
}
const priceTier = (v) => (Math.round(v) >= 250 ? 1 : Math.round(v) >= 150 ? 2 : Math.round(v) >= 75 ? 3 : 4);
function prospectPlots(rows, filter) {
  if (!rows.length) return '';
  const w = chartWidth(),
    l = 43,
    b = 207,
    top = 16,
    r = w - 49;
  const cap = Math.max(300, Math.ceil(rows[0].value / 100) * 100),
    x = point(rows.length, l + 4, r),
    y = scale(cap, b, top);
  let svg = axis(y, l, r + 6, [0, cap], usd);
  for (const t of [75, 150, 250]) {
    svg += ln(l, y(t), r + 6, y(t), 'axisline', 'stroke-dasharray="3 4"') + txt(l - 7, y(t) + 4, usd(t), 'end');
  }
  const stops = [cap, 250, 150, 75, 0];
  for (let i = 0; i < 4; i++) {
    const py = (y(stops[i]) + y(stops[i + 1])) / 2;
    svg += txt(w - 2, py + 4, 'Tier ' + (i + 1), 'end', 'halo');
  }
  const tickIds = [
    0,
    ...d3
      .ticks(1, rows.length, 5)
      .filter((t) => t >= 3 && t < rows.length - 1)
      .map((t) => t - 1),
    rows.length - 1,
  ];
  svg += tickIds.map((i) => txt(x(i), b + 19, i + 1)).join('');
  svg += path(rows, x, (d) => y(d.value), 'muteline');
  const marks = rows.map((p, i) => {
    const px = x(i),
      py = y(p.value);
    svg += dot(px, py, filter === 'All' ? 2.3 : 3.9, colors(p.p), 'var(--bg)', filter === 'All' ? 0.5 : 1.2);
    return {
      x: px,
      y: py,
      info: [
        '#' + (i + 1) + '  ' + p.n + ' (' + p.p + ')',
        'Tier ' + priceTier(p.value) + '   ' + cash(p.value),
        'Trade PAR  ' + val(p.par, 3),
      ],
    };
  });
  const lead = rows[0];
  svg += txt(l + 14, Math.max(15, y(lead.value) + 4), lead.n + '  ' + usd(lead.value), 'start', 'exact halo');
  const curve = frame(
    'curve',
    'Value by rank',
    rows.length + ' players',
    'Payout value ($)',
    filter === 'All' ? 'Overall rank' : filter + ' rank',
    w,
    b + 28,
    svg,
    marks,
  );
  return curve;
}
function hideReadout(g) {
  if (!g) return;
  g.querySelector('.tip').hidden = true;
  g.querySelector('.inspect').replaceChildren();
  delete g.dataset.pinned;
}
function showReadout(g, i) {
  document.querySelectorAll('.graph .tip:not([hidden])').forEach((t) => {
    if (t.parentElement !== g) hideReadout(t.parentElement);
  });
  const { marks, w, h, vertical } = plots.get(g.parentElement.id);
  const k = Math.max(0, Math.min(marks.length - 1, i)),
    m = marks[k];
  g.setAttribute('aria-valuenow', k + 1);
  g.setAttribute('aria-valuetext', m.info.join(', '));
  const tip = g.querySelector('.tip');
  tip.innerHTML = m.info
    .map((s, j) => (j ? '<span>' + esc(s) + '</span>' : '<strong>' + esc(s) + '</strong>'))
    .join('');
  tip.hidden = false;
  const x = (m.x * g.clientWidth) / w,
    y = (m.y * g.clientHeight) / h;
  const nearTop =
    g.getBoundingClientRect().top + y - tip.offsetHeight - 12 < document.querySelector('header').offsetHeight;
  tip.style.left = Math.max(0, Math.min(g.clientWidth - tip.offsetWidth, x - tip.offsetWidth / 2)) + 'px';
  tip.style.top = (nearTop || y < tip.offsetHeight + 12 ? y + 13 : y - tip.offsetHeight - 13) + 'px';
  g.querySelector('.inspect').innerHTML =
    (vertical ? ln(0, m.y, w, m.y, 'hoverline') : ln(m.x, 7, m.x, h - 22, 'hoverline')) +
    '<circle class="locator" cx="' +
    m.x +
    '" cy="' +
    m.y +
    '" r="5"/>';
}
function nearest(g, e) {
  const { marks, w, h, vertical } = plots.get(g.parentElement.id);
  const rect = g.getBoundingClientRect();
  return d3.leastIndex(marks, (d) =>
    Math.abs(
      vertical
        ? d.y - ((e.clientY - rect.top) * h) / rect.height
        : d.x - ((e.clientX - rect.left) * w) / rect.width,
    ),
  );
}
// A horizontal drag can inspect adjacent ranks on tight boards. Vertical swipes still scroll.
let drag = null;
document.addEventListener('pointerdown', (e) => {
  const g = e.target.closest('.graph');
  if (!g || e.pointerType !== 'touch' || !e.isPrimary) return;
  drag = { g, x: e.clientX, id: e.pointerId, sliding: false };
});
document.addEventListener('pointercancel', () => {
  drag = null;
});
document.addEventListener('pointerup', () => {
  drag = null;
});
document.addEventListener('pointermove', (e) => {
  if (drag && drag.id === e.pointerId && !plots.get(drag.g.parentElement.id).vertical) {
    if (Math.abs(drag.x - e.clientX) > 6) drag.sliding = true;
    if (drag.sliding) {
      drag.g.dataset.pinned = '1';
      showReadout(drag.g, nearest(drag.g, e));
      return;
    }
  }
  const g = e.target.closest('.graph');
  if (!g || g.dataset.pinned || e.pointerType === 'touch') return;
  showReadout(g, nearest(g, e));
});
document.addEventListener('pointerout', (e) => {
  const g = e.target.closest('.graph');
  if (g && !g.dataset.pinned && e.pointerType !== 'touch' && !g.contains(e.relatedTarget)) hideReadout(g);
});
document.addEventListener('click', (e) => {
  const g = e.target.closest('.graph');
  if (!g) {
    document.querySelectorAll('.graph').forEach(hideReadout);
    return;
  }
  const i = nearest(g, e);
  if (g.dataset.pinned && +g.getAttribute('aria-valuenow') === i + 1) {
    hideReadout(g);
    return;
  }
  showReadout(g, i);
  g.dataset.pinned = '1';
});
document.addEventListener('focusin', (e) => {
  if (e.target.matches('.graph:focus-visible'))
    showReadout(e.target, +e.target.getAttribute('aria-valuenow') - 1);
});
document.addEventListener('focusout', (e) => {
  if (e.target.matches('.graph')) hideReadout(e.target);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.graph').forEach(hideReadout);
    return;
  }
  const g = e.target.closest('.graph');
  if (!g) return;
  const k = +g.getAttribute('aria-valuenow') - 1;
  const { marks, vertical } = plots.get(g.parentElement.id);
  const keys = {
    Home: 0,
    End: marks.length - 1,
    ArrowLeft: k - 1,
    ArrowRight: k + 1,
    ArrowDown: k + (vertical ? 1 : -1),
    ArrowUp: k + (vertical ? -1 : 1),
  };
  if (!(e.key in keys)) return;
  e.preventDefault();
  showReadout(g, keys[e.key]);
});
function windowBasis() {
  return shortDate(data.rosters) + ' rosters + owned ’27–28 picks. Replacement players fill gaps. No other moves.';
}
function windowPlot(owner, inline = false) {
  const w = chartWidth(), ss = windows[owner], x = point(ss.length, 47, w - 25);
  // A lower rank is better. Separate sixth and seventh even for a tiny points gap.
  const y = d3.scaleLinear([1, data.teams.length], [13, 101]);
  let svg = [1, 12].map(rank => ln(25, y(rank), w, y(rank)) + txt(16, y(rank) + 4, rank, 'end')).join('');
  svg += ln(25, y(6.5), w, y(6.5), 'muteline', 'stroke-dasharray="4 4"') +
    txt(16, y(6.5) + 4, '6', 'end') + yearsAt(x, 127);
  svg += path(ss, x, r => y(r.rank), 'ink');
  const marks = ss.map((r, i) => {
    const cx = x(i), cy = y(r.rank);
    svg += dot(cx, cy, 11, 'var(--bg)', 'var(--text)', 1.5) + txt(cx, cy + 4, r.rank, 'middle', 'strong');
    return { x: cx, y: cy, info: [
      yrs[i] + '   Rank ' + r.rank + ' of 12',
      'Discounted lineup  ' + val(r.me) + ' pts',
      'Sixth rival  ' + val(r.cut) + ' pts',
      'Gap  ' + sign(r.me - r.cut, 2) + ' pts',
    ] };
  });
  const year = 2;
  const [best, , weak, last] = ss[year].positionRanks;
  const unit = (p, first = false) => p.pos + (first ? 's rank ' : 's ') + p.rank + (['', 'st', 'nd', 'rd'][p.rank] || 'th');
  let context = '';
  if (inline) {
    const diff = ss[0].me - ss[0].cut;
    context = '<strong>' + yrs[0] + ' lineup: ' + (Math.abs(diff) < .005 ? 'level with' :
      Math.abs(diff).toFixed(2) + ' points ' + (diff > 0 ? 'above' : 'below')) +
      ' the sixth-best rival.</strong> In <strong>' + yrs[year] + '</strong>, ';
    if (ss[year].rank < ss[0].rank && best.rank === 1)
      context += 'your ' + best.pos + 's lead the league. ';
    else if (best.rank <= 6 && weak.rank > 6)
      context += unit(best, true) + ', ' + unit(weak) + ' and ' + unit(last) + '. ';
    else context += unit(best, true) + ' and ' + unit(last) + '. ';
  }
  return frame(
    inline ? 'window' : 'teamWindow', 'Contend window',
    inline ? '<a href="#league/window">All teams</a>' : 'Rank out of 12',
    'Lineup rank', '<i class="sample"></i>Top six cutoff',
    w, 132, svg, marks, context + windowBasis(),
  );
}
function career(p) {
  const w = chartWidth(),
    b = 122,
    x = point(5, 67, w - 31),
    amounts = p.t.map((v) => v * 37),
    y = scale(Math.max(...amounts, 1), b, 26).nice(3);
  let svg = axis(y, 37, w, y.ticks(3), usd) + yearsAt(x, b + 18);
  const marks = amounts.map((d, i) => {
    svg +=
      box(x(i) - 15, y(d), 30, b - y(d), colors(p.p)) + txt(x(i), y(d) - 6, usd(d), 'middle', 'exact halo');
    return { x: x(i), y: y(d), info: [yrs[i] + '   ' + cash(d), val(p.t[i], 2) + ' payout points'] };
  });
  return frame(
    'career',
    'Value by season',
    '8% annual discount',
    'Discounted payout value ($)',
    '',
    w,
    b + 24,
    svg,
    marks,
  );
}
