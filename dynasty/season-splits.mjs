// These supplements are for display only. Never merge them into the model's
// season records, which also drive the charts, comparisons and price history.
import { scoutIndex } from './age-series.mjs';

const missing = '—';
const numeric = Number.isFinite;

function line(doc, id, when) {
  const values = doc?.rows?.[id]?.[when];
  if (doc?.schema !== 1 || !Array.isArray(values) || !Array.isArray(doc.fields) ||
      values.length !== doc.fields.length || !values.every(numeric)) return null;
  return Object.fromEntries(doc.fields.map((key, i) => [key, values[i]]));
}

export async function loadSplits(m, tab, weeks) {
  const pos = m.p.toLowerCase();
  const load = (path) => read(path).catch(() => null);
  if (tab === 'college') {
    if (pos === 'rb') return {};
    const file = await load('stats/college-' + pos + '.json');
    if (file?.unverified?.includes(m.id)) return { unverified: true };
    return Object.fromEntries(m.r.college.map(({ season }) => [season,
      season === file?.last && file.through !== weeks.college_through_week ? null : line(file, m.id, season)]));
  }
  if (tab !== 'nfl' || !m.r.nfl.length) return {};
  const [history, current] = await Promise.all([
    m.r.nfl.some(s => s.season < 2026) && load('stats/nfl-' + pos + '.json'),
    m.r.nfl.some(s => s.season === 2026) && load('../maxpf/data/production.json'),
  ]);
  const week = m.split?.through ?? weeks.nfl_through_week;
  return Object.fromEntries(m.r.nfl.map(({ season }) => [season, season < 2026
    ? line(history, m.id, season)
    : current?.season === season && !m.split?.live ? line(current, m.id, week) : null]));
}

// College RB schedules scale yards only. Use the published aggregate to
// avoid compounding the rounding of the two separately exported multipliers.
export function per100(s, metric) {
  const raw = metric === 2, team = metric === 1;
  const total = raw ? s.fpp_gp : team ? s.fpp_adj : s.fpp_gp_adj;
  const plays = team ? s.team_plays : s.team_plays_gp;
  if (!numeric(total) || !(plays > 0)) return null;
  const rush = 10 * s.rush_yds * (raw ? 1 : s.rush_scale) / plays;
  const td = 600 * (s.rush_td + s.rec_td) / plays;
  const rec = raw || !s.rec_yds ? (10 * s.rec_yds + 50 * s.rec) / plays : total - rush - td;
  return { rush, rec, td, total };
}

// Mutually exclusive buckets. Interceptions belong to passing. For non-QBs
// keep both types of TD out of the yardage and reception columns.
export function points(pos, s, catchValue, published = null) {
  if (!s) return null;
  const pass = pos === 'QB' ? s.yds / 25 + 4 * s.td - 2 * s.int : 0;
  const rush = s.rush_yds / 10, rec = s.rec_yds / 10 + catchValue * s.rec;
  const components = pos === 'QB'
    ? { pass, rush: rush + 6 * s.rush_td, rec: numeric(rec) ? rec + 6 * s.rec_td : 0 }
    : { rush, rec, td: 6 * (s.rush_td + s.rec_td) };
  if (!Object.values(components).every(numeric)) return null;
  const sum = Object.values(components).reduce((x, y) => x + y, 0);
  const total = published ?? sum;
  return { ...components, other: Math.round((total - sum) * 100) / 100, total };
}

const receptionValue = (m, nfl) => nfl && key === 'sf' && (m.active?.p || m.p) === 'TE' ? 1 : .5;
const decimals = n => n.toFixed(2).replace(/^-0\.00$/, '0.00');

// The year fold separates catches from receiving yards and attributes each
// TD to the play type. These are season points before college adjustments.
export function scoringDetail(m, s, total = null, nfl = false) {
  if (!s) return '';
  const value = receptionValue(m, nfl);
  const score = points(m.p, s, value, total);
  if (!score || (nfl && total == null)) return '';
  const terms = [
    ...(m.p === 'QB' || s.att ? [
      ['Passing yards', s.yds, .04], ['Passing TD', s.td, 4], ['Interceptions', s.int, -2],
    ] : []),
    ['Rushing yards', s.rush_yds, .1], ['Rushing TD', s.rush_td, 6],
    ...(numeric(s.rec) ? [
      ['Catches', s.rec, value], ['Receiving yards', s.rec_yds, .1], ['Receiving TD', s.rec_td, 6],
    ] : []),
    ...(nfl ? [['Two-point conversions', s.two, 2], ['Fumbles lost', s.lost, -2]] : []),
  ];
  const residual = score.total - terms.reduce((sum, [, count, rate]) => sum + count * rate, 0);
  return table([nfl ? 'Scoring' : 'Raw scoring', 'Total', 'Points'], [
    ...terms.map(([label, count, rate]) => row([label, num(count), decimals(count * rate)])),
    ...(nfl && Math.abs(residual) >= .005 ? [row(['Other / weekly floor', missing, decimals(residual)])] : []),
    row(['<b>Season points</b>', '', '<b>' + decimals(score.total) + '</b>']),
  ], 'scoringDetail');
}

const columns = {
  pass: ['Passing', 'qb', [['C/A', 'cmp'], ['Yds', 'yds'], ['TD', 'td'], ['INT', 'int']]],
  rush: ['Rushing', 'rb', [['Car', 'rush_att'], ['Yds', 'rush_yds'], ['TD', 'rush_td']]],
  rec: ['Receiving', 'wr', [['Tgt', 'targets'], ['Rec', 'rec'], ['Yds', 'rec_yds'], ['TD', 'rec_td']]],
};

function boxScore(pos, rows) {
  const groups = pos === 'QB' ? ['pass', 'rush'] : pos === 'RB' ? ['rush', 'rec'] : ['rec', 'rush'];
  const shown = groups.map(key => {
    const [label, color, fields] = columns[key];
    const visible = fields.filter(([, k]) => k !== 'targets' || rows.some(r => numeric(r.stats?.targets)));
    return { label, color, visible };
  });
  const header = shown.map(({ label, color, visible }) =>
    '<th scope="colgroup" colspan="' + visible.length + '" class="statGroup" style="color:var(--' + color + ')">' + label + '</th>').join('');
  const sub = shown.map(({ visible }) => visible.map(([label], i) =>
    '<th scope="col"' + (i ? '' : ' class="start"') + '>' + label + '</th>').join('')).join('');
  const body = rows.map(({ year, stats }) => {
    const fields = shown.map(({ visible }) => visible.map(([, k], i) => {
      const n = stats?.[k];
      const value = !numeric(n) ? missing : k === 'cmp' ? n + '/' + stats.att : num(n);
      return '<td' + (i ? '' : ' class="start"') + '>' + value + '</td>';
    }).join('')).join('');
    return '<tr><th scope="row">' + year + '</th>' + fields + '</tr>';
  }).join('');
  return '<table class="statLines" aria-label="Season totals"><thead><tr><th scope="col" rowspan="2">Year</th>' +
    header + '</tr><tr>' + sub + '</tr></thead><tbody>' + body + '</tbody></table>';
}

export function splits(m, list, view, amounts) {
  const nfl = !!amounts, qb = m.p === 'QB', rb = m.p === 'RB';
  const perPlay = rb && !nfl;
  const unit = (nfl ? view.proUnit : view.collegeUnit) || (perPlay ? 'plays' : 'game');
  const catchValue = receptionValue(m, nfl);
  const rows = list.map(s => {
    const extra = (nfl ? m.proStats : m.collegeStats)?.[s.season];
    const stats = nfl ? extra : { ...extra, ...s };
    const info = nfl ? amounts(m, s) : null;
    const games = nfl ? info.games : s.games ?? s.games_played;
    const year = s.season + (nfl && (s.partial || s.season === 2026) ? '*' : '');
    const weighted = unit === 'plays' && view.metric >= scoutIndex('RB') ? m.chart.scout?.weighted[m.id][m.r.college.indexOf(s)] : null;
    const components = unit === 'plays' ? per100(s, view.metric)
      : nfl && info.total == null ? null : points(m.p, stats, catchValue, info?.total);
    return { year, stats, games, components, weighted, estimated: info?.estimated };
  });
  const more = rows.some(r => r.components?.other);
  const weighted = rows.some(r => numeric(r.weighted));
  const receiving = !qb || rows.some(r => r.components?.rec);
  const pieces = [
    ...(qb ? [['pass', 'Pass', 'qb']] : []),
    ['rush', 'Rush', 'rb'],
    ...(receiving ? [['rec', 'Rec', 'wr']] : []),
    ...(!qb ? [['td', 'TDs', 'te']] : []),
    ...(more ? [['other', 'Other', 'sub']] : []),
  ];
  if (nfl && !rows.some(r => r.stats)) return hint('No matching NFL box scores for these seasons.');
  const choice = select(nfl ? 'proUnit' : 'collegeUnit', 'Scoring breakdown units', [
    ...(perPlay ? [['plays', 'Pts/100 plays']] : []), ['game', 'Pts/game'], ['total', 'Total points'], ['share', 'Point share'],
  ], unit);
  const share = unit === 'share';
  const header = ['Year', ...pieces.map(([, label, color]) => '<span style="color:var(--' + color + ')">' + label + '</span>'),
    weighted ? 'Full' : share ? 'Pts' : 'Total', ...(weighted ? ['Wtd'] : [])];
  const body = rows.map(({ year, components, games, weighted: w, estimated }) => {
    const divisor = unit === 'game' ? games : 1;
    const fmt = n => numeric(n) && divisor > 0 ? decimals(n / divisor) : missing;
    const part = n => !share ? fmt(n)
      : components?.total > 0 ? (100 * n / components.total).toFixed(1) + '%' : missing;
    return row([year, ...pieces.map(([k]) => part(components?.[k])),
      '<b>' + (estimated && components && divisor ? '~' : '') + fmt(components?.total) + '</b>',
      ...(weighted ? [fmt(w)] : [])]);
  });
  const note = qb
    ? 'Pass includes 4 per TD and −2 per interception. Rush includes 6 per TD.'
    : 'Rush and Rec count yards. Rec adds ' + catchValue + ' per catch. Each rushing or receiving TD earns 6.';
  const basis = share ? 'Share of season points, shown for positive totals. ' : unit !== 'plays' ? '' : (view.metric === 2 ? 'Raw' : 'Schedule-adjusted') +
    ' per 100 team plays in ' + (view.metric === 1 ? 'all games. ' : 'games played. ');
  const incomplete = rows.some(r => !r.components || (unit === 'game' && !r.games));
  return '<section class="seasonSplits">' +
    head('Season totals', nfl ? '' : '<small>FBS vs. FBS</small>') + boxScore(m.p, rows) +
    head('Points by source', choice) + table(header, body, 'pointLines') +
    hint(basis + note +
      (weighted ? ' Wtd gives half credit for rushing, including TDs.' : '') +
      (more ? ' Other includes fumbles, two-point plays and adjustments to match the NFL log.' : '') +
      (incomplete ? ' A dash means unavailable.' : '')) + '</section>';
}
