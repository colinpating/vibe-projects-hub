// Everything here comes from one saved MaxPF simulation. The Wednesday copy
// can reprice those same pick distributions without running a new season.
import { choices, scroller } from './season.mjs';

const awards = [
  ['First ($3,700)', 'place1'],
  ['Second ($1,250)', 'place2'],
  ['Third ($500)', 'place3'],
  ['Weekly high ($40)', 'weekly'],
];
const fold = (label, contents) =>
  '<details class="s-fold"><summary>' + label + '</summary>' + contents + '</details>';

// A group step records levels. A single removal or waiver test records
// changes. Title is in percentage points, playoffs in fractions.
function outcomes(t, r, group) {
  const b = t.base;
  const compare = (label, x, y, format) => row([label, format(x), format(y)]);
  const fixed = (v) => val(v, 1);
  return (
    table(
      ['Simulation', 'Keep', 'Remove'],
      [
        compare('Expected prizes', b.prizes, r.prizes, usd),
        compare('Title', b.title, group ? r.title : b.title - r.lost, (v) => pct(v / 100)),
        compare('Playoffs', b.playoffs, group ? r.playoffs : b.playoffs + r.playoffs, pct),
        compare('Avg. original slot', b.exp_pick, group ? r.exp_pick : b.exp_pick + r.slot, (v) => val(v)),
        compare('MaxPF', b.maxpf, group ? r.maxpf : b.maxpf - r.maxpf, fixed),
        compare('Starting points', b.pf, group ? r.pf : b.pf - r.pf, fixed),
      ],
    ) +
    fold(
      'Expected prizes by finish',
      table(
        ['Prize', 'Keep', 'Remove'],
        awards.map(([label, k]) => compare(label, b.awards[k], r.awards[k], cash)),
      ) +
        hint('Only remaining regular-season weeks count for weekly highs. Ties split the $40.'),
    )
  );
}

function rights(t) {
  const owned = t.owned.map((p) => 'R' + esc(p.round) + (p.own ? ' (yours)' : ' from ' + esc(p.from)));
  const away = t.own_elsewhere.map((p) => 'Your R' + esc(p.round) + ' belongs to ' + esc(p.owner) + '.');
  return (
    hint((owned.length ? 'You hold ' + owned.join(', ') : 'You hold no picks') + ' in ' + t.season + '. ' + away.join(' ')) +
    hint('Your original slot follows your finish, even if you traded the pick. Pick value counts only the picks you own. Each covers five seasons from entry, adjusted for later years and discounted 8% a year to ' + yrs[0] + '.')
  );
}

function progression(t, rows, current) {
  const w = chartWidth(), right = w - 14, x = point(rows.length + 1, 49, right);
  const gain = [0, ...rows.map((r) => r.gain_cash)];
  const cost = [0, ...rows.map((r) => t.base.prizes - r.prizes)];
  const y = d3.scaleLinear([Math.min(...gain, ...cost), Math.max(1, ...gain, ...cost)], [148, 10]);
  let svg = axis(y, 49, right, y.ticks(4), (v) => (v < 0 ? '−' : '') + usd(Math.abs(v)));
  svg += path(gain, x, y) +
    '<path d="' + d3.line().x((_, i) => x(i)).y(y)(cost) +
    '" fill="none" stroke="var(--brand)" stroke-width="2" stroke-dasharray="5 3"/>';
  for (const j of new Set([0, Math.floor(rows.length / 2), rows.length])) svg += txt(x(j), 169, j);
  for (const series of [gain, cost]) svg += dot(x(current + 1), y(series[current + 1]), 4, 'var(--brand)');
  const marks = gain.map((n, i) => ({
    x: x(i), y: y(n),
    info: [i ? rows[i - 1].label : 'Keep everyone', 'Pick gain ' + edgeCash(n), 'Prize cost ' + edgeCash(cost[i])],
  }));
  return frame(
    'removal-steps', 'Picks and prizes', 'Step ' + (current + 1), 'Dollars', 'Players removed', w, 176, svg, marks,
    'Solid shows pick value gained. Dashed shows expected prizes lost. The dots mark your selected group.',
  );
}

function comparisons(t, rows, group, current) {
  return scroller(
    group ? 'Cumulative removals' : 'Single player removals',
    table(
      [group ? 'Also remove' : 'Remove', 'Pick Δ', 'Prize Δ', 'Later value', 'MaxPF lost', 'Starts lost (pts)'],
      rows.map((r, i) =>
        row([
          link('league/' + esc(r.route), esc(r.label)),
          edgeCash(r.gain_cash),
          edgeCash(r.prizes - t.base.prizes),
          price(r.future),
          val(r.maxpf_cut ?? r.maxpf, 1),
          val(r.pf_cut ?? r.pf, 1),
        ]).replace('<tr>', i === current ? '<tr class="own">' : '<tr>'),
      ),
    ),
  );
}

export function removals(l) {
  const [, , period, tab, selected] = location.hash.split('/');
  const now = period === 'now';
  const yr = l.season + Number(!now);
  const when = now ? 'now' : 'next';
  const block = now ? l.now : data.forecast;
  const t = block?.tank;
  const intro =
    head('Tank or contend', link('league/order/' + when, yr + 1 + ' draft order')) +
    choices(
      [['removals/now', l.season + ' season'], ['removals/next', l.season + 1 + ' season']],
      'removals/' + when,
    );
  if (!block || block.tank_error)
    return intro + hint('Removal simulation unavailable for ' + yr + '. ' + link('league/about', 'Check this run'));
  if (!t && now && (l.last_scored >= l.reg_end || (l.trade_deadline && l.last_scored >= l.trade_deadline)))
    return intro + hint('MaxPF stops testing removals after the trade deadline or the end of the regular season. ' + link('league/removals/next', 'See next season'));
  if (!t?.base || t.season !== yr + 1 || t.basis !== 'five-season-all-prizes' || !t.valued)
    return intro + hint('Waiting for a full payout simulation with priced ' + (yr + 1) + ' picks.');

  const prefix = 'removals/' + when + '/';
  const views = [['one', 'One player'], ['group', 'Together']];
  if (t.skip_waivers) views.push(['waivers', 'Waivers']);
  const mode = views.some(([id]) => id === tab) ? tab : 'one';
  const group = mode === 'group', waivers = mode === 'waivers';
  const nav = intro + choices(views.map(([id, label]) => [prefix + id, label]), prefix + mode);
  const scenarios = waivers ? [t.skip_waivers] : group ? t.ladder : t.rows;
  if (!scenarios?.length) return nav + hint('No ' + (group ? 'group' : 'individual') + ' removals in this simulation.');
  const rows = scenarios.map((r, i) => {
    const later = group ? r.later_sold : r.later;
    return {
      ...r,
      route: prefix + mode + (waivers ? '' : '/' + (group ? i + 1 : r.pid)),
      label: group ? (i + 1) + '. ' + r.add : r.player,
      future: Number.isFinite(later) ? later * 37 : null,
    };
  });
  const requested = rows.findIndex((r) => r.route === prefix + mode + '/' + selected);
  const current = requested >= 0 ? requested : group ? rows.length - 1 : 0;
  const r = rows[current];
  const prizeChange = r.prizes - t.base.prizes;
  const date = t.ktc_asof ? shortDate(t.ktc_asof) : 'date unavailable';
  const controls = waivers ? head('Skip waiver additions') :
    '<div class="s-field">' +
    select('removal', group ? 'Remove everyone up to this player' : 'Remove one player',
      rows.map((x) => [x.route, x.label]), r.route).replace('<select ', '<select data-jump ') +
    '</div>';
  return (
    nav +
    controls +
    hint(
      (group ? 'Remove everyone through step ' + (current + 1) + ' in the table. ' : '') +
      'MaxPF ' + shortDate(l.updated) + ' · Prices ' + date + '.' +
      (data.built && data.built !== t.ktc_asof ? ' These prices differ in date from the trade report.' : ''),
    ) +
    table(['Pick change', 'Prize change', 'Combined'], [
      row([edgeCash(r.gain_cash), edgeCash(prizeChange), edgeCash(r.gain_cash + prizeChange)]),
    ], 'record') +
    hint(
      (waivers ? 'This tests going without projected waiver pickups. ' :
        'This leaves out ' +
        (r.future == null ? 'unpriced production' : '<b>' + usd(r.future) + '</b> of projected value for priced players') +
        ' after ' + yr + '. ') +
      'No trade return or opponent gain is included. Benching a player won’t lower MaxPF.' +
      (r.net_se > 0 ? ' The combined change has a simulation error of about ±' + usd(2 * r.net_se * 37) +
        ' (two standard errors).' : ' Small changes may reflect simulation noise.'),
    ) +
    outcomes(t, r, group) +
    fold('Which picks count?', rights(t)) +
    (group ? progression(t, rows, current) : '') +
    (waivers ? '' :
      head(group ? 'Remove each player and everyone above' : 'Remove one at a time') +
      hint(
        'Each row compares with keeping everyone. Later value covers priced seasons after ' + yr + '.' +
        (group ? ' Players with the smallest loss of starting points per point of MaxPF come first.' : '') +
        ' Tap a name to compare outcomes.',
      ) +
      comparisons(t, rows, group, current))
  );
}
