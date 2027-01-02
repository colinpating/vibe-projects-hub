// Shared checks for League and Draft. Retained results can stand alone but
// cannot be paired with another run's prices, teams or rights.
const ids = { sf: '1312929287795400704', '1qb': '1312235232723730432' };
export function seasonData(k, latest, model, s) {
  const l = latest?.leagues?.find((x) => x.id === ids[k]);
  model.attempt = l?.error_at || s?.attempted || latest?.generated;
  model.recomputed = latest?.recomputed;
  if (
    !l?.now?.rows ||
    l.teams?.length !== 12 ||
    l.me == null ||
    !l.updated ||
    !l.teams.every((t, i) => l.now.rows[i]?.i === i && l.now.rows[i].team === t) ||
    l.slots?.includes('superflex') !== (k === 'sf')
  )
    return;
  model.snapshot = l;
  model.retained = !!(l.error || s?.failed);
  model.paired = !!(
    !model.retained &&
    model.matched &&
    l.season === s.season &&
    l.updated === s.run &&
    l.updated === latest.generated &&
    l.me === model.me &&
    l.teams.every((t, i) => model.teams[i] === t)
  );
  model.forecast =
    !l.next?.error && l.teams.every((t, i) => l.next?.rows?.[i]?.team === t && l.next.rows[i].i === i)
      ? l.next
      : null;
  return l;
}
