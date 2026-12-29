import studies from './trade-evidence.mjs';
import { categories } from './history.mjs';
import { priceTiers, tierTable, positionPrices } from './curves.mjs';
import { card as versusCard, past } from './versus.mjs';
import { card as timingCard } from './timing.mjs';
// Loaded only on Insights. Use the Desk shell's table, sheet and SVG helpers.
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('insights.css' + new URL(import.meta.url).search, import.meta.url);
await new Promise((resolve, reject) => {
  css.onload = resolve;
  css.onerror = reject;
  document.head.append(css);
});
const titles = {
  depth: 'WRs ranked 13th and lower',
  D: 'Superflex QBs aged 30+',
  TE: 'Tight ends',
  G: 'April firsts',
  QB: 'Quarterbacks in 1QB',
  swap: 'WR to RB',
};

const advice = {
  depth: ['Protect your starters. Only explore deals with teams short at WR.', 'Keep a potential target leader. Ask for draft capital on the rest.'],
  D: ['Keep two starters. Check job security before paying for a third.', 'Ask a QB-short contender for a pick while the job is secure.'],
  TE: ['Start the TE earning targets. A full point per catch rewards volume.', 'Keep a young route runner. Pass on paying extra for a backup.'],
  G: ['Only move the pick for a weekly starter.', 'Wait for draft demand. Keep the pick if offers stall.'],
  QB: ['Check the gap to your starter before paying for depth.', 'Keep a secure starter unless a buyer pays for several seasons.'],
  swap: ['Check goal-line roles before giving up a receiver.', 'Keep the WR over a short-term committee back.'],
};

const available = p => !p.check && !p.s && !p.flag && !p.provisional;
function candidates(code) {
  return data.comparisons[code].filter(r => !assets[r.asset].check && !r.comparison?.peers.some(i => assets[i].check)).map((r) => ({ ...r, p: assets[r.asset] }));
}
function focus(code) {
  const list = candidates(code);
  const ready = list.filter((r) => r.comparison && available(r.p));
  const high = ['TE', 'QB'].includes(code);
  if (code === 'swap') return ready.filter((r) => r.p.p === 'WR' && r.comparison.gap < 0)
    .sort((a, b) => a.comparison.gap - b.comparison.gap)[0];
  return ready.sort((a, b) => high ? b.comparison.gap - a.comparison.gap : a.comparison.gap - b.comparison.gap)[0] || list.find(r => available(r.p));
}
function readout(code, r) {
  if (!r) {
    if (code === 'D') {
      const oldest = mine().filter((p) => !p.check && p.p === 'QB' && p.age).sort((a, b) => b.age - a.age)[0];
      if (oldest && oldest.age < 30) return 'No match. ' + esc(oldest.n) + ' is your oldest at ' + oldest.age.toFixed(1) + '.';
    }
    return candidates(code).length ? 'No clear comparison at current prices.' : 'No eligible player on your roster.';
  }
  const tag = r.rank ? 'KTC WR' + r.rank : r.p.p === 'PICK' ? 'pick' : r.p.p;
  const signed = r.comparison ? price(Math.abs(r.comparison.gap)) +
    (r.comparison.gap < 0 ? ' below ' : ' above ') + r.comparison.peers.length + ' similar-price alternatives' : 'No comparison';
  return '<b>' + label(r.p) + '</b> ' + tag + ' ' + signed;
}
export function fit(code) {
  const refs = {
    depth: 'players outside the WR13-and-below group',
    D: 'players outside the older QB group',
    TE: 'non-TE players',
    G: 'players at today’s projected pick price',
    QB: 'non-QBs',
    swap: 'the other position, WR against RB or RB against WR',
  };
  const featured = focus(code);
  const list = candidates(code).sort((a, b) => Number(b.asset === featured?.asset) - Number(a.asset === featured?.asset));
  const rows = list.map(({ p, rank, eligible, comparison }) => row([
    action(label(p), 'player:' + p.id, 'text') + '<br><small>' + esc([rank ? 'KTC WR' + rank : p.p, p.s, !available(p) && 'Review only', !eligible && 'Outside top 180'].filter(Boolean).join(' / ')) + '</small>',
    price(p.value),
    comparison ? result(comparison.gap) : '—',
    comparison?.peers.length ?? '—',
  ]));
  const warn = {
    depth: 'Ask a manager short on receivers who expects a bigger role. Don’t sell a starter at a discount just because of his rank.',
    D: 'The cutoff uses current age. Recheck in August, when the historical comparison starts.',
    TE: 'Check routes and targets. The provisional TE blend counts blocking snaps too, and those do not earn catches.',
    G: 'The study bought in April. Your quote uses a KTC tier. Ask a manager who wants to move up what starter they would give up.',
    QB: 'Only one QB starts. A second star may add very little to your weekly score.',
    swap: 'A manager with spare carries may want a younger receiver. A similar quote alone won’t pry away a star. Check both lineups.',
  };
  openSheet(titles[code],
    hint(readout(code, featured) + ' / ' + shortDate(data.market)) +
    hint(windows[me][2].rank < windows[me][0].rank
      ? 'Your lineup projects better in 2029. Avoid giving up several seasons for one year of help.'
      : 'Check the 2027 starter you gain before giving up a pick or losing depth.') +
    (rows.length ? table(['Your roster', 'Desk', 'Vs others', 'Matches'], rows) : '') +
    '<div class="prose"><p><b>Contending?</b> ' + advice[code][0] +
    '</p><p><b>Rebuilding?</b> ' + advice[code][1] + '</p><p>' + warn[code] +
    '</p><p><b>Current estimate.</b> Estimated career prizes compared with ' + refs[code] +
    ' on other rosters. Worse means those players project to earn more. The higher KTC quote must be within 5% of the lower one. Players must rank in the top 180 by KTC. A dash means no comparison.</p>' +
    '<p>These are forecasts for an average team, before costs. The study used historical DynastyProcess prices. Its average is never added to a player’s price.</p></div>' +
    hint(link('trades', 'Check a trade')));
}

// Past results come with the KTC record, December boards from 2020 to 2024.
function starCard() {
  const tiers = priceTiers('All', data.assets), h = data.record?.stars;
  if (tiers.length < 4) return '';
  const cents = (v) => '$' + v.toFixed(2);
  const side = h && h.star > h.pair ? 'the star' : 'the pair';
  return '<details class="stars-depth"><summary>Stars or depth?</summary>' +
    (h ? hint('In historical two-for-one swaps at similar KTC prices, <b>' + side + '</b> had the higher average career return. Check which players would actually start for you.') : '') +
    hint('Current prices by player rank · ' + shortDate(data.market)) +
    tierTable(tiers) +
    (h ? hint('Past boards, 2020–24. Each $1 paid for KTC’s top 12 returned ' + cents(h.tiers[0]) + ', ranks 13–36 ' + cents(h.tiers[1]) +
      ', ranks 37–150 ' + cents(h.tiers[2]) + ' and ranks 151–300 ' + cents(h.tiers[3]) + '. On average, a top-12 star returned ' + usd(h.star) +
      ' and the two players ' + usd(h.pair) + '. The star side came out ahead in ' + (h.ahead === 5 ? 'all' : h.ahead || 'none') + ' of the five years.') : '') +
    hint('These career estimates include a blend of Desk and market value for remaining seasons. They do not measure a sale after one year.') + '</details>';
}

// Live totals at KTC's calculator prices. The position history uses raw scores.
function priceChart() {
  if (!data.comparable || !data.assets) return '';
  const pool = data.assets.filter((p) => p.edge != null), date = data.market;
  if (!pool.length) return '';
  const gaps = positionPrices(data.assets);
  const w = chartWidth(), mid = (w - 55) / 2, max = Math.max(1, ...gaps.map((g) => Math.abs(g.gap)));
  let svg = ln(mid, 0, mid, 115, 'axisline');
  const marks = gaps.map(({ pos, name, gap: amount }, i) => {
    const y = i * 23 + 12, x = mid + (mid - 42) * amount / max;
    svg += txt(0, y + 4, name, 'start', 'strong') +
      box(Math.min(x, mid), y - 6, Math.abs(x - mid), 12, colors(pos)) +
      txt(w - 1, y + 4, ourGap(amount), 'end', 'strong');
    return { x, y, info: [name, ourGap(amount) + ' KTC per team'] };
  });
  return frame('price-gaps', 'Position prices', link('insights/team', 'Your team'),
    'Our price vs KTC $, per team', shortDate(date), w, 116, svg, marks,
    'Above means we value the position more than KTC does. Includes KTC’s star premium and picks from ' + yrs[0] + '–' + String(yrs[2]).slice(2) + '.', true);
}

const groupNames = {
  ...titles, H1: 'Model favorites', H2: 'Players who fell behind from May to August', H3: 'Older for position',
  A: 'WRs 21–23, rounds 1–2', B: 'RBs aged 25–26', C: 'TEs in years two and three', E: 'Late-round young WRs',
  F: 'November firsts', F2: 'November seconds', G2: 'April seconds', QB: 'Quarterbacks', WR: 'Receivers',
  RB: 'Running backs', prime: 'RBs aged 23–27', younger: 'Younger side in actual trades',
};

// Buyer perspective. A high price costs extra. A high return is better.
function words(value, above, below) {
  if (value == null || !Number.isFinite(value)) return '—';
  if (Math.abs(value) < 0.005) return 'Even';
  return (Math.abs(value) < 1 ? '$' + Math.abs(value).toFixed(2) : usd(Math.abs(value))) +
    ' ' + (value > 0 ? above : below);
}
const result = n => words(n, 'better', 'worse');
const ourGap = n => words(n, 'above', 'below');
const paidGap = n => words(n, 'over', 'under');
const errors = (a) => 'Desk ' + words(a.ours, 'too high', 'too low') +
  ' · Market ' + words(a.theirs, 'too high', 'too low') + '.';
const rangeWords = (pair, format = result) => pair.map(format).join(' to ');
const errorWords = n => words(n, 'too high', 'too low');
const grade = a => esc(a.grade + ' · ' + ({
  'likely market inefficiency': 'Market likely mispriced this group',
  'likely model deficiency': 'Desk likely got this wrong',
  unresolved: 'Unclear who was right',
}[a.verdict] || a.verdict));

function assessment(a) {
  if (!a.n) return hint(grade(a) + '. No purchases have five full seasons and both prices. ' + esc(a.why || ''));
  return hint('<b>' + grade(a) + '.</b> ' + errors(a) + ' We compared both prices with replayed prizes through 2025 for ' +
    a.n + ' purchases' + (a.years ? ' in ' + a.years.join(', ') : '') + '. Within ' + usd(a.band) + ' counted as accurate.' +
    (a.sensitive ? ' Changing that allowance changes the verdict.' : '')) +
    (a.range ? hint('95% ranges when we resample players. Desk ' + rangeWords(a.range[0], errorWords) +
      '. Market ' + rangeWords(a.range[1], errorWords) + '.') : '') +
    hint('After removing cases with limited playing time, injuries or other forecast risks, ' +
      (a.controlled ? a.cleanN + ' purchases remained. ' + errors({ours:a.controlled[0], theirs:a.controlled[1]}) :
        'too few purchases remained to compare prices.') +
      (a.heldDrivers ? ' Our December review flagged ' + a.heldDrivers + ' major contributors.' : '') +
      (a.rankingBias == null ? '' : ' The earlier forecast was ' + errorWords(a.rankingBias) + '. The verdict depends on the forecast version.')) +
    hint(esc(a.why || ''));
}

function questions({ review, audit, reviewNotes = {} }) {
  return '<details class="review"><summary>Where the model missed (' + Object.keys(review).length + ')</summary>' +
    hint('The market came closer on these groups. Other factors could explain the difference. Player prices are unchanged.') +
    Object.entries(review).map(([k, [ours, theirs, n]]) => hint('<b>' + groupNames[k] + '</b> · ' + n +
      (k === 'younger' ? ' trades. ' : ' purchases. ') + errors({ours,theirs}) + ' ' + esc(reviewNotes[k] || ''))).join('') +
    '</details><details class="review"><summary>How we graded the historical results</summary>' +
    hint('High means Desk was more accurate about prizes, the difference survived checks for model mistakes, and there’s a football reason buyers might get it wrong. Medium means two checks passed. Low means one or none. Provisional means too few seasons have finished.') +
    hint('We allow $10 of error per $100 paid. We check injuries, changing roles, limited playing time, young QB jobs and draft status. A group grade never guarantees a trade.') +
    Object.entries(audit).map(([k, a]) => '<details class="review"><summary>' + esc(groupNames[k]) + ' · ' +
      esc(a.grade) + '</summary>' + assessment(a) + '</details>').join('') + '</details>';
}

// The earlier study has no comparable deletion checks. Keep it as a
// reference table, separate from the ranked cards with full evidence.
function earlier({close, audit}, weight) {
  const sorted = [...close].sort((a,b) => weight[audit[b.id].grade] - weight[audit[a.id].grade] ||
    Math.abs(b.net) - Math.abs(a.net));
  return '<details class="earlier"><summary>Earlier comparisons</summary>' +
    hint('Career return against similar purchases. The two columns use different estimates of remaining prizes.') +
    table(['Group','With Desk','With market'], sorted.map(x => row([
      esc(x.label) + '<small>' + esc(audit[x.id].grade) + ' · ' + esc(x.reason) + '</small>',
      result(x.net), result(x.marketNet),
    ])), 'buyer-table summary-deals') + '</details>';
}

function summaries({ deals }) {
  return '<div class="leads"><details class="review"><summary>What happened in actual trades?</summary>' +
    hint('Each row shows the first side’s advantage. Career adds future prizes estimated by Desk or the market. These deals differ from the simulated swaps above. ' + link('trades/history', 'All deals')) +
    table(['Buyer got', 'Prizes so far', 'Career with Desk', 'Career with market'], deals.map(({type, n, margin, rawMargin, cash, market, grade}) => {
      const [a, b] = categories[type];
      return row([a + ' <small>vs ' + b + ' · ' + num(n) + ' deals · ' + esc(grade) + '</small>', result(cash), result(margin) +
        (rawMargin * margin < 0 ? '<small>Equal weight per trade ' + result(rawMargin) + '</small>' : ''), result(market)]);
    }), 'summary-deals buyer-table') + '</details></div>';
}

function lifeSample(x) {
  const subject = x.id === 'G' ? 'pick slots' : 'player prices';
  return (
    num(x.n) + ' ' + subject + ' from ' + esc(x.month) + ' boards, ' + x.start + '–' + String(x.end).slice(2)
  );
}
// Today's rank curve is a separate question from what old purchases earned.
function marketTable() {
  if (!data.comparable || !data.quote) return '';
  const mean = pool => {
    const priced = pool.filter(p => p.edge != null);
    return priced.length ? edgeCash(add(priced,p => p.edge)/priced.length) : '—';
  };
  const players = ['QB','RB','WR','TE'].map(pos => {
    const group = assets.filter(p => p.p === pos && p.k > 0).sort((a,b) => b.k - a.k);
    return row([pos, ...[[0,12],[12,24],[24,48],[48]].map(r => mean(group.slice(...r)))]);
  });
  const qb = data.record?.calls.find((c) => c.side === 'sell' && c.pos === 'QB');
  const picks = yrs.slice(0,3).map(y => row([y,...[1,2,3,4].map(rd =>
    mean(assets.filter(p => p.p === 'PICK' && p.season === y && p.rd === rd)))]));
  return '<details class="breakdown quotes"><summary>KTC prices by player rank and draft round</summary>' +
    hint(shortDate(data.market) + ' · Average Desk price minus KTC, rounded to dollars. A negative gap means KTC values that group more. Includes players under review. Round 5 has no quote.') +
    table(['KTC rank','1–12','13–24','25–48','49+'],players,'wr-tiers buyer-table') +
    table(['Draft','R1','R2','R3','R4'],picks,'wr-tiers buyer-table') +
    hint('Future picks tie up a roster’s buying power. The April study covered picks in that year’s draft only.') +
    hint(key === 'sf' ? (qb ? past(qb) + ' ' : '') + 'Check the QB forecast and your own cover before selling one.' :
      'Check routes before buying a discounted TE. A player can log blocking snaps without earning targets.') + '</details>';
}

// The WR price today and the historical comparisons have different baselines.
// Use the same tier slice in the headline and the evidence table.
function freshPrices() {
  return data.comparable && [data.market, data.rosters, data.built].every(d => {
    const age = Date.now() - Date.parse(d);
    return age >= -86400000 && age <= 8 * 86400000;
  });
}

function receiverGap(from, to) {
  if (!freshPrices() || !data.quote) return null;
  const ranked = assets.filter(p => p.p === 'WR' && p.k > 0)
    .sort((a, b) => b.k - a.k).slice(from - 1, to).filter(p => Number.isFinite(p.edge));
  if (!ranked.length || (to && ranked.length !== to - from + 1)) return null;
  return -add(ranked, p => p.edge) / ranked.length;
}

function receiverTiers() {
  const { wr } = data.research.mature;
  const tiers = [['WR1',1,12],['WR13',13,24],['WR25',25,48],['WR49',49]];
  const tierRows = detail => tiers.map(([id, from, to]) => {
    const group = wr[id], label = to ? from + '–' + to : from + '+';
    if (detail) return row([label, result(group.trimOne), result(group.trim), rangeWords([group.epL,group.epH])]);
    return row([label, ourGap(receiverGap(from, to) == null ? null : -receiverGap(from, to)), paidGap(group.priceBias), result(group.halfedge)]);
  });
  const stars = wr.WR1;
  return '<p>Each row compares one price tier with players outside that tier. The combined result for WRs outside the top 12 excludes every receiver in that group from the comparison, so it isn’t an average of the rows.</p>' +
    table(['WR rank', 'Ours vs KTC', 'Paid vs earned', 'Career vs similar buys'], tierRows(false), 'wr-tiers buyer-table') +
    (receiverGap(13,24) == null ? '<p>Current WR quotes are unavailable.</p>' :
      '<p>On ' + shortDate(data.market) + ', we compared our average price with KTC $, which includes its star premium. The historical ranks use August prices.</p>') +
    '<p>Paid over or under compares price with prizes earned through 2025. Better or worse compares career returns after cost. Other receivers outside each tier can qualify. Picks cannot.</p>' +
    '<p>' + (key === 'sf'
      ? 'Every tier’s range allows a gain or loss. Only one August board has five full seasons of results.'
      : 'The top 12 could have come out ahead. Desk underestimated those receivers more than buyers overpaid (' +
        usd(stars.price_model) + ' forecast, ' + usd(stars.paid) + ' earned, ' + usd(stars.cost) + ' paid).') + '</p>' +
    table(['WR rank','Without one','Without three','95% range by player'],tierRows(true),'buyer-table stress') +
    '<p>Outside the top 12, veterans did ' + result(wr.est.halfedge) + ' in ' + wr.est.n +
      ' purchases. Rookies did ' + result(wr.early.halfedge) + ' in ' + wr.early.n +
      '. Compared only with running backs, buyers of these receivers did ' + result(wr.toRB.halfedge) +
      ' in ' + wr.toRB.n + ' purchases. Treat these smaller groups as clues.</p>';
}

function direction(code) {
  const h = data.research.mature.groups[code];
  const side = {
    depth: 'taking another position over a veteran WR13+',
    G: 'taking the April first', swap: 'taking the RB', QB: 'taking the QB',
    TE: 'taking the TE', D: 'passing on the older QB',
  }[code];
  return 'When Desk favored ' + side + ' and the market disagreed, that choice won ' +
    h.winPct + '% of ' + num(h.directcalls) + ' simulated comparisons. The difference in career winnings averaged ' + result(h.directdollars) +
    ' per choice before trade cost. Removing cases with injuries, uncertain roles or other forecast risks left ' +
    num(h.directcleanN) + ' pairs at ' + result(h.directscreen) + '.';
}
const takes = {
  G: 'Ask for a weekly starter around draft time and keep the first if you’re offered depth.',
  swap: 'Look for a back who improves your starting lineup. Once we matched recent production, a two-year sale showed no clear edge.',
  QB: 'Pay for an upgrade at starter, but pass on a pricey backup in a one-QB league.',
  D: 'Check job security before paying for a second starter and pass if the price assumes years of starts.',
  TE: 'Look for steady targets and pass if blocking snaps explain the playing time.',
};
const subjects = {
  depth: 'WRs ranked 13th or lower', D: 'QBs aged 30+', TE: 'Tight ends',
  G: 'April firsts', QB: 'Quarterbacks', swap: 'Running backs',
};
function headline(id) {
  const {groups} = data.research.mature;
  if (id === 'depth' && key === 'sf') {
    const gap = receiverGap(13, 24);
    if (gap != null) {
      const difference = Math.abs(gap) < 0.005 ? 'in line with us' : words(gap, 'above', 'below') + ' our price';
      return 'KTC priced WR13–24 ' + difference + ' on ' + shortDate(data.market) + '.';
    }
  }
  const alt = id === 'swap' ? 'similarly priced receivers' : 'similar buys';
  if (!groups[id].halfedge) return subjects[id] + ' broke even against ' + alt + '.';
  return subjects[id] + ' returned ' + words(groups[id].halfedge, 'more', 'less') + ' than ' + alt + '.';
}

function card({x, i, audit}) {
  const { mature } = data.research;
  const h = mature.groups[x.id], wr = x.id === 'depth';
  const sf = key === 'sf', tier = mature.wr.WR13;
  const years = mature.first === mature.last ? mature.first : mature.first + '–' + String(mature.last).slice(2);
  const take = wr ? (sf
    ? 'The past WR13–24 result was near even. Check targets and resale before moving a receiver.'
    : 'After excluding risky projections, trading away a veteran WR no longer helped. Check who would replace him.') : takes[x.id];
  const fact = wr && sf && receiverGap(13,24) != null
    ? years + ' · ' + tier.n + ' buys · WR13–24 did ' + result(tier.halfedge) + ' than peers'
    : years + ' · ' + h.n + ' buys · ' + result(h.trim) + ' without 3 standouts';
  const topic = wr ? 'Wide receivers' : titles[x.id];
  const label = subjects[x.id];
  return '<article class="signal" data-topic="' + x.id + '"><div><b>' + esc(topic) +
    '</b><small>' + esc(audit.grade) + ' confidence in group</small></div><h2>' + headline(x.id) + '</h2>' +
    '<p>' + take + '</p><p class="study-count">' + fact + '</p>' +
    '<details class="breakdown"><summary>Evidence</summary>' +
    '<p><b>' + label + '</b> · ' + x.month + ' ' + years + ' · ' + h.n + ' purchases</p>' +
    table(['Paid', 'Earned through 2025', 'Desk forecast', 'Career winnings'],
      [row([h.cost, h.paid, h.price_model, h.gross].map(usd))], 'buyer-table amounts') +
    (wr ? '<p>For WR13–24 alone, buyers paid ' + usd(tier.cost) + ', earned ' + usd(tier.paid) +
      ' and Desk forecast ' + usd(tier.price_model) + '.</p>' : '') +
    '<p>These are simulated purchases under your scoring rules. Paid is the historical price. Earned is the extra prize money from replaying those seasons. Career winnings add the average of Desk and market estimates for remaining prizes in August 2026. Later seasons are discounted 8% a year.</p>' +
    '<p>' + label + ' did <b>' + result(h.halfedge) + '</b> per purchase after costs than ' +
      (x.id === 'swap' ? 'receivers' : 'players outside the group') +
      ' priced within 5% on the same DynastyProcess board. Without three standouts, the result was ' + result(h.trim) + '.</p>' +
    '<p>We removed the biggest contributors to the result on either side and repeated the comparison. The 95% range for ' +
      label + ' was ' + rangeWords([h.epL,h.epH]) + ' when we resampled whole ' +
      (x.id === 'G' ? 'pick slots' : 'players') + '.</p>' +
    (wr ? receiverTiers() : '') +
    '<p><b>' + grade(audit) + '.</b> ' + esc(x.caution) + '</p>' +
    '<p><b>Contending</b> · ' + advice[x.id][0] + '</p><p><b>Rebuilding</b> · ' + advice[x.id][1] + '</p>' +
    '<p><b>Individual trades · Low confidence</b> · ' + direction(x.id) + '</p>' +
    '<div class="study-links">' + action('Full study', 'lead:' + i, 'text') +
    link('insights/team', 'Your team') + '</div>' +
    '<p class="study-date">Recheck Jan 31, 2027. No 2026 games enter this comparison.</p></details></article>';
}

export function insights() {
  const { leads, audit, mature } = data.research;
  const weight = { High: 3, Medium: 2, Low: 1, Provisional: 0 };
  const topics = leads.map((x, i) => ({ x, i, audit: audit[x.id], size: Math.abs(mature.groups[x.id].halfedge) }))
    .sort((a,b) => weight[b.audit.grade] - weight[a.audit.grade] || b.size - a.size);
  const main = topics.filter(({audit:a}) => weight[a.grade] >= 2 && a.verdict !== 'unresolved');
  const watch = topics.filter(t => !main.includes(t));
  const cards = list => list.length ? '<div class="signals">' + list.map(card).join('') + '</div>' : '';
  const fresh = freshPrices();
  return '<div class="market-insights">' + (data.record ? versusCard(data.record) + timingCard(data.record) : '') +
    (fresh ? priceChart() + marketTable() + reviews(true) :
      hint('Current roster comparisons are unavailable. Historical studies remain below.')) +
    head('Earlier studies', link('trades/history', 'Trade history')) +
    cards(main) + (fresh ? starCard() : '') +
    (watch.length ? '<details class="watch"><summary>Uncertain patterns (' + watch.length + ')</summary>' +
      cards(watch) + earlier(data.research, weight) + '</details>' : '') +
    summaries(data.research) + questions(data.research) + '</div>';
}
export function leadSheet(x) {
  const years = 2026 - x.start;
  const h = data.research.mature.groups[x.id];
  const prefix = x.id === 'G' ? 'pick' : 'player';
  const a = studies[key].actual;
  const position = { depth: 'WR', D: 'QB', QB: 'QB', TE: 'TE', G: 'PICK', swap: 'RB' }[x.id];
  const quote = freshPrices() && positionPrices(data.assets).find(g => g.pos === position);
  const snapshot = quote ? '<p>' + shortDate(data.market) + ' · ' + quote.name + ' · Desk minus KTC per team ' +
    edgeCash(quote.gap) + ', including picks in the price scale.</p>' : '';
  const evidence = snapshot + x.context.filter(s => !s.startsWith('Dec 18 position prices') && !s.startsWith('Today’s position gap'))
    .map(s => '<p>' + esc(s) + '</p>').join('') +
    (['depth','swap'].includes(x.id) ? '<p>Valuing the same ' + a.trades + ' deals at August 2026 DynastyProcess prices instead left ' +
      edgeCash(a.total_DP_close) + ' for the RB side. Weighting every deal equally gave ' + edgeCash(a.deal_weighted_total_DP_close) +
      '. These deals include packages and different holding periods.</p>' : '');
  const cost = (n) => '$' + n.toFixed(2);
  openSheet(
    'Career winnings at similar prices',
    '<div class="prose"><h3>' +
      headline(x.id) +
      '</h3><p>' +
      esc(x.why) + ' ' + esc(x.caution) +
      '</p><p>Recheck Jan 31, 2027. The 2026 season stays out of this study.' +
      '</p></div>' +
      head('Who priced it better?') +
      hint('We compare prices within 5% on the same day and replay each season under your scoring rules. Prizes are the extra winnings a player contributed, including weekly awards. Future prizes average the August 2026 market and Desk estimates. Each later year is discounted by 8%.') +
      hint('The group averaged ' + usd(h.gross) + ' in career winnings on a ' + usd(h.cost) + ' purchase. We compare both sides after costs.') +
      assessment(data.research.audit[x.id]) +
      head('Trade check · Low confidence') +
      hint(direction(x.id)) +
      hint('Using the market alone for remaining value gives ' + result(h.directcross) + '. Dropping the three most helpful assets leaves ' + result(h.directdelete3) +
        '. These simulated choices compare Desk prices within $37 or 25%, whichever is larger.') +
      head('Five or more seasons observed') +
      hint('Career result per purchase compared with other choices at similar prices · ' + result(h.halfedge) + '. 95% range by ' + (x.id === 'G' ? 'slot ' : 'player ') +
        rangeWords([h.epL,h.epH]) + (h.edgeL == null ? '. Only one purchase year.' : '. By year ' + rangeWords([h.edgeL,h.edgeH]) + '.') +
        ' With the market alone for remaining value, ' + result(h.marketedge) + '.') +
      hint('Matching on similar Desk forecasts instead (within 5%), the market charged ' + usd(Math.abs(h.premium)) + (h.premium < 0 ? ' less' : ' more') + ' for this group. It returned ' +
        usd(Math.abs(h.output)) + (h.output < 0 ? ' less' : ' more') + ' across ' + h.equalN + ' purchases.') +
      hint('After injury, role and model-risk exclusions, ' + h.cleanN + ' purchases remained at ' +
        result(h.cleanhalfedge) + ' vs alternatives. This cannot rule out individual forecast errors.') +
      hint('Choosing by the model instead of by market rank changed ' + num(h.flips) + ' of ' + num(h.calls) +
        ' simulated comparisons. The difference in career winnings averaged ' + result(h.dollars) + ' per decision. Group averages can hide individual misses.') +
      head('Earlier study · Desk estimates future prizes') +
      hint(
        lifeSample(x) +
          '. We matched prices within 5%, discounted 8% a year and averaged the alternatives for each ' +
          prefix +
          ', then weighted each year equally. Prices came from DynastyProcess. We observed one to ' +
          years +
          ' NFL seasons per purchase.',
      ) +
      table(
        ['Per purchase', 'This group', 'Alternative'],
        [
          row(['Price', cost(x.costa), cost(x.costb)]),
          row(['Prizes through 2025', cost(x.grossa * x.sharea), cost(x.grossb * x.shareb)]),
          row(['Value left', cost(x.grossa * (1 - x.sharea)), cost(x.grossb * (1 - x.shareb))]),
          row(['Career winnings', cost(x.grossa), cost(x.grossb)]),
          row(['Return per $100 paid', usd(x.pera), usd(x.perb)]),
        ],
      ) +
      hint(
        'Each $100 return scales each purchase before averaging. The dollar comparison deducts each side’s price. A small purchase can have a large percentage return.',
      ) +
      table(
        ['Difference', result(x.net)],
        [
          row(['Prizes less price', result(x.real)]),
          row(['Future winnings', result(x.terminal)]),
          row(['Career using market instead', result(x.marketNet)]),
          row(['95% range by year', rangeWords(x.season)]),
          row(['95% range by player', rangeWords(x.player)]),
          row(['Years with a gain', x.positive + ' of ' + x.years]),
        ],
      ) +
      hint(
        'We replayed the NFL results under your league’s rules. This earlier study used only Desk to estimate future prizes on August 28, 2026. Players off that board count as $0. Using DynastyProcess instead shows how much the result depends on who sets that price.',
      ) +
      hint(
        'Counting only replayed prizes less cost, the 95% range by year was ' +
          rangeWords(x.cashRange) +
          '. Removing the three players who most favored the result left a result of ' +
          result(x.trim) +
          '.',
      ) +
      head('Related evidence') +
      '<div class="prose">' +
      evidence +
      '</div>' +
      hint(
        link('insights/positions', 'Position prices') +
          ' · ' +
          link('trades/history', 'Trades that happened'),
      ) +
      hint(
        esc(x.grade) +
          '. These seasons also informed earlier research. The other studies provide context and share some of the same results. Check again Jan 31, 2027 and withdraw if the result reverses.',
      ),
  );
}
