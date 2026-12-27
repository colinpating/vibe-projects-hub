import { priceCheck, sensitivity } from './gap-check.mjs';
import { verdict as pastCalls } from './versus.mjs';
// Live prices. KTC $ includes the star premium from its trade calculator.
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('curves.css' + new URL(import.meta.url).search, import.meta.url);
const ready = new Promise((resolve, reject) => ([css.onload, css.onerror] = [resolve, reject]));
document.head.append(css);
await ready;
const tabs = ['All', 'QB', 'RB', 'WR', 'TE', 'PICK'];
const tab = (p) => (p === 'All' ? 'Players' : p === 'PICK' ? 'Picks' : p);
const FEW = 3;

// Same players on both sides: KTC's own tiers, at its price and at ours.
// This page can open before the Desk itself loads, so price the assets it's given.
export function priceTiers(pos, all) {
  const quoted = all.filter((p) => p.t && p.k > 0),
    quote = ktcPricer(quoted, modelDollars);
  const pool = quoted
    .filter((p) => p.p !== 'PICK' && (pos === 'All' || p.p === pos))
    .sort((a, b) => b.k - a.k);
  const cuts = pos === 'All' ? [0, 12, 36, 150] : pos === 'QB' || pos === 'TE' ? [0, 12, 24] : [0, 12, 36];
  return cuts
    .map((from, i) => {
      const group = pool.slice(from, cuts[i + 1]);
      if (!group.length) return;
      const ktc = add(group, (p) => quote(p.k)) / group.length,
        ours = add(group, modelDollars) / group.length;
      return { name: from + 1 + (cuts[i + 1] ? '–' + Math.min(pool.length, cuts[i + 1]) : '+'), ktc, ours };
    })
    .filter(Boolean);
}
// Every position's price gap on this board, as shares and as dollars per team.
export function positionPrices(all) {
  const pool = all.filter((p) => p.t && p.k > 0),
    quote = ktcPricer(pool, modelDollars),
    total = add(pool, modelDollars);
  return ['QB', 'RB', 'WR', 'TE', 'PICK'].map((pos) => {
    const group = pool.filter((p) => p.p === pos),
      ours = add(group, modelDollars),
      ktc = add(group, (p) => quote(p.k));
    return { pos, name: pos === 'PICK' ? 'Picks' : pos, ours: ours / total, ktc: ktc / total, gap: (ours - ktc) / 12 };
  });
}
// A difference between two estimates isn't evidence that either side is right.
export const tierTable = (tiers) =>
  table(
    ['KTC rank', 'KTC $', 'Ours', 'Gap'],
    tiers.map((t) => row([t.name, usd(t.ktc), usd(t.ours), edgeCash(t.ours - t.ktc)])),
    'price-tiers',
  );

// One row per player, on one dollar scale: KTC's price, ours and the difference.
export function playerGaps(source, pos) {
  const quoted = source.assets.filter((p) => p.t && p.k > 0),
    quote = ktcPricer(quoted, modelDollars);
  // KTC prices picks by tier, the same rows as Draft's pick values.
  if (pos === 'PICK')
    return (source.dates.tiers || [])
      .filter((t) => t.k > 0 && Number.isFinite(t.t5))
      .map((t) => ({ p: { n: t.n, p: 'PICK' }, ours: 37 * t.t5, ktc: quote(t.k) }))
      .map((r) => ({ ...r, gap: r.ours - r.ktc }))
      .sort((a, b) => b.gap - a.gap);
  return source.assets
    .map((p, i) => ({ p, check: source.dates.checks?.[i], provisional: source.dates.provisional?.includes(i) }))
    .filter(({ p }) => p.t && p.k > 0 && p.p !== 'PICK' && (pos === 'All' || p.p === pos))
    .map((x) => {
      const ours = modelDollars(x.p),
        ktc = quote(x.p.k);
      return { ...x, ours, ktc, gap: ours - ktc };
    })
    .sort((a, b) => b.gap - a.gap);
}

// The review's short form: why he is out, or what to check.
function caution(note) {
  if (note.startsWith('Drafted early despite')) return 'Limited college receiving. Model may run high.';
  if (note.startsWith('Started ')) return 'Check job security';
  return note.split('. ')[0];
}

export function mountCurve(box, source) {
  if (!source?.assets.some((p) => p.t && p.k > 0 && p.p !== 'PICK')) {
    box.innerHTML =
      '<h2>Price gaps</h2><p class="take">Waiting for matching model and KTC prices. Try reloading.</p>';
    return;
  }
  const requested = location.hash.split('/')[2];
  const stale = Date.now() - Date.parse(source.dates.market) > 8 * 86400000;
  box.innerHTML = `<figcaption><h2>Price gaps</h2>
      <button type="button" class="text" data-all aria-controls="gap-list"></button></figcaption>
    <div class="choices" role="group" aria-label="Position">${tabs.map((p) => `<button type="button" data-curve="${p}">${tab(p)}</button>`).join('')}</div>
    <p class="take">Our lifetime price minus KTC $. ${stale ? '<strong>KTC quotes are over a week old.</strong>' :
      'Check <a href="#insights/signals">trade signals</a> for lineup fit and resale.'}</p>
    <div class="gap-list" id="gap-list"></div>
    <div class="curve-tiers"></div>`;
  const buttons = box.querySelectorAll('[data-curve]'),
    more = box.querySelector('[data-all]');
  let selected,
    all = false;
  function draw() {
    const rows = playerGaps(source, selected),
      top = Math.max(...rows.flatMap((r) => [r.ours, r.ktc])),
      max = [100, 200, 400, 600, 800, 1000, 1500, 2000].find((v) => v >= top) || top,
      x = (v) => ((100 * v) / max).toFixed(2) + '%';
    const line = (r) => {
      const note = sensitivity(priceCheck(source.assets, r.p)), flag = source.dates.rbFlags?.[r.p.n];
      const risk = r.provisional ? 'Provisional QB starts' : flag === 'high' ? 'Model may run high' :
        flag === 'low' ? 'Model may run low' : '';
      const [a, b] = [Math.min(r.ours, r.ktc), Math.max(r.ours, r.ktc)];
      const review = r.check ? `<small class="why">${esc(caution(r.check))}</small>` :
        r.p.s ? `<small>${esc(r.p.s === 'Sus' ? 'Suspended' : r.p.s)}</small>` : '';
      const context = [risk, note].filter(Boolean).join(' · ');
      return `<tr><th scope="row">${esc(r.p.n)}<small>${selected === 'All' ? r.p.p + ' · ' : ''}KTC ${usd(r.ktc)} · Ours ${usd(r.ours)}</small>${review}${context ? `<small>${context}</small>` : ''}</th>
        <td><span class="span" aria-hidden="true"><i style="left:${x(a)};width:${x(b - a)}"></i><b class="ktc" style="left:${x(r.ktc)}"></b><b class="ours" style="left:${x(r.ours)}"></b></span></td>
        <td class="${r.gap > 0 ? 'up' : 'down'}">${edgeCash(r.gap)}</td></tr>`;
    };
    const group = (name, list) => list.length
      ? `<tbody><tr class="group"><th scope="rowgroup" colspan="3">${name}</th></tr>${list.map(line).join('')}</tbody>`
      : '';
    const above = rows.filter((r) => r.gap >= 0.5),
      below = rows.filter((r) => r.gap <= -0.5).reverse(),
      cut = (list) => (all ? list : list.slice(0, FEW));
    const total = above.length + below.length;
    box.querySelector('.gap-list').innerHTML = total ? `<table class="gaps"><thead><tr><th scope="col">${selected === 'PICK' ? 'Pick' : 'Player'}</th>
      <th scope="col"><span class="key"><b class="ktc"></b>KTC <b class="ours"></b>Ours</span><span class="scale"><span>$0</span><span>${usd(max)}</span></span></th>
      <th scope="col">Gap</th></tr></thead>${group('We value more', cut(above))}${group('KTC values more', cut(below))}</table>` :
      hint(rows.length ? 'All prices agree within a dollar.' : 'No matching prices for this group.');
    more.hidden = Math.max(above.length, below.length) <= FEW;
    more.setAttribute('aria-expanded', String(all));
    more.textContent = all ? 'Show fewer' : `Show all ${total} gaps`;
  }
  function select(pos) {
    selected = pos;
    all = false;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.curve === pos));
    const hasRecord = source.record && !['All', 'PICK'].includes(pos);
    box.querySelector('.curve-tiers').innerHTML = pos === 'PICK'
      ? '<p class="take">Each tier covers four slots. We use past classes for 2028 and 2029. <a href="#draft/values">Pick values</a></p>'
      : `<details><summary>Average ${pos === 'All' ? 'price' : pos + ' price'} by KTC rank</summary>
        ${tierTable(priceTiers(pos, source.assets))}
        <p class="take">We compare the same players in each group. KTC $ includes its star premium and matches our total for all quoted players and picks.</p></details>` +
        (hasRecord ? `<details><summary>How past ${pos} gaps turned out</summary>
        <p class="take">December 2020–24, players only. The study required a gap of at least 20% and a price of $50 or more on either side. Today’s list allows smaller gaps and counts picks in the total.</p>
        ${['buy', 'sell'].map((side) => `<div class="group"><b>${side === 'buy' ? 'We valued more' : 'KTC valued more'}</b>
          <small>${pastCalls(source.record, side, pos)}</small></div>`).join('')}
        <p class="take">Our call held when the group’s return landed on our side of KTC’s price. Returns include replayed prizes and an estimate of remaining value. <a href="#insights">Market research</a></p></details>` : '');
    draw();
  }
  more.onclick = () => {
    all = !all;
    draw();
  };
  for (const b of buttons) {
    b.onclick = () => {
      const pos = b.dataset.curve;
      select(pos);
      // Keep the position when changing leagues without adding a Back step for every filter.
      history.replaceState(history.state, '', '#insights/positions' + (pos === 'All' ? '' : '/' + pos));
      routed = location.href;
    };
  }
  select(tabs.includes(requested) ? requested : 'All');
}
