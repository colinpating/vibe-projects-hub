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
const FEW = 8;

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
      return { name: from + 1 + (cuts[i + 1] ? '–' + cuts[i + 1] : '+'), ktc, ours, ratio: ours / ktc };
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
// Within 15% counts as fair. Past years moved about that much either way.
export const verdict = (r) => (r > 1.15 ? 'cheap' : r < 0.85 ? 'expensive' : 'fairly priced');
export const tierTable = (tiers) =>
  table(
    ['KTC rank', 'KTC $', 'Our price', 'KTC is'],
    tiers.map((t) => row([t.name, usd(t.ktc), usd(t.ours), verdict(t.ratio)])),
    'price-tiers',
  );

function takeaway(pos, tiers) {
  const first = tiers[0],
    last = tiers.at(-1),
    kind = pos === 'All' ? 'players' : pos + 's';
  if (tiers.length < 2) return 'Not enough prices to compare.';
  return verdict(first.ratio) === verdict(last.ratio)
    ? `KTC’s top 12 ${kind} and its depth are both ${verdict(first.ratio)}.`
    : `KTC’s top 12 ${kind} are ${verdict(first.ratio)}. Those ranked ${last.name} are ${verdict(last.ratio)}.`;
}

// One row per player, on one dollar scale: KTC's price, ours and the difference.
export function playerGaps(source, pos) {
  const quoted = source.assets.filter((p) => p.t && p.k > 0),
    quote = ktcPricer(quoted, modelDollars);
  // KTC prices picks by tier, the same rows as Draft's pick values.
  if (pos === 'PICK')
    return source.dates.tiers
      .map((t) => ({ p: { n: t.n, p: 'PICK' }, ours: 37 * t.t5, ktc: quote(t.k) }))
      .map((r) => ({ ...r, gap: r.ours - r.ktc }))
      .sort((a, b) => b.gap - a.gap);
  return source.assets
    .map((p, i) => ({ p, check: source.dates.checks?.[i] }))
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
  const [first, second] = note.replace(/\.$/, '').split('. ');
  return /^(On reserve|Reported out)/.test(first) || !second ? first : second;
}

export function mountCurve(box, source) {
  if (!source?.assets.some((p) => p.t && p.k > 0 && p.p !== 'PICK')) {
    box.innerHTML =
      '<h2>Price gaps</h2><p class="take">Waiting for matching model and KTC prices. Try reloading.</p>';
    return;
  }
  const requested = location.hash.split('/')[2];
  box.innerHTML = `<figcaption><h2>Price gaps</h2><span>KTC ${shortDate(source.dates.market)}</span></figcaption>
    <div class="choices" role="group" aria-label="Position">${tabs.map((p) => `<button type="button" data-curve="${p}">${tab(p)}</button>`).join('')}</div>
    <div class="gap-list"></div>
    <button type="button" class="text" data-all></button>
    <p class="take">Gap is our price minus KTC $. <span data-caution></span> KTC $ includes the star premium from KTC’s trade calculator. We scale it so all players and picks together match our total.</p>
    <p class="take"><strong></strong></p>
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
      const note = sensitivity(priceCheck(source.assets, r.p));
      const [a, b] = [Math.min(r.ours, r.ktc), Math.max(r.ours, r.ktc)];
      return `<tr><th scope="row">${esc(r.p.n)}<small>${selected === 'All' ? r.p.p + ' · ' : ''}KTC ${usd(r.ktc)} · Ours ${usd(r.ours)}</small>${note ? `<small class="why">${note}</small>` : ''}${r.check ? `<small class="why">${esc(caution(r.check))}</small>` : ''}</th>
        <td><span class="span" aria-hidden="true"><i style="left:${x(a)};width:${x(b - a)}"></i><b class="ktc" style="left:${x(r.ktc)}"></b><b class="ours" style="left:${x(r.ours)}"></b></span></td>
        <td class="${r.gap > 0 ? 'up' : 'down'}">${edgeCash(r.gap)}</td></tr>`;
    };
    const group = (name, list, side) => {
      const past = source.record && ['QB', 'RB', 'WR', 'TE'].includes(selected) ? pastCalls(source.record, side, selected) : '';
      return list.length
        ? `<tbody><tr class="group"><th scope="colgroup" colspan="3">${name}${past ? `<small>${past}</small>` : ''}</th></tr>${list.map(line).join('')}</tbody>`
        : '';
    };
    const above = rows.filter((r) => r.gap >= 0.5),
      below = rows.filter((r) => r.gap <= -0.5).reverse(),
      cut = (list) => (all ? list : list.slice(0, FEW));
    box.querySelector('.gap-list').innerHTML = `<table class="gaps"><thead><tr><th scope="col">${selected === 'PICK' ? 'Pick' : 'Player'}</th>
      <th scope="col"><span class="key"><b class="ktc"></b>KTC <b class="ours"></b>Ours</span><span class="scale"><span>$0</span><span>${usd(max)}</span></span></th>
      <th scope="col">Gap</th></tr></thead>${group('We value more', cut(above), 'buy')}${group('KTC charges more', cut(below), 'sell')}</table>`;
    const total = above.length + below.length;
    more.hidden = Math.max(above.length, below.length) <= FEW;
    more.textContent = all ? 'Show the biggest gaps' : `Show all ${total} ${selected === 'PICK' ? 'pick tiers' : 'players'}`;
  }
  function select(pos) {
    selected = pos;
    all = false;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.curve === pos));
    const tiers = priceTiers(pos, source.assets);
    const picks = pos === 'PICK';
    box.querySelector('.take strong').textContent = picks ? '' : takeaway(pos, tiers);
    box.querySelector('[data-caution]').innerHTML = picks
      ? 'We price 2028 and 2029 from an average of past classes. <a href="#draft/values">See how past picks did</a>.'
      : 'A big gap can mean our forecast is wrong, so check his role and health first.' + (source.record ? ' <a href="#insights">See which gaps to trust</a>.' : '');
    box.querySelector('.curve-tiers').innerHTML = picks ? '' : tierTable(tiers);
    draw();
  }
  more.onclick = () => {
    all = !all;
    draw();
    if (!all) box.scrollIntoView();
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
