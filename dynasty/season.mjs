// League and owned-pick sheets read the full public MaxPF run. Never combine a retained run
// with another roster, even when the order of the displayed names matches.
import { teams, breakdown } from './teams.mjs';
import { seasonData } from './season-data.mjs';
import { starterNote, hasDraftImpact, draftImpact, draftNote } from './scoring.mjs';
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./season.css' + new URL(import.meta.url).search, import.meta.url);
document.head.append(css);
const format = { sf: 'Super Dynasty', '1qb': 'Die Nasty' };
export async function loadSeason(k, view) {
  const [latest, archive, scenarios] = await Promise.all([
    read('../maxpf/data/latest.json').catch(() => null),
    view === 'history' ? read('../maxpf/data/history.json').catch(() => null) : null,
    view === 'removals' ? import('./removals.mjs') : null,
  ]);

  return {
    attach(model, s) {
      const l = seasonData(k, latest, model, s);
      model.seasonUI = { html, mount, team, removals: scenarios?.removals };
      if (!model.snapshot) return;
      model.archive = (archive?.[l.id] || []).filter(
        (x) => x.at <= l.updated && (x.season ?? Number(x.at.slice(0, 4))) === l.season,
      );
    },
  };
}

const points = (n) => (n == null ? '—' : val(n, 1));
const delta = (n) => (n == null ? '—' : sign(n));
const rec = (s) => (s ? esc(s).replaceAll('-', '–') : '—');
const labelTeam = (i) => esc(data.snapshot.teams[i]);
const teamBtn = (i) => action(labelTeam(i), 'team:' + i, 'teamname');
const below = (t) => '<span class="s-note">' + t + '</span>';
const mid = (r) => (r.lo == null || r.hi == null ? '—' : points(r.lo) + '–' + points(r.hi));
// Older snapshots have only MaxPF. The tank report uses a different sample.
const hasStarters = (b) => b.rows.some((r) => Number.isFinite(r.starter_pf));
// Divide in tenths to keep exact ties consistent with the original report.
const total = (n, weeks) =>
  points(n) + (n != null && weeks > 0 ? below(points(Math.round(n * 10 / weeks) / 10) + '/wk') : '');
const scoring = (r, weeks) => [total(r.starter_pf, weeks), total(r.proj, weeks)];
const first = (r) => esc(r.owner_1st || r.team);
const line = (r, cells, cls = '') =>
  row(cells).replace(
    '<tr>',
    `<tr data-origin="${r.i}" class="${r.i === data.snapshot.me ? 'own ' : ''}${cls}">`,
  );
const fold = (t, s, on = false) =>
  `<details class="s-fold"${on ? ' open' : ''}><summary>${t}</summary>${s}</details>`;
const unavailable = () =>
  hint('Next season’s forecast is unavailable. ' + link('league/about', 'Check this run'));
const stamp = (d) => (d ? shortDate(d) + ' at ' + esc(d.slice(11, 16)) + ' UTC' : 'unknown time');
const at = () => location.hash.split('/team/')[0].split('/').slice(2);
const second = () => at()[0] === 'next';
const block = () => (second() ? data.forecast : data.snapshot.now);
const season = () => data.snapshot.season + Number(second());
const selectPath = (id, title, items, value) =>
  select(id, title, items, value).replace('<select ', '<select data-jump ');
export function choices(items, value) {
  return (
    '<div class="s-switch">' +
    items
      .map(([h, t]) => `<a href="#league/${h}" ${h === value ? 'aria-current="page"' : ''}>${t}</a>`)
      .join('') +
    '</div>'
  );
}
function years() {
  const y = data.snapshot.season + 1;
  const grid = at()[1] === 'grid' ? '/grid' : '';
  return choices(
    [
      [sub + '/now' + grid, y + ' draft'],
      [sub + '/next' + grid, y + 1 + ' draft'],
    ],
    sub + '/' + (second() ? 'next' : 'now') + grid,
  );
}
const divisions = (l) => l.scenarios?.divisions ?? l.notes?.some((x) => /division winners/i.test(x));
const rule = (l) =>
  l.playoff_teams < 6
    ? ''
    : l.fifth_winner_first == null
      ? 'Fifth-place order is unspecified in this run.'
      : l.fifth_winner_first === false
        ? 'The fifth-place loser picks before the winner.'
        : 'The fifth-place winner picks before the loser.';
function status(l) {
  if (!l.last_scored)
    return l.weekly?.live === 1 ? 'Week 1 under way. No banked weeks.' : 'Preseason. No banked weeks.';
  if (l.reg_left?.length)
    return (
      'Through Week ' +
      l.last_scored +
      '. Weeks ' +
      l.reg_left[0] +
      (l.reg_left.length > 1 ? '–' + l.reg_left.at(-1) : '') +
      ' projected.'
    );
  return 'Regular season complete through Week ' + l.reg_end + '.';
}
function html() {
  const l = data.snapshot;
  const nav =
    title('League') +
    tabs(
      [
        ['', l ? l.season + 1 + ' odds' : 'Odds'],
        ['teams', 'Teams'],
        ['standings', 'Standings'],
        ['paths', 'Race'],
        ['window', 'Windows'],
        ['order', 'Draft order'],
        ['removals', 'Removals'],
        ['weeks', 'Weeks'],
        ['history', 'History'],
        ['about', 'Run details'],
      ],
      ' season-tabs',
    );
  if (!l)
    return (
      nav +
      hint(
        format[key] +
          ' unavailable. Last attempt ' +
          stamp(data.attempt) +
          '. ' +
          fullLink('season', 'Check MaxPF'),
      )
    );
  const warning = data.retained
    ? format[key] +
      ' refresh failed ' +
      stamp(data.attempt) +
      '. Last good run ' +
      stamp(l.updated) +
      '. Roster links paused.'
    : !data.assets
      ? 'Price files unavailable. Showing the MaxPF snapshot only.'
      : !data.paired
        ? 'Showing ' +
          format[key] +
          ' as of ' +
          stamp(l.updated) +
          '. The draft or roster files are from a different run. Lineup and price links paused.'
        : '';
  const content = {
    '': odds,
    odds,
    teams: () => teams(at()),
    window: outlook,
    standings,
    order,
    removals: data.seasonUI.removals,
    weeks,
    paths,
    history: movement,
    about,
  }[sub];
  const age =
    Date.now() - Date.parse(l.updated) > 8 * 86400000
      ? 'This run is over a week old. Check recent results.'
      : '';
  return (
    '<div class="season">' +
    nav +
    (warning || age ? hint([warning, age].filter(Boolean).join(' ')) : '') +
    content(l) +
    '</div>'
  );
}

// A fresh visit via the League tab resumes that league's last order. Each
// history entry also keeps its own order, including the original default.
const lastOdds = new Map();
function oddsOrder() {
  if (sub === 'odds') return at();
  return history.state?.oddsOrder?.[key] ?? lastOdds.get(key) ?? [];
}
function odds(l) {
  const b = data.forecast;
  if (!b) return unavailable() + hint(link('league/standings', 'This season’s standings'));
  const rook = b.rows.some((r) => r.rookies != null);
  const starters = hasStarters(b);
  const forecast = [
    ['name', 'Team'],
    ['playoffs', 'Playoffs'],
    ['title', 'Title'],
    ...(starters ? [['starter_pf', 'Starter PF'], ['proj', 'MaxPF']] : [['proj', 'Proj. MaxPF']]),
  ];
  const changes = [['name', 'Team'], ['vs_league', 'Change'], ...(rook ? [['rookies', 'Rookies']] : [])];
  // Keep legacy odds/title, odds/rookies, etc. readable. "team" is reserved for detail routes.
  const path = oddsOrder();
  if (!location.hash.includes('/team/')) {
    lastOdds.set(key, path);
    if (!sub)
      history.replaceState({ ...history.state, oddsOrder: { ...history.state?.oddsOrder, [key]: path } }, '');
  }
  const [field, order, extra, extraOrder] = path;
  const has = (cols, k) => cols.some(([id]) => id === k);
  const primary = has(forecast, field) ? field : 'playoffs';
  const dir = order === 'asc' ? 1 : -1;
  // The change table follows the forecast until sorted separately.
  const detached = has(changes, extra) ? extra : field !== primary && has(changes, field) ? field : null;
  const secondary = detached || primary;
  const otherDir = detached ? (extraOrder === 'asc' ? 1 : -1) : dir;
  const sorted = (k, d) =>
    b.rows.slice().sort((a, b) => {
      if (k === 'name') return d * a.team.localeCompare(b.team, 'en', { sensitivity: 'base' });
      if (a[k] == null || b[k] == null) return Number(a[k] == null) - Number(b[k] == null);
      return d * (a[k] - b[k]);
    });
  const headers = (cols, active, direction) =>
    cols.map(([k, label]) => {
      const current = active === k && direction;
      const next = current ? -current : k === 'name' ? 1 : -1;
      const part = (col, n) => col + (n > 0 ? '/asc' : '/desc');
      const suffix =
        cols === changes
          ? part(primary, dir) + '/' + part(k, next)
          : part(k, next) + (detached ? '/' + part(secondary, otherDir) : '');
      const id = (cols === changes ? 'change-' : 'odds-') + k;
      return sortHeader(label, current, `id="${id}" data-jump value="odds/${suffix}"`);
    });
  return (
    head(l.season + 1 + ' before trades') +
    hint(
      (starters ? starterNote(b) : '') +
        num(l.sims) + ' simulations. ' +
        link('league/about', 'How it works'),
    ) +
    table(
      [...headers(forecast, primary, dir), ...(starters ? ['MaxPF 80% range'] : [])],
      sorted(primary, dir).map((r) =>
        line(r, [
          teamBtn(r.i), pct(r.playoffs), pct(r.title),
          ...(starters ? [...scoring(r, l.reg_end), mid(r)] : [points(r.proj) + below(mid(r))]),
        ]),
      ),
      'league forecast' + (starters ? ' scoring' : ''),
    ) +
    hint(
      (starters && l.reg_end > 0 ? 'Totals cover ' + l.reg_end + ' regular-season weeks. ' : '') +
        'Tap a team for its middle 80% MaxPF range, ' +
        (b.rows.some(hasDraftImpact) ? 'draft impact, ' : '') + 'picks and history. ' +
        link('league/history/next/playoffs/' + l.me, 'Track your playoff odds'),
    ) +
    head('Change from ' + l.season) +
    table(
      headers(changes, secondary, otherDir),
      sorted(secondary, otherDir).map((r) =>
        line(r, [labelTeam(r.i), delta(r.vs_league), ...(rook ? [delta(r.rookies)] : [])]),
      ),
      'league changes',
    ) +
    hint(
      'Change is the gain or loss in MaxPF after subtracting the league’s average change.' +
        (rook ? ' Rookies shows the net change in MaxPF from the incoming draft class.' : '') +
        ' ' +
        esc(b.note || ''),
    )
  );
}
function standings(l) {
  const effective = (r) => {
    const [w, , t] = r.record.split('-');
    return +w + (+t || 0) / 2;
  };
  const rows =
    l.scenarios?.standings?.map((s) => l.now.rows[s.i]) ||
    l.now.rows.slice().sort((a, b) => effective(b) - effective(a));
  return (
    head(l.season + ' standings', link('league/paths', 'Playoff race')) +
    hint(
      status(l) +
        ' ' +
        (l.scenarios ? 'Record, then points for.' : 'Tied records are grouped, not seeded.') +
        (divisions(l) ? ' Division winners qualify first.' : ''),
    ) +
    table(
      ['Team', 'Record', 'Playoffs', 'Title'],
      rows.map((r) => line(r, [teamBtn(r.i), rec(r.record), pct(r.playoffs), pct(r.title)])),
      'league',
    ) +
    head('Regular-season MaxPF', link('league/weeks', 'By week')) +
    hint(
      'Bank is Sleeper’s official total. The projection includes that bank plus remaining weeks. Ranges show the middle 80%.',
    ) +
    table(
      ['Team', 'Bank', 'Projected', '80% range'],
      rows.map((r) => line(r, [labelTeam(r.i), points(r.banked), points(r.proj), mid(r)])),
      'league changes',
    ) +
    hint('These are simulation rates. Even a rounded 100% does not confirm a berth.')
  );
}
function outlook(l) {
  if (!data.paired) return hint('Lineup ranks need matching rosters. ' + link('league/about', 'Check dates'));
  const rows = l.now.rows.slice().sort((a, b) => windows[a.i][0].rank - windows[b.i][0].rank);
  return (
    head('Lineup rank by season', 'Top six in bold') +
    table(
      ['Team', ...yrs.map((y) => '’' + String(y).slice(-2))],
      rows.map((r) =>
        line(r, [teamBtn(r.i), ...windows[r.i].map((a) => (a.rank <= 6 ? '<b>' + a.rank + '</b>' : a.rank))]),
      ),
      'league windowtable',
    ) +
    hint(windowBasis() + ' Owned picks through ' + yrs[2] + ', then five picks per team each year. Tap a team for the gap to sixth. MaxPF simulates odds separately.')
  );
}

function team(i) {
  const base = location.hash.split('/team/')[0];
  history.replaceState({ ...history.state, seasonScroll: saveView() }, '');
  history.pushState({ fromLeague: true }, '', base + '/team/' + i);
  routed = location.href;
  showTeam(i);
}
function showTeam(i) {
  const l = data.snapshot;
  if (!l?.teams[i]) return;
  const current = l.now.rows[i],
    next = data.forecast?.rows[i],
    starters = Number.isFinite(next?.starter_pf),
    split = hasDraftImpact(next),
    rows = [current, next].filter(Boolean);
  const roster = data.paired
    ? windowPlot(i) +
      table(
        ['Season', 'Rank', 'Lineup $', 'Gap to line'],
        windows[i].map((v, j) => row([yrs[j], v.rank, usd(37 * v.me), lineCash(v.me - v.cut)])),
      ) +
      hint(
        'Gap compares this lineup with the sixth-best rival. Lineup dollars discount 8% a year. Four backups count at 25%. Rookies compete for flex and backup spots from draft year. Starting with the ' + yrs[2] + ' draft, weaker projected lineups tend to pick earlier based on the previous season. No kickers, defenses, waivers or new trades.',
      ) +
      '<div class="section">' +
      action('Full roster', 'roster:' + i, 'text') +
      (i !== me ? action('Build a trade', 'against:' + i, 'text') : action('Team needs', 'needs', 'text')) +
      '</div>'
    : '';
  openSheet(
    labelTeam(i),
    '<div class="season">' +
      (data.paired && sub === 'teams' ? breakdown(i) + roster : '') +
      head(
        l.season + ' record ' + rec(current.record),
        link(
          'league/history/' +
            (['', 'odds', 'window', 'teams'].includes(sub) || second() ? 'next' : 'now') +
            ((!sub || sub === 'odds') && oddsOrder()[0] === 'title' ? '/title/' : '/playoffs/') +
            i,
          'Odds history',
        ),
      ) +
      table(
        ['Season', 'Playoffs', 'Title', ...(starters ? ['Starter PF', 'MaxPF'] : ['Proj. MaxPF'])],
        rows.map((r, j) =>
          row([
            l.season + j, pct(r.playoffs), pct(r.title),
            ...(starters ? scoring(r, l.reg_end) : [points(r.proj) + below(mid(r))]),
          ]),
        ),
        starters ? 'scoring' : '',
      ) +
      hint(
        'Sleeper bank ' +
          points(current.banked) +
          (starters
            ? '. Middle 80% of MaxPF totals' +
              (current.lo !== current.hi ? ' · ' + l.season + ' season ' + mid(current) : '') +
              ' · ' + (l.season + 1) + ' season ' + mid(next) + '.'
            : '. Ranges cover the middle 80%.') +
          (next
            ? ' Next season’s MaxPF change vs league: ' +
              delta(next.vs_league) +
              (split || next.rookies == null ? '' : '. MaxPF from rookies: ' + delta(next.rookies)) +
              '.'
            : ' Next season unavailable.'),
      ) +
      (split ? head(l.season + 1 + ' draft impact') + draftImpact(next) + hint(draftNote) : '') +
      head('Original picks') +
      table(
        ['Draft', 'Avg.', 'First', 'Top 3', 'First held by'],
        rows.map((r, j) =>
          row([
            link('league/order/' + (j ? 'next' : 'now'), l.season + j + 1),
            points(r.exp_pick),
            pct(r.p1),
            pct(r.top3),
            first(r),
          ]),
        ),
        'rights',
      ) +
      hint(
        link('league/history/' + (second() ? 'next' : 'now') + '/pick/' + i, 'Original pick history') +
          ' / ' +
          link('league/weeks', 'Week by week'),
      ) +
      (sub === 'teams' ? '' : roster) +
      '</div>',
  );
}

// Every grid uses the original roster index, never the sorted row number.
export function scroller(t, content) {
  return `<div class="s-scroll" role="region" aria-label="${t}" tabindex="0">${content}</div>`;
}
function shade(x) {
  return ` style="--heat:${Math.round(4 + 28 * x)}%"`;
}
function cell(html, text, heat, amount) {
  // Start with what the cell shows, so voice control can find it by its number.
  const shown = String(html ?? '').replace(/<[^>]*>/g, '').trim();
  return `<td${shade(heat)}><button type="button" data-reading="${esc(text)}" data-amount="${amount}" aria-label="${shown ? shown + '. ' : ''}${esc(text)}">${html}</button></td>`;
}
function matrix(title, labels, rows, instructions) {
  const names = data.snapshot.teams;
  return (
    hint(instructions) +
    '<div class="s-field">' +
    select(
      'read-team',
      'Exact values by team',
      names.map((t, i) => [i, t]),
      data.snapshot.me,
    ) +
    '</div>' +
    '<div class="s-exact"></div>' +
    `<output class="s-read">Tap a cell or use left and right arrows for exact values.</output>` +
    scroller(title, table(labels, rows, 'league matrix'))
  );
}
function distribution(b, rows) {
  if (!b.probs?.length) return hint('Slot probabilities unavailable.');
  const l = data.snapshot;
  return matrix(
    'Chance of each draft slot',
    ['Original team', ...l.teams.map((_, i) => i + 1)],
    rows.map(
      (r) =>
        `<tr data-origin="${r.i}" class="${r.i === l.me ? 'own' : ''}"><th scope="row">${teamBtn(r.i)}</th>` +
        b.probs[r.i]
          .map((p, j) =>
            cell(
              p < 0.005 ? '' : p >= 0.995 ? '&gt;99%' : Math.round(p * 100) + '%',
              `${r.team}, slot ${j + 1} in ${season() + 1}: ${(p * 100).toFixed(1)}%. First held by ${r.owner_1st || r.team}.`,
              p,
              p,
            ),
          )
          .join('') +
        '</tr>',
    ),
    'Each column is a slot within the round. Blanks are below 0.5%. Scroll across for later slots.',
  );
}
function myRights(l, b) {
  const picks = b.mine?.picks;
  if (!picks) return hint('Ownership unavailable.');
  function round(g, r) {
    const a =
      data.paired &&
      assets.find(
        (p) =>
          p.p === 'PICK' &&
          p.o === l.me &&
          p.season === season() + 1 &&
          l.teams[p.frm] === g.from &&
          p.rd === r,
      );
    return a
      ? `<button class="text" data-do="player:${a.id}" aria-label="Round ${r} from ${esc(g.from)}">${r}</button>`
      : r;
  }
  const mine = b.rows[l.me],
    groups = [];
  for (const p of picks) {
    let g = groups.find((g) => g.from === p.from && g.exp === p.exp && g.p1 === p.p1 && g.top3 === p.top3);
    if (!g) {
      g = { ...p, rounds: [] };
      groups.push(g);
    }
    g.rounds.push(p.round);
  }
  groups.sort((a, b) => a.rounds[0] - b.rounds[0] || a.exp - b.exp);
  return (
    head('My picks', data.paired ? link('draft/mine/' + (season() + 1), 'Pick prices') : '') +
    hint(
      (!second() && !l.reg_left?.length && mine.playoffs === 0 && b.probs?.[l.me]?.includes(1)
        ? 'Your original slot is fixed at ' + points(mine.exp_pick)
        : 'Your original slot averages ' + points(mine.exp_pick)) +
        '. ' +
        (mine.owner_1st ? first(mine) + ' owns your first.' : 'You hold your first.') +
        (second() ? ' A year out, even the likely range can shift.' : ''),
    ) +
    (groups.length
      ? table(
          ['Original team', 'Rounds', 'Avg.', 'Slot 1', 'Top 3'],
          groups.map((g) =>
            row([
              esc(g.from),
              g.rounds.map((r) => round(g, r)).join(', '),
              points(g.exp),
              pct(g.p1),
              pct(g.top3),
            ]),
          ),
          'rights groups',
        )
      : hint('You hold no picks in this draft.'))
  );
}
function order(l) {
  const b = block();
  if (!b) return years() + unavailable();
  const rows = b.rows.slice().sort((a, b) => a.exp_pick - b.exp_pick);
  const starters = second() && hasStarters(b);
  const grid = at()[1] === 'grid',
    base = 'order/' + (second() ? 'next' : 'now');
  const labels = [
    'Original team',
    'Avg.',
    'Slot 1',
    'Top 3',
    'First held by',
    ...(second() ? [] : ['Record', 'Bank']),
    'Playoffs',
    ...(starters ? ['Starter PF'] : []),
    'Proj. MaxPF',
    '80% range',
  ];
  return (
    years() +
    myRights(l, b) +
    hint((second() ? '' : link('draft/odds', 'Who reaches my picks?') + ' · ') +
      link('league/removals/' + (second() || !l.now.tank ? 'next' : 'now'),
        !second() && !l.now.tank ? 'Test removals next season' : 'What if I remove players?')) +
    (data.paired && assets.some(p => p.generic)
      ? hint(link('draft/mine/' + (l.season + 3), (l.season + 3) + ' rights and prices') + ' · Generic class, no slot odds yet.')
      : '') +
    head(
      season() + 1 + ' order',
      link('league/history/' + (second() ? 'next' : 'now') + '/pick/' + l.me, 'Pick history'),
    ) +
    choices(
      [
        [base, 'By team'],
        [base + '/grid', 'Slot odds'],
      ],
      base + (grid ? '/grid' : ''),
    ) +
    (grid
      ? distribution(b, rows)
      : hint(
          'Sorted by average slot. Scroll across for the first-round owner and ' + season() + ' projections.',
        ) +
        scroller(
          'Order and first-round owners',
          table(
            labels,
            rows.map((r) =>
              line(r, [
                teamBtn(r.i),
                points(r.exp_pick),
                pct(r.p1),
                pct(r.top3),
                first(r),
                ...(second() ? [] : [rec(r.record), points(r.banked)]),
                pct(r.playoffs),
                ...(starters ? [points(r.starter_pf)] : []),
                points(r.proj),
                mid(r),
              ]),
            ),
            'league all-order',
          ),
        )) +
    hint('Non-playoff teams pick by lowest MaxPF. Playoff finish sets the rest, champion last. ' + rule(l))
  );
}

function check(l) {
  const c = l.check;
  if (!c?.weeks || !c.rows?.length) return hint('No completed weeks to check.');
  const close = c.rows.filter((r) => Math.abs(r.gap) <= 0.5).length;
  const large = c.max_gap > (0.01 * add(c.rows, (r) => r.sleeper)) / c.rows.length;
  return fold(
    'Check against Sleeper',
    hint(
      `${close} of ${c.rows.length} teams are within half a point over ${c.weeks} weeks. Largest gap: ${points(c.max_gap)} points. ` +
        (large
          ? 'Check lineup, IR and taxi eligibility. The difference exceeds 1% of the average bank.'
          : 'All differences are within 1% of the average bank.') +
        ' We always start projections from Sleeper’s bank.',
    ) +
      table(
        ['Team', 'Sleeper', 'Rebuilt', 'Gap'],
        c.rows.map((r) => row([esc(r.team), val(r.sleeper), val(r.rebuilt), sign(r.gap, 2)])),
        'changes',
      ),
  );
}
function weeks(l) {
  const w = l.weekly;
  if (!w?.weeks?.length || !w.maxpf) return hint('Weekly scores unavailable.');
  const mode = ['total', 'rank'].includes(at()[0]) ? at()[0] : 'score';
  const played = new Set(w.played || []),
    live = (j) => !played.has(j) && w.live === j;
  const status = (j) => (played.has(j) ? 'Rebuilt' : live(j) ? 'Live projection' : 'Projected');
  const rows = l.now.rows.slice().sort((a, b) => a.proj - b.proj);
  const values = w.maxpf.map((scores, i) => {
    let sum = 0;
    return scores
      .map((v, j) => {
        if (mode === 'rank') return 1 + w.maxpf.filter((other) => other[j] > v).length;
        if (mode === 'score') return v;
        if (j === played.size) sum = l.now.rows[i].banked ?? sum;
        return (sum += v);
      })
      .concat([l.now.rows[i].banked, l.now.rows[i].proj]);
  });
  const headers = w.weeks.map(
    (n) =>
      `<span class="${played.has(n) ? '' : 'estimate'}">W${n}${below(played.has(n) ? 'Final' : live(n) ? 'Live' : 'Proj.')}</span>`,
  );
  const grid = matrix(
    'MaxPF by week',
    ['Team', ...headers, 'Bank', 'Proj.'],
    rows.map(
      (r) =>
        `<tr data-origin="${r.i}" class="${r.i === l.me ? 'own' : ''}"><th scope="row">${teamBtn(r.i)}</th>` +
        values[r.i]
          .map((v, j) => {
            const col = values.map((a) => a[j]),
              lo = Math.min(...col),
              hi = Math.max(...col),
              q = hi > lo ? (v - lo) / (hi - lo) : 0.5;
            const n = w.weeks[j],
              rank = n && mode === 'rank',
              value = rank ? v : points(v);
            const reading = n
              ? `Week ${n}. ${status(n)} MaxPF ${val(w.maxpf[r.i][j])}${rank ? ', rank ' + v : mode === 'total' ? ', cumulative ' + val(v) : ''}`
              : (j === w.weeks.length ? 'Sleeper bank ' : 'Projected total ') + value;
            return cell(
              n && !played.has(n) ? '<i>' + value + '</i>' : value,
              r.team + '. ' + reading + '.',
              rank ? 1 - q : q,
              v,
            );
          })
          .join('') +
        '</tr>',
    ),
    'Lowest projected total first. More shading means more points within that column. Scroll for all weeks and totals.',
  );
  return (
    head(l.season + ' MaxPF by week', link('league/standings', 'Standings')) +
    choices(
      [
        ['weeks/score', 'Weekly'],
        ['weeks/total', 'Cumulative'],
        ['weeks/rank', 'Rank'],
      ],
      'weeks/' + mode,
    ) +
    hint(
      'Final weeks rebuild each roster’s best lineup.' +
        (played.size < w.weeks.length
          ? ' Italics show simulated averages.' +
            (w.weeks.some(live) ? ' The live week includes completed games.' : '')
          : '') +
        (mode === 'total'
          ? ' Projections restart at the official bank.'
          : mode === 'rank'
            ? ' Highest score ranks first. Equal scores share a rank.'
            : ''),
    ) +
    grid +
    check(l)
  );
}

function liveGame(g, t) {
  const home = g.a === t,
    opp = home ? g.b : g.a,
    x = g.live;
  if (!x) return row([g.week, labelTeam(opp), 'Upcoming']);
  const [a, b, m, n] = home ? [x.a, x.b, x.a_left, x.b_left] : [x.b, x.a, x.b_left, x.a_left];
  const title = m || n ? 'Live' : a > b ? 'Won' : a < b ? 'Lost' : 'Tied';
  return row([
    g.week,
    labelTeam(opp),
    title +
      ' ' +
      val(a) +
      '–' +
      val(b) +
      below(m || n ? m + ' vs ' + n + ' starters left' : 'All starters finished'),
  ]);
}
function otherGames(s, r) {
  if (!r.games?.length) return '';
  return table(
    ['Week', 'Root for', 'Over', 'If win', 'If loss'],
    r.games.map((v) => {
      const g = s.games[v.g],
        a = v.p_a >= v.p_b;
      return row([
        g.week,
        labelTeam(a ? g.a : g.b),
        labelTeam(a ? g.b : g.a),
        pct(a ? v.p_a : v.p_b),
        pct(a ? v.p_b : v.p_a),
      ]);
    }),
    'rooting',
  );
}
function paths(l) {
  const s = l.scenarios;
  if (!l.reg_left?.length || !s?.standings || !s.games) {
    const contenders = l.now.rows.filter((r) => r.playoffs > 0).sort((a, b) => b.title - a.title);
    const titleRace =
      !l.reg_left?.length && contenders.some((r) => r.title != null)
        ? table(
            ['Team', 'Record', 'Title', 'Avg. slot'],
            contenders.map((r) => line(r, [teamBtn(r.i), rec(r.record), pct(r.title), points(r.exp_pick)])),
            'league',
          ) +
          hint(
            'Sorted by simulated title chance. The slot follows each team’s finish, even if its first was traded.',
          )
        : '';
    return (
      head('Playoff race') +
      hint(
        (l.reg_left?.length
          ? 'No scenarios in this run.'
          : 'The regular season is complete. There are no remaining qualification paths.') +
          ' ' +
          link('league/standings', 'Records and title odds') +
          ' / ' +
          link('league/order', 'Draft order'),
      ) +
      titleRace +
      hint('No live playoff bracket in this snapshot. ' + rule(l))
    );
  }
  const hunt = s.standings.map((r) => r.i).filter((i) => s.teams[i] || i === l.me);
  const i = hunt.includes(Number(at()[0])) ? Number(at()[0]) : l.me;
  const t = s.teams[i],
    now = l.now.rows[i];
  const own = s.games.filter((g) => g.a === i || g.b === i);
  const tied = (g) => g.live && g.live.a_left === 0 && g.live.b_left === 0 && g.live.a === g.live.b;
  const knownTies = own.filter(tied).length;
  const outcome = (g, won) => {
    if (tied(g)) return 'tie';
    if (g.live && !g.live.a_left && !g.live.b_left) return won ? 'win' : 'loss';
    return won ? 'win' : 'no win';
  };
  const branch = (r) => {
    const desc =
      r.path
        ?.map((won, j) => {
          const g = s.games[t.own[j]];
          return 'W' + g.week + ' ' + outcome(g, won);
        })
        .join(', ') || 'Win ' + r.wins + ' of ' + r.of;
    // The export buckets ties with non-wins and its shorthand record treats them as losses.
    const result = !s.median && r.record && !knownTies ? ' / ' + rec(r.record) : '';
    return `<div class="s-path"><p><strong>${desc}${result}</strong><b>${pct(r.p)} playoffs</b></p>${hint(pct(r.share) + ' of simulations') + otherGames(s, r)}</div>`;
  };
  const paths = t?.rows?.length
    ? hint(
        'Each path shows playoff odds given those results. Ties count as non-wins here. ' +
          (s.median ? 'Median games can change the final record.' : 'Records assume no new ties.') +
          (t.rows.some((r) => r.games?.length)
            ? ' Other games show the chance if the suggested team wins or loses. Small swings within simulation noise are excluded.'
            : ''),
      ) +
      t.rows.map(branch).join('') +
      (t.other >= 0.0005 ? hint('Rare paths omitted: ' + pct(t.other) + '.') : '')
    : hint('No separate paths published for this team. Rounded odds do not establish a clinch.');
  return (
    head('Playoff race', l.playoff_teams + ' berths') +
    hint(
      (l.last_scored ? 'Through Week ' + l.last_scored + '. ' : 'No banked weeks. ') +
        'Wins plus half a win per tie, then points for (PF). ' +
        (s.divisions ? 'Division winners get the top seeds.' : 'The line marks the current cutoff.') +
        (s.median ? ' An extra result counts against the league median.' : '') +
        (s.live ? ' Week ' + s.live + ' shows completed starters only.' : '') +
        ' Scroll for opponents.',
    ) +
    scroller(
      'Live standings and remaining schedule',
      table(
        ['Team', 'Record', 'Playoffs', 'PF', ...(s.live ? ['W' + s.live + ' live'] : []), 'Still to play'],
        s.standings.map((r, n) =>
          line(
            r,
            [
              teamBtn(r.i),
              rec(r.record),
              pct(r.playoffs),
              val(r.pf),
              ...(s.live ? [r.now == null ? '—' : val(r.now)] : []),
              r.left.map((x) => 'W' + x.week + ' ' + labelTeam(x.opp)).join('<br>') || '—',
            ],
            !s.divisions && n === l.playoff_teams - 1 ? 'cut' : '',
          ),
        ),
        'league race',
      ),
    ) +
    head('Paths to the playoffs') +
    '<div class="s-field">' +
    selectPath(
      'hunt',
      'Team in the race',
      hunt.map((i) => ['paths/' + i, l.teams[i]]),
      'paths/' + i,
    ) +
    '</div>' +
    hint(rec(now.record) + ' now. ' + pct(t?.p ?? now.playoffs) + ' playoffs.') +
    (own.length
      ? table(
          ['Week', 'Opponent', 'Team score first'],
          own.map((g) => liveGame(g, i)),
          'schedule',
        )
      : '') +
    paths
  );
}

// History tuples are [slot, top three, first, MaxPF, playoffs?, title?].
// Never join across a missing date or convert an unreported title to zero.
function movement(l) {
  const period = second() ? 'next' : 'now',
    base = 'history/' + period + '/';
  const metric = ['title', 'playoffs'].includes(at()[1]) ? at()[1] : 'pick',
    pick = metric === 'pick';
  const i = l.teams[Number(at()[2])] ? Number(at()[2]) : l.me;
  const field = { pick: 0, playoffs: 4, title: 5 }[metric];
  const value = (s, o) => s[period]?.[l.teams[o]]?.[field] ?? null;
  const labels = [
    ['pick', 'Avg. pick'],
    ['playoffs', 'Playoffs'],
    ['title', 'Title'],
  ];
  // Retain internal gaps, but don't waste chart space before a statistic existed.
  const start = data.archive.findIndex((s) => l.teams.some((_, o) => value(s, o) != null));
  const snapshots = start < 0 ? [] : data.archive.slice(start);
  const series = snapshots.map((s) => value(s, i));
  const show = (n) => (pick ? points(n) : pct(n));
  const name = pick ? 'Original slot' : metric === 'title' ? 'Title chance' : 'Playoff chance';
  const totals = snapshots.filter((s) => value(s, i) != null);
  const controls =
    choices(
      ['now', 'next'].map((p, j) => [
        'history/' + p + '/' + metric + '/' + i,
        l.season + j + (pick ? 1 : 0) + (pick ? ' draft' : ' season'),
      ]),
      base + metric + '/' + i,
    ) +
    choices(
      labels.map(([k, t]) => [base + k + '/' + i, t]),
      base + metric + '/' + i,
    ) +
    '<div class="s-field">' +
    selectPath(
      'track',
      'Highlight team',
      l.teams.map((t, o) => [base + metric + '/' + o, t]),
      base + metric + '/' + i,
    ) +
    '</div>';
  const rows = data.archive
    .slice()
    .reverse()
    .map((s) => {
      const a = s[period]?.[l.teams[i]];
      return row([shortDate(s.at), points(a?.[0]), pct(a?.[4]), pct(a?.[5])]);
    });
  const readout = rows.length
    ? table(['Refresh', 'Avg. slot', 'Playoffs', 'Title'], rows, 'log') +
      hint(
        'Slots are for the ' +
          (season() + 1) +
          ' draft. Odds cover the ' +
          season() +
          ' season. A dash means the run did not report a value. Earlier runs can use different scoring or player forecasts.',
      )
    : '';
  if (totals.length < 2)
    return (
      controls +
      hint('History needs two reported values. ' + totals.length + ' available for ' + labelTeam(i) + '.') +
      readout
    );
  const w = chartWidth(),
    h = 208,
    right = w - 53,
    bottom = h - 29;
  const max = Math.max(0.05, ...snapshots.flatMap((s) => l.teams.map((_, o) => value(s, o) ?? 0)));
  const x = point(snapshots.length, 42, right),
    y = pick ? d3.scaleLinear([1, 12], [14, bottom]) : d3.scaleLinear([0, max], [bottom, 14]).nice(4);
  const draw = d3
    .line()
    .defined((n) => n != null)
    .x((_, j) => x(j))
    .y(y);
  let svg = axis(y, 42, right, pick ? [1, 3, 6, 9, 12] : y.ticks(4), (n) =>
    pick ? n : Math.round(n * 100) + '%',
  );
  for (const j of new Set([0, Math.floor((snapshots.length - 1) / 2), snapshots.length - 1])) {
    svg += txt(x(j), h - 5, shortDate(snapshots[j].at).split(',')[0]);
  }
  for (const o of [...l.teams.keys()].filter((o) => o !== i).concat(i)) {
    const line = draw(snapshots.map((s) => value(s, o)));
    if (line)
      svg += `<path ${o === l.me && o !== i ? 'stroke-dasharray="5 3" class="self-series"' : ''} data-series="${o}" d="${line}" fill="none" stroke="var(--${o === i ? 'brand' : 'control'})" stroke-width="${o === i ? 2.4 : 1.1}"/>`;
  }
  const marks = [];
  series.forEach((v, j) => {
    if (v == null) return;
    const label = pick ? v.toFixed(3) : (v * 100).toFixed(1) + '%';
    const info = [shortDate(snapshots[j].at), name + ' ' + label];
    const mine = value(snapshots[j], l.me);
    if (i !== l.me)
      info.push('Yours ' + (mine == null ? '—' : pick ? mine.toFixed(3) : (mine * 100).toFixed(1) + '%'));
    marks.push({ x: x(j), y: y(v), info });
    svg += dot(x(j), y(v), 3, 'var(--brand)');
    if (snapshots[j] === totals.at(-1)) svg += txt(x(j) + 6, y(v) + 4, show(v), 'start', 'strong');
  });
  return (
    controls +
    frame(
      'movement',
      name,
      totals.length + ' runs',
      pick ? 'Earlier picks higher' : 'Probability',
      'By refresh date',
      w,
      h,
      svg,
      marks,
      'Dots mark ' +
        labelTeam(i) +
        (pick ? '’s original slot, even if traded.' : ' against the field.') +
        (i === l.me ? ' Select another team to compare.' : ' Your line is dashed.'),
    ) +
    readout
  );
}

function about(l) {
  const count = l.playoff_teams,
    byes = count ? 2 ** Math.ceil(Math.log2(count)) - count : 0;
  const more = 'https://github.com/colinpating/MaxPF';
  return (
    head(format[key], num(l.sims) + ' simulations') +
    hint(link('draft/odds', 'Rookie simulations') + ' · ' + fullLink('season', 'Original MaxPF report')) +
    hint(
      stamp(l.updated) +
        '. ' +
        status(l) +
        (data.recomputed ? ' Recalculated ' + shortDate(data.recomputed) + ' using that snapshot.' : '') +
        (data.built
          ? ' Roster and price files from ' + shortDate(data.rosters) + ' and ' + shortDate(data.built) + '.'
          : '') +
        (l.next?.tank?.ktc_asof
          ? ' The pick and sale report uses market quotes from ' +
            shortDate(l.next.tank.ktc_asof) +
            '. A price refresh does not rerun these odds.'
          : ''),
    ) +
    hint(
      esc(l.slots) +
        '. ' +
        count +
        ' playoff places. ' +
        (divisions(l) ? 'Division winners qualify and take the top seeds. ' : '') +
        (byes ? 'Top ' + byes + ' seeds get first-round byes. ' : '') +
        'Non-playoff teams draft from lowest MaxPF, regardless of consolation games. Playoff finish sets the other slots. Champion last. ' +
        rule(l),
    ) +
    hint(
      'Trades ' +
        (l.trade_deadline ? 'close after Week ' + l.trade_deadline : 'follow league settings') +
        '. First pays $3,700, second $1,250 and third $500. Weekly highs pay $40 in the regular season only. Odds alone cannot price a sale.',
    ) +
    fold(
      'Notes from the run',
      (l.notes || [])
        .filter((n) => !/^Draft order:/.test(n))
        .map((n) => hint(esc(n)))
        .join('') +
        (data.forecast
          ? hint(
              l.season +
                1 +
                ' assumes today’s rosters age a year. No trades. ' +
                esc(data.forecast.note || ''),
            )
          : unavailable()),
      true,
    ) +
    fold(
      'What counts in a week',
      hint(
        'Sleeper supplies the record, points for and banked MaxPF. MaxPF counts the best eligible lineup each week, including flex rules. Matchups count actual or projected starters. The weekly check rebuilds the best lineup from player scores.',
      ) +
        hint(
          'The model starts with up to three seasons of scoring, adjusted for age, games and league scoring. Rookies start from NFL draft position. Recent usage, targets, carries and throws temper touchdown luck. Sleeper’s next-game forecast adds role and depth-chart news for healthy players, including preseason QB roles.',
        ) +
        hint(
          'Simulations vary byes, injuries, returns, weekly scoring and league-wide scoring levels. Players who missed time but project for a real role are more likely to return. Completed games count as scored about four hours after kickoff. Set lineups stand. Players traded or dropped after kickoff stay on the old team for that week.',
        ),
    ) +
    fold(
      'Playoffs and paths',
      hint(
        'The same simulations supply odds and paths. Standings use wins plus half a win per tie, then points for. The simulator advances the first bracket entry on an exact playoff tie. This page does not infer actual matchups, winners or byes from odds.',
      ) +
        hint(
          'For teams between 0.5% and 99.5%, paths show up to three remaining games individually, then group longer schedules by win count. Paths under 0.5% are pooled. A rooting suggestion needs a gap of at least three percentage points and three standard errors with enough simulations on both sides.',
        ),
    ) +
    fold(
      'Next season and the draft',
      hint(
        'Veterans blend recent scoring, age and touchdown opportunities with a statistical forecast. Missing the year and playing fewer games are separate risks. Incoming rookies join the current pick owners. The draft order, rankings, schedule and byes vary. Rookie scoring starts from projected NFL draft position. A pick’s average slot is not a promise.',
      ) +
        hint(
          l.board_unit === 'payout37'
            ? 'Draft prices estimate lifetime prize dollars, discounted 8% a year after 2027. Current TE scoring is ' +
                (key === 'sf' ? '1.00' : '0.50') +
                ' per catch.'
            : 'Earlier draft boards can use five-year title estimates. Do not treat those as payout prices.',
        ),
    ) +
    fold(
      'How accurate was it?',
      hint(
        'In 2012–25 testing of earlier model versions, the middle 80% MaxPF range covered 76–82% of outcomes and 80% a year ahead. Next-year estimates were within about 1% on average outside 2018. Top-three pick error after Week 6 was 0.09 versus 0.19 for a blind guess (Brier score, lower is better).',
      ) +
        hint(
          'Die Nasty 2023–25 and Super Dynasty 2025 replays beat blind pick and playoff guesses. For frozen rosters, the average scoring gap was about 12 points per team before the season and 15 after Week 6. These are historical checks under earlier settings, not a retest of current TE scoring.',
        ) +
        hint(
          `<a href="${more}/blob/master/docs/how_it_works.md">Method</a> / <a href="${more}/tree/master/fit/replay">Replay</a> / <a href="${more}">Source</a> / <a href="https://mtpxtkzrfnuo2qqgz5jghw.streamlit.app/">Interactive model</a>`,
        ),
    )
  );
}

// Reuse the actual matrix cells for a narrow, exact readout on phones.
function readTeam(host, origin) {
  const selected = host.querySelector('.matrix tr[data-origin="' + origin + '"]');
  const header = host.querySelector('table.matrix thead tr');
  const cells = [...selected.querySelectorAll('[data-amount]')];
  const weeks = sub === 'weeks';
  host.querySelector('.s-exact').innerHTML = cells
    .map((b, j) => {
      const col = header.cells[j + 1];
      const label = weeks ? col.textContent.replace(/(Final|Live|Proj\.)$/, ' $1') : 'Slot ' + (j + 1);
      return (
        '<div>' + below(esc(label)) + '<b>' + (weeks ? b.textContent : pct(+b.dataset.amount)) + '</b></div>'
      );
    })
    .join('');
}
function saveView() {
  return {
    y: scrollY,
    read: $('#read-team')?.value,
    x: $('.s-scroll')?.scrollLeft || 0,
    folds: [...body.querySelectorAll('.s-fold')].map((d) => d.open),
    focus: focusRef(document.activeElement),
    field: document.activeElement?.matches('[data-jump]') ? document.activeElement.id : null,
  };
}
function mount() {
  const host = body.querySelector('.season');
  if (!host) return;
  const read = host.querySelector('#read-team');
  if (read) {
    const previous = history.state?.seasonScroll?.read;
    const pick = sub === 'order' && at()[1] === 'grid' ? at()[2] : null;
    if (previous != null) read.value = previous;
    else if (pick && data.snapshot.teams[pick]) read.value = pick;
    readTeam(host, read.value);
    read.onchange = () => readTeam(host, read.value);
    // One keyboard entry per team, then arrow keys across that row.
    for (const row of host.querySelectorAll('.matrix tbody tr')) {
      const cells = [...row.querySelectorAll('[data-reading]')];
      cells.slice(1).forEach((cell) => (cell.tabIndex = -1));
      row.addEventListener('keydown', (e) => {
        const i = cells.indexOf(e.target);
        if (i < 0) return;
        const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: cells.length - 1 }[e.key];
        if (to == null) return;
        e.preventDefault();
        cells[to]?.focus();
      });
    }
  }
  const inspect = (e) => {
    // Scrolling a focused cell under a stationary pointer can fire pointerover.
    if (e.type === 'pointermove' && ((!e.movementX && !e.movementY) || e.pointerType === 'touch')) return;
    const b = e.target.closest('[data-reading]');
    if (b) {
      const readout = host.querySelector('.s-read');
      if (readout.textContent !== b.dataset.reading) readout.textContent = b.dataset.reading;
      if (e.type === 'focusin') {
        b.closest('tr')
          .querySelectorAll('[data-reading]')
          .forEach((c) => (c.tabIndex = c === b ? 0 : -1));
        if (b.matches(':focus-visible')) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  };
  for (const event of ['focusin', 'pointermove', 'click']) host.addEventListener(event, inspect);
  function jump(control) {
    const pos = { ...saveView(), field: control.id };
    history.replaceState({ ...history.state, seasonScroll: pos }, '');
    history.pushState({ seasonScroll: pos }, '', '#league/' + control.value);
    navigate();
  }
  host.addEventListener('change', (e) => {
    if (e.target.matches('select[data-jump]')) jump(e.target);
  });
  host.addEventListener('click', (e) => {
    const button = e.target.closest('button[data-jump]');
    if (button) jump(button);
  });
  const id = location.hash.match(/\/team\/(me|\d+)(?:\/right\/(\d+-\d+-\d+))?$/);
  const pos = history.state?.seasonScroll;
  if (id) {
    const owner = id[1] === 'me' ? data.snapshot.me : Number(id[1]);
    const right = id[2] && data.paired && assets.find(p => p.p === 'PICK' && p.o === owner &&
      [p.season, p.rd, p.frm].join('-') === id[2]);
    if (right) return playerSheet(right);
    showTeam(owner);
    const back = history.state?.portfolio;
    if (back) {
      sheet.querySelectorAll('.asset-groups details').forEach((d, j) => (d.open = back.groups[j]));
      sheet.scrollTop = back.y;
    }
  } else if (pos) {
    host.querySelectorAll('.s-fold').forEach((d, j) => (d.open = !!pos.folds[j]));
    if ($('.s-scroll')) $('.s-scroll').scrollLeft = pos.x;
    if (pos.focus)
      [...host.querySelectorAll('button')]
        .find((b) => focusRef(b) === pos.focus)
        ?.focus({ preventScroll: true });
    if (pos.field) document.getElementById(pos.field)?.focus({ preventScroll: true });
    scrollTo(0, pos.y);
  }
}
// Keep the horizontal week/slot position even when the user leaves via the main nav.
document.addEventListener(
  'click',
  (e) => {
    if (page === 'league' && !sheet.open && e.target.closest('a') && !location.hash.includes('/team/'))
      history.replaceState({ ...history.state, seasonScroll: saveView() }, '');
  },
  true,
);
// Begin traversal during Escape. A delayed close handler could otherwise
// undo the next section click while the browser processes history.back().
sheet.addEventListener('cancel', (e) => {
  if (page === 'league' && history.state?.fromLeague) {
    e.preventDefault();
    history.back();
  }
});
sheet.addEventListener('close', () => {
  if (
    sheet.open ||
    page !== 'league' ||
    !location.hash.match(/\/team\/(me|\d+)(?:\/right\/\d+-\d+-\d+)?$/) ||
    body.ariaBusy === 'true'
  )
    return;
  if (history.state?.fromLeague) history.back();
  else {
    history.replaceState(null, '', location.hash.split('/team/')[0]);
    navigate();
  }
});

// A projected slot isn't an identity. Check this year's rights separately for
// each round and read the distribution for the original roster, even after a trade.
export async function pickOdds(host, model, p, back) {
  const k = model.league,
    l = { ...model };
  (await loadSeason(k, 'order')).attach(l, model.season);
  if (!host.isConnected || !sheet.open || model !== data) return;
  const later = p.season === model.season?.season + 2;
  const b = later ? l.forecast : l.snapshot?.now;
  const origin = model.teams[p.frm];
  const owned =
    l.paired &&
    (later || model.picks.includes(p.id)) &&
    model.teams.indexOf(origin) === model.teams.lastIndexOf(origin) &&
    b?.mine?.picks?.some((a) => a.from === origin && a.round === p.rd && a.own === (p.frm === model.me));
  const dist = b?.probs?.[p.frm],
    slot = Number(p.x.split('.')[1]);
  if (
    !owned ||
    !Array.isArray(dist) ||
    dist.length !== 12 ||
    !dist.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
    Math.abs(add(dist, (x) => x) - 1) > 0.0061 ||
    !Number.isInteger(slot) ||
    !(slot >= 1 && slot <= 12) ||
    (p.fixed && dist[slot - 1] !== 1)
  ) {
    host.innerHTML = hint('Slot odds unavailable until the pick records match.');
    return;
  }
  const grid = 'league/order/' + (later ? 'next' : 'now') + '/grid/' + p.frm;
  const label = (i) => p.rd + '.' + String(i + 1).padStart(2, '0');
  const high = Math.max(...dist);
  const modes = dist.flatMap((v, i) => (v === high ? [label(i)] : []));
  const most =
    modes.length === 1 && modes[0] !== p.x ? ' Most likely: ' + modes[0] + ' (' + pct(high) + ').' : '';
  host.innerHTML =
    (p.fixed
      ? hint('Confirmed at ' + p.x + '.')
      : `<details ${back?.expanded ? 'open' : ''}><summary>Slot odds: ${pct(dist[slot - 1])} at ${p.x}.${most}</summary>
      <div class="slot-grid">${dist.map((v, i) => `<div${shade(v)}><span>${label(i)}</span><b>${v ? pct(v) : '0%'}</b></div>`).join('')}</div>
    </details>`) +
    '<div class="section">' +
    (later ? '' : link('draft/odds/' + p.rd + '-' + p.frm, 'Who reaches ' + p.x + '?')) +
    link(grid, 'Full grid') +
    '</div>';
  host.onclick = (e) => {
    if (!e.target.closest('a')) return;
    if (e.target.closest('a').hash === location.hash) return;
    const owned = {
      key: k,
      run: model.run,
      identity: assetRef(p),
      y: scrollY,
      offset: sheet.scrollTop,
      expanded: host.querySelector('details')?.open,
    };
    history.replaceState({ ...history.state, owned }, '');
  };
  if (back) sheet.scrollTop = back.offset;
}
