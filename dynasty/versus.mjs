// Us or KTC? How our disagreements turned out, December boards 2020–24. Numbers come from MaxPF's fit/versus_ktc.
// Quarterbacks split at their fourth season, where our price stops using a job forecast.
const plural = { QB: 'Veteran quarterbacks', 'young QB': 'Quarterbacks in years one to three', RB: 'Backs', WR: 'Receivers', TE: 'Tight ends' };
const verdicts = {
  trust: 'We’ve been right on these',
  ktc: 'KTC has done better on these',
  mixed: 'Promising, not proven',
  even: 'No clear edge on these',
  few: 'Too few to judge',
};

export async function versus(league) {
  const doc = await read('../dynasty/versus-' + league + '.json' + marketBuild);
  if (doc.schema !== 1 || doc.league !== league) throw Error('Record format mismatch');
  const calls = doc.calls.map(([side, pos, n, ktc, returned, years, each, season, status]) => ({
    side, pos, n, ktc, returned, each, season, status, right: add(years, (x) => x),
  }));
  return { ...doc, calls };
}

// The study's own line: 20% apart, with $50 or more at stake. Only a quarterback needs his draft year.
export function callOf(doc, p, drafted) {
  if (!doc || p.p === 'PICK' || p.edge == null || (p.p === 'QB' && !drafted)) return;
  const pos = p.p === 'QB' && drafted > yrs[0] - 4 ? 'young QB' : p.p;
  const ktc = p.value - p.edge;
  if (Math.max(p.value, ktc) < 50) return;
  const side = p.value >= doc.line * ktc ? 'buy' : ktc >= doc.line * p.value ? 'sell' : '';
  return doc.calls.find((c) => c.side === side && c.pos === pos);
}
const span = (n) => (n === 5 ? 'all five years' : n ? ['one', 'two', 'three', 'four'][n - 1] + ' of five years' : 'none of the five years');
// For a heading over one position's gaps. Quarterbacks get a line for each age group.
export const verdict = (doc, side, pos) => doc.calls.filter((c) => c.side === side && c.pos.endsWith(pos))
  .map((c) => (pos === 'QB' ? (c.pos === 'QB' ? 'Year four on: ' : 'Years one to three: ') : '') + verdicts[c.status] + ' · We won ' + c.right + ' of 5 years').join('<br>');
export const tag = (c) => verdicts[c.status] + (c.status === 'trust' ? ', ' + c.right + ' of 5 years.' : '.');
export const past = (c) =>
  '<b>' + verdicts[c.status] + '.</b> ' + plural[c.pos] +
  (c.side === 'buy' ? ' we priced this far above KTC' : ' KTC priced this far above us') +
  ' returned ' + usd(c.returned) + ' on ' + usd(c.ktc) + ', ' + (c.side === 'buy' ? 'ahead in ' : 'behind in ') + span(c.right) + '.';

function chart(groups) {
  const all = groups.flatMap(([, calls]) => calls),
    top = Math.max(...all.flatMap((c) => [c.ktc, c.returned])),
    max = [200, 300, 400, 500, 600, 800, 1000].find((v) => v >= top) || top,
    x = (v) => ((100 * v) / max).toFixed(1) + '%';
  const line = (c) =>
    `<tr><th scope="row">${c.side === 'buy' ? 'Buy' : 'Sell'} ${c.pos === 'QB' ? 'veteran ' : ''}${c.pos}s<small>KTC ${usd(c.ktc)} · Returned ${usd(c.returned)}</small></th>
    <td><span class="span" aria-hidden="true"><i style="left:${x(Math.min(c.ktc, c.returned))};width:${x(Math.abs(c.ktc - c.returned))}"></i><b class="ktc" style="left:${x(c.ktc)}"></b><b class="ours" style="left:${x(c.returned)}"></b></span></td>
    <td>${c.right} of 5</td></tr>`;
  return `<table class="gaps"><thead><tr><th scope="col">Our call</th>
    <th scope="col"><span class="key"><b class="ktc"></b>KTC <b class="ours"></b>Returned</span><span class="scale"><span>$0</span><span>${usd(max)}</span></span></th>
    <th scope="col">Years right</th></tr></thead>${groups
      .map(([name, calls]) => `<tbody>${name ? `<tr class="group"><th scope="colgroup" colspan="3">${name}</th></tr>` : ''}${calls.map(line).join('')}</tbody>`)
      .join('')}</table>`;
}

// Today's version of the trade: his own sell for a back we like. The other manager gives up at most 5% more on KTC,
// and Colin's lineup has to gain.
function swaps(doc) {
  if (!data.comparable) return [];
  const drafted = (p) => data.evidence?.find((r) => r.n === p.n && r.p === p.p && r.o === p.o)?.cls;
  const ready = (p, side) => {
    const c = p.reviewed && !p.check && p.flag !== 'high' && !p.provisional && (!p.s || p.s === 'Questionable') && callOf(doc, p, drafted(p));
    return c && c.side === side && c.status === 'trust';
  };
  const backs = assets.filter((p) => p.o !== me && p.p === 'RB' && ready(p, 'buy')).sort((a, b) => b.value - a.value);
  const used = new Set();
  return mine()
    .filter((p) => ready(p, 'sell'))
    .sort((a, b) => a.edge - b.edge)
    .map((give) => {
      const fits = backs
        .filter((b) => b.k <= 1.05 * give.k && b.value - b.edge >= 0.85 * (give.value - give.edge))
        .map((b) => ({ ...b, lineup: 37 * compare([give], [b], b.o).mine }))
        .filter((b) => b.lineup >= 1);
      const get = fits.find((b) => !used.has(b.id));
      if (get) used.add(get.id);
      return { give, get, others: fits.filter((b) => b !== get).slice(0, 3) };
    })
    .filter((s) => s.get)
    .slice(0, 3);
}
const today = (list) =>
  list.length
    ? '<h4>Even on KTC today</h4>' +
      (data.deadline ? hint('Trading closed after Week ' + data.deadline + '. Offer these when it reopens. The same trade has usually cost more by August.') : '') +
      list
        .map(
          ({ give, get, others }) =>
            '<article><h5>' + action(label(give) + ' → ' + label(get), 'offer:' + give.id + ':' + get.id, 'text') + '</h5><p>' +
            'KTC ' + marketCash(give.k) + ' for ' + marketCash(get.k) + '. Ours ' + price(give.value) + ' for ' + price(get.value) +
            '. Your lineup gains ' + usd(get.lineup) + ' over five years. With ' + name(get.o) + '.' +
            (others.length ? ' Also ' + others.map(playerLink).join(', ') + '.' : '') +
            (give.p === 'QB' ? ' Check your QB cover first.' : '') +
            '</p></article>',
        )
        .join('')
    : '';

export function card(doc) {
  const of = (status) => doc.calls.filter((c) => c.status === status).sort((a, b) => b.right - a.right || b.n - a.n);
  const sells = of('trust').filter((c) => c.side === 'sell').map((c) => plural[c.pos].toLowerCase());
  const t = doc.trade.WR, q = doc.trade.QB, buy = doc.calls.find((c) => c.side === 'buy' && c.pos === 'RB'), sell = doc.calls.find((c) => c.side === 'sell' && c.pos === 'WR');
  const rest = [['KTC has done better', 'ktc'], ['Promising, not proven', 'mixed'], ['No clear edge', 'even'], ['Too few to judge', 'few']]
    .map(([title, status]) => [title, of(status)]).filter(([, calls]) => calls.length);
  return '<section class="us-ktc">' + head('Us or KTC?', link('insights/positions', 'Price gaps')) +
    '<h3>Trust us on backs to buy and on ' + sells.join(' and ') + ' to sell.</h3>' +
    chart([['', of('trust')]]) +
    hint('Players we priced 20% or more away from KTC, every December from 2020 to 2024. Returned is what they’ve won since plus what they’re worth today.' + (q ? ' Veteran means year four or later.' : '')) +
    '<h3>Send a receiver ' + (q ? 'or veteran quarterback ' : '') + 'we’d sell for a back we’d buy at the same KTC price.</h3>' +
    hint('On about ' + usd(10 * Math.round(t.price / 10)) + ', the back returned ' + usd(t.career[0]) + ' more' +
      (q ? ' than the receiver and ' + usd(q.career[0]) + ' more than the quarterback' : '') + ', ahead in ' + span(Math.min(t.career[1], q?.career[1] ?? 5)) +
      '. After one season he was already ' + usd(t.season[0]) + (q ? ' and ' + usd(q.season[0]) : '') + ' ahead, counting prizes and his new KTC price.') +
    '<div class="swaps">' + today(swaps(doc)) + '</div>' +
    '<details><summary>Our other calls and how we checked</summary>' + chart(rest) +
    hint('<b>Is it just our numbers?</b> Above, what a player is worth today is half our price and half KTC’s. So we also bought at KTC’s price, kept him one season and sold at KTC’s price. Backs did ' +
      buy.season[0] + '% better than the average player and receivers ' + -sell.season[0] + '% worse, both in ' + span(Math.min(buy.season[1], sell.season[1])) +
      '. With plain fantasy points in place of our prize money, it was ' + buy.season[2] + '% and ' + -sell.season[2] + '%.') +
    hint('<b>Don’t bank on one.</b> Only ' + buy.each + '% of those backs beat their KTC price. A few big ones carry the average.') +
    hint('<b>It’s mostly the position.</b> Any back returned ' + usd(t.any[0]) + ' more than any receiver at the same KTC price. Picking with our prices added the rest.') +
    hint('<b>Don’t wait.</b> KTC tends to come our way. By late August the same trade cost ' + doc.waiting['August 28'][0] + '% more on average, and more in ' + span(doc.waiting['August 28'][1]) +
      '. Trades made in August still returned ' + usd(t.august[0]) + ' more.') +
    hint('<b>The catch.</b> We settled on these calls after seeing the results. 2026 will be the first fresh test.') +
    '</details></section>';
}
