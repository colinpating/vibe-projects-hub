const $ = (q) => document.querySelector(q);
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const num = (x) => Math.round(x).toLocaleString('en-US');
const usd = (x) => '$' + num(x);
const sign = (x, n = 1) => (+x.toFixed(n) > 0 ? '+' : +x.toFixed(n) < 0 ? '−' : '') + Math.abs(x).toFixed(n);
const add = (arr, fn) => arr.reduce((v, p, i) => v + fn(p, i), 0);
const modelDollars = (p) =>
  p.t ? Math.round((add(p.t, (x) => x) + (p.extra || 0)) * 3700) / 100 : null;
// Includes KTC's star premium. See lineup.js.
const marketDollars = (k) => data.quote?.(k) ?? null;
const edgeOf = (dollars, k) => dollars == null || !(k > 0) || !data.quote ? null : dollars - data.quote(k);
function marketCash(k) {
  const v = marketDollars(k);
  return v == null ? '—' : v && v < 1 ? cash(v) : usd(v);
}
function edgeCash(v) {
  if (v == null) return '—';
  const n = Math.round(v);
  return (n > 0 ? '+' : n < 0 ? '−' : '') + usd(Math.abs(n));
}
const ktcPoints = (x, signed = false) =>
  x == null ? '—' : (x < 0 ? '−' : signed && x > 0 ? '+' : '') + num(Math.abs(Math.round(x)));
const pos = (p) => '<span class="badge ' + p + '">' + (p === 'PICK' ? 'Pick' : p) + '</span>';
const shortDate = (date) =>
  new Date(date.slice(0, 10) + 'T12:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
// The reviewed Market copy stamps the shell, module graph and both studies.
// Weekly quotes still revalidate and must pass the normal run and date checks.
const marketBuild = new URL(document.currentScript.src).search;
const sources = new Map();
function read(path) {
  // An offer uses asset IDs. Keep a single roster snapshot across stamped
  // Insights URLs and calculator URLs, even if a release lands in between.
  const cacheKey = /^\.\.\/(ktc-redux\/|maxpf\/data\/desk-)/.test(path) ? path.split('?')[0] : path;
  if (!sources.has(cacheKey)) {
    sources.set(
      cacheKey,
      fetch(path, { cache: 'no-cache' })
        .then((r) => {
          if (!r.ok) throw Error(path);
          return r.json();
        })
        .catch((e) => {
          sources.delete(cacheKey);
          throw e;
        }),
    );
  }
  return sources.get(cacheKey);
}
// How past disagreements with KTC turned out. Every page works without it.
const versus = (k) => import('./versus.mjs').then((ui) => ui.versus(k)).catch(() => null);
async function load(k, section, view) {
  const stamp = (section === 'insights' && !view) || ['market','examples'].includes(view) ? marketBuild : '';
  const tab = (dir, file) => read('../' + dir + '/' + file + '-' + k + '.json' + stamp);
  const market = (file) => tab('ktc-redux', file);
  if (section === 'insights' && view === 'positions') {
    const [history, ui, values, dates, record] = await Promise.all([
      tab('dynasty', 'positional'),
      import('./positions.mjs'),
      market('values').catch(() => null),
      market('insights').catch(() => null),
      versus(k),
    ]);
    if (history.format !== k || !history.settlement || !history.audit) throw Error('Position study format mismatch');
    const current = values?.league === k && dates?.league === k && values.run && values.run === dates.run &&
      values.review && values.review === dates.review &&
      Array.isArray(values.assets) && dates.built && dates.market;
    return { priceStudy: history, ui, curves: current ? { assets: values.assets, dates, record } : null };
  }
  if (section === 'insights' && view === 'signals') {
    const [roster, ui] = await Promise.all([
      load(k, 'desk', 'examples').catch(() => ({ league: k })), import('./trade-signals.mjs'),
    ]);
    return { ...roster, ui, teamPage: true };
  }
  if (section === 'insights' && view === 'team') {
    const [roster, ui, record] = await Promise.all([
      load(k, 'desk', 'examples').catch(() => ({league:k})), import('./team-insights.mjs'), versus(k),
    ]);
    return { ...roster, ui, record, teamPage: true };
  }
  if (section === 'insights') {
    const [report, mature, ui, roster, record] = await Promise.all([
      tab('dynasty', 'research'), tab('dynasty', 'mature'), import('./insights.mjs'),
      load(k, 'desk', 'market').catch(() => ({})), versus(k),
    ]);
    const research = { ...report, mature };
    if (mature.league !== k || mature.asof !== report.asof || research.league !== k || research.residual !== 'model' || !research.audit || research.mature?.settlement !== 'half-model-half-market') throw Error('Research format mismatch');
    return { ...roster, research, ui, record };
  }
  if (section === 'trades' && view === 'history') {
    const study = await tab('dynasty', 'trades');
    if (study.format !== k || study.basis !== 'model_end' || !study.types.full_call.audit) throw Error('Trade study mismatch');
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
    view === 'finder' ? market('trades') : view === 'examples' ? market('trades').catch(() => null) : null,
    section === 'trades' || ['examples', 'market'].includes(view) ? market('basis').catch(() => null) : null,
    section === 'trades' ? import('./trades.mjs') : section === 'players'
      ? (view === 'compare' ? import('./compare.mjs') : import('./players.mjs')) : null,
  ]);
  if (
    v.league !== k || v.future?.length !== 3 ||
    c.league !== k ||
    v.run !== c.run || !v.review || v.review !== c.review ||
    (deals && (deals.league !== k || deals.run !== c.run || deals.review !== c.review)) ||
    (board && board.league !== k)
  )
    throw Error('Different releases');
  if (board) await (await import('./draft-sync.mjs')).verifyDraft(board, v);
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
    plan: deals?.built === c.built && deals?.market === c.market && deals?.rosters === c.rosters ? deals?.plan : null,
    signalRelease: basis?.league === k && basis.run === v.run && basis.review === v.review &&
      basis.market === c.market && basis.built === c.built && basis.week === c.week && basis.scored != null &&
      basis.years?.[0] === yrs[0] && c.years?.[0] === yrs[0],
    evidence: basis?.league === k && basis.run === v.run && basis.review === v.review
      ? Object.values(basis.rows) : null,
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
    check: c.checks[id],
    reviewed: c.cleared.includes(id),
    provisional: c.provisional.includes(id),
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
  if (section === 'draft') model.picksUI = await import('./picks.mjs');
  if (section === 'draft' && view === 'values') {
    // Past returns are a separate study. The prices still open without it.
    const [doc, ui] = await Promise.all([tab('dynasty', 'returns'), import('./returns.mjs')]).catch(() => []);
    if (doc?.league === k && doc.schema === 1) model.returns = () => ui.mountReturns($('#returns'), doc);
  }
  if (section === 'draft' && view && view !== 'values') {
    const draftPage = await import('./draft.mjs');
    model.room = await draftPage.prepare(view, k, model);
  }
  return model;
}
function sourceNote() {
  if (data.seasonUI || data.study || data.research || data.priceStudy || data.teamPage) return '';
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
const pct = (x) => {
    if (x == null) return '—';
    if (x > 0 && x < 0.001) return '&lt;0.1%';
    if (x < 1 && x > 0.999) return '&gt;99.9%';
    return (x * 100).toFixed(1) + '%';
  },
  price = (x) => (x == null ? '—' : usd(x)),
  dif = (x, n = 1) => '<span class="' + (x > 0 ? 'up' : x < 0 ? 'down' : '') + '">' + sign(x, n) + '</span>',
  name = (o) => esc(data.teams[o]),
  mine = () => assets.filter((p) => p.o === me),
  label = (p) => p.generic ? p.season + ' R' + p.rd + ' · Generic'
    : p.p === 'PICK' ? p.season + ' ' + p.x + (p.fixed ? '' : '*') : esc(p.n),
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
  title = (t, d = date) => '<div class="title"><h1>' + t + '</h1><button class="text" data-do="dates" title="Show data dates"><span>Data&nbsp;</span><time>' + d + '</time></button></div>',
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
  playerLink = (p) => action(label(p), 'player:' + p.id, 'text');
// Only the matched comparison can supply these fields. Keep them out of asset pricing.
function scheduleTrial(values) {
  if (!Array.isArray(values) || values.length !== 3 || !values.every(Number.isFinite)) return null;
  const [live, trial, delta] = values;
  if (Math.min(live, trial) < 0 || Math.max(live, trial) > 17) return null;
  return {
    games: live.toFixed(2) + ' → ' + trial.toFixed(2),
    change: (delta > 0 ? '+' : delta < 0 ? '−' : '') + '$' + Math.abs(delta).toFixed(2),
    size: Math.abs(delta),
  };
}
const scheduleNote = 'Current → test shows expected games with stats. The test adjusts for shorter past schedules. ' +
  'It holds the league’s total value fixed, so a player can gain games and lose value. Rankings and trades still use current prices.';
const sections = office.sections;
// The weekly rows are sorted by shortfall, in lineup units. A surplus is never a need.
function starterLead(model, horizon = 5) {
  if (!model.comparable) return;
  return model.roles?.[horizon]?.find(([pos, gap]) =>
    ['QB', 'RB', 'WR', 'TE', 'FLEX'].includes(pos) && Number.isFinite(gap) && Math.round(gap * 3700) > 0);
}
// Keep the benchmark tied to this release and manager. Picks and starters
// on both screens go through the exact same allocator as the weekly plan.
const starterBoards = new WeakMap();
function starterBoard() {
  if (!starterBoards.has(data)) {
    const teams = data.teams.map((_, o) => assets.filter(p => p.o === o));
    starterBoards.set(data, starterReport(data, teams, me, yrs.length));
  }
  return starterBoards.get(data);
}
function starterProfile() {
  return starterBoard().needs;
}
function fitForTrade(out, incoming) {
  return starterBoard().fit(out, incoming);
}
function gapNote({focus, relief}) {
  const amount = Math.abs(relief) < 1 ? '&lt;$1' : usd(Math.abs(relief));
  return (focus ? starterLabel(focus) + ' · ' : '') +
    (relief ? 'Starter gaps ' + (relief > 0 ? 'shrink ' : 'grow ') + amount : 'Starter gaps unchanged');
}
const starterLabel = pos => pos === 'QB' && data.lineup.SFLEX ? 'QB/SF' : pos;
// Numeric IDs belong to the currently rendered array. The public roster
// joins players by owner, position and name. A pick follows its original team.
function assetRef(p) {
  return p && (p.p === 'PICK' ? [p.season, p.rd, p.frm].join('/') : [p.o, p.p, p.n].join('|'));
}
function resolveAsset(ref) {
  if (typeof ref !== 'string') return;
  const found = assets?.filter(p => assetRef(p) === ref);
  if (found?.length === 1) return found[0];
}
function duelState(ids) {
  return { refs: ids.map(i => assetRef(assets[i])), key, run: data.run, built: data.built };
}
function focusRef(el) {
  const action = el?.dataset.do;
  const [kind, i] = action?.split(':') || [];
  if (kind === 'player' || kind === 'right') return kind + ':' + assetRef(assets[i]);
  if (kind === 'rookie') return kind + ':' + assetRef(data.rook[i]);
  return action;
}
function init(k, model) {
  if (key && selected && key !== k && data.assets) {
    sessions.set(key + data.run, { state, refs: [...selected].map(i => assetRef(assets[i])), partner });
  }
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
  data.years = yrs;
  me = data.me;
  assets = data.assets;
  data.quote = ktcPricer(assets, modelDollars);
  ranked = assets.filter((p) => p.p !== 'PICK').sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  const ranks = {};
  ranked.forEach((p, i) => {
    p.rank = p.t ? i + 1 : '—';
    if (p.t) p.place = ranks[p.p] = (ranks[p.p] || 0) + 1;
  });
  assets.forEach((p) => (p.edge = edgeOf(p.value, p.k)));
  ranked.filter((p) => p.k > 0).sort((a, b) => b.k - a.k).forEach((p, i) => (p.ktcRank = i + 1));
  const scores = data.teams.map((_, o) => {
    const roster = assets.filter(p => p.o === o);
    return yrs.map((_, i) => windowValue(data, roster, i, null, o));
  });
  windows = scores.map((s, o) =>
    s.map((v, h) => {
      const rivals = scores
        .filter((_, i) => i !== o)
        .map((a) => a[h])
        .sort((a, b) => b - a);
      return { me: v, rank: 1 + rivals.filter((x) => x > v + 1e-9).length, cut: rivals[5] };
    }),
  );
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
  const saved = sessions.get(k + data.run);
  if (saved) {
    const items = saved.refs.map(resolveAsset);
    if (items.every(a => a && (a.o === me || a.o === saved.partner))) {
      ({ state, partner } = saved);
      selected = new Set(items.map(a => a.id));
    }
  }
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
const pageSize = { players: 50, trades: 7 };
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
    ['All', 'QB', 'RB', 'WR', 'TE', 'PICK'].map((p) => pill(field + ':' + p, p === 'PICK' ? 'Picks' : p, state[field] === p)).join('') +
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
function modelCheck(p) {
  return p?.check ? '<small class="flag">Check model: ' + esc(p.check) + '</small>' : '';
}
function reviews(all = false) {
  const list = (all ? ranked : mine()).filter(p => p.check);
  return list.length ? '<details class="review"><summary>Under review' + (all ? ' in this league' : ' on your roster') + ' (' + list.length + ')</summary>' +
    hint('These players sit out suggestions while we check a specific risk. A position-wide gap alone does not disqualify anyone.') +
    list.map(p => hint(playerLink(p) + ' ' + modelCheck(p))).join('') + '</details>' : '';
}
function flagText(p) {
  return p.flag === 'low' ? 'Early-drafted RBs have sometimes beaten our forecasts' : 'Model may run high';
}
// Gross gain before the other side of a trade is specified.
function rosterImpact(p) {
  const before = mine(),
    after = p.o === me ? before.filter((x) => x !== p) : [...before, p];
  return add(yrs, (_, i) => teamValue(data, after, i, null, me) - teamValue(data, before, i, null, me));
}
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
function watchlist() {
  if (!data.comparable) return {};
  const pool = ranked.filter(p => p.reviewed && !p.check && !p.flag && !p.provisional &&
    p.edge != null && (!p.s || p.s === 'Questionable') && p.value >= 37);
  const buys = pool.filter(p => p.o !== me && p.edge > 0)
    .map(p => ({ p, gain: rosterImpact(p) }))
    .filter(x => x.gain >= 1)
    .sort((a, b) => b.gain - a.gain || b.p.edge - a.p.edge);
  const sell = pool.filter(p => p.o === me && p.edge < 0)
    .sort((a, b) => a.edge - b.edge)[0];
  return { buy: buys[0]?.p, sell };
}
function desk() {
  const current = data.matched ? data.season.now : null,
    season = data.matched && data.season.next,
    year = data.season?.season ?? yrs[0] - 1,
    need = starterLead(data),
    first = starterLead(data, 1),
    flags = mine().filter((p) => p.flag),
    { buy, sell } = watchlist();
  const anytime = (t, p) =>
    !p
      ? hint('No reviewed ' + (t === 'Review' ? 'sale' : 'target') + ' qualifies.')
      : '<button class="move" data-do="player:' +
        p.id +
        '"><b>' +
        t +
        '</b><span>' +
        pos(p.p) +
        esc(p.n) +
        '</span><span>' +
        price(p.value) + '<small>KTC ' + marketCash(p.k) + '</small></span></button>';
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
        '<button class="move" data-do="needs"><b>Need</b><span>' +
        (need ? starterLabel(need[0]) : 'No shortfall') + ' · 2027–31<small>2027 · ' +
        (first ? starterLabel(first[0]) : 'No shortfall') +
        '</small></span><span>' + (need ? lineCash(-need[1]) : '—') + '<small>vs median</small></span></button>' +
        anytime('Check', buy) +
        anytime('Review', sell) +
        hint(
          'Check both lineups before trading. ' +
            action('How it works', 'method', 'text') +
            '<span class="desk-extra">Need shows the largest starter gap. Check shows the biggest lineup gain before cost among discounts. Review flags a market premium.</span>',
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
    reviews() +
    head('RB model flags', action('See roster', 'roster:' + me, 'text')) +
    (flags.length ? '' : hint('No current flags on your backs.')) +
    ['low', 'high']
      .filter((k) => flags.some((a) => a.flag === k))
      .map(marks)
      .join('') +
    '</div></div>'
  );
}
async function playerSheet(p, back) {
  const release = data;
  openSheet(label(p), hint('Loading…'));
  const heading = $('#sheet-title');
  try {
    const ui = await import('./player-sheet.mjs');
    if (heading.isConnected && sheet.open && data === release) ui.playerSheet(p, back);
  } catch {
    if (heading.isConnected) heading.after('Pick details unavailable. Try reloading.');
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
const normalized = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function matchesAsset(p, query) {
  if (p.p !== 'PICK') return normalized(p.n).includes(normalized(query));
  const names = [p.n, data.teams[p.o], data.teams[p.frm], p.season + ' round ' + p.rd,
    p.season + ' R' + p.rd, label(p), p.season + ' ' + ['','1st','2nd','3rd','4th','5th'][p.rd]];
  if (!p.generic) names.push(p.season + ' ' + p.x + ' ' + data.teams[p.frm]);
  return names.some(t => normalized(t).includes(normalized(query)));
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
    if (owner < 0 || owner == null) return yrs.map(() => 0); // No partner selected yet.
    const before = assets.filter((a) => a.o === owner);
    const after = before.filter((a) => !out.includes(a)).concat(recv);
    return [0, 1, 2, 3, 4].map((h) => teamValue(data, after, h, null, owner) - teamValue(data, before, h, null, owner));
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
const signedCash = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + '$' + val(Math.abs(x), 1);
const range = (arr) => arr.map(signedCash).join(' to ');
function rookieSheet(p) {
  openSheet(
    pos(p.p) + esc(p.n),
    '<div class="facts">' +
      esc(p.school) +
      '<br>2027 class ' +
      (p.age ? ' / Draft age ' + (p.est ? 'about ' : '') + p.age.toFixed(1) : '') +
      '</div>' +
      table(['Model value', 'Trade PAR', 'Tier'], [row([price(p.value), val(p.par, 1), priceTier(p.value)])]) +
      hint((p.cons ? 'Consensus rank ' + p.cons + ' overall.' : 'On no rookie list.') + (p.cons < 25 && p.cons ? '' : ' Our price leans partway toward what rookies ranked there have returned.')) +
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
  const views = [['', 'Market'], ['team', 'Your team'], ['signals', 'Trade signals'], ['positions', 'Positions']];
  return title('Insights') + tabs(views, ' insight-tabs') +
    (data.priceStudy ? '<div id="prices"></div>' : data.ui.insights());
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
    { desk, players: sub === 'compare' ? data.tools?.comparison : data.tools?.players, trades: trade, draft: data.picksUI?.draft, league, insights }[page]() +
    (more ? hint(fullLink(...more)) : '');
  const change = $('#odds-change');
  if (change) requestAnimationFrame(() => requestAnimationFrame(() => {
    if (change.isConnected) previousOdds(change, data);
  }));
  data.room?.mount();
  data.returns?.();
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
  const trigger = focusRef(document.activeElement);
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
    insights: ['positions', 'team', 'signals'],
    trades: ['finder', 'history'],
    draft: ['rookies', 'practice', 'classes', 'explorer', 'values'],
    league: ['odds', 'teams', 'window', 'standings', 'order', 'weeks', 'history', 'paths', 'about'],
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
      if (yrs.slice(0, 3).includes(year)) state.yr = year;
    }
    if (page === 'trades' && sub === 'finder') model.tools.restoreFinder();
    if (page === 'draft' && !model.room) state[page] = 0;
    date = model.priceStudy ? shortDate(model.curves?.dates.market || model.priceStudy.asOf) : model.study
      ? shortDate(model.study.asOf)
      : model.teamPage || (model.research && model.market) ? (model.market ? shortDate(model.market) : 'Unavailable')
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
      const p = resolveAsset(back.identity);
      if (back.key === key && back.run === data.run && p?.o === me && p.p === 'PICK') {
        scrollTo(0, back.y);
        playerSheet(p, back);
      }
    }
  } catch (e) {
    if (version !== ticket) return;
    sources.clear();
    // A retry may load a new asset order even within the same release.
    selected = null;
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
    $('#results').innerHTML = data.tools.playerRows();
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
  if (el.id === 'projected') state.mockPick = el.value;
  else if (el.id === 'partner') {
    const next = +el.value;
    el.value = partner;
    return data.tools.changePartner(next);
  } else if (el.id === 'horizon') {
    state.near = el.value === '1';
    state.sale = el.value === 'sale';
    state.simulated = el.value === 'prize';
    state.recommended = el.value === 'recommended';
    state.byPoints = state.near || el.value === '0';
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
      history.pushState({ duel: duelState(ids) }, '', '#players/compare');
      routed = location.href;
      return route();
    }
    case 'right':
    case 'player':
      if (sheet.open && sheet.querySelector('.asset-groups')) {
        const groups = [...sheet.querySelectorAll('.asset-groups details')].map(d => d.open);
        history.replaceState({ ...history.state, portfolio: { groups, y: sheet.scrollTop } }, '');
      }
      if (k === 'right') {
        const p = assets[id];
        history.pushState({ fromLeague: true }, '', location.hash + '/right/' + [p.season, p.rd, p.frm].join('-'));
        routed = location.href;
      }
      return assets[id].p === 'PICK' ? playerSheet(assets[id]) : inspect(assets[id]);
    case 'young':
    case 'directory':
    case 'guide':
    case 'dates':
      if (data.seasonUI) return go('league/about');
      return inspect(null, k);
    case 'needs':
    case 'method': {
      openSheet(k === 'needs' ? 'Team needs' : 'Reading the prices', hint('Loading…'));
      const heading = $('#sheet-title');
      return import('./method.mjs').then(ui => {
        if (!heading.isConnected || !sheet.open) return;
        ui[k]();
        if (v) $('#' + v).scrollIntoView();
      }).catch(() => {
        if (heading.isConnected) heading.after('Price guide unavailable. Try reloading.');
      });
    }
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
      if (k === 'pos' && v === 'PICK') state.age = state.nfl = '';
      state[k] = v;
      state[page] = 0;
      break;
    case 'sort':
      state.dir = state.sort === v ? -state.dir : v === 'n' ? 1 : -1;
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
      state.target = k === 'pin' ? assetRef(assets[id]) : null;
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
        '<div class="prose"><p>Trade PAR counts projected fantasy points above replacement. We floor each season at zero. We use league scoring and discount future seasons by 8% a year.</p><p>Dollars estimate the extra prize money for an average roster. These rankings use projected payout value. The four tiers divide rounded prices at $250, $150 and $75.</p><p>The curve ranks everyone at the selected position. Tap any dot for a price and name. A tilde marks an estimated age.</p></div>',
      );
    case 'team':
      return data.seasonUI.team(id);
    case 'offer': {
      const incoming = Number(el.dataset.do.split(':')[2]);
      const extra = el.dataset.do.split(':').slice(3).map(Number);
      const ids = [id, incoming, ...extra], other = assets[incoming]?.o;
      if (!data.teams[other] || other === me || new Set(ids).size !== ids.length ||
          ![2, 4].includes(ids.length) || ids.some((i, side) => !assets[i] ||
            assets[i].o !== (side % 2 ? other : me))) return;
      selected = new Set(ids);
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
  if (returning && !location.hash.includes('/team/') && body.ariaBusy !== 'true') {
    ++ticket;
    sheet.close();
    const s = history.state.desk;
    [...body.querySelectorAll('[data-do]')].find(b => focusRef(b) === s.focus)?.focus({preventScroll:true});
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
