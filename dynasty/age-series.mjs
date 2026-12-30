// Append the new fields so saved production charts retain their original indices.
export const scoutIndex = (pos) => pos === 'QB' ? 2 : 3;
export const scoutNames = (pos, chart) => chart.scout
  ? ['Excluding draft capital', ...(pos === 'RB' ? ['Weighted production'] : [])] : [];
export function scoutUnit(pos, metric) {
  if (pos === 'QB') return 'Passing and rushing above age average';
  if (pos !== 'RB') return 'Receiving above age average';
  return metric === scoutIndex(pos) ? 'Weighted points above age average' : 'Weighted half-PPR points per 100 plays';
}
export function scoutNote(pos, metric, chart) {
  if (pos === 'QB')
    return 'Passing and rushing relative to QBs the same age. Each 10 rushing yards per game adds ' +
      (chart.scout.rushRate * 10).toFixed(2) + ' adjusted yards per attempt. The career grade weights passing and rushing separately.';
  if (pos !== 'RB')
    return 'Yards per team pass attempt above the age average, adjusted for opponents and competition from teammates. ' +
      (pos === 'TE' ? 'The career grade averages his best and last counted seasons.' : 'The career grade also uses draft age.');
  return metric === scoutIndex(pos)
    ? 'Points per 100 plays vs. age average. Half weight on rushing, full receiving and teammate credit. Counted seasons only.'
    : 'Half the rushing points plus all receiving points per 100 plays in games played. Adjusted for schedule, before age and teammate credit.';
}
export function withScouting(base, extra, pos = 'RB') {
  const rb = pos === 'RB';
  if (base.rev !== extra?.rev || extra.schema !== 1 || base.metrics.length !== scoutIndex(pos) ||
      (rb && extra.rushWeight !== 0.5) || (pos === 'QB' && !Number.isFinite(extra.rushRate)))
    throw Error('Scouting chart versions differ');
  const series = {}, bands = {};
  const fields = rb ? [extra.series, extra.weighted] : [extra.series];
  const refs = rb ? [extra.bands, extra.weightedBands] : [extra.bands];
  for (const [id, path] of Object.entries(base.series)) {
    if (fields.some((field) => field[id]?.length !== path.length)) throw Error('Wrong seasons');
    series[id] = path.map((point, i) => {
      const values = fields.map((field) => field[id][i]);
      if (point.at(-2) !== i || (point.at(-1) && point[0] != null && !values.every(Number.isFinite)))
        throw Error('Missing counted college season');
      return [...point.slice(0, -2), ...values, ...point.slice(-2)];
    });
  }
  for (const [key, rows] of Object.entries(base.bands)) {
    bands[key] = rows.map((row, i) => {
      const additions = refs.flatMap((ref) => {
        const b = ref[key][i];
        if (b?.length !== 6 || b[0] !== row[0] || b[1] !== row[1] || !b.every(Number.isFinite))
          throw Error('Different scouting reference groups');
        return b.slice(2);
      });
      return [...row, ...additions];
    });
  }
  return { ...base, series, bands, scout: extra, metrics: [...base.metrics, 'scout', ...(rb ? ['weighted'] : [])] };
}
export async function ageSeries(pos, load) {
  const slug = pos.toLowerCase();
  const scores = pos === 'RB' ? load('rb-scout') : read('stats/college-scout-' + slug + '.json');
  const [base, extra] = await Promise.all([load(slug), scores.catch(() => null)]);
  try {
    return withScouting(base, extra, pos);
  } catch {
    return { ...base, scoutUnavailable: true };
  }
}
