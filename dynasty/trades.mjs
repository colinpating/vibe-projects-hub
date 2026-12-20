export function calc() {
  const { left, right, g, r, mine: gain, theirs, ktc, ownSeasons, otherSeasons } = compare();
  const valid = left.length && right.length,
    priced = [...left, ...right].every((p) => p.t),
    side = (labelSide, list, o, total) =>
      '<div class="side"><div class="party"><h2>' +
      labelSide +
      '</h2>' +
      action('Add', 'add:' + o, 'text') +
      '</div><div class="pieces">' +
      list
        .map(
          (p) =>
            '<div class="offerPart"><button class="piece" data-do="player:' +
            p.id +
            '"><span>' +
            pos(p.p) +
            label(p) +
            '</span><span><small>' +
            (p.p === 'PICK' ? name(p.frm) : esc(blurb(p))) +
            '</small><b>' +
            price(p.value) +
            '</b></span></button>' +
            action('Remove', 'remove:' + p.id, 'remove') +
            '</div>',
        )
        .join('') +
      (list.length ? '' : hint('Add a player or pick.')) +
      '</div><div class="subtotal">Total <b>' +
      price(list.every((p) => p.t) ? total : null) +
      '</b></div></div>';
  const amount = Math.round(r - g),
    floor = ktc ? Math.round(ktc.t2 * (1 - data.haircut)) : 0;
  const verdict = !valid
    ? 'Choose both sides'
    : !priced
      ? 'One player has no model price'
      : amount === 0
        ? 'Even on projected payouts'
        : (amount < 0 ? 'You send ' : 'You receive ') + usd(Math.abs(amount)) + ' more in value';
  const market = ktc
    ? hint(
        'Allowing 3% for a quick sale, your minimum is ' +
          num(floor) +
          ' KTC. ' +
          (ktc.t1 < floor
            ? 'This falls short by ' + num(floor - ktc.t1) + '.'
            : 'This clears it by ' + num(ktc.t1 - floor) + '.'),
      )
    : hint('No market comparison for this package.');
  return (
    '<div class="twocol calc"><div><div class="partner"><label for="partner">' +
    (state.example ? 'Example trade / ' : '') +
    'Trade with</label>' +
    select(
      'partner',
      'Trade partner',
      data.teams.map((t, i) => [i, t]).filter((a) => a[0] !== me),
      partner,
    ) +
    action('Clear', 'clear', 'text') +
    '</div>' +
    '<div class="split">' +
    side('Send', left, me, g) +
    side('Receive', right, partner, r) +
    '</div>' +
    ([...left, ...right].some((p) => p.s) ? hint(statusNote()) : '') +
    ([...left, ...right].some((p) => p.extra != null)
      ? hint('Prices include 2032 for 2028 picks. Charts and lineup stop in 2031.')
      : '') +
    '<div class="verdict ' +
    (valid && priced ? (amount < 0 ? 'down' : amount > 0 ? 'up' : '') : '') +
    '">' +
    verdict +
    '</div>' +
    (valid && priced
      ? table(
          ['Comparison', 'You', 'Partner'],
          [
            row([
              'Lineup pts, 2027–31',
              dif(lineupPoints(gain), 2),
              dif(lineupPoints(theirs), 2),
            ]),
            row(['2027 alone', dif(lineupPoints(ownSeasons[0]), 2), dif(lineupPoints(otherSeasons[0]), 2)]),
            row(['Adjusted KTC received', fmt(ktc?.t1), fmt(ktc?.t2)]),
          ],
        ) + market
      : '') +
    '<div class="count">' +
    action('Load example', 'example', 'text') +
    action('Compare players', 'duel', 'text') +
    action('How prices work', 'method', 'text') +
    '</div></div>' +
    '<div>' +
    (valid && priced
      ? tradePlots(left, right, ownSeasons, otherSeasons)
      : hint('The charts appear when both sides have a price.')) +
    '</div></div>'
  );
}
export function addSheet(o) {
  openSheet(
    o === me ? 'Send from my roster' : 'Receive from ' + name(o),
    '<div class="tools">' +
      search('picksearch', 'Search players and picks') +
      '</div><div id="options" data-owner="' +
      o +
      '"></div>',
  );
  addOptions(o, '');
  $('#picksearch').focus();
}
export function addOptions(o, q) {
  const pool = assets.filter(
    (p) =>
      p.o === o &&
      !selected.has(p.id) &&
      normalized(p.n + ' ' + (p.x ? p.season + ' ' + p.x + ' ' + data.teams[p.frm] : '')).includes(
        normalized(q),
      ),
  );
  $('#options').innerHTML =
    pool
      .map((p) =>
        action(
          '<span>' +
            pos(p.p) +
            label(p) +
            '<small>' +
            blurb(p) +
            '</small></span><b>' +
            price(p.value) +
            '</b>',
          'include:' + p.id,
          'option',
        ),
      )
      .join('') || hint('No matching assets.');
}
function statusNote() {
  return 'Status on ' + shortDate(data.rosters) + '. Recheck availability for 2027.';
}
export function finder() {
  if (!data.comparable)
    return hint('Check both rosters before pricing a deal. ' + link('trades', 'Use the dated calculator'));
  const list = data.finder
    .filter(
      (r) =>
        r.get >= r.floor &&
        (!state.both || (r.other > 0 && r.mine > 0)) &&
        (state.tradePos === 'All' || state.tradePos === r.pos),
    )
    .sort((a, b) => b.mine - a.mine);
  return (
    '<div class="tools">' +
    filters('tradePos') +
    '<label class="check"><input id="both" type="checkbox" ' +
    (state.both ? 'checked' : '') +
    '> Both lineups improve</label></div>' +
    hint(
      list.length +
        ' of ' +
        data.finder.length +
        ' swaps within your 3% limit match the filters. Totals are discounted 2027–31 lineup points with four backups at 25%. ' +
        statusNote(),
    ) +
    pager(list.length) +
    table(
      ['Send / receive', 'Your total<small>2027</small>', 'Their total<small>2027</small>'],
      batch(list).map((r) =>
        row([
          action(
            '<small>Send ' +
              esc(r.send) +
              (r.status[0] ? ' (' + esc(r.status[0]) + ')' : '') +
              '</small>' +
              pos(r.pos) +
              esc(r.receive) +
              (r.status[1] ? ' (' + esc(r.status[1]) + ')' : '') +
              '<small>' +
              esc(r.partner) +
              '</small>' +
              (Math.abs(r.mine) < 0.1 ? '<small>Near tie. Verify the 2027 role.</small>' : ''),
            'deal:' + data.finder.indexOf(r),
            'deal',
          ),
          ...[r.mine, r.other].map((v, i) => dif(v, 2) + '<small>' + sign(r.first[i], 2) + '</small>'),
        ]),
      ),
      'deals',
    ) +
    (list.length ? pager(list.length, true) : hint('No matching swaps. Try another position.'))
  );
}
