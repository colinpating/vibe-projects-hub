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
function note(code, r) {
  if (code === 'D' && !r) return 'No matching quarterback on this roster.';
  if (!r || !available(r.p) || !r.comparison) return 'Check availability and role before making an offer.';
  const below = r.comparison.gap < 0;
  if (below && !bestSwap(r)) return 'No straight swap clears both lineups and your price.';
  switch (code) {
    case 'depth':
      return below ? 'Check the role and compare a starter at the same price.' :
        'Check his role and the cost of replacing his starts.';
    case 'TE':
      return 'Check targets before starting. Rebuild? Watch routes.';
    case 'G':
      return 'Check the price of a starter against the pick. Recheck in April.';
    case 'QB':
      return 'One starter counts. Check the upgrade before paying for depth.';
    case 'D':
      return 'Check QB2 job security and the cost of replacing his starts.';
    case 'swap':
      return 'Check workload and cost first. ' + r.comparison.peers.length + ' RB matches.';
  }
}

export function roster() {
  if (!data.comparable || !data.comparisons || !data.season?.next)
    return head('For your team') + hint('Waiting for matching rosters, prices and playoff odds. The historical comparisons below are still available.');
  const chance = data.season.next.playoffs;
  const lines = data.research.leads.map(({ id }) => {
    const r = focus(id);
    const subject = r ? label(r.p) + (r.rank ? ' (KTC WR' + r.rank + ')' : '') : titles[id];
    const what = id === 'swap' ? ' vs RBs' : '';
    return row([action(subject + what + '<small>' + note(id, r) + '</small>', 'fit:' + id, 'deal'),
      r?.comparison ? lifeCash(r.comparison.gap) : '—']);
  });
  return head('For your team', shortDate(data.market)) +
    hint('<b>2027 playoffs ' + pct(chance) + '.</b> ' +
      link('league/window', 'Lineup rank') + ' #' + windows[me][0].rank + ' in 2027, #' + windows[me][2].rank +
      ' in 2029. Career dollars vs average at similar KTC prices. No bids assumed.') +
    table(['Roster fit', 'Peer gap'], lines, 'deals');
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
export function insights() {
  const { leads, asof, audit } = data.research;
  const miss = a => 'Price missed by ' + usd(Math.abs(a.theirs)) +
    (a.controlled?.every(x => x > a.band) ? '. Both prices ran high after exclusions.' : '.');
  // A group comparison cannot clear this week's player-specific risks.
  const checks = {
    depth: ['Would another starter improve both lineups?', 'Could this receiver still lead his team in targets?'],
    D: ['How secure is his job as your second starter?', 'How many seasons of starts can you count on?'],
    TE: ['Is he earning targets or mainly blocking?', 'Is there a route to a larger receiving role?'],
    G: ['Would the return start every week?', 'Can you wait for the rookie to develop?'],
    QB: ['Would he start ahead of your current QB?', 'How secure is the job and the rushing workload?'],
    swap: ['Can you spare a starting receiver for goal-line carries?', 'Would a committee erase the advantage?'],
  };
  const prompt = (x, i) => audit[x.id].grade === 'High' ? esc(i ? x.later : x.now) : checks[x.id]?.[i] || 'Check the forecast and both lineups.';
  const card = (x, i) =>
    `<article class="lead">
      <h3>${esc(x.title)}</h3>
      <p><b>${grade(audit[x.id])}</b></p>
      <p>Prize check only · ${audit[x.id].n} from ${audit[x.id].years.join(", ")} · Model ${usd(audit[x.id].model)} · Price ${usd(audit[x.id].price)} · Earned ${usd(audit[x.id].earned)}</p>
      <p><b>${lifeCash(x.net)} per purchase</b> in lifetime dollars vs alternatives · 95% by entry year ${lifeRange(x.season)}</p>
      <p>Prize gap after cost ${lifeCash(x.real)} · Future value gap ${lifeCash(x.terminal)}</p>
      <p><b>Contending?</b> ${prompt(x, 0)}</p>
      <p><b>Rebuilding?</b> ${prompt(x, 1)}</p>
      ${audit[x.id].grade === 'High' ? '<p>' + miss(audit[x.id]) + '</p>' : ''}
      <div><small>${lifeSample(x)}</small>${action('Evidence', 'lead:' + i, 'text')}</div>
    </article>`;
  return (
    title('Insights', asof) +
    hint('Lifetime gaps include our estimate of remaining value. Confidence checks our forecast against DynastyProcess on 5–7 completed seasons of prizes alone.') +
    data.ui.roster() +
    (data.comparable ? reviews(true) : '') +
    questions(data.research) +
    head('Leads we’re testing', 'Market confidence') +
    hint(
      'Lifetime includes our remaining value, discounted with prizes at 8% yearly. Treat low-confidence ideas as questions about the forecast. Recheck Jan 31, 2027.',
    ) +
    '<div class="leads">' +
    leads.map(card).join('') +
    '</div>' +
    data.ui.summaries(data.research)
  );
}
export function leadSheet(x) {
  const years = 2026 - x.start;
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
      head('Lifetime estimate · all purchases') +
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
