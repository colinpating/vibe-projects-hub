// Portfolio prices include rights at their current owner. The lineup rank
// separately applies actual roster slots and the existing bench weights.
const groups = ['QB', 'RB', 'WR', 'TE', 'PICK'];
const groupName = (p) => (p === 'PICK' ? 'Picks' : p);
const total = (rows) => rows.reduce((s, p) => s + Math.round(100 * (p.value ?? 0)), 0) / 100;
const age = (a) => (a == null ? '—' : a.toFixed(1));
function profile(i) {
  const roster = assets.filter((p) => p.o === i);
  const dated = roster.filter((p) => p.p !== 'PICK' && p.age > 0 && p.value > 0);
  const parts = Object.fromEntries(groups.map((k) => [k, total(roster.filter((p) => p.p === k))]));
  const team = {
    i,
    name: data.teams[i],
    roster,
    ...parts,
    total: total(roster),
    age: dated.length ? add(dated, (p) => p.value * p.age) / total(dated) : null,
    missing: roster.filter((p) => p.value == null).length,
  };
  for (const [j, y] of yrs.entries()) team[y] = windows[i][j].rank;
  return team;
}
function book() {
  const teams = data.teams.map((_, i) => profile(i));
  const max = Math.max(...teams.map((t) => t.total), 1);
  for (const t of teams) {
    t.ranks = Object.fromEntries(
      ['total', ...groups].map((k) => [k, 1 + teams.filter((r) => r[k] > t[k]).length]),
    );
    t.segments =
      '<span class="portfolio" aria-hidden="true">' +
      groups.map((p) => `<i style="background:${colors(p)};width:${(100 * t[p]) / max}%"></i>`).join('') +
      '</span>';
  }
  return teams;
}
const legend = () =>
  '<div class="portfolio-key">' +
  groups.map((p) => `<span><i style="background:${colors(p)}"></i>${groupName(p)}</span>`).join('') +
  '</div>';
function takeaway(t) {
  const best = groups.filter((k) => t.ranks[k] === 1 && t[k] > 0);
  const last = groups.filter((k) => t.ranks[k] === 12);
  if (best.length && last.length)
    return (
      'First in ' +
      groupName(best[0]).replace('Picks', 'pick') +
      ' value, last in ' +
      groupName(last[0]).replace('Picks', 'pick') +
      ' value.'
    );
  if (Math.abs(t[2027] - t.ranks.total) >= 5)
    return 'Lifetime assets rank #' + t.ranks.total + ', but the 2027 lineup ranks #' + t[2027] + '.';
  return '';
}
export function teams(path) {
  if (!data.paired)
    return hint('Team values need matching rosters and prices. ' + link('league', 'See league odds'));
  const rows = book();
  const cols = [
    ['name', 'Team'],
    ['total', 'Total'],
    ...groups.map((g) => [g, groupName(g)]),
    ['age', 'Age'],
    ...yrs.map((y) => [String(y), String(y)]),
  ];
  const field = cols.some(([k]) => k === path[0]) ? path[0] : 'total',
    dir = path[1] === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    if (field === 'name') return dir * a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
    if (a[field] == null || b[field] == null) return Number(a[field] == null) - Number(b[field] == null);
    return dir * (a[field] - b[field]);
  });
  const headers = cols.map(([k, label]) => {
    const active = field === k;
    const asc = active ? dir < 0 : !groups.includes(k) && k !== 'total';
    return sortHeader(
      label,
      active ? dir : 0,
      `id="teams-${k}" data-jump value="teams/${k}/${asc ? 'asc' : 'desc'}"`,
    );
  });
  const count = rows.reduce((n, t) => n + t.missing, 0);
  return (
    head('Lifetime value', link('league/window', 'Lineup ranks')) +
    hint(
      'Priced players and owned picks through ' + yrs[2] + ', discounted 8% a year. Bench players count in full. Each lineup rank includes expected rookies from future drafts. ' +
        count +
        ' unpriced players excluded. Age is weighted by player value. Tap a team for its roster.',
    ) +
    legend() +
    '<div class="portfolio-grid">' +
    rows
      .map(
        (t) =>
          `<button class="portfolio-team${t.i === me ? ' own' : ''}" data-do="team:${t.i}"><span>#${t.ranks.total} ${esc(t.name)}</span><b>${price(t.total)}</b>${t.segments}<small>Age ${age(t.age)} · Lineup rank ${yrs[0]}–31</small><small>${yrs.map((y) => '#' + t[y]).join(' ')}</small></button>`,
      )
      .join('') +
    '</div>' +
    head('Value and rank') +
    hint(
      'Tap a heading to sort the table and bars. Scroll across for value-weighted player age and yearly lineup ranks.',
    ) +
    '<div class="s-scroll" role="region" tabindex="0" aria-label="Team values by position and lineup ranks">' +
    table(
      headers,
      rows.map((t) =>
        row([
          action(esc(t.name), 'team:' + t.i, 'teamname'),
          ...['total', ...groups].map((k) => price(t[k]) + '<span class="s-note">#' + t.ranks[k] + '</span>'),
          age(t.age),
          ...yrs.map((y) => '#' + t[y]),
        ]).replace('<tr>', `<tr data-owner="${t.i}" class="${t.i === me ? 'own' : ''}">`),
      ),
      'team-values',
    ) +
    '</div>'
  );
}
function futureNote(t) {
  const owned = { ...data, future: data.future.slice(0, 1) };
  const rows = yrs.slice(3).map((year, j) => {
    const h = j + 3;
    const base = windowValue(owned, t.roster, h, null, t.i);
    return row([year, data.future[j + 1][t.i][0].toFixed(1), lineCash(windows[t.i][h].me - base)]);
  });
  return '<details class="s-fold"><summary>Future drafts · lineup only</summary>' +
    hint('Five picks a year. Weaker lineups tend to pick earlier the next spring. Slots are averages out of 12. These picks have no trade price and add nothing to lifetime totals.') +
    table(['Season', 'Average slot', 'Lineup gain'], rows) +
    hint('Gain over the same lineup without these drafts. The ' + yrs[4] + ' gain includes returning ' + yrs[3] + ' rookies. Only starters and the top four backups count.') +
    '</details>';
}
export function breakdown(i) {
  const t = book()[i],
    note = takeaway(t);
  const sections = groups
    .map((g) => {
      const list = t.roster.filter((p) => p.p === g).sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
      return (
        `<details class="s-fold"><summary>${groupName(g)} · ${list.length} · ${price(t[g])} · #${t.ranks[g]}</summary>` +
        (list.length
          ? table(
              [g === 'PICK' ? 'Pick / original team' : 'Player', 'Age', 'Lifetime'],
              list.map((p) =>
                row([
                  g === 'PICK'
                    ? action(label(p), 'right:' + p.id, 'text') +
                      '<span class="s-note">' +
                      name(p.frm) +
                      '</span>'
                    : playerLink(p),
                  age(p.age),
                  price(p.value),
                ]),
              ),
            )
          : hint('No assets here.')) +
        '</details>'
      );
    })
    .join('');
  return (
    head('Lifetime #' + t.ranks.total, price(t.total)) +
    legend() +
    '<div class="portfolio-sheet">' +
    t.segments +
    '</div>' +
    hint(
      'Value-weighted age ' +
        age(t.age) +
        ' excluding picks. ' +
        (t.missing ? t.missing + ' unpriced. ' : '') +
        note,
    ) +
    futureNote(t) +
    '<div class="asset-groups">' +
    sections +
    '</div>'
  );
}
