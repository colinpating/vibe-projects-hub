// Live Redux quotes. The historical study below this figure uses generic picks.
const defaults = { All: 100, QB: 12, RB: 12, WR: 24, TE: 6 };
const label = (pos, n) => (pos === 'All' ? '#' : pos) + n;

function compare(assets) {
  const quoted = assets.filter((p) => p.t && p.k > 0);
  const picks = quoted.filter((p) => p.p === 'PICK');
  const players = quoted.filter((p) => p.p !== 'PICK');
  if (!players.length) return;
  const rate = add(quoted, modelDollars) / add(quoted, (p) => p.k);
  // The two boards have the same population. Rank before splitting by position.
  function rank(price) {
    return players
      .map((p) => ({ pos: p.p, dollars: price(p) }))
      .sort((a, b) => b.dollars - a.dollars)
      .map((p, i) => ({ ...p, overall: i + 1 }));
  }
  const ours = rank(modelDollars),
    market = rank((p) => p.k * rate);
  const series = {};
  for (const pos of Object.keys(defaults)) {
    const match = (p) => pos === 'All' || pos === p.pos;
    const ktc = market.filter(match);
    series[pos] = ours.filter(match).map((model, i) => ({
      slot: label(pos, i + 1),
      model,
      ktc: ktc[i],
      gap: model.dollars - ktc[i].dollars,
    }));
  }
  return { series, picks };
}

function takeaway(series, pos) {
  const rows = series[pos],
    first = rows.find((r) => r.gap !== 0);
  if (!first) return 'The two curves agree at every rank.';
  const flip = rows.find((r) => r.gap * first.gap < 0);
  const leader = first.gap > 0 ? 'Our model' : 'KTC';
  const crossing = flip
    ? `${first.gap > 0 ? 'KTC' : 'Our model'} first pulls ahead at ${flip.slot}.`
    : `${leader} is higher wherever the prices differ.`;
  const gaps =
    pos === 'All'
      ? Object.keys(series)
          .filter((p) => p !== 'All')
          .flatMap((p) => series[p])
      : rows;
  const widest = gaps.reduce((best, r) => (Math.abs(r.gap) > Math.abs(best.gap) ? r : best));
  return `${crossing} Biggest ${pos === 'All' ? 'position ' : ''}gap at ${widest.slot} (our model ${widest.gap > 0 ? '+' : '−'}${usd(Math.abs(widest.gap))}).`;
}

export function mountCurve(box, source) {
  const board = source && compare(source.assets);
  if (!board) {
    box.innerHTML =
      '<h2>Value curves</h2><p class="take">Waiting for matching model and KTC prices. Try reloading.</p>';
    return;
  }
  const { series, picks } = board;
  const positions = Object.keys(series).filter((p) => series[p].length);
  const requested = location.hash.split('/')[2];
  const years = [...new Set(picks.map((p) => p.season).filter(Number.isInteger))].sort().join(' and ');
  box.innerHTML = `<figcaption><h2>Value curves</h2><span>KTC ${shortDate(source.dates.market)}</span></figcaption>
    <div class="choices" role="group" aria-label="Rank by position">${positions.map((p) => `<button type="button" data-curve="${p}">${p}</button>`).join('')}</div>
    <div class="readout"></div>
    <svg aria-hidden="true"></svg>
    <div class="scrub"><button type="button" aria-label="Previous rank">−</button>
    <input type="range" min="1" step="1">
    <button type="button" aria-label="Next rank">+</button></div>
    <p class="take"><strong></strong></p>
    <p class="take">KTC’s calculator adds a premium for the best player in a deal. Raw quotes understate stars, so compare overall ranks first.</p>
    <p class="take">We scale KTC to our dollar total for ${series.All.length} players${picks.length ? ` and ${picks.length} picks from ${years}` : ''} priced by both. Only players are ranked. Names can differ at the same rank.</p>`;
  const buttons = box.querySelectorAll('[data-curve]');
  const slider = box.querySelector('input');
  const svg = box.querySelector('svg');
  const readout = box.querySelector('.readout');
  const [prev, next] = box.querySelectorAll('.scrub button');
  let selected, drawnWidth;
  function select(pos) {
    selected = pos;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.curve === pos));
    box.querySelector('.take strong').textContent = takeaway(series, pos);
    slider.setAttribute('aria-label', pos === 'All' ? 'Overall rank' : pos + ' rank');
    slider.max = series[pos].length;
    slider.value = Math.min(defaults[pos], +slider.max);
    draw();
  }

  function draw() {
    const rows = series[selected];
    drawnWidth = svg.clientWidth;
    const w = Math.max(280, drawnWidth);
    const left = 48,
      right = w - 14,
      bottom = w < 500 ? 174 : 216;
    const x = d3.scaleLinear([1, rows.length], [left, right]).clamp(true);
    const y = d3
      .scaleLinear([0, Math.max(rows[0].model.dollars, rows[0].ktc.dollars, 1)], [bottom, 12])
      .nice(4);
    const ranks = [
      1,
      ...x.ticks(w < 500 ? 5 : 9).filter((t) => Number.isInteger(t) && x(t) - left > 32 && right - x(t) > 32),
      rows.length,
    ];
    const path = d3
      .line()
      .x((_, i) => x(i + 1))
      .y(y);
    svg.setAttribute('viewBox', `0 0 ${w} ${bottom + 42}`);
    svg.innerHTML =
      y
        .ticks(4)
        .map(
          (t) => `<line x1="${left}" x2="${right}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/>
      <text x="${left - 5}" y="${y(t) + 4}" text-anchor="end">${usd(t)}</text>`,
        )
        .join('') +
      ranks.map((t) => `<text x="${x(t)}" y="${bottom + 17}" text-anchor="middle">${t}</text>`).join('') +
      `<text x="${(left + right) / 2}" y="${bottom + 36}" text-anchor="middle">${selected === 'All' ? 'Overall' : selected} rank</text>
      <path class="trace t1" d="${path(rows.map((r) => r.model.dollars))}"/>
      <path class="trace t0" stroke-dasharray="5 3" d="${path(rows.map((r) => r.ktc.dollars))}"/><g></g>`;
    function show(n) {
      const { slot, model, ktc } = rows[n - 1];
      const price = (name, p) => `${name} ${usd(p.dollars)} <b>#${p.overall} overall</b>`;
      readout.innerHTML = `<strong>${slot}</strong><span class="t1">${price('Ours', model)}</span><span class="t0">${price('KTC', ktc)}</span>`;
      slider.value = n;
      slider.setAttribute(
        'aria-valuetext',
        [...readout.children].map((el) => el.textContent.replace(' #', ', #')).join(', '),
      );
      prev.disabled = n === 1;
      next.disabled = n === rows.length;
      svg.querySelector('g').innerHTML =
        `<line x1="${x(n)}" x2="${x(n)}" y1="9" y2="${bottom}" stroke="var(--control)"/>
        <circle class="t1" cx="${x(n)}" cy="${y(model.dollars)}" r="5" stroke="var(--bg)" stroke-width="1.5"/>
        <circle class="t0" cx="${x(n)}" cy="${y(ktc.dollars)}" r="3.5" stroke="var(--bg)" stroke-width="1.5"/>`;
    }
    prev.onclick = () => show(+slider.value - 1);
    next.onclick = () => show(+slider.value + 1);
    slider.oninput = () => show(+slider.value);
    svg.onpointerdown = svg.onpointermove = (e) => {
      const rect = svg.getBoundingClientRect();
      show(Math.round(x.invert(((e.clientX - rect.left) * w) / rect.width)));
    };
    show(+slider.value);
  }
  for (const b of buttons) {
    b.onclick = () => {
      const pos = b.dataset.curve;
      select(pos);
      // Keep the position when changing leagues without adding a Back step for every filter.
      history.replaceState(history.state, '', '#insights/positions' + (pos === 'All' ? '' : '/' + pos));
      routed = location.href;
    };
  }
  select(positions.includes(requested) ? requested : 'All');
  // Keep labels at screen size after rotation and keep the selected rank.
  new ResizeObserver((_, observer) => {
    if (!box.isConnected) observer.disconnect();
    else if (svg.clientWidth !== drawnWidth) draw();
  }).observe(box);
}
