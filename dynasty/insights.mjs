import { grade, rule, assessment, errors } from './assessment.mjs';
import { categories } from './history.mjs';
// Loaded only on Insights. Use the Desk shell's table, sheet and SVG helpers.
const titles = {
  depth: 'WR13 and below',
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

const available = p => !p.check && (!p.s || p.s === 'Questionable');
function candidates(code) {
  return data.comparisons[code].filter(r => !assets[r.asset].check && !r.comparison?.peers.some(i => assets[i].check)).map((r) => ({ ...r, p: assets[r.asset] }));
}
function focus(code) {
  const list = candidates(code);
  const ready = list.filter((r) => r.comparison && available(r.p));
  const high = ['TE', 'QB'].includes(code);
  if (code === 'swap') return ready.filter((r) => r.p.p === 'WR' && r.comparison.gap < 0)
    .sort((a, b) => a.comparison.gap - b.comparison.gap)[0];
  return ready.sort((a, b) => high ? b.comparison.gap - a.comparison.gap : a.comparison.gap - b.comparison.gap)[0] || list[0];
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
// Stress-test the most conspicuous WR discount against a manager's incentive.
// Use the same lineup calculation as the calculator. Never treat a quote as a bid.
function bestSwap(r) {
  return r.comparison.peers.map(i => assets[i]).filter(available)
    .map(q => ({ q, ...compare([r.p], [q], q.o) }))
    .filter(d => d.mine > 0 && d.theirs > 0 && d.r >= d.g &&
      d.ktc && d.ktc.t1 >= Math.round(d.ktc.t2 * (1 - data.haircut)))
    .sort((a, b) => b.r - a.r)[0];
}
function comparisonExample(code, r) {
  if (!r?.comparison || !available(r.p) || r.comparison.gap >= 0) return '';
  const best = bestSwap(r);
  if (!best) return hint('No straight swap clears both lineups and your price. We require a nonnegative dollar return, the 3% minimum and no listed status.');
  return hint('Example only. ' + label(best.q) + ' adds ' + price(best.r - best.g) +
    '. Adjusted KTC ' + marketCash(best.ktc.t1) + ' vs minimum ' + marketCash(Math.round(best.ktc.t2 * (1 - data.haircut))) +
    '. Discounted lineup dollars over 2027–31 change by ' + lineCash(best.mine) + ' for you and ' + lineCash(best.theirs) +
    ' for ' + name(best.q.o) + '. Check 2027 needs before offering. ' +
    action('Compare both sides', 'offer:' + r.asset + ':' + best.q.id, 'text'));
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
    action(label(p), 'player:' + p.id, 'text') + '<br><small>' + esc([rank ? 'KTC WR' + rank : p.p, p.s, !eligible && 'Outside top 180'].filter(Boolean).join(' / ')) + '</small>',
    price(p.value),
    comparison ? lifeCash(comparison.gap) : '—',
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
    comparisonExample(code, featured) +
    (rows.length ? table(['Your roster', 'Model', 'Gap', 'Peers'], rows) : '') +
    '<div class="prose"><p><b>Contending?</b> ' + advice[code][0] +
    '</p><p><b>Rebuilding?</b> ' + advice[code][1] + '</p><p>' + warn[code] +
    '</p><p><b>Current estimate.</b> Model dollars minus the average for ' + refs[code] +
    ' on other rosters. A negative gap means the alternatives project for more. The higher KTC quote must be within 5% of the lower one. Players must rank in the top 180 by KTC. A dash means no comparison.</p>' +
    '<p>These are forecasts for an average team, before costs. The historical study used older DynastyProcess prices. Its average is never added to a player’s price.</p></div>' +
    hint(link('trades', 'Check a trade')));
}

function priceChart({ gaps, published, date }) {
  const w = chartWidth(), mid = (w - 22) / 2, max = Math.max(1, ...Object.values(gaps).map(Math.abs));
  let svg = ln(mid, 0, mid, 115, 'axisline');
  const marks = Object.entries(gaps).map(([pos, amount], i) => {
    const y = i * 23 + 12, x = mid + (mid - 42) * amount / max;
    const name = pos === 'PICK' ? 'Picks' : pos;
    svg += txt(0, y + 4, name, 'start', 'strong') +
      box(Math.min(x, mid), y - 6, Math.abs(x - mid), 12, colors(pos)) +
      txt(w - 1, y + 4, lifeCash(amount), 'end', 'strong');
    return { x, y, info: [name, signedCash(amount) + ' per team'] };
  });
  return frame('price-gaps', 'Position prices', link('insights/positions', 'Full history'),
    'Generic slots, gap per team', shortDate(date), w, 116, svg, marks,
    'Model minus KTC. With published prices and 2027 picks, ' +
    ['PICK','QB'].map(p => (p === 'PICK' ? 'picks' : p) + ' ' + lifeCash(published[p])).join(', ') + '.', true);
}

const groupNames = {
  ...titles, H1: 'Model favorites', H2: 'Players who fell behind from May to August', H3: 'Older for position',
  A: 'WRs 21–23, rounds 1–2', B: 'RBs aged 25–26', C: 'TEs in years two and three', E: 'Late-round young WRs',
  F: 'November firsts', F2: 'November seconds', G2: 'April seconds', QB: 'Quarterbacks', WR: 'Receivers',
  RB: 'Running backs', prime: 'RBs aged 23–27', younger: 'Younger side in actual trades',
};

function questions({ review, audit, reviewNotes = {} }) {
  return '<details class="review"><summary>Likely model deficiencies (' + Object.keys(review).length + ')</summary>' +
    hint('These older forecasts missed by more than the market did. Negative means the price was too low. Errors compare prices with replayed prizes through 2025. We kept current prices after checking the misses.') +
    Object.entries(review).map(([k, [ours, theirs, n]]) => hint('<b>' + groupNames[k] + '</b> · ' + n +
      (k === 'younger' ? ' trade margins. ' : ' purchases. ') + errors({n,ours,theirs}) + ' ' + esc(reviewNotes[k] || ''))).join('') +
    '</details><details class="review"><summary>How confidence works · All groups</summary>' +
    hint(rule) +
    hint('We compare each price with replayed prizes over five to seven full seasons through 2025. No resale or remaining value counts. A positive error means the price was too high. We allow $10 either way per $100 paid. Future seasons could still help long careers.') +
    hint('We check both sides for short NFL records, injury absences, falling usage, young QB jobs and draft weight for RBs and TEs. At least half the gap must remain in the expected direction and the matched result must agree. This checks older forecasts, before the latest QB and TE changes.') +
    hint('Each group compares with similar-price alternatives. Ahead or behind refers to the original estimated lifetime result. The errors below count prizes alone.') +
    Object.entries(audit).map(([k, a]) => '<details class="review"><summary>' + esc(groupNames[k]) + ' · ' +
      esc(a.grade) + '</summary>' + hint(a.sign > 0 ? 'Ahead on estimated lifetime value.' : 'Behind on estimated lifetime value.') + assessment(a) + '</details>').join('') + '</details>';
}

export function summaries({ close, positions, deals, audit }) {
  return '<details class="review"><summary>Close calls · Lifetime gap</summary>' +
    close.map(({id, label, net, marketNet, reason}) => '<div class="count close-call"><span><b>' + esc(label) + '</b> · ' + grade(audit[id]) + '. ' + esc(reason) + (marketNet * net < 0 ? ' With market value left, ' + lifeCash(marketNet) + '.' : '') + '</span><b>' + lifeCash(net) + '</b></div>').join('') +
    '</details><div class="leads">' + priceChart(positions) +
    '<div>' + head('Trades that happened', link('trades/history', 'All deals')) +
    '<details class="review"><summary>Compare three common deals</summary>' +
    table(['Trade', 'Lifetime', 'Earned', 'Market'], deals.map(({type, n, margin, rawMargin, cash, market, grade}) => {
      const [a, b] = categories[type];
      return row([a + ' <small>vs ' + b + ' · ' + num(n) + ' deals · ' + esc(grade) + '</small>', signedCash(margin) +
        (rawMargin * margin < 0 ? '<small>Per trade ' + signedCash(rawMargin) + '</small>' : ''), signedCash(cash), signedCash(market)]);
    }), 'summary-deals') +
    hint('Plus favors the first side. Both totals include prizes. Market swaps our August estimate for theirs. See all deals for grades and ranges.') + '</details></div></div>';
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
    return priced.length ? marketCash(add(priced,p => p.gap)/priced.length,true) : '—';
  };
  const players = ['QB','RB','WR','TE'].map(pos => {
    const group = assets.filter(p => p.p === pos && p.k > 0).sort((a,b) => b.k - a.k);
    return row([pos, ...[[0,12],[12,24],[24,48],[48]].map(r => mean(group.slice(...r)))]);
  });
  const picks = yrs.slice(0,3).map(y => row([y,...[1,2,3,4].map(rd =>
    mean(assets.filter(p => p.p === 'PICK' && p.season === y && p.rd === rd)))]));
  return '<details class="breakdown quotes"><summary>What KTC pays today · Players and picks</summary>' +
    hint(shortDate(data.market) + ' · Average KTC premium (+) or discount (−) against its usual quote for our lifetime price. Includes players under review. No fifth-round quote.') +
    table(['KTC rank','1–12','13–24','25–48','49+'],players,'wr-tiers') +
    table(['Draft','R1','R2','R3','R4'],picks,'wr-tiers') +
    hint('Future picks tie up a roster’s buying power. The historical April test cannot settle what a first two years away is worth.') +
    hint(key === 'sf' ? 'Check the QB forecast first. Across 36 purchases in 2021 the model fell $50 short of earnings and the market fell $13 short. Don’t read an expensive QB as an automatic sell.' :
      'Check routes before buying a discounted TE. A player can log blocking snaps without earning targets.') + '</details>';
}

function receiverTiers() {
  const { wr } = data.research.mature;
  const quotes = data.comparable ? assets.filter(p => p.p === 'WR' && p.k > 0).sort((a,b) => b.k-a.k) : [];
  const tier = (id, from, to) => {
    const group = wr[id], rated = quotes.slice(from-1,to).filter(p => p.gap != null);
    return row([to ? from + '–' + to : from + '+',
      rated.length ? marketCash(add(rated, p => p.gap) / rated.length,true) : '—',
      lifeCash(group.priceBias), lifeCash(group.halfedge)]);
  };
  return '<details class="breakdown"><summary>Which WRs? Prices and returns by rank</summary>' +
    table(['WR rank','Today','Paid over','Lifetime'], [tier('WR1',1,12),tier('WR13',13,24),tier('WR25',25,48),tier('WR49',49)],'wr-tiers') +
    hint('Today shows KTC above or below its usual quote for the same Desk price. Paid over is the historical market price minus prizes earned. Lifetime compares each tier with alternatives outside that tier at the same cost. Rank uses each board at the time.') +
    hint('At ranks 13–24 the market missed earnings by ' + lifeCash(wr.WR13.priceBias) + ' and the model by ' + lifeCash(wr.WR13.modelBias) +
      '. At 25–48 those errors were ' + lifeCash(wr.WR25.priceBias) + ' and ' + lifeCash(wr.WR25.modelBias) + '. Ranks alone cannot identify a sale.') +
    hint('Outside the top 12, veterans returned ' + lifeCash(wr.est.halfedge) + ' against alternatives across ' +
      wr.est.n + ' purchases. Rookies returned ' + lifeCash(wr.early.halfedge) + ' across ' + wr.early.n +
      '. Restricting alternatives to RBs, the entire WR13+ group returned ' + lifeCash(wr.toRB.halfedge) +
      ' across ' + wr.toRB.n + ' purchases. These smaller splits are exploratory.') + '</details>';
}

// Use only the current finder, recomputing both lineups as in the calculator.
// Thin or negative examples are price tests a manager can decline.
function proposals(code) {
  if (!data.comparable || !data.finder || !data.evidence) return '';
  const own = new Set(candidates(code).map(r => r.asset));
  const rows = [];
  for (const r of data.finder) {
    if (r.get < r.floor) continue;
    const left = assets.filter(p => p.o === me && p.n === r.send);
    const right = assets.filter(p => p.o !== me && p.n === r.receive && p.p === r.pos && data.teams[p.o] === r.partner);
    if (left.length !== 1 || right.length !== 1) continue;
    const [a] = left, [b] = right;
    if (!available(a) || !available(b) || a.s || b.s || a.value == null || b.value == null) continue;
    const first = b.p === 'PICK' && b.rd === 1 && b.season === yrs[0];
    if (!(code === 'depth' ? own.has(a.id) && b.p !== 'WR' :
      code === 'swap' ? own.has(a.id) && a.p === 'WR' && b.p === 'RB' :
      code === 'D' ? b.p === 'QB' && b.age >= 30 :
      code === 'G' ? first && a.p !== 'PICK' :
      b.p === code && a.p !== code)) continue;
    const d = compare([a],[b],b.o);
    if (!d.ktc || d.ktc.t1 < Math.round(d.ktc.t2*(1-data.haircut))) continue;
    const gain = d.r - d.g;
    const rookie = data.evidence.some(x => x.n === a.n && x.o === me && x.p === a.p && x.r === 1);
    // Don't use the poor veteran WR result as a recommendation to sell rookies.
    const test = gain < 0 || d.mine <= 0 || (code === 'depth' && rookie);
    const score = (test ? -100 : 0) + (d.theirs > 0 ? 30 : 0) +
      (code === 'depth' && (first || b.p === 'RB') ? 10 : 0) + Math.min(d.mine,d.theirs);
    rows.push({a,b,gain,d,rookie,test,score});
  }
  const list = [];
  for (const r of rows.sort((a,b) => b.score - a.score)) {
    if (list.some(x => x.b.id === r.b.id || label(x.b) === label(r.b))) continue;
    list.push(r);
    if (list.length === 3) break;
  }
  if (!list.length) return hint('No unflagged one-for-one finder match clears the trade minimum.');
  return '<section class="insight-offers">' + list.map(({a,b,gain,d,rookie,test}) => {
    const note = gain < 0 || d.mine <= 0 ? 'Pass at this price' :
      test ? 'Rookie exception' : d.theirs > 0 ? 'Both lineups gain' : 'They may want more';
    return '<p>' + action(label(a) + ' → ' + label(b), 'offer:' + a.id + ':' + b.id, 'text') +
      '<b>' + lifeCash(gain) + '</b><small>' + note + ' · Lineups ' +
      lineCash(d.mine) + ' yours, ' + lineCash(d.theirs) + ' theirs</small></p>';
  }).join('') + '</section>';
}

function direction(code) {
  const h = data.research.mature.groups[code];
  const side = {
    depth: 'taking another position over a veteran WR13+',
    G: 'taking the April first', swap: 'taking the RB', QB: 'taking the QB',
    TE: 'taking the TE', D: 'passing on the older QB',
  }[code];
  return 'When Desk favored ' + side + ' and the market disagreed, that choice won ' +
    h.winPct + '% of ' + num(h.directcalls) + ' close comparisons, averaging ' + lifeCash(h.directdollars) +
    ' after balancing repeat players and years. Screening both sides for model risks left ' +
    num(h.directcleanN) + ' pairs at ' + lifeCash(h.directscreen) + '.';
}
function watch(code) {
  if (!data.comparable || !data.comparisons) return '';
  const names = candidates(code).filter(({p}) => available(p) && !p.s && (code !== 'swap' || p.p === 'WR'))
    .sort((a,b) => b.p.value - a.p.value).map(({p}) => {
      const rookie = data.evidence?.some(x => x.n === p.n && x.o === me && x.p === p.p && x.r === 1);
      return action(label(p) + (rookie ? ' (rookie)' : ''), 'player:' + p.id, 'text');
    });
  return '<details class="breakdown ideas"><summary>Your roster &amp; trade ideas</summary><p>' +
    (names.join(' · ') || 'No eligible match on your roster.') +
    '</p><p><b>Trade confidence · Low</b> · ' + direction(code) + '</p><p><b>Contending</b> · ' + advice[code][0] + '</p><p><b>Rebuilding</b> · ' + advice[code][1] + '</p>' + proposals(code) + hint('Tap to check both sides. Bold shows your lifetime gain or loss. Lineups cover 2027–31. A star marks a projected pick. Check again when trading reopens.') + '</details>';
}

function proof(x) {
  const {mature} = data.research, h = mature.groups[x.id];
  const years = mature.first === mature.last ? mature.first + ' only' : mature.first + '–' + mature.last;
  const closer = Math.abs(h.paid - h.cost) < Math.abs(h.paid - h.price_model) ? 'Market' : 'Desk';
  return '<p><b>' + (x.id === 'G' ? h.n + ' first-round slots' : h.players + ' players · ' + h.n + ' purchases') +
    '</b> · ' + x.month + ' ' + years + '</p><p>' + closer + ' closer to average prizes. Earned ' + usd(h.paid) +
    ', market ' + usd(h.cost) + ', Desk ' + usd(h.price_model) + '.</p>' +
    '<p><b>' + lifeCash(h.halfedge) + ' lifetime</b> vs ' + (x.id === 'swap' ? 'WRs' : 'alternatives') +
    ' at the same price. ' + lifeCash(h.trim) + ' after removing three big contributors.</p>';
}
export function insights() {
  const { leads, asof, audit } = data.research;
  const sf = key === 'sf';
  const depth = data.research.mature.groups.depth;
  const context = {
    depth: sf ? ['The market priced WR13+ below what they earned. Removing three players reverses the comparison.',
      'Revisit if another mature class also trails after outliers are removed.'] :
      ['Prices ran ' + usd(depth.cost-depth.paid) + ' above earnings. Including remaining value, ' + usd(depth.cost) + ' bought ' + usd(depth.gross) +
        '. Trade confidence is low. Selling lost ' + usd(Math.abs(depth.directscreen)) + ' after risk checks.',
      'Keep rookies and players earning lead targets. Reconsider if veterans catch up once roles settle.'],
    G: ['A first lets you wait for draft news or sell into rookie interest. Both prices missed the upside.',
      'Pass if rookie excitement pushes the asking price above a proven starter.'],
    swap: ['Managers may pay for years of WR starts while discounting a back’s shorter run. Both prices missed the RB earnings.',
      'Walk away if touches or goal-line work are split.'],
    QB: ['Easy waiver replacements can make a durable starter look expendable. Both prices missed by over $100.',
      'Pass if the new QB would sit behind your starter.'],
    D: ['Managers may pay for a familiar starter. Our older QB forecasts ran even higher than the market.',
      'Reconsider if his team commits to multiple seasons of starts.'],
    TE: ['One point per catch rewards volume here. Three players account for the apparent advantage.',
      'Pass if snaps mostly mean blocking. Tests gave no reason to cut every TE price.'],
  };
  const card = (x, i) =>
    `<article class="lead signal">
      <div><b>${esc(titles[x.id])}</b><small>${grade(audit[x.id])}</small></div>
      <h3>${esc(x.title)}</h3>
      <p>${context[x.id][0]}</p>
      ${proof(x)}
      ${x.id === 'depth' ? receiverTiers() : ''}
      ${watch(x.id)}
      <p><b>What changes the call</b> · ${context[x.id][1]}</p>
      <div>${data.comparable ? action('Roster fit', 'fit:' + x.id, 'text') : '<small>Waiting for matching rosters</small>'}${action('Evidence', 'lead:' + i, 'text')}</div>
    </article>`;
  return title('Insights', asof) +
    hint('Same budget, different returns. Lifetime dollars include prizes through 2025 and the average remaining value from Desk and market, discounted 8% a year.') +
    hint('Grades cover past group prices only. Individual trade calls have low confidence. Recheck Jan 31, 2027.') +
    '<div class="leads signals">' + leads.map(card).join('') + '</div>' +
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
    'Lifetime comparison',
    '<div class="prose"><h3>' +
      esc(x.title) +
      '</h3><p>' +
      esc(x.why) + ' ' + esc(x.caution) +
      '</p><p>Recheck Jan 31, 2027. The 2026 season stays out of this study.' +
      '</p></div>' +
      head('Who priced it better?') +
      assessment(data.research.audit[x.id]) +
      head('Trade check · Low confidence') +
      hint(direction(x.id)) +
      hint('Using the market alone for remaining value gives ' + lifeCash(h.directcross) + '. Dropping the three most helpful assets leaves ' + lifeCash(h.directdelete3) +
        '. These are simulated choices among similar Desk prices, within $37 or 25%, whichever is larger.') +
      head('Five or more seasons observed') +
      hint('Lifetime per purchase ' + lifeCash(h.halfedge) + '. 95% by ' + (x.id === 'G' ? 'slot ' : 'player ') +
        lifeRange([h.epL,h.epH]) + (h.edgeL == null ? '. Only one year to compare.' : '. By year ' + lifeRange([h.edgeL,h.edgeH]) + '.') +
        ' With the market alone for remaining value, ' + lifeCash(h.marketedge) + '.') +
      hint('Matching on similar Desk forecasts instead (within 5%), the market charged ' + usd(Math.abs(h.premium)) + (h.premium < 0 ? ' less' : ' more') + ' for this group. It returned ' +
        usd(Math.abs(h.output)) + (h.output < 0 ? ' less' : ' more') + ' across ' + h.equalN + ' purchases.') +
      hint('After injury, role and model-risk exclusions, ' + h.cleanN + ' purchases remained at ' +
        lifeCash(h.cleanhalfedge) + ' vs alternatives. This cannot rule out individual forecast errors.') +
      hint('Choosing by the model instead of by market rank changed ' + num(h.flips) + ' of ' + num(h.calls) +
        ' close pairs and returned ' + lifeCash(h.dollars) + ' per decision. Group averages can hide individual misses.') +
      head('Earlier study · Desk-only remaining value') +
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
          row(['Lifetime total', cost(x.grossa), cost(x.grossb)]),
          row(['Return per $100 paid', usd(x.pera), usd(x.perb)]),
        ],
      ) +
      hint(
        'Each $100 return scales each purchase before averaging. The dollar comparison deducts each side’s price. A small purchase can have a large percentage return.',
      ) +
      table(
        ['Difference', lifeCash(x.net)],
        [
          row(['Prizes less price', lifeCash(x.real)]),
          row(['Our remaining value gap', lifeCash(x.terminal)]),
          row(['Lifetime with market instead', lifeCash(x.marketNet)]),
          row(['95% range by year', lifeRange(x.season)]),
          row(['95% range by player', lifeRange(x.player)]),
          row(['Years with a gain', x.positive + ' of ' + x.years]),
        ],
      ) +
      hint(
        'We replayed the NFL results under your league’s rules. Our model estimates remaining value on August 28, 2026. Players off that board count as $0. Using DynastyProcess instead shows how much the result depends on who sets that price.',
      ) +
      hint(
        'Counting only replayed prizes less cost, the 95% range by year was ' +
          lifeRange(x.cashRange) +
          '. Removing the three players who most favored the result left a lifetime gap of ' +
          lifeCash(x.trim) +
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
