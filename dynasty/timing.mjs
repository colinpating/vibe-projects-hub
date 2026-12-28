// When KTC's prices move in the offseason, and whose it gets wrong after a change of teams.
// Numbers come from MaxPF's fit/versus_ktc (timing.py and own_team.py), inside versus-*.json.
import { callOf, settled } from './versus.mjs';
import { current } from './resale.mjs';
const names = { RB: 'Backs', WR: 'Receivers', TE: 'Tight ends', QB: 'Quarterbacks' };
const heads = ['Late March', 'Before the draft', 'After the draft', 'Late August'];
const dates = { '01-05': 'early January', '02-15': 'mid-February', '03-20': 'late March', '04-20': 'just before the NFL draft', '05-10': 'just after the NFL draft', '07-01': 'early July', '08-01': 'early August', '08-28': 'late August' };
const stages = { '1-3': 'with one to three seasons', '4-6': 'with four to six seasons', '7+': 'with seven or more seasons' };
const signed = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x) + '%';
const all = (n, total) => (n === total ? 'all ' + { 5: 'five', 6: 'six' }[total] : n + ' of ' + total);

export function card(doc) {
  const t = doc?.timing;
  if (!t) return '';
  // Tinted when all but one of the years moved the same way.
  const cell = ([change, up]) => {
    const kind = up >= t.years - 1 ? 'rise' : up <= 1 ? 'fall' : 'mixed';
    return `<td class="${kind}" style="--d:${Math.abs(change)}">${signed(change)}</td>`;
  };
  const [sell, sold] = doc.drift['sell WR'], [buy] = doc.drift['buy RB'];
  const lost = (x) => Math.round(100 - 100 * x) + '%';
  const { rookie, late, years } = t.season, each = (o) => ['RB', 'WR', 'TE', 'QB'].map((p) => o[p][0]);
  return '<section class="when">' + head('When to trade') +
    '<h3>Selling a back? Do it in January.</h3>' +
    hint('Change in KTC’s price for the same players since early January. No games are played in between, so this is timing alone.') +
    '<table><thead><tr><th scope="col">Position</th>' + heads.map((h) => '<th scope="col">' + h + '</th>').join('') + '</tr></thead><tbody>' +
    Object.entries(names).map(([p, name]) => '<tr><th scope="row">' + name + '</th>' + t.change[p].map(cell).join('') + '</tr>').join('') + '</tbody></table>' +
    hint('Averages of six offseasons, 2021–26. Shaded when at least five of the six moved that way. Backs were down by May every time.') +
    hint('<b>Sell before you buy.</b> The receivers Desk would sell lost ' + lost(sell) + ' by late August, lower in ' + all(sold, 5) +
      ' years. The early-round backs it would buy lost ' + lost(buy) + ', so waiting on one of them saves little.') + movers(doc) +
    '<details><summary>During the season, and how we measured</summary>' +
    hint('From late August to early January, rookies gained. Backs rose ' + rookie.RB[0] + '%, receivers ' + rookie.WR[0] + '%, tight ends ' + rookie.TE[0] +
      '% and quarterbacks ' + rookie.QB[0] + '%. Players in year seven or later lost ' + Math.min(...each(late).map(Math.abs)) + '% to ' +
      Math.max(...each(late).map(Math.abs)) + '%. That covers ' + { 5: 'five', 6: 'six' }[years] + ' seasons.') +
    hint('We followed KTC’s 250 most expensive players from January 5, in KTC $, and kept the ones who washed out. Rookies join the list each spring, which pushes every veteran down a little. In a swap, compare the two sides.') +
    hint('We picked these dates after seeing the prices. Rookie picks have only three years of history and no steady pattern.') +
    '</details></section>';
}

const cents = (x) => (x < 0.995 ? Math.round(100 * x) + '¢' : '$' + x.toFixed(2));
// Players no longer with their first NFL team, bought at KTC's December price and sold back at KTC's price a year later.
function movers(doc) {
  if (!doc.moved) return '';
  // Names need this week's prices, a sell call of the site's own and nothing left to check, so the card never argues with another page.
  const sells = (r) => {
    const a = r.p !== 'QB' && r.steps?.why?.[0] && assets.find((x) => x.n === r.n && x.p === r.p && x.o === r.o);
    return a && settled(a) && callOf(doc, a, r)?.side === 'sell' ? a : null;
  };
  const gone = current(data) ? data.evidence.map(sells).filter(Boolean).sort((a, b) => b.k - a.k) : [];
  const some = (list) => list.slice(0, 5).map(playerLink).join(', ');
  const yours = gone.filter((a) => a.o === me), theirs = gone.filter((a) => a.o !== me && data.teams[a.o]);
  return '<details class="moved"><summary>KTC pays too much for players who changed teams</summary>' +
    hint('What each group was worth a year later per $1 of KTC’s December price, counting that season’s prizes and a sale at KTC’s new price.') +
    '<table><thead><tr><th scope="col">Position</th><th scope="col">Left first team</th><th scope="col">Everyone else</th><th scope="col">Years behind</th></tr></thead><tbody>' +
    ['WR', 'TE', 'RB', 'QB'].map((p) => [p, ...doc.moved[p]]).map(([p, left, rest, behind]) => '<tr><th scope="row">' + names[p] + '</th><td>' + cents(left) + '</td><td>' + cents(rest) +
      '</td><td>' + behind + ' of 5</td></tr>').join('') + '</tbody></table>' +
    hint('December 2020–24. Quarterbacks were priced about right. Our own prices already mark all of them down.') +
    (yours.length ? hint('<b>Yours to shop:</b> ' + some(yours)) : '') + (theirs.length ? hint('<b>Don’t pay KTC’s price for:</b> ' + some(theirs)) : '') + '</details>';
}

// One line for a player's page: when players like him usually cost most and least. who is his basis row.
export function note(doc, p, who) {
  const t = doc?.timing, came = who?.cls || who?.entry;
  if (!t || p.p === 'PICK' || !(came > 0) || came >= yrs[0]) return '';
  const played = yrs[0] - came, stage = played <= 3 ? '1-3' : played <= 6 ? '4-6' : '7+';
  const [high, low, gap, years] = t.best[p.p][stage];
  if (years < t.years - 1) return '';
  const [first, move, last] = high < low ? ['most', -gap + '% less', [high, low]] : ['least', Math.round(100 / (1 + gap / 100) - 100) + '% more', [low, high]];
  const at = (word, day) => (dates[day].startsWith('just') ? '' : word + ' ') + dates[day];
  return '<b>KTC timing.</b> ' + names[p.p] + ' ' + stages[stage] + ' usually cost ' + first + ' ' + at('in', last[0]) + ' and ' + move + ' ' + at('by', last[1]) +
    '. That held in ' + all(years, t.years) + ' offseasons.';
}
