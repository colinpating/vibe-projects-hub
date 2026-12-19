const $ = (q) => document.querySelector(q);
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const num = (x) => Math.round(x).toLocaleString('en-US');
const usd = (x) => '$' + num(x);
const sign = (x, n = 1) => (+x.toFixed(n) > 0 ? '+' : +x.toFixed(n) < 0 ? '−' : '') + Math.abs(x).toFixed(n);
const add = (arr, fn) => arr.reduce((v, p, i) => v + fn(p, i), 0);
const pos = (p) => '<span class="badge ' + p + '">' + (p === 'PICK' ? 'Pick' : p) + '</span>';
const shortDate = (date) =>
  new Date(date.slice(0, 10) + 'T12:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
const sources = new Map();
function read(path) {
  if (!sources.has(path)) {
    sources.set(
      path,
      fetch(path, { cache: 'no-cache' })
        .then((r) => {
          if (!r.ok) throw Error(path);
          return r.json();
        })
        .catch((e) => {
          sources.delete(path);
          throw e;
        }),
    );
  }
  return sources.get(path);
}
async function load(k, section, view) {
  const tab = (dir, file) => read('../' + dir + '/' + file + '-' + k + '.json');
  const market = (file) => tab('ktc-redux', file);
  if (section === 'insights' && view === 'positions') {
    const [history, ui] = await Promise.all([tab('dynasty', 'positional'), import('./positions.mjs')]);
    if (history.format !== k) throw Error('Position study format mismatch');
    return { priceStudy: history, ui };
  }
  if (section === 'insights') {
    const [research, ui, roster] = await Promise.all([
      tab('dynasty', 'research'), import('./insights.mjs'), load(k, 'desk').catch(() => ({})),
    ]);
    if (research.league !== k) throw Error('Research format mismatch');
    return { ...roster, research, ui };
  }
  if (section === 'trades' && view === 'history') return { study: await tab('dynasty', 'trades') };
  const [v, c, s, board, deals, latest] = await Promise.all([
    market('values'),
    market('insights'),
    tab('maxpf/data', 'desk').catch(() => null),
    section === 'draft' ? tab('nfl-prospect-model', 'board') : null,
    view === 'finder' ? market('trades') : null,
    section === 'league' ? read('../maxpf/data/latest.json') : null,
  ]);
  if (
    v.league !== k ||
    c.league !== k ||
    v.run !== c.run ||
    (deals && (deals.league !== k || deals.run !== c.run)) ||
    (board && board.league !== k)
  )
    throw Error('Different releases');
  const model = {
    ...v,
    market: c.market,
    built: c.built,
    rosters: c.rosters,
    haircut: c.haircut,
    tiers: c.tiers,
    history: v.history,
    top: Math.max(...v.assets.map((a) => a.k || 0)),
    finder: deals?.comparisons,
    rook: board?.rankings,
    boardDate: board?.snapshot,
    consensus: board?.consensus,
  };
  model.assets = v.assets.map((p, id) => ({
    ...p,
    id,
    value: p.t ? Math.round(add(p.t, (x) => x) * 3700) / 100 : null,
    flag: c.rbFlags[p.n],
  }));
  const fresh = s && !s.failed && s.league === k && s.owner === v.me && s.season + 1 === c.years[0];
  model.season = fresh ? s : null;
  model.matched = fresh && s.run === v.run;
  model.comparable = model.matched && Math.abs(Date.parse(c.rosters) - Date.parse(c.market)) < 7 * 86400000;
  model.picks = [];
  if (model.matched)
    for (const pick of s.picks) {
      const p = model.assets.find(
        (x) => x.season === s.season + 1 && x.rd === pick.round && x.frm === pick.origin && x.o === v.me,
      );
      if (!p) throw Error('Draft pick ownership changed');
      p.fixed = pick.fixed;
      model.picks.push(p.id);
    }
  if (latest && fresh) {
    const league = latest.leagues.find((l) => Boolean(l.slots?.includes('superflex')) === (k === 'sf'));
    if (
      league &&
      !league.error &&
      league.updated === s.run &&
      s.run === latest.generated &&
      league.me === s.owner &&
      league.teams.every((t, i) => t === v.teams[i])
    ) {
      model.now = league.now?.rows;
      if (!league.next?.error) model.next = league.next?.rows;
      model.sims = league.sims;
    }
  }
  return model;
}
function sourceNote() {
  if (data.study || data.research || data.priceStudy) return '';
  const labels = [];
  if (data.market !== data.built) labels.push('KTC ' + shortDate(data.market));
  if (data.rosters !== data.built) labels.push('Rosters ' + shortDate(data.rosters));
  if (!data.matched)
    labels.push(
      data.season
        ? 'MaxPF ' + shortDate(data.season.run) + '. Redux from ' + shortDate(data.built) + '.'
        : 'MaxPF unavailable. Check ownership before trading.',
    );
  if (!data.comparable) labels.push('Watchlist and trade finder paused until roster and market dates align.');
  if (
    data.boardDate &&
    new Date(data.boardDate).toDateString() !== new Date(data.built + 'T12:00:00').toDateString()
  )
    labels.push('Rookies ' + esc(data.boardDate));
  return labels.length ? hint(labels.join(' / ')) : '';
}

let date;
let key, data, assets, me, partner, selected, windows, ranked, state, page, sub;
const body = $('main'),
  sheet = $('dialog');
const fmt = (x) => (x == null ? '—' : num(x)),
  pct = (x) => (x * 100).toFixed(1) + '%',
  price = (x) => (x == null ? '—' : usd(x)),
  dif = (x, n = 1) => '<span class="' + (x > 0 ? 'up' : x < 0 ? 'down' : '') + '">' + sign(x, n) + '</span>',
  gap = (x) => (x == null ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x))),
  name = (o) => esc(data.teams[o]),
  mine = () => assets.filter((p) => p.o === me),
  label = (p) => (p.p === 'PICK' ? p.season + ' ' + p.x : esc(p.n)),
  blurb = (p) =>
    p.p === 'PICK'
      ? name(p.frm)
      : [p.nfl, p.age ? 'Age ' + p.age.toFixed(1) : '', p.s].filter(Boolean).join(' / '),
  action = (inner, what, cls = '') =>
    '<button class="' + cls + '" data-do="' + what + '">' + inner + '</button>',
  options = (items, v) =>
    items
      .map(
        ([a, t]) =>
          '<option value="' +
          esc(a) +
          '" ' +
          (String(v) === String(a) ? 'selected' : '') +
          '>' +
          esc(t) +
          '</option>',
      )
      .join(''),
  select = (id, t, items, v) =>
    '<select id="' + id + '" aria-label="' + t + '">' + options(items, v) + '</select>',
  link = (hash, t) => '<a href="#' + hash + '">' + t + '</a>',
  head = (h, aside = '') => '<div class="section"><h2>' + h + '</h2>' + aside + '</div>',
  hint = (t) => '<p class="hint">' + t + '</p>',
  title = (t, d = date) => '<div class="title"><h1>' + t + '</h1><time>' + d + '</time></div>',
  row = (a) =>
    '<tr>' + a.map((v, i) => (i ? '<td>' + v + '</td>' : '<th scope="row">' + v + '</th>')).join('') + '</tr>',
  table = (h, rows, cls = '') =>
    '<table class="' +
    cls +
    '"><thead><tr>' +
    h.map((v) => '<th scope="col">' + v + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.join('') +
    '</tbody></table>',
  pill = (k, t, sel) => '<button data-do="' + k + '" aria-pressed="' + !!sel + '">' + t + '</button>',
  playerLink = (p) => action(label(p), 'player:' + p.id, 'text'),
  roles = { QB1: 'Starting QB', QB2: 'Second QB', TE1: 'Starting TE', WR2: 'Second WR', RB2: 'Second RB' };
const sections = office.sections;
function median(a) {
  a.sort((x, y) => x - y);
  return (a[5] + a[6]) / 2;
}
function init(k, model) {
  data = model;
  if (!state || key !== k) {
    state = null;
    selected = null;
  }
  key = k;
  if (!data.assets) {
    state ??= { trades: 0, insights: 0 };
    return;
  }
  me = data.me;
  assets = data.assets;
  ranked = assets.filter((p) => p.p !== 'PICK').sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  ranked.forEach((p, i) => (p.rank = p.t ? i + 1 : '—'));
  const contributions = data.teams.map(() =>
    yrs.map(() => ({ QB: 0, RB: 0, WR: 0, TE: 0, PICK: 0 })));
  const scores = data.teams.map((_, o) => {
    const roster = assets.filter(p => p.o === o);
    return yrs.map((_, i) => windowValue({ ...data, years: yrs }, roster, i, contributions[o][i]));
  });
  windows = scores.map((s, o) =>
    s.map((v, h) => {
      const rivals = scores
        .filter((_, i) => i !== o)
        .map((a) => a[h])
        .sort((a, b) => b - a);
      const positionRanks = ['QB', 'RB', 'WR', 'TE'].map(pos => ({
        pos, rank: 1 + contributions.filter(t => t[h][pos] > contributions[o][h][pos] + 1e-9).length,
      })).sort((a, b) => a.rank - b.rank);
      return { me: v, rank: 1 + rivals.filter((x) => x > v + 1e-9).length, cut: rivals[5], positionRanks };
    }),
  );
  data.positions = Object.keys(contributions[me][0]).map((pos) => {
    const totals = contributions.map(team => add(team, season => season[pos]));
    return { pos, me: totals[me], median: median(totals) };
  });
  if (selected) return;
  state = {
    pos: 'All',
    q: '',
    age: '',
    o: '',
    nfl: '',
    sort: 'value',
    dir: -1,
    rook: 'All',
    players: 0,
    draft: 0,
    trades: 0,
    insights: state?.insights || 0,
    league: 0,
    both: true,
    yr: 2027,
    mockPick: null,
    tradePos: 'All',
  };
  example();
}
function example() {
  const names =
    key === 'sf'
      ? ['Ashton Jeanty', 'Chris Olave', 'Puka Nacua']
      : ['Tetairoa McMillan', 'Cam Skattebo', "Ja'Marr Chase"];
  partner = me === 0 ? 1 : 0;
  selected = new Set();
  const parts = names.map((n) => assets.find((p) => p.n === n));
  if (parts[0]?.o === me && parts[1]?.o === me && parts[2] && parts[2].o !== me) loadDeal(names);
  else if (data.roles) partner = assets.find((p) => p.o !== me).o;
}
function loadDeal(names) {
  const all = names.map((n) => assets.find((p) => p.n === n));
  partner = all.find((p) => p.o !== me)?.o ?? partner;
  selected = new Set(all.map((a) => a.id));
}
function tabs(arr) {
  return (
    '<div class="tabs">' +
    arr
      .map(
        ([id, t], i) =>
          '<a href="#' +
          page +
          (i ? '/' + id : '') +
          '" ' +
          (sub === id ? 'aria-current="page"' : '') +
          '>' +
          t +
          '</a>',
      )
      .join('') +
    '</div>'
  );
}
function pager(count, n = 8) {
  const start = state[page] * n + 1;
  const ranges = Array.from({ length: Math.ceil(count / n) }, (_, i) => [
    i,
    i * n + 1 + '–' + Math.min((i + 1) * n, count) + ' of ' + count,
  ]);
  return count <= n
    ? ''
    : '<div class="pager">' +
        (start === 1 ? '<span>Previous</span>' : action('Previous', 'pg:-1')) +
        (ranges.length > 3
          ? select('jump', 'Jump to rows', ranges, state[page])
          : '<span>' + ranges[state[page]][1] + '</span>') +
        (start + n > count ? '<span>Next</span>' : action('Next', 'pg:1')) +
        '</div>';
}
function batch(rows, n = 8) {
  return rows.slice(n * state[page], n * (state[page] + 1));
}
function filters(field) {
  return (
    '<div class="filters">' +
    ['All', 'QB', 'RB', 'WR', 'TE'].map((p) => pill(field + ':' + p, p, state[field] === p)).join('') +
    '</div>'
  );
}
function openSheet(h, s) {
  sheet.innerHTML =
    '<div class="sheetTitle"><h2 id="sheet-title">' + h + '</h2>' + action('Close', 'close') + '</div>' + s;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function flagText(p) {
  return p.flag === 'low' ? 'Early-drafted RBs have sometimes beaten our forecasts' : 'Model may run high';
}
// Gross gain before the other side of a trade is specified.
function rosterImpact(p) {
  const before = mine(),
    after = p.o === me ? before.filter((x) => x !== p) : [...before, p];
  return add(yrs, (_, i) => teamValue(data, after, i) - teamValue(data, before, i));
}
function fitNote(p) {
  if (!p.t) return '';
  const owned = p.o === me;
  const caution =
    owned && p.p === data.roles[5][0][0].slice(0, 2)
      ? ' This is your top need. Check the replacement before selling.'
      : '';
  return hint(
    (owned ? 'Removing this asset' : 'Adding this asset') +
      ' changes your 2027–31 lineup by ' +
      sign(rosterImpact(p), 2) +
      ' points before the return.' +
      caution,
  );
}
// MaxPF publishes first. Keep live rights distinct from last week's prices.
function pendingPicks() {
  const picks = data.season?.picks;
  if (!picks) return hint('Pick ownership unavailable. ' + fullLink('season', 'Check MaxPF'));
  if (!picks.length) return hint('No 2027 picks owned.');
  return (
    head('My 2027 picks') +
    table(
      ['Round', 'Original team', 'Average slot'],
      picks.map((p) =>
        row([p.round, p.own ? 'Yours' : esc(p.from), p.fixed ? num(p.exp) + ' fixed' : p.exp.toFixed(1)]),
      ),
    ) +
    hint('Prices will return after the roster update. ' + fullLink('season', 'Check MaxPF'))
  );
}
function desk() {
  const season = data.season?.next,
    need = data.roles['5'][0],
    flags = mine().filter((p) => p.flag),
    pool = ranked.filter((p) => p.k > 0 && p.gap != null && !p.s && p.value >= 37),
    buy = pool
      .filter((p) => p.o !== me && p.gap < 0)
      .sort((a, b) => a.gap - b.gap)
      .find((p) => rosterImpact(p) >= 1),
    sell = pool.filter((p) => p.o === me && p.gap > 0).sort((a, b) => b.gap - a.gap)[0];
  const anytime = (t, p) =>
    !p
      ? hint(t + ' unavailable')
      : '<button class="move" data-do="player:' +
        p.id +
        '"><b>' +
        t +
        '</b><span>' +
        pos(p.p) +
        esc(p.n) +
        '</span><span>' +
        gap(p.gap) +
        ' KTC</span></button>';
  const marks = (kind) =>
    '<div class="flagline"><span>' +
    flagText({ flag: kind }) +
    '</span><div>' +
    flags
      .filter((p) => p.flag === kind)
      .map(playerLink)
      .join(', ') +
    '</div></div>';
  return (
    title('<span class="phone">cpdodger</span><span class="wide">My team</span>') +
    '<div class="twocol home"><div class="overview"><div class="wide">' +
    head('cpdodger', link('league', 'League odds')) +
    '</div>' +
    table(
      ['2026 record', '2027 playoffs', '2027 title'],
      [
        row([
          link('league/standings', data.season?.now?.record?.replace('-', '–') || '—'),
          link('league', season ? pct(season.playoffs) : '—'),
          link('league', season ? pct(season.title) : '—'),
        ]),
      ],
      'record',
    ) +
    windowPlot(me, true) +
    '</div><div class="moves">' +
    (!data.comparable
      ? head('Offseason watchlist') +
        hint('Waiting for matching prices. ' + link('players', 'Browse dated values'))
      : head('Offseason watchlist', link('trades/finder', 'Trade finder')) +
        '<button class="move" data-do="needs"><b>Top need</b><span>' +
        pos(need[0].slice(0, 2)) +
        roles[need[0]] +
        '</span><span>' +
        sign(need[1], 2) +
        ' pts</span></button>' +
        anytime('Buy', buy) +
        anytime('Sell', sell) +
        hint(
          (sell && sell.p === need[0].slice(0, 2)
            ? 'KTC gaps. Replace the ' + sell.p + ' if you sell. '
            : 'KTC gaps only. Check roster fit. ') +
            action('How it works', 'method', 'text') +
            '<span class="desk-extra">Top need shows the extra lineup points a league median starter would add over five seasons, before trade costs.</span>',
        )) +
    '</div><div class="pickline">' +
    head('My 2027 picks', '<span>* Projected</span>' + link('draft', 'Draft board')) +
    '<div class="strip">' +
    (!data.matched
      ? hint(
          data.season
            ? link('draft', data.season.picks.length + ' picks. Check ownership')
            : 'Waiting for MaxPF.',
        )
      : !data.picks.length
        ? hint('No 2027 picks owned.')
        : data.picks
            .map((id) => action(assets[id].x + (!assets[id].fixed ? '*' : ''), 'player:' + id))
            .join('')) +
    '</div>' +
    '<div class="wide">' +
    (data.matched ? hint('Choose a pick for its original team and value.') : '') +
    '</div></div><div class="flags">' +
    head('RB model flags', action('See roster', 'roster:' + me, 'text')) +
    (flags.length ? '' : hint('No current flags on your backs.')) +
    ['low', 'high']
      .filter((k) => flags.some((a) => a.flag === k))
      .map(marks)
      .join('') +
    '</div></div>'
  );
}
function needs() {
  const rolesByYear = (y) => Object.fromEntries(data.roles[y]);
  openSheet(
    'Team needs',
    hint(
      'Each row adds the league’s median player at that spot. We refill your lineup and count the extra points before trade costs.',
    ) +
      table(
        ['Upgrade', '1 year', '3 years', '5 years'],
        data.roles[5].map(([k]) =>
          row([
            roles[k],
            ...[1, 3, 5].map((v) => {
              const x = rolesByYear(v)[k];
              return x == null ? '—' : dif(x, 2);
            }),
          ]),
        ),
      ) +
      positionPlot() +
      '<div class="section">' +
      link('trades/finder', 'Find a trade') +
      action('Browse players', 'browse:' + data.roles[5][0][0].slice(0, 2), 'text') +
      '</div>',
  );
}
function method() {
  openSheet(
    'Reading the prices',
    '<div class="prose"><h3>Model dollars</h3><p>These estimate the extra prizes a player could earn for an average roster. One payout point is $37. Prices discount five seasons at 8% a year and include an adjustment for later years. Your lineup fit can change the result. First pays $3,700, second $1,250 and third $500. The weekly high score pays $40 in the regular season only.</p><h3>KTC gap</h3><p>We compare KeepTradeCut (KTC) with the usual KTC price of veterans at the same model value. A minus sign means cheaper. A plus sign means pricier. Neither proves the market is wrong.</p><h3>RB flags</h3><p>These describe past forecast errors. We hide the early-round note when the usual KTC quote for a player’s model value is at least 20% above his market price. This is a display choice.</p><h3>Offseason watchlist</h3><p>Buy shows the largest discount that adds at least one lineup point over five seasons before trade costs. This cutoff is a browsing aid. Sell shows the largest premium on your roster. We only count players with at least $37 in value, a market quote and no listed injury or other status. For a quick sale, the calculator allows a 3% discount on the adjusted KTC price. That allowance is untested.</p><p>Top need tests adding a league median starter for 2027–31. The trade calculator checks the actual cost to each lineup.</p><p>Market ' +
      shortDate(data.market) +
      '. Rosters ' +
      shortDate(data.rosters) +
      '.</p></div>',
  );
}
function playerSheet(p) {
  const pick = p.p === 'PICK',
    flag = p.flag,
    low = flag === 'low',
    sf = key === 'sf';
  const study = 'https://github.com/colinpating/MaxPF/blob/ca41e5889898aacb2b92e93885afd8014dc7fb24/fit/';
  const jeanty = p.n === 'Ashton Jeanty' && p.p === 'RB' && p.value != null &&
    ranked.filter(a => a.p === 'RB' && a.value > p.value).length === 1;
  const caution = flag
    ? '<div class="warning"><b>' +
      flagText(p) +
      '.</b> ' +
      (low
        ? 'In years two and three, backs drafted in rounds 1–3 earned about ' +
          (sf ? '$87' : '$85') +
          ' more than projected on average. That’s forecast error, not a comparison with KTC.'
        : 'Late or undrafted backs with strong rookie years earned ' +
          (sf
            ? '$64 less on average. Only 11 backs qualified and the range includes zero.'
            : '$149 less on average. Only seven backs qualified.')) +
      ' Prices don’t include this 2016–23 finding.<details><summary>Study and limits</summary><p>We compared rookie Week 14 prices with payouts in years two and three. The 95% range for price minus payouts was ' +
      (low
        ? (sf ? '−$160 to −$12' : '−$166 to −$5') + ' across 55 backs.'
        : (sf ? '−$57 to +$182.' : '+$17 to +$290.') +
          ' A strong rookie had at least eight games with stats and positive total points above replacement by Week 14.') +
      ' We hide the early-round note when the usual KTC quote for our model value is at least 20% above the actual market quote. Less certain entering year three. This flag says nothing about market demand.</p><a href="' +
      study +
      'rb_retention/RESULTS4.md#what-is-mispriced">Price study</a> / <a href="' +
      study +
      'market/rb_capital/RESULTS.md">Draft history</a></details></div>'
    : '';
  const context = pick
    ? (p.frm === me ? 'Your own pick. ' : 'Acquired from ' + name(p.frm) + '. ') +
      (p.fixed
        ? 'The slot is fixed.'
        : 'Projected slot ' + p.x + ' with a range of ' + p.lo + ' to ' + p.hi + '.')
    : blurb(p) + '<br>Rostered by ' + name(p.o);
  const history = pick
    ? ''
    : head('Price history') +
      table(
        ['Date', 'KTC', 'Model $'],
        [
          row([shortDate(data.market), fmt(p.k), price(p.value)]),
          ...p.history
            .map((v, j) =>
              v
                ? row([
                    new Date(data.history[j] + 'T12:00Z').toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      timeZone: 'UTC',
                    }),
                    num(v),
                    '—',
                  ])
                : '',
            )
            .reverse(),
        ],
      ) +
      hint('Earlier forecasts used different prize assumptions, so only the KTC quotes are comparable.');
  openSheet(
    pos(p.p) + label(p),
    '<div class="facts"><span>' +
      context +
      '</span>' +
      action('Start trade', 'start:' + p.id, 'primary') +
      '</div>' +
      (jeanty ? '<div class="warning">Already priced as our RB2. His receiving workload supports that price, but there\'s limited evidence for another increase.</div>' : '') +
      caution +
      table(['Model value', 'KTC', 'KTC gap'], [row([price(p.value), fmt(p.k), gap(p.gap)])]) +
      hint(
        p.gap == null
          ? 'No comparable KTC price.'
          : p.gap
            ? num(Math.abs(p.gap)) +
              ' KTC points ' +
              (p.gap < 0 ? 'below' : 'above') +
              ' the usual ' +
              num(p.k - p.gap) +
              ' for veterans with this model value.'
            : 'At the typical market price.',
      ) +
      fitNote(p) +
      (p.t ? career(p) : hint('Too little playing time to price this player.')) +
      history +
      '<div class="section">' +
      action('How prices work', 'method', 'text') +
      link('trades/finder', 'Trade finder') +
      '</div>',
  );
}
const search = (id, t, v = '') =>
  '<input type="search" autocomplete="off" id="' +
  id +
  '" aria-label="' +
  t +
  '" placeholder="' +
  t +
  '" value="' +
  esc(v) +
  '">';
function players() {
  const owners = data.teams
    .map((t, i) => [i, i === me ? 'My team' : t])
    .sort((a, b) => (b[0] === me) - (a[0] === me));
  const nfl = [...new Set(ranked.map((p) => p.nfl))].sort().map((t) => [t, t]);
  return (
    title('Player values') +
    '<div class="tools">' +
    search('find', 'Search ' + ranked.length + ' players', state.q) +
    filters('pos') +
    '<div class="dropdowns">' +
    select(
      'age',
      'Age band',
      [
        ['', 'All ages'],
        ['young', 'Under 24'],
        ['mid', '24 to 27'],
        ['old', '28 to 30'],
        ['vet', '31 and up'],
      ],
      state.age,
    ) +
    select('o', 'Fantasy team', [['', 'All rosters'], ...owners], state.o) +
    select('nfl', 'NFL team', [['', 'NFL team'], ...nfl], state.nfl) +
    '</div></div><div id="results">' +
    playerRows() +
    '</div>'
  );
}
const normalized = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function playerRows() {
  const s = state;
  const list = ranked.filter(
    (p) =>
      (s.pos === 'All' || s.pos === p.p) &&
      (!s.age ||
        (p.age != null &&
          s.age === (p.age < 24 ? 'young' : p.age < 28 ? 'mid' : p.age < 31 ? 'old' : 'vet'))) &&
      (s.o === '' || +s.o === p.o) &&
      (!s.nfl || p.nfl === s.nfl) &&
      normalized(p.n).includes(normalized(s.q)),
  );
  list.sort((a, b) => {
    const v = a[s.sort],
      u = b[s.sort];
    return v == null || u == null
      ? (v == null) - (u == null)
      : s.dir * (typeof v === 'string' ? v.localeCompare(u) : v - u);
  });
  const th = (k, t) => action(t + (s.sort === k ? (s.dir < 0 ? ' ▾' : ' ▴') : ''), 'sort:' + k);
  const body = batch(list, 9).map((p) =>
    row([
      p.rank,
      '<button class="identity" data-do="player:' +
        p.id +
        '">' +
        pos(p.p) +
        '<span>' +
        esc(p.n) +
        '<small>' +
        p.nfl +
        ' / ' +
        (p.age?.toFixed(1) ?? '—') +
        (p.o === me ? ' / Yours' : '') +
        '</small>' +
        (p.flag ? '<small class="flag">' + flagText(p) + '</small>' : '') +
        '</span></button>',
      price(p.value),
      fmt(p.k),
      gap(p.gap),
    ]),
  );
  return (
    '<div class="count"><span>' +
    list.length +
    ' players</span>' +
    action('How to read the gap', 'method', 'text') +
    action('Reset', 'reset', 'text') +
    '</div>' +
    table(['#', th('n', 'Player'), th('value', 'Model'), th('k', 'KTC'), th('gap', 'Gap')], body, 'rank') +
    (list.length ? pager(list.length, 9) : hint('No players match. Change a filter or reset.')) +
    hint('Ranks use model dollars across the league. Negative gaps mean a lower KTC price than usual.')
  );
}
function freshPlayers() {
  Object.assign(state, { pos: 'All', q: '', age: '', o: '', nfl: '', sort: 'value', dir: -1, players: 0 });
}
function compare(
  left = assets.filter((a) => selected.has(a.id) && a.o === me),
  right = assets.filter((a) => selected.has(a.id) && a.o === partner),
  other = partner,
) {
  const delta = (owner, out, recv) => {
    const before = assets.filter((a) => a.o === owner);
    const after = before.filter((a) => !out.includes(a)).concat(recv);
    return [0, 1, 2, 3, 4].map((h) => teamValue(data, after, h) - teamValue(data, before, h));
  };
  const ownSeasons = delta(me, left, right),
    otherSeasons = delta(other, right, left);
  const mine = add(ownSeasons, (x) => x),
    theirs = add(otherSeasons, (x) => x);
  const ktc =
    left.length && right.length && left.concat(right).every((a) => a.k != null)
      ? ktcCalc(
          right.map((a) => a.k),
          left.map((a) => a.k),
          data.top,
        )
      : null;
  const g = add(left, (a) => a.value),
    r = add(right, (a) => a.value);
  return { left, right, g, r, mine, theirs, ktc, ownSeasons, otherSeasons };
}
function trade() {
  return (
    title('Trades') +
    tabs([
      ['', 'Calculator'],
      ['finder', 'Trade finder'],
      ['history', 'Trades that happened'],
    ]) +
    (sub === 'finder' ? finder() : sub === 'history' ? completed() : calc())
  );
}
function calc() {
  const { left, right, g, r, mine: gain, theirs, ktc, ownSeasons, otherSeasons } = compare();
  const valid = left.length && right.length,
    priced = [...left, ...right].every((p) => p.t),
    side = (labelSide, list, o, total) =>
      '<div class="side"><div class="party"><h2>' +
      labelSide +
      '</h2>' +
      action('Add', 'add:' + o, 'text') +
      '</div><div class="pieces">' +
      list
        .map(
          (p) =>
            '<button class="piece" aria-label="Remove ' +
            esc(p.n) +
            '" data-do="remove:' +
            p.id +
            '"><span>' +
            pos(p.p) +
            label(p) +
            '</span><span><small>' +
            (p.p === 'PICK' ? name(p.frm) : p.nfl + ' / ' + (p.age?.toFixed(1) ?? '—')) +
            '</small><b>' +
            price(p.value) +
            '</b></span></button>',
        )
        .join('') +
      (list.length ? '' : hint('Add a player or pick.')) +
      '</div><div class="subtotal">Total <b>' +
      price(list.every((p) => p.t) ? total : null) +
      '</b></div></div>';
  const amount = Math.round(r - g),
    floor = ktc ? Math.round(ktc.t2 * (1 - data.haircut)) : 0;
  const verdict = !valid
    ? 'Choose both sides'
    : !priced
      ? 'One player has no model price'
      : amount === 0
        ? 'Even on projected payouts'
        : (amount < 0 ? 'You send ' : 'You receive ') + usd(Math.abs(amount)) + ' more in value';
  const market = ktc
    ? hint(
        'Allowing 3% for a quick sale, your minimum is ' +
          num(floor) +
          ' KTC. ' +
          (ktc.t1 < floor
            ? 'This falls short by ' + num(floor - ktc.t1) + '.'
            : 'This clears it by ' + num(ktc.t1 - floor) + '.'),
      )
    : hint('No market comparison for this package.');
  return (
    '<div class="twocol calc"><div><div class="partner"><label for="partner">Trade with</label>' +
    select(
      'partner',
      'Trade partner',
      data.teams.map((t, i) => [i, t]).filter((a) => a[0] !== me),
      partner,
    ) +
    action('Clear', 'clear', 'text') +
    '</div>' +
    '<div class="split">' +
    side('Send', left, me, g) +
    side('Receive', right, partner, r) +
    '</div>' +
    '<div class="verdict ' +
    (valid && priced ? (amount < 0 ? 'down' : amount > 0 ? 'up' : '') : '') +
    '">' +
    verdict +
    '</div>' +
    (valid && priced
      ? table(
          ['Comparison', 'You', 'Partner'],
          [
            row([
              'Lineup pts, 2027–31',
              dif(gain, Math.abs(gain) < 1 ? 2 : 1),
              dif(theirs, Math.abs(theirs) < 1 ? 2 : 1),
            ]),
            row(['Adjusted KTC received', fmt(ktc?.t1), fmt(ktc?.t2)]),
          ],
        ) + market
      : '') +
    '<div class="count">' +
    action('Load example', 'example', 'text') +
    action('How prices work', 'method', 'text') +
    '</div></div>' +
    '<div>' +
    (valid && priced
      ? tradePlots(left, right, ownSeasons, otherSeasons)
      : hint('The charts appear when both sides have a price.')) +
    '</div></div>'
  );
}
function addSheet(o) {
  openSheet(
    o === me ? 'Send from my roster' : 'Receive from ' + name(o),
    '<div class="tools">' +
      search('picksearch', 'Search players and picks') +
      '</div><div id="options" data-owner="' +
      o +
      '"></div>',
  );
  addOptions(o, '');
  $('#picksearch').focus();
}
function addOptions(o, q) {
  const pool = assets.filter(
    (p) => p.o === o && !selected.has(p.id) && normalized(p.n + ' ' + (p.x ?? '')).includes(normalized(q)),
  );
  $('#options').innerHTML =
    pool
      .map((p) =>
        action(
          '<span>' +
            pos(p.p) +
            label(p) +
            '<small>' +
            blurb(p) +
            '</small></span><b>' +
            price(p.value) +
            '</b>',
          'include:' + p.id,
          'option',
        ),
      )
      .join('') || hint('No matching assets.');
}
function finder() {
  if (!data.comparable)
    return hint('Check both rosters before pricing a deal. ' + link('trades', 'Use the dated calculator'));
  const list = data.finder
    .filter(
      (r) =>
        (!state.both || (r.other > 0 && r.mine > 0)) && (state.tradePos === 'All' || state.tradePos === r.pos),
    )
    .sort((a, b) => b.mine - a.mine);
  return (
    '<div class="tools">' +
    filters('tradePos') +
    '<label class="check"><input id="both" type="checkbox" ' +
    (state.both ? 'checked' : '') +
    '> Both lineups improve</label></div>' +
    hint(
      list.length +
        ' of ' +
        data.finder.length +
        ' one-for-one swaps near market price. Allow 3% for a quick sale. Small gains can vanish with a single lineup change.',
    ) +
    table(
      ['Send / receive', 'Your pts', 'Their pts'],
      batch(list, 6).map((r) =>
        row([
          action(
            '<small>Send ' +
              esc(r.send) +
              '</small>' +
              pos(r.pos) +
              esc(r.receive) +
              '<small>' +
              esc(r.partner) +
              '</small>',
            'deal:' + data.finder.indexOf(r),
            'deal',
          ),
          dif(r.mine, 2),
          dif(r.other, 2),
        ]),
      ),
      'deals',
    ) +
    (list.length ? pager(list.length, 6) : hint('No matching swaps. Try another position.'))
  );
}
// Margins belong to the named receiving side. Preserve negative replay dollars.
const categories = {
  consolidation: [
    'One player or pick',
    'Two or three',
    'One asset priced above each of the two or three assets on the other side.',
  ],
  picks: [
    'Picks',
    'Players',
    'All picks for all players. A future pick earns zero until its rookie enters the NFL.',
  ],
  younger: ['Younger', 'Older', 'Players only. The average ages differ by at least three years.'],
  qb: ['Got a QB', 'No QB', 'Only one side received a quarterback in a superflex league.'],
  te: [
    'Got a TE',
    'No TE',
    'Only one side received a tight end. These are TE premium trades, even when viewing 1QB.',
  ],
  rb: ['RBs', 'WRs', 'Only running backs for only wide receivers. No picks.'],
  contender: [
    'Top third in standings',
    'Bottom third',
    'Standings at the time of the deal, after at least four full weeks.',
  ],
  drop: [
    'Bought after drop',
    'Other side',
    'Only one side got a player whose DynastyProcess price fell at least 20% in 30 days. He had to start in the top 180.',
  ],
  disagree: [
    'Model favorite',
    'Market favorite',
    'The first-season model and market prices favored opposite packages.',
  ],
};
const signedCash = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + '$' + val(Math.abs(x), 1);
const range = (arr) => arr.map(signedCash).join(' to ');
function completed() {
  const list = Object.entries(data.study.types).filter(([, r]) => r.n);
  return (
    head('Payouts in the first full season', 'Unconfirmed') +
    hint(
      'We replayed trades from ' +
        num(data.study.availability.pairedHistories) +
        ' league histories under your rules. A plus means the first side earned more prize money. A future pick counts as $0 until its rookie enters the NFL. This table excludes later seasons and resale. ' +
        link('insights', 'See lifetime comparisons.'),
    ) +
    table(
      ['Trade', 'Deals', 'Extra payout', '95% range'],
      list.map(([k, r]) =>
        row([
          action(categories[k][0] + '<small>vs ' + categories[k][1] + '</small>', 'study:' + k, 'text study'),
          r.n,
          signedCash(r.margin),
          range(r.season95),
        ]),
      ),
      'results',
    ) +
    hint(
      'Extra payout is the average difference per trade. The range shows how it varied when we resampled seasons. Tap a trade type for both payouts. A trade can count in several rows.',
    ) +
    head('Anonymous deals', data.study.examples.length + ' examples') +
    data.study.examples
      .map((x, j) =>
        action(
          '<span>' +
            esc(x.label) +
            '<small>' +
            esc(x.teamA.received.join(' + ')) +
            ' for ' +
            esc(x.teamB.received.join(' + ')) +
            '</small></span>View deal',
          'sample:' + j,
          'option text',
        ),
      )
      .join('')
  );
}
function studySheet(k) {
  const r = data.study.types[k],
    [a, b, why] = categories[k];
  const pair = (name, s) => row([name, usdSigned(s.sideA), usdSigned(s.sideB)]);
  openSheet(
    a + ' vs ' + b,
    hint(
      'Provisional. ' +
        why +
        ' ' +
        num(r.n) +
        ' trades across ' +
        r.histories +
        ' league histories.' +
        (r.small ? ' Small sample.' : ''),
    ) +
      table(
        ['First full season', a, b],
        [
          pair('Forecast', r.sides.first),
          pair('Replay payout', r.sides.real),
          row(['Extra payout', signedCash(r.margin), signedCash(-r.margin)]),
        ],
      ) +
      hint(
        'First side win rate was ' +
          val(r.winPct, 1) +
          '%, counting ties as half. Dollars estimate extra prizes from the assets under your rules. They exclude trading costs and later deals.',
      ) +
      table(
        ['95% ranges', 'First side’s extra payout'],
        [
          ['Season', r.season95],
          ['League', r.league95],
          ['Player', r.player95],
        ].map(([t, x]) => row([t, range(x)])),
      ) +
      hint(
        'We weight seasons equally, then leagues within each season. Ranges vary one group at a time. Sparse samples can look more certain because some draws omit a season and are excluded.',
      ) +
      (k === 'picks' && r.entered?.n
        ? hint(
            'If all picks were entering the NFL by that season, the extra payout was ' +
              signedCash(r.entered.margin) +
              ' across ' +
              r.entered.n +
              ' trades. The 95% season range was ' +
              range(r.entered.season95) +
              '.',
          )
        : '') +
      hint(
        'A future pick pays zero before entry. One season cannot settle a rebuild. Different players, prices and team goals could reverse the result. Study updated ' +
          shortDate(data.study.asOf) +
          '.',
      ),
  );
}
const usdSigned = (x) => (x < 0 ? '−' : '') + '$' + val(Math.abs(x), 1);
function sampleSheet(j) {
  const x = data.study.examples[j],
    a = x.teamA,
    b = x.teamB;
  openSheet(
    esc(x.label),
    hint('Provisional. ' + esc(data.study.types[x.type].label) + '.') +
      '<div class="prose"><p><b>A received</b> ' +
      esc(a.received.join(' + ')) +
      '</p><p><b>B received</b> ' +
      esc(b.received.join(' + ')) +
      '</p></div>' +
      table(
        ['First full season', 'Side A', 'Side B'],
        [
          row(['Market share', a.marketSharePct + '%', b.marketSharePct + '%']),
          row(['Forecast', usdSigned(a.first), usdSigned(b.first)]),
          row(['Replay', usdSigned(a.real), usdSigned(b.real)]),
          row(['Replay margin', signedCash(a.real - b.real), signedCash(b.real - a.real)]),
        ],
      ) +
      hint(
        'Approximate margins from rounded figures. These are replayed prizes for the assets, before trading costs. Future picks can contribute nothing in year one.',
      ) +
      '<div class="section">' +
      action('See the whole category', 'study:' + x.type, 'text') +
      '</div>',
  );
}

function draft() {
  const selectYear =
    '<div class="filters year">' +
    [2027, 2028].map((y) => pill('yr:' + y, y, state.yr === y)).join('') +
    '</div>';
  const nav =
    title('Draft') +
    tabs([
      ['', 'My picks'],
      ['rookies', 'Rookie rankings'],
      ['values', 'Pick values'],
    ]);
  if (sub === 'rookies') {
    let prev = 0;
    const list = data.rook
      .filter((p) => state.rook === 'All' || p.p === state.rook)
      .sort((a, b) => b.value - a.value || (a.cons ?? Infinity) - (b.cons ?? Infinity));
    const rows = batch(list, 7).map((p) => {
      const tier = priceTier(p.value);
      const band =
        tier === prev
          ? ''
          : '<tr class="tier"><th colspan="4">Tier ' +
            tier +
            '<span>' +
            ['', '$250 and up', '$150–249', '$75–149', 'Under $75'][tier] +
            '</span></th></tr>';
      prev = tier;
      return (
        band +
        row([
          list.indexOf(p) + 1,
          '<button data-do="rookie:' +
            data.rook.indexOf(p) +
            '" class="identity">' +
            pos(p.p) +
            '<span>' +
            esc(p.n) +
            '<small>' +
            esc(p.school) +
            (p.age ? ' / ' + (p.est ? '~' : '') + p.age.toFixed(1) : '') +
            '</small></span></button>',
          val(p.par, 1),
          price(p.value),
        ])
      );
    });
    return (
      nav +
      '<div class="twocol"><div>' +
      head('2027 class', action('How to read this', 'pars', 'text')) +
      '<div class="tools">' +
      filters('rook') +
      '</div>' +
      prospectPlots(list, state.rook) +
      '</div><div>' +
      table(['#', 'Player', 'Trade PAR', 'Model'], rows, 'rank rook') +
      pager(list.length, 7) +
      '</div></div>'
    );
  }
  if (sub === 'values') {
    const tiers = data.tiers
      .filter((t) => t.n.startsWith(state.yr))
      .sort((a, b) => a.n.match(/\d(?=\w+$)/)[0] - b.n.match(/\d(?=\w+$)/)[0] || b.k - a.k);
    return (
      nav +
      head('Market by pick range', selectYear) +
      table(
        ['Pick', 'Model pts', 'KTC', 'Gap'],
        tiers.map((t) => row([t.n.slice(5), val(t.t5, 1), num(t.k), gap(t.gap)])),
      ) +
      hint(
        'A range covers several slots. Individual picks use the original team’s projection. ' +
          action('Read the gap', 'method', 'text'),
      )
    );
  }
  if (!data.matched) return nav + pendingPicks();
  const my = mine()
    .filter((p) => p.season === state.yr)
    .sort((a, b) => a.x.localeCompare(b.x));
  return (
    nav +
    head('My draft capital', selectYear) +
    table(
      ['Slot', 'Original team', 'Model', 'KTC'],
      my
        .map((p) =>
          row([
            action(p.x + (p.fixed ? '' : '*'), 'player:' + p.id, 'text'),
            p.frm === me ? 'Yours' : name(p.frm),
            price(p.value),
            fmt(p.k),
          ]),
        )
        .concat([row([my.length + ' picks', 'Total', usd(add(my, (p) => p.value)), ''])]),
      'picks',
    ) +
    hint('* Projected slot. Tap for the range. Totals use unrounded prices.') +
    (state.yr === 2027 && my.length ? shortlist(my) : hint(link('draft/rookies', 'See the 2027 rookie board')))
  );
}

// Show a draft-room scenario, without treating consensus as availability odds.
function shortlist(my) {
  const target = my.find((p) => p.id === state.mockPick) || my[0];
  const slot = (target.rd - 1) * data.teams.length + Number(target.x.split('.')[1]);
  const available = data.rook
    .filter((p) => p.cons >= slot)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);
  return (
    head(
      'At my pick',
      select(
        'projected',
        'Pick for rookie preview',
        my.map((p) => [p.id, p.x + (p.fixed ? '' : '*')]),
        target.id,
      ) + link('draft/rookies', 'All rankings'),
    ) +
    hint(
      'Top values left if earlier picks follow ' +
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
    )
  );
}

function rookieSheet(p) {
  openSheet(
    pos(p.p) + esc(p.n),
    '<div class="facts">' +
      esc(p.school) +
      '<br>2027 class ' +
      (p.age ? ' / Draft age ' + (p.est ? 'about ' : '') + p.age.toFixed(1) : '') +
      '</div>' +
      table(['Model value', 'Trade PAR', 'Tier'], [row([price(p.value), val(p.par, 1), priceTier(p.value)])]) +
      hint(p.cons ? 'Consensus rank ' + p.cons + ' overall.' : 'No consensus rank available.') +
      '<div class="section">' +
      action('About Trade PAR', 'pars', 'text') +
      link('draft/rookies', 'Rookie rankings') +
      '</div>',
  );
}
function league() {
  const nav =
    title('League') +
    tabs([
      ['', '2027 odds'],
      ['window', 'Contend windows'],
      ['standings', 'Standings'],
    ]);
  const t = (o) => action(name(o), 'team:' + o, 'teamname');
  if (!data.now || (!data.next && sub !== 'standings'))
    return nav + hint('MaxPF could not update both seasons. ' + fullLink('season', 'Check the last run'));
  const next = (data.next || []).slice().sort((a, b) => b.playoffs - a.playoffs);
  if (sub === 'standings') {
    const rows = data.now.slice().sort((a, b) => parseInt(b.record) - parseInt(a.record) || a.i - b.i);
    return (
      nav +
      head('2026 regular season', 'Week 14') +
      leagueTable(
        ['Team', 'Record', 'MaxPF', 'Playoffs'],
        rows.map((r) => [t(r.i), r.record.replace('-', '–'), val(r.proj, 1), r.playoffs ? 'In' : 'Out']),
        rows,
      ) +
      hint(
        'Sorted by wins. Ties share a record. MaxPF measures the best possible scoring lineup each week. Non-playoff teams draft from lowest MaxPF to highest.',
      )
    );
  }
  if (sub === 'window') {
    const rows = next.slice().sort((a, b) => windows[a.i][0].rank - windows[b.i][0].rank);
    return (
      nav +
      head('Lineup rank by season', 'Top six in bold') +
      leagueTable(
        ['Team', ...yrs.map((y) => '’' + String(y).slice(-2))],
        rows.map((r) => [t(r.i), ...windows[r.i].map((a) => (a.rank <= 6 ? '<b>' + a.rank + '</b>' : a.rank))]),
        rows,
        'windowtable',
      ) +
      hint(
        windowBasis() + ' Bold ranks are top six. Tap a team for its gap to sixth. MaxPF simulates odds separately.',
      )
    );
  }
  return (
    nav +
    head('2027 projections', num(data.sims) + ' simulations') +
    leagueTable(
      ['Team', 'Playoffs', 'Title', 'MaxPF'],
      next.map((r) => [t(r.i), pct(r.playoffs), pct(r.title), val(r.proj, 0)]),
      next,
    ) +
    hint(
      'Tap any team for its five-season outlook. MaxPF projects the score from each week’s best possible lineup.',
    )
  );
}
function leagueTable(h, values, entries, extra = '') {
  return table(
    h,
    values.map((v, i) => row(v).replace('<tr>', entries[i].i === me ? '<tr class="own">' : '<tr>')),
    'league ' + extra,
  );
}
function teamSheet(o) {
  if (!data.next) return openSheet(name(o), hint('Next-season simulation unavailable.'));
  openSheet(
    name(o),
    table(
      ['2026 record', '2027 playoffs', '2027 title'],
      [row([data.now[o].record.replace('-', '–'), pct(data.next[o].playoffs), pct(data.next[o].title)])],
    ) +
      windowPlot(o) +
      table(
        ['Season', 'Rank', 'Lineup pts', 'Gap to line'],
        windows[o].map((v, i) => row([yrs[i], v.rank, val(v.me), sign(v.me - v.cut, 2)])),
      ) +
      hint(
        'Gap compares this lineup with the sixth-best rival. Points are above replacement, discounted 8% a year. Later totals shrink with that discount and the risk of losing roles. Each team counts four backups at 25%. Picks can fill flex or bench slots from their draft year. Empty slots add zero above replacement. We exclude kickers and defenses. No later drafts, waiver upgrades or trades.',
      ) +
      '<div class="section">' +
      action('Full roster', 'roster:' + o, 'text') +
      (o !== me ? action('Build a trade', 'against:' + o, 'text') : action('Team needs', 'needs', 'text')) +
      '</div>',
  );
}
const lifeCash = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + '$' + Math.abs(x).toFixed(Math.abs(x) < 1 ? 2 : 0);
const lifeRange = (xs) => xs.map(lifeCash).join(' to ');
function lifeSample(x) {
  const subject = x.id === 'G' ? 'pick slots' : 'player prices';
  return (
    num(x.n) + ' ' + subject + ' from ' + esc(x.month) + ' boards, ' + x.start + '–' + String(x.end).slice(2)
  );
}
function insights() {
  if (data.priceStudy) return title('Position prices') + '<div id="prices"></div>';
  const { leads, asof } = data.research;
  const card = (x, i) =>
    `<article class="lead">
      <h3>${esc(x.title)}</h3>
      <p><b>${lifeCash(x.net)} per purchase</b> · 95% range ${lifeRange(x.season)}</p>
      <p>Prize gap after cost ${lifeCash(x.real)} · Future value gap ${lifeCash(x.terminal)}</p>
      <p><b>Contending?</b> ${esc(x.now)}</p>
      <p><b>Rebuilding?</b> ${esc(x.later)}</p>
      <p>${esc(x.caution)}</p>
      <div><small>${lifeSample(x)}</small>${action('Evidence', 'lead:' + i, 'text')}</div>
    </article>`;
  return (
    title('Insights', asof) +
    data.ui.roster() +
    head('Leads we’re testing', 'Provisional') +
    hint(
      'Prices within 5%. Prizes through 2025 plus August 2026 resale, discounted 8% yearly. Ranges vary by year. Recheck Jan 31, 2027.',
    ) +
    '<div class="leads">' +
    leads.map(card).join('') +
    '</div>' +
    data.ui.summaries(data.research)
  );
}
function leadSheet(x) {
  const years = 2026 - x.start;
  const prefix = x.id === 'G' ? 'pick' : 'player';
  const evidence = x.context.map((s) => '<p>' + esc(s) + '</p>').join('');
  const cost = (n) => '$' + n.toFixed(2);
  openSheet(
    'Lifetime comparison',
    '<div class="prose"><h3>' +
      esc(x.title) +
      '</h3><p>' +
      esc(x.why) +
      '</p><p>Not confirmed yet. Recheck Jan 31, 2027 with 2026 results.' +
      '</p></div>' +
      hint(
        lifeSample(x) +
          '. We averaged the alternatives for each ' +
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
          row(['Future value gap', lifeCash(x.terminal)]),
          row(['95% range by year', lifeRange(x.season)]),
          row(['95% range by player', lifeRange(x.player)]),
          row(['Years with a gain', x.positive + ' of ' + x.years]),
        ],
      ) +
      hint(
        'We replayed the NFL results under your league’s rules. The last price is a market estimate, not a sale. Players off the board count as $0. All years use the same exit date.',
      ) +
      hint(
        'Without the market price for the remaining years, the 95% range by year was ' +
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
function fullLink(dest, label) {
  return '<a href="' + office.link(dest) + '">' + label + '</a>';
}
function render(top = false) {
  plots.clear();
  const more = {
    players: ['trades', 'Full Redux tables'],
    trades: ['trades', 'Open KTC Redux'],
    draft: ['prospects', 'Full prospect dashboard'],
    league: ['season', 'Full MaxPF simulation'],
  }[page];
  body.innerHTML =
    sourceNote() +
    { desk, players, trades: trade, draft, league, insights }[page]() +
    (more ? hint(fullLink(...more)) : '');
  if (data.priceStudy) data.ui.mount($('#prices'), data.priceStudy);
  document.title = $('h1').textContent + ' | Dynasty Desk';
  if (top) {
    window.scrollTo(0, 0);
    body.focus({ preventScroll: true });
  }
}
let ticket = 0;
async function route() {
  if (sheet.open) sheet.close();
  const url = new URL(location.href);
  let [k, v] = url.hash.slice(1).split('/');
  const legacy = url.hash.match(/^#\/(sf|1qb)\/(\w+)/);
  if (legacy) {
    office.sync(legacy[1], true);
    k = { insights: 'insights', team: 'desk', trades: 'trades', draft: 'draft' }[legacy[2]] || 'desk';
    v = '';
    history.replaceState(null, '', '#' + k);
  }
  page = sections.includes(k) ? k : 'desk';
  sub = { insights: ['positions'], trades: ['finder', 'history'], draft: ['rookies', 'values'], league: ['window', 'standings'] }[
    page
  ]?.includes(v)
    ? v
    : '';
  const version = ++ticket,
    leagueKey = office.league;
  office.active(page);
  body.setAttribute('aria-busy', 'true');
  body.textContent = 'Loading ' + page + '…';
  try {
    const model = await load(leagueKey, page, sub);
    if (version !== ticket) return;
    init(leagueKey, model);
    if (['trades', 'draft'].includes(page)) state[page] = 0;
    date = model.priceStudy ? shortDate(model.priceStudy.asOf) : model.study
      ? shortDate(model.study.asOf)
      : model.research?.asof ||
        (page === 'league' && model.season
          ? shortDate(model.season.run)
          : sub === 'rookies'
            ? new Date(model.boardDate).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })
            : shortDate(model.built));
    render(true);
  } catch (e) {
    if (version !== ticket) return;
    sources.clear();
    body.innerHTML =
      title('Update unavailable', '') +
      hint('The files for this view are missing or out of sync. Other sections may still work.') +
      '<div class="section">' +
      action('Try again', 'retry', 'text') +
      '</div>';
    console.warn('Desk update unavailable', e);
  } finally {
    if (version === ticket) body.setAttribute('aria-busy', 'false');
  }
}
function go(target) {
  if (sheet.open) sheet.close();
  if (location.hash === '#' + target) route();
  else location.hash = target;
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'find') {
    state.q = el.value;
    state.players = 0;
    $('#results').innerHTML = playerRows();
  }
  if (el.id === 'picksearch') addOptions(+$('#options').dataset.owner, el.value);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'league') return;
  if (el.id === 'jump') {
    state[page] = Number(el.value);
    return render(true);
  }
  if (el.id === 'projected') state.mockPick = Number(el.value);
  else if (el.id === 'partner') {
    partner = +el.value;
    selected = new Set([...selected].filter((id) => assets[id].o === me));
  } else if (el.id === 'both') {
    state.both = el.checked;
    state.trades = 0;
  } else if (['age', 'o', 'nfl'].includes(el.id)) {
    state[el.id] = el.value;
    state.players = 0;
  } else return;
  render();
});
document.addEventListener('click', (e) => {
  if (e.target === sheet && e.clientX >= 0) {
    const r = sheet.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close();
  }
  const anchor = e.target.closest('a');
  if (anchor && sheet.open) sheet.close();
  if (anchor?.hash && anchor.hash === location.hash) {
    e.preventDefault();
    route();
    return;
  }
  if (!e.target.closest('button,a')) {
    const hit = e.target.closest('tbody tr')?.querySelector('button');
    if (hit) {
      hit.click();
      return;
    }
  }
  const el = e.target.closest('[data-do]');
  if (!el) return;
  const [k, v] = el.dataset.do.split(':'),
    id = +v;
  switch (k) {
    case 'retry':
      return route();
    case 'study':
      return studySheet(v);
    case 'sample':
      return sampleSheet(id);
    case 'close':
      return sheet.close();
    case 'needs':
      return needs();
    case 'player':
      return playerSheet(assets[id]);
    case 'method':
      return method();
    case 'start':
      loadDeal([assets[id].n]);
      return go('trades');
    case 'against':
      partner = id;
      selected.clear();
      return go('trades');
    case 'roster':
    case 'browse':
      freshPlayers();
      if (k === 'roster') state.o = v;
      else state.pos = v;
      return go('players');
    case 'pos':
    case 'tradePos':
    case 'rook':
      state[k] = v;
      state[page] = 0;
      break;
    case 'sort':
      state.dir = state.sort === v ? -state.dir : v === 'n' || v === 'gap' ? 1 : -1;
      state.sort = v;
      state.players = 0;
      break;
    case 'reset':
      freshPlayers();
      break;
    case 'pg':
      state[page] += id;
      return render(true);
    case 'include':
      sheet.close();
      selected.add(id);
      break;
    case 'remove':
      selected.delete(id);
      break;
    case 'clear':
      selected.clear();
      break;
    case 'example':
      example();
      break;
    case 'add':
      return addSheet(id);
    case 'deal': {
      const deal = data.finder[id];
      loadDeal([deal.send, deal.receive]);
      return go('trades');
    }
    case 'yr':
      state.yr = id;
      break;
    case 'rookie':
      return rookieSheet(data.rook[id]);
    case 'pars':
      return openSheet(
        'Rookie rankings',
        '<div class="prose"><p>Trade PAR measures projected fantasy points above a replacement player. We use league scoring and discount future seasons by 8% a year.</p><p>Dollars estimate the extra prize money for an average roster. These rankings use projected payout value. The four tiers divide rounded prices at $250, $150 and $75.</p><p>The curve ranks everyone at the selected position. Tap any dot for a price and name. A tilde marks an estimated age.</p></div>',
      );
    case 'team':
      return teamSheet(id);
    case 'offer': {
      const incoming = Number(el.dataset.do.split(':')[2]);
      selected = new Set([id, incoming]);
      partner = assets[incoming].o;
      return go('trades');
    }
    case 'fit':
      return data.ui.fit(v);
    case 'lead':
      return leadSheet(data.research.leads[id]);
    default:
      return;
  }
  render();
  const same = [...body.querySelectorAll('[data-do]')].find((b) => b.dataset.do === el.dataset.do);
  if (same && e.detail === 0) same.focus({ preventScroll: true });
});
window.addEventListener('hashchange', route);
document.addEventListener('office-league', route);
$('#theme').addEventListener('click', () => {
  // Update full-tool links too when local storage is unavailable.
  for (const a of document.querySelectorAll('main a[href*="theme="]')) {
    const url = new URL(a.href);
    url.searchParams.set('theme', document.documentElement.dataset.theme);
    a.href = url;
  }
});
route();
