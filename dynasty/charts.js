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
// Roster fit uses already discounted payout units. Convert once, at display.
const lineCash = n => lifeCash(Math.round(n * 3700) / 100);
const priceTier = (v) => (Math.round(v) >= 250 ? 1 : Math.round(v) >= 150 ? 2 : Math.round(v) >= 75 ? 3 : 4);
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
  return shortDate(data.rosters) + ' roster. Rank includes expected rookies from future drafts.';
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
      'Discounted lineup  ' + cash(r.me * 37),
      'Sixth rival  ' + cash(r.cut * 37),
      'Gap  ' + lineCash(r.me - r.cut),
    ] };
  });
  const year = 2;
  const [best, , weak, last] = ss[year].positionRanks;
  const unit = (p, first = false) => p.pos + (first ? 's rank ' : 's ') + p.rank + (['', 'st', 'nd', 'rd'][p.rank] || 'th');
  let context = '';
  if (inline) {
    const diff = ss[0].me - ss[0].cut;
    context = '<strong>' + yrs[0] + ' lineup: ' + (Math.round(Math.abs(diff) * 37) === 0 ? 'level with' :
      usd(Math.abs(diff) * 37) + ' ' + (diff > 0 ? 'above' : 'below')) +
      ' the sixth-best rival.</strong> In <strong>' + yrs[year] + '</strong>, ';
    if (ss[year].rank < ss[0].rank && best.rank === 1)
      context += 'your ' + best.pos + 's lead the league. ';
    else if (best.rank <= 6 && weak.rank > 6)
      context += unit(best, true) + ', ' + unit(weak) + ' and ' + unit(last) + '. ';
    else context += unit(best, true) + ' and ' + unit(last) + '. ';
  }
  return frame(
    inline ? 'window' : 'teamWindow', 'Contend window',
    inline ? '<a href="#league/teams">All teams</a>' : 'Rank out of 12',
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
    return { x: x(i), y: y(d), info: [yrs[i] + '   ' + cash(d), 'Discounted'] };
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
