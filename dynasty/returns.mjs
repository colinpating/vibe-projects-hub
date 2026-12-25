// What past rookie picks returned: how often they hit, and what a hit was worth.
// Dollars share the scale of the prices above. The file comes from MaxPF's rookie class study.
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('returns.css' + new URL(import.meta.url).search, import.meta.url);
const ready = new Promise((resolve, reject) => ([css.onload, css.onerror] = [resolve, reject]));
document.head.append(css);
await ready;
const TIERS = ['Early 1st', 'Mid 1st', 'Late 1st', 'Early 2nd', 'Mid 2nd', 'Late 2nd'];
const VIEWS = { pick: 'By pick', pos: 'By position', players: 'Against players' };
const STEPS = [250, 500, 1000];
const FEW = 10;

export const slotName = (i) => Math.floor(i / 12) + 1 + '.' + String((i % 12) + 1).padStart(2, '0');
// Every pick in one list: class, slot, player, discounted dollars won so far and what’s left.
export function picksOf(doc) {
  return Object.entries(doc.classes).flatMap(([year, list]) =>
    list.map(([n, p, won, left], i) => ({ year: +year, i, n, p, won, left, value: won + (left || 0) })),
  );
}
export function summary(list, doc) {
  const mean = (a) => (a.length ? add(a, (r) => r.value) / a.length : 0),
    hits = list.filter((r) => r.value >= doc.floor);
  return {
    count: list.length,
    hit: hits.length / list.length,
    paid: list.filter((r) => r.value >= doc.paid).length / list.length,
    worth: mean(hits),
    average: mean(list),
  };
}
// A young player who hasn't busted yet still carries an estimate, which would pass for a hit. Count settled classes only.
export const settled = (doc) => picksOf(doc).filter((r) => r.year <= doc.settled);
export function groups(doc, view) {
  const all = settled(doc);
  if (view === 'pick')
    return TIERS.map((name, t) => ({ name, ...summary(all.filter((r) => Math.floor(r.i / 4) === t), doc) }));
  if (view === 'pos')
    return [
      ['Picks 1.01–1.04', 0, 4],
      ['Picks 1.05–1.12', 4, 12],
    ].flatMap(([group, from, to]) =>
      ['RB', 'WR', 'QB', 'TE']
        .map((name) => ({ name, list: all.filter((r) => r.p === name && r.i >= from && r.i < to) }))
        .filter((r) => r.list.length >= FEW)
        .map(({ name, list }, i) => ({ name, group: i ? '' : group, note: list.length + ' picks', ...summary(list, doc) })),
    );
  return doc.versus.flatMap((v) => [
    { ...v.picks, name: v.wait ? '1st, two drafts away' : '1st, next draft' },
    { ...v.players, name: 'Player at that rank', note: 'Near KTC #' + v.rank },
  ]);
}
const percent = (x) => Math.round(100 * x) + '%';
const signed = (x) => (Math.round(x) < 0 ? '−' : '') + usd(Math.abs(x));
const heat = (r, doc) => (r.left === null ? 'none' : r.value < doc.floor ? 0 : 1 + STEPS.filter((s) => r.value >= s).length);

function say(doc, view, rows) {
  if (view === 'pick') {
    const [early, , late] = rows,
      second = rows.slice(3),
      all = (k) => percent(add(second, (r) => r[k] * r.count) / add(second, (r) => r.count));
    return `An early 1st hit ${percent(early.hit)} of the time and paid off ${percent(early.paid)}. A late 1st hit ${percent(late.hit)} and paid off ${percent(late.paid)}. For 2nds it was ${all('hit')} and ${all('paid')}.`;
  }
  if (view === 'pos') {
    const [top, later] = rows.filter((r) => r.name === 'RB');
    return `RBs in the top four paid off ${percent(top.paid)} of the time. RBs taken after that paid off ${percent(later.paid)}.`;
  }
  const [next, player] = rows,
    [near, far] = doc.versus.map((v) => ({
      more: Math.abs(v.edge) < 0.05 ? 'about the same' : percent(Math.abs(v.edge)) + (v.edge > 0 ? ' more' : ' less'),
      ahead: (v.ahead === v.summers ? 'all ' + v.summers : v.ahead + ' of ' + v.summers) + ' summers',
    }));
  return `A 1st two drafts away returned ${far.more} than players drafted near its KTC rank and was ahead in ${far.ahead}. A 1st in the next draft returned ${near.more}, was ahead in ${near.ahead} and missed ${percent(1 - next.hit)} of the time against ${percent(1 - player.hit)}.`;
}
function explain(doc, view, rows) {
  if (view === 'players')
    return `Without its three best picks, the far-off 1st is still ${percent(doc.versus[1].edge_without_best3)} ahead. KTC took ${percent(doc.markdown)} off a 1st for the extra year on ${shortDate(doc.prices)}. Our 8% discount takes 7%. We followed players taken near that rank in each summer’s dynasty start-ups. Nobody recorded what 1sts cost back then.`;
  const lines = `Dollars are discounted 8% a year to the rookie season. ${usd(doc.paid)} is about what KTC charges for a 1st.`;
  if (view === 'pos')
    return lines + (rows.some((r) => r.name === 'QB') ? ' Dollars are for an average roster, so a team short at QB gains more from one.' : '');
  const [early, mid, late] = doc.generic.map(usd),
    next = data.tiers?.find((t) => t.n === yrs[0] + ' Early 1st');
  return (
    lines +
    ` The average counts the misses, and so do our prices. In its draft year a generic class is worth ${early}, ${mid} and ${late} for early, mid and late 1sts. The table above discounts to ${yrs[0]}.` +
    (next && 37 * next.t5 < 0.95 * doc.generic[0] ? ` We rate the ${yrs[0]} class lower.` : '')
  );
}

export function mountReturns(box, doc) {
  const years = Object.keys(doc.classes).map(Number).sort((a, b) => b - a),
    open = years.filter((y) => y > doc.settled),
    span = (a, b) => a + '–' + String(b).slice(2);
  box.innerHTML = `<figure id="hit-rate"><figcaption><h2>How often picks hit</h2><span data-span></span></figcaption>
    <div class="choices" role="group" aria-label="Compare">${Object.entries(VIEWS)
      .map(([k, name]) => `<button type="button" data-hits="${k}">${name}</button>`)
      .join('')}</div>
    <p class="keys"><span><i class="some"></i>Hit: ${usd(doc.floor)}+ over a replacement player</span><span><i class="full"></i>Paid off: ${usd(doc.paid)}+</span></p>
    <table class="hits"><thead><tr><th scope="col">Pick</th><th scope="col">Hit rate</th><th scope="col">When it hits</th><th scope="col">Average</th></tr></thead><tbody></tbody></table>
    <p class="take"><strong></strong> <span></span></p></figure>
    <figure id="class-grid"><figcaption><h2>Every pick by class</h2><span class="round" role="group" aria-label="Round"><button type="button" data-round="0">1st round</button><button type="button" data-round="1">2nd round</button></span></figcaption>
    <output class="pick-read"></output>
    <div class="grid" role="grid" aria-label="Value of every pick by class and slot"></div>
    <p class="keys" aria-hidden="true">${['Miss', 'Under $250', '$250+', '$500+', '$1,000+'].map((t, i) => `<span><i data-heat="${i}"></i>${t}</span>`).join('')}</p>
    <p class="take">Dollars are valued in each player’s rookie season, so they run below the price and Season $ on his page. They count prizes so far plus what’s left on ${shortDate(doc.prices)}, discounted 8% a year and scaled to our five-season prices. ${span(open.at(-1), open[0])} is still playing out, so those squares are part estimate and stay out of the hit rates. ${action('How we count past picks', 'method', 'text')}</p></figure>`;

  const body = box.querySelector('.hits tbody');
  function show(view) {
    const rows = groups(doc, view),
      most = Math.max(...rows.map((r) => r.worth)),
      wide = (x) => `style="width:${(100 * x).toFixed(1)}%"`;
    for (const b of box.querySelectorAll('[data-hits]')) b.setAttribute('aria-pressed', String(b.dataset.hits === view));
    box.querySelector('.hits th').textContent = view === 'pos' ? 'Position' : view === 'players' ? 'Asset' : 'Pick';
    box.querySelector('[data-span]').textContent = view === 'players' ? 'Summers ' + span(...doc.boards) : 'Classes ' + span(years.at(-1), doc.settled);
    body.innerHTML = rows
      .map(
        (r) => `${r.group ? `<tr class="group"><th scope="colgroup" colspan="4">${r.group}</th></tr>` : ''}<tr><th scope="row">${r.name}${r.note ? `<small>${esc(r.note)}</small>` : ''}</th>
        <td><b>${percent(r.hit)}</b> <small>${percent(r.paid)} paid off</small><i aria-hidden="true"><s class="some" ${wide(r.hit)}></s><s ${wide(r.paid)}></s></i></td>
        <td><b>${usd(r.worth)}</b><i aria-hidden="true"><s ${wide(r.worth / most)}></s></i></td><td>${usd(r.average)}</td></tr>`,
      )
      .join('');
    box.querySelector('.take strong').textContent = say(doc, view, rows);
    box.querySelector('.take span').textContent = explain(doc, view, rows);
  }

  const grid = box.querySelector('.grid'),
    read = box.querySelector('.pick-read');
  let chosen,
    byCell = new Map();
  // A share, because these dollars are older and smaller than the ones on his page.
  const progress = (r) =>
    r.left < 0.5 ? (r.value < doc.floor ? 'Miss' : 'All of it already earned') : r.won < 0.5 ? 'Nothing earned yet' : percent(r.won / r.value) + ' already earned';
  const describe = (r) =>
    `<strong>${r.year} ${slotName(r.i)} ${esc(r.n)}</strong> ${r.p}` +
    (r.left === null ? '<small>No price. The NFL data lists him on defense.</small>' : ` · ${signed(r.value)}<small>${progress(r)}</small>`);
  function pick(cell, focus) {
    chosen?.setAttribute('tabindex', '-1');
    chosen?.removeAttribute('aria-selected');
    chosen = cell;
    cell.tabIndex = 0;
    cell.setAttribute('aria-selected', 'true');
    read.innerHTML = describe(byCell.get(cell));
    if (focus) cell.focus();
  }
  function draw(round) {
    for (const b of box.querySelectorAll('[data-round]')) b.setAttribute('aria-pressed', String(+b.dataset.round === round));
    const all = picksOf(doc).filter((r) => Math.floor(r.i / 12) === round);
    byCell = new Map();
    chosen = null;
    grid.innerHTML =
      `<div role="row" class="top"><span role="columnheader">Class</span>${Array.from({ length: 12 }, (_, i) => `<span role="columnheader">${i + 1}</span>`).join('')}<span role="columnheader">Hits</span></div>` +
      years
        .map((y) => {
          const list = all.filter((r) => r.year === y);
          return `<div role="row"${y > doc.settled ? ' class="open"' : ''}><span role="rowheader">${y}</span>${list
            .map((r) => `<button type="button" role="gridcell" tabindex="-1" data-heat="${heat(r, doc)}" aria-label="${y} ${slotName(r.i)} ${esc(r.n)}, ${r.p}, ${r.left === null ? 'no price' : signed(r.value)}"></button>`)
            .join('')}<span role="gridcell">${y > doc.settled ? '–' : list.filter((r) => r.value >= doc.floor).length}</span></div>`;
        })
        .join('');
    const cells = [...grid.querySelectorAll('button')],
      ordered = years.flatMap((y) => all.filter((r) => r.year === y));
    cells.forEach((c, i) => byCell.set(c, ordered[i]));
    pick(cells[ordered.reduce((best, r, i) => (r.value > ordered[best].value ? i : best), 0)]);
  }
  grid.addEventListener('click', (e) => e.target.closest('button') && pick(e.target.closest('button')));
  grid.addEventListener('pointerover', (e) => {
    const cell = e.pointerType === 'mouse' && e.target.closest('button');
    if (cell) pick(cell);
  });
  grid.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -12, ArrowDown: 12 }[e.key];
    if (!step) return;
    e.preventDefault();
    const cells = [...grid.querySelectorAll('button')],
      next = cells[cells.indexOf(chosen) + step];
    if (next) pick(next, true);
  });
  for (const b of box.querySelectorAll('[data-hits]')) b.onclick = () => show(b.dataset.hits);
  for (const b of box.querySelectorAll('[data-round]')) b.onclick = () => draw(+b.dataset.round);
  show('pick');
  draw(0);
}
