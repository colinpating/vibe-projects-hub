// One definition for Insights, Position prices and Trades that happened.
const money = (v) => (v < 0 ? '−' : v > 0 ? '+' : '') + '$' + Math.abs(v).toFixed(1);
const span = v => v.map(money).join(' to ');
export const grade = a => esc(a.grade + ' · ' + a.verdict);
export const rule = 'Confidence is about a market mistake. High requires evidence against a model flaw. Sample size alone cannot qualify. Our price was close and the market missed in the expected direction, the gap held up after checking model weaknesses, and there’s a football reason managers might get it wrong. Medium means two checks passed. Low means at most one. Provisional means no mature comparison.';

export function errors(a) {
  if (!a.n) return 'No comparison has five complete seasons and both prices.';
  return 'Our error ' + money(a.ours) + ' · Market error ' + money(a.theirs) + '.';
}

export function assessment(a, trade = false) {
  const unit = trade ? (a.n === 1 ? 'deal' : 'deals') : 'purchases';
  const label = trade ? 'difference between packages' : 'group';
  let body = '<b>' + grade(a) + '</b>. ';
  if (!a.n) {
    body += errors(a);
    if (a.short) body += ' With four seasons (' + a.short[0] + ' ' + (a.short[0] === 1 && trade ? 'deal' : unit) + '), errors were ' +
      money(a.short[1]) + ' for us and ' + money(a.short[2]) + ' for the market. Too early to grade.';
    return hint(body + ' ' + esc(a.why || ''));
  }
  body += errors(a) + ' Positive means too high. ' + a.n + ' ' + unit +
    (a.years ? ' from ' + a.years.join(', ') : '') + '.';
  if (a.earned != null && !trade) body += ' Forecast ' + usd(a.model) + ', opening price ' +
    usd(a.price) + ', earned ' + usd(a.earned) + '.';
  const gap = a.after == null ? 'No matched cases remained after the exclusions.' :
    'Our price minus market moved from ' + money(a.gap) + ' to ' + money(a.after) +
    ' after exclusions (' + a.cleanN + ' left).';
  const check = (a.screen ? 'Gap held up. ' : a.cleanN < 2 ? 'Too few cases to check. ' : 'Gap check failed. ') + gap +
    (a.controlled ? ' Errors then ran ' + money(a.controlled[0]) + ' for us and ' + money(a.controlled[1]) + ' for the market.' : '');
  const sensitivity = a.sensitive ? ' A tighter or wider tolerance changes this verdict.' : '';
  const ranges = a.range ? ' 95% by ' + (trade ? 'league' : 'player') + ' for our error ' +
    span(a.range[0]) + ', market error ' + span(a.range[1]) + '.' : '';
  const mechanism = a.mechanism ? 'Plausible reason. ' : 'No clear reason in this direction. ';
  return hint(body) + hint('We count only replayed prizes through 2025. For this ' + label +
    ', a miss within $' + a.band.toFixed(1) + ' counted as close.' + sensitivity + ranges) +
    hint(check + (a.heldDrivers ? ' The December review flagged ' + a.heldDrivers + ' of the largest contributors.' : '')) +
    hint(mechanism + esc(a.why || '')) +
    (a.rankingBias != null ? hint('The older model used to rank the pairs missed by ' + money(a.rankingBias) +
      '. This grade uses the dated reconstruction. The verdict depends on that choice.') : '');
}
