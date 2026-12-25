// What past rookie picks returned: how often they hit, and what a hit was worth.
// Dollars share the scale of the prices above. The file comes from MaxPF's rookie class study.
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('returns.css' + new URL(import.meta.url).search, import.meta.url);
const ready = new Promise((resolve, reject) => ([css.onload, css.onerror] = [resolve, reject]));
document.head.append(css);
await ready;
const TIERS = ['Early 1st', 'Mid 1st', 'Late 1st', 'Early 2nd', 'Mid 2nd', 'Late 2nd'];
const POSITIONS = ['QB', 'RB', 'WR', 'TE'];
const VIEWS = { pick: 'By pick', pos: 'By position', players: 'Against players' };
const STEPS = [0, 250, 500, 1000];

export const slotName = (i) => Math.floor(i / 12) + 1 + '.' + String((i % 12) + 1).padStart(2, '0');
// Every pick in one list: class, slot, player, dollars won so far and dollars still expected.
export function picksOf(doc) {
  return Object.entries(doc.classes).flatMap(([year, list]) =>
    list.map(([n, p, won, left], i) => ({ year: +year, i, n, p, won, left, value: won + left })),
  );
}
export function summary(list, floor) {
  const mean = (a) => (a.length ? add(a, (r) => r.value) / a.length : 0),
    hits = list.filter((r) => r.value >= floor);
  return { count: list.length, hit: hits.length / list.length, worth: mean(hits), average: mean(list) };
}
// A young player who hasn't busted yet still carries an estimate, which would pass for a hit. Count settled classes only.
export const settled = (doc) => picksOf(doc).filter((r) => r.year <= doc.settled);
export function groups(doc, view) {
  const all = settled(doc),
    of = (name, list, note) => ({ name, note, ...summary(list, doc.floor) });
  if (view === 'pick') return TIERS.map((name, t) => of(name, all.filter((r) => Math.floor(r.i / 4) === t)));
  if (view === 'pos')
    return POSITIONS.map((p) => {
      const list = all.filter((r) => r.i < 12 && r.p === p);
      return of(p, list, list.length + ' firsts');
    });
  return doc.versus.flatMap((v) => [
    { ...v.picks, name: v.wait ? '1st, two drafts away' : '1st, next draft' },
    { ...v.players, name: 'Player at that price', note: 'Near KTC #' + v.rank },
  ]);
}
const percent = (x) => Math.round(100 * x) + '%';
const heat = (r, floor) => (r.value < floor ? 0 : 1 + STEPS.filter((s) => s && r.value >= s).length);

function say(view, rows) {
  if (view === 'pick') {
    const [early, , late] = rows,
      second = rows.slice(3),
      half = add(second, (r) => r.hit * r.count) / add(second, (r) => r.count);
    return `An early 1st hit ${percent(early.hit)} of the time, and a hit was worth ${usd(early.worth)}. A late 1st hit ${percent(late.hit)}, worth ${usd(late.worth)}. Seconds hit ${percent(half)}.`;
  }
  if (view === 'pos') {
    const best = [...rows].filter((r) => r.count >= 20).sort((a, b) => b.average - a.average);
    return `Among firsts, ${best[0].name}s returned the most at ${usd(best[0].average)} on average. ${best.at(-1).name}s returned ${usd(best.at(-1).average)}.`;
  }
  const compare = (a, b) => (Math.abs(a / b - 1) < 0.05 ? 'about the same' : percent(Math.abs(a / b - 1)) + (a > b ? ' more' : ' less')),
    [next, player, later, other] = rows;
  return `A 1st in the next draft missed ${percent(1 - next.hit)} of the time against ${percent(1 - player.hit)} for players at the same KTC price, but returned ${compare(next.average, player.average)} on average. A 1st two drafts away returned ${compare(later.average, other.average)}.`;
}

export function mountReturns(box, doc) {
  const years = Object.keys(doc.classes).map(Number).sort((a, b) => b - a),
    open = years.filter((y) => y > doc.settled),
    span = (a, b) => a + '–' + String(b).slice(2);
  box.innerHTML = `<figure id="hit-rate"><figcaption><h2>How often picks hit</h2><span data-span></span></figcaption>
    <div class="choices" role="group" aria-label="Compare">${Object.entries(VIEWS)
      .map(([k, name]) => `<button type="button" data-hits="${k}">${name}</button>`)
      .join('')}</div>
    <table class="hits"><thead><tr><th scope="col">Pick</th><th scope="col">Hit rate</th><th scope="col">When it hits</th><th scope="col">Average</th></tr></thead><tbody></tbody></table>
    <p class="take"><strong></strong> <span></span></p></figure>
    <figure id="class-grid"><figcaption><h2>Every pick by class</h2><span class="round" role="group" aria-label="Round"><button type="button" data-round="0">1st round</button><button type="button" data-round="1">2nd round</button></span></figcaption>
    <output class="pick-read"></output>
    <div class="grid" role="grid" aria-label="Value of every pick by class and slot"></div>
    <p class="keys" aria-hidden="true">${['Miss', 'Under $250', '$250+', '$500+', '$1,000+'].map((t, i) => `<span><i data-heat="${i}"></i>${t}</span>`).join('')}</p>
    <p class="take">${esc(doc.order)} Dollars are prizes won plus our estimate of what’s left on ${shortDate(doc.prices)}. ${span(open.at(-1), open[0])} is still playing out, so those squares lean on our estimate and stay out of the hit rates.</p></figure>`;

  const body = box.querySelector('.hits tbody');
  function show(view) {
    const rows = groups(doc, view),
      most = Math.max(...rows.map((r) => r.worth));
    for (const b of box.querySelectorAll('[data-hits]')) b.setAttribute('aria-pressed', String(b.dataset.hits === view));
    box.querySelector('.hits th').textContent = view === 'pos' ? '1st-round' : view === 'players' ? 'Asset' : 'Pick';
    box.querySelector('[data-span]').textContent = view === 'players' ? 'Summers ' + span(...doc.boards) : 'Classes ' + span(years.at(-1), doc.settled);
    const bar = (text, share) => `<td><b>${text}</b><i aria-hidden="true"><s style="width:${(100 * share).toFixed(1)}%"></s></i></td>`;
    body.innerHTML = rows
      .map(
        (r) => `<tr><th scope="row">${r.name}${r.note ? `<small>${esc(r.note)}</small>` : ''}</th>
        ${bar(percent(r.hit), r.hit)}${bar(usd(r.worth), r.worth / most)}<td>${usd(r.average)}</td></tr>`,
      )
      .join('');
    box.querySelector('.take strong').textContent = say(view, rows);
    box.querySelector('.take span').textContent =
      view === 'players'
        ? 'Each summer we took the players drafted near the rank that costs as much as a 1st today, then followed both. Most of these careers have played out.'
        : `A hit returned at least ${usd(doc.floor)} over a replacement player, with each later season counting 8% less. The average includes the misses. Our pick prices are averages too, so they already allow for busts.`;
  }

  const grid = box.querySelector('.grid'),
    read = box.querySelector('.pick-read');
  let chosen;
  const describe = (r) =>
    `<strong>${r.year} ${slotName(r.i)} ${esc(r.n)}</strong> ${r.p} · ${usd(Math.max(0, r.value))}` +
    `<small>${r.left >= 0.5 ? `${usd(Math.max(0, r.won))} won, ${usd(r.left)} still expected` : r.value < doc.floor ? 'Miss' : 'All of it already won'}</small>`;
  function pick(cell, focus) {
    chosen?.setAttribute('tabindex', '-1');
    chosen?.removeAttribute('aria-selected');
    chosen = cell;
    cell.tabIndex = 0;
    cell.setAttribute('aria-selected', 'true');
    read.innerHTML = describe(byCell.get(cell));
    if (focus) cell.focus();
  }
  let byCell = new Map();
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
            .map((r) => `<button type="button" role="gridcell" tabindex="-1" data-heat="${heat(r, doc.floor)}" aria-label="${y} ${slotName(r.i)} ${esc(r.n)}, ${r.p}, ${usd(Math.max(0, r.value))}"></button>`)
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
