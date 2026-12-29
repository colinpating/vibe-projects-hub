// What builds a draft price: a typical player at his pick, then what each of his own inputs adds or takes away.
// The steps come from the prospect model's tools/price_steps.py. The last one is the price before the late-rookie lean.
const inputs = {
  QB: ['Age', 'Passing', 'Rushing'],
  RB: ['Age', 'Production', 'Catching'],
  WR: ['Age', 'Production'],
  TE: ['Production'],
};
// A release without one of these has a shorter list: quarterbacks without passing, or backs without age.
const used = (pos, n) => (inputs[pos].length === n ? inputs[pos] : inputs[pos].filter((x) => x !== (pos === 'QB' ? 'Passing' : 'Age')));
export const names = { QB: 'quarterback', RB: 'back', WR: 'receiver', TE: 'tight end' };
const share = (x) => (x >= 0.5 ? 'ahead of ' : 'behind ') + Math.min(99, Math.round(100 * Math.max(x, 1 - x))) + '%';
const cash = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + '$' + Math.abs(x);

// Each row is [label, detail, from, to]. A player has p, age, cons (his rookie ranking) and steps.
export function parts(a, total) {
  const s = a.steps,
    path = s?.[key];
  if (!path || !(total > 0)) return null;
  const to = path.map(Math.round),
    end = Math.round(total),
    list = used(a.p, s.ahead.length),
    n = list.length,
    c = Math.round(100 * (s.change ?? 0));
  const rows = list.map((name, i) => [
    name === 'Age' ? 'Age ' + a.age.toFixed(1) : name,
    name === 'Age' ? 'typically ' + s.age.toFixed(1) : share(s.ahead[i]),
    to[i],
    to[i + 1],
  ]);
  if (a.p === 'WR')
    rows.push(['Last season', c ? Math.abs(c) + '% ' + (c > 0 ? 'above' : 'below') + ' his best' : 'matched his best', to[n], to[n + 1]]);
  if (a.p === 'RB') rows.push(['Round 4 range', 'backs there fell short', to[n], to[n + 1]]);
  const last = to.at(-1);
  if (Math.abs(end - last) > 1) rows.push(['Rookie rankings', a.cons ? 'ranked ' + a.cons : 'on no list', last, end]);
  return settle(to[0], rows, end);
}
// A dollar or two of rounding belongs to the last step that moved him, not to a line of its own.
function settle(start, rows, end) {
  const i = rows.findLastIndex((r) => r[2] !== r[3]);
  if (i < 0) return { start: end, end, rows: [] };
  rows[i][3] = end;
  return { start, end, rows: rows.slice(0, i + 1).filter(([, , x, y]) => x !== y) };
}
// Bars from zero for the first and last lines, and from where the line above ended for the steps between.
function draw(title, first, rows, last, note, market) {
  const top = Math.max(first[2], last[2], market || 0, ...rows.map((r) => r[3])),
    at = (x) => (100 * x) / top;
  const line = (label, small, from, to, amount, kind) =>
    `<tr class="${kind}"><th scope="row">${label}${small ? '<small>' + small + '</small>' : ''}</th>` +
    `<td><i style="margin-left:${at(Math.min(from, to))}%;width:${Math.max(0.8, at(Math.abs(to - from)))}%"></i></td><td>${amount}</td></tr>`;
  return (
    head(title) +
    `<table class="builds" aria-label="What builds his price, one step at a time"><tbody>` +
    line(first[0], first[1], 0, first[2], '$' + first[2], 'whole') +
    rows.map(([label, small, x, y]) => line(label, small, x, y, cash(y - x), y > x ? 'up' : 'down')).join('') +
    line(last[0], last[1], 0, last[2], '$' + last[2], 'whole ours') +
    (market ? line('KTC $', '', 0, market, '$' + market, 'whole market') : '') +
    '</tbody></table>' +
    hint(note)
  );
}
export function breakdown(a, total) {
  const s = parts(a, total);
  if (!s) return '';
  return draw(
    a.drafted ? 'What built his $' + s.end + ' draft price' : 'What builds the $' + s.end,
    ['Typical ' + names[a.p], 'at ' + (a.drafted ? 'pick ' : 'projected pick ') + a.nfl, s.start],
    s.rows,
    [a.drafted ? 'Draft price' : 'Our price', '', s.end],
    'Compared with drafted ' + names[a.p] + 's taken near his pick.',
  );
}
// A player already in the NFL: a typical player who scores what he does, then his own age, pick, catches, games and form.
// The steps come from MaxPF's fit/ktc/price_steps.py. p is his asset, x his row in the basis file.
export function nflParts(p, x) {
  const s = x?.steps;
  if (!s || !(p.value > 0)) return null;
  const [ppg, age, pick, catches, games, before, now, last] = s.i,
    [usualAge, usualPick, usualCatches] = s.u,
    drafted = (n) => (n >= 300 ? 'undrafted' : Math.round(n));
  const labels = [
    // The model uses his age on September 1. The page shows today's.
    ['Age ' + p.age.toFixed(1), 'typically ' + (usualAge + p.age - age).toFixed(1)],
    [pick >= 300 ? 'Undrafted' : 'NFL pick ' + pick, 'typically ' + drafted(usualPick)],
    [catches.toFixed(1) + ' catches a game', 'typically ' + usualCatches.toFixed(1)],
    ['Games', games + ' this season' + (before ? ', ' + before + ' last' : '')],
    ['This season', now.toFixed(1) + ' a game, ' + last.toFixed(1) + ' last'],
  ];
  const rows = labels.map((l, i) => [...l, s.s[i], s.s[i + 1]]);
  let at = s.s.at(-1);
  for (const [key, label, small] of [
    ['job', 'Starting job', 'starts we expect'],
    ['role', 'Usage', 'how he’s used and runs'],
    ['draft', 'Draft estimate', 'counts ' + (100 * (x.weight ?? 0)).toFixed(0) + '%'],
    // MaxPF's fit/ktc/team_signs.py. s.why has the team he left, his team now, and the early pick it has made at his position since.
    ['team', s.why?.[0] ? 'Not with his first team' : 'Early pick at his position', s.why && [s.why[0] && 'left ' + s.why[0], s.why[2] && s.why[1] + ' drafted ' + esc(s.why[2])].filter(Boolean).join(', ')],
    // Once MaxPF has a list of next season's starters (fit/ktc/next_starters.py).
    ['out', 'Won’t start in ' + yrs[0], 'per our starters list'],
  ])
    if (s[key] != null) {
      rows.push([label, small, at, s[key]]);
      at = s[key];
    }
  return { ppg, ...settle(s.s[0], rows, Math.round(p.value)) };
}
export function nflBreakdown(p, x) {
  const s = nflParts(p, x);
  if (!s) return '';
  return draw(
    'What builds the $' + s.end,
    ['Typical ' + names[p.p], 'scoring ' + s.ppg.toFixed(1) + ' a game', s.start],
    s.rows,
    ['Our price', '', s.end],
    'Compared with ' + names[p.p] + 's who have scored about as much since 2015. His average counts recent seasons most.',
    p.edge == null ? 0 : Math.round(p.value - p.edge),
  );
}
// Our price against what the pick at his ranking is worth, with the biggest reason for the difference.
export function differs(list, slots) {
  return list
    .filter((a) => a.cons && slots.has(a.cons) && a.steps)
    .map((a) => {
      const s = parts(a, a.value),
        worth = slots.get(a.cons),
        gap = a.value - worth,
        side = Math.sign(gap);
      const why = [['Projected NFL pick ' + a.nfl, , worth, s.start], ...s.rows].sort((x, y) => side * (y[3] - y[2] - x[3] + x[2]))[0];
      return { a, worth, gap, why: why.slice(0, 2).filter(Boolean).join(', ') };
    })
    .sort((x, y) => y.gap - x.gap);
}

// These are isolated draft estimates. Never feed a hypothetical into a trade or veteran blend.
const picks = [16, 32, 64, 100, 150, 200];
export async function pickValues(m, league, rev) {
  const field = league === '1qb' ? 'title_1qb' : m.p === 'TE' ? 'title_tep_superflex' : 'title_superflex';
  const value = m.r.p[field];
  if (!Number.isFinite(value)) return null;
  const doc = await read('stats/pick-values-' + league + '.json').catch(() => null);
  const amounts = doc?.rows?.[m.id];
  if (doc?.schema !== 1 || doc.league !== league || doc.rev !== rev ||
      !Array.isArray(doc.picks) || doc.picks.length !== picks.length || !picks.every((p, i) => p === doc.picks[i]) ||
      !Array.isArray(amounts) || amounts.length !== picks.length || !amounts.every(v => Number.isInteger(v) && v >= 0))
    return { unavailable: true };
  return { base: Math.round(value * 3700), amounts, league };
}

export function pickChart(m, compact = false) {
  if (!m.pickValues) return '';
  if (m.pickValues.unavailable) return hint('Pick scenarios unavailable for this release.');
  const { base, amounts, league } = m.pickValues;
  const scale = Math.max(1, ...amounts);
  const ref = m.round ? 'NFL pick ' : 'projected pick ';
  const label = 'Value by NFL pick';
  const rise = amounts.findIndex((v, i) => i > 0 && v > amounts[i - 1]);
  const caveat = rise < 0 ? '' : hint(`<strong>Historical model</strong> · Pick #${picks[rise]} prices higher than #${picks[rise - 1]} because ` +
    (m.p === 'WR' ? 'the model blends early WR picks with pre-draft rank.' :
      'the RB receiving bonus shifts from catch share to receiving points.') +
    ' The model smooths out these reversals starting in 2027.');
  const body = hint((league === 'sf' ? 'Superflex' : '1QB') + ' draft price of ' + usd(base) + ' at ' + ref + m.slot + '.') +
    table(['NFL pick', 'Draft price', 'Change'], amounts.map((v, i) => row([
      '#' + picks[i],
      `<span class="pickPrice"><i aria-hidden="true" style="width:${100 * v / scale}%"></i><b>${usd(v)}</b></span>`,
      edgeCash(v - base),
    ])), 'slotQuotes') + caveat +
    hint('Each row assumes an actual selection at that pick. Age, college record and available pre-draft rankings stay fixed. ' +
      (m.round ? 'Change is measured against the draft price before NFL performance.' : 'Change is measured against the projected draft price.'));
  if (!compact) return head(label) + body;
  return `<details class="draftCases"><summary>${label}<span>#16 ${usd(amounts[0])} · #100 ${usd(amounts[3])}</span></summary>${body}</details>`;
}
