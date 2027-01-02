// Load the pick tables only on Draft.
import { differs } from './breakdown.mjs';
// How past disagreements with the rankings turned out, from MaxPF's fit/ktc/rookie_classes/differs.py.
const past = await read('differs.json').catch(() => null);
export function draft() {
  const selectYear =
    '<div class="filters year">' +
    yrs.slice(0, 3).filter(y => assets.some(p => p.season === y)).map((y) => pill('yr:' + y, y, state.yr === y)).join('') +
    '</div>';
  const nav =
    title('Draft') +
    tabs([
      ['', 'My picks'],
      ['rookies', 'Board'],
      ['odds', 'At my pick'],
      ['practice', 'Practice'],
      ['classes', 'Classes'],
      ['values', 'Pick values'],
      ['research', 'Research'],
    ], ' draft-tabs');
  if (data.room) return nav + '<div id="room">' + data.room.html() + '</div>';
  if (sub === 'values') {
    const tiers = data.tiers
      .filter((t) => t.n.startsWith(state.yr))
      .sort((a, b) => a.n.match(/\d(?=\w+$)/)[0] - b.n.match(/\d(?=\w+$)/)[0] || b.k - a.k);
    return (
      nav +
      head('Market by pick range', selectYear) +
      table(
        ['Pick', 'Lifetime', 'KTC $', 'Gap'],
        tiers.map((t) => row([t.n.slice(5), price(37 * t.t5), marketCash(t.k), edgeCash(edgeOf(37 * t.t5, t.k))])),
      ) +
      hint(
        (state.yr === 2029 ? 'Generic-class estimates through 2033. Each tier covers four slots. Your pick averages all 12. ' :
          'Five career-adjusted seasons per pick through ' + (state.yr + 4) + '. ') +
          'Discounted 8% a year to 2027. KTC $ includes KTC’s star premium. Gap is our price minus KTC $. ' +
          action('Read the gap', 'method', 'text'),
      ) +
      (data.returns ? '<div id="returns"></div>' : '')
    );
  }
  if (!data.matched) return nav + pendingPicks() + hint(link('league/order', 'Draft order and slot odds'));
  const my = mine()
    .filter((p) => p.season === state.yr)
    .sort((a, b) => a.x.localeCompare(b.x));
  return (
    nav +
    head('My draft capital', selectYear) +
    hint(
      (state.yr === 2029 ? 'Generic-class estimate' :
        link('league/order/' + (state.yr === data.season.season + 1 ? 'now' : 'next'), 'Draft order and slot odds')) +
      ' / ' + link('draft/values/' + state.yr, 'Compare tiers'),
    ) +
    table(
      [state.yr === 2029 ? 'Round' : 'Slot', 'Original team', 'Model', 'KTC $', 'Gap'],
      my
        .map((p) =>
          row([
            action(p.generic ? 'R' + p.rd : p.x + (p.fixed ? '' : '*'), 'player:' + p.id, 'text'),
            p.frm === me ? 'Yours' : name(p.frm),
            price(p.value),
            marketCash(p.k),
            edgeCash(p.edge),
          ]),
        )
        .concat([row([my.length + ' picks', 'Total', usd(add(my, (p) => p.value)), '', ''])]),
      'picks',
    ) +
    hint(
      (state.yr === 2029
        ? 'Trade prices average all 12 slots. Lineups use the original team’s projected strength in 2028. KTC shows the Mid quote where available. Tap a round for its value through 2033. '
        : '* Projected. Tap a slot for odds and practice. KTC quotes its tier. ') +
      'Lifetime prices use five career-adjusted seasons, discounted to 2027. Gap is our price minus KTC $. ' +
      action('Read the gap', 'method', 'text'),
    ) +
    (state.yr === 2027 && my.length ? shortlist(my) + gaps() : hint(link('draft/rookies/current', 'See the 2027 rookie board')))
  );
}

// The rookies our price likes and dislikes most, against the pick each one is ranked at.
function gaps() {
  // Every exact slot. The picks teams own only cover the slots they're projected at.
  const slots = new Map((data.slots || []).map((worth, i) => [i + 1, worth]));
  const all = differs(data.rook, slots);
  if (all.length < 10) return '';
  const line = ({ a, worth, gap, why }) =>
    row([
      action(pos(a.p) + esc(a.n), 'rookie:' + data.rook.indexOf(a), 'text') + '<small>' + why + '</small>',
      price(a.value),
      price(worth) + '<small>' + Math.ceil(a.cons / 12) + '.' + String(((a.cons - 1) % 12) + 1).padStart(2, '0') + '</small>',
      edgeCash(gap),
    ]);
  const group = (label, some) => '<tr><th colspan="4" scope="rowgroup">' + label + '</th></tr>' + some.map(line).join('');
  const { higher, lower } = past?.[key] || {};
  return (
    head('Where we differ from the rankings') +
    (higher
      ? hint(
          'Archived study (' + past.first + '–' + past.last + ') used actual NFL picks and earlier tight end inputs. ' +
            'Each year the four rookies we liked most above their rankings returned $' + higher.returned +
            ' each on picks worth $' + higher.pick + '. The four we liked least returned $' + lower.returned +
            ' on picks worth $' + lower.pick + '. The 2027 prices below use projected NFL picks and updated tight end inputs.',
        )
      : '') +
    table(
      ['Main reason', 'Ours', 'His pick', 'Gap'],
      [group('We’re higher', all.slice(0, 4)), group('We’re lower', all.slice(-4).reverse())],
      'differs',
    ) +
    hint('His pick is what the slot he’s ranked at is worth to us. Tap a name for every step of his price.')
  );
}

// Show a draft-room scenario, without treating consensus as availability odds.
function shortlist(my) {
  const target = my.find((p) => assetRef(p) === state.mockPick) || my[0];
  const slot = (target.rd - 1) * data.teams.length + Number(target.x.split('.')[1]);
  const unranked = data.rook.filter(p => p.cons == null).sort((a,b) => b.value - a.value)[0];
  const available = data.rook
    .filter((p) => p.cons >= slot)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);
  return (
    head(
      'By consensus',
      select(
        'projected',
        'Pick for rookie preview',
        my.map((p) => [assetRef(p), p.x + (p.fixed ? '' : '*')]),
        assetRef(target),
      ) + link('draft/rookies/current', 'All rankings'),
    ) +
    hint(link('draft/odds/' + target.rd + '-' + target.frm, 'Who reaches ' + target.x + '?') + ' · ' +
      link('draft/practice/' + slot, 'Practice this pick')) +
    hint(
      'Best among ranked players if earlier picks follow ' +
        shortDate(data.consensus) +
        ' consensus. Ranks are consensus, not availability odds.',
    ) +
    table(
      ['Rank', 'Player', 'Trade PAR', 'Model'],
      available.map((p) =>
        row([
          p.cons,
          action(pos(p.p) + esc(p.n), 'rookie:' + data.rook.indexOf(p), 'text'),
          val(p.par, 1),
          price(p.value),
        ]),
      ),
      'preview',
    ) + (unranked && unranked.value > (available[2]?.value || 0)
      ? hint('No mock rank. Check if ' + action(esc(unranked.n), 'rookie:' + data.rook.indexOf(unranked), 'text') +
          ' (' + price(unranked.value) + ') is still available.') : '')
  );
}
