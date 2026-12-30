import { pickChart } from './breakdown.mjs';
import { splits, scoringDetail } from './season-splits.mjs';
import { scoutNames, scoutUnit, scoutNote, scoutIndex } from './age-series.mjs';
// The reference band and the age-aligned comp cells come from the same public build.
import { comparisonIndex, gradeFormat, lookup, compareTo, fmtN, stack } from './profiles.mjs';
const ages = (s) => s.age ?? s.age_sep1;
const label = {
  QB: ['Adjusted yards per attempt', 'Rushing yards per game'],
  TE: ['Yards per team pass attempt'],
  RB: ['Half-PPR points per 100 plays'],
  WR: ['Yards per team pass attempt'],
};
const groups = [
  ['1', 'Round 1'],
  ['23', 'Rounds 2–3'],
  ['4567', 'Rounds 4–7'],
  ['2027', '2027'],
  ['2028', '2028'],
  ['2029', '2029'],
];
const counted = (s) => s.counted;
const weight = (s, list) => {
  const total = add(list.filter(counted), (r) => r.career_weight || 0);
  return !s.counted ? 0 : (s.share ?? (total ? s.career_weight / total : null));
};
const amount = (n) => (n == null ? '—' : fmtN(n * 100, 1) + '%');
const modes = (m) => [
  ...(m.p === 'QB' ? ['Passing', 'Rushing']
    : [m.p === 'RB' ? 'Full production' : 'Games played, adjusted', 'All team games, adjusted', 'Games played, raw']),
  ...scoutNames(m.p, m.chart),
];
const titleFor = (m, metric) => metric >= scoutIndex(m.p)
  ? scoutUnit(m.p, metric) : label[m.p][metric] || label[m.p][0];
function scoutingDetail(m, s) {
  if (!m.chart.scout) return [];
  const extra = m.chart.scout, i = m.r.college.indexOf(s);
  if (m.p !== 'RB') {
    const value = extra.series[m.id][i];
    if (!Number.isFinite(value)) return [];
    return [
      ...(m.p === 'QB' ? [['Rushing in passing units', sign(s.rush_score * extra.rushRate, 2)]] : []),
      ...(m.p === 'WR' ? [['Scouting teammate credit', fmtN(value - s.season_score + s.teammate_credit, 3)]] : []),
      ['Season score excluding draft capital', sign(value, 2)],
    ];
  }
  const rows = [['Weighted points per 100 plays', fmtN(extra.weighted[m.id][i], 2)]];
  if (!s.counted) return rows;
  const [a, b, c] = extra.ageFit, x = Math.min(24.5, Math.max(17.5, s.age_sep1)) - 20;
  const expected = (a * x + b) * x + c;
  const rush = (10 * s.rush_yds * s.rush_scale + 600 * s.rush_td) / s.team_plays_gp;
  const rushDiff = rush - expected;
  return [...rows,
    ['Half of rushing above age average', sign(.5 * rushDiff, 2)],
    ['Receiving above age average', sign(s.season_score - s.teammate_credit - rushDiff, 2)],
    ['Excluding draft capital, with teammate credit', sign(extra.series[m.id][i], 2)]];
}
function seasonDetails(m, s) {
  const qb = m.p === 'QB',
    rb = m.p === 'RB',
    wr = m.p === 'WR',
    w = weight(s, m.r.college);
  const rows = [
    ['School', esc(s.college || 'Unknown')],
    ['Age on Sept 1', fmtN(ages(s), 3)],
    ['Games played', s.games ?? s.games_played],
    ...(!qb ? [['Team games', s.team_games]] : []),
    ...(qb
      ? [
          ['Pass attempts', s.att],
          ['Completions', s.cmp],
          ['Complete', amount(s.cmp_pct)],
          ['Adjusted yards per attempt', s.aya],
          ['After schedule adjustment', s.aya_adj],
        ]
      : [
          ...(rb
            ? [
                ['Team plays in games played', s.team_plays_gp],
                ['Team plays', s.team_plays],
                ['Carries', s.rush_att],
                [
                  'Total TD',
                  s.rush_td == null && s.rec_td == null ? null : (s.rush_td || 0) + (s.rec_td || 0),
                ],
              ]
            : [
                ['Team pass attempts', s.team_pass_att],
                ...(wr
                  ? [
                      ['Attempts while active', s.team_pass_att_gpf],
                      ['Targets', s.targets],
                      ['Early exits', s.left_early],
                    ]
                  : []),
              ]),
          ...(!rb ? [['Carries', m.collegeStats[s.season]?.rush_att]] : []),
          ['Raw, active games', s.fpp_gp ?? s.yptpa_gpf ?? s.yptpa],
          ['Schedule factor', s.adj_factor ?? s.adj],
          ['Adjusted, active games', s.fpp_gp_adj ?? s.yptpa_gpf_adj ?? s.yptpa_adj],
          ['Adjusted, team games', s.fpp_adj ?? s.yptpa_all_adj ?? s.yptpa_adj],
        ]),
    ['Normal for age', s.expected],
    ...(!qb ? [['Teammate credit', s.credit ?? s.teammate_credit]] : []),
    [qb ? 'Passing score' : 'Season score', s.season_score],
    ...scoutingDetail(m, s),
    ['Share of counted seasons', amount(w)],
    ['Before smoothing', s.season_score == null || w == null ? '—' : fmtN(s.season_score * w, 3)],
    ...(qb
      ? [
          ['Carries', m.collegeStats[s.season]?.rush_att],
          ['Rush yards/game', s.rush_ypg],
          ['Normal rush yards/game', s.rush_expected],
          ['Rush score', s.rush_score],
          ['Rush weight', amount(s.rush_share)],
          [
            'Rush before smoothing',
            s.rush_share != null && s.rush_score != null ? fmtN(s.rush_share * s.rush_score, 3) : '—',
          ],
        ]
      : []),
  ];
  return (
    scoringDetail(m, { ...m.collegeStats[s.season], ...s }) +
    stack(rows) +
    hint(
      s.counted
        ? 'These shares describe his recorded seasons. The career score also adds average production to temper small samples. See the calculation below.'
        : 'Small sample. Excluded from the career calculation.',
    )
  );
}
// The college score in tight end prices, before its limits (te_score() in the prospect model's tools/trade_par.py).
function bestAndLast(rows) {
  const last = rows.reduce((a, b) => (b.season > a.season ? b : a));
  return (Math.max(...rows.map((s) => s.season_score)) + last.season_score) / 2;
}
function contribution(m) {
  const rows = m.r.college.filter(counted);
  if (!rows.length) return '';
  const average = (score, w) =>
    rows.every((s) => s[score] != null && w(s) != null)
      ? fmtN(
          add(rows, (s) => s[score] * w(s)),
          3,
        )
      : '—';
  const p = m.r.p;
  const qb = m.p === 'QB';
  return (
    '<details class="fold"><summary>From seasons to career score</summary>' +
    hint(
      'Each season contributes its adjusted score times its share of the evidence. Short careers are pulled closer to average. Inputs here are rounded.',
    ) +
    stack([
      [qb ? 'Passing before smoothing' : 'Before smoothing', average('season_score', (s) => weight(s, rows))],
      [qb ? 'Passing after smoothing' : 'Career score', fmtN(p.career, 3)],
      ...(m.chart.scout && m.p !== 'TE' ? [['Scouting score after smoothing', fmtN(m.chart.scout.career[m.id], 3)]] : []),
      ...(m.scouting ? [['Five-year grade excluding draft capital', fmtN(m.scouting.college, 2)]] : []),
      ...(m.p === 'TE' ? [['Best and last season average', fmtN(bestAndLast(rows), 3)]] : []),
      ...(qb
        ? [
            ['Rushing before smoothing', average('rush_score', (s) => s.rush_share)],
            ['Rushing after smoothing', fmtN(p.rush, 3)],
          ]
        : []),
    ]) +
    (m.p === 'RB' && m.chart.scout ? hint('The weighted score averages counted seasons by team plays, adding ' +
      m.chart.scout.shrinkage + ' plays at zero to temper small samples. Pricing keeps full rushing and receiving. Only the extra receiving bonus fades after pick 64, reaching zero at 160.') : '') +
    (m.p === 'WR' && m.chart.scout
      ? hint('The scouting model estimates teammate credit separately. It can give a different career score from the one used in pricing.') : '') +
    (m.p === 'TE'
      ? hint('Tight end prices and the grade excluding draft capital use the average of his best and last season scores, not the career score. It counts from 0.2, about typical for a drafted tight end, up to 1.4.')
      : '') +
    '</details>'
  );
}
function log(m, v) {
  const seasons = m.r.college;
  const col = v.logSort || 'season';
  const scouting = v.metric >= scoutIndex(m.p);
  const weighted = m.p === 'RB' && scouting;
  const combined = m.p === 'QB' && scouting;
  const rushing = m.p === 'QB' && v.metric === 1;
  const volume = s => weighted ? m.chart.scout.weighted[m.id][seasons.indexOf(s)]
    : combined ? s.season_score : s[m.chart.metrics[scouting ? 0 : v.metric]];
  const lastColumn = s => combined ? (Number.isFinite(s.rush_score) ? s.rush_score * m.chart.scout.rushRate : null)
    : rushing ? s.rush_share : weight(s, seasons);
  const score = s => scouting
    ? m.chart.scout.series[m.id][seasons.indexOf(s)] : rushing ? s.rush_score : s.season_score;
  const note = combined ? 'Pass and Rush are contributions above the age average in adjusted yards per attempt. Scout combines them before rounding.'
    : weighted ? 'Wtd/100 counts half of rushing and all receiving points per 100 plays. Scout is the age-adjusted score with teammate credit.'
    : scouting ? 'Scout adds teammate credit to receiving yards per team attempt above the age average. ' + (m.p === 'TE' ? 'The grade averages his best and last seasons. Weight applies to the career score only.' : 'Weight shows each season’s share before smoothing.')
    : titleFor(m, v.metric) + '. Score compares him with his age group. Weight is the share of his college grade.';
  const sorters = {
    season: (s) => s.season,
    age: ages,
    games: (s) => s.games ?? s.games_played,
    score, volume,
    weight: lastColumn,
  };
  const list = seasons.slice().sort((a, b) => {
    const x = sorters[col](a),
      y = sorters[col](b);
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return v.order * (x - y);
  });
  const heading = (k, label) =>
    sortHeader(label, col === k && v.order, `data-profile-action="log-sort" data-key="${k}"`);
  return (
    head('College seasons') +
    hint(note) +
    table(
      [
        heading('season', 'Year'),
        heading('age', 'Age'),
        heading('games', 'Games'),
        heading('volume', combined ? 'Pass' : weighted ? 'Wtd/100' : m.p === 'QB' ? (v.metric ? 'Rush/g' : 'AY/A') : m.p === 'RB' ? 'Pts/100' : 'Yds/att'),
        ...(combined ? [heading('weight', 'Rush'), heading('score', 'Scout')]
          : [heading('score', scouting ? 'Scout' : 'Score'), heading('weight', 'Weight')]),
      ],
      list.map((s) =>
        row([
          `<button class="text" data-pin="${seasons.indexOf(s)}">${s.season}</button>`,
          fmtN(ages(s)),
          s.games ?? s.games_played ?? '—',
          fmtN(volume(s), 2),
          ...(combined ? [fmtN(lastColumn(s), 2), fmtN(score(s), 2)] : [fmtN(score(s), 2), amount(lastColumn(s))]),
        ]),
      ),
      'seasonLog',
    ) +
    splits(m, list, v) +
    list
      .map(
        (s) =>
          `<details class="fold" data-year="${s.season}"><summary>${s.season} / ${esc(s.college || 'School unknown')}${s.counted ? '' : ' (excluded)'}</summary>${seasonDetails(m, s)}</details>`,
      )
      .join('') +
    contribution(m) +
    hint(
      'The log measures production and opportunity. It cannot tell whether low volume reflects health, competition or a coaching decision.',
    )
  );
}
function bandKey(m, v) {
  return v.band === 'r1' ? 'r1' : m.p === 'QB' ? v.qb || key : 'hit';
}
function gradeSummary(m) {
  const g = m.scouting;
  if (m.year > 2027) return hint('College watch list. A five-year scouting grade is not available yet.');
  if (!g) return hint('No scouting grade available for this player in this release.');
  const rank = (r) => r == null ? '—' : m.p + r;
  const format = m.p === 'QB' || m.p === 'TE' ? (m.scoutingLeague === 'sf' ? ' · Superflex' : ' · 1QB') : '';
  const params = new URLSearchParams(location.search);
  params.set('league', m.scoutingLeague);
  const url = (m.scoutingLeague === key ? '' : '?' + params) + '#draft/rookies/scout/' + m.p + '/' + m.year + '/' + m.id;
  return `<section class="scoutSummary" aria-label="Five-year scouting grade">
    <div><strong>Excluding draft capital</strong><a href="${esc(url)}">Top ${Math.min(12, g.count)} ${m.p}s ›</a></div>
    <div><b>${fmtN(g.college, 2)} pts</b><strong>${rank(g.rank)} of ${g.count}</strong><span>With pick ${rank(g.withPick)}</span></div>
    <small>${m.year} class${format} · Five-year grade${g.seasons ? '' : ' · No qualifying seasons'}</small>
    ${g.history ? `<div class="historicRank"><strong>Typical ${rank(g.history.median)}</strong>
      <span>${m.p}1 in ${g.history.first} of ${g.history.count} drafts</span></div>
      <small>Median rank if this grade entered each other ${m.p} class from 2008–26.</small>` : ''}
  </section>`;
}
export function college(m, v) {
  if (m.collegeStats?.unverified)
    return hint('The name on the college box scores conflicts with this draft record. College production is hidden pending review.');
  const summary = gradeSummary(m) + pickChart(m, true);
  if (!m.r.college.length) return summary + hint('No recorded college seasons.');
  const scout = scoutIndex(m.p);
  if (v.metric === scout && v.season == null) {
    const last = m.r.college.findLastIndex(counted);
    if (last >= 0) v.season = last;
  }
  const posList = comparisonIndex()
    .filter((p) => p.p === m.p)
    .sort((a, b) => a.n.localeCompare(b.n));
  const first = m.p === 'TE' ? 'Rounds 1–2' : 'Round 1';
  const cut = m.p === 'TE' || (m.p === 'QB' && (v.qb || key) === '1qb') ? 12 : 24;
  const unit = titleFor(m, v.metric);
  const metric = select(
    'metric',
    'Chart metric',
    modes(m).map((x, i) => [i, x]),
    v.metric,
  );
  const filters = groups
    .filter(([g]) => !['2028', '2029'].includes(g) || ['RB', 'WR'].includes(m.p))
    .map(
      ([g, l]) =>
        `<label><input type="checkbox" data-layer="${g}" ${v.groups.includes(g) ? 'checked' : ''}> ${l}</label>`,
    )
    .join('');
  return `<div class="production"><div>${summary}<div class="section"><h2>${unit}</h2></div>
    <div class="switcher">${metric}<a href="#draft/classes/profiles/${m.p}/${m.year}/${m.id}${v.metric === scout ? '/scout' : ''}">Compare class</a></div>
    ${m.chart.scoutUnavailable ? hint('Scouting chart unavailable for this release. Showing original production.') : ''}
    <div class="switcher"><label>Compare to ${select(
      'band',
      'Reference players',
      [
        ['r1', first + ' ' + m.p + 's'],
        ['hit', 'Top ' + cut + ' ' + m.p + 's'],
      ],
      v.band,
    )}</label></div>
    <div id="agePlot"></div><div class="readout" aria-live="polite" id="pointNote"></div>
    ${v.metric >= scout ? hint(scoutNote(m.p, v.metric, m.chart)) : ''}
    <div class="switcher">${select(
      'seasonPin',
      'Inspect a season',
      m.r.college.map((s, i) => [i, s.season + ' / ' + s.college]),
      v.season ?? m.r.college.length - 1,
    )}</div>
    <details class="fold"><summary>${modes(m)[v.metric]} / compare players</summary>

    <label><input id="showMain" type="checkbox" ${v.hideMain ? '' : 'checked'}> Show ${esc(m.n)}</label>
    <label>Highlight ${select('overlay', 'Highlight player', [['', 'No second player'], ...posList.filter((p) => p.id !== m.id).map((p) => [p.id, p.n + ' (' + p.year + ')'])], v.overlay)}</label>
    <fieldset><legend>Other paths</legend>${filters}</fieldset></details>
    <details class="fold"><summary>Reference values by age</summary>
    ${table(
      ['Age', 'Seasons', '25%', 'Median', '75%', '90%'],
      m.chart.bands[bandKey(m, v)].map((b) =>
        row([b[0], b[1], ...b.slice(2 + v.metric * 4, 6 + v.metric * 4)]),
      ),
      'seasonLog',
    )}</details>
    ${hint('Shading covers the middle half. Solid grey marks the median, dashes the top 10%. Each half-year uses at least eight seasons within six months. ' + (v.metric === scout ? 'Only counted seasons are shown.' : 'Open dots are excluded seasons.'))}
    ${hint((v.band === 'hit' ? '2008–21 picks who reached the top ' + cut + ' by points per game in their first five NFL seasons. ' : '2008–26 NFL picks. ') + (m.p === 'QB' ? 'At least 50 attempts. College rushing includes sacks.' : 'At least five games. Adjusted measures account for opponent strength.'))}
    ${m.p === 'QB' ? gradeFormat() : ''}</div><div>${log(m, v)}</div></div>`;
}
export function pin(m, v, i) {
  v.season = i;
  $('#seasonPin').value = i;
  v.hideMain = false;
  $('#showMain').checked = true;
  chart(m, v);
}
let observer;
export function chart(m, v) {
  const holder = $('#agePlot');
  if (!holder) return;
  const axis = holder.closest('.production');
  axis.querySelector('#seasonPin').onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const i = +e.target.value + (e.key === 'ArrowLeft' ? -1 : 1);
    if (m.r.college[i]) pin(m, v, i);
  };
  observer?.disconnect();
  observer = new ResizeObserver(() => {
    if ($('#agePlot') === holder) draw(holder, m, v);
  });
  observer.observe(holder);
  draw(holder, m, v);
  sheet.querySelectorAll('[data-pin]').forEach(
    (el) =>
      (el.onclick = () => {
        const i = +el.dataset.pin;
        pin(m, v, i);
        sheet.querySelector('[data-year="' + m.r.college[i].season + '"]').open = true;
      }),
  );
}
function draw(holder, m, v) {
  const scout = scoutIndex(m.p);
  const idx = +v.metric,
    offset = 2 + idx * 4,
    band = m.chart.bands[bandKey(m, v)];
  const all = [],
    main = [],
    lines = [],
    ticks = [];
  for (const [id, points] of Object.entries(m.chart.series)) {
    const p = lookup(id),
      mine = id === m.id,
      comparison = id === v.overlay;
    if (mine && v.hideMain) continue;
    if (
      !mine &&
      !comparison &&
      !v.groups.some((g) =>
        p.round ? g.length <= 4 && !g.startsWith('20') && g.includes(p.round) : +g === p.year,
      )
    )
      continue;
    const curve = points
      .filter((r) => r[0] != null && r[1 + idx] != null)
      .map((r) => ({ age: r[0], n: r[1 + idx], i: r.at(-2), ok: r.at(-1), p, mine, comparison }))
      .sort((a, b) => a.age - b.age);
    all.push(...curve);
    if (mine) main.push(...curve);
    lines.push({ mine, comparison, curve });
  }
  const w = Math.max(275, holder.clientWidth),
    height = 250;
  const minAge = Math.min(17.5, ...all.map((q) => q.age)),
    maxAge = Math.max(m.p === 'QB' ? 25 : m.p === 'TE' ? 24 : 23.5, ...all.map((q) => q.age));
  const x = d3.scaleLinear([minAge, maxAge], [39, w - 12]);
  const nums = [...all.map((q) => q.n), ...band.flatMap((b) => [b[offset], b[offset + 3]])];
  const y = d3.scaleLinear([Math.min(...nums, 0), Math.max(...nums, 1)], [height - 42, 13]).nice(4);
  for (const n of y.ticks(4))
    ticks.push(ln(36, y(n), w - 10, y(n)) + txt(31, y(n) + 4, +n.toFixed(2), 'end'));
  for (const a of x.ticks(6)) ticks.push(txt(x(a), height - 24, a));
  const paths = (ps) => ps.map(([a, b]) => x(a).toFixed(2) + ',' + y(b).toFixed(2)).join(' ');
  const trace = (pts, color, width, dash = '') =>
    `<polyline fill="none" points="${paths(pts)}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
  const bandPoints = (k) => band.map((b) => [b[0], b[offset + k]]);
  const mid = trace(bandPoints(1), 'var(--sub)', 1.6) + trace(bandPoints(3), 'var(--sub)', 1, '4 4');
  const region = `<polygon fill="var(--sub)" fill-opacity=".18" points="${paths([...bandPoints(0), ...bandPoints(2).reverse()])}"/>`;
  const ink = colors(m.p);
  const curves = lines
    .sort((a, b) => 2 * a.mine + a.comparison - (2 * b.mine + b.comparison))
    .map(({ mine, comparison, curve }) => {
      const color = mine ? ink : comparison ? 'var(--brand)' : 'var(--sub)';
      const pts = curve.filter((q) => q.ok);
      const parts = [];
      for (const q of pts) {
        if (!parts.length || q.age - parts.at(-1).at(-1)[0] > 1.5) parts.push([]);
        parts.at(-1).push([q.age, q.n]);
      }
      return (
        `<g opacity="${mine || comparison ? 1 : 0.24}">` +
        parts
          .map((pts) => trace(pts, color, mine ? 2.8 : comparison ? 2 : 1, comparison ? '6 3' : ''))
          .join('') +
        curve
          .map((q) =>
            dot(x(q.age), y(q.n), mine || comparison ? 4 : 2, q.ok ? color : 'var(--bg)', color, 1.3),
          )
          .join('') +
        '</g>'
      );
    })
    .join('');
  const selected = main.find((q) => q.i === (v.season ?? m.r.college.length - 1));
  const ring = selected ? dot(x(selected.age), y(selected.n), 8, 'none', 'var(--text)', 1.5) : '';
  holder.innerHTML = `<svg viewBox="0 0 ${w} ${height}" role="img" aria-label="${esc(m.n)} by age, ${esc(modes(m)[idx])}">${ticks.join('')}${region}${mid}${curves}${ring}${txt(w / 2, height - 5, 'Age on Sept 1')}</svg>`;
  function describe(q) {
    if (!q) {
      if (idx === scout && !m.r.college[v.season ?? m.r.college.length - 1]?.counted)
        return 'Excluded season. Select a counted season or switch to a production measure.';
      return 'Age or production missing. See the season log.';
    }
    const b = band.find((b) => b[0] === Math.round(2 * q.age) / 2);
    const read = b
      ? 'Nearest band at ' +
        b[0] +
        ': ' +
        b[offset] +
        ' / ' +
        b[offset + 1] +
        ' / ' +
        b[offset + 2] +
        ' (25%, median, 75%). Top 10% ' +
        b[offset + 3] +
        ' from ' +
        b[1] +
        ' seasons.'
      : 'No band here.';
    return (
      (q.mine ? esc(q.p.n) : compareTo(q.p)) +
      ' / ' +
      (q.mine ? m.r.college[q.i].season + ' / ' : '') +
      'age ' +
      q.age +
      ' / <b>' +
      (idx >= scout ? (idx === scout ? sign(q.n, 2) : fmtN(q.n, 2)) : q.n) +
      '</b>' +
      (q.ok ? '' : ' (excluded)') +
      (idx === scout && m.p === 'RB' && q.mine ? '<br>Full ' + fmtN(m.r.college[q.i].fpp_gp_adj, 2) +
        ' · weighted ' + fmtN(m.chart.scout.weighted[m.id][q.i], 2) + ' per 100 plays' : '') +
      '<br>' +
      read
    );
  }
  $('#pointNote').innerHTML =
    (v.hideMain ? 'Selected player hidden. Tap another path for details.' : describe(selected)) +
    (v.overlay ? '<br>Dashed player line: ' + compareTo(lookup(v.overlay)) : '');
  holder.onclick = (e) => {
    const rect = holder.querySelector('svg').getBoundingClientRect();
    const dist = (q) =>
      Math.hypot(
        x(q.age) - ((e.clientX - rect.left) * w) / rect.width,
        y(q.n) - ((e.clientY - rect.top) * height) / rect.height,
      );
    const hits = all.filter((q) => dist(q) < 21).sort((a, b) => dist(a) - dist(b));
    if (!hits.length) return;
    const q = hits[0];
    if (q.mine) pin(m, v, q.i);
    const ties = hits.filter((t) => Math.abs(dist(t) - dist(q)) < 0.5);
    $('#pointNote').innerHTML = ties.map(describe).join('<br>');
  };
}
