import { ageSeries, scoutNames, scoutUnit, scoutNote, scoutIndex } from './age-series.mjs';
import { comparison, mountComparison, mountGradePlot } from './class-chart.mjs';
import { slotName } from './draft.mjs';
import {
  positions,
  years,
  catalog,
  prices,
  scoutingRanks,
  stackedRanks,
  stackYears,
  gradeBands,
  historicalRank,
  rankGaps,
  quantile,
  legacy,
  gaps,
  strength,
  mean,
  payoutDepth,
  present,
} from './class-data.mjs';
import { columns, lines, ageTrace, fmt, amount } from './draft-charts.mjs';

const modes = [
  ['depth', 'Depth'],
  ['consensus', 'Consensus'],
  ['position', 'Position table'],
  ['profiles', 'Age charts'],
  ['history', 'Class strength'],
  ['explorer', 'All prospects'],
];
const units = [
  ['value', 'Dollars'],
  ['par', 'Trade PAR'],
];
const yearsAll = [2029, 2028, ...years],
  base = '../nfl-prospect-model/';
const pairs = (items) => items.map((v) => [v, v]);
const fold = (name, body) => '<details><summary>' + name + '</summary>' + body + '</details>';
const tools = (inner) => '<div class="roomTools">' + inner + '</div>';
const control = (field, value, name, active) =>
  `<button data-field="${field}" data-val="${value}" aria-pressed="${active}">${esc(name)}</button>`;
const choose = (id, opts, v) => tools(opts.map(([key, name]) => control(id, key, name, key === v)).join(''));
const launch = (r, text) => (r ? action(text || esc(r.n), 'record:' + r.id, 'text') : '—');
const delta = (x) => (present(x) ? sign(x) : '—');
const cut = (p, k) => (p === 'TE' || (p === 'QB' && k === '1qb') ? 12 : 24);
const result = (y) => (y <= 2021 ? 'Produced' : y < 2027 ? 'So far' : 'No NFL games');
const labels = {
  rank: 'Model',
  posRank: 'Pos.',
  n: 'Player',
  p: 'Position',
  year: 'Class',
  slot: 'NFL pick',
  school: 'School',
  par: 'Trade PAR',
  value: 'Payout $',
  mock: 'Consensus',
  age: 'Age',
  score: 'College score',
  seasons: 'College years',
  projected: 'Grade (pts)',
  gain: 'Added',
  hit: 'Starter',
  hit12: 'Top 12',
  actual: 'Grade outcome (pts)',
  ppg: 'Half-PPR PPG',
  games: 'NFL games',
  finish: 'Best season',
  estimated: 'Estimated birth date',
  assumed: 'Assumed NFL slot',
  round: 'NFL round',
  partial: 'Partial NFL window',
  capped: 'Capped production grade',
  typical: 'Typical pts',
  returned: 'Past grade (pts)',
};
function cell(r, k) {
  const x = r[k];
  if (x == null) return '—';
  switch (k) {
    case 'rank':
    case 'mock':
      return slotName(x);
    case 'posRank':
      return r.p + x;
    case 'slot':
      return (r.year >= 2027 ? '~' : 'R' + r.round + ' / ') + x;
    case 'finish':
      return esc(x) + (r.year > 2021 ? ' so far' : '');
    case 'actual':
      return fmt(x, 2) + (r.year > 2021 ? ' so far' : '');
    case 'gain':
      return delta(x) + (r.base >= 1 ? ' (' + fmt(r.projected / r.base, 1) + '×)' : '');
    case 'age':
      return fmt(x, 2) + (r.estimated ? '*' : '');
    case 'hit':
    case 'hit12':
      return fmt(100 * x, 1) + '%';
    case 'projected':
      return fmt(x) + (r.capped ? '†' : '');

    case 'value':
    case 'par':
      return amount(x, k);
    case 'score':
    case 'ppg':
    case 'typical':
    case 'returned':
      return fmt(x, 2);
    default:
      return esc(x);
  }
}
function sortRows(list, k, dir) {
  if (!k) return list;
  return list.slice().sort((a, b) => {
    const tier = ['None', 'Full season only', 'Top 24', 'Top 12', 'Top 6'];
    const sortKey = (r) => (k === 'finish' && r.finish ? tier.indexOf(r.finish) : r[k]);
    const x = sortKey(a),
      y = sortKey(b);
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return dir * (typeof x === 'string' ? x.localeCompare(y) : x - y);
  });
}
function guide(k) {
  return (
    hint(
      (k === 'sf' ? 'Superflex with 1 point per TE catch.' : 'One QB with half PPR.') +
        ' * Estimated birthday. ~ Assumed NFL pick. † Projection capped at the edge of the training sample.',
    ) +
    fold(
      'How to read the numbers',
      hint('Current replacement per game for QB, RB, WR and TE is ' +
        (k === 'sf' ? '15.31, 8.44, 9.08 and 8.22. The grade table uses half PPR even for tight ends.' :
          '17.64, 9.11, 9.87 and 7.54.')) +
      hint(
        'Draft dollars estimate lifetime winnings at entry. Trade PAR counts projected fantasy points above the league bar over five seasons, floored at zero each season. It includes a 10% raise for rookies and a cut of up to 30% for backs taken around round 4. Early receivers move by up to 30% for whether their last college season was their best, and a sudden jump at an older age is cut by up to 40%. Tight end forecasts count the average of their best and last college seasons, where other positions average every season. Quarterback prices leave out college passing and back prices leave out draft age. Draft dollars and Trade PAR discount later seasons by 8% per year. A blank means no estimate.',
      ) +
        hint(
          'Select Excluding draft capital on the Board for player grades, or Classes → Class strength for a historical comparison.',
        ) +
        hint(
          'Grade, typical and return use the prospect model’s five-year fantasy points above its own bar. They explain the grade only. Typical is the median at that rank in other drafts since 2008. Past return averages actual five-year results at that rank and its two neighbors in held-out classes through 2021.',
        ) +
        hint(
          'Added measures the change from including college production over draft pick and age. For tight ends this grade uses the pick alone. Their prices count college production too. Starter means at least one top-24 season by points per game in five years, top 12 for tight ends and one-QB passers.',
        ) +
        hint(
          'NFL results cover five seasons through the 2021 class. Later classes have only results so far. Projected NFL picks can move. Missing results are unknown, not zero.',
        ),
    )
  );
}
function grid(list, fields, s, group = false) {
  const sorted = sortRows(list, s.sort, s.dir),
    visible = sorted.slice(0, s.limit);
  if (!visible.length) return hint('No players match. Try another class or filter.');
  const compact = matchMedia('(max-width: 720px)').matches && !s.wide;
  const suggested = fields.includes('rank')
    ? ['rank', 'mock', 'value']
    : fields.includes('value')
      ? ['slot', 'value', 'par']
      : ['age', 'score'];
  const summary = fields.includes(s.sort) && !suggested.includes(s.sort) ? [suggested[0], s.sort] : suggested;
  const columns = compact ? summary : fields;
  const short = {
    mock: list[0]?.year === 2027 ? 'Mock' : 'Rank',
    rank: 'Pick',
    projected: 'Grade pts',
    slot: 'NFL',
    value: 'Price',
    score: 'Score',
    finish: 'Finish',
    returned: 'Return',
    typical: 'Typical pts',
    posRank: 'Pos.',
    seasons: 'Years',
    hit12: 'Top 12',
  };
  const headings = ['n', ...columns].map((k) =>
    sortHeader(
      compact ? short[k] || labels[k] : labels[k],
      s.sort === k && s.dir,
      `data-sort="${k}" title="${labels[k]}"`,
    ),
  );
  if (compact) headings.push('Stats');
  const cells = visible.map((r, i) => {
    const round =
      group && !s.sort && i % 12 === 0
        ? `<tr><th class="roundRow" colspan="${headings.length}">Round ${i / 12 + 1}</th></tr>`
        : '';
    const name = launch(r) + '<small>' + r.p + ' / ' + r.year + '</small>';
    const cells = [name, ...columns.map((k) => cell(r, k))];
    const expanded = s.expanded === r.id;
    if (compact)
      cells.push(
        `<button aria-label="${expanded ? 'Hide' : 'View'} details for ${esc(r.n)}" aria-expanded="${expanded}" data-expand="${r.id}">${expanded ? 'Hide' : 'View'}</button>`,
      );
    const details =
      compact && expanded
        ? `<tr><td class="allStats" colspan="${headings.length}"><dl>${fields.map((k) => `<dt>${labels[k]}</dt><dd>${cell(r, k)}</dd>`).join('')}</dl></td></tr>`
        : '';
    return round + row(cells) + details;
  });
  const menu = tools(
    (s.sort ? '<button id="default-order">Default order</button>' : '') +
      control('wide', 1 - s.wide, s.wide ? 'Fit phone' : 'All columns', !!s.wide),
  );
  return (
    '<div class="grid-options">' +
    menu +
    '</div>' +
    '<div class="gridRoll ' +
    (compact ? 'compact' : '') +
    '" role="region" tabindex="0" aria-label="Sortable player table">' +
    table(headings, cells) +
    '</div>' +
    (sorted.length > 50 ? tools(actionLimit(s.limit, sorted.length)) : '')
  );
}
function sortColumn(s, k) {
  s.dir =
    s.sort === k
      ? -s.dir
      : ['age', 'year', 'n', 'school', 'rank', 'slot', 'mock', 'posRank', 'withPick', 'priceRank'].includes(k)
        ? 1
        : -1;
  s.sort = k;
  s.expanded = '';
}
function actionLimit(limit, total) {
  return (
    (total > limit + 50 ? control('limit', limit + 50, 'Show 50 more', false) : '') +
    control('limit', limit < total ? total : 50, limit < total ? 'Show all ' + total : 'First 50', false)
  );
}
function yearMenu(s, options = yearsAll) {
  return select(
    'year',
    'Draft class',
    options.map((y) => [y, y + (y >= 2028 ? ' college' : y === 2027 ? ' projected' : '')]),
    s.year,
  );
}
const positionsFor = (y) => (y > 2027 ? ['WR', 'RB'] : positions);
function scoutingBoard(db, s, all) {
  const players = scoutingRanks(all);
  if (!players.length) return hint('This group has no scouting grades.');
  const count = Math.min(12, players.length);
  const top = players.slice(0, count);
  const rows = s.full ? players : top.slice();
  const selected = players.find(r => r.id === s.focusPlayer);
  const pinned = selected && !rows.includes(selected);
  if (pinned) rows.push(selected);
  const group = s.p === 'All' ? 'prospects' : s.p + 's';
  // Keep a linked player visible even when he has no line in the top 12.
  const byAge = s.p !== 'All' && s.scoutView !== 'rank' &&
    (!selected || (top.includes(selected) && selected.seasons > 0));
  const switches = s.p === 'All' ? '' : '<div class="scoutSwitch">' +
    control('scoutView', 'age', 'By age', byAge) + control('scoutView', 'rank', 'By rank', !byAge) + '</div>';
  const title = head('Top ' + count + ' ' + group, switches);
  const start = '<section class="scoutBoard" aria-label="Grades excluding draft capital">' + title;
  if (byAge) return start + '<div class="scoutAge" aria-busy="true">' + hint('Loading college seasons…') + '</div></section>';
  const data = {
    players: top.map(({ id, n, p, rank, college }) => ({ id, n, p, rank, college })),
    ref: gradeBands(db, s.year, s.p, top),
  };
  const chart = `<div class="gradeFigure" style="--ink:${s.p === 'All' ? 'var(--brand)' : colors(s.p)}">
    <div class="gradeKey"><span>Grade points</span><span class="currentGrade">${s.year}</span><span>Median</span><span>Top 10%</span></div>
    <div class="gradePlot trackCanvas" role="slider" tabindex="0" aria-label="Scouting grade by rank"
      aria-valuemin="1" aria-valuemax="${count}" aria-valuenow="1" data-chart="${esc(JSON.stringify(data))}"></div>
    <div class="trackNote" aria-live="polite"></div></div>`;
  const line = (r) => {
    const typical = historicalRank(db, r)?.median;
    const comparison = present(typical) ? 'Typical ' + r.p + typical : '';
    const rank = r.withPick == null ? '—' : (s.p === 'All' ? '#' : r.p) + r.withPick;
    return `<button class="scoutRow${r === selected ? ' pickedRow' : ''}${pinned && r === selected ? ' pinned' : ''}"
      data-do="college:${r.id}"
      aria-description="${r.p}, rank ${r.rank} excluding draft capital, ${fmt(r.college, 2)} grade points, with pick ${rank}. Open College">
      <span>${r.rank}</span>
      <span class="scoutName">${s.p === 'All' ? pos(r.p) : ''}${esc(r.n)}
        ${r.seasons ? '' : '<small>No qualifying seasons</small>'}
        <small class="typical">${comparison}</small>
      </span>
      <strong>${fmt(r.college, 2)}</strong>
      <span>${rank}</span>
    </button>`;
  };
  return (
    start + chart +
    '<div class="scoutRow scoutLabels"><span>#</span><span>Player</span><span>Grade</span><span>With pick</span></div>' +
    rows.map(line).join('') +
    (players.length > count ? tools(control('full', 1 - s.full, s.full ? 'Top 12' : 'Show all ' + players.length, !!s.full)) : '') +
    hint('Tap or drag across the line to inspect a rank. Five-year grade points exclude each player’s own NFL pick. Typical is the median position rank this grade would earn in other drafts from 2008–26. The shaded middle half, median and top 10% line compare grades at each rank in those drafts. With pick shows the rank when the model includes the pick' +
      (s.year === 2027 ? ' projected for 2027.' : '.') +
      (s.p === 'QB' ? '' : ' The RB, WR and TE grades include credit for teammates.') +
      (all.length === players.length ? '' : ' Missing grades for ' + (all.length - players.length) + ' players.')) +
    '</section>'
  );
}

function disagreementBoard(db, s) {
  const rows = rankGaps(db, s.year, s.p);
  if (!rows.length) return hint('No scouting grades available.');
  const count = rows.filter(r => present(r.mock)).length;
  const columns = [
    ['n', 'Player', 'Player name'],
    ['rank', 'Scout', 'Rank excluding draft capital'],
    ['withPick', 'Pick', 'Grade rank with draft capital'],
    ['priceRank', '$', 'Draft dollar rank'],
    ...(count ? [['mock', 'Cons.', 'Rookie consensus rank']] : []),
    ['spread', 'Gap', 'Difference between best and worst available rank'],
  ];
  const key = s.sort || 'spread', dir = s.sort ? s.dir : -1;
  const headings = columns.map(([k, label, meaning]) =>
    sortHeader(label, key === k && dir, `data-sort="${k}" aria-description="${meaning}" title="${meaning}"`));
  const list = sortRows(rows, key, dir);
  const cells = list.map(r => row([
    action((s.p === 'All' ? pos(r.p) : '') + esc(r.n), 'college:' + r.id, 'text'),
    ...columns.slice(1).map(([k]) => r[k] ?? '—'),
  ]));
  return '<section class="scoutBoard">' + head('Rank gaps', s.year + ' · ' + rows.length + ' players') +
    hint('Compare position ranks without draft capital (Scout), with the ' +
      (s.year === 2027 ? 'projected ' : '') + 'NFL pick (Pick) and by draft price ($). Gap spans the best and worst available ranks. ' +
      (count ? 'Rookie consensus (Cons.) covers ' + count + ' of ' + rows.length + ' graded players. A dash means unranked.' :
        'No matched rookie consensus for this group.')) +
    table(headings, cells, 'rankGaps') + '</section>';
}

function stackedBoard(db, s) {
  const players = stackedRanks(db, s.year, s.p, s.stackMetric);
  if (!players.length) return hint('No scouting grades for these classes.');
  const latest = players.filter(r => r.year === s.year);
  const only = !!s.stackOnly;
  const leader = latest[0];
  const note = leader ? '<b>' + esc(leader.n) + '</b> ' +
    (latest[1]?.rank === leader.rank ? 'shares the lead' : 'leads') + ' in ' + s.year +
    ' at <b>#' + leader.rank + ' of ' + players.length + '</b> overall.' : 'No grades for ' + s.year + '.';
  const basis = s.stackMetric === 'college'
    ? 'Grades exclude each player’s own NFL pick.' + (s.p === 'QB' ? '' : ' Teammate picks count.')
    : (s.p === 'TE' ? 'TE grades use the NFL pick alone.' : 'Grades include NFL draft position.');
  const line = r => {
    const grade = fmt(r.grade, 3);
    const width = players[0].grade > 0 ? 100 * Math.max(0, r.grade) / players[0].grade : 0;
    const slot = r.slot == null ? '' : (r.year === 2027 ? 'Proj. #' : 'NFL #') + r.slot;
    const info = [r.school, slot, !r.seasons && 'No qualifying seasons'].filter(Boolean).map(esc).join(' · ');
    return `<button class="scoutRow stackRow${r.year === s.year && !only ? ' pickedRow' : ''}"
      data-do="college:${r.id}" aria-description="Rank ${r.rank} across all five classes. ${grade} grade points. Open College">
      <span>${r.rank}</span>
      <span class="scoutName">${esc(r.n)}<small class="typical">${info}</small></span>
      <span>${r.year}<small>${s.p}${r.classRank}</small></span>
      <strong>${grade}<i aria-hidden="true" style="width:${width}%"></i></strong>
    </button>`;
  };
  return '<section class="scoutBoard" aria-label="Five-class rankings">' +
    head('Stacked ' + s.p + 's', select('stackMetric', 'Scouting grade basis',
      [['full', 'With NFL pick'], ['college', 'Without NFL pick']], s.stackMetric)) +
    hint(basis + (s.year === 2027 ? ' Projected picks for 2027, actual picks for earlier drafts.' : '')) +
    '<div class="stackFocus"><span aria-live="polite">' + note + '</span>' +
      control('stackOnly', only ? 0 : 1, s.year + ' only', only) + '</div>' +
    '<div class="scoutRow stackRow scoutLabels"><span>#</span><span>Player</span><span>Class</span><span>Grade</span></div>' +
    (only ? latest : players).map(line).join('') + '</section>';
}

const boardPaths = ['', '', 'scout', 'gaps', 'stack'];
function boardHash(s) {
  const page = boardPaths[s.detail];
  const suffix = page === 'scout' && s.p !== 'All' ? '/' + (s.scoutView || 'age')
    : page === 'stack' ? (s.stackMetric === 'college' ? '/college' : '') + (s.stackOnly ? '/only' : '') : '';
  return '#draft/rookies/' + page + '/' + s.p + '/' + s.year + suffix;
}
function board(db, s, k, model, blends) {
  const y = s.year,
    all = db.pool(y, s.p),
    ordered = prices(all);
  const style = choose(
    'detail',
    [
      [0, 'Prices'],
      [2, 'Excluding draft capital'],
      [4, 'Stacked ranks'],
      [3, 'Rank gaps'],
      [1, 'Detailed'],
    ],
    s.detail,
  );
  const stack = s.detail === 4 && y <= 2027;
  const controls =
    tools(
      (stack ? select('year', 'Five draft classes', stackYears.map(end => [end, (end - 4) + '–' + end]), y) : yearMenu(s)) +
        link(
          y > 2027 ? 'draft/classes/profiles' : 'draft/classes',
          y > 2027 ? 'Age charts' : 'Compare classes',
        ),
    ) +
    '<div class="filters">' +
    (stack ? positions : ['All', ...positionsFor(y)]).map((p) => pill('rook:' + p, p, p === s.p)).join('') +
    '</div>';
  if (stack) return controls + style + stackedBoard(db, s);
  if (s.detail === 3 && y <= 2027) return controls + style + disagreementBoard(db, s);
  if (s.detail === 2 && y <= 2027) return controls + style + scoutingBoard(db, s, all);
  if (!ordered.length)
    return (
      controls +
      head(y + ' watch list') +
      hint('College profiles only. No payout prices yet.') +
      grid(sortRows(all, 'slot', 1), ['slot', 'school', 'age', 'score', 'seasons'], s) +
      guide(k)
    );
  const prefix = controls + style;
  if (s.detail) {
    const market = new Map(db.consensus(y).map((r) => [r.n, r.rank]));
    const list = legacy(db, y)
      .rows.filter((r) => s.p === 'All' || s.p === r.p)
      .map((r) => ({ ...r, mock: market.get(r.n) }));
    return (
      prefix +
      head('Model picks', link('draft/classes/consensus', 'Consensus')) +
      hint(
        (market.size
          ? 'Model pick vs ' + (y === 2027 ? 'mock draft' : 'rankings') + ' in 12-team rounds. '
          : 'No archived consensus. ') +
          'Ties use the higher production grade. ' +
          (y < 2027
            ? y <= 2021
              ? 'Five years of results.'
              : 'Partial NFL results.'
            : 'NFL picks are estimates.'),
      ) +
      grid(
        list,
        [
          'rank',
          'mock',
          'value',
          'par',
          'posRank',
          'projected',
          ...(y < 2027 ? ['actual'] : []),
          'typical',
          'returned',
          'hit',
          'slot',
          'school',
          'age',
        ],
        s,
        s.p === 'All',
      ) +
      guide(k)
    );
  }
  const unit = s.unit;
  const round = Math.min(s.round, Math.ceil(ordered.length / 12) - 1);
  const start = round * 12,
    idx = Math.min(ordered.length - 1, start + s.spot);
  const peers = years.filter((t) => t < 2027 && t !== y).map((t) => prices(db.pool(t, s.p)));
  const points = Array.from({ length: 12 }, (_, i) => ({
    name: start + i + 1,
    v: ordered[start + i]?.[unit],
    ref: quantile(peers.map((a) => a[start + i]?.[unit])),
  }));
  const player = ordered[idx],
    slice = s.full ? ordered : ordered.slice(start, start + 12);
  const rank = (i) => (s.p === 'All' ? slotName(i + 1) : s.p + (i + 1));
  const buttons = Array.from({ length: Math.ceil(ordered.length / 12) }, (_, i) => [
    i,
    s.p === 'All' ? 'R' + (i + 1) : i * 12 + 1 + '–' + Math.min(ordered.length, (i + 1) * 12),
  ]);
  const ranked = new Map(y === 2027 ? db.consensus(y).map((c) => [c.n, c.rank]) : []);
  function identity(r) {
    const current = blends[r.id.slice(1)];
    const ix = y === 2027 ? model.rook.findIndex((p) => p.n === r.n && p.p === r.p) : -1;
    return action(
      '<span>' +
        pos(r.p) +
        esc(r.n) +
        '<small>' +
        esc(r.school || '') +
        ' / ' +
        cell(r, 'age') +
        (ranked.has(r.n) ? ' / ranked ' + ranked.get(r.n) : '') +
        '</small>' +
        (current != null ? '<small>NFL blend ' + price(37 * current) + '</small>' : '') +
        '</span>',
      ix >= 0 ? 'rookie:' + ix : 'record:' + r.id,
      'identity',
    );
  }
  return (
    prefix +
    '<div class="draftSplit"><section>' +
    head('Value by rank', ordered.length + ' players') +
    choose('unit', units, unit) +
    columns('spot', points, idx - start, 'Value by rank', unit) +
    tools(
      '<b>' + rank(idx) + '</b>' + launch(player) + '<strong>' + amount(player[unit], unit) + '</strong>',
    ) +
    hint(
      'Mark on each bar shows the median since 2008. At this rank ' +
        amount(points[idx - start].ref, unit) +
        '. Order stays by payout value.',
    ) +
    choose('round', buttons, round) +
    fold('Full curve and dollar tiers', prospectPlots(ordered, s.p)) +
    '</section><section>' +
    head(
      y + ' draft',
      control('full', 1 - s.full, s.full ? 'Back to ' + rank(idx) : 'All ' + ordered.length, !!s.full),
    ) +
    table(
      ['#', 'Player', 'Trade PAR', 'Draft $'],
      slice.map((r, i) => {
        const n = (s.full ? 0 : start) + i;
        return `<tr ${n === idx ? 'class="pickedRow"' : ''}><th scope="row">${n + 1}</th><td>${identity(r)}</td><td>${fmt(r.par)}</td><td>${price(r.value)}</td></tr>`;
      }),
      'rank draftRank',
    ) +
    hint(
      (y < 2027
        ? 'NFL blends where available, as of ' + shortDate(model.built) + '. '
        : 'Past the 24th-ranked rookie, 2027 prices lean partway toward what that ranking has returned. Past classes don’t. ') +
        'Lifetime draft dollars, discounted 8% annually. * Estimated birthday. Ties favor the earlier NFL pick. ' +
        (all.length > ordered.length
          ? all.length - ordered.length + ' missing prices. See the position table. '
          : '') +
        link('draft/classes/position', 'Position table'),
    ) +
    '</section></div>'
  );
}

function depth(db, s, k) {
  const y = s.year,
    u = s.unit;
  const stat = legacy(db, y),
    d = stat.depth(s.group),
    a = d.selected;
  const typical = d.average('mean'),
    samples = db.consensus(y);
  const mix = stat.depth(0);
  const bars = d.series.map((t) => ({ name: t.y, v: t.mean, ref: typical }));
  const h = d.series.find((t) => t.y === s.trace) || a;
  const depthLabel = (x) =>
    x >= 1.5 ? 'Very deep' : x >= 1.15 ? 'Deep' : x > 0.87 ? 'Typical' : x > 0.67 ? 'Thin' : 'Very thin';
  const compareGroups = payoutDepth(db, y, u);
  const amountMax = Math.max(1, ...compareGroups.flatMap((r) => [r.amount, r.median]));
  const counts = (p) => (samples.length >= 36 ? samples.slice(0, 36).filter((m) => m.p === p).length : '—');
  return (
    head('Draft prices', y) +
    choose('unit', units, u) +
    table(
      ['Group', 'Mean', 'Median', 'Drafts'],
      compareGroups.map((t) =>
        row([
          t.name +
            `<span class="meter" aria-hidden="true"><i style="width:${(Math.max(0, t.amount) / amountMax) * 100}%"></i><b style="left:${(t.median / amountMax) * 100}%"></b></span>`,
          amount(t.amount, u),
          amount(t.median, u),
          t.n,
        ]),
      ),
      'compareBars',
    ) +
    hint(
      'Top six at each position and 12 picks per round, in payout order. The mark is the median of other complete groups since 2008.',
    ) +
    head('Prospect grade checks') +
    hint('These five-year fantasy points above the prospect bar explain the grade. They exclude prize money.') +
    choose(
      'group',
      [
        [0, 'Top 36'],
        [1, 'Round 1'],
        [2, 'Round 2'],
        [3, 'Round 3'],
      ],
      s.group,
    ) +
    hint(
      y +
        ' ranks ' +
        (a.rank || '—') +
        ' of ' +
        d.ranked.length +
        ' for projected production. Tap a year to see its leaders.',
    ) +
    columns('trace', bars, d.series.indexOf(h), 'Production by draft year', 'projected') +
    tools('<b>' + h.y + '</b> ' + fmt(h.mean) + ' vs median ' + fmt(typical) + ' / Rank ' + (h.rank || '—')) +
    hint(h.leaders.map((r) => launch(r)).join(', ')) +
    fold(
      'Numbers by draft',
      table(
        ['Year', 'Rank', 'Projected', 'Actual'],
        d.ranked.map((t) => row([t.y, t.rank, fmt(t.mean), fmt(t.actual)])),
      ) +
        hint(
          'In ' +
            d.tests +
            ' complete classes, the rank correlation of projected vs actual group averages was ' +
            fmt(d.r, 2) +
            '. This check uses forecasts made with that class held out. The chart uses one common fit for other years, so the ranks can differ.',
        ),
    ) +
    fold(
      'Top 36 by position',
      table(
        ['Pos', 'Model', 'Typical', y === 2027 ? 'Mocks' : 'Rankings'],
        positions.map((p) =>
          row([
            pos(p),
            mix.selected.composition[p].count,
            fmt(quantile(mix.prior.map((t) => t.composition[p].count)), 1),
            counts(p),
          ]),
        ),
      ),
    ) +
    fold(
      'What college production adds',
      hint(
        'Draft picks and ages alone rank this group ' +
          (a.before || '—') +
          ' of ' +
          d.ranked.length +
          '. For the same players in the final group, the average moves from ' +
          fmt(a.base) +
          ' to ' +
          fmt(a.mean) +
          ' (' +
          delta(a.gain) +
          ').',
      ) +
        table(
          ['Pos', 'Pick + age', 'Full', 'Added each'],
          positions.map((p) => {
            const r = a.composition[p];
            return row([pos(p), r.base, r.count, delta(r.gain)]);
          }),
        ) +
        hint(
          'Counts come from reordering with and without production. Added points average over the final group. The tight end grade uses draft capital alone.',
        ),
    ) +
    fold(
      'At a glance by position',
      table(
        ['Pos', 'Count', 'Leader', 'Top six'],
        positions.map((p) => {
          const t = stat.places[p],
            ratio = t.mean6 / t.median6;
          return row([
            pos(p),
            t.today.length,
            launch(t.today[0]),
            t.mean6 == null ? 'Too few' : fmt(100 * ratio, 0) + '%<small>' + depthLabel(ratio) + '</small>',
          ]);
        }),
        'glance',
      ) + hint('100% means the top six match the average of the six typical ranks.'),
    ) +
    head('Pick by pick') +
    lines(
      'pickIndex',
      stat.rows.slice(0, 36).map((r) => ({ ...r, name: slotName(r.rank), label: r.rank })),
      [
        ['projected', 'Forecast'],
        ['typical', 'Typical'],
        ['returned', 'Return'],
      ],
      s.pickIndex,
      'Picks 1–36 in payout order, grade points',
      (r) => launch(r),
      true,
    ) +
    fold(
      'Compare positions',
      positions
        .map((p) => {
          const t = stat.places[p];
          return (
            head(p) +
            lines(
              'place' + p,
              t.ref.map((r, i) => ({
                ...r,
                label: i + 1,
                name: p + (i + 1),
                projected: t.today[i]?.projected,
              })),
              [
                ['projected', 'Forecast'],
                ['typical', 'Typical'],
                ['returned', 'Return'],
              ],
              s['place' + p] || 0,
              'Position rank, grade points',
              (r) => launch(t.today[r.label - 1]),
            )
          );
        })
        .join(''),
    ) +
    guide(k)
  );
}
function consensus(db, s, model) {
  const y = s.year,
    group = db.consensus(y);
  if (!group.length)
    return (
      head('No comparison for ' + y) +
      hint(
        'Choose 2027 for mock drafts or 2021–25 for archived rookie rankings. The model board is still available.',
      )
    );
  const { rows } = legacy(db, y),
    ranks = new Map(rows.map((r) => [r.n, r]));
  const diff = gaps(rows, group),
    src = y === 2027 ? 'Mocks' : 'Ranks';
  function offsets(list) {
    return list.length
      ? table(
          ['Player', 'Model', 'Picks 1–48', src],
          list.map(({ player: r, mock: m }) => {
            const a = Math.min(100, (100 * (r.rank - 1)) / 47),
              b = Math.min(100, (100 * ((m?.rank || 49) - 1)) / 47);
            const mark = `<span class="interval" aria-hidden="true"><i style="left:${Math.min(a, b)}%;width:${Math.abs(b - a)}%"></i><b style="left:${a}%"></b>${m ? `<em style="left:${b}%"></em>` : ''}</span>`;
            return row([launch(r), slotName(r.rank), mark, m ? slotName(m.rank) : '—']);
          }),
        )
      : hint('No gaps of six picks or more.');
  }
  return (
    head('First round', diff.shared + ' of 12 in common') +
    hint(
      y === 2027
        ? db.mocks[y].count +
            ' public rookie mocks through ' +
            shortDate(model.consensus) +
            '. This is a draft order, not the odds a player lasts to your pick.'
        : 'Late August rookie rankings from FantasyPros, archived by DynastyProcess. These are rankings, not actual picks.',
    ) +
    hint(
      'First two rounds on either list, at least six spots apart. Filled dot is our pick. Ring is consensus. Later picks sit at the right edge. A dash means unranked.',
    ) +
    '<div class="draftSplit"><section>' +
    head('Earlier in our model') +
    offsets(diff.up) +
    '</section><section>' +
    head('Earlier in consensus') +
    offsets(diff.down) +
    '</section></div>' +
    fold(
      'Missing from this board',
      hint(
        group
          .filter((m) => !ranks.has(m.n))
          .map(
            (m) =>
              slotName(m.rank) + ' ' + (m.player ? launch(m.player) : esc(m.n)) + (m.later ? ' (2028)' : ''),
          )
          .join(', ') || 'Every ranked player is on this board.',
      ),
    ) +
    fold(
      'All ' + group.length + ' consensus ranks',
      table(
        [src, 'Player', 'Model', 'Price'],
        group.map((m) => {
          const r = ranks.get(m.n);
          return row([
            slotName(m.rank),
            pos(m.p) + (m.player ? launch(m.player) : esc(m.n)),
            r ? slotName(r.rank) : m.later ? '2028' : '—',
            price(r?.value),
          ]);
        }),
      ),
    ) +
    hint(link('draft/rookies/detail', 'See every model pick on the detailed board'))
  );
}
function projection(db, s, k) {
  const p = s.pos,
    y = s.year,
    pool = db.pool(y, p),
    [n, r, c] = db.accuracy(p);
  const first = prices(pool)[0],
    legacyLead = sortRows(pool, 'projected', -1)[0],
    fields = ['slot', 'age', 'school', 'score', 'seasons'];
  const target = cut(p, k);
  return (
    head(p + ' class', pool.length + ' players') +
    (first
      ? hint(
          'Highest draft price ' +
            launch(first) +
            ' at ' +
            price(first.value) +
            '. ' +
            (y === 2027
              ? 'Assumed NFL picks.'
              : 'Actual draft order. ' + (y <= 2021 ? 'Five NFL seasons.' : 'NFL results so far.')),
        )
      : hint('Only college results are available for this group.')) +
    fold(
      'About this position',
      (legacyLead?.projected != null
        ? hint(
            'Top production grade ' +
              launch(legacyLead) +
              ' at ' +
              fmt(legacyLead.projected) +
              ' points.',
          )
        : '') +
        hint(
          'Starter means a top-' +
            target +
            ' season. ' +
            (p === 'TE'
              ? 'The NFL pick sets the production grade.'
              : 'Added is the effect of college production on the pick and age forecast.'),
        ) +
        hint(
          '2008–21, ' +
            n +
            ' players. Held-out rank correlation ' +
            fmt(r, 3) +
            (c != null ? ' vs ' + fmt(c, 3) + ' for pick and age' : ' for draft pick') +
            '. Closer to 1 means the order tracked actual NFL results more closely.',
        ),
    ) +
    grid(
      sortRows(pool, 'slot', 1),
      y > 2027
        ? fields.slice(1)
        : [
            'value',
            'par',
            'projected',
            'hit',
            ...fields,
            ...(p === 'TE' ? [] : ['gain']),
            ...(['WR', 'RB'].includes(p) ? ['hit12'] : []),
            'actual',
            'finish',
          ],
      s,
    ) +
    guide(k)
  );
}
const finishes = [
  ['', 'All NFL results'],
  ['12', 'Top 12'],
  ['24', 'Top 24 including top 12'],
  ['only24', '13th to 24th'],
  ['Full season only', 'Full season only'],
  ['None', 'No qualifying finish'],
  ['missing', 'No NFL result recorded'],
];
function filtered(db, s) {
  return db.all
    .filter(
      (r) =>
        (!s.find || (r.n + ' ' + r.school).toLowerCase().includes(s.find.trim().toLowerCase())) &&
        s.pos === r.p &&
        (!s.cohort || r.year === +s.cohort) &&
        (!s.rounds || (r.round && s.rounds.includes(String(r.round)))) &&
        (!s.finish ||
          (s.finish === 'missing'
            ? r.finish == null
            : s.finish === 'only24'
              ? r.finish === 'Top 24'
              : ['12', '24'].includes(s.finish)
                ? r.finish?.startsWith('Top ') && +r.finish.slice(4) <= +s.finish
                : r.finish === s.finish)),
    )
    .sort((a, b) => b.year - a.year || a.slot - b.slot);
}
const explorerFields = [
  'year',
  'slot',
  'age',
  'school',
  'par',
  'value',
  'score',
  'projected',
  'hit',
  'hit12',
  'gain',
  'actual',
  'ppg',
  'games',
  'finish',
  'seasons',
];
function explorer(db, s, k) {
  return (
    tools(
      search('classSearch', 'Name or school', s.find) +
        select(
          'cohort',
          'Draft year',
          [['', 'All classes'], ...pairs(yearsAll.filter((y) => positionsFor(y).includes(s.pos)))],
          s.cohort,
        ) +
        select(
          'rounds',
          'NFL draft rounds',
          [
            ['', 'All rounds'],
            ['1', 'Round 1'],
            ['23', 'Rounds 2–3'],
            ['4567', 'Rounds 4–7'],
          ],
          s.rounds,
        ) +
        select('finish', 'Best NFL season', finishes, s.finish),
    ) +
    '<div id="classResults">' +
    explorerResults(db, s) +
    '</div>' +
    guide(k)
  );
}
function explorerResults(db, s) {
  const list = filtered(db, s);
  return (
    head(
      list.length + ' matches',
      '<button id="csv" ' + (list.length ? '' : 'disabled') + '>Save CSV</button>',
    ) +
    hint(
      'Sort by a heading. NFL results for recent classes are partial. Round filters require an actual NFL pick.',
    ) +
    grid(
      list,
      explorerFields.filter(
        (k) => !((k === 'gain' && s.pos === 'TE') || (k === 'hit12' && !['RB', 'WR'].includes(s.pos))),
      ),
      s,
    )
  );
}
function download(db, s, k, date) {
  const rows = sortRows(filtered(db, s), s.sort, s.dir);
  const keys = ['n', 'p', ...explorerFields, 'round', 'estimated', 'capped', 'assumed', 'partial'];
  const quote = (v) =>
    '"' +
    (typeof v === 'string' && /^\s*[=+@-]/.test(v) ? "'" : '') +
    String(v ?? '').replaceAll('"', '""') +
    '"';
  const csv = [
    ['Snapshot', 'League', ...keys.map((x) => labels[x] || x)],
    ...rows.map((r) => [
      date,
      k,
      ...keys.map((x) =>
        x === 'assumed' ? r.year >= 2027 : x === 'partial' ? r.year > 2021 && r.year < 2027 : r[x],
      ),
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob([csv.map((r) => r.map(quote).join(',')).join('\r\n')], { type: 'text/csv' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'draft-' + s.pos + '-' + k + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function historyCharts(db, s, k) {
  const p = s.pos,
    metric = s.measure,
    top = strength(db, p, metric),
    y = s.year;
  const now = top.series.find((t) => t.y === y);
  const count = p === 'WR' ? 12 : 10;
  const prior = top.series.filter((t) => t.y !== y && t.y < 2027);
  const number = (t) => (s.by === 'full' ? t.full : t.leaders);
  const observed = s.by === metric ? top.series : strength(db, p, s.by).series;
  const selected = observed.find((t) => t.y === y);
  const at = (t, i) => {
    const arr = number(t);
    if (!arr[i]) return null;
    return s.sum ? add(arr.slice(0, i + 1), (r) => r[s.by]) : arr[i][s.by];
  };
  const ranks = Array.from({ length: count }, (_, i) => ({
    label: i + 1,
    name: p + (i + 1),
    player: number(selected)[i],
    chosen: at(selected, i),
    median: quantile(observed.filter((t) => t.y < 2027 && t.y !== y).map((t) => at(t, i))),
  }));
  const returns = top.series.filter((t) => t.y <= 2021).map((t) => ({ ...t, label: t.y }));
  const median = quantile(prior.map((t) => t.strength));
  const bars = top.series.map((t) => ({ name: t.y, v: t.strength, ref: median }));
  const excluding = 'Excluding draft capital';
  const measures = [
    ['college', excluding],
    ['score', 'College score'],
  ];
  return (
    head('Top ' + top.n + ' ' + p + 's', y) +
    choose('measure', measures, metric) +
    hint(
      'This grade leaves out each player’s own actual or projected NFL pick. ' +
        (p === 'RB'
          ? 'Compared with backs the same age, receiving counts in full and rushing counts half. Teammates’ draft picks still earn full credit.'
          : p === 'QB'
            ? 'The grade uses college passing, rushing and age.'
            : 'The grade uses age and college production. Teammates’ draft picks still count.'),
    ) +
    columns('historyYear', bars, top.series.indexOf(now), 'Strength by year', 'projected') +
    hint(
      y +
        ' average ' +
        fmt(now.strength, 2) +
        ' vs ' +
        fmt(median, 2) +
        ' median. ' +
        Math.min(now.leaders.length, top.n) +
        ' players. ' +
        (metric === 'college' ? 'Grade points excluding draft capital.' : 'College scores.'),
    ) +
    hint(
      now.leaders
        .slice(0, 3)
        .map((r) => launch(r) + ' ' + fmt(r[metric], 2))
        .join(', '),
    ) +
    fold(
      'Numbers by class',
      table(
        ['Year', 'Players', 'Mean', 'Top 3'],
        top.series.map((t) =>
          row([
            t.y,
            t.leaders.length,
            fmt(t.strength, 2),
            fmt(t.leaders.length >= 3 ? mean(t.leaders.slice(0, 3).map((r) => r[metric])) : null, 2),
          ]),
        ),
      ),
    ) +
    head('By position rank') +
    choose('by', [...measures, ['full', 'With pick']], s.by) +
    choose(
      'sum',
      [
        [0, 'At each rank'],
        [1, 'Running total'],
      ],
      s.sum,
    ) +
    lines(
      'rankIndex',
      ranks,
      [
        ['chosen', String(y)],
        ['median', 'Median'],
      ],
      s.rankIndex,
      'Rank by ' + (s.by === 'score' ? 'score' : 'grade points'),
      (r) => launch(r.player),
    ) +
    head('Five NFL seasons') +
    lines(
      'returnIndex',
      returns,
      [
        ['actual', 'Actual'],
        ['capital', 'Pick + age'],
        ['college', excluding],
      ],
      s.returnIndex,
      'Draft year, total grade points',
      (r) =>
        r.produced
          .slice(0, 3)
          .map((x) => launch(x))
          .join(' '),
    ) +
    fold(
      'How well did classes track?',
      hint(
        'Rank correlations over 2008–21 with actual five-season totals. Top group ' +
          fmt(top.r[0], 2) +
          ', pick and age ' +
          fmt(top.r[1], 2) +
          ', excluding draft capital ' +
          fmt(top.r[2], 2) +
          '.',
      ) +
        hint(
          'One fit covers all completed drafts. This describes past classes, not a held-out test. Larger classes can produce higher totals. Top averages include fewer players in small classes. Incomplete years are excluded from NFL returns. ' +
            (k === 'sf' ? 'Superflex and one point per TE catch.' : 'One QB and half PPR.'),
        ) +
        table(
          ['Draft', 'Actual', 'Pick + age', excluding],
          returns.map((r) => row([r.y, fmt(r.actual), fmt(r.capital), fmt(r.college)])),
        ),
    )
  );
}
function profilesGrid(db, s, k, chart) {
  const p = s.pos,
    passing = p === 'QB';
  const scout = scoutIndex(p);
  const names = [
    ...(passing ? ['Adjusted yards per attempt', 'Rush yards per game']
      : ['Adjusted, games played', 'Adjusted, all games', 'Raw, games played']),
    ...scoutNames(p, chart),
  ];
  const unit = s.metric >= scout ? scoutUnit(p, s.metric)
    : passing ? names[s.metric] : p === 'RB' ? 'Half-PPR points per 100 plays' : 'Yards per team pass attempt';
  const band = chart.bands[s.band === 'r1' ? 'r1' : passing ? k : 'hit'];
  const pool = db.pool(s.year, p);
  const orders = [
    ...(pool.some((r) => present(r.slot))
      ? [['slot', s.year >= 2027 ? 'Projected NFL pick' : 'NFL draft pick']]
      : []),
    ...(s.year <= 2027 ? [['college', 'Rank by scouting grade'], ['value', 'Rank by price']] : []),
    ...(s.year > 2027 ? [] : [['projected', 'Rank by projection']]),
    ['score', 'Rank by production'],
    ['age', 'Youngest'],
  ];
  // Keep an explicit preference when visiting a class that lacks the selected measure.
  const order = orders.some(([key]) => key === s.order) ? s.order : orders[0][0];
  const list = sortRows(pool, order, ['slot', 'age'].includes(order) ? 1 : -1);
  return (
    tools(
      select('order', 'Order player charts', orders, order) +
        select(
          'gridMetric',
          'College measure',
          names.map((n, i) => [i, n]),
          s.metric,
        ) +
        select(
          'gridBand',
          'Comparison group',
          [
            ['r1', p === 'TE' ? 'Rounds 1–2 picks' : 'Round 1 picks'],
            ['hit', 'NFL top ' + cut(p, k)],
          ],
          s.band,
        ),
    ) +
    (chart.scoutUnavailable ? hint('Scouting chart unavailable for this release. Showing original production.') : '') +
    (s.metric >= scout ? hint(scoutNote(p, s.metric, chart)) : '') +
    comparison(list, s, chart, band, unit, order) +
    head('Individual charts') +
    hint(
      unit +
        ' by age. Open dots are excluded seasons. Solid line is the player. The dashed line and shading show the group median and middle half. Each chart has its own scale. Select a name for season logs.',
    ) +
    '<div class="miniProfiles">' +
    list
      .slice(0, s.show)
      .map((r) => {
        const series = (chart.series[r.id] || []).filter(
          (a) => present(a[0]) && present(a[1 + Number(s.metric)]),
        );
        return (
          '<section>' +
          tools('<strong>' + launch(r) + '</strong> ' + cell(r, 'slot') + ' / ' + esc(r.school)) +
          (series.length ? ageTrace(series, band, +s.metric) : hint('No dated seasons for this measure.')) +
          hint(
            'Age ' +
              cell(r, 'age') +
              (s.metric === scout
                ? ' / Scouting score ' + fmt(chart.scout.career[r.id], 2) +
                  (present(r.college) ? ' / Grade excluding draft capital ' + fmt(r.college, 2) : '')
                : ' / Score ' + fmt(r.score, 2)) +
              (present(r.projected) ? ' / Projected ' + cell(r, 'projected') : '') +
              (present(r.gain) ? ' / Added ' + delta(r.gain) : '') +
              (present(r.actual) ? ' / ' + result(r.year) + ' ' + fmt(r.actual) : ''),
          ) +
          '<span class="reader">' +
          series.map((a) => 'Age ' + a[0] + ' ' + fmt(a[1 + Number(s.metric)], 2)).join(', ') +
          '</span></section>'
        );
      })
      .join('') +
    '</div>' +
    (list.length > 6
      ? tools(
          control(
            'show',
            s.show >= list.length ? 6 : s.show + 6,
            s.show >= list.length ? 'First six' : 'Show six more',
            false,
          ),
        )
      : '') +
    guide(k)
  );
}

// Each league remembers its own filters. Never reuse them across a public profile revision.
const sessions = new Map();
export async function context(k, model) {
  if (!sessions.has(k)) {
    const [doc, index] = await Promise.all([
      read(base + 'classes-' + k + '.json'),
      read(base + 'profiles/index.json'),
    ]);
    if (index.snapshot !== model.boardDate || doc.league !== k) throw Error('Wrong class format');
    const db = catalog(doc, index);
    const board = prices(db.pool(2027));
    const mocks = db.consensus(2027);
    if (
      board.length !== model.rook.length ||
      board.some(
        (r) =>
          !model.rook.some(
            (t) => t.n === r.n && t.p === r.p && Math.abs(r.value - t.value) < 0.001 && t.par === r.par,
          ),
      ) ||
      mocks.length !== model.board.length ||
      mocks.some(
        (r, i) =>
          r.n !== model.board[i][0] ||
          r.p !== model.board[i][1] ||
          Math.abs((r.player?.points ?? 0) - (model.board[i][2] ?? 0)) > 0.0001,
      )
    )
      throw Error('Rookie data are out of sync');
    const storage = 'draft.class.' + k;
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(storage));
    } catch {}
    sessions.set(k, { db, rev: doc.rev, storage, state: saved?.rev === doc.rev ? saved : {} });
  }
  return sessions.get(k);
}
export async function prepare(view, k, model) {
  const { db, rev, storage, state: store } = await context(k, model);
  const path = location.hash.split('/profile/')[0].split('/')[2];
  const mode = view === 'classes' ? modes.find(([m]) => m === path)?.[0] || 'depth' : view;
  const s = (store[mode] ??= {
    year: 2027,
    pos: mode === 'profiles' ? 'RB' : 'WR',
    p: 'All',
    round: 0,
    unit: 'value',
    spot: 0,
    detail: 0,
    full: 0,
    sort: '',
    dir: 1,
    limit: 50,
    wide: 0,
    expanded: '',
    group: 0,
    trace: 2027,
    pickIndex: 0,
    find: '',
    cohort: '',
    rounds: '',
    finish: '',
    measure: 'college',
    by: 'college',
    sum: 0,
    rankIndex: 0,
    returnIndex: 13,
    metric: 0,
    band: 'r1',
    order: 'slot',
    show: 6,
  });
  if (mode === 'profiles') {
    // Migrate sessions opened before pick order became the default.
    if (!s.orderChosen) s.order = 'slot';
    const [, , , position, year, id, measure] = location.hash.split('/profile/')[0].split('/');
    if (yearsAll.includes(+year) && positionsFor(+year).includes(position)) {
      store.year = +year;
      store.pos = s.pos = position;
      delete s.groupKey;
      s.focusPlayer = id;
      s.metric = position === 'RB' || measure === 'scout' ? scoutIndex(position) : 0;
      s.count = 6;
      history.replaceState(history.state, '', '#draft/classes/profiles');
      routed = location.href;
    }
  }
  // Keep shared links on the same class across format changes and profile visits.
  if (mode === 'rookies' && boardPaths.indexOf(path) >= 2) {
    const route = location.hash.split('/profile/')[0];
    let [, , , position, year, target, filter] = route.split('/');
    if (path === 'stack') {
      if (!positions.includes(position)) position = 'QB';
      year = years.includes(+year) ? Math.max(+year, stackYears.at(-1)) : stackYears[0];
    }
    const id = path === 'stack' || ['age', 'rank'].includes(target) ? undefined : target;
    const scoutView = target === 'rank' && position !== 'All' ? 'rank' : 'age';
    if (years.includes(+year) && ['All', ...positions].includes(position)) {
      store.year = +year;
      if (position !== 'All') store.pos = position;
      const detail = boardPaths.indexOf(path);
      s.stackMetric = path === 'stack' && target === 'college' ? 'college' : 'full';
      s.stackOnly = Number(path === 'stack' && (target === 'only' || filter === 'only'));
      if (s.year !== +year || s.p !== position || s.focusPlayer !== id || s.detail !== detail)
        Object.assign(s, { full: 0, sort: '', scoutPlayer: '' });
      Object.assign(s, { year: +year, p: position, detail, scoutView, focusPlayer: id, round: 0, spot: 0 });
      if (path === 'stack' && boardHash(s) !== route) {
        history.replaceState(history.state, '', boardHash(s) + location.hash.slice(route.length));
        routed = location.href;
      }
    }
  }
  if (s.unit === 'points') s.unit = 'value';
  if (s.sort === 'points') s.sort = 'value';
  const mixed = mode === 'rookies' || mode === 'depth' || mode === 'consensus';
  const cohort = ['rookies', 'profiles', 'position'].includes(mode);
  if (mode === 'rookies' && ['current', 'detail'].includes(path)) {
    if (path === 'current' || store.year > 2027) store.year = 2027;
    Object.assign(s, {
      p: 'All',
      full: 0,
      round: 0,
      sort: '',
      spot: 0,
      detail: Number(path === 'detail'),
      limit: 50,
    });
    // One-shot shortcuts from picks and consensus should not override a later
    // selection on refresh or a profile round trip.
    const url = location.hash.replace('/rookies/' + path, '/rookies');
    history.replaceState(history.state, '', url);
    routed = location.href;
    save();
  }
  if (cohort && store.year && s.year !== store.year) {
    Object.assign(s, { year: store.year, round: 0, spot: 0, sort: '', limit: 50, expanded: '' });
  }
  if (!cohort && mode !== 'explorer') s.year = store.year <= 2027 ? store.year : 2027;
  if (mode === 'depth' && s.previous !== s.year) {
    s.trace = s.year;
    s.previous = s.year;
  }
  if (store.pos && s.pos !== store.pos) {
    s.metric = 0;
    s.rbMetricChosen = false;
    s.pos = store.pos;
  }
  function reconcile() {
    if (mode === 'rookies' && s.detail === 4 && s.year <= 2027) {
      if (!positions.includes(s.p)) s.p = 'QB';
      if (!stackYears.includes(s.year)) store.year = s.year = stackYears.at(-1);
      s.stackOnly ??= 0;
      s.stackMetric ??= 'full';
    }
    if (s.year > 2027) {
      if (!positionsFor(s.year).includes(s.p)) s.p = 'All';
      if (!positionsFor(s.year).includes(s.pos)) {
        s.pos = 'WR';
        s.metric = 0;
      }
    }
    if (mode === 'explorer' && s.cohort > 2027 && !positionsFor(+s.cohort).includes(s.pos)) s.cohort = '';
  }
  function save() {
    store.rev = rev;
    try {
      sessionStorage.setItem(storage, JSON.stringify(store));
    } catch {}
  }
  reconcile();
  let chart;
  async function fetchChart() {
    const path = s.pos;
    const next = await ageSeries(path, name => read(base + 'profiles/' + name + '.json'));
    if (next.rev !== rev) throw Error('Wrong chart revision');
    if (path !== s.pos) return;
    chart = next;
    if (chart.scout && s.pos === 'RB' && !s.rbMetricChosen && s.metric === 0) s.metric = scoutIndex(s.pos);
    if (s.metric >= chart.metrics.length) s.metric = 0;
  }
  if (mode === 'profiles') await fetchChart();
  let blends = {};
  if (mode === 'rookies') {
    const needs = await read('../ktc-redux/needs-' + k + '.json').catch(() => null);
    if (needs?.league === k && needs.run === model.run && needs.built === model.built) blends = needs.blends;
  }
  function html() {
    if (mode === 'rookies') return board(db, s, k, model, blends) + directoryLinks();
    const menu = tools(
      select('classView', 'Class view', modes, mode) +
        (mode === 'explorer' ? '' : yearMenu(s, cohort ? yearsAll : years)) +
        (mixed ? '' : select('pos', 'Position', pairs(positionsFor(s.year)), s.pos)),
    );
    return (
      menu +
      {
        depth: () => depth(db, s, k),
        consensus: () => consensus(db, s, model),
        position: () => projection(db, s, k),
        explorer: () => explorer(db, s, k),
        history: () => historyCharts(db, s, k),
        profiles: () => profilesGrid(db, s, k, chart),
      }[mode]()
    );
  }
  function update(selector) {
    const root = $('#room');
    const opened = Array.from(root.querySelectorAll('details')).map((t) => t.open);
    const scroller = root.querySelector('.gridRoll'),
      left = scroller?.scrollLeft,
      top = scroller?.scrollTop;
    const active = document.activeElement,
      offset = active?.getBoundingClientRect().top;
    root.innerHTML = html();
    bindComparison();
    root.querySelectorAll('details').forEach((t, i) => (t.open = !!opened[i]));
    const after = root.querySelector('.gridRoll');
    if (scroller && after) {
      after.scrollLeft = left;
      after.scrollTop =
        selector?.startsWith('[data-sort') ||
        ['#classSearch', '#year', '#pos', '#finish', '#rounds', '#cohort'].includes(
          selector,
        )
          ? 0
          : top;
    }
    const target = selector && root.querySelector(selector);
    if (target) {
      target.focus({ preventScroll: true });
      if (active?.matches('button,select') && offset > 0 && window.scrollY > 0)
        window.scrollBy(0, target.getBoundingClientRect().top - offset);
    }
  }
  async function set(field, v, selector) {
    if (field === 'classView') {
      location.hash = v === 'explorer' ? 'draft/explorer' : 'draft/classes/' + v;
      return;
    }
    const root = $('#room');
    s[field] = typeof s[field] === 'number' ? +v : v;
    if (field === 'metric' && s.pos === 'RB') s.rbMetricChosen = true;
    if (field === 'order') { s.orderChosen = true; delete s.groupKey; }
    if (['p', 'pos', 'year', 'cohort', 'rounds', 'finish', 'detail'].includes(field)) {
      Object.assign(s, { limit: 50, show: 6, sort: '', spot: 0, round: 0, full: 0, expanded: '' });
      if (field === 'year') {
        store.year = s.year;
        s.trace = s.year;
        s.previous = s.year;
      }
      if (field === 'pos') {
        s.rbMetricChosen = false;
        s.metric = 0;
        store.pos = s.pos;
      }
      if (field === 'p' && s.p !== 'All') store.pos = s.p;
      reconcile();
    }
    if (mode === 'rookies' && ['p', 'year', 'detail', 'scoutView', 'stackOnly', 'stackMetric'].includes(field)) {
      s.scoutPlayer = field === 'scoutView' ? s.scoutPlayer || s.focusPlayer : '';
      if (field === 'detail' || s.p === 'All') s.scoutView = 'age';
      delete s.focusPlayer;
      if (field === 'detail') Object.assign(s, { stackOnly: 0, stackMetric: 'full' });
      const page = boardPaths[s.detail];
      if (page && s.year <= 2027) {
        history.replaceState(history.state, '', boardHash(s));
        routed = location.href;
      } else if (/^#draft\/rookies\/(scout|gaps|stack)\//.test(location.hash)) {
        history.replaceState(history.state, '', '#draft/rookies');
        routed = location.href;
      }
    }
    if (field === 'round') s.spot = 0;
    save();
    if (mode === 'profiles' && (field === 'pos' || field === 'year')) {
      root.querySelectorAll('select').forEach((el) => (el.disabled = true));
      try {
        await fetchChart();
      } catch {
        if ($('#room') === root) root.innerHTML = hint('Charts unavailable. Reload to retry.');
        return;
      }
      if (root !== $('#room') || (field === 'pos' && v !== s.pos)) return;
    }
    update(selector);
  }
  const collegeLink = (id, name) => action(esc(name), 'college:' + id, 'text');
  async function boardAges(panel) {
    const pos = s.p;
    try {
      const series = await ageSeries(pos, name => read(base + 'profiles/' + name + '.json'));
      if (!panel.isConnected) return;
      if (!series.scout || series.rev !== rev) throw Error('Unpaired scouting seasons');
      const top = scoutingRanks(db.pool(s.year, pos)).slice(0, 12);
      const state = { pos, year: s.year, count: 12, metric: scoutIndex(pos), ranked: true, focusPlayer: s.scoutPlayer || s.focusPlayer };
      panel.innerHTML = comparison(top, state, series, series.bands.r1, scoutUnit(pos, state.metric), 'college');
      mountComparison(panel, state, () => { s.scoutPlayer = state.chosen; save(); }, update, collegeLink);
    } catch {
      panel.innerHTML = hint('Scouting seasons unavailable. Choose By rank to see the grades.');
    } finally {
      panel.removeAttribute('aria-busy');
    }
  }
  function bindComparison() {
    const root = $('#room');
    if (mode === 'profiles') mountComparison(root, s, save, update, (id, n) => launch({id, n}));
    const board = root.querySelector('.scoutBoard');
    if (board?.querySelector('.gradePlot')) mountGradePlot(board, s, save, collegeLink);
    const panel = board?.querySelector('.scoutAge');
    if (panel) boardAges(panel);
  }
  function mount() {
    const root = $('#room');
    bindComparison();
    root.onchange = (e) => {
      if (e.target.matches('select'))
        set(
          { gridMetric: 'metric', gridBand: 'band' }[e.target.id] || e.target.id,
          e.target.value,
          '#' + e.target.id,
        );
    };
    root.oninput = (e) => {
      if (e.target.id !== 'classSearch') return;
      // Keep the native search field (and the phone keyboard) mounted while typing.
      s.find = e.target.value;
      s.limit = 50;
      s.expanded = '';
      save();
      $('#classResults').innerHTML = explorerResults(db, s);
    };
    root.onclick = (e) => {
      const el = e.target.closest('button,[data-axis],[data-span]');
      if (!el) return;
      const d = el.dataset;
      if (d.field) set(d.field, d.val, '[data-field="' + d.field + '"][aria-pressed="true"]');
      if (d.plot) set(d.plot, +d.index, '[data-plot][data-index="' + d.index + '"]');
      if (d.span) {
        const rect = el.querySelector('.pillar').getBoundingClientRect();
        const i = Math.floor((years.length * (e.clientX - rect.left)) / rect.width);
        if (i >= 0 && i < years.length)
          set(d.span === 'trace' ? 'trace' : 'year', years.at(-1 - i), d.span === 'trace' ? '#trace' : null);
      }
      if (d.axis) {
        const box = el.getBoundingClientRect(),
          fraction = (((e.clientX - box.left) * 350) / box.width - 35) / 301;
        const i = Math.round(Math.max(0, Math.min(1, fraction)) * (d.length - 1));
        set(d.axis, i, '#' + d.axis);
      }
      if (d.expand) {
        s.expanded = s.expanded === d.expand ? '' : d.expand;
        save();
        update('[data-expand="' + d.expand + '"]');
      }
      if (el.id === 'default-order') {
        s.sort = '';
        s.expanded = '';
        save();
        update('[data-sort="n"]');
      }
      if (d.sort) {
        if (mode === 'rookies' && s.detail === 3 && !s.sort) Object.assign(s, { sort: 'spread', dir: -1 });
        sortColumn(s, d.sort);
        save();
        update('[data-sort="' + d.sort + '"]');
        const table = root.querySelector('.rankGaps');
        if (table && table.getBoundingClientRect().top < 0) table.scrollIntoView();
      }
      if (el.id === 'csv') download(db, s, k, model.boardDate);
    };
  }
  return { html, mount, position: (v) => set('p', v, '[data-do="rook:' + v + '"]') };
}

function prospectPlots(rows, filter) {
  if (!rows.length) return '';
  const w = chartWidth(),
    l = 43,
    b = 207,
    top = 16,
    r = w - 49;
  const cap = Math.max(300, Math.ceil(rows[0].value / 100) * 100),
    x = point(rows.length, l + 4, r),
    y = scale(cap, b, top);
  let svg = axis(y, l, r + 6, [0, cap], usd);
  for (const t of [75, 150, 250]) {
    svg += ln(l, y(t), r + 6, y(t), 'axisline', 'stroke-dasharray="3 4"') + txt(l - 7, y(t) + 4, usd(t), 'end');
  }
  const stops = [cap, 250, 150, 75, 0];
  for (let i = 0; i < 4; i++) {
    const py = (y(stops[i]) + y(stops[i + 1])) / 2;
    svg += txt(w - 2, py + 4, 'Tier ' + (i + 1), 'end', 'halo');
  }
  const tickIds = [
    0,
    ...d3
      .ticks(1, rows.length, 5)
      .filter((t) => t >= 3 && t < rows.length - 1)
      .map((t) => t - 1),
    rows.length - 1,
  ];
  svg += tickIds.map((i) => txt(x(i), b + 19, i + 1)).join('');
  svg += path(rows, x, (d) => y(d.value), 'muteline');
  const marks = rows.map((p, i) => {
    const px = x(i),
      py = y(p.value);
    svg += dot(px, py, filter === 'All' ? 2.3 : 3.9, colors(p.p), 'var(--bg)', filter === 'All' ? 0.5 : 1.2);
    return {
      x: px,
      y: py,
      info: [
        '#' + (i + 1) + '  ' + p.n + ' (' + p.p + ')',
        'Tier ' + priceTier(p.value) + '   ' + cash(p.value),
        'Trade PAR  ' + val(p.par, 3),
      ],
    };
  });
  const lead = rows[0];
  svg += txt(l + 14, Math.max(15, y(lead.value) + 4), lead.n + '  ' + usd(lead.value), 'start', 'exact halo');
  const curve = frame(
    'curve',
    'Value by rank',
    rows.length + ' players',
    'Payout value ($)',
    filter === 'All' ? 'Overall rank' : filter + ' rank',
    w,
    b + 28,
    svg,
    marks,
  );
  return curve;
}
