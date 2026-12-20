const $ = (q) => document.querySelector(q);
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const num = (x) => Math.round(x).toLocaleString('en-US');
const usd = (x) => '$' + num(x);
const sign = (x, n = 1) => (+x.toFixed(n) > 0 ? '+' : +x.toFixed(n) < 0 ? '−' : '') + Math.abs(x).toFixed(n);
const add = (arr, fn) => arr.reduce((v, p, i) => v + fn(p, i), 0);
const modelDollars = (p) =>
  p.t ? Math.round((add(p.t, (x) => x) + (p.extra || 0)) * 3700) / 100 : null;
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
    const [history, ui, values, dates] = await Promise.all([
      tab('dynasty', 'positional'),
      import('./positions.mjs'),
      market('values').catch(() => null),
      market('insights').catch(() => null),
    ]);
    if (history.format !== k || !history.settlement) throw Error('Position study format mismatch');
    const current = values?.league === k && dates?.league === k && values.run && values.run === dates.run &&
      Array.isArray(values.assets) && dates.built && dates.market;
    return { priceStudy: history, ui, curves: current ? { assets: values.assets, dates } : null };
  }
  if (section === 'insights') {
    const [research, ui, roster] = await Promise.all([
      tab('dynasty', 'research'), import('./insights.mjs'), load(k, 'desk').catch(() => ({})),
    ]);
    if (research.league !== k || research.residual !== 'model') throw Error('Research format mismatch');
    return { ...roster, research, ui };
  }
  if (section === 'trades' && view === 'history') {
    const study = await tab('dynasty', 'trades');
    if (study.format !== k || study.basis !== 'model_end') throw Error('Trade study mismatch');
    return { study, ui: await import('./history.mjs') };
  }
  if (section === 'league') {
    // MaxPF remains readable while a price release is incomplete.
    const [season, model, summary] = await Promise.all([
      import('./season.mjs').then((ui) => ui.loadSeason(k, view)),
      load(k, 'desk').catch(() => ({ league: k })),
      tab('maxpf/data', 'desk').catch(() => null),
    ]);
    season.attach(model, summary);
    return model;
  }
  const [v, c, s, board, deals, basis, tools] = await Promise.all([
    market('values'),
    market('insights'),
    tab('maxpf/data', 'desk').catch(() => null),
    section === 'draft' ? tab('nfl-prospect-model', 'board') : null,
    view === 'finder' ? market('trades') : null,
    section === 'trades' ? market('basis').catch(() => null) : null,
    section === 'trades' ? import('./trades.mjs') : section === 'players' && view === 'compare' ? import('./compare.mjs') : null,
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
    tools,
    deadline: basis?.league === k && basis.run === v.run ? basis.deadline && basis.scored >= basis.deadline && basis.deadline : null,
    market: c.market,
    built: c.built,
    rosters: c.rosters,
    haircut: c.haircut,
    tiers: c.tiers,
    history: v.history,
    top: Math.max(...v.assets.map((a) => a.k || 0)),
    finder: deals?.comparisons,
    board: board?.board,
    rook: board?.rankings,
    boardDate: board?.snapshot,
    consensus: board?.consensus,
  };
  model.assets = v.assets.map((p, id) => ({
    ...p,
    id,
    value: modelDollars(p),
    flag: c.rbFlags[p.n],
  }));
  const fresh = s && !s.failed && s.league === k && s.owner === v.me && s.season + 1 === c.years[0];
  model.season = fresh ? s : null;
  model.matched = fresh && s.run === v.run &&
    s.picks.length === model.assets.filter((p) => p.p === 'PICK' && p.season === s.season + 1 && p.o === v.me).length;
  model.comparable = model.matched && Math.abs(Date.parse(c.rosters) - Date.parse(c.market)) < 7 * 86400000;
  model.picks = [];
  if (model.matched)
    for (const pick of s.picks) {
      const p = model.assets.find(
        (x) => x.season === s.season + 1 && x.rd === pick.round && x.frm === pick.origin && x.o === v.me,
      );
      if (!p) {
        model.matched = model.comparable = false;
        model.picks = [];
        break;
      }
      p.fixed = pick.fixed;
      model.picks.push(p.id);
    }
  if (section === 'draft' && view && view !== 'values') {
    const draftPage = await import('./draft.mjs');
    model.room = await draftPage.prepare(view, k, model);
  }
  return model;
}
function sourceNote() {
  if (data.seasonUI || data.study || data.research || data.priceStudy) return '';
  const labels = [];
  if (Date.now() - Date.parse(data.built) > 8 * 86400000) labels.push('Prices are over a week old. Check recent moves.');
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
  pct = (x) => {
    if (x == null) return '—';
    if (x > 0 && x < 0.001) return '&lt;0.1%';
    if (x < 1 && x > 0.999) return '&gt;99.9%';
    return (x * 100).toFixed(1) + '%';
  },
  price = (x) => (x == null ? '—' : usd(x)),
  dif = (x, n = 1) => '<span class="' + (x > 0 ? 'up' : x < 0 ? 'down' : '') + '">' + sign(x, n) + '</span>',
  gap = (x) => (x == null ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x))),
  name = (o) => esc(data.teams[o]),
  mine = () => assets.filter((p) => p.o === me),
  label = (p) => (p.p === 'PICK' ? p.season + ' ' + p.x + (p.fixed ? '' : '*') : esc(p.n)),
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
  title = (t, d = date) => '<div class="title"><h1>' + t + '</h1><button class="text" data-do="dates" aria-label="Data dates"><span>Data&nbsp;</span><time>' + d + '</time></button></div>',
  row = (a) =>
    '<tr>' + a.map((v, i) => (i ? '<td>' + v + '</td>' : '<th scope="row">' + v + '</th>')).join('') + '</tr>',
  // Only the active column owns aria-sort. Its button takes the whole header.
  sortHeader = (label, dir, attrs) => ({
    order: dir ? (dir > 0 ? 'ascending' : 'descending') : '',
    html: `<button type="button" class="sort-key" ${attrs}>${label}${dir ? '<span aria-hidden="true"> ' + (dir < 0 ? '▾' : '▴') + '</span>' : ''}</button>`,
  }),
  table = (h, rows, cls = '') =>
    '<table class="' +
    cls +
    '"><thead><tr>' +
    h.map((v) => '<th scope="col"' + (v?.order ? ' aria-sort="' + v.order + '"' : '') + '>' +
      (v?.html ?? v) + '</th>').join('') +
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
  if (key && selected && key !== k && data.assets) sessions.set(key + data.run, {state, selected, partner});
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
  const ranks = {};
  ranked.forEach((p, i) => {
    p.rank = p.t ? i + 1 : '—';
    if (p.t) p.place = ranks[p.p] = (ranks[p.p] || 0) + 1;
  });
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
  partner = -1;
  selected = new Set();
  if (sessions.has(k + data.run)) ({state, selected, partner} = sessions.get(k + data.run));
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
  state.example = selected.size > 0;
}
function loadDeal(names) {
  state.example = false;
  const all = names.map((n) => assets.find((p) => p.n === n));
  partner = all.find((p) => p.o !== me)?.o ?? -1;
  selected = new Set(all.map((a) => a.id));
}
function tabs(arr, extra = '') {
  return (
    '<div class="tabs' + extra + '">' +
    arr
      .map(
        ([id, t], i) =>
          '<a href="#' +
          page +
          (i ? '/' + id : '') +
          '" ' +
          (sub === id || (!id && sub === 'odds') || (sub === 'explorer' && id === 'classes') ? 'aria-current="page"' : '') +
          '>' +
          t +
          '</a>',
      )
      .join('') +
    '</div>'
  );
}
const pageSize = { players: 50, trades: 15 };
function pager(count, bottom = false) {
  const n = pageSize[page];
  const start = state[page] * n + 1;
  const ranges = Array.from({ length: Math.ceil(count / n) }, (_, i) => [
    i,
    i * n + 1 + '–' + Math.min((i + 1) * n, count) + ' of ' + count,
  ]);
  return count <= n
    ? ''
    : '<div class="pager">' +
        (start === 1 ? '<span>Previous</span>' : action('Previous', 'pg:-1')) +
        select(bottom ? 'jump-end' : 'jump', 'Jump to rows', ranges, state[page]) +
        (start + n > count ? '<span>Next</span>' : action('Next', 'pg:1')) +
        '</div>';
}
function batch(rows) {
  const n = pageSize[page];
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
  sheet.classList.remove('playerResearch');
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
      ? ' This is your top five-year need. Check the replacement before selling.'
      : '';
  return hint(
    (owned ? 'Removing this asset' : 'Adding this asset') +
      ' changes your 2027–31 lineup by ' +
      sign(rosterImpact(p), 2) +
      ' points before the return.' +
      (owned && p.p === 'QB' && data.lineup.QB && office.league === 'sf'
        ? ' Keep two starters and check bye weeks. Removing him alone changes 2027 by ' +
          sign(teamValue(data, mine().filter(x => x !== p), 0) - teamValue(data, mine(), 0), 2) + ' points.' : '') +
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
// History is optional. Render the current snapshot first, then check its matching
// archive row before comparing it with an earlier forecast for the same season.
async function previousOdds(node, model) {
  const s = model.season;
  const owner = model.teams[model.me];
  const league = model.league === 'sf' ? '1312929287795400704' : '1312235232723730432';
  const archive = await read('../maxpf/data/history.json').catch(() => null);
  if (!node.isConnected) return;
  node.textContent = 'No comparable playoff forecast';
  const rows = archive?.[league];
  if (!Array.isArray(rows)) return;
  const chance = r => r.next?.[owner]?.[4];
  const same = rows.filter(r => (r.season ?? Number(r.at.slice(0, 4))) === s.season &&
    Number.isFinite(chance(r)) && chance(r) >= 0 && chance(r) <= 1);
  if (!same.some(r => r.at === s.run && chance(r) === s.next.playoffs)) return;
  const old = same.filter(r => Date.parse(r.at) < Date.parse(s.run))
    .sort((a,b) => Date.parse(b.at) - Date.parse(a.at))[0];
  if (!old) return;
  const delta = (s.next.playoffs - chance(old)) * 100;
  const since = shortDate(old.at).replace(', ' + s.run.slice(0, 4), '');
  // Archive rows omit settings. Mark the known forecast transition across the Dec 18 release.
  const changed = old.at.slice(0, 10) < '2026-12-18' && s.run.slice(0, 10) >= '2026-12-18';
  const note = changed ? (model.league === 'sf' ? 'TE scoring and projections changed.' : 'Projections changed.') : '';
  node.innerHTML = 'Playoffs ' + sign(delta) + ' percentage points since ' + since + '.<br>' +
    'Then ' + pct(chance(old)) + '. ' + note;
}
function desk() {
  const current = data.matched ? data.season.now : null,
    season = data.matched && data.season.next,
    year = data.season?.season ?? yrs[0] - 1,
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
        price(p.value) + '<small>' + num(Math.abs(p.gap)) +
        (p.gap < 0 ? ' below' : ' above') + ' KTC norm</small></span></button>';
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
      [year + ' record', year + 1 + ' playoffs', year + 1 + ' title'],
      [
        row([
          link('league/standings', current?.record?.replaceAll('-', '–') || '—'),
          link('league/odds/team/me', season ? pct(season.playoffs) : '—'),
          link('league/odds/title/team/me', season ? pct(season.title) : '—'),
        ]),
      ],
      'record',
    ) +
    (season?.playoffs != null
      ? '<div class="change-line"><span id="odds-change">Checking earlier runs…</span>' + link('league/history/next/playoffs/' + me, 'History') + '</div>' : '') +
    (current
      ? hint(
          link('league/standings', year + ' playoffs ' + pct(current.playoffs) +
            (current.playoffs === 0 && current.title === 0 ? '' : ', title ' + pct(current.title))) +
          (current.exp_pick == null ? '' : '. ' + link('league/order',
            (data.season.originalFixed
              ? 'Original 1.' + String(current.exp_pick).padStart(2, '0')
              : 'Original first (avg. ' + val(current.exp_pick, 1) + ')') +
            (current.owner_1st ? ' belongs to ' + esc(current.owner_1st) : ' is yours') + '.')),
        )
      : hint(link('league/about', 'Check the latest simulation'))) +
    windowPlot(me, true) +
    '</div><div class="moves">' +
    (!data.comparable
      ? head('Offseason watchlist') +
        hint('Waiting for matching prices. ' + link('players', 'Browse dated values'))
      : head('Offseason watchlist', link('trades/finder', 'Trade finder')) +
        '<button class="move" data-do="needs"><b>Need</b><span>2027 ' +
        data.roles[1][0][0].slice(0, 2) + ' / 2027–31 ' + need[0].slice(0,2) +
        '</span><span>' + sign(need[1], 2) + ' pts<small>5 years</small></span></button>' +
        anytime('Check', buy) +
        anytime('Shop', sell) +
        hint(
          (sell?.p === 'QB' && need[0].startsWith('QB')
            ? 'Shop only with QB cover. Recheck 2027. '
            : 'Quotes only. Check both lineups. ') +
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
      'Adding a median starter at each spot, before costs. Discounted lineup points show when you need help. Check the lifetime price of the actual trade.',
    ) +
      table(
        ['Upgrade', '2027', '2027–29', '2027–31'],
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
    '<div class="prose"><h3>Model dollars</h3><p>These estimate the extra prizes a player could earn for an average roster. One payout point is $37. Prices discount five seasons at 8% a year and include an adjustment for later years. Your lineup fit can change the result. First pays $3,700, second $1,250 and third $500. The weekly high score pays $40 in the regular season only.</p><h3>KTC gap</h3><p>We compare KeepTradeCut (KTC) with the usual KTC price of veterans at the same model value. A minus sign means cheaper. A plus sign means pricier. Neither proves the market is wrong.</p><h3>RB flags</h3><p>These describe past forecast errors. We hide the early-round note when the usual KTC quote for a player’s model value is at least 20% above his market price. This is a display choice.</p><h3>Offseason watchlist</h3><p>Check shows the largest discount that adds at least one lineup point over five seasons before trade costs. This cutoff is a browsing aid. Shop shows the largest premium on your roster. We only count players with at least $37 in value, a market quote and no listed injury or other status. For a quick sale, the calculator allows a 3% discount on the adjusted KTC price. That allowance is untested.</p><p>Top need tests adding a league median starter for 2027–31. The trade calculator checks the actual cost to each lineup.</p><p>Market ' +
      shortDate(data.market) +
      '. Rosters ' +
      shortDate(data.rosters) +
      '.</p></div>',
  );
}
function playerSheet(p, back) {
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
    ? (p.o === p.frm ? 'Original pick of ' + name(p.frm) : 'Owned by ' + name(p.o) + '. Originally ' + name(p.frm)) + '. ' +
      (p.fixed
        ? ''
        : 'Projected slot ' + p.x + ' with a central 80% range of ' + p.lo + ' to ' + p.hi + '.')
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
      (p.extra != null ? hint('Price includes $' + num(p.extra * 37) + ' for 2032. The lineup and chart stop in 2031.') : '') +
      (pick && p.o === me ? '<div id="pick-odds">Checking slot odds…</div>' : '') +
      fitNote(p) +
      (p.t ? career(p) : hint('Too little playing time to price this player.')) +
      history +
      '<div class="section">' +
      action('How prices work', 'method', 'text') +
      (pick ? link('trades/finder', 'Trade finder') : action('Find trades for this player', 'pin:' + p.id, 'text')) +
      '</div>',
  );
  const slot = $('#pick-odds');
  if (slot) {
    const model = data;
    import('./season.mjs').then(ui => ui.pickOdds(slot, model, p, back)).catch(() => {
      slot.innerHTML = hint('Slot odds unavailable.');
    });
  }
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
  if (sub === 'compare') return data.tools.comparison();
  const owners = data.teams
    .map((t, i) => [i, i === me ? 'My team' : t])
    .sort((a, b) => (b[0] === me) - (a[0] === me));
  const nfl = [...new Set(ranked.map((p) => p.nfl))].sort().map((t) => [t, t]);
  return (
    title('Player values') + '<div class="section">' + action('Compare', 'duel', 'text') +
    action('All prospects', 'directory', 'text') + action('Young backs', 'young', 'text') + action('Price guide', 'guide', 'text') + '</div>' +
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
  const th = (k, t) => sortHeader(t, s.sort === k && s.dir, `data-do="sort:${k}"`);
  const body = batch(list).map((p) =>
    row([
      p.rank,
      '<button class="identity" data-do="player:' +
        p.id +
        '">' +
        '<span class="badge ' + p.p + '">' + p.p + (p.place || '') + '</span>' +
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
    link('insights/positions' + (s.pos === 'All' ? '' : '/' + s.pos), 'Value curves') +
    action('KTC gap', 'method', 'text') +
    action('Reset', 'reset', 'text') +
    '</div>' +
    pager(list.length) +
    table(['#', th('n', 'Player'), th('value', 'Model'), th('k', 'KTC'), th('gap', 'Gap')], body, 'rank') +
    (list.length ? pager(list.length, true) : hint('No players match. Change a filter or reset.')) +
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
    title('Trades') + (data.assets ? '<div id="deadline">' + (data.deadline ? hint('Week ' + data.deadline + ' trade deadline reached. Examples only until trading reopens.') : data.deadline == null ? hint('Verify the trade window before making offers.') : '') + '</div>' : '') +
    tabs([
      ['', 'Calculator'],
      ['finder', 'Trade finder'],
      ['history', 'Trades that happened'],
    ]) +
    (sub === 'finder' ? data.tools.finder() : sub === 'history' ? data.ui.completed() : data.tools.calc())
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
    'Got a TE (premium only)',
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
  full_call: [
    'Our full price',
    'Market',
    'At the trade, our discounted career forecast favored one package and the market favored the other.',
  ],
  disagree: [
    'Next season only',
    'Market',
    'The old forecast chose by next season alone. We now follow those packages over their lifetimes.',
  ],
};
const signedCash = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + '$' + val(Math.abs(x), 1);
const range = (arr) => arr.map(signedCash).join(' to ');
function draft() {
  const selectYear =
    '<div class="filters year">' +
    [2027, 2028].map((y) => pill('yr:' + y, y, state.yr === y)).join('') +
    '</div>';
  const nav =
    title('Draft') +
    tabs([
      ['', 'My picks'],
      ['rookies', 'Board'],
      ['practice', 'Practice'],
      ['classes', 'Classes'],
      ['values', 'Pick values'],
    ]);
  if (data.room) return nav + '<div id="room">' + data.room.html() + '</div>';
  if (sub === 'values') {
    const tiers = data.tiers
      .filter((t) => t.n.startsWith(state.yr))
      .sort((a, b) => a.n.match(/\d(?=\w+$)/)[0] - b.n.match(/\d(?=\w+$)/)[0] || b.k - a.k);
    return (
      nav +
      head('Market by pick range', selectYear) +
      table(
        ['Pick', 'Lifetime', 'KTC', 'Gap'],
        tiers.map((t) => row([t.n.slice(5), price(37 * t.t5), num(t.k), gap(t.gap)])),
      ) +
      hint(
        'Tier averages use career-adjusted dollars. Five forecasts per pick include 2032 for 2028 picks. Discounted 8% a year to 2027. Gaps use KTC points. ' +
          action('Read the gap', 'method', 'text'),
      )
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
      link('league/order/' + (state.yr === data.season.season + 1 ? 'now' : 'next'), 'Draft order and slot odds') +
      ' / ' + link('draft/values/' + state.yr, 'Compare tiers'),
    ) +
    table(
      ['Slot', 'Original team', 'Model', 'KTC', 'Gap'],
      my
        .map((p) =>
          row([
            action(p.x + (p.fixed ? '' : '*'), 'player:' + p.id, 'text'),
            p.frm === me ? 'Yours' : name(p.frm),
            price(p.value),
            fmt(p.k),
            gap(p.gap),
          ]),
        )
        .concat([row([my.length + ' picks', 'Total', usd(add(my, (p) => p.value)), '', ''])]),
      'picks',
    ) +
    hint(
      '* Projected. Tap a slot for odds and practice. Lifetime prices use five career-adjusted seasons, discounted to 2027. KTC quotes its tier. The gap compares that quote with the usual KTC price for the individual value. ' +
      action('Read the gap', 'method', 'text'),
    ) +
    (state.yr === 2027 && my.length ? shortlist(my) : hint(link('draft/rookies/current', 'See the 2027 rookie board')))
  );
}

// Show a draft-room scenario, without treating consensus as availability odds.
function shortlist(my) {
  const target = my.find((p) => p.id === state.mockPick) || my[0];
  const slot = (target.rd - 1) * data.teams.length + Number(target.x.split('.')[1]);
  const unranked = data.rook.filter(p => p.cons == null).sort((a,b) => b.value - a.value)[0];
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
      ) + link('draft/rookies/current', 'All rankings'),
    ) +
    hint(link('draft/practice/' + slot, 'Practice at ' + target.x + ' and change who’s taken')) +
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
      link('draft/rookies/current', 'Rookie rankings') +
      '</div>',
  );
}
function league() {
  return data.seasonUI.html();
}
const lifeCash = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + '$' + Math.abs(x).toFixed(Math.abs(x) < 1 ? 2 : 0);
const lifeRange = (xs) => xs.map(lifeCash).join(' to ');
function insights() {
  return data.priceStudy ? title('Position prices') + '<div id="prices"></div>' : data.ui.insights();
}
function fullLink(dest, label) {
  return '<a href="' + office.link(dest) + '">' + label + '</a>';
}
function render(top = false) {
  plots.clear();
  const more = {
    players: ['trades', 'Full Redux tables'],
    trades: ['trades', 'Open separate Redux calculator'],
    draft: ['prospects', 'Full prospect dashboard'],
    league: ['season', 'Full MaxPF simulation'],
  }[page];
  body.innerHTML =
    sourceNote() +
    { desk, players, trades: trade, draft, league, insights }[page]() +
    (more ? hint(fullLink(...more)) : '');
  const change = $('#odds-change');
  if (change) requestAnimationFrame(() => requestAnimationFrame(() => {
    if (change.isConnected) previousOdds(change, data);
  }));
  data.room?.mount();
  if (data.priceStudy) data.ui.mount($('#prices'), data.priceStudy, data.curves);
  document.title = $('h1').textContent + ' | Dynasty Desk';
  if (top) {
    window.scrollTo(0, 0);
    body.focus({ preventScroll: true });
  }
  data.seasonUI?.mount();
}
const sessions = new Map();
const directoryLinks = () => '<div class="section">' + action('All prospects', 'directory', 'text') +
  action('Young backs', 'young', 'text') + action('Price guide', 'guide', 'text') + '</div>';
const profiles = () => import('./profiles.mjs');
let ticket = 0;
function inspect(p, kind) {
  const trigger = document.activeElement?.dataset.do;
  if (p) (kind === 'rookie' ? rookieSheet : playerSheet)(p);
  else openSheet('Research', hint('Loading…'));
  const stamp = ++ticket;
  profiles().then(ui => ui.open(stamp, p, kind, trigger)).catch(() => {
    if (stamp === ticket && sheet.open) sheet.insertAdjacentHTML('beforeend', hint('Research unavailable. Try reloading.'));
  });
}
async function route() {
  if (sheet.open) sheet.close();
  // A league change invalidates the old controls as well as the prices.
  // Do not expose an updated select value in a dismissed, stale player sheet.
  sheet.replaceChildren();
  const url = new URL(location.href);
  let [k, v] = url.hash.slice(1).split('/');
  if (/^#((qb-|rb-|te-)?model-notes|method-notes|model-all)$/.test(url.hash)) {
    location.replace(office.link('prospects').split('#')[0] + url.hash);
    return;
  }
  const legacy = url.hash.match(/^#\/(sf|1qb)\/(\w+)/);
  if (legacy) {
    office.sync(legacy[1], true);
    k = { insights: 'insights', team: 'desk', trades: 'trades', draft: 'draft' }[legacy[2]] || 'desk';
    v = '';
    history.replaceState(null, '', '#' + k);
  }
  page = sections.includes(k) ? k : 'desk';
  sub = {
    players: ['compare'],
    insights: ['positions'],
    trades: ['finder', 'history'],
    draft: ['rookies', 'practice', 'classes', 'explorer', 'values'],
    league: ['odds', 'window', 'standings', 'order', 'weeks', 'history', 'paths', 'about'],
  }[page]?.includes(v)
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
    if (page === 'trades' && !sub) model.tools.restore();
    if (page === 'draft' && (!sub || sub === 'values')) {
      const year = Number(url.hash.split('/')[2]);
      if (yrs.slice(0, 2).includes(year)) state.yr = year;
    }
    if (page === 'trades' && sub === 'finder') model.tools.restoreFinder();
    if (page === 'draft' && !model.room) state[page] = 0;
    date = model.priceStudy ? shortDate(model.curves?.dates.built || model.priceStudy.asOf) : model.study
      ? shortDate(model.study.asOf)
      : model.research?.asof ||
        (page === 'league'
          ? (model.snapshot?.updated ? shortDate(model.snapshot.updated) : 'Unavailable')
          : model.room
            ? new Date(model.boardDate).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })
            : shortDate(model.built));
    const view = url.hash.split('/profile/')[1];
    if (view || history.state?.desk) {
      const ui = await profiles();
      if (version !== ticket) return;
      await ui.restore(version, view);
    } else {
      render(true);
      if (history.state?.compareScroll) scrollTo(0, history.state.compareScroll);
      if (page === 'trades' && sub === 'finder' && history.state?.finderScroll)
        scrollTo(0, history.state.finderScroll);
    }
    const back = history.state?.owned;
    if (back && !view) {
      const { owned, ...rest } = history.state;
      history.replaceState(rest, '');
      const p = assets?.[back.id];
      if (back.key === key && back.run === data.run && p?.o === me && p.p === 'PICK' &&
          back.identity === [p.season, p.rd, p.frm].join('/')) {
        scrollTo(0, back.y);
        playerSheet(p, back);
      }
    }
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
  if (el.id === 'picksearch') data.tools.addOptions(+$('#options').dataset.owner, el.value);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'league' || sheet.contains(el)) return;
  if (el.id === 'jump' || el.id === 'jump-end') {
    state[page] = Number(el.value);
    return render(true);
  }
  if (el.id === 'projected') state.mockPick = Number(el.value);
  else if (el.id === 'partner') {
    const next = +el.value;
    el.value = partner;
    return data.tools.changePartner(next);
  } else if (el.id === 'horizon') {
    state.near = el.value === '1';
    state.byPoints = el.value !== 'life';
    state.trades = 0;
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
  if (!e.target.closest('button,a,input,select,label,summary')) {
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
  if (['start','against','offer','deal'].includes(k)) state.newOffer = true;
  if (['remove', 'clear', 'against', 'offer'].includes(k)) state.example = false;
  switch (k) {
    case 'retry':
      return route();
    case 'study':
      return data.ui.studySheet(v);
    case 'sample':
      return data.ui.sampleSheet(id);
    case 'close':
      return sheet.close();
    case 'needs':
      return needs();
    case 'duel': {
      // Prefer one player per side in multi-asset offers. A profile always pins that player.
      const players = page === 'trades' ? [...selected].filter(i => assets[i].p !== 'PICK') : [];
      const other = players.find(i => assets[i].o !== assets[players[0]].o);
      const ids = v ? el.dataset.do.split(':').slice(1).map(Number)
        : other == null ? players.slice(0, 2) : [players[0], other];
      if (!sheet.open) {
        const { desk, ...rest } = history.state || {};
        const scrollKey = sub === 'finder' ? 'finderScroll' : 'compareScroll';
        history.replaceState({ ...rest, [scrollKey]: scrollY }, '');
      }
      history.pushState({ duel: { ids, key, run: data.run, built: data.built } }, '', '#players/compare');
      routed = location.href;
      return route();
    }
    case 'player':
      return assets[id].p === 'PICK' ? playerSheet(assets[id]) : inspect(assets[id]);
    case 'young':
    case 'directory':
    case 'guide':
    case 'dates':
      if (data.seasonUI) return go('league/about');
      return inspect(null, k);
    case 'method':
      return method();
    case 'start':
      state.example = false;
      partner = assets[id].o === me ? -1 : assets[id].o;
      selected = new Set([id]);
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
      if (k === 'rook' && data.room) return data.room.position(v);
      state[k] = v;
      state[page] = 0;
      break;
    case 'sort':
      state.dir = state.sort === v ? -state.dir : v === 'n' || v === 'gap' ? 1 : -1;
      state.sort = v;
      state.players = 0;
      render();
      body.querySelector('[data-do="sort:' + v + '"]').focus({ preventScroll: true });
      if ($('#results').getBoundingClientRect().top < $('header').offsetHeight)
        $('#results').scrollIntoView({ block: 'start' });
      return;
    case 'reset':
      freshPlayers();
      break;
    case 'pg':
      state[page] += id;
      return render(true);
    case 'include':
      return data.tools.choose(id);
    case 'replace':
      return data.tools.changePartner(id, +el.dataset.do.split(':')[2], true);
    case 'counter':
    case 'resume':
    case 'discard':
    case 'original':
    case 'accept':
      data.tools.change(k);
      return render(true);
    case 'remove':
      selected.delete(id);
      break;
    case 'clear':
      partner = -1;
      selected.clear();
      break;
    case 'example':
      example();
      break;
    case 'add':
      return data.tools.addSheet(id);
    case 'target':
      return data.tools.findPlayer();
    case 'pin':
    case 'unpin':
      state.target = k === 'pin' ? id : null;
      state.tradePos = 'All';
      state.trades = 0;
      if (k === 'pin') return go('trades/finder');
      break;
    case 'show-all':
      state.both = false;
      state.trades = 0;
      break;
    case 'deal':
      return data.tools.openDeal(id);
    case 'yr':
      state.yr = id;
      history.replaceState(history.state, '', '#draft/' + (sub || 'mine') + '/' + id);
      routed = location.href;
      break;
    case 'record':
      return inspect(null, v);
    case 'rookie':
      return inspect(data.rook[id], 'rookie');
    case 'pars':
      return openSheet(
        'Rookie rankings',
        '<div class="prose"><p>Trade PAR measures projected fantasy points above a replacement player. We use league scoring and discount future seasons by 8% a year.</p><p>Dollars estimate the extra prize money for an average roster. These rankings use projected payout value. The four tiers divide rounded prices at $250, $150 and $75.</p><p>The curve ranks everyone at the selected position. Tap any dot for a price and name. A tilde marks an estimated age.</p></div>',
      );
    case 'team':
      return data.seasonUI.team(id);
    case 'offer': {
      const incoming = Number(el.dataset.do.split(':')[2]);
      selected = new Set([id, incoming]);
      partner = assets[incoming].o;
      return go('trades');
    }
    case 'fit':
      return data.ui.fit(v);
    case 'lead':
      return data.ui.leadSheet(data.research.leads[id]);
    default:
      return;
  }
  render();
  const same = [...body.querySelectorAll('[data-do]')].find((b) => b.dataset.do === el.dataset.do);
  if (same && e.detail === 0) same.focus({ preventScroll: true });
});
// A browser traversal can fire popstate alone or both events.
let routed;
function navigate() {
  if (location.href === routed) return;
  // Back to the still-mounted list. Avoid replacing inputs as the next search starts.
  const returning = routed?.includes('/profile/') && routed.split('/profile/')[0] === location.href &&
    history.state?.desk?.league === key && office.league === key && history.state.desk.run === data.run && history.state.desk.built === data.built;
  routed = location.href;
  if (returning && body.ariaBusy !== 'true') {
    ++ticket;
    sheet.close();
    const s = history.state.desk;
    [...body.querySelectorAll('[data-do]')].find(b => b.dataset.do === s.focus)?.focus({preventScroll:true});
    scrollTo(0,s.scroll);
    return;
  }
  route();
}
window.addEventListener('popstate', navigate);
window.addEventListener('hashchange', navigate);
document.addEventListener('office-league', () => {
  // A roster number has meaning only within its original league.
  if (page === 'league' && ['history', 'paths'].includes(sub))
    history.replaceState(null, '', location.hash.replace(/\/\d+$/, ''));
  navigate();
});
$('#theme').addEventListener('click', () => { routed = location.href; });
navigate();
