// Both season reports read the paired totals from MaxPF. Older runs only
// have the MaxPF change and runs without a draft board have no comparison.
export function starterNote(next) {
  return 'Starter PF uses lineups set before games. ' +
    (next.learn_starters === true ? 'Managers adjust their choices based on earlier games in each simulated season. ' : '') +
    'MaxPF uses the best lineup in hindsight. ';
}

export const hasDraftImpact = (r) => r != null &&
  [r.starter_pf_no_rookies, r.maxpf_no_rookies, r.rookie_starter_pf, r.rookies,
    r.starter_pf, r.proj].every(Number.isFinite);

export const draftNote = 'Without picks, every team skips the incoming class and keeps its waiver options. ' +
  'From picks is the net change over the same simulated seasons after accounting for players the rookies replace.';

export const points = (n) => n == null ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const gain = (n) => n == null ? '—' : (n > 0 ? '+' : n < 0 ? '−' : '') + points(Math.abs(n));

export function draftImpact(r) {
  const line = (label, starter, max) =>
    `<tr><th scope="row">${label}</th><td>${starter}</td><td>${max}</td></tr>`;
  return '<table class="draft-impact"><thead><tr><th scope="col">Projection</th>' +
    '<th scope="col">Starter PF</th><th scope="col">MaxPF</th></tr></thead><tbody>' +
    line('Without picks', points(r.starter_pf_no_rookies), points(r.maxpf_no_rookies)) +
    line('From picks', gain(r.rookie_starter_pf), gain(r.rookies)) +
    line('Total', points(r.starter_pf), points(r.proj)) +
    '</tbody></table>';
}
