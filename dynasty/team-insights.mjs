import { summary } from './resale-view.mjs';
import { check } from './resale.mjs';
// The Wednesday Desk export owns the shortlist. A mixed or stale release must
// never turn an old array index into an instruction to trade another player.
export { fit } from './insights.mjs';
import { callOf, tag } from './versus.mjs';
const group = { QB: 'quarterback', RB: 'running back', TE: 'tight end', WR: 'receiver' };
const safe = (p) => p && p.value != null && !p.check && !p.s && !p.flag && !p.provisional;
const change = (n) => Math.abs(n) < 0.5 ? 'Even' : usd(Math.abs(n)) + (n > 0 ? ' more' : ' less');
const prices = (p) =>
  'Desk ' + price(p.value) + ' · KTC ' + marketCash(p.k);
const history = (p) => {
  const call = callOf(data.record, p, data.evidence.find((r) => r.n === p.n && r.p === p.p && r.o === p.o));
  return call ? ' ' + tag(call) : '';
};
const rank = (p) => data.comparisons.depth.find((r) => r.asset === p.id)?.rank;

function current(plan) {
  if (!data.comparable || !plan || plan.owner !== me || !data.finder || !data.evidence || !data.quote)
    return false;
  if (plan.ranks.length !== yrs.length || plan.ranks.some((v, i) => v !== windows[me][i].rank)) return false;
  if (![...plan.sell, ...plan.monitor].every((i) => assets[i]?.o === me && safe(assets[i]) && rank(assets[i]) > 12)) return false;
  if (!plan.targets.every((t) => safe(assets[t.id]) && assets[t.id].o !== me && assets[t.id].edge >= 0))
    return false;
  if (!plan.caution.every((i) => assets[i]?.o === me && !safe(assets[i]))) return false;
  return plan.offers.every((t) => {
    const a = assets[t.out],
      b = assets[t.into],
      r = data.finder[t.index];
    if (
      !r ||
      !safe(a) ||
      !safe(b) ||
      a.o !== me ||
      b.o === me ||
      r.send !== a.n ||
      r.receive !== b.n ||
      data.teams[b.o] !== r.partner ||
      r.get < r.floor
    )
      return false;
    const d = compare([a], [b], b.o);
    return (
      Math.abs(d.r - d.g - t.net) < 0.01 &&
      Math.abs(37 * d.mine - t.gain) < 0.01 &&
      Math.abs(37 * d.theirs - t.partner) < 0.01 &&
      d.ktc?.t1 === r.get && d.ktc.t2 === r.give &&
      d.ownSeasons.every(
        (n, i) =>
          Math.abs(37 * n - t.annual[i]) < 0.01 && Math.abs(37 * d.otherSeasons[i] - t.theirAnnual[i]) < 0.01,
      )
    );
  });
}

function outlook({ portfolio: p, ranks, peak, needs }) {
  const labels = { total: 'Total', starters: 'Starters', bench: 'Bench', picks: 'Picks' };
  const window = yrs[peak] + '–' + String(yrs[peak + 2]).slice(2);
  const timing = peak === 0 ? 'Seek immediate help' : 'Build for ' + window;
  const focus = needs
    .filter((n) => n.rank > 6 && n.upgrade > 0)
    .slice(0, 2)
    .map((n) => group[n.pos]);
  return (
    '<section class="outlook"><small>' +
    name(me) +
    ' · ' +
    (key === 'sf' ? 'Super Dynasty' : 'Die Nasty') +
    '</small>' +
    '<h2>' +
    timing +
    (focus.length ? ' at ' + focus.join(' and ') : '') +
    '.</h2>' +
    '<p>Best years · ' +
    window +
    ' · Expected career prizes</p>' +
    '<div class="holdings">' +
    Object.entries(labels)
      .map(
        ([k, v]) =>
          '<div><small>' +
          v +
          '</small><b>' +
          price(p[k][0]) +
          '</b><small>#' +
          p[k][1] +
          ' of ' +
          data.teams.length +
          '</small></div>',
      )
      .join('') +
    '</div></section>' +
    head('Lineup rank', link('league/window', 'Contend window')) +
    '<div class="runway">' +
    yrs
      .map(
        (y, i) =>
          '<div class="' +
          (i >= peak && i < peak + 3 ? 'active' : '') +
          '"><small>' +
          y +
          '</small><b>#' +
          ranks[i] +
          '</b></div>',
      )
      .join('') +
    '</div>' +
    '<details class="plan-more"><summary>' +
    yrs[0] +
    ' picks · ' +
    price(p.first[0]) +
    ' · #' +
    p.first[1] +
    ' · How ranks work</summary>' +
    hint(
      'Total counts all priced players and owned picks through ' +
        yrs[2] +
        '. We fill starter slots by expected career prizes and count the rest as bench. The best stretch averages three lineup ranks. Each year’s lineup includes expected rookies from future drafts and counts four reserves at 25%. ' +
        link('league/teams', 'All team totals'),
    ) +
    '</details>'
  );
}

function needsTable({ needs }) {
  return (
    head('Where a starter helps', action('See roles', 'needs', 'text')) +
    table(
      ['Your best', 'Career prizes', 'Rank', '5-year gain'],
      needs.map((n) =>
        row([
          n.count + ' ' + n.pos + (n.count > 1 ? 's' : ''),
          price(n.cost),
          '#' + n.rank,
          change(n.upgrade),
        ]),
      ),
      'team-needs buyer-table',
    ) +
    hint('Gain shows how much a typical starter adds before trade cost.')
  );
}

function hold(p) {
  return (
    p.check ||
    (p.s
      ? 'Listed ' + p.s + '. Check availability.'
      : p.provisional
        ? 'Check whether he’ll keep the starting job.'
        : 'We may misprice young backs. Check his workload.')
  );
}
function sales(plan) {
  return (
    head('Ask for offers', link('insights', 'Market evidence')) +
    hint('Desk estimates career prizes. KTC $ includes its star premium.') +
    (plan.sell.length
      ? plan.sell
          .map((i) => {
            const p = assets[i];
            const appeal =
              p.age < 26
                ? 'A buyer betting on a breakout may pay for years of targets.'
                : 'A buyer may pay for name value. Keep him if his targets are rising.';
            return (
              '<article class="player-call"><div>' +
              playerLink(p) +
              '<small>WR' +
              rank(p) +
              '</small></div><b>' +
              prices(p) +
              '</b><p>' +
              appeal +
              history(p) +
              '</p></article>'
            );
          })
          .join('')
      : hint('No healthy veteran WR outside the top 12 clears both price checks.')) +
    hint('Hold out for the KTC price.') +
    (plan.monitor.length
      ? '<details class="plan-more"><summary>WR13–24 · Why hold ' +
        esc(assets[plan.monitor[0]].n) +
        '?</summary>' +
        plan.monitor.map((i) => '<p>' + playerLink(assets[i]) + ' · ' + prices(assets[i]) + '</p>').join('') +
        hint(
          'We only list a receiver when his KTC $ is at least $20 above our price.',
        ) +
        '</details>'
      : '') +
    (plan.caution.length
      ? '<details class="plan-more risk-list"><summary>Under review · ' +
        plan.caution.length +
        ' off the list</summary>' +
        plan.caution
          .map((i) => '<p>' + playerLink(assets[i]) + ' · ' + esc(hold(assets[i])) + '</p>')
          .join('') +
        '</details>'
      : '')
  );
}

function targets({ targets }) {
  const evidence = {
    QB: key === 'sf' ? 'Verify his job security before paying for years of starts.' : 'Only pay if he starts over your QB.',
    TE: 'Check targets. Blocking snaps alone won’t help.',
    RB: 'Check carries near the goal line.',
    WR: 'Look for sustained targets after a role change.',
  };
  return (
    head('Targets · Your gain over five years') +
    (targets.length
      ? targets
          .map((t) => {
            const p = assets[t.id];
            return (
              '<article class="player-call"><div>' +
              playerLink(p) +
              '<small>' +
              p.p +
              ' · ' +
              change(t.gain) +
              '</small></div><b>' +
              prices(p) +
              '</b><p>' +
              name(p.o) +
              ' · ' +
              (p.p === 'RB' && p.age >= 29 ? 'Short-term help. Expect fewer carries later.' : evidence[p.p]) +
              history(p) +
              '</p></article>'
            );
          })
          .join('')
      : hint('No current player clears the roster, price and risk checks.')) +
    '<details class="plan-more"><summary>Which prices count?</summary>' +
    hint(
      'We convert KTC prices to the same total dollars as Desk. KTC $ includes its star premium. Targets cost no more than their expected prizes. Gains assume you give up nothing.',
    ) +
    '</details>'
  );
}

function motive(t, a, b) {
  const best = Math.max(...t.theirAnnual);
  const year = yrs[t.theirAnnual.indexOf(best)];
  let interest;
  if (a.p === 'PICK') interest = 'They may wait for a rookie';
  else if (b.p === 'PICK') interest = 'They get immediate help at ' + a.p;
  else if (a.p === 'WR' && b.p === 'QB') interest = 'They turn QB depth into WR starts';
  else if (a.p === 'WR' && b.p === 'RB')
    interest = 'They may prefer a receiver’s longer career';
  else interest = 'They may need a ' + a.p + ' more than a ' + b.p;
  const bump = best >= 1 ? ' (' + change(best) + ' in ' + year + ')' : '';
  if (t.both) {
    const caveat = b.p === 'PICK' ? 'Expect a premium for the pick.'
      : t.theirAnnual[0] < -1 ? 'They lose ' + usd(-t.theirAnnual[0]) + ' next season.'
      : 'Check their depth.';
    return interest + bump + '. ' + caveat;
  }
  return interest + bump + '. ' + (t.partner < -0.5 ? 'They lose ' + usd(-t.partner) + ' overall. ' : '') + 'Expect a counter.';
}

function trades({ offers }) {
  const exits = new Map(offers.map(t => [t, check([assets[t.out]], [assets[t.into]])]));
  const rank = v => v.reason ? 2 : v.us < 1 || v.them < 1 ? 3 : v.rank;
  offers = offers.slice().sort((a,b) => rank(exits.get(a)) - rank(exits.get(b)));
  const repeat = offers.find((t, i) => offers.slice(0, i).some((o) => o.out === t.out));
  const shared = repeat ? ' Compare each ' + label(assets[repeat.out]) + ' deal.' : '';
  return (
    head('Trade ideas', link('trades/finder', 'All finder matches')) +
    hint((data.deadline ? 'You send the left side. Recheck prices when trading opens.' : 'Check the trade window. Consider each deal separately.') + shared) +
    hint('Compare the five-year lineup with selling after 2027. ' + link('insights/signals', 'See changed calls')) +
    (offers.length
      ? offers
          .map((t) => {
            const a = assets[t.out],
              b = assets[t.into],
              r = data.finder[t.index];
            return (
              '<article class="swap-card"><small>With ' +
              name(b.o) +
              ' · Low confidence</small><h3>' +
              action(label(a) + ' → ' + label(b), 'offer:' + a.id + ':' + b.id, 'text') +
              '</h3>' +
              '<div class="returns"><span>Career value<b>' +
              change(t.net) +
              '</b></span><span>Your lineup<b>' +
              change(t.gain) +
              '</b></span><span>Their lineup<b>' +
              change(t.partner) +
              '</b></span></div>' +
              summary(exits.get(t)) +
              '<div class="runway">' +
              t.annual
                .map((n, i) => '<div><small>' + yrs[i] + '</small><b>' + change(n) + '</b></div>')
                .join('') +
              '</div>' +
              '<p>' +
              motive(t, a, b) +
              '</p><details><summary>Price check &amp; their lineup</summary>' +
              hint(
                'You send ' +
                  price(a.value) +
                  ' for ' +
                  price(b.value) +
                  ' in expected career prizes. On KTC they get ' +
                  ktcPoints(r.give) +
                  ' for ' +
                  ktcPoints(r.get) +
                  ' points.' +
                  (r.get > r.give ? ' They give up more market value.' : '') +
                  (a.p === 'PICK' || b.p === 'PICK' ? ' A star marks an estimated pick.' : ''),
              ) +
              '<div class="runway">' +
              t.theirAnnual
                .map((n, i) => '<div><small>' + yrs[i] + '</small><b>' + change(n) + '</b></div>')
                .join('') +
              '</div></details></article>'
            );
          })
          .join('')
      : hint('No safe one-for-one match helps both lineups or your strongest stretch at this price.'))
  );
}

export function insights() {
  if (!current(data.plan))
    return hint(
      'Your team is paused until prices, rosters, the finder and the player review match. ' +
        link('insights', 'Market history is still available.'),
    );
  return (
    '<div class="action-plan">' +
    outlook(data.plan) +
    needsTable(data.plan) +
    sales(data.plan) +
    targets(data.plan) +
    trades(data.plan) +
    head('Compare with similar buys') +
    '<div class="fit-links">' +
    Object.keys(data.comparisons)
      .map((k) =>
        action(
          {
            depth: 'WR13+',
            D: 'Older QBs',
            TE: 'Tight ends',
            swap: 'RB or WR',
            QB: 'Quarterbacks',
            G: 'April firsts',
          }[k],
          'fit:' + k,
          'text',
        ),
      )
      .join('') +
    '</div></div>'
  );
}
