// MaxPF draft order: renders the numbers the weekly GitHub Action writes to maxpf/data (latest.json, history.json).
// Data is read from raw.githubusercontent.com first (it updates as soon as the Action commits, without waiting for
// a Pages rebuild), then from the copy served next to this page.
const RAW = 'https://raw.githubusercontent.com/colinpating/vibe-projects-hub/main/maxpf/data/';
const KEY = 'maxpf-league';
const state = { latest: null, history: {}, idx: 0, trend: 'now', weeks: 'week', po: {} };
const $ = (id) => document.getElementById(id);

async function getJSON(name) {
  const bust = `?v=${Math.floor(Date.now() / 300000)}`;
  for (const base of (location.hostname === 'colinpating.github.io' && !location.search ? [RAW, 'data/'] : ['data/'])) {
    try {
      const r = await fetch(base + name + bust, { cache: 'no-store' });
      if (r.ok) return await r.json();
    } catch (e) { /* try the next copy */ }
  }
  throw new Error(`${name} didn't load`);
}

const odds = (p) => p == null ? '—' : (100 * p).toFixed(1) + '%';
const pct = (p) => (p == null ? '—' : p >= 0.995 ? '>99%' : p >= 0.005 ? `${Math.round(p * 100)}%` : p > 0 ? '<1%' : '0%');
const num = (x) => (x == null ? '—' : Math.round(x).toLocaleString('en-US'));
const signed = (x) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(Math.round(x)).toLocaleString('en-US')}`);
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function table(el, cols, rows, me) {
  const head = `<thead><tr>${cols.map((c) => `<th scope="col">${c.h}</th>`).join('')}</tr></thead>`;
  const body = rows.map((r) => `<tr class="${r.i === me ? 'me' : ''}">${cols.map((c) => `<td>${c.f(r)}</td>`).join('')}</tr>`).join('');
  el.innerHTML = `${head}<tbody>${body}</tbody>`;
}

function grid(el, L, block) {
  const order = [...block.rows].sort((a, b) => a.exp_pick - b.exp_pick);
  const T = L.teams.length;
  const head = `<thead><tr><th scope="col">Team</th>${Array.from({ length: T }, (_, k) => `<th scope="col">${k + 1}</th>`).join('')}</tr></thead>`;
  const body = order.map((r) => {
    const cells = block.probs[r.i].map((p) => (p >= 0.005
      ? `<td style="background: rgba(var(--blue), ${(0.1 + 0.85 * p).toFixed(2)})">${pct(p)}</td>` : '<td></td>')).join('');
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

function you(el, block, me) {
  const m = block.mine;
  const r = me == null ? null : block.rows.find((x) => x.i === me);
  if (!m || !r) { el.innerHTML = ''; return; }
  const own = m.own_1st_owner ? ` Your own 1st belongs to <b>${esc(m.own_1st_owner)}</b>.` : '';
  const line = `<p class="yourline"><b>${esc(r.team)}</b>: playoffs ${odds(r.playoffs)}, title ${odds(r.title)}. Draft slot ${r.exp_pick.toFixed(1)} on average.${own}</p>`;
  if (!m.picks.length) { el.innerHTML = `${line}<p class="sub">You don't own a pick in this draft.</p>`; return; }
  // one row per team the picks came from (in a linear draft a team's slot is the same every round)
  const groups = [];
  m.picks.forEach((p) => {
    const g = groups.find((q) => q.from === p.from && q.exp === p.exp && q.p1 === p.p1 && q.top3 === p.top3);
    if (g) g.rounds.push(p.round); else groups.push({ ...p, rounds: [p.round] });
  });
  groups.sort((a, b) => a.rounds[0] - b.rounds[0] || a.exp - b.exp);
  const rows = groups.map((g) => `<tr class="${g.rounds[0] === 1 ? 'first' : ''}"><td>${g.own ? 'Your own' : `${esc(g.from)}&rsquo;s`}</td>`
    + `<td>${rounds(g.rounds)}</td><td>${g.exp.toFixed(1)}</td><td>${pct(g.p1)}</td><td>${pct(g.top3)}</td></tr>`).join('');
  el.innerHTML = `${line}<div class="tablewrap"><table class="mine"><thead><tr><th scope="col">Your picks</th><th scope="col">Rounds</th>`
    + `<th scope="col">Exp pick</th><th scope="col">Pick 1</th><th scope="col">Top 3</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Keep saved title forecasts in their original units until a new simulation uses payout prices.
function boardValue(L, x) {
  return (100 * x).toFixed(1) + (L.board_unit === 'payout37' ? '' : '%');
}

function render() {
  const L = state.latest.leagues[state.idx];
  const key = L.slots?.includes('superflex') ? 'sf' : '1qb';
  $('desk').href = '../dynasty/#/' + key + '/team';
  $('rookies').href = '../nfl-prospect-model/?league=' + key + '#rookie-picks';
  const sw = $('switch');
  sw.hidden = state.latest.leagues.length < 2;
  sw.innerHTML = state.latest.leagues.map((x, i) => `<button type="button" data-i="${i}" aria-pressed="${i === state.idx}">${esc(x.name)}</button>`).join('');
  sw.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    state.idx = Number(b.dataset.i);
    try { localStorage.setItem(KEY, state.latest.leagues[state.idx].id); } catch (e) { /* no storage */ }
    render();
  }));
  $('meta').textContent = L.updated ? `Updated ${when(L.updated)} · through week ${L.last_scored}` : '';
  const err = $('league-error');
  err.hidden = !L.error;
  err.textContent = L.error ? `Couldn't refresh ${when(L.error_at)} (${L.error}). ${L.now ? 'Showing the last good numbers.' : ''}` : '';
  if (!L.now) { ['now', 'next', 'trend'].forEach((s) => { $(s).hidden = true; }); return; }
  ['now', 'next', 'trend'].forEach((s) => { $(s).hidden = false; });

  // this season
  $('now-h').textContent = `${L.season + 1} rookie draft`;
  const left = L.reg_left || [];
  $('now-sub').textContent = (left.length
    ? `Banked through week ${L.last_scored}; weeks ${left[0]}–${left[left.length - 1]} and the playoffs simulated ${L.sims.toLocaleString('en-US')} times.`
    : `Regular season over; the playoffs simulated ${L.sims.toLocaleString('en-US')} times.`)
    + ` ${L.playoff_teams} playoff teams.${(L.notes || []).length ? ' ' + L.notes.join(' ') : ''}`;
  you($('now-you'), L.now, L.me);
  const owned = L.now.rows.some((r) => r.owner_1st);
  table($('now-table'), [
    { h: 'Team', f: (r) => esc(r.team) },
    { h: 'Exp pick', f: (r) => r.exp_pick.toFixed(1) },
    { h: 'Pick 1', f: (r) => pct(r.p1) },
    { h: 'Top 3', f: (r) => pct(r.top3) },
    { h: 'Playoffs', f: (r) => odds(r.playoffs) },
    { h: 'Proj MaxPF', f: (r) => num(r.proj) },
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
  if (N.error || !N.rows) {
    $('next-sub').textContent = `Next season couldn't be projected${N.error ? `: ${N.error}` : ''}.`;
    ['next-you', 'next-table', 'next-grid'].forEach((id) => { $(id).innerHTML = ''; });
  } else {
    $('next-sub').textContent = `${L.season + 1} projected: rosters as they stand (no trades or pickups), a year older; ${N.note} `
      + 'A year out the order is very uncertain, so read these as leans.';
    you($('next-you'), N, L.me);
    const owned2 = N.rows.some((r) => r.owner_1st);
    table($('next-table'), [
      { h: 'Team', f: (r) => esc(r.team) },
      { h: 'Exp pick', f: (r) => r.exp_pick.toFixed(1) },
      { h: 'Pick 1', f: (r) => pct(r.p1) },
      { h: 'Top 3', f: (r) => pct(r.top3) },
      { h: 'Playoffs', f: (r) => odds(r.playoffs) },
      { h: 'Proj MaxPF', f: (r) => num(r.proj) },
      { h: '80% range', f: (r) => `<span class="muted">${num(r.lo)}–${num(r.hi)}</span>` },
      { h: 'vs league', f: (r) => signed(r.vs_league) },
      ...(N.rows.some((r) => r.rookies != null) ? [{ h: 'From rookies', f: (r) => signed(r.rookies) }] : []),
      ...(owned2 ? [{ h: '1st owned by', f: (r) => esc(r.owner_1st || '') }] : []),
    ], [...N.rows].sort((a, b) => a.exp_pick - b.exp_pick), L.me);
    grid($('next-grid'), L, N);
  }
  tank(L, 'next');
  // rookies for your roster: what each would add to your next season
  const F = (N && !N.error && N.for_me) || {};
  const tiny = (x) => Math.abs(x) < 0.0015;             // a sim or two out of 2,000: no real change
  const FM = [...(F.rows || [])].sort((a, b) => ((tiny(b.title) ? 0 : b.title) - (tiny(a.title) ? 0 : a.title))
    || (b.maxpf - a.maxpf) || (a.board - b.board));
  $('forme-h').style.display = FM.length ? '' : 'none';
  $('forme-sub').textContent = FM.length
    ? `What each rookie would add to ${L.teams[L.me]}'s ${L.season + 1} title odds and MaxPF if you drafted him, given your roster `
      + `(with no rookie: ${pct(F.title0)} and ${num(F.maxpf0)}). His first season comes from his position and projected NFL draft `
      + 'range, so players in the same range tie. '
      + (L.board_unit === 'payout37'
        ? 'Model, 5 yrs starts with five discounted seasons of payouts in $37 units and adjusts for later earnings by age and position.'
        : 'Model, 5 yrs is the title odds the NFL prospect model gives him on an average '
      + 'team over his first five seasons, each after the first counting 8% less (10% is a tenth of a title), for comparison.')
    : '';
  if (FM.length) {
    table($('forme-table'), [
      { h: 'Player', f: (r) => esc(r.player) },
      { h: 'Pos', f: (r) => esc(r.pos) },
      { h: 'Consensus', f: (r) => r.board },
      { h: 'Proj NFL pick', f: (r) => Math.round(r.nfl_pick) },
      { h: 'Title odds', f: (r) => (tiny(r.title) ? '<span class="muted">≈0</span>'
        : `${r.title < 0 ? '−' : '+'}${Math.abs(r.title * 100).toFixed(1)}%`) },
      { h: 'MaxPF', f: (r) => signed(r.maxpf) },
      { h: 'Model, 5 yrs', f: (r) => (r.model_title != null ? boardValue(L, r.model_title) : r.model == null ? '—' : num(r.model)) },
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
  $('board-sub').textContent = `In ${B.n.toLocaleString('en-US')} simulations of the ${B.season} draft, you take the highest remaining `
    + (L.board_unit === 'payout37' ? 'career-adjusted payout value for your league, based on five seasons in $37 units. ' : 'five-year title value for your league. ')
    + "Each season after the first counts 8% less. Other teams follow public rankings with some variation. "
    + "Usually goes and 80% there by assume everyone follows those rankings."
    + (hasTradeBack ? " Trade-back odds keep the picks already made and assume the intervening picks follow public rankings." : '');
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
    const tbl = '<div class="tablewrap"><table><thead><tr><th scope="col">Player</th><th scope="col">Model</th><th scope="col">' + (L.board_unit === 'payout37' ? 'Value points' : 'Title odds') + '</th>'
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
  if (blk.pending_draft_prices === L.season + 1 && !K?.base) {
    box.hidden = false;
    $(`${which}-tank-h`).textContent = 'Tank comparison pending';
    $(`${which}-tank-body`).textContent =
      `The simulation needs ${L.season + 1} and ${L.season + 2} draft prices. Check back after MaxPF runs with the new Redux window.`;
    return;
  }
  if (!K || !K.base || L.me == null) { box.hidden = true; return; }
  box.hidden = false;
  const T = L.teams.length, B = K.base, lad = K.ladder || [], yr = K.season - 1;
  const baseline = blk.rows.find(r => r.i === L.me);
  const title = baseline?.title == null ? f1(B.title) : (100 * baseline.title).toFixed(1);
  const when = which === 'now' ? 'this season' : `in ${yr}`;
  $(`${which}-tank-h`).textContent = `Tank or contend ${which === 'now' ? 'this season' : yr}`;
  const owned = K.owned.map((p) => `${p.own ? 'your own' : `${esc(p.from)}&rsquo;s`} ${ROUND[p.round] || `${p.round}th`}`);
  const away = (K.own_elsewhere || []).map((p) => `your ${ROUND[p.round] || `${p.round}th`} belongs to <b>${esc(p.owner)}</b>`);
  const out = ['<p class="sub">A one-season comparison of draft value and title chances. We’re still testing how these moves affect long-term winnings.</p>'];
  out.push(`<p class="yourline">As your roster stands ${when}: playoffs ${odds(B.playoffs)}, title ${title}%, and your own pick in the `
    + `${K.season} draft lands at ${overall(B.exp_pick, T)} on average (first overall ${pct(B.p1)}).</p>`);
  if (K.ktc_asof) {
    out.push(`<p class="sub">Later seasons use <a href="../ktc-redux/?league=${L.slots.includes('superflex')?'sf':'1qb'}">KTC Redux</a> values from ${esc(K.ktc_asof)}. A dash means there is no estimate.</p>`);
  }
  const v = [];
  const full = lad[lad.length - 1];
  if (full) {
    const verdict = full.net - 2 * full.net_se > 0 ? `Counting ${which === 'now' ? 'this season' : yr} alone, a full tank comes out ahead of contending.`
      : full.net + 2 * full.net_se < 0 ? `Counting ${which === 'now' ? 'this season' : yr} alone, contending comes out ahead of a full tank.` : `Counting ${which === 'now' ? 'this season' : yr} alone, tanking and contending come out about even.`;
    v.push(`<b>${verdict}</b> Selling all ${lad.length} players on the ladder below moves your pick to ${overall(full.exp_pick, T)} on average `
      + `(first overall ${pct(full.p1)}): the picks you own gain ${f1(full.gain)} value points. Your title chance falls by ${f1(full.lost)} `
      + `percentage points from ${title}% ${when}. The net is ${sg1(full.net)} (±${(2 * full.net_se).toFixed(1)}).`);
    const one = Object.fromEntries((K.rows || []).map((r) => [r.player, r]));
    let k = 0;
    while (k < lad.length && one[lad[k].add] && one[lad[k].add].pf < 10) k += 1;
    if (k >= 2 && k < lad.length) {
      const s = lad[k - 1];
      v.push(`The first ${k} are players who rarely start for you (each sale costs your real lineup under 10 points a season): `
        + `they alone move your pick to ${overall(s.exp_pick, T)}, net ${sg1(s.net)}, at a cost of ${f1(s.lost)} title odds.`);
    }
    if (full.later_sold != null) {
      v.push(`The whole ladder also sells ${f1(full.later_sold)} KTC Redux value points from later seasons, so a tank pays only if `
        + 'what you get back covers those: check each sale in KTC Redux&rsquo;s trade box.');
    }
  }
  const W = K.skip_waivers;
  if (W) v.push(`Skipping waiver pickups at QB, RB, WR and TE ${when} cuts MaxPF by ${num(W.maxpf)}, net ${sg1(W.net)}.`);
  v.push(`Picks counted: ${owned.join(', ') || 'none'}${away.length ? `; ${away.join(', ')}, so a tank moves their pick, not yours` : ''}.`);
  out.push(`<p class="sub">${v.join(' ')}</p>`);
  if (lad.length) {
    const r0 = `<tr><td>As it stands</td><td></td><td></td><td>${overall(B.exp_pick, T)}</td><td>${pct(B.p1)}</td><td>${odds(B.playoffs)}</td>`
      + `<td>${title}%</td><td></td><td></td></tr>`;
    const rs = lad.map((s, i) => `<tr><td>${i + 1}. ${esc(s.add)} <span class="muted">${esc(s.pos)}</span></td><td>${neg(s.maxpf_cut)}</td>`
      + `<td>${neg(s.pf_cut)}</td><td>${overall(s.exp_pick, T)}</td><td>${pct(s.p1)}</td><td>${odds(s.playoffs)}</td><td>${f1(s.title)}%</td>`
      + `<td>${pm(s.net, s.net_se)}</td><td>${s.later_sold != null ? f1(s.later_sold) : '—'}</td></tr>`).join('');
    out.push('<p class="sub">The ladder: each row sells one more player on top of the ones above it.</p>'
      + '<div class="tablewrap"><table class="tankt"><thead><tr><th scope="col">Sell</th><th scope="col">MaxPF</th><th scope="col">Real points</th>'
      + '<th scope="col">Your pick</th><th scope="col">First overall</th><th scope="col">Playoffs</th><th scope="col">Title</th>'
      + `<th scope="col">Net</th><th scope="col">Later seasons sold</th></tr></thead><tbody>${r0}${rs}</tbody></table></div>`);
  }
  const rows = [...(K.rows || [])].sort((a, b) => (Math.max(a.pf, 0) / Math.max(a.maxpf, 0.1)) - (Math.max(b.pf, 0) / Math.max(b.maxpf, 0.1)) || b.maxpf - a.maxpf);
  if (rows.length) {
    const noise = (r) => Math.abs(r.net) < 2 * r.net_se;
    const body = rows.map((r) => `<tr><td>${esc(r.player)} <span class="muted">${esc(r.pos)}</span></td><td>${neg(r.maxpf)}</td><td>${neg(r.pf)}</td>`
      + `<td>${sgn2(r.slot)}</td>
<td>${sg1(r.gain)}</td><td>${sg1(-r.lost)}</td>`
      + `<td class="${noise(r) ? 'muted' : ''}">${pm(r.net, r.net_se)}</td><td>${r.later != null ? f1(r.later) : '—'}</td></tr>`).join('');
    out.push('<p class="sub">Each row shows one sale. Players who cost your real lineup the least per point of MaxPF come first. '
      + `Pick value shows how much your ${K.season} picks gain in KTC Redux value points, discounted at 8% annually after ${Number(L.season) + 1}. `
      + (L.board_unit === 'payout37' ? 'Pick values include all prizes. The cost counts only the chance of first place, at $37 per percentage point. ' : '')
      + `Title odds show the change ${when} in percentage points. The ± range is twice the simulation error. Nets within it are grey. `
      + `Later seasons shows the player&rsquo;s discounted value after ${which === 'now' ? 'this season' : yr}, `
      + 'which a fair return needs to cover.</p>'
      + '<div class="tablewrap"><table class="tankt"><thead><tr><th scope="col">Sell only</th><th scope="col">MaxPF</th><th scope="col">Real points</th>'
      + '<th scope="col">Your pick moves</th><th scope="col">Pick value</th><th scope="col">Title odds</th><th scope="col">Net</th>'
      + `<th scope="col">Later seasons</th></tr></thead><tbody>${body}</tbody></table></div>`);
  }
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
    ? r.path.map((won, j) => `${won ? 'Win' : 'Lose'} wk ${G[T.own[j]].week}`).join(' · ')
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
    return `background: rgba(var(--blue), ${(0.05 + 0.6 * f).toFixed(2)})`;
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
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) { /* no storage */ }
    const key = new URLSearchParams(location.search).get('league');
    const k = latest.leagues.findIndex(x => ['sf', '1qb'].includes(key)
      ? (x.slots?.includes('superflex') ? 'sf' : '1qb') === key : x.id === saved);
    state.idx = k >= 0 ? k : 0;
    render();
  } catch (e) {
    $('meta').textContent = `The numbers didn't load (${e.message}). The first refresh may still be running; try again in a few minutes.`;
    ['now', 'next', 'trend'].forEach((s) => { $(s).hidden = true; });
  }
})();
