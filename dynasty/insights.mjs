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
  depth: ['Ask a WR-needy team for a starter. Protect your top targets.', 'Keep a potential target leader. Ask for draft capital on the rest.'],
  D: ['Keep two starters. Check job security before paying for a third.', 'Ask a QB-short contender for a pick while the job is secure.'],
  TE: ['Start the TE earning targets. A full point per catch rewards volume.', 'Keep a young route runner. Pass on paying extra for a backup.'],
  G: ['Only move the pick for a weekly starter.', 'Wait for draft demand. Keep the pick if offers stall.'],
  QB: ['Start your best QB. Buy cheap injury cover.', 'Keep a secure starter unless a buyer pays for several seasons.'],
  swap: ['Offer WR depth for reliable goal-line work.', 'Keep the WR over a short-term committee back.'],
};

function candidates(code) {
  return data.comparisons[code].map((r) => ({ ...r, p: assets[r.asset] }));
}
function focus(code) {
  const list = candidates(code);
  const ready = list.filter((r) => r.comparison && !r.p.s);
  const high = ['TE', 'QB'].includes(code);
  if (code === 'swap') return ready.filter((r) => r.p.p === 'WR' && r.comparison.gap < 0)
    .sort((a, b) => a.comparison.gap - b.comparison.gap)[0];
  return ready.sort((a, b) => high ? b.comparison.gap - a.comparison.gap : a.comparison.gap - b.comparison.gap)[0] || list[0];
}
function readout(code, r) {
  if (!r) {
    if (code === 'D') {
      const oldest = mine().filter((p) => p.p === 'QB' && p.age).sort((a, b) => b.age - a.age)[0];
      if (oldest && oldest.age < 30) return 'No match. ' + esc(oldest.n) + ' is your oldest at ' + oldest.age.toFixed(1) + '.';
    }
    return candidates(code).length ? 'No clear comparison at current prices.' : 'None on your roster.';
  }
  const tag = r.rank ? 'WR' + r.rank : r.p.p === 'PICK' ? 'pick' : r.p.p;
  const signed = r.comparison ? lifeCash(r.comparison.gap) : 'No comparison';
  return '<b>' + label(r.p) + '</b> ' + tag + ' ' + signed;
}
function note(code, r) {
  if (code === 'D' && !r) return 'No match. Protect QB2 now. Avoid aging QBs in a rebuild.';
  if (!r || r.p.s || !r.comparison) return 'Check availability and role before making an offer.';
  const below = r.comparison.gap < 0;
  switch (code) {
    case 'depth':
      return below ? 'Shop for a starter. Rebuild? Hold if targets grow.' :
        'Keep for starts or upside. Check the role before selling.';
    case 'TE':
      return 'Check targets before starting. Rebuild? Watch routes.';
    case 'G':
      return 'Ask for a starter. Rebuild? Wait for April.';
    case 'QB':
      return 'Add a cheap backup. Rebuild? Sell only at a premium.';
    case 'D':
      return 'Contend? Protect QB2. Rebuild? Ask a QB-needy team for picks.';
    case 'swap':
      return 'Ask for a starter. Rebuild? Hold. ' + r.comparison.peers.length + ' RB matches.';
  }
}

export function roster() {
  if (!data.comparable || !data.comparisons || !data.season?.next)
    return head('For your team') + hint('Waiting for matching rosters, prices and playoff odds. The historical comparisons below are still available.');
  const chance = data.season.next.playoffs;
  const lines = data.research.leads.map(({ id }) => {
    const r = focus(id);
    const subject = r ? label(r.p) + (r.rank ? ' (WR' + r.rank + ')' : '') : titles[id];
    const what = id === 'swap' ? ' vs RBs' : '';
    return row([action(subject + what + '<small>' + note(id, r) + '</small>', 'fit:' + id, 'deal'),
      r?.comparison ? lifeCash(r.comparison.gap) : '—']);
  });
  return head('For your team', shortDate(data.market)) +
    hint('<b>2027 playoffs ' + pct(chance) + '.</b> ' +
      link('league/window', 'Lineup rank') + ' #' + windows[me][0].rank + ' in 2027, #' + windows[me][2].rank +
      ' in 2029. Career value vs players at similar KTC prices. Tap for all matches.') +
    table(['Roster fit', 'Model gap'], lines, 'deals');
}

// Stress-test the most conspicuous WR discount against a manager's incentive.
// Use the same lineup calculation as the calculator. Never treat a quote as a bid.
function comparisonExample(code, r) {
  if (!['depth', 'swap'].includes(code) || !r?.comparison || r.p.s || r.comparison.gap >= 0) return '';
  const options = r.comparison.peers.map(i => assets[i]).filter(q => !q.s)
    .map(q => ({ q, ...compare([r.p], [q], q.o) }))
    .filter(d => d.ownSeasons[0] > 0 && d.mine > 0)
    .sort((a, b) => b.theirs - a.theirs);
  if (!options.length) return hint('No player without a listed injury or status improves both your first year and your five-year lineup at this price.');
  const best = options[0];
  const reason = best.theirs < 0
    ? 'The other team loses points in every swap on this shortlist. A straight swap looks unlikely.'
    : 'The other side may value receiver depth. Confirm the role before offering.';
  return hint('Example only. For ' + label(best.q) + ', your five-year lineup changes by ' +
    sign(best.mine, 2) + ' points and ' + name(best.q.o) + ' by ' + sign(best.theirs, 2) + '. ' + reason +
    ' ' + action('Compare both sides', 'offer:' + r.asset + ':' + best.q.id, 'text'));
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
    action(label(p), 'player:' + p.id, 'text') + '<br><small>' + esc([rank ? 'WR' + rank : p.p, p.s, !eligible && 'Outside top 180'].filter(Boolean).join(' / ')) + '</small>',
    price(p.value),
    comparison ? lifeCash(comparison.gap) : '—',
    comparison?.peers.length ?? '—',
  ]));
  const warn = {
    depth: 'Ask a manager short on receivers who expects a bigger role. Don’t sell a starter at a discount just because of his rank.',
    D: 'The cutoff uses current age. Recheck in August, when the historical comparison starts.',
    TE: 'The premium pays for catches. A rookie projection still leans on draft position, and an injured TE may miss starts.',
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

function priceChart({ gaps, date }) {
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
    'Model minus KTC per team', shortDate(date), w, 116, svg, marks,
    'A plus means the model allocates more of the same budget.', true);
}

export function summaries({ close, positions, deals }) {
  return head('Close calls', 'Lifetime gap') +
    close.map(({label, net, reason}) => '<div class="count"><span><b>' + esc(label) + '</b> ' + esc(reason) + '</span><b>' + lifeCash(net) + '</b></div>').join('') +
    '<div class="leads">' + priceChart(positions) +
    '<div>' + head('Trades that happened', link('trades/history', 'All deals')) +
    table(['Trade', 'Deals', 'Prize gap'], deals.map(({type, n, margin}) => {
      const [a, b] = categories[type];
      return row([type === 'te' ? 'TE vs no TE (premium only)' : a + ' <small>vs ' + b + '</small>', num(n), signedCash(margin)]);
    })) +
    hint('First side’s extra prizes in the first full season. Future picks start at $0. Provisional.') + '</div></div>';
}
