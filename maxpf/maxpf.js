// Read the same deployed run and history as Dynasty Desk.
import { starterNote, hasDraftImpact, draftImpact, draftNote, points, gain } from '../dynasty/scoring.mjs';
const state = { latest: null, history: {}, idx: 0, trend: 'now', weeks: 'week', po: {} };
const $ = (id) => document.getElementById(id);

async function getJSON(name) {
  const response = await fetch('data/' + name, { cache: 'no-store' });
  if (!response.ok) throw new Error(name + " didn't load");
  return response.json();
}

const odds = (p) => p == null ? '—' : (100 * p).toFixed(1) + '%';
const pct = (p) => (p == null ? '—' : p >= 0.995 ? '>99%' : p >= 0.005 ? `${Math.round(p * 100)}%` : p > 0 ? '<1%' : '0%');
const num = (x) => (x == null ? '—' : Math.round(x).toLocaleString('en-US'));
const total = (n, weeks) => points(n) + (n != null && weeks > 0 ? `<small>${points(Math.round(n * 10 / weeks) / 10)}/wk</small>` : '');
const signed = (x) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(Math.round(x)).toLocaleString('en-US')}`);
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function table(el, cols, rows, me) {
  const head = `<thead><tr>${cols.map((c) => `<th scope="col">${c.key ? `<button type="button">${c.h}</button>` : c.h}</th>`).join('')}</tr></thead>`;
  const body = rows.map((r) => `<tr class="${r.i === me ? 'me' : ''}">${cols.map((c) => `<td>${c.f(r)}</td>`).join('')}</tr>`).join('');
  el.innerHTML = `${head}<tbody>${body}</tbody>`;
  if (!cols.some(c => c.key)) return;
  const headers = el.tHead.rows[0].cells;
  const items = rows.map((r, i) => ({ r, tr: el.tBodies[0].rows[i] }));
  cols.forEach(({ key }, i) => {
    if (!key) return;
    const th = headers[i];
    if (key === 'exp_pick') th.setAttribute('aria-sort', 'ascending');
    th.firstElementChild.onclick = () => {
      const asc = th.getAttribute('aria-sort') === 'descending' ||
        (!th.hasAttribute('aria-sort') && key === 'exp_pick');
      el.querySelector('[aria-sort]')?.removeAttribute('aria-sort');
      th.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
      // Match Dynasty Desk's original team order on ties, even after another sort.
      items.sort(({ r: a }, { r: b }) =>
        a[key] == null || b[key] == null ? Number(a[key] == null) - Number(b[key] == null)
          : (asc ? 1 : -1) * (a[key] - b[key]) || a.i - b.i);
      el.tBodies[0].append(...items.map(({ tr }) => tr));
    };
  });
}

function grid(el, L, block) {
  const order = [...block.rows].sort((a, b) => a.exp_pick - b.exp_pick);
  const T = L.teams.length;
  const head = `<thead><tr><th scope="col">Team</th>${Array.from({ length: T }, (_, k) => `<th scope="col">${k + 1}</th>`).join('')}</tr></thead>`;
  const body = order.map((r) => {
    const cells = block.probs[r.i].map((p) => (p >= 0.005
      ? `<td style="background: rgba(var(--blue), ${(0.05 + 0.35 * p).toFixed(2)})">${pct(p)}</td>` : '<td></td>')).join('');
    return `<tr class="${r.i === L.me ? 'me' : ''}"><td>${esc(r.team)}</td>${cells}</tr>`;
  }).join('');
  el.innerHTML = `${head}<tbody>${body}</tbody>`;
}

// "1, 2" or "1–4": rounds as short runs
function rounds(rs) {
  const out = [];
  for (let i = 0; i < rs.length;) {
    let j = i;
    while (j + 1 < rs.length && rs[j + 1] === rs[j] + 1) j += 1;
    out.push(j - i >= 2 ? `${rs[i]}–${rs[j]}` : rs.slice(i, j + 1).join(', '));
    i = j + 1;
  }
  return out.join(', ');
}

function you(el, block, me, year) {
  const m = block.mine;
  const r = me == null ? null : block.rows.find((x) => x.i === me);
  if (!m || !r) { el.innerHTML = ''; return; }
  const own = m.own_1st_owner ? ` <b>${esc(m.own_1st_owner)}</b> owns your first.` : '';
  const line = `<p class="yourline"><b>${esc(r.team)} in ${year}</b><br>Playoffs ${odds(r.playoffs)}, title ${odds(r.title)}. Average slot ${r.exp_pick.toFixed(1)}.${own}</p>`;
  if (!m.picks.length) { el.innerHTML = `${line}<p class="sub">You don't own a pick in this draft.</p>`; return; }
  // one row per team the picks came from (in a linear draft a team's slot is the same every round)
  const groups = [];
  m.picks.forEach((p) => {
    const g = groups.find((q) => q.from === p.from && q.exp === p.exp && q.p1 === p.p1 && q.top3 === p.top3);
    if (g) g.rounds.push(p.round); else groups.push({ ...p, rounds: [p.round] });
  });
  groups.sort((a, b) => a.rounds[0] - b.rounds[0] || a.exp - b.exp);
  const rows = groups.map((g) => `<tr class="${g.rounds[0] === 1 ? 'first' : ''}"><td>${g.own ? 'Your own' : esc(g.from)}</td>`
    + `<td>${rounds(g.rounds)}</td><td>${g.exp.toFixed(1)}</td><td>${pct(g.p1)}</td><td>${pct(g.top3)}</td></tr>`).join('');
  el.innerHTML = `${line}<div class="tablewrap"><table class="mine"><thead><tr><th scope="col">Picks from</th><th scope="col">Rounds</th>`
    + `<th scope="col">Avg pick</th><th scope="col">Pick 1</th><th scope="col">Top 3</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Keep saved title forecasts in their original units until a new simulation uses payout prices.
function boardValue(L, x) {
  return L.board_unit === 'payout37' ? '$' + Math.round(3700 * x).toLocaleString('en-US') : (100 * x).toFixed(1) + '%';
}

function impact(L) {
  const rows = !L.next?.error && L.next?.rows?.filter(hasDraftImpact);
  $('draft-impact').hidden = !rows?.length;
  if (!rows?.length) return;
  $('impact-heading').textContent = `${L.season + 1} draft impact`;
  $('impact-note').textContent = draftNote;
  const team = $('impact-team');
  team.replaceChildren(...rows.map((r) => new Option(r.team, r.i, false, r.i === L.me)));
  const show = () => { $('impact-scores').innerHTML = draftImpact(rows[team.selectedIndex]); };
  team.onchange = show;
  show();
}

function render() {
  const L = state.latest.leagues[state.idx];
  const key = L.slots?.includes('superflex') ? 'sf' : '1qb';
  office.sync(key);
  $('rookies').href = office.link('desk', 'draft/rookies');
  $('reach').href = office.link('desk', 'draft/odds');
  $('fit').href = office.link('desk', 'draft/odds/fit');
  $('meta').textContent = L.updated ? `Week ${L.last_scored} results. Data from ${when(L.updated)}.${state.latest.recomputed ? ' Recalculated ' + state.latest.recomputed + ' using that snapshot.' : ''}` : '';
  const err = $('league-error');
  err.hidden = !L.error;
  err.textContent = L.error ? `Couldn't refresh ${when(L.error_at)} (${L.error}). ${L.now ? 'Showing the last good numbers.' : ''}` : '';
  if (!L.now) { $('outlook').innerHTML = ''; ['now', 'next', 'trend'].forEach((s) => { $(s).hidden = true; }); return; }
  ['now', 'next', 'trend'].forEach((s) => { $(s).hidden = false; });

  // this season
  $('now-h').textContent = `${L.season + 1} rookie draft`;
  const left = L.reg_left || [];
  $('now-sub').textContent = (left.length
    ? `Actuals through week ${L.last_scored}. Weeks ${left[0]}–${left[left.length - 1]} and the playoffs simulated ${L.sims.toLocaleString('en-US')} times.`
    : `Regular season complete. Playoffs simulated ${L.sims.toLocaleString('en-US')} times.`)
    + ` ${L.playoff_teams} playoff teams. Non-playoff teams pick first, lowest MaxPF first. Playoff finish sets the other slots.${(L.notes || []).length ? ' ' + L.notes.join(' ') : ''}`;
  const upcoming = !L.next?.error && L.next?.rows?.find(r => r.i === L.me);
  $('outlook').innerHTML = upcoming
    ? `<div class="forecast"><div><strong>${esc(upcoming.team)}</strong><span>${L.season + 1} outlook before trades</span></div>
         <div><strong>${odds(upcoming.playoffs)}</strong><span>Playoffs</span></div>
         <div><strong>${odds(upcoming.title)}</strong><span>Title</span></div></div>`
    : '';
  you($('now-you'), L.now, L.me, L.season);
  const owned = L.now.rows.some((r) => r.owner_1st);
  table($('now-table'), [
    { h: 'Team', f: (r) => esc(r.team) },
    { h: 'Avg pick', f: (r) => r.exp_pick.toFixed(1) },
    { h: 'Pick 1', f: (r) => pct(r.p1) },
    { h: 'Top 3', f: (r) => pct(r.top3) },
    { h: 'Playoffs', f: (r) => odds(r.playoffs) },
    { h: 'Projected MaxPF', f: (r) => num(r.proj) },
    { h: '80% range', f: (r) => `<span class="muted">${num(r.lo)}–${num(r.hi)}</span>` },
    { h: 'So far', f: (r) => num(r.banked) },
    { h: 'Record', f: (r) => esc(r.record) },
    ...(owned ? [{ h: '1st owned by', f: (r) => esc(r.owner_1st || '') }] : []),
  ], [...L.now.rows].sort((a, b) => a.exp_pick - b.exp_pick), L.me);
  grid($('now-grid'), L, L.now);
  board(L);
  tank(L, 'now');
  scenarios(L);
  weeks(L);

  // next season
  const N = L.next || {};
  $('next-h').textContent = `${L.season + 2} rookie draft`;
  impact(L);
  if (N.error || !N.rows) {
    $('next-sub').textContent = `Next season couldn't be projected${N.error ? `: ${N.error}` : ''}.`;
    ['next-you', 'next-table', 'next-grid'].forEach((id) => { $(id).innerHTML = ''; });
  } else {
    const starters = N.rows.some((r) => Number.isFinite(r.starter_pf));
    $('next-sub').textContent = `${L.season + 1} before trades. ${N.note || ''} `
      + (starters ? starterNote(N) +
        (L.reg_end > 0 ? `Totals cover ${L.reg_end} regular-season weeks. ` : '') : '')
      + 'The order can still change.';
    you($('next-you'), N, L.me, L.season + 1);
    const far = L.season + 3;
    const rights = L.pick_owners?.filter(p => p.season === far);
    if (rights?.length && L.me != null) {
      const owned = rights.filter(p => p.owner === L.me).map(p =>
        'R' + p.round + (p.from === L.me ? '' : ' from ' + esc(L.teams[p.from])));
      $('next-you').insertAdjacentHTML('beforeend',
        `<p class="sub"><b>${far} picks</b> · ${owned.join(', ') || 'None owned'}. Generic class, no slot forecast yet.</p>`);
    }
    const owned2 = N.rows.some((r) => r.owner_1st);
    table($('next-table'), [
      { h: 'Team', f: (r) => esc(r.team) },
      ...(starters ? [
        { h: 'Starter PF', key: 'starter_pf', f: (r) => total(r.starter_pf, L.reg_end) },
        { h: 'MaxPF', key: 'proj', f: (r) => total(r.proj, L.reg_end) },
      ] : []),
      { h: 'Avg pick', key: 'exp_pick', f: (r) => r.exp_pick.toFixed(1) },
      { h: 'Pick 1', f: (r) => pct(r.p1) },
      { h: 'Top 3', f: (r) => pct(r.top3) },
      { h: 'Playoffs', f: (r) => odds(r.playoffs) },
      ...(!starters ? [{ h: 'Projected MaxPF', key: 'proj', f: (r) => num(r.proj) }] : []),
      { h: 'MaxPF 80% range', f: (r) => `<span class="muted">${num(r.lo)}–${num(r.hi)}</span>` },
      { h: 'vs league', f: (r) => signed(r.vs_league) },
      ...(N.rows.some((r) => r.rookies != null) ? [{ h: 'MaxPF from rookies', f: (r) => gain(r.rookies) }] : []),
      ...(owned2 ? [{ h: '1st owned by', f: (r) => esc(r.owner_1st || '') }] : []),
    ], [...N.rows].sort((a, b) => a.exp_pick - b.exp_pick), L.me);
    grid($('next-grid'), L, N);
  }
  tank(L, 'next');
  // rookies for your roster: what each would add to your next season
  const F = (N && !N.error && N.for_me) || {};
  const tiny = (x) => Math.abs(x) < 0.0015;             // a sim or two out of 2,000: no real change
  const FM = [...(F.rows || [])].sort((a, b) =>
    (L.board_unit === 'payout37' ? (b.model_title ?? -1) - (a.model_title ?? -1) : 0) ||
    ((tiny(b.title) ? 0 : b.title) - (tiny(a.title) ? 0 : a.title))
    || (b.maxpf - a.maxpf) || (a.board - b.board));
  $('forme-h').style.display = FM.length ? '' : 'none';
  $('forme-sub').textContent = FM.length
    ? `What each rookie would add to ${L.teams[L.me]}'s ${L.season + 1} title odds and MaxPF if you drafted him, given your roster `
      + `(with no rookie: ${pct(F.title0)} and ${num(F.maxpf0)}). His first season comes from his position and projected NFL draft `
      + `range, so players in the same range tie. Small title differences in ${num(Math.min(L.sims, 2000))} paired seasons can be noise. `
      + (L.board_unit === 'payout37'
        ? 'Sorted by lifetime prices saved with this simulation. Run $ can differ from current Dynasty Desk prices. We discount each year after the first at 8%. The title and MaxPF changes cover next season only. Title change is in percentage points.'
        : 'The five-year column shows the earlier title estimate on an average '
      + 'team over his first five seasons, each after the first counting 8% less (10% is a tenth of a title), for comparison.')
    : '';
  if (FM.length) {
    table($('forme-table'), [
      { h: 'Player', f: (r) => esc(r.player) },
      { h: 'Pos', f: (r) => esc(r.pos) },
      { h: L.board_unit === 'payout37' ? 'Run $' : 'Title odds, 5 yrs', f: (r) => (r.model_title != null ? boardValue(L, r.model_title) : '—') },
      { h: 'Consensus', f: (r) => r.board },
      { h: 'Proj NFL pick', f: (r) => Math.round(r.nfl_pick) },
      { h: 'Title change (pp)', f: (r) => (tiny(r.title) ? '<span class="muted">≈0</span>'
        : `${r.title < 0 ? '−' : '+'}${Math.abs(r.title * 100).toFixed(2)} pp`) },
      { h: 'MaxPF change', f: (r) => signed(r.maxpf) },
    ], FM, -1);
  } else {
    $('forme-table').innerHTML = '';
  }

  // trend
  trend(L);

  // check against Sleeper
  const ck = L.check || {};
  const rows = ck.rows || [];
  const exact = rows.filter((r) => Math.abs(r.gap) <= 0.5).length;
  const avg = rows.length ? rows.reduce((a, r) => a + r.sleeper, 0) / rows.length : 0;
  const lead = "Check: rebuilding each team's best weekly lineups from Sleeper's player points";
  $('check').textContent = !ck.weeks || !rows.length ? '' : exact === rows.length
    ? `${lead} matches Sleeper's Max PF for every team over ${ck.weeks} weeks.`
    : ck.max_gap <= 0.01 * avg
      ? `${lead} matches Sleeper's Max PF for ${exact} of ${rows.length} teams over ${ck.weeks} weeks, and the rest are within `
        + `${ck.max_gap} points. The projections start from Sleeper's own Max PF either way.`
      : `${lead} differs from Sleeper's Max PF by up to ${ck.max_gap} points over ${ck.weeks} weeks, so the lineup or IR/taxi rules `
        + "may not match Sleeper's. The projections still start from Sleeper's own Max PF.";
}

// Who's likely there at your picks in the coming rookie draft (latest.json's now.board, from maxpf/board.py in
// colinpating/MaxPF): each simulated draft order played out pick by pick, the other teams by the consensus of rookie
// rankings and mocks, you by the NFL prospect model's board.
const overall = (o, T) => { const k = Math.round(o) - 1; return `${Math.floor(k / T) + 1}.${String((k % T) + 1).padStart(2, '0')}`; };
const ROUND = { 1: '1st', 2: '2nd', 3: '3rd' };

function board(L) {
  const B = L.now && L.now.board;
  const box = $('board');
  if (!B || !B.picks || !B.picks.length || L.me == null) { box.hidden = true; return; }
  box.hidden = false;
  const T = L.teams.length;
  const hasTradeBack = B.picks.some((p) => p.fav_if_available);
  $('board-sub').textContent = `In ${B.n.toLocaleString('en-US')} simulations of the ${B.season} draft, you take the highest remaining player by `
    + (L.board_unit === 'payout37' ? 'lifetime draft dollars for your league, discounted 8% annually after entry. Run $ shows the saved price. Check Dynasty Desk for current prices. ' : 'five-year title value for your league. ')
    + 'Ranks here cover players with a consensus rank. Other teams use shuffled public rankings'
    + (B.nfl_adjusted ? ' adjusted for projected NFL draft position. ' : '. ')
    + 'Usually goes and 80% there by assume everyone drafts like your opponents.'
    + (hasTradeBack ? ' Trade-back odds keep the picks already made and use the same opponent rules for intervening picks.' : '');
  $('board-picks').innerHTML = B.picks.map((P) => {
    const fav = P.rows.find((r) => r.player === P.fav) || null;
    const bits = [];
    if (P.fav) {
      bits.push(`You take <b>${esc(P.fav)}</b> in ${pct(P.fav_share)} of simulations.`);
      const later = [2, 4].flatMap((d) => {
        const estimate = P.fav_if_available?.[d];
        if (!estimate?.n || !Number.isFinite(estimate.p)) return [];
        return [`<b>${pct(estimate.p)}</b> after ${d} picks (${num(estimate.n)} drafts)`];
      });
      if (later.length) bits.push(`If he’s available here and you trade back, his chance of lasting is ${later.join(' or ')}.`);
    }
    if (fav) {
      const up = P.rows.find((r) => r.model_rank != null && fav.model_rank != null && r.model_rank < fav.model_rank && r.avail < 0.35);
      if (up) bits.push(`The model ranks <b>${esc(up.player)}</b> No. ${up.model_rank}. He reaches this pick in ${pct(up.avail)} of drafts.`);
    }
    const rows = P.rows.map((r) => `<tr class="${r.player === P.fav ? 'fav' : ''}"><td>${esc(r.player)} <span class="muted">${esc(r.pos)}</span></td>`
      + `<td>No. ${r.model_rank ?? '—'}</td><td>${r.model_title != null ? boardValue(L, r.model_title) : '—'}</td>`
      + `<td>No. ${r.consensus}</td><td>${esc(r.goes)}</td><td>${esc(r.sure)}</td><td>${pct(r.avail)}</td><td>${pct(r.took)}</td></tr>`).join('');
    const head = `<div class="pk-head"><b>${overall(P.exp, T)}</b><span>${P.own ? 'Your own' : `${esc(P.from)}&rsquo;s`} ${ROUND[P.round] || `${P.round}th`}</span>`
      + `<span class="muted">lands ${esc(P.range[0])}${P.range[1] !== P.range[0] ? `&ndash;${esc(P.range[1])}` : ''}</span></div>`;
    const tbl = '<div class="tablewrap"><table><thead><tr><th scope="col">Player</th><th scope="col">Rank</th><th scope="col">' + (L.board_unit === 'payout37' ? 'Run $' : 'Title odds') + '</th>'
      + '<th scope="col">Consensus</th><th scope="col">Usually goes</th><th scope="col">80% there by</th><th scope="col">At your pick</th>'
      + `<th scope="col">You take him</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    const inner = `${head}<p class="sub">${bits.join(' ')}</p>${tbl}`;
    return P.round <= 2 ? `<div class="pk">${inner}</div>`
      : `<details class="pk"><summary>${head}</summary><p class="sub">${bits.join(' ')}</p>${tbl}</details>`;
  }).join('');
}

// Tank or contend (latest.json's now.tank and next.tank, from maxpf/tank.py in colinpating/MaxPF): each of your players
// sold on his own, then a ladder selling them together, cheapest for your real lineup first.
const f1 = (x) => (x == null ? '—' : (Math.abs(x) < 0.05 ? '0.0' : x.toFixed(1)));
const sg1 = (x) => (x == null ? '—' : Math.abs(x) < 0.05 ? '0.0' : `${x > 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`);
const neg = (x) => (Math.round(x) === 0 ? '0' : `−${num(x)}`);
const sgn2 = (x) => (Math.abs(x) < 0.005 ? '0.00' : `${x > 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`);
const pm = (x, se) => `${sg1(x)}<span class="muted"> ±${(2 * se).toFixed(1)}</span>`;

function tank(L, which) {
  const blk = which === 'now' ? L.now : (L.next || {});
  const K = blk && blk.tank;
  const box = $(`${which}-tank`);
  if (!K || !K.base || L.me == null) { box.hidden = true; return; }
  box.hidden = false;
  const T = L.teams.length, B = K.base, lad = K.ladder || [], yr = K.season - 1;
  const baseline = blk.rows.find(r => r.i === L.me);
  const title = baseline?.title == null ? f1(B.title) : (100 * baseline.title).toFixed(1);
  $(`${which}-tank-h`).textContent = `Tank or contend ${which === 'now' ? 'this season' : yr}`;
  const owned = K.owned.map((p) => `${p.own ? 'your own' : `${esc(p.from)}&rsquo;s`} ${ROUND[p.round] || `${p.round}th`}`);
  const away = (K.own_elsewhere || []).map((p) => `your ${ROUND[p.round] || `${p.round}th`} belongs to <b>${esc(p.owner)}</b>`);
  if (K.basis !== 'five-season-all-prizes' || !K.valued) {
    $(`${which}-tank-body`).textContent = 'Waiting for a full payout simulation with current pick prices.';
    return;
  }
  const dollars = x => Number.isFinite(x) ? (x < 0 ? '−' : '') + '$' + num(Math.abs(x)) : '—';
  const full = lad.at(-1);
  const out = [`<p class="sub">What would removing players cost in ${yr}? Only a roster change lowers MaxPF. Benching a player doesn’t.</p>`];
  if (full) {
    const change = full.prizes - B.prizes;
    out.push(`<p class="yourline">Removing ${lad.length} players moves your projected slot from ${overall(B.exp_pick,T)} to ${overall(full.exp_pick,T)}. Your ${K.season} picks change by ${dollars(full.gain_cash)} in projected value. Expected prizes go from ${dollars(B.prizes)} to ${dollars(full.prizes)}. Title odds go from ${title}% to ${f1(full.title)}%.</p>`);
    out.push(`<p>That leaves ${dollars(full.gain_cash+change)} before replacing future production${Number.isFinite(full.later_sold) ? ' ('+dollars(full.later_sold*37)+' for priced players)' : ''}. No trade return or gain to another roster is modeled. This cannot tell you whether to rebuild.</p>`);
    const awards = [['First ($3,700)','place1'],['Second ($1,250)','place2'],['Third ($500)','place3'],['Weekly high ($40)','weekly']];
    out.push('<table><thead><tr><th>Expected prizes</th><th>Keep</th><th>Remove</th></tr></thead><tbody>' +
      awards.map(([label,k])=>`<tr><td>${label}</td><td>${dollars(B.awards[k])}</td><td>${dollars(full.awards[k])}</td></tr>`).join('')+'</tbody></table>');
  }
  out.push(`<p>Weekly highs count remaining regular-season weeks only. Ties split $40. Each pick counts five career-adjusted seasons from entry, discounted 8% a year to 2027. Pick values are forecasts, not cash offers.</p>
    <p>Owned picks in ${K.season}: ${owned.join(', ') || 'none'}. ${away.join('. ')}</p>`);
  const show = (label, rows) => {
    if (!rows.length) return;
    out.push(`<details><summary>${label}</summary><p>Each row compares with keeping everyone. Future value covers priced seasons after ${yr}. Check the return before selling.</p>
    <div class="tablewrap"><table class="tankt"><thead><tr><th>Remove</th><th>Pick gain</th><th>Prize cost</th><th>Future value</th><th>MaxPF lost</th><th>Starts lost (pts)</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><td>${esc(r.add||r.player)}</td><td>${dollars(r.gain_cash)}</td><td>${dollars(B.prizes-r.prizes)}</td><td>${(r.later_sold??r.later)==null?'—':dollars(37*(r.later_sold??r.later))}</td><td>${num(r.maxpf_cut??r.maxpf)}</td><td>${num(r.pf_cut??r.pf)}</td></tr>`).join('')}</tbody></table></div></details>`);
  };
  show('Remove one at a time', K.rows);
  show('Remove each player plus everyone above', lad);
  if (K.skip_waivers) show('Skip waiver additions', [{...K.skip_waivers, player:'Waivers'}]);
  $(`${which}-tank-body`).innerHTML = out.join('');
}

// Playoff race and scenarios (latest.json's `scenarios`, from tools/publish.py and maxpf/report.py): the standings
// as they stand, then for one team in the hunt each way its own games can go, how often and its playoff chance then,
// and under each the other games that move that chance most. Ties in the standings go to points for, as in Sleeper.
const pts = (x) => (x == null ? '—' : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

function scenarios(L) {
  const S = L.scenarios;
  const box = $('po');
  if (!S || !S.standings || !S.games) { box.hidden = true; return; }
  box.hidden = false;
  const G = S.games;
  const name = (i) => esc(L.teams[i]);
  const live = S.live;
  const P = L.playoff_teams;

  // the standings
  const cols = ['<th scope="col">Team</th>', '<th scope="col">Record</th>', '<th scope="col" title="Points for: breaks ties">PF</th>',
    ...(live ? [`<th scope="col">Wk ${live} so far</th>`] : []), '<th scope="col" class="who">Still to play</th>', '<th scope="col">Playoffs</th>'];
  const body = S.standings.map((r, n) => {
    const left = r.left.map((x) => `wk ${x.week} <b>${name(x.opp)}</b>`).join(', ');
    const cut = !S.divisions && n === P - 1 && n < S.standings.length - 1;
    return `<tr class="${[r.i === L.me ? 'me' : '', cut ? 'cut' : ''].join(' ').trim()}"><td>${name(r.i)}</td><td>${esc(r.record)}</td>`
      + `<td>${pts(r.pf)}</td>${live ? `<td>${pts(r.now)}</td>` : ''}<td class="left">${left || '—'}</td><td>${odds(r.playoffs)}</td></tr>`;
  }).join('');
  $('po-stand').innerHTML = `<thead><tr>${cols.join('')}</tr></thead><tbody>${body}</tbody>`;
  const sb = [`In Sleeper's order: wins, then points for (PF), which breaks ties. The top ${P} make the playoffs`
    + (S.divisions ? ', division winners first.' : ' (the line).')];
  if (live) sb.push(`Record and PF are through week ${L.last_scored}; week ${live} so far counts its starters whose games are over.`);
  if (S.median) sb.push('Each week also counts a win or loss against the league median.');
  $('po-stand-sub').textContent = sb.join(' ');

  // one team's scenarios: teams in the hunt, and yours either way
  const hunt = S.standings.map((r) => r.i).filter((i) => S.teams[i] || i === L.me);
  const sel = $('po-team');
  let t = state.po[L.id];
  if (!hunt.includes(t)) t = hunt.includes(L.me) ? L.me : hunt[0];
  sel.innerHTML = hunt.map((i) => `<option value="${i}"${i === t ? ' selected' : ''}>${name(i)}</option>`).join('');
  sel.onchange = () => { state.po[L.id] = Number(sel.value); scenarios(L); };
  const T = S.teams[t];
  const row = L.now.rows.find((r) => r.i === t);
  if (!T) {
    $('po-head').innerHTML = `<b>${name(t)}</b>: ${row && row.playoffs >= 0.5 ? 'in the playoffs' : 'out of the playoffs'} in every simulation.`;
    ['po-own', 'po-sub'].forEach((id) => { $(id).textContent = ''; });
    $('po-rows').innerHTML = '';
    return;
  }
  $('po-head').innerHTML = `<b>${name(t)}</b>: playoffs ${odds(T.p)}${row ? ` (${esc(row.record)} now)` : ''}.`;
  const opp = (g) => (G[g].a === t ? G[g].b : G[g].a);
  const own = T.own.map((g) => {
    const x = G[g];
    let s = `wk ${x.week} vs ${name(opp(g))}`;
    if (x.live) {
      const [me, them, ml, tl] = x.a === t ? [x.live.a, x.live.b, x.live.a_left, x.live.b_left] : [x.live.b, x.live.a, x.live.b_left, x.live.a_left];
      const plural = (k) => `${k} starter${k === 1 ? '' : 's'}`;
      s += !ml && !tl ? ` (every starter has played: ${me > them ? 'won' : me < them ? 'lost' : 'tied'} ${pts(me)}–${pts(them)})`
        : ` (under way: ${pts(me)}–${pts(them)}, ${ml === tl ? `${plural(ml)} left on each side` : `${plural(ml)} left against ${tl}`})`;
    }
    return s;
  });
  $('po-own').innerHTML = own.length ? `Games left: ${own.join('; ')}.` : '';
  const what = (r) => (r.path
    ? r.path.map((won, j) => `${won ? 'Win' : 'Lose'} wk ${G[T.own[j]].week}`).join(' / ')
    : `Win ${r.wins} of ${r.of}`);
  $('po-rows').innerHTML = T.rows.map((r) => {
    const games = r.games.map((s) => {
      const x = G[s.g];
      const [good, bad, pg, pb] = s.p_a >= s.p_b ? [x.a, x.b, s.p_a, s.p_b] : [x.b, x.a, s.p_b, s.p_a];
      return `<tr><td>${x.week}</td><td class="who">${name(good)}</td><td class="who">${name(bad)}</td><td>${pct(pg)}</td><td>${pct(pb)}</td></tr>`;
    }).join('');
    const tbl = games ? '<div class="tablewrap"><table><thead><tr><th scope="col">Wk</th><th scope="col" class="who">Root for</th>'
      + `<th scope="col" class="who">Over</th><th scope="col">If they win</th><th scope="col">If not</th></tr></thead><tbody>${games}</tbody></table></div>` : '';
    return `<div class="path${t === L.me ? ' mine' : ''}"><div class="path-head"><span class="what">${what(r)}</span>`
      + `${r.record ? `<span>${esc(r.record)}</span>` : ''}<span class="odds"><b>${odds(r.p)}</b> playoffs</span>`
      + `<span class="muted">${pct(r.share)} of simulations</span></div>${tbl}</div>`;
  }).join('');
  const bits = [`Each box is one way ${L.teams[t]}'s own games can go: its final record, its playoff chance then, and how often it`
    + ` happens in the ${L.sims.toLocaleString('en-US')} simulated seasons.`];
  if (T.rows.some((r) => r.games.length)) {
    bits.push('Under it, the other games that move that chance most: the playoff chance if the team to root for wins, and if it loses.');
  }
  bits.push('Close races come down to points for, so a win can still miss and a loss can still get in.');
  if (T.other >= 0.0005) bits.push(`Other ways, too rare to show: ${pct(T.other)} of simulations.`);
  $('po-sub').textContent = bits.join(' ');
}

// MaxPF by week, by team: weeks played rebuilt from Sleeper's player points, weeks left the simulations' average
// (latest.json's `weekly`, from tools/publish.py). Three views: each week, the season total so far, the rank in the week.
const WEEK_VIEWS = [['week', 'Each week'], ['total', 'Season total'], ['rank', 'Rank in the week']];

function weeks(L) {
  const W = L.weekly;
  const box = $('weeks');
  if (!W || !W.weeks || !W.weeks.length || !W.maxpf) { box.hidden = true; return; }
  box.hidden = false;
  const view = state.weeks;
  const sw = $('weeks-switch');
  sw.innerHTML = WEEK_VIEWS.map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${view === k}">${t}</button>`).join('');
  sw.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { state.weeks = b.dataset.k; weeks(L); }));

  const played = new Set(W.played || []);
  const k = (W.played || []).length;
  const nw = W.weeks.length;
  const row = Object.fromEntries(L.now.rows.map((r) => [r.i, r]));
  // season total: weeks played add up; weeks left run on from Sleeper's own total, as the pick odds do
  const vals = W.maxpf.map((r, i) => {
    if (view !== 'total') return r.slice();
    let s = 0;
    return r.map((v, j) => { if (j === k) s = row[i] ? row[i].banked : s; s += v; return s; });
  });
  if (view === 'rank') {
    for (let j = 0; j < nw; j += 1) {
      const order = W.maxpf.map((r, i) => [r[j], i]).sort((a, b) => b[0] - a[0]);
      order.forEach(([, i], n) => { vals[i][j] = n + 1; });
    }
  }
  const tots = W.maxpf.map((_, i) => [row[i] ? row[i].banked : null, row[i] ? row[i].proj : null]);
  // shading: darker = more MaxPF, compared within each column
  const shade = (col, v, lowIsMore) => {
    const lo = Math.min(...col), hi = Math.max(...col);
    let f = hi > lo ? (v - lo) / (hi - lo) : 0.5;
    if (lowIsMore) f = 1 - f;
    return `background: rgba(var(--blue), ${(0.05 + 0.35 * f).toFixed(2)})`;
  };
  const colW = Array.from({ length: nw }, (_, j) => vals.map((r) => r[j]));
  const colT = [0, 1].map((c) => tots.map((t) => t[c] ?? 0));
  const fmt = (v) => (view === 'rank' ? String(v) : num(v));
  const head = '<thead><tr><th scope="col">Team</th>'
    + W.weeks.map((w) => `<th scope="col" class="${played.has(w) ? '' : 'proj'}" title="Week ${w}${played.has(w) ? '' : w === W.live ? ', under way' : ', projected'}">`
      + `${w}${w === W.live ? '<span class="lv">live</span>' : ''}</th>`).join('')
    + '<th scope="col" class="tot">So far</th><th scope="col">Proj</th></tr></thead>';
  const order = W.maxpf.map((_, i) => i).sort((a, b) => (row[a] ? row[a].proj : 0) - (row[b] ? row[b].proj : 0));
  const body = order.map((i) => {
    const cells = W.weeks.map((w, j) => `<td class="${played.has(w) ? '' : 'proj'}" style="${shade(colW[j], vals[i][j], view === 'rank')}"`
      + ` title="${esc(L.teams[i])}, week ${w}${played.has(w) ? '' : w === W.live ? ' (under way)' : ' (projected)'}: ${num(W.maxpf[i][j])} MaxPF">${fmt(vals[i][j])}</td>`).join('');
    const t = tots[i].map((v, c) => `<td class="${c === 0 ? 'tot' : ''}" style="${v == null ? '' : shade(colT[c], v, false)}">${num(v)}</td>`).join('');
    return `<tr class="${i === L.me ? 'me' : ''}"><td>${esc(L.teams[i])}</td>${cells}${t}</tr>`;
  }).join('');
  $('weeks-table').innerHTML = `${head}<tbody>${body}</tbody>`;

  const bits = [];
  if (k) bits.push("Weeks played: the best lineup each team could have set, rebuilt from Sleeper's player points.");
  if (k < nw) bits.push('Weeks in grey italics are projected: the average simulated week, byes and injuries included.');
  if (W.live) bits.push(`Week ${W.live} is under way: games already over count as scored, the rest is simulated.`);
  if (view === 'total' && k && k < nw) bits.push("Projected weeks run on from Sleeper's own total, as the pick odds do.");
  if (view === 'rank') bits.push("1 is the league's highest MaxPF that week.");
  bits.push('Darker is more MaxPF, compared within each column. Lowest projected MaxPF first.');
  const off = k ? ((L.check || {}).rows || []).filter((r) => Math.abs(r.gap) >= 0.5) : [];
  if (off.length) {
    bits.push(`Rebuilt weeks don't add up exactly to Sleeper's total for ${off.map((r) => `${r.team} (${r.gap > 0 ? '+' : '−'}${Math.abs(r.gap).toFixed(1)})`).join(', ')}.`);
  }
  $('weeks-sub').textContent = bits.join(' ');
}

function trend(L) {
  const H = (state.history[L.id] || []).filter((s) => s[state.trend]);
  const el = $('trend-chart');
  const which = state.trend === 'now' ? `${L.season + 1}` : `${L.season + 2}`;
  const toggle = `<div class="seg" role="group" aria-label="Which draft">${[['now', `${L.season + 1} draft`], ['next', `${L.season + 2} draft`]]
    .map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${state.trend === k}">${t}</button>`).join('')}</div>`;
  if (H.length < 2) {
    $('trend-sub').textContent = `Expected pick in the ${which} draft after each Tuesday refresh. It fills in week by week (${H.length} so far).`;
    el.innerHTML = toggle;
  } else {
    $('trend-sub').textContent = `Expected pick in the ${which} draft after each refresh${L.me != null ? '; yours in yellow' : ''}.`;
    const T = L.teams.length, W = 420, Hh = 280, pl = 26, pr = 74, pt = 10, pb = 26;   // close to a phone's width, so text stays readable
    const x = (i) => pl + (i * (W - pl - pr)) / (H.length - 1);
    const y = (v) => pt + ((v - 1) * (Hh - pt - pb)) / (T - 1);
    let svg = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Expected pick over time">`;
    for (let k = 1; k <= T; k += (T > 8 ? 2 : 1)) {
      svg += `<line x1="${pl}" x2="${W - pr}" y1="${y(k)}" y2="${y(k)}" stroke="var(--rule)" stroke-width="1"/>`
        + `<text x="${pl - 6}" y="${y(k) + 4}" fill="var(--slate)" font-size="12" text-anchor="end">${k}</text>`;
    }
    H.forEach((s, i) => {
      if (H.length <= 6 || i % Math.ceil(H.length / 5) === 0 || i === H.length - 1) {
        svg += `<text x="${x(i)}" y="${Hh - 6}" fill="var(--slate)" font-size="12" text-anchor="middle">wk ${s.week}</text>`;
      }
    });
    const drawn = L.teams.map((t, i) => ({ t, i })).sort((a, b) => (a.i === L.me) - (b.i === L.me));
    drawn.forEach(({ t, i }) => {
      const pts = H.map((s, j) => (s[state.trend][t] ? [x(j), y(s[state.trend][t][0])] : null)).filter(Boolean);
      if (pts.length < 2) return;
      const mine = i === L.me;
      svg += `<polyline fill="none" points="${pts.map((p) => p.join(',')).join(' ')}" stroke="${mine ? 'var(--marigold)' : 'var(--slate)'}"`
        + ` stroke-opacity="${mine ? 1 : 0.35}" stroke-width="${mine ? 2.5 : 1.2}" stroke-linejoin="round"/>`;
      if (mine) {
        const [lx, ly] = pts[pts.length - 1];
        svg += `<text x="${lx + 6}" y="${ly + 4}" fill="var(--marigold)" font-size="13" font-weight="600">${esc(t.length > 10 ? t.slice(0, 9) + '…' : t)}</text>`;
      }
    });
    el.innerHTML = toggle + svg + '</svg>';
  }
  el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { state.trend = b.dataset.k; trend(L); }));
}

(async () => {
  try {
    const [latest, history] = await Promise.all([getJSON('latest.json'), getJSON('history.json').catch(() => ({}))]);
    if (!latest.leagues || !latest.leagues.length) throw new Error('no leagues yet');
    state.latest = latest; state.history = history || {};
    const choose = () => {
      const i = latest.leagues.findIndex(x => (x.slots?.includes('superflex') ? 'sf' : '1qb') === office.league);
      state.idx = i < 0 ? 0 : i;
      render();
    };
    document.addEventListener('office-league', choose);
    choose();
  } catch (e) {
    $('meta').textContent = `The numbers didn't load (${e.message}). The first refresh may still be running; try again in a few minutes.`;
    $('outlook').innerHTML = '';
    ['now', 'next', 'trend'].forEach((s) => { $(s).hidden = true; });
  }
})();
