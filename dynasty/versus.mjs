import { check } from './resale.mjs';
import { summary } from './resale-view.mjs';
// Us or KTC? How our disagreements turned out, December boards 2020–24. Numbers come from MaxPF's fit/versus_ktc.
// Quarterbacks split at their fourth season, where our price stops using a job forecast. Backs split after the draft's second round.
import { priceCheck, sensitivity, evidence, currentGaps } from './gap-check.mjs';
const plural = { QB: 'Veteran quarterbacks', 'young QB': 'Quarterbacks in years one to three', RB: 'Early-round backs', 'late RB': 'Backs drafted after round two', WR: 'Receivers', TE: 'Tight ends' };
const short = { QB: 'veteran QBs', RB: 'early-round RBs', 'late RB': 'later-round RBs' };
const halves = { QB: 'Year four on: ', 'young QB': 'Years one to three: ', RB: 'Rounds one and two: ', 'late RB': 'Later rounds: ' };
const verdicts = {
  trust: 'This group did better historically',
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

// The study's own line: 20% apart, with $50 or more at stake. who is his basis row: a quarterback's draft year, a back's pick.
export function callOf(doc, p, who) {
  if (!doc || p.p === 'PICK' || p.edge == null || (p.p === 'QB' && !who?.cls) || (p.p === 'RB' && !who)) return;
  const pos = p.p === 'QB' && who.cls > yrs[0] - 4 ? 'young QB' : p.p === 'RB' && !(who.pick <= 64) ? 'late RB' : p.p;
  const check = priceCheck(data.assets, p, doc.line);
  if (!check?.live || check.live !== check.players) return;
  const side = check.live;
  return doc.calls.find((c) => c.side === side && c.pos === pos);
}
const span = (n) => (n === 5 ? 'all five years' : n ? ['one', 'two', 'three', 'four'][n - 1] + ' of five years' : 'none of the five years');
// For a heading over one position's gaps. Quarterbacks and backs get a line for each group.
export const verdict = (doc, side, pos) => doc.calls.filter((c) => c.side === side && c.pos.endsWith(pos))
  .map((c) => (halves[c.pos] || '') + verdicts[c.status] + ' · We won ' + c.right + ' of 5 years').join('<br>');
export const tag = (c) => verdicts[c.status] + (c.status === 'trust' ? ', ' + c.right + ' of 5 years.' : '.');
export const past = (c) =>
  '<b>' + verdicts[c.status] + '.</b> ' + plural[c.pos] +
  (c.side === 'buy' ? ' we priced at least 20% above KTC' : ' KTC priced at least 20% above us') +
  ' returned ' + usd(c.returned) + ' on ' + usd(c.ktc) + ', ' + (c.side === 'buy' ? 'ahead in ' : 'behind in ') + span(c.right) + '.';

function chart(groups) {
  const all = groups.flatMap(([, calls]) => calls),
    top = Math.max(...all.flatMap((c) => [c.ktc, c.returned])),
    max = [200, 300, 400, 500, 600, 800, 1000].find((v) => v >= top) || top,
    x = (v) => ((100 * v) / max).toFixed(1) + '%';
  const line = (c) =>
    `<tr><th scope="row">${c.side === 'buy' ? 'Buy' : 'Sell'} ${short[c.pos] || c.pos + 's'}<small>KTC ${usd(c.ktc)} · Returned ${usd(c.returned)}</small></th>
    <td><span class="span" aria-hidden="true"><i style="left:${x(Math.min(c.ktc, c.returned))};width:${x(Math.abs(c.ktc - c.returned))}"></i><b class="ktc" style="left:${x(c.ktc)}"></b><b class="ours" style="left:${x(c.returned)}"></b></span></td>
    <td>${c.right} of 5</td></tr>`;
  return `<table class="gaps"><thead><tr><th scope="col">Our call</th>
    <th scope="col"><span class="key"><b class="ktc"></b>KTC <b class="ours"></b>Returned</span><span class="scale"><span>$0</span><span>${usd(max)}</span></span></th>
    <th scope="col">Years right</th></tr></thead>${groups
      .map(([name, calls]) => `<tbody>${name ? `<tr class="group"><th scope="colgroup" colspan="3">${name}</th></tr>` : ''}${calls.map(line).join('')}</tbody>`)
      .join('')}</table>`;
}

// Today's version of the trade: his own sell for an early-round back we like. The other manager gives up at most 5% more on KTC,
// and Colin's lineup has to gain.
function swaps(doc) {
  if (!data.comparable) return [];
  const who = (p) => data.evidence?.find((r) => r.n === p.n && r.p === p.p && r.o === p.o);
  const ready = (p, side) => {
    const c = p.reviewed && !p.check && p.flag !== 'high' && !p.provisional && (!p.s || p.s === 'Questionable') && callOf(doc, p, who(p));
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
        .map(b => {
          const swap = compare([give], [b], b.o);
          return { ...b, lineup: 37 * swap.mine, sale: check([give], [b], swap) };
        })
        .filter(b => b.lineup >= 1)
        .sort((a,b) => a.sale.rank - b.sale.rank);
      const get = fits.find((b) => !used.has(b.id));
      if (get) used.add(get.id);
      return { give, get, others: fits.filter((b) => b !== get && b.sale.us >= 1).slice(0, 3) };
    })
    .filter((s) => s.get)
    .slice(0, 3);
}
const today = (list) =>
  list.length
    ? '<h4>Even on KTC today · ' + link('insights/signals', 'Resale flags') + '</h4>' +
      (data.deadline ? hint('Trading closed after Week ' + data.deadline + '. Recheck roles and prices when trading reopens.') : '') +
      list
        .map(
          ({ give, get, others }) =>
            '<article><h5>' + action(label(give) + ' → ' + label(get), 'offer:' + give.id + ':' + get.id, 'text') + '</h5><p>' +
            'KTC ' + marketCash(give.k) + ' for ' + marketCash(get.k) + '. Ours ' + price(give.value) + ' for ' + price(get.value) +
            '. Your lineup gains ' + usd(get.lineup) + ' over five years. With ' + name(get.o) + '.' +
            (others.length ? ' Also ' + others.map(playerLink).join(', ') + '.' : '') +
            (give.p === 'QB' ? ' Check your QB cover first.' : '') +
            (sensitivity(priceCheck(data.assets, give)) ? ' The sell signal fades among players at the same position.' : '') +
            '</p>' + summary(get.sale) + '</article>',
        )
        .join('')
    : '';

export function card(doc) {
  const size = (c) => Math.abs(Math.log(c.returned / c.ktc)), of = (status) => doc.calls.filter((c) => c.status === status).sort((a, b) => size(b) - size(a));
  const t = doc.trade.WR, q = doc.trade.QB, two = doc.rounds, find = (side, pos) => doc.calls.find((c) => c.side === side && c.pos === pos), buy = find('buy', 'RB'), sell = find('sell', 'WR'), missed = two.missed.map(esc);
  const rest = [['KTC has done better', 'ktc'], ['Promising, not proven', 'mixed'], ['No clear edge', 'even'], ['Too few to judge', 'few']]
    .map(([title, status]) => [title, of(status)]).filter(([, calls]) => calls.length);
  return '<section class="us-ktc">' + head('Us or KTC?', link('insights/positions', 'Price gaps')) +
    '<h3>Early-round RBs gained ground against receivers.' + (q ? ' Check starting jobs before selling veteran quarterbacks.' : '') + '</h3>' +
    chart([['', of('trust')]]) +
    hint('December 2020–24 gaps of 20% or more. Returns include replayed prizes and remaining value through Week 15 of 2026. Early RBs went in NFL rounds 1–2.' + (q ? ' Veteran means year four on.' : '')) +
    evidence(doc.league) +
    '<details class="rb-comparison"><summary>Two backs at the same KTC price?</summary>' +
    hint('The back drafted in the first two NFL rounds did better on average. A few stars drove much of the difference.') +
    hint('He returned ' + usd(two.career[0]) + ' more, ahead in ' + span(two.career[1]) + ', regardless of our ranking. Check the player before selling. Our sell calls were right on ' + find('sell', 'RB').each + '% of those, but the misses were ' + missed.slice(0, 2).join(', ') + ' and ' + missed[2] + '.') + '</details>' +
    '<h3>WR for an early-round RB?</h3>' +
    hint('We compared an early-round back we liked with a receiver' + (q ? ' or veteran QB' : '') + ' we’d sell. At a similar KTC price, about ' + usd(10 * Math.round(t.price / 10)) + ', the back returned ' + usd(t.career[0]) + ' more' +
      (q ? ' than the receiver and ' + usd(q.career[0]) + ' more than the quarterback' : '') + ', ahead in ' + span(Math.min(t.career[1], q?.career[1] ?? 5)) +
      '. After one season he was already ' + usd(t.season[0]) + (q ? ' and ' + usd(q.season[0]) : '') + ' ahead, counting prizes and his new KTC price.') +
    '<div class="swaps">' + today(swaps(doc)) + '</div>' +
    currentGaps() +
    '<details class="other-calls"><summary>Our other calls and how we checked</summary>' + chart(rest) +
    hint('<b>How we valued the career.</b> Remaining value in the career chart is half our price and half KTC’s. So we also bought at KTC’s price, kept him one season and sold at KTC’s price. Early-round backs we’d buy did ' +
      buy.season[0] + '% better than the average player and receivers we’d sell ' + -sell.season[0] + '% worse, both in ' + span(Math.min(buy.season[1], sell.season[1])) +
      '. With plain fantasy points in place of our prize money, it was ' + buy.season[2] + '% and ' + -sell.season[2] + '%.') +
    hint('<b>Don’t bank on one.</b> Only ' + buy.each + '% of those backs beat their KTC price. A few big ones carry the average.') +
    hint('<b>It’s mostly the kind of player.</b> Any early-round back returned ' + usd(t.any[0]) + ' more than any receiver at the same KTC price. Backs drafted later returned ' + usd(t.late[0]) + ' more.') +
    hint('<b>Is it just backs having a moment?</b> Partly. With prizes split between positions the way they were in 2015–19, the receiver trade makes ' + usd(doc.held[0]) + ' instead of ' + usd(t.career[0]) + ', ahead in ' + span(doc.held[1]) + '.') +
    hint('<b>Stars carry it.</b> Without the three best backs, the early-round edge between two backs falls to ' + usd(two.rest) + '. The same test found nothing for receivers or tight ends.') +
    hint('<b>Timing matters.</b> KTC tends to come our way. By late August the same trade cost ' + doc.waiting['August 28'][0] + '% more on average, and more in ' + span(doc.waiting['August 28'][1]) +
      '. Trades made in August still returned ' + usd(t.august[0]) + ' more.') +
    hint('<b>The catch.</b> We settled on these calls after seeing the results, and from 2012 to 2015 draft round made no difference at our prices. 2026 will be the first fresh test.') +
    '</details></section>';
}
