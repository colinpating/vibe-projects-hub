export function players() {
  const owners = data.teams
    .map((t, i) => [i, i === me ? 'My team' : t])
    .sort((a, b) => (b[0] === me) - (a[0] === me));
  const nfl = [...new Set(ranked.map((p) => p.nfl))].sort().map((t) => [t, t]);
  return (
    title(state.pos === 'PICK' ? 'Pick values' : 'Player values') + '<div class="section">' + action('Compare', 'duel', 'text') +
    action('All prospects', 'directory', 'text') + action('Young backs', 'young', 'text') + action('Price guide', 'guide', 'text') + '</div>' +
    '<div class="tools">' +
    search('find', 'Search players and picks', state.q) +
    filters('pos') +
    '<div class="dropdowns">' +
    (state.pos === 'PICK' ? '' : select(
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
    )) +
    select('o', 'Fantasy team', [['', 'All rosters'], ...owners], state.o) +
    (state.pos === 'PICK' ? '' : select('nfl', 'NFL team', [['', 'NFL team'], ...nfl], state.nfl)) +
    '</div></div><div id="results">' +
    playerRows() +
    '</div>'
  );
}

export function playerRows() {
  const s = state;
  const picks = s.pos === 'PICK';
  const list = (picks || s.q ? assets : ranked).filter(
    (p) =>
      (s.pos === 'All' || s.pos === p.p) &&
      (!s.age ||
        (p.age != null &&
          s.age === (p.age < 24 ? 'young' : p.age < 28 ? 'mid' : p.age < 31 ? 'old' : 'vet'))) &&
      (s.o === '' || +s.o === p.o) &&
      (!s.nfl || p.nfl === s.nfl) &&
      matchesAsset(p, s.q),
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
      p.rank ?? '—',
      '<button class="identity" data-do="player:' +
        p.id +
        '">' +
        '<span class="badge ' + p.p + '">' + p.p + (p.place || '') + '</span>' +
        '<span>' +
        label(p) +
        '<small>' +
        (p.p === 'PICK'
          ? p.o === p.frm ? name(p.frm) : 'From ' + name(p.frm) + (p.o !== me ? ' / Held by ' + name(p.o) : '')
          : p.nfl + ' / ' + (p.age?.toFixed(1) ?? '—')) +
        (p.o === me ? ' / Yours' : '') +
        '</small>' +
        (modelCheck(p) || (p.flag ? '<small class="flag">' + flagText(p) + '</small>' : '')) +
        '</span></button>',
      price(p.value),
      marketCash(p.k) + (p.ktcRank ? '<small class="ktc-rank">#' + p.ktcRank + '</small>' : ''),
      edgeCash(p.edge),
    ]),
  );
  return (
    '<div class="count"><span>' +
    list.length +
    (picks ? ' picks' : list.some(p => p.p === 'PICK') ? ' matches' : ' players') + '</span>' +
    (picks ? link('draft/values', 'Pick tiers') :
      link('insights/positions' + (s.pos === 'All' ? '' : '/' + s.pos), 'Value curves')) +
    action('How KTC $ works', 'method', 'text') +
    action('Reset', 'reset', 'text') +
    '</div>' +
    hint('KTC $ includes KTC’s star premium, so prices add up in a trade. Gap is ours minus KTC. Plus means we like him more.') +
    pager(list.length) +
    table(['#', th('n', picks ? 'Pick' : 'Player'), th('value', 'Model'), th('k', 'KTC $'), th('edge', 'Gap')], body, 'rank') +
    (list.length ? pager(list.length, true) : hint('No matches. Change a filter or reset.')) +
    hint(picks ? '2029 picks use a generic-class estimate across all 12 slots. KTC shows the Mid price if quoted.' :
      'Lifetime dollars discount 8% annually. Check health and role before acting on any gap.')
  );
}
