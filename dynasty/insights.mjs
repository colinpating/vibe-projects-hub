import { categories } from './history.mjs';
// Loaded only on Insights. Use the Desk shell's table, sheet and SVG helpers.
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('insights.css', import.meta.url);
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
  swap: 'Backs for receivers',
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

function priceChart({ gaps, published, date }) {
  const w = chartWidth(), mid = (w - 55) / 2, max = Math.max(1, ...Object.values(gaps).map(Math.abs));
  let svg = ln(mid, 0, mid, 115, 'axisline');
  const marks = Object.entries(gaps).map(([pos, amount], i) => {
    const y = i * 23 + 12, x = mid + (mid - 42) * amount / max;
    const name = pos === 'PICK' ? 'Picks' : pos;
    svg += txt(0, y + 4, name, 'start', 'strong') +
      box(Math.min(x, mid), y - 6, Math.abs(x - mid), 12, colors(pos)) +
      txt(w - 1, y + 4, costGap(-amount), 'end', 'strong');
    return { x, y, info: [name, costGap(-amount) + ' per team'] };
  });
  return frame('price-gaps', 'Position prices', link('insights/positions', 'Full history'),
    'KTC cost vs Desk per team', shortDate(date), w, 116, svg, marks,
    'Extra means KTC costs more than Desk. With only the 2027 draft included, ' +
    ['PICK','QB'].map(p => (p === 'PICK' ? 'picks' : p) + ' ' + costGap(-published[p])).join(', ') + '.', true);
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
const costGap = n => words(n, 'extra', 'less');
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
  return '<details class="review"><summary>Where Desk may be wrong (' + Object.keys(review).length + ')</summary>' +
    hint('Here the market predicted prizes through 2025 better than Desk. We checked the misses and kept current prices.') +
    Object.entries(review).map(([k, [ours, theirs, n]]) => hint('<b>' + groupNames[k] + '</b> · ' + n +
      (k === 'younger' ? ' trades. ' : ' purchases. ') + errors({ours,theirs}) + ' ' + esc(reviewNotes[k] || ''))).join('') +
    '</details><details class="review"><summary>How confidence works · All groups</summary>' +
    hint('High means Desk was more accurate about prizes, the difference survived checks for model mistakes, and there’s a football reason buyers might get it wrong. Medium means two checks passed. Low means one or none. Provisional means too few seasons have finished.') +
    hint('We allow $10 of error per $100 paid. We check injuries, changing roles, limited playing time, young QB jobs and draft status. A group grade never guarantees a trade.') +
    Object.entries(audit).map(([k, a]) => '<details class="review"><summary>' + esc(groupNames[k]) + ' · ' +
      esc(a.grade) + '</summary>' + assessment(a) + '</details>').join('') + '</details>';
}

export function summaries({ close, positions, deals, audit }) {
  return '<details class="review"><summary>Other ideas with mixed evidence</summary>' +
    hint('Estimated career return per purchase compared with similar prices. These earlier estimates use Desk alone for future prizes.') +
    close.map(({id, label, net, marketNet, reason}) => '<div class="count close-call"><span><b>' + esc(label) + '</b> · ' + grade(audit[id]) + '. ' + esc(reason) + (marketNet * net < 0 ? ' Using the market for future prizes gives ' + result(marketNet) + '.' : '') + '</span><b>' + result(net) + '</b></div>').join('') +
    '</details><div class="leads">' + priceChart(positions) +
    '<div>' + head('Trades that happened', link('trades/history', 'All deals')) +
    '<details class="review"><summary>Compare three common deals</summary>' +
    hint('How the buyer of the first side did against the other side. Career adds future prizes estimated by Desk or by the market.') +
    table(['Buyer got', 'Prizes so far', 'Career with Desk', 'Career with market'], deals.map(({type, n, margin, rawMargin, cash, market, grade}) => {
      const [a, b] = categories[type];
      return row([a + ' <small>vs ' + b + ' · ' + num(n) + ' deals · ' + esc(grade) + '</small>', result(cash), result(margin) +
        (rawMargin * margin < 0 ? '<small>Equal weight per trade ' + result(rawMargin) + '</small>' : ''), result(market)]);
    }), 'summary-deals buyer-table') + '</details></div></div>';
}

function lifeSample(x) {
  const subject = x.id === 'G' ? 'pick slots' : 'player prices';
  return (
    num(x.n) + ' ' + subject + ' from ' + esc(x.month) + ' boards, ' + x.start + '–' + String(x.end).slice(2)
  );
}
// Today's rank curve is a separate question from what old purchases earned.
function marketTable() {
  if (!data.comparable || !data.quoteRate) return '';
  const mean = pool => {
    const priced = pool.filter(p => p.gap != null && p.k > 0);
    return priced.length ? costGap(add(priced,p => p.gap)/priced.length * data.quoteRate) : '—';
  };
  const players = ['QB','RB','WR','TE'].map(pos => {
    const group = assets.filter(p => p.p === pos && p.k > 0).sort((a,b) => b.k - a.k);
    return row([pos, ...[[0,12],[12,24],[24,48],[48]].map(r => mean(group.slice(...r)))]);
  });
  const picks = yrs.slice(0,3).map(y => row([y,...[1,2,3,4].map(rd =>
    mean(assets.filter(p => p.p === 'PICK' && p.season === y && p.rd === rd)))]));
  return '<details class="breakdown quotes"><summary>What KTC pays today · Players and picks</summary>' +
    hint(shortDate(data.market) + ' · Average cost compared with the usual KTC quote for the same Desk value. Includes players under review. No fifth-round quote.') +
    table(['KTC rank','1–12','13–24','25–48','49+'],players,'wr-tiers') +
    table(['Draft','R1','R2','R3','R4'],picks,'wr-tiers') +
    hint('Future picks tie up a roster’s buying power. The April study covered picks in that year’s draft only.') +
    hint(key === 'sf' ? 'Check the QB forecast first. Across 36 purchases in 2021 the model fell $50 short of earnings and the market fell $13 short. Don’t read an expensive QB as an automatic sell.' :
      'Check routes before buying a discounted TE. A player can log blocking snaps without earning targets.') + '</details>';
}

function wrLean() {
  if (key !== 'sf' || !data.comparable || !data.quoteRate || !data.comparison) return '';
  const players = assets.filter(p => p.p === 'WR' && p.k > 0).sort((a,b) => b.k-a.k).slice(12,24);
  if (players.length !== 12 || players.some(p => !Number.isFinite(p.gap))) return '';
  const gap = add(players, p => p.gap) / players.length * data.quoteRate;
  const other = data.comparison, local = data.research.mature.wr.WR13;
  return '<article class="macro-call"><div><b>Super Dynasty · WR13–24</b><small>Low confidence</small></div>' +
    '<h2>KTC asks ' + costGap(gap) + ' for WR13–24 compared with players Desk values equally.</h2>' +
    '<p>' + (gap > 0 && other.halfedge < 0 ? 'That premium didn’t pay off in Die Nasty. ' : '') +
    'Super Dynasty has just one season to check, so keep receivers earning regular targets.</p>' +
    '<details class="breakdown"><summary>Check the comparison</summary>' +
    '<p>On ' + shortDate(data.market) + ', we compared each KTC price with its usual quote for that Desk value, then converted the average difference to dollars. Subtracting the two displayed prices answers a different question.</p>' +
    '<p>We compared estimated career winnings with other August purchases at similar prices. Die Nasty buyers did ' +
    result(other.halfedge) + ' (' + other.players + ' receivers, ' + other.n + ' purchases in 2019–21). Super Dynasty buyers did ' +
    result(local.halfedge) + ' (' + local.players + ' receivers, ' + local.n + ' purchases in 2021).</p>' +
    '<p>Buyers may expect more targets. Check again when another five-year comparison is available.</p></details></article>';
}

function receiverTiers() {
  const { wr } = data.research.mature;
  const quotes = data.comparable ? assets.filter(p => p.p === 'WR' && p.k > 0).sort((a,b) => b.k-a.k) : [];
  const tiers = [['WR1',1,12],['WR13',13,24],['WR25',25,48],['WR49',49]];
  const tierRows = (detail) => tiers.map(([id, from, to]) => {
    const group = wr[id], ranked = quotes.slice(from-1,to).filter(p => p.gap != null);
    const label = to ? from + '–' + to : from + '+';
    if (detail) return row([label, result(group.trimOne), result(group.trim), rangeWords([group.epL,group.epH])]);
    return row([label, ranked.length ? costGap(data.quoteRate * add(ranked,p=>p.gap)/ranked.length) : '—',
      paidGap(group.priceBias), result(group.halfedge)]);
  });
  const stars = wr.WR1;
  return table(['WR rank', 'Cost today vs usual', 'Paid vs prizes earned', 'Career vs same-price players'], tierRows(false), 'wr-tiers buyer-table') +
    '<p>' + (key === 'sf'
      ? 'Every range allows a win or a loss. Check who earns targets before trading.'
      : 'Don’t sell stars on rank alone because Desk underestimated them more than buyers overpaid (' +
        usd(stars.price_model) + ' forecast, ' + usd(stars.paid) + ' earned, ' + usd(stars.cost) + ' paid).') + '</p>' +
    '<details class="breakdown"><summary>How to read the table and check the ranges</summary>' +
    '<p>Today compares KTC with its usual quote for the same Desk forecast. Over or under compares the historical price with prizes earned through 2025. Better or worse compares career winnings after cost with players outside that row at prices within 5%. Other receivers can qualify. Picks cannot.</p>' +
    '<p>Each row below repeats the career comparison without the one or three players who helped the result most. The 95% range keeps each receiver’s purchases together.</p>' +
    table(['WR rank','Without one','Without three','95% range by player'],tierRows(true),'buyer-table stress') +
    '<p>Outside the top 12, veterans did ' + result(wr.est.halfedge) + ' in ' + wr.est.n +
      ' purchases. Rookies did ' + result(wr.early.halfedge) + ' in ' + wr.early.n +
      '. Compared only with running backs, buyers of these receivers did ' + result(wr.toRB.halfedge) +
      ' in ' + wr.toRB.n + ' purchases. Treat these smaller groups as clues.</p></details>';
}

function direction(code) {
  const h = data.research.mature.groups[code];
  const side = {
    depth: 'taking another position over a veteran WR13+',
    G: 'taking the April first', swap: 'taking the RB', QB: 'taking the QB',
    TE: 'taking the TE', D: 'passing on the older QB',
  }[code];
  return 'When Desk favored ' + side + ' and the market disagreed, that choice won ' +
    h.winPct + '% of ' + num(h.directcalls) + ' comparisons. Buyers averaged ' + result(h.directdollars) +
    ' per choice. Removing cases with injuries, uncertain roles or other forecast risks left ' +
    num(h.directcleanN) + ' pairs at ' + result(h.directscreen) + '.';
}
function proof(x) {
  const {mature} = data.research, h = mature.groups[x.id];
  const years = mature.first === mature.last ? mature.first : mature.first + '–' + mature.last;
  const who = Math.abs(h.paid - h.cost) < Math.abs(h.paid - h.price_model) ? 'Market' : 'Desk';
  return '<p class="study-count">' + (x.id === 'G' ? h.n + ' first-round picks' : h.players + ' players · ' + h.n + ' purchases') +
    ' · ' + x.month + ' ' + years + '</p><p>Paid ' + usd(h.cost) + ' · Earned ' + usd(h.paid) +
    ' · Desk forecast ' + usd(h.price_model) + '. ' + who + ' was more accurate.</p>';
}
export function insights() {
  const { leads, audit } = data.research;
  const sf = key === 'sf';
  const take = {
    depth: sf ? 'Keep starters. Removing three players reversed the result.' :
      'Ask about a starting back for a spare veteran. Hold on to a receiver earning steady targets.',
    G: 'Ask for a weekly starter before giving up a first. A buyer may pay extra near the draft.',
    swap: 'Offer a spare receiver for a back who gets goal-line carries. Pass if he splits that work.',
    QB: 'Pay for an upgrade to your starter. A backup may rarely make your lineup.',
    D: 'Pay for a second starter only if his job looks secure. Desk also overestimated older QBs.',
    TE: 'Buy steady targets. A full point per catch helps a receiver more than a blocker.',
  };
  const card = (x, i) => {
    const h = data.research.mature.groups[x.id];
    const compare = x.id === 'depth' ?
      '<p>' + (sf ? 'Only the 2021 purchases have five full seasons.' :
        'Outside the top 12, buyers did ' + result(h.halfedge) + ' per purchase. All four tiers trailed without three standouts, but the top 12 could have come out ahead.') + '</p>' + receiverTiers() :
      '<p>Without three standouts, buyers did ' + result(h.trim) + '.</p>';
    return '<article class="lead signal"><div><b>' + esc(titles[x.id]) + '</b><small>' + grade(audit[x.id]) +
      '</small></div><h3>' + esc(x.title) + '</h3>' + compare +
      '<p>' + take[x.id] + '</p>' + proof(x) +
      '<details class="breakdown"><summary>What to do and when to pass</summary>' +
      '<p><b>Contending</b> · ' + advice[x.id][0] + '</p><p><b>Rebuilding</b> · ' + advice[x.id][1] + '</p>' +
      '<p><b>Trade confidence · Low</b> · ' + direction(x.id) + '</p></details>' +
      '<div>' + link('insights/team', 'Your team') + action('Evidence', 'lead:' + i, 'text') + '</div></article>';
  };
  return wrLean() +
    hint('Career return is prizes earned through 2025 plus estimated future winnings, minus cost.') +
    '<div class="leads signals">' + leads.map(card).join('') + '</div>' +
    hint('Grades apply to groups. Individual trades have low confidence. Recheck Jan 31, 2027.') +
    (data.comparable ? reviews(true) : '') +
    marketTable() + questions(data.research) + data.ui.summaries(data.research);
}
export function leadSheet(x) {
  const years = 2026 - x.start;
  const h = data.research.mature.groups[x.id];
  const prefix = x.id === 'G' ? 'pick' : 'player';
  const evidence = x.context.map((s) => '<p>' + esc(s) + '</p>').join('');
  const cost = (n) => '$' + n.toFixed(2);
  openSheet(
    'Career winnings at similar prices',
    '<div class="prose"><h3>' +
      esc(x.title) +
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
        ' comparisons. Buyers averaged ' + result(h.dollars) + ' per decision. Group averages can hide individual misses.') +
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
