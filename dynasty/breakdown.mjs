// What builds a draft price: a typical player at his pick, then what each of his own inputs adds or takes away.
// The steps come from the prospect model's tools/price_steps.py. The last one is the price before the late-rookie lean.
const inputs = {
  QB: ['Age', 'Passing', 'Rushing'],
  RB: ['Age', 'Production', 'Catching'],
  WR: ['Age', 'Production'],
  TE: ['Production'],
};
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
    n = inputs[a.p].length,
    c = Math.round(100 * (s.change ?? 0));
  const rows = inputs[a.p].map((name, i) => [
    name === 'Age' ? 'Age ' + a.age.toFixed(1) : name,
    name === 'Age' ? 'typically ' + s.age.toFixed(1) : share(s.ahead[i]),
    to[i],
    to[i + 1],
  ]);
  if (a.p === 'WR')
    rows.push(['Last season', c ? Math.abs(c) + '% ' + (c > 0 ? 'above' : 'below') + ' his best' : 'matched his best', to[n], to[n + 1]]);
  if (a.p === 'RB') rows.push(['Round 4 range', 'backs there fell short', to[n], to[n + 1]]);
  // A dollar of rounding belongs to the last step, not to a line of its own.
  const last = to.at(-1);
  if (Math.abs(end - last) > 1) rows.push(['Rookie rankings', a.cons ? 'ranked ' + a.cons : 'on no list', last, end]);
  else rows.at(-1)[3] = end;
  return { start: to[0], end, rows: rows.filter(([, , x, y]) => x !== y) };
}
export function breakdown(a, total) {
  const s = parts(a, total);
  if (!s) return '';
  const top = Math.max(s.start, s.end, ...s.rows.map((r) => r[3])),
    at = (x) => (100 * x) / top;
  const line = (label, small, from, to, amount, kind) =>
    `<tr class="${kind}"><th scope="row">${label}${small ? '<small>' + small + '</small>' : ''}</th>` +
    `<td><i style="margin-left:${at(Math.min(from, to))}%;width:${Math.max(0.8, at(Math.abs(to - from)))}%"></i></td><td>${amount}</td></tr>`;
  return (
    head(a.drafted ? 'What built his $' + s.end + ' draft price' : 'What builds the $' + s.end) +
    `<table class="builds" aria-label="What builds his price, one step at a time"><tbody>` +
    line('Typical ' + names[a.p], 'at ' + (a.drafted ? 'pick ' : 'projected pick ') + a.nfl, 0, s.start, '$' + s.start, 'whole') +
    s.rows.map(([label, small, x, y]) => line(label, small, x, y, cash(y - x), y > x ? 'up' : 'down')).join('') +
    line(a.drafted ? 'Draft price' : 'Our price', '', 0, s.end, '$' + s.end, 'whole ours') +
    '</tbody></table>' +
    hint('Compared with drafted ' + names[a.p] + 's taken near his pick.')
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
