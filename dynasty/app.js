const $ = (s) => document.querySelector(s);
const paths = {
  insights: 'M4 18V9m6 9V5m6 13v-7m5 10H2M15 4h6v6m0-6-7 7',
  trades: 'M3 7h17l-4-4m5 14H4l4 4',
  team: 'M4 4l8-2 8 2v8c0 5-4 8-8 10-4-2-8-5-8-10z M9 12l2 2 4-5',
  draft: 'M8 4H5v18h14V4h-3 M9 2h6v5H9z M9 12h6m-6 5h4',
  market: 'M2 17l7-7 4 4 8-10m-6 0h6v6',
  picks: 'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z M14 6v2m0 3v2m0 3v2',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  down: 'M6 9l6 6 6-6',
  back: 'M20 12H4m6 6-6-6 6-6',
  close: 'M5 5l14 14M5 19 19 5',
  info: 'M12 11v5m0-9v.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  check: 'M4 13l5 5L20 6',
  plus: 'M5 12h14M12 5v14',
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
let sf,
  d,
  lg,
  page,
  filter,
  slot,
  removed,
  swap = 0,
  season,
  revision = 0;
const url = (tab, scope = 'all') => `#/${lg}/${tab}${scope === 'all' ? '' : '/' + scope}`;

let horizon;
const meta = (id, date = dates()) =>
  `<div class="meta"><button data-info="${id}">${icon('info')} Why? · Low confidence · ${date}</button></div>`;
const tag = (i, t) => `<div class="tag">${icon(i)}${t}</div>`;
const link = (to, t) => `<a class="link" href="${url(to)}">${t} ${icon('arrow')}</a>`;
const row = (t, v) => `<div class="subrow"><span>${t}</span><strong>${v}</strong></div>`;
const button = (to, t) => `<a class="button" href="${url(to)}">${t} ${icon('arrow')}</a>`;
const num = (n) => n.toLocaleString('en-US');
const gap = (n) => (n === 0 ? '0' : `${n > 0 ? '+' : '−'}${num(Math.abs(n))}`);
const tiers = (a) =>
  `<div class="tiers">${a.map((x, i) => `<div>${['Early', 'Mid', 'Late'][i]}<b>${gap(x)}</b></div>`).join('')}</div>`;
const big = (n, unit) => `<div class="big">${n} <span class="unit">${unit}</span></div>`;
const why = (key, label) => `<button class="link" data-info="${key}">${label} ${icon('arrow')}</button>`;

const roles = {
  QB1: 'Starting QB',
  QB2: 'Second QB',
  RB2: 'Second running back',
  WR2: 'Second receiver',
  TE1: 'Tight end',
};
const labels = { insights: 'Insights', trades: 'Trades', team: 'My team', draft: 'Draft' };
const classic = {
  trades: ['ktc-redux', 'Open KTC Redux'],
  team: ['maxpf', 'Full MaxPF report'],
  draft: ['nfl-prospect-model', 'Full prospect board'],
};
const pct = (n) => (100 * n).toFixed(1) + '%';
const short = (s) =>
  new Date(s.slice(0, 10) + 'T12:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
const dates = () => short(d.market || season.run);
const pick = (i) => Math.ceil(i / 12) + '.' + String(((i - 1) % 12) + 1).padStart(2, '0');
const overall = (p) => (p.round - 1) * 12 + Math.round(p.exp);
const first = () => season.picks[0];
const closed = () => season.deadline && season.week >= season.deadline;
const cost = () => Math.round(100 * d.haircut) + '%';
const tooOld = (s) => !Number.isFinite(Date.parse(s)) || Date.now() - Date.parse(s) > 8 * 86400000;
// The prospect builder labels calendar days in English. Avoid shifting them
// back a day in browsers east of UTC when displaying the other UTC timestamps.
function snapshotDate(value) {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const parsed = new Date(value + ' 12:00:00 UTC');
  return Number.isFinite(+parsed) ? parsed.toISOString().slice(0, 10) : '';
}
const weekApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) >= 7 * 86400000;
const priced = () => Boolean(d.market && !tooOld(d.market) && !tooOld(d.run) && !tooOld(d.built));
const matched = () => priced() && d.run === season.run && !weekApart(d.market, season.run.slice(0, 10));
function caution() {
  const msg = !d.market
    ? 'The price report is unavailable.'
    : d.run !== season.run
      ? 'The trade report uses an earlier roster snapshot.'
      : 'The prices or roster estimates need a refresh.';
  return `<p class="note">${msg} Comparisons are paused until the next trade update. ${d.market ? `Prices from ${short(d.market)}. ` : ''}Team data from ${short(season.run)}.</p>`;
}
function freshness() {
  const day = season.run.slice(0, 10);
  if (page === 'draft') {
    const boardDate = snapshotDate(d.snapshot);
    if (!boardDate) return '<p class="note">Check the date of this practice board.</p>';
    if (weekApart(day, boardDate) || tooOld(boardDate))
      return `<p class="note">Practice only. Picks from ${short(day)} and rankings from ${d.snapshot} were updated separately. Check the full board for changes.</p>`;
    return day === boardDate
      ? ''
      : `<small>Pick ownership from ${short(day)} · Board from ${short(boardDate)}</small>`;
  }
  if (!matched()) return '';
  const dates = [day, d.market, d.built];
  return new Set(dates).size > 1
    ? `<small>Rosters ${short(day)} · Prices ${short(d.market)} · Projections ${short(d.built)}</small>`
    : '';
}
const method = `<p>Our goal is the highest average lifetime winnings. We discount future prizes by 8% a year. We compare choices by their average payout. We project five seasons and adjust for earnings after year five. From year five we estimate one season at a time through year ten, including the chance of leaving the league. We use three quarters of the resulting adjustment. Holding the forecast fixed, the age adjustment can lower the price by at most 5% per year.</p>
<p>Market prices never enter player projections. Lineup points count starters in full and four backups at a quarter each. Later years already count less. They aren’t dollars or championship odds.</p>
<p>First pays $3,700, second $1,250 and third $500. The weekly high pays $40 in the regular season only. Player prices start with expected extra prizes for an average team in $37 units. We use completed careers to set the overall share of later earnings and keep prices on the same scale. A lineup score weights those values by role, so it can’t tell you what your team will earn.</p>`;
const change = (n) => (n > 0 ? '+' : '') + n.toFixed(2);
function cards() {
  const p = first(),
    trade = d.trade;
  const price = d.tiers?.find((x) => x.n === `${season.season + 1} Mid 2nd`);
  const mean = !d.qbs?.length ? 0 : Math.round(d.qbs.reduce((n, q) => n + q[1], 0) / d.qbs.length);
  const filters = ['all', 'mine', 'market'];
  return `<div class="top"><div><h1>Insights</h1><small>cpdodger · Week ${season.week} · Comparisons only</small></div>
 <div class="tabs" role="group" aria-label="Filter insights">${filters.map((f, i) => `<a href="${url('insights', f)}" ${filter === f ? 'aria-current="true"' : ''}>${['All', 'My team', 'Market'][i]}</a>`).join('')}</div></div>
 ${matched() ? '' : caution()}
 <div class="grid ${filter === 'market' ? 'marketOnly' : filter}">
 ${
   filter === 'market'
     ? ''
     : `<article class="hero">${$('#art').innerHTML}${tag('draft', `${season.season + 1} draft`)}
 <h2>${!p ? 'No picks left' : p.fixed ? 'Who could <span>fall to you?</span>' : 'Plan for your <span>first pick</span>'}</h2>
 ${p ? big(pick(overall(p)), p.fixed ? 'locked in' : 'projected') : ''}
 <p>${p?.fixed ? 'Your slot is set. Change who goes before you to see who’s left.' : p ? `${p.own ? 'Your finish sets this slot.' : 'From ' + p.from + '. Their finish sets the slot.'} The projection rounds to the nearest pick.` : 'You can still try a draft at any slot.'}</p>
 <div class="foot">${meta('draft', short(season.run))}${button('draft', 'Try the draft board')}</div></article>
 ${
   !matched()
     ? ''
     : `<article class="season">${tag('team', 'Needs · What if')}
 <h2>${roles[d.lead[0]]} leads the list</h2>${big(change(d.lead[1]), 'lineup points')}
 <p>Adding a typical player here helps the most over ${d.years.length} seasons, before you pay for the trade.</p>
 <div class="foot">${meta('needs')}${link('team', 'Compare upgrades')}</div></article>
 ${
   !trade
     ? ''
     : `<article class="draft">${tag('trades', closed() ? 'Example · Trades closed' : 'Trade comparison')}
 <h2>${trade.send} for ${trade.receive}?</h2>
 ${rbNote(trade.send)}${rbNote(trade.receive)}
 ${big(num(trade.floor), 'minimum KTC return')}
 <p>After ${cost()} off for a quick sale, this return ${trade.get >= trade.floor ? 'meets' : 'misses'} your minimum.${trade.other < 0 ? ' Their lineup would get weaker.' : ''}</p>
 <div class="foot">${meta('trade')}${link('trades', 'Compare both sides')}</div></article>`
 }`
 }`
 }
 ${
   filter === 'mine' || !priced()
     ? ''
     : `${
         d.qbs.length === 6
           ? `<article class="market">${tag('market', 'Market · Quarterbacks')}
 <h2>Top QBs ${mean > 0 ? 'cost more' : mean < 0 ? 'cost less' : 'match the market'}</h2>
 ${big(gap(mean), 'KTC points')}<p>The six most expensive QBs compared with veterans of similar projected value. Price alone can’t tell us who will outperform.</p>
 <div class="foot">${meta('qb')}${why('qb', 'Check the quarterbacks')}</div></article>`
           : ''
       }
 ${
   price
     ? `<article class="picks">${tag('picks', 'Market · Draft picks')}<h2>${season.season + 1} mid seconds ${price.gap < 0 ? 'cost less' : price.gap > 0 ? 'cost more' : 'match the market'}</h2>
 ${big(gap(price.gap), 'KTC points')}<p>That’s the price gap for picks 2.05 to 2.08 compared with veterans projected to help just as much.</p>
 <div class="foot">${meta('picks')}${why('picks', 'Compare rounds and years')}</div></article>`
     : ''
 }`
 }
 </div>`;
}
function evidence(id) {
  const info = {
    method: ['How it works', method],
    dates: [
      'Source dates',
      `<p>MaxPF ran ${season.run.slice(0, 10)} through Week ${season.week}. ${num(season.sims)} simulations per league.</p>`,
    ],
    needs: [
      'How we compare upgrades',
      `<p>We add the league’s median starter at each spot, then refill your lineup and bench. The second receiver is the typical second-best receiver on a roster. Superflex also tests a second QB.</p><p>A fit means the receiving team gains at least 0.05 points more than the sender loses. We show the best fit per position coming in and per player going out. For swaps we check one player each way. Both lineups must gain at least 0.05 points for a match. We flag depth when removing a player costs at most 60% of his projected value.</p><p>Withdraw after a roster move, injury or price shift. No test yet shows these swaps earn more money.</p>`,
    ],
    trade: [
      'What counts as market?',
      `<p>We compare players who are close by the KTC calculator’s 5% rule. Your minimum is the adjusted price minus ${d.haircut ? cost() : 'the displayed allowance'} for the difficulty of finding a buyer. We chose a small concession to make a quick sale easier. That allowance is untested.</p><p>We compare one player each way among priced players worth at least one lineup point before roster fit. The price gap compares KTC to veterans at the same projected value. A similar price doesn’t promise acceptance. Recheck both roles, health and the adjusted prices before acting. Drop the comparison if the prices drift apart.</p>`,
    ],
    draft: [
      'Who might last?',
      `<p>MaxPF tracks each pick’s current owner. Non-playoff slots follow the best possible regular-season lineups, lowest first. Playoff finish decides the rest, with the fifth-place ${season.fifthFirst ? 'winner' : 'loser'} picking first in that matchup.</p><p>Practice starts in published consensus order. A projected slot is a rounded average. The draft can break differently. Your changes decide who remains. Tests on seven past classes didn’t prove a draft advantage. Recheck when ownership changes or the NFL draft settles.</p>`,
    ],
    qb: [
      'The six highest KTC prices',
      `<p>Extra KTC points above the typical price for the same projected value.</p>${(d.qbs || []).map((a) => row(a[0], gap(a[1]))).join('')}<p>Choosing expensive players can exaggerate the gap. Across all positions, an earlier model ranked outcomes slightly better than KTC in April 2025 and slightly worse in December. Those tests reused some results to tune the model. They can’t prove a QB advantage. Withdraw this observation if the average changes sign.</p>`,
    ],
    picks: [
      'Rookie pick prices',
      `<p>KTC price minus the price of comparable veterans. Each group covers four slots. A negative number means cheaper.</p>
  ${[...new Set((d.tiers || []).map((x) => x.n.slice(0, 4)))]
    .map(
      (year) =>
        `<h3>${year}</h3>` +
        ['1st', '2nd', '3rd', '4th']
          .map((r) => {
            const group = ['Early', 'Mid', 'Late'].map((t) =>
              d.tiers.find((x) => x.n === `${year} ${t} ${r}`),
            );
            return group.every(Boolean) ? `<p>${r} round</p>` + tiers(group.map((x) => x.gap)) : '';
          })
          .join(''),
    )
    .join(
      '',
    )}<p>The later class uses historical averages and has less time to produce. Recheck after the NFL draft. We average four modeled draft slots after projecting NFL landing spots. Withdraw the comparison when prices or rankings change. A gap alone doesn’t prove a bargain.</p>`,
    ],
  };
  const [title, body] = info[id];
  $('#dialogTitle').textContent = title;
  $('#evidence').innerHTML =
    body +
    (id === 'method'
      ? ''
      : `<p class="note">${id === 'dates' ? 'Source snapshots' : 'Untested comparison · Low confidence'}</p><small>Rosters ${season.run.slice(0, 10)}${d.built ? ` · KTC ${d.market} · Redux ${d.built}` : ''}${d.snapshot ? ` · Board ${d.snapshot} · Consensus through ${d.consensus}` : ''}</small>`);
  $('dialog').showModal();
  $('dialog').scrollTop = 0;
}
// These cautions describe model errors in old draft classes. They never
// enter the trade filter, market gap, minimum return or lineup calculation.
function rbNote(name) {
  const flag = d.rbFlags?.[name];
  if (flag !== 'low' && flag !== 'high') return '';
  const low = flag === 'low';
  const study = 'https://github.com/colinpating/MaxPF/blob/ca41e5889898aacb2b92e93885afd8014dc7fb24/fit/';
  const why = low
    ? `Round 1–3 backs earned about ${sf ? '$87' : '$85'} more than projected in years 2–3.`
    : `Strong late picks were priced ${sf ? '$64 high across 11 backs' : '$149 high across 7 backs'}. Small sample.`;
  const range = low ? (sf ? '−$160 to −$12' : '−$166 to −$5') : (sf ? '−$57 to +$182' : '+$17 to +$290');
  return `<details class="rb-note" data-flag="${flag}">
    <summary><strong>${name} · ${low ? 'Model likely low' : 'Model may run high'}</strong>
    <span>${why}</span></summary>
    <p>Model caution only. Prices are unchanged. We compared Week 14 rookie prices with actual payouts in years 2–3 for the 2016–23 classes. The 95% range for price minus earnings was ${range}${low ? ' across 55 backs' : ''}.</p>
    ${low ? '' : '<p>Round four or later, including undrafted players. At least eight games with recorded stats and positive total points above replacement through rookie Week 14 in this league.</p>'}
    <p>Less certain entering year three. This doesn’t tell us what another team will pay.</p>
    <a href="${study}rb_retention/RESULTS4.md#what-is-mispriced" target="_blank" rel="noopener">Price study ↗</a> ·
    <a href="${study}market/rb_capital/RESULTS.md" target="_blank" rel="noopener">Draft history ↗</a></details>`;
}
function quote(q, showNotes = true) {
  return `<div class="panel"><h3>${q.partner}</h3>${row('Send ' + q.send, num(q.give))}${row('Get ' + q.receive, num(q.get))}
 <p>Adjusted KTC · Minimum ${num(q.floor)} after ${cost()} off</p>
 <div class="stats"><div><b class="big">${change(q.mine)}</b>Your lineup</div><div><b class="big">${change(q.other)}</b>Theirs</div></div>
 ${showNotes ? rbNote(q.send) + rbNote(q.receive) : ''}
 ${q.status.some(Boolean) ? `<p class="note">${q.status.map((s, i) => (s ? `${i ? q.receive : q.send} · ${s}` : '')).join(' ')}</p>` : ''}</div>`;
}
function trades() {
  const q = d.comparisons?.[swap];
  return (
    `<div class="top"><h1>Compare a trade</h1>${meta('trade')}</div>` +
    (!matched()
      ? caution()
      : !q
        ? '<p>No similarly priced swaps this week.</p>'
        : `<div class="pair">
 <section class="panel">${tag('trades', 'Market comparison')}
 <label>Send<select class="wide" id="send">${[...new Set(d.comparisons.map((x) => x.send))].map((n) => `<option ${q.send === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
 <label>Receive<select class="wide" id="target">${d.comparisons.map((x, i) => (x.send === q.send ? `<option value="${i}" ${i === swap ? 'selected' : ''}>${x.receive}</option>` : '')).join('')}</select></label>
 ${rbNote(q.send)}${rbNote(q.receive)}
 ${row('KTC before adjustment', q.raw.map(num).join(' / '))}
 <h3>How do the prices compare?</h3>
 <p>Extra KTC points versus players with the same projected value. A minus sign means cheaper.</p>
 ${row('Send · ' + q.send, gap(q.gaps[0]))}${row('Get · ' + q.receive, gap(q.gaps[1]))}
 <p>After KTC’s adjustment, allow ${cost()} less for a quick sale. This swap ${q.get >= q.floor ? 'meets' : 'misses'} your minimum by ${num(Math.abs(q.get - q.floor))} points.</p>
 <p class="note">${closed() ? 'Trading is closed. Check again when it reopens.' : 'This is a price comparison only.'}</p></section>
 <section class="panel"><h2>Who gains over ${d.years.length} seasons?</h2>${quote(q, false)}
 <p>${q.mine < 0 && q.other < 0 ? 'Both lineups get weaker.' : q.other < 0 ? 'Their lineup gets weaker. They may want more.' : q.mine < 0 ? 'You give up more lineup value than you gain.' : 'Both lineups hold or improve at this price.'}</p>
 ${link('team', 'Check team needs')}</section></div>`)
  );
}
function fits(items, outgoing = false) {
  return (
    items
      .map(
        (x) =>
          `<div class="fit">${row(x.name + ' · ' + x.pos, num(x.price) + ' KTC')}<small>${outgoing ? 'To' : 'From'} ${x.team} · ${outgoing ? 'They gain' : 'You gain'} ${x.gain.toFixed(2)} · ${outgoing ? 'You lose' : 'They lose'} ${x.loss.toFixed(2)}</small>${rbNote(x.name)}</div>`,
      )
      .join('') || '<p>No clear fit at this horizon.</p>'
  );
}
function team() {
  const next = season.next;
  const a = d.needs?.[horizon];
  return `<div class="top"><h1>My team</h1>${meta('needs')}</div>
 <section class="panel season">${tag('team', `cpdodger · ${season.season + 1} outlook`)}
 ${next ? `<div class="stats"><div><b class="big">${pct(next.playoffs)}</b>Playoffs</div><div><b class="big">${pct(next.title)}</b>Title</div></div>` : '<p>Next season is unavailable.</p>'}
 <p>MaxPF · ${short(season.run)} · With your draft picks, before trades. Payouts and rebuild advice are coming after validation.</p></section><br>
 ${
   !matched() || !a
     ? caution()
     : `<div class="pair"><section class="panel season">${tag('team', 'Compare upgrades')}<h2>Where would a starter help most?</h2>
 <div class="tabs">${Object.keys(d.needs)
   .map(
     (n) =>
       `<button data-h="${n}" aria-pressed="${+n === horizon}">${n} ${n === '1' ? 'year' : 'years'}</button>`,
   )
   .join('')}</div>
 <p>Extra lineup points before trade costs, starting in ${d.years[0]}.</p>
 ${a.roles.map(([label, v]) => `<div><div class="row spread"><span>${roles[label]}</span><strong>${change(v)}</strong></div><div class="bar"><i style="width:${(100 * v) / (a.roles[0][1] || 1)}%"></i></div></div>`).join('')}
 <h3>What could you spare?</h3><p>Lineup points lost if you move one player at a time.</p>
 ${a.depth.map(([n, v]) => row(n, v.toFixed(2)) + rbNote(n)).join('') || '<p>No clear surplus.</p>'}</section>
 <section class="panel">${tag('trades', closed() ? 'Examples · Trades closed' : 'Potential matches')}
 <h2>Who could help you?</h2><p>Lineup points gained and lost before any return. Prices are KTC before adjustments.</p>
 ${fits(a.incoming)}
 <h3>Who could use your depth?</h3>${fits(a.outgoing, true)}
 <h3>Swaps that help both lineups</h3><p>Lowest cost by position among close swaps that meet your minimum after ${cost()} off.</p>
 ${a.targets.map((q) => quote(q)).join('') || '<p>No qualifying player swap at this price.</p>'}
 <h3>Swaps using your depth</h3>${
   a.reverse
     .filter((x) => !a.targets.some((t) => x.send === t.send && x.receive === t.receive))
     .map((q) => quote(q))
     .join('') || '<p>No additional swaps meet both teams’ needs.</p>'
 }
 ${link('trades', 'Compare other trades')}</section></div>`
 }`;
}

function draft() {
  return `<div class="top"><h1>Rookie draft</h1>${meta('draft', short(season.run))}</div>
 <div class="pair"><section class="panel draft">${tag('draft', `${d.season} · Practice draft`)}
 <h2>Your picks</h2>
 <p>Tap any pick to try it. Projected slots use the average finish in MaxPF.</p>
 <div class="row">${season.picks.map((p) => `<button class="slot" data-slot="${overall(p)}" aria-pressed="${overall(p) === slot}">${pick(overall(p))} · ${p.fixed ? 'fixed' : 'projected'}<br><small>${p.own ? 'Your own' : p.from}</small></button>`).join('') || 'No owned picks'}</div>
 <label class="row spread"><b>Try a slot</b><select id="slot">${Array.from({ length: Math.min(60, d.board.length) }, (_, i) => `<option value="${i + 1}" ${slot === i + 1 ? 'selected' : ''}>${pick(i + 1)}${season.picks.some((p) => p.fixed && overall(p) === i + 1) ? ' · Yours' : season.picks.some((p) => overall(p) === i + 1) ? ' · Projected' : ' · What if'}</option>`).join('')}</select></label>
 <div id="answer" class="panel" aria-live="polite"></div><p>This board covers players in the consensus rankings. We skip anyone without a projection. Consensus through ${short(d.consensus)}, ${d.consensus.slice(0, 4)}.</p></section>
 <section class="panel"><div class="row spread"><h2>Off the board</h2><button class="reset">Reset order</button></div>
 <p>Tap a name to mark a player taken or available. Reset to consensus for this slot.</p>
 <div class="row spread"><small>Consensus · Player</small><small>Payout pts · Taken</small></div>
 <div id="feedback" aria-live="polite"></div><div class="list"></div></section></div>`;
}

function board(reset) {
  if (reset) removed = new Set(Array.from({ length: slot - 1 }, (_, i) => i));
  const list = $('.list'),
    y = reset ? 0 : list.scrollTop;
  const choices = d.board
    .map(([n, p, v], i) => ({ n, p, v, i }))
    .filter((r) => r.v !== null && !removed.has(r.i))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3);
  const delta = slot - 1 - removed.size;

  $('#answer').innerHTML =
    `<small>${removed.size} gone · ${pick(slot)}</small>` +
    (delta
      ? `<h3>${delta > 0 ? 'Mark' : 'Restore'} ${Math.abs(delta)} more to match this slot.</h3>`
      : !choices.length
        ? 'No projections left. Reset the order to start again.'
        : `<h2 id="best">${choices[0].n}</h2><em>Highest projection left</em>${choices.map((r) => row(r.n + ' · ' + r.p, r.v.toFixed(2))).join('')}<small>Career-adjusted payout points · ${d.snapshot}<br>Five discounted seasons plus the adjustment for years 6–10. Each point is worth $37.</small>`);
  list.innerHTML = d.board
    .map(
      ([n, p, v], i) =>
        `<button class="player" aria-pressed="${removed.has(i)}" data-i="${i}"><small>${i + 1}</small><span><b>${n}</b> <small>${p}</small></span><span>${v == null ? '—' : v.toFixed(2)}</span>${icon(removed.has(i) ? 'check' : 'plus')}</button>`,
    )
    .join('');
  list.scrollTop = y;
  $('#feedback').innerHTML = delta
    ? '<p>' +
      removed.size +
      ' gone · ' +
      (delta > 0 ? 'Mark ' : 'Restore ') +
      Math.abs(delta) +
      ' more.</p>'
    : !choices.length
      ? 'No projections left.'
      : '<button class="jump" id="jump">See top three · ' + choices[0].n + ' ↑</button>';
}

function display() {
  const content = { insights: cards, trades, team, draft }[page]();
  $('#app').innerHTML =
    page === 'insights'
      ? content
      : `<div class="detail"><a class="back" href="${url('insights')}">${icon('back')} All insights</a>${content}</div>`;
  $('#app').insertAdjacentHTML('afterbegin', freshness());
  if (tooOld(season.run))
    $('#app').insertAdjacentHTML(
      'afterbegin',
      '<p class="note">This is an older snapshot. Verify pick ownership and team changes before using it.</p>',
    );
  if (page === 'draft') board(true);
}
function saved() {
  try {
    return localStorage.getItem('desk.league');
  } catch {
    return null;
  }
}
async function load(path, key) {
  const r = await fetch('../' + path + '-' + key + '.json', { cache: 'no-cache' });
  if (!r.ok) throw Error('Download failed');
  // Every source string used in a template is plain text, including manager names.
  const obj = JSON.parse(await r.text(), (_, v) =>
    typeof v === 'string'
      ? v
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
          .replaceAll('"', '&quot;')
      : v,
  );
  if (obj.schema !== 1 || obj.league !== key) throw Error('Unknown dataset');
  return obj;
}
async function render() {
  const ticket = ++revision;
  $('dialog').close();
  const [, league, tab, f] = location.hash.split('/');
  lg = ['sf', '1qb'].includes(league) ? league : saved() === '1qb' ? '1qb' : 'sf';
  sf = lg === 'sf';
  try {
    localStorage.setItem('desk.league', lg);
  } catch {}
  page = Object.hasOwn(labels, tab) ? tab : 'insights';
  filter = ['mine', 'market'].includes(f) ? f : 'all';
  $('#league').value = lg;
  $('#leagueName').textContent = $('#league').selectedOptions[0].textContent;
  $('#home').href = url('insights');
  $('#rules').textContent = sf ? 'Superflex · TE 1.00' : '1QB · TE 0.50';
  $('#chev').innerHTML = icon('down');
  $('.date').disabled = true;
  $('.date').textContent = 'Loading dates…';
  $('nav').innerHTML = Object.keys(labels)
    .map(
      (t) => `<a href="${url(t)}" ${page === t ? 'aria-current="page"' : ''}>${icon(t)}${labels[t]}</a>`,
    )
    .join('');
  $('#legacy').innerHTML = Object.entries(classic)
    .filter(([k]) => page === 'insights' || k === page)
    .map(([, a]) => `<a href="../${a[0]}/?league=${lg}">${a[1]} ↗</a>`)
    .join('');
  document.title = `${labels[page]} · ${$('#leagueName').textContent} · Dynasty Desk`;
  $('#app').innerHTML = '<p role="status">Loading this league…</p>';
  window.scrollTo(0, 0);
  const path =
    page === 'draft' ? 'nfl-prospect-model/board' : 'ktc-redux/' + (page === 'team' ? 'needs' : page);
  try {
    const [sim, payload] = await Promise.all([
      load('maxpf/data/desk', lg),
      load(path, lg).catch((e) => {
        if (page === 'draft' || page === 'trades') throw e;
        return {};
      }),
    ]);
    if (ticket !== revision) return;
    if (
      sim.failed ||
      !sim.run ||
      sim.run !== sim.attempted ||
      (payload.season && payload.season !== sim.season + 1)
    )
      throw Error('No compatible report');
    d = payload;
    season = sim;
    swap = 0;
    horizon = d.years?.length;
    slot =
      page === 'draft' && Number.isInteger(+f) && +f > 0 && +f <= 60
        ? +f
        : first()
          ? overall(first())
          : 1;
    const stamp =
      page === 'draft' ? snapshotDate(d.snapshot) : page === 'trades' && d.market ? d.market : season.run;
    const humanDate = new Date(stamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
    $('.date').innerHTML = `Data from ${humanDate} ${icon('info')}`;
    $('.date').disabled = false;
    display();
  } catch (e) {
    if (ticket !== revision) return;
    $('.date').textContent = 'Update needed';
    $('#app').innerHTML =
      '<section class="panel"><h1>Report unavailable</h1><p>These results didn’t load together. Try again or open the original tool below.</p><button class="button" id="retry">Retry</button></section>';
  }
}
function chooseSlot(n) {
  slot = n;
  history.replaceState(null, '', url('draft', n));
  display();
  $('#slot').focus({ preventScroll: true });
}
document.addEventListener('change', (e) => {
  const x = e.target;
  if (x.id === 'league') location.hash = `#/${x.value}/${page}`;
  if (x.id === 'slot') chooseSlot(+x.value);
  if (x.id === 'target' || x.id === 'send') {
    swap =
      x.id === 'send'
        ? d.comparisons.findIndex(
            (c) => c.send === [...new Set(d.comparisons.map((x) => x.send))][x.selectedIndex],
          )
        : +x.value;
    display();
    $('#' + x.id).focus({ preventScroll: true });
  }
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'retry') return render();
  if (b.dataset.info && season) evidence(b.dataset.info);
  if (b.classList.contains('close') || b.id === 'done') $('dialog').close();
  if (b.hasAttribute('data-slot')) chooseSlot(+b.dataset.slot);
  if (b.hasAttribute('data-h')) {
    horizon = +b.dataset.h;
    display();
    $('[data-h][aria-pressed=true]').focus({ preventScroll: true });
  }
  if (b.id === 'jump') {
    $('#answer').scrollIntoView({ block: 'center' });
    return;
  }
  if (b.classList.contains('reset')) board(true);
  if (b.hasAttribute('data-i')) {
    const i = +b.dataset.i;
    removed.has(i) ? removed.delete(i) : removed.add(i);
    board(false);
    $(`[data-i="${i}"]`).focus({ preventScroll: true });
  }
});
$('.close').innerHTML = icon('close');
window.onhashchange = render;
window.addEventListener('pageshow', (e) => {
  if (e.persisted) render();
});
render();
