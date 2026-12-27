// The first three RB series retain their original indices. Every chart uses
// the same season indices and the same reference group as its selected metric.
export const SCOUT = 3;
export const rbNames = ['Excluding draft capital', 'Weighted production'];
export function rbUnit(metric) {
  return metric === SCOUT ? 'Weighted points above age average' : 'Weighted half-PPR points per 100 plays';
}
export function rbNote(metric) {
  return metric === SCOUT
    ? 'Points per 100 plays vs. age average. Half weight on rushing, full receiving and teammate credit. Counted seasons only.'
    : 'Half the rushing points plus all receiving points per 100 plays in games played. Adjusted for schedule, before age and teammate credit.';
}
export function withScouting(base, extra) {
  if (base.rev !== extra?.rev || extra.schema !== 1 || extra.rushWeight !== 0.5 || base.metrics.length !== 3)
    throw Error('RB chart versions differ');
  const series = {},
    bands = {};
  for (const [id, path] of Object.entries(base.series)) {
    const scores = extra.series[id],
      weighted = extra.weighted[id];
    if (scores?.length !== path.length || weighted?.length !== path.length) throw Error('Wrong seasons');
    series[id] = path.map((point, i) => {
      if (point.at(-2) !== i || (point.at(-1) && ![scores[i], weighted[i]].every(Number.isFinite)))
        throw Error('Missing counted RB season');
      return [...point.slice(0, -2), scores[i], weighted[i], ...point.slice(-2)];
    });
  }
  for (const [key, rows] of Object.entries(base.bands)) {
    bands[key] = rows.map((row, i) => {
      const additions = [extra.bands, extra.weightedBands].flatMap((ref) => {
        const b = ref[key][i];
        if (b?.length !== 6 || b[0] !== row[0] || b[1] !== row[1] || !b.every(Number.isFinite))
          throw Error('Different RB reference groups');
        return b.slice(2);
      });
      return [...row, ...additions];
    });
  }
  return { ...base, series, bands, scout: extra, metrics: [...base.metrics, 'scout', 'weighted'] };
}
export async function ageSeries(pos, load) {
  if (pos !== 'RB') return load(pos.toLowerCase());
  const [base, extra] = await Promise.all([load('rb'), load('rb-scout').catch(() => null)]);
  try {
    return withScouting(base, extra);
  } catch {
    return { ...base, scoutUnavailable: true };
  }
}
